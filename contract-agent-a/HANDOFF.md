# Agent A → Agent C/D Handoff

## Contract address

```
CONTRACT_ADDRESS = 99ef63d10e468cc5ac798572772a8072fd9fd4677916b8e31e81e72a7d278cac
```

Deployed to a **local `midnight-local-dev` devnet**, not public preprod — preprod's
mandatory full-genesis wallet sync grew unbounded and OOM'd even at an 8GB
heap (real, ever-growing shielded testnet history). The local devnet has zero
shielded history, syncs in ~1s, and ships a pre-funded/pre-DUST-registered
genesis wallet, so this was the only viable path in hackathon time.

**Reachability:** the node/indexer/proof-server bind to `127.0.0.1` only —
true localhost, not even LAN-reachable (Docker's own port mapping). To avoid
needing those reachable from anywhere else, `scripts/bridge-server.ts` holds
the one long-lived wallet/contract connection on this machine and exposes
`POST /enroll` and `POST /check-commitment` over plain HTTP. Both Agent B
(iOS, via `LiveMidnightContractClient`) and Agent C (browser, via
`lib/contract.ts`) call the bridge instead of embedding MidnightJS
themselves — neither could anyway (no Node runtime on iOS; checkCommitment
submits a tx via `callTx`, not a plain read a browser could do standalone).

The bridge listens on all interfaces (`*:7469`), so any device on the same
WiFi as this Mac can reach it at the Mac's LAN IP — that's what both B's
`AppConfig.midnightBridgeURL` and C's `VITE_MIDNIGHT_BRIDGE_URL` are set to.
For reachability beyond the same WiFi (e.g. judges on their own network),
tunnel port 7469 (e.g. `ngrok http 7469`) and point both configs at the
tunnel URL instead.

Both `midnight-local-dev`'s `npm start` (tears down its Docker containers via
Testcontainers/Ryuk when the process exits) and `npm run bridge -- <address>`
must stay running for any of this to work.

## `checkCommitment` return shape

Agent C calls this after verifying the signature; the shape it gets back:

```json
{
  "isOver18": true,
  "valid": true
}
```

- `valid: false` means either the `commitment_id` doesn't exist, or the
  `pubkey_hash` passed in doesn't match the one bound at `enroll()` time.
  Treat both cases identically — don't unlock the page.
- `isOver18` is only meaningful when `valid` is `true`.

## `enroll` call shape (for reference — Agent B calls this, not C/D)

```
enroll(isOver18: bool, pubkeyHash: bytes32) -> commitmentId: bytes32
```

## Types on the wire

- `Bytes<32>` on the Compact side ⇄ a 32-byte value. Agent B/C/D should treat
  `commitment_id` and `pubkey_hash` as hex strings (`0x` + 64 hex chars) at
  the JS boundary.
- No birthdate ever crosses the contract boundary — only the boolean.

## Status

- [x] Contract compiled with `compact compile` against the real toolchain
- [x] Deploy/test-roundtrip scripts wired against the actual installed SDK
      (`midnight-js-contracts`/`compact-js`/`wallet-sdk`/`testkit-js`, all at
      npm's mutually-compatible resolved versions) and verified to type-check
      and run up to the point of needing real credentials
- [x] Deployed to local devnet, address filled in above
- [x] `npm run test:roundtrip` passed (enroll → checkCommitment, including
      the wrong-key and unknown-id cases) — all three returned the expected
      `{isOver18, valid}` shape
