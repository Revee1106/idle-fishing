import type {
  AchievementDef, Attempt, BaitOverflowNotice, CastSnapshot, ConfigSnapshot, DeepReadonly, EnvironmentSnapshot,
  EventDef, GameState, GoldEntry, Id, Nat, OfflineSession, Outcome, PlannedFish, Reward, RewardDef,
} from '@idle-fishing/contracts';
import { CoreFault, numericLimit } from '../faults.ts';
import { lerpCurve } from '../math/numeric.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import {
  evaluatePersistentOnlyCondition, evaluateSettlementCondition, conditionNeedsFish, conditionAuthorizesOutcome,
} from '../models/conditions.ts';
import { luckMultiplier } from '../models/distribution-math.ts';
import { coreModels } from '../models/index.ts';
import { configFault, own, positive, proportion, requiredDef } from '../models/invariants.ts';
import { randomApi, STREAM_PERSONAL_EVENT } from '../random/index.ts';
import { baitReservation } from './start.ts';
import { addNat, recordGold } from './gold.ts';

export type RewardSourceKind = 'EVENT' | 'ACHIEVEMENT';
export interface RewardSource { readonly kind: RewardSourceKind; readonly id: Id }

export interface RewardContext {
  readonly state: GameState;
  readonly snapshot: Readonly<GameState>;
  readonly config: ConfigSnapshot;
  readonly current: ConfigSnapshot;
  /** Settlement facts. A command transaction (persistentOnly) has none of these. */
  readonly cast?: CastSnapshot;
  readonly environment?: EnvironmentSnapshot;
  readonly outcome?: Outcome;
  readonly caughtFish?: PlannedFish;
  readonly archiveId?: Id;
  readonly trace?: DomainEventTrace[];
  readonly attemptId?: Id;
  /** Non-capture command operation label, used when no attempt exists. */
  readonly operationId?: Id;
  /** Evaluate only persistent (A+B) conditions; context leaves resolve to unknown. */
  readonly persistentOnly?: boolean;
  readonly migrationAchievements?: ReadonlySet<Id>;
  readonly session?: OfflineSession;
  readonly notices: BaitOverflowNotice[];
  readonly goldEntries: GoldEntry[];
  readonly eventIds: Id[];
  /** Stable ids of personal events that produced a permanent important fact. */
  readonly importantEvents?: Set<Id>;
  /** Stable ids of special rods actually first granted inside this transaction. */
  readonly acquiredSpecialRods?: Set<Id>;
  readonly claims: Set<Id>;
  goldDelta: bigint;
  xpTotal: bigint;
  mustCommit: boolean;
}

type Facts = Pick<GameState, 'level' | 'stats' | 'records' | 'pity' | 'unlockedRegions' | 'discoveredPositions' |
  'discoveries' | 'achievements' | 'ownedRods' | 'ownedLines' | 'ownedReusableBaits'>;
export type DomainEventKind = 'ATTEMPT_SETTLED' | 'FISH_CAUGHT' | 'RECORD_CHANGED' | 'DISCOVERY_UNLOCKED' |
  'XP_GRANTED' | 'LEVEL_UP' | 'GOLD_CHANGED' | 'ACHIEVEMENT_COMPLETED' | 'INVENTORY_CHANGED';
export interface DomainEventTrace {
  readonly kind: DomainEventKind;
  readonly id: Id;
  readonly operationId: Id;
  readonly at: number;
  readonly archiveId?: Id;
  readonly level: Nat;
  readonly gold: Nat;
  readonly goldIn: Nat;
}
type RewardAction = { kind: 'reward'; reward: Reward; source: RewardSource; chain: readonly Id[] };
type Action = RewardAction | { kind: 'xp'; amount: Nat } | { kind: 'event'; event: DomainEventTrace; facts: Facts };

