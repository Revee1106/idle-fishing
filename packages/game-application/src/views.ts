/**
 * BE-008 ReadApi projections (doc 17 §5, Q01-Q17).
 *
 * Every query is synchronous, pure, uses no clock, consumes no randomness,
 * triggers no persistence and builds whitelisted fresh objects. Hidden content
 * never leaks: undisclosed species/regions/positions are excluded or collapse
 * to NOT_FOUND exactly like unknown ids.
 */
import type {
  AchievementView, AdmissionResult, AdTarget, Aggregate, ApplicationNotice, ConfigSnapshot, DeepReadonly, EquipmentView,
  ErrorCode, FishInstance, GameState, Grade, Id, Nat, OfferView, OfflineReport, Owner, Page, PageRequest,
  PersistenceView, PlayerView, Policies, PublicCatchArchive, PublicFish, PublicFishing, PublicRecordEntry,
  Rarity, ReadApi, RegionView, RunState, Selection, SpeciesView, TankView, Water,
} from '@idle-fishing/contracts';
import { baitReservation, protectedFish } from '@idle-fishing/game-core/engine';
import { evaluatePersistentCondition } from '@idle-fishing/game-core/models';
import { coreModels, nextLevelXp, tankSpaceForFish } from '@idle-fishing/game-core/models';
import { isNat, natFromBigInt, natToBigInt } from '@idle-fishing/game-core/math';
import { decodeCursor, encodeCursor, filterHash, validateLimit } from './pagination.ts';
import { baitAdCapacity, baitAdQualification } from './ad-policy.ts';
import { deepCopy, fail, type CommandError, type Failure } from './ports.ts';

export interface ReadAccess {
  state(): GameState | null;
  config(): ConfigSnapshot | null;
  runState(): RunState;
  persistence(): PersistenceView;
  nextSeq(): Nat;
  /**
   * Synchronous platform capability projection (IF-010). Absence means the
   * capability is unknown and must never be reported as available.
   */
  adCapability?(target: AdTarget): boolean;
}

interface Context {
  readonly state: GameState;
  readonly config: ConfigSnapshot;
}

type Result<T> = { ok: true; data: T } | Failure;

const RARITY_ORDER: readonly Rarity[] = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const ZERO_STATS = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' } as const;

function context(access: ReadAccess): Result<Context> {
  const state = access.state();
  const config = access.config();
  if (!state || !config) return fail('NOT_RUNNING', 'no committed state is available');
  return { ok: true, data: { state, config } };
}

function own<T>(dictionary: Readonly<Record<string, T>>, id: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(dictionary, id) ? dictionary[id] : undefined;
}

