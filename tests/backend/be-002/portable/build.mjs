import { mkdir, readFile, writeFile } from 'node:fs/promises';
import ts from 'typescript';

const here = new URL('./', import.meta.url);
const cocos = new URL('../../../../packages/game-core/dist/cocos/', here);
const bundle = new URL('acceptance/', cocos);
const files = [
  'cross-runtime/runner', 'cross-runtime/assemble', 'cross-runtime/compare', 'cross-runtime/harness',
  'portable/environment', 'portable/foundation', 'portable/performance', 'portable/index',
];
for (const module of ['random', 'math', 'time', 'environment']) {
  await readFile(new URL(`${module}/index.mjs`, cocos));
  await readFile(new URL(`${module}/index.d.mts`, cocos));
}
for (const dir of ['cross-runtime/', 'portable/']) await mkdir(new URL(dir, bundle), { recursive: true });
for (const file of files) {
  const source = await readFile(new URL(`../${file}.ts`, here), 'utf8');
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName: file + '.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2022, verbatimModuleSyntax: true },
  });
  if (diagnostics?.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: (name) => name, getCurrentDirectory: () => process.cwd(), getNewLine: () => '\n',
  }));
  // Preserve the reviewed runner verbatim at its source. Repoint its emitted
  // static imports to the corresponding formal Cocos artifact at bundle time.
  const emitted = outputText.replace(/(from\s+['"])(\.{1,2}\/[^'"]+)\.ts(['"])/g, (_, from, path, close) => {
    const sourcePrefix = '../../../../packages/game-core/src/';
    const target = path.startsWith(sourcePrefix) ? '../../' + path.slice(sourcePrefix.length) : path;
    return from + target + '.mjs' + close;
  });
  if (/from\s+['"](?:node:|[^'"]*\.ts['"])/.test(emitted)) throw new Error(`nonportable import in ${file}`);
  await writeFile(new URL(`${file}.mjs`, bundle), emitted, 'utf8');
}
const json = async (path) => JSON.parse(await readFile(new URL(path, here), 'utf8'));
const { cases, performance, oracle } = await json('environment-fixtures.json');
const sourcePaths = {
  vectors: '../cross-runtime/cross-runtime-vectors.json',
  goldensIn: '../cross-runtime/golden-vectors-in.json',
  goldensExact: '../cross-runtime/golden-exact-out.json',
  baseline: '../cross-runtime/node-baseline-report.json',
  ratioGolden: '../golden/ratio-golden.json',
  curveGolden: '../../../fixtures/curve-golden.json',
  d06Reference: '../golden/d06-reference.json',
  coreMathCases: '../golden/core-math-cases.json',
};
const d05 = Object.fromEntries(await Promise.all(Object.entries(sourcePaths).map(async ([key, path]) => [key, await json(path)])));
const moduleValue = (name, data) => `export const ${name} = ${JSON.stringify(data)};\n`;
await writeFile(new URL('inputs.mjs', bundle), moduleValue('targetInputs', { d05, environment: cases }) +
  moduleValue('performanceInput', performance), 'utf8');
await writeFile(new URL('oracle.mjs', bundle), moduleValue('environmentOracle', oracle), 'utf8');
await writeFile(new URL('index.mjs', bundle),
  "export * from './portable/index.mjs';\nexport * from './inputs.mjs';\n", 'utf8');
console.log('Built dist/cocos/acceptance/index.mjs from the portable and frozen test sources');
