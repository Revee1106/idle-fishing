import assert from 'node:assert/strict';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { contentHash, fixedCandidate, loadPack, traceRoot } from './fixed.ts';
import { opening } from './opening.ts';
import type { Seed, WriteEvent } from './runtime.ts';

export function parseArguments(args: string[]) {
  const [suiteFlag, suite, seedFlag, seedText, idFlag, runId] = args;
  if (args.length !== 6 || suiteFlag !== '--suite' || suite !== 'm01' ||
      seedFlag !== '--seed' || seedText !== '89' || idFlag !== '--run-id' ||
      !/^[a-z0-9][a-z0-9-]{0,62}$/.test(runId)) {
    throw new Error('Usage: node apps/simulator/if-content-p1/run.ts --suite m01 --seed 89 --run-id <unique-id>');
  }
  return { suite, seed: Number(seedText) as Seed, runId };
}

export function json(path: string, value: unknown) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}

export async function recordTrace<T>(file: string, work: (write: WriteEvent) => Promise<T>) {
  const fd = openSync(file, 'wx');
  const hash = createHash('sha256');
  const write: WriteEvent = (event) => {
    const line = JSON.stringify(event) + '\n';
    writeSync(fd, line);
    hash.update(line);
  };
  try {
    return { data: await work(write), sha256: hash.digest('hex') };
  } catch (err) {
    write({ kind: 'failure', error: err instanceof Error ? err.message : String(err) });
    throw err;
  } finally {
    closeSync(fd);
  }
}

function firstDifference(first: string, second: string) {
  const a = readFileSync(first, 'utf8').split('\n');
  const b = readFileSync(second, 'utf8').split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) return { line: i + 1, first: a[i], second: b[i] };
  }
  return null;
}

export async function run(args: string[]) {
  const start = performance.now();
  const options = parseArguments(args);
  mkdirSync(traceRoot, { recursive: true });
  const dir = join(traceRoot, options.runId);
  mkdirSync(dir);
  json(join(dir, 'command.json'), {
    execPath: process.execPath, argv: args, node: process.version,
    startedAt: new Date().toISOString(), configCandidate: fixedCandidate, contentHash,
  });
  try {
    const first = join(dir, 'seed89-a.jsonl');
    const second = join(dir, 'seed89-b.jsonl');
    const a = loadPack();
    const b = loadPack();
    json(join(dir, 'config.json'), {
      fingerprints: a.fingerprints, manifest: a.manifest, simulator: { register: 'PASS', activate: 'PASS' },
      releaseDiagnostics: a.releaseDiagnostics, releaseRegistration: a.releaseRegistration,
    });
    const left = await recordTrace(first, (write) => opening(a, 89, 'ifp1.s1.a', write));
    const right = await recordTrace(second, (write) => opening(b, 89, 'ifp1.s1.b', write));
    const difference = left.sha256 === right.sha256 ? null : firstDifference(first, second);
    json(join(dir, 'comparison.json'), { seed: 89, first: left.sha256, second: right.sha256, difference });
    assert.equal(difference, null, 'seed89 traces differ');
    assert.equal(left.sha256, right.sha256, 'seed89 trace digests differ');
    assert(left.data.settlements.length > 0, 'expected real terminal events');
    const summary = {
      status: 'M01_PASS', runId: options.runId, seed: options.seed, sha256: left.sha256,
      terminals: left.data.settlements.length, firstCatchMs: left.data.firstCatchMs, firstLevelMs: left.data.firstLevelMs,
      firstSaleMs: left.data.firstSaleMs, exit: 0, elapsedMs: Math.round(performance.now() - start),
    };
    json(join(dir, 'summary.json'), summary);
    console.log(JSON.stringify(summary));
  } catch (error) {
    json(join(dir, 'failure.json'), {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      exit: 1, elapsedMs: Math.round(performance.now() - start),
    });
    throw error;
  }
}

if (import.meta.main) {
  run(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
