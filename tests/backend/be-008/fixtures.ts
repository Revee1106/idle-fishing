/**
 * BE-008 fixtures: a RELEASE-valid experimental configuration covering
 * commands, tanks, offers and multi-region flows, plus controllable test
 * ports for the application coordinator.
 *
 * This is test content only; it is NOT formal game content and must never be
 * copied into config/rules or config/content.
 */
import assert from 'node:assert/strict';
import type {
  AdPlaybackResult, AdResultReceiver, AdTarget, ClockProvider, Command, ConfigSnapshot, DeleteBinding, FishInstance,
  GameState, Id, IdentityProvider, LoadResult, Nat, PersistenceView, Result, SaveRepository, Selection, VersionResolver,
} from '@idle-fishing/contracts';
import {
  applyCommand, createProductionFishingEngine, initializeState,
} from '../../../packages/game-core/src/engine/index.ts';
import { natFromBigInt, natToBigInt } from '../../../packages/game-core/src/math/nat.ts';
import type { AdBoundary, AdTimers, DeleteEvidencePort } from '../../../packages/game-application/src/index.ts';
import { createGameApplication, type GameApplication } from '../../../packages/game-application/src/index.ts';
import { baseRaw, gameState, unwrap, versionsFor } from '../be-007/fixtures.ts';
import { release } from '../be-003/fixtures.ts';

export { versionsFor, unwrap, release };

export type RawConfig = ReturnType<typeof baseRaw>;

export const commandSpecies = 'species.carp';

function zeroStats(value = '0'): Record<'strength' | 'skill' | 'agility' | 'perception' | 'luck', string> {
  return { strength: value, skill: value, agility: value, perception: value, luck: value };
}

function carrotSpecies(overrides: Record<string, unknown>) {
  const raw = baseRaw();
  const species = JSON.parse(JSON.stringify(raw.species['species.carp'])) as Record<string, unknown>;
  return { ...species, ...overrides };
}

