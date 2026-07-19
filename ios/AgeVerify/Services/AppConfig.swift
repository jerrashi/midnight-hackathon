import Foundation

/// Values other workstreams hand off once deployed (spec §6). Fill these in from the shared
/// `.env.example` at repo root — Agent A's contract address once testnet-deployed, Agent D's
/// Firebase project config once the relay is live.
enum AppConfig {
    static let midnightContractAddress = "99ef63d10e468cc5ac798572772a8072fd9fd4677916b8e31e81e72a7d278cac"
    /// Agent A's local HTTP bridge (contract-agent-a/scripts/bridge-server.ts) — this app can't
    /// embed MidnightJS directly (no Node runtime on iOS), so it calls the bridge, which holds
    /// the real wallet/proving stack and forwards to the deployed contract. The bridge itself
    /// only needs 127.0.0.1 for the node/indexer/proof-server (those stay Docker-local), but it
    /// listens on all interfaces, so any device on the same WiFi as the host Mac can reach it —
    /// this is the host's LAN IP, not localhost. Update if the host machine's IP changes.
    static let midnightBridgeURL = "http://192.168.1.178:7469"
    static let firebaseProjectId = "TODO-set-after-agent-d-publishes-schema"

    /// Flip these once the corresponding workstream hands off (spec §7 checkpoints).
    static let useLiveContractClient = true
    static let useLiveRelayClient = true
}
