/**
 * FE-UI-001 Checkpoint A Automated Verification Suite (A01-A05, UI-R01..04).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  computeShellResponsiveMetrics,
  computeViewportSafeAreaLayout,
  readPlatformCapsuleRect,
} from '../../../apps/game-client/assets/scripts/app/ViewportSafeArea';

const REPO_ROOT = process.cwd();

interface AssetManifestEntry {
  readonly path: string;
  readonly resourceLoadKey: string;
  readonly category: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  readonly sha256: string;
}

describe('FE-UI-001 Checkpoint A — Responsive, Asset Integrity & Constraints', () => {
  it('UI-R04: Responsive layout and WeChat capsule clearance hold across 430x900, 360x640, and 320x568', () => {
    const viewports = [
      { label: '430x900 P0', w: 430, h: 900, insets: { top: 0, bottom: 0, left: 0, right: 0 }, capsule: null },
      { label: '360x640 compact', w: 360, h: 640, insets: { top: 24, bottom: 16, left: 0, right: 0 }, capsule: { left: 264, top: 28, width: 87, height: 32 } },
      { label: '320x568 ultra-compact', w: 320, h: 568, insets: { top: 20, bottom: 16, left: 0, right: 0 }, capsule: { left: 226, top: 24, width: 87, height: 32 } },
    ] as const;

    for (const vp of viewports) {
      const base = computeViewportSafeAreaLayout({ visibleWidth: vp.w, visibleHeight: vp.h }, vp.insets);
      assert.equal(base.buttonsReachable, true, `${vp.label}: buttons must remain reachable`);
      assert.equal(base.bannerVisible, true, `${vp.label}: header banner must remain visible`);

      const cap = readPlatformCapsuleRect(vp.capsule);
      const metrics = computeShellResponsiveMetrics({ visibleWidth: vp.w, visibleHeight: vp.h }, vp.insets, cap);
      assert.equal(metrics.overlapFree, true, `${vp.label}: shell must be overlap-free`);
      assert.ok(metrics.minReadableFontSize >= 20, `${vp.label}: readable font floor >= 20 design px`);
      if (vp.capsule) {
        assert.equal(metrics.capsulePresent, true);
        assert.ok(
          metrics.utilityButtonsTopY <= metrics.capsuleSafeBottomDesignY,
          `${vp.label}: utility buttons (${metrics.utilityButtonsTopY}) must sit strictly below capsule (${metrics.capsuleSafeBottomDesignY})`
        );
      } else {
        assert.equal(metrics.capsulePresent, false);
      }
    }

    // Plain Node/Web runtime without wx must return null (never fake WeChat capsule)
    assert.equal(readPlatformCapsuleRect(null), null);
  });

  it('UI-R01: Stop fishing button strictly uses "停止垂钓" and avoids misleading "点击暂停"', () => {
    const stripComments = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const fishingSrc = stripComments(
      fs.readFileSync(
        path.join(REPO_ROOT, 'apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts'),
        'utf8'
      )
    );
    const shellSrc = stripComments(
      fs.readFileSync(
        path.join(REPO_ROOT, 'apps/game-client/assets/scripts/ui/MainGameShellView.ts'),
        'utf8'
      )
    );
    assert.ok(fishingSrc.includes("'停止垂钓'"), 'FishingMainPanel must label stop button "停止垂钓"');
    assert.equal(fishingSrc.includes('点击暂停'), false, 'FishingMainPanel must not label stop as "点击暂停"');
    assert.equal(shellSrc.includes('点击暂停'), false, 'MainGameShellView must not label stop as "点击暂停"');
  });

  it('UI-R02 / UI-R03 / Isolation: UI scripts keep rarity vs grade distinct, zero PlannedFish/FightPlan leakage, and zero forbidden markers', () => {
    const uiFiles = [
      'apps/game-client/assets/scripts/ui/GameTheme.ts',
      'apps/game-client/assets/scripts/ui/ConfirmDialog.ts',
      'apps/game-client/assets/scripts/ui/MainGameShellView.ts',
      'apps/game-client/assets/scripts/ui/panels/PanelTypes.ts',
      'apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts',
      'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts',
      'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts',
    ];

    const forbiddenMarkers = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'DevMemorySaveRepository',
      'DevFakeAdCoordinator',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'rod.special',
      'spike_badge',
      'spike_fixture',
      'PlannedFish',
      'FightPlan',
    ];

    for (const rel of uiFiles) {
      const text = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      for (const token of forbiddenMarkers) {
        // Allow explanatory comment mention of PlannedFish/FightPlan only if not referenced in code
        const codeOnly = text
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\/\/.*$/gm, '');
        assert.equal(
          codeOnly.includes(token),
          false,
          `${rel} must not contain forbidden token "${token}" in executable code`
        );
      }
    }

    const themeSrc = fs.readFileSync(path.join(REPO_ROOT, 'apps/game-client/assets/scripts/ui/GameTheme.ts'), 'utf8');
    assert.ok(themeSrc.includes('RARITY_TOKENS') && themeSrc.includes('GRADE_TOKENS'));
    assert.ok(themeSrc.includes('symbol:') && themeSrc.includes('纪录级'));
  });

  it('A01: Split UI art assets match ASSET_MANIFEST.json, have valid PNGs and Cocos .meta files, and total < 2MB', () => {
    const manifestPath = path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/ASSET_MANIFEST.json');
    assert.equal(fs.existsSync(manifestPath), true, 'ASSET_MANIFEST.json must exist');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      schema: string;
      assetCount: number;
      totalBytes: number;
      assets: AssetManifestEntry[];
    };

    assert.equal(manifest.schema, 'fe-ui-001-asset-manifest-v1');
    assert.ok(manifest.assetCount >= 35, `Expected >= 35 split assets, got ${manifest.assetCount}`);
    assert.equal(manifest.assets.length, manifest.assetCount);
    assert.ok(manifest.totalBytes > 0 && manifest.totalBytes < 2 * 1024 * 1024, `Total bytes ${manifest.totalBytes} should stay < 2MB`);

    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const seenUuids = new Set<string>();

    for (const entry of manifest.assets) {
      assert.equal(entry.path.startsWith('apps/game-client/assets/resources/ui/'), true);
      assert.equal(entry.path.includes('01-fishing-home'), false, 'Must not copy full concept mockup PNGs');
      const fullPath = path.join(REPO_ROOT, entry.path);
      assert.equal(fs.existsSync(fullPath), true, `Missing asset ${entry.path}`);
      const buf = fs.readFileSync(fullPath);
      assert.equal(buf.subarray(0, 8).equals(pngSig), true, `${entry.path} must be valid PNG`);
      assert.equal(buf.length, entry.bytes, `Byte size mismatch for ${entry.path}`);
      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      assert.equal(actualSha, entry.sha256, `SHA-256 mismatch for ${entry.path}`);

      const metaPath = `${fullPath}.meta`;
      assert.equal(fs.existsSync(metaPath), true, `Missing .meta for ${entry.path}`);
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        uuid: string;
        importer: string;
        subMetas: Record<string, { importer: string; userData?: { width?: number; height?: number } }>;
      };
      assert.equal(meta.importer, 'image');
      assert.equal(seenUuids.has(meta.uuid), false, `Duplicate Cocos UUID ${meta.uuid}`);
      seenUuids.add(meta.uuid);
      assert.equal(meta.subMetas?.f9941?.importer, 'sprite-frame');
      assert.equal(meta.subMetas?.f9941?.userData?.width, entry.width);
      assert.equal(meta.subMetas?.f9941?.userData?.height, entry.height);
    }
  });

  it('A-R01: build-cocos.mjs includes resources/ui only in FORMAL_CORE_ASSETS and web-mobile-fe003-dev', async () => {
    const buildMod = (await import(
      pathToFileURL(path.join(REPO_ROOT, 'apps/game-client/scripts/build-cocos.mjs')).href
    )) as { TARGET_ASSET_ALLOWLISTS: Record<string, string[]> };
    const allowlists = buildMod.TARGET_ASSET_ALLOWLISTS;
    for (const target of ['web-mobile', 'wechatgame', 'web-mobile-fe003-dev']) {
      assert.equal(allowlists[target].includes('resources/ui.meta'), true, `${target} must allowlist resources/ui.meta`);
      assert.equal(allowlists[target].includes('resources/ui'), true, `${target} must allowlist resources/ui`);
    }
    assert.equal(allowlists['web-mobile-fe002-dev'].includes('resources/ui'), false);

    const uiRoot = path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
        const full = path.join(dir, ent.name);
        return ent.isDirectory() ? walk(full) : [path.relative(uiRoot, full).replace(/\\/g, '/')];
      });
    for (const rel of walk(uiRoot)) {
      const allowed =
        rel === 'ASSET_MANIFEST.json' ||
        rel === 'ASSET_MANIFEST.json.meta' ||
        rel.endsWith('.png') ||
        rel.endsWith('.png.meta') ||
        rel.endsWith('.meta');
      assert.equal(allowed, true, `Unexpected file inside resources/ui: ${rel}`);
    }
  });

  it('A-R02: NavTabButton and BtnLocationSignpost separate background rendering so child labels remain opaque', () => {
    const compSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts'),
      'utf8'
    );
    const panelSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts'),
      'utf8'
    );
    assert.ok(compSrc.includes('`${nodeName}_Bg`'), 'NavTabButton must render active/disabled background on child _Bg node');
    assert.equal(compSrc.includes('new Color(255, 251, 242, 0)'), false, 'NavTabButton must not set parent alpha=0');
    assert.equal(panelSrc.includes('new Color(255, 255, 255, 0)'), false, 'BtnLocationSignpost must not set parent alpha=0');
    assert.ok(panelSrc.includes('activeRegion?.nameKey'), 'Signpost must resolve region display name via ReadApi nameKey');
  });

  it('A-R03: Repaired panels .meta files and ASSET_MANIFEST.json.meta have valid unique hex UUIDs', () => {
    const hexUuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const targets = [
      'apps/game-client/assets/scripts/ui/panels/scene.meta',
      'apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts.meta',
      'apps/game-client/assets/scripts/ui/panels/ui-kit.meta',
      'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts.meta',
      'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts.meta',
      'apps/game-client/assets/resources/ui/ASSET_MANIFEST.json.meta',
    ];
    for (const rel of targets) {
      const full = path.join(REPO_ROOT, rel);
      assert.equal(fs.existsSync(full), true, `Missing metadata file: ${rel}`);
      const meta = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid: string; importer: string };
      assert.match(meta.uuid, hexUuidRe, `Invalid UUID format in ${rel}: ${meta.uuid}`);
      if (rel.endsWith('ASSET_MANIFEST.json.meta')) {
        assert.equal(meta.importer, 'json');
      }
    }

    const assetsRoot = path.join(REPO_ROOT, 'apps/game-client/assets');
    const seen = new Map<string, string>();
    const scan = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) scan(full);
        else if (ent.name.endsWith('.meta')) {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid: string };
          assert.equal(seen.has(parsed.uuid), false, `Duplicate UUID ${parsed.uuid} in ${full} and ${seen.get(parsed.uuid)}`);
          seen.set(parsed.uuid, full);
        }
      }
    };
    scan(assetsRoot);
  });
});
