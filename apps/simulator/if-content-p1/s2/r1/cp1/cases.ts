import assert from 'node:assert/strict';
import { initializeState } from '@idle-fishing/game-core/engine';
import { coreModels, nextLevelXp } from '@idle-fishing/game-core/models';
import type {
  Command, CommandReply, GameState, LoadResult, Policies, ReadApi, Result, Selection,
} from '@idle-fishing/contracts';
import type { Pack } from '../../domain.ts';

export type CaseId = 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06';
export const caseIds: readonly CaseId[] = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06'];
export const seed89 = 89;

export interface Driver {
  readonly read: ReadApi;
  readonly pack: Pack;
  prime(state: GameState): Promise<void>;
  clockTo(ms: number): void;
  initialize(): Promise<void>;
  dispatch(command: Command): Promise<Result<CommandReply>>;
  tick(): Promise<void>;
  onHide(): Promise<void>;
  onShow(): Promise<void>;
  reopen(): Promise<void>;
  failNext(): void;
  load(): Promise<LoadResult>;
}

export function unwrap<T>(result: Result<T>, label: string): T {
  if (!result.ok) throw new Error(label + ': ' + JSON.stringify(result.error));
  return result.data;
}

/** Controlled opening state built only from the official engine/model entry points. */
export function controlledState(pack: Pack, level: number, seed: number, gold: string): GameState {
  const config = pack.config;
  const state = initializeState(config, { playerId: 'cp1.player', saveEpoch: 'cp1.epoch', rootSeed: seed, at: 0 });
  let xp = 0n;
  for (let current = 1; current < level; current++) xp += BigInt(nextLevelXp(String(current), config));
  const growth = coreModels.grantXp(state, String(xp), config);
  assert.equal(growth.level, String(level), 'controlled level');
  return {
    ...state, level: growth.level, xpInLevel: growth.xpInLevel, totalXp: growth.totalXp,
    totalPointsGranted: growth.totalPointsGranted, unspentPoints: growth.unspent, gold,
  };
}

async function setPolicies(driver: Driver, patch: Partial<Policies>): Promise<void> {
  unwrap(await driver.dispatch({ type: 'SET_POLICIES', policies: { ...driver.read.policies(), ...patch } }), 'SET_POLICIES');
}

async function fishWith(driver: Driver, pick: Partial<Selection>): Promise<void> {
  const old = driver.read.fishing().selection;
  const selection = { ...old, ...pick };
  assert(driver.read.admission(selection).allowed, 'controlled selection inadmissible');
  if (JSON.stringify(old) !== JSON.stringify(selection)) {
    if (old.regionId === selection.regionId) unwrap(await driver.dispatch({ type: 'CHANGE_SELECTION', selection }), 'select');
    else unwrap(await driver.dispatch({ type: 'CHANGE_REGION', regionId: selection.regionId, selection }), 'change region');
  }
  unwrap(await driver.dispatch({ type: 'START_FISHING' }), 'start');
}

function validLoad(result: LoadResult): Extract<LoadResult, { kind: 'VALID' }> {
  assert.equal(result.kind, 'VALID', 'load must be VALID');
  return result as Extract<LoadResult, { kind: 'VALID' }>;
}

function verifyNewGame(driver: Driver): void {
  const view = driver.read;
  assert.equal(view.player().level, '1');
  assert.equal(view.player().gold, '0');
  assert.equal(view.inventory().capacity, 30);
  assert.equal(view.inventory().count, 0);
  assert.equal(view.policies().overflow, 'STOP');
  assert.equal(view.policies().replenish.enabled, false);
}

export interface CaseOutcome {
  terminals: number;
  finalRevision?: string;
  details: Record<string, unknown>;
}

/** E01: C02 disk domain — new game, short offline, duplicate same-clock show, reopen, full read-back. */
async function e01(driver: Driver): Promise<CaseOutcome> {
  await driver.initialize();
  verifyNewGame(driver);
  unwrap(await driver.dispatch({ type: 'START_FISHING' }), 'E01 start');
  driver.clockTo(30_000);
  await driver.onHide();
  driver.clockTo(210_000);
  await driver.onShow();
  const first = validLoad(await driver.load());
  const state = first.state as GameState;
  assert.equal(state.cursorMs, 210_000, 'E01 offline end');
  assert(BigInt(state.fishing.lastTerminalAttemptSeq) > 0n, 'E01 offline produced no terminal');
  await driver.onShow();
  const duplicate = validLoad(await driver.load());
  assert.deepStrictEqual(duplicate, first, 'E01 duplicate same-clock show changed the save');
  await driver.reopen();
  const reopened = validLoad(await driver.load());
  assert.deepStrictEqual(reopened, first, 'E01 reopen changed the confirmed save');
  return { terminals: Number(state.fishing.lastTerminalAttemptSeq), finalRevision: first.revision,
    details: { at: state.cursorMs, gold: state.gold } };
}

