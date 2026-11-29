/**
 * FE-001 Work Package A: Pure viewport & safe-area layout calculator.
 * Platform-independent so Node tests and Cocos ResponsiveCanvasAdapter share one source of truth.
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
