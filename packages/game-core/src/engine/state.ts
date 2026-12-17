import type { ConfigSnapshot, GameState, Id, Ms, PauseReason, Selection, Version, VersionResolver } from '@idle-fishing/contracts';
import { initializeEnvironment, projectEnvironment } from '../environment/index.ts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { configFault, own } from '../models/invariants.ts';

export function businessDay(at: Ms): Id {
  if (!Number.isSafeInteger(at) || at < 0) throw invalidArgument('invalid business day time');
  return ((BigInt(at) + 28_800_000n) / 86_400_000n).toString();
}

export function sameVersion(a: Version, b: Version): boolean {
  return a.schemaVersion === b.schemaVersion && a.configVersion === b.configVersion && a.engineVersion === b.engineVersion;
}

export function requireVersion(versions: VersionResolver, version: Version): ConfigSnapshot {
  const config = versions.get(version);
  if (!config || !sameVersion(config.version, version)) {
    throw new CoreFault('VERSION_UNSUPPORTED', `missing frozen config: ${version.configVersion}`);
  }
  return config;
}

export function selectionDefinitions(config: ConfigSnapshot, pick: Selection) {
  const { regionId, positionId, rodId, lineId, baitId } = pick;
  const region = own(config.regions, regionId);
  const position = own(config.positions, positionId);
  const rod = own(config.rods, rodId);
  const line = own(config.lines, lineId);
  const bait = own(config.baits, baitId);
  if (!region || region.id !== regionId || !position || position.id !== positionId || !rod || rod.id !== rodId ||
      !line || line.id !== lineId || !bait || bait.id !== baitId) {
    throw configFault('selection has unresolved configuration references');
  }
  return { region, position, rod, line, bait };
}

/** GameState is a plain JSON snapshot across all supported runtimes. */
export function copyState(state: Readonly<GameState>): GameState {
  return JSON.parse(JSON.stringify(state));
}

export function initializeState(
  config: ConfigSnapshot, input: { playerId: Id; saveEpoch: Id; rootSeed: number; at: Ms },
): GameState {
  const { playerId, saveEpoch, rootSeed, at } = input;
  if (typeof playerId !== 'string' || playerId.length === 0 || typeof saveEpoch !== 'string' || saveEpoch.length === 0) {
    throw invalidArgument('player and save epoch IDs must be nonempty strings');
  }
  const initial = config.initial;
  const quotaDay = businessDay(at);
  const world = initializeEnvironment([config], { algorithm: 'XOSHIRO128SS_V1', streams: {} }, rootSeed, at);
  return {
    ...world,
    version: { ...config.version }, rootSeed, playerId, saveEpoch,
    stateRevision: '0', level: '1', xpInLevel: '0', totalXp: '0', unspentPoints: '0', totalPointsGranted: '0',
    allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
    paidResets: '0', freeResetsUsed: 0, gold: initial.gold,
    ownedRods: [initial.rodId], ownedLines: [initial.lineId], ownedReusableBaits: [], baitStock: {},
    unlockedRegions: [initial.regionId], discoveredPositions: [], discoveries: [], discoveryLog: {},
    achievements: [], cosmetics: [], claims: [], pity: {},
    fishing: {
      enabled: false, phase: 'IDLE',
      selection: {
        regionId: initial.regionId, positionId: initial.positionId, rodId: initial.rodId,
        lineId: initial.lineId, baitId: initial.freeBaitId,
      },
      preferredBaitId: initial.freeBaitId, lastSelectionByRegion: {}, nextAttemptSeq: '1', lastTerminalAttemptSeq: '0',
      ...(config.version.schemaVersion === 2
        ? { catchFilter: { nextVersion: '1', presets: [], active: { mode: 'OFF' as const } } }
        : {}),
      policies: {
        retain: [], sell: [], overflow: 'STOP',
        replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
      },
    },
    fish: {}, archives: {}, records: {}, recordHistory: [],
    warehouseTierId: initial.warehouseTierId, slotTierId: initial.slotTierId, tanks: {},
    stats: {
      counts: {
        attempts: '0', successes: '0', failures: '0', empty: '0', cancelled: '0', caughtWeightG: '0',
        goldIn: '0', goldOut: '0', baitUsed: '0', fishingMs: '0', paidResets: '0',
      },
      failureCounts: {
        STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0',
      },
      bySpecies: {}, byRegionSpecies: {}, dimensions: {},
    },
    ledger: [], recentSettlements: [], reports: {},
    ads: { speedUntil: 0, speedMultiplier: 1, nextOfflineExtensionMs: 0, quotaDay, usedByDay: {}, lastTerminalSeq: '0', nextSeq: '1' },
    clock: { lastWallMs: at, highWaterMs: at },
    nextObjectSeq: '1', lastClientCommandSeq: '0',
  };
}

