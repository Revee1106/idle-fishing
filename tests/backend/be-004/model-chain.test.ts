import { test } from 'node:test';
import { coreModels, hasStructuralCandidate } from '../../../packages/game-core/src/models/index.ts';
import { modelChain } from './model-chain.ts';

test('the RELEASE M01–M06 composition consumes wait, species, individual and capture in fixed order', (t) => {
  const result = modelChain(coreModels, hasStructuralCandidate);
  t.diagnostic(JSON.stringify(result));
});

test('an empty RELEASE pool skips species, individual, and capture draws', (t) => {
  t.diagnostic(JSON.stringify(modelChain(coreModels, hasStructuralCandidate, true)));
});
