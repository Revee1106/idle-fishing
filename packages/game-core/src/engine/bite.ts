import type { Attempt, DeepReadonly, Distribution, EventDef, GameState, ModelContext } from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { weightDraw } from '../math/draw.ts';
import { natFromBigInt } from '../math/nat.ts';
import { lerpCurve } from '../math/numeric.ts';
import { capture } from '../models/capture.ts';
import { evaluateEncounterCondition, evaluateReplacementCondition, readPityCount } from '../models/conditions.ts';
import { luckMultiplier } from '../models/distribution-math.ts';
import { individual } from '../models/individual.ts';
import { configFault, lockedVersion, nonnegative, positive, proportion, requiredDef } from '../models/invariants.ts';
import { randomApi, STREAM_CAPTURE, STREAM_INDIVIDUAL, STREAM_PERSONAL_EVENT, STREAM_SPECIES } from '../random/index.ts';

type Replacement = DeepReadonly<Extract<EventDef, { category: 'REPLACEMENT' }>>;

function replacementChance(event: Replacement, state: GameState, attempt: Attempt, context: ModelContext): number {
  const base = proportion(event.chance, 'replacement base chance');
  const luck = event.luck === undefined ? 1 : luckMultiplier(attempt.cast.stats.luck, event.luck);
  let pity = 1;
  if (event.pityId !== undefined) {
    const config = requiredDef(context.config.pity, event.pityId, 'pity');
    const count = readPityCount(state, context.config, event.pityId);
    // lerpCurve already holds the last value beyond its final finite point.
    const x = Math.min(Number(count), Number.MAX_VALUE);
    const curve = { points: [...config.curve.points] };
    pity = Math.min(positive(config.maxMultiplier, 'maximum pity multiplier'),
      nonnegative(lerpCurve(curve, x), 'pity multiplier'));
  }
  return pity === 0 ? 0 : Math.min(1, base * luck * pity);
}

function selectReplacement(
  candidates: readonly { event: Replacement; probability: number }[], cap: number, u: number,
): Replacement | undefined {
  const total = candidates.reduce((sum, candidate) => sum + candidate.probability, 0);
  const capped = total > cap;
  let cumulative = 0;
  for (const { event, probability } of candidates) {
    cumulative += probability;
    // Scale the cumulative boundary so the final one equals the cap exactly.
    const boundary = capped ? (cumulative / total) * cap : cumulative;
    if (u < boundary) return event;
  }
  return undefined;
}

/** Lock one valid bite in the engine's candidate state. The timeline executes any work=0 nodes next. */
export function startFight(state: GameState, attempt: Attempt, context: ModelContext, distribution: Distribution): void {
  if (state.fishing.attempt !== attempt || state.fishing.phase !== 'WAITING' || attempt.phase !== 'WAITING' ||
      distribution.empty || !(distribution.activity > 0) || distribution.candidates.length === 0) {
    throw new CoreFault('INVARIANT_VIOLATION', 'fight requires an active attempt with a valid bite');
  }
  const { config, environment } = context;
  lockedVersion(attempt.cast, config);
  const events = Object.values(config.events).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  let rng = state.rng;
  function draw(stream: string): number {
    const sample = randomApi.next(rng, state.rootSeed, stream);
    rng = sample.state;
    return sample.u;
  }

  const candidates = events.flatMap((event) => {
    if (event.category !== 'REPLACEMENT' ||
        !evaluateReplacementCondition(event.eligibility, attempt.cast, environment, state, config) ||
        (event.claimKey !== undefined && state.claims.includes(JSON.stringify(['event', event.claimKey])))) return [];
    return [{ event, probability: replacementChance(event, state, attempt, context) }];
  });
  const replacement = candidates.length === 0 ? undefined : selectReplacement(candidates,
    proportion(config.probability.replacementCap, 'replacement probability cap'), draw(STREAM_PERSONAL_EVENT));

  let required: Attempt['work']['required'];
  if (replacement !== undefined) {
    const { recoveryMs } = replacement;
    const { minWorkMs, maxWorkMs } = config.timing.fight;
    if (!Number.isSafeInteger(recoveryMs) || recoveryMs <= 0 || recoveryMs < minWorkMs || recoveryMs > maxWorkMs) {
      throw configFault(`replacement recovery is outside fight work bounds: ${replacement.id}`);
    }
    required = natFromBigInt(BigInt(recoveryMs) * 1_000_000n);
    attempt.replacementEventId = replacement.id;
  } else {
    const weights = distribution.candidates.map((value) => ({ id: value.populationId, weight: value.weight, value }));
    const selected = weightDraw(weights, draw(STREAM_SPECIES));
    if (selected === null) throw new CoreFault('INVARIANT_VIOLATION', 'valid bite has no positive species weight');
    const fish = individual(selected.value, {
      grade: draw(STREAM_INDIVIDUAL), weight: draw(STREAM_INDIVIDUAL), color: draw(STREAM_INDIVIDUAL),
    }, `${state.saveEpoch}:fish:${attempt.seq}`, state.cursorMs, context);
    const fight = capture(fish, attempt.cast, {
      strength: draw(STREAM_CAPTURE), hook: draw(STREAM_CAPTURE), error: draw(STREAM_CAPTURE),
      strengthAt: draw(STREAM_CAPTURE), hookAt: draw(STREAM_CAPTURE),
    }, config);
    const encounter = events.find((event) => event.category === 'ENCOUNTER' &&
      evaluateEncounterCondition(event.eligibility, attempt.cast, environment, state, config, fish));
    if (encounter?.category === 'ENCOUNTER') attempt.encounterKey = encounter.presentationKey;
    attempt.fish = fish;
    attempt.fight = fight;
    required = fight.totalWork;
  }
  attempt.work = { done: '0', required, activeMs: 0, emptyMs: 0 };
  attempt.phase = 'FIGHTING';
  state.fishing.phase = 'FIGHTING';
  state.rng = rng;
}
