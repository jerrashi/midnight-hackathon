import Foundation
import Security

/// Stores `commitment_id` in the Keychain (not UserDefaults) per spec §3 step 6 — it isn't
/// secret, but keeping it alongside the Secure Enclave key material keeps enrollment state
/// in one place and survives app reinstall the same way the key does.
enum KeychainStore {
    private static let account = "commitment_id"
    private static let service = "com.midnighthackathon.AgeVerify"

    static func saveCommitmentId(_ value: String) {
        let data = Data(value.utf8)
        let baseQuery: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(baseQuery as CFDictionary)
        var addQuery = baseQuery
        addQuery[kSecValueData as String] = data
        SecItemAdd(addQuery as CFDictionary, nil)
    }

    static func loadCommitmentId() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }
}
