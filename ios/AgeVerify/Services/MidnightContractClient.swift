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

/// TODO(Agent B, after hour 8): replace body with real calls once Agent A shares the contract
/// address + generated ABI/client. Read the address from `AppConfig.midnightContractAddress`.
final class LiveMidnightContractClient: MidnightContractClient {
    func enroll(isOver18: Bool, pubkeyHash: String) async throws -> String {
        fatalError("LiveMidnightContractClient not wired up yet — waiting on Agent A's contract address/ABI.")
    }

    func checkCommitment(commitmentId: String, pubkeyHash: String) async throws -> CheckCommitmentResult {
        fatalError("LiveMidnightContractClient not wired up yet — waiting on Agent A's contract address/ABI.")
    }
}