/** E02: C05 manual domain — controlled level 1, paid worm, real tick to 70s, first TIME_DESC fish sold manually. */
async function e02(driver: Driver): Promise<CaseOutcome> {
  const state = controlledState(driver.pack, 1, seed89, '20');
  await driver.prime(state);
  await driver.initialize();
  unwrap(await driver.dispatch({ type: 'BUY', offerId: 'offer.bait.worm', quantity: '1' }), 'E02 buy worm');
  await fishWith(driver, { baitId: 'bait.worm' });
  driver.clockTo(70_000);
  await driver.tick();
  const fish = unwrap(driver.read.fish({ sort: 'TIME_DESC', limit: 20 }), 'E02 fish page').items[0];
  assert(fish, 'E02 first TIME_DESC fish missing');
  assert.equal(fish.manualLocked, false, 'E02 first fish must be unlocked');
  const before = validLoad(await driver.load());
  const reply = unwrap(await driver.dispatch({ type: 'SELL_FISH', fishIds: [fish.id], confirmProtected: fish.protected }), 'E02 manual sale');
  const after = validLoad(await driver.load());
  const afterState = after.state as GameState;
  const beforeState = before.state as GameState;
  assert.equal(BigInt(afterState.gold) - BigInt(beforeState.gold), BigInt(reply.goldDelta), 'E02 sale gold delta');
  const buys = afterState.ledger.filter(entry => entry.reason === 'BAIT_BUY');
  const sales = afterState.ledger.filter(entry => entry.reason === 'SALE');
  assert.equal(buys.length, 1, 'E02 bait purchase count');
  assert.equal(BigInt(buys[0].delta), -2n, 'E02 bait reference cost');
  assert.equal(sales.length, 1, 'E02 manual sale count');
  const settlement = afterState.recentSettlements[0];
  assert(settlement, 'E02 settlement missing');
  assert.equal(settlement.referenceBaitGold, '2', 'E02 reference bait gold');
  return { terminals: Number(afterState.fishing.lastTerminalAttemptSeq), finalRevision: after.revision,
    details: { fishId: fish.id, goldDelta: reply.goldDelta } };
}

