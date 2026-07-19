import Foundation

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
        fatalError("FirebaseRelayClient not wired up yet — waiting on Agent D's Firestore schema/rules.")
    }
}
