// @ts-check
import {
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebaseConfig.js';
import { CHALLENGES_COLLECTION, CHALLENGE_TTL_MS } from './schema.js';

/**
 * Agent C's page calls this on load to mint a new challenge and get the QR
 * payload to render. Direct client SDK write, per spec §5 responsibility 1 —
 * no Cloud Function needed since Firestore rules are wide open for the demo.
 *
 * @param {string} relayWriteUrl - how the phone should reach this relay to
 *   respond (e.g. a deep link into this same Firestore project). Passed
 *   through into the QR payload untouched.
 * @returns {Promise<{ challengeId: string, nonce: string, qrPayload: import('./schema.js').QRPayload }>}
 */
export async function createChallenge(relayWriteUrl) {
  const challengeId = crypto.randomUUID();
  const nonce = crypto.randomUUID();
  const ref = doc(db, CHALLENGES_COLLECTION, challengeId);

  await setDoc(ref, {
    challenge_id: challengeId,
    created_at: serverTimestamp(),
    expires_at: Timestamp.fromMillis(Date.now() + CHALLENGE_TTL_MS),
    status: 'pending',
    nonce,
    commitment_id: null,
    pubkey_hash: null,
    signature: null,
    signed_payload: null,
  });

  return {
    challengeId,
    nonce,
    qrPayload: { challenge_id: challengeId, relay_write_url: relayWriteUrl, nonce },
  };
}

/**
 * Agent B's app calls this after signing the challenge, per spec §5
 * responsibility 2. Flips status to "completed".
 *
 * @param {string} challengeId
 * @param {{ commitment_id: string, pubkey_hash: string, signature: string, signed_payload: string }} response
 */
export async function respondToChallenge(challengeId, response) {
  const ref = doc(db, CHALLENGES_COLLECTION, challengeId);
  await updateDoc(ref, {
    commitment_id: response.commitment_id,
    pubkey_hash: response.pubkey_hash,
    signature: response.signature,
    signed_payload: response.signed_payload,
    status: 'completed',
  });
}

/**
 * Agent C's page calls this to watch a challenge doc for the phone's
 * response (Firestore onSnapshot, per spec §4 step 3).
 *
 * @param {string} challengeId
 * @param {(challenge: import('./schema.js').Challenge) => void} onUpdate
 * @returns {() => void} unsubscribe function
 */
export function listenForChallenge(challengeId, onUpdate) {
  const ref = doc(db, CHALLENGES_COLLECTION, challengeId);
  return onSnapshot(ref, (snap) => {
    const data = snap.data();
    if (data) onUpdate(/** @type {import('./schema.js').Challenge} */ (data));
  });
}

/**
 * ★ Design decision left for you (Jerry) — see chat for why this one
 * matters more than it looks: this is the exact string both the phone
 * (signer) and the browser (verifier) independently reconstruct. If the two
 * implementations don't produce byte-identical output, every signature
 * verification fails. Keep it deterministic: fixed field order, fixed
 * encoding, no whitespace-sensitive JSON.stringify() of an object with
 * unordered keys.
 *
 * Must bind at least: which challenge this is for + the anti-replay nonce.
 * Recommended: also bind pubkey_hash, so a captured signature can't be
 * replayed under a different key.
 *
 * @param {string} challengeId
 * @param {string} nonce
 * @param {string} pubkeyHash
 * @returns {string}
 */
export function buildSignedPayload(challengeId, nonce, pubkeyHash) {
  // TODO(jerry): construct the deterministic string that gets ECDSA-signed
  // on the phone and re-derived here on the verifier side.
  throw new Error('buildSignedPayload not implemented yet');
}
