// @ts-check
import { initializeApp } from 'firebase/app';
import { getFirestore, initializeFirestore } from 'firebase/firestore';

// Values come from the shared root .env.example — whoever creates the real
// Firebase project fills these in and everyone else pulls the same file.
const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN,
  projectId: process.env.FIREBASE_PROJECT_ID,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);

// If FIRESTORE_EMULATOR_HOST is set (e.g. "127.0.0.1:8080"), route all reads/
// writes to the local emulator instead of production. This is what lets
// Agent B/C build against this relay before a real Firebase project exists.
// initializeFirestore (rather than getFirestore + connectFirestoreEmulator)
// is required here because the Node gRPC transport needs `host`/`ssl` set
// up front, not switched after the fact.
export const db = process.env.FIRESTORE_EMULATOR_HOST
  ? initializeFirestore(app, {
      host: process.env.FIRESTORE_EMULATOR_HOST,
      ssl: false,
    })
  : getFirestore(app);
