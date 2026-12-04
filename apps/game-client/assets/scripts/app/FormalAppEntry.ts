/**
 * FE-001 / FE-002 Production Shell Entry Point.
 *
 * STRICT ISOLATION GUARANTEES:
 * - ZERO imports from `testing/` (never imports MockApplicationApi, DevMemorySaveRepository,
 *   DevFakeAdCoordinator, or DevConfigFixture).
 * - When real backend ApplicationApi is not yet provided, stays explicitly in PRODUCTION_UNBOUND
 *   fail-closed state and NEVER silently falls back to a mock or dev fixture.
 */
import type { ApplicationApi } from '@idle-fishing/contracts';
import { FormalAppController } from './FormalAppController';
import { ShellRouter } from './ShellNavigation';

export interface ProductionShellBundle {
  readonly controller: FormalAppController;
  readonly router: ShellRouter;
  readonly bindingMode: 'PRODUCTION_REAL' | 'PRODUCTION_UNBOUND';
  readonly blockedReasons: readonly string[];
}

export function createProductionAppShell(
  realApp: ApplicationApi | null,
  blockedReasons: readonly string[] = []
): ProductionShellBundle {
  const bindingMode = realApp ? 'PRODUCTION_REAL' : 'PRODUCTION_UNBOUND';
  const controller = new FormalAppController(realApp, { bindingMode });
  const router = new ShellRouter();
  return {
    controller,
    router,
    bindingMode,
    blockedReasons: realApp
      ? []
      : blockedReasons.length > 0
        ? [...blockedReasons]
        : ['REAL_APPLICATION_API_NOT_YET_BOUND'],
  };
}
