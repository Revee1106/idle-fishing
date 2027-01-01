/**
 * FE-UI-002 B5-B World Map Pure Layout, Anchor, Cover-Transform & Status Spec (Cocos-free).
 *
 * Strictly honors OWNER-B5-B-DESIGN-02-R1-01 (GAP-01 errata):
 * - Single shared clean 5-region base map (`450x969`, ratio matching `756x1628`).
 * - Isotropic Cover scaling over the actual live visible canvas rectangle;
 *   every landmark signpost & hit target transforms synchronously from the exact
 *   same Cover parameters so anchors and hitboxes never drift across viewports.
 * - Zero hardcoded "only 2 regions" assumption: any public region returned by
 *   `regions()` with an anchor renders on the map; any public region without a
 *   dedicated anchor automatically routes to the accessible fallback entry bar.
 * - Pure presentation helpers ONLY: NEVER recomputes backend admission formulas.
 */
import type { AdmissionResult, ErrorCode, RegionView } from '@idle-fishing/contracts';
import type { B5AOverlayViewport } from '../b5a/FullscreenLayoutSpec';
import { isNatGte } from './WorldMapNat';

export const WORLDMAP_BASE_WIDTH = 450;
export const WORLDMAP_BASE_HEIGHT = 969;
export const WORLDMAP_MIN_TOUCH_SIZE = 88;

export interface WorldMapAnchor {
  readonly regionId: string;
  /** Normalized horizontal coordinate [0..1] from LEFT edge of base map image. */
  readonly u: number;
  /** Normalized vertical coordinate [0..1] from TOP edge of base map image. */
  readonly v: number;
  /** Optional water-surface ripple / floating bobber position (normalized from TOP-LEFT). */
  readonly rippleU?: number;
  readonly rippleV?: number;
}

/**
 * Known visual anchors aligned with R1 `00-map-5regions-clean-base.png` (`756x1628`).
 * Purely visual metadata — NEVER dictates which regions exist or are unlocked.
 */
const DEFAULT_ANCHORS: Readonly<Record<string, WorldMapAnchor>> = {
  'region.pond': {
    regionId: 'region.pond',
    u: 0.397,
    v: 0.614,
    rippleU: 0.435,
    rippleV: 0.678,
  },
  'region.river': {
    regionId: 'region.river',
    u: 0.725,
    v: 0.455,
  },
};

export interface PondBobberPlacement {
  readonly rippleX: number;
  readonly rippleY: number;
  readonly bobberX: number;
  readonly bobberY: number;
  readonly bobberTopY: number;
  readonly pillBottomY: number;
  readonly clearancePx: number;
}

/**
 * Guarantees the floating pond bobber & water ripples stay strictly below the
 * region marker's lower status pill (pill center -28, height 32 => bottom -44)
 * with at least `minClearancePx` logical separation across all viewports.
 */
export function resolvePondBobberPlacement(
  markerY: number,
  rippleX: number,
  rippleY: number,
  minClearancePx = 14
): PondBobberPlacement {
  const pillBottomY = markerY - 44;
  const bobberOffsetY = 8;
  const bobberHalfH = 18;
  const maxAllowedRippleY = pillBottomY - minClearancePx - bobberOffsetY - bobberHalfH;
  const safeRippleY = Number(Math.min(rippleY, maxAllowedRippleY).toFixed(2));
  const bobberY = Number((safeRippleY + bobberOffsetY).toFixed(2));
  const bobberTopY = Number((bobberY + bobberHalfH).toFixed(2));
  return {
    rippleX: Number(rippleX.toFixed(2)),
    rippleY: safeRippleY,
    bobberX: Number(rippleX.toFixed(2)),
    bobberY,
    bobberTopY,
    pillBottomY: Number(pillBottomY.toFixed(2)),
    clearancePx: Number((pillBottomY - bobberTopY).toFixed(2)),
  };
}

export interface WaterRulerLabelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WaterRulerLayout {
  readonly originX: number;
  readonly originY: number;
  readonly originRadius: number;
  readonly landX: number;
  readonly landY: number;
  readonly landRadius: number;
  readonly originLabel: WaterRulerLabelBox;
  readonly distLabel: WaterRulerLabelBox;
  readonly depthLabel: WaterRulerLabelBox;
  readonly reqLabel: WaterRulerLabelBox;
}

