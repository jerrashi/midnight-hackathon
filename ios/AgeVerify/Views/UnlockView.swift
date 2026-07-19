import SwiftUI

@MainActor
final class UnlockViewModel: ObservableObject {
    enum State: Equatable {
        case scanning
        case signing
        case posting
        case success
        case failed(String)
    }

    @Published var state: State = .scanning

    private let relayClient: RelayClient
    private let keyManager = SecureEnclaveKeyManager.shared

    init(relayClient: RelayClient = AppConfig.useLiveRelayClient ? FirebaseRelayClient() : StubRelayClient()) {
        self.relayClient = relayClient
    }

    func handleScannedCode(_ raw: String) {
        guard state == .scanning else { return }
        guard let commitmentId = KeychainStore.loadCommitmentId() else {
            state = .failed("No enrollment found — enroll first.")
            return
        }
        guard let payload = decode(raw) else {
            state = .failed("QR code isn't a valid challenge payload.")
            return
        }

        state = .signing
        Task {
            do {
                let pubkeyHash = try keyManager.publicKeyHash()
                let pubkeySpkiBase64 = try keyManager.publicKeySPKIBase64()
                let signedString = SignedPayload.canonicalString(
                    challengeId: payload.challengeId,
                    nonce: payload.nonce,
                    pubkeyHash: pubkeyHash
                )
                let signedData = Data(signedString.utf8)
                // Face ID/Touch ID prompt fires here, gating the Secure Enclave key.
                let signature = try keyManager.sign(signedData)

                state = .posting
                let response = ChallengeResponse(
                    commitmentId: commitmentId,
                    pubkeyHash: pubkeyHash,
                    challengeId: payload.challengeId,
                    signature: signature.base64EncodedString(),
                    // Plain canonical string, NOT base64 of it — Agent C's verifier and
                    // Agent D's schema both expect "challengeId|nonce|pubkeyHash" as-is,
                    // to re-derive and re-check the exact bytes that were signed.
                    signedPayload: signedString,
                    pubkeySpkiBase64: pubkeySpkiBase64
                )
                try await relayClient.postResponse(response)
                state = .success
            } catch {
                state = .failed(error.localizedDescription)
            }
        }
    }

    private func decode(_ raw: String) -> QRPayload? {
        guard let data = raw.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(QRPayload.self, from: data)
    }
}

struct UnlockView: View {
    @StateObject private var viewModel = UnlockViewModel()

    var body: some View {
        VStack(spacing: 24) {
            switch viewModel.state {
            case .scanning:
                QRScannerView { code in
                    viewModel.handleScannedCode(code)
                }
                .frame(maxWidth: .infinity, maxHeight: 320)
                .clipShape(RoundedRectangle(cornerRadius: 16))
                Text("Scan the QR on the site you want to unlock.")
                    .foregroundStyle(.secondary)

            case .signing, .posting:
                ProgressView(viewModel.state == .signing ? "Confirm with Face ID…" : "Sending…")

            case .success:
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(.green)
                Text("Unlocked")
                    .font(.headline)
                Button("Scan another") { viewModel.state = .scanning }

            case .failed(let message):
                Image(systemName: "xmark.octagon.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(.red)
                Text(message)
                    .foregroundStyle(.secondary)
                Button("Try again") { viewModel.state = .scanning }
            }
        }
        .padding()
        .navigationTitle("Unlock")
    }
}

#Preview {
    NavigationStack { UnlockView() }
}
