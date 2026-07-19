# Midnight Age Verification — Build Spec
**Hackathon:** Midnight Hackathon, July 2026 | **Deadline:** tomorrow night
**Goal:** "Verify once with your ID, then Face ID/Touch ID unlocks age-gated sites on any device" — backed by a Midnight ZK proof, not a database of IDs.

---

## 0. Non-negotiable scope cuts (read this first)

To ship in <24h, these are decided, not open questions:

- **No real OCR/liveness detection.** ID capture UI exists, but the birthdate is extracted via a hardcoded/mocked parser. Say this explicitly in the demo — it's not the hard part being judged.
- **No real Apple WebAuthn/Passkeys API.** We simulate the UX (Face ID gates a Secure Enclave key, cross-device via QR) using `LocalAuthentication` + `SecKey`, not `ASAuthorization`. Pitch this as "here's how it maps to real WebAuthn in production."
- **One proof commitment per user for now.** Unlinkability (fresh proof per site) is a roadmap slide, not a build target.
- **Firebase is the relay**, not a custom backend. Jerry already knows it; don't relitigate this.

If a workstream below is behind schedule, cut its polish before cutting another workstream's core function — every component needs to at least stub-respond for the end-to-end demo to work.

---

## 1. System overview

```
┌─────────────┐   1. enroll (once)    ┌───────────────────┐
│  iOS App    │──────────────────────▶│ Midnight Contract  │
│ (Agent B)   │   birthdate claim     │   (Agent A)        │
│             │◀──────────────────────│  commitment_id     │
└──────┬──────┘                       └────────────────────┘
       │ Secure Enclave key bound to commitment_id
       │
       │ 2. every unlock: scan QR, Face ID, sign challenge
       ▼
┌─────────────┐   3. post signed response   ┌──────────────┐
│  Firebase   │◀────────────────────────────│  iOS App     │
│  Relay      │                              └──────────────┘
│ (Agent D)   │
└──────┬──────┘
       │ 4. website listens for response
       ▼
┌─────────────┐   5. verify sig + query commitment   ┌────────────────────┐
│ Web Verifier │──────────────────────────────────────▶│ Midnight Contract │
│ (Agent C)    │◀──────────────────────────────────────│  isOver18: true   │
└─────────────┘   6. unlock page                       └────────────────────┘
```

Four independent workstreams. Each agent needs ONLY the interface contracts in their section — not the other sections — to start building immediately.

---

## 2. Agent A — Midnight Contract (Compact)

### Deliverable
A deployed (testnet) Compact contract with two functions, plus deployment info shared to Agent C/D.

### Functions

```
enroll(birthdate_claim: Field, pubkey_hash: Bytes32) -> CommitmentId
```
- Input: a claim that resolves to `isOver18: bool` (mock this as directly passing a bool if the ZK circuit for date-math is too slow to build — the proof mechanism matters more than doing real date arithmetic in-circuit).
- Binds the resulting commitment to a public key hash (so later verification can check "the key that signed this challenge is the one that enrolled").
- Returns a `CommitmentId` (opaque string/hash) — this is what the iOS app stores locally and what the web verifier will query.

```
checkCommitment(commitment_id: CommitmentId, pubkey_hash: Bytes32) -> { isOver18: bool, valid: bool }
```
- `valid` = false if the pubkey_hash doesn't match what was bound at enrollment (prevents replay with a stolen commitment_id + different key).
- Returns `isOver18` without ever returning the birthdate.

### What Agent A owns
- The `.compact` contract file
- Deployment script + testnet contract address
- A minimal CLI or test script proving `enroll()` → `checkCommitment()` round-trips correctly, run BEFORE handing off to Agent C/D