/**
 * Pure non-overlapping geometry inside `DrawerWaterRuler` (656 x 118, x in [-328..328], y in [-59..59]).
 * Places all 4 labels strictly outside the line-and-dot bounding rectangle on its 4 distinct sides:
 * LEFT (`竿尖`), TOP (`抛距`), RIGHT (`水深`), BOTTOM (`需线`).
 */
export function computeWaterRulerLayout(distanceM: number, depthM: number): WaterRulerLayout {
  const originX = -236;
  const originY = 26;
  const originRadius = 6;
  const landRadius = 6;
  const maxDist = Math.max(8, distanceM);
  const maxDepth = Math.max(8, depthM);
  const clampedDist = Math.max(1, distanceM);
  const clampedDepth = Math.max(1, depthM);
  const landX = originX + Math.round((clampedDist / maxDist) * 336);
  const landY = originY - Math.round((clampedDepth / maxDepth) * 48);

  const originLabel: WaterRulerLabelBox = { x: -286, y: originY, width: 60, height: 22 };
  const distLabelW = 116;
  const distLabelX = Math.max(-168, Math.min(200, Math.round((originX + landX) / 2)));
  const distLabel: WaterRulerLabelBox = { x: distLabelX, y: originY + 20, width: distLabelW, height: 20 };

  const depthLabelW = 112;
  const depthLabelX = Math.min(264, landX + 14 + depthLabelW / 2);
  const depthLabelY = Math.round((originY + landY) / 2);
  const depthLabel: WaterRulerLabelBox = { x: depthLabelX, y: depthLabelY, width: depthLabelW, height: 20 };

  const reqLabelW = 148;
  const reqLabelX = Math.max(-210, Math.min(210, Math.round((originX + landX) / 2)));
  const reqLabel: WaterRulerLabelBox = { x: reqLabelX, y: -44, width: reqLabelW, height: 20 };

  return {
    originX,
    originY,
    originRadius,
    landX,
    landY,
    landRadius,
    originLabel,
    distLabel,
    depthLabel,
    reqLabel,
  };
}

export function resolveWorldMapAnchor(
  regionId: string,
  extraAnchors?: Readonly<Record<string, WorldMapAnchor>>
): WorldMapAnchor | null {
  if (extraAnchors && Object.prototype.hasOwnProperty.call(extraAnchors, regionId)) {
    return extraAnchors[regionId];
  }
  if (Object.prototype.hasOwnProperty.call(DEFAULT_ANCHORS, regionId)) {
    return DEFAULT_ANCHORS[regionId];
  }
  return null;
}

export interface WorldMapCoverTransform {
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly scale: number;
  readonly drawnWidth: number;
  readonly drawnHeight: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly cropLeftPx: number;
  readonly cropRightPx: number;
  readonly cropTopPx: number;
  readonly cropBottomPx: number;
}

/**
 * Computes isotropic Cover placement of the base map image over the entire visible
 * canvas (`vp.coverWidth x vp.coverHeight`, centered at `vp.coverCenterX/Y`).
 */
export function computeWorldMapCoverTransform(
  vp: B5AOverlayViewport,
  sourceWidth = WORLDMAP_BASE_WIDTH,
  sourceHeight = WORLDMAP_BASE_HEIGHT
): WorldMapCoverTransform {
  const sw = Math.max(1, sourceWidth);
  const sh = Math.max(1, sourceHeight);
  const scale = Math.max(vp.coverWidth / sw, vp.coverHeight / sh);
  const drawnWidth = Math.ceil(sw * scale);
  const drawnHeight = Math.ceil(sh * scale);
  const excessW = Math.max(0, drawnWidth - vp.coverWidth);
  const excessH = Math.max(0, drawnHeight - vp.coverHeight);
  return {
    sourceWidth: sw,
    sourceHeight: sh,
    scale,
    drawnWidth,
    drawnHeight,
    centerX: vp.coverCenterX,
    centerY: vp.coverCenterY,
    cropLeftPx: Number((excessW / 2).toFixed(2)),
    cropRightPx: Number((excessW / 2).toFixed(2)),
    cropTopPx: Number((excessH / 2).toFixed(2)),
    cropBottomPx: Number((excessH / 2).toFixed(2)),
  };
}

