import type { CheckCommitmentResult } from "../types";

const CONTRACT_ADDRESS = import.meta.env.VITE_MIDNIGHT_CONTRACT_ADDRESS;
// Agent A's contract only takes real calls (checkCommitment submits a tx via
// callTx, it isn't a plain read) through its Node-side wallet/proving stack —
// there's no browser-embeddable MidnightJS path for that. Agent A exposes a
// small local HTTP bridge (contract-agent-a/scripts/bridge-server.ts) that
// holds that stack and forwards calls to the real deployed contract.
const BRIDGE_URL = import.meta.env.VITE_MIDNIGHT_BRIDGE_URL ?? "http://127.0.0.1:7469";

const isContractConfigured = Boolean(CONTRACT_ADDRESS);

/**
 * Calls Agent A's checkCommitment(commitment_id, pubkey_hash) on the
 * deployed Midnight contract, via the local bridge server. Falls back to a
 * deterministic stub when no contract address is configured, so Agent C
 * can still build/demo the rest of the flow independently (spec §4 "First
 * hour") without the bridge running.
 */
export async function checkCommitment(
  commitment_id: string,
  pubkey_hash: string
): Promise<CheckCommitmentResult> {
  if (isContractConfigured) {
    const res = await fetch(`${BRIDGE_URL}/check-commitment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commitment_id, pubkey_hash })
    });
    if (!res.ok) {
      throw new Error(`Bridge check-commitment failed: ${res.status} ${await res.text()}`);
    }
    return (await res.json()) as CheckCommitmentResult;
  }

  return stubCheckCommitment(commitment_id, pubkey_hash);
}

/**
 * Deterministic stub: any commitment_id containing "under18" fails the age
 * check, any commitment_id containing "badkey" fails the pubkey binding
 * check, everything else passes. Lets the demo exercise all three UI states
 * (unlocked / underage / invalid) without a live contract.
 */
async function stubCheckCommitment(
  commitment_id: string,
  _pubkey_hash: string
): Promise<CheckCommitmentResult> {
  await new Promise((r) => setTimeout(r, 300));
  if (commitment_id.includes("badkey")) {
    return { isOver18: true, valid: false };
  }
  if (commitment_id.includes("under18")) {
    return { isOver18: false, valid: true };
  }
  return { isOver18: true, valid: true };
}

export { isContractConfigured };
