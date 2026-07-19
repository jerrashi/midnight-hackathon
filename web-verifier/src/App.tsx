import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  createChallenge,
  subscribeToChallenge,
  relayWriteUrl,
  newNonce,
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
        // be replayed here.
        const expectedPayload =
          qrRef.current && challenge.pubkey_hash
            ? `${qrRef.current.challenge_id}|${qrRef.current.nonce}|${challenge.pubkey_hash}`
            : undefined;
        const payloadMatchesThisChallenge = challenge.signed_payload === expectedPayload;

        // Key-binding check: verifyEcdsaP256 only proves the signature was
        // made by *some* key — without confirming that key hashes to the
        // pubkey_hash being claimed, an attacker could sign with their own
        // key and claim someone else's commitment_id.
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

  const isUnlocked = state.phase === "unlocked";

  return (
    <div className="page">
      <header className="site-header">
        <span className="brand">🌑 Midnight Demo</span>
        <span className={`gate-pill ${isUnlocked ? "pill-open" : "pill-locked"}`}>
          {isUnlocked ? "✓ 18+ verified" : "🔒 age-gated"}
        </span>
      </header>

      <main className="content">
        {isUnlocked ? <UnlockedContent /> : <BlockedContent state={state} />}
      </main>
    </div>
  );
}

function UnlockedContent() {
  return (
    <section className="unlocked">
      <div className="unlocked-badge">✓ Age verified with ZK proof</div>
      <h1>You're in.</h1>
      <p className="unlocked-sub">
        Your ID stayed on your phone — only a zero-knowledge proof was shared.
      </p>

      <div className="unlocked-content">
        <h2>Age-restricted content</h2>
        <div className="content-items">
          <div className="content-item">
            <span className="content-item-emoji">🍺</span>
            Alcohol &amp; bar reservations
          </div>
          <div className="content-item">
            <span className="content-item-emoji">🎰</span>
            Online gambling &amp; betting
          </div>
          <div className="content-item">
            <span className="content-item-emoji">🔞</span>
            Adult content platforms
          </div>
          <div className="content-item">
            <span className="content-item-emoji">📱</span>
            Age-restricted social media
          </div>
        </div>
      </div>

      <button className="refresh-btn" onClick={() => window.location.reload()}>
        Start a new session
      </button>
    </section>
  );
}

function BlockedContent({ state }: { state: PageState }) {
  return (
    <section className="blocked">
      <span className="lock-icon">🔞</span>
      <h1>18+ Only</h1>
      <p className="sub">
        Scan the QR code with the Age Verify app.<br />
        Your ID never leaves your phone.
      </p>

      {state.phase === "loading" && (
        <>
          <div className="spinner" />
          <p className="status-msg">Setting up challenge…</p>
        </>
      )}

      {state.phase === "blocked" && (
        <>
          <div className="qr-wrap">
            <QRCodeSVG value={JSON.stringify(state.qr)} size={200} />
          </div>
          <p className="privacy-note">
            🔐 ZK proof via Midnight · no ID stored · no database of users
          </p>

          {DEV_SIMULATOR_ENABLED && (
            <div className="demo-panel">
              <p className="demo-panel-label">Demo — simulate phone response</p>
              <div className="demo-buttons">
                <button
                  id="sim-adult"
                  className="demo-btn demo-btn-primary"
                  onClick={() => simulatePhone(state.qr, "ok")}
                >
                  ✓ Adult (18+) — unlock
                </button>
                <button
                  id="sim-underage"
                  className="demo-btn demo-btn-secondary"
                  onClick={() => simulatePhone(state.qr, "under18")}
                >
                  ✗ Underage — stay blocked
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {state.phase === "verifying" && (
        <>
          <div className="spinner" />
          <p className="status-msg">Verifying ZK proof…</p>
        </>
      )}

      {state.phase === "denied" && (
        <>
          <p className="denied-msg">✗ Access denied — {state.decision.reason}</p>
          <button className="refresh-btn" onClick={() => window.location.reload()}>
            Try again
          </button>
        </>
      )}

      {state.phase === "expired" && (
        <>
          <p className="denied-msg">Challenge expired.</p>
          <button className="refresh-btn" onClick={() => window.location.reload()}>
            Refresh
          </button>
        </>
      )}

      {state.phase === "error" && (
        <>
          <p className="denied-msg">Error: {state.message}</p>
          <button className="refresh-btn" onClick={() => window.location.reload()}>
            Refresh
          </button>
        </>
      )}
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
