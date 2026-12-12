/**
 * FE-UI-001 Fresh Healing Illustration Theme Tokens & Display Key Mapping.
 *
 * Implements the approved UI-001 "清新治愈插画风" palette, rarity/grade dual-encoding
 * tokens (UI-R03: never conflating species rarity with weight grade), typography scale,
 * and runtime display key registry.
 *
 * Keeps `GAME_THEME` export shape backward-compatible with existing FE-002/FE-003 panels
 * until Checkpoint B/C overhauls each remaining secondary panel.
 */
import { Color } from 'cc';
import type { Grade, Rarity } from '@idle-fishing/contracts';

export const GAME_THEME = {
  bg: new Color(245, 239, 225, 255),          // #F5EFE1 warm linen canvas
  headerBg: new Color(255, 251, 242, 245),    // #FFFBF2 frosted warm cream
  cardBg: new Color(255, 251, 242, 255),      // #FFFBF2 cream paper card
  cardAltBg: new Color(242, 234, 218, 255),   // #F2EADA warm inset well
  navBg: new Color(255, 251, 242, 255),       // #FFFBF2 warm cream bottom nav
  navBtn: new Color(235, 226, 208, 255),      // #EBE2D0 soft parchment tab
  navBtnActive: new Color(47, 158, 119, 255), // #2F9E77 crisp mint active tab
  primaryBtn: new Color(47, 158, 119, 255),   // #2F9E77 mint primary CTA
  successBtn: new Color(56, 158, 112, 255),   // #389E70 meadow green
  warnBtn: new Color(217, 138, 34, 255),      // #D98A22 honey amber gold
  dangerBtn: new Color(207, 92, 92, 255),     // #CF5C5C soft coral terracotta
  neutralBtn: new Color(133, 117, 102, 255),  // #857566 warm driftwood neutral
  disabledBtn: new Color(190, 179, 167, 255), // #BEB3A7 muted parchment disabled
  accentText: new Color(46, 139, 107, 255),   // #2E8B6B deep mint heading ink
  primaryText: new Color(62, 50, 43, 255),    // #3E322B warm espresso body ink
  mutedText: new Color(120, 104, 94, 255),    // #78685E soft brown secondary ink
  successText: new Color(42, 138, 96, 255),   // #2A8A60 meadow positive text
  warnText: new Color(184, 106, 20, 255),     // #B86A14 warm amber warning ink
  dangerText: new Color(190, 68, 68, 255),    // #BE4444 soft coral alert ink
  progressTrack: new Color(224, 214, 198, 255), // #E0D6C6 soft track
  progressFill: new Color(62, 180, 137, 255), // #3EB489 fresh mint progress fill
} as const;

export const HEALING_COLORS = {
  skyPastel: new Color(168, 223, 234, 255),     // #A8DFEA
  lakeTeal: new Color(73, 155, 176, 255),       // #499BB0
  willowGreen: new Color(140, 200, 123, 255),   // #8CC87B
  creamPaper: new Color(255, 251, 242, 255),    // #FFFBF2
  linenWell: new Color(245, 239, 225, 255),     // #F5EFE1
  outlineBrown: new Color(74, 59, 50, 255),     // #4A3B32
  espressoInk: new Color(62, 50, 43, 255),      // #3E322B
  mutedInk: new Color(138, 121, 104, 255),      // #8A7968
  mintPrimary: new Color(62, 180, 137, 255),    // #3EB489
  mintDeep: new Color(47, 158, 119, 255),       // #2F9E77
  mintTint: new Color(225, 245, 236, 255),      // #E1F5EC
  honeyGold: new Color(242, 169, 59, 255),      // #F2A93B
  goldTint: new Color(254, 243, 218, 255),      // #FEF3DA
  apricotCoral: new Color(238, 123, 90, 255),   // #EE7B5A
  coralTint: new Color(253, 233, 226, 255),     // #FDE9E2
  woodSignpost: new Color(236, 215, 178, 255),  // #ECD7B2
  scrimOverlay: new Color(56, 44, 36, 145),     // translucent warm scrim
  buttonTextLight: new Color(255, 252, 246, 255),
} as const;

export interface DualBadgeToken {
  readonly label: string;
  readonly symbol: string;
  readonly color: Color;
  readonly tint: Color;
}

/**
 * UI-R03: Species rarity visual tokens (color + distinct geometric symbol).
 */
export const RARITY_TOKENS: Readonly<Record<Rarity, DualBadgeToken>> = {
  COMMON: {
    label: '普通',
    symbol: '●',
    color: new Color(102, 160, 108, 255),
    tint: new Color(234, 246, 235, 255),
  },
  UNCOMMON: {
    label: '优良',
    symbol: '◆',
    color: new Color(62, 146, 184, 255),
    tint: new Color(228, 244, 250, 255),
  },
  RARE: {
    label: '稀有',
    symbol: '✦',
    color: new Color(138, 108, 206, 255),
    tint: new Color(241, 236, 252, 255),
  },
  EPIC: {
    label: '珍稀',
    symbol: '✿',
    color: new Color(217, 138, 34, 255),
    tint: new Color(254, 242, 219, 255),
  },
  LEGENDARY: {
    label: '传说',
    symbol: '★',
    color: new Color(214, 96, 88, 255),
    tint: new Color(253, 234, 232, 255),
  },
};

/**
 * UI-R03: Weight grade visual tokens, kept strictly separate from species rarity.
 */
export const GRADE_TOKENS: Readonly<Record<Grade, { readonly label: string; readonly color: Color }>> = {
  TINY: { label: '微小', color: new Color(138, 121, 104, 255) },
  SMALL: { label: '偏小', color: new Color(112, 136, 126, 255) },
  NORMAL: { label: '标准', color: new Color(78, 132, 112, 255) },
  LARGE: { label: '大型', color: new Color(62, 146, 184, 255) },
  GIANT: { label: '巨型', color: new Color(196, 126, 36, 255) },
  RECORD: { label: '纪录级', color: new Color(212, 122, 24, 255) },
};

export const HEALING_TYPOGRAPHY = {
  fallbackFontFamily: 'PingFang SC, HarmonyOS Sans SC, Microsoft YaHei UI, sans-serif',
  titleSize: 28,
  headingSize: 24,
  bodySize: 21,
  captionSize: 18,
  compactCaptionSize: 17,
} as const;

export const HEALING_LAYOUT = {
  shellWidth: 720,
  shellHeight: 1280,
  cardRadius: 20,
  pillRadius: 24,
  minTouchButtonHeight: 84,
  navBarHeight: 112,
  cardPadding: 16,
  sectionSpacing: 12,
} as const;

export const HEALING_THEME = {
  colors: HEALING_COLORS,
  rarity: RARITY_TOKENS,
  grade: GRADE_TOKENS,
  typography: HEALING_TYPOGRAPHY,
  layout: HEALING_LAYOUT,
} as const;

let runtimeDisplayLabels: Record<string, string> = {};

/**
 * Registers display labels at runtime from an authorized content/localization pack
 * (or isolated dev harness in dev builds). Formal builds carry zero dev fixture labels.
 */
export function registerDisplayLabels(labels: Readonly<Record<string, string>>): void {
  runtimeDisplayLabels = {
    ...runtimeDisplayLabels,
    ...labels,
  };
}

export function localizeKey(key: string): string {
  return runtimeDisplayLabels[key] ?? key;
}