/** Apply a pause to an isolated candidate; the caller controls its revision. */
export function pauseCandidate(state: GameState, reason: PauseReason): boolean {
  const fishing = state.fishing;
  if (fishing.phase === 'PAUSED') return false;
  if (fishing.phase === 'SETTLING') throw new CoreFault('INVARIANT_VIOLATION', 'cannot pause a partial settlement');
  fishing.pausedFrom = fishing.phase;
  fishing.phase = 'PAUSED';
  fishing.pauseReason = reason;
  return true;
}

export function pauseFishing(state: Readonly<GameState>, reason: PauseReason): GameState {
  const candidate = copyState(state);
  if (pauseCandidate(candidate, reason)) candidate.stateRevision = natFromBigInt(natToBigInt(state.stateRevision) + 1n);
  return candidate;
}

export function resumeFishing(state: Readonly<GameState>, reasonCleared: boolean, versions: VersionResolver): GameState {
  const candidate = copyState(state);
  const fishing = candidate.fishing;
  if (fishing.phase !== 'PAUSED' || !reasonCleared || Object.values(candidate.fish).some(({ owner }) => owner.kind === 'PENDING')) {
    return candidate;
  }
  const previous = fishing.attempt?.phase ?? (fishing.prepare ? 'PREPARING' : 'IDLE');
  if (previous === 'SETTLING' || (fishing.attempt && fishing.prepare) ||
      (fishing.pausedFrom !== undefined && fishing.pausedFrom !== previous)) {
    throw new CoreFault('INVARIANT_VIOLATION', 'paused stage does not match saved fishing work');
  }
  const effective = requireVersion(versions, state.version);
  const cast = fishing.attempt?.cast ?? fishing.prepare?.cast;
  if (cast) {
    const locked = sameVersion(effective.version, cast.version) ? effective : requireVersion(versions, cast.version);
    const { region, position } = selectionDefinitions(locked, cast.selection);
    if (position.regionId !== region.id || !position.enabled) throw configFault('invalid saved cast position');
    projectEnvironment(locked, candidate, region.id);
  }
  fishing.phase = previous;
  delete fishing.pausedFrom;
  delete fishing.pauseReason;
  candidate.stateRevision = natFromBigInt(natToBigInt(state.stateRevision) + 1n);
  return candidate;
}

/**
 * Cancel-or-clear on a caller-owned candidate without touching the revision.
 * The calling command transaction owns the single revision increment. Returns
 * true when anything was cleared.
 */
export function cancelCandidate(candidate: GameState): boolean {
  const fishing = candidate.fishing;
  const attempt = fishing.attempt;
  if (fishing.phase === 'IDLE' && !attempt && !fishing.prepare) return false;
  if (attempt) {
    const seq = natToBigInt(attempt.seq);
    if (attempt.phase === 'SETTLING' || attempt.settled || attempt.outcome || fishing.prepare ||
        seq !== natToBigInt(fishing.lastTerminalAttemptSeq) + 1n || seq + 1n !== natToBigInt(fishing.nextAttemptSeq)) {
      throw new CoreFault('INVARIANT_VIOLATION', 'attempt cannot be cancelled from this state');
    }
    fishing.lastTerminalAttemptSeq = attempt.seq;
    candidate.stats.counts.cancelled = natFromBigInt(natToBigInt(candidate.stats.counts.cancelled) + 1n);
  }
  fishing.phase = 'IDLE';
  delete fishing.attempt;
  delete fishing.prepare;
  delete fishing.pausedFrom;
  delete fishing.pauseReason;
  return true;
}

/** Cancel work while retaining the enable flag for the calling STOP or selection command. */
export function cancelAttempt(state: Readonly<GameState>): GameState {
  const candidate = copyState(state);
  if (cancelCandidate(candidate)) {
    candidate.stateRevision = natFromBigInt(natToBigInt(state.stateRevision) + 1n);
  }
  return candidate;
}