function snapshotFacts(s: GameState, level = s.level): Facts {
  // Catch statistics and records are applied once, before the first event. Only
  // their mutable aggregate counters can change during reward processing.
  return { level, stats: { ...s.stats, counts: { ...s.stats.counts } }, records: s.records, pity: s.pity,
    discoveries: [...s.discoveries], achievements: [...s.achievements],
    unlockedRegions: [...s.unlockedRegions], discoveredPositions: [...s.discoveredPositions],
    ownedRods: [...s.ownedRods], ownedLines: [...s.ownedLines], ownedReusableBaits: [...s.ownedReusableBaits] };
}

function compareIds(a: Id, b: Id): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function claimKey(...parts: readonly string[]): Id {
  return JSON.stringify(parts);
}

function addClaim(ctx: RewardContext, key: Id): boolean {
  if (ctx.claims.has(key)) return false;
  ctx.state.claims.push(key);
  ctx.claims.add(key);
  return true;
}

function eventClaim(ctx: RewardContext, claim: Id | undefined): boolean {
  if (claim === undefined) return true;
  return addClaim(ctx, claimKey('event', claim));
}

function ownedEquipment(config: ConfigSnapshot, state: GameState, equipmentId: Id): boolean {
  return state.ownedRods.includes(equipmentId) || state.ownedLines.includes(equipmentId) ||
    state.ownedReusableBaits.includes(equipmentId);
}

function grantEquipment(ctx: RewardContext, equipmentId: Id): 'ROD' | 'LINE' | 'REUSABLE' | undefined {
  const rod = own(ctx.config.rods, equipmentId);
  if (rod) {
    if (!ctx.state.ownedRods.includes(equipmentId)) ctx.state.ownedRods.push(equipmentId);
    return 'ROD';
  }
  if (own(ctx.config.lines, equipmentId)) {
    if (!ctx.state.ownedLines.includes(equipmentId)) ctx.state.ownedLines.push(equipmentId);
    return 'LINE';
  }
  const bait = own(ctx.config.baits, equipmentId);
  if (bait?.kind === 'REUSABLE') {
    if (!ctx.state.ownedReusableBaits.includes(equipmentId)) ctx.state.ownedReusableBaits.push(equipmentId);
    return 'REUSABLE';
  }
  throw configFault(`invalid equipment reward reference: ${equipmentId}`);
}

function unlockDiscovery(ctx: RewardContext, discoveryId: Id, sourceId: Id, archiveId?: Id): boolean {
  const discovery = requiredDef(ctx.config.discoveries, discoveryId, 'discovery');
  const key = claimKey('discovery', discoveryId);
  if (ctx.state.discoveries.includes(discoveryId) || ctx.claims.has(key)) return false;
  for (const regionId of discovery.unlockRegionIds) {
    requiredDef(ctx.config.regions, regionId, 'discovery unlock region');
    if (!ctx.state.unlockedRegions.includes(regionId)) ctx.state.unlockedRegions.push(regionId);
  }
  for (const positionId of discovery.unlockPositionIds) {
    requiredDef(ctx.config.positions, positionId, 'discovery unlock position');
    if (!ctx.state.discoveredPositions.includes(positionId)) ctx.state.discoveredPositions.push(positionId);
  }
  ctx.state.discoveries.push(discoveryId);
  ctx.state.discoveryLog[discoveryId] = {
    at: ctx.state.cursorMs, sourceId, ...(archiveId === undefined ? {} : { archiveId }),
  };
  addClaim(ctx, key);
  if (ctx.session && !ctx.session.acc.discoveryIds.includes(discoveryId)) {
    ctx.session.acc.discoveryIds.push(discoveryId);
  }
  ctx.mustCommit = true;
  return true;
}

export class RewardProcessor {
  private readonly queue: Action[] = [];
  private readonly direct: RewardAction[] = [];
  private readonly deferredXp: Nat[] = [];
  private readonly autoDiscoveries: Id[] = [];
  private inDirectPhase = true;
  private readonly maxSteps: number;
  private steps = 0;
  private transactionLevels = 0n;
  private readonly claimSet: Set<Id>;
  private readonly ctx: RewardContext;

