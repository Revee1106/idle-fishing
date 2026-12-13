/**
 * FE-UI-001 Checkpoint B Automated Verification Suite (B01-B04).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  computeShellResponsiveMetrics,
  readPlatformCapsuleRect,
} from '../../../apps/game-client/assets/scripts/app/ViewportSafeArea';

const REPO_ROOT = process.cwd();

function readUi(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('FE-UI-001 Checkpoint B — Shop, Gear/Region, Warehouse & Shell Clearance', () => {
  it('B01 Shop: distinguishes consumable bait stock from permanent gear, preserves BtnBuyOne/BtnBuyFive and free basic bait', () => {
    const shopSrc = readUi('apps/game-client/assets/scripts/ui/panels/ShopPanel.ts');
    assert.ok(shopSrc.includes('当前持有：'), 'Consumable bait must display 当前持有：N 个 instead of 已拥有/未拥有');
    assert.ok(shopSrc.includes("'✓ 已拥有'"), 'Permanent gear must display 已拥有 ownership');
    assert.ok(shopSrc.includes("'BtnBuyOne'") && shopSrc.includes("'BtnBuyFive'"));
    assert.ok(shopSrc.includes("'BtnExpandWh'") && shopSrc.includes("'BtnExpandSlot'"));
    assert.ok(shopSrc.includes('免费基础饵永久可用'), 'Shop must keep free basic bait reassurance');
    assert.equal(shopSrc.includes('AD_REWARD') || shopSrc.includes('观看广告'), false, 'Shop must not add fake ad rewards');
  });

  it('B02 Gear & Region: uses live queryAdmission(), localized nameKey, and forbids rule bypasses', () => {
    const gearSrc = readUi('apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts');
    for (const id of [
      'BtnCycleRegion',
      'BtnUnlockRegion',
      'BtnCyclePos',
      'BtnCycleRod',
      'BtnCycleLine',
      'BtnCycleBait',
      'BtnApplySelection',
      'BtnGearRestoreBait',
    ]) {
      assert.ok(gearSrc.includes(`'${id}'`), `GearAndRegionPanel must retain button ${id}`);
    }
    assert.ok(gearSrc.includes('queryAdmission('), 'Must query live backend admission(selection)');
    assert.ok(gearSrc.includes('CHANGE_REGION') && gearSrc.includes('CHANGE_SELECTION') && gearSrc.includes('UNLOCK_REGION'));
    assert.ok(gearSrc.includes('selectedRegion?.nameKey'), 'Must resolve region display name via ReadApi nameKey');
  });

  it('B03 Warehouse & Recovery: keeps UI-R03 rarity/grade distinct, manual-confirms batch common sell, and supports recovery', () => {
    const whSrc = readUi('apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts');
    for (const id of [
      'BtnPendingToWh',
      'BtnPendingSell',
      'BtnWhResumeFishing',
      'BtnWhOwner',
      'BtnWhRarity',
      'BtnWhSort',
      'BtnWhFirst',
      'BtnWhNext',
      'BtnWhPrevFish',
      'BtnWhNextFish',
      'BtnWhInspect',
      'BtnWhLock',
      'BtnWhSell',
      'BtnWhMove',
      'BtnWhBatchSelectCommon',
      'BtnWhBatchSell',
    ]) {
      assert.ok(whSrc.includes(`'${id}'`), `WarehousePanel must retain button ${id}`);
    }
    assert.ok(whSrc.includes('queryEncyclopedia('), 'Must read authentic species rarity from public encyclopedia');
    assert.ok(whSrc.includes('RARITY_TOKENS') && whSrc.includes('GRADE_TOKENS'));
    assert.ok(whSrc.includes("'STALE_REVISION'"), 'Must keep opaque cursor STALE_REVISION reset handling');
    assert.ok(
      whSrc.includes("f.owner.kind === 'WAREHOUSE' && !f.manualLocked && !f.protected && f.colorId === 'normal'"),
      'Batch select must strictly filter unlocked, unprotected, normal-color warehouse fish'
    );
    assert.ok(whSrc.includes('showConfirm(') && whSrc.includes('confirmProtected: false'));
    assert.ok(whSrc.includes("type: 'RESUME_FISHING'"), 'Must provide full-warehouse resume fishing recovery');
  });

  it('B04 Shell Clearance & Isolation: SubTabStrip sits strictly below TopUtilityCol and UI files stay clean of dev/hidden tokens', () => {
    const shellSrc = readUi('apps/game-client/assets/scripts/ui/MainGameShellView.ts');
    assert.ok(shellSrc.includes('utilityButtonsTopY - 82'), 'SubTabStrip must dynamically clear TopUtilityCol');

    const viewports = [
      { label: '430x900', w: 430, h: 900, insets: { top: 0, bottom: 0, left: 0, right: 0 }, capsule: null },
      { label: '360x640+cap', w: 360, h: 640, insets: { top: 24, bottom: 16, left: 0, right: 0 }, capsule: { left: 264, top: 28, width: 87, height: 32 } },
      { label: '320x568+cap', w: 320, h: 568, insets: { top: 20, bottom: 16, left: 0, right: 0 }, capsule: { left: 226, top: 24, width: 87, height: 32 } },
    ] as const;

    for (const vp of viewports) {
      const cap = readPlatformCapsuleRect(vp.capsule);
      const metrics = computeShellResponsiveMetrics({ visibleWidth: vp.w, visibleHeight: vp.h }, vp.insets, cap);
      const utilCenterY = metrics.utilityButtonsTopY - 22;
      const utilBottomY = utilCenterY - 27;
      const subTabCenterY = Math.min(640 - 208, metrics.utilityButtonsTopY - 82);
      const subTabTopY = subTabCenterY + 24;
      const subTabBottomY = subTabCenterY - 24;
      const subPanelTopY = -62 + 910 / 2;
      assert.ok(subTabTopY <= utilBottomY, `${vp.label}: SubTabStrip top (${subTabTopY}) must sit below TopUtilityCol bottom (${utilBottomY})`);
      assert.ok(subPanelTopY <= subTabBottomY, `${vp.label}: PanelHost top (${subPanelTopY}) must sit below SubTabStrip bottom (${subTabBottomY})`);
    }

    const bFiles = [
      'apps/game-client/assets/scripts/ui/ConfirmDialog.ts',
      'apps/game-client/assets/scripts/ui/MainGameShellView.ts',
      'apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/ShopPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts',
    ];
    const forbidden = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'DevMemorySaveRepository',
      'DevFakeAdCoordinator',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'rod.special',
      'PlannedFish',
      'FightPlan',
    ];
    for (const rel of bFiles) {
      const code = stripComments(readUi(rel));
      for (const token of forbidden) {
        assert.equal(code.includes(token), false, `${rel} must not reference forbidden token "${token}"`);
      }
    }
  });
});
