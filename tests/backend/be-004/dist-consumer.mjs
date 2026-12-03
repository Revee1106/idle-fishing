import assert from 'node:assert/strict';
import * as node from '@idle-fishing/game-core/models';
import * as cocos from '../../../packages/game-core/dist/cocos/models/index.mjs';
import { modelChain } from './model-chain.ts';

const nodeEvidence = modelChain(node.coreModels, node.hasStructuralCandidate);
const cocosEvidence = modelChain(cocos.coreModels, cocos.hasStructuralCandidate);
assert.deepEqual(cocosEvidence, nodeEvidence);
assert.deepEqual(
  modelChain(cocos.coreModels, cocos.hasStructuralCandidate, true),
  modelChain(node.coreModels, node.hasStructuralCandidate, true),
);
console.log(JSON.stringify({ node: 'PASS', cocosEsmLoadedByNode: 'PASS', modelChain: nodeEvidence }, null, 2));
