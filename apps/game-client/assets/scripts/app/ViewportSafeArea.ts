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

export interface MenuButtonCapsuleRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface ShellResponsiveMetrics {
  readonly designWidth: number;
  readonly designHeight: number;
  readonly visibleWidth: number;
  readonly visibleHeight: number;
  readonly compactMode: boolean;
  readonly ultraCompactMode: boolean;
  readonly topInsetDesignPx: number;
  readonly bottomInsetDesignPx: number;
  readonly capsulePresent: boolean;
  readonly capsuleSafeBottomDesignY: number;
  readonly capsuleSafeRightDesignPx: number;
  readonly headerHeight: number;
  readonly utilityButtonsTopY: number;
  readonly bottomNavHeight: number;
  readonly panelHostY: number;
  readonly panelHostHeight: number;
  readonly minReadableFontSize: number;
  readonly overlapFree: boolean;
}

/**
 * Reads WeChat Mini-Game top-right menu button capsule rect in CSS/logical screen coordinates
 * when running under a real `wx` runtime. Returns `null` on plain Web browsers without faking.
 */
export function readPlatformCapsuleRect(
  override?: Partial<MenuButtonCapsuleRect> | null
): MenuButtonCapsuleRect | null {
  if (
    override &&
    Number.isFinite(override.left) &&
    Number.isFinite(override.top) &&
    Number.isFinite(override.width) &&
    Number.isFinite(override.height) &&
    override.width! > 0 &&
    override.height! > 0
  ) {
    const left = Math.max(0, Math.round(override.left!));
    const top = Math.max(0, Math.round(override.top!));
    const width = Math.round(override.width!);
    const height = Math.round(override.height!);
    return {
      left,
      top,
      width,
      height,
      right: Math.round(override.right ?? left + width),
      bottom: Math.round(override.bottom ?? top + height),
    };
  }
  try {
    const g = globalThis as unknown as {
      wx?: { getMenuButtonBoundingClientRect?: () => Partial<MenuButtonCapsuleRect> };
    };
    const rect = g.wx?.getMenuButtonBoundingClientRect?.();
    if (
      rect &&
      Number.isFinite(rect.left) &&
      Number.isFinite(rect.top) &&
      Number.isFinite(rect.width) &&
      Number.isFinite(rect.height) &&
      rect.width! > 0 &&
      rect.height! > 0
    ) {
      const left = Math.max(0, Math.round(rect.left!));
      const top = Math.max(0, Math.round(rect.top!));
      const width = Math.round(rect.width!);
      const height = Math.round(rect.height!);
      return {
        left,
        top,
        width,
        height,
        right: Math.round(rect.right ?? left + width),
        bottom: Math.round(rect.bottom ?? top + height),
      };
    }
  } catch {
    // Ignore host access errors and fall back to null.
  }
  return null;
}

/**
 * UI-R04: Computes capsule-aware & narrow-screen-aware layout geometry inside the 720x1280 shell.
 * Ensures top-right utility buttons never collide with the WeChat menu capsule and bottom nav
 * never overlaps the panel host across 430x900, 360x640, and 320x568 viewports.
 */
export function computeShellResponsiveMetrics(
  metrics: RawViewportMetrics,
  rawInsets?: Partial<SafeAreaInsets> | null,
  capsuleRect?: MenuButtonCapsuleRect | null,
  designWidth = 720,
  designHeight = 1280
): ShellResponsiveMetrics {
  const layout = computeViewportSafeAreaLayout(metrics, rawInsets, designWidth, designHeight);
  const compactMode = layout.visibleWidth <= 360 || layout.visibleHeight <= 660;
  const ultraCompactMode = layout.visibleWidth <= 320 || layout.visibleHeight <= 580;

  const invScale = layout.scale > 0 ? 1 / layout.scale : 1;
  const topInsetDesignPx = Math.round(layout.safeInsets.top * invScale);
  const bottomInsetDesignPx = Math.round(layout.safeInsets.bottom * invScale);

  let capsuleSafeBottomDesignY = designHeight / 2 - Math.max(18, topInsetDesignPx);
  let capsuleSafeRightDesignPx = 18;
  if (capsuleRect) {
    const capBottomPx = Math.max(0, capsuleRect.bottom - layout.safeInsets.top);
    const capBottomDesign = Math.round(capBottomPx * invScale);
    const capWidthDesign = Math.round(Math.max(0, layout.visibleWidth - capsuleRect.left) * invScale);
    capsuleSafeBottomDesignY = designHeight / 2 - Math.max(24, capBottomDesign + 12);
    capsuleSafeRightDesignPx = Math.max(18, Math.min(260, capWidthDesign + 14));
  } else {
    // Reserve default safe clearance when running in WeChat-sized portrait preview without wx API
    capsuleSafeRightDesignPx = 22;
  }

  const headerHeight = compactMode ? 104 : 112;
  const bottomNavHeight = compactMode ? 104 : 112;
  const topBarBottomY = capsuleRect
    ? Math.min(designHeight / 2 - headerHeight, capsuleSafeBottomDesignY)
    : designHeight / 2 - headerHeight;
  const utilityButtonsTopY = capsuleRect
    ? Math.min(designHeight / 2 - 118, capsuleSafeBottomDesignY - 6)
    : designHeight / 2 - (compactMode ? 114 : 122);

  const bottomNavTopY = -designHeight / 2 + bottomNavHeight;
  const panelTopLimit = designHeight / 2 - 4;
  const panelHostHeight = Math.max(640, panelTopLimit - bottomNavTopY);
  const panelHostY = (panelTopLimit + bottomNavTopY) / 2;

  const minReadableFontSize = ultraCompactMode ? 22 : compactMode ? 21 : 20;
  const overlapFree =
    panelHostHeight >= 640 &&
    topBarBottomY > bottomNavTopY + 120 &&
    utilityButtonsTopY > bottomNavTopY + 120;

  return {
    designWidth,
    designHeight,
    visibleWidth: layout.visibleWidth,
    visibleHeight: layout.visibleHeight,
    compactMode,
    ultraCompactMode,
    topInsetDesignPx,
    bottomInsetDesignPx,
    capsulePresent: Boolean(capsuleRect),
    capsuleSafeBottomDesignY,
    capsuleSafeRightDesignPx,
    headerHeight,
    utilityButtonsTopY,
    bottomNavHeight,
    panelHostY,
    panelHostHeight,
    minReadableFontSize,
    overlapFree,
  };
}
