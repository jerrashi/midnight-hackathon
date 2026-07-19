import Foundation

/// Demo config — no Mac/bridge server required.
/// useLiveContractClient = false  → StubMidnightContractClient (in-memory commitments, no bridge)
/// useLiveRelayClient    = true   → FirebaseRelayClient (writes to real Firestore so the website reacts)
enum AppConfig {
    static let midnightContractAddress = "99ef63d10e468cc5ac798572772a8072fd9fd4677916b8e31e81e72a7d278cac"
    static let midnightBridgeURL = "http://192.168.1.178:7469" // unused when useLiveContractClient = false
    static let firebaseProjectId = "midnight-hackathon-b34c6"

    /// false = StubMidnightContractClient (no bridge server needed for the demo).
    /// Swap to true + run bridge-server.ts to use the real deployed Midnight contract.
    static let useLiveContractClient = false

    /// true = FirebaseRelayClient — writes signed challenge response to Firestore
    /// so the deployed web page at midnight-hackathon-b34c6.web.app reacts live.
    static let useLiveRelayClient = true
}
