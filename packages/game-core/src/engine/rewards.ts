import type {
  AchievementDef, Attempt, BaitOverflowNotice, CastSnapshot, ConfigSnapshot, DeepReadonly, EnvironmentSnapshot,
  EventDef, GameState, Id, Nat, OfflineSession, Outcome, PlannedFish, Reward, RewardDef,
} from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { lerpCurve } from '../math/numeric.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { evaluateSettlementCondition, conditionNeedsFish } from '../models/conditions.ts';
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
  readonly cast: CastSnapshot;
  readonly environment: EnvironmentSnapshot;
  readonly outcome: Outcome;
  readonly fish?: PlannedFish;
  readonly attemptId: Id;
  readonly session?: OfflineSession;
  readonly notices: BaitOverflowNotice[];
  readonly eventIds: Id[];
  readonly claims: Set<Id>;
  goldDelta: bigint;
  xpTotal: bigint;
  mustCommit: boolean;
}

type Action =
  | { kind: 'reward'; reward: Reward; source: RewardSource; chain: readonly Id[] }
  | { kind: 'xp'; amount: Nat };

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
  private readonly maxSteps: number;
  private steps = 0;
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
    const def: DeepReadonly<RewardDef> = requiredDef(this.ctx.config.rewards, rewardId, 'reward');
    const nextChain = [...chain, rewardId];
    for (const reward of def.items) {
      this.queue.push({ kind: 'reward', reward: { ...reward } as Reward, source, chain: nextChain });
    }
  }

  queueEventReward(eventId: Id, rewardId: Id, claim: Id | undefined): void {
    const ctx = this.ctx;
    ctx.eventIds.push(eventId);
    ctx.mustCommit = true;
    const fresh = eventClaim(ctx, claim);
    if (claim !== undefined && !fresh) return;
    this.enqueueRewardDef(rewardId, { kind: 'EVENT', id: eventId });
  }

  queueXp(amount: Nat): void {
    if (natToBigInt(amount) > 0n) this.queue.push({ kind: 'xp', amount });
  }

  private applyGold(amount: Nat, source: RewardSource): void {
    const ctx = this.ctx;
    const value = natToBigInt(amount);
    if (value === 0n) return;
    recordGold(ctx.state, {
      delta: value, reason: source.kind === 'ACHIEVEMENT' ? 'ACHIEVEMENT' : 'EVENT',
      config: ctx.config, attemptId: ctx.attemptId, session: ctx.session,
    });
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
        this.queue.push({ kind: 'xp', amount: reward.amount });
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
        if (kind === 'ROD' && requiredDef(ctx.config.rods, reward.equipmentId, 'reward rod').isSpecial) {
          ctx.mustCommit = true;
        }
        return;
      }
      case 'DISCOVERY':
        unlockDiscovery(ctx, reward.discoveryId, source.id);
        return;
      case 'COSMETIC':
        requiredDef(ctx.config.cosmetics, reward.cosmeticId, 'cosmetic');
        if (!ctx.state.cosmetics.includes(reward.cosmeticId)) ctx.state.cosmetics.push(reward.cosmeticId);
        return;
      default:
        throw configFault('unknown reward item');
    }
  }

  private applyXp(amount: Nat): void {
    const ctx = this.ctx;
    const value = natToBigInt(amount);
    if (value === 0n) return;
    const granted = coreModels.grantXp(ctx.state, amount, ctx.config);
    ctx.state.level = granted.level;
    ctx.state.xpInLevel = granted.xpInLevel;
    ctx.state.totalXp = granted.totalXp;
    ctx.state.unspentPoints = granted.unspent;
    ctx.state.totalPointsGranted = granted.totalPointsGranted;
    ctx.xpTotal += value;
    if (ctx.session) {
      ctx.session.acc.xp = addNat(ctx.session.acc.xp, value);
      ctx.session.acc.levels = addNat(ctx.session.acc.levels, natToBigInt(granted.levels));
    }
  }

  private drain(): void {
    while (this.queue.length > 0) {
      const action = this.queue.shift()!;
      this.step();
      if (action.kind === 'reward') this.applyReward(action);
      else this.applyXp(action.amount);
    }
  }

  private conditionValue(
    condition: DeepReadonly<EventDef>['eligibility'], state: Readonly<GameState>, levelContext: 'CAST' | 'CURRENT' = 'CAST',
  ): boolean {
    const ctx = this.ctx;
    if (conditionNeedsFish(condition) && ctx.fish === undefined) return false;
    return evaluateSettlementCondition(condition, ctx.cast, ctx.environment, state, ctx.config, ctx.outcome, ctx.fish,
      levelContext);
  }

  private completeAchievement(def: DeepReadonly<AchievementDef>): boolean {
    const ctx = this.ctx;
    const key = claimKey('achievement', def.id);
    if (ctx.state.achievements.includes(def.id) || this.claimSet.has(key)) return false;
    if (!this.conditionValue(def.condition, ctx.state, 'CURRENT')) return false;
    addClaim(this.ctx, key);
    ctx.state.achievements.push(def.id);
    if (ctx.session && !ctx.session.acc.achievementIds.includes(def.id)) ctx.session.acc.achievementIds.push(def.id);
    ctx.mustCommit = true;
    this.enqueueRewardDef(def.rewardId, { kind: 'ACHIEVEMENT', id: def.id });
    return true;
  }

  private achievementsPass(): boolean {
    const ctx = this.ctx;
    let changed = false;
    const defs = Object.values(ctx.config.achievements).sort((a, b) => compareIds(a.id, b.id));
    const groups = new Map<string, typeof defs>();
    for (const def of defs) {
      if (def.stageGroup === undefined) {
        if (this.completeAchievement(def)) changed = true;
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
        if (!this.completeAchievement(def)) break;
        changed = true;
      }
    }
    return changed;
  }

  private discoveriesPass(): boolean {
    const ctx = this.ctx;
    let changed = false;
    for (const def of Object.values(ctx.config.discoveries).sort((a, b) => compareIds(a.id, b.id))) {
      if (ctx.state.discoveries.includes(def.id) || this.claimSet.has(claimKey('discovery', def.id))) continue;
      if (!this.conditionValue(def.condition, ctx.state, 'CURRENT')) continue;
      if (unlockDiscovery(ctx, def.id, 'settlement', ctx.fish?.id)) changed = true;
    }
    return changed;
  }

  /** Drain rewards and evaluate achievements/discoveries until the transaction is stable. */
  run(): void {
    const ctx = this.ctx;
    for (;;) {
      this.drain();
      const achievements = this.achievementsPass();
      const discoveries = this.discoveriesPass();
      this.drain();
      if (!achievements && !discoveries && this.queue.length === 0) return;
    }
  }

  /** Pity counts advance once per valid settled attempt unless the target is owned. */
  updatePity(validAttempt: boolean): void {
    const ctx = this.ctx;
    for (const def of Object.values(ctx.config.pity).sort((a, b) => compareIds(a.id, b.id))) {
      const targetOwned = (def.targetDiscoveryId !== undefined && ctx.state.discoveries.includes(def.targetDiscoveryId)) ||
        (def.targetEquipmentId !== undefined && ownedEquipment(ctx.config, ctx.state, def.targetEquipmentId));
      if (targetOwned) {
        ctx.state.pity[def.id] = '0';
        continue;
      }
      if (!validAttempt) continue;
      if (conditionNeedsFish(def.eligible) && ctx.fish === undefined) continue;
      if (!evaluateSettlementCondition(def.eligible, ctx.cast, ctx.environment, ctx.snapshot, ctx.config,
        ctx.outcome, ctx.fish)) continue;
      ctx.state.pity[def.id] = addNat(ctx.state.pity[def.id] ?? '0');
    }
  }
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