  constructor(ctx: RewardContext) {
    const limit = ctx.config.inventory.maxEventSteps;
    if (!Number.isSafeInteger(limit) || limit < 1) throw configFault('invalid maxEventSteps');
    this.ctx = ctx;
    this.maxSteps = limit;
    this.claimSet = ctx.claims;
  }

  private step(): void {
    if (++this.steps > this.maxSteps) throw new CoreFault('EVENT_LIMIT', 'event chain exceeded maxEventSteps');
  }

  private enqueueRewardDef(rewardId: Id, source: RewardSource, chain: readonly Id[] = []): void {
    if (chain.includes(rewardId)) throw new CoreFault('EVENT_LIMIT', 'reward conversion cycle');
    this.step(); // Even an empty reward definition is a real chain step.
    const def: DeepReadonly<RewardDef> = requiredDef(this.ctx.config.rewards, rewardId, 'reward');
    const nextChain = [...chain, rewardId];
    const destination = this.inDirectPhase ? this.direct : this.queue;
    for (const reward of def.items) {
      destination.push({ kind: 'reward', reward: { ...reward } as Reward, source, chain: nextChain });
    }
  }

  queueEventReward(eventId: Id, rewardId: Id, claim: Id | undefined): void {
    const ctx = this.ctx;
    ctx.eventIds.push(eventId);
    ctx.mustCommit = true;
    const fresh = eventClaim(ctx, claim);
    if (claim !== undefined && !fresh) return;
    if (claim !== undefined) ctx.importantEvents?.add(eventId);
    this.enqueueRewardDef(rewardId, { kind: 'EVENT', id: eventId });
  }

  publish(kind: DomainEventKind, id: Id, level = this.ctx.state.level): void {
    this.step();
    const { state, attemptId, operationId, archiveId } = this.ctx;
    const operation = attemptId ?? operationId;
    if (operation === undefined) throw new CoreFault('INVARIANT_VIOLATION', 'reward event has no operation identity');
    const event: DomainEventTrace = { kind, id, operationId: operation, at: state.cursorMs,
      ...(archiveId === undefined ? {} : { archiveId }), level, gold: state.gold, goldIn: state.stats.counts.goldIn };
    this.queue.push({ kind: 'event', event, facts: snapshotFacts(state, level) });
  }

  queueXp(amount: Nat): void {
    if (natToBigInt(amount) === 0n) return;
    if (this.inDirectPhase) this.deferredXp.push(amount);
    else this.queue.push({ kind: 'xp', amount });
  }

  runDirectRewards(): void {
    for (let i = 0; i < this.direct.length; i++) {
      this.step();
      this.applyReward(this.direct[i]);
    }
    this.direct.length = 0;
    this.inDirectPhase = false;
  }

  private applyGold(amount: Nat, source: RewardSource): void {
    const ctx = this.ctx;
    const value = natToBigInt(amount);
    if (value === 0n) return;
    const entry = recordGold(ctx.state, {
      delta: value, reason: source.kind === 'ACHIEVEMENT' ? 'ACHIEVEMENT' : 'EVENT',
      config: ctx.config, ...(ctx.attemptId === undefined ? {} : { attemptId: ctx.attemptId }),
      session: ctx.session,
    });
    ctx.goldEntries.push(entry);
    this.publish('GOLD_CHANGED', entry.id);
    ctx.goldDelta += value;
    ctx.mustCommit = true;
  }

