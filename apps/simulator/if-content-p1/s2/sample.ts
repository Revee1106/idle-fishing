import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { unwrap } from '../fixed.ts';
import { calendar, foreground } from './calendar.ts';
import { buy, controlledState, prime } from './content.ts';
import { domain, verifyNewGame } from './domain.ts';
import type { Pack } from './domain.ts';
import { aggregate, json } from './statistics.ts';
import { allocation, playerStrategy, warehouseFish } from './strategy.ts';
import type { Scenario } from './manifest.ts';
import type { Evidence } from './observation.ts';

export async function sample(pack: Pack, config: Scenario, id: string, parent: string, manifestHash: string) {
  const reservation = join(parent, 'reserved-' + config.id + '.json');
  writeFileSync(reservation, json({ id, scenario: config.id, seed: config.seed, manifestHash }) + '\n', { flag: 'wx' });
  const path = join(parent, id);
  mkdirSync(path);
  const fd = openSync(join(path, 'trace.jsonl'), 'wx');
  const hash = createHash('sha256');
  const acc = aggregate();
  let bytes = 0;
  let catchDomainCount = 0;
  const start = performance.now();
  const write: Evidence = event => {
    const line = Buffer.from(json(event) + '\n');
    assert(bytes + line.length <= 1_073_741_824, 'BUDGET_EXCEEDED: evidence bytes');
    const count = writeSync(fd, line);
    assert.equal(count, line.length, 'trace incomplete write');
    hash.update(line);
    bytes += count;
    acc.accept(event);
  };
  const environment = domain(pack, config.seed, 'ifp1.s2.' + config.id, write);
  const maxRss = () => process.resourceUsage().maxRSS * 1024;
  function guard() {
    assert(performance.now() - start < config.wall, 'BUDGET_EXCEEDED: wall');
    assert(maxRss() <= 2_147_483_648, 'BUDGET_EXCEEDED: RSS');
    assert(environment.observer.totals.terminals < config.terminals, 'BUDGET_EXCEEDED: terminals');
  }
  let schedule;
  let holdings;
  let status = 'COMPLETE';
  let failure: unknown;
  try {
    write({ kind: 'input', config, manifestHash, contentHash: pack.manifest.contentHash });
    catchDomainCount++;
    if (config.mode === 'A') {
      const initial = controlledState(pack, 8, config.seed, '760');
      assert.equal(initial.totalPointsGranted, '35');
      write({ kind: 'controlled-opening', level: initial.level, xp: initial.totalXp, gold: initial.gold,
        availablePoints: initial.unspentPoints, seed: config.seed });
      const player = await prime(environment, initial);
      await buy(player, 'offer.rod.stream');
      unwrap(await player.dispatch({ type: 'UNLOCK_REGION', regionId: 'region.reservoir' }), 'controlled unlock');
      const view = player.app.read.player();
      unwrap(await player.dispatch({ type: 'ALLOCATE', points: allocation(config.strategy, view.unspent, view.allocated) }), 'controlled attribute allocation');
      const pick = { ...player.app.read.fishing().selection, rodId: 'rod.stream' };
      assert(player.app.read.admission(pick).allowed);
      unwrap(await player.dispatch({ type: 'CHANGE_SELECTION', selection: pick }), 'controlled equipment');
      unwrap(await player.dispatch({ type: 'START_FISHING' }), 'controlled start');
      await foreground(environment, player, config.duration, async () => {}, guard);
      environment.clock.advanceTo(config.duration);
      unwrap(await player.app.tick(), 'attribute terminal tick');
      schedule = { naturalMs: config.duration, frontMs: config.duration, backMs: 0, logins: 1 };
      holdings = warehouseFish(player.app.read);
    } else {
      const player = await environment.start();
      verifyNewGame(pack, player);
      const act = playerStrategy(player, config.strategy, config.overflow, config.warehouse, acc.history, write);
      if (config.mode === 'REFERENCE') {
        await act(0, true);
        await foreground(environment, player, config.duration, async () => act(0, false), guard);
        environment.clock.advanceTo(config.duration);
        unwrap(await player.dispatch({ type: 'STOP_FISHING' }), 'reference STOP');
        const before = environment.observer.totals.terminals;
        await foreground(environment, player, config.duration + 60_000, async () => {}, guard);
        environment.clock.advanceTo(config.duration + 60_000);
        unwrap(await player.app.tick(), 'reference stop observation');
        assert.equal(environment.observer.totals.terminals, before);
        schedule = { naturalMs: config.duration + 60_000, frontMs: config.duration + 60_000, backMs: 0, logins: 1 };
      } else {
        schedule = await calendar(environment, player, config.rate, config.duration, async (index, first) => {
          acc.login(index);
          await act(index, first);
        }, write, guard);
      }
      holdings = warehouseFish(player.app.read);
    }
    guard();
    assert(schedule && schedule.naturalMs === environment.clock.wallNowMs());
  } catch (error) {
    failure = error;
    status = error instanceof Error && error.message.includes('BUDGET_EXCEEDED') ? 'BUDGET_EXCEEDED' : 'FAIL';
    write({ kind: 'anomaly', status, at: environment.clock.wallNowMs(),
      detail: error instanceof Error ? error.stack : String(error) });
  } finally {
    closeSync(fd);
  }
  const summary = { id, config, manifestHash, status, elapsedMs: Math.round(performance.now() - start), peakRss: maxRss(),
    bytes, traceSha256: hash.digest('hex'), domains: catchDomainCount, virtualMs: environment.clock.wallNowMs(), schedule,
    counts: environment.observer.totals, business: acc.summary(),
    warehouseUnprotectedValue: holdings?.filter(fish => !fish.manualLocked && !fish.protected)
      .reduce((sum, item) => sum + BigInt(item.saleGold), 0n).toString() };
  const meta = join(path, 'summary.json');
  writeFileSync(meta, json(summary) + '\n', { flag: 'wx' });
  assert(statSync(meta).size > 0 && readFileSync(meta, 'utf8').endsWith('\n'));
  process.stdout.write(json(summary) + '\n');
  if (failure) throw failure;
  return summary;
}
