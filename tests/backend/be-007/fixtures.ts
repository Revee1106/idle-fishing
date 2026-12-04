import assert from 'node:assert/strict';
import type {
  Attempt, CastSnapshot, ConfigSnapshot, FishInstance, FightPlan, GameConfig, GameState, PlannedFish, Result,
  Selection, VersionResolver,
} from '@idle-fishing/contracts';
import { initializeState, settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { projectEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { natFromBigInt, natToBigInt } from '../../../packages/game-core/src/math/nat.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { configFixture, release, stats } from '../be-003/fixtures.ts';

export const speciesId = 'species.carp';
export const populationId = 'population.pond.carp';
export const baitId = 'bait.consumable';
export const seed = 89;

export function unwrap<T>(result: Result<T>): T {
  assert.ok(result.ok, JSON.stringify(result));
  return result.data;
}

export function runSettlement(state: GameState, cfg: ConfigSnapshot) {
  return unwrap(settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg)));
}

export function versionsFor(current: ConfigSnapshot, ...older: ConfigSnapshot[]): VersionResolver {
  return {
    current: () => current,
    get: (requested) => [current, ...older].find(({ version }) =>
      version.configVersion === requested.configVersion && version.schemaVersion === requested.schemaVersion &&
      version.engineVersion === requested.engineVersion),
    getManifest: () => undefined,
  };
}

/** Deterministic timing and zero natural risks: every cast produces a normal catch. */
export function baseRaw(alter?: (raw: GameConfig) => void): GameConfig {
  const raw = configFixture();
  raw.weather['weather.pond'].durationGameMs.clear = { min: 720_000, max: 720_000 };
  raw.timing.cast = { ...raw.timing.cast, minWorkMs: 100, maxWorkMs: 100 };
  raw.timing.fight = { ...raw.timing.fight, minWorkMs: 1000, maxWorkMs: 1000 };
  raw.timing.prepare = { ...raw.timing.prepare, minWorkMs: 200, maxWorkMs: 200 };
  raw.timing.triangle = { a: 1, mode: 1, b: 1 };
  raw.attributes.initial.strength = '0';
  raw.capture.strengthMaxRisk = 0;
  raw.species[speciesId].combat.baseHookRisk = 0;
  raw.species[speciesId].combat.baseErrorRisk = 0;
  alter?.(raw);
  return raw;
}

export function config(alter?: (raw: GameConfig) => void): ConfigSnapshot {
  return release(baseRaw(alter));
}

function xpProfile(raw: GameConfig): void {
  const species = raw.species[speciesId];
  species.colors.push({ ...species.colors[0], id: 'gold', xpBonusRate: 0.1, priceMultiplier: 3 });
  species.xp = {
    ...species.xp, baseXp: '100', referenceG: 25, weightExponent: 0.5, weightMultiplier: { min: 0.3, max: 5 },
    firstSpeciesXp: '11', firstRegionXp: '13', firstColorXp: { gold: '17' },
  };
  species.price = { baseGold: '50', referenceG: 25, weightExponent: 0.5 };
  raw.growth = {
    ...raw.growth, nextLevelA: 100, nextLevelB: 1, failRatio: 0.2, failXpCap: '20', capabilityExponent: 1,
    recordRelativeThreshold: 0.01, recordAbsoluteThresholdG: 1, recordRewardXp: '19', maxLevelUpsPerTransaction: 100,
  };
  raw.ads.goldRate = 0.5;
  raw.inventory.maxBatch = 200;
}

export function xpConfig(alter?: (raw: GameConfig) => void): ConfigSnapshot {
  return config((raw) => {
    xpProfile(raw);
    alter?.(raw);
  });
}

