#!/usr/bin/env node
/**
 * IF-CONTENT-P1-CONFIG · CP1 deterministic pack builder.
 *
 * Inputs (authoring sources, checked into git):
 *   config/rules/if-content-p1/identity.json   version triple, pack id, experiment flag
 *   config/rules/if-content-p1/rules.json      the 11 rule sub-objects
 *   config/content/if-content-p1/content.json  the 21 content collections
 *
 * Outputs (canonical JSON, byte-stable for identical inputs):
 *   <out>/config.json            canonical GameConfig (real package canonicalStringify)
 *   <out>/manifest.json          canonical ConfigManifest with 22 UTF-16 ordered digests
 *   <out>/validation-report.json real ConfigApi validation result for usage SIMULATOR
 *
 * All digest/canonical/validation work is delegated to the fixed
 * @idle-fishing/game-config package. This tool adds no second validator and no
 * second hash implementation; it only assembles inputs and files them.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseStrictJson,
  canonicalStringify,
  computeCollectionDigests,
  computeContentHash,
  validateConfig,
} from '@idle-fishing/game-config';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..', '..');

const argv = process.argv.slice(2);
let outDir = join(repoRoot, 'config', 'scenarios', 'if-content-p1');
for (let index = 0; index < argv.length; index += 1) {
  if (argv[index] === '--out' && argv[index + 1] !== undefined) outDir = resolve(argv[index + 1]);
}

function readStrictJson(path) {
  const text = readFileSync(path, 'utf8');
  const parsed = parseStrictJson(text, path);
  if (!parsed.ok) {
    console.error(JSON.stringify({ source: path, strictJson: false, issues: parsed.issues }, null, 2));
    process.exit(2);
  }
  return parsed.value;
}

const sourcePaths = {
  identity: join(repoRoot, 'config', 'rules', 'if-content-p1', 'identity.json'),
  rules: join(repoRoot, 'config', 'rules', 'if-content-p1', 'rules.json'),
  content: join(repoRoot, 'config', 'content', 'if-content-p1', 'content.json'),
};
const identity = readStrictJson(sourcePaths.identity);
const rules = readStrictJson(sourcePaths.rules);
const content = readStrictJson(sourcePaths.content);

const version = {
  schemaVersion: identity.schemaVersion,
  configVersion: identity.configVersion,
  engineVersion: identity.engineVersion,
};

// contentHash must be shaped like SHA-256 for the JSON schema; the real value
// is computed by the package and written before anything is emitted.
const PLACEHOLDER_HASH = '0'.repeat(64);
const config = {
  version,
  contentHash: PLACEHOLDER_HASH,
  experiment: identity.experiment,
  ...rules,
  ...content,
};
const manifest = {
  version,
  contentPackId: identity.contentPackId,
  contentHash: PLACEHOLDER_HASH,
  experiment: identity.experiment,
  enabledFeatures: identity.enabledFeatures,
  collections: computeCollectionDigests(config),
};
const contentHash = computeContentHash({ manifest, config });
config.contentHash = contentHash;
manifest.contentHash = contentHash;

const configJson = canonicalStringify(config);
const manifestJson = canonicalStringify(manifest);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'config.json'), configJson);
writeFileSync(join(outDir, 'manifest.json'), manifestJson);

const validation = validateConfig({ format: 'JSON_TEXT', manifestJson, configJson }, 'SIMULATOR');
const issues = validation.ok ? validation.data.issues : validation.error.issues;
const errorCount = issues.filter((issue) => issue.severity === 'ERROR').length;
const warningCount = issues.filter((issue) => issue.severity === 'WARNING').length;
const report = {
  usage: 'SIMULATOR',
  ok: validation.ok,
  errorCount,
  warningCount,
  contentHash,
  configVersion: version.configVersion,
  engineVersion: version.engineVersion,
  contentPackId: identity.contentPackId,
  experiment: identity.experiment,
  collections: manifest.collections,
  issues,
};
writeFileSync(join(outDir, 'validation-report.json'), JSON.stringify(report, null, 2) + '\n');

const sha256File = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const outputs = ['config.json', 'manifest.json', 'validation-report.json'].map((name) => ({
  file: name,
  sha256: sha256File(join(outDir, name)),
  bytes: readFileSync(join(outDir, name)).length,
}));
const sources = Object.entries(sourcePaths).map(([name, path]) => ({
  source: name,
  path: path.slice(repoRoot.length + 1).replaceAll('\\', '/'),
  sha256: sha256File(path),
}));

console.log(`node=${process.version} platform=${process.platform}`);
console.log(`outDir=${outDir}`);
console.log(`usage=SIMULATOR ok=${validation.ok} errors=${errorCount} warnings=${warningCount}`);
console.log(`contentHash=${contentHash}`);
console.log('sources:');
for (const entry of sources) console.log(`  ${entry.source}\t${entry.sha256}\t${entry.path}`);
console.log('collections (UTF-16 order, count, sha256):');
for (const entry of manifest.collections) console.log(`  ${entry.collection}\t${entry.count}\t${entry.sha256}`);
console.log('outputs:');
for (const entry of outputs) console.log(`  ${entry.file}\t${entry.bytes}B\t${entry.sha256}`);
console.log('issues:');
for (const issue of issues) console.log(`  ${issue.severity}\t${issue.code}\t${issue.path}`);
if (!validation.ok || errorCount > 0) process.exit(1);
