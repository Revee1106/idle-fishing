import type {
  BaitDef, Bounds, Candidate, CoreApi, DeepReadonly, EnvFactors, Grade, PopulationDef, SpeciesDef,
} from '@idle-fishing/contracts';
import { numericLimit } from '../faults.ts';
import { evaluatePopulationCondition } from './conditions.ts';
import { modelModifiers, populationsAt, type ResolvedModifier } from './model-environment.ts';
import { configFault, lockedPosition, lockedVersion, nonnegative, own, proportion, requiredDef } from './invariants.ts';
import { GRADES, luckMultiplier, maxScaled, minMax, probabilities, product } from './distribution-math.ts';

type Population = DeepReadonly<PopulationDef>;
type Species = DeepReadonly<SpeciesDef>;
type Bait = DeepReadonly<BaitDef>;
type Factor = DeepReadonly<EnvFactors> | undefined;
type Channel = 'ACTIVITY' | 'SPECIES_WEIGHT' | 'GRADE_WEIGHT' | 'COLOR_WEIGHT';

function modifiersFor(pop: Population, modifiers: readonly ResolvedModifier[]) {
  return modifiers.filter((modifier) => modifier.channel !== 'TEMP_POPULATION' &&
    (modifier.positionId === undefined || modifier.positionId === pop.positionId) &&
    (modifier.speciesId === undefined || modifier.speciesId === pop.speciesId));
}

function channelFactor(
  channel: Channel, day: Factor, weather: Factor, events: ReturnType<typeof modifiersFor>,
  bounds: Readonly<Bounds>, grade?: Grade, colorId?: string,
): number {
  function factor(current: Factor): number {
    if (current === undefined) return 1;
    switch (channel) {
      case 'ACTIVITY': return current.activity;
      case 'SPECIES_WEIGHT': return current.speciesWeight;
      case 'GRADE_WEIGHT': return own(current.grade, grade!) ?? 1;
      case 'COLOR_WEIGHT': return own(current.color, colorId!) ?? 1;
    }
  }
  const values = [factor(day), factor(weather)];
  for (const event of events) {
    if (event.channel === channel &&
        (event.channel !== 'GRADE_WEIGHT' || grade === event.grade) &&
        (event.channel !== 'COLOR_WEIGHT' || colorId === event.colorId)) values.push(event.factor);
  }
  const value = product(values, channel);
  return value === 0 ? 0 : minMax(value, bounds);
}

export function baitSpeciesPreference(bait: Bait, regionId: string, species: Species): number {
  const prefs = bait.speciesPreference;
  const regional = own(prefs.byRegionSpecies, regionId);
  return (regional === undefined ? undefined : own(regional, species.id))
    ?? own(prefs.bySpecies, species.id) ?? own(prefs.byDiet, species.diet) ?? prefs.default;
}

function activityAverage(entries: readonly { activity: number; baseWeight: number }[]): number {
  const maxActivity = entries.reduce((max, { activity }) => Math.max(max, activity), 0);
  if (maxActivity === 0) return 0;
  const rawWeight = entries.reduce((sum, entry) => sum + entry.baseWeight, 0);
  const rawSum = entries.reduce((sum, entry) => sum + entry.baseWeight * entry.activity, 0);
  if (rawSum > 0 && Number.isFinite(rawSum) && Number.isFinite(rawWeight)) return rawSum / rawWeight;

  const { scaled, total } = maxScaled(entries.map(({ baseWeight }) => baseWeight));
  const sum = entries.reduce((acc, { activity }, i) => acc + scaled[i] * (activity / maxActivity), 0);
  return sum / total * maxActivity;
}

function requireNormalProbability(probability: number, populationId: string): void {
  if (!Number.isFinite(probability) || probability <= 0) {
    throw numericLimit(`normal color probability is not representable: ${populationId}`);
  }
}

