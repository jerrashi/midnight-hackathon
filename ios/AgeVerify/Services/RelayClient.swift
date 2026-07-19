import Foundation
import FirebaseFirestore

/// Matches Agent D's Firestore write path from spec §5: fills in `commitment_id` /
/// `pubkey_hash` / `signature` / `signed_payload` on `challenges/{challenge_id}` and flips
/// `status` to "completed".
protocol RelayClient {
    func postResponse(_ response: ChallengeResponse) async throws
}

/// Local stand-in for Agent D's Firebase relay. Logs what would be written so Agent B can
/// exercise the full unlock flow before the Firestore collection/rules exist.
/// TODO(Agent B, after spec §7 hour 5): replace with `FirebaseRelayClient` once Agent D
/// publishes the collection name and callable/write path.
final class StubRelayClient: RelayClient {
    func postResponse(_ response: ChallengeResponse) async throws {
        print("[StubRelayClient] would POST to challenges/\(response.challengeId):")
        print("  commitment_id=\(response.commitmentId)")
        print("  pubkey_hash=\(response.pubkeyHash)")
        print("  signature=\(response.signature.prefix(16))…")
        print("  status=\(response.status)")
    }
}

final class FirebaseRelayClient: RelayClient {
    func postResponse(_ response: ChallengeResponse) async throws {
        // Matches Agent D's challenges/{challenge_id} schema exactly (spec §5) — only the
        // fields the phone fills in on response; created_at/expires_at were set by Agent C
        // when the challenge doc was created.
        let data: [String: Any] = [
            "commitment_id": response.commitmentId,
            "pubkey_hash": response.pubkeyHash,
            "signature": response.signature,
            "signed_payload": response.signedPayload,
            "pubkey_spki_b64": response.pubkeySpkiBase64,
            "status": response.status
        ]
        try await Firestore.firestore()
            .collection("challenges")
            .document(response.challengeId)
            .setData(data, merge: true)
    }
}
