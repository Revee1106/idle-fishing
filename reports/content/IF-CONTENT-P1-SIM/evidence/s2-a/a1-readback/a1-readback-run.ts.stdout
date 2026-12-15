import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { root, unwrap } from '../fixed.ts';
import { domain, diskFiles, loadPack, verifyNewGame } from './domain.ts';
import type { Evidence } from './observation.ts';

const here = fileURLToPath(new URL('./', import.meta.url));
const diagnostics = readFileSync(join(here, 'diagnostics.json'));
const evidenceRoot = join(root, 'reports/content/IF-CONTENT-P1-SIM/evidence/s2-a');
const ceiling = { wallMs: 300_000, virtualMs: 1_800_000, terminals: 20, bytes: 1_073_741_824, rss: 2_147_483_648 };

export function seed32(input: string): number {
  assert(/^[1-9][0-9]*$/.test(input), 'invalid seed');
  const seed = Number(input);
  assert(Number.isSafeInteger(seed) && seed >= 1 && seed <= 100, 'seed must be in 1..100');
  return seed;
}

export function runId(input: string) {
  assert(/^[a-z0-9][a-z0-9_-]{0,63}$/.test(input), 'unsafe run-id');
  return input;
}

export function parseArguments(args: string[]) {
  const [verb, ...options] = args;
  assert(['diagnose', 'plan', 'validate', 'run', 'summarize', 'verify'].includes(verb), 'unknown subcommand');
  assert.equal(options.length % 2, 0, 'expected option and value pairs');
  const parsed = new Map<string, string>();
  for (let index = 0; index < options.length; index += 2) {
    const name = options[index];
    assert(!parsed.has(name), 'duplicate option ' + name);
    assert(options[index + 1] && !options[index + 1].startsWith('--'), 'empty option');
    parsed.set(name, options[index + 1]);
  }
  function only(names: string[]) {
    assert.deepEqual([...parsed.keys()].sort(), names.sort(), 'invalid options');
  }
  if (verb === 'diagnose') {
    only(['--case', '--seed', '--run-id']);
    const name = parsed.get('--case');
    const seed = seed32(parsed.get('--seed')!);
    assert((name === 'C01' || name === 'C02') && seed === 89, 'unauthorized diagnostic');
    return { verb, name, seed, id: runId(parsed.get('--run-id')!) } as const;
  }
  assert.fail('ordinary and batch entry points are locked until their manifest is registered');
}

type Guard = (virtualMs: number, terminals: number) => void;

