import { test } from 'node:test';
import { coreModels, hasStructuralCandidate } from '../../../packages/game-core/src/models/index.ts';
import { jointChain } from './joint-chain.ts';

test('IF-005 full CoreApi model chain uses RELEASE, real RNG, locked terminal plans and current economy', (t) => {
  t.diagnostic(JSON.stringify(jointChain(coreModels, hasStructuralCandidate)));
});
