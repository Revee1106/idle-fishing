// B-D02: shadow prototype of the fight work upper bound (ISS-009). Not production code.
// Scheme A: drop the physics filter, every reachable species contributes its full totalWork.
// Scheme B: per physics class, bound by the latest mandatory termination node
//   (pass -> COMPLETE, SUSTAIN fails -> SUSTAIN node, only BURST fails -> BURST node).
// Imported by run-fight.ts and run-perf-fight.ts.
import type { GameConfig, LineDef, RodDef, SpeciesDef } from '@idle-fishing/contracts';
import { isPermanentlyUnsatisfiable, maxPiecewiseYInRange, piecewiseYAt, requiredWorkMicro } from './shadow/semantics.ts';

export const MICRO = 1_000_000n;
type Bounds = GameConfig['timing']['fight'];
type Points = ReadonlyArray<{ x: number; y: number }>;

export interface SpeciesInput {
  minWeightG: number;
  maxWeightG: number;
  referenceG: number;
  sustainN: number;
  burstExtraN: number;
  sustainExponent: number;
  burstExponent: number;
  points: Points;
}

export interface PathInput {
  rodCapacityN: number;
  reelEfficiency: number;
  lineCapacityN: number;
  burstBuffer: number;
  requiredLineM: number;
  reelOperationMs: number;
  reelBaseMps: number;
  fight: Bounds;
  sustainProgress: number;
  burstProgress: number;
  species: SpeciesInput;
}

export type ClassKind = 'COMPLETE' | 'BURST' | 'SUSTAIN' | 'NONFINITE';

export interface ClassBound {
  kind: ClassKind;
  minW: number;
  maxW: number;
  extraMs: number;
  totalMicro: bigint | null;
  nodeMicro: bigint | null;
}

export interface PathBound {
  basicMs: number;
  cap: number;
  binding: 'ROD' | 'LINE';
  wB: number; // first gram whose Fpeak > cap (maxW+1 if none)
  wS: number; // first gram whose Fs > cap
  wInf: number; // first gram whose load is non-finite
  classes: ClassBound[];
  boundMicro: bigint | null;
  boundKind: ClassKind | 'EMPTY';
  loadEvals: number;
}

export function speciesInput(species: SpeciesDef): SpeciesInput {
  const c = species.combat;
  return {
    minWeightG: species.minWeightG,
    maxWeightG: species.maxWeightG,
    referenceG: c.referenceG ?? species.referenceG,
    sustainN: c.sustainN,
    burstExtraN: c.burstExtraN,
    sustainExponent: c.sustainExponent,
    burstExponent: c.burstExponent,
    points: c.fightBaseMs.points,
  };
}

/** Same float expression as the shadow maxFightBaseMs basic term. */
export function basicMsOf(p: Pick<PathInput, 'reelOperationMs' | 'requiredLineM' | 'reelBaseMps' | 'reelEfficiency'>): number {
  return Math.max(1, (p.reelOperationMs + (1000 * p.requiredLineM) / p.reelBaseMps) / p.reelEfficiency);
}

/** Same float expression order as physicsOk. */
export function loadsAt(s: SpeciesInput, burstBuffer: number, w: number): { sustain: number; peak: number } {
  const ratio = w / s.referenceG;
  const sustain = s.sustainN * Math.pow(ratio, s.sustainExponent);
  const burst = s.burstExtraN * Math.pow(ratio, s.burstExponent);
  return { sustain, peak: sustain + burst * (1 - burstBuffer) };
}

/** Doc 16 §7 progress quantization assumption: q = round(p * 1e6). */
export function quantProgress(p: number): bigint {
  return BigInt(Math.round(p * 1_000_000));
}

export function nodeMicro(total: bigint, q: bigint): bigint {
  return (total * q) / MICRO;
}

/** Smallest w in [lo, hi] with pred(w) true, or hi + 1. pred must be monotone (false...true). */
function firstTrue(lo: number, hi: number, pred: (w: number) => boolean): number {
  let a = lo;
  let b = hi + 1;
  while (a < b) {
    const mid = a + Math.floor((b - a) / 2);
    if (pred(mid)) b = mid;
    else a = mid + 1;
  }
  return a;
}

