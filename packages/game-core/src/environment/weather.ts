import type { DeepReadonly, Id, Ms, RngState, WeatherProfile } from '@idle-fishing/contracts';
import { weightDraw } from '../math/draw.ts';
import { randomApi } from '../random/random-api.ts';
import { isContentId } from '../random/streams.ts';
import { isRecord, own } from './environment-data.ts';
import { configFault, durationInRealMs, futureAt, isMs } from './world-time.ts';

type Profile = DeepReadonly<WeatherProfile>;
const U53_RANGE = 1n << 53n;

export function validateWeather(profile: Profile): void {
  const durations = profile.durationGameMs;
  if (!isRecord(durations) || !isRecord(profile.transitions)) throw configFault('incomplete weather profile');
  for (const [id, duration] of Object.entries(durations)) {
    if (!isContentId(id) || !duration || !isMs(duration.min) || duration.min === 0 ||
        !isMs(duration.max) || duration.max < duration.min || !own(profile.transitions, id)) {
      throw configFault(`invalid weather duration or missing transition: ${id}`);
    }
  }
  for (const [id, row] of Object.entries(profile.transitions)) {
    if (!own(durations, id) || !isRecord(row)) throw configFault(`invalid weather transition: ${id}`);
  }
  for (const row of [profile.initial, ...Object.values(profile.transitions)]) {
    if (!isRecord(row)) throw configFault('invalid weather weight row');
    let positive = false;
    for (const [id, weight] of Object.entries(row)) {
      if (!own(durations, id) || !Number.isFinite(weight) || weight < 0) {
        throw configFault(`invalid weather weight or state: ${id}`);
      }
      if (weight > 0) positive = true;
    }
    if (!positive) throw configFault('weather weight row has no positive candidate');
  }
}

export function drawWeather(
  profile: Profile, current: Id | undefined, at: Ms, stream: Id, rng: RngState, rootSeed: number,
): { weatherId: Id; nextWeatherAt: Ms; rng: RngState } {
  const weights = current === undefined ? profile.initial : own(profile.transitions, current);
  if (!weights) throw configFault(`missing weather transition for ${current}`);
  const choice = randomApi.next(rng, rootSeed, stream);
  const selected = weightDraw(Object.entries(weights).map(([id, weight]) => ({ id, weight, value: id })), choice.u);
  if (!selected) throw configFault('weather weight row has no positive candidate');
  const weatherId = selected.value;
  const { min, max } = profile.durationGameMs[weatherId];
  const duration = randomApi.next(choice.state, rootSeed, stream);
  // Each integer occupies an equal-width inverse-CDF interval. Evaluate the lookup
  // on the exact U53 grid so binary64 rounding cannot move a draw across a boundary.
  const j = BigInt(duration.u * Number(U53_RANGE));
  const gameDuration = Number(BigInt(min) + (j * (BigInt(max) - BigInt(min) + 1n)) / U53_RANGE);
  return {
    weatherId,
    nextWeatherAt: futureAt(at, durationInRealMs(gameDuration), 'next weather boundary'),
    rng: duration.state,
  };
}
