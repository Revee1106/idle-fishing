import type {
  Attempt, CastSnapshot, CatchArchive, CatchFlags, ConfigSnapshot, EnvironmentSnapshot, FishInstance,
  GameState, Id, PlannedFish, RecordEntry, SpeciesStats,
} from '@idle-fishing/contracts';
import { projectEnvironment } from '../environment/index.ts';
import { CoreFault } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { requiredDef } from '../models/invariants.ts';

function addNat(value: string, amount = 1n): string {
  return natFromBigInt(natToBigInt(value) + amount);
}

function addUnique(list: Id[], id: Id): void {
  if (!list.includes(id)) {
    list.push(id);
    list.sort();
  }
}

export function regionSpeciesKey(regionId: Id, speciesId: Id): Id {
  return JSON.stringify(['regionSpecies', regionId, speciesId]);
}

export function recordScopeKeys(fish: PlannedFish, regionId: Id): Id[] {
  return [
    JSON.stringify(['global']),
    JSON.stringify(['species', fish.speciesId]),
    JSON.stringify(['color', fish.speciesId, fish.colorId]),
    JSON.stringify(['region', regionId]),
    JSON.stringify(['regionSpecies', regionId, fish.speciesId]),
  ];
}

/** Pre-settlement first/record facts (doc 18 §6 step 1). */
export function captureFlags(state: GameState, fish: PlannedFish, regionId: Id): CatchFlags {
  const speciesFacts = state.stats.bySpecies[fish.speciesId];
  const firstSpecies = speciesFacts === undefined || natToBigInt(speciesFacts.count) === 0n;
  const regionFacts = state.stats.byRegionSpecies[regionSpeciesKey(regionId, fish.speciesId)];
  const firstRegion = regionFacts === undefined || natToBigInt(regionFacts.count) === 0n;
  const firstColor = fish.colorId !== 'normal' && !(speciesFacts?.colors ?? []).includes(fish.colorId);
  const newRecord = recordScopeKeys(fish, regionId).some((scope) => {
    const record = state.records[scope];
    return record === undefined || fish.weightG > record.maxG || fish.weightG < record.minG;
  });
  return { firstSpecies, firstRegion, firstColor, newRecord };
}

function copyCast(cast: CastSnapshot): CastSnapshot {
  return {
    selection: { ...cast.selection },
    stats: { ...cast.stats },
    level: cast.level,
    version: { ...cast.version },
    requiredLineM: cast.requiredLineM,
    baitReferenceGold: cast.baitReferenceGold,
    startedAt: cast.startedAt,
  };
}

export function catchEnvironment(config: ConfigSnapshot, state: GameState, regionId: Id): EnvironmentSnapshot {
  return projectEnvironment(config, state, regionId).snapshot;
}

export function archiveId(state: GameState, attempt: Attempt): Id {
  return `${state.saveEpoch}:archive:${attempt.seq}`;
}

export function makeArchive(
  state: GameState, config: ConfigSnapshot, attempt: Attempt, flags: CatchFlags, at: number,
): CatchArchive {
  const fish = attempt.fish;
  if (!fish) throw new CoreFault('INVARIANT_VIOLATION', 'success settlement has no locked fish');
  const species = requiredDef(config.species, fish.speciesId, 'caught species');
  const id = archiveId(state, attempt);
  if (state.archives[id] !== undefined || state.fish[fish.id] !== undefined) {
    throw new CoreFault('INVARIANT_VIOLATION', 'caught fish identity already exists');
  }
  return {
    id,
    rarityAtCatch: species.rarity,
    fish: JSON.parse(JSON.stringify(fish)) as PlannedFish,
    cast: copyCast(attempt.cast),
    catchAt: at,
    catchEnvironment: catchEnvironment(config, state, attempt.cast.selection.regionId),
    flags: { ...flags },
  };
}

function ensureSpeciesFacts(
  map: Record<Id, SpeciesStats>, key: Id, fish: PlannedFish, at: number,
): SpeciesStats {
  const existing = map[key];
  if (existing) return existing;
  const created: SpeciesStats = {
    count: '0', weightG: '0', firstFishId: fish.id, firstAt: at,
    minG: fish.weightG, maxG: fish.weightG,
    colors: [], regions: [], positions: [], baits: [], dayPhases: [], weatherIds: [],
  };
  map[key] = created;
  return created;
}

function addSpeciesFacts(
  facts: SpeciesStats, fish: PlannedFish, cast: CastSnapshot, regionId: Id,
): void {
  facts.count = addNat(facts.count);
  facts.weightG = natFromBigInt(natToBigInt(facts.weightG) + BigInt(fish.weightG));
  if (fish.weightG < facts.minG) facts.minG = fish.weightG;
  if (fish.weightG > facts.maxG) facts.maxG = fish.weightG;
  addUnique(facts.colors, fish.colorId);
  addUnique(facts.regions, regionId);
  addUnique(facts.positions, cast.selection.positionId);
  addUnique(facts.baits, cast.selection.baitId);
  addUnique(facts.dayPhases, fish.environment.dayPhaseId);
  addUnique(facts.weatherIds, fish.environment.weatherId);
}

