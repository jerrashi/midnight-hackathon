import Foundation

/// The QR payload Agent C's page encodes and this app scans. Matches spec §5 exactly.
struct QRPayload: Codable {
    let challengeId: String
    let relayWriteURL: String
    let nonce: String

    enum CodingKeys: String, CodingKey {
        case challengeId = "challenge_id"
        case relayWriteURL = "relay_write_url"
        case nonce
    }
}

/// The fields this app writes back into `challenges/{challenge_id}` per Agent D's schema.
struct ChallengeResponse: Codable {
    let commitmentId: String
    let pubkeyHash: String
    let challengeId: String
    let signature: String
    let signedPayload: String
    /// Raw DER SPKI public key, base64 — the verifier can't recover a public key from
    /// `pubkeyHash` alone (it's a one-way digest), so it travels alongside the signature.
    let pubkeySpkiBase64: String
    let status: String = "completed"

    enum CodingKeys: String, CodingKey {
        case commitmentId = "commitment_id"
        case pubkeyHash = "pubkey_hash"
        case challengeId = "challenge_id"
        case signature
        case signedPayload = "signed_payload"
        case pubkeySpkiBase64 = "pubkey_spki_b64"
        case status
    }
}

/// The exact bytes that get signed. Built as a canonical, order-fixed string rather than
/// JSON-encoding a struct directly — Swift's JSONEncoder doesn't guarantee key order, and the
/// verifier on Agent C's side needs to reconstruct these bytes identically to check the signature.
enum SignedPayload {
    static func canonicalString(challengeId: String, nonce: String, pubkeyHash: String) -> String {
        "\(challengeId)|\(nonce)|\(pubkeyHash)"
    }

    static func canonicalData(challengeId: String, nonce: String, pubkeyHash: String) -> Data {
        Data(canonicalString(challengeId: challengeId, nonce: nonce, pubkeyHash: pubkeyHash).utf8)
    }
}
