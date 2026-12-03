import type { GameConfig } from '@idle-fishing/contracts';
import { natToBigInt } from './util.ts';

const positiveFinite = (value: number): boolean => Number.isFinite(value) && value > 0;
const proportion = (value: number): boolean => Number.isFinite(value) && value >= 0 && value <= 1;

/** BE003-DI-01: certify the configuration endpoints in the binary64 order used by waitRate. */
export function waitRateRejection(config: GameConfig): string | undefined {
  const { timing, attributes, probability, ads } = config;
  const positions = Object.values(config.positions).filter(({ enabled }) => enabled);
  const baits = Object.values(config.baits);
  const rods = Object.values(config.rods);
  const lines = Object.values(config.lines);
  const T_min = positions.reduce((min, position) => Math.min(min, position.biteBaseMs), Infinity);
  const A_max = probability.activityBounds.max;
  const B_max = baits.reduce((max, bait) => Math.max(max, bait.attraction), -Infinity);
  const rodMax = rods.reduce((max, rod) => Math.max(max, rod.sensitivity), -Infinity);
  const lineMax = lines.reduce((max, line) => Math.max(max, line.signal), -Infinity);
  const { signalRodWeight, signalMaxReduction } = timing;
  const { maxEffect } = attributes.bitePerception;
  const cap = natToBigInt(timing.maxRateMicro);

  if (!Number.isFinite(T_min) || positions.some(({ biteBaseMs }) => !Number.isSafeInteger(biteBaseMs) || biteBaseMs <= 0)) {
    return `WAIT_RATE_INPUT enabled biteBaseMs must be positive safe integers; T_min=${T_min}`;
  }
  if (!positiveFinite(A_max) || !positiveFinite(B_max) || baits.some(({ attraction }) => !positiveFinite(attraction))) {
    return `WAIT_RATE_INPUT activity and bait endpoints must be finite and positive; A_max=${A_max} B_max=${B_max}`;
  }
  if (!proportion(maxEffect) || !proportion(signalRodWeight) || !proportion(signalMaxReduction)
    || !proportion(rodMax) || !proportion(lineMax)
    || rods.some(({ sensitivity }) => !proportion(sensitivity)) || lines.some(({ signal }) => !proportion(signal))) {
    return `WAIT_RATE_INPUT factors must be proportions; maxEffect=${maxEffect} signalRodWeight=${signalRodWeight} signalMaxReduction=${signalMaxReduction} rodMax=${rodMax} lineMax=${lineMax}`;
  }
  if (!Number.isFinite(ads.speedMultiplier) || ads.speedMultiplier < 1 || cap < 1_000_000n) {
    return `WAIT_RATE_INPUT speed endpoints must be at least one; ads.speedMultiplier=${ads.speedMultiplier} maxRateMicro=${timing.maxRateMicro}`;
  }

  const activityProductMax = A_max * B_max;
  const P_min = 1 - maxEffect;
  const S_max = rodMax * signalRodWeight + lineMax * (1 - signalRodWeight);
  const S_min = 1 - signalMaxReduction * S_max;
  // Scale before narrowing very large Nat caps, using the same fallback as waitRate.
  const capNumber = Number(cap);
  const capMultiplier = Number.isFinite(capNumber) ? capNumber / 1_000_000 : Number(`${cap}e-6`);
  const V_max = Math.min(Math.max(1, ads.speedMultiplier), capMultiplier);

  if (!positiveFinite(activityProductMax)) {
    return `WAIT_RATE_ACTIVITY_PRODUCT A_max=${A_max} B_max=${B_max} activityProductMax=${activityProductMax}`;
  }
  if (!positiveFinite(P_min)) {
    return `WAIT_RATE_PERCEPTION_FACTOR maxEffect=${maxEffect} P_min=${P_min}`;
  }
  if (!positiveFinite(S_min)) {
    return `WAIT_RATE_SIGNAL_FACTOR rodMax=${rodMax} lineMax=${lineMax} signalRodWeight=${signalRodWeight} signalMaxReduction=${signalMaxReduction} S_max=${S_max} S_min=${S_min}`;
  }

  const meanMin = T_min / activityProductMax * P_min * S_min;
  const endpoints = `T_min=${T_min} A_max=${A_max} B_max=${B_max} P_min=${P_min} S_min=${S_min} meanMin=${meanMin}`;
  if (!positiveFinite(meanMin)) return `WAIT_RATE_MEAN ${endpoints}`;

  const rateMax = Math.round(1e9 / meanMin * V_max);
  if (!Number.isSafeInteger(rateMax)) return `WAIT_RATE_QUANTIZATION ${endpoints} V_max=${V_max} rateMax=${rateMax}`;
  return undefined;
}