### Hand off to other agents
- Contract address + ABI/interface (whatever Midnight's tooling generates)
- The exact JSON shape `checkCommitment` returns
- A `mlh.link/midnight-hackathon-*` example repo reference if one already implements a credential/identity pattern — fork rather than start from a blank contract if possible

### First hour
Pull `mlh.link/midnight-hackathon-example-repo` and `mlh.link/midnight-hackathon-compact-reference-doc` before writing anything. Search "Awesome Dapps Repo" specifically for identity/credential examples.

---

## 3. Agent B — iOS App (SwiftUI)

### Deliverable
An app with two screens: Enroll, and Unlock (QR scan → Face ID → sign).

### Screen 1: Enroll (runs once)
1. Camera capture of "ID" (any image; no real OCR)
2. Mocked parser returns a hardcoded/stubbed birthdate → boolean `isOver18`
3. Generate an EC keypair in the Secure Enclave (`SecKey`, `kSecAttrTokenIDSecureEnclave`), gated by biometry (`kSecAccessControlBiometryCurrentSet`)
4. Compute `pubkey_hash` = SHA-256 of the public key bytes
5. Call Agent A's `enroll(isOver18, pubkey_hash)` → receive `commitment_id`
6. Store `commitment_id` locally (Keychain, not UserDefaults — it's not secret, but keep it with the key material for cleanliness)

### Screen 2: Unlock (runs every time)
1. Scan QR code (AVFoundation) → decode challenge JSON (see §5 schema — **this is Agent D's contract, not Agent B's to define**)
2. Prompt Face ID/Touch ID to unlock the Secure Enclave key (`LAContext`)
3. Sign the challenge payload with the Secure Enclave private key
4. POST `{ commitment_id, pubkey_hash, challenge_id, signature }` to the Firebase relay (Agent D's schema)
5. Show success/fail state

### Interface Agent B depends on
- Agent A's `enroll()` call signature and return shape
- Agent D's Firestore collection name + document schema for posting the signed response
- Agent D's QR payload schema (what fields are encoded in the QR the phone scans)

### First hour
Get the Secure Enclave keypair + Face ID gate working against a placeholder `commitment_id` string — this is the piece unique to your build, don't wait on Agent A to start it. Stub `enroll()` and `checkCommitment()` as local functions returning hardcoded values until Agent A's contract is live, then swap the stub for the real call.

---

## 4. Agent C — Web Verifier

### Deliverable
A single web page simulating an age-gated site. Shows a QR, unlocks on valid response.

### Flow
1. Page loads → calls Agent D's relay to create a new challenge → gets `challenge_id`
2. Renders a QR code encoding Agent D's QR payload schema (§5)
3. Listens (Firestore `onSnapshot` or polling) on that `challenge_id`'s document for a response
4. On response: verify the signature against the `pubkey_hash` claimed (standard ECDSA verify, public key recoverable from the signature/pubkey_hash mapping — coordinate with Agent D on whether the relay or the client does this check)
5. Call Agent A's `checkCommitment(commitment_id, pubkey_hash)`
6. If `valid && isOver18` → swap the page content from blocked to unlocked

### Interface Agent C depends on
- Agent A's `checkCommitment()` shape
- Agent D's challenge-creation endpoint and response document schema
- MidnightJS setup for calling the contract from a browser (pull `mlh.link/midnight-hackathon-js` docs)

### First hour
Build the static blocked/unlocked page and QR rendering against a hardcoded fake challenge — don't block on Agent D's relay existing yet. Swap in the real Firestore listener once Agent D's schema is confirmed.

---

## 5. Agent D — Firebase Relay (the contract everyone else depends on — build this FIRST or in lockstep)

### Deliverable
A Firestore collection + minimal read/write rules that Agents B and C both integrate against. This is the piece with the highest coordination cost, so its schema should be finalized and shared before B/C write their integration code — even if the underlying logic is trivial.

### Firestore schema: `challenges/{challenge_id}`

```json
{
  "challenge_id": "uuid-v4",
  "created_at": "server timestamp",
  "expires_at": "created_at + 2 minutes",
  "status": "pending | completed | expired",
  "commitment_id": null,        // filled in by phone on response
  "pubkey_hash": null,          // filled in by phone on response
  "signature": null,            // filled in by phone on response
  "signed_payload": null        // the exact bytes that were signed, for verifier to re-check
}
```

### QR payload (what Agent B's app scans, what Agent C's page encodes)

```json
{
  "challenge_id": "uuid-v4",
  "relay_write_url": "<firestore doc path or callable function URL>",
  "nonce": "random string included in the signed payload to prevent replay"
}
```

### Agent D's two responsibilities
1. **Create:** a callable (Cloud Function or direct client SDK write) that Agent C's page calls to generate a new `challenge_id` doc
2. **Respond:** a callable/write path Agent B's app calls to fill in `commitment_id` / `pubkey_hash` / `signature` and flip `status` to `completed`

### First hour
Stand up the bare Firestore collection and security rules (open read/write is fine for a hackathon — note this as a known shortcut in the pitch, don't spend time on real auth rules). Publish the schema above to Agents B and C immediately, before building anything else — they're both blocked on it.

---

## 6. Shared conventions (all agents)

- **Env/config file:** one shared `.env.example` at repo root listing every value each workstream needs (Firebase config, Midnight testnet RPC URL, contract address once deployed). Whoever finishes deployment first fills in the real values.
- **Signature scheme:** ECDSA P-256 (matches Secure Enclave's native curve — don't pick something else for the verifier side).
- **Timestamps:** ISO 8601, UTC, everywhere.
- **No agent blocks on another finishing.** Every workstream above has a "first hour" stub-and-swap instruction specifically so all four can start in parallel at hour 0.

---

## 7. Integration checkpoints

- **Hour 5:** Agent D's schema published, all agents confirm they've read it
- **Hour 8:** Agent A's contract deployed to testnet, address shared
- **Hour 10:** Agent B can complete a full local enroll → get real commitment_id
- **Hour 12:** Agent C can render a QR and receive a (possibly fake) signed response
- **Hour 14:** First real end-to-end pass across two physical devices
- **Hour 16:** Buffer for the thing that breaks at hour 14
- **Final 2h:** Demo video, README, roadmap slide (real WebAuthn + unlinkable proofs)

---

## 8. Roadmap slide (for the pitch, not the build)

- Swap Secure Enclave/LocalAuthentication for real `ASAuthorizationPlatformPublicKeyCredentialProvider` (WebAuthn) so keys sync via iCloud Keychain instead of being single-device
- Fresh derived proof per verification instead of one reused `commitment_id`, so sites can't collude to correlate the same user
- Real OCR + liveness detection on ID capture
- Proper Firestore security rules / short-lived signed URLs instead of open read/write