function addDimension(state: GameState, parts: readonly string[]): void {
  const key = JSON.stringify(parts);
  state.stats.dimensions[key] = addNat(state.stats.dimensions[key] ?? '0');
}

/** Step 2: actual catch statistics and the five record scopes/history. */
export function applySuccessFacts(
  state: GameState, fish: PlannedFish, cast: CastSnapshot, archiveIdValue: Id, at: number,
): void {
  const regionId = cast.selection.regionId;
  state.stats.counts.successes = addNat(state.stats.counts.successes);
  state.stats.counts.caughtWeightG = natFromBigInt(
    natToBigInt(state.stats.counts.caughtWeightG) + BigInt(fish.weightG),
  );
  addSpeciesFacts(ensureSpeciesFacts(state.stats.bySpecies, fish.speciesId, fish, at), fish, cast, regionId);
  addSpeciesFacts(ensureSpeciesFacts(state.stats.byRegionSpecies, regionSpeciesKey(regionId, fish.speciesId), fish, at),
    fish, cast, regionId);

  for (const [dimension, id] of [
    ['species', fish.speciesId], ['region', regionId], ['position', cast.selection.positionId],
    ['rod', cast.selection.rodId], ['line', cast.selection.lineId], ['bait', cast.selection.baitId],
    ['color', fish.colorId], ['weather', fish.environment.weatherId], ['dayPhase', fish.environment.dayPhaseId],
  ]) {
    addDimension(state, ['caught', dimension, id]);
  }

  const weight = fish.weightG;
  for (const scope of recordScopeKeys(fish, regionId)) {
    const existing = state.records[scope];
    if (!existing) {
      const entry: RecordEntry = {
        scopeKey: scope, maxG: weight, maxFishId: fish.id, minG: weight, minFishId: fish.id,
        maxTies: '1', minTies: '1', milestones: [],
      };
      state.records[scope] = entry;
      state.recordHistory.push({ scopeKey: scope, kind: 'MIN', archiveId: archiveIdValue, at });
      state.recordHistory.push({ scopeKey: scope, kind: 'MAX', archiveId: archiveIdValue, at });
      continue;
    }
    let maxChanged = false;
    let minChanged = false;
    if (weight > existing.maxG) {
      existing.maxG = weight;
      existing.maxFishId = fish.id;
      existing.maxTies = '1';
      maxChanged = true;
    } else if (weight === existing.maxG) {
      existing.maxTies = addNat(existing.maxTies);
    }
    if (weight < existing.minG) {
      existing.minG = weight;
      existing.minFishId = fish.id;
      existing.minTies = '1';
      minChanged = true;
    } else if (weight === existing.minG) {
      existing.minTies = addNat(existing.minTies);
    }
    if (maxChanged) state.recordHistory.push({ scopeKey: scope, kind: 'MAX', archiveId: archiveIdValue, at });
    if (minChanged) state.recordHistory.push({ scopeKey: scope, kind: 'MIN', archiveId: archiveIdValue, at });
  }
}

export function applyFailureFacts(state: GameState, attempt: Attempt): void {
  const { failure, fish, cast } = attempt;
  if (!failure) throw new CoreFault('INVARIANT_VIOLATION', 'failure settlement has no terminal failure');
  state.stats.counts.failures = addNat(state.stats.counts.failures);
  state.stats.failureCounts[failure] = addNat(state.stats.failureCounts[failure]);
  addDimension(state, ['failed', 'reason', failure]);
  if (fish) {
    const regionId = cast.selection.regionId;
    for (const [dimension, id] of [
      ['species', fish.speciesId], ['region', regionId], ['position', cast.selection.positionId],
      ['rod', cast.selection.rodId], ['line', cast.selection.lineId], ['bait', cast.selection.baitId],
      ['weather', fish.environment.weatherId], ['dayPhase', fish.environment.dayPhaseId],
    ]) {
      addDimension(state, ['failed', dimension, id]);
    }
  }
}

export function applyEmptyFacts(state: GameState, cast: CastSnapshot): void {
  state.stats.counts.empty = addNat(state.stats.counts.empty);
  addDimension(state, ['empty', 'region', cast.selection.regionId]);
  addDimension(state, ['empty', 'position', cast.selection.positionId]);
  addDimension(state, ['empty', 'bait', cast.selection.baitId]);
}

export function fishInstance(archive: CatchArchive, owner: FishInstance['owner']): FishInstance {
  return {
    id: archive.fish.id,
    rarityAtCatch: archive.rarityAtCatch,
    archiveId: archive.id,
    speciesId: archive.fish.speciesId,
    weightG: archive.fish.weightG,
    grade: archive.fish.grade,
    colorId: archive.fish.colorId,
    catchAt: archive.catchAt,
    owner,
    manualLocked: false,
    flags: { ...archive.flags },
  };
}
