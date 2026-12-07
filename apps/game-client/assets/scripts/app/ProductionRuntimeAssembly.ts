/**
 * FE-003 Formal BE-009 Production Business Runtime Assembler.
 *
 * STRICT ISOLATION & SAFETY GUARANTEES (DEC-03, DEC-05, DEC-09, DESIGN_DISPOSITION §2):
 * - ZERO imports from `testing/`.
 * - Consumes ONLY formal BE-009 `createPersistentGameApplication` + `createProductionFishingEngine()`
 *   via `BusinessRuntimeBridge.ts` (never falls back to legacy `createGameApplication` or RAM save).
 * - Enforces `usage: 'RELEASE'` and refuses experimental configurations.
 * - Explicitly verifies reliable monotonic clock capability (rejecting `Date.now` fallbacks) and
 *   reliable identity crypto capability before calling BE-009.
 * - Never passes `options.lifecycle` to `createPersistentGameApplication` so `MainGameShellView`
 *   remains the single authoritative lifecycle driver with clean unsubscribe/dispose.
 * - Fails closed in `PRODUCTION_UNBOUND` with all actual diagnostic reasons whenever any required
 *   port or ISS-005 formal config pack is absent.
 */
import type {
  ClockProvider,
  FilePort,
  Id,
  IdentityProvider,
  MigrationApi,
  RecoveryOwner,
  SaveRepository,
  TelemetryProvider,
  VersionResolver,
} from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  type AdCoordinator,
  type SaveDomainLock,
} from './BusinessRuntimeBridge';
import { createProductionAppShell, type ProductionShellBundle } from './FormalAppEntry';
import { sanitizeStorageDomain } from '../platform/PlatformTypes';

export interface ProductionAssemblyPorts {
  readonly versions: VersionResolver | null;
  readonly files?: FilePort | null;
  readonly lock?: SaveDomainLock | null;
  /** @deprecated Legacy FE-002 field; formal BE-009 requires `files` + `lock` via createPersistentGameApplication. */
  readonly save?: SaveRepository | null;
  readonly clock: ClockProvider | null;
  readonly identity: IdentityProvider | null;
  readonly storageDomain: Id | null;
  readonly recoveryOwner?: RecoveryOwner;
  readonly ad?: AdCoordinator;
  readonly migration?: MigrationApi;
  readonly telemetry?: TelemetryProvider;
  readonly additionalBlockedReasons?: readonly string[];
}

function isReliableMonotonicClock(clock: ClockProvider): { ok: boolean; reason?: string } {
  const flagged = (clock as { monotonicSupported?: unknown }).monotonicSupported;
  if (flagged === false) {
    return { ok: false, reason: 'MONOTONIC_CLOCK_UNSUPPORTED (Date.now fallback rejected for formal runtime)' };
  }
  if (typeof clock.wallNowMs !== 'function' || typeof clock.monotonicNowMs !== 'function') {
    return { ok: false, reason: 'CLOCK_PROVIDER_INCOMPLETE' };
  }
  try {
    const wall = clock.wallNowMs();
    const mono = clock.monotonicNowMs();
    if (!Number.isSafeInteger(wall) || wall < 0 || !Number.isSafeInteger(mono) || mono < 0) {
      return { ok: false, reason: 'CLOCK_SAMPLE_INVALID' };
    }
  } catch {
    return { ok: false, reason: 'CLOCK_SAMPLE_THREW' };
  }
  return { ok: true };
}

function isReliableIdentityProvider(identity: IdentityProvider): { ok: boolean; reason?: string } {
  const flagged = (identity as { supported?: unknown }).supported;
  if (flagged === false) {
    return { ok: false, reason: 'IDENTITY_PROVIDER_UNAVAILABLE (reliable crypto capability missing)' };
  }
  if (typeof identity.newId !== 'function' || typeof identity.seed32 !== 'function') {
    return { ok: false, reason: 'IDENTITY_PROVIDER_INCOMPLETE' };
  }
  const ctorSupported = (identity.constructor as { isSupported?: () => boolean } | undefined)?.isSupported;
  if (typeof ctorSupported === 'function' && !ctorSupported()) {
    return { ok: false, reason: 'IDENTITY_PROVIDER_UNAVAILABLE (reliable crypto capability missing)' };
  }
  return { ok: true };
}

export function assembleProductionApplication(ports: ProductionAssemblyPorts): ProductionShellBundle {
  const blockedReasons: string[] = [];

  if (!ports.versions) {
    blockedReasons.push('FORMAL_CONTENT_CONFIG_MISSING (ISS-005: config/rules & config/content not yet delivered)');
  } else {
    try {
      const cfg = ports.versions.current();
      if (cfg.experiment) {
        blockedReasons.push('EXPERIMENTAL_CONFIG_FORBIDDEN_IN_RELEASE');
      }
    } catch {
      blockedReasons.push('FORMAL_CONFIG_ACTIVATION_FAILED');
    }
  }

  if (!ports.files) {
    blockedReasons.push('REAL_PERSISTENCE_UNAVAILABLE (BE-009 FilePort not available)');
  }
  if (!ports.lock) {
    blockedReasons.push('SAVE_DOMAIN_LOCK_UNAVAILABLE (reliable exclusive SaveDomainLock not available)');
  }

  if (!ports.clock) {
    blockedReasons.push('CLOCK_PROVIDER_MISSING');
  } else {
    const clockCheck = isReliableMonotonicClock(ports.clock);
    if (!clockCheck.ok && clockCheck.reason) {
      blockedReasons.push(clockCheck.reason);
    }
  }

  if (!ports.identity) {
    blockedReasons.push('IDENTITY_PROVIDER_MISSING');
  } else {
    const idCheck = isReliableIdentityProvider(ports.identity);
    if (!idCheck.ok && idCheck.reason) {
      blockedReasons.push(idCheck.reason);
    }
  }

  if (typeof ports.storageDomain !== 'string' || ports.storageDomain.length === 0) {
    blockedReasons.push('STORAGE_DOMAIN_MISSING');
  } else {
    try {
      sanitizeStorageDomain(ports.storageDomain);
    } catch {
      blockedReasons.push('STORAGE_DOMAIN_INVALID');
    }
  }

  if (ports.additionalBlockedReasons) {
    for (const reason of ports.additionalBlockedReasons) {
      if (reason && !blockedReasons.includes(reason)) {
        blockedReasons.push(reason);
      }
    }
  }

  if (blockedReasons.length > 0) {
    return createProductionAppShell(null, blockedReasons, ports.storageDomain);
  }

  // Single authoritative lifecycle rule: NEVER pass `lifecycle` here when mounted under MainGameShellView.
  const app = createPersistentGameApplication({
    versions: ports.versions!,
    engine: createProductionFishingEngine(),
    storage: {
      files: ports.files!,
      lock: ports.lock!,
    },
    clock: ports.clock!,
    identity: ports.identity!,
    storageDomain: ports.storageDomain!,
    usage: 'RELEASE',
    ...(ports.recoveryOwner ? { recoveryOwner: ports.recoveryOwner } : {}),
    ...(ports.ad ? { ad: ports.ad } : {}),
    ...(ports.migration ? { migration: ports.migration } : {}),
    ...(ports.telemetry ? { telemetry: ports.telemetry } : {}),
  });

  return createProductionAppShell(app, [], ports.storageDomain);
}
