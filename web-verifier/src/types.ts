// Shared schema types — mirror midnight-age-verify-spec.md §5 (Agent D) and §2 (Agent A).
// Keep these in sync with Agent D's Firestore rules and Agent B's app payloads.

export type ChallengeStatus = "pending" | "completed" | "expired";

/** Firestore doc: challenges/{challenge_id} */
export interface ChallengeDoc {
  challenge_id: string;
  created_at: string; // ISO 8601 UTC
  expires_at: string; // ISO 8601 UTC, created_at + 2 minutes
  status: ChallengeStatus;
  commitment_id: string | null;
  pubkey_hash: string | null;
  signature: string | null; // base64, ECDSA P-256 over signed_payload
  signed_payload: string | null;
  /**
   * NOT in the original spec §5 table. The spec asks the verifier to do a
   * "standard ECDSA verify, public key recoverable from the signature/
   * pubkey_hash mapping" — but pubkey_hash is a SHA-256 digest, which is
   * one-way, and P-256 ECDSA signatures don't carry recovery bits by
   * default. There is no way to get from a hash back to a public key.
   * The phone has the raw public key at signing time (it just derived
   * pubkey_hash from it), so the simplest fix is: have it post the raw
   * public key too. The verifier hashes it locally to confirm it matches
   * pubkey_hash, then uses it directly to verify the signature.
   * Flagged for Agent B/D — added here so this client can work once they
   * add the field; safe to ignore (treated as absent) until then.
   */
  pubkey_spki_b64?: string | null; // base64 DER SubjectPublicKeyInfo, P-256
}

/** QR payload — what Agent C encodes, what Agent B's app scans. */
export interface QrPayload {
  challenge_id: string;
  relay_write_url: string;
  nonce: string;
}

/** Agent A's checkCommitment(commitment_id, pubkey_hash) response. */
export interface CheckCommitmentResult {
  isOver18: boolean;
  valid: boolean;
}

/** Outcome of this page's local unlock decision — see lib/policy.ts. */
export interface UnlockDecision {
  unlocked: boolean;
  reason: string;
}
