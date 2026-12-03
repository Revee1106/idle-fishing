/**
 * CFG01–CFG10 semantic validation (doc 16 §10.3, doc 20 CFG-T01–T15),
 * BE-001-REWORK-01.
 *
 * Only statically provable rules are enforced here; long-term economy and
 * runtime simulation remain S3 / IF-002+ responsibilities.
 */
import type {
  AchievementDef,
  BaitDef,
  Condition,
  ConfigIssue,
  GameConfig,
  PityDef,
  RodDef,
  LineDef,
  ShopOffer,
  SpeciesDef,
  TankType,
} from '@idle-fishing/contracts';
import { hasOwn, isNat, isPlainObject, makeIssue, natToBigInt, pointer } from './util.ts';
import { certifySpan, spanRejectionReason } from './span.ts';
import { maxPiecewiseYInRangeConfig } from './curve.ts';
import { quantizeCertifiedWork } from './work-quantization.ts';
import { waitRateRejection } from './wait-rate-certification.ts';
import { rodControlEndpoints, sustainDifficultyRejection } from './sustain-difficulty-certification.ts';

const GRADES = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'] as const;
const CONDITION_MAX_DEPTH = 32;
const CONDITION_MAX_NODES = 1024;
const INITIAL_ALLOWANCE_MS = 28_800_000;
const MAX_ALLOWANCE_MS = 86_400_000;
const QUOTA_TIMEZONE_UTC8 = 480;

type Dict<T> = Record<string, T>;

const base = (collection: string): string => pointer('/config', collection);
const P = {
  rods: (id: string) => pointer(base('rods'), id),
  lines: (id: string) => pointer(base('lines'), id),
  baits: (id: string) => pointer(base('baits'), id),
  regions: (id: string) => pointer(base('regions'), id),
  positions: (id: string) => pointer(base('positions'), id),
  species: (id: string) => pointer(base('species'), id),
  populations: (id: string) => pointer(base('populations'), id),
  weather: (id: string) => pointer(base('weather'), id),
  environment: (id: string) => pointer(base('environment'), id),
  events: (id: string) => pointer(base('events'), id),
  pity: (id: string) => pointer(base('pity'), id),
  discoveries: (id: string) => pointer(base('discoveries'), id),
  achievements: (id: string) => pointer(base('achievements'), id),
  rewards: (id: string) => pointer(base('rewards'), id),
  offers: (id: string) => pointer(base('offers'), id),
  warehouse: (id: string) => pointer(base('warehouse'), id),
  slots: (id: string) => pointer(base('slots'), id),
  tanks: (id: string) => pointer(base('tanks'), id),
};

function natCmp(a: string, b: string): number {
  const av = natToBigInt(a);
  const bv = natToBigInt(b);
  return av < bv ? -1 : av > bv ? 1 : 0;
}

function ids<T>(dict: Dict<T>): string[] {
  return Object.keys(dict);
}

function requireRef(issues: ConfigIssue[], dict: object, refId: string, path: string, label: string): void {
  if (!hasOwn(dict, refId)) issues.push(makeIssue(path, 'REF_MISSING', `${label} ${JSON.stringify(refId)} does not exist`));
}

function equipmentPools(config: GameConfig): Array<{ name: string; dict: object }> {
  return [
    { name: 'rods', dict: config.rods },
    { name: 'lines', dict: config.lines },
    { name: 'reusableBaits', dict: config.baits },
  ];
}

/** Permanent equipment reference: rods, lines and REUSABLE baits. */
function isEquipmentId(config: GameConfig, refId: string): boolean {
  if (hasOwn(config.rods, refId) || hasOwn(config.lines, refId)) return true;
  return hasOwn(config.baits, refId) && config.baits[refId]!.kind === 'REUSABLE';
}

function equipmentRefPath(collection: string, idValue: string): string {
  return pointer(base(collection), idValue);
}

// ---------------------------------------------------------------------------
// Conditions: scope matrix, budget, references
// ---------------------------------------------------------------------------

const CONDITION_TAGS: ReadonlySet<string> = new Set([
  'ALL', 'ANY', 'NOT', 'LEVEL', 'REGION_UNLOCKED', 'POSITION_DISCOVERED', 'DISCOVERY', 'EQUIPMENT_OWNED',
  'ACHIEVEMENT', 'SPECIES_COUNT', 'RECORD', 'STAT', 'ELIGIBLE_ATTEMPTS', 'CURRENT_REGION', 'CURRENT_POSITION',
  'CURRENT_BAIT', 'CURRENT_ROD', 'DAY_PHASE', 'WEATHER', 'OUTCOME', 'FISH_SPECIES', 'FISH_COLOR', 'FISH_WEIGHT',
]);

type ConditionContext =
  | 'REGION_UNLOCK'
  | 'EQUIPMENT_USE'
  | 'SHOP'
  | 'TANK'
  | 'POPULATION'
  | 'ENVIRONMENT_EVENT'
  | 'REPLACEMENT_EVENT'
  | 'EXTRA_EVENT'
  | 'ENCOUNTER_EVENT'
  | 'PITY'
  | 'DISCOVERY'
  | 'ACHIEVEMENT';

const GROUP_A = ['ALL', 'ANY', 'NOT'] as const;
const GROUP_B = ['LEVEL', 'REGION_UNLOCKED', 'POSITION_DISCOVERED', 'DISCOVERY', 'EQUIPMENT_OWNED',
  'ACHIEVEMENT', 'SPECIES_COUNT', 'RECORD', 'STAT'] as const;
const GROUP_C = ['CURRENT_REGION', 'CURRENT_POSITION', 'CURRENT_BAIT', 'CURRENT_ROD', 'DAY_PHASE', 'WEATHER'] as const;
const GROUP_C_ENV = ['CURRENT_REGION', 'DAY_PHASE', 'WEATHER'] as const;
const GROUP_D = ['ELIGIBLE_ATTEMPTS'] as const;
const GROUP_E_FISH = ['FISH_SPECIES', 'FISH_COLOR', 'FISH_WEIGHT'] as const;
const GROUP_E_OUT = ['OUTCOME'] as const;
const GROUP_E = [...GROUP_E_FISH, ...GROUP_E_OUT] as const;

function allowedConditionTypes(context: ConditionContext, pityAllowsOutcome: boolean): ReadonlySet<string> {
  const sets: string[] = [...GROUP_A];
  const add = (...items: readonly string[]): void => {
    for (const item of items) sets.push(item);
  };
  switch (context) {
    case 'REGION_UNLOCK':
    case 'EQUIPMENT_USE':
    case 'SHOP':
    case 'TANK':
      add(...GROUP_B);
      break;
    case 'POPULATION':
      add(...GROUP_B, ...GROUP_C);
      break;
    case 'ENVIRONMENT_EVENT':
      add(...GROUP_C_ENV);
      break;
    case 'REPLACEMENT_EVENT':
      add(...GROUP_B, ...GROUP_C, ...GROUP_D);
      break;
    case 'EXTRA_EVENT':
      add(...GROUP_B, ...GROUP_C, ...GROUP_D, ...GROUP_E);
      break;
    case 'ENCOUNTER_EVENT':
      add(...GROUP_B, ...GROUP_C, ...GROUP_E_FISH);
      break;
    case 'PITY':
      add(...GROUP_B, ...GROUP_C, ...GROUP_D);
      if (pityAllowsOutcome) add(...GROUP_E);
      break;
    case 'DISCOVERY':
    case 'ACHIEVEMENT':
      add(...GROUP_B, ...GROUP_C, ...GROUP_E);
      break;
  }
  return new Set(sets);
}

function isConditionNode(value: unknown): value is Condition {
  return isPlainObject(value) && typeof value.type === 'string' && CONDITION_TAGS.has(value.type);
}

function conditionChildren(node: Condition): Array<{ child: unknown; key: string | number }> {
  if (node.type === 'ALL' || node.type === 'ANY') {
    return (node.children as unknown[]).map((child, index) => ({ child, key: index }));
  }
  if (node.type === 'NOT') return [{ child: (node as { child: unknown }).child, key: 'child' }];
  return [];
}

interface ConditionSets {
  dayPhaseIds: ReadonlySet<string>;
  weatherStateIds: ReadonlySet<string>;
  colorIds: ReadonlySet<string>;
}

function collectConditionSets(config: GameConfig): ConditionSets {
  const dayPhaseIds = new Set(config.world.dayPhases.map((phase) => phase.id));
  const weatherStateIds = new Set<string>();
  for (const profile of Object.values(config.weather)) {
    const states = new Set([...Object.keys(profile.initial), ...Object.keys(profile.transitions)]);
    for (const row of Object.values(profile.transitions)) for (const target of Object.keys(row)) states.add(target);
    for (const state of states) weatherStateIds.add(state);
  }
  const colorIds = new Set<string>();
  for (const species of Object.values(config.species)) for (const color of species.colors) colorIds.add(color.id);
  return { dayPhaseIds, weatherStateIds, colorIds };
}

function checkConditionRefs(node: Condition, path: string, config: GameConfig, sets: ConditionSets, issues: ConfigIssue[]): void {
  const withId = (dict: object, label: string): void => {
    const refId = (node as { id?: unknown }).id;
    if (typeof refId === 'string') requireRef(issues, dict, refId, pointer(path, 'id'), label);
  };
  switch (node.type) {
    case 'REGION_UNLOCKED':
    case 'CURRENT_REGION':
      withId(config.regions, 'region');
      break;
    case 'POSITION_DISCOVERED':
    case 'CURRENT_POSITION':
      withId(config.positions, 'position');
      break;
    case 'DISCOVERY':
      withId(config.discoveries, 'discovery');
      break;
    case 'EQUIPMENT_OWNED': {
      const refId = (node as { id?: unknown }).id;
      if (typeof refId === 'string' && !isEquipmentId(config, refId)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `equipment ${JSON.stringify(refId)} does not exist`));
      }
      break;
    }
    case 'ACHIEVEMENT':
      withId(config.achievements, 'achievement');
      break;
    case 'CURRENT_BAIT':
      withId(config.baits, 'bait');
      break;
    case 'CURRENT_ROD':
      withId(config.rods, 'rod');
      break;
    case 'DAY_PHASE': {
      const refId = (node as { id?: unknown }).id;
      if (typeof refId === 'string' && !sets.dayPhaseIds.has(refId)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `day phase ${JSON.stringify(refId)} does not exist`));
      }
      break;
    }
    case 'WEATHER': {
      const refId = (node as { id?: unknown }).id;
      if (typeof refId === 'string' && !sets.weatherStateIds.has(refId)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `weather state ${JSON.stringify(refId)} does not exist`));
      }
      break;
    }
    case 'SPECIES_COUNT': {
      const regionId = (node as { regionId?: unknown }).regionId;
      if (typeof regionId === 'string') requireRef(issues, config.regions, regionId, pointer(path, 'regionId'), 'region');
      break;
    }
    case 'RECORD': {
      const record = node as { speciesId: string; regionId?: string };
      requireRef(issues, config.species, record.speciesId, pointer(path, 'speciesId'), 'species');
      if (record.regionId !== undefined) requireRef(issues, config.regions, record.regionId, pointer(path, 'regionId'), 'region');
      break;
    }
    case 'ELIGIBLE_ATTEMPTS':
      requireRef(issues, config.pity, (node as { pityId: string }).pityId, pointer(path, 'pityId'), 'pity');
      break;
    case 'FISH_SPECIES':
      withId(config.species, 'species');
      break;
    case 'FISH_COLOR': {
      const refId = (node as { id?: unknown }).id;
      if (typeof refId === 'string' && !sets.colorIds.has(refId)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `color ${JSON.stringify(refId)} does not exist`));
      }
      break;
    }
    default:
      break;
  }
}

interface ConditionRoot {
  readonly root: Condition;
  readonly path: string;
  readonly context: ConditionContext;
  readonly pityId?: string;
}

function pityOutcomeAllowed(config: GameConfig, pityId: string): boolean {
  let referenced = false;
  for (const event of Object.values(config.events)) {
    if (event.category === 'ENCOUNTER' || event.category === 'ENVIRONMENT') continue;
    if (event.pityId !== pityId) continue;
    referenced = true;
    if (event.category === 'REPLACEMENT') return false;
  }
  return referenced;
}

