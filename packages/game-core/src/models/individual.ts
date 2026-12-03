import type { Candidate, CoreApi, DeepReadonly, WeightBand } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';
import { weightDraw } from '../math/draw.ts';
import { assertSafeMs } from '../time/work.ts';
import { modelModifiers, referencedPopulation } from './model-environment.ts';
import { configFault, nonnegative, positive, proportion, requiredDef } from './invariants.ts';
import { GRADES } from './distribution-math.ts';

const U53 = 2 ** 53;

export function sampleWeightG(a: number, b: number, alpha: number, u: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 1 || b < a) {
    throw configFault('weight band must have positive safe integer endpoints in order');
  }
  positive(alpha, 'weight shape');
  const j = u * U53;
  if (!Number.isSafeInteger(j) || j < 0 || j >= U53) throw invalidArgument('weight draw must be on the U53 lattice');
  const n = b - a + 1;
  const index = alpha === 1
    ? Number((BigInt(n) * BigInt(j)) >> 53n)
    : Math.min(n - 1, Math.max(0, Math.floor(n * Math.pow(u, alpha))));
  return a + index;
}

function distinct<T>(items: readonly T[], key: (item: T) => string, label: string): Map<string, T> {
  if (!Array.isArray(items)) throw invalidArgument(`missing ${label}`);
  const byId = new Map<string, T>();
  for (const item of items) {
    if (!item || typeof item !== 'object') throw invalidArgument(`invalid ${label} entry`);
    const id = key(item);
    if (byId.has(id)) throw invalidArgument(`duplicate ${label}: ${id}`);
    byId.set(id, item);
  }
  return byId;
}

export const individual: CoreApi['individual'] = (candidate, draws, id, at, ctx) => {
  if (!candidate || !draws || typeof id !== 'string' || id.length === 0) throw invalidArgument('invalid individual input');
  assertSafeMs(at, 'bite time');
  const { config, environment } = ctx;
  const modifiers = modelModifiers(ctx);
  const pop = referencedPopulation(config, environment, modifiers, candidate.populationId);
  if (pop.speciesId !== candidate.speciesId) throw configFault('candidate species does not match its population');
  const species = requiredDef(config.species, pop.speciesId, 'candidate species');
  const region = requiredDef(config.regions, environment.regionId, 'candidate region');
  if (species.waterType !== region.waterType) throw configFault('candidate species water type differs from region');
  positive(candidate.weight, 'candidate weight');
  proportion(candidate.probability, 'candidate probability');

  const grades = distinct(candidate.grades, ({ grade }) => grade, 'candidate grade');
  const bands = new Map(species.bands.map((band) => [band.grade, band]));
  for (const [grade, choice] of grades) {
    if (!GRADES.some((known) => known === grade) || !species.bands.some((band) => band.grade === grade)) {
      throw configFault(`invalid candidate grade: ${grade}`);
    }
    nonnegative(choice.weight, 'candidate grade weight');
  }
  const orderedGrades = GRADES.flatMap((grade) => {
    const choice = grades.get(grade);
    const band = bands.get(grade);
    return choice && band ? [{ id: grade, weight: choice.weight, value: band }] : [];
  });
  const grade = weightDraw<DeepReadonly<WeightBand>>(orderedGrades, draws.grade, 'GIVEN')?.value;
  if (!grade) throw invalidArgument('candidate has no positive grade');
  const weightG = sampleWeightG(grade.minG, grade.maxG, grade.shapeAlpha, draws.weight);

  const colors = distinct(candidate.colors, (color) => color.id, 'candidate color');
  const colorChoices = [...colors.values()].map((color: Candidate['colors'][number]) => {
    if (!species.colors.some(({ id }) => id === color.id)) throw configFault(`invalid candidate color: ${color.id}`);
    return { id: color.id, weight: proportion(color.probability, 'candidate color probability'), value: color.id };
  });
  if (!(colors.get('normal')?.probability! > 0)) throw configFault('candidate has no positive normal color');
  const color = weightDraw(colorChoices, draws.color);
  if (!color) throw invalidArgument('candidate has no positive color');
  return {
    id, speciesId: species.id, populationId: pop.id, weightG, grade: grade.grade, colorId: color.value, biteAt: at,
    environment: { ...environment, activeEvents: [...environment.activeEvents] },
  };
};