  private applyBait(reward: Extract<Reward, { type: 'BAIT' }>): void {
    const ctx = this.ctx;
    const bait = requiredDef(ctx.config.baits, reward.baitId, 'reward bait');
    if (bait.kind !== 'CONSUMABLE') throw configFault(`bait reward must be consumable: ${reward.baitId}`);
    const count = natToBigInt(reward.count);
    const limit = natToBigInt(ctx.current.inventory.baitStockLimit);
    const reserved = baitReservation(ctx.state, reward.baitId);
    if (reserved < 0n || reserved > limit) throw new CoreFault('INVARIANT_VIOLATION', 'invalid bait reservation');
    const stock = natToBigInt(ctx.state.baitStock[reward.baitId] ?? '0');
    const space = limit - stock - reserved;
    const available = space > 0n ? space : 0n;
    const granted = count < available ? count : available;
    const overflow = count - granted;
    ctx.state.baitStock[reward.baitId] = natFromBigInt(stock + granted);
    if (granted > 0n) this.publish('INVENTORY_CHANGED', reward.baitId);
    if (overflow > 0n) {
      ctx.notices.push({
        code: 'BAIT_REWARD_OVERFLOW', baitId: reward.baitId,
        granted: natFromBigInt(granted), overflow: natFromBigInt(overflow),
      });
      if (ctx.session) {
        const current = ctx.session.acc.baitOverflow[reward.baitId] ?? { granted: '0', overflow: '0' };
        ctx.session.acc.baitOverflow[reward.baitId] = {
          granted: addNat(current.granted, granted), overflow: addNat(current.overflow, overflow),
        };
      }
    }
    ctx.mustCommit = true;
  }

  private applyReward(action: Extract<Action, { kind: 'reward' }>): void {
    const ctx = this.ctx;
    const { reward, source, chain } = action;
    switch (reward.type) {
      case 'GOLD':
        this.applyGold(reward.amount, source);
        return;
      case 'XP':
        this.queueXp(reward.amount);
        return;
      case 'BAIT':
        this.applyBait(reward);
        return;
      case 'EQUIPMENT': {
        if (ownedEquipment(ctx.config, ctx.state, reward.equipmentId)) {
          if (reward.duplicateRewardId !== undefined) this.enqueueRewardDef(reward.duplicateRewardId, source, chain);
          return;
        }
        const kind = grantEquipment(ctx, reward.equipmentId);
        this.publish('INVENTORY_CHANGED', reward.equipmentId);
        if (kind === 'ROD' && requiredDef(ctx.config.rods, reward.equipmentId, 'reward rod').isSpecial) {
          ctx.acquiredSpecialRods?.add(reward.equipmentId);
          if (source.kind === 'EVENT') ctx.importantEvents?.add(source.id);
          ctx.mustCommit = true;
        }
        return;
      }
      case 'DISCOVERY':
        if (unlockDiscovery(ctx, reward.discoveryId, source.id, ctx.archiveId)) {
          if (source.kind === 'EVENT') ctx.importantEvents?.add(source.id);
          this.publish('DISCOVERY_UNLOCKED', reward.discoveryId);
        }
        return;
      case 'COSMETIC':
        requiredDef(ctx.config.cosmetics, reward.cosmeticId, 'cosmetic');
        if (!ctx.state.cosmetics.includes(reward.cosmeticId)) {
          ctx.state.cosmetics.push(reward.cosmeticId);
          this.publish('INVENTORY_CHANGED', reward.cosmeticId);
        }
        return;
      default:
        throw configFault('unknown reward item');
    }
  }

  private applyXp(amount: Nat): void {
    const ctx = this.ctx;
    const value = natToBigInt(amount);
    if (value === 0n) return;
    const previousLevel = natToBigInt(ctx.state.level);
    const granted = coreModels.grantXp(ctx.state, amount, ctx.config);
    const nextLevels = this.transactionLevels + natToBigInt(granted.levels);
    if (nextLevels > BigInt(ctx.config.growth.maxLevelUpsPerTransaction)) {
      throw numericLimit('level-up transaction limit exceeded');
    }
    this.transactionLevels = nextLevels;
    ctx.state.level = granted.level;
    ctx.state.xpInLevel = granted.xpInLevel;
    ctx.state.totalXp = granted.totalXp;
    ctx.state.unspentPoints = granted.unspent;
    ctx.state.totalPointsGranted = granted.totalPointsGranted;
    ctx.xpTotal += value;
    this.publish('XP_GRANTED', amount, natFromBigInt(previousLevel));
    const lastLevel = natToBigInt(granted.level);
    for (let level = previousLevel + 1n; level <= lastLevel; level++) {
      const id = natFromBigInt(level);
      this.publish('LEVEL_UP', id, id);
    }
    if (ctx.session) {
      ctx.session.acc.xp = addNat(ctx.session.acc.xp, value);
      ctx.session.acc.levels = addNat(ctx.session.acc.levels, natToBigInt(granted.levels));
    }
  }