/** Event/reward/achievement/discovery/pity scenario used by IF-007 acceptance tests. */
export function eventConfig(alter?: (raw: GameConfig) => void): ConfigSnapshot {
  return release(baseRaw((raw) => {
    xpProfile(raw);
    raw.cosmetics = {
      'cosmetic.title': { id: 'cosmetic.title', kind: 'TITLE', nameKey: 'name.cosmetic.title' },
    };
    raw.rewards = {
      'reward.gold': { id: 'reward.gold', items: [{ type: 'GOLD', amount: '25' }] },
      'reward.xp': { id: 'reward.xp', items: [{ type: 'XP', amount: '40' }] },
      'reward.bait': { id: 'reward.bait', items: [{ type: 'BAIT', baitId, count: '5' }] },
      'reward.specialRod': {
        id: 'reward.specialRod',
        items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.gold' }],
      },
      'reward.discovery': { id: 'reward.discovery', items: [{ type: 'DISCOVERY', discoveryId: 'discovery.first' }] },
      'reward.pityDiscovery': { id: 'reward.pityDiscovery', items: [{ type: 'DISCOVERY', discoveryId: 'discovery.pity' }] },
      'reward.cosmetic': { id: 'reward.cosmetic', items: [{ type: 'COSMETIC', cosmeticId: 'cosmetic.title' }] },
      'reward.mixed': {
        id: 'reward.mixed',
        items: [
          { type: 'GOLD', amount: '7' }, { type: 'XP', amount: '40' }, { type: 'BAIT', baitId, count: '5' },
          { type: 'COSMETIC', cosmeticId: 'cosmetic.title' },
        ],
      },
    };
    raw.events = {
      'event.env': raw.events['event.env'],
      'event.extra.gold': {
        id: 'event.extra.gold', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.gold', claimKey: 'claim.extra.gold',
      },
      'event.extra.xp': {
        id: 'event.extra.xp', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.xp', claimKey: 'claim.extra.xp',
      },
      'event.extra.bait': {
        id: 'event.extra.bait', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.bait', claimKey: 'claim.extra.bait',
      },
      'event.extra.discovery': {
        id: 'event.extra.discovery', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.discovery', claimKey: 'claim.extra.discovery',
      },
      'event.extra.cosmetic': {
        id: 'event.extra.cosmetic', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.cosmetic', claimKey: 'claim.extra.cosmetic',
      },
      'event.extra.dup': {
        id: 'event.extra.dup', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.specialRod',
      },
      'event.extra.pity': {
        id: 'event.extra.pity', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 0, pityId: 'pity.discovery', rewardId: 'reward.pityDiscovery',
      },
      'event.extra.fail': {
        id: 'event.extra.fail', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'OUTCOME', value: 'FAILURE' }, chance: 1, rewardId: 'reward.gold', claimKey: 'claim.fail',
      },
      'event.replacement': {
        id: 'event.replacement', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.gold',
        claimKey: 'claim.replacement', recoveryMs: 1000,
      },
    };
    raw.discoveries = {
      'discovery.first': {
        id: 'discovery.first', hidden: false, condition: { type: 'OUTCOME', value: 'SUCCESS' },
        unlockRegionIds: [], unlockPositionIds: ['position.pond.shore'], logKey: 'log.discovery.first',
      },
      'discovery.pity': {
        id: 'discovery.pity', hidden: false,
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '999' },
        unlockRegionIds: [], unlockPositionIds: [], logKey: 'log.discovery.pity',
      },
    };
    raw.achievements = {
      'achievement.catch1': {
        id: 'achievement.catch1', nameKey: 'name.achievement.catch1', visibility: 'NORMAL',
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' }, rewardId: 'reward.gold',
      },
      'achievement.level2': {
        id: 'achievement.level2', nameKey: 'name.achievement.level2', visibility: 'NORMAL',
        condition: { type: 'LEVEL', min: '2' }, rewardId: 'reward.xp',
      },
      'achievement.stage0': {
        id: 'achievement.stage0', nameKey: 'name.achievement.stage0', visibility: 'NORMAL',
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '2' }, rewardId: 'reward.gold',
        stageGroup: 'stage.catch', stageOrder: 0,
      },
      'achievement.stage1': {
        id: 'achievement.stage1', nameKey: 'name.achievement.stage1', visibility: 'NORMAL',
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' }, rewardId: 'reward.xp',
        stageGroup: 'stage.catch', stageOrder: 1,
      },
    };
    raw.pity = {
      'pity.discovery': {
        id: 'pity.discovery', eligible: { type: 'ALL', children: [] }, targetDiscoveryId: 'discovery.pity',
        curve: { points: [{ x: 0, y: 1 }, { x: 2, y: 2 }] }, maxMultiplier: 2,
      },
    };
    alter?.(raw);
  }));
}

/** Keep only the selected non-environment events and silence ambient achievement/discovery noise. */
export function focusedEventConfig(keep: readonly string[], alter?: (raw: GameConfig) => void): ConfigSnapshot {
  return eventConfig((raw) => {
    for (const key of Object.keys(raw.events)) {
      if (key !== 'event.env' && !keep.includes(key)) delete raw.events[key];
    }
    raw.achievements = {};
    raw.pity = {};
    for (const discovery of Object.values(raw.discoveries)) {
      discovery.condition = { type: 'STAT', key: 'successes', cmp: 'GTE', value: '999' };
    }
    alter?.(raw);
  });
}

