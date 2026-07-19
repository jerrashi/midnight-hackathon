import SwiftUI

struct RootView: View {
    @State private var isEnrolled = KeychainStore.loadCommitmentId() != nil

    var body: some View {
        NavigationStack {
            List {
                Section {
                    NavigationLink("Enroll") { EnrollView() }
                    NavigationLink("Unlock") { UnlockView() }
                        .disabled(!isEnrolled)
                }
                if !isEnrolled {
                    Text("Enroll first to unlock the Unlock screen.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Age Verify")
            .onAppear {
                isEnrolled = KeychainStore.loadCommitmentId() != nil
            }
        }
    }
}

#Preview {
    RootView()
}