/** E03: C05 automatic domain — paid worm replenish and automatic sale over one short offline session. */
async function e03(driver: Driver): Promise<CaseOutcome> {
  const state = controlledState(driver.pack, 1, seed89, '30');
  await driver.prime(state);
  await driver.initialize();
  await setPolicies(driver, {
    overflow: 'SELL_NEW', retain: [],
    sell: [{ id: 'diag.sell.weight', enabled: true, predicate: { type: 'WEIGHT', minG: 1 } }],
    replenish: { enabled: true, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
  });
  await fishWith(driver, { baitId: 'bait.worm' });
  await driver.onHide();
  driver.clockTo(240_000);
  await driver.onShow();
  const loaded = validLoad(await driver.load());
  const finalState = loaded.state as GameState;
  const reasons = new Map<string, number>();
  for (const entry of finalState.ledger) reasons.set(entry.reason, (reasons.get(entry.reason) ?? 0) + 1);
  assert((reasons.get('BAIT_BUY') ?? 0) > 1, 'E03 real replenishment count');
  assert((reasons.get('AUTO_SALE') ?? 0) > 0, 'E03 automatic sale missing');
  let maxReference = 0n;
  for (const settlement of finalState.recentSettlements) {
    const reference = BigInt(settlement.referenceBaitGold);
    if (reference > maxReference) maxReference = reference;
  }
  assert.equal(maxReference, 2n, 'E03 reference bait gold');
  const report = unwrap(driver.read.reports({ limit: 10 }), 'E03 report').items[0];
  assert(report, 'E03 offline report missing');
  assert.equal(report.startedAt, 0);
  assert.equal(report.endedAt, 240_000);
  assert.equal(report.acc.fishingMs + report.acc.pausedMs + report.acc.lostMs, 240_000, 'E03 offline time conservation');
  return { terminals: Number(finalState.fishing.lastTerminalAttemptSeq), finalRevision: loaded.revision,
    details: { reasons: Object.fromEntries(reasons), maxReference: maxReference.toString() } };
}

/** E04: C03 positive domain — new game, SELL_NEW overflow, one 8h offline slice. */
async function e04(driver: Driver): Promise<CaseOutcome> {
  await driver.initialize();
  verifyNewGame(driver);
  await setPolicies(driver, { overflow: 'SELL_NEW', retain: [], sell: [] });
  await fishWith(driver, {});
  await driver.onHide();
  driver.clockTo(28_800_000);
  await driver.onShow();
  const loaded = validLoad(await driver.load());
  const finalState = loaded.state as GameState;
  assert.equal(finalState.cursorMs, 28_800_000, 'E04 offline end');
  assert(finalState.ledger.some(entry => entry.reason === 'AUTO_SALE'), 'E04 automatic sale missing');
  return { terminals: Number(finalState.fishing.lastTerminalAttemptSeq), finalRevision: loaded.revision,
    details: { gold: finalState.gold, warehouse: finalState.warehouseTierId } };
}

/** E05: C04 ledger domain — controlled level 8, SELL_NEW + weight sell + replenish, one 8h offline slice. */
async function e05(driver: Driver): Promise<CaseOutcome> {
  const state = controlledState(driver.pack, 8, seed89, '20000');
  assert.equal(state.totalPointsGranted, '35', 'E05 controlled points');
  await driver.prime(state);
  await driver.initialize();
  await setPolicies(driver, {
    overflow: 'SELL_NEW', retain: [],
    sell: [{ id: 'diag.sell.weight', enabled: true, predicate: { type: 'WEIGHT', minG: 1 } }],
    replenish: { enabled: true, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
  });
  await fishWith(driver, { baitId: 'bait.worm' });
  await driver.onHide();
  driver.clockTo(28_800_000);
  await driver.onShow();
  const loaded = validLoad(await driver.load());
  const finalState = loaded.state as GameState;
  assert.equal(finalState.ledger.length, 1000, 'E05 ledger must be trimmed to its retention window');
  assert(finalState.ledger.some(entry => entry.reason === 'BAIT_BUY'), 'E05 replenishment missing in window');
  assert(finalState.ledger.some(entry => entry.reason === 'AUTO_SALE'), 'E05 automatic sale missing in window');
  return { terminals: Number(finalState.fishing.lastTerminalAttemptSeq), finalRevision: loaded.revision,
    details: { gold: finalState.gold } };
}

/** E06: C02 failure domain — real three-slot save port failure, unchanged disk, reopen, one legal commit. */
async function e06(driver: Driver): Promise<CaseOutcome> {
  await driver.initialize();
  verifyNewGame(driver);
  unwrap(await driver.dispatch({ type: 'START_FISHING' }), 'E06 start');
  driver.clockTo(60_000);
  await driver.tick();
  const fish = unwrap(driver.read.fish({ sort: 'TIME_DESC', limit: 20 }), 'E06 fish page').items.find(item => !item.manualLocked);
  assert(fish, 'E06 first unlocked fish missing');
  const before = validLoad(await driver.load());
  driver.failNext();
  const command: Command = { type: 'SELL_FISH', fishIds: [fish.id], confirmProtected: true };
  const failed = await driver.dispatch(command);
  assert.equal(failed.ok, false, 'E06 injected commit must fail');
  if (!failed.ok) assert.equal(failed.error.code, 'SAVE_IO', 'E06 failure code');
  const unchanged = validLoad(await driver.load());
  assert.deepStrictEqual(unchanged, before, 'E06 failed commit changed the confirmed save');
  assert.equal(driver.read.persistence().status, 'FROZEN', 'E06 persistence must freeze after SAVE_IO');
  await driver.reopen();
  const result = unwrap(await driver.dispatch(command), 'E06 legal retry');
  const after = validLoad(await driver.load());
  const beforeState = before.state as GameState;
  const afterState = after.state as GameState;
  assert.equal(BigInt(afterState.gold) - BigInt(beforeState.gold), BigInt(result.goldDelta), 'E06 retry gold delta');
  assert.equal(afterState.fish[fish.id], undefined, 'E06 sold fish must be removed');
  return { terminals: Number(afterState.fishing.lastTerminalAttemptSeq), finalRevision: after.revision,
    details: { fishId: fish.id, goldDelta: result.goldDelta } };
}

const cases: Record<CaseId, (driver: Driver) => Promise<CaseOutcome>> = {
  E01: e01, E02: e02, E03: e03, E04: e04, E05: e05, E06: e06,
};

export async function runCase(caseId: CaseId, driver: Driver): Promise<CaseOutcome> {
  return cases[caseId](driver);
}
