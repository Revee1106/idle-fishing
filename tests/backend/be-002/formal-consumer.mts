/**
 * BE-002-A platform-agnostic type consumer. Compiled twice — NodeNext (Node
 * consumer) and Bundler (Cocos-like consumer) — with `types: []` so it cannot
 * rely on Node or DOM globals. Run after `npm run build`, it proves the formal
 * @idle-fishing/game-core subpath exports (random/math/time) are usable as both
 * types and values by a platform-neutral consumer. It performs no I/O.
 */
import type { RngState, Nat, Piecewise, ClockProvider } from '@idle-fishing/contracts';
import { worldTimeAt, nextDayPhaseAt, type EnvironmentState, environmentKey } from '@idle-fishing/game-core/environment';
import {
  PRNG_ALGORITHM,
  BUSINESS_STREAMS,
  deriveStreamWords,
  environmentStreamName,
  randomApi,
} from '@idle-fishing/game-core/random';
import {
  ratio,
  weightDraw,
  probabilityDraw,
  lerpCurve,
  clamp,
  roundMicro,
  ceilDiv,
  type WeightedItem,
} from '@idle-fishing/game-core/math';
import {
  workFromMs,
  actionRateMicro,
  integrateWork,
  completionTimeMs,
  VirtualClock,
} from '@idle-fishing/game-core/time';

const initial: RngState = { algorithm: PRNG_ALGORITHM, streams: {} };
const drawn = randomApi.next(initial, 1, BUSINESS_STREAMS[0]);
const u: number = drawn.u;

const seed: Nat = '0';
const r: number = ratio(seed, 10);
const items: WeightedItem<number>[] = [{ id: 'a', weight: 1, value: 0 }];
const picked = weightDraw(items, u);
const hit: boolean = probabilityDraw(0.5, u);
const curve: Piecewise = { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] };
const y: number = clamp(lerpCurve(curve, 0.5), 0, 1);
const micro: Nat = roundMicro(1);
const ceiling: Nat = ceilDiv('10', '3');
const work: Nat = workFromMs(1);
const rate: bigint = actionRateMicro(1);
const integration = integrateWork(work, ceiling, 0, 10, rate);
const completion: number | null = completionTimeMs('0', '1000', 0, rate);
const clock: ClockProvider = new VirtualClock(0, 0);
const derived: [number, number, number, number] = deriveStreamWords(0, environmentStreamName('v0.3', 'r.a'));
const world = { anchorRealMs: 5, anchorGameMs: 0, speed: 12 as const,
  dayPhases: [{ id: 'phase.all', startMinute: 0, endMinute: 1440 }] };
const environment: EnvironmentState = { cursorMs: 5, rng: initial, environment: {} };

export const consumerProbe = {
  u,
  r,
  picked: picked !== null,
  hit,
  y,
  micro,
  ceiling,
  done: integration.done,
  completion,
  wall: clock.wallNowMs(),
  derived,
  gameTime: worldTimeAt(world, environment.cursorMs),
  dayBoundary: nextDayPhaseAt(world, environment.cursorMs),
  regionKey: environmentKey('v0.3', 'r.a'),
};