export function pathBound(p: PathInput): PathBound {
  const s = p.species;
  const cap = Math.min(p.rodCapacityN, p.lineCapacityN);
  const binding: 'ROD' | 'LINE' = p.rodCapacityN < p.lineCapacityN ? 'ROD' : 'LINE';
  const basic = basicMsOf(p);
  const lo = s.minWeightG;
  const hi = s.maxWeightG;
  let evals = 0;
  if (!(lo <= hi)) {
    return { basicMs: basic, cap, binding, wB: lo, wS: lo, wInf: lo, classes: [], boundMicro: 0n, boundKind: 'EMPTY', loadEvals: 0 };
  }
  const valid = s.referenceG > 0 && lo > 0 && p.rodCapacityN > 0 && p.lineCapacityN > 0;
  let wInf = lo;
  let wS = lo;
  let wB = lo;
  if (valid) {
    const at = (w: number) => {
      evals += 1;
      return loadsAt(s, p.burstBuffer, w);
    };
    wInf = firstTrue(lo, hi, (w) => {
      const l = at(w);
      return !Number.isFinite(l.sustain) || !Number.isFinite(l.peak);
    });
    wS = firstTrue(lo, wInf - 1, (w) => at(w).sustain > cap);
    wB = firstTrue(lo, wS - 1, (w) => at(w).peak > cap);
  }
  const qS = quantProgress(p.sustainProgress);
  const qB = quantProgress(p.burstProgress);
  const classes: ClassBound[] = [];
  const add = (kind: ClassKind, a: number, b: number) => {
    if (a > b) return;
    const extraMs = maxPiecewiseYInRange(s.points, a, b);
    const totalMicro = requiredWorkMicro(basic + extraMs, p.fight);
    let node: bigint | null = null;
    if (totalMicro !== null) {
      if (kind === 'BURST') node = nodeMicro(totalMicro, qB);
      else if (kind === 'SUSTAIN') {
        // Both mandatory nodes fail; the earlier position terminates (SUSTAIN first on a tie).
        const ns = nodeMicro(totalMicro, qS);
        const nb = nodeMicro(totalMicro, qB);
        node = ns <= nb ? ns : nb;
      } else node = totalMicro; // COMPLETE, or NONFINITE bounded conservatively by totalWork
    }
    classes.push({ kind, minW: a, maxW: b, extraMs, totalMicro, nodeMicro: node });
  };
  add('COMPLETE', lo, wB - 1);
  add('BURST', wB, wS - 1);
  add('SUSTAIN', wS, wInf - 1);
  add('NONFINITE', wInf, hi);
  let bound: bigint | null = 0n;
  let kind: ClassKind | 'EMPTY' = 'EMPTY';
  for (const c of classes) {
    if (c.nodeMicro === null) {
      bound = null;
      kind = c.kind;
      break;
    }
    if (bound !== null && (kind === 'EMPTY' || c.nodeMicro > bound)) {
      bound = c.nodeMicro;
      kind = c.kind;
    }
  }
  return { basicMs: basic, cap, binding, wB, wS, wInf, classes, boundMicro: bound, boundKind: kind, loadEvals: evals };
}

/** Experiment only: enumerate every gram (the scheme B binary search must agree with this). */
export function pathBoundBrute(p: PathInput): { boundMicro: bigint | null; kind: ClassKind | 'EMPTY'; argW: number | null } {
  const s = p.species;
  const cap = Math.min(p.rodCapacityN, p.lineCapacityN);
  const basic = basicMsOf(p);
  const qS = quantProgress(p.sustainProgress);
  const qB = quantProgress(p.burstProgress);
  let best: bigint | null = 0n;
  let kind: ClassKind | 'EMPTY' = 'EMPTY';
  let argW: number | null = null;
  for (let w = s.minWeightG; w <= s.maxWeightG; w += 1) {
    const l = loadsAt(s, p.burstBuffer, w);
    const total = requiredWorkMicro(basic + Math.max(0, piecewiseYAt(s.points, w)), p.fight);
    if (total === null) return { boundMicro: null, kind: 'NONFINITE', argW: w };
    let k: ClassKind;
    let n: bigint;
    if (!Number.isFinite(l.sustain) || !Number.isFinite(l.peak)) {
      k = 'NONFINITE';
      n = total;
    } else if (l.sustain > cap) {
      k = 'SUSTAIN';
      const ns = nodeMicro(total, qS);
      const nb = nodeMicro(total, qB);
      n = ns <= nb ? ns : nb;
    } else if (l.peak > cap) {
      k = 'BURST';
      n = nodeMicro(total, qB);
    } else {
      k = 'COMPLETE';
      n = total;
    }
    if (kind === 'EMPTY' || n > best!) {
      best = n;
      kind = k;
      argW = w;
    }
  }
  return { boundMicro: best, kind, argW };
}

