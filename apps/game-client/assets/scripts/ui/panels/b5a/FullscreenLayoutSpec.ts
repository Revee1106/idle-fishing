/**
 * FE-UI-002 B5-A Fullscreen, Safe-Area, Capsule & Tab Layout Specification.
 *
 * Pure TypeScript geometry module (zero Cocos runtime dependency) shared by
 * `MainGameShellView`, `CollectionPanel`, `WelcomePostcardOverlay`,
 * `ConfirmDialog`, and headless Node unit tests.
 *
 * Fixes:
 * - B5-A-01: Dynamic `SubTabStrip` -> `panelHost` clearance so double-row tabs
 *   on `collection`/`aquarium` (and `gear`/`stats`) never overlap on any capsule
 *   height or tall phone ratio.
 * - B5-A-02: Full-bleed background, top header backdrop, unified 5-page bottom
 *   navigation bar + bottom safe-area skirt (zero vertical jump on tab switch).
 * - B5-A-03: Full-visible-canvas backdrop/scrim/input-blocking geometry for
 *   `WelcomePostcardOverlay` and `ConfirmDialog` with isotropic card fitting.
 */
import type { CanvasSafeTransform, MenuButtonCapsuleRect } from '../../../app/ViewportSafeArea';

export interface Rect2D {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export function makeRect(centerX: number, centerY: number, width: number, height: number): Rect2D {
  const hw = width / 2;
  const hh = height / 2;
  return {
    left: centerX - hw,
    right: centerX + hw,
    bottom: centerY - hh,
    top: centerY + hh,
    width,
    height,
    centerX,
    centerY,
  };
}

export function rectsOverlap(a: Rect2D, b: Rect2D, epsilon = 0.001): boolean {
  return !(
    a.right <= b.left + epsilon ||
    b.right <= a.left + epsilon ||
    a.top <= b.bottom + epsilon ||
    b.top <= a.bottom + epsilon
  );
}

/** Positive value means vertical gap between `upper` bottom edge and `lower` top edge. */
export function verticalGap(upper: Rect2D, lower: Rect2D): number {
  return upper.bottom - lower.top;
}

export function rectContains(outer: Rect2D, inner: Rect2D, epsilon = 0.5): boolean {
  return (
    outer.left <= inner.left + epsilon &&
    outer.right + epsilon >= inner.right &&
    outer.bottom <= inner.bottom + epsilon &&
    outer.top + epsilon >= inner.top
  );
}

export interface B5AOverlayViewport {
  readonly visibleLeft: number;
  readonly visibleRight: number;
  readonly visibleBottom: number;
  readonly visibleTop: number;
  readonly coverCenterX: number;
  readonly coverCenterY: number;
  readonly coverWidth: number;
  readonly coverHeight: number;
  readonly safeLeft: number;
  readonly safeRight: number;
  readonly safeBottom: number;
  readonly safeTop: number;
  readonly safeWidth: number;
  readonly safeHeight: number;
  readonly capsuleBottomY: number;
}

export interface B5AShellLayoutInput {
  readonly shellWidth: number;
  readonly shellHeight: number;
  readonly canvasVisibleWidth: number;
  readonly canvasVisibleHeight: number;
  readonly transform: CanvasSafeTransform;
  readonly visibleCssHeight: number;
  readonly canvasRectTop?: number;
  readonly canvasRectHeight?: number;
  readonly capsuleRect: MenuButtonCapsuleRect | null;
  readonly panelHeight: number;
}

export interface B5AShellLayoutResult {
  readonly coverBleed: number;
  readonly overlayViewport: B5AOverlayViewport;
  readonly navWidth: number;
  readonly navHeight: number;
  readonly navBottomY: number;
  readonly navCenterY: number;
  readonly navTopY: number;
  readonly navSkirtActive: boolean;
  readonly navSkirtHeight: number;
  readonly navSkirtCenterY: number;
  readonly homeBottomShift: number;
  readonly headerBackdropHeight: number;
  readonly headerBackdropCenterY: number;
  readonly headerBottomY: number;
  readonly nonHomePlayerPillY: number;
  readonly nonHomeUtilCenterY: number;
  readonly nonHomeStatusY: number;
  readonly homeUtilCenterY: number;
  readonly subTabHeight: number;
  readonly subTabCenterY: number;
  readonly subTabBottomY: number;
  readonly subTabPanelTopLimit: number;
  readonly plainPanelTopLimit: number;
  readonly contentBottomLimit: number;
  readonly subTabPanelY: number;
  readonly subTabPanelScale: number;
  readonly plainPanelY: number;
  readonly plainPanelScale: number;
}

const COVER_BLEED = 8;
const NAV_HEIGHT = 112;
const MAX_HOME_TALL_SHIFT = 200;
const SUB_TAB_HEIGHT = 48;
const MIN_PANEL_SCALE = 0.75;

function fitPanelIntoRange(
  topLimit: number,
  bottomLimit: number,
  panelHeight: number,
  allowTopOffset: boolean
): { readonly y: number; readonly scale: number } {
  const availH = Math.max(100, topLimit - bottomLimit);
  const scale =
    availH < panelHeight
      ? Math.max(MIN_PANEL_SCALE, Number((availH / panelHeight).toFixed(4)))
      : 1;
  const scaledH = panelHeight * scale;
  const topOffset = allowTopOffset
    ? Math.min(20, Math.floor(Math.max(0, availH - scaledH) * 0.12))
    : 0;
  const y = Math.max(bottomLimit + scaledH / 2, topLimit - topOffset - scaledH / 2);
  return {
    y: Number(y.toFixed(2)),
    scale,
  };
}

/**
 * Computes full-bleed background, unified 5-page bottom bar, capsule-safe top chrome,
 * non-overlapping `SubTabStrip`, and dynamically cleared `panelHost` metrics in
 * `MainGameShellRoot` local coordinates (origin at shell center, +Y up).
 */
export function computeB5AShellLayout(input: B5AShellLayoutInput): B5AShellLayoutResult {
  const scale = Math.max(0.05, input.transform.scale);
  const invScale = 1 / scale;

  const visW = Math.max(1, input.canvasVisibleWidth);
  const visH = Math.max(1, input.canvasVisibleHeight);
  const visibleLeft = (-visW / 2 - input.transform.offsetX) * invScale;
  const visibleRight = (visW / 2 - input.transform.offsetX) * invScale;
  const visibleBottom = (-visH / 2 - input.transform.offsetY) * invScale;
  const visibleTop = (visH / 2 - input.transform.offsetY) * invScale;

  const coverWidth = Math.ceil((visibleRight - visibleLeft) + COVER_BLEED * 2);
  const coverHeight = Math.ceil((visibleTop - visibleBottom) + COVER_BLEED * 2);
  const coverCenterX = (visibleLeft + visibleRight) / 2;
  const coverCenterY = (visibleBottom + visibleTop) / 2;

  const safeHalfW = input.transform.usableCanvasWidth / (2 * scale);
  const safeHalfH = input.transform.usableCanvasHeight / (2 * scale);
  const safeLeft = -safeHalfW;
  const safeRight = safeHalfW;
  const safeBottom = -safeHalfH;
  const safeTop = safeHalfH;

  const rectTop = Number.isFinite(input.canvasRectTop) ? input.canvasRectTop! : 0;
  const rectH = Math.max(
    1,
    Number.isFinite(input.canvasRectHeight) ? input.canvasRectHeight! : input.visibleCssHeight
  );
  const sy = visH / rectH;
  let capsuleBottomY = safeTop - 16;
  if (input.capsuleRect) {
    const capBottomCss = Math.max(0, input.capsuleRect.bottom - rectTop);
    const capBottomCanvasY = visH / 2 - capBottomCss * sy;
    capsuleBottomY = (capBottomCanvasY - input.transform.offsetY) * invScale;
  }

  const overlayViewport: B5AOverlayViewport = {
    visibleLeft,
    visibleRight,
    visibleBottom,
    visibleTop,
    coverCenterX,
    coverCenterY,
    coverWidth,
    coverHeight,
    safeLeft,
    safeRight,
    safeBottom,
    safeTop,
    safeWidth: safeRight - safeLeft,
    safeHeight: safeTop - safeBottom,
    capsuleBottomY,
  };

  // Unified bottom nav anchored at safe bottom for ALL 5 primary pages (zero tab-switch jump).
  const navBottomY = Math.max(safeBottom, -input.shellHeight / 2 - MAX_HOME_TALL_SHIFT);
  const navCenterY = navBottomY + NAV_HEIGHT / 2;
  const navTopY = navBottomY + NAV_HEIGHT;
  const homeBottomShift = Math.max(
    0,
    Math.min(MAX_HOME_TALL_SHIFT, Math.round(-input.shellHeight / 2 - navBottomY))
  );
  const navWidth = Math.max(input.shellWidth, coverWidth);

  const skirtTop = navBottomY + 2;
  const skirtBottom = visibleBottom - COVER_BLEED;
  const navSkirtActive = navBottomY > visibleBottom - 2;
  const navSkirtHeight = Math.max(40, Math.ceil(skirtTop - skirtBottom));
  const navSkirtCenterY = (skirtTop + skirtBottom) / 2;

  // Non-home single-row compact top chrome strictly below safeTop and capsuleBottomY.
  const utilTopY = Math.min(safeTop - 10, capsuleBottomY - 10);
  const nonHomeUtilCenterY = utilTopY - 28;
  const nonHomePlayerPillY = nonHomeUtilCenterY;
  const nonHomeStatusY = nonHomePlayerPillY - 45;
  const headerBottomY = nonHomeUtilCenterY - 44;
  const headerTopY = visibleTop + COVER_BLEED;
  const headerBackdropHeight = Math.max(120, Math.ceil(headerTopY - headerBottomY));
  const headerBackdropCenterY = (headerTopY + headerBottomY) / 2;

  // Home vertical utility column keeps accepted V1 01-fishing-home composition.
  const topExtra = Math.max(0, safeTop - input.shellHeight / 2);
  const homeUtilTopY = Math.min(
    safeTop - 14,
    capsuleBottomY - 14,
    input.shellHeight / 2 - 118 + Math.min(72, topExtra)
  );
  const homeUtilCenterY = homeUtilTopY - 138;

  // Shared SubTabStrip (height 48, button height 44) strictly below headerBottomY.
  const subTabTopY = headerBottomY - 8;
  const subTabCenterY = subTabTopY - SUB_TAB_HEIGHT / 2;
  const subTabBottomY = subTabTopY - SUB_TAB_HEIGHT;

  // Panel top limits guarantee generous vertical separation from SubTabStrip & header.
  const subTabPanelTopLimit = subTabBottomY - 6;
  const plainPanelTopLimit = headerBottomY - 10;
  const contentBottomLimit = navTopY + 8;

  const subFit = fitPanelIntoRange(subTabPanelTopLimit, contentBottomLimit, input.panelHeight, false);
  const plainFit = fitPanelIntoRange(plainPanelTopLimit, contentBottomLimit, input.panelHeight, true);

  return {
    coverBleed: COVER_BLEED,
    overlayViewport,
    navWidth,
    navHeight: NAV_HEIGHT,
    navBottomY: Number(navBottomY.toFixed(2)),
    navCenterY: Number(navCenterY.toFixed(2)),
    navTopY: Number(navTopY.toFixed(2)),
    navSkirtActive,
    navSkirtHeight,
    navSkirtCenterY: Number(navSkirtCenterY.toFixed(2)),
    homeBottomShift,
    headerBackdropHeight,
    headerBackdropCenterY: Number(headerBackdropCenterY.toFixed(2)),
    headerBottomY: Number(headerBottomY.toFixed(2)),
    nonHomePlayerPillY: Number(nonHomePlayerPillY.toFixed(2)),
    nonHomeUtilCenterY: Number(nonHomeUtilCenterY.toFixed(2)),
    nonHomeStatusY: Number(nonHomeStatusY.toFixed(2)),
    homeUtilCenterY: Number(homeUtilCenterY.toFixed(2)),
    subTabHeight: SUB_TAB_HEIGHT,
    subTabCenterY: Number(subTabCenterY.toFixed(2)),
    subTabBottomY: Number(subTabBottomY.toFixed(2)),
    subTabPanelTopLimit: Number(subTabPanelTopLimit.toFixed(2)),
    plainPanelTopLimit: Number(plainPanelTopLimit.toFixed(2)),
    contentBottomLimit: Number(contentBottomLimit.toFixed(2)),
    subTabPanelY: subFit.y,
    subTabPanelScale: subFit.scale,
    plainPanelY: plainFit.y,
    plainPanelScale: plainFit.scale,
  };
}

export interface B5ACollectionLayout {
  readonly colWidth: number;
  readonly colHeight: number;
  readonly tabRowY: number;
  readonly tabRowWidth: number;
  readonly tabRowHeight: number;
  readonly tabButtonWidth: number;
  readonly tabButtonHeight: number;
  readonly tabButtonX: readonly [number, number, number, number];
  readonly stageHostY: number;
  readonly stageHostWidth: number;
  readonly stageHostHeight: number;
  readonly pageRowY: number;
  readonly pageRowWidth: number;
  readonly pageRowHeight: number;
  readonly pageButtonX: readonly [number, number, number];
  readonly pageButtonWidths: readonly [number, number, number];
  readonly pageButtonHeight: number;
}

/**
 * Explicit deterministic coordinates for `CollectionPanel` (`CollectionCol` 684x894)
 * so both runtime Cocos and headless Node tests share identical zero-overlap geometry.
 */
export function computeB5ACollectionLayout(
  panelWidth = 700,
  panelHeight = 910
): B5ACollectionLayout {
  const colWidth = panelWidth - 16; // 684
  const colHeight = panelHeight - 16; // 894
  const topY = colHeight / 2 - 4; // +443
  const tabRowHeight = 44;
  const tabRowY = topY - tabRowHeight / 2; // +421
  const spacingY = 8;
  const stageHostHeight = 764;
  const stageHostY = tabRowY - tabRowHeight / 2 - spacingY - stageHostHeight / 2; // +9
  const pageRowHeight = 46;
  const pageRowY = stageHostY - stageHostHeight / 2 - spacingY - pageRowHeight / 2; // -404

  // 4 sub-tab buttons (162 wide, 8 gap -> total 672 centered inside 676)
  const tabButtonWidth = 162;
  const tabButtonHeight = 42;
  const tabGap = 8;
  const tabStep = tabButtonWidth + tabGap; // 170
  const tabButtonX: readonly [number, number, number, number] = [
    -1.5 * tabStep, // -255
    -0.5 * tabStep, // -85
    0.5 * tabStep, // +85
    1.5 * tabStep, // +255
  ];

  // 3 bottom pagination buttons (218, 218, 224, gap 8 -> total 676)
  const pageButtonWidths: readonly [number, number, number] = [218, 218, 224];
  const pageGap = 8;
  const pageLeft = -676 / 2;
  const p0 = pageLeft + pageButtonWidths[0] / 2; // -229
  const p1 = pageLeft + pageButtonWidths[0] + pageGap + pageButtonWidths[1] / 2; // -3
  const p2 = pageLeft + pageButtonWidths[0] + pageGap + pageButtonWidths[1] + pageGap + pageButtonWidths[2] / 2; // +226

  return {
    colWidth,
    colHeight,
    tabRowY,
    tabRowWidth: 676,
    tabRowHeight,
    tabButtonWidth,
    tabButtonHeight,
    tabButtonX,
    stageHostY,
    stageHostWidth: 676,
    stageHostHeight,
    pageRowY,
    pageRowWidth: 676,
    pageRowHeight,
    pageButtonX: [p0, p1, p2],
    pageButtonWidths,
    pageButtonHeight: 44,
  };
}

export interface B5AOverlayCardLayout {
  readonly backdropWidth: number;
  readonly backdropHeight: number;
  readonly cardScale: number;
  readonly cardLocalX: number;
  readonly cardLocalY: number;
}

/**
 * Computes isotropic `cover` backdrop size (zero stretch distortion) and safe
 * centered card transform clearing both the WeChat capsule and bottom safe area.
 */
export function computeB5AOverlayCardLayout(
  vp: B5AOverlayViewport,
  cardWidth: number,
  cardHeight: number,
  topProtrusion = 0,
  backdropSourceWidth = 720,
  backdropSourceHeight = 1280
): B5AOverlayCardLayout {
  const srcW = Math.max(1, backdropSourceWidth);
  const srcH = Math.max(1, backdropSourceHeight);
  const coverScale = Math.max(vp.coverWidth / srcW, vp.coverHeight / srcH);
  const backdropWidth = Math.ceil(srcW * coverScale);
  const backdropHeight = Math.ceil(srcH * coverScale);

  const safeTopY = Math.min(vp.safeTop - 12, vp.capsuleBottomY - 12);
  const safeBottomY = vp.safeBottom + 16;
  const availW = Math.max(200, vp.safeWidth - 24);
  const availH = Math.max(240, safeTopY - safeBottomY);
  const totalCardH = cardHeight + Math.max(0, topProtrusion);
  const cardScale = Number(
    Math.min(1, availW / Math.max(1, cardWidth), availH / Math.max(1, totalCardH)).toFixed(4)
  );

  const visualCenterY = (safeTopY + safeBottomY) / 2;
  const cardLocalY = Number(
    (visualCenterY - (Math.max(0, topProtrusion) * cardScale) / 2).toFixed(2)
  );
  const cardLocalX = 0;

  return {
    backdropWidth,
    backdropHeight,
    cardScale,
    cardLocalX,
    cardLocalY,
  };
}
