import Foundation

struct CheckCommitmentResult {
    let isOver18: Bool
    let valid: Bool
}

/// Matches Agent A's contract interface from spec §2:
///   enroll(birthdate_claim, pubkey_hash) -> CommitmentId
///   checkCommitment(commitment_id, pubkey_hash) -> { isOver18, valid }
protocol MidnightContractClient {
    func enroll(isOver18: Bool, pubkeyHash: String) async throws -> String
    func checkCommitment(commitmentId: String, pubkeyHash: String) async throws -> CheckCommitmentResult
}

/// Local stand-in for Agent A's deployed contract. Lets Agent B build enroll/unlock end-to-end
/// before the testnet contract address exists — swap `MidnightContractClient` for
/// `LiveMidnightContractClient` once Agent A hands off the contract address + ABI (spec §7, hour 8).
final class StubMidnightContractClient: MidnightContractClient {
    private var commitments: [String: (isOver18: Bool, pubkeyHash: String)] = [:]

    func enroll(isOver18: Bool, pubkeyHash: String) async throws -> String {
        let commitmentId = UUID().uuidString
        commitments[commitmentId] = (isOver18, pubkeyHash)
        return commitmentId
    }

    func checkCommitment(commitmentId: String, pubkeyHash: String) async throws -> CheckCommitmentResult {
        guard let record = commitments[commitmentId] else {
            return CheckCommitmentResult(isOver18: false, valid: false)
        }
        return CheckCommitmentResult(isOver18: record.isOver18, valid: record.pubkeyHash == pubkeyHash)
    }
}

/// Calls Agent A's deployed contract through the local bridge server
/// (contract-agent-a/scripts/bridge-server.ts) — this app has no MidnightJS/Node runtime to call
/// the contract directly, so the bridge holds that stack and forwards requests.
final class LiveMidnightContractClient: MidnightContractClient {
    struct BridgeError: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    private func post(path: String, body: [String: Any]) async throws -> [String: Any] {
        guard let url = URL(string: AppConfig.midnightBridgeURL + path) else {
            throw BridgeError(message: "Invalid bridge URL")
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            let text = String(data: data, encoding: .utf8) ?? "<no body>"
            throw BridgeError(message: "Bridge \(path) failed: \(text)")
        }
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw BridgeError(message: "Bridge \(path) returned non-JSON body")
        }
        return json
    }

    func enroll(isOver18: Bool, pubkeyHash: String) async throws -> String {
        let json = try await post(path: "/enroll", body: ["isOver18": isOver18, "pubkey_hash": pubkeyHash])
        guard let commitmentId = json["commitment_id"] as? String else {
            throw BridgeError(message: "Bridge /enroll missing commitment_id")
        }
        return commitmentId
    }

    func checkCommitment(commitmentId: String, pubkeyHash: String) async throws -> CheckCommitmentResult {
        let json = try await post(
            path: "/check-commitment",
            body: ["commitment_id": commitmentId, "pubkey_hash": pubkeyHash]
        )
        guard let isOver18 = json["isOver18"] as? Bool, let valid = json["valid"] as? Bool else {
            throw BridgeError(message: "Bridge /check-commitment missing fields")
        }
        return CheckCommitmentResult(isOver18: isOver18, valid: valid)
    }
}
