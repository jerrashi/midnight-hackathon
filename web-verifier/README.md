# web-verifier — Agent C

Simulated age-gated site for the Midnight Age Verification demo. See
`../midnight-age-verify-spec.md` §4 for the full spec.

## Run it

```bash
npm install
npm run dev
```

No `.env` needed to try it standalone — without Firebase/Midnight config it
runs in **dev mode**: challenges live in an in-memory store instead of
Firestore, and the blocked page shows three "simulate phone response"
buttons (adult/valid, underage, stolen-commitment) that exercise the full
verify pipeline — real ECDSA P-256 signing/verification included, just with
a throwaway in-browser keypair standing in for the Secure Enclave.

To point at the real Firebase relay and Midnight contract, copy
`../.env.example` to `.env` and fill in the values Agents A and D hand off.

## How it fits together

- `src/lib/relay.ts` — Agent D integration (Firestore challenge doc), with
  the dev-mode in-memory fallback described above.
- `src/lib/contract.ts` — Agent A integration (`checkCommitment`), stubbed
  until the contract address is handed off (spec §7, hour 8).
- `src/lib/verifySignature.ts` — ECDSA P-256 verify (DER → raw signature
  conversion) via Web Crypto.
- `src/lib/policy.ts` — `decideUnlock()`, the actual unlock policy. Worth
  reading if you're touching the security story of the demo.
- `src/App.tsx` — page state machine: loading → blocked (QR shown) →
  verifying → unlocked / denied / expired / error.

## Known gap vs. the spec (flag to Agents B/D)

Spec §4 says the verifier does ECDSA verify "public key recoverable from
the signature/pubkey_hash mapping" — but `pubkey_hash` is a one-way SHA-256
digest, so there's no way to recover a public key from it. This build
expects the phone's response to also include the raw public key
(`pubkey_spki_b64`, base64 DER SubjectPublicKeyInfo) alongside its hash;
the verifier hashes it locally to confirm it matches `pubkey_hash`, then
uses it to verify the signature. Added as an optional field in
`src/types.ts` so this still works once Agent B/D pick it up — until then,
any real (non-dev-mode) response without that field is treated as an
invalid signature (fail closed).