  private conditionValue(condition: DeepReadonly<EventDef>['eligibility'], facts: Facts): boolean {
    const ctx = this.ctx;
    if (conditionNeedsFish(condition) && ctx.caughtFish === undefined) return false;
    const overlay = (base: readonly Id[], extra: readonly Id[]): Id[] => [...new Set([...base, ...extra])];
    const discovered = this.autoDiscoveries.map((id) => ctx.config.discoveries[id]);
    const state: Facts = { ...facts, achievements: ctx.state.achievements,
      discoveries: overlay(facts.discoveries, this.autoDiscoveries),
      unlockedRegions: overlay(facts.unlockedRegions, discovered.flatMap((def) => def.unlockRegionIds)),
      discoveredPositions: overlay(facts.discoveredPositions, discovered.flatMap((def) => def.unlockPositionIds)),
    };
    if (ctx.persistentOnly === true) return evaluatePersistentOnlyCondition(condition, state, ctx.config);
    if (ctx.cast === undefined || ctx.environment === undefined || ctx.outcome === undefined) {
      throw new CoreFault('INVARIANT_VIOLATION', 'settlement reward context is incomplete');
    }
    return evaluateSettlementCondition(condition, ctx.cast, ctx.environment, state, ctx.config, ctx.outcome, ctx.caughtFish, 'CURRENT');
  }

  private completeAchievement(def: DeepReadonly<AchievementDef>, facts: Facts): boolean {
    const ctx = this.ctx;
    if (ctx.migrationAchievements && !ctx.migrationAchievements.has(def.id)) return false;
    const key = claimKey('achievement', def.id);
    if (ctx.state.achievements.includes(def.id) || this.claimSet.has(key)) return false;
    if (!this.conditionValue(def.condition, facts)) return false;
    addClaim(this.ctx, key);
    ctx.state.achievements.push(def.id);
    if (ctx.session && !ctx.session.acc.achievementIds.includes(def.id)) ctx.session.acc.achievementIds.push(def.id);
    ctx.mustCommit = true;
    this.publish('ACHIEVEMENT_COMPLETED', def.id);
    this.enqueueRewardDef(def.rewardId, { kind: 'ACHIEVEMENT', id: def.id });
    return true;
  }

  private achievementsPass(facts: Facts): void {
    const ctx = this.ctx;
    const defs = Object.values(ctx.config.achievements).sort((a, b) => compareIds(a.id, b.id));
    const groups = new Map<string, typeof defs>();
    for (const def of defs) {
      if (def.stageGroup === undefined) {
        this.completeAchievement(def, facts);
        continue;
      }
      const list = groups.get(def.stageGroup) ?? [];
      list.push(def);
      groups.set(def.stageGroup, list);
    }
    for (const groupId of [...groups.keys()].sort(compareIds)) {
      const stages = groups.get(groupId)!.sort((a, b) => (a.stageOrder ?? 0) - (b.stageOrder ?? 0));
      for (const def of stages) {
        if (ctx.state.achievements.includes(def.id) || this.claimSet.has(claimKey('achievement', def.id))) continue;
        if (!this.completeAchievement(def, facts)) break;
      }
    }
  }

