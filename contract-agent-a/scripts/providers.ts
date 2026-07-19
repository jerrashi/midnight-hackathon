// Shared provider wiring for talking to Midnight testnet.
//
// Values come from env (see root .env.example). Verified against the
// installed SDK version set (midnight-js-* 4.1.1, wallet-sdk 1.1.0,
// testkit-js 4.1.1 — these are the versions npm actually resolved, not
// the newest ones the docs happen to show) rather than assumed from
// tutorial snippets alone.

import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import pino from 'pino';
import { setNetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { MidnightWalletProvider, type EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import type { MidnightProviders, PrivateStateId } from '@midnight-ntwrk/midnight-js-types';
import { waitForFundedWallet } from './wallet-sync.js';

// The indexer's GraphQL subscriptions need a WebSocket global under Node.
(globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = WebSocket;

export const logger = pino({ level: 'info', transport: { target: 'pino-pretty' } });

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
};

export type AgeVerifyCircuits = 'enroll' | 'checkCommitment';
export const ageVerifyPrivateStateId: PrivateStateId = 'ageVerifyPrivateState';
export type AgeVerifyProviders = MidnightProviders<AgeVerifyCircuits, PrivateStateId, Record<string, never>>;

const zkConfigPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'managed', 'ageVerify');

// Constructs the MidnightProviders bundle expected by deployContract /
// findDeployedContract. Requires the full testnet env block from
// .env.example (indexer, node, proof server, wallet seed) plus a storage
// password for the local encrypted private-state store.
export type BuiltProviders = {
  readonly providers: AgeVerifyProviders;
  readonly stop: () => Promise<void>;
};

export async function buildProviders(): Promise<BuiltProviders> {
  const networkId = process.env.MIDNIGHT_NETWORK_ID ?? 'preview';
  setNetworkId(networkId);

  const env: EnvironmentConfiguration = {
    walletNetworkId: networkId,
    networkId,
    indexer: required('MIDNIGHT_INDEXER_URL'),
    indexerWS: required('MIDNIGHT_INDEXER_WS_URL'),
    node: required('MIDNIGHT_NODE_URL'),
    nodeWS: process.env.MIDNIGHT_NODE_WS_URL ?? required('MIDNIGHT_NODE_URL').replace(/^http/, 'ws'),
    proofServer: required('MIDNIGHT_PROOF_SERVER_URL'),
    faucet: process.env.MIDNIGHT_FAUCET_URL
  };

  const walletProvider = await MidnightWalletProvider.build(logger, env, required('MIDNIGHT_WALLET_SEED'));
  // Not walletProvider.start(true) — that waits for sync with a hardcoded
  // 90s timeout (testkit-js), too short for a wallet's first shielded scan
  // on a live testnet. waitForFundedWallet() does the same wait plus DUST
  // registration, with a longer configurable timeout.
  await walletProvider.start(false);
  await waitForFundedWallet(walletProvider);

  const zkConfigProvider = new NodeZkConfigProvider<AgeVerifyCircuits>(zkConfigPath);

  const providers: AgeVerifyProviders = {
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName: 'age-verify-private-state',
      signingKeyStoreName: 'age-verify-private-state-signing-keys',
      privateStoragePasswordProvider: () => required('MIDNIGHT_STORAGE_PASSWORD'),
      accountId: walletProvider.getCoinPublicKey()
    }),
    publicDataProvider: indexerPublicDataProvider(env.indexer, env.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(env.proofServer, zkConfigProvider),
    walletProvider,
    midnightProvider: walletProvider
  };

  return { providers, stop: () => walletProvider.stop() };
}
