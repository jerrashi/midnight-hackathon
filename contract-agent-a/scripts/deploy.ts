// Deploys the compiled ageVerify contract to Midnight testnet and prints
// the contract address other agents need (see HANDOFF.md).
//
// Run after `npm run compile` has produced src/managed/ageVerify/*.
//
// The installed SDK (midnight-js-contracts 4.1.1 / compact-js 2.5.1) binds
// a compiled contract via CompiledContract.make(tag, ctor) rather than
// accepting a bare `new Contract()` instance — verified against this
// package's actual .d.ts, since the tutorial snippets describe an older
// shape (`compiledContract: new Contract({})`) that no longer type-checks
// against what's installed here.

import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/compact-js';
import { deployContract } from '@midnight-ntwrk/midnight-js-contracts';
import { buildProviders, logger, ageVerifyPrivateStateId } from './providers.js';
import { Contract as AgeVerifyContract } from '../src/managed/ageVerify/contract/index.js';

const zkConfigPath = new URL('../src/managed/ageVerify', import.meta.url).pathname;

async function main() {
  const { providers, stop } = await buildProviders();

  const compiledContract = CompiledContract.make('ageVerify', AgeVerifyContract).pipe(
    CompiledContract.withVacantWitnesses,
    CompiledContract.withCompiledFileAssets(zkConfigPath)
  );

  try {
    const deployed = await deployContract(providers, {
      compiledContract,
      privateStateId: ageVerifyPrivateStateId,
      initialPrivateState: {}
    });

    const address = deployed.deployTxData.public.contractAddress;
    logger.info(`Deployed ageVerify contract to: ${address}`);
    logger.info('Share this address with Agent C and Agent D — see HANDOFF.md.');
  } finally {
    await stop();
  }
}

main().catch((err) => {
  logger.error(err, 'Deploy failed');
  process.exit(1);
});
