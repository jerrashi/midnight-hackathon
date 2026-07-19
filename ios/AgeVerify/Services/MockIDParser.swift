import Foundation

/// Stands in for real OCR/liveness detection (spec §0 — explicitly out of scope, call this out
/// in the demo). Takes the captured "ID" image and produces an age claim.
enum MockIDParser {
    /// Deterministic and demoable both ways: the capture screen asks the presenter to pick
    /// "pretend this ID says 18+ / under 18" before shooting the photo, so both the unlock and
    /// rejection paths can be shown on demand without relying on randomness or specific photo
    /// content. `image` is intentionally unused — the mock explicitly does not derive the claim
    /// from image bytes, so the "no real OCR" cut stays visible rather than looking coincidental.
    static func extractIsOver18(from image: Data, simulatedIsOver18: Bool) -> Bool {
        simulatedIsOver18
    }
}
