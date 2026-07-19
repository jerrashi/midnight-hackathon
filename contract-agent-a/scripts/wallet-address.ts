// Prints the unshielded (tNIGHT) address for MIDNIGHT_WALLET_SEED, so you
// can paste it into the testnet faucet before running `npm run deploy`.
// Doesn't need the proof server — only a reachable indexer.
//
// Usage: npm run wallet:address

import 'dotenv/config';
import { WebSocket } from 'ws';
import { firstValueFrom } from 'rxjs';
import { setNetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import { MidnightWalletProvider, type EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import { UnshieldedAddress } from '@midnight-ntwrk/wallet-sdk';
import { logger } from './providers.js';

(globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = WebSocket;

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
};

async function main() {
  const networkId = process.env.MIDNIGHT_NETWORK_ID ?? 'preview';
  setNetworkId(networkId);

  const env: EnvironmentConfiguration = {
    walletNetworkId: networkId,
    networkId,
    indexer: required('MIDNIGHT_INDEXER_URL'),
    indexerWS: required('MIDNIGHT_INDEXER_WS_URL'),
    node: process.env.MIDNIGHT_NODE_URL ?? '',
    nodeWS: process.env.MIDNIGHT_NODE_URL?.replace(/^http/, 'ws') ?? '',
    // Not needed just to derive an address.
    proofServer: process.env.MIDNIGHT_PROOF_SERVER_URL ?? 'http://127.0.0.1:6300',
    faucet: process.env.MIDNIGHT_FAUCET_URL
  };

  const walletProvider = await MidnightWalletProvider.build(logger, env, required('MIDNIGHT_WALLET_SEED'));
  try {
    await walletProvider.start(false); // false = don't block waiting for funds
    const state = await firstValueFrom(walletProvider.wallet.state());
    const address = UnshieldedAddress.codec.encode(networkId, state.unshielded.address).asString();
    logger.info(`Fund this address at the faucet: ${address}`);
  } finally {
    await walletProvider.stop();
  }
}

main().catch((err) => {
  logger.error(err, 'Could not derive wallet address');
  process.exit(1);
});
