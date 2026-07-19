import Foundation

/// Values other workstreams hand off once deployed (spec §6). Fill these in from the shared
/// `.env.example` at repo root — Agent A's contract address once testnet-deployed, Agent D's
/// Firebase project config once the relay is live.
enum AppConfig {
    static let midnightContractAddress = "TODO-set-after-agent-a-deploys"
    static let midnightRPCURL = "TODO-set-after-agent-a-deploys"
    static let firebaseProjectId = "TODO-set-after-agent-d-publishes-schema"

    /// Flip these once the corresponding workstream hands off (spec §7 checkpoints).
    static let useLiveContractClient = false
    static let useLiveRelayClient = false
}