/** Same reachability as the shadow maxFightBaseMs (permanently unsatisfiable populations stay excluded). */
export function reachableSpecies(config: GameConfig): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const addSpecies = (positionId: string, speciesId: string): void => {
    const species = config.species[speciesId];
    if (species === undefined || !(species.baseActivity > 0)) return;
    const set = out.get(positionId) ?? new Set<string>();
    set.add(speciesId);
    out.set(positionId, set);
  };
  for (const population of Object.values(config.populations)) {
    if (population.baseWeight > 0 && population.activityMultiplier > 0 && !isPermanentlyUnsatisfiable(config, population.eligibility)) {
      addSpecies(population.positionId, population.speciesId);
    }
  }
  for (const event of Object.values(config.events)) {
    if (event.category !== 'ENVIRONMENT') continue;
    for (const modifier of event.modifiers) {
      if (modifier.channel !== 'TEMP_POPULATION') continue;
      const pop = modifier.population;
      if (pop.baseWeight > 0 && pop.activityMultiplier > 0 && !isPermanentlyUnsatisfiable(config, pop.eligibility)) {
        addSpecies(pop.positionId, pop.speciesId);
      }
    }
  }
  return out;
}

export interface FightPath {
  rodId: string;
  lineId: string;
  positionId: string;
  speciesId: string;
  input: PathInput;
}

/** Same rod/line/position admission as the shadow maxFightBaseMs. Empty when reserve/reelBaseMps invalid. */
export function fightPaths(config: GameConfig): FightPath[] {
  const reserve = config.admission.lineReserve;
  if (!(reserve >= 0) || !(reserve < 1)) return [];
  const timing = config.timing;
  if (!(timing.reelBaseMps > 0)) return [];
  const reach = reachableSpecies(config);
  const paths: FightPath[] = [];
  for (const rod of Object.values(config.rods) as RodDef[]) {
    if (!(rod.reelEfficiency > 0)) continue;
    for (const line of Object.values(config.lines) as LineDef[]) {
      for (const position of Object.values(config.positions)) {
        if (!position.enabled) continue;
        if (position.distanceM > rod.maxCastM || position.depthM > rod.maxDepthM) continue;
        const requiredLineM = Math.hypot(position.distanceM, position.depthM);
        if (!(requiredLineM <= line.lengthM * (1 - reserve))) continue;
        const ids = reach.get(position.id);
        if (ids === undefined) continue;
        for (const speciesId of ids) {
          paths.push({
            rodId: rod.id,
            lineId: line.id,
            positionId: position.id,
            speciesId,
            input: {
              rodCapacityN: rod.capacityN,
              reelEfficiency: rod.reelEfficiency,
              lineCapacityN: line.capacityN,
              burstBuffer: line.burstBuffer,
              requiredLineM,
              reelOperationMs: timing.reelOperationMs,
              reelBaseMps: timing.reelBaseMps,
              fight: timing.fight,
              sustainProgress: config.capture.sustainProgress,
              burstProgress: config.capture.burstProgress,
              species: speciesInput(config.species[speciesId]!),
            },
          });
        }
      }
    }
  }
  return paths;
}

/** Scheme A: the shadow maxFightBaseMs without the physicsOk filter (returns ms, fed to checkStageWork). */
export function maxFightBaseMsA(config: GameConfig): number {
  let upper = 0;
  for (const path of fightPaths(config)) {
    const s = path.input.species;
    const total = basicMsOf(path.input) + maxPiecewiseYInRange(s.points, s.minWeightG, s.maxWeightG);
    upper = Number.isFinite(total) ? Math.max(upper, total) : Infinity;
  }
  return upper;
}

/** Scheme B: max latest mandatory termination node over every path, in micro-work. null = non-finite. */
export function fightBoundB(config: GameConfig): { boundMicro: bigint | null; paths: Array<FightPath & { bound: PathBound }> } {
  let bound: bigint | null = 0n;
  const out: Array<FightPath & { bound: PathBound }> = [];
  for (const path of fightPaths(config)) {
    const b = pathBound(path.input);
    out.push({ ...path, bound: b });
    if (bound === null) continue;
    if (b.boundMicro === null) bound = null;
    else if (b.boundMicro > bound) bound = b.boundMicro;
  }
  return { boundMicro: bound, paths: out };
}

/** Verdicts: true = CFG04_STAGE_WORK at /config/timing/fight. */
export function rejectsA(config: GameConfig): boolean {
  const f = config.timing.fight;
  if (!(f.minWorkMs <= f.maxWorkMs)) return false;
  const req = requiredWorkMicro(maxFightBaseMsA(config), f);
  return req === null || req > BigInt(f.maxActiveMs) * MICRO;
}

export function rejectsB(config: GameConfig): boolean {
  const f = config.timing.fight;
  if (!(f.minWorkMs <= f.maxWorkMs)) return false;
  const b = fightBoundB(config).boundMicro;
  return b === null || b > BigInt(f.maxActiveMs) * MICRO;
}
