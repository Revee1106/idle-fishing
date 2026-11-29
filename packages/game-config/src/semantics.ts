/**
 * CFG01–CFG10 semantic validation (doc 16 §10.3, doc 20 CFG-T01–T15).
 *
 * Only rules that can be proven statically are enforced here. Balance,
 * economy and real-ecology goals are S3 simulation gates and are explicitly
 * not claimed by this module.
 */
import type {
  AchievementDef,
  BaitDef,
  Condition,
  ConfigIssue,
  EventDef,
  GameConfig,
  PityDef,
  RewardDef,
  ShopOffer,
  SpeciesDef,
  TankType,
} from '@idle-fishing/contracts';
import { compareUtf16, hasOwn, isNat, isPlainObject, makeIssue, natToBigInt, pointer } from './util.ts';

const GRADES = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'] as const;
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
const CONDITION_MAX_DEPTH = 32;
const CONDITION_MAX_NODES = 1024;
const INITIAL_ALLOWANCE_MS = 28_800_000;
const MAX_ALLOWANCE_MS = 86_400_000;
const QUOTA_TIMEZONE_UTC8 = 480;

type Dict<T> = Record<string, T>;

const P = {
  rods: (id: string) => pointer('/config', 'rods', id),
  lines: (id: string) => pointer('/config', 'lines', id),
  baits: (id: string) => pointer('/config', 'baits', id),
  regions: (id: string) => pointer('/config', 'regions', id),
  positions: (id: string) => pointer('/config', 'positions', id),
  species: (id: string) => pointer('/config', 'species', id),
  populations: (id: string) => pointer('/config', 'populations', id),
  weather: (id: string) => pointer('/config', 'weather', id),
  environment: (id: string) => pointer('/config', 'environment', id),
  events: (id: string) => pointer('/config', 'events', id),
  pity: (id: string) => pointer('/config', 'pity', id),
  discoveries: (id: string) => pointer('/config', 'discoveries', id),
  achievements: (id: string) => pointer('/config', 'achievements', id),
  rewards: (id: string) => pointer('/config', 'rewards', id),
  offers: (id: string) => pointer('/config', 'offers', id),
  warehouse: (id: string) => pointer('/config', 'warehouse', id),
  slots: (id: string) => pointer('/config', 'slots', id),
  tanks: (id: string) => pointer('/config', 'tanks', id),
};

function natCmp(a: string, b: string): number {
  const av = natToBigInt(a);
  const bv = natToBigInt(b);
  return av < bv ? -1 : av > bv ? 1 : 0;
}

function ids<T>(dict: Dict<T>): string[] {
  return Object.keys(dict);
}

function requireRef(issues: ConfigIssue[], dict: object, id: string, path: string, label: string): void {
  if (!hasOwn(dict, id)) issues.push(makeIssue(path, 'REF_MISSING', `${label} ${JSON.stringify(id)} does not exist`));
}

const CONDITION_TAGS: ReadonlySet<string> = new Set([
  'ALL', 'ANY', 'NOT', 'LEVEL', 'REGION_UNLOCKED', 'POSITION_DISCOVERED', 'DISCOVERY', 'EQUIPMENT_OWNED',
  'ACHIEVEMENT', 'SPECIES_COUNT', 'RECORD', 'STAT', 'ELIGIBLE_ATTEMPTS', 'CURRENT_REGION', 'CURRENT_POSITION',
  'CURRENT_BAIT', 'CURRENT_ROD', 'DAY_PHASE', 'WEATHER', 'OUTCOME', 'FISH_SPECIES', 'FISH_COLOR', 'FISH_WEIGHT',
]);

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
  equipmentIds: ReadonlySet<string>;
}

function collectConditionSets(config: GameConfig): ConditionSets {
  const dayPhaseIds = new Set(config.world.dayPhases.map((phase) => phase.id));
  const weatherStateIds = new Set<string>();
  for (const profile of Object.values(config.weather)) {
    for (const key of Object.keys(profile.initial)) weatherStateIds.add(key);
    for (const key of Object.keys(profile.transitions)) weatherStateIds.add(key);
    for (const row of Object.values(profile.transitions)) for (const key of Object.keys(row)) weatherStateIds.add(key);
  }
  const colorIds = new Set<string>();
  for (const species of Object.values(config.species)) for (const color of species.colors) colorIds.add(color.id);
  const equipmentIds = new Set([...ids(config.rods), ...ids(config.lines), ...ids(config.baits)]);
  return { dayPhaseIds, weatherStateIds, colorIds, equipmentIds };
}

