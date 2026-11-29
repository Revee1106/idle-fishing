/**
 * FE-001 Work Package A: Pure viewport & safe-area layout calculator.
 * Platform-independent so Node tests and Cocos FormalShellView share one source of truth.
 */

export interface RawViewportMetrics {
  readonly visibleWidth: number;
  readonly visibleHeight: number;
}

export interface SafeAreaInsets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface ViewportSafeAreaLayout {
  readonly visibleWidth: number;
  readonly visibleHeight: number;
  readonly designWidth: number;
  readonly designHeight: number;
  readonly orientation: 'PORTRAIT' | 'LANDSCAPE';
  readonly scale: number;
  readonly safeInsets: SafeAreaInsets;
  readonly contentRect: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly minActionButtonHeight: number;
  readonly buttonsReachable: boolean;
  readonly bannerVisible: boolean;
}

export interface CanvasSafeTransformInput {
  readonly visibleCssWidth: number;
  readonly visibleCssHeight: number;
  readonly safeInsets: SafeAreaInsets;
  readonly canvasVisibleWidth: number;
  readonly canvasVisibleHeight: number;
  readonly contentWidth: number;
  readonly contentHeight: number;
  readonly canvasRectLeft?: number;
  readonly canvasRectTop?: number;
  readonly canvasRectWidth?: number;
  readonly canvasRectHeight?: number;
  readonly marginRatio?: number;
}

export interface CanvasSafeTransform {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly usableCanvasWidth: number;
  readonly usableCanvasHeight: number;
}

const DEFAULT_INSETS: SafeAreaInsets = { top: 0, bottom: 0, left: 0, right: 0 };

function clampNonNegative(v: number): number {
  return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

export function normalizeSafeAreaInsets(
  raw: Partial<SafeAreaInsets> | null | undefined,
  visibleWidth: number,
  visibleHeight: number
): SafeAreaInsets {
  const maxH = Math.floor(Math.max(0, visibleHeight) * 0.25);
  const maxW = Math.floor(Math.max(0, visibleWidth) * 0.25);
  return {
    top: Math.min(clampNonNegative(raw?.top ?? DEFAULT_INSETS.top), maxH),
    bottom: Math.min(clampNonNegative(raw?.bottom ?? DEFAULT_INSETS.bottom), maxH),
    left: Math.min(clampNonNegative(raw?.left ?? DEFAULT_INSETS.left), maxW),
    right: Math.min(clampNonNegative(raw?.right ?? DEFAULT_INSETS.right), maxW),
  };
}

export function computeViewportSafeAreaLayout(
  metrics: RawViewportMetrics,
  rawInsets?: Partial<SafeAreaInsets> | null,
  designWidth = 720,
  designHeight = 1280
): ViewportSafeAreaLayout {
  const visibleWidth = Math.max(1, Math.round(metrics.visibleWidth));
  const visibleHeight = Math.max(1, Math.round(metrics.visibleHeight));
  const orientation: 'PORTRAIT' | 'LANDSCAPE' = visibleHeight >= visibleWidth ? 'PORTRAIT' : 'LANDSCAPE';
  const safeInsets = normalizeSafeAreaInsets(rawInsets, visibleWidth, visibleHeight);

  const usableW = Math.max(1, visibleWidth - safeInsets.left - safeInsets.right);
  const usableH = Math.max(1, visibleHeight - safeInsets.top - safeInsets.bottom);

  const targetW = orientation === 'PORTRAIT' ? designWidth : Math.max(designWidth, designHeight);
  const targetH = orientation === 'PORTRAIT' ? designHeight : Math.min(designWidth, designHeight);

  const rawScale = Math.min(usableW / targetW, usableH / targetH, 1.15);
  const scale = Number(Math.max(0.25, rawScale).toFixed(3));

  const contentWidth = Math.max(240, Math.round(usableW / scale));
  const contentHeight = Math.max(300, Math.round(usableH / scale));
  const minActionButtonHeight = 48;

  // Verify touch target height and header/status banner remain comfortably inside safe usable area.
  const scaledButtonPx = minActionButtonHeight * scale;
  const buttonsReachable = usableW >= 240 && usableH >= 240 && scaledButtonPx >= 18;
  const bannerVisible = contentWidth >= 240 && contentHeight >= 300;

  return {
    visibleWidth,
    visibleHeight,
    designWidth: targetW,
    designHeight: targetH,
    orientation,
    scale,
    safeInsets,
    contentRect: {
      x: safeInsets.left,
      y: safeInsets.top,
      width: contentWidth,
      height: contentHeight,
    },
    minActionButtonHeight,
    buttonsReachable,
    bannerVisible,
  };
}

/**
 * Maps CSS safe-area insets into Cocos Canvas local coordinates (origin at Canvas center, +Y up)
 * so a centered UI root of size (contentWidth x contentHeight) sits strictly inside the safe rect.
 */
export function computeCanvasSafeTransform(input: CanvasSafeTransformInput): CanvasSafeTransform {
  const cssW = Math.max(1, input.visibleCssWidth);
  const cssH = Math.max(1, input.visibleCssHeight);
  const rectLeft = Number.isFinite(input.canvasRectLeft) ? input.canvasRectLeft! : 0;
  const rectTop = Number.isFinite(input.canvasRectTop) ? input.canvasRectTop! : 0;
  const rectW = Math.max(1, Number.isFinite(input.canvasRectWidth) ? input.canvasRectWidth! : cssW);
  const rectH = Math.max(1, Number.isFinite(input.canvasRectHeight) ? input.canvasRectHeight! : cssH);
  const visW = Math.max(1, input.canvasVisibleWidth);
  const visH = Math.max(1, input.canvasVisibleHeight);
  const contentW = Math.max(1, input.contentWidth);
  const contentH = Math.max(1, input.contentHeight);
  const margin = input.marginRatio ?? 0.98;

  const safeLeftCss = Math.max(0, input.safeInsets.left - rectLeft);
  const safeRightCss = Math.min(rectW, cssW - input.safeInsets.right - rectLeft);
  const safeTopCss = Math.max(0, input.safeInsets.top - rectTop);
  const safeBottomCss = Math.min(rectH, cssH - input.safeInsets.bottom - rectTop);

  const sx = visW / rectW;
  const sy = visH / rectH;

  const localLeft = -visW / 2 + safeLeftCss * sx;
  const localRight = -visW / 2 + Math.max(safeLeftCss + 1, safeRightCss) * sx;
  const localTop = visH / 2 - safeTopCss * sy;
  const localBottom = visH / 2 - Math.max(safeTopCss + 1, safeBottomCss) * sy;

  const usableCanvasWidth = Math.max(1, localRight - localLeft);
  const usableCanvasHeight = Math.max(1, localTop - localBottom);
  const offsetX = (localLeft + localRight) / 2;
  const offsetY = (localBottom + localTop) / 2;
  const rawScale = Math.min((usableCanvasWidth * margin) / contentW, (usableCanvasHeight * margin) / contentH, 1.0);
  const scale = Number(Math.max(0.05, rawScale).toFixed(4));

  return {
    scale,
    offsetX: Number(offsetX.toFixed(2)),
    offsetY: Number(offsetY.toFixed(2)),
    usableCanvasWidth: Number(usableCanvasWidth.toFixed(2)),
    usableCanvasHeight: Number(usableCanvasHeight.toFixed(2)),
  };
}
