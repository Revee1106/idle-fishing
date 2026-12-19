/**
 * FE-UI-002 B1 Warehouse V2 Pure Layout Specification & State Helpers.
 *
 * Zero Cocos runtime dependency so layout math, aspect ratio guards, card themes,
 * and strict full-keep recovery gating are directly unit-testable in Node.js.
 */
import type { Grade, PauseReason, Rarity } from '@idle-fishing/contracts';
import type { HealingArtKey } from '../ui-kit/HealingArtLoader';

export const WH_V2_FISH_SOURCE_WIDTH = 240;
export const WH_V2_FISH_SOURCE_HEIGHT = 156;
export const WH_V2_FISH_DISPLAY_WIDTH = 148;
export const WH_V2_FISH_DISPLAY_HEIGHT = 96;

export const WH_V2_LAYOUT = {
  panelWidth: 700,
  panelHeight: 910,
  headerY: 396,
  bannerY: 294,
  filterY: 226,
  gridCenterY: 0,
  cardWidth: 332,
  cardHeight: 190,
  cardOffsets: [
    [-172, 99],
    [172, 99],
    [-172, -99],
    [172, -99],
  ] as readonly (readonly [number, number])[],
  pageToolbarY: -228,
  dockY: -298,
  feedbackY: -374,
} as const;

export type WhV2CardTone = 'COMMON' | 'UNCOMMON' | 'RARE' | 'GOLD';

export interface WhV2CardTheme {
  readonly tone: WhV2CardTone;
  readonly frameKey: HealingArtKey;
  readonly badgeBgHex: readonly [number, number, number];
  readonly badgeInkHex: readonly [number, number, number];
  readonly showVariantAura: boolean;
  readonly showRecordCrown: boolean;
}

/**
 * UI-R03: Determines card frame watercolor tone strictly from authentic species rarity
 * (from public encyclopedia) and distinct special-color / record flags.
 * Weight grade NEVER masquerades as species rarity.
 */
export function resolveWarehouseCardTheme(input: {
  readonly speciesRarity?: Rarity;
  readonly grade: Grade;
  readonly colorId: string;
  readonly isBatchSelected: boolean;
}): WhV2CardTheme {
  const isVariant = input.colorId !== 'normal';
  const isRecord = input.grade === 'RECORD';

  if (input.isBatchSelected) {
    return {
      tone: 'GOLD',
      frameKey: 'wh_v2_card_gold',
      badgeBgHex: [252, 238, 198],
      badgeInkHex: [148, 94, 22],
      showVariantAura: isVariant,
      showRecordCrown: isRecord,
    };
  }

  switch (input.speciesRarity) {
    case 'LEGENDARY':
    case 'EPIC':
      return {
        tone: 'GOLD',
        frameKey: 'wh_v2_card_gold',
        badgeBgHex: [254, 240, 206],
        badgeInkHex: [168, 102, 22],
        showVariantAura: isVariant,
        showRecordCrown: isRecord,
      };
    case 'RARE':
      return {
        tone: 'RARE',
        frameKey: 'wh_v2_card_rare',
        badgeBgHex: [240, 233, 250],
        badgeInkHex: [118, 84, 168],
        showVariantAura: isVariant,
        showRecordCrown: isRecord,
      };
    case 'UNCOMMON':
      return {
        tone: 'UNCOMMON',
        frameKey: 'wh_v2_card_uncommon',
        badgeBgHex: [226, 242, 250],
        badgeInkHex: [52, 118, 152],
        showVariantAura: isVariant,
        showRecordCrown: isRecord,
      };
    case 'COMMON':
    default:
      if (isVariant) {
        return {
          tone: 'RARE',
          frameKey: 'wh_v2_card_rare',
          badgeBgHex: [240, 233, 250],
          badgeInkHex: [118, 84, 168],
          showVariantAura: true,
          showRecordCrown: isRecord,
        };
      }
      if (isRecord) {
        return {
          tone: 'GOLD',
          frameKey: 'wh_v2_card_gold',
          badgeBgHex: [245, 239, 224],
          badgeInkHex: [152, 102, 32],
          showVariantAura: false,
          showRecordCrown: true,
        };
      }
      return {
        tone: 'COMMON',
        frameKey: 'wh_v2_card_common',
        badgeBgHex: [236, 246, 232],
        badgeInkHex: [68, 116, 72],
        showVariantAura: false,
        showRecordCrown: false,
      };
  }
}

export type WhV2BannerTone = 'RECOVERY' | 'ALERT' | 'NORMAL';

export interface WhV2BannerDecision {
  readonly tone: WhV2BannerTone;
  readonly canResumePaused: boolean;
  readonly resumeButtonEnabled: boolean;
  readonly resumeButtonLabel: string;
  readonly pulseResumeButton: boolean;
  readonly showPendingActions: boolean;
}

/**
 * Strict full-keep pause & recovery gating (B1-06):
 * - NEVER allow premature RESUME_FISHING when `hasPending` is true or `count >= capacity`.
 * - NEVER auto-resume; player must tap the breathing `继续垂钓` button manually.
 */
export function resolveWarehouseBannerState(input: {
  readonly isPaused: boolean;
  readonly pauseReason?: PauseReason;
  readonly count: number;
  readonly capacity: number;
  readonly hasPending: boolean;
  readonly canDispatch: boolean;
}): WhV2BannerDecision {
  const hasFreeSlot = input.count < input.capacity;
  const canResumePaused = Boolean(
    input.isPaused && !input.hasPending && hasFreeSlot && input.canDispatch
  );

  if (input.hasPending) {
    return {
      tone: 'ALERT',
      canResumePaused: false,
      resumeButtonEnabled: false,
      resumeButtonLabel: '待处理',
      pulseResumeButton: false,
      showPendingActions: true,
    };
  }

  if (input.isPaused) {
    if (hasFreeSlot) {
      return {
        tone: 'RECOVERY',
        canResumePaused,
        resumeButtonEnabled: canResumePaused,
        resumeButtonLabel: '继续垂钓',
        pulseResumeButton: canResumePaused,
        showPendingActions: false,
      };
    }
    return {
      tone: 'ALERT',
      canResumePaused: false,
      resumeButtonEnabled: false,
      resumeButtonLabel: '已满待整理',
      pulseResumeButton: false,
      showPendingActions: false,
    };
  }

  if (!hasFreeSlot) {
    return {
      tone: 'ALERT',
      canResumePaused: false,
      resumeButtonEnabled: true,
      resumeButtonLabel: '返回垂钓',
      pulseResumeButton: false,
      showPendingActions: false,
    };
  }

  return {
    tone: 'NORMAL',
    canResumePaused: false,
    resumeButtonEnabled: true,
    resumeButtonLabel: '返回垂钓',
    pulseResumeButton: false,
    showPendingActions: false,
  };
}
