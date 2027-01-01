/**
 * FE-UI-002 B2 Gear & Region V2 Pure Layout Spec & Helpers (Cocos-free).
 *
 * Strictly read-only presentation helpers mapping public contracts (`RegionView`,
 * `EquipmentView`, `Selection`) to approved UI-001 `07-gear-spot-prep.png` visuals
 * without duplicating any backend rule, unlock gate, or admission calculation.
 */
import type { BaitKind, EquipmentView, RegionView, Selection } from '@idle-fishing/contracts';
import type { HealingArtKey } from '../ui-kit/HealingArtLoader';
import { isNatGte } from '../worldmap/WorldMapNat';

export const GEAR_V2_LAYOUT = {
  panelWidth: 700,
  panelHeight: 910,
  stageCardWidth: 676,
  stageCardHeight: 378,
  cutawayWidth: 350,
  cutawayHeight: 200,
  cutawayCenterY: -13,
  rowCardWidth: 676,
  rowCardHeight: 92,
  iconWellSize: 64,
  iconSize: 54,
} as const;

export interface SpotPinCoord {
  readonly x: number;
  readonly y: number;
  readonly pillOffsetY: number;
}

/**
 * Water-surface anchors on the 350x200 (exact 7:4) isometric cutaway dioramas
 * for near/shallow vs mid vs far/deep fishing spots. Purely visual coordinates.
 */
export function resolveSpotPinCoord(
  regionId: string,
  pos: { readonly id: string; readonly distanceM: number; readonly depthM: number },
  index: number,
  total: number
): SpotPinCoord {
  const isDeep = pos.id.includes('deep') || pos.depthM >= 5 || pos.distanceM >= 5;
  const isRiver = regionId.includes('river');
  if (total <= 1) {
    return isRiver ? { x: 2, y: 5, pillOffsetY: -30 } : { x: -10, y: 4, pillOffsetY: -30 };
  }
  if (isDeep) {
    return isRiver ? { x: 68, y: 28, pillOffsetY: 30 } : { x: 76, y: 31, pillOffsetY: 30 };
  }
  if (index === 0) {
    return isRiver ? { x: -34, y: -7, pillOffsetY: -30 } : { x: -42, y: -6, pillOffsetY: -30 };
  }
  return { x: Math.min(80, -30 + index * 54), y: Math.min(32, -6 + index * 16), pillOffsetY: index % 2 === 0 ? -30 : 30 };
}

export function resolveCutawayArtKey(regionId: string): HealingArtKey {
  if (regionId.includes('river') || regionId.includes('stream')) {
    return 'gear_v2_cutaway_river';
  }
  return 'gear_v2_cutaway_pond';
}

export function resolveGearArtKey(
  kind: 'ROD' | 'LINE' | 'BAIT',
  id: string,
  baitKind?: BaitKind
): HealingArtKey {
  const lower = id.toLowerCase();
  if (kind === 'ROD') {
    return lower.includes('basic') ? 'gear_v2_rod_basic' : 'gear_v2_rod_plus';
  }
  if (kind === 'LINE') {
    return lower.includes('basic') ? 'gear_v2_line_basic' : 'gear_v2_line_plus';
  }
  if (baitKind === 'REUSABLE' || lower.includes('reusable') || lower.includes('lure')) {
    return 'shop_v2_bait_lure';
  }
  if (baitKind === 'CONSUMABLE' || lower.includes('consumable') || lower.includes('worm')) {
    return 'shop_v2_bait_worm';
  }
  return 'gear_v2_bait_free';
}

export function selectionKey(sel: Selection): string {
  return `${sel.regionId}|${sel.positionId}|${sel.rodId}|${sel.lineId}|${sel.baitId}`;
}

export function isDraftDifferentFromLive(draft: Selection, live: Selection): boolean {
  return selectionKey(draft) !== selectionKey(live);
}

/**
 * Guarantees `draft.positionId` always belongs to `draft.regionId` when the
 * player switches regions or when public region projections refresh.
 */
export function sanitizeDraftForRegions(
  draft: Selection,
  regions: readonly RegionView[]
): Selection {
  if (regions.length === 0) return draft;
  const region = regions.find((r) => r.id === draft.regionId) ?? regions[0];
  const validPos = region.positions.find((p) => p.id === draft.positionId) ?? region.positions[0];
  if (!validPos) return { ...draft, regionId: region.id };
  if (region.id === draft.regionId && validPos.id === draft.positionId) return draft;
  return { ...draft, regionId: region.id, positionId: validPos.id };
}

export interface RegionUnlockUiState {
  readonly statusText: string;
  readonly buttonText: string;
  readonly buttonVariant: 'MINT' | 'GOLD' | 'DISABLED';
  readonly buttonEnabled: boolean;
  readonly tone: 'UNLOCKED' | 'ELIGIBLE' | 'LOCKED';
}

export function resolveRegionUnlockUiState(
  region: RegionView | undefined,
  canDispatch: boolean,
  playerGold?: string | null
): RegionUnlockUiState {
  if (!region) {
    return {
      statusText: '同步钓场中…',
      buttonText: '不可操作',
      buttonVariant: 'DISABLED',
      buttonEnabled: false,
      tone: 'LOCKED',
    };
  }
  if (region.unlocked) {
    return {
      statusText: '√ 地区已解锁',
      buttonText: '已解锁',
      buttonVariant: 'DISABLED',
      buttonEnabled: false,
      tone: 'UNLOCKED',
    };
  }
  if (region.eligible) {
    const canAfford = playerGold === undefined ? true : isNatGte(playerGold, region.cost);
    if (!canAfford) {
      return {
        statusText: `金币不足 · 需 ${region.cost} 金`,
        buttonText: `金币不足 (${region.cost}金)`,
        buttonVariant: 'DISABLED',
        buttonEnabled: false,
        tone: 'LOCKED',
      };
    }
    return {
      statusText: `可解锁 · 需 ${region.cost} 金`,
      buttonText: `解锁 (${region.cost}金)`,
      buttonVariant: canDispatch ? 'GOLD' : 'DISABLED',
      buttonEnabled: canDispatch,
      tone: 'ELIGIBLE',
    };
  }
  return {
    statusText: `暂未满足解锁条件 (${region.cost} 金)`,
    buttonText: `未满足 (${region.cost}金)`,
    buttonVariant: 'DISABLED',
    buttonEnabled: false,
    tone: 'LOCKED',
  };
}

export function formatBaitStockLine(
  eq: EquipmentView | undefined,
  baitStock: Readonly<Record<string, string>>,
  baitId: string
): string {
  if (eq?.baitKind === 'FREE') {
    return `免费无限可用 · 诱鱼 ${eq.attraction ?? 1}x`;
  }
  if (eq?.baitKind === 'REUSABLE') {
    return `${eq.owned ? '永久拟饵 (已拥有)' : '永久拟饵 (未拥有)'} · 诱鱼 ${eq.attraction ?? 1}x`;
  }
  const stock = baitStock[baitId] ?? eq?.stock ?? '0';
  return `当前持有：${stock} 个 · 诱鱼 ${eq?.attraction ?? 1}x`;
}