function checkConditionRefs(
  node: Condition,
  path: string,
  config: GameConfig,
  sets: ConditionSets,
  issues: ConfigIssue[]
): void {
  const withId = (dict: object, label: string): void => {
    const id = (node as { id?: unknown }).id;
    if (typeof id === 'string') requireRef(issues, dict, id, pointer(path, 'id'), label);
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
    case 'EQUIPMENT_OWNED':
      withId(Object.fromEntries([...sets.equipmentIds].map((id) => [id, true])), 'equipment');
      break;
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
      const id = (node as { id?: unknown }).id;
      if (typeof id === 'string' && !sets.dayPhaseIds.has(id)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `day phase ${JSON.stringify(id)} does not exist`));
      }
      break;
    }
    case 'WEATHER': {
      const id = (node as { id?: unknown }).id;
      if (typeof id === 'string' && !sets.weatherStateIds.has(id)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `weather state ${JSON.stringify(id)} does not exist`));
      }
      break;
    }
    case 'SPECIES_COUNT': {
      const regionId = (node as { regionId?: unknown }).regionId;
      if (typeof regionId === 'string') requireRef(issues, config.regions, regionId, pointer(path, 'regionId'), 'region');
      break;
    }
    case 'RECORD': {
      const n = node as { speciesId: string; regionId?: string };
      requireRef(issues, config.species, n.speciesId, pointer(path, 'speciesId'), 'species');
      if (n.regionId !== undefined) requireRef(issues, config.regions, n.regionId, pointer(path, 'regionId'), 'region');
      break;
    }
    case 'ELIGIBLE_ATTEMPTS':
      requireRef(issues, config.pity, (node as { pityId: string }).pityId, pointer(path, 'pityId'), 'pity');
      break;
    case 'FISH_SPECIES':
      withId(config.species, 'species');
      break;
    case 'FISH_COLOR': {
      const id = (node as { id?: unknown }).id;
      if (typeof id === 'string' && !sets.colorIds.has(id)) {
        issues.push(makeIssue(pointer(path, 'id'), 'REF_MISSING', `color ${JSON.stringify(id)} does not exist`));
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
}

function conditionRoots(config: GameConfig): ConditionRoot[] {
  const roots: ConditionRoot[] = [];
  for (const [key, rod] of Object.entries(config.rods)) roots.push({ root: rod.useCondition, path: `${P.rods(key)}/useCondition` });
  for (const [key, line] of Object.entries(config.lines)) roots.push({ root: line.useCondition, path: `${P.lines(key)}/useCondition` });
  for (const [key, bait] of Object.entries(config.baits)) roots.push({ root: bait.useCondition, path: `${P.baits(key)}/useCondition` });
  for (const [key, region] of Object.entries(config.regions)) roots.push({ root: region.unlockCondition, path: `${P.regions(key)}/unlockCondition` });
  for (const [key, population] of Object.entries(config.populations)) roots.push({ root: population.eligibility, path: `${P.populations(key)}/eligibility` });
  for (const [key, event] of Object.entries(config.events)) roots.push({ root: event.eligibility, path: `${P.events(key)}/eligibility` });
  for (const [key, pity] of Object.entries(config.pity)) roots.push({ root: pity.eligible, path: `${P.pity(key)}/eligible` });
  for (const [key, discovery] of Object.entries(config.discoveries)) roots.push({ root: discovery.condition, path: `${P.discoveries(key)}/condition` });
  for (const [key, achievement] of Object.entries(config.achievements)) roots.push({ root: achievement.condition, path: `${P.achievements(key)}/condition` });
  for (const [key, offer] of Object.entries(config.offers)) roots.push({ root: offer.condition, path: `${P.offers(key)}/condition` });
  for (const [key, tank] of Object.entries(config.tanks)) roots.push({ root: tank.condition, path: `${P.tanks(key)}/condition` });
  return roots;
}

function checkConditionBudget(root: Condition, path: string, issues: ConfigIssue[]): void {
  let nodes = 0;
  let maxDepth = 0;
  const walk = (node: Condition, depth: number): void => {
    nodes += 1;
    const effective = depth + 1;
    if (effective > maxDepth) maxDepth = effective;
    for (const entry of conditionChildren(node)) {
      if (isConditionNode(entry.child)) walk(entry.child, effective);
    }
  };
  walk(root, 0);
  if (maxDepth > CONDITION_MAX_DEPTH) {
    issues.push(makeIssue(path, 'CFG05_CONDITION_DEPTH', `condition depth ${maxDepth} exceeds ${CONDITION_MAX_DEPTH}`));
  }
  if (nodes > CONDITION_MAX_NODES) {
    issues.push(makeIssue(path, 'CFG05_CONDITION_NODES', `condition node count ${nodes} exceeds ${CONDITION_MAX_NODES}`));
  }
}

function collectRegionEdges(config: GameConfig): Map<string, string[]> {
  const edges = new Map<string, string[]>();
  const collect = (node: Condition, out: string[]): void => {
    if (node.type === 'REGION_UNLOCKED') {
      const id = (node as { id?: unknown }).id;
      if (typeof id === 'string') out.push(id);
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

function baitPreference(bait: BaitDef, species: SpeciesDef, regionId: string): number {
  const pref = bait.speciesPreference;
  const byRegion = pref.byRegionSpecies[regionId];
  if (byRegion !== undefined && hasOwn(byRegion, species.id)) return byRegion[species.id]!;
  if (hasOwn(pref.bySpecies, species.id)) return pref.bySpecies[species.id]!;
  if (hasOwn(pref.byDiet, species.diet)) return pref.byDiet[species.diet]!;
  return pref.default;
}

function checkIdsAndRefs(config: GameConfig, sets: ConditionSets, issues: ConfigIssue[]): void {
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
        issues.push(makeIssue(pointer('/config', name, key, 'id'), 'CFG01_ID_KEY_MISMATCH', `id must equal dictionary key ${JSON.stringify(key)}`));
      }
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
      issues.push(makeIssue(`${P.rods(key)}/statBonus/luck`, 'CFG01_NORMAL_ROD_LUCK', 'normal rods must have zero luck'));
    }
    for (const [stat, amount] of Object.entries(rod.statBonus)) {
      if (!isNat(amount)) issues.push(makeIssue(`${P.rods(key)}/statBonus/${stat}`, 'NAT_INVALID', 'stat bonus must be Nat'));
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

  for (const [key, region] of Object.entries(config.regions)) {
    requireRef(issues, config.weather, region.weatherProfileId, `${P.regions(key)}/weatherProfileId`, 'weather profile');
    for (let index = 0; index < region.eventIds.length; index += 1) {
      const eventId = region.eventIds[index]!;
      const event = config.events[eventId];
      if (event === undefined) {
        issues.push(makeIssue(`${P.regions(key)}/eventIds/${index}`, 'REF_MISSING', `event ${JSON.stringify(eventId)} does not exist`));
      } else if (event.category !== 'ENVIRONMENT' || event.regionId !== key) {
        issues.push(makeIssue(`${P.regions(key)}/eventIds/${index}`, 'CFG01_EVENT_SCOPE', 'region event must be an ENVIRONMENT event for this region'));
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

  for (const [key, event] of Object.entries(config.events)) {
    const eventPath = P.events(key);
    if (event.category === 'ENVIRONMENT') {
      requireRef(issues, config.regions, event.regionId, `${eventPath}/regionId`, 'region');
      for (let index = 0; index < event.modifiers.length; index += 1) {
        const modifier = event.modifiers[index]!;
        const modifierPath = `${eventPath}/modifiers/${index}`;
        if (modifier.channel === 'TEMP_POPULATION') {
          requireRef(issues, config.positions, modifier.population.positionId, `${modifierPath}/population/positionId`, 'position');
          requireRef(issues, config.species, modifier.population.speciesId, `${modifierPath}/population/speciesId`, 'species');
          requireRef(issues, config.environment, modifier.population.environmentProfileId, `${modifierPath}/population/environmentProfileId`, 'environment profile');
        } else {
          requireRef(issues, config.regions, modifier.regionId, `${modifierPath}/regionId`, 'region');
          if (modifier.positionId !== undefined) requireRef(issues, config.positions, modifier.positionId, `${modifierPath}/positionId`, 'position');
          if (modifier.speciesId !== undefined) requireRef(issues, config.species, modifier.speciesId, `${modifierPath}/speciesId`, 'species');
          if (modifier.channel === 'COLOR_WEIGHT' && !sets.colorIds.has(modifier.colorId)) {
            issues.push(makeIssue(`${modifierPath}/colorId`, 'REF_MISSING', `color ${JSON.stringify(modifier.colorId)} does not exist`));
          }
        }
      }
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
    for (let index = 0; index < discovery.unlockRegionIds.length; index += 1) {
      requireRef(issues, config.regions, discovery.unlockRegionIds[index]!, `${P.discoveries(key)}/unlockRegionIds/${index}`, 'region');
    }
    for (let index = 0; index < discovery.unlockPositionIds.length; index += 1) {
      requireRef(issues, config.positions, discovery.unlockPositionIds[index]!, `${P.discoveries(key)}/unlockPositionIds/${index}`, 'position');
    }
  }

  for (const [key, achievement] of Object.entries(config.achievements)) {
    requireRef(issues, config.rewards, achievement.rewardId, `${P.achievements(key)}/rewardId`, 'reward');
  }

  for (const [key, reward] of Object.entries(config.rewards)) {
    for (let index = 0; index < reward.items.length; index += 1) {
      const item = reward.items[index]!;
      const itemPath = `${P.rewards(key)}/items/${index}`;
      switch (item.type) {
        case 'EQUIPMENT':
          requireRef(issues, config.rods, item.equipmentId, `${itemPath}/equipmentId`, 'rod');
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
    }
  }

  for (const [key, offer] of Object.entries(config.offers)) {
    const offerPath = P.offers(key);
    if (offer.scopeRegionId !== undefined) requireRef(issues, config.regions, offer.scopeRegionId, `${offerPath}/scopeRegionId`, 'region');
    if (offer.item.kind === 'ROD') {
      requireRef(issues, config.rods, offer.item.id, `${offerPath}/item/id`, 'rod');
      const rod = config.rods[offer.item.id];
      if (rod !== undefined && rod.isSpecial) {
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
    for (let index = 0; index < tank.upgradeFromIds.length; index += 1) {
      requireRef(issues, config.tanks, tank.upgradeFromIds[index]!, `${P.tanks(key)}/upgradeFromIds/${index}`, 'tank type');
    }
  }
}

function checkCfg02(config: GameConfig, issues: ConfigIssue[]): void {
  const freeBaits = Object.entries(config.baits).filter(([, bait]) => bait.kind === 'FREE');
  if (freeBaits.length !== 1) {
    issues.push(makeIssue('/config/baits', 'CFG02_FREE_BAIT_COUNT', `expected exactly one FREE bait, got ${freeBaits.length}`));
  }
  const free = config.baits[config.initial.freeBaitId];
  if (free !== undefined) {
    if (free.kind !== 'FREE') issues.push(makeIssue('/config/initial/freeBaitId', 'CFG02_FREE_BAIT_KIND', 'initial free bait must be kind FREE'));
    if (free.referenceGold !== '0') issues.push(makeIssue(`/config/baits/${free.id}/referenceGold`, 'CFG02_FREE_BAIT_PRICE', 'FREE bait referenceGold must be 0'));
  }

  const initialRegion = config.regions[config.initial.regionId];
  if (initialRegion !== undefined) {
    if (initialRegion.hidden) issues.push(makeIssue('/config/initial/regionId', 'CFG02_INITIAL_UNREACHABLE', 'initial region must not be hidden'));
    if (initialRegion.unlockCostGold !== '0') issues.push(makeIssue('/config/initial/regionId', 'CFG02_INITIAL_COST', 'initial region must be free'));
  }
  const initialPosition = config.positions[config.initial.positionId];
  if (initialPosition !== undefined) {
    if (initialPosition.regionId !== config.initial.regionId) {
      issues.push(makeIssue('/config/initial/positionId', 'CFG02_INITIAL_REGION', 'initial position must belong to the initial region'));
    }
    if (initialPosition.hidden) issues.push(makeIssue('/config/initial/positionId', 'CFG02_INITIAL_UNREACHABLE', 'initial position must not be hidden'));
    if (!initialPosition.enabled) issues.push(makeIssue('/config/initial/positionId', 'CFG02_INITIAL_DISABLED', 'initial position must be enabled'));
  }

  let catchable = false;
  for (const population of Object.values(config.populations)) {
    if (population.positionId !== config.initial.positionId) continue;
    const species = config.species[population.speciesId];
    if (species === undefined || species.visibility !== 'NORMAL') continue;
    if (!(population.baseWeight > 0)) continue;
    if (!species.bands.some((band) => band.baseWeight > 0)) continue;
    if (!species.colors.some((color) => color.id === 'normal' && color.baseWeight > 0)) continue;
    if (free !== undefined && baitPreference(free, species, config.initial.regionId) > 0) catchable = true;
  }
  if (!catchable) issues.push(makeIssue('/config/initial/positionId', 'CFG02_NO_CATCHABLE_FISH', 'initial position needs a catchable normal fish with the free bait'));

  for (const [key, position] of Object.entries(config.positions)) {
    if (!position.enabled) continue;
    const hasPopulation = Object.values(config.populations).some((population) => population.positionId === key && population.baseWeight > 0);
    if (!hasPopulation) issues.push(makeIssue(`${P.positions(key)}`, 'CFG02_EMPTY_POOL', 'enabled position has no positive-weight population (permanent empty pool)'));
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

function checkCfg03(config: GameConfig, issues: ConfigIssue[]): void {
  for (const [key, species] of Object.entries(config.species)) {
    const speciesPath = P.species(key);
    const bands = species.bands;
    if (bands.length !== GRADES.length) {
      issues.push(makeIssue(`${speciesPath}/bands`, 'CFG03_BAND_COUNT', `expected ${GRADES.length} weight bands, got ${bands.length}`));
    } else {
      for (let index = 0; index < GRADES.length; index += 1) {
        if (bands[index]!.grade !== GRADES[index]) {
          issues.push(makeIssue(`${speciesPath}/bands/${index}/grade`, 'CFG03_BAND_ORDER', `expected grade ${GRADES[index]}`));
        }
      }
      if (bands[0]!.minG !== species.minWeightG) {
        issues.push(makeIssue(`${speciesPath}/bands/0/minG`, 'CFG03_BAND_RANGE', 'first band must start at species.minWeightG'));
      }
      for (let index = 1; index < bands.length; index += 1) {
        if (bands[index]!.minG !== bands[index - 1]!.maxG + 1) {
          issues.push(makeIssue(`${speciesPath}/bands/${index}/minG`, 'CFG03_BAND_GAP', 'weight bands must be contiguous'));
        }
      }
      if (bands[bands.length - 1]!.maxG !== species.maxWeightG) {
        issues.push(makeIssue(`${speciesPath}/bands/${bands.length - 1}/maxG`, 'CFG03_BAND_RANGE', 'last band must end at species.maxWeightG'));
      }
    }
    let totalWeight = 0;
    for (let index = 0; index < bands.length; index += 1) {
      const band = bands[index]!;
      if (band.minG > band.maxG) issues.push(makeIssue(`${speciesPath}/bands/${index}`, 'CFG03_BAND_RANGE', 'band minG must not exceed maxG'));
      if (!(band.shapeAlpha > 0)) issues.push(makeIssue(`${speciesPath}/bands/${index}/shapeAlpha`, 'CFG03_SHAPE_ALPHA', 'shapeAlpha must be positive'));
      if (band.baseWeight < 0) issues.push(makeIssue(`${speciesPath}/bands/${index}/baseWeight`, 'CFG03_NEGATIVE_WEIGHT', 'band weight must be non-negative'));
      totalWeight += band.baseWeight;
    }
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
    for (let index = 0; index < species.colors.length; index += 1) {
      const color = species.colors[index]!;
      if (color.baseWeight < 0) issues.push(makeIssue(`${speciesPath}/colors/${index}/baseWeight`, 'CFG03_NEGATIVE_WEIGHT', 'color weight must be non-negative'));
      if (color.priceMultiplier < 0) issues.push(makeIssue(`${speciesPath}/colors/${index}/priceMultiplier`, 'CFG03_NEGATIVE_WEIGHT', 'price multiplier must be non-negative'));
    }
  }

  for (const [key, population] of Object.entries(config.populations)) {
    for (const [grade, value] of Object.entries(population.gradeMultipliers)) {
      if (value !== undefined && value < 0) issues.push(makeIssue(`${P.populations(key)}/gradeMultipliers/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'grade multiplier must be non-negative'));
    }
    for (const [colorId, value] of Object.entries(population.colorMultipliers)) {
      if (value < 0) issues.push(makeIssue(`${P.populations(key)}/colorMultipliers/${colorId}`, 'CFG03_NEGATIVE_WEIGHT', 'color multiplier must be non-negative'));
    }
  }
  for (const [key, bait] of Object.entries(config.baits)) {
    const pref = bait.speciesPreference;
    if (pref.default < 0) issues.push(makeIssue(`/config/baits/${key}/speciesPreference/default`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    for (const [group, value] of Object.entries(pref.byDiet)) if (value < 0) issues.push(makeIssue(`/config/baits/${key}/speciesPreference/byDiet/${group}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    for (const [group, value] of Object.entries(pref.bySpecies)) if (value < 0) issues.push(makeIssue(`/config/baits/${key}/speciesPreference/bySpecies/${group}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    for (const [grade, value] of Object.entries(bait.weightPreference.defaultByGrade)) {
      if (value < 0) issues.push(makeIssue(`/config/baits/${key}/weightPreference/defaultByGrade/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'preference must be non-negative'));
    }
  }
  for (const [key, profile] of Object.entries(config.environment)) {
    for (const [field, factors] of [...Object.entries(profile.byDay), ...Object.entries(profile.byWeather)]) {
      const base = `/config/environment/${key}`;
      const path = hasOwn(profile.byDay, field) ? `${base}/byDay/${field}` : `${base}/byWeather/${field}`;
      if (factors.activity < 0) issues.push(makeIssue(`${path}/activity`, 'CFG03_NEGATIVE_WEIGHT', 'activity must be non-negative'));
      if (factors.speciesWeight < 0) issues.push(makeIssue(`${path}/speciesWeight`, 'CFG03_NEGATIVE_WEIGHT', 'species weight must be non-negative'));
      for (const [grade, value] of Object.entries(factors.grade)) {
        if (value !== undefined && value < 0) issues.push(makeIssue(`${path}/grade/${grade}`, 'CFG03_NEGATIVE_WEIGHT', 'grade weight must be non-negative'));
      }
      for (const [colorId, value] of Object.entries(factors.color)) {
        if (value < 0) issues.push(makeIssue(`${path}/color/${colorId}`, 'CFG03_NEGATIVE_WEIGHT', 'color weight must be non-negative'));
      }
    }
  }
}

function checkPiecewise(points: ReadonlyArray<{ x: number; y: number }>, path: string, issues: ConfigIssue[]): void {
  if (points.length === 0) {
    issues.push(makeIssue(path, 'CFG04_CURVE_EMPTY', 'piecewise curve must have points'));
    return;
  }
  for (let index = 1; index < points.length; index += 1) {
    if (!(points[index]!.x > points[index - 1]!.x)) {
      issues.push(makeIssue(`${path}/${index}/x`, 'CFG04_CURVE_ORDER', 'curve points must have strictly increasing x'));
    }
  }
}

function checkCfg04(config: GameConfig, issues: ConfigIssue[]): void {
  const timing = config.timing;
  const durations: Array<[string, { minRealMs: number; maxActiveMs: number; minWorkMs: number; maxWorkMs: number }]> = [
    ['cast', timing.cast], ['wait', timing.wait], ['fight', timing.fight], ['prepare', timing.prepare],
  ];
  for (const [name, bounds] of durations) {
    const path = `/config/timing/${name}`;
    if (bounds.minRealMs > bounds.maxActiveMs) issues.push(makeIssue(`${path}/minRealMs`, 'CFG04_DURATION_ORDER', 'minRealMs must not exceed maxActiveMs'));
    if (!(bounds.maxActiveMs > 0)) issues.push(makeIssue(`${path}/maxActiveMs`, 'CFG04_ZERO_DURATION', 'maxActiveMs must be positive'));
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
  if (timing.activity.min > timing.activity.max) issues.push(makeIssue('/config/timing/activity', 'CFG04_DURATION_ORDER', 'activity min must not exceed max'));
  if (!(timing.emptyTimeoutMs > 0)) issues.push(makeIssue('/config/timing/emptyTimeoutMs', 'CFG04_ZERO_DURATION', 'emptyTimeoutMs must be positive'));
  if (timing.emptyTimeoutMs > timing.wait.maxActiveMs) {
    issues.push(makeIssue('/config/timing/emptyTimeoutMs', 'CFG04_EMPTY_TIMEOUT', 'emptyTimeoutMs cannot exceed wait.maxActiveMs'));
  }
  if (natCmp(timing.maxRateMicro, '1000000') < 0) {
    issues.push(makeIssue('/config/timing/maxRateMicro', 'CFG04_RATE', 'maxRateMicro must be at least 1000000'));
  }

  const capture = config.capture;
  if (!(capture.forceReferenceN > 0)) issues.push(makeIssue('/config/capture/forceReferenceN', 'CFG04_PHYSICAL', 'forceReferenceN must be positive'));
  if (!(capture.strengthK > 0)) issues.push(makeIssue('/config/capture/strengthK', 'CFG04_PHYSICAL', 'strengthK must be positive'));
  if (capture.sustainProgress > capture.burstProgress) {
    issues.push(makeIssue('/config/capture/sustainProgress', 'CFG04_NODE_ORDER', 'sustain progress must not exceed burst progress'));
  }
  const range = (value: readonly [number, number], path: string): void => {
    if (!(value[0] <= value[1])) issues.push(makeIssue(path, 'CFG04_NODE_ORDER', 'node range must be ordered'));
  };
  range(capture.strengthNodeRange, '/config/capture/strengthNodeRange');
  range(capture.hookNodeRange, '/config/capture/hookNodeRange');

  for (const [key, species] of Object.entries(config.species)) {
    const base = P.species(key);
    checkPiecewise(species.combat.hookDifficulty.points, `${base}/combat/hookDifficulty/points`, issues);
    checkPiecewise(species.combat.errorDifficulty.points, `${base}/combat/errorDifficulty/points`, issues);
    checkPiecewise(species.combat.errorExtraForceN.points, `${base}/combat/errorExtraForceN/points`, issues);
    checkPiecewise(species.combat.fightBaseMs.points, `${base}/combat/fightBaseMs/points`, issues);
  }
  for (const [key, pity] of Object.entries(config.pity)) {
    checkPiecewise(pity.curve.points, `${P.pity(key)}/curve/points`, issues);
  }
}

function checkCfg05(config: GameConfig, sets: ConditionSets, issues: ConfigIssue[]): void {
  for (const root of conditionRoots(config)) {
    checkConditionBudget(root.root, root.path, issues);
    const walk = (node: Condition, path: string): void => {
      checkConditionRefs(node, path, config, sets, issues);
      for (const entry of conditionChildren(node)) {
        const childPath = typeof entry.key === 'number' ? `${path}/children/${entry.key}` : `${path}/${entry.key}`;
        if (isConditionNode(entry.child)) walk(entry.child, childPath);
      }
    };
    walk(root.root, root.path);
  }

  const regionCycle = findCycle(collectRegionEdges(config));
  if (regionCycle !== null) {
    issues.push(makeIssue('/config/regions', 'CFG05_UNLOCK_CYCLE', `region unlock cycle: ${regionCycle.join(' -> ')}`));
  }
  const rewardCycle = findCycle(collectRewardEdges(config));
  if (rewardCycle !== null) {
    issues.push(makeIssue('/config/rewards', 'CFG05_REWARD_CYCLE', `equipment conversion cycle: ${rewardCycle.join(' -> ')}`));
  }
}

function checkCfg06(config: GameConfig, issues: ConfigIssue[]): void {
  const phases = config.world.dayPhases;
  if (phases.length === 0) {
    issues.push(makeIssue('/config/world/dayPhases', 'CFG06_DAY_PHASES', 'day phases must not be empty'));
  } else {
    for (let index = 0; index < phases.length; index += 1) {
      const phase = phases[index]!;
      if (phase.startMinute >= phase.endMinute) issues.push(makeIssue(`/config/world/dayPhases/${index}`, 'CFG06_DAY_PHASE_RANGE', 'startMinute must be less than endMinute'));
      if (index === 0 && phase.startMinute !== 0) issues.push(makeIssue(`/config/world/dayPhases/${index}/startMinute`, 'CFG06_DAY_PHASE_GAP', 'first phase must start at 0'));
      if (index > 0 && phase.startMinute !== phases[index - 1]!.endMinute) {
        issues.push(makeIssue(`/config/world/dayPhases/${index}/startMinute`, 'CFG06_DAY_PHASE_GAP', 'day phases must be contiguous'));
      }
    }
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
    if (Object.keys(profile.transitions).length === 0) issues.push(makeIssue(`${path}/transitions`, 'CFG06_WEATHER_TRANSITIONS', 'transitions are required'));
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

function checkChain(
  dict: Dict<{ id: string; previousId?: string; capacity: number; costGold: string }>,
  rootId: string,
  rootPath: string,
  label: string,
  issues: ConfigIssue[]
): void {
  const entries = Object.entries(dict);
  const roots = entries.filter(([, tier]) => tier.previousId === undefined);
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
    if (count > 1) issues.push(makeIssue(`${rootPath.replace(/\/[^/]+$/, '')}/${key}`, 'CFG07_CHAIN_FORK', `${label} chain must not fork at ${key}`));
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
        issues.push(makeIssue(`${rootPath.replace(/\/[^/]+$/, '')}/${child.id}/capacity`, 'CFG07_CHAIN_CAPACITY', `${label} capacity must strictly increase`));
      }
      current = child;
    }
  }
  for (const [key, tier] of entries) {
    if (!visited.has(tier.id)) {
      issues.push(makeIssue(`${rootPath.replace(/\/[^/]+$/, '')}/${key}`, 'CFG07_CHAIN_UNREACHABLE', `${label} tier is not reachable from the chain root`));
    }
  }
}

function checkCfg07(config: GameConfig, issues: ConfigIssue[]): void {
  const seenOffers = new Map<string, string>();
  for (const [key, offer] of Object.entries(config.offers) as Array<[string, ShopOffer]>) {
    const path = P.offers(key);
    if (!(natToBigInt(offer.priceGold) > 0n)) issues.push(makeIssue(`${path}/priceGold`, 'CFG07_PRICE', 'offer price must be positive'));
    const itemKey = `${offer.scopeRegionId ?? '*'}|${offer.item.kind}|${offer.item.id}`;
    const previous = seenOffers.get(itemKey);
    if (previous !== undefined) issues.push(makeIssue(path, 'CFG07_DUPLICATE_OFFER', `duplicate offer for ${offer.item.kind} ${offer.item.id}`));
    seenOffers.set(itemKey, key);
    if (offer.item.kind === 'BAIT') {
      const bait = config.baits[offer.item.id];
      if (bait !== undefined && bait.kind === 'CONSUMABLE') {
        if (offer.priceGold !== bait.referenceGold) {
          issues.push(makeIssue(`${path}/priceGold`, 'CFG07_REFERENCE_PRICE', 'consumable offer price must equal bait.referenceGold'));
        }
      }
    }
  }
  for (const [key, bait] of Object.entries(config.baits) as Array<[string, BaitDef]>) {
    if (bait.kind === 'CONSUMABLE' && !(natToBigInt(bait.referenceGold) > 0n)) {
      issues.push(makeIssue(`/config/baits/${key}/referenceGold`, 'CFG07_PRICE', 'consumable referenceGold must be positive'));
    }
  }
  checkChain(config.warehouse, config.initial.warehouseTierId, '/config/initial/warehouseTierId', 'warehouse', issues);
  checkChain(config.slots, config.initial.slotTierId, '/config/initial/slotTierId', 'slot', issues);
}

function checkCfg08(config: GameConfig, issues: ConfigIssue[]): void {
  const tiers = config.offline.tiers;
  if (tiers.length === 0) {
    issues.push(makeIssue('/config/offline/tiers', 'CFG08_OFFLINE_TIERS', 'offline tiers must not be empty'));
  } else {
    if (tiers[0]!.minLevel !== '1') issues.push(makeIssue('/config/offline/tiers/0/minLevel', 'CFG08_OFFLINE_START', 'first tier must start at level 1'));
    if (tiers[0]!.allowanceMs !== INITIAL_ALLOWANCE_MS) {
      issues.push(makeIssue('/config/offline/tiers/0/allowanceMs', 'CFG08_OFFLINE_START', `first tier allowance must be ${INITIAL_ALLOWANCE_MS}`));
    }
    for (let index = 0; index < tiers.length; index += 1) {
      const tier = tiers[index]!;
      if (!(tier.allowanceMs > 0)) issues.push(makeIssue(`/config/offline/tiers/${index}/allowanceMs`, 'CFG08_OFFLINE_RANGE', 'allowance must be positive'));
      if (index > 0) {
        if (natCmp(tier.minLevel, tiers[index - 1]!.minLevel) <= 0) {
          issues.push(makeIssue(`/config/offline/tiers/${index}/minLevel`, 'CFG08_OFFLINE_ORDER', 'tier levels must increase'));
        }
        if (tier.allowanceMs < tiers[index - 1]!.allowanceMs) {
          issues.push(makeIssue(`/config/offline/tiers/${index}/allowanceMs`, 'CFG08_OFFLINE_ORDER', 'allowance must not decrease'));
        }
      }
    }
    if (config.offline.maxMs !== MAX_ALLOWANCE_MS) {
      issues.push(makeIssue('/config/offline/maxMs', 'CFG08_OFFLINE_MAX', `maxMs must be ${MAX_ALLOWANCE_MS}`));
    }
    if (tiers[tiers.length - 1]!.allowanceMs !== MAX_ALLOWANCE_MS) {
      issues.push(makeIssue(`/config/offline/tiers/${tiers.length - 1}/allowanceMs`, 'CFG08_OFFLINE_MAX', 'last tier must reach maxMs'));
    }
  }

  const ads = config.ads;
  if (!(ads.speedMultiplier >= 1)) issues.push(makeIssue('/config/ads/speedMultiplier', 'CFG08_AD_SPEED', 'speedMultiplier must be >= 1'));
  if (!(ads.speedDurationMs > 0)) issues.push(makeIssue('/config/ads/speedDurationMs', 'CFG08_AD_DURATION', 'speed duration must be positive'));
  if (!(ads.extensionMs > 0)) issues.push(makeIssue('/config/ads/extensionMs', 'CFG08_AD_EXTENSION', 'extension must be positive'));
  if (ads.extensionMs > MAX_ALLOWANCE_MS - INITIAL_ALLOWANCE_MS) {
    issues.push(makeIssue('/config/ads/extensionMs', 'CFG08_AD_EXTENSION_CAP', 'extension cannot exceed the remaining allowance cap'));
  }
  if (!(ads.goldClaimWindowMs > 0)) issues.push(makeIssue('/config/ads/goldClaimWindowMs', 'CFG08_AD_WINDOW', 'gold claim window must be positive'));
  if (!(ads.requestTimeoutMs > 0)) issues.push(makeIssue('/config/ads/requestTimeoutMs', 'CFG08_AD_TIMEOUT', 'request timeout must be positive'));
  for (const [group, supply] of Object.entries(ads.baitSupply)) {
    if (supply.dailyLimit !== 1) {
      issues.push(makeIssue(`/config/ads/baitSupply/${group}/dailyLimit`, 'CFG08_BAIT_DAILY_LIMIT', 'advanced bait supply groups must use dailyLimit 1'));
    }
  }
  for (const [key, bait] of Object.entries(config.baits)) {
    if (bait.adSupplyTier === undefined) continue;
    if (bait.kind === 'FREE') issues.push(makeIssue(`/config/baits/${key}/adSupplyTier`, 'CFG08_FREE_BAIT_AD', 'free bait cannot be supplied by ads'));
    if (config.ads.baitSupply[bait.adSupplyTier] === undefined) {
      issues.push(makeIssue(`/config/baits/${key}/adSupplyTier`, 'REF_MISSING', `ad supply tier ${JSON.stringify(bait.adSupplyTier)} is not defined`));
    }
  }
  if (ads.quotaTimezoneOffsetMinutes !== QUOTA_TIMEZONE_UTC8) {
    issues.push(makeIssue('/config/ads/quotaTimezoneOffsetMinutes', 'CFG08_TIMEZONE', 'business day must use fixed UTC+8 (480)'));
  }
}

function checkCfg09(config: GameConfig, issues: ConfigIssue[]): void {
  const economy = config.economy;
  const initial = natToBigInt(economy.resetInitialGold);
  const cap = natToBigInt(economy.resetCapGold);
  if (initial <= 0n) issues.push(makeIssue('/config/economy/resetInitialGold', 'CFG09_RESET', 'reset initial gold must be positive'));
  if (cap < initial) issues.push(makeIssue('/config/economy/resetCapGold', 'CFG09_RESET', 'reset cap must be at least the initial cost'));
  if (!Number.isSafeInteger(economy.resetMultiplier) || economy.resetMultiplier < 2) {
    issues.push(makeIssue('/config/economy/resetMultiplier', 'CFG09_RESET_MULTIPLIER', 'reset multiplier must be a safe integer >= 2'));
  }
  const growth = config.growth;
  if (!(growth.recordAbsoluteThresholdG > 0)) issues.push(makeIssue('/config/growth/recordAbsoluteThresholdG', 'CFG09_GROWTH', 'record threshold must be positive'));
  if (!(growth.maxLevelUpsPerTransaction > 0)) issues.push(makeIssue('/config/growth/maxLevelUpsPerTransaction', 'CFG09_GROWTH', 'max level ups must be positive'));
}

function checkCfg10(config: GameConfig, issues: ConfigIssue[]): void {
  for (const [key, species] of Object.entries(config.species)) {
    const points = species.aquariumSpace.points;
    const path = `${P.species(key)}/aquariumSpace/points`;
    if (points.length === 0) issues.push(makeIssue(path, 'CFG10_AQUARIUM_SPACE', 'aquarium space curve must not be empty'));
    for (let index = 0; index < points.length; index += 1) {
      if (!(points[index]!.y > 0)) issues.push(makeIssue(`${path}/${index}/y`, 'CFG10_AQUARIUM_SPACE', 'aquarium space must be positive'));
      if (index > 0 && points[index]!.y < points[index - 1]!.y) {
        issues.push(makeIssue(`${path}/${index}/y`, 'CFG10_AQUARIUM_SPACE', 'aquarium space must not decrease with weight'));
      }
    }
  }

  const edges = new Map<string, string[]>();
  for (const [key, tank] of Object.entries(config.tanks) as Array<[string, TankType]>) {
    edges.set(key, [...tank.upgradeFromIds]);
  }
  const cycle = findCycle(edges);
  if (cycle !== null) issues.push(makeIssue('/config/tanks', 'CFG10_TANK_CYCLE', `tank upgrade cycle: ${cycle.join(' -> ')}`));
  for (const [key, tank] of Object.entries(config.tanks) as Array<[string, TankType]>) {
    for (const sourceId of tank.upgradeFromIds) {
      const source = config.tanks[sourceId];
      if (source === undefined) continue;
      const path = `${P.tanks(key)}/upgradeFromIds`;
      if (natToBigInt(tank.spaceUnits) < natToBigInt(source.spaceUnits)) {
        issues.push(makeIssue(path, 'CFG10_TANK_DOWNGRADE', 'upgraded tank must not reduce space'));
      }
      if (tank.maxWeightG < source.maxWeightG) {
        issues.push(makeIssue(path, 'CFG10_TANK_DOWNGRADE', 'upgraded tank must not reduce max weight'));
      }
      if (tank.waterType !== source.waterType) {
        issues.push(makeIssue(path, 'CFG10_TANK_WATER', 'tank upgrade must keep the same water type'));
      }
    }
  }

  const groups = new Map<string, number[]>();
  for (const [key, achievement] of Object.entries(config.achievements) as Array<[string, AchievementDef]>) {
    const path = P.achievements(key);
    if (achievement.stageGroup === undefined) {
      if (achievement.stageOrder !== undefined) issues.push(makeIssue(`${path}/stageOrder`, 'CFG10_ACHIEVEMENT_STAGE', 'stageOrder requires stageGroup'));
      continue;
    }
    if (achievement.stageOrder === undefined) {
      issues.push(makeIssue(`${path}/stageOrder`, 'CFG10_ACHIEVEMENT_STAGE', 'stageGroup requires stageOrder'));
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
        issues.push(makeIssue('/config/achievements', 'CFG10_ACHIEVEMENT_STAGE', `stage orders in group ${group} must be 0..n-1`));
        break;
      }
    }
  }

  for (const [key, pity] of Object.entries(config.pity) as Array<[string, PityDef]>) {
    const path = P.pity(key);
    if (pity.targetDiscoveryId !== undefined && pity.targetEquipmentId !== undefined) {
      issues.push(makeIssue(path, 'CFG10_PITY_TARGET', 'pity may target only one discovery or equipment'));
    }
    if (pity.targetEquipmentId !== undefined) {
      const rod = config.rods[pity.targetEquipmentId];
      if (rod !== undefined && !rod.isSpecial) issues.push(makeIssue(`${path}/targetEquipmentId`, 'CFG10_PITY_TARGET', 'pity equipment target must be a special rod'));
    }
    if (pity.targetDiscoveryId === undefined && pity.targetEquipmentId === undefined) {
      issues.push(makeIssue(path, 'CFG10_PITY_TARGET', 'pity must define a discovery or equipment target'));
    }
  }
}

/** Full semantic validation for a shape-valid GameConfig. */
export function validateSemantics(config: GameConfig): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const sets = collectConditionSets(config);
  checkIdsAndRefs(config, sets, issues);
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