  private discoveriesPass(facts: Facts): void {
    const ctx = this.ctx;
    for (const def of Object.values(ctx.config.discoveries).sort((a, b) => compareIds(a.id, b.id))) {
      if (ctx.state.discoveries.includes(def.id) || this.claimSet.has(claimKey('discovery', def.id))) continue;
      if (!this.conditionValue(def.condition, facts)) continue;
      if (unlockDiscovery(ctx, def.id, 'settlement', ctx.archiveId)) {
        this.autoDiscoveries.push(def.id);
        this.publish('DISCOVERY_UNLOCKED', def.id);
      }
    }
  }

  /** Domain events are visited in insertion order with the facts captured at their own business step. */
  runCascade(): void {
    for (const amount of this.deferredXp) this.queue.push({ kind: 'xp', amount });
    for (let i = 0; i < this.queue.length; i++) {
      const action = this.queue[i];
      if (action.kind === 'event') {
        this.ctx.trace?.push(action.event);
        this.achievementsPass(action.facts);
        if (!this.ctx.migrationAchievements) this.discoveriesPass(action.facts);
      } else {
        this.step();
        if (action.kind === 'reward') this.applyReward(action);
        else this.applyXp(action.amount);
      }
    }
  }

  private targetOwned(def: ConfigSnapshot['pity'][string]): boolean {
    const { config, state } = this.ctx;
    return (def.targetDiscoveryId !== undefined && state.discoveries.includes(def.targetDiscoveryId)) ||
      (def.targetEquipmentId !== undefined && ownedEquipment(config, state, def.targetEquipmentId));
  }

  closePityTargets(): void {
    for (const def of Object.values(this.ctx.config.pity)) {
      if (this.targetOwned(def)) this.ctx.state.pity[def.id] = '0';
    }
  }

  /** Pity counts advance once per valid settled attempt unless the target is owned. */
  updatePity(validAttempt: boolean): void {
    const ctx = this.ctx;
    const cast = ctx.cast;
    const environment = ctx.environment;
    const outcome = ctx.outcome;
    if (cast === undefined || environment === undefined || outcome === undefined) {
      throw new CoreFault('INVARIANT_VIOLATION', 'pity updates require a settlement context');
    }
    for (const def of Object.values(ctx.config.pity).sort((a, b) => compareIds(a.id, b.id))) {
      if (this.targetOwned(def)) {
        ctx.state.pity[def.id] = '0';
        continue;
      }
      if (!validAttempt) continue;
      if (conditionNeedsFish(def.eligible) && ctx.caughtFish === undefined) continue;
      const evaluate = (condition: typeof def.eligible) => evaluateSettlementCondition(
        condition, cast, environment, ctx.snapshot, ctx.config, outcome, ctx.caughtFish,
      );
      if (outcome === 'SUCCESS' ? !evaluate(def.eligible)
        : !allowsOutcomePity(ctx.config, def.id) || !conditionAuthorizesOutcome(def.eligible, evaluate, outcome)) continue;
      ctx.state.pity[def.id] = addNat(ctx.state.pity[def.id] ?? '0');
    }
  }
}

/** Evaluate only new achievements using the existing persistent-fact reward cascade. */
export function awardMigrationAchievements(state: GameState, previous: ConfigSnapshot, current: ConfigSnapshot): void {
  const added = Object.keys(current.achievements).filter(id => !own(previous.achievements, id));
  if (added.length === 0) return;
  const operationId = `${state.saveEpoch}:version:${current.version.configVersion}`;
  const processor = new RewardProcessor({
    state, snapshot: state, config: current, current, operationId,
    persistentOnly: true, migrationAchievements: new Set(added), notices: [], goldEntries: [], eventIds: [],
    claims: new Set(state.claims), goldDelta: 0n, xpTotal: 0n, mustCommit: false,
  });
  processor.publish('INVENTORY_CHANGED', operationId);
  processor.runDirectRewards();
  processor.runCascade();
}

// Mirrors the frozen ConfigApi PITY whitelist for runtime fault injection.
function allowsOutcomePity(config: ConfigSnapshot, pityId: Id): boolean {
  const events = Object.values(config.events).filter((event) => 'pityId' in event && event.pityId === pityId);
  return events.length > 0 && events.every((event) => event.category !== 'REPLACEMENT');
}

