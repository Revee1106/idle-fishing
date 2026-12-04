/**
 * FE-002 Production Business Runtime Assembler.
 *
 * STRICT ISOLATION GUARANTEES (FE-002-B §5):
 * - ZERO imports from `testing/` (never imports MockApplicationApi, DevMemorySaveRepository,
 *   DevFakeAdCoordinator, or DevConfigFixture).
 * - Consumes ONLY formal BE-008 `createGameApplication` + `createProductionFishingEngine()`
 *   via `BusinessRuntimeBridge.ts`.
 * - Enforces `usage: 'RELEASE'` and refuses incomplete ports or experimental configurations
 *   fail-closed in `PRODUCTION_UNBOUND` with explicit diagnostic reasons.
 */
import type {
  ClockProvider,
  Id,
  IdentityProvider,
  LifecycleProvider,
  SaveRepository,
  TelemetryProvider,
  VersionResolver,
} from '@idle-fishing/contracts';
import {
  createGameApplication,
  createProductionFishingEngine,
  type AdCoordinator,
  type DeleteEvidencePort,
} from './BusinessRuntimeBridge';
import { createProductionAppShell, type ProductionShellBundle } from './FormalAppEntry';

export interface ProductionAssemblyPorts {
  readonly versions: VersionResolver | null;
  readonly save: SaveRepository | null;
  readonly clock: ClockProvider | null;
  readonly identity: IdentityProvider | null;
  readonly storageDomain: Id | null;
  readonly ad?: AdCoordinator;
  readonly deleteEvidence?: DeleteEvidencePort;
  readonly lifecycle?: LifecycleProvider;
  readonly telemetry?: TelemetryProvider;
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
  if (!ports.save) {
    blockedReasons.push('REAL_PERSISTENCE_UNAVAILABLE (BE-009 three-slot SaveRepository not yet integrated)');
  }
  if (!ports.clock) {
    blockedReasons.push('CLOCK_PROVIDER_MISSING');
  }
  if (!ports.identity) {
    blockedReasons.push('IDENTITY_PROVIDER_MISSING');
  }
  if (!ports.storageDomain || ports.storageDomain.trim().length === 0) {
    blockedReasons.push('STORAGE_DOMAIN_MISSING');
  }

  if (blockedReasons.length > 0) {
    return createProductionAppShell(null, blockedReasons);
  }

  const app = createGameApplication({
    versions: ports.versions!,
    engine: createProductionFishingEngine(),
    save: ports.save!,
    clock: ports.clock!,
    identity: ports.identity!,
    storageDomain: ports.storageDomain!,
    usage: 'RELEASE',
    ...(ports.ad ? { ad: ports.ad } : {}),
    ...(ports.deleteEvidence ? { deleteEvidence: ports.deleteEvidence } : {}),
    ...(ports.lifecycle ? { lifecycle: ports.lifecycle } : {}),
    ...(ports.telemetry ? { telemetry: ports.telemetry } : {}),
  });

  return createProductionAppShell(app, []);
}
