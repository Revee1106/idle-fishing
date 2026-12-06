import type {
  AdRequest, ConfigSnapshot, ConfigUsage, GameState, Ms, Nat, VersionResolver,
} from '@idle-fishing/contracts';
import { RewardProcessor, recordGold, type RewardContext } from '@idle-fishing/game-core/engine';
import { natFromBigInt, natToBigInt } from '@idle-fishing/game-core/math';
import { offlineAllowanceMs } from './ad-policy.ts';
import { deepCopy } from './ports.ts';
import { trimSaveHistory } from './save-retention.ts';

function requireDuration(request: AdRequest): Ms {
  if (request.durationMs === undefined || !Number.isSafeInteger(request.durationMs) || request.durationMs <= 0) {
    throw new Error('INVARIANT_VIOLATION: ad request duration is invalid');
  }
  return request.durationMs;
}

function requestConfig(state: GameState, request: AdRequest, versions: VersionResolver): ConfigSnapshot {
  const config = versions.get({ ...state.version, configVersion: request.configVersion });
  if (!config) throw new Error('VERSION_UNSUPPORTED: the locked ad configuration is unavailable');
  return config;
}

function add(nat: Nat, delta: bigint): Nat {
  return natFromBigInt(natToBigInt(nat) + delta);
}

/**
 * The one authoritative deterministic COMPLETED -> REWARDED transform.
 * Used by the application to build the candidate and by the repository to
 * recompute and compare it. Pure: never mutates `before`.
 */
export function applyAdReward(
  before: Readonly<GameState>,
  versions: VersionResolver,
  usage: ConfigUsage,
): GameState {
  const sourceRequest = before.ads.request;
  if (!sourceRequest || sourceRequest.status !== 'COMPLETED') {
    throw new Error('INVARIANT_VIOLATION: ad reward requires a COMPLETED request');
  }
  const candidate = deepCopy(before as GameState);
  const request = candidate.ads.request!;
  const config = requestConfig(before as GameState, request, versions);
  const ads = candidate.ads;
  const rewardAt = candidate.cursorMs;

  switch (request.target.kind) {
    case 'SPEED': {
      const duration = requireDuration(request);
      if (!(config.ads.speedMultiplier > 1)) throw new Error('CONFIG_INVALID: speed multiplier must exceed 1');
      if (ads.speedUntil > rewardAt) {
        ads.speedUntil = rewardAt + (ads.speedUntil - rewardAt) + duration;
      } else {
        ads.speedUntil = rewardAt + duration;
        ads.speedMultiplier = config.ads.speedMultiplier;
      }
      break;
    }
    case 'EXTENSION': {
      const duration = requireDuration(request);
      const permanent = offlineAllowanceMs(candidate.level, config);
      const room = Math.max(0, config.offline.maxMs - permanent);
      ads.nextOfflineExtensionMs = Math.min(room, ads.nextOfflineExtensionMs + duration);
      break;
    }
    case 'GOLD': {
      if (request.reward === undefined || natToBigInt(request.reward) <= 0n) {
        throw new Error('INVARIANT_VIOLATION: GOLD reward must be positive');
      }
      const report = candidate.reports[request.target.reportId];
      if (!report) throw new Error('INVARIANT_VIOLATION: the locked report is missing');
      if (report.adClaimed) throw new Error('ALREADY_CLAIMED: the report was already claimed');
      if (report.adRewardGold !== request.reward) throw new Error('INVARIANT_VIOLATION: locked report reward changed');
      report.adClaimed = true;
      recordGold(candidate, { delta: natToBigInt(request.reward), reason: 'AD', config });
      break;
    }
    case 'BAIT': {
      if (request.reward === undefined || natToBigInt(request.reward) <= 0n) {
        throw new Error('INVARIANT_VIOLATION: BAIT reward must be positive');
      }
      const baitId = request.target.baitId;
      const reward = natToBigInt(request.reward);
      const stock = natToBigInt(candidate.baitStock[baitId] ?? '0');
      const limit = natToBigInt(config.inventory.baitStockLimit);
      if (stock + reward > limit) throw new Error('STOCK_LIMIT: the ad bait reservation cannot be fulfilled');
      candidate.baitStock[baitId] = natFromBigInt(stock + reward);
      break;
    }
    case 'RESET': {
      let total = 0n;
      for (const key of Object.keys(candidate.allocated) as (keyof GameState['allocated'])[]) {
        total += natToBigInt(candidate.allocated[key]);
      }
      if (total <= 0n) throw new Error('AD_UNAVAILABLE: no allocated points to reset');
      for (const key of Object.keys(candidate.allocated) as (keyof GameState['allocated'])[]) {
        candidate.allocated[key] = '0';
      }
      candidate.unspentPoints = add(candidate.unspentPoints, total);
      break;
    }
  }

  // Terminal and quota are visible to the legal cascade (the reservation is released).
  request.status = 'REWARDED';
  ads.lastTerminalSeq = request.seq;
  if (request.target.kind !== 'GOLD') {
    const day = ads.usedByDay[request.quotaDay] ?? {};
    const used = day[request.quotaGroup] ?? 0;
    day[request.quotaGroup] = used + 1;
    ads.usedByDay[request.quotaDay] = day;
  }

  const operationId = `${candidate.saveEpoch}:ad:${request.seq}`;
  const context: RewardContext = {
    state: candidate,
    snapshot: before,
    config,
    current: config,
    operationId,
    persistentOnly: true,
    notices: [],
    eventIds: [],
    goldEntries: [],
    claims: new Set(candidate.claims),
    goldDelta: 0n,
    xpTotal: 0n,
    mustCommit: false,
  };
  const processor = new RewardProcessor(context);
  processor.publish(request.target.kind === 'GOLD' ? 'GOLD_CHANGED' : 'INVENTORY_CHANGED', operationId);
  processor.runDirectRewards();
  processor.runCascade();

  trimSaveHistory(candidate, config);
  candidate.stateRevision = add(before.stateRevision, 1n);
  return candidate;
}
