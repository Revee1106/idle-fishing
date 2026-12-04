import type { CastSnapshot, Cmp, Condition, ConfigSnapshot, DeepReadonly, EnvironmentSnapshot, GameState, Id, Outcome, PlannedFish, Selection, StatKey } from '@idle-fishing/contracts';
import { isNat, natToBigInt } from '../math/nat.ts';
import { configFault, own, requiredDef } from './invariants.ts';

type Verdict = boolean | 'unknown';
type Node = DeepReadonly<Condition>;
const STAT_KEYS: readonly StatKey[] = [
  'attempts', 'successes', 'failures', 'empty', 'cancelled', 'caughtWeightG', 'goldIn',
  'goldOut', 'baitUsed', 'fishingMs', 'paidResets',
];
type PersistentLeaf = {
  kind: 'LEVEL'; minimum: bigint;
} | {
  kind: 'REGION_UNLOCKED' | 'POSITION_DISCOVERED' | 'DISCOVERY' | 'ACHIEVEMENT'; id: Id;
} | {
  kind: 'EQUIPMENT_OWNED'; id: Id; pool: 'ownedRods' | 'ownedLines' | 'ownedReusableBaits';
} | {
  kind: 'SPECIES_COUNT'; minimum: number; region?: Id;
} | {
  kind: 'RECORD'; scope: string; minimum: number;
} | {
  kind: 'STAT'; key: StatKey; cmp: Cmp; expected: bigint;
};
type PersistentFacts = Pick<DeepReadonly<GameState>,
  'level' | 'unlockedRegions' | 'discoveredPositions' | 'discoveries' | 'achievements' |
  'ownedRods' | 'ownedLines' | 'ownedReusableBaits' | 'stats' | 'records'>;

function evaluateTree(condition: Node, atom: (node: Node) => Verdict): Verdict {
  let nodes = 0;
  function walk(node: Node, depth: number): Verdict {
    if (++nodes > 1024) throw configFault('condition exceeds 1024 nodes');
    if (depth > 32) throw configFault('condition exceeds 32 levels');
    if (!node || typeof node !== 'object') throw configFault('missing condition node');
    switch (node.type) {
      case 'ALL':
      case 'ANY': {
        if (!Array.isArray(node.children)) throw configFault('missing condition children');
        // Traverse every child so an invalid branch cannot be hidden by short circuit.
        const values = Array.from(node.children, (child) => walk(child, depth + 1));
        const isAll = node.type === 'ALL';
        if (values.includes(!isAll)) return !isAll;
        return values.includes('unknown') ? 'unknown' : isAll;
      }
      case 'NOT': {
        const value = walk(node.child, depth + 1);
        return value === 'unknown' ? value : !value;
      }
      default:
        return atom(node);
    }
  }
  return walk(condition, 1);
}

function contextNat(value: unknown, label: string): bigint {
  if (!isNat(value)) throw configFault(`missing or invalid Nat for ${label}`);
  return natToBigInt(value);
}

function count(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw configFault(`invalid ${label}`);
  return value;
}

function weight(value: number, label: string): number {
  if (count(value, label) === 0) throw configFault(`invalid ${label}`);
  return value;
}

