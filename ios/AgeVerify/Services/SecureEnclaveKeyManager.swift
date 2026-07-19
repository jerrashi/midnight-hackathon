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

    /// SHA-256 of the public key's DER SubjectPublicKeyInfo, as "0x" + lowercase hex — this is
    /// `pubkey_hash` everywhere in the spec. Hashing the SPKI encoding (not the raw X9.63 point)
    /// so this matches what the verifier independently computes from `pubkeySpkiBase64()` (see
    /// below) — the "0x" prefix matches Agent A's HANDOFF.md wire convention for Bytes<32> values.
    func publicKeyHash() throws -> String {
        let spki = try publicKeySPKIData()
        let digest = SHA256.hash(data: spki)
        return "0x" + digest.map { String(format: "%02x", $0) }.joined()
    }

    /// Base64 DER SubjectPublicKeyInfo for the enrollment key's public half. The verifier can't
    /// reconstruct a public key from `pubkey_hash` alone (it's a one-way digest), so this raw key
    /// has to travel alongside the signature — see web-verifier's `pubkey_spki_b64`.
    func publicKeySPKIBase64() throws -> String {
        try publicKeySPKIData().base64EncodedString()
    }

    /// `SecKeyCopyExternalRepresentation` returns the raw X9.63 point (0x04 || X || Y, 65 bytes
    /// for P-256), not DER — Web Crypto's `importKey("spki", ...)` needs proper SPKI, so this
    /// prepends the fixed ASN.1 header for a P-256 EC public key.
    private func publicKeySPKIData() throws -> Data {
        let privateKey = try loadOrCreateKeyPair()
        guard let publicKey = SecKeyCopyPublicKey(privateKey) else {
            throw SecureEnclaveKeyManagerError.publicKeyUnavailable
        }
        var error: Unmanaged<CFError>?
        guard let rawPoint = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
            throw SecureEnclaveKeyManagerError.publicKeyUnavailable
        }
        // DER prefix for "id-ecPublicKey, prime256v1" ahead of the 65-byte raw point — fixed for
        // every P-256 key, so this can be a constant rather than a general ASN.1 encoder.
        let spkiHeader: [UInt8] = [
            0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
            0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
        ]
        return Data(spkiHeader) + rawPoint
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
