import assert from 'node:assert/strict';
import * as node from '@idle-fishing/game-core/models';
import * as cocos from '../../../packages/game-core/dist/cocos/models/index.mjs';
import { jointChain } from './joint-chain.ts';

const nodeResult = jointChain(node.coreModels, node.hasStructuralCandidate);
const cocosResult = jointChain(cocos.coreModels, cocos.hasStructuralCandidate);
assert.deepEqual(cocosResult, nodeResult);
assert.equal(cocos.sampleWeightG(50, 199, 1, 0), node.sampleWeightG(50, 199, 1, 0));
console.log(JSON.stringify({ node: 'PASS', cocosEsmLoadedByNode: 'PASS', methods: Object.keys(node.coreModels), cases: nodeResult }, null, 2));