function persistentLeaf(node: Node, config: ConfigSnapshot): PersistentLeaf {
  switch (node.type) {
    case 'LEVEL':
      return { kind: node.type, minimum: contextNat(node.min, 'LEVEL minimum') };
    case 'REGION_UNLOCKED':
      requiredDef(config.regions, node.id, 'region');
      return { kind: node.type, id: node.id };
    case 'POSITION_DISCOVERED':
      requiredDef(config.positions, node.id, 'position');
      return { kind: node.type, id: node.id };
    case 'DISCOVERY':
      requiredDef(config.discoveries, node.id, 'discovery');
      return { kind: node.type, id: node.id };
    case 'ACHIEVEMENT':
      requiredDef(config.achievements, node.id, 'achievement');
      return { kind: node.type, id: node.id };
    case 'EQUIPMENT_OWNED': {
      const bait = own(config.baits, node.id);
      if (own(config.rods, node.id)) return { kind: node.type, id: node.id, pool: 'ownedRods' };
      if (own(config.lines, node.id)) return { kind: node.type, id: node.id, pool: 'ownedLines' };
      if (bait?.kind === 'REUSABLE') return { kind: node.type, id: node.id, pool: 'ownedReusableBaits' };
      throw configFault(`invalid equipment ownership reference: ${node.id}`);
    }
    case 'SPECIES_COUNT':
      if (node.regionId !== undefined) requiredDef(config.regions, node.regionId, 'region');
      return { kind: node.type, minimum: count(node.min, 'species minimum'), region: node.regionId };
    case 'RECORD': {
      requiredDef(config.species, node.speciesId, 'species');
      if (node.regionId !== undefined) requiredDef(config.regions, node.regionId, 'region');
      const scope = node.regionId === undefined ? ['species', node.speciesId] : ['regionSpecies', node.regionId, node.speciesId];
      return { kind: node.type, scope: JSON.stringify(scope), minimum: weight(node.minG, 'record minimum') };
    }
    case 'STAT':
      if (!STAT_KEYS.includes(node.key) || !['EQ', 'LTE', 'GTE'].includes(node.cmp)) throw configFault('invalid STAT predicate');
      return { kind: node.type, key: node.key, cmp: node.cmp, expected: contextNat(node.value, 'STAT expected value') };
    default:
      throw configFault(`condition ${node.type} is unavailable in the persistent context`);
  }
}

function contains(values: readonly Id[] | undefined, id: Id, field: string): boolean {
  if (!Array.isArray(values)) throw configFault(`missing condition context: ${field}`);
  return values.includes(id);
}

function runtimeFact(leaf: PersistentLeaf, state: PersistentFacts): boolean {
  switch (leaf.kind) {
    case 'LEVEL':
      return contextNat(state?.level, 'player level') >= leaf.minimum;
    case 'REGION_UNLOCKED':
      return contains(state?.unlockedRegions, leaf.id, 'unlockedRegions');
    case 'POSITION_DISCOVERED':
      return contains(state?.discoveredPositions, leaf.id, 'discoveredPositions');
    case 'DISCOVERY':
      return contains(state?.discoveries, leaf.id, 'discoveries');
    case 'ACHIEVEMENT':
      return contains(state?.achievements, leaf.id, 'achievements');
    case 'EQUIPMENT_OWNED':
      return contains(state?.[leaf.pool], leaf.id, leaf.pool);
    case 'SPECIES_COUNT': {
      const species = state?.stats?.bySpecies;
      if (!species) throw configFault('missing successful species statistics');
      let seen = 0;
      for (const facts of Object.values(species)) {
        if (contextNat(facts?.count, 'successful species count') === 0n) continue;
        if (leaf.region === undefined || contains(facts.regions, leaf.region, 'successful species regions')) seen++;
      }
      return seen >= leaf.minimum;
    }
    case 'RECORD': {
      if (!state?.records) throw configFault('missing record context');
      const record = own(state.records, leaf.scope);
      return record !== undefined && weight(record.maxG, 'maximum record') >= leaf.minimum;
    }
    case 'STAT': {
      if (!state?.stats?.counts) throw configFault('missing aggregate statistics');
      const actual = contextNat(own(state.stats.counts, leaf.key), leaf.key);
      if (leaf.cmp === 'EQ') return actual === leaf.expected;
      return leaf.cmp === 'GTE' ? actual >= leaf.expected : actual <= leaf.expected;
    }
  }
}

export function evaluatePersistentCondition(condition: Node, state: PersistentFacts, config: ConfigSnapshot): boolean {
  return evaluateTree(condition, (node) => runtimeFact(persistentLeaf(node, config), state)) === true;
}

/**
 * Command-transaction evaluation (doc 18 §9.2/§10, BE-008): a non-capture
 * command only carries persistent facts. Context-dependent leaves (current
 * selection/environment, outcome, fish, pity attempts) resolve to `unknown`,
 * which propagates through NOT/ALL/ANY and can never authorize completion.
 */
