import type { ChallengeDoc, CheckCommitmentResult, UnlockDecision } from "../types";

/**
 * The unlock policy: given everything this page knows about a completed
 * challenge, decide whether to swap blocked -> unlocked and what to tell
 * the user if not. This is the actual security/UX policy of the demo —
 * see TODO below.
 *
 * @param challenge      the Firestore doc once status === "completed"
 * @param sigValid       true only if ALL of: signed_payload matches this
 *                       session's challenge_id+nonce (replay guard),
 *                       sha256(pubkey_spki_b64) matches the claimed
 *                       pubkey_hash (key-binding guard), and the ECDSA
 *                       signature itself verifies. See App.tsx handleResponse.
 * @param commitmentResult  result of contract.checkCommitment()
 */
export function decideUnlock(
  _challenge: ChallengeDoc,
  sigValid: boolean,
  commitmentResult: CheckCommitmentResult
): UnlockDecision {
  // TODO(you): this is the actual policy the demo enforces — worth owning.
  //
  // Things to decide, in whatever order/priority you think tells the best
  // story on stage:
  //   - Is `new Date() > new Date(challenge.expires_at)` checked here, or
  //     does the relay/UI handle expiry separately? (spec doesn't say)
  //   - Does an invalid signature get a different message than an invalid
  //     commitment binding (stolen commitment_id, spec §2) or than
  //     underage? Distinct messages make for a better demo of *why* it's
  //     safe, but a single generic "verification failed" is more secure
  //     (doesn't leak which check failed to an attacker probing the page).
  //   - All three of {sigValid, commitmentResult.valid, commitmentResult.isOver18}
  //     must hold for `unlocked: true` — that part isn't optional, just the
  //     messaging/ordering is.
  //
  // Placeholder below unlocks correctly but gives one flat failure message.
  // Replace with your own — 5-10 lines is plenty.
  const unlocked = sigValid && commitmentResult.valid && commitmentResult.isOver18;
  return {
    unlocked,
    reason: unlocked ? "verified" : "verification failed",
  };
}