function conditionRoots(config: GameConfig): ConditionRoot[] {
  const roots: ConditionRoot[] = [];
  for (const [key, rod] of Object.entries(config.rods)) roots.push({ root: rod.useCondition, path: `${P.rods(key)}/useCondition`, context: 'EQUIPMENT_USE' });
  for (const [key, line] of Object.entries(config.lines)) roots.push({ root: line.useCondition, path: `${P.lines(key)}/useCondition`, context: 'EQUIPMENT_USE' });
  for (const [key, bait] of Object.entries(config.baits)) roots.push({ root: bait.useCondition, path: `${P.baits(key)}/useCondition`, context: 'EQUIPMENT_USE' });
  for (const [key, region] of Object.entries(config.regions)) roots.push({ root: region.unlockCondition, path: `${P.regions(key)}/unlockCondition`, context: 'REGION_UNLOCK' });
  for (const [key, population] of Object.entries(config.populations)) roots.push({ root: population.eligibility, path: `${P.populations(key)}/eligibility`, context: 'POPULATION' });
  for (const [key, event] of Object.entries(config.events)) {
    const context: ConditionContext =
      event.category === 'ENVIRONMENT' ? 'ENVIRONMENT_EVENT'
        : event.category === 'REPLACEMENT' ? 'REPLACEMENT_EVENT'
          : event.category === 'ENCOUNTER' ? 'ENCOUNTER_EVENT' : 'EXTRA_EVENT';
    roots.push({ root: event.eligibility, path: `${P.events(key)}/eligibility`, context });
    if (event.category === 'ENVIRONMENT') {
      event.modifiers.forEach((modifier, index) => {
        if (modifier.channel === 'TEMP_POPULATION') {
          roots.push({
            root: modifier.population.eligibility,
            path: `${P.events(key)}/modifiers/${index}/population/eligibility`,
            context: 'POPULATION',
          });
        }
      });
    }
  }
  for (const [key, pity] of Object.entries(config.pity)) {
    roots.push({ root: pity.eligible, path: `${P.pity(key)}/eligible`, context: 'PITY', pityId: key });
  }
  for (const [key, discovery] of Object.entries(config.discoveries)) roots.push({ root: discovery.condition, path: `${P.discoveries(key)}/condition`, context: 'DISCOVERY' });
  for (const [key, achievement] of Object.entries(config.achievements)) roots.push({ root: achievement.condition, path: `${P.achievements(key)}/condition`, context: 'ACHIEVEMENT' });
  for (const [key, offer] of Object.entries(config.offers)) roots.push({ root: offer.condition, path: `${P.offers(key)}/condition`, context: 'SHOP' });
  for (const [key, tank] of Object.entries(config.tanks)) roots.push({ root: tank.condition, path: `${P.tanks(key)}/condition`, context: 'TANK' });
  return roots;
}

interface ConditionUsageFlags {
  usesCaptureContext: boolean;
  usesOutcome: boolean;
  usesCurrentContext: boolean;
}

function collectConditionUsage(node: Condition, flags: ConditionUsageFlags): void {
  if (node.type === 'OUTCOME') flags.usesOutcome = true;
  if (node.type === 'FISH_SPECIES' || node.type === 'FISH_COLOR' || node.type === 'FISH_WEIGHT') flags.usesCaptureContext = true;
  if (node.type.startsWith('CURRENT_') || node.type === 'DAY_PHASE' || node.type === 'WEATHER') flags.usesCurrentContext = true;
  for (const entry of conditionChildren(node)) if (isConditionNode(entry.child)) collectConditionUsage(entry.child, flags);
}

export interface ConditionContextRequirement {
  readonly path: string;
  readonly mount: 'DISCOVERY' | 'ACHIEVEMENT';
  readonly usesCaptureContext: boolean;
  readonly usesOutcome: boolean;
  readonly usesCurrentContext: boolean;
}

/** Metadata for the future runtime evaluator (doc 16 / task D1). */
export function collectConditionContextRequirements(config: GameConfig): ConditionContextRequirement[] {
  const out: ConditionContextRequirement[] = [];
  for (const [key, discovery] of Object.entries(config.discoveries)) {
    const flags: ConditionUsageFlags = { usesCaptureContext: false, usesOutcome: false, usesCurrentContext: false };
    collectConditionUsage(discovery.condition, flags);
    if (flags.usesCaptureContext || flags.usesOutcome || flags.usesCurrentContext) {
      out.push({ path: `${P.discoveries(key)}/condition`, mount: 'DISCOVERY', ...flags });
    }
  }
  for (const [key, achievement] of Object.entries(config.achievements)) {
    const flags: ConditionUsageFlags = { usesCaptureContext: false, usesOutcome: false, usesCurrentContext: false };
    collectConditionUsage(achievement.condition, flags);
    if (flags.usesCaptureContext || flags.usesOutcome || flags.usesCurrentContext) {
      out.push({ path: `${P.achievements(key)}/condition`, mount: 'ACHIEVEMENT', ...flags });
    }
  }
  return out;
}

function checkConditionTree(
  root: Condition,
  rootPath: string,
  context: ConditionContext,
  pityAllowsOutcome: boolean,
  config: GameConfig,
  sets: ConditionSets,
  issues: ConfigIssue[]
): void {
  const allowed = allowedConditionTypes(context, pityAllowsOutcome);
  let nodes = 0;
  let maxDepth = 0;
  const walk = (node: Condition, path: string, depth: number): void => {
    nodes += 1;
    maxDepth = Math.max(maxDepth, depth + 1);
    if (!allowed.has(node.type)) {
      issues.push(makeIssue(path, 'CFG05_CONDITION_SCOPE', `condition type ${node.type} is not allowed in ${context} scope`));
    }
    checkConditionRefs(node, path, config, sets, issues);
    for (const entry of conditionChildren(node)) {
      if (!isConditionNode(entry.child)) continue;
      const childPath = typeof entry.key === 'number' ? pointer(path, 'children', entry.key) : pointer(path, entry.key);
      walk(entry.child, childPath, depth + 1);
    }
  };
  walk(root, rootPath, 0);
  if (maxDepth > CONDITION_MAX_DEPTH) {
    issues.push(makeIssue(rootPath, 'CFG05_CONDITION_DEPTH', `condition depth ${maxDepth} exceeds ${CONDITION_MAX_DEPTH}`));
  }
  if (nodes > CONDITION_MAX_NODES) {
    issues.push(makeIssue(rootPath, 'CFG05_CONDITION_NODES', `condition node count ${nodes} exceeds ${CONDITION_MAX_NODES}`));
  }
}

// ---------------------------------------------------------------------------
// Cycles
// ---------------------------------------------------------------------------

function collectRegionEdges(config: GameConfig): Map<string, string[]> {
  const edges = new Map<string, string[]>();
  const collect = (node: Condition, out: string[]): void => {
    if (node.type === 'REGION_UNLOCKED') {
      const refId = (node as { id?: unknown }).id;
      if (typeof refId === 'string') out.push(refId);
    }
    for (const entry of conditionChildren(node)) if (isConditionNode(entry.child)) collect(entry.child, out);
  };
  for (const [key, region] of Object.entries(config.regions)) {
    const out: string[] = [];
    collect(region.unlockCondition, out);
    edges.set(key, out);
  }
  return edges;
}

function collectRewardEdges(config: GameConfig): Map<string, string[]> {
  const edges = new Map<string, string[]>();
  for (const [key, reward] of Object.entries(config.rewards)) {
    const out: string[] = [];
    for (const item of reward.items) {
      if (item.type === 'EQUIPMENT' && item.duplicateRewardId !== undefined) out.push(item.duplicateRewardId);
    }
    edges.set(key, out);
  }
  return edges;
}

