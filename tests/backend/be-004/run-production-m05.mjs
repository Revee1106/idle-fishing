import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compareProductionM05, runProductionM05 } from '../../../packages/game-core/dist/cocos/acceptance/be004/index.mjs';
import { inputs, oracle } from '../../../packages/game-core/dist/cocos/acceptance/be004/inputs.mjs';

const [action, path] = process.argv.slice(2);
if (!path || (action !== 'run' && action !== 'compare')) throw new Error('usage: run-production-m05.mjs run <output-dir> | compare <raw-json>');
const raw = action === 'run'
  ? runProductionM05(inputs, 'Node ' + process.version + ' / V8 ' + process.versions.v8 + ' / Cocos ESM')
  : JSON.parse(await readFile(path, 'utf8'));
const gates = compareProductionM05(inputs, oracle.samples, oracle.goldens, raw);
if (action === 'run') {
  await mkdir(path, { recursive: true });
  await writeFile(join(path, 'm05-production-raw.json'), JSON.stringify(raw, null, 2) + '\n');
  await writeFile(join(path, 'm05-production-gates.json'), JSON.stringify(gates, null, 2) + '\n');
}
console.log(JSON.stringify({ samples: raw?.samples?.length, goldens: raw?.goldens?.length, ...gates }, null, 2));
process.exitCode = { PASS: 0, FAIL: 1, REVIEW_REQUIRED: 2 }[gates.status];
