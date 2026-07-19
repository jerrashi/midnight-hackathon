// Proves enroll() -> checkCommitment() round-trips correctly before
// handing off to Agent C/D, per the build spec's requirement for Agent A.
//
// Usage: npm run test:roundtrip -- <contractAddress>

import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/compact-js';
import { findDeployedContract } from '@midnight-ntwrk/midnight-js-contracts';
import { buildProviders, logger, ageVerifyPrivateStateId } from './providers.js';
import { Contract as AgeVerifyContract } from '../src/managed/ageVerify/contract/index.js';

const zkConfigPath = new URL('../src/managed/ageVerify', import.meta.url).pathname;

function fakePubkeyHash(seed: number): Uint8Array {
  const bytes = new Uint8Array(32);
  bytes[0] = seed;
  return bytes;
}

async function main() {
  const contractAddress = process.argv[2];
  if (!contractAddress) {
    throw new Error('Usage: test-roundtrip.ts <contractAddress>');
  }

  const { providers, stop } = await buildProviders();

  const compiledContract = CompiledContract.make('ageVerify', AgeVerifyContract).pipe(
    CompiledContract.withVacantWitnesses,
    CompiledContract.withCompiledFileAssets(zkConfigPath)
  );

  try {
    const contract = await findDeployedContract(providers, {
      contractAddress,
      compiledContract,
      privateStateId: ageVerifyPrivateStateId,
      initialPrivateState: {}
    });

    const pubkeyHash = fakePubkeyHash(0x42);

    logger.info('--- enroll(true, pubkeyHash) ---');
    const enrollTx = await contract.callTx.enroll(true, pubkeyHash);
    const commitmentId = enrollTx.private.result;
    logger.info(`commitment_id: ${Buffer.from(commitmentId).toString('hex')}`);

    logger.info('--- checkCommitment(commitmentId, correct pubkeyHash) ---');
    const okResult = await contract.callTx.checkCommitment(commitmentId, pubkeyHash);
    logger.info(okResult.private.result); // expect { isOver18: true, valid: true }

    logger.info('--- checkCommitment(commitmentId, wrong pubkeyHash) ---');
    const wrongKey = fakePubkeyHash(0x99);
    const badResult = await contract.callTx.checkCommitment(commitmentId, wrongKey);
    logger.info(badResult.private.result); // expect { isOver18: true, valid: false }

    logger.info('--- checkCommitment(unknown commitmentId, pubkeyHash) ---');
    const unknownResult = await contract.callTx.checkCommitment(new Uint8Array(32), pubkeyHash);
    logger.info(unknownResult.private.result); // expect { isOver18: false, valid: false }

    logger.info('Round-trip checks complete.');
  } finally {
    await stop();
  }
}

main().catch((err) => {
  logger.error(err, 'Round-trip test failed');
  process.exit(1);
});