function findCycle(edges: Map<string, string[]>): string[] | null {
  const state = new Map<string, number>();
  const stack: string[] = [];
  const visit = (node: string): string[] | null => {
    const mark = state.get(node) ?? 0;
    if (mark === 1) return [...stack.slice(stack.indexOf(node)), node];
    if (mark === 2) return null;
    state.set(node, 1);
    stack.push(node);
    for (const next of edges.get(node) ?? []) {
      if (!edges.has(next)) continue;
      const found = visit(next);
      if (found !== null) return found;
    }
    stack.pop();
    state.set(node, 2);
    return null;
  };
  for (const node of edges.keys()) {
    const found = visit(node);
    if (found !== null) return found;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Shared ecological helpers
// ---------------------------------------------------------------------------

function baitPreference(bait: BaitDef, species: SpeciesDef, regionId: string): number {
  const pref = bait.speciesPreference;
  const byRegion = pref.byRegionSpecies[regionId];
  if (byRegion !== undefined && hasOwn(byRegion, species.id)) return byRegion[species.id]!;
  if (hasOwn(pref.bySpecies, species.id)) return pref.bySpecies[species.id]!;
  if (hasOwn(pref.byDiet, species.diet)) return pref.byDiet[species.diet]!;
  return pref.default;
}

function gradePreference(bait: BaitDef, speciesId: string, grade: string): number {
  const specific = bait.weightPreference.bySpeciesGrade[speciesId];
  if (specific !== undefined && hasOwn(specific, grade)) {
    const value = specific[grade as keyof typeof specific];
    if (value !== undefined) return value;
  }
  return bait.weightPreference.defaultByGrade[grade as keyof typeof bait.weightPreference.defaultByGrade]!;
}

function physicsOk(species: SpeciesDef, weightG: number, rod: RodDef, line: LineDef): boolean {
  const combat = species.combat;
  const reference = combat.referenceG ?? species.referenceG;
  if (!(reference > 0) || !(weightG > 0) || !(rod.capacityN > 0) || !(line.capacityN > 0)) return false;
  const ratio = weightG / reference;
  const sustain = combat.sustainN * Math.pow(ratio, combat.sustainExponent);
  const burst = combat.burstExtraN * Math.pow(ratio, combat.burstExponent);
  const peak = sustain + burst * (1 - line.burstBuffer);
  const cap = Math.min(rod.capacityN, line.capacityN);
  return Number.isFinite(sustain) && Number.isFinite(peak) && sustain <= cap && peak <= cap;
}

/** Effective weight for a grade: band weight × population grade × bait grade preference. */
function effectiveGradeWeight(species: SpeciesDef, population: GameConfig['populations'][string], bait: BaitDef, grade: string, bandBase: number): number {
  if (!(bandBase > 0)) return 0;
  const popMultiplier = population.gradeMultipliers[grade as keyof typeof population.gradeMultipliers] ?? 1;
  const baitWeight = gradePreference(bait, species.id, grade);
  return bandBase * popMultiplier * baitWeight;
}

// ---------------------------------------------------------------------------
// CFG01: IDs, references, equipment pools
// ---------------------------------------------------------------------------

function checkCfg01(config: GameConfig, sets: ConditionSets, issues: ConfigIssue[]): void {
  const collections: Array<[string, Dict<{ id?: string }>]> = [
    ['rods', config.rods], ['lines', config.lines], ['baits', config.baits], ['regions', config.regions],
    ['positions', config.positions], ['populations', config.populations], ['species', config.species],
    ['weather', config.weather], ['environment', config.environment], ['events', config.events],
    ['pity', config.pity], ['discoveries', config.discoveries], ['achievements', config.achievements],
    ['rewards', config.rewards], ['offers', config.offers], ['warehouse', config.warehouse],
    ['slots', config.slots], ['tanks', config.tanks], ['cosmetics', config.cosmetics],
  ];
  for (const [name, dict] of collections) {
    for (const key of Object.keys(dict)) {
      const entry = dict[key] as { id?: unknown };
      if (entry.id !== key) {
        issues.push(makeIssue(pointer(base(name), key, 'id'), 'CFG01_ID_KEY_MISMATCH', `id must equal dictionary key ${JSON.stringify(key)}`));
      }
    }
  }

  // Permanent equipment IDs must not be ambiguous across pools.
  const poolSeen = new Map<string, string>();
  for (const [collection, dict] of [['rods', config.rods], ['lines', config.lines]] as const) {
    for (const key of Object.keys(dict)) {
      const previous = poolSeen.get(key);
      if (previous !== undefined) {
        issues.push(makeIssue(equipmentRefPath(collection, key), 'CFG01_EQUIPMENT_ID_AMBIGUOUS', `equipment id also defined in ${previous}`));
      } else {
        poolSeen.set(key, collection);
      }
    }
  }
  for (const key of Object.keys(config.baits)) {
    const bait = config.baits[key];
    if (bait.kind !== 'REUSABLE') continue;
    const previous = poolSeen.get(key);
    if (previous !== undefined) {
      issues.push(makeIssue(equipmentRefPath('baits', key), 'CFG01_EQUIPMENT_ID_AMBIGUOUS', `equipment id also defined in ${previous}`));
    } else {
      poolSeen.set(key, 'baits');
    }
  }

  const initial = config.initial;
  requireRef(issues, config.regions, initial.regionId, '/config/initial/regionId', 'region');
  requireRef(issues, config.positions, initial.positionId, '/config/initial/positionId', 'position');
  requireRef(issues, config.rods, initial.rodId, '/config/initial/rodId', 'rod');
  requireRef(issues, config.lines, initial.lineId, '/config/initial/lineId', 'line');
  requireRef(issues, config.baits, initial.freeBaitId, '/config/initial/freeBaitId', 'bait');
  requireRef(issues, config.warehouse, initial.warehouseTierId, '/config/initial/warehouseTierId', 'warehouse tier');
  requireRef(issues, config.slots, initial.slotTierId, '/config/initial/slotTierId', 'slot tier');

  for (const [key, rod] of Object.entries(config.rods)) {
    if (!rod.isSpecial && rod.statBonus.luck !== '0') {
      issues.push(makeIssue(pointer(P.rods(key), 'statBonus', 'luck'), 'CFG01_NORMAL_ROD_LUCK', 'normal rods must have zero luck'));
    }
  }

  for (const [key, position] of Object.entries(config.positions)) {
    requireRef(issues, config.regions, position.regionId, `${P.positions(key)}/regionId`, 'region');
    if (position.discoveryId !== undefined) requireRef(issues, config.discoveries, position.discoveryId, `${P.positions(key)}/discoveryId`, 'discovery');
  }

  for (const [key, population] of Object.entries(config.populations)) {
    requireRef(issues, config.positions, population.positionId, `${P.populations(key)}/positionId`, 'position');
    requireRef(issues, config.species, population.speciesId, `${P.populations(key)}/speciesId`, 'species');
    requireRef(issues, config.environment, population.environmentProfileId, `${P.populations(key)}/environmentProfileId`, 'environment profile');
    const species = config.species[population.speciesId];
    if (species !== undefined) {
      const colorIds = new Set(species.colors.map((color) => color.id));
      for (const colorId of Object.keys(population.colorMultipliers)) {
        if (!colorIds.has(colorId)) {
          issues.push(makeIssue(`${P.populations(key)}/colorMultipliers/${colorId}`, 'REF_MISSING', `color ${JSON.stringify(colorId)} not defined on species`));
        }
      }
    }
  }

  const mountedEnvironmentEvents = new Set<string>();
  for (const [key, region] of Object.entries(config.regions)) {
    requireRef(issues, config.weather, region.weatherProfileId, `${P.regions(key)}/weatherProfileId`, 'weather profile');
    for (let index = 0; index < region.eventIds.length; index += 1) {
      const eventId = region.eventIds[index]!;
      const event = config.events[eventId];
      if (event === undefined) {
        issues.push(makeIssue(`${P.regions(key)}/eventIds/${index}`, 'REF_MISSING', `event ${JSON.stringify(eventId)} does not exist`));
      } else if (event.category !== 'ENVIRONMENT' || event.regionId !== key) {
        issues.push(makeIssue(`${P.regions(key)}/eventIds/${index}`, 'CFG01_EVENT_SCOPE', 'region event must be an ENVIRONMENT event for this region'));
      } else {
        mountedEnvironmentEvents.add(eventId);
      }
    }
  }

  for (const [key, species] of Object.entries(config.species)) {
    for (let index = 0; index < species.publicRegionIds.length; index += 1) {
      requireRef(issues, config.regions, species.publicRegionIds[index]!, `${P.species(key)}/publicRegionIds/${index}`, 'region');
    }
    const colorIds = new Set<string>();
    for (const color of species.colors) {
      if (colorIds.has(color.id)) issues.push(makeIssue(`${P.species(key)}/colors`, 'CFG01_DUPLICATE_ID', `duplicate color id ${JSON.stringify(color.id)}`));
      colorIds.add(color.id);
    }
  }

  for (const [key, profile] of Object.entries(config.weather)) {
    const states = new Set([...Object.keys(profile.initial), ...Object.keys(profile.transitions)]);
    for (const row of Object.values(profile.transitions)) for (const target of Object.keys(row)) states.add(target);
    const checkStateKey = (state: string, path: string): void => {
      if (!states.has(state)) issues.push(makeIssue(path, 'REF_MISSING', `weather state ${JSON.stringify(state)} is not declared`));
    };
    for (const state of Object.keys(profile.initial)) checkStateKey(state, `${P.weather(key)}/initial/${state}`);
    for (const [from, row] of Object.entries(profile.transitions)) {
      checkStateKey(from, `${P.weather(key)}/transitions/${from}`);
      for (const to of Object.keys(row)) checkStateKey(to, `${P.weather(key)}/transitions/${from}/${to}`);
    }
    for (const state of Object.keys(profile.durationGameMs)) checkStateKey(state, `${P.weather(key)}/durationGameMs/${state}`);
  }

  for (const [key, profile] of Object.entries(config.environment)) {
    for (const phase of Object.keys(profile.byDay)) {
      if (!sets.dayPhaseIds.has(phase)) issues.push(makeIssue(`${P.environment(key)}/byDay/${phase}`, 'REF_MISSING', `day phase ${JSON.stringify(phase)} does not exist`));
    }
    for (const weatherId of Object.keys(profile.byWeather)) {
      if (!sets.weatherStateIds.has(weatherId)) issues.push(makeIssue(`${P.environment(key)}/byWeather/${weatherId}`, 'REF_MISSING', `weather state ${JSON.stringify(weatherId)} does not exist`));
    }
  }

  const regularSpeciesAtPosition = new Map<string, Set<string>>();
  for (const population of Object.values(config.populations)) {
    const set = regularSpeciesAtPosition.get(population.positionId) ?? new Set<string>();
    set.add(population.speciesId);
    regularSpeciesAtPosition.set(population.positionId, set);
  }
  const tempSpeciesAtPosition = new Map<string, Set<string>>();
  const populationIds = new Set(Object.keys(config.populations));

  for (const [key, event] of Object.entries(config.events)) {
    const eventPath = P.events(key);
    if (event.category === 'ENVIRONMENT') {
      requireRef(issues, config.regions, event.regionId, `${eventPath}/regionId`, 'region');
      if (hasOwn(config.regions, event.regionId) && !mountedEnvironmentEvents.has(key)) {
        issues.push(makeIssue(`${eventPath}/regionId`, 'CFG01_EVENT_SCOPE', 'environment event must be listed in its region eventIds'));
      }
      event.modifiers.forEach((modifier, index) => {
        const modifierPath = `${eventPath}/modifiers/${index}`;
        requireRef(issues, config.regions, modifier.regionId, pointer(modifierPath, 'regionId'), 'region');
        if (modifier.regionId !== event.regionId) {
          issues.push(makeIssue(pointer(modifierPath, 'regionId'), 'CFG01_EVENT_SCOPE', 'modifier region must match the event region'));
        }
        if (modifier.channel !== 'TEMP_POPULATION') {
          if (modifier.positionId !== undefined) {
            const path = pointer(modifierPath, 'positionId');
            requireRef(issues, config.positions, modifier.positionId, path, 'position');
            const position = config.positions[modifier.positionId];
            if (position !== undefined && position.regionId !== modifier.regionId) {
              issues.push(makeIssue(path, 'CFG01_EVENT_SCOPE', 'modifier position must belong to the modifier region'));
            }
          }
          if (modifier.speciesId !== undefined) {
            requireRef(issues, config.species, modifier.speciesId, pointer(modifierPath, 'speciesId'), 'species');
          }
          return;
        }
        const population = modifier.population;
        const populationPath = `${modifierPath}/population`;
        requireRef(issues, config.positions, population.positionId, `${populationPath}/positionId`, 'position');
        const position = config.positions[population.positionId];
        if (position !== undefined && position.regionId !== modifier.regionId) {
          issues.push(makeIssue(pointer(populationPath, 'positionId'), 'CFG01_EVENT_SCOPE', 'temporary population position must belong to the modifier region'));
        }
        requireRef(issues, config.species, population.speciesId, `${populationPath}/speciesId`, 'species');
        requireRef(issues, config.environment, population.environmentProfileId, `${populationPath}/environmentProfileId`, 'environment profile');
        if (populationIds.has(population.id)) {
          issues.push(makeIssue(pointer(populationPath, 'id'), 'CFG01_DUPLICATE_ID', `duplicate population id ${JSON.stringify(population.id)}`));
        } else {
          populationIds.add(population.id);
        }
        if (regularSpeciesAtPosition.get(population.positionId)?.has(population.speciesId)) {
          issues.push(makeIssue(pointer(populationPath, 'speciesId'), 'CFG01_TEMP_OVERLAP', 'temporary population duplicates a regular population species at the same position'));
        }
        const tempSpecies = tempSpeciesAtPosition.get(population.positionId) ?? new Set<string>();
        if (tempSpecies.has(population.speciesId)) {
          issues.push(makeIssue(pointer(populationPath, 'speciesId'), 'CFG01_TEMP_OVERLAP', 'temporary populations must not duplicate a species at the same position'));
        }
        tempSpecies.add(population.speciesId);
        tempSpeciesAtPosition.set(population.positionId, tempSpecies);
        if (population.baseWeight < 0) issues.push(makeIssue(`${populationPath}/baseWeight`, 'CFG03_NEGATIVE_WEIGHT', 'population weight must be non-negative'));
        if (population.activityMultiplier < 0) issues.push(makeIssue(`${populationPath}/activityMultiplier`, 'CFG03_NEGATIVE_WEIGHT', 'activity multiplier must be non-negative'));
        for (const [grade, value] of Object.entries(population.gradeMultipliers)) {
          if (value !== undefined && value < 0) issues.push(makeIssue(`${populationPath}/gradeMultipliers/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'grade multiplier must be non-negative'));
        }
        for (const [colorId, value] of Object.entries(population.colorMultipliers)) {
          if (value < 0) issues.push(makeIssue(`${populationPath}/colorMultipliers/${colorId}`, 'CFG03_NEGATIVE_WEIGHT', 'color multiplier must be non-negative'));
        }
        const species = config.species[population.speciesId];
        const region = position === undefined ? undefined : config.regions[position.regionId];
        if (species !== undefined && region !== undefined && species.waterType !== region.waterType) {
          issues.push(makeIssue(`${populationPath}/speciesId`, 'CFG02_WATER_MISMATCH', 'species water type must match the region water type'));
        }
      });
    } else if (event.category !== 'ENCOUNTER') {
      requireRef(issues, config.rewards, event.rewardId, `${eventPath}/rewardId`, 'reward');
      if (event.pityId !== undefined) requireRef(issues, config.pity, event.pityId, `${eventPath}/pityId`, 'pity');
    }
  }

  for (const [key, pity] of Object.entries(config.pity)) {
    if (pity.targetDiscoveryId !== undefined) requireRef(issues, config.discoveries, pity.targetDiscoveryId, `${P.pity(key)}/targetDiscoveryId`, 'discovery');
    if (pity.targetEquipmentId !== undefined) requireRef(issues, config.rods, pity.targetEquipmentId, `${P.pity(key)}/targetEquipmentId`, 'rod');
  }

  for (const [key, discovery] of Object.entries(config.discoveries)) {
    discovery.unlockRegionIds.forEach((refId, index) => requireRef(issues, config.regions, refId, `${P.discoveries(key)}/unlockRegionIds/${index}`, 'region'));
    discovery.unlockPositionIds.forEach((refId, index) => requireRef(issues, config.positions, refId, `${P.discoveries(key)}/unlockPositionIds/${index}`, 'position'));
  }

  for (const [key, achievement] of Object.entries(config.achievements)) {
    requireRef(issues, config.rewards, achievement.rewardId, `${P.achievements(key)}/rewardId`, 'reward');
  }

  for (const [key, reward] of Object.entries(config.rewards)) {
    reward.items.forEach((item, index) => {
      const itemPath = `${P.rewards(key)}/items/${index}`;
      switch (item.type) {
        case 'EQUIPMENT':
          if (!isEquipmentId(config, item.equipmentId)) {
            issues.push(makeIssue(`${itemPath}/equipmentId`, 'REF_MISSING', `equipment ${JSON.stringify(item.equipmentId)} does not exist`));
          }
          if (item.duplicateRewardId !== undefined) requireRef(issues, config.rewards, item.duplicateRewardId, `${itemPath}/duplicateRewardId`, 'reward');
          break;
        case 'DISCOVERY':
          requireRef(issues, config.discoveries, item.discoveryId, `${itemPath}/discoveryId`, 'discovery');
          break;
        case 'COSMETIC':
          requireRef(issues, config.cosmetics, item.cosmeticId, `${itemPath}/cosmeticId`, 'cosmetic');
          break;
        case 'BAIT':
          requireRef(issues, config.baits, item.baitId, `${itemPath}/baitId`, 'bait');
          break;
        default:
          break;
      }
    });
  }

  for (const [key, offer] of Object.entries(config.offers)) {
    const offerPath = P.offers(key);
    if (offer.scopeRegionId !== undefined) requireRef(issues, config.regions, offer.scopeRegionId, `${offerPath}/scopeRegionId`, 'region');
    if (offer.item.kind === 'ROD') {
      requireRef(issues, config.rods, offer.item.id, `${offerPath}/item/id`, 'rod');
      const rod = config.rods[offer.item.id];
      if (rod !== undefined && rod.isSpecial && offer.enabled) {
        issues.push(makeIssue(`${offerPath}/item/id`, 'CFG01_SPECIAL_ROD_OFFER', 'special rods cannot be sold in normal offers'));
      }
    } else if (offer.item.kind === 'LINE') {
      requireRef(issues, config.lines, offer.item.id, `${offerPath}/item/id`, 'line');
    } else {
      requireRef(issues, config.baits, offer.item.id, `${offerPath}/item/id`, 'bait');
    }
  }

  for (const [key, tier] of Object.entries(config.warehouse)) {
    if (tier.previousId !== undefined) requireRef(issues, config.warehouse, tier.previousId, `${P.warehouse(key)}/previousId`, 'warehouse tier');
  }
  for (const [key, tier] of Object.entries(config.slots)) {
    if (tier.previousId !== undefined) requireRef(issues, config.slots, tier.previousId, `${P.slots(key)}/previousId`, 'slot tier');
  }
  for (const [key, tank] of Object.entries(config.tanks)) {
    tank.upgradeFromIds.forEach((refId, index) => requireRef(issues, config.tanks, refId, `${P.tanks(key)}/upgradeFromIds/${index}`, 'tank type'));
  }
}

// ---------------------------------------------------------------------------
// CFG02: initial ecology, geometry and catchability
// ---------------------------------------------------------------------------

type Tri = boolean | 'unknown';

function evalConditionWith(node: Condition, atom: (node: Condition) => Tri): Tri {
  const andOf = (values: Tri[]): Tri => values.some((value) => value === false) ? false : values.some((value) => value === 'unknown') ? 'unknown' : true;
  const orOf = (values: Tri[]): Tri => values.some((value) => value === true) ? true : values.some((value) => value === 'unknown') ? 'unknown' : false;
  switch (node.type) {
    case 'ALL':
      return andOf(node.children.map((child) => evalConditionWith(child, atom)));
    case 'ANY':
      return orOf(node.children.map((child) => evalConditionWith(child, atom)));
    case 'NOT': {
      const inner = evalConditionWith(node.child, atom);
      return inner === 'unknown' ? 'unknown' : !inner;
    }
    default:
      return atom(node);
  }
}

function evalInitialAtom(node: Condition, config: GameConfig): Tri {
  switch (node.type) {
    case 'LEVEL':
      return natCmp((node as { min: string }).min, '1') <= 0;
    case 'REGION_UNLOCKED':
      return (node as { id?: string }).id === config.initial.regionId;
    case 'POSITION_DISCOVERED':
      // A new save has no discovery log. The initial selection is not a
      // discovery; it only bypasses the hidden-position admission check because
      // the initial position is required to be non-hidden.
      return false;
    case 'DISCOVERY':
    case 'ACHIEVEMENT':
    case 'RECORD':
      return false;
    case 'ELIGIBLE_ATTEMPTS':
      // No pity progress exists at start; only a zero lower bound is already met.
      return natCmp((node as { min: string }).min, '0') <= 0;
    case 'EQUIPMENT_OWNED': {
      const refId = (node as { id?: string }).id;
      return refId === config.initial.rodId || refId === config.initial.lineId || refId === config.initial.freeBaitId;
    }
    case 'SPECIES_COUNT':
      return (node as { min: number }).min <= 0;
    case 'STAT': {
      const stat = node as { cmp: string; value: string };
      const left = 0n;
      const right = natToBigInt(stat.value);
      return stat.cmp === 'EQ' ? left === right : stat.cmp === 'GTE' ? left >= right : left <= right;
    }
    case 'CURRENT_REGION':
      return (node as { id?: string }).id === config.initial.regionId;
    case 'CURRENT_POSITION':
      return (node as { id?: string }).id === config.initial.positionId;
    case 'CURRENT_BAIT':
      return (node as { id?: string }).id === config.initial.freeBaitId;
    case 'CURRENT_ROD':
      return (node as { id?: string }).id === config.initial.rodId;
    default:
      // Day phase, weather, fish facts and outcome are legal but dynamic; they
      // cannot be proven false from the static start state.
      return 'unknown';
  }
}

function evalInitialCondition(node: Condition, config: GameConfig): Tri {
  return evalConditionWith(node, (child) => evalInitialAtom(child, config));
}

/**
 * Conservative static satisfiability for non-initial positions. Facts that hold
 * for every initialized player (level >= 1, initial region/equipment owned,
 * nonnegative counters) are folded; all state-dependent or enlarging leaves stay
 * unknown so recoverable weather/day/equipment states are never treated as empty.
 */
function evalPotentialAtom(node: Condition, config: GameConfig): Tri {
  switch (node.type) {
    case 'LEVEL':
      return natCmp((node as { min: string }).min, '1') <= 0 ? true : 'unknown';
    case 'REGION_UNLOCKED':
      return (node as { id?: string }).id === config.initial.regionId ? true : 'unknown';
    case 'EQUIPMENT_OWNED': {
      const refId = (node as { id?: string }).id;
      return refId === config.initial.rodId || refId === config.initial.lineId || refId === config.initial.freeBaitId
        ? true
        : 'unknown';
    }
    case 'SPECIES_COUNT':
      return (node as { min: number }).min <= 0 ? true : 'unknown';
    case 'STAT': {
      const stat = node as { cmp: string; value: string };
      // Counters never decrease below zero, so GTE 0 holds in every reachable
      // state. A finite upper bound (LTE v) or equality is only true at the
      // start and can become false once the counter grows past v; without a
      // proven global cap such atoms stay unknown so their negations remain
      // satisfiable.
      return stat.cmp === 'GTE' && stat.value === '0' ? true : 'unknown';
    }
    case 'ELIGIBLE_ATTEMPTS':
      return natCmp((node as { min: string }).min, '0') <= 0 ? true : 'unknown';
    default:
      return 'unknown';
  }
}

function evalPotentialCondition(node: Condition, config: GameConfig): Tri {
  return evalConditionWith(node, (child) => evalPotentialAtom(child, config));
}

function isPermanentlyUnsatisfiable(config: GameConfig, condition: Condition): boolean {
  return evalPotentialCondition(condition, config) === false;
}

function checkCfg02(config: GameConfig, issues: ConfigIssue[]): void {
  const initial = config.initial;
  const freeBaits = Object.entries(config.baits).filter(([, bait]) => bait.kind === 'FREE');
  if (freeBaits.length !== 1) {
    issues.push(makeIssue('/config/baits', 'CFG02_FREE_BAIT_COUNT', `expected exactly one FREE bait, got ${freeBaits.length}`));
  }
  const free = config.baits[initial.freeBaitId];
  if (free !== undefined) {
    if (free.kind !== 'FREE') issues.push(makeIssue('/config/initial/freeBaitId', 'CFG02_FREE_BAIT_KIND', 'initial free bait must be kind FREE'));
    if (free.referenceGold !== '0') issues.push(makeIssue(pointer(P.baits(free.id), 'referenceGold'), 'CFG02_FREE_BAIT_PRICE', 'FREE bait referenceGold must be 0'));
    if (!(free.attraction > 0)) issues.push(makeIssue(pointer(P.baits(free.id), 'attraction'), 'CFG02_FREE_BAIT_ATTRACTION', 'FREE bait attraction must be positive'));
  }

  const initialRegion = config.regions[initial.regionId];
  if (initialRegion !== undefined) {
    if (initialRegion.hidden) issues.push(makeIssue('/config/initial/regionId', 'CFG02_INITIAL_UNREACHABLE', 'initial region must not be hidden'));
    if (initialRegion.unlockCostGold !== '0') issues.push(makeIssue('/config/initial/regionId', 'CFG02_INITIAL_COST', 'initial region must be free'));
    if (evalInitialCondition(initialRegion.unlockCondition, config) !== true) {
      issues.push(makeIssue(`${P.regions(initial.regionId)}/unlockCondition`, 'CFG02_INITIAL_CONDITION', 'initial region unlock condition must hold for a new player'));
    }
  }
  const initialPosition = config.positions[initial.positionId];
  if (initialPosition !== undefined) {
    if (initialPosition.regionId !== initial.regionId) {
      issues.push(makeIssue('/config/initial/positionId', 'CFG02_INITIAL_REGION', 'initial position must belong to the initial region'));
    }
    if (initialPosition.hidden) issues.push(makeIssue('/config/initial/positionId', 'CFG02_INITIAL_UNREACHABLE', 'initial position must not be hidden'));
    if (!initialPosition.enabled) issues.push(makeIssue('/config/initial/positionId', 'CFG02_INITIAL_DISABLED', 'initial position must be enabled'));
  }
  const initialRod = config.rods[initial.rodId];
  const initialLine = config.lines[initial.lineId];
  if (initialRod !== undefined && evalInitialCondition(initialRod.useCondition, config) !== true) {
    issues.push(makeIssue(`${P.rods(initial.rodId)}/useCondition`, 'CFG02_INITIAL_CONDITION', 'initial rod use condition must hold for a new player'));
  }
  if (initialLine !== undefined && evalInitialCondition(initialLine.useCondition, config) !== true) {
    issues.push(makeIssue(`${P.lines(initial.lineId)}/useCondition`, 'CFG02_INITIAL_CONDITION', 'initial line use condition must hold for a new player'));
  }
  if (free !== undefined && evalInitialCondition(free.useCondition, config) !== true) {
    issues.push(makeIssue(`${P.baits(initial.freeBaitId)}/useCondition`, 'CFG02_INITIAL_CONDITION', 'initial bait use condition must hold for a new player'));
  }

  const reserve = config.admission.lineReserve;
  if (!(reserve >= 0) || !(reserve < 1)) {
    issues.push(makeIssue('/config/admission/lineReserve', 'CFG02_LINE_RESERVE', 'line reserve must be >= 0 and < 1'));
  }
  if (initialRod !== undefined && initialPosition !== undefined) {
    if (initialPosition.distanceM > initialRod.maxCastM) {
      issues.push(makeIssue('/config/initial/rodId', 'CFG02_ROD_DISTANCE', 'initial rod maxCastM is shorter than the initial position distance'));
    }
    if (initialPosition.depthM > initialRod.maxDepthM) {
      issues.push(makeIssue('/config/initial/rodId', 'CFG02_ROD_DEPTH', 'initial rod maxDepthM is shallower than the initial position depth'));
    }
  }
  if (initialLine !== undefined && initialPosition !== undefined && reserve >= 0 && reserve < 1) {
    const required = Math.hypot(initialPosition.distanceM, initialPosition.depthM);
    const effective = initialLine.lengthM * (1 - reserve);
    if (!(required <= effective)) {
      issues.push(makeIssue('/config/initial/lineId', 'CFG02_LINE_LENGTH', `required line ${required} exceeds effective line ${effective}`));
    }
  }

  let catchable = false;
  if (initialPosition !== undefined && initialRegion !== undefined && initialRod !== undefined && initialLine !== undefined && free !== undefined) {
    for (const population of Object.values(config.populations)) {
      if (population.positionId !== initial.positionId) continue;
      if (evalInitialCondition(population.eligibility, config) === false) continue;
      const species = config.species[population.speciesId];
      if (species === undefined || species.visibility !== 'NORMAL') continue;
      if (!(population.baseWeight > 0) || !(population.activityMultiplier > 0)) continue;
      if (!(species.baseActivity > 0)) continue;
      if (baitPreference(free, species, initialRegion.id) <= 0) continue;
      const normal = species.colors.find((color) => color.id === 'normal');
      if (normal === undefined || !(normal.baseWeight > 0)) continue;
      if ((population.colorMultipliers['normal'] ?? 1) <= 0) continue;
      for (const band of species.bands) {
        if (effectiveGradeWeight(species, population, free, band.grade, band.baseWeight) <= 0) continue;
        if (band.minG > band.maxG) continue;
        if (physicsOk(species, band.minG, initialRod, initialLine)) {
          catchable = true;
          break;
        }
      }
      if (catchable) break;
    }
  }
  if (!catchable) {
    issues.push(makeIssue('/config/initial/positionId', 'CFG02_NO_CATCHABLE_FISH', 'initial position needs a physically catchable normal fish with the free bait'));
  }

  for (const [key, position] of Object.entries(config.positions)) {
    if (!position.enabled) continue;
    const hasActivePopulation = Object.values(config.populations).some(
      (population) =>
        population.positionId === key &&
        population.baseWeight > 0 &&
        population.activityMultiplier > 0 &&
        !isPermanentlyUnsatisfiable(config, population.eligibility)
    );
    if (!hasActivePopulation) {
      issues.push(makeIssue(P.positions(key), 'CFG02_EMPTY_POOL', 'enabled position has no positive-weight active population (permanent empty pool)'));
    }
  }

  for (const [key, population] of Object.entries(config.populations)) {
    const position = config.positions[population.positionId];
    const species = config.species[population.speciesId];
    if (position === undefined || species === undefined) continue;
    const region = config.regions[position.regionId];
    if (region !== undefined && species.waterType !== region.waterType) {
      issues.push(makeIssue(`${P.populations(key)}/speciesId`, 'CFG02_WATER_MISMATCH', 'species water type must match the region water type'));
    }
  }
}

// ---------------------------------------------------------------------------
// CFG03: bands, colors, weights, resolution
// ---------------------------------------------------------------------------

interface BoundsRule {
  readonly minNonNegative?: boolean;
  readonly maxPositive?: boolean;
  /** Diagnostic family: probability bounds are CFG03, timing bounds stay CFG04. */
  readonly code?: string;
}

function checkBounds(
  bounds: { min: number; max: number },
  path: string,
  issues: ConfigIssue[],
  rule: BoundsRule = {}
): void {
  const code = rule.code ?? 'CFG03_BOUNDS';
  if (!(bounds.min <= bounds.max)) issues.push(makeIssue(path, code, 'bounds min must not exceed max'));
  if (rule.minNonNegative === true && !(bounds.min >= 0)) {
    issues.push(makeIssue(path, code, 'bounds min must be non-negative'));
  }
  if (rule.maxPositive === true && !(bounds.max > 0)) {
    issues.push(makeIssue(path, code, 'bounds max must be positive'));
  }
}

function checkNormalColorWeight(value: number, path: string, issues: ConfigIssue[]): void {
  if (!Number.isFinite(value) || value <= 0) {
    issues.push(makeIssue(path, 'CFG03_NORMAL_COLOR_WEIGHT', 'normal color modifier must be finite and positive'));
  }
}

function checkCfg03(config: GameConfig, issues: ConfigIssue[]): void {
  const probability = config.probability;
  if (!(probability.stealthMaxLoss < 1)) {
    issues.push(makeIssue('/config/probability/stealthMaxLoss', 'CFG03_STEALTH_MAX_LOSS', 'stealthMaxLoss must be < 1'));
  }
  checkBounds(probability.activityBounds, '/config/probability/activityBounds', issues, {
    minNonNegative: true,
    maxPositive: true,
  });
  checkBounds(probability.speciesBounds, '/config/probability/speciesBounds', issues, { minNonNegative: true, maxPositive: true });
  checkBounds(probability.gradeBounds, '/config/probability/gradeBounds', issues, { minNonNegative: true, maxPositive: true });
  checkBounds(probability.colorBounds, '/config/probability/colorBounds', issues, { minNonNegative: true, maxPositive: true });

  for (const [key, species] of Object.entries(config.species)) {
    const speciesPath = P.species(key);
    if (species.baseActivity < 0) issues.push(makeIssue(`${speciesPath}/baseActivity`, 'CFG03_NEGATIVE_WEIGHT', 'base activity must be non-negative'));
    const bands = species.bands;
    if (bands.length !== GRADES.length) {
      issues.push(makeIssue(`${speciesPath}/bands`, 'CFG03_BAND_COUNT', `expected ${GRADES.length} weight bands, got ${bands.length}`));
    } else {
      bands.forEach((band, index) => {
        if (band.grade !== GRADES[index]) issues.push(makeIssue(`${speciesPath}/bands/${index}/grade`, 'CFG03_BAND_ORDER', `expected grade ${GRADES[index]}`));
      });
      if (bands[0]!.minG !== species.minWeightG) issues.push(makeIssue(`${speciesPath}/bands/0/minG`, 'CFG03_BAND_RANGE', 'first band must start at species.minWeightG'));
      for (let index = 1; index < bands.length; index += 1) {
        if (bands[index]!.minG !== bands[index - 1]!.maxG + 1) issues.push(makeIssue(`${speciesPath}/bands/${index}/minG`, 'CFG03_BAND_GAP', 'weight bands must be contiguous'));
      }
      if (bands[bands.length - 1]!.maxG !== species.maxWeightG) {
        issues.push(makeIssue(`${speciesPath}/bands/${bands.length - 1}/maxG`, 'CFG03_BAND_RANGE', 'last band must end at species.maxWeightG'));
      }
    }
    let totalWeight = 0;
    bands.forEach((band, index) => {
      const bandPath = `${speciesPath}/bands/${index}`;
      if (band.minG > band.maxG) issues.push(makeIssue(bandPath, 'CFG03_BAND_RANGE', 'band minG must not exceed maxG'));
      if (!(band.shapeAlpha > 0)) issues.push(makeIssue(`${bandPath}/shapeAlpha`, 'CFG03_SHAPE_ALPHA', 'shapeAlpha must be positive'));
      if (band.baseWeight < 0) issues.push(makeIssue(`${bandPath}/baseWeight`, 'CFG03_NEGATIVE_WEIGHT', 'band weight must be non-negative'));
      totalWeight += band.baseWeight;
      // B-D01: the theoretical span is decided by the certified classifier,
      // never by the runtime Math.pow values. UNRESOLVED is fail-closed.
      const certificate = certifySpan(band.minG, band.maxG, band.shapeAlpha);
      const rejection = spanRejectionReason(certificate);
      if (rejection !== null) {
        issues.push(makeIssue(
          `${bandPath}/shapeAlpha`,
          'CFG03_RESOLUTION',
          `discrete inverse-CDF span is not certified at/above 2^-53 (${rejection}); integer grams are not safely reachable`
        ));
      }
    });
    if (!(totalWeight > 0)) issues.push(makeIssue(`${speciesPath}/bands`, 'CFG03_ZERO_WEIGHT', 'weight bands must have positive total weight'));

    if (!(species.referenceG > 0)) issues.push(makeIssue(`${speciesPath}/referenceG`, 'CFG03_REFERENCE_WEIGHT', 'referenceG must be positive'));
    if (species.combat.referenceG !== undefined && !(species.combat.referenceG > 0)) {
      issues.push(makeIssue(`${speciesPath}/combat/referenceG`, 'CFG03_REFERENCE_WEIGHT', 'combat referenceG must be positive'));
    }
    if (species.price.referenceG !== undefined && !(species.price.referenceG > 0)) {
      issues.push(makeIssue(`${speciesPath}/price/referenceG`, 'CFG03_REFERENCE_WEIGHT', 'price referenceG must be positive'));
    }

    const normal = species.colors.filter((color) => color.id === 'normal');
    if (normal.length !== 1) {
      issues.push(makeIssue(`${speciesPath}/colors`, 'CFG03_NORMAL_COLOR', 'exactly one normal color is required'));
    } else {
      const color = normal[0]!;
      if (!(color.baseWeight > 0)) issues.push(makeIssue(`${speciesPath}/colors`, 'CFG03_NORMAL_COLOR_WEIGHT', 'normal color must have positive weight'));
      if (color.priceMultiplier !== 1) issues.push(makeIssue(`${speciesPath}/colors`, 'CFG03_NORMAL_COLOR_PRICE', 'normal color priceMultiplier must be 1'));
      if (color.xpBonusRate !== 0) issues.push(makeIssue(`${speciesPath}/colors`, 'CFG03_NORMAL_COLOR_XP', 'normal color xpBonusRate must be 0'));
    }
    species.colors.forEach((color, index) => {
      if (color.baseWeight < 0) issues.push(makeIssue(`${speciesPath}/colors/${index}/baseWeight`, 'CFG03_NEGATIVE_WEIGHT', 'color weight must be non-negative'));
      if (color.priceMultiplier < 0) issues.push(makeIssue(`${speciesPath}/colors/${index}/priceMultiplier`, 'CFG03_NEGATIVE_WEIGHT', 'price multiplier must be non-negative'));
    });
  }

  for (const [key, population] of Object.entries(config.populations)) {
    const populationPath = P.populations(key);
    if (population.baseWeight < 0) issues.push(makeIssue(`${populationPath}/baseWeight`, 'CFG03_NEGATIVE_WEIGHT', 'population weight must be non-negative'));
    if (population.activityMultiplier < 0) issues.push(makeIssue(`${populationPath}/activityMultiplier`, 'CFG03_NEGATIVE_WEIGHT', 'activity multiplier must be non-negative'));
    for (const [grade, value] of Object.entries(population.gradeMultipliers)) {
      if (value !== undefined && value < 0) issues.push(makeIssue(`${populationPath}/gradeMultipliers/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'grade multiplier must be non-negative'));
    }
    for (const [colorId, value] of Object.entries(population.colorMultipliers)) {
      if (value < 0) issues.push(makeIssue(`${populationPath}/colorMultipliers/${colorId}`, 'CFG03_NEGATIVE_WEIGHT', 'color multiplier must be non-negative'));
      if (colorId === 'normal') checkNormalColorWeight(value, pointer(populationPath, 'colorMultipliers', colorId), issues);
    }
  }

  for (const [key, event] of Object.entries(config.events)) {
    if (event.category !== 'ENVIRONMENT') continue;
    event.modifiers.forEach((modifier, index) => {
      const path = pointer(P.events(key), 'modifiers', index);
      if (modifier.channel === 'TEMP_POPULATION' && hasOwn(modifier.population.colorMultipliers, 'normal')) {
        checkNormalColorWeight(modifier.population.colorMultipliers.normal,
          pointer(path, 'population', 'colorMultipliers', 'normal'), issues);
      } else if (modifier.channel === 'COLOR_WEIGHT' && modifier.colorId === 'normal') {
        checkNormalColorWeight(modifier.factor, pointer(path, 'factor'), issues);
      }
    });
  }

  for (const [key, bait] of Object.entries(config.baits)) {
    const baitPath = P.baits(key);
    const pref = bait.speciesPreference;
    if (pref.default < 0) issues.push(makeIssue(`${baitPath}/speciesPreference/default`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    for (const [group, value] of Object.entries(pref.byDiet)) if (value < 0) issues.push(makeIssue(`${baitPath}/speciesPreference/byDiet/${group}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    for (const [group, value] of Object.entries(pref.bySpecies)) if (value < 0) issues.push(makeIssue(`${baitPath}/speciesPreference/bySpecies/${group}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    for (const [regionId, row] of Object.entries(pref.byRegionSpecies)) {
      for (const [speciesId, value] of Object.entries(row)) {
        if (value < 0) issues.push(makeIssue(`${baitPath}/speciesPreference/byRegionSpecies/${regionId}/${speciesId}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
      }
    }
    for (const [grade, value] of Object.entries(bait.weightPreference.defaultByGrade)) {
      if (value < 0) issues.push(makeIssue(`${baitPath}/weightPreference/defaultByGrade/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    }
    for (const [speciesId, row] of Object.entries(bait.weightPreference.bySpeciesGrade)) {
      for (const [grade, value] of Object.entries(row)) {
        if (value !== undefined && value < 0) issues.push(makeIssue(`${baitPath}/weightPreference/bySpeciesGrade/${speciesId}/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
      }
    }
  }

  for (const [key, profile] of Object.entries(config.environment)) {
    const profilePath = P.environment(key);
    const checkFactors = (factors: { activity: number; speciesWeight: number; grade: Record<string, number | undefined>; color: Record<string, number> }, path: string): void => {
      if (factors.activity < 0) issues.push(makeIssue(`${path}/activity`, 'CFG03_NEGATIVE_WEIGHT', 'activity must be non-negative'));
      if (factors.speciesWeight < 0) issues.push(makeIssue(`${path}/speciesWeight`, 'CFG03_NEGATIVE_WEIGHT', 'species weight must be non-negative'));
      for (const [grade, value] of Object.entries(factors.grade)) {
        if (value !== undefined && value < 0) issues.push(makeIssue(`${path}/grade/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'grade weight must be non-negative'));
      }
      for (const [colorId, value] of Object.entries(factors.color)) {
        if (value < 0) issues.push(makeIssue(`${path}/color/${colorId}`, 'CFG03_NEGATIVE_WEIGHT', 'color weight must be non-negative'));
        if (colorId === 'normal') checkNormalColorWeight(value, pointer(path, 'color', colorId), issues);
      }
    };
    for (const [phase, factors] of Object.entries(profile.byDay)) checkFactors(factors, pointer(profilePath, 'byDay', phase));
    for (const [weatherId, factors] of Object.entries(profile.byWeather)) checkFactors(factors, pointer(profilePath, 'byWeather', weatherId));
  }
}

// ---------------------------------------------------------------------------
// CFG04: timing, physics, curves
// ---------------------------------------------------------------------------

function checkPiecewise(
  points: ReadonlyArray<{ x: number; y: number }>,
  path: string,
  issues: ConfigIssue[],
  options: { integerX?: boolean; positiveY?: boolean; nonNegativeY?: boolean } = {}
): void {
  if (points.length === 0) {
    issues.push(makeIssue(path, 'CFG04_CURVE_EMPTY', 'piecewise curve must have points'));
    return;
  }
  points.forEach((point, index) => {
    // B-D04: control points must be finite (new) and keep the existing domain
    // rules; both map onto the same field codes, one issue per coordinate.
    if (options.integerX === true) {
      if (!Number.isSafeInteger(point.x) || point.x < 1) {
        issues.push(makeIssue(`${path}/${index}/x`, 'CFG04_CURVE_X', 'weight curve x must be a finite positive integer gram'));
      }
    } else if (!Number.isFinite(point.x)) {
      issues.push(makeIssue(`${path}/${index}/x`, 'CFG04_CURVE_X', 'curve x must be finite'));
    }
    const yInDomain =
      Number.isFinite(point.y) &&
      (options.positiveY !== true || point.y > 0) &&
      (options.nonNegativeY !== true || point.y >= 0);
    if (!yInDomain) {
      const rule = options.positiveY === true ? 'finite positive' : options.nonNegativeY === true ? 'finite non-negative' : 'finite';
      issues.push(makeIssue(`${path}/${index}/y`, 'CFG04_CURVE_Y', `curve y must be ${rule}`));
    }
  });
  for (let index = 1; index < points.length; index += 1) {
    if (!(points[index]!.x > points[index - 1]!.x)) {
      issues.push(makeIssue(`${path}/${index}/x`, 'CFG04_CURVE_ORDER', 'curve points must have strictly increasing x'));
    }
  }
}

const MICRO_PER_MS = 1_000_000n;

/**
 * B-D04 frozen WorkBound: a certified finite base work, or an explicit reason
 * for an uncertifiable bound. Uncertifiable paths must fail closed and can
 * never be rescued by min/max clamping.
 */
type WorkBound = { certified: true; baseMs: number } | { certified: false; reason: string };

/**
 * Stage work gate: certify first (reject `certified:false` before any clamp),
 * then clamp/quantize through the package-private B-D06 quantizer and compare
 * against the normal-speed budget. The field-level duration-order errors stay
 * with CFG04_DURATION_ORDER. Normal speed is 1e6 micro-work per real ms;
 * equality with maxActiveMs * 1e6 is legal.
 */
function checkStageWork(
  bound: WorkBound,
  bounds: { minRealMs: number; maxActiveMs: number; minWorkMs: number; maxWorkMs: number },
  label: string,
  path: string,
  issues: ConfigIssue[]
): void {
  if (!(bounds.minWorkMs <= bounds.maxWorkMs)) return;
  if (!bound.certified) {
    issues.push(makeIssue(path, 'CFG04_STAGE_WORK', `${label} work upper bound cannot be certified (uncertified: ${bound.reason})`));
    return;
  }
  const required = quantizeCertifiedWork(bound.baseMs, bounds);
  if (required === null) {
    issues.push(makeIssue(path, 'CFG04_STAGE_WORK', `${label} work cannot be quantized to safe micro-units (unquantizable)`));
    return;
  }
  const limit = BigInt(bounds.maxActiveMs) * MICRO_PER_MS;
  if (required > limit) {
    issues.push(makeIssue(path, 'CFG04_STAGE_WORK', `${label} work cannot complete within maxActiveMs at normal speed (over-time)`));
  }
}

/** Upper bound of cast work with zero agility reduction at every allowed position. */
function maxCastBaseBound(config: GameConfig): WorkBound {
  let upper = 0;
  for (const rod of Object.values(config.rods)) {
    let farthest = -Infinity;
    for (const position of Object.values(config.positions)) {
      if (!position.enabled) continue;
      if (position.distanceM <= rod.maxCastM && position.depthM <= rod.maxDepthM) {
        farthest = Math.max(farthest, position.distanceM);
      }
    }
    if (Number.isFinite(farthest)) {
      const total = rod.castBaseMs + rod.castMsPerM * farthest;
      if (!Number.isFinite(total)) return { certified: false, reason: 'cast work upper bound is not finite' };
      upper = Math.max(upper, total);
    }
  }
  return { certified: true, baseMs: upper };
}

/**
 * PREPARE entry: the maximum configured prepare work. A non-finite value makes
 * the stage uncertifiable; an empty map is a legitimate zero bound (PREPARE has
 * no independent basic work).
 */
function prepareBound(values: readonly number[]): WorkBound {
  let best = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) return { certified: false, reason: 'prepare work upper bound is not finite' };
    if (value > best) best = value;
  }
  return { certified: true, baseMs: best };
}

/**
 * B-D02 scheme A: the complete fight work upper bound over every structurally
 * reachable rod/line/position path, including fish that overload the gear but
 * can still enter FIGHTING. Only permanently unsatisfiable paths are excluded.
 * M04 weights species independently of activity. A positive-activity neighbor
 * can enable a bite that draws a zero-activity population in the same pool.
 * A path without reachable species keeps its basic reel work (curve
 * contribution 0). Any uncertifiable curve/basic/sum poisons the whole bound,
 * independent of path order. Three-valued `unknown` eligibility is retained.
 */
function maxFightBaseBound(config: GameConfig): WorkBound {
  const reserve = config.admission.lineReserve;
  if (!(reserve >= 0) || !(reserve < 1)) return { certified: true, baseMs: 0 };
  const timing = config.timing;
  if (!(timing.reelBaseMps > 0)) return { certified: true, baseMs: 0 };

  const speciesByPosition = new Map<string, Set<string>>();
  const addSpecies = (positionId: string, speciesId: string): void => {
    if (config.species[speciesId] === undefined) return;
    const set = speciesByPosition.get(positionId) ?? new Set<string>();
    set.add(speciesId);
    speciesByPosition.set(positionId, set);
  };
  for (const population of Object.values(config.populations)) {
    if (population.baseWeight > 0 && !isPermanentlyUnsatisfiable(config, population.eligibility)) {
      addSpecies(population.positionId, population.speciesId);
    }
  }
  for (const event of Object.values(config.events)) {
    if (event.category !== 'ENVIRONMENT') continue;
    for (const modifier of event.modifiers) {
      if (modifier.channel !== 'TEMP_POPULATION') continue;
      if (
        modifier.population.baseWeight > 0 &&
        !isPermanentlyUnsatisfiable(config, modifier.population.eligibility)
      ) {
        addSpecies(modifier.population.positionId, modifier.population.speciesId);
      }
    }
  }

  let upper = 0;
  for (const rod of Object.values(config.rods)) {
    if (!(rod.reelEfficiency > 0)) continue;
    for (const line of Object.values(config.lines)) {
      for (const position of Object.values(config.positions)) {
        if (!position.enabled) continue;
        if (position.distanceM > rod.maxCastM || position.depthM > rod.maxDepthM) continue;
        const requiredLineM = Math.hypot(position.distanceM, position.depthM);
        if (!(requiredLineM <= line.lengthM * (1 - reserve))) continue;
        let extra = 0;
        const speciesIds = speciesByPosition.get(position.id);
        if (speciesIds !== undefined) {
          for (const speciesId of speciesIds) {
            const species = config.species[speciesId]!;
            const curveMax = maxPiecewiseYInRangeConfig(
              species.combat.fightBaseMs.points,
              species.minWeightG,
              species.maxWeightG
            );
            if (curveMax === null) {
              return { certified: false, reason: `fight curve maximum cannot be certified for ${speciesId}` };
            }
            if (!Number.isFinite(curveMax)) {
              return { certified: false, reason: `fight curve maximum is not finite for ${speciesId}` };
            }
            if (curveMax > extra) extra = curveMax;
          }
        }
        const basic = Math.max(
          1,
          (timing.reelOperationMs + (1000 * requiredLineM) / timing.reelBaseMps) / rod.reelEfficiency
        );
        if (!Number.isFinite(basic)) return { certified: false, reason: 'fight basic work is not finite' };
        const total = basic + extra;
        if (!Number.isFinite(total)) return { certified: false, reason: 'fight work upper bound is not finite' };
        if (total > upper) upper = total;
      }
    }
  }
  return { certified: true, baseMs: upper };
}

/** Doc 18 §5: replacement recovery work must be positive and inside the fight work range. */
function checkReplacementRecovery(config: GameConfig, issues: ConfigIssue[]): void {
  const fight = config.timing.fight;
  for (const [key, event] of Object.entries(config.events)) {
    if (event.category !== 'REPLACEMENT') continue;
    const path = pointer(P.events(key), 'recoveryMs');
    if (!(event.recoveryMs > 0)) {
      issues.push(makeIssue(path, 'CFG04_RECOVERY_WORK', 'recoveryMs must be positive'));
      continue;
    }
    if (fight.minWorkMs <= fight.maxWorkMs && (event.recoveryMs < fight.minWorkMs || event.recoveryMs > fight.maxWorkMs)) {
      issues.push(makeIssue(path, 'CFG04_RECOVERY_WORK', 'recoveryMs must fall within fight work bounds'));
    }
    if (BigInt(event.recoveryMs) * MICRO_PER_MS > BigInt(fight.maxActiveMs) * MICRO_PER_MS) {
      issues.push(makeIssue(path, 'CFG04_RECOVERY_WORK', 'recoveryMs cannot complete within fight.maxActiveMs at normal speed'));
    }
  }
}

function checkCfg04(config: GameConfig, issues: ConfigIssue[]): void {
  for (const [key, rod] of Object.entries(config.rods)) {
    const path = P.rods(key);
    if (!(rod.maxCastM > 0)) issues.push(makeIssue(`${path}/maxCastM`, 'CFG04_PHYSICAL', 'maxCastM must be positive'));
    if (!(rod.maxDepthM > 0)) issues.push(makeIssue(`${path}/maxDepthM`, 'CFG04_PHYSICAL', 'maxDepthM must be positive'));
    if (!(rod.capacityN > 0)) issues.push(makeIssue(`${path}/capacityN`, 'CFG04_PHYSICAL', 'capacityN must be positive'));
    if (!(rod.control > 0)) issues.push(makeIssue(`${path}/control`, 'CFG04_PHYSICAL', 'control must be positive'));
    if (!(rod.reelEfficiency > 0)) issues.push(makeIssue(`${path}/reelEfficiency`, 'CFG04_PHYSICAL', 'reelEfficiency must be positive'));
    if (!(rod.castBaseMs > 0)) issues.push(makeIssue(`${path}/castBaseMs`, 'CFG04_PHYSICAL', 'castBaseMs must be positive'));
    if (rod.castMsPerM < 0) issues.push(makeIssue(`${path}/castMsPerM`, 'CFG04_PHYSICAL', 'castMsPerM must be non-negative'));
  }
  for (const [key, line] of Object.entries(config.lines)) {
    const path = P.lines(key);
    if (!(line.lengthM > 0)) issues.push(makeIssue(`${path}/lengthM`, 'CFG04_PHYSICAL', 'line lengthM must be positive'));
    if (!(line.capacityN > 0)) issues.push(makeIssue(`${path}/capacityN`, 'CFG04_PHYSICAL', 'line capacityN must be positive'));
  }
  for (const [key, position] of Object.entries(config.positions)) {
    const path = P.positions(key);
    if (position.distanceM < 0) issues.push(makeIssue(`${path}/distanceM`, 'CFG04_PHYSICAL', 'distanceM must be non-negative'));
    if (position.depthM < 0) issues.push(makeIssue(`${path}/depthM`, 'CFG04_PHYSICAL', 'depthM must be non-negative'));
    if (!(position.biteBaseMs > 0)) issues.push(makeIssue(`${path}/biteBaseMs`, 'CFG04_PHYSICAL', 'biteBaseMs must be positive'));
  }
  for (const [key, bait] of Object.entries(config.baits)) {
    if (!(bait.attraction > 0)) issues.push(makeIssue(`${P.baits(key)}/attraction`, 'CFG04_PHYSICAL', 'bait attraction must be positive'));
  }

  const timing = config.timing;
  const durations: Array<[string, { minRealMs: number; maxActiveMs: number; minWorkMs: number; maxWorkMs: number }, boolean]> = [
    ['cast', timing.cast, true],
    ['wait', timing.wait, true],
    ['fight', timing.fight, false],
    ['prepare', timing.prepare, true],
  ];
  for (const [name, bounds, positiveMin] of durations) {
    const path = `/config/timing/${name}`;
    if (bounds.minRealMs > bounds.maxActiveMs) issues.push(makeIssue(`${path}/minRealMs`, 'CFG04_DURATION_ORDER', 'minRealMs must not exceed maxActiveMs'));
    if (!(bounds.maxActiveMs > 0)) issues.push(makeIssue(`${path}/maxActiveMs`, 'CFG04_ZERO_DURATION', 'maxActiveMs must be positive'));
    if (positiveMin && !(bounds.minRealMs > 0)) issues.push(makeIssue(`${path}/minRealMs`, 'CFG04_ZERO_DURATION', 'minRealMs must be positive'));
    if (bounds.minWorkMs > bounds.maxWorkMs) issues.push(makeIssue(`${path}/minWorkMs`, 'CFG04_DURATION_ORDER', 'minWorkMs must not exceed maxWorkMs'));
  }
  if (timing.wait.minWorkMs !== 0 || timing.wait.maxWorkMs !== 0) {
    issues.push(makeIssue('/config/timing/wait', 'CFG04_WAIT_WORK', 'dimensionless wait must use zero work bounds'));
  }
  for (const [key, value] of Object.entries(timing.prepareMs)) {
    if (!(value > 0)) issues.push(makeIssue(`/config/timing/prepareMs/${key}`, 'CFG04_ZERO_DURATION', 'prepareMs must be positive'));
  }
  if (!(timing.reelOperationMs > 0)) issues.push(makeIssue('/config/timing/reelOperationMs', 'CFG04_ZERO_DURATION', 'reelOperationMs must be positive'));
  if (!(timing.reelBaseMps > 0)) issues.push(makeIssue('/config/timing/reelBaseMps', 'CFG04_PHYSICAL', 'reelBaseMps must be positive'));
  const triangle = timing.triangle;
  if (!(triangle.a > 0) || !(triangle.a <= triangle.mode) || !(triangle.mode <= triangle.b)) {
    issues.push(makeIssue('/config/timing/triangle', 'CFG04_TRIANGLE', 'triangle must satisfy 0 < a <= mode <= b'));
  } else if (Math.abs((triangle.a + triangle.mode + triangle.b) / 3 - 1) > 1e-9) {
    issues.push(makeIssue('/config/timing/triangle', 'CFG04_TRIANGLE_MEAN', 'triangle mean must be 1'));
  }
  checkBounds(timing.activity, '/config/timing/activity', issues, {
    minNonNegative: true,
    maxPositive: true,
    code: 'CFG04_DURATION_ORDER',
  });
  if (!(timing.emptyTimeoutMs > 0)) issues.push(makeIssue('/config/timing/emptyTimeoutMs', 'CFG04_ZERO_DURATION', 'emptyTimeoutMs must be positive'));
  if (timing.emptyTimeoutMs > timing.wait.maxActiveMs) {
    issues.push(makeIssue('/config/timing/emptyTimeoutMs', 'CFG04_EMPTY_TIMEOUT', 'emptyTimeoutMs cannot exceed wait.maxActiveMs'));
  }
  if (natCmp(timing.maxRateMicro, '1000000') < 0) {
    issues.push(makeIssue('/config/timing/maxRateMicro', 'CFG04_RATE', 'maxRateMicro must be at least 1000000'));
  }

  const waitRateIssue = waitRateRejection(config);
  if (waitRateIssue !== undefined) issues.push(makeIssue('/config/timing/wait', 'CFG04_RATE', waitRateIssue));

  checkStageWork(maxCastBaseBound(config), timing.cast, 'cast', '/config/timing/cast', issues);
  checkStageWork(prepareBound(Object.values(timing.prepareMs)), timing.prepare, 'prepare', '/config/timing/prepare', issues);
  checkStageWork(maxFightBaseBound(config), timing.fight, 'fight', '/config/timing/fight', issues);
  checkReplacementRecovery(config, issues);

  const capture = config.capture;
  if (!(capture.forceReferenceN > 0)) issues.push(makeIssue('/config/capture/forceReferenceN', 'CFG04_PHYSICAL', 'forceReferenceN must be positive'));
  if (!(capture.strengthK > 0)) issues.push(makeIssue('/config/capture/strengthK', 'CFG04_PHYSICAL', 'strengthK must be positive'));
  if (!(capture.strengthGamma > 0)) issues.push(makeIssue('/config/capture/strengthGamma', 'CFG04_PHYSICAL', 'strengthGamma must be positive'));
  if (capture.sustainProgress > capture.burstProgress) {
    issues.push(makeIssue('/config/capture/sustainProgress', 'CFG04_NODE_ORDER', 'sustain progress must not exceed burst progress'));
  }
  const orderedRange = (value: readonly [number, number], path: string): void => {
    if (!(value[0] <= value[1])) issues.push(makeIssue(path, 'CFG04_NODE_ORDER', 'node range must be ordered'));
  };
  orderedRange(capture.strengthNodeRange, '/config/capture/strengthNodeRange');
  orderedRange(capture.hookNodeRange, '/config/capture/hookNodeRange');

  const controls = rodControlEndpoints(config.rods);
  for (const [key, species] of Object.entries(config.species)) {
    const speciesPath = P.species(key);
    const combat = species.combat;
    const rejection = sustainDifficultyRejection(species, capture.forceReferenceN, controls);
    if (rejection !== undefined) {
      issues.push(makeIssue(pointer(speciesPath, 'combat', rejection.field), 'CFG04_PHYSICAL', rejection.message));
    }
    if (!(combat.sustainN > 0)) issues.push(makeIssue(`${speciesPath}/combat/sustainN`, 'CFG04_PHYSICAL', 'sustainN must be positive'));
    if (combat.burstExtraN < 0) issues.push(makeIssue(`${speciesPath}/combat/burstExtraN`, 'CFG04_PHYSICAL', 'burstExtraN must be non-negative'));
    if (combat.sustainExponent < 0) issues.push(makeIssue(`${speciesPath}/combat/sustainExponent`, 'CFG04_PHYSICAL', 'sustainExponent must be non-negative'));
    if (combat.burstExponent < 0) issues.push(makeIssue(`${speciesPath}/combat/burstExponent`, 'CFG04_PHYSICAL', 'burstExponent must be non-negative'));
    checkPiecewise(combat.hookDifficulty.points, `${speciesPath}/combat/hookDifficulty/points`, issues, { integerX: true, positiveY: true });
    checkPiecewise(combat.errorDifficulty.points, `${speciesPath}/combat/errorDifficulty/points`, issues, { integerX: true, positiveY: true });
    checkPiecewise(combat.errorExtraForceN.points, `${speciesPath}/combat/errorExtraForceN/points`, issues, { integerX: true, nonNegativeY: true });
    checkPiecewise(combat.fightBaseMs.points, `${speciesPath}/combat/fightBaseMs/points`, issues, { integerX: true, nonNegativeY: true });
  }
  for (const [key, pity] of Object.entries(config.pity)) {
    checkPiecewise(pity.curve.points, `${P.pity(key)}/curve/points`, issues, { nonNegativeY: true });
  }
  const growth = config.growth;
  if (!(growth.nextLevelA > 0)) issues.push(makeIssue('/config/growth/nextLevelA', 'CFG04_PHYSICAL', 'nextLevelA must be positive'));
  if (!(growth.nextLevelB > 0)) issues.push(makeIssue('/config/growth/nextLevelB', 'CFG04_PHYSICAL', 'nextLevelB must be positive'));
  if (growth.capabilityExponent < 0) issues.push(makeIssue('/config/growth/capabilityExponent', 'CFG04_PHYSICAL', 'capabilityExponent must be non-negative'));
}

// ---------------------------------------------------------------------------
// CFG05: condition graph, budgets and scopes
// ---------------------------------------------------------------------------

function checkCfg05(config: GameConfig, sets: ConditionSets, issues: ConfigIssue[]): void {
  for (const root of conditionRoots(config)) {
    checkConditionTree(root.root, root.path, root.context, root.pityId !== undefined && pityOutcomeAllowed(config, root.pityId), config, sets, issues);
  }

  const regionCycle = findCycle(collectRegionEdges(config));
  if (regionCycle !== null) issues.push(makeIssue('/config/regions', 'CFG05_UNLOCK_CYCLE', `region unlock cycle: ${regionCycle.join(' -> ')}`));
  const rewardCycle = findCycle(collectRewardEdges(config));
  if (rewardCycle !== null) issues.push(makeIssue('/config/rewards', 'CFG05_REWARD_CYCLE', `equipment conversion cycle: ${rewardCycle.join(' -> ')}`));
}

// ---------------------------------------------------------------------------
// CFG06: day phases and weather
// ---------------------------------------------------------------------------

function checkCfg06(config: GameConfig, issues: ConfigIssue[]): void {
  const phases = config.world.dayPhases;
  if (phases.length === 0) {
    issues.push(makeIssue('/config/world/dayPhases', 'CFG06_DAY_PHASES', 'day phases must not be empty'));
  } else {
    const phaseIds = new Set<string>();
    phases.forEach((phase, index) => {
      if (phaseIds.has(phase.id)) {
        issues.push(makeIssue(`/config/world/dayPhases/${index}/id`, 'CFG01_DUPLICATE_ID', `duplicate day phase id ${JSON.stringify(phase.id)}`));
      }
      phaseIds.add(phase.id);
      if (phase.startMinute >= phase.endMinute) issues.push(makeIssue(`/config/world/dayPhases/${index}`, 'CFG06_DAY_PHASE_RANGE', 'startMinute must be less than endMinute'));
      if (index === 0 && phase.startMinute !== 0) issues.push(makeIssue(`/config/world/dayPhases/${index}/startMinute`, 'CFG06_DAY_PHASE_GAP', 'first phase must start at 0'));
      if (index > 0 && phase.startMinute !== phases[index - 1]!.endMinute) {
        issues.push(makeIssue(`/config/world/dayPhases/${index}/startMinute`, 'CFG06_DAY_PHASE_GAP', 'day phases must be contiguous'));
      }
    });
    if (phases[phases.length - 1]!.endMinute !== 1440) {
      issues.push(makeIssue(`/config/world/dayPhases/${phases.length - 1}/endMinute`, 'CFG06_DAY_PHASE_GAP', 'last phase must end at 1440'));
    }
  }

  for (const [key, profile] of Object.entries(config.weather)) {
    const path = P.weather(key);
    const states = new Set([...Object.keys(profile.initial), ...Object.keys(profile.transitions)]);
    for (const row of Object.values(profile.transitions)) for (const target of Object.keys(row)) states.add(target);
    if (Object.keys(profile.initial).length === 0) issues.push(makeIssue(`${path}/initial`, 'CFG06_WEATHER_INITIAL', 'initial weights are required'));
    for (const [state, weight] of Object.entries(profile.initial)) {
      if (!(weight > 0)) issues.push(makeIssue(`${path}/initial/${state}`, 'CFG06_WEATHER_WEIGHT', 'initial weight must be positive'));
    }
    for (const state of states) {
      if (!hasOwn(profile.transitions, state)) issues.push(makeIssue(`${path}/transitions`, 'CFG06_WEATHER_ROW', `missing transition row for state ${JSON.stringify(state)}`));
    }
    for (const [from, row] of Object.entries(profile.transitions)) {
      if (Object.keys(row).length === 0) issues.push(makeIssue(`${path}/transitions/${from}`, 'CFG06_WEATHER_TRANSITIONS', 'transition row must not be empty'));
      for (const [to, weight] of Object.entries(row)) {
        if (!(weight > 0)) issues.push(makeIssue(`${path}/transitions/${from}/${to}`, 'CFG06_WEATHER_WEIGHT', 'transition weight must be positive'));
      }
    }
    for (const state of states) {
      const duration = profile.durationGameMs[state];
      if (duration === undefined) {
        issues.push(makeIssue(`${path}/durationGameMs`, 'CFG06_WEATHER_DURATION', `missing duration for state ${state}`));
      } else {
        if (!(duration.min > 0)) issues.push(makeIssue(`${path}/durationGameMs/${state}/min`, 'CFG06_WEATHER_DURATION', 'duration min must be positive'));
        if (duration.max < duration.min) issues.push(makeIssue(`${path}/durationGameMs/${state}/max`, 'CFG06_WEATHER_DURATION', 'duration max must not be below min'));
      }
    }
    for (const state of Object.keys(profile.durationGameMs)) {
      if (!states.has(state)) issues.push(makeIssue(`${path}/durationGameMs/${state}`, 'REF_MISSING', 'duration refers to an unknown weather state'));
    }
  }

  for (const [key, event] of Object.entries(config.events)) {
    if (event.category !== 'ENVIRONMENT') continue;
    const path = P.events(key);
    if (!(event.checkEveryGameMs > 0)) issues.push(makeIssue(`${path}/checkEveryGameMs`, 'CFG06_EVENT_PERIOD', 'check period must be positive'));
    if (!(event.durationGameMs > 0)) issues.push(makeIssue(`${path}/durationGameMs`, 'CFG06_EVENT_DURATION', 'event duration must be positive'));
  }
}

// ---------------------------------------------------------------------------
// CFG07: offers and expansion chains
// ---------------------------------------------------------------------------

function checkChain(
  dict: Dict<{ id: string; previousId?: string; capacity: number; costGold: string }>,
  rootId: string,
  rootPath: string,
  label: string,
  issues: ConfigIssue[]
): void {
  const entries = Object.entries(dict);
  const roots = entries.filter(([, tier]) => tier.previousId === undefined);
  const collectionPath = rootPath.slice(0, rootPath.lastIndexOf('/'));
  if (roots.length !== 1) {
    issues.push(makeIssue(rootPath, 'CFG07_CHAIN_ROOT', `${label} chain must have exactly one root, got ${roots.length}`));
  } else if (roots[0]![0] !== rootId) {
    issues.push(makeIssue(rootPath, 'CFG07_CHAIN_INITIAL', `initial tier must be the ${label} chain root`));
  }
  const childCount = new Map<string, number>();
  for (const [, tier] of entries) {
    if (tier.previousId !== undefined) childCount.set(tier.previousId, (childCount.get(tier.previousId) ?? 0) + 1);
  }
  for (const [key, count] of childCount) {
    if (count > 1) issues.push(makeIssue(pointer(collectionPath, key), 'CFG07_CHAIN_FORK', `${label} chain must not fork at ${key}`));
  }
  const visited = new Set<string>();
  const starts = roots.length === 1 ? [roots[0]![0]] : roots.map(([key]) => key);
  for (const start of starts) {
    let current = dict[start];
    let guard = 0;
    while (current !== undefined) {
      if (visited.has(current.id)) break;
      visited.add(current.id);
      guard += 1;
      if (guard > entries.length + 1) break;
      const children = entries.filter(([, tier]) => tier.previousId === current!.id);
      if (children.length === 0) break;
      const child = children[0]![1];
      if (!(child.capacity > current.capacity)) {
        issues.push(makeIssue(pointer(collectionPath, child.id, 'capacity'), 'CFG07_CHAIN_CAPACITY', `${label} capacity must strictly increase`));
      }
      current = child;
    }
  }
  for (const [key, tier] of entries) {
    if (!visited.has(tier.id)) issues.push(makeIssue(pointer(collectionPath, key), 'CFG07_CHAIN_UNREACHABLE', `${label} tier is not reachable from the chain root`));
  }
}

function checkCfg07(config: GameConfig, issues: ConfigIssue[]): void {
  const enabledOffers = new Map<string, string>();
  for (const [key, offer] of Object.entries(config.offers) as Array<[string, ShopOffer]>) {
    const path = P.offers(key);
    if (!offer.enabled) continue;
    const itemKey = JSON.stringify([offer.item.kind, offer.item.id]);
    const previous = enabledOffers.get(itemKey);
    if (previous !== undefined) {
      issues.push(makeIssue(path, 'CFG07_DUPLICATE_OFFER', `duplicate enabled offer for ${offer.item.kind} ${offer.item.id}`));
    } else {
      enabledOffers.set(itemKey, key);
    }
    if (!(natToBigInt(offer.priceGold) > 0n)) issues.push(makeIssue(`${path}/priceGold`, 'CFG07_PRICE', 'enabled offer price must be positive'));
    if (offer.item.kind === 'BAIT') {
      const bait = config.baits[offer.item.id];
      if (bait !== undefined) {
        if (bait.kind === 'FREE') issues.push(makeIssue(`${path}/item/id`, 'CFG07_FREE_BAIT_OFFER', 'FREE bait cannot be sold'));
        if (bait.kind === 'CONSUMABLE' && offer.priceGold !== bait.referenceGold) {
          issues.push(makeIssue(`${path}/priceGold`, 'CFG07_REFERENCE_PRICE', 'consumable offer price must equal bait.referenceGold'));
        }
      }
    }
  }
  for (const [key, bait] of Object.entries(config.baits) as Array<[string, BaitDef]>) {
    if (bait.kind === 'CONSUMABLE' && !(natToBigInt(bait.referenceGold) > 0n)) {
      issues.push(makeIssue(pointer(P.baits(key), 'referenceGold'), 'CFG07_PRICE', 'consumable referenceGold must be positive'));
    }
  }
  checkChain(config.warehouse, config.initial.warehouseTierId, '/config/initial/warehouseTierId', 'warehouse', issues);
  checkChain(config.slots, config.initial.slotTierId, '/config/initial/slotTierId', 'slot', issues);
}

// ---------------------------------------------------------------------------
// CFG08: offline, ads and timezone
// ---------------------------------------------------------------------------

function checkCfg08(config: GameConfig, issues: ConfigIssue[]): void {
  const tiers = config.offline.tiers;
  if (tiers.length === 0) {
    issues.push(makeIssue('/config/offline/tiers', 'CFG08_OFFLINE_TIERS', 'offline tiers must not be empty'));
  } else {
    if (tiers[0]!.minLevel !== '1') issues.push(makeIssue('/config/offline/tiers/0/minLevel', 'CFG08_OFFLINE_START', 'first tier must start at level 1'));
    if (tiers[0]!.allowanceMs !== INITIAL_ALLOWANCE_MS) {
      issues.push(makeIssue('/config/offline/tiers/0/allowanceMs', 'CFG08_OFFLINE_START', `first tier allowance must be ${INITIAL_ALLOWANCE_MS}`));
    }
    tiers.forEach((tier, index) => {
      if (!(tier.allowanceMs > 0)) issues.push(makeIssue(`/config/offline/tiers/${index}/allowanceMs`, 'CFG08_OFFLINE_RANGE', 'allowance must be positive'));
      if (index > 0) {
        if (natCmp(tier.minLevel, tiers[index - 1]!.minLevel) <= 0) {
          issues.push(makeIssue(`/config/offline/tiers/${index}/minLevel`, 'CFG08_OFFLINE_ORDER', 'tier levels must increase'));
        }
        if (tier.allowanceMs < tiers[index - 1]!.allowanceMs) {
          issues.push(makeIssue(`/config/offline/tiers/${index}/allowanceMs`, 'CFG08_OFFLINE_ORDER', 'allowance must not decrease'));
        }
      }
    });
    if (config.offline.maxMs !== MAX_ALLOWANCE_MS) issues.push(makeIssue('/config/offline/maxMs', 'CFG08_OFFLINE_MAX', `maxMs must be ${MAX_ALLOWANCE_MS}`));
    if (tiers[tiers.length - 1]!.allowanceMs !== MAX_ALLOWANCE_MS) {
      issues.push(makeIssue(`/config/offline/tiers/${tiers.length - 1}/allowanceMs`, 'CFG08_OFFLINE_MAX', 'last tier must reach maxMs'));
    }
  }

  const ads = config.ads;
  if (!(ads.speedMultiplier >= 1)) {
    issues.push(makeIssue('/config/ads/speedMultiplier', 'CFG08_AD_SPEED', 'speedMultiplier must be >= 1'));
  } else if (!Number.isSafeInteger(Math.round(ads.speedMultiplier * 1_000_000))) {
    // B-D06: reject multipliers the runtime actionRateMicro would refuse
    // (its pre-cap quantization gate); no new code and no early cap.
    issues.push(makeIssue('/config/ads/speedMultiplier', 'CFG08_AD_SPEED', 'speedMultiplier exceeds the micro quantization range'));
  }
  if (!(ads.speedDurationMs > 0)) issues.push(makeIssue('/config/ads/speedDurationMs', 'CFG08_AD_DURATION', 'speed duration must be positive'));
  if (!(ads.extensionMs > 0)) issues.push(makeIssue('/config/ads/extensionMs', 'CFG08_AD_EXTENSION', 'extension must be positive'));
  if (ads.extensionMs > MAX_ALLOWANCE_MS - INITIAL_ALLOWANCE_MS) {
    issues.push(makeIssue('/config/ads/extensionMs', 'CFG08_AD_EXTENSION_CAP', 'extension cannot exceed the remaining allowance cap'));
  }
  if (!(ads.goldClaimWindowMs > 0)) issues.push(makeIssue('/config/ads/goldClaimWindowMs', 'CFG08_AD_WINDOW', 'gold claim window must be positive'));
  if (!(ads.requestTimeoutMs > 0)) issues.push(makeIssue('/config/ads/requestTimeoutMs', 'CFG08_AD_TIMEOUT', 'request timeout must be positive'));

  const groups = new Set<string>();
  for (const [baitId, supply] of Object.entries(ads.baitSupply)) {
    const path = pointer('/config/ads/baitSupply', baitId);
    const bait = config.baits[baitId];
    if (bait === undefined) {
      issues.push(makeIssue(path, 'REF_MISSING', `bait ${JSON.stringify(baitId)} does not exist`));
      continue;
    }
    if (bait.kind !== 'CONSUMABLE' || bait.adSupplyTier === undefined) {
      issues.push(makeIssue(path, 'CFG08_BAIT_SUPPLY_KIND', 'ad supply requires a premium CONSUMABLE bait with adSupplyTier'));
    }
    if (supply.dailyLimit !== 1) {
      issues.push(makeIssue(`${path}/dailyLimit`, 'CFG08_BAIT_DAILY_LIMIT', 'premium bait supply groups must use dailyLimit 1'));
    }
    groups.add(supply.quotaGroup);
  }
  if (groups.size > 1) {
    issues.push(makeIssue('/config/ads/baitSupply', 'CFG08_BAIT_GROUP_SPLIT', 'all premium bait supplies must share one quotaGroup'));
  }
  for (const [key, bait] of Object.entries(config.baits)) {
    if (bait.adSupplyTier === undefined) continue;
    if (bait.kind !== 'CONSUMABLE') issues.push(makeIssue(pointer(P.baits(key), 'adSupplyTier'), 'CFG08_BAIT_SUPPLY_KIND', 'only premium CONSUMABLE baits may declare adSupplyTier'));
    if (!hasOwn(ads.baitSupply, key)) issues.push(makeIssue(pointer(P.baits(key), 'adSupplyTier'), 'REF_MISSING', 'adSupplyTier bait is missing from ads.baitSupply'));
  }
  if (ads.quotaTimezoneOffsetMinutes !== QUOTA_TIMEZONE_UTC8) {
    issues.push(makeIssue('/config/ads/quotaTimezoneOffsetMinutes', 'CFG08_TIMEZONE', 'business day must use fixed UTC+8 (480)'));
  }
}

// ---------------------------------------------------------------------------
// CFG09: growth, economy, persistence
// ---------------------------------------------------------------------------

function checkCfg09(config: GameConfig, issues: ConfigIssue[]): void {
  const economy = config.economy;
  const initial = natToBigInt(economy.resetInitialGold);
  const cap = natToBigInt(economy.resetCapGold);
  if (initial <= 0n) issues.push(makeIssue('/config/economy/resetInitialGold', 'CFG09_RESET', 'reset initial gold must be positive'));
  if (cap < initial) issues.push(makeIssue('/config/economy/resetCapGold', 'CFG09_RESET', 'reset cap must be at least the initial cost'));
  if (!Number.isSafeInteger(economy.resetMultiplier) || economy.resetMultiplier < 2) {
    issues.push(makeIssue('/config/economy/resetMultiplier', 'CFG09_RESET_MULTIPLIER', 'reset multiplier must be a safe integer >= 2'));
  }
  if (natToBigInt(economy.minSaleGold) < 1n) issues.push(makeIssue('/config/economy/minSaleGold', 'CFG09_MIN_SALE', 'minSaleGold must be >= 1'));
  if (natToBigInt(config.inventory.baitStockLimit) < 1n) issues.push(makeIssue('/config/inventory/baitStockLimit', 'CFG09_STOCK', 'baitStockLimit must be >= 1'));
  if (!(config.persistence.autoSaveIntervalMs > 0)) issues.push(makeIssue('/config/persistence/autoSaveIntervalMs', 'CFG09_PERSISTENCE', 'autoSaveIntervalMs must be positive'));
  if (!(config.persistence.checkpointMaxNodes > 0)) issues.push(makeIssue('/config/persistence/checkpointMaxNodes', 'CFG09_PERSISTENCE', 'checkpointMaxNodes must be positive'));

  for (const [key, species] of Object.entries(config.species)) {
    const bounds = species.xp.weightMultiplier;
    if (!(bounds.min >= 0)) issues.push(makeIssue(pointer(P.species(key), 'xp', 'weightMultiplier', 'min'), 'CFG09_XP_BOUNDS', 'xp weight multiplier min must be non-negative'));
    if (!(bounds.min <= bounds.max)) issues.push(makeIssue(pointer(P.species(key), 'xp', 'weightMultiplier', 'min'), 'CFG09_XP_BOUNDS', 'xp weight multiplier min must not exceed max'));
  }
}

// ---------------------------------------------------------------------------
// CFG10: aquarium, tanks, achievements, pity
// ---------------------------------------------------------------------------

function checkCfg10(config: GameConfig, issues: ConfigIssue[]): void {
  for (const [key, species] of Object.entries(config.species)) {
    const points = species.aquariumSpace.points;
    const path = pointer(P.species(key), 'aquariumSpace', 'points');
    checkPiecewise(points, path, issues, { integerX: true, positiveY: true });
    for (let index = 1; index < points.length; index += 1) {
      if (points[index]!.y < points[index - 1]!.y) {
        issues.push(makeIssue(`${path}/${index}/y`, 'CFG10_AQUARIUM_SPACE', 'aquarium space must not decrease with weight'));
      }
    }
  }

  const edges = new Map<string, string[]>();
  for (const [key, tank] of Object.entries(config.tanks) as Array<[string, TankType]>) {
    edges.set(key, [...tank.upgradeFromIds]);
    if (natToBigInt(tank.spaceUnits) <= 0n) issues.push(makeIssue(pointer(P.tanks(key), 'spaceUnits'), 'CFG10_TANK_SPACE', 'tank spaceUnits must be positive'));
  }
  const cycle = findCycle(edges);
  if (cycle !== null) issues.push(makeIssue('/config/tanks', 'CFG10_TANK_CYCLE', `tank upgrade cycle: ${cycle.join(' -> ')}`));
  for (const [key, tank] of Object.entries(config.tanks) as Array<[string, TankType]>) {
    for (const sourceId of tank.upgradeFromIds) {
      const source = config.tanks[sourceId];
      if (source === undefined) continue;
      const path = pointer(P.tanks(key), 'upgradeFromIds');
      if (natToBigInt(tank.spaceUnits) < natToBigInt(source.spaceUnits)) issues.push(makeIssue(path, 'CFG10_TANK_DOWNGRADE', 'upgraded tank must not reduce space'));
      if (tank.maxWeightG < source.maxWeightG) issues.push(makeIssue(path, 'CFG10_TANK_DOWNGRADE', 'upgraded tank must not reduce max weight'));
      if (tank.waterType !== source.waterType) issues.push(makeIssue(path, 'CFG10_TANK_WATER', 'tank upgrade must keep the same water type'));
    }
  }

  const groups = new Map<string, number[]>();
  for (const [key, achievement] of Object.entries(config.achievements) as Array<[string, AchievementDef]>) {
    const path = P.achievements(key);
    if (achievement.stageGroup === undefined) {
      if (achievement.stageOrder !== undefined) issues.push(makeIssue(pointer(path, 'stageOrder'), 'CFG10_ACHIEVEMENT_STAGE', 'stageOrder requires stageGroup'));
      continue;
    }
    if (achievement.stageOrder === undefined) {
      issues.push(makeIssue(pointer(path, 'stageOrder'), 'CFG10_ACHIEVEMENT_STAGE', 'stageGroup requires stageOrder'));
      continue;
    }
    const list = groups.get(achievement.stageGroup) ?? [];
    list.push(achievement.stageOrder);
    groups.set(achievement.stageGroup, list);
  }
  for (const [group, orders] of groups) {
    const sorted = [...orders].sort((a, b) => a - b);
    for (let index = 0; index < sorted.length; index += 1) {
      if (sorted[index] !== index) {
        issues.push(makeIssue('/config/achievements', 'CFG10_ACHIEVEMENT_STAGE', `stage orders in group ${group} must be consecutive 0..n-1`));
        break;
      }
    }
  }

  for (const [key, pity] of Object.entries(config.pity) as Array<[string, PityDef]>) {
    const path = P.pity(key);
    if (pity.targetDiscoveryId !== undefined && pity.targetEquipmentId !== undefined) {
      issues.push(makeIssue(path, 'CFG10_PITY_TARGET', 'pity may target only one discovery or equipment'));
    }
    if (pity.targetDiscoveryId === undefined && pity.targetEquipmentId === undefined) {
      issues.push(makeIssue(path, 'CFG10_PITY_TARGET', 'pity must define a discovery or equipment target'));
    }
    if (pity.targetEquipmentId !== undefined) {
      const rod = config.rods[pity.targetEquipmentId];
      if (rod !== undefined && !rod.isSpecial) issues.push(makeIssue(pointer(path, 'targetEquipmentId'), 'CFG10_PITY_TARGET', 'pity equipment target must be a special rod'));
    }
    checkPiecewise(pity.curve.points, pointer(path, 'curve', 'points'), issues, { nonNegativeY: true });
    for (let index = 1; index < pity.curve.points.length; index += 1) {
      if (pity.curve.points[index]!.y < pity.curve.points[index - 1]!.y) {
        issues.push(makeIssue(pointer(path, 'curve', 'points', index, 'y'), 'CFG10_PITY_CURVE', 'pity curve must not decrease'));
      }
    }
  }
}

/** Full semantic validation for a shape-valid GameConfig. */
export function validateSemantics(config: GameConfig): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const sets = collectConditionSets(config);
  checkCfg01(config, sets, issues);
  checkCfg02(config, issues);
  checkCfg03(config, issues);
  checkCfg04(config, issues);
  checkCfg05(config, sets, issues);
  checkCfg06(config, issues);
  checkCfg07(config, issues);
  checkCfg08(config, issues);
  checkCfg09(config, issues);
  checkCfg10(config, issues);
  return issues;
}
