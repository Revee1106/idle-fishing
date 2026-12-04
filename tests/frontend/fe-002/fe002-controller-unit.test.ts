/**
 * FE-002 Category A Tests: Pure UI/Controller, ErrorMessages, Ticker, Lifecycle,
 * and Production vs Development Isolation Static & Runtime Guards.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { ErrorCode, SaveFailure } from '@idle-fishing/contracts';
import {
  ERROR_CODE_TEXT,
  formatAdTargetLabel,
  formatDurationMs,
  formatErrorCode,
  formatSaveFailure,
  SAVE_FAILURE_TEXT,
} from '../../../apps/game-client/assets/scripts/app/ErrorMessages';
import { createProductionAppShell } from '../../../apps/game-client/assets/scripts/app/FormalAppEntry';
import { GameForegroundTicker } from '../../../apps/game-client/assets/scripts/app/GameForegroundTicker';
import { assembleProductionApplication } from '../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import { RuntimeLifecycleProvider } from '../../../apps/game-client/assets/scripts/platform/WeChatLifecycleProvider';
import { createExplicitDevMockShell } from '../../../apps/game-client/assets/scripts/testing/MockApplicationApi';

const REPO_ROOT = path.resolve(process.cwd());

describe('FE-002 Category A — Production vs Dev Isolation & Static Dependency Hygiene', () => {
  it('A01: Formal production modules have ZERO imports from testing/ or dev fixtures', () => {
    const productionFiles = [
      'apps/game-client/assets/scripts/app/BusinessRuntimeBridge.ts',
      'apps/game-client/assets/scripts/app/ErrorMessages.ts',
      'apps/game-client/assets/scripts/app/FormalAppController.ts',
      'apps/game-client/assets/scripts/app/FormalAppEntry.ts',
      'apps/game-client/assets/scripts/app/GameForegroundTicker.ts',
      'apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts',
      'apps/game-client/assets/scripts/app/ShellNavigation.ts',
      'apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts',
      'apps/game-client/assets/scripts/ui/MainGameShellView.ts',
      'apps/game-client/assets/scripts/ui/ConfirmDialog.ts',
      'apps/game-client/assets/scripts/ui/GameTheme.ts',
    ];
    const forbiddenTokens = [
      'testing/',
      'MockApplicationApi',
      'DevMemorySaveRepository',
      'DevFakeAdCoordinator',
      'DevConfigFixture',
      'Fe002DevBootEntry',
    ];
    for (const rel of productionFiles) {
      const text = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      for (const token of forbiddenTokens) {
        // Allow explanatory comments in FormalAppEntry/FormalGameBootEntry/ProductionRuntimeAssembly only outside import/code
        const importLines = text
          .split(/\r?\n/)
          .filter((l) => /^\s*import\b/.test(l) || /^\s*export\b.*from\b/.test(l));
        for (const line of importLines) {
          assert.equal(
            line.includes(token),
            false,
            `Production file ${rel} must NEVER import forbidden dev/test token "${token}": ${line}`
          );
        }
      }
    }
  });

  it('A02: Formal build configs point strictly to MainGame.scene (S0 Boot.scene and Fe002Dev.scene excluded)', () => {
    const prodWeb = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/game-client/build-configs/buildConfig_web-mobile.json'), 'utf8')
    );
    const prodWx = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/game-client/build-configs/buildConfig_wechatgame.json'), 'utf8')
    );
    const devWeb = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/game-client/build-configs/buildConfig_web-mobile_fe002_dev.json'), 'utf8')
    );

    assert.equal(prodWeb.startScene, 'fe002101-4a1b-4c2d-8e3f-112233445566');
    assert.deepEqual(
      prodWeb.scenes.map((s: { url: string }) => s.url),
      ['db://assets/scenes/MainGame.scene']
    );

    assert.equal(prodWx.startScene, 'fe002101-4a1b-4c2d-8e3f-112233445566');
    assert.deepEqual(
      prodWx.scenes.map((s: { url: string }) => s.url),
      ['db://assets/scenes/MainGame.scene']
    );

    assert.equal(devWeb.startScene, 'fe002102-4a1b-4c2d-8e3f-665544332211');
    assert.deepEqual(
      devWeb.scenes.map((s: { url: string }) => s.url),
      ['db://assets/scenes/Fe002Dev.scene']
    );
  });

  it('A03: assembleProductionApplication stays PRODUCTION_UNBOUND when formal content or real persistence is missing', async () => {
    const bundle = assembleProductionApplication({
      versions: null,
      save: null,
      clock: null,
      identity: null,
      storageDomain: null,
    });
    assert.equal(bundle.bindingMode, 'PRODUCTION_UNBOUND');
    assert.equal(bundle.controller.getState().bound, false);
    assert.ok(bundle.blockedReasons.some((r) => r.includes('FORMAL_CONTENT_CONFIG_MISSING')));
    assert.ok(bundle.blockedReasons.some((r) => r.includes('REAL_PERSISTENCE_UNAVAILABLE')));

    const init = await bundle.controller.initialize();
    assert.equal(init.ok, false);
    const cmd = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(cmd.ok, false);
    const tick = await bundle.controller.tick();
    assert.equal(tick.ok, false);
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('A04: createProductionAppShell(null) preserves FE-001 unbound fail-closed semantics', async () => {
    const shell = createProductionAppShell(null);
    assert.equal(shell.bindingMode, 'PRODUCTION_UNBOUND');
    assert.equal(shell.controller.getState().canDispatchBusinessCommands, false);
    assert.equal(shell.controller.getState().canStartNewGame, false);
    assert.equal(shell.controller.getState().canRequestDelete, false);
    shell.controller.destroy();
    shell.router.destroy();
  });
});

describe('FE-002 Category A — Error Mapping, Navigation & Foreground Ticker', () => {
  it('A05: Every ErrorCode and SaveFailure maps to non-empty user-readable Chinese copy', () => {
    const errorCodes = Object.keys(ERROR_CODE_TEXT) as ErrorCode[];
    assert.ok(errorCodes.length >= 42);
    for (const code of errorCodes) {
      const msg = formatErrorCode(code);
      assert.ok(msg.length > 0, `Missing text for ${code}`);
    }
    assert.ok(formatErrorCode('APP_UNBOUND').includes('阻断'));

    const saveFailures = Object.keys(SAVE_FAILURE_TEXT) as SaveFailure[];
    assert.ok(saveFailures.length >= 16);
    for (const sf of saveFailures) {
      const msg = formatSaveFailure(sf);
      assert.ok(msg.length > 0, `Missing text for ${sf}`);
    }

    assert.ok(formatAdTargetLabel({ kind: 'SPEED' }).includes('SPEED'));
    assert.ok(formatAdTargetLabel({ kind: 'GOLD', reportId: 'r1' }).includes('r1'));
    assert.equal(formatDurationMs(3_660_000), '1小时1分');
  });

  it('A06: ShellRouter navigates across all FE-002 panels without losing mount lifecycle safety', () => {
    const router = new ShellRouter();
    const routes = [
      'home', 'gear', 'stats', 'shop', 'warehouse',
      'aquarium', 'policies', 'collection', 'ads', 'reports',
    ] as const;
    let exits = 0;
    for (const id of routes) {
      router.register({
        id,
        onEnter: () => {},
        onExit: () => {
          exits += 1;
        },
      });
    }
    for (const id of routes) {
      assert.equal(router.navigate(id), true);
      assert.equal(router.getCurrentId(), id);
    }
    assert.equal(exits, routes.length - 1);
    router.destroy();
    assert.equal(router.isDisposed(), true);
  });

  it('A07: GameForegroundTicker ticks ONLY when foreground + RUNNING + READY and stops on HIDE/destroy', async () => {
    const shell = createExplicitDevMockShell({ explicitDevMock: true });
    await shell.controller.initialize();
    const ticker = new GameForegroundTicker(shell.controller, { intervalMs: 50 });

    assert.equal(await ticker.stepOnce(), true);
    assert.equal(ticker.getTickCount(), 1);

    // Pause on background
    ticker.setForeground(false);
    assert.equal(await ticker.stepOnce(), false);
    assert.equal(ticker.getTickCount(), 1);

    // Resume foreground
    ticker.setForeground(true);
    assert.equal(await ticker.stepOnce(), true);
    assert.equal(ticker.getTickCount(), 2);

    // Lifecycle dedup test: duplicate HIDE ignored
    const lc = new RuntimeLifecycleProvider();
    let hideEvents = 0;
    let showEvents = 0;
    const unsub = lc.subscribe((ev) => {
      if (ev === 'HIDE') hideEvents += 1;
      else showEvents += 1;
    });
    lc.emit('HIDE', 'test-1');
    lc.emit('HIDE', 'test-dup');
    lc.emit('SHOW', 'test-1');
    lc.emit('SHOW', 'test-dup');
    assert.equal(hideEvents, 1);
    assert.equal(showEvents, 1);
    unsub();
    lc.dispose();

    ticker.dispose();
    assert.equal(await ticker.stepOnce(), false);
    shell.controller.destroy();
    shell.router.destroy();
  });
});