function visibleRegion(state: GameState, config: ConfigSnapshot, id: Id) {
  const region = own(config.regions, id);
  return region && (!region.hidden || state.unlockedRegions.includes(id)) ? region : undefined;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function natCompare(a: Nat, b: Nat): number {
  const left = natToBigInt(a);
  const right = natToBigInt(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

function progressRatio(done: Nat, required: Nat): number {
  const requiredBig = natToBigInt(required);
  if (requiredBig === 0n) return 0;
  const doneBig = natToBigInt(done);
  if (doneBig >= requiredBig) return 1;
  const scaled = Number((doneBig * 1_000_000n) / requiredBig) / 1_000_000;
  return Math.min(1, Math.max(0, scaled));
}

function protectedNow(fish: FishInstance, state: GameState): boolean {
  return protectedFish(fish, state.fishing.policies);
}

function publicFish(state: GameState, config: ConfigSnapshot, fish: FishInstance): PublicFish {
  const species = config.species[fish.speciesId];
  const saleGold = coreModels.salePrice(fish, config);
  return {
    id: fish.id,
    speciesId: fish.speciesId,
    nameKey: species ? species.nameKey : fish.speciesId,
    weightG: fish.weightG,
    grade: fish.grade,
    colorId: fish.colorId,
    catchAt: fish.catchAt,
    owner: { ...fish.owner },
    manualLocked: fish.manualLocked,
    protected: protectedNow(fish, state),
    saleGold,
  };
}

interface PageSpec<T> {
  readonly query: string;
  readonly filter: unknown;
  readonly revision: Nat;
  readonly items: readonly T[];
  readonly limit: number;
  readonly cursor?: unknown;
  readonly keyOf: (item: T) => Record<string, unknown>;
  readonly compareKeys: (a: Record<string, unknown>, b: Record<string, unknown>) => number;
  readonly parseKey: (raw: Record<string, unknown>) => Record<string, unknown> | null;
}

function paginate<T>(spec: PageSpec<T>): Result<Page<T>> {
  let start = 0;
  if (spec.cursor !== undefined) {
    const decoded = decodeCursor(spec.cursor);
    if (!decoded.ok) return decoded;
    const envelope = decoded.data;
    if (envelope.q !== spec.query) return fail('INVALID_ARGUMENT', 'cursor belongs to another query');
    if (envelope.f !== filterHash(spec.query, spec.filter)) {
      return fail('INVALID_ARGUMENT', 'cursor filters do not match this request');
    }
    const key = spec.parseKey(envelope.k);
    if (key === null || Object.keys(key).length !== Object.keys(envelope.k).length) {
      return fail('INVALID_ARGUMENT', 'cursor sort key is invalid');
    }
    if (envelope.r !== spec.revision) return fail('STALE_REVISION', 'the page revision has changed; restart from the first page');
    const last = spec.items.findIndex((item) => spec.compareKeys(spec.keyOf(item), key) === 0);
    if (last < 0) return fail('INVALID_ARGUMENT', 'cursor sort key does not identify a row');
    start = last + 1;
  }
  const end = Math.min(spec.items.length, start + spec.limit);
  const items = spec.items.slice(start, end).map((item) => deepCopy(item));
  const page: Page<T> = {
    items,
    revision: spec.revision,
    total: spec.items.length,
  };
  if (end < spec.items.length && items.length > 0) {
    (page as { nextCursor?: Id }).nextCursor = encodeCursor({
      v: 1, q: spec.query, f: filterHash(spec.query, spec.filter), r: spec.revision, k: spec.keyOf(spec.items[end - 1]),
    });
  }
  return { ok: true, data: page };
}

function numberKey(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
}

function idKey(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

function statProgress(state: GameState, condition: unknown): { current: Nat; target: Nat } | undefined {
  const type = (condition as { type?: unknown }).type;
  if (type === 'LEVEL') {
    const min = (condition as { min?: unknown }).min;
    if (isNat(min)) return { current: state.level, target: min };
    return undefined;
  }
  if (type === 'SPECIES_COUNT') {
    const min = (condition as { min?: unknown }).min;
    const regionId = (condition as { regionId?: unknown }).regionId;
    if (!Number.isSafeInteger(min) || (min as number) < 0) return undefined;
    let seen = 0;
    for (const facts of Object.values(state.stats.bySpecies)) {
      if (natToBigInt(facts.count) === 0n) continue;
      if (regionId !== undefined && !facts.regions.includes(regionId as string)) continue;
      seen += 1;
    }
    return { current: String(seen), target: String(min) };
  }
  if (type === 'STAT') {
    const key = (condition as { key?: unknown }).key;
    const cmp = (condition as { cmp?: unknown }).cmp;
    const value = (condition as { value?: unknown }).value;
    if (typeof key !== 'string' || cmp !== 'GTE' || !isNat(value)) return undefined;
    const counts = state.stats.counts as unknown as Record<string, unknown>;
    const actual = counts[key];
    if (!isNat(actual)) return undefined;
    return { current: actual, target: value };
  }
  return undefined;
}

function allowanceFor(level: Nat, config: ConfigSnapshot): number {
  let result = 0;
  for (const tier of config.offline.tiers) {
    if (natToBigInt(tier.minLevel) <= natToBigInt(level)) {
      result = Math.max(result, tier.allowanceMs);
    }
  }
  if (!Number.isSafeInteger(result) || result < 0) return 0;
  return result;
}

function quotaUsed(state: GameState, group: Id): number {
  const day = state.ads.quotaDay;
  const entries = state.ads.usedByDay[day];
  if (!entries) return 0;
  const value = entries[group];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function createReadApi(access: ReadAccess): ReadApi {
  return {
    persistence(): PersistenceView {
      return deepCopy(access.persistence());
    },

    commandMetadata() {
      const state = access.state();
      return {
        revision: state ? state.stateRevision : '0',
        nextSeq: state ? access.nextSeq() : '1',
        runState: access.runState(),
      };
    },

    player(): PlayerView {
      const ctx = context(access);
      if (!ctx.ok) {
        return {
          revision: '0', level: '1', xpInLevel: '0', nextXp: '0', unspent: '0',
          allocated: { ...ZERO_STATS }, effectiveStats: { ...ZERO_STATS }, gold: '0',
          offlineAllowanceMs: 0, nextOfflineExtensionMs: 0, speedUntil: 0,
          paidResetCost: '0', freeResetAvailable: false,
        };
      }
      const { state, config } = ctx.data;
      const rod = config.rods[state.fishing.selection.rodId];
      const effective = coreModels.effectiveStats(
        config.attributes.initial, state.allocated, rod ? rod.statBonus : ZERO_STATS,
      );
      const level = natToBigInt(state.level);
      const free = level <= natToBigInt(config.economy.freeResetMaxLevel) &&
        state.freeResetsUsed < config.economy.freeResetCount;
      return {
        revision: state.stateRevision,
        level: state.level,
        xpInLevel: state.xpInLevel,
        nextXp: nextLevelXp(state.level, config),
        unspent: state.unspentPoints,
        allocated: { ...state.allocated },
        effectiveStats: { ...effective },
        gold: state.gold,
        offlineAllowanceMs: allowanceFor(state.level, config),
        nextOfflineExtensionMs: state.ads.nextOfflineExtensionMs,
        speedUntil: state.ads.speedUntil,
        paidResetCost: coreModels.resetCost(state.paidResets, config),
        freeResetAvailable: free,
      };
    },

    fishing(): PublicFishing {
      const ctx = context(access);
      if (!ctx.ok) {
        return {
          phase: 'IDLE', selection: { regionId: '', positionId: '', rodId: '', lineId: '', baitId: '' },
          preferredBaitId: '', progress: 0, enabled: false,
        };
      }
      const { state } = ctx.data;
      const fishing = state.fishing;
      const work = fishing.attempt?.work ?? fishing.prepare?.work;
      const view: PublicFishing = {
        phase: fishing.phase,
        selection: { ...fishing.selection },
        preferredBaitId: fishing.preferredBaitId,
        progress: work ? progressRatio(work.done, work.required) : 0,
        enabled: fishing.enabled,
      };
      if (fishing.pausedFrom !== undefined) (view as { pausedFrom?: PublicFishing['pausedFrom'] }).pausedFrom = fishing.pausedFrom;
      if (fishing.pauseReason !== undefined) (view as { pauseReason?: PublicFishing['pauseReason'] }).pauseReason = fishing.pauseReason;
      const encounterKey = fishing.attempt?.encounterKey;
      if (encounterKey !== undefined) (view as { encounterKey?: Id }).encounterKey = encounterKey;
      return view;
    },

    policies(): Policies {
      const ctx = context(access);
      if (!ctx.ok) {
        return {
          retain: [], sell: [], overflow: 'STOP',
          replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
        };
      }
      return deepCopy(ctx.data.state.fishing.policies);
    },

    inventory() {
      const ctx = context(access);
      if (!ctx.ok) {
        return {
          rods: [], lines: [], reusableBaits: [], baitStock: {},
          warehouseTierId: '', capacity: 0, count: 0,
        };
      }
      const { state, config } = ctx.data;
      const tier = config.warehouse[state.warehouseTierId];
      let count = 0;
      let pending: PublicFish | undefined;
      for (const fish of Object.values(state.fish)) {
        if (fish.owner.kind === 'WAREHOUSE') count += 1;
        else if (fish.owner.kind === 'PENDING') pending = publicFish(state, config, fish);
      }
      return {
        rods: [...state.ownedRods],
        lines: [...state.ownedLines],
        reusableBaits: [...state.ownedReusableBaits],
        baitStock: { ...state.baitStock },
        warehouseTierId: state.warehouseTierId,
        capacity: tier ? tier.capacity : 0,
        count,
        ...(pending === undefined ? {} : { pending }),
      };
    },

    fish(req: PageRequest & {
      owner?: Owner; speciesId?: Id; rarity?: Rarity; grade?: Grade; colorId?: Id;
      sort: 'TIME_DESC' | 'WEIGHT_DESC' | 'PRICE_DESC';
    }): Result<Page<PublicFish>> {
      const ctx = context(access);
      if (!ctx.ok) return ctx;
      const { state, config } = ctx.data;
      if (req === null || typeof req !== 'object') return fail('INVALID_ARGUMENT', 'request must be an object');
      const limit = validateLimit(req.limit, config.inventory.maxPageSize);
      if (!limit.ok) return limit;
      const sort = req.sort;
      if (sort !== 'TIME_DESC' && sort !== 'WEIGHT_DESC' && sort !== 'PRICE_DESC') {
        return fail('INVALID_ARGUMENT', 'sort must be TIME_DESC, WEIGHT_DESC or PRICE_DESC');
      }
      const owner = req.owner;
      if (owner !== undefined) {
        if (owner === null || typeof owner !== 'object') return fail('INVALID_ARGUMENT', 'owner filter is invalid');
        if (owner.kind !== 'WAREHOUSE' && owner.kind !== 'PENDING' && owner.kind !== 'TANK') {
          return fail('INVALID_ARGUMENT', 'owner.kind is invalid');
        }
        if (owner.kind === 'TANK' && typeof owner.tankId !== 'string') {
          return fail('INVALID_ARGUMENT', 'owner.tankId is invalid');
        }
      }
      if (req.speciesId !== undefined && (typeof req.speciesId !== 'string' || req.speciesId.length === 0)) {
        return fail('INVALID_ARGUMENT', 'speciesId filter is invalid');
      }
      if (req.rarity !== undefined && !RARITY_ORDER.includes(req.rarity)) {
        return fail('INVALID_ARGUMENT', 'rarity filter is invalid');
      }
      if (req.grade !== undefined && !['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'].includes(req.grade)) {
        return fail('INVALID_ARGUMENT', 'grade filter is invalid');
      }
      if (req.colorId !== undefined && (typeof req.colorId !== 'string' || req.colorId.length === 0)) {
        return fail('INVALID_ARGUMENT', 'colorId filter is invalid');
      }
      const filter = {
        owner: owner ?? null, speciesId: req.speciesId ?? null, rarity: req.rarity ?? null,
        grade: req.grade ?? null, colorId: req.colorId ?? null, sort,
      };
      const rows: { view: PublicFish; price: Nat }[] = [];
      for (const fish of Object.values(state.fish)) {
        if (owner !== undefined) {
          if (owner.kind !== fish.owner.kind) continue;
          if (owner.kind === 'TANK' && fish.owner.kind === 'TANK' && owner.tankId !== fish.owner.tankId) continue;
        }
        if (req.speciesId !== undefined && fish.speciesId !== req.speciesId) continue;
        if (req.rarity !== undefined && fish.rarityAtCatch !== req.rarity) continue;
        if (req.grade !== undefined && fish.grade !== req.grade) continue;
        if (req.colorId !== undefined && fish.colorId !== req.colorId) continue;
        const view = publicFish(state, config, fish);
        rows.push({ view, price: view.saleGold });
      }
      if (sort === 'TIME_DESC') {
        rows.sort((a, b) => b.view.catchAt - a.view.catchAt || compareIds(a.view.id, b.view.id));
      } else if (sort === 'WEIGHT_DESC') {
        rows.sort((a, b) => b.view.weightG - a.view.weightG || b.view.catchAt - a.view.catchAt ||
          compareIds(a.view.id, b.view.id));
      } else {
        rows.sort((a, b) => -natCompare(a.price, b.price) || b.view.catchAt - a.view.catchAt ||
          compareIds(a.view.id, b.view.id));
      }
      const query = `fish:${sort}`;
      return paginate<PublicFish>({
        query, filter, revision: state.stateRevision, items: rows.map((row) => row.view), limit: limit.data,
        cursor: req.cursor,
        keyOf: (item) => sort === 'PRICE_DESC'
          ? { p: coreModels.salePrice(item, config), t: item.catchAt, id: item.id }
          : sort === 'WEIGHT_DESC' ? { w: item.weightG, t: item.catchAt, id: item.id } : { t: item.catchAt, id: item.id },
        compareKeys: (a, b) => {
          if (sort === 'TIME_DESC') {
            return ((b.t as number) - (a.t as number)) || compareIds(a.id as string, b.id as string);
          }
          if (sort === 'WEIGHT_DESC') {
            return ((b.w as number) - (a.w as number)) || ((b.t as number) - (a.t as number)) ||
              compareIds(a.id as string, b.id as string);
          }
          return -natCompare(a.p as Nat, b.p as Nat) || ((b.t as number) - (a.t as number)) ||
            compareIds(a.id as string, b.id as string);
        },
        parseKey: (raw) => {
          const id = idKey(raw.id);
          const t = numberKey(raw.t);
          if (id === null || t === null) return null;
          if (sort === 'PRICE_DESC') {
            const p = raw.p;
            if (!isNat(p)) return null;
            return { p, t, id };
          }
          if (sort === 'WEIGHT_DESC') {
            const w = numberKey(raw.w);
            return w === null ? null : { w, t, id };
          }
          return { t, id };
        },
      });
    },

    fishArchive(id: Id): Result<PublicCatchArchive> {
      const ctx = context(access);
      if (!ctx.ok) return ctx;
      const { state } = ctx.data;
      if (typeof id !== 'string' || id.length === 0) return fail('INVALID_ARGUMENT', 'archive id is invalid');
      let archive = own(state.archives, id);
      if (!archive) {
        const held = own(state.fish, id);
        if (held) archive = own(state.archives, held.archiveId);
      }
      if (!archive) {
        const match = /^(.*):fish:(.+)$/.exec(id);
        if (match) archive = state.archives[`${match[1]}:archive:${match[2]}`];
      }
      if (!archive) return fail('NOT_FOUND', 'catch archive is not available');
      const view: PublicCatchArchive = {
        id: archive.id,
        fishId: archive.fish.id,
        speciesId: archive.fish.speciesId,
        weightG: archive.fish.weightG,
        grade: archive.fish.grade,
        colorId: archive.fish.colorId,
        biteAt: archive.fish.biteAt,
        catchAt: archive.catchAt,
        selection: { ...archive.cast.selection },
        stats: { ...archive.cast.stats },
        level: archive.cast.level,
        environment: deepCopy(archive.fish.environment),
        catchEnvironment: deepCopy(archive.catchEnvironment),
        version: { ...archive.cast.version },
        flags: { ...archive.flags },
      };
      return { ok: true, data: view };
    },

    regions(): RegionView[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const views: RegionView[] = [];
      const selection = state.fishing.selection;
      for (const region of Object.values(config.regions).sort((a, b) => compareIds(a.id, b.id))) {
        const unlocked = state.unlockedRegions.includes(region.id);
        if (region.hidden && !unlocked) continue;
        const positions: RegionView['positions'] = [];
        for (const position of Object.values(config.positions)) {
          if (position.regionId !== region.id) continue;
          if (position.hidden && !state.discoveredPositions.includes(position.id)) continue;
          const trial: Selection = {
            regionId: region.id, positionId: position.id, rodId: selection.rodId,
            lineId: selection.lineId, baitId: selection.baitId,
          };
          const admission = coreModels.admission(state, trial, config);
          positions.push({
            id: position.id,
            distanceM: position.distanceM,
            depthM: position.depthM,
            admitted: admission.allowed,
            reasons: [...admission.reasons],
          });
        }
        positions.sort((a, b) => a.distanceM - b.distanceM || a.depthM - b.depthM || compareIds(a.id, b.id));
        const eligible = !unlocked && !region.hidden &&
          coreModelsAdmissionCondition(state, config, region.unlockCondition);
        views.push({
          id: region.id,
          nameKey: region.nameKey,
          unlocked,
          eligible,
          cost: region.unlockCostGold,
          positions,
        });
      }
      return views;
    },

    offers(): OfferView[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const currentRegion = state.fishing.selection.regionId;
      const views: OfferView[] = [];
      for (const offer of Object.values(config.offers).sort((a, b) => compareIds(a.id, b.id))) {
        if (!offer.enabled) continue;
        if (offer.scopeRegionId !== undefined && offer.scopeRegionId !== currentRegion) continue;
        let owned = false;
        if (offer.item.kind === 'ROD') owned = state.ownedRods.includes(offer.item.id);
        else if (offer.item.kind === 'LINE') owned = state.ownedLines.includes(offer.item.id);
        else {
          const bait = config.baits[offer.item.id];
          owned = bait?.kind === 'REUSABLE' && state.ownedReusableBaits.includes(offer.item.id);
        }
        const price = offer.priceGold;
        views.push({
          id: offer.id,
          item: { ...offer.item },
          price,
          owned,
          eligible: coreModelsAdmissionCondition(state, config, offer.condition),
          canAfford: isNat(price) ? natToBigInt(state.gold) >= natToBigInt(price) : false,
        });
      }
      return views;
    },

    encyclopedia(req: PageRequest & {
      regionId?: Id; rarity?: Rarity; discovered?: boolean; colorId?: Id;
    }): Result<Page<SpeciesView>> {
      const ctx = context(access);
      if (!ctx.ok) return ctx;
      const { state, config } = ctx.data;
      if (req === null || typeof req !== 'object') return fail('INVALID_ARGUMENT', 'request must be an object');
      const limit = validateLimit(req.limit, config.inventory.maxPageSize);
      if (!limit.ok) return limit;
      if (req.regionId !== undefined && !visibleRegion(state, config, req.regionId)) {
        return fail('NOT_FOUND', 'region is not available');
      }
      if (req.rarity !== undefined && !RARITY_ORDER.includes(req.rarity)) {
        return fail('INVALID_ARGUMENT', 'rarity filter is invalid');
      }
      if (req.discovered !== undefined && typeof req.discovered !== 'boolean') {
        return fail('INVALID_ARGUMENT', 'discovered filter is invalid');
      }
      const filter = {
        regionId: req.regionId ?? null, rarity: req.rarity ?? null,
        discovered: req.discovered ?? null, colorId: req.colorId ?? null,
      };
      const views: { view: SpeciesView; rank: number }[] = [];
      for (const species of Object.values(config.species)) {
        const stats = state.stats.bySpecies[species.id];
        const discovered = stats !== undefined && natToBigInt(stats.count) > 0n;
        if (species.visibility === 'HIDDEN' && !discovered) continue;
        if (req.discovered !== undefined && discovered !== req.discovered) continue;
        if (req.rarity !== undefined && species.rarity !== req.rarity) continue;
        if (req.regionId !== undefined) {
          const known = discovered
            ? (stats!.regions.includes(req.regionId) || species.publicRegionIds.includes(req.regionId))
            : species.publicRegionIds.includes(req.regionId);
          if (!known) continue;
        }
        if (req.colorId !== undefined) {
          if (!discovered || !stats!.colors.includes(req.colorId)) continue;
        }
        const view: SpeciesView = discovered
          ? {
              id: species.id, nameKey: species.nameKey, rarity: species.rarity, discovered: true,
              hintKeys: [], stats: deepCopy(stats!),
            }
          : {
              id: species.id, nameKey: species.nameKey, rarity: species.rarity, discovered: false,
              hintKeys: [...species.habitHintKeys],
            };
        views.push({ view, rank: RARITY_ORDER.indexOf(species.rarity) });
      }
      views.sort((a, b) => a.rank - b.rank || compareIds(a.view.id, b.view.id));
      const query = 'encyclopedia';
      return paginate<SpeciesView>({
        query, filter, revision: state.stateRevision, items: views.map((entry) => entry.view), limit: limit.data,
        cursor: req.cursor,
        keyOf: (item) => ({ r: RARITY_ORDER.indexOf(item.rarity), id: item.id }),
        compareKeys: (a, b) => ((a.r as number) - (b.r as number)) || compareIds(a.id as string, b.id as string),
        parseKey: (raw) => {
          const r = numberKey(raw.r);
          const id = idKey(raw.id);
          return r === null || id === null || r >= RARITY_ORDER.length ? null : { r, id };
        },
      });
    },

    records(req: PageRequest & { scopePrefix?: Id }): Result<Page<PublicRecordEntry>> {
      const ctx = context(access);
      if (!ctx.ok) return ctx;
      const { state, config } = ctx.data;
      if (req === null || typeof req !== 'object') return fail('INVALID_ARGUMENT', 'request must be an object');
      const limit = validateLimit(req.limit, config.inventory.maxPageSize);
      if (!limit.ok) return limit;
      if (req.scopePrefix !== undefined && typeof req.scopePrefix !== 'string') {
        return fail('INVALID_ARGUMENT', 'scopePrefix is invalid');
      }
      const filter = { scopePrefix: req.scopePrefix ?? null };
      const rows: PublicRecordEntry[] = [];
      for (const key of Object.keys(state.records).sort(compareIds)) {
        if (req.scopePrefix !== undefined && !key.startsWith(req.scopePrefix)) continue;
        const record = state.records[key];
        rows.push({
          scopeKey: record.scopeKey, maxG: record.maxG, maxFishId: record.maxFishId,
          minG: record.minG, minFishId: record.minFishId, maxTies: record.maxTies, minTies: record.minTies,
        });
      }
      const query = 'records';
      return paginate<PublicRecordEntry>({
        query, filter, revision: state.stateRevision, items: rows, limit: limit.data, cursor: req.cursor,
        keyOf: (item) => ({ s: item.scopeKey }),
        compareKeys: (a, b) => compareIds(a.s as string, b.s as string),
        parseKey: (raw) => (typeof raw.s === 'string' && raw.s.length > 0 ? { s: raw.s } : null),
      });
    },

    recordHistory(req: PageRequest & { scopeKey: Id }): Result<Page<{ scopeKey: Id; kind: 'MIN' | 'MAX'; archiveId: Id; at: number }>> {
      const ctx = context(access);
      if (!ctx.ok) return ctx;
      const { state, config } = ctx.data;
      if (req === null || typeof req !== 'object') return fail('INVALID_ARGUMENT', 'request must be an object');
      if (typeof req.scopeKey !== 'string' || req.scopeKey.length === 0) {
        return fail('INVALID_ARGUMENT', 'scopeKey is required');
      }
      if (!own(state.records, req.scopeKey)) return fail('NOT_FOUND', 'the record scope does not exist');
      const limit = validateLimit(req.limit, config.inventory.maxPageSize);
      if (!limit.ok) return limit;
      const filter = { scopeKey: req.scopeKey };
      const rows = state.recordHistory
        .filter((entry) => entry.scopeKey === req.scopeKey)
        .map((entry) => ({ scopeKey: entry.scopeKey, kind: entry.kind, archiveId: entry.archiveId, at: entry.at }));
      rows.sort((a, b) => b.at - a.at || compareIds(a.archiveId, b.archiveId) ||
        (a.kind === b.kind ? 0 : a.kind === 'MIN' ? -1 : 1));
      const query = 'recordHistory';
      return paginate({
        query, filter, revision: state.stateRevision, items: rows, limit: limit.data, cursor: req.cursor,
        keyOf: (item) => ({ t: item.at, a: item.archiveId, k: item.kind === 'MIN' ? 0 : 1 }),
        compareKeys: (a, b) => ((b.t as number) - (a.t as number)) || compareIds(a.a as string, b.a as string) ||
          ((a.k as number) - (b.k as number)),
        parseKey: (raw) => {
          const t = numberKey(raw.t);
          const a = idKey(raw.a);
          const k = raw.k;
          if (t === null || a === null || (k !== 0 && k !== 1)) return null;
          return { t, a, k };
        },
      });
    },

    achievements(): AchievementView[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const rows: { view: AchievementView; group: string; order: number }[] = [];
      for (const def of Object.values(config.achievements)) {
        const completed = state.achievements.includes(def.id);
        if (def.visibility === 'HIDDEN' && !completed) continue;
        const progress = completed ? undefined : statProgress(state, def.condition);
        rows.push({
          view: {
            id: def.id, completed, nameKey: def.nameKey,
            ...(progress === undefined ? {} : { progress }),
          },
          group: def.stageGroup ?? '',
          order: def.stageOrder ?? 0,
        });
      }
      rows.sort((a, b) => compareIds(a.group, b.group) || a.order - b.order || compareIds(a.view.id, b.view.id));
      return rows.map((row) => row.view);
    },

    discoveries(): { id: Id; logKey: Id; at: number }[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const rows = state.discoveries.map((id) => {
        const log = state.discoveryLog[id];
        const def = config.discoveries[id];
        return { id, logKey: def ? def.logKey : id, at: log ? log.at : 0 };
      });
      rows.sort((a, b) => a.at - b.at || compareIds(a.id, b.id));
      return rows;
    },

    tanks(): TankView[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const views: TankView[] = [];
      for (const tank of Object.values(state.tanks)) {
        const type = config.tanks[tank.typeId];
        let used = 0n;
        let count = 0;
        for (const fish of Object.values(state.fish)) {
          if (fish.owner.kind !== 'TANK' || fish.owner.tankId !== tank.id) continue;
          used += tankSpaceForFish(config, fish);
          count += 1;
        }
        views.push({
          id: tank.id, typeId: tank.typeId, slot: tank.slot,
          usedSpace: natFromBigInt(used),
          totalSpace: type ? type.spaceUnits : '0',
          fishCount: count,
        });
      }
      views.sort((a, b) => a.slot - b.slot || compareIds(a.id, b.id));
      return views;
    },

    tankCatalog(): {
      id: Id; waterType: Water; maxWeightG: number; spaceUnits: Nat; priceGold: Nat;
      eligible: boolean; upgradeFromIds: Id[];
    }[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      return Object.values(config.tanks).sort((a, b) => compareIds(a.id, b.id)).map((type) => ({
        id: type.id,
        waterType: type.waterType,
        maxWeightG: type.maxWeightG,
        spaceUnits: type.spaceUnits,
        priceGold: type.priceGold,
        eligible: coreModelsAdmissionCondition(state, config, type.condition),
        upgradeFromIds: [...type.upgradeFromIds],
      }));
    },

    reports(req: PageRequest): Result<Page<OfflineReport>> {
      const ctx = context(access);
      if (!ctx.ok) return ctx;
      const { state, config } = ctx.data;
      if (req === null || typeof req !== 'object') return fail('INVALID_ARGUMENT', 'request must be an object');
      const limit = validateLimit(req.limit, config.inventory.maxPageSize);
      if (!limit.ok) return limit;
      const rows = Object.values(state.reports).sort((a, b) => b.endedAt - a.endedAt || compareIds(a.id, b.id));
      const query = 'reports';
      return paginate<OfflineReport>({
        query, filter: {}, revision: state.stateRevision, items: rows, limit: limit.data, cursor: req.cursor,
        keyOf: (item) => ({ e: item.endedAt, id: item.id }),
        compareKeys: (a, b) => ((b.e as number) - (a.e as number)) || compareIds(a.id as string, b.id as string),
        parseKey: (raw) => {
          const e = numberKey(raw.e);
          const id = idKey(raw.id);
          return e === null || id === null ? null : { e, id };
        },
      });
    },

    statistics(): Aggregate {
      const ctx = context(access);
      if (!ctx.ok) {
        return {
          counts: {
            attempts: '0', successes: '0', failures: '0', empty: '0', cancelled: '0',
            caughtWeightG: '0', goldIn: '0', goldOut: '0', baitUsed: '0', fishingMs: '0', paidResets: '0',
          },
          failureCounts: {
            STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0',
          },
          bySpecies: {}, byRegionSpecies: {}, dimensions: {},
        };
      }
      return deepCopy(ctx.data.state.stats);
    },

    adOptions(): { target: { kind: 'SPEED' | 'EXTENSION' | 'RESET' } | { kind: 'GOLD'; reportId: Id } | { kind: 'BAIT'; baitId: Id }; available: boolean; reason?: ErrorCode; rewardPreview?: Nat }[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const rows: ReturnType<ReadApi['adOptions']> = [];
      const ads = config.ads;
      // Public executability is the intersection of the run state, the real
      // platform capability (side-effect-free projection) and business
      // eligibility. Unknown capability is never reported as available.
      const runnable = access.runState() === 'RUNNING' && access.persistence().status === 'READY';
      const capable = (target: AdTarget): boolean => {
        if (!access.adCapability) return false;
        try {
          return access.adCapability(target) === true;
        } catch {
          return false;
        }
      };
      const activeRequest = state.ads.request !== undefined &&
        (state.ads.request.status === 'CREATED' || state.ads.request.status === 'SHOWING');
      const gate = (
        target: AdTarget, businessAvailable: boolean, businessReason?: ErrorCode,
      ): { available: boolean; reason?: ErrorCode } => {
        if (!runnable) return { available: false, reason: 'NOT_RUNNING' };
        if (!capable(target)) return { available: false, reason: 'AD_UNAVAILABLE' };
        if (activeRequest) return { available: false, reason: 'AD_IN_PROGRESS' };
        return businessAvailable ? { available: true } : { available: false, reason: businessReason ?? 'AD_UNAVAILABLE' };
      };
      const push = (
        target: ReturnType<ReadApi['adOptions']>[number]['target'],
        businessAvailable: boolean, businessReason?: ErrorCode, rewardPreview?: Nat,
      ): void => {
        rows.push({
          target,
          ...gate(target, businessAvailable, businessReason),
          ...(rewardPreview === undefined ? {} : { rewardPreview }),
        });
      };

      const speedAvailable = ads.speedMultiplier > 1 && quotaUsed(state, 'SPEED') < ads.speedDailyLimit;
      push({ kind: 'SPEED' }, speedAvailable, ads.speedMultiplier > 1 ? 'AD_LIMIT' : 'AD_UNAVAILABLE');

      const allowance = allowanceFor(state.level, config);
      const extensionRoom = Math.max(0, config.offline.maxMs - allowance - state.ads.nextOfflineExtensionMs);
      const extensionAvailable = extensionRoom > 0 && quotaUsed(state, 'EXTENSION') < ads.extensionDailyLimit;
      push(
        { kind: 'EXTENSION' }, extensionAvailable,
        extensionRoom > 0 ? 'AD_LIMIT' : 'AD_UNAVAILABLE',
        extensionRoom > 0 ? String(Math.min(ads.extensionMs, extensionRoom)) : undefined,
      );

      let allocated = 0n;
      for (const value of Object.values(state.allocated)) allocated += natToBigInt(value);
      const resetAvailable = allocated > 0n && quotaUsed(state, 'RESET') < ads.resetDailyLimit;
      push({ kind: 'RESET' }, resetAvailable, allocated > 0n ? 'AD_LIMIT' : 'AD_UNAVAILABLE');

      const now = state.cursorMs;
      for (const report of Object.values(state.reports).sort((a, b) => compareIds(a.id, b.id))) {
        if (report.adClaimed || report.adRewardGold === '0') continue;
        if (!isNat(report.adRewardGold) || natToBigInt(report.adRewardGold) === 0n) continue;
        if (report.claimExpiresAt <= now) continue;
        push({ kind: 'GOLD', reportId: report.id }, true, undefined, report.adRewardGold);
      }

      for (const baitId of Object.keys(ads.baitSupply).sort(compareIds)) {
        const supply = ads.baitSupply[baitId];
        const bait = config.baits[baitId];
        if (!bait || bait.kind !== 'CONSUMABLE') continue;
        const qualification = baitAdQualification(state, config, baitId);
        const capacity = baitAdCapacity(state, config, baitId);
        const quotaOk = quotaUsed(state, supply.quotaGroup) < supply.dailyLimit;
        const businessAvailable = qualification === null && capacity.space > 0n && quotaOk;
        const businessReason: ErrorCode = qualification !== null
          ? qualification.error.code
          : capacity.space <= 0n ? 'STOCK_LIMIT' : 'AD_LIMIT';
        push({ kind: 'BAIT', baitId }, businessAvailable, businessReason, capacity.granted);
      }
      return rows;
    },

    adStatus() {
      const ctx = context(access);
      if (!ctx.ok) return undefined;
      const request = ctx.data.state.ads.request;
      if (!request) return undefined;
      return {
        id: request.id,
        target: deepCopy(request.target),
        status: request.status,
        ...(request.reward === undefined ? {} : { reward: request.reward }),
        ...(request.failureCode === undefined ? {} : { failureCode: request.failureCode }),
      };
    },

    admission(selection: Selection): AdmissionResult {
      const ctx = context(access);
      if (!ctx.ok) {
        return { allowed: false, reasons: ['NOT_RUNNING'], requiredLineM: 0, effectiveLineM: 0 };
      }
      const { state, config } = ctx.data;
      if (selection === null || typeof selection !== 'object') {
        return { allowed: false, reasons: ['INVALID_ARGUMENT'], requiredLineM: 0, effectiveLineM: 0 };
      }
      const { regionId, positionId, rodId, lineId, baitId } = selection;
      const region = visibleRegion(state, config, regionId);
      const position = own(config.positions, positionId);
      const rod = own(config.rods, rodId);
      if (!region || !position || !rod || !own(config.lines, lineId) || !own(config.baits, baitId) ||
          (position.hidden && !state.discoveredPositions.includes(position.id)) ||
          (rod.isSpecial && !state.ownedRods.includes(rod.id))) {
        return { allowed: false, reasons: ['NOT_FOUND'], requiredLineM: 0, effectiveLineM: 0 };
      }
      return coreModels.admission(state, { regionId, positionId, rodId, lineId, baitId }, config);
    },

    equipmentCatalog(): EquipmentView[] {
      const ctx = context(access);
      if (!ctx.ok) return [];
      const { state, config } = ctx.data;
      const views: { view: EquipmentView; kind: number }[] = [];
      for (const rod of Object.values(config.rods).sort((a, b) => compareIds(a.id, b.id))) {
        if (rod.isSpecial && !state.ownedRods.includes(rod.id)) continue;
        views.push({
          kind: 0,
          view: {
            id: rod.id, nameKey: rod.nameKey, kind: 'ROD', owned: state.ownedRods.includes(rod.id),
            eligible: coreModelsAdmissionCondition(state, config, rod.useCondition),
            type: rod.type, quality: rod.quality, stats: { ...rod.statBonus },
            maxCastM: rod.maxCastM, maxDepthM: rod.maxDepthM, capacityN: rod.capacityN,
            control: rod.control, sensitivity: rod.sensitivity, reelEfficiency: rod.reelEfficiency,
          },
        });
      }
      for (const line of Object.values(config.lines).sort((a, b) => compareIds(a.id, b.id))) {
        views.push({
          kind: 1,
          view: {
            id: line.id, nameKey: line.nameKey, kind: 'LINE', owned: state.ownedLines.includes(line.id),
            eligible: coreModelsAdmissionCondition(state, config, line.useCondition),
            type: line.material, quality: line.quality, lengthM: line.lengthM,
            capacityN: line.capacityN, stealth: line.stealth, burstBuffer: line.burstBuffer, signal: line.signal,
          },
        });
      }
      for (const bait of Object.values(config.baits).sort((a, b) => compareIds(a.id, b.id))) {
        const owned = bait.kind === 'REUSABLE' && state.ownedReusableBaits.includes(bait.id);
        views.push({
          kind: 2,
          view: {
            id: bait.id, nameKey: bait.nameKey, kind: 'BAIT', owned,
            eligible: coreModelsAdmissionCondition(state, config, bait.useCondition),
            type: bait.kind, baitKind: bait.kind, attraction: bait.attraction,
            ...(bait.kind === 'FREE' ? {} : bait.kind === 'REUSABLE'
              ? {} : { stock: state.baitStock[bait.id] ?? '0' }),
          },
        });
      }
      views.sort((a, b) => a.kind - b.kind || compareIds(a.view.id, b.view.id));
      return views.map((entry) => entry.view);
    },
  };
}

function coreModelsAdmissionCondition(
  state: GameState, config: ConfigSnapshot, condition: DeepReadonly<import('@idle-fishing/contracts').Condition>,
): boolean {
  return evaluatePersistentCondition(condition, state, config);
}
