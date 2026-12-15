import assert from 'node:assert/strict';
import { initializeState, createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import { capture, combat, distribution, individual, salePrice, sampleWeightG, xpNormal } from '@idle-fishing/game-core/models';
import { projectEnvironment } from '@idle-fishing/game-core/environment';
import {
  randomApi, STREAM_CAPTURE, STREAM_INDIVIDUAL, STREAM_PERSONAL_EVENT, STREAM_SPECIES,
} from '@idle-fishing/game-core/random';
import { weightDraw } from '@idle-fishing/game-core/math';
import type { Attempt, Candidate, GameState, Grade, ModelContext, RngState } from '@idle-fishing/contracts';
import { loadPack } from '../../domain.ts';
import type { Pack } from '../../domain.ts';
import { canonicalHash } from './hash.ts';
import { createRuntime } from './pair.ts';
import { memoryFiles } from '../../domain.ts';

export class C06Blocked extends Error {}

export const c06Seed = 89;
export const c06Player = 'cp1.c06.player';
export const c06Epoch = 'cp1.c06.epoch';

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

/** C06.a: deterministic maxNodes=1 probe to the first real locked bite on the fixed P1 opening. */
export function deriveProbe(): ProbeDerivation {
  const pack = loadPack();
  const config = pack.config;
  const rootSeed = c06Seed;
  const base = initializeState(config, { playerId: c06Player, saveEpoch: c06Epoch, rootSeed, at: 0 });
  const { rng, prep } = personalPreState(rootSeed, base.rng, config.probability.replacementCap);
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
    pack, startState, personal: prep, biteState: current, attempt, biteAt: attempt.fish.biteAt,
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
  return (before + positive[index].weight / 2) / total;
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
  const gradeRows = candidate.grades.map(row => ({ id: row.grade as string, weight: row.weight, value: row.grade as string }));
  const colorRows = candidate.colors.map(row => ({ id: row.id, weight: row.probability, value: row.id }));
  const draws = {
    grade: midpoint(gradeRows, grade),
    weight: end === 'min' ? 0 : 1 - 2 ** -53,
    color: midpoint(colorRows, colorId),
  };
  const gradePick = weightDraw(gradeRows, draws.grade, 'GIVEN');
  assert.equal(gradePick?.id, grade, 'grade midpoint must select the requested grade');
  const colorPick = weightDraw(colorRows, draws.color);
  assert.equal(colorPick?.id, colorId, 'color midpoint must select the requested color');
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

/** C06.b: fixed model endpoints over the probe distribution (no game advancement, no extra randomness). */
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
  personal: PersonalPrep;
  biteAt: number;
  virtualMs: number;
  nodes: number;
  wallMs: number;
  stateHashes: { start: string; bite: string };
  cast: unknown;
  context: { environment: unknown; regionModifiers: unknown };
  distribution: { empty: boolean; activity: number; candidates: ReturnType<typeof candidateSummary>[] };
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
    personal: probe.personal,
    biteAt: probe.biteAt,
    virtualMs: probe.virtualMs,
    nodes: probe.nodes,
    wallMs: probe.wallMs,
    stateHashes: { start: canonicalHash(probe.startState), bite: canonicalHash(probe.biteState) },
    cast: probe.cast,
    context: { environment: probe.context.environment, regionModifiers: probe.context.regionModifiers },
    distribution: { empty: probe.distribution.empty, activity: probe.distribution.activity, candidates },
    endpointChecks: endpoints,
    checks: {
      wulieAbsent: true, caoyuPositive: true, caoyuLargePositive: true, jiyuPositive: true, jiyuColorsPositive: true,
    },
  };
}

export interface StreamFindings {
  species: { offset: number; word: number; populationId: string };
  individual: { offset: number; words: number[]; grade: string; weightG: number; colorId: string };
  capture: { offset: number; words: number[]; firstFailure: string | null; physicalPass: boolean };
  words: number;
  wallMs: number;
}