export function evaluatePersistentOnlyCondition(
  condition: Node, state: PersistentFacts, config: ConfigSnapshot,
): boolean {
  return evaluateTree(condition, (node) => {
    switch (node.type) {
      case 'CURRENT_REGION':
      case 'CURRENT_POSITION':
      case 'CURRENT_BAIT':
      case 'CURRENT_ROD':
      case 'DAY_PHASE':
      case 'WEATHER':
      case 'OUTCOME':
      case 'FISH_SPECIES':
      case 'FISH_COLOR':
      case 'FISH_WEIGHT':
      case 'ELIGIBLE_ATTEMPTS':
        return 'unknown';
      default:
        return runtimeFact(persistentLeaf(node, config), state);
    }
  }) === true;
}

function potentialFact(leaf: PersistentLeaf, config: ConfigSnapshot): Verdict {
  switch (leaf.kind) {
    case 'LEVEL':
      return leaf.minimum <= 1n ? true : 'unknown';
    case 'REGION_UNLOCKED':
      return leaf.id === config.initial.regionId ? true : 'unknown';
    case 'EQUIPMENT_OWNED':
      return leaf.id === config.initial.rodId || leaf.id === config.initial.lineId ? true : 'unknown';
    case 'SPECIES_COUNT':
      return leaf.minimum === 0 ? true : 'unknown';
    case 'STAT':
      return leaf.cmp === 'GTE' && leaf.expected === 0n ? true : 'unknown';
    default:
      return 'unknown';
  }
}

/** Static potential only. Current selection facts are fixed; changing world/player facts stay unknown. */
export function potentiallyEligible(condition: Node, selection: Selection, config: ConfigSnapshot, environmentOnly = false): boolean {
  const verdict = evaluateTree(condition, (node) => {
    switch (node.type) {
      case 'CURRENT_REGION':
        requiredDef(config.regions, node.id, 'region');
        return node.id === selection.regionId;
      case 'DAY_PHASE':
        if (!config.world.dayPhases.some(({ id }) => id === node.id)) throw configFault(`missing day phase: ${node.id}`);
        return 'unknown';
      case 'WEATHER':
        if (!Object.values(config.weather).some((profile) => own(profile.durationGameMs, node.id))) {
          throw configFault(`missing weather: ${node.id}`);
        }
        return 'unknown';
      default:
        if (environmentOnly) throw configFault(`condition ${node.type} is unavailable for environment events`);
        if (node.type === 'CURRENT_POSITION') {
          requiredDef(config.positions, node.id, 'position');
          return node.id === selection.positionId;
        }
        if (node.type === 'CURRENT_BAIT') {
          requiredDef(config.baits, node.id, 'bait');
          return node.id === selection.baitId;
        }
        if (node.type === 'CURRENT_ROD') {
          requiredDef(config.rods, node.id, 'rod');
          return node.id === selection.rodId;
        }
        return potentialFact(persistentLeaf(node, config), config);
    }
  });
  return verdict !== false;
}

/** POPULATION uses the cast for LEVEL and selection, with other facts read at evaluation time. */
export function evaluatePopulationCondition(
  condition: Node, cast: CastSnapshot, environment: EnvironmentSnapshot, state: PersistentFacts, config: ConfigSnapshot,
): boolean {
  return evaluateAttemptCondition(condition, cast, environment, state, config);
}

export function readPityCount(state: Pick<DeepReadonly<GameState>, 'pity'>, config: ConfigSnapshot, id: Id): bigint {
  requiredDef(config.pity, id, 'pity');
  const counts = state?.pity;
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) throw configFault('missing condition context: pity');
  return Object.prototype.hasOwnProperty.call(counts, id) ? contextNat(counts[id], `pity ${id}`) : 0n;
}

export function evaluateReplacementCondition(
  condition: Node, cast: CastSnapshot, environment: EnvironmentSnapshot,
  state: PersistentFacts & Pick<DeepReadonly<GameState>, 'pity'>, config: ConfigSnapshot,
): boolean {
  return evaluateAttemptCondition(condition, cast, environment, state, config, (node) =>
    node.type === 'ELIGIBLE_ATTEMPTS'
      ? readPityCount(state, config, node.pityId) >= contextNat(node.min, 'ELIGIBLE_ATTEMPTS minimum')
      : undefined);
}