function createDiagnosticRun(name: 'C01' | 'C02', seed: number, id: string) {
  runId(id);
  assert(!lstatSync(evidenceRoot).isSymbolicLink(), 'unsafe evidence root');
  const parent = realpathSync(evidenceRoot);
  const path = join(parent, id);
  assert.equal(dirname(path), parent);
  // A fixed per-case reservation prevents a second run ID from bypassing the approved domain count.
  const reservation = join(parent, name + '-reserved.json');
  writeFileSync(reservation, JSON.stringify({ name, seed, id }) + '\n', { flag: 'wx' });
  mkdirSync(path);
  assert.equal(realpathSync(path).toLowerCase(), resolve(path).toLowerCase());
  const fd = openSync(join(path, 'trace.jsonl'), 'wx');
  const started = performance.now();
  const hash = createHash('sha256');
  let bytes = 0;
  let peakRss = process.memoryUsage.rss();
  let virtualMs = 0;
  let terminals = 0;
  let domains = 0;
  const write: Evidence = row => {
    const data = Buffer.from(JSON.stringify(row) + '\n');
    assert(bytes + data.length <= ceiling.bytes, 'evidence limit');
    assert.equal(writeSync(fd, data), data.length, 'trace write');
    bytes += data.length;
    hash.update(data);
  };
  const guard: Guard = (time, count) => {
    virtualMs = Math.max(virtualMs, time);
    terminals = Math.max(terminals, count);
    peakRss = Math.max(peakRss, process.memoryUsage.rss());
    assert(time <= ceiling.virtualMs && count <= ceiling.terminals && performance.now() - started <= ceiling.wallMs &&
      peakRss <= ceiling.rss, 'BUDGET_EXCEEDED');
  };
  return {
    write, guard,
    domain() { domains++; assert(domains <= (name === 'C01' ? 1 : 2)); },
    close(status: string, error?: unknown) {
      closeSync(fd);
      const report = {
        name, seed, id, status, manifestSha256: createHash('sha256').update(diagnostics).digest('hex'),
        elapsedMs: Math.round(performance.now() - started), peakRss, domains, virtualMs, terminals, bytes,
        traceSha256: hash.digest('hex'), ...(error instanceof Error ? { error: error.stack } : {}),
      };
      writeFileSync(join(path, 'summary.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
      process.stdout.write(JSON.stringify(report) + '\n');
    },
  };
}

async function consumers(pack: ReturnType<typeof loadPack>, run: ReturnType<typeof createDiagnosticRun>) {
  run.domain();
  const fixture = domain(pack, 89, 'ifp1.s2.C01', run.write);
  const player = await fixture.start();
  verifyNewGame(pack, player);
  assert.equal(fixture.observer.confirmed?.warehouseTier, pack.config.initial.warehouseTierId);
  assert.equal(pack.config.slots[pack.config.initial.slotTierId].capacity, 1);
  unwrap(await player.dispatch({ type: 'START_FISHING' }), 'starter command');
  fixture.clock.advanceTo(1_000);
  unwrap(await player.app.tick(), 'initial tick');
  unwrap(await player.app.onHide(), 'initial hide');
  await assert.rejects(() => player.dispatch({ type: 'STOP_FISHING' }), /foreground/);
  assert.equal((await fixture.loaded()).assets.gold, '0');
  run.guard(fixture.clock.wallNowMs(), fixture.observer.totals.terminals);
  run.write({ kind: 'consumer', manifest: pack.manifest, fingerprints: pack.fingerprints, release: pack.releaseDiagnostics,
    newGame: 'verified', backgroundCommand: 'rejected', assets: fixture.observer.confirmed });
}

async function recovery(pack: ReturnType<typeof loadPack>, run: ReturnType<typeof createDiagnosticRun>) {
  run.domain();
  const disk = await diskFiles(run.write);
  try {
    const fixture = domain(pack, 89, 'ifp1.s2.C02.disk', run.write, disk.files);
    const player = await fixture.start();
    unwrap(await player.dispatch({ type: 'START_FISHING' }), 'start before offline');
    fixture.clock.advanceTo(30_000);
    unwrap(await player.app.onHide(), 'hide before offline');
    fixture.clock.advanceTo(210_000);
    unwrap(await player.app.onShow(), 'settle offline');
    const actual = await fixture.loaded();
    assert(BigInt(actual.assets.terminal) > 0n);
    assert.equal(actual.assets.at, 210_000);
    unwrap(await player.app.onShow(), 'same wall clock show');
    assert.deepEqual(await fixture.loaded(), actual);
    const reopened = await fixture.start();
    assert.equal(reopened.app.read.commandMetadata().runState, 'RUNNING');
    assert.deepEqual(await fixture.loaded(), actual);
    run.guard(fixture.clock.wallNowMs(), fixture.observer.totals.terminals);
    run.write({ kind: 'reopen-check', actual, reports: unwrap(reopened.app.read.reports({ limit: 10 }), 'offline reports') });
  } finally {
    await disk.close();
  }

  run.domain();
  const fixture = domain(pack, 89, 'ifp1.s2.C02.failure', run.write);
  const player = await fixture.start();
  unwrap(await player.dispatch({ type: 'START_FISHING' }), 'start before failure');
  fixture.clock.advanceTo(60_000);
  unwrap(await player.app.tick(), 'first catch');
  const fish = unwrap(player.app.read.fish({ limit: 20, sort: 'TIME_DESC' }), 'fish').items.find(item => !item.manualLocked);
  assert(fish, 'registered seed did not reach a sellable fish');
  const before = await fixture.loaded();
  fixture.failNextCommit();
  const cmd = { type: 'SELL_FISH' as const, fishIds: [fish.id], confirmProtected: true };
  const failed = await player.dispatch(cmd);
  assert(!failed.ok);
  assert.equal(failed.error.code, 'SAVE_IO');
  assert.deepEqual(await fixture.loaded(), before);
  assert.equal(player.app.read.persistence().status, 'FROZEN');
  const reopened = await fixture.start();
  const result = unwrap(await reopened.dispatch(cmd), 'same-domain sale after failure');
  const after = await fixture.loaded();
  assert.equal(BigInt(after.assets.gold) - BigInt(before.assets.gold), BigInt(result.goldDelta));
  run.guard(fixture.clock.wallNowMs(), fixture.observer.totals.terminals);
  run.write({ kind: 'failed-commit-check', failed, before, after, result });
}

export async function main(args: string[]) {
  const cli = parseArguments(args);
  const run = createDiagnosticRun(cli.name, cli.seed, cli.id);
  try {
    const pack = loadPack();
    if (cli.name === 'C01') await consumers(pack, run);
    else await recovery(pack, run);
    run.close('COMPLETE');
  } catch (error) {
    run.close(error instanceof Error && error.message.includes('BUDGET_EXCEEDED') ? 'BUDGET_EXCEEDED' : 'FAIL', error);
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
}