type Predicate<T> = (value: T) => boolean;

function searchStream<T>(state: RngState, rootSeed: number, stream: string, wordsPerTest: number,
  test: (u: number[]) => T | undefined): { preState: RngState; offset: number; words: number[]; value: T; calls: number } {
  let current = state;
  let offset = 0;
  let calls = 0;
  for (;;) {
    const words: number[] = [];
    let cursor = current;
    for (let index = 0; index < wordsPerTest; index++) {
      const sample = randomApi.next(cursor, rootSeed, stream);
      words.push(sample.u);
      cursor = sample.state;
      calls++;
    }
    const value = test(words);
    if (value !== undefined) return { preState: current, offset, words, value, calls };
    current = cursor;
    offset++;
    if (offset > 9999) throw new C06Blocked('C06 ' + stream + ' stream predicate not found inside offsets 0..9999');
  }
}

export function searchStreams(probe: ProbeDerivation, kind: 'overload' | 'legal'): StreamFindings {
  const wallStart = Date.now();
  const config = probe.pack.config;
  const rootSeed = c06Seed;
  const candidates = probe.distribution.candidates;

  const speciesTest = (words: number[]) => {
    const picked = weightDraw(candidates.map(row => ({ id: row.populationId, weight: row.weight, value: row })), words[0]);
    if (!picked) return undefined;
    const want = kind === 'overload' ? 'pop.p1.caoyu' : 'pop.p1.jiyu';
    return picked.value.populationId === want ? { populationId: picked.value.populationId, candidate: picked.value } : undefined;
  };
  const speciesSearch = searchStream(probe.startState.rng, rootSeed, STREAM_SPECIES, 1, speciesTest);

  const individualTest = (words: number[]) => {
    const candidate = speciesSearch.value.candidate;
    const gradeRows = candidate.grades.map(row => ({ id: row.grade as string, weight: row.weight, value: row.grade as string }));
    const gradePick = weightDraw(gradeRows, words[0], 'GIVEN');
    if (!gradePick) return undefined;
    const speciesDef = config.species[candidate.speciesId];
    const band = speciesDef.bands.find(row => row.grade === gradePick.id);
    if (!band) return undefined;
    const weightG = sampleWeightG(band.minG, band.maxG, band.shapeAlpha, words[1]);
    const colorRows = candidate.colors.map(row => ({ id: row.id, weight: row.probability, value: row.id }));
    const colorPick = weightDraw(colorRows, words[2]);
    if (!colorPick) return undefined;
    const wantGrade = kind === 'overload' ? 'LARGE' : 'NORMAL';
    if (gradePick.id !== wantGrade || colorPick.id !== 'normal') return undefined;
    if (kind === 'overload') return weightG >= 5900 && weightG <= 6000 ? { grade: gradePick.id, weightG, colorId: colorPick.id } : undefined;
    return weightG >= 81 && weightG <= 200 ? { grade: gradePick.id, weightG, colorId: colorPick.id } : undefined;
  };
  const individualSearch = searchStream(probe.startState.rng, rootSeed, STREAM_INDIVIDUAL, 3, individualTest);

  const predictedFish = individual(probe.distribution.candidates.find(row => row.populationId === speciesSearch.value.populationId)!,
    { grade: individualSearch.words[0], weight: individualSearch.words[1], color: individualSearch.words[2] },
    c06Epoch + ':fish:1', probe.biteAt, probe.context);

  const captureTest = (words: number[]) => {
    const plan = capture(predictedFish, probe.cast, {
      strength: words[0], hook: words[1], error: words[2], strengthAt: words[3], hookAt: words[4],
    }, config);
    const firstFailure = plan.nodes.find(node => node.failure !== undefined);
    if (kind === 'overload') {
      if (plan.physicalPass) return undefined;
      if (firstFailure?.kind !== 'SUSTAIN' || firstFailure.failure !== 'LINE_PHYSICAL') return undefined;
    } else {
      if (!plan.physicalPass || firstFailure !== undefined) return undefined;
    }
    return { physicalPass: plan.physicalPass, firstFailure: firstFailure === undefined ? null : (firstFailure.failure ?? null) };
  };
  const captureSearch = searchStream(probe.startState.rng, rootSeed, STREAM_CAPTURE, 5, captureTest);

  const words = speciesSearch.calls + individualSearch.calls + captureSearch.calls;
  const wallMs = Date.now() - wallStart;
  if (wallMs > 60_000) throw new C06Blocked('C06 controlled search exceeded its 60-second wall cap');
  return {
    species: { offset: speciesSearch.offset, word: speciesSearch.words[0], populationId: speciesSearch.value.populationId },
    individual: { offset: individualSearch.offset, words: individualSearch.words,
      grade: individualSearch.value.grade, weightG: individualSearch.value.weightG, colorId: individualSearch.value.colorId },
    capture: { offset: captureSearch.offset, words: captureSearch.words,
      firstFailure: captureSearch.value.firstFailure, physicalPass: captureSearch.value.physicalPass },
    words, wallMs,
  };
}

