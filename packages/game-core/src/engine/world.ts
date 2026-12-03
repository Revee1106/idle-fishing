import type { ConfigSnapshot, GameState, Ms, Version, VersionResolver } from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { natToBigInt } from '../math/nat.ts';
import { businessDay, requireVersion, sameVersion } from './state.ts';

export { requireVersion, sameVersion } from './state.ts';

const DAY = 86_400_000n;
const UTC8 = 28_800_000n;

export function worldConfigs(state: GameState, versions: VersionResolver): ConfigSnapshot[] {
  const configs = new Map<string, ConfigSnapshot>();
  function add(version: Version) {
    const known = configs.get(version.configVersion);
    if (known && sameVersion(known.version, version)) return;
    if (known) throw new CoreFault('VERSION_UNSUPPORTED', 'ambiguous environment version identity');
    configs.set(version.configVersion, requireVersion(versions, version));
  }
  add(state.version);
  if (state.fishing.attempt) add(state.fishing.attempt.cast.version);
  if (state.fishing.prepare) add(state.fishing.prepare.cast.version);
  for (const region of Object.values(state.environment)) {
    if (!configs.has(region.configVersion)) add({ ...state.version, configVersion: region.configVersion });
  }
  return [...configs.values()];
}

export function speedAt(state: GameState): number {
  return state.ads.speedUntil > state.cursorMs ? state.ads.speedMultiplier : 1;
}

function pendingRequest(state: GameState) {
  const request = state.ads.request;
  return request?.status === 'CREATED' || request?.status === 'SHOWING' ? request : undefined;
}

export function nextRightsAt(state: GameState): Ms[] {
  const boundaries: Ms[] = [];
  const time = BigInt(state.cursorMs);
  const dayBoundary = ((time + UTC8) / DAY + 1n) * DAY - UTC8;
  if (dayBoundary <= BigInt(Number.MAX_SAFE_INTEGER)) boundaries.push(Number(dayBoundary));
  if (state.ads.speedUntil > state.cursorMs) boundaries.push(state.ads.speedUntil);
  const request = pendingRequest(state);
  // A platform completion at expiresAt still qualifies. The first expired
  // instant is the following millisecond; successful callbacks run elsewhere.
  if (request && request.expiresAt >= state.cursorMs && request.expiresAt < Number.MAX_SAFE_INTEGER) {
    boundaries.push(request.expiresAt + 1);
  }
  return boundaries;
}

/** Applies only clock-driven rights and quotas at the shared event boundary. */
export function expireRights(state: GameState): { processed: number; mustCommit: boolean } {
  const { cursorMs: at, ads } = state;
  let processed = 0;
  if (ads.speedUntil !== 0 && ads.speedUntil <= at) {
    ads.speedUntil = 0;
    ads.speedMultiplier = 1;
    processed++;
  }

  let mustCommit = false;
  const request = pendingRequest(state);
  if (request && request.expiresAt < at) {
    if (natToBigInt(request.seq) <= natToBigInt(ads.lastTerminalSeq)) {
      throw new CoreFault('INVARIANT_VIOLATION', 'active ad request is already terminal');
    }
    request.status = 'FAILED';
    request.failureCode = 'AD_EXPIRED';
    ads.lastTerminalSeq = request.seq;
    mustCommit = true;
    processed++;
  }

  const day = businessDay(at);
  if (natToBigInt(day) > natToBigInt(ads.quotaDay)) {
    ads.quotaDay = day;
    const previous = (BigInt(day) - 1n).toString();
    const activeDay = pendingRequest(state)?.quotaDay ??
      (ads.request?.status === 'COMPLETED' ? ads.request.quotaDay : undefined);
    for (const key of Object.keys(ads.usedByDay)) {
      if (key !== day && key !== previous && key !== activeDay) delete ads.usedByDay[key];
    }
    processed++;
  }
  return { processed, mustCommit };
}