function pityFactor(snapshot: Readonly<GameState>, config: ConfigSnapshot, pityId: Id): number {
  const def = requiredDef(config.pity, pityId, 'pity');
  const count = snapshot.pity[pityId] ?? '0';
  const value = Number(natToBigInt(count));
  const multiplier = Math.min(positive(def.maxMultiplier, 'maximum pity multiplier'),
    lerpCurve({ points: [...def.curve.points] }, Number.isFinite(value) ? value : Number.MAX_VALUE));
  return multiplier < 0 ? 0 : multiplier;
}

function eventChance(
  event: DeepReadonly<Extract<EventDef, { category: 'EXTRA' | 'DISCOVERY' }>>,
  cast: CastSnapshot, snapshot: Readonly<GameState>, config: ConfigSnapshot,
): number {
  const base = proportion(event.chance, 'event base chance');
  const luck = event.luck === undefined ? 1 : luckMultiplier(cast.stats.luck, event.luck);
  const pity = event.pityId === undefined ? 1 : pityFactor(snapshot, config, event.pityId);
  if (pity === 0 || luck === 0) return 0;
  return Math.min(1, base * luck * pity);
}

/**
 * Doc 18 §9.3: every eligible EXTRA/DISCOVERY candidate draws exactly one
 * personal-event U, after cap scaling, against a unified pre-settlement
 * snapshot. Multiple events may hit.
 */
export function selectExtraEvents(
  config: ConfigSnapshot, cast: CastSnapshot, environment: EnvironmentSnapshot, snapshot: Readonly<GameState>,
  outcome: Outcome, fish: PlannedFish | undefined, rng: GameState['rng'],
): { events: DeepReadonly<Extract<EventDef, { category: 'EXTRA' | 'DISCOVERY' }>>[]; rng: GameState['rng'] } {
  const candidates: { event: DeepReadonly<Extract<EventDef, { category: 'EXTRA' | 'DISCOVERY' }>>; probability: number }[] = [];
  for (const event of Object.values(config.events).sort((a, b) => compareIds(a.id, b.id))) {
    if (event.category !== 'EXTRA' && event.category !== 'DISCOVERY') continue;
    if (event.claimKey !== undefined &&
        snapshot.claims.includes(claimKey('event', event.claimKey))) continue;
    if (conditionNeedsFish(event.eligibility) && fish === undefined) continue;
    if (!evaluateSettlementCondition(event.eligibility, cast, environment, snapshot, config, outcome, fish)) continue;
    candidates.push({ event, probability: eventChance(event, cast, snapshot, config) });
  }
  if (candidates.length === 0) return { events: [], rng };
  const total = candidates.reduce((sum, candidate) => sum + candidate.probability, 0);
  const cap = proportion(config.probability.extraCap, 'extra event cap');
  let current = rng;
  const hits: DeepReadonly<Extract<EventDef, { category: 'EXTRA' | 'DISCOVERY' }>>[] = [];
  for (const candidate of candidates) {
    const scaled = total > cap && total > 0 ? candidate.probability * (cap / total) : candidate.probability;
    const sample = randomApi.next(current, snapshot.rootSeed, STREAM_PERSONAL_EVENT);
    current = sample.state;
    if (sample.u < scaled) hits.push(candidate.event);
  }
  return { events: hits, rng: current };
}

export function replacementEvent(
  config: ConfigSnapshot, attempt: Attempt,
): DeepReadonly<Extract<EventDef, { category: 'REPLACEMENT' }>> | undefined {
  if (attempt.replacementEventId === undefined) return undefined;
  const event = requiredDef(config.events, attempt.replacementEventId, 'locked replacement event');
  if (event.category !== 'REPLACEMENT') throw configFault('locked replacement event has the wrong category');
  return event;
}
