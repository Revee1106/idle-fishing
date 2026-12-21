/**
 * FE-UI-002 B3 Aquarium V2 Pure Layout Spec & Helpers (Cocos-free).
 *
 * Strictly read-only presentation helpers mapping public contracts (`TankView`,
 * `PublicFish`, `ShellTankCatalogItem`) to approved UI-001 `04-aquarium.png` visuals
 * without fabricating ornamental yields, unexposed slot-tier counts, or business rules.
 */
import type { Id, PublicFish, TankView, Water } from '@idle-fishing/contracts';
import type { ShellTankCatalogItem } from '../../../app/FormalAppController';
import type { HealingArtKey } from '../ui-kit/HealingArtLoader';

export const AQ_V2_LAYOUT = {
  panelWidth: 700,
  panelHeight: 910,
  contentWidth: 676,
  slotTabWidth: 168,
  slotTabHeight: 44,
  stageCardWidth: 676,
  stageCardHeight: 330,
  stageTankWidth: 640,
  stageTankHeight: 300,
  // Exact 240:156 (1.538:1) source ratio from accepted A fish art — ZERO stretching
  stageFishWidth: 116,
  stageFishHeight: 75,
  cardWidth: 218,
  cardHeight: 132,
  cardFishWidth: 96,
  cardFishHeight: 62,
  catalogCardHeight: 174,
} as const;

export function resolveTankBackdropArtKey(waterType: Water | null | undefined): HealingArtKey {
  if (waterType === 'FRESH') return 'aq_v2_tank_fresh';
  if (waterType === 'SALT') return 'aq_v2_tank_salt';
  if (waterType === 'SPECIAL') return 'aq_v2_tank_special';
  return 'aq_v2_tank_empty';
}

export function resolveTankWaterIconKey(waterType: Water | null | undefined): HealingArtKey {
  if (waterType === 'SALT') return 'aq_v2_icon_water_salt';
  if (waterType === 'SPECIAL') return 'aq_v2_icon_water_special';
  return 'aq_v2_icon_water_fresh';
}

/**
 * Honestly distinguishes built owned tanks from unlocked slot capacity.
 * Public ReadApi does NOT expose `slotTierId` / unlocked slot count (`GAP-03`),
 * so this helper NEVER guesses or fabricates an unlocked slot total.
 */
export function buildTankSlotSummaryText(
  tanks: readonly TankView[],
  lastSlotRejected: boolean
): string {
  if (tanks.length === 0) {
    return '已建 0 缸 · 扩槽见商店';
  }
  const slotNums = tanks
    .map((t) => `#${t.slot}`)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .join('/');
  return lastSlotRejected
    ? `已建 ${tanks.length} 缸 (${slotNums}) · 需扩槽`
    : `已建 ${tanks.length} 缸 (${slotNums})`;
}

/**
 * Computes space ratio safely with BigInt math (no floating overflow on huge Nat strings).
 */
export function computeTankSpaceRatio(usedSpace: string, totalSpace: string): number {
  try {
    const used = BigInt(usedSpace);
    const total = BigInt(totalSpace);
    if (total <= 0n) return 0;
    const clamped = used < 0n ? 0n : used > total ? total : used;
    return Number((clamped * 1000n) / total) / 1000;
  } catch {
    return 0;
  }
}

export interface SelectedFishResolution {
  readonly fish: PublicFish | null;
  readonly stale: boolean;
}

/**
 * Guards MOVE_FISH out against stale explicit selection (B3-04):
 * - If the player explicitly selected a specific `fishId` and that fish is no longer
 *   present in the current tank, returns `{ fish: null, stale: true }` rather than
 *   silently substituting another fish!
 * - If no explicit selection was made, defaults safely to the first fish in the tank.
 */
export function resolveSelectedFishGuard(
  activeTankFish: readonly PublicFish[],
  selectedFishId: Id | null,
  explicitlySelected: boolean
): SelectedFishResolution {
  if (activeTankFish.length === 0) {
    return { fish: null, stale: Boolean(explicitlySelected && selectedFishId) };
  }
  if (selectedFishId) {
    const exact = activeTankFish.find((f) => f.id === selectedFishId);
    if (exact) return { fish: exact, stale: false };
    if (explicitlySelected) return { fish: null, stale: true };
  }
  return { fish: activeTankFish[0], stale: false };
}

export interface UpgradePathEvaluation {
  readonly allowedByPath: boolean;
  readonly eligible: boolean;
  readonly canAttempt: boolean;
  readonly reasonText: string;
}

/**
 * Evaluates whether `catalogItem` can upgrade `activeTank` strictly from public
 * `upgradeFromIds` and `eligible` flags.
 */
export function resolveUpgradeEligibility(
  activeTank: TankView | null | undefined,
  catalogItem: ShellTankCatalogItem | undefined,
  canDispatch: boolean
): UpgradePathEvaluation {
  if (!activeTank) {
    return {
      allowedByPath: false,
      eligible: false,
      canAttempt: false,
      reasonText: '需先购置鱼缸才可升级',
    };
  }
  if (!catalogItem) {
    return {
      allowedByPath: false,
      eligible: false,
      canAttempt: false,
      reasonText: '未选中升级目标型号',
    };
  }
  if (catalogItem.id === activeTank.typeId) {
    return {
      allowedByPath: false,
      eligible: catalogItem.eligible,
      canAttempt: false,
      reasonText: '当前已是该型号，无需升级',
    };
  }
  const allowedByPath = catalogItem.upgradeFromIds.includes(activeTank.typeId);
  if (!allowedByPath) {
    return {
      allowedByPath: false,
      eligible: catalogItem.eligible,
      canAttempt: false,
      reasonText: '当前缸型不可直升至该型号',
    };
  }
  return {
    allowedByPath: true,
    eligible: catalogItem.eligible,
    canAttempt: canDispatch,
    reasonText: catalogItem.eligible ? '符合升级路径与条件' : '升级路径合法，暂未满足解锁条件',
  };
}

export function nextAvailableTankSlot(tanks: readonly TankView[]): number {
  const usedSlots = new Set(tanks.map((t) => t.slot));
  let slot = 1;
  while (usedSlots.has(slot)) slot += 1;
  return slot;
}

export function formatFishProtectionTag(fish: PublicFish): string {
  const tags: string[] = [];
  if (fish.manualLocked) tags.push('已锁');
  if (fish.protected && !fish.manualLocked) tags.push('保护');
  return tags.join('·');
}