/** RELEASE-valid experimental command/tank/offer configuration. */
export function commandConfig(alter?: (raw: ReturnType<typeof baseRaw>) => void): ConfigSnapshot {
  const raw = baseRaw();
  raw.rods['rod.plus'] = {
    id: 'rod.plus', nameKey: 'name.rod.plus', type: 'plus', quality: 'common', isSpecial: false,
    statBonus: { strength: '1', skill: '0', agility: '0', perception: '0', luck: '0' },
    maxCastM: 4, maxDepthM: 5, capacityN: 120, control: 1.1, sensitivity: 0.55,
    reelEfficiency: 1, castBaseMs: 1000, castMsPerM: 100, useCondition: { type: 'ALL', children: [] },
  };
  raw.lines['line.plus'] = {
    id: 'line.plus', nameKey: 'name.line.plus', material: 'nylon', quality: 'common', lengthM: 12,
    capacityN: 120, stealth: 0.5, burstBuffer: 0.5, signal: 0.5, useCondition: { type: 'ALL', children: [] },
  };
  raw.regions['region.river'] = {
    id: 'region.river', nameKey: 'name.region.river', waterType: 'FRESH', hidden: false,
    unlockCondition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' },
    unlockCostGold: '50', weatherProfileId: 'weather.pond', eventIds: [],
  };
  raw.positions['position.river.bank'] = {
    id: 'position.river.bank', regionId: 'region.river', distanceBand: 'near', depthBand: 'shallow',
    distanceM: 2, depthM: 1, hidden: false, enabled: true, biteBaseMs: 1000,
  };
  raw.populations['population.river.carp'] = {
    id: 'population.river.carp', positionId: 'position.river.bank', speciesId: 'species.carp',
    baseWeight: 1, activityMultiplier: 1, gradeMultipliers: {}, colorMultipliers: {},
    environmentProfileId: 'env.pond', eligibility: { type: 'ALL', children: [] },
  };
  raw.species['species.abyss'] = carrotSpecies({
    id: 'species.abyss', nameKey: 'name.species.abyss', waterType: 'SPECIAL', visibility: 'NORMAL',
    compatibilityTags: ['deep'], publicRegionIds: [],
  }) as never;
  raw.species['species.hidden'] = carrotSpecies({
    id: 'species.hidden', nameKey: 'name.species.hidden', waterType: 'FRESH', visibility: 'HIDDEN',
    publicRegionIds: ['region.pond'],
  }) as never;
  raw.tanks = {
    'tank.basic': {
      id: 'tank.basic', waterType: 'FRESH', allowedTags: [], maxWeightG: 250, spaceUnits: '5',
      priceGold: '30', condition: { type: 'ALL', children: [] }, upgradeFromIds: [],
    },
    'tank.premium': {
      id: 'tank.premium', waterType: 'FRESH', allowedTags: ['special'], maxWeightG: 250, spaceUnits: '20',
      priceGold: '100', condition: { type: 'ALL', children: [] }, upgradeFromIds: ['tank.basic'],
    },
    'tank.cramped': {
      id: 'tank.cramped', waterType: 'FRESH', allowedTags: [], maxWeightG: 250, spaceUnits: '6',
      priceGold: '110', condition: { type: 'ALL', children: [] }, upgradeFromIds: ['tank.basic'],
    },
    'tank.small': {
      id: 'tank.small', waterType: 'FRESH', allowedTags: [], maxWeightG: 100, spaceUnits: '20',
      priceGold: '95', condition: { type: 'ALL', children: [] }, upgradeFromIds: [],
    },
    'tank.salt': {
      id: 'tank.salt', waterType: 'SALT', allowedTags: [], maxWeightG: 250, spaceUnits: '10',
      priceGold: '40', condition: { type: 'ALL', children: [] }, upgradeFromIds: [],
    },
    'tank.deep': {
      id: 'tank.deep', waterType: 'SPECIAL', allowedTags: ['deep'], maxWeightG: 300, spaceUnits: '10',
      priceGold: '50', condition: { type: 'ALL', children: [] }, upgradeFromIds: [],
    },
    'tank.deepB': {
      id: 'tank.deepB', waterType: 'SPECIAL', allowedTags: [], maxWeightG: 300, spaceUnits: '10',
      priceGold: '60', condition: { type: 'ALL', children: [] }, upgradeFromIds: [],
    },
  };
  raw.warehouse['warehouse.2'] = {
    id: 'warehouse.2', previousId: 'warehouse.1', capacity: 60, costGold: '200',
  };
  raw.slots['slot.2'] = {
    id: 'slot.2', previousId: 'slot.1', capacity: 3, costGold: '200',
  };
  raw.offers['offer.rod.plus'] = {
    id: 'offer.rod.plus', item: { kind: 'ROD', id: 'rod.plus' }, priceGold: '80',
    condition: { type: 'ALL', children: [] }, enabled: true,
  };
  raw.offers['offer.line.plus'] = {
    id: 'offer.line.plus', item: { kind: 'LINE', id: 'line.plus' }, priceGold: '60',
    condition: { type: 'ALL', children: [] }, enabled: true,
  };
  raw.offers['offer.reusable'] = {
    id: 'offer.reusable', item: { kind: 'BAIT', id: 'bait.reusable' }, priceGold: '40',
    condition: { type: 'ALL', children: [] }, enabled: true,
  };
  alter?.(raw);
  return release(raw);
}

// ---------------------------------------------------------------------------
// Engine-level helpers.
// ---------------------------------------------------------------------------

/** RELEASE-valid premium bait advertising supply for R1-03/R2-01 scenarios. */
export function adSupplyConfig(alter?: (raw: RawConfig) => void): ConfigSnapshot {
  return commandConfig((raw) => {
    raw.baits['bait.consumable'].adSupplyTier = 'tier.premium';
    raw.ads.baitSupply['bait.consumable'] = { count: '5', quotaGroup: 'ad.premium', dailyLimit: 1 };
    alter?.(raw);
  });
}

/**
 * A VALID load result backed by a real initialized state, for app-level
 * business-gate scenarios (R2). `mutate` edits the persisted snapshot only.
 */
