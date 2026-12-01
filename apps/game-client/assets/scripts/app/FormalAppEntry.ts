/**
 * FE-001 Production Shell Entry Point.
 *
 * Strictly isolated from testing/MockApplicationApi.ts:
 * - Zero imports of any mock/fake module.
 * - When real backend ApplicationApi is not yet provided, stays explicitly in PRODUCTION_UNBOUND
 *   fail-closed state and NEVER silently falls back to a mock implementation.
 */
import type { ApplicationApi } from '@idle-fishing/contracts';
import { FormalAppController } from './FormalAppController';
import { ShellRouter } from './ShellNavigation';

export interface ProductionShellBundle {
  readonly controller: FormalAppController;
  readonly router: ShellRouter;
  readonly bindingMode: 'PRODUCTION_REAL' | 'PRODUCTION_UNBOUND';
}

export function createProductionAppShell(realApp: ApplicationApi | null): ProductionShellBundle {
  const bindingMode = realApp ? 'PRODUCTION_REAL' : 'PRODUCTION_UNBOUND';
  const controller = new FormalAppController(realApp, { bindingMode });
  const router = new ShellRouter();
  return {
    controller,
    router,
    bindingMode,
  };
}
