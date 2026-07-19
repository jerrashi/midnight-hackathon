import SwiftUI
import FirebaseCore

@main
struct AgeVerifyApp: App {
    init() {
        FirebaseApp.configure()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}
