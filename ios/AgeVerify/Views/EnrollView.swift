import SwiftUI

@MainActor
final class EnrollViewModel: ObservableObject {
    enum State: Equatable {
        case idle
        case capturing
        case enrolling
        case done(commitmentId: String, isOver18: Bool)
        case failed(String)
    }

    @Published var state: State = .idle
    @Published var showCapture = false
    /// Presenter's pre-capture choice, since MockIDParser (spec §0 — no real OCR) needs
    /// something deterministic to decide the age claim. Lets the demo show both the unlock
    /// and rejection paths on cue.
    @Published var simulatedIsOver18 = true

    private let contractClient: MidnightContractClient
    private let keyManager = SecureEnclaveKeyManager.shared

    init(contractClient: MidnightContractClient = AppConfig.useLiveContractClient
         ? LiveMidnightContractClient()
         : StubMidnightContractClient()) {
        self.contractClient = contractClient
    }

    func handleCapture(_ imageData: Data) {
        state = .enrolling
        Task {
            do {
                let isOver18 = MockIDParser.extractIsOver18(from: imageData, simulatedIsOver18: simulatedIsOver18)
                // Generating/loading the Secure Enclave key is biometry-gated on real hardware,
                // so this is also where the user sees the Face ID prompt for the first time.
                let pubkeyHash = try keyManager.publicKeyHash()
                let commitmentId = try await contractClient.enroll(isOver18: isOver18, pubkeyHash: pubkeyHash)
                KeychainStore.saveCommitmentId(commitmentId)
                state = .done(commitmentId: commitmentId, isOver18: isOver18)
            } catch {
                state = .failed(error.localizedDescription)
            }
        }
    }
}

struct EnrollView: View {
    @StateObject private var viewModel = EnrollViewModel()

    var body: some View {
        VStack(spacing: 24) {
            switch viewModel.state {
            case .idle:
                Text("Enroll once with your ID.\nAfter this, Face ID unlocks age-gated sites.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                // No real OCR (spec §0) — the presenter picks what the mocked "ID" claims,
                // so both the unlock and rejection demo paths are reachable on cue.
                Picker("Pretend this ID says…", selection: $viewModel.simulatedIsOver18) {
                    Text("18 or older").tag(true)
                    Text("Under 18").tag(false)
                }
                .pickerStyle(.segmented)
                Button("Scan ID") {
                    viewModel.showCapture = true
                }
                .buttonStyle(.borderedProminent)

            case .capturing, .enrolling:
                ProgressView("Enrolling…")

            case .done(let commitmentId, let isOver18):
                Image(systemName: "checkmark.seal.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(.green)
                Text(isOver18 ? "Enrolled — verified 18+" : "Enrolled — under 18")
                    .font(.headline)
                Text("commitment_id: \(commitmentId)")
                    .font(.caption.monospaced())
                    .foregroundStyle(.secondary)

            case .failed(let message):
                Image(systemName: "xmark.octagon.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(.red)
                Text(message)
                    .foregroundStyle(.secondary)
                Button("Try again") {
                    viewModel.state = .idle
                }
            }
        }
        .padding()
        .navigationTitle("Enroll")
        .sheet(isPresented: $viewModel.showCapture) {
            IDCaptureView { data in
                viewModel.handleCapture(data)
            }
        }
    }
}

#Preview {
    NavigationStack { EnrollView() }
}
