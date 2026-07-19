import CryptoKit
import Foundation
import LocalAuthentication
import Security

enum SecureEnclaveKeyManagerError: Error, LocalizedError {
    case keyGenerationFailed(OSStatus)
    case keyNotFound
    case signingFailed(Error?)
    case publicKeyUnavailable

    var errorDescription: String? {
        switch self {
        case .keyGenerationFailed(let status):
            return "Could not create Secure Enclave key (OSStatus \(status))."
        case .keyNotFound:
            return "No enrollment key found. Enroll first."
        case .signingFailed(let underlying):
            return "Signing failed: \(underlying?.localizedDescription ?? "unknown error")."
        case .publicKeyUnavailable:
            return "Could not read the public key back from the keychain."
        }
    }
}

/// Wraps the Secure Enclave EC key that Face ID/Touch ID gates. On real hardware this uses
/// `kSecAttrTokenIDSecureEnclave`; on the Simulator (no Secure Enclave) it falls back to a
/// plain keychain EC key with the same biometry access control, so the rest of the app — and
/// the demo — still works when testing off a physical device.
final class SecureEnclaveKeyManager {
    static let shared = SecureEnclaveKeyManager()

    private let tag = "com.midnighthackathon.AgeVerify.enclave-key".data(using: .utf8)!

    private init() {}

    /// Returns the existing key's public key, generating a fresh biometry-gated keypair if none exists.
    @discardableResult
    func loadOrCreateKeyPair() throws -> SecKey {
        if let existing = try? loadPrivateKey() {
            return existing
        }
        return try generateKeyPair()
    }

    private func generateKeyPair() throws -> SecKey {
        var accessControlError: Unmanaged<CFError>?
        guard let accessControl = SecAccessControlCreateWithFlags(
            kCFAllocatorDefault,
            kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
            [.privateKeyUsage, .biometryCurrentSet],
            &accessControlError
        ) else {
            throw SecureEnclaveKeyManagerError.keyGenerationFailed(errSecParam)
        }

        var attributes: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrKeySizeInBits as String: 256,
            kSecPrivateKeyAttrs as String: [
                kSecAttrIsPermanent as String: true,
                kSecAttrApplicationTag as String: tag,
                kSecAttrAccessControl as String: accessControl,
            ],
        ]
        if isSecureEnclaveAvailable {
            attributes[kSecAttrTokenID as String] = kSecAttrTokenIDSecureEnclave
        }

        var error: Unmanaged<CFError>?
        guard let privateKey = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
            throw SecureEnclaveKeyManagerError.keyGenerationFailed(errSecParam)
        }
        return privateKey
    }

    private func loadPrivateKey() throws -> SecKey? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassKey,
            kSecAttrApplicationTag as String: tag,
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecReturnRef as String: true,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess else { return nil }
        return (item as! SecKey)
    }

    /// SHA-256 of the public key's raw X9.63 representation — this is `pubkey_hash` everywhere in the spec.
    func publicKeyHash() throws -> String {
        let privateKey = try loadOrCreateKeyPair()
        guard let publicKey = SecKeyCopyPublicKey(privateKey) else {
            throw SecureEnclaveKeyManagerError.publicKeyUnavailable
        }
        var error: Unmanaged<CFError>?
        guard let data = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
            throw SecureEnclaveKeyManagerError.publicKeyUnavailable
        }
        let digest = SHA256.hash(data: data)
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    /// Signs `data` with the Secure Enclave private key. The biometry prompt fires here, driven by
    /// the key's own access control policy rather than a separate manual `LAContext.evaluatePolicy`
    /// call — the two are otherwise easy to duplicate, prompting Face ID twice.
    func sign(_ data: Data) throws -> Data {
        let privateKey = try loadOrCreateKeyPair()
        var error: Unmanaged<CFError>?
        guard let signature = SecKeyCreateSignature(
            privateKey,
            .ecdsaSignatureMessageX962SHA256,
            data as CFData,
            &error
        ) as Data? else {
            throw SecureEnclaveKeyManagerError.signingFailed(error?.takeRetainedValue())
        }
        return signature
    }

    private var isSecureEnclaveAvailable: Bool {
        #if targetEnvironment(simulator)
        return false
        #else
        return true
        #endif
    }
}