export function validStateLoad(
  cfg: ConfigSnapshot, mutate?: (state: GameState) => void,
): Extract<LoadResult, { kind: 'VALID' }> {
  const state = initializeState(cfg, {
    playerId: 'loaded.player', saveEpoch: 'loaded.epoch', rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  mutate?.(state);
  return {
    kind: 'VALID',
    state: JSON.parse(JSON.stringify(state)) as GameState,
    schemaVersion: 1,
    epoch: state.saveEpoch,
    revision: '1',
    recovered: false,
  };
}

export function offlineReport(
  state: GameState, overrides: Partial<import('@idle-fishing/contracts').OfflineReport> = {},
): import('@idle-fishing/contracts').OfflineReport {
  const id = `${state.saveEpoch}:report:1`;
  return {
    id, sessionId: `${state.saveEpoch}:offline:1`,
    startedAt: state.cursorMs, endedAt: state.cursorMs + 1000, deadline: state.cursorMs + 2000,
    acc: {
      fishingMs: 1000, pausedMs: 0, lostMs: 0, attempts: '1', completedAttempts: '1', successes: '1',
      failures: {
        STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0',
      },
      empty: '0', replacement: '0', xp: '10', levels: '0', goldIn: '20', goldOut: '10',
      newFishAutoSaleGold: '20', consumedBaitReferenceGold: '10', fishValueGold: '20',
      baitUsed: {}, baitBought: {}, baitOverflow: {}, highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
    },
    adEligibleGold: '10', adRewardGold: '5', claimExpiresAt: state.cursorMs + 90_000_000, adClaimed: false,
    configVersion: state.version.configVersion,
    ...overrides,
  };
}

export function freshState(cfg: ConfigSnapshot, at = cfg.world.anchorRealMs): GameState {
  return gameState(cfg, at);
}

export function runCommand(
  state: Readonly<GameState>, cfg: ConfigSnapshot, command: Command,
): Result<{ state: GameState; reply: Omit<import('@idle-fishing/contracts').CommandReply, 'revision'>; mustCommit: boolean }> {
  return applyCommand(state, command, versionsFor(cfg));
}

export function expectCommand(
  state: Readonly<GameState>, cfg: ConfigSnapshot, command: Command,
): { state: GameState; reply: Omit<import('@idle-fishing/contracts').CommandReply, 'revision'>; mustCommit: boolean } {
  return unwrap(runCommand(state, cfg, command));
}

export function expectCommandError(
  state: Readonly<GameState>, cfg: ConfigSnapshot, command: Command, code: string,
): void {
  const result = runCommand(state, cfg, command);
  assert.equal(result.ok, false, `expected ${code} but the command succeeded`);
  if (!result.ok) assert.equal(result.error.code, code, JSON.stringify(result.error));
}

export const productionEngine = createProductionFishingEngine();

export function startAt(cfg: ConfigSnapshot, at = cfg.world.anchorRealMs): GameState {
  const state = freshState(cfg, at);
  state.fishing.enabled = true;
  return unwrap(productionEngine.tryStart(state, versionsFor(cfg), true));
}

export function advanceTo(cfg: ConfigSnapshot, state: GameState, targetMs: number, allowStart = true): GameState {
  let current = state;
  for (let slice = 0; slice < 1000; slice += 1) {
    const step = unwrap(productionEngine.advanceUntil(current, targetMs, {
      mode: 'ONLINE', versions: versionsFor(cfg), maxNodes: 1000, allowStartAtTarget: allowStart,
    }));
    current = step.state;
    if (step.reachedTarget) return current;
  }
  throw new Error('advance did not reach its target');
}

export function advanceBy(cfg: ConfigSnapshot, state: GameState, ms: number, allowStart = true): GameState {
  return advanceTo(cfg, state, state.cursorMs + ms, allowStart);
}

/** State in WAITING with partial progress preserved. */
export function waitingState(cfg: ConfigSnapshot): GameState {
  return advanceBy(cfg, startAt(cfg), 150);
}

/** State in FIGHTING with the plan locked. */
export function fightingState(cfg: ConfigSnapshot): GameState {
  return advanceBy(cfg, startAt(cfg), 1500);
}

/** State after a deterministic SUCCESS settlement, sitting in PREPARING. */
export function preparingState(cfg: ConfigSnapshot): GameState {
  return advanceBy(cfg, startAt(cfg), 2150);
}

export function selectionFor(cfg: ConfigSnapshot, baitId = cfg.initial.freeBaitId): Selection {
  return {
    regionId: cfg.initial.regionId, positionId: cfg.initial.positionId,
    rodId: cfg.initial.rodId, lineId: cfg.initial.lineId, baitId,
  };
}

export interface InstalledFishOptions {
  readonly id: string;
  readonly weightG: number;
  readonly catchAt: number;
  readonly colorId?: string;
  readonly speciesId?: string;
  readonly manualLocked?: boolean;
  readonly owner?: FishInstance['owner'];
  readonly flags?: FishInstance['flags'];
}

/** Install a held fish plus its archive without running the settlement. */
export function installFish(state: GameState, cfg: ConfigSnapshot, options: InstalledFishOptions): FishInstance {
  const speciesId = options.speciesId ?? commandSpecies;
  const species = cfg.species[speciesId];
  assert.ok(species, `missing species: ${speciesId}`);
  const band = species.bands.find(({ minG, maxG }) => minG <= options.weightG && options.weightG <= maxG);
  assert.ok(band, 'fixture weight has no configured band');
  const colorId = options.colorId ?? 'normal';
  assert.ok(species.colors.some(({ id }) => id === colorId), `missing color: ${colorId}`);
  const archiveId = `${state.saveEpoch}:archive:${options.id}`;
  const castSelection = selectionFor(cfg);
  state.archives[archiveId] = {
    id: archiveId,
    rarityAtCatch: species.rarity,
    fish: {
      id: options.id, speciesId, populationId: 'population.pond.carp', weightG: options.weightG,
      grade: band.grade, colorId, biteAt: options.catchAt,
      environment: {
        regionId: cfg.initial.regionId, gameMs: 0, dayPhaseId: 'phase.day', weatherId: 'clear', activeEvents: [],
      },
    },
    cast: {
      selection: castSelection,
      stats: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
      level: '1', version: { ...cfg.version }, requiredLineM: 5, baitReferenceGold: '0',
      startedAt: options.catchAt,
    },
    catchAt: options.catchAt,
    catchEnvironment: {
      regionId: cfg.initial.regionId, gameMs: 0, dayPhaseId: 'phase.day', weatherId: 'clear', activeEvents: [],
    },
    flags: options.flags ?? { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false },
  };
  const fish: FishInstance = {
    id: options.id, rarityAtCatch: species.rarity, archiveId, speciesId, weightG: options.weightG,
    grade: band.grade, colorId, catchAt: options.catchAt,
    owner: options.owner ?? { kind: 'WAREHOUSE' },
    manualLocked: options.manualLocked ?? false,
    flags: options.flags ?? { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false },
  };
  state.fish[fish.id] = fish;
  return fish;
}

export function setGold(state: GameState, gold: Nat): void {
  // Test-only synthetic balance: drop the retained ledger so the mandatory
  // balance continuity and tail checks stay meaningful for later commands.
  state.gold = gold;
  state.ledger = [];
}

export function installBaitReservation(state: GameState, cfg: ConfigSnapshot, baitId: string, reward: Nat): void {
  state.ads.request = {
    id: `${state.saveEpoch}:ad:1`, seq: '1', status: 'SHOWING',
    createdAt: state.cursorMs, expiresAt: state.cursorMs + 60_000,
    target: { kind: 'BAIT', baitId }, quotaDay: state.ads.quotaDay, quotaGroup: 'ad.bait',
    configVersion: cfg.version.configVersion, reward,
  };
  state.ads.nextSeq = '2';
}

export function nat(value: bigint): Nat {
  return natFromBigInt(value);
}

export function big(value: Nat): bigint {
  return natToBigInt(value);
}

// ---------------------------------------------------------------------------
// Controllable application ports (test-only).
// ---------------------------------------------------------------------------

export class FakeClock implements ClockProvider {
  wall: number;
  mono: number;

  constructor(start: number) {
    this.wall = start;
    this.mono = 0;
  }

  wallNowMs(): number {
    return this.wall;
  }

  monotonicNowMs(): number {
    return this.mono;
  }

  advance(ms: number): void {
    this.wall += ms;
    this.mono += ms;
  }

  jumpWall(ms: number): void {
    this.wall += ms;
  }
}

export class FakeIdentity implements IdentityProvider {
  private counter = 0;
  seed = 89;

  newId(): Id {
    this.counter += 1;
    return `id.${this.counter}`;
  }

  seed32(): number {
    return this.seed;
  }
}

export type CommitMode = 'OK' | 'FAILED' | 'UNCERTAIN' | 'CONFLICT' | 'FROZEN';

export class MemorySave implements SaveRepository {
  loadResult: LoadResult = { kind: 'EMPTY' };
  loadThrows = false;
  beginEpochResult: Result<void> = { ok: true, data: undefined };
  nextCommit: CommitMode = 'OK';
  recoverResult: import('@idle-fishing/contracts').RecoveryResult | null = null;
  recoverWith: ((options: import('@idle-fishing/contracts').RepositoryRecoverOptions)
    => import('@idle-fishing/contracts').RecoveryResult) | null = null;
  clearResult: Result<void> = { ok: true, data: undefined };
  readonly calls: string[] = [];
  readonly begunEpochs: Id[] = [];
  commitCount = 0;
  committed: { epoch: Id; revision: Nat; state: GameState } | null = null;
  lastClearBinding: DeleteBinding | null = null;
  private revision = 0n;

  async beginEpoch(epoch: Id): Promise<Result<void>> {
    this.calls.push(`beginEpoch:${epoch}`);
    this.begunEpochs.push(epoch);
    if (this.beginEpochResult.ok) {
      // A newly authorized epoch owns its own physical revision sequence.
      this.revision = 0n;
      this.committed = null;
    }
    return this.beginEpochResult;
  }

  async load(): Promise<LoadResult> {
    this.calls.push('load');
    if (this.loadThrows) throw new Error('INJECTED_LOAD_IO');
    return this.loadResult;
  }

  async commit(state: Readonly<GameState>, expectedRevision: Nat | null):
    Promise<import('@idle-fishing/contracts').CommitResult> {
    this.calls.push(`commit:${state.saveEpoch}:${expectedRevision ?? 'null'}`);
    const mode = this.nextCommit;
    this.nextCommit = 'OK';
    if (mode === 'FAILED') return { kind: 'FAILED', detail: 'INJECTED_FAILED' };
    if (mode === 'UNCERTAIN') return { kind: 'UNCERTAIN', detail: 'INJECTED_UNCERTAIN' };
    if (mode === 'CONFLICT') return { kind: 'CONFLICT', detail: 'INJECTED_CONFLICT' };
    if (mode === 'FROZEN') return { kind: 'FROZEN', reason: 'WRITE_CAPABILITY_UNAVAILABLE' };
    this.commitCount += 1;
    this.revision += 1n;
    this.committed = { epoch: state.saveEpoch, revision: this.revision.toString(), state: JSON.parse(JSON.stringify(state)) };
    return { kind: 'COMMITTED', revision: this.revision.toString() };
  }

  async recover(options: import('@idle-fishing/contracts').RepositoryRecoverOptions):
    Promise<import('@idle-fishing/contracts').RecoveryResult> {
    this.calls.push(`recover:${options.mode}`);
    if (this.recoverWith) return this.recoverWith(options);
    if (this.recoverResult) return this.recoverResult;
    if (!this.committed) return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    return {
      outcome: 'RECOVERED_VALID',
      save: {
        kind: 'VALID', state: JSON.parse(JSON.stringify(this.committed.state)),
        schemaVersion: 1, epoch: this.committed.epoch, revision: this.committed.revision, recovered: false,
      },
    };
  }

  async clear(binding: DeleteBinding): Promise<Result<void>> {
    this.calls.push('clear');
    this.lastClearBinding = JSON.parse(JSON.stringify(binding));
    return this.clearResult;
  }
}

export class FakeEvidence implements DeleteEvidencePort {
  private readonly persistence: () => PersistenceView;

  constructor(persistence: () => PersistenceView) {
    this.persistence = persistence;
  }

  async observe(): ReturnType<DeleteEvidencePort['observe']> {
    const current = this.persistence();
    return current.status === 'READY'
      ? { ok: true, data: { identity: current.identity, revision: current.revision, evidenceHash: '0'.repeat(64) } }
      : { ok: false, error: { code: 'SAVE_IO', retryable: false } };
  }
}

export class FakeAdProvider implements AdBoundary {
  readonly targets: AdTarget[] = [];
  readonly requestIds: Id[] = [];
  readonly receivers = new Map<Id, AdResultReceiver>();
  mode: 'OK' | 'UNAVAILABLE' | 'THROW' = 'OK';
  autoResult: AdPlaybackResult | null = null;

  /** Synchronous, side-effect-free capability projection (test capability only). */
  isAvailable(_target: AdTarget): boolean {
    return this.mode !== 'UNAVAILABLE';
  }

  show(requestId: Id, target: AdTarget, onResult: AdResultReceiver): void {
    if (this.mode === 'UNAVAILABLE') throw new Error('advertising is unavailable');
    this.targets.push(target);
    this.requestIds.push(requestId);
    this.receivers.set(requestId, onResult);
    if (this.autoResult !== null) onResult(this.autoResult);
    if (this.mode === 'THROW') throw new Error('advertising playback failed');
  }

  emit(requestId: Id, result: AdPlaybackResult): void {
    this.receivers.get(requestId)?.(result);
  }

  cancel(requestId: Id): void {
    this.emit(requestId, { result: 'CANCELLED', errorCode: 'AD_CANCELLED' });
  }
}

export class FakeTimers implements AdTimers {
  private seq = 0;
  private readonly tasks = new Map<number, { run: () => void; delayMs: number }>();

  setTimeout(run: () => void, delayMs: number): unknown {
    const id = ++this.seq;
    this.tasks.set(id, { run, delayMs });
    return id;
  }

  clearTimeout(handle: unknown): void {
    if (typeof handle === 'number') this.tasks.delete(handle);
  }

  /** Runs queued tasks whose delay is <= maxDelayMs (sorted by delay). */
  runDelay(maxDelayMs: number): void {
    const due = [...this.tasks.entries()]
      .filter(([, task]) => task.delayMs <= maxDelayMs)
      .sort((a, b) => a[1].delayMs - b[1].delayMs);
    for (const [id, task] of due) {
      this.tasks.delete(id);
      task.run();
    }
  }

  pending(): number {
    return this.tasks.size;
  }
}

export interface AppHarness {
  readonly app: GameApplication;
  readonly cfg: ConfigSnapshot;
  readonly save: MemorySave;
  readonly clock: FakeClock;
  readonly identity: FakeIdentity;
  readonly evidence: FakeEvidence;
  readonly versions: VersionResolver;
  readonly timers: FakeTimers;
}

export function appHarness(cfg: ConfigSnapshot, options?: {
  ad?: AdBoundary; load?: LoadResult; withEvidence?: boolean;
}): AppHarness {
  const save = new MemorySave();
  if (options?.load) save.loadResult = options.load;
  const clock = new FakeClock(cfg.world.anchorRealMs);
  const identity = new FakeIdentity();
  const versions = versionsFor(cfg);
  const evidence = new FakeEvidence(() => app.read.persistence());
  const timers = new FakeTimers();
  const app: GameApplication = createGameApplication({
    versions,
    engine: createProductionFishingEngine(),
    save,
    clock,
    identity,
    storageDomain: 'test.domain',
    timers,
    ...(options?.ad === undefined ? {} : { ad: options.ad }),
    ...(options?.withEvidence === false ? {} : { deleteEvidence: evidence }),
  });
  return { app, cfg, save, clock, identity, evidence, versions, timers };
}
