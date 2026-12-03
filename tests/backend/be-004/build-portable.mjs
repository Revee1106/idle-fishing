import { mkdir, readFile, writeFile } from 'node:fs/promises';
import ts from 'typescript';

const assets = new URL('../be-002/cross-runtime/', import.meta.url);
const output = new URL('../../../packages/game-core/dist/cocos/acceptance/be004/', import.meta.url);
const model = new URL('../../models/index.mjs', output);
await readFile(model);
await mkdir(output, { recursive: true });
const source = await readFile(new URL('./production-m05.ts', import.meta.url), 'utf8');
const { outputText, diagnostics } = ts.transpileModule(source, {
  reportDiagnostics: true,
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2022, verbatimModuleSyntax: true },
});
if (diagnostics?.length) throw new Error('production M05 acceptance emit failed');
const emitted = outputText.replace('../../../packages/game-core/src/models/index.ts', '../../models/index.mjs');
if (emitted.includes('index.ts')) throw new Error('production sampler import was not resolved');
await writeFile(new URL('index.mjs', output), emitted, 'utf8');
const load = async (name) => JSON.parse(await readFile(new URL(name, assets), 'utf8'));
const [vectors, goldens, exact, node] = await Promise.all([
  load('cross-runtime-vectors.json'), load('golden-vectors-in.json'), load('golden-exact-out.json'), load('node-baseline-report.json'),
]);
await writeFile(new URL('inputs.mjs', output),
  'export const inputs = ' + JSON.stringify({ samples: vectors.sampleVectors, goldens: goldens.vectors }) + ';\n' +
  'export const oracle = ' + JSON.stringify({ samples: node.sampleOutcomes, goldens: exact.results }) + ';\n', 'utf8');
console.log('Built independent production M05 Cocos ESM acceptance sidecar');
