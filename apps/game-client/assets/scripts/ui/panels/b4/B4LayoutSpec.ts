/**
 * FE-UI-002 B4 Layout Metrics, Color Tokens & Viewport Helpers.
 *
 * Derived strictly from approved UI-001 `06-offline-report.png` and
 * `08-style-guide-sheet.png` watercolor storybook palette.
 */
import { Color } from 'cc';

export const B4_COLORS = {
  /** Warm cream postcard surface (#FFFBF2) */
  postcardCream: new Color(255, 251, 242, 255),
  /** Soft parchment-sand well (#F5ECDE) */
  pillWell: new Color(245, 236, 222, 255),
  /** Soft honey-gold highlight pill (#FDF2D4) */
  pillHighlight: new Color(253, 242, 212, 255),
  /** Gentle rose-parchment danger surface (#FFF1EE) */
  dangerSurface: new Color(255, 241, 238, 255),
  /** Deep coral-terracotta danger text (#A83D32) */
  dangerInk: new Color(168, 61, 50, 255),
  /** Warm sepia subtitle (#7A6250) */
  sepiaInk: new Color(122, 98, 80, 255),
  /** Espresso primary ink (#3E322B) */
  espressoInk: new Color(62, 50, 43, 255),
  /** Mint accent text (#2B7A62) */
  mintInk: new Color(43, 122, 98, 255),
  /** Amber/honey warning ink (#9B6919) */
  amberInk: new Color(155, 105, 25, 255),
  /** Stitched hairline divider (#D8C2A2) */
  stitchLine: new Color(216, 194, 162, 255),
  /** Translucent warm dark modal scrim */
  scrimWarm: new Color(42, 34, 28, 178),
  /** Pure muted disabled text */
  mutedInk: new Color(118, 104, 92, 255),
} as const;

export const B4_LAYOUT = {
  panelWidth: 688,
  cardWidth: 676,
  /** Top offline report postcard height (fits cleanly inside 912px panel height with Save card below) */
  reportCardHeight: 468,
  /** Bottom persistence & settings card height */
  saveCardHeight: 416,
  /** Modal sizing bounds within 720x1280 design canvas */
  dialogMaxWidth: 644,
  dialogHeight: 568,
} as const;
