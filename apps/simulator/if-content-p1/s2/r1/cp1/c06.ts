import assert from 'node:assert/strict';
import { initializeState, createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import { capture, combat, distribution, individual, salePrice, xpNormal } from '@idle-fishing/game-core/models';
import { projectEnvironment } from '@idle-fishing/game-core/environment';
import {
  randomApi, STREAM_CAPTURE, STREAM_INDIVIDUAL, STREAM_PERSONAL_EVENT, STREAM_SPECIES,
} from '@idle-fishing/game-core/random';
import { weightDraw } from '@idle-fishing/game-core/math';
import type {
  Attempt, Candidate, GameState, Grade, ModelContext, RngState,
} from '@idle-fishing/contracts';
import { loadPack } from '../../domain.ts';
import type { Pack } from '../../domain.ts';
import { canonicalHash } from './hash.ts';
import { createRuntime } from './pair.ts';
import { memoryFiles } from '../../domain.ts';

export class C06Blocked extends Error {
  readonly words: number;
  readonly searchWallMs: number;
  constructor(message: string, words = 0, searchWallMs = 0) {
    super(message);
    this.words = words;
    this.searchWallMs = searchWallMs;
  }
}

export const c06Seed = 89;
export const c06Player = 'cp1.c06.player';
export const c06Epoch = 'cp1.c06.epoch';

/** The formal grade enumeration order used by the official individual() draw. */
const GRADE_ORDER: readonly Grade[] = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'];

const U53 = 2 ** 53;
const quantize = (u: number): number => Math.floor(u * U53) / U53;

const FIGHT_DRAWS = { strength: 0.5, hook: 0.5, error: 0.5, strengthAt: 0.5, hookAt: 0.5 } as const;

interface PersonalPrep {
  offset: number;
  consumed: number[];
  chosen: number;
}

function personalPreState(rootSeed: number, rng: RngState, cap: number, maxOffset = 10_000): { rng: RngState; prep: PersonalPrep } {
  let state = rng;
  const consumed: number[] = [];
  let offset = 0;
  for (;;) {
    const sample = randomApi.next(state, rootSeed, STREAM_PERSONAL_EVENT);
    if (sample.u >= cap) return { rng: state, prep: { offset, consumed, chosen: sample.u } };
    consumed.push(sample.u);
    state = sample.state;
    offset++;
    if (offset > maxOffset) throw new C06Blocked('personal-event pre-state not found inside the approved offset window');
  }
}

export interface ProbeDerivation {
  pack: Pack;
  startState: GameState;
  personal: PersonalPrep;
  personalWallMs: number;
  biteState: GameState;
  attempt: Attempt;
  biteAt: number;
  cast: Attempt['cast'];
  context: ModelContext;
  distribution: ReturnType<typeof distribution>;
  virtualMs: number;
  nodes: number;
  wallMs: number;
}

/** C06.a: deterministic maxNodes=1 probe to the first real locked bite on the fixed P1 opening. Runs exactly once. */
export function deriveProbe(): ProbeDerivation {
  const pack = loadPack();
  const config = pack.config;
  const rootSeed = c06Seed;
  const base = initializeState(config, { playerId: c06Player, saveEpoch: c06Epoch, rootSeed, at: 0 });
  const personalStart = Date.now();
  const { rng, prep } = personalPreState(rootSeed, base.rng, config.probability.replacementCap);
  const personalWallMs = Date.now() - personalStart;
  const startState: GameState = { ...base, rng };
  const engine = createProductionFishingEngine();
  const started = engine.tryStart(startState, pack.resolver, true);
  assert(started.ok, 'C06 probe tryStart failed');
  let current = started.data;
  assert(current.fishing.attempt, 'C06 probe start produced no attempt');
  let nodes = 1;
  const wallStart = Date.now();
  while (current.fishing.phase !== 'FIGHTING') {
    if (current.cursorMs > 1_800_000) throw new C06Blocked('C06 probe exceeded the 30-minute virtual cap without a locked bite');
    if (Date.now() - wallStart > 300_000) throw new C06Blocked('C06 probe exceeded its five-minute wall cap');
    const advanced = engine.advanceUntil(current, current.cursorMs + 1000, {
      mode: 'ONLINE', versions: pack.resolver, maxNodes: 1, allowStartAtTarget: false,
    });
    assert(advanced.ok, 'C06 probe advance failed: ' + JSON.stringify(advanced));
    nodes += advanced.data.processedNodes;
    current = advanced.data.state;
  }
  const attempt = current.fishing.attempt;
  assert(attempt, 'C06 probe lost its attempt');
  assert(!attempt.replacementEventId, 'C06 probe hit a replacement despite the personal-event pre-state');
  assert(attempt.fish && attempt.fight, 'C06 probe bite has no locked fish plan');
  const projection = projectEnvironment(config, current, attempt.cast.selection.regionId);
  const context: ModelContext = {
    config, environment: projection.snapshot,
    regionModifiers: projection.modifiers.map(row => row.modifier),
  };
  const dist = distribution(attempt.cast, context, current);
  return {
    pack, startState, personal: prep, personalWallMs, biteState: current, attempt, biteAt: attempt.fish.biteAt,
    cast: attempt.cast, context, distribution: dist,
    virtualMs: current.cursorMs, nodes, wallMs: Date.now() - wallStart,
  };
}

function candidateSummary(candidate: Candidate) {
  return {
    populationId: candidate.populationId, speciesId: candidate.speciesId,
    weight: candidate.weight, probability: candidate.probability,
    grades: candidate.grades.map(row => ({ grade: row.grade, weight: row.weight })),
    colors: candidate.colors.map(row => ({ id: row.id, probability: row.probability })),
  };
}

function midpoint(rows: readonly { id: string; weight: number }[], target: string): number {
  const positive = rows.filter(row => row.weight > 0);
  const index = positive.findIndex(row => row.id === target);
  assert(index >= 0, 'requested model endpoint has zero weight');
  const total = positive.reduce((sum, row) => sum + row.weight, 0);
  const before = positive.slice(0, index).reduce((sum, row) => sum + row.weight, 0);
  return quantize((before + positive[index].weight / 2) / total);
}

export interface EndpointFacts {
  fish: unknown;
  weightG: number;
  combat: unknown;
  capture: unknown;
  saleGold: string;
  xp: string;
  draws: { grade: number; weight: number; color: number };
}

function endpoint(probe: ProbeDerivation, populationId: string, grade: Grade, colorId: string,
  end: 'min' | 'max', fishId: string): EndpointFacts {
  const candidate = probe.distribution.candidates.find(row => row.populationId === populationId);
  assert(candidate, 'missing model candidate: ' + populationId);
  // Official draw orders: grades follow the formal GRADE enum with GIVEN order;
  // colors are selected in BY_ID order by the official weightDraw default.
  const gradeRows = GRADE_ORDER.flatMap(item => {
    const choice = candidate.grades.find(row => row.grade === item);
    return choice ? [{ id: choice.grade as string, weight: choice.weight, value: choice.grade as string }] : [];
  });
  const colorRows = candidate.colors.map(row => ({ id: row.id, weight: row.probability, value: row.id }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const draws = {
    grade: midpoint(gradeRows, grade),
    weight: end === 'min' ? 0 : 1 - 2 ** -53,
    color: midpoint(colorRows, colorId),
  };
  const gradePick = weightDraw(gradeRows, draws.grade, 'GIVEN');
  assert.equal(gradePick?.id, grade, 'grade midpoint must select the requested grade');
  const colorPick = weightDraw(colorRows, draws.color, 'BY_ID');
  assert.equal(colorPick?.id, colorId, 'colour midpoint must select the requested colour');
  const fish = individual(candidate, draws, fishId, probe.biteAt, probe.context);
  assert.equal(fish.grade, grade);
  assert.equal(fish.colorId, colorId);
  const plan = combat(fish, probe.pack.config);
  const capturePlan = capture(fish, probe.cast, FIGHT_DRAWS, probe.pack.config);
  return {
    fish, weightG: fish.weightG, combat: plan, capture: capturePlan,
    saleGold: salePrice(fish, probe.pack.config), xp: xpNormal(fish, probe.pack.config), draws,
  };
}

export interface ModelEndpointFacts {
  caoyuLarge: EndpointFacts & { physicalPass: boolean; failureNode?: unknown; loads: unknown };
  jiyuNormalMin: EndpointFacts;
  jiyuNormalMax: EndpointFacts;
  jiyuGoldMin: EndpointFacts;
  checks: {
    caoyuPhysicalPass: boolean;
    caoyuFirstFailure: string | null;
    jiyuMinPass: boolean;
    jiyuMaxPass: boolean;
    jiyuSameWeightCombatEqual: boolean;
    jiyuSameWeightCaptureEqual: boolean;
    goldSaleMultiplier: string;
  };
}

/** C06.b: fixed model endpoints over the probe distribution (pure model calls, no game advancement). */
export function modelEndpoints(probe: ProbeDerivation): ModelEndpointFacts {
  const caoyuLarge = endpoint(probe, 'pop.p1.caoyu', 'LARGE', 'normal', 'max', 'cp1.c06.model.caoyu');
  const jiyuMin = endpoint(probe, 'pop.p1.jiyu', 'NORMAL', 'normal', 'min', 'cp1.c06.model.jiyu.min');
  const jiyuMax = endpoint(probe, 'pop.p1.jiyu', 'NORMAL', 'normal', 'max', 'cp1.c06.model.jiyu.max');
  const jiyuGold = endpoint(probe, 'pop.p1.jiyu', 'NORMAL', 'gold.crucian', 'min', 'cp1.c06.model.jiyu.gold');
  const caoyuPlan = caoyuLarge.capture as { physicalPass: boolean; nodes: { kind: string; failure?: string }[] };
  const firstFailure = caoyuPlan.nodes.find(node => node.failure !== undefined);
  assert.equal(jiyuMin.weightG, 81, 'jiyu NORMAL min endpoint');
  assert.equal(jiyuMax.weightG, 200, 'jiyu NORMAL max endpoint');
  assert.equal(jiyuGold.weightG, jiyuMin.weightG, 'same-weight gold comparison');
  assert.deepStrictEqual(jiyuMin.combat, jiyuGold.combat, 'same-weight combat must be colour independent');
  assert.deepStrictEqual(jiyuMin.capture, jiyuGold.capture, 'same-weight capture plan must be colour independent');
  return {
    caoyuLarge: { ...caoyuLarge, physicalPass: caoyuPlan.physicalPass,
      ...(firstFailure === undefined ? {} : { failureNode: firstFailure }),
      loads: caoyuPlan.nodes.filter(node => ['SUSTAIN', 'BURST', 'OPERATION'].includes(node.kind)) },
    jiyuNormalMin: jiyuMin, jiyuNormalMax: jiyuMax, jiyuGoldMin: jiyuGold,
    checks: {
      caoyuPhysicalPass: caoyuPlan.physicalPass,
      caoyuFirstFailure: firstFailure === undefined ? null : (firstFailure.failure ?? null),
      jiyuMinPass: (jiyuMin.capture as { physicalPass: boolean }).physicalPass,
      jiyuMaxPass: (jiyuMax.capture as { physicalPass: boolean }).physicalPass,
      jiyuSameWeightCombatEqual: true,
      jiyuSameWeightCaptureEqual: true,
      goldSaleMultiplier: 'gold.crucian priceMultiplier applies through salePrice',
    },
  };
}

export interface ProbeFacts {
  generatedUtc: string;
  seed: number;
  configFingerprint: string;
  personal: PersonalPrep;
  personalWallMs: number;
  biteAt: number;
  virtualMs: number;
  nodes: number;
  wallMs: number;
  stateHashes: { start: string; bite: string };
  startStateJson: string;
  biteStateJson: string;
  cast: unknown;
  castHash: string;
  context: { environment: unknown; regionModifiers: unknown };
  distribution: { empty: boolean; activity: number; candidates: ReturnType<typeof candidateSummary>[] };
  distributionHash: string;
  endpointChecks: ModelEndpointFacts;
  checks: { wulieAbsent: boolean; caoyuPositive: boolean; caoyuLargePositive: boolean; jiyuPositive: boolean; jiyuColorsPositive: boolean };
}

export function probeFacts(probe: ProbeDerivation, endpoints: ModelEndpointFacts): ProbeFacts {
  const candidates = probe.distribution.candidates.map(candidateSummary);
  const wulie = probe.distribution.candidates.find(row => row.populationId === 'pop.p1.wulie');
  const caoyu = probe.distribution.candidates.find(row => row.populationId === 'pop.p1.caoyu');
  const jiyu = probe.distribution.candidates.find(row => row.populationId === 'pop.p1.jiyu');
  const caoyuLarge = caoyu?.grades.find(row => row.grade === 'LARGE');
  const jiyuNormal = jiyu?.grades.find(row => row.grade === 'NORMAL');
  const jiyuNormalColor = jiyu?.colors.find(row => row.id === 'normal');
  const jiyuGoldColor = jiyu?.colors.find(row => row.id === 'gold.crucian');
  assert.equal(wulie, undefined, 'free bait must not expose pop.p1.wulie');
  assert(caoyuLarge && caoyuLarge.weight > 0, 'pop.p1.caoyu LARGE must remain positive');
  assert(jiyuNormal && jiyuNormal.weight > 0, 'pop.p1.jiyu NORMAL must remain positive');
  assert((jiyuNormalColor?.probability ?? 0) > 0 && (jiyuGoldColor?.probability ?? 0) > 0, 'jiyu colours must be positive');
  return {
    generatedUtc: new Date().toISOString(),
    seed: c06Seed,
    configFingerprint: canonicalHash(probe.pack.config),
    personal: probe.personal,
    personalWallMs: probe.personalWallMs,
    biteAt: probe.biteAt,
    virtualMs: probe.virtualMs,
    nodes: probe.nodes,
    wallMs: probe.wallMs,
    stateHashes: { start: canonicalHash(probe.startState), bite: canonicalHash(probe.biteState) },
    startStateJson: JSON.stringify(probe.startState),
    biteStateJson: JSON.stringify(probe.biteState),
    cast: probe.cast,
    castHash: canonicalHash(probe.cast),
    context: { environment: probe.context.environment, regionModifiers: probe.context.regionModifiers },
    distribution: { empty: probe.distribution.empty, activity: probe.distribution.activity, candidates },
    distributionHash: canonicalHash(candidates),
    endpointChecks: endpoints,
    checks: {
      wulieAbsent: true, caoyuPositive: true, caoyuLargePositive: true, jiyuPositive: true, jiyuColorsPositive: true,
    },
  };
}

export type StoredProbe = ProbeFacts;

export interface VerifiedProbe {
  stored: StoredProbe;
  derivation: ProbeDerivation;
}

/**
 * F05: rebuild the probe facts from the persisted JSON only. No engine advancement
 * and no re-derivation: the recorded states are re-validated against their hashes and
 * re-hashed against the fixed configuration; divergence stops the unit.
 */
export function verifyStoredProbe(stored: StoredProbe): VerifiedProbe {
  const pack = loadPack();
  assert.equal(stored.seed, c06Seed, 'stored probe seed drifted');
  assert.equal(canonicalHash(pack.config), stored.configFingerprint, 'stored probe config fingerprint drifted');
  const startState = JSON.parse(stored.startStateJson) as GameState;
  const biteState = JSON.parse(stored.biteStateJson) as GameState;
  assert.equal(canonicalHash(startState), stored.stateHashes.start, 'stored probe start state does not reproduce its hash');
  assert.equal(canonicalHash(biteState), stored.stateHashes.bite, 'stored probe bite state does not reproduce its hash');
  const attempt = biteState.fishing.attempt;
  assert(attempt && attempt.fish && attempt.fight, 'stored probe bite state has no locked attempt');
  assert.equal(attempt.fish.biteAt, stored.biteAt, 'stored probe bite time drifted');
  assert.equal(canonicalHash(attempt.cast), stored.castHash, 'stored probe cast drifted');
  const context: ModelContext = {
    config: pack.config,
    environment: stored.context.environment as ModelContext['environment'],
    regionModifiers: stored.context.regionModifiers as ModelContext['regionModifiers'],
  };
  const dist = distribution(attempt.cast, context, biteState);
  assert.equal(canonicalHash(dist.candidates.map(candidateSummary)), stored.distributionHash,
    'stored probe distribution does not reproduce');
  const derivation: ProbeDerivation = {
    pack, startState, personal: stored.personal, personalWallMs: stored.personalWallMs ?? 0,
    biteState, attempt, biteAt: stored.biteAt,
    cast: attempt.cast, context, distribution: dist,
    virtualMs: stored.virtualMs, nodes: stored.nodes, wallMs: stored.wallMs,
  };
  return { stored, derivation };
}

export interface StreamFindings {
  species: { offset: number; word: number; populationId: string };
  individual: { offset: number; words: number[]; grade: string; weightG: number; colorId: string };
  capture: { offset: number; words: number[]; firstFailure: string | null; physicalPass: boolean };
  words: number;
  wallMs: number;
}

interface WindowSearchResult<T> {
  preState: RngState;
  offset: number;
  words: number[];
  value: T;
  calls: number;
}

export interface SearchBudget {
  wordsLeft: number;
  wallMsLeft: number;
  wallStarted: number;
  maxOffset: number;
  now: () => number;
}

export class SearchBudgetError extends Error {
  readonly consumedWords: number;
  readonly consumedWallMs: number;
  constructor(message: string, consumedWords: number, consumedWallMs: number) {
    super(message);
    this.consumedWords = consumedWords;
    this.consumedWallMs = consumedWallMs;
  }
}

/**
 * R2/F05: earliest-match window search over one stream. The window slides one real
 * randomApi.next word at a time from offset 0 to 9999. Every consumption checks the
 * SHARED remaining word and wall allowance first (probe/overload/legal share one pool),
 * and failures keep the consumed counts on the thrown error.
 */
export function searchStreamWindow<T>(state: RngState, rootSeed: number, stream: string, size: number,
  budget: SearchBudget, test: (words: number[]) => T | undefined): WindowSearchResult<T> {
  const initial = budget.wordsLeft;
  const chain: { state: RngState; word: number }[] = [];
  let cursor = state;
  const ensure = (index: number) => {
    while (chain.length <= index) {
      if (budget.wordsLeft <= 0) {
        throw new SearchBudgetError('BUDGET: C06 shared model-word allowance exhausted',
          initial - budget.wordsLeft, budget.now() - budget.wallStarted);
      }
      if (budget.now() - budget.wallStarted > budget.wallMsLeft) {
        throw new SearchBudgetError('BUDGET: C06 shared search wall allowance exhausted',
          initial - budget.wordsLeft, budget.now() - budget.wallStarted);
      }
      const sample = randomApi.next(cursor, rootSeed, stream);
      chain.push({ state: cursor, word: sample.u });
      cursor = sample.state;
      budget.wordsLeft--;
    }
  };
  for (let offset = 0; offset <= budget.maxOffset; offset++) {
    ensure(offset + size - 1);
    const words = chain.slice(offset, offset + size).map(item => item.word);
    const value = test(words);
    if (value !== undefined) {
      return { preState: chain[offset].state, offset, words, value, calls: chain.length };
    }
  }
  throw new C06Blocked('C06 ' + stream + ' stream predicate not found inside offsets 0..' + budget.maxOffset);
}

export function makeSearchBudget(remainingWords: number, remainingWallMs: number, now: () => number = Date.now,
  maxOffset = 9_999): SearchBudget {
  return { wordsLeft: remainingWords, wallMsLeft: remainingWallMs, wallStarted: now(), maxOffset, now };
}

export function searchStreams(probe: ProbeDerivation, kind: 'overload' | 'legal',
  remaining?: { words: number; wallMs: number; now?: () => number }): StreamFindings {
  const now = remaining?.now ?? Date.now;
  const shared = makeSearchBudget(remaining?.words ?? 200_000, remaining?.wallMs ?? 60_000, now);
  const wallStart = shared.wallStarted;
  const config = probe.pack.config;
  const rootSeed = c06Seed;
  const candidates = probe.distribution.candidates;

  const speciesTest = (words: number[]) => {
    const picked = weightDraw(candidates.map(row => ({ id: row.populationId, weight: row.weight, value: row })), words[0]);
    if (!picked) return undefined;
    const want = kind === 'overload' ? 'pop.p1.caoyu' : 'pop.p1.jiyu';
    return picked.value.populationId === want
      ? { populationId: picked.value.populationId, candidate: picked.value } : undefined;
  };
  const speciesSearch = searchStreamWindow(probe.startState.rng, rootSeed, STREAM_SPECIES, 1, shared, speciesTest);

  const individualTest = (words: number[]) => {
    const candidate = speciesSearch.value.candidate;
    let fish;
    try {
      fish = individual(candidate, { grade: words[0], weight: words[1], color: words[2] },
        c06Epoch + ':fish:1', probe.biteAt, probe.context);
    } catch {
      return undefined;
    }
    const wantGrade = kind === 'overload' ? 'LARGE' : 'NORMAL';
    if (fish.grade !== wantGrade || fish.colorId !== 'normal') return undefined;
    const inBand = kind === 'overload'
      ? fish.weightG >= 5900 && fish.weightG <= 6000
      : fish.weightG >= 81 && fish.weightG <= 200;
    return inBand ? { grade: fish.grade, weightG: fish.weightG, colorId: fish.colorId, fish } : undefined;
  };
  const individualSearch = searchStreamWindow(probe.startState.rng, rootSeed, STREAM_INDIVIDUAL, 3, shared, individualTest);

  const predictedFish = individualSearch.value.fish;

  const captureTest = (words: number[]) => {
    let plan;
    try {
      plan = capture(predictedFish, probe.cast, {
        strength: words[0], hook: words[1], error: words[2], strengthAt: words[3], hookAt: words[4],
      }, config);
    } catch {
      return undefined;
    }
    const firstFailure = plan.nodes.find(node => node.failure !== undefined);
    if (kind === 'overload') {
      if (plan.physicalPass) return undefined;
      if (firstFailure?.failure !== 'LINE_PHYSICAL') return undefined;
    } else {
      if (!plan.physicalPass || firstFailure !== undefined) return undefined;
    }
    return { physicalPass: plan.physicalPass, firstFailure: firstFailure === undefined ? null : (firstFailure.failure ?? null) };
  };
  const captureSearch = searchStreamWindow(probe.startState.rng, rootSeed, STREAM_CAPTURE, 5, shared, captureTest);

  const words = speciesSearch.calls + individualSearch.calls + captureSearch.calls;
  const wallMs = now() - wallStart;
  if (wallMs > shared.wallMsLeft) {
    throw new C06Blocked('C06 controlled search exceeded its shared wall allowance', words, wallMs);
  }
  return {
    species: { offset: speciesSearch.offset, word: speciesSearch.words[0], populationId: speciesSearch.value.populationId },
    individual: { offset: individualSearch.offset, words: individualSearch.words,
      grade: individualSearch.value.grade, weightG: individualSearch.value.weightG, colorId: individualSearch.value.colorId },
    capture: { offset: captureSearch.offset, words: captureSearch.words,
      firstFailure: captureSearch.value.firstFailure, physicalPass: captureSearch.value.physicalPass },
    words, wallMs,
  };
}

/** R2/F05: rebuild the fixed pre-registered initial state; absent streams stay absent. Rebuild words are charged to the shared allowance. */
export function terminalState(probe: ProbeDerivation, findings: StreamFindings,
  allowance?: { words: number }): { state: GameState; rebuildWords: number } {
  const needed = findings.species.offset + findings.individual.offset + findings.capture.offset + 1 + 3 + 5;
  if (allowance !== undefined) {
    if (allowance.words < needed) {
      throw new C06Blocked('BUDGET: C06 shared model-word allowance exhausted during offset rebuild', 0, 0);
    }
  }
  const base = probe.startState;
  const streams = { ...base.rng.streams };
  const advance = (stream: string, offset: number) => {
    let cursor = base.rng;
    for (let index = 0; index < offset; index++) cursor = randomApi.next(cursor, c06Seed, stream).state;
    return cursor;
  };
  const species = advance(STREAM_SPECIES, findings.species.offset);
  const individualPre = advance(STREAM_INDIVIDUAL, findings.individual.offset);
  const capturePre = advance(STREAM_CAPTURE, findings.capture.offset);
  const speciesWords = species.streams[STREAM_SPECIES];
  const individualWords = individualPre.streams[STREAM_INDIVIDUAL];
  const captureWords = capturePre.streams[STREAM_CAPTURE];
  if (speciesWords !== undefined) streams[STREAM_SPECIES] = speciesWords;
  if (individualWords !== undefined) streams[STREAM_INDIVIDUAL] = individualWords;
  if (captureWords !== undefined) streams[STREAM_CAPTURE] = captureWords;
  const rng: RngState = { algorithm: base.rng.algorithm, streams };
  const consume = (rngState: RngState, stream: string, count: number) => {
    const words: number[] = [];
    let cursor = rngState;
    for (let index = 0; index < count; index++) {
      const sample = randomApi.next(cursor, c06Seed, stream);
      words.push(sample.u);
      cursor = sample.state;
    }
    return words;
  };
  assert.deepStrictEqual(consume(rng, STREAM_SPECIES, 1), [findings.species.word], 'rebuilt species word mismatch');
  assert.deepStrictEqual(consume(rng, STREAM_INDIVIDUAL, 3), findings.individual.words, 'rebuilt individual words mismatch');
  assert.deepStrictEqual(consume(rng, STREAM_CAPTURE, 5), findings.capture.words, 'rebuilt capture words mismatch');
  return { state: { ...base, rng }, rebuildWords: needed };
}

export interface TerminalSummary {
  kind: 'overload' | 'legal';
  outcome: string;
  failure: string | null;
  xp: string;
  goldDelta: string;
  fishId: string | null;
  weightG: number | null;
  biteAt: number;
  predictedMatched: boolean;
  committedRevision: string;
  stateHash: string;
  virtualMs: number;
  terminals: number;
  nodes: number;
  words: number;
  searchWallMs: number;
  wallMs: number;
}

/** C06.c: one real terminal domain under the monitor engine with the pre-registered RNG streams. */
export async function runTerminal(kind: 'overload' | 'legal', probe: VerifiedProbe, findings: StreamFindings,
  options: { write: (event: object) => void; caseId: string; wordAllowance?: number }): Promise<TerminalSummary> {
  const derivation = probe.derivation;
  const pack = derivation.pack;
  const rebuilt = terminalState(derivation, findings,
    options.wordAllowance === undefined ? undefined : { words: options.wordAllowance });
  const state = rebuilt.state;
  const rt = createRuntime({
    caseId: options.caseId, side: 'OBS', seed: c06Seed, files: memoryFiles(), write: options.write,
  });
  const begun = await rt.repo.beginEpoch(state.saveEpoch);
  assert(begun.ok, 'C06 beginEpoch');
  const initial = await rt.repo.commit(state, null);
  assert.equal(initial.kind, 'COMMITTED', 'C06 initial commit');
  const initialized = await rt.app.initialize();
  assert(initialized.ok && initialized.data.state === 'RUNNING', 'C06 initialize');
  const startMeta = rt.app.read.commandMetadata();
  const started = await rt.app.dispatch({ command: { type: 'START_FISHING' }, expectedRevision: startMeta.revision, seq: startMeta.nextSeq });
  assert(started.ok, 'C06 start');
  const wallStart = Date.now();
  let verified = false;
  let terminalStateValue: GameState | undefined;
  for (;;) {
    const latest = rt.observer?.latest as Readonly<GameState> | undefined;
    if (latest && latest.fishing.lastTerminalAttemptSeq !== '0') { terminalStateValue = latest as GameState; break; }
    if (latest && latest.cursorMs > 1_800_000) throw new C06Blocked('C06 ' + kind + ' exceeded the 30-minute virtual cap before a terminal');
    if (Date.now() - wallStart > 120_000) throw new C06Blocked('C06 ' + kind + ' exceeded its two-minute wall cap');
    rt.clock.advanceTo(rt.clock.wallNowMs() + 1000);
    const ticked = await rt.app.tick();
    assert(ticked.ok, 'C06 tick failed: ' + JSON.stringify(ticked));
    const current = rt.observer?.latest as Readonly<GameState> | undefined;
    if (!verified && current && current.fishing.phase === 'FIGHTING' && current.fishing.attempt?.fish) {
      const attempt = current.fishing.attempt;
      assert(attempt.fish, 'C06 fighting state lost its locked fish');
      assert.deepStrictEqual(attempt.cast, derivation.cast, 'C06 real cast differs from the probe cast');
      const expectedFish = individual(
        derivation.distribution.candidates.find(row => row.populationId === findings.species.populationId)!,
        { grade: findings.individual.words[0], weight: findings.individual.words[1], color: findings.individual.words[2] },
        c06Epoch + ':fish:1', attempt.fish.biteAt, derivation.context);
      assert.equal(attempt.fish.biteAt, derivation.biteAt, 'C06 real bite time differs from the probe');
      assert.deepStrictEqual(attempt.fish, expectedFish, 'C06 locked fish differs from the pre-registered prediction');
      const expectedFight = capture(expectedFish, attempt.cast, {
        strength: findings.capture.words[0], hook: findings.capture.words[1], error: findings.capture.words[2],
        strengthAt: findings.capture.words[3], hookAt: findings.capture.words[4],
      }, pack.config);
      assert.deepStrictEqual(attempt.fight, expectedFight, 'C06 locked fight plan differs from the prediction');
      verified = true;
    }
  }
  const finalState = terminalStateValue!;
  assert(verified, 'C06 terminal observed without matching the pre-registered locked fish');
  const settlement = finalState.recentSettlements[0];
  assert(settlement, 'C06 settlement missing');
  assert.equal(BigInt(finalState.fishing.lastTerminalAttemptSeq), 1n, 'C06 must produce exactly one terminal');
  if (kind === 'overload') {
    assert.equal(settlement.outcome, 'FAILURE', 'C06 overload outcome');
    assert.equal(settlement.failure, 'LINE_PHYSICAL', 'C06 overload failure');
    assert.equal(settlement.xp, '0', 'C06 overload failure XP');
    assert.equal(settlement.goldDelta, '0', 'C06 overload gold delta');
    assert.equal(finalState.totalXp, '0', 'C06 overload total XP');
    assert.equal(Object.keys(finalState.fish).length, 0, 'C06 overload must not hold a fish');
  } else {
    assert.equal(settlement.outcome, 'SUCCESS', 'C06 legal outcome');
    assert.equal(settlement.failure, undefined, 'C06 legal has a failure');
    assert(settlement.fishId, 'C06 legal success has no fish');
    assert(BigInt(settlement.xp) > 0n, 'C06 legal XP must be positive');
    assert.equal(settlement.goldDelta, '0', 'C06 legal gold delta');
    const held = finalState.fish[settlement.fishId!];
    assert(held && held.owner.kind === 'WAREHOUSE', 'C06 legal fish ownership');
    assert.equal(held.weightG, findings.individual.weightG, 'C06 legal weight');
    assert.equal(held.grade, 'NORMAL', 'C06 legal grade');
    assert.equal(held.colorId, 'normal', 'C06 legal colour');
  }
  const hidden = await rt.app.onHide();
  assert(hidden.ok, 'C06 commit-on-hide');
  const loaded = await rt.repo.load();
  assert.equal(loaded.kind, 'VALID', 'C06 committed load');
  const committed = loaded as Extract<typeof loaded, { kind: 'VALID' }>;
  const committedState = committed.state as GameState;
  assert.equal(committedState.fishing.lastTerminalAttemptSeq, '1', 'C06 committed terminal watermark');
  assert.equal(committedState.gold, finalState.gold, 'C06 committed gold');
  assert.equal(committedState.totalXp, finalState.totalXp, 'C06 committed XP');
  assert.deepStrictEqual(committedState.recentSettlements[0], settlement, 'C06 committed settlement');
  return {
    kind,
    outcome: settlement.outcome,
    failure: settlement.failure ?? null,
    xp: settlement.xp,
    goldDelta: settlement.goldDelta,
    fishId: settlement.fishId ?? null,
    weightG: findings.individual.weightG,
    biteAt: derivation.biteAt,
    predictedMatched: true,
    committedRevision: committed.revision,
    stateHash: canonicalHash(committedState),
    virtualMs: finalState.cursorMs,
    terminals: Number(finalState.fishing.lastTerminalAttemptSeq),
    nodes: rt.calls.reduce((sum, call) => sum + (call.result.ok && call.fn === 'advanceUntil'
      ? (call.result.data as { processedNodes: number }).processedNodes : 0), 0),
    words: findings.words + rebuilt.rebuildWords,
    searchWallMs: findings.wallMs,
    wallMs: Date.now() - wallStart,
  };
}
