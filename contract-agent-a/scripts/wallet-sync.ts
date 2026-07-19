// testkit-js's MidnightWalletProvider.start(true) waits for full sync via
// its own `waitForFunds`, which hardcodes a 90s-per-attempt timeout — too
// short for a wallet's first shielded scan against a live testnet, which
// can take several minutes. WalletFacade.waitForSyncedState() does the
// same wait with no timeout at all, so we use that directly and handle
// DUST registration ourselves (the other thing `waitForFunds` did).

import pino from 'pino';
import { unshieldedToken } from '@midnight-ntwrk/midnight-js-protocol/ledger';
import type { MidnightWalletProvider } from '@midnight-ntwrk/testkit-js';

// Kept separate from providers.ts's logger to avoid a circular import
// (providers.ts calls into this module during buildProviders()).
const logger = pino({ level: 'info', transport: { target: 'pino-pretty' } });

// Waits for wallet sync (no timeout — can take minutes on first run),
// registers any unregistered NIGHT for DUST generation if needed, then
// waits for that registration to land. Call this instead of
// `walletProvider.start()` / `walletProvider.start(true)`.
export async function waitForFundedWallet(walletProvider: MidnightWalletProvider): Promise<bigint> {
  const nightRaw = unshieldedToken().raw;

  logger.info('Waiting for wallet sync (shielded + unshielded + dust)...');
  let state = await walletProvider.wallet.waitForSyncedState();

  const nightBalance = state.unshielded.balances[nightRaw] ?? 0n;
  logger.info(`NIGHT balance: ${nightBalance}`);
  if (nightBalance === 0n) {
    throw new Error('Wallet synced but has no NIGHT — fund it at the faucet and try again.');
  }

  if (state.dust.balance(new Date()) === 0n) {
    const unregistered = state.unshielded.availableCoins.filter(
      (coin) => coin.utxo.type === nightRaw && coin.meta.registeredForDustGeneration === false
    );
    if (unregistered.length === 0) {
      throw new Error(
        'No DUST and no unregistered NIGHT UTXOs to register for DUST generation — ' +
          'wait a bit longer for the faucet deposit to confirm, then retry.'
      );
    }
    logger.info(`Registering ${unregistered.length} NIGHT UTXO(s) for DUST generation...`);
    const recipe = await walletProvider.wallet.registerNightUtxosForDustGeneration(
      unregistered,
      walletProvider.unshieldedKeystore.getPublicKey(),
      (payload) => walletProvider.unshieldedKeystore.signData(payload)
    );
    const finalized = await walletProvider.wallet.finalizeRecipe(recipe);
    const txId = await walletProvider.wallet.submitTransaction(finalized);
    logger.info(`DUST registration tx submitted: ${txId}. Waiting for it to confirm...`);
    state = await walletProvider.wallet.waitForSyncedState();
  }

  const dustBalance = state.dust.balance(new Date());
  logger.info(`DUST balance: ${dustBalance}`);
  return dustBalance;
}
