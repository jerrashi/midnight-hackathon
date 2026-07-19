# Agent D — Firebase Relay

Everyone else's blocker. Read this, then build against it — you don't need
the real Midnight contract or the real iOS app to integrate; run the local
emulator and use the round-trip test as a reference implementation.

## Quickstart (local emulator, no real Firebase project needed)

```bash
cd firebase-relay
npm install
npm run emulators          # terminal 1 — starts Firestore emulator on :8080, UI on :4000
npm run test:roundtrip     # terminal 2 — proves create -> respond -> listen works
```

## Schema: `challenges/{challenge_id}`

```json
{
  "challenge_id": "uuid-v4",
  "created_at": "server timestamp",
  "expires_at": "created_at + 2 minutes",
  "status": "pending | completed | expired",
  "nonce": "random string, also sent in the QR payload",
  "commitment_id": null,
  "pubkey_hash": null,
  "signature": null,
  "signed_payload": null
}
```

`commitment_id`, `pubkey_hash`, `signature`, `signed_payload` start `null`
and are filled in by the phone when it responds.

## QR payload (Agent C encodes it, Agent B scans it)

```json
{
  "challenge_id": "uuid-v4",
  "relay_write_url": "<firestore doc path or callable function URL>",
  "nonce": "random string included in the signed payload to prevent replay"
}
```

## For Agent C (web verifier)

Use `src/relayClient.js` directly — you're both JS:

- `createChallenge(relayWriteUrl)` → writes a new `pending` doc, returns
  `{ challengeId, nonce, qrPayload }`. Render `qrPayload` as your QR code.
- `listenForChallenge(challengeId, onUpdate)` → Firestore `onSnapshot`
  wrapper; `onUpdate` fires on every doc change, check `status === 'completed'`.
- Once you have a completed doc, verify `signature` against `signed_payload`
  (ECDSA P-256), then call Agent A's `checkCommitment(commitment_id, pubkey_hash)`.

## For Agent B (iOS app)

Same schema, different SDK (Firebase iOS SDK instead of the JS client used
here). Your app needs to:

1. Decode the scanned QR into `{ challenge_id, relay_write_url, nonce }`.
2. After Face ID unlocks the Secure Enclave key, sign the payload produced
   by the same `buildSignedPayload(challengeId, nonce, pubkeyHash)` logic
   defined in `src/relayClient.js` (mirror it in Swift — the exact byte
   layout must match what Agent C reconstructs to verify).
3. Update `challenges/{challenge_id}` with `commitment_id`, `pubkey_hash`,
   `signature`, `signed_payload`, and flip `status` to `"completed"`. This
   is a direct Firestore document update — no custom backend, open rules,
   see `firestore.rules`.

## Known hackathon shortcuts

- Firestore rules are `allow read, write: if true` — no auth. Fine for the
  demo, flagged as a roadmap item (spec §8).
- No expiry sweep job — `expires_at` is stored but nothing actively flips
  stale docs to `"expired"`. Verifiers should treat `now > expires_at` as
  invalid regardless of stored `status`.
- Challenge creation and response are both direct Firestore SDK writes, not
  Cloud Functions — avoids requiring a Blaze billing plan mid-hackathon.

## Deploying rules to a real project

Once someone creates the real Firebase project and fills in
`FIREBASE_PROJECT_ID` in `.env` (see root `.env.example`):

```bash
firebase deploy --only firestore:rules --project <project-id>
```

Update `.firebaserc`'s `default` project id to match.