export function scenarioConfig(alter?: (raw: GameConfig) => void): ConfigSnapshot {
  return xpConfig(alter);
}

export function claimScopeKeys(cfg: ConfigSnapshot, fish: PlannedFish): string[] {
  const regionId = fish.environment.regionId;
  assert.ok(cfg.regions[regionId]);
  return [
    JSON.stringify(['global']),
    JSON.stringify(['species', fish.speciesId]),
    JSON.stringify(['color', fish.speciesId, fish.colorId]),
    JSON.stringify(['region', regionId]),
    JSON.stringify(['regionSpecies', regionId, fish.speciesId]),
  ];
}

export function gameState(cfg: ConfigSnapshot, at = cfg.world.anchorRealMs, extra?: (state: GameState) => void): GameState {
  const state = initializeState(cfg, { playerId: 'test.player', saveEpoch: 'test.epoch', rootSeed: seed, at });
  extra?.(state);
  return state;
}

export function selectionFor(cfg: ConfigSnapshot, bait = cfg.initial.freeBaitId): Selection {
  return {
    regionId: cfg.initial.regionId, positionId: cfg.initial.positionId, rodId: cfg.initial.rodId,
    lineId: cfg.initial.lineId, baitId: bait,
  };
}

export function castFor(cfg: ConfigSnapshot, bait = cfg.initial.freeBaitId, startedAt = cfg.world.anchorRealMs): CastSnapshot {
  const selection = selectionFor(cfg, bait);
  const rod = cfg.rods[selection.rodId];
  return {
    selection,
    stats: coreModels.effectiveStats(cfg.attributes.initial, stats(), rod.statBonus),
    level: '1',
    version: { ...cfg.version },
    requiredLineM: 5,
    baitReferenceGold: cfg.baits[bait].kind === 'CONSUMABLE' ? cfg.baits[bait].referenceGold : '0',
    startedAt,
  };
}

export function plannedFish(
  cfg: ConfigSnapshot, state: GameState, weightG = 100, colorId = 'normal', id = 'test.fish',
): PlannedFish {
  const species = cfg.species[speciesId];
  const band = species.bands.find(({ minG, maxG }) => minG <= weightG && weightG <= maxG);
  if (!band) throw new Error('fixture weight has no configured band');
  const projection = projectEnvironment(cfg, state, cfg.initial.regionId);
  return {
    id, speciesId, populationId, weightG, grade: band.grade, colorId,
    biteAt: state.cursorMs, environment: { ...projection.snapshot },
  };
}

export function fightPlan(total = '1000', overrides: Partial<FightPlan> = {}): FightPlan {
  return {
    totalWork: total, baseWork: total, extraWork: '0', physicalPass: true, successProbability: 1,
    cursor: 3,
    nodes: [{ id: 'sustain', kind: 'SUSTAIN', work: natFromBigInt(natToBigInt(total) / 2n) },
      { id: 'burst', kind: 'BURST', work: natFromBigInt(natToBigInt(total) * 8n / 10n) },
      { id: 'complete', kind: 'COMPLETE', work: total }],
    ...overrides,
  };
}

export interface TerminalSpec {
  readonly outcome: 'SUCCESS' | 'FAILURE' | 'EMPTY' | 'REPLACEMENT';
  readonly weightG?: number;
  readonly colorId?: string;
  readonly failure?: Attempt['failure'];
  readonly replacementEventId?: string;
  readonly fight?: FightPlan;
}