export function evaluateEncounterCondition(
  condition: Node, cast: CastSnapshot, environment: EnvironmentSnapshot, state: PersistentFacts, config: ConfigSnapshot,
  fish: DeepReadonly<PlannedFish>,
): boolean {
  return evaluateAttemptCondition(condition, cast, environment, state, config, (node) => {
    switch (node.type) {
      case 'FISH_SPECIES':
        return matchesContext(config.species, node.id, fish?.speciesId, 'fish species');
      case 'FISH_COLOR':
        if (!Object.values(config.species).some((species) => species.colors.some(({ id }) => id === node.id))) {
          throw configFault(`missing fish color: ${node.id}`);
        }
        if (!fish?.colorId) throw configFault('missing condition context: fish color');
        return fish.colorId === node.id;
      case 'FISH_WEIGHT': {
        const actual = weight(fish?.weightG, 'fish weight');
        const threshold = weight(node.weightG, 'FISH_WEIGHT threshold');
        switch (node.cmp) {
          case 'EQ': return actual === threshold;
          case 'LTE': return actual <= threshold;
          case 'GTE': return actual >= threshold;
          default: throw configFault('invalid FISH_WEIGHT comparison');
        }
      }
      default:
        return undefined;
    }
  });
}

function evaluateAttemptCondition(
  condition: Node, cast: CastSnapshot, environment: EnvironmentSnapshot, state: PersistentFacts, config: ConfigSnapshot,
  extraFact?: (node: Node) => boolean | undefined,
): boolean {
  return evaluateTree(condition, (node) => {
    switch (node.type) {
      case 'LEVEL':
        return contextNat(cast?.level, 'cast level') >= contextNat(node.min, 'LEVEL minimum');
      case 'CURRENT_REGION':
        return matchesContext(config.regions, node.id, cast?.selection?.regionId, 'region');
      case 'CURRENT_POSITION':
        return matchesContext(config.positions, node.id, cast?.selection?.positionId, 'position');
      case 'CURRENT_BAIT':
        return matchesContext(config.baits, node.id, cast?.selection?.baitId, 'bait');
      case 'CURRENT_ROD':
        return matchesContext(config.rods, node.id, cast?.selection?.rodId, 'rod');
      case 'DAY_PHASE':
        if (!config.world.dayPhases.some(({ id }) => id === node.id)) throw configFault(`missing day phase: ${node.id}`);
        if (!environment?.dayPhaseId) throw configFault('missing condition context: day phase');
        return node.id === environment.dayPhaseId;
      case 'WEATHER':
        if (!Object.values(config.weather).some((profile) => own(profile.durationGameMs, node.id))) {
          throw configFault(`missing weather: ${node.id}`);
        }
        if (!environment?.weatherId) throw configFault('missing condition context: weather');
        return node.id === environment.weatherId;
      default:
        return extraFact?.(node) ?? runtimeFact(persistentLeaf(node, config), state);
    }
  }) === true;
}

function matchesContext<T>(dict: Readonly<Record<Id, T>>, expected: Id, actual: Id | undefined, field: string): boolean {
  requiredDef(dict, expected, field);
  if (actual === undefined) throw configFault(`missing condition context: ${field}`);
  return actual === expected;
}

const OUTCOMES: readonly Outcome[] = ['SUCCESS', 'FAILURE', 'EMPTY', 'REPLACEMENT', 'CANCELLED'];

/**
 * Settlement-time condition context (doc 18 §9.2/§9.3): persistent facts,
 * cast/current-environment context, the terminal outcome and, only for real
 * captures, the locked fish. FISH_* leaves require a fish; callers that have
 * no capture must skip such trees instead of evaluating them without context.
 */
