import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../../..');

const docsContractsPath = join(REPO_ROOT, 'docs/interfaces/contracts.ts');
const pkgContractsSrcPath = join(REPO_ROOT, 'packages/contracts/src/index.ts');
const pkgContractsDistDtsPath = join(REPO_ROOT, 'packages/contracts/dist/index.d.ts');
const pkgContractsDistJsPath = join(REPO_ROOT, 'packages/contracts/dist/index.js');

const docsBytes = readFileSync(docsContractsPath);
const pkgBytes = readFileSync(pkgContractsSrcPath);
const dtsText = readFileSync(pkgContractsDistDtsPath, 'utf8');
const jsText = readFileSync(pkgContractsDistJsPath, 'utf8');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const docsSha = sha(docsBytes);
const pkgSha = sha(pkgBytes);
assert.equal(docsSha, pkgSha, 'docs/interfaces/contracts.ts and packages/contracts/src/index.ts must be byte-identical');

const extractExports = (src) => {
  const names = [];
  const re = /^export\s+(?:type|interface)\s+([A-Za-z0-9_]+)/gm;
  let m;
  while ((m = re.exec(src)) !== null) {
    names.push(m[1]);
  }
  return names;
};

const srcNames = extractExports(pkgBytes.toString('utf8'));
const dtsNames = extractExports(dtsText);
assert.equal(srcNames.length, 172, `expected 172 exports in src, got ${srcNames.length}`);
assert.deepEqual(dtsNames, srcNames, 'dist/index.d.ts exports must match src/index.ts 1:1');

// Check runtime exports of @idle-fishing/contracts
const runtimeMod = await import('file:///' + pkgContractsDistJsPath.replace(/\\/g, '/'));
assert.deepEqual(Object.keys(runtimeMod), [], 'contracts dist/index.js must export zero runtime keys');

// Build temporary strict consumer importing ALL 172 declarations + negative checks
const tmpDir = join(__dirname, '.tmp-wpa-probe');
mkdirSync(tmpDir, { recursive: true });
try {
  const consumerFile = join(tmpDir, 'all-172-consumer.mts');
  const importList = srcNames.join(',\n  ');
  // Reference every single imported symbol as a type alias (handling generic vs non-generic via regex)
  const genericSet = new Set();
  for (const m of pkgBytes.toString('utf8').matchAll(/^export\s+(?:type|interface)\s+([A-Za-z0-9_]+)\s*</gm)) {
    genericSet.add(m[1]);
  }
  const typeRefs = srcNames.map((n) => {
    if (n === 'Dict') return `type _Ref_${n} = ${n}<string>;`;
    if (n === 'Result') return `type _Ref_${n} = ${n}<string>;`;
    if (n === 'Page') return `type _Ref_${n} = ${n}<string>;`;
    if (n === 'DeepReadonly') return `type _Ref_${n} = ${n}<{ a: number }>;`;
    if (genericSet.has(n)) throw new Error(`Unhandled generic contract type: ${n}`);
    return `type _Ref_${n} = ${n};`;
  });

  const consumerSrc = [
    `import type {\n  ${importList}\n} from '@idle-fishing/contracts';`,
    '',
    ...typeRefs,
    '',
    '// Negative type tests proving contracts are strictly typed (not any)',
    '// @ts-expect-error invalid ConfigUsage literal must be rejected',
    `const _badUsage: ConfigUsage = 'PRODUCTION';`,
    '// @ts-expect-error missing required Version field must be rejected',
    `const _badVersion: Version = { schemaVersion: 1, configVersion: 'v1' };`,
    '// @ts-expect-error non-boolean experiment on ConfigManifest must be rejected',
    `const _badExp: ConfigManifest['experiment'] = 'yes';`,
    '// @ts-expect-error extra property on ConfigRawInput must be rejected',
    `const _badRaw: ConfigRawInput = { format: 'JSON_TEXT', manifestJson: '{}', configJson: '{}', extra: 1 };`,
    'export type _ProbeAll = [',
    ...srcNames.map((n) => `  _Ref_${n},`),
    '];',
    'void [_badUsage, _badVersion, _badExp, _badRaw];',
    '',
  ].join('\n');

  writeFileSync(consumerFile, consumerSrc, 'utf8');

  const tscBin = join(REPO_ROOT, 'node_modules/typescript/bin/tsc');

  const nodeCfg = join(tmpDir, 'tsconfig.node.json');
  writeFileSync(nodeCfg, JSON.stringify({
    extends: resolve(REPO_ROOT, 'tsconfig.base.json'),
    compilerOptions: {
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      noEmit: true,
      types: [],
      declaration: false,
    },
    include: ['all-172-consumer.mts'],
  }, null, 2));

  const bundlerCfg = join(tmpDir, 'tsconfig.bundler.json');
  writeFileSync(bundlerCfg, JSON.stringify({
    extends: resolve(REPO_ROOT, 'tsconfig.base.json'),
    compilerOptions: {
      module: 'ESNext',
      moduleResolution: 'Bundler',
      noEmit: true,
      types: [],
      declaration: false,
    },
    include: ['all-172-consumer.mts'],
  }, null, 2));

  try {
    execFileSync(process.execPath, [tscBin, '-p', nodeCfg], { encoding: 'utf8' });
    execFileSync(process.execPath, [tscBin, '-p', bundlerCfg], { encoding: 'utf8' });
  } catch (err) {
    console.error('TSC STDOUT:', err.stdout);
    console.error('TSC STDERR:', err.stderr);
    throw err;
  }

  // Scan packages/contracts/src and packages/game-config/src for forbidden platform/IO/non-deterministic refs
  const forbiddenPatterns = [
    { name: 'node: import', re: /['"]node:/ },
    { name: 'require()', re: /\brequire\s*\(/ },
    { name: 'wx SDK', re: /\bwx\./ },
    { name: 'Cocos cc', re: /\bcc\./ },
    { name: 'game-core import', re: /game-core/ },
    { name: 'game-application import', re: /game-application/ },
    { name: 'Date.now / new Date', re: /\bDate\b/ },
    { name: 'Math.random', re: /\bMath\.random\b/ },
    { name: 'process/Buffer', re: /\b(?:process|Buffer)\b/ },
  ];

  const scanDir = (dir) => {
    const hits = [];
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith('.ts')) continue;
      const text = readFileSync(join(dir, entry), 'utf8');
      for (const pat of forbiddenPatterns) {
        if (pat.re.test(text)) hits.push({ file: entry, pattern: pat.name });
      }
    }
    return hits;
  };

  const contractsHits = scanDir(join(REPO_ROOT, 'packages/contracts/src'));
  const configHits = scanDir(join(REPO_ROOT, 'packages/game-config/src'));

  console.log(JSON.stringify({
    status: 'PASS',
    contractsSrcSha256: docsSha,
    contractsExportCount: srcNames.length,
    genericContractsCount: genericSet.size,
    genericContracts: [...genericSet],
    runtimeExportKeys: Object.keys(runtimeMod),
    nodeNext172StrictCompile: 'PASS',
    bundler172StrictCompile: 'PASS',
    negativeTypeAssertions: 'PASS (4/4 @ts-expect-error verified)',
    forbiddenScanContractsSrc: contractsHits,
    forbiddenScanGameConfigSrc: configHits,
  }, null, 2));
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