function attachTerminal(state: GameState, cfg: ConfigSnapshot, spec: TerminalSpec): GameState {
  const seq = state.fishing.nextAttemptSeq;
  const id = `${state.saveEpoch}:attempt:${seq}`;
  const activeMs = spec.outcome === 'EMPTY' ? cfg.timing.emptyTimeoutMs : Math.max(1000, cfg.timing.fight.minRealMs);
  const cast = castFor(cfg, state.fishing.selection.baitId, state.cursorMs - activeMs);
  const fish = spec.outcome === 'SUCCESS' || spec.outcome === 'FAILURE'
    ? plannedFish(cfg, state, spec.weightG ?? 100, spec.colorId ?? 'normal', `${state.saveEpoch}:fish:${seq}`)
    : undefined;
  let fight: FightPlan | undefined;
  let required = '1000';
  if (spec.outcome === 'SUCCESS') {
    fight = spec.fight ?? coreModels.capture(fish!, cast,
      { strength: 1 - 2 ** -53, hook: 1 - 2 ** -53, error: 1 - 2 ** -53, strengthAt: 0, hookAt: 0 }, cfg);
    if (spec.fight === undefined) fight.cursor = fight.nodes.length;
    required = fight.totalWork;
    if (fight.cursor !== fight.nodes.length) throw new Error('success fixture plan is incomplete');
  } else if (spec.outcome === 'FAILURE') {
    const failure = spec.failure ?? 'HOOK';
    fight = spec.fight ?? {
      totalWork: '1000000000', baseWork: '1000000000', extraWork: '0', physicalPass: true, successProbability: 0.5, cursor: 1,
      nodes: [{ id: 'hook', kind: 'HOOK', work: '400000000', failure },
        { id: 'sustain', kind: 'SUSTAIN', work: '500000000', loadN: 20 }, { id: 'burst', kind: 'BURST', work: '800000000', loadN: 25 },
        { id: 'complete', kind: 'COMPLETE', work: '1000000000' }],
    };
    required = fight.totalWork;
  } else if (spec.outcome === 'REPLACEMENT') {
    const event = spec.replacementEventId;
    if (!event) throw new Error('replacement fixture needs an event id');
    const def = cfg.events[event];
    if (!def || def.category !== 'REPLACEMENT') throw new Error('replacement fixture event has the wrong category');
    required = natFromBigInt(BigInt(def.recoveryMs) * 1_000_000n);
  }
  const attempt: Attempt = {
    id, seq, cast, phase: 'SETTLING', activeElapsedMs: activeMs,
    work: {
      done: spec.outcome === 'FAILURE' ? fight!.nodes[fight!.cursor - 1].work : spec.outcome === 'EMPTY' ? '0' : required,
      required, activeMs, emptyMs: spec.outcome === 'EMPTY' ? activeMs : 0,
    },
    baitDebitKey: JSON.stringify(['bait', id]),
    ...(fish === undefined ? {} : { fish }),
    ...(fight === undefined ? {} : { fight }),
    ...(spec.failure === undefined ? {} : { failure: spec.failure }),
    ...(spec.replacementEventId === undefined ? {} : { replacementEventId: spec.replacementEventId }),
    outcome: spec.outcome,
    settled: false,
  };
  state.fishing.attempt = attempt;
  state.fishing.phase = 'SETTLING';
  state.fishing.nextAttemptSeq = (BigInt(seq) + 1n).toString();
  state.stats.counts.attempts = (BigInt(state.stats.counts.attempts) + 1n).toString();
  return state;
}

export function terminalState(cfg: ConfigSnapshot, spec: TerminalSpec, at = cfg.world.anchorRealMs): GameState {
  return attachTerminal(gameState(cfg, at), cfg, spec);
}

export function nextTerminal(cfg: ConfigSnapshot, previous: GameState, spec: TerminalSpec): GameState {
  const state = structuredClone(previous);
  delete state.fishing.prepare;
  state.fishing.phase = 'IDLE';
  state.fishing.nextAttemptSeq = (BigInt(state.fishing.lastTerminalAttemptSeq) + 1n).toString();
  return attachTerminal(state, cfg, spec);
}

export function oldFish(
  cfg: ConfigSnapshot, id: string, weightG: number, catchAt: number, colorId = 'normal',
  owner: FishInstance['owner'] = { kind: 'WAREHOUSE' },
): FishInstance {
  const band = cfg.species[speciesId].bands.find(({ minG, maxG }) => minG <= weightG && weightG <= maxG);
  if (!band) throw new Error('old fish weight has no configured band');
  return {
    id, rarityAtCatch: cfg.species[speciesId].rarity, archiveId: `archive.${id}`,
    speciesId, weightG, grade: band.grade, colorId, catchAt, owner, manualLocked: false,
    flags: { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false },
  };
}

export function installArchivedFish(state: GameState, cfg: ConfigSnapshot, fish: FishInstance): void {
  const historical = gameState(cfg, fish.catchAt);
  const locked = plannedFish(cfg, historical, fish.weightG, fish.colorId, fish.id);
  state.archives[fish.archiveId] = {
    id: fish.archiveId, fish: locked, cast: castFor(cfg, cfg.initial.freeBaitId, fish.catchAt),
    flags: { ...fish.flags }, rarityAtCatch: fish.rarityAtCatch, catchAt: fish.catchAt,
    catchEnvironment: { ...locked.environment, activeEvents: [...locked.environment.activeEvents] },
  };
  state.fish[fish.id] = fish;
}

export function addStock(state: GameState, bait = baitId, amount = '10'): void {
  state.baitStock[bait] = (BigInt(state.baitStock[bait] ?? '0') + BigInt(amount)).toString();
}