export function evaluateSettlementCondition(
  condition: Node, cast: CastSnapshot, environment: EnvironmentSnapshot,
  state: PersistentFacts & Pick<DeepReadonly<GameState>, 'pity'>,
  config: ConfigSnapshot, outcome: Outcome, fish?: DeepReadonly<PlannedFish>,
  levelContext: 'CAST' | 'CURRENT' = 'CAST',
): boolean {
  if (!OUTCOMES.includes(outcome)) throw configFault('missing condition context: outcome');
  if (outcome !== 'SUCCESS' && fish !== undefined) throw configFault('non-success has no caught fish context');
  // Achievements/discoveries read the live player level; attempt events keep the cast level.
  const effectiveCast = levelContext === 'CURRENT' ? { ...cast, level: state.level } : cast;
  return evaluateAttemptCondition(condition, effectiveCast, environment, state, config, (node) => {
    switch (node.type) {
      case 'OUTCOME':
        if (!OUTCOMES.includes(node.value)) throw configFault('invalid OUTCOME condition value');
        return node.value === outcome;
      case 'FISH_SPECIES':
        if (!fish) throw configFault('missing condition context: fish');
        requiredDef(config.species, node.id, 'fish species');
        return node.id === fish.speciesId;
      case 'FISH_COLOR':
        if (!fish) throw configFault('missing condition context: fish');
        if (!Object.values(config.species).some((species) => species.colors.some(({ id }) => id === node.id))) {
          throw configFault(`missing fish color: ${node.id}`);
        }
        return node.id === fish.colorId;
      case 'FISH_WEIGHT': {
        if (!fish) throw configFault('missing condition context: fish');
        const actual = weight(fish.weightG, 'fish weight');
        const threshold = weight(node.weightG, 'FISH_WEIGHT threshold');
        switch (node.cmp) {
          case 'EQ': return actual === threshold;
          case 'LTE': return actual <= threshold;
          case 'GTE': return actual >= threshold;
          default: throw configFault('invalid FISH_WEIGHT comparison');
        }
      }
      case 'ELIGIBLE_ATTEMPTS': {
        const actual = readPityCount(state, config, node.pityId);
        return actual >= contextNat(node.min, 'ELIGIBLE_ATTEMPTS minimum');
      }
      default:
        return undefined;
    }
  });
}

/** True when a condition tree contains FISH_* leaves that need a real capture. */
export function conditionNeedsFish(condition: Node): boolean {
  let nodes = 0;
  function walk(node: Node, depth: number): boolean {
    if (++nodes > 1024) throw configFault('condition exceeds 1024 nodes');
    if (depth > 32) throw configFault('condition exceeds 32 levels');
    if (!node || typeof node !== 'object') throw configFault('missing condition node');
    switch (node.type) {
      case 'ALL':
      case 'ANY':
        if (!Array.isArray(node.children)) throw configFault('missing condition children');
        return node.children.some((child) => walk(child, depth + 1));
      case 'NOT':
        return walk(node.child, depth + 1);
      case 'FISH_SPECIES':
      case 'FISH_COLOR':
      case 'FISH_WEIGHT':
        return true;
      default:
        return false;
    }
  }
  return walk(condition, 1);
}

/** A satisfied branch must positively name the result; negating other outcomes cannot authorize it. */
export function conditionAuthorizesOutcome(
  condition: Node, evaluate: (leaf: Node) => boolean, outcome: Outcome,
): boolean {
  function inspect(node: Node, negate: boolean): { valid: boolean; authorized: boolean } {
    if (node.type === 'NOT') return inspect(node.child, !negate);
    if (node.type === 'ALL' || node.type === 'ANY') {
      const branches = node.children.map((child) => inspect(child, negate));
      const all = (node.type === 'ALL') !== negate;
      const valid = all ? branches.every((branch) => branch.valid) : branches.some((branch) => branch.valid);
      return { valid, authorized: valid && branches.some((branch) => branch.authorized) };
    }
    const valid = evaluate(node) !== negate;
    return { valid, authorized: valid && !negate && node.type === 'OUTCOME' && node.value === outcome };
  }
  // The full evaluator enforces reference checks and the depth/node budget before the proof walk.
  return evaluate(condition) && inspect(condition, false).authorized;
}
