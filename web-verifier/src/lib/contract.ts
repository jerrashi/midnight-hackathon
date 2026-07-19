import type { CheckCommitmentResult } from "../types";

const CONTRACT_ADDRESS = import.meta.env.VITE_MIDNIGHT_CONTRACT_ADDRESS;
const RPC_URL = import.meta.env.VITE_MIDNIGHT_RPC_URL;

const isContractConfigured = Boolean(CONTRACT_ADDRESS && RPC_URL);

/**
 * Calls Agent A's checkCommitment(commitment_id, pubkey_hash) on the
 * deployed Midnight contract. Until Agent A hands off a contract address
 * (spec §7, hour 8) this falls back to a deterministic stub so Agent C
 * can build/demo the rest of the flow independently (spec §4 "First hour").
 *
 * Swap-in point: once MidnightJS + the real ABI are available, replace
 * the stub branch below with the actual contract call.
 */
export async function checkCommitment(
  commitment_id: string,
  pubkey_hash: string
): Promise<CheckCommitmentResult> {
  if (isContractConfigured) {
    // TODO(Agent A handoff): call the deployed contract via MidnightJS.
    // const client = getMidnightClient(RPC_URL);
    // return client.contract(CONTRACT_ADDRESS).checkCommitment(commitment_id, pubkey_hash);
    throw new Error(
      "Midnight contract configured but MidnightJS call not yet wired up — " +
        "pending Agent A's ABI handoff."
    );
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
