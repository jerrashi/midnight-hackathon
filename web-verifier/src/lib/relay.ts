import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore";
import type { ChallengeDoc } from "../types";

const CHALLENGE_TTL_MS = 2 * 60 * 1000;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const isFirebaseConfigured = Boolean(firebaseConfig.projectId && firebaseConfig.apiKey);

let app: FirebaseApp | undefined;
let db: Firestore | undefined;
if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
}

function newChallengeId(): string {
  return crypto.randomUUID();
}

function newNonce(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/**
 * Creates a new challenge and returns the doc + QR payload fields.
 * Falls back to an in-memory dev-mode challenge (no Firebase project
 * required) so this page is demoable standalone, per spec §4 "First hour".
 */
export async function createChallenge(): Promise<ChallengeDoc> {
  const challenge_id = newChallengeId();
  const created = new Date();
  const doc_: ChallengeDoc = {
    challenge_id,
    created_at: created.toISOString(),
    expires_at: new Date(created.getTime() + CHALLENGE_TTL_MS).toISOString(),
    status: "pending",
    commitment_id: null,
    pubkey_hash: null,
    signature: null,
    signed_payload: null,
    pubkey_spki_b64: null,
  };

  if (db) {
    await setDoc(doc(db, "challenges", challenge_id), {
      ...doc_,
      created_at: serverTimestamp(),
    });
  } else {
    devStore.set(challenge_id, doc_);
  }

  return doc_;
}

/** Subscribes to a challenge doc's updates. Returns an unsubscribe fn. */
export function subscribeToChallenge(
  challenge_id: string,
  onUpdate: (doc: ChallengeDoc) => void
): () => void {
  if (db) {
    return onSnapshot(doc(db, "challenges", challenge_id), (snap) => {
      const data = snap.data();
      if (data) onUpdate(data as ChallengeDoc);
    });
  }
  return subscribeDevStore(challenge_id, onUpdate);
}

export function relayWriteUrl(challenge_id: string): string {
  if (firebaseConfig.projectId) {
    return `firestore://${firebaseConfig.projectId}/challenges/${challenge_id}`;
  }
  return `devmode://challenges/${challenge_id}`;
}

export { newNonce, isFirebaseConfigured };

// ---- Dev-mode in-memory store (no Firebase project configured) ----
// Lets Agent C build/demo the page before Agent D's Firestore project
// exists, per spec §4 "don't block on Agent D's relay existing yet".

const devStore = new Map<string, ChallengeDoc>();
const devListeners = new Map<string, Set<(doc: ChallengeDoc) => void>>();

function subscribeDevStore(
  challenge_id: string,
  onUpdate: (doc: ChallengeDoc) => void
): () => void {
  let set = devListeners.get(challenge_id);
  if (!set) {
    set = new Set();
    devListeners.set(challenge_id, set);
  }
  set.add(onUpdate);
  const existing = devStore.get(challenge_id);
  if (existing) onUpdate(existing);

  return () => {
    devListeners.get(challenge_id)?.delete(onUpdate);
  };
}

/** Exposed for the dev-mode "simulate phone response" demo button. */
export function devModeRespond(challenge_id: string, patch: Partial<ChallengeDoc>) {
  const current = devStore.get(challenge_id);
  if (!current) return;
  const updated: ChallengeDoc = { ...current, ...patch };
  devStore.set(challenge_id, updated);
  devListeners.get(challenge_id)?.forEach((fn) => fn(updated));
}
