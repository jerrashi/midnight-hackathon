// Proves the relay's create -> respond -> listen cycle works before Agent B
// or Agent C build against it. Run against the local emulator:
//
//   npm run emulators            (in one terminal)
//   npm run test:roundtrip       (in another)

// Static imports are hoisted above top-level code in ES modules, so env
// vars must be set BEFORE importing relayClient.js (which reads them at
// module-init time via firebaseConfig.js) — hence the dynamic import below.
if (!process.env.FIRESTORE_EMULATOR_HOST) {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
}
if (!process.env.FIREBASE_PROJECT_ID) {
  process.env.FIREBASE_PROJECT_ID = 'midnight-age-verify-dev';
}

const { createChallenge, respondToChallenge, listenForChallenge } = await import('../src/relayClient.js');

async function main() {
  console.log('1. Creating challenge (simulating Agent C page load)...');
  const { challengeId, nonce, qrPayload } = await createChallenge('https://example.com/relay');
  console.log('   challenge_id:', challengeId);
  console.log('   QR payload:', qrPayload);

  const responseArrived = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('timed out waiting for response')), 10_000);
    const unsubscribe = listenForChallenge(challengeId, (challenge) => {
      if (challenge.status === 'completed') {
        clearTimeout(timeout);
        unsubscribe();
        resolve(challenge);
      }
    });
  });

  console.log('2. Listening for response (simulating Agent C onSnapshot)...');

  // Simulate Agent B's phone posting a signed response. Real signature
  // bytes come from buildSignedPayload() + Secure Enclave once that's wired
  // up on the iOS side.
  setTimeout(async () => {
    console.log('3. Responding to challenge (simulating Agent B phone POST)...');
    await respondToChallenge(challengeId, {
      commitment_id: 'commit-fake-123',
      pubkey_hash: 'pubkeyhash-fake-abc',
      signature: 'signature-fake-bytes',
      signed_payload: `${challengeId}|${nonce}|pubkeyhash-fake-abc`,
    });
  }, 500);

  const finalDoc = await responseArrived;
  console.log('4. Verifier observed completed challenge:', finalDoc);
  console.log('\nRound trip OK.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Round trip FAILED:', err);
  process.exit(1);
});
