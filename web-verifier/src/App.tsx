import { useEffect, useState } from "react";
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
import { verifyEcdsaP256 } from "./lib/verifySignature";
import { devSignPayload } from "./lib/devSign";
import { decideUnlock } from "./lib/policy";
import type { ChallengeDoc, QrPayload, UnlockDecision } from "./types";
import "./App.css";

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

        // See types.ts pubkey_spki_b64 doc comment: verifying the signature
        // needs the raw public key, not just its hash. Until Agent B/D add
        // that field, treat the signature as unverified (fail closed).
        const sigValid = challenge.pubkey_spki_b64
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
            <div className="dev-banner">
              <p>Dev mode: no Firebase project configured, using an in-memory relay.</p>
              <div className="dev-buttons">
                <button onClick={() => simulatePhone(state.challenge, "ok")}>Simulate: adult, valid</button>
                <button onClick={() => simulatePhone(state.challenge, "under18")}>Simulate: underage</button>
                <button onClick={() => simulatePhone(state.challenge, "badkey")}>Simulate: stolen commitment</button>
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
async function simulatePhone(challenge: ChallengeDoc, scenario: "ok" | "under18" | "badkey") {
  const commitment_id =
    scenario === "under18" ? "commit-under18-demo" : scenario === "badkey" ? "commit-badkey-demo" : "commit-ok-demo";
  const signed = await devSignPayload(`${challenge.challenge_id}:demo-nonce`);
  devModeRespond(challenge.challenge_id, {
    status: "completed",
    commitment_id,
    ...signed,
  });
}

export default App;
