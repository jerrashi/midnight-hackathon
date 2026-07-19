import Foundation

/// Stands in for real OCR/liveness detection (spec §0 — explicitly out of scope, call this out
/// in the demo). Takes the captured "ID" image and produces an age claim.
enum MockIDParser {
    /// TODO(Agent B / you): decide how the mock resolves an age claim from the captured photo.
    ///
    /// This is a real demo-design decision, not busywork — whatever you pick determines whether
    /// you can show both the "unlocked" and "blocked" paths live, or only ever the happy path:
    ///   - Hardcoded `true`: simplest, but you can never demo the under-18 rejection path.
    ///   - Random 50/50: demoable both ways, but non-deterministic — a bad look if judges watch
    ///     you re-run it hoping for the other outcome.
    ///   - A manual toggle/date picker in the capture UI ("pretend this ID says..."): fully
    ///     deterministic and demoable both ways, but it's an extra UI element that makes the
    ///     "no real OCR" cut more visible to judges (could cut either way rhetorically).
    ///
    /// `image` is currently unused by any of the above — wire it in if you want the mock to at
    /// least vary with *something* about the capture (e.g. hash the image bytes for a
    /// deterministic-but-image-dependent result) rather than being fully independent of input.
    ///
    /// Shipped default below is the hardcoded-`true` option so the app builds and the happy
    /// path demos end-to-end right away — swap it for one of the other approaches when you
    /// decide how you want to show the rejection path.
    static func extractIsOver18(from image: Data) -> Bool {
        true
    }
}