/**
 * Transforms a normalized top-left anchor `(u, v)` directly into `MainGameShellRoot`
 * local coordinates (+Y up) using the exact same Cover transform as the base sprite.
 */
export function mapAnchorToLocal(
  cover: WorldMapCoverTransform,
  u: number,
  v: number,
  clampBounds?: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number }
): { readonly x: number; readonly y: number } {
  let x = cover.centerX + (u - 0.5) * cover.drawnWidth;
  let y = cover.centerY + (0.5 - v) * cover.drawnHeight;
  if (clampBounds) {
    x = Math.max(clampBounds.minX, Math.min(clampBounds.maxX, x));
    y = Math.max(clampBounds.minY, Math.min(clampBounds.maxY, y));
  }
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

export interface WorldMapChromeLayout {
  readonly backPillX: number;
  readonly backPillY: number;
  readonly backPillWidth: number;
  readonly backPillHeight: number;
  readonly statPillX: number;
  readonly statPillY: number;
  readonly statPillWidth: number;
  readonly statPillHeight: number;
  readonly fallbackBarY: number;
  readonly fallbackBarWidth: number;
  readonly fallbackBarHeight: number;
  readonly drawerMaxHeight: number;
  readonly drawerBottomY: number;
  readonly safeMinX: number;
  readonly safeMaxX: number;
  readonly safeMinSignY: number;
  readonly safeMaxSignY: number;
}

export function computeWorldMapChromeLayout(
  vp: B5AOverlayViewport,
  navTopY: number
): WorldMapChromeLayout {
  const safeTop = Math.min(vp.safeTop - 12, vp.capsuleBottomY - 12);
  const backPillWidth = 216;
  const backPillHeight = WORLDMAP_MIN_TOUCH_SIZE;
  const backPillX = Math.round(vp.safeLeft + 24 + backPillWidth / 2);
  const backPillY = Math.round(safeTop - backPillHeight / 2);

  const statPillWidth = 248;
  const statPillHeight = 52;
  const statPillX = Math.round(vp.safeLeft + 24 + statPillWidth / 2);
  const statPillY = Math.round(backPillY - backPillHeight / 2 - 10 - statPillHeight / 2);

  const fallbackBarWidth = Math.min(672, Math.max(320, Math.round(vp.safeWidth - 36)));
  const fallbackBarHeight = WORLDMAP_MIN_TOUCH_SIZE;
  const fallbackBarY = Math.round(navTopY + 12 + fallbackBarHeight / 2);

  const usableAboveNav = Math.max(360, safeTop - navTopY);
  const isCompact = vp.safeHeight <= 1300;
  const drawerRatio = isCompact ? 0.58 : 0.45;
  const maxAllowedDrawerH = Math.max(460, Math.floor((usableAboveNav - 20) / 2) * 2);
  const desiredDrawerH = Math.round(Math.max(460, usableAboveNav * drawerRatio) / 2) * 2;
  const drawerMaxHeight = Math.min(maxAllowedDrawerH, desiredDrawerH);

  return {
    backPillX,
    backPillY,
    backPillWidth,
    backPillHeight,
    statPillX,
    statPillY,
    statPillWidth,
    statPillHeight,
    fallbackBarY,
    fallbackBarWidth,
    fallbackBarHeight,
    drawerMaxHeight,
    drawerBottomY: navTopY,
    safeMinX: vp.safeLeft + 108,
    safeMaxX: vp.safeRight - 108,
    safeMinSignY: navTopY + 154,
    safeMaxSignY: statPillY - statPillHeight / 2 - 58,
  };
}

export type WorldMapRegionStatusKind =
  | 'CURRENT'
  | 'UNLOCKED'
  | 'CAN_UNLOCK'
  | 'INSUFFICIENT_GOLD'
  | 'CONDITION_UNMET';

export interface WorldMapRegionStatus {
  readonly kind: WorldMapRegionStatusKind;
  readonly pillText: string;
  readonly detailHint: string;
  readonly canRequestUnlock: boolean;
}

/**
 * Strictly prioritizes `unlocked` over `eligible`, then compares `playerGold` vs
 * `region.cost` using exact decimal `Nat` semantics (`BigInt`).
 */
export function resolveWorldMapRegionStatus(
  region: RegionView,
  currentRegionId: string | null | undefined,
  playerGold: string | null | undefined
): WorldMapRegionStatus {
  if (region.unlocked) {
    if (currentRegionId && region.id === currentRegionId) {
      return {
        kind: 'CURRENT',
        pillText: '当前所在',
        detailHint: '当前正在这片水域垂钓',
        canRequestUnlock: false,
      };
    }
    return {
      kind: 'UNLOCKED',
      pillText: '已解锁',
      detailHint: '可以查看钓位并前往垂钓',
      canRequestUnlock: false,
    };
  }
  if (!region.eligible) {
    return {
      kind: 'CONDITION_UNMET',
      pillText: '条件未满足',
      detailHint: '暂未满足解锁条件',
      canRequestUnlock: false,
    };
  }
  if (!isNatGte(playerGold, region.cost)) {
    return {
      kind: 'INSUFFICIENT_GOLD',
      pillText: `金币不足 · ${region.cost}金`,
      detailHint: `需要 ${region.cost} 金解锁，当前余额 ${playerGold ?? '0'} 金`,
      canRequestUnlock: false,
    };
  }
  return {
    kind: 'CAN_UNLOCK',
    pillText: `可解锁 · ${region.cost}金`,
    detailHint: `满足解锁条件，点击解锁后可确认花费 ${region.cost} 金`,
    canRequestUnlock: true,
  };
}

export interface PartitionedPublicRegions {
  readonly mapped: readonly { readonly region: RegionView; readonly anchor: WorldMapAnchor }[];
  readonly unmapped: readonly RegionView[];
}

export function partitionPublicRegions(
  regions: readonly RegionView[],
  extraAnchors?: Readonly<Record<string, WorldMapAnchor>>
): PartitionedPublicRegions {
  const mapped: { region: RegionView; anchor: WorldMapAnchor }[] = [];
  const unmapped: RegionView[] = [];
  for (const region of regions) {
    const anchor = resolveWorldMapAnchor(region.id, extraAnchors);
    if (anchor) {
      mapped.push({ region, anchor });
    } else {
      unmapped.push(region);
    }
  }
  return { mapped, unmapped };
}

/** Formats backend-returned `requiredLineM` / `effectiveLineM` to 1 decimal place (no recalculation!). */
export function formatAdmissionLineM(valueM: number | undefined | null): string {
  if (typeof valueM !== 'number' || !Number.isFinite(valueM) || valueM < 0) return '-';
  return `${valueM.toFixed(1)}m`;
}

export function formatAdmissionFailureLines(
  admission: AdmissionResult,
  targetDistanceM: number,
  targetDepthM: number
): readonly string[] {
  if (admission.allowed) return [];
  const lines: string[] = [];
  const seen = new Set<ErrorCode>();
  for (const code of admission.reasons) {
    if (seen.has(code)) continue;
    seen.add(code);
    switch (code) {
      case 'CAST_TOO_FAR':
        lines.push(`× 抛距不足（需 ${targetDistanceM}m）`);
        break;
      case 'DEPTH_TOO_DEEP':
        lines.push(`× 水深不足（需 ${targetDepthM}m）`);
        break;
      case 'LINE_TOO_SHORT':
        lines.push(
          `× 线长不足（需 ${formatAdmissionLineM(admission.requiredLineM)}，可用 ${formatAdmissionLineM(admission.effectiveLineM)}）`
        );
        break;
      case 'LOCKED':
        lines.push('× 该水域或装备尚未解锁');
        break;
      case 'NOT_OWNED':
        lines.push('× 尚未拥有所选装备');
        break;
      case 'INVALID_SELECTION':
        lines.push('× 所选钓位暂不可用，请重新选择');
        break;
      case 'NOT_FOUND':
        lines.push('× 找不到对应的钓位或装备');
        break;
      default:
        lines.push('× 当前装备暂无法在此垂钓');
        break;
    }
  }
  if (lines.length === 0) {
    lines.push('× 当前装备暂无法在此垂钓');
  }
  return lines;
}
