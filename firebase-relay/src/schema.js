// @ts-check
// Source of truth for the relay's Firestore schema and QR payload shape.
// Agent B (iOS) and Agent C (web) should treat this file as the spec —
// mirror these exact field names/types in Swift/TS, don't rename anything.

/**
 * @typedef {'pending' | 'completed' | 'expired'} ChallengeStatus
 *
 * @typedef {Object} Challenge
 * @property {string} challenge_id
 * @property {import('firebase/firestore').Timestamp} created_at
 * @property {import('firebase/firestore').Timestamp} expires_at
 * @property {ChallengeStatus} status
 * @property {string} nonce                 // anti-replay, also embedded in the QR payload
 * @property {string | null} commitment_id  // filled in by phone on response
 * @property {string | null} pubkey_hash    // filled in by phone on response
 * @property {string | null} signature      // filled in by phone on response
 * @property {string | null} signed_payload // exact bytes that were signed, for the verifier to re-check
 * @property {string | null} pubkey_spki_b64 // base64 DER SubjectPublicKeyInfo (P-256) — pubkey_hash
 *   alone can't be used to verify a signature (it's a one-way digest), so the phone also sends the
 *   raw public key; the verifier hashes it locally to confirm it matches pubkey_hash before trusting it.
 *
 * @typedef {Object} QRPayload
 * @property {string} challenge_id
 * @property {string} relay_write_url  // where the phone should write its response (see README)
 * @property {string} nonce
 */

export const CHALLENGES_COLLECTION = 'challenges';

/** Matches spec §5: expires_at = created_at + 2 minutes. */
export const CHALLENGE_TTL_MS = 2 * 60 * 1000;

export {};
