import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  createChallenge,
  subscribeToChallenge,
  relayWriteUrl,
  newNonce,
  isFirebaseConfigured,
  devModeRespond,
} from "./lib/relay";
import { checkCommitment } from "./lib/contract";
import { verifyEcdsaP256, sha256Hex } from "./lib/verifySignature";
import { devSignPayload } from "./lib/devSign";
import { decideUnlock } from "./lib/policy";
import type { ChallengeDoc, QrPayload, UnlockDecision } from "./types";
import "./App.css";

// Simulate buttons fabricate a valid signed response without a real phone —
// only ever expose them in `vite dev`, and only opt-in for a deployed demo
// build via this explicit flag, never implicitly from missing Firebase
// config (a misconfigured prod deploy must not ship a self-unlock button).
const DEV_SIMULATOR_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEV_SIMULATOR === "true";

type PageState =
  | { phase: "loading" }
  | { phase: "blocked"; challenge: ChallengeDoc; qr: QrPayload }
  | { phase: "verifying"; challenge: ChallengeDoc }
  | { phase: "unlocked"; decision: UnlockDecision }
  | { phase: "denied"; decision: UnlockDecision }
  | { phase: "expired" }
  | { phase: "error"; message: string };

function App() {
  const [state, setState] = useState<PageState>({ phase: "loading" });
  const qrRef = useRef<QrPayload | undefined>(undefined);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let expiryTimer: number | undefined;

    async function start() {
      try {
        const challenge = await createChallenge();
        const qr: QrPayload = {
          challenge_id: challenge.challenge_id,
          relay_write_url: relayWriteUrl(challenge.challenge_id),
          nonce: newNonce(),
        };
        qrRef.current = qr;
        setState({ phase: "blocked", challenge, qr });

        const expiresInMs = new Date(challenge.expires_at).getTime() - Date.now();
        expiryTimer = window.setTimeout(() => {
          setState((prev) => (prev.phase === "blocked" ? { phase: "expired" } : prev));
        }, Math.max(0, expiresInMs));

        unsubscribe = subscribeToChallenge(challenge.challenge_id, async (doc) => {
          if (doc.status !== "completed") return;
          setState({ phase: "verifying", challenge: doc });
          await handleResponse(doc);
        });
      } catch (err) {
        setState({ phase: "error", message: (err as Error).message });
      }
    }

    async function handleResponse(challenge: ChallengeDoc) {
      try {
        if (new Date() > new Date(challenge.expires_at)) {
          setState({ phase: "expired" });
          return;
        }
        if (
          !challenge.signature ||
          !challenge.signed_payload ||
          !challenge.commitment_id ||
          !challenge.pubkey_hash
        ) {
          setState({ phase: "error", message: "Response missing required fields" });
          return;
        }

        // Signature replay guard: the response must be signed over exactly
        // this session's challenge_id + nonce + pubkey_hash, not just *some*
        // validly-signed payload — otherwise a signature captured from a
        // different (or earlier) challenge, or under a different key, could
        // be replayed here. Pipe-delimited 3-field format is Agent D's
        // buildSignedPayload() (firebase-relay/src/relayClient.js), which
        // mirrors Agent B's Swift SignedPayload.canonicalString — all three
        // sides must stay byte-identical.
        const expectedPayload =
          qrRef.current && challenge.pubkey_hash
            ? `${qrRef.current.challenge_id}|${qrRef.current.nonce}|${challenge.pubkey_hash}`
            : undefined;
        const payloadMatchesThisChallenge = challenge.signed_payload === expectedPayload;

        // Key-binding check: verifyEcdsaP256 only proves the signature was
        // made by *some* key — without confirming that key hashes to the
        // pubkey_hash being claimed, an attacker could sign with their own
        // key and claim someone else's (non-secret) pubkey_hash/commitment_id,
        // and checkCommitment would still report valid (it only compares
        // hashes, it can't tell whose key actually signed this response).
        const pubkeyHashMatches = challenge.pubkey_spki_b64
          ? (await sha256Hex(challenge.pubkey_spki_b64)) === challenge.pubkey_hash
          : false;

        const sigValid =
          payloadMatchesThisChallenge &&
          pubkeyHashMatches &&
          challenge.pubkey_spki_b64
            ? await verifyEcdsaP256(
                challenge.signed_payload,
                challenge.signature,
                challenge.pubkey_spki_b64
              )
            : false;

        const commitmentResult = await checkCommitment(
          challenge.commitment_id,
          challenge.pubkey_hash
        );

        const decision = decideUnlock(challenge, sigValid, commitmentResult);
        setState(decision.unlocked ? { phase: "unlocked", decision } : { phase: "denied", decision });
      } catch (err) {
        setState({ phase: "error", message: (err as Error).message });
      }
    }

    start();
    return () => {
      unsubscribe?.();
      if (expiryTimer) window.clearTimeout(expiryTimer);
    };
  }, []);

  return (
    <div className="page">
      <header className="site-header">
        <span className="brand">Midnight Nightclub Demo</span>
        <span className={`gate-pill ${state.phase === "unlocked" ? "pill-open" : "pill-locked"}`}>
          {state.phase === "unlocked" ? "18+ verified" : "age-gated"}
        </span>
      </header>

      <main className="content">
        {state.phase === "unlocked" ? <UnlockedContent /> : <BlockedContent state={state} />}
      </main>
    </div>
  );
}

