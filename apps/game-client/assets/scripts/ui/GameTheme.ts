/**
 * FE-002 Replaceable Code-First Theme Tokens & Dev Display Key Mapping.
 *
 * Visual layout, color tokens, and labels are intentionally isolated here so future
 * art/font/localization packages can replace them cleanly without touching business wiring.
 */
import { Color } from 'cc';

export const GAME_THEME = {
  bg: new Color(14, 24, 38, 255),
  headerBg: new Color(20, 35, 54, 255),
  cardBg: new Color(26, 44, 66, 255),
  cardAltBg: new Color(34, 56, 82, 255),
  navBg: new Color(16, 28, 44, 255),
  navBtn: new Color(40, 62, 88, 255),
  navBtnActive: new Color(24, 134, 196, 255),
  primaryBtn: new Color(24, 134, 196, 255),
  successBtn: new Color(26, 138, 102, 255),
  warnBtn: new Color(192, 118, 28, 255),
  dangerBtn: new Color(182, 54, 62, 255),
  neutralBtn: new Color(68, 88, 112, 255),
  disabledBtn: new Color(54, 66, 80, 255),
  accentText: new Color(76, 201, 252, 255),
  primaryText: new Color(241, 245, 249, 255),
  mutedText: new Color(156, 174, 196, 255),
  successText: new Color(64, 220, 160, 255),
  warnText: new Color(252, 200, 56, 255),
  dangerText: new Color(252, 118, 118, 255),
  progressTrack: new Color(20, 32, 48, 255),
  progressFill: new Color(56, 189, 248, 255),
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
