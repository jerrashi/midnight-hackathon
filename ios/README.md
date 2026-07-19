# Agent B — iOS App

SwiftUI app: Enroll (Secure Enclave keypair + mocked ID claim) and Unlock (QR scan → Face ID → sign → post to relay).

## Setup

This repo ships Swift sources + an [XcodeGen](https://github.com/yonaskolb/XcodeGen) spec instead of a
checked-in `.xcodeproj` (merge conflicts on `.pbxproj` are miserable with four people building in parallel).

```sh
brew install xcodegen
cd ios
xcodegen generate
open AgeVerify.xcodeproj
```

Run on a **physical device** to get real Secure Enclave + Face ID/Touch ID behavior. The Simulator has no
Secure Enclave — `SecureEnclaveKeyManager` falls back to a plain biometry-gated keychain key so the app
still runs there, but that's a degraded path, not what you want for the actual demo.

## Structure

- `AgeVerify/App` — app entry point, root navigation
- `AgeVerify/Models/Challenge.swift` — QR payload + Firestore response shapes (Agent D's schema, spec §5)
- `AgeVerify/Services/SecureEnclaveKeyManager.swift` — keypair gen, biometry gate, signing
- `AgeVerify/Services/MidnightContractClient.swift` — `enroll`/`checkCommitment` per Agent A's interface (spec §2). Stubbed with `StubMidnightContractClient`; swap `AppConfig.useLiveContractClient` to `true` and fill in `LiveMidnightContractClient` once Agent A hands off the contract address/ABI.
- `AgeVerify/Services/RelayClient.swift` — posts the signed response per Agent D's schema. Stubbed with `StubRelayClient`; swap `AppConfig.useLiveRelayClient` to `true` and fill in `FirebaseRelayClient` once Agent D publishes the Firestore write path.
- `AgeVerify/Services/MockIDParser.swift` — stands in for OCR (spec §0, out of scope). **Currently hardcoded to return `true`** — see the TODO in that file for demoing the under-18 rejection path.
- `AgeVerify/Views` — `EnrollView`, `UnlockView`, `IDCaptureView` (camera), `QRScannerView` (AVFoundation)
- `AgeVerify/Persistence/KeychainStore.swift` — stores `commitment_id`

## What's stubbed, and how to swap it

Everything the app needs from Agent A and Agent D is behind a protocol (`MidnightContractClient`,
`RelayClient`) with a `Stub*` implementation that runs entirely locally. This means the app is fully
runnable end-to-end (enroll → get a fake commitment_id → scan a locally-generated fake QR → sign → see
"success") without either of the other two workstreams being done yet, per spec §6: "No agent blocks on
another finishing."

When Agent A's contract is live: fill in `LiveMidnightContractClient`, flip `AppConfig.useLiveContractClient`.
When Agent D's relay is live: fill in `FirebaseRelayClient` (add the Firebase SDK via SPM), flip
`AppConfig.useLiveRelayClient`.

## Known gaps (see spec §0, §8)

- No real OCR/liveness — mocked parser, disclosed in demo.
- No real `ASAuthorization`/WebAuthn — Secure Enclave + `LocalAuthentication` simulates the UX.
- One `commitment_id` per user, reused across sites — unlinkability is a roadmap slide.