function UnlockedContent() {
  return (
    <section className="unlocked">
      <h1>Welcome in.</h1>
      <p>Your age was verified with a zero-knowledge proof — no ID, no birthdate, no database.</p>
    </section>
  );
}

function BlockedContent({ state }: { state: PageState }) {
  return (
    <section className="blocked">
      <h1>This content is 18+</h1>
      <p className="sub">Scan with the Midnight Age Verify app to continue.</p>

      {state.phase === "loading" && <p>Setting up a verification challenge…</p>}

      {state.phase === "blocked" && (
        <>
          <div className="qr-wrap">
            <QRCodeSVG value={JSON.stringify(state.qr)} size={220} />
          </div>
          {!isFirebaseConfigured && (
            <p className="dev-banner-inert">
              Dev mode: no Firebase project configured, using an in-memory relay.
              {!DEV_SIMULATOR_ENABLED && " Run `npm run dev` locally to use the simulate-phone buttons."}
            </p>
          )}
          {DEV_SIMULATOR_ENABLED && (
            <div className="dev-banner">
              <p>Simulate a phone response (dev/demo only):</p>
              <div className="dev-buttons">
                <button onClick={() => simulatePhone(state.qr, "ok")}>Simulate: adult, valid</button>
                <button onClick={() => simulatePhone(state.qr, "under18")}>Simulate: underage</button>
                <button onClick={() => simulatePhone(state.qr, "badkey")}>Simulate: stolen commitment</button>
              </div>
            </div>
          )}
        </>
      )}

      {state.phase === "verifying" && <p>Verifying signature and proof…</p>}

      {state.phase === "denied" && <p className="denied">Blocked: {state.decision.reason}</p>}

      {state.phase === "expired" && <p className="denied">Challenge expired. Refresh to try again.</p>}

      {state.phase === "error" && <p className="denied">Error: {state.message}</p>}
    </section>
  );
}

/** Dev-mode only: fabricates a phone response without a real iOS app. */
async function simulatePhone(qr: QrPayload, scenario: "ok" | "under18" | "badkey") {
  const commitment_id =
    scenario === "under18" ? "commit-under18-demo" : scenario === "badkey" ? "commit-badkey-demo" : "commit-ok-demo";
  // Signs the same challenge_id|nonce|pubkey_hash payload a real phone would
  // sign from the scanned QR, so this exercises the replay/binding checks above too.
  const signed = await devSignPayload(qr.challenge_id, qr.nonce);
  devModeRespond(qr.challenge_id, {
    status: "completed",
    commitment_id,
    ...signed,
  });
}

export default App;
