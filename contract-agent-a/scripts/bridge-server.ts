// HTTP bridge for Agent B (iOS) and Agent C (browser) — neither can run
// testkit-js/MidnightJS directly (no Node runtime on iOS, and checkCommitment
// submits a transaction via callTx, which needs the wallet's proving/signing
// stack, not just a read). This process holds one long-lived wallet/contract
// connection and exposes it over plain HTTP so both can call the real
// deployed contract without embedding MidnightJS themselves.
//
// Usage: npm run bridge -- <contractAddress>
// POST /enroll            { isOver18: boolean, pubkey_hash: "0x"+64hex } -> { commitment_id }
// POST /check-commitment  { commitment_id: "0x"+64hex, pubkey_hash: "0x"+64hex } -> { isOver18, valid }

import http from 'node:http';
import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/compact-js';
import { findDeployedContract } from '@midnight-ntwrk/midnight-js-contracts';
import { buildProviders, logger, ageVerifyPrivateStateId } from './providers.js';
import { Contract as AgeVerifyContract } from '../src/managed/ageVerify/contract/index.js';

const zkConfigPath = new URL('../src/managed/ageVerify', import.meta.url).pathname;
const PORT = Number(process.env.BRIDGE_PORT ?? 7469);

function bytes32FromHex(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (clean.length !== 64) {
    throw new Error(`Expected 32-byte hex (64 chars), got ${clean.length} chars`);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function hexFromBytes32(bytes: Uint8Array): string {
  return '0x' + Buffer.from(bytes).toString('hex');
}

async function readJsonBody(req: http.IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function send(res: http.ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    // Hackathon shortcut: open CORS so Agent C's page (different port) can
    // call this directly. Same posture as Agent D's open Firestore rules.
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(json);
}

async function main() {
  const contractAddress = process.argv[2] ?? process.env.CONTRACT_ADDRESS;
  if (!contractAddress) {
    throw new Error('Usage: bridge-server.ts <contractAddress> (or set CONTRACT_ADDRESS)');
  }

  const { providers, stop } = await buildProviders();

  const compiledContract = CompiledContract.make('ageVerify', AgeVerifyContract).pipe(
    CompiledContract.withVacantWitnesses,
    CompiledContract.withCompiledFileAssets(zkConfigPath)
  );

  const contract = await findDeployedContract(providers, {
    contractAddress,
    compiledContract,
    privateStateId: ageVerifyPrivateStateId,
    initialPrivateState: {}
  });

  logger.info(`Bridge server ready — contract ${contractAddress}`);

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      send(res, 204, {});
      return;
    }

    (async () => {
      if (req.method === 'POST' && req.url === '/enroll') {
        const body = await readJsonBody(req);
        const pubkeyHash = bytes32FromHex(body.pubkey_hash);
        const tx = await contract.callTx.enroll(Boolean(body.isOver18), pubkeyHash);
        const commitmentId = hexFromBytes32(tx.private.result);
        logger.info(`enroll -> ${commitmentId}`);
        send(res, 200, { commitment_id: commitmentId });
        return;
      }

      if (req.method === 'POST' && req.url === '/check-commitment') {
        const body = await readJsonBody(req);
        const commitmentId = bytes32FromHex(body.commitment_id);
        const pubkeyHash = bytes32FromHex(body.pubkey_hash);
        const tx = await contract.callTx.checkCommitment(commitmentId, pubkeyHash);
        const result = tx.private.result as { isOver18: boolean; valid: boolean };
        logger.info(result, 'check-commitment ->');
        send(res, 200, result);
        return;
      }

      send(res, 404, { error: 'not found' });
    })().catch((err) => {
      logger.error(err, 'Bridge request failed');
      send(res, 500, { error: String(err?.message ?? err) });
    });
  });

  server.listen(PORT, () => {
    logger.info(`Listening on http://127.0.0.1:${PORT}`);
  });

  process.on('SIGINT', async () => {
    await stop();
    process.exit(0);
  });
}

main().catch((err) => {
  logger.error(err, 'Bridge server failed to start');
  process.exit(1);
});