export const distribution: CoreApi['distribution'] = (cast, ctx, conditionState) => {
  const { config, environment } = ctx;
  lockedVersion(cast, config);
  const position = lockedPosition(cast.selection, config);
  const region = requiredDef(config.regions, position.regionId, 'cast region');
  if (environment?.regionId !== region.id) throw configFault('cast and environment regions differ');
  const modifiers = modelModifiers(ctx);
  const bait = requiredDef(config.baits, cast.selection.baitId, 'cast bait');
  requiredDef(config.rods, cast.selection.rodId, 'cast rod');
  const line = requiredDef(config.lines, cast.selection.lineId, 'cast line');
  const stealth = proportion(line.stealth, 'line stealth');
  const maxLoss = proportion(config.probability.stealthMaxLoss, 'stealth maximum loss');
  const luck = cast.stats.luck;
  const rules = config.probability;
  const candidates: Candidate[] = [];
  const activities: { activity: number; baseWeight: number }[] = [];

  for (const pop of populationsAt(config, position.id, modifiers)) {
    const species = requiredDef(config.species, pop.speciesId, 'population species');
    if (species.waterType !== region.waterType) throw configFault('population water type differs from cast region');
    if (!evaluatePopulationCondition(pop.eligibility, cast, environment, conditionState, config) ||
        nonnegative(pop.baseWeight, 'population weight') === 0) continue;
    const profile = requiredDef(config.environment, pop.environmentProfileId, 'population environment profile');
    const day = own(profile.byDay, environment.dayPhaseId);
    const weather = own(profile.byWeather, environment.weatherId);
    const events = modifiersFor(pop, modifiers);
    if (day?.prohibited || weather?.prohibited || events.some(({ channel }) => channel === 'PROHIBIT')) continue;
    const baitPreference = nonnegative(baitSpeciesPreference(bait, region.id, species), 'bait species preference');
    if (baitPreference === 0) continue;
    const speciesEnv = channelFactor('SPECIES_WEIGHT', day, weather, events, rules.speciesBounds);
    if (speciesEnv === 0) continue;

    const grades: Candidate['grades'] = [];
    const baitGrades = own(bait.weightPreference.bySpeciesGrade, species.id);
    for (const grade of GRADES) {
      const band = species.bands.find((item) => item.grade === grade);
      if (band === undefined) continue;
      const env = channelFactor('GRADE_WEIGHT', day, weather, events, rules.gradeBounds, grade);
      const preference = (baitGrades && own(baitGrades, grade)) ?? bait.weightPreference.defaultByGrade[grade];
      const factors = [band.baseWeight, own(pop.gradeMultipliers, grade) ?? 1, preference, env];
      if (factors.includes(0)) continue;
      const weight = product([...factors, luckMultiplier(luck, rules.gradeLuck[grade])], 'grade weight');
      if (weight > 0) grades.push({ grade, weight });
    }
    if (grades.length === 0) continue;

    const H = 1 - maxLoss * proportion(species.wariness, 'species wariness') * (1 - stealth);
    if (H === 0) continue;
    const weight = product([pop.baseWeight, baitPreference, H, speciesEnv,
      luckMultiplier(luck, rules.speciesLuck[species.rarity])], 'species weight');

    const colorWeights = [...species.colors].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map((color) => {
      const env = channelFactor('COLOR_WEIGHT', day, weather, events, rules.colorBounds, undefined, color.id);
      const curve = own(rules.colorLuck, color.id);
      const factors = [color.baseWeight, own(pop.colorMultipliers, color.id) ?? 1, env];
      const weight = product(factors.includes(0) || color.id === 'normal' || curve === undefined
        ? factors : [...factors, luckMultiplier(luck, curve)], 'color weight');
      return { id: color.id, weight };
    });
    const normalIndex = colorWeights.findIndex(({ id }) => id === 'normal');
    if (normalIndex === -1 || !(colorWeights[normalIndex].weight > 0)) {
      throw configFault(`normal color must remain positive: ${pop.id}`);
    }
    const colorProbabilities = probabilities(colorWeights.map(({ weight }) => weight));
    requireNormalProbability(colorProbabilities[normalIndex], pop.id);
    const colors = colorWeights.map(({ id }, i) => ({ id, probability: colorProbabilities[i] }));
    const special = colors.reduce((sum, color) => color.id === 'normal' ? sum : sum + color.probability, 0);
    const cap = proportion(rules.specialColorCap, 'special color cap');
    if (special > cap) {
      for (const color of colors) {
        color.probability = color.id === 'normal' ? 1 - cap : color.probability * (cap / special);
      }
    }
    requireNormalProbability(colors[normalIndex].probability, pop.id);
    candidates.push({ populationId: pop.id, speciesId: species.id, weight, probability: 0, grades, colors });
    const activityEnv = channelFactor('ACTIVITY', day, weather, events, rules.activityBounds);
    const activity = product([species.baseActivity, pop.activityMultiplier, activityEnv], 'population activity');
    activities.push({ activity, baseWeight: pop.baseWeight });
  }

  if (candidates.length === 0) return { empty: true, activity: 0, candidates };
  const speciesProbabilities = probabilities(candidates.map(({ weight }) => weight));
  candidates.forEach((candidate, i) => { candidate.probability = speciesProbabilities[i]; });
  const activity = activityAverage(activities);
  return { empty: false, activity: activity === 0 ? 0 : minMax(activity, rules.activityBounds), candidates };
};