/** Builds the fixed pre-registered initial state for the terminal domains. */
export function terminalState(probe: ProbeDerivation, findings: StreamFindings): GameState {
  const base = probe.startState;
  const streams = { ...base.rng.streams };
  let rng = base.rng;
  // Re-derive the exact per-stream pre-states by consuming the recorded offsets with the official API.
  const advance = (state: RngState, stream: string, offset: number) => {
    let cursor = state;
    for (let index = 0; index < offset; index++) cursor = randomApi.next(cursor, c06Seed, stream).state;
    return cursor;
  };
  const species = advance(rng, STREAM_SPECIES, findings.species.offset);
  const individualPre = advance(rng, STREAM_INDIVIDUAL, findings.individual.offset);
  const capturePre = advance(rng, STREAM_CAPTURE, findings.capture.offset);
  streams[STREAM_SPECIES] = species.streams[STREAM_SPECIES];
  streams[STREAM_INDIVIDUAL] = individualPre.streams[STREAM_INDIVIDUAL];
  streams[STREAM_CAPTURE] = capturePre.streams[STREAM_CAPTURE];
  rng = { algorithm: base.rng.algorithm, streams };
  return { ...base, rng };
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
export async function runTerminal(kind: 'overload' | 'legal', probe: ProbeDerivation, findings: StreamFindings,
  options: { write: (event: object) => void; caseId: string }): Promise<TerminalSummary> {
  const pack = probe.pack;
  const state = terminalState(probe, findings);
  const rt = createRuntime({
    caseId: options.caseId, side: 'OBS', seed: c06Seed, files: memoryFiles(), write: options.write, retainInputs: false,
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
      assert.deepStrictEqual(attempt.cast, probe.cast, 'C06 real cast differs from the probe cast');
      const expectedFish = individual(
        probe.distribution.candidates.find(row => row.populationId === findings.species.populationId)!,
        { grade: findings.individual.words[0], weight: findings.individual.words[1], color: findings.individual.words[2] },
        c06Epoch + ':fish:1', attempt.fish.biteAt, probe.context);
      assert.equal(attempt.fish.biteAt, probe.biteAt, 'C06 real bite time differs from the probe');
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
    weightG: kind === 'legal' ? findings.individual.weightG : findings.individual.weightG,
    biteAt: probe.biteAt,
    predictedMatched: true,
    committedRevision: committed.revision,
    stateHash: canonicalHash(committedState),
    virtualMs: finalState.cursorMs,
    terminals: Number(finalState.fishing.lastTerminalAttemptSeq),
    nodes: rt.calls.reduce((sum, call) => sum + (call.result.ok && call.fn === 'advanceUntil'
      ? (call.result.data as { processedNodes: number }).processedNodes : 0), 0),
    words: findings.words,
    searchWallMs: findings.wallMs,
    wallMs: Date.now() - wallStart,
  };
}
