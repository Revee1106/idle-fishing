import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { waitRate } from '../../../packages/game-core/src/models/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, configFixture, distribution } from './fixtures.ts';

const raw = configFixture();
const baitId = raw.initial.freeBaitId;
raw.baits[baitId].attraction = 1e10;
const result = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
if (!result.ok) {
  console.log(JSON.stringify({ accepted: false, issues: result.error.issues }, null, 2));
} else {
  const { config } = result.data;
  const snapshot = cast(config);
  const pool = distribution();
  const attraction = config.baits[baitId].attraction;
  const biteBaseMs = config.positions[snapshot.selection.positionId].biteBaseMs;
  const meanMs = biteBaseMs / (pool.activity * attraction);
  const rawRate = Math.round(1e9 / meanMs);
  function bits(input: number): string {
    const binary = Buffer.alloc(8);
    binary.writeDoubleBE(input);
    return '0x' + binary.toString('hex');
  }
  let runtime: unknown;
  try {
    runtime = { value: waitRate(snapshot, pool, config, 1) };
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error)) throw error;
    runtime = { code: error.code, message: error.message };
  }
  console.log(JSON.stringify({
    accepted: true, contentHash: config.contentHash, baitId, attraction, biteBaseMs, activity: pool.activity, speedMultiplier: 1,
    meanMs, meanBits: bits(meanMs), rawRate, rateBits: bits(rawRate), isSafeInteger: Number.isSafeInteger(rawRate), runtime,
  }, null, 2));
}
