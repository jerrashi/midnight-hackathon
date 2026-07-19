# Agent A — Midnight Contract

Implements `enroll()` / `checkCommitment()` per
[../midnight-age-verify-spec.md](../midnight-age-verify-spec.md) §2.

## Layout

- `src/ageVerify.compact` — the contract itself
- `scripts/providers.ts` — testnet provider wiring (stub — see below)
- `scripts/deploy.ts` — deploy and print the contract address
- `scripts/test-roundtrip.ts` — proves enroll → checkCommitment before handoff
- `HANDOFF.md` — the interface Agent C/D actually need to read

## Status

Contract compiles (`npm run compile`) and the provider/deploy/test-roundtrip
scripts type-check and run cleanly up to the point of needing real testnet
credentials — verified against the actual installed SDK versions
(`midnight-js-contracts`/`compact-js`/`wallet-sdk`/`testkit-js`, all pinned
to the mutually-compatible set npm resolved), not just tutorial snippets.
Two things in the docs turned out to be stale for this SDK version and are
already fixed here:

- `deployContract`/`findDeployedContract` take a `CompiledContract` binding
  (`CompiledContract.make('ageVerify', Contract).pipe(withVacantWitnesses,
  withCompiledFileAssets(zkConfigPath))`), not a bare `new Contract({})` —
  see `scripts/deploy.ts`.
- The wallet provider is `MidnightWalletProvider` from `@midnight-ntwrk/testkit-js`
  (built on `wallet-sdk`'s `WalletFacade`), not the older `@midnight-ntwrk/wallet`
  `WalletBuilder` — that package is a different, incompatible ledger
  generation from what `midnight-js-contracts` 4.1.1 expects.

## Getting to a deployed contract

```bash
npm install
npm run compile           # compact compile src/ageVerify.compact -> src/managed/ageVerify
# fill in root .env.example -> .env: MIDNIGHT_WALLET_SEED + MIDNIGHT_STORAGE_PASSWORD
# fund the seed's address at https://midnight-tmnight-preview.nethermind.dev/
# start a local proof server: docker run -p 6300:6300 midnightnetwork/proof-server
npm run deploy             # prints CONTRACT_ADDRESS
npm run test:roundtrip -- <CONTRACT_ADDRESS>
```

Once `test:roundtrip` passes, fill in `HANDOFF.md`'s checklist and address,
and ping Agents C/D — they're blocked on this per the integration checkpoints
(spec §7, hour 8).

## Design notes

- `commitment_id` is derived inside `enroll()` from `pubkeyHash` + a
  monotonic `Counter`, not chosen by the caller — so it can't be predicted
  or squatted before enrollment.
- `checkCommitment` never throws on an unknown id; it returns
  `{ isOver18: false, valid: false }` so Agent C can handle every response
  uniformly instead of catching contract errors.
- The birthdate itself never enters the contract — only the `isOver18`
  bool, per spec §0's scope cut. Swapping in real in-circuit date math is a
  roadmap item (spec §8), not a build target.
