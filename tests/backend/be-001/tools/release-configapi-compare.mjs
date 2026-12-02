/**
 * R1 evidence tool: run the SAME resealed configuration inputs through the
 * complete RELEASE `ConfigApi.validate` entry of a given production tree.
 *
 * Usage:
 *   node tests/backend/be-001/tools/release-configapi-compare.mjs <repoRoot> <output.json>
 *
 * Run once against the baseline worktree (01c2951) and once against the
 * current candidate, then merge with:
 *   node tests/backend/be-001/tools/release-configapi-compare.mjs --merge <before.json> <after.json> <output.json>
 *
 * The per-case `inputDigest` proves both trees consumed identical resealed
 * inputs (same fixture code, same manifest/config JSON).
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

async function runTree(repoRoot, outputPath) {
  const root = resolve(repoRoot);
  const fixtures = await import(pathToFileURL(join(root, 'tests/backend/be-001/config-fixtures.ts')).href);
  const api = await import(pathToFileURL(join(root, 'packages/game-config/src/index.ts')).href);
  const { makeConfig, sealConfig, rawJson, cloneJson } = fixtures;
  const { validateConfig } = api;

  const cases = [];
  function runCase(id, edit) {
    const config = makeConfig({ experiment: false });
    edit(config);
    const pack = sealConfig(config);
    const raw = rawJson(pack);
    const inputDigest = sha256(raw.manifestJson + '\n' + raw.configJson);
    const result = validateConfig(raw, 'RELEASE');
    const issues = result.ok ? result.data.issues : result.error.issues;
    const errors = issues
      .filter((issue) => issue.severity === 'ERROR')
      .map((issue) => ({ code: issue.code, path: issue.path, message: issue.message }));
    cases.push({ id, inputDigest, ok: result.ok, errors });
  }

  const LARGE = 1e12;
  const widen = (config, stage) => {
    Object.assign(config.timing[stage], { minWorkMs: 0, maxWorkMs: LARGE, maxActiveMs: LARGE });
  };
  const addReplacement = (config, recoveryMs) => {
    config.rewards['reward.event'] = { id: 'reward.event', items: [{ type: 'GOLD', amount: '1' }] };
    config.events['event.replace'] = {
      id: 'event.replace',
      category: 'REPLACEMENT',
      trigger: 'BEFORE_DRAW',
      eligibility: { type: 'ALL', children: [] },
      chance: 0.5,
      rewardId: 'reward.event',
      claimKey: 'claim.replace',
      recoveryMs,
    };
  };
  const addHeavy = (config, eligibility) => {
    const carp = config.species['species.carp'];
    const heavy = cloneJson(carp);
    heavy.id = 'species.heavy';
    heavy.nameKey = 'name.species.heavy';
    heavy.combat.sustainN = 10_000;
    for (const point of heavy.combat.fightBaseMs.points) point.y = 500_000;
    config.species['species.heavy'] = heavy;
    const population = cloneJson(config.populations['population.pond.carp']);
    population.id = 'population.pond.heavy';
    population.speciesId = 'species.heavy';
    population.eligibility = eligibility;
    config.populations['population.pond.heavy'] = population;
  };
  const setCarpCurve = (config, y) => {
    for (const point of config.species['species.carp'].combat.fightBaseMs.points) point.y = y;
  };

  runCase('control', () => {});
  for (const stage of ['cast', 'prepare', 'fight']) {
    runCase(stage + '-1e12', (config) => {
      widen(config, stage);
      if (stage === 'cast') {
        config.attributes.castAgility.maxEffect = 0;
        for (const rod of Object.values(config.rods)) Object.assign(rod, { castBaseMs: LARGE, castMsPerM: 0 });
      } else if (stage === 'prepare') {
        config.attributes.prepareAgility.maxEffect = 0;
        config.timing.prepareMs.SUCCESS = LARGE;
      } else {
        config.attributes.reelAgility.maxEffect = 0;
        config.attributes.fightStrength.maxEffect = 0;
        setCarpCurve(config, LARGE - 6000);
      }
    });
  }
  runCase('ad-speed-1e10', (config) => {
    config.ads.speedMultiplier = 1e10;
  });
  runCase('fight-uncertified-basic', (config) => {
    config.timing.fight.maxWorkMs = 100;
    config.timing.reelBaseMps = 5e-324;
  });
  runCase('physical-failure', (config) => {
    config.timing.fight.maxWorkMs = 200_000;
    addHeavy(config, { type: 'ALL', children: [] });
  });
  runCase('permanently-ineligible', (config) => {
    config.timing.fight.maxWorkMs = 200_000;
    addHeavy(config, { type: 'NOT', child: { type: 'ALL', children: [] } });
  });
  runCase('recovery-1e12', (config) => {
    widen(config, 'fight');
    addReplacement(config, LARGE);
  });
  runCase('fight-equal-54000', (config) => {
    config.timing.fight.maxWorkMs = 100_000;
    setCarpCurve(config, 54_000);
  });
  runCase('fight-over-54001', (config) => {
    config.timing.fight.maxWorkMs = 100_000;
    setCarpCurve(config, 54_001);
  });
  runCase('fight-clamp-500000', (config) => {
    config.timing.fight.maxWorkMs = 500_000;
    config.timing.fight.maxActiveMs = 500_000;
    setCarpCurve(config, 500_000);
  });
  runCase('temp-population-physical-failure', (config) => {
    config.timing.fight.maxWorkMs = 200_000;
    const carp = config.species['species.carp'];
    const heavy = cloneJson(carp);
    heavy.id = 'species.temp.heavy';
    heavy.nameKey = 'name.species.temp.heavy';
    heavy.combat.sustainN = 10_000;
    for (const point of heavy.combat.fightBaseMs.points) point.y = 500_000;
    config.species['species.temp.heavy'] = heavy;
    const population = cloneJson(config.populations['population.pond.carp']);
    population.id = 'population.temp.heavy';
    population.speciesId = 'species.temp.heavy';
    population.eligibility = { type: 'ALL', children: [] };
    const event = config.events['event.env'];
    event.modifiers = [{ channel: 'TEMP_POPULATION', regionId: 'region.pond', population }];
  });

  const report = {
    repoRoot: root,
    node: process.version,
    cases,
  };
  writeFileSync(outputPath, JSON.stringify(report, null, 1) + '\n');
  console.log(`${cases.length} RELEASE ConfigApi cases from ${root}`);
}

function merge(beforePath, afterPath, outputPath) {
  const before = JSON.parse(readFileSync(beforePath, 'utf8'));
  const after = JSON.parse(readFileSync(afterPath, 'utf8'));
  const byId = new Map(after.cases.map((entry) => [entry.id, entry]));
  const rows = before.cases.map((base) => {
    const cand = byId.get(base.id) ?? null;
    return {
      id: base.id,
      inputDigestBefore: base.inputDigest,
      inputDigestAfter: cand?.inputDigest ?? null,
      inputIdentityMatches: cand !== null && cand.inputDigest === base.inputDigest,
      before: { ok: base.ok, errors: base.errors },
      after: cand === null ? null : { ok: cand.ok, errors: cand.errors },
    };
  });
  const output = {
    schema: 'be002-r1-release-configapi-before-after-v1',
    description:
      'Complete RELEASE ConfigApi.validate executed on two real production trees (baseline 01c2951 and the fix/be-002-b candidate) with identical resealed inputs; inputIdentityMatches proves the inputs are byte-identical.',
    baselineTree: before.repoRoot,
    baselineNode: before.node,
    candidateTree: after.repoRoot,
    candidateNode: after.node,
    cases: rows,
  };
  writeFileSync(outputPath, JSON.stringify(output, null, 1) + '\n');
  const mismatched = rows.filter((row) => !row.inputIdentityMatches).map((row) => row.id);
  console.log(JSON.stringify({ cases: rows.length, inputIdentityMismatches: mismatched }, null, 1));
  if (mismatched.length > 0) process.exitCode = 1;
}

if (args[0] === '--merge') {
  merge(args[1], args[2], args[3]);
} else {
  const [repoRoot, outputPath] = args;
  if (!repoRoot || !outputPath) {
    console.error('usage: node release-configapi-compare.mjs <repoRoot> <output.json> | --merge <before> <after> <out>');
    process.exit(2);
  }
  await runTree(repoRoot, outputPath);
}
