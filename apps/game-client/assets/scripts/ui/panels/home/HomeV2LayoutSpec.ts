/**
 * FE-UI-002 Phase A Home V2 Layout Anchors & Pose Geometry.
 *
 * Calibrated directly against UI-001 `01-fishing-home.png` and `bg_home_*_v2.png`
 * pier geometry so the angler, sleeping cat, woven basket, fishing line, bobber,
 * and foreground reeds align accurately across 320x568, 360x640, and 430x900.
 */
import type { Phase } from '@idle-fishing/contracts';
import type { HealingArtKey } from '../ui-kit/HealingArtLoader';

export interface StagePoint {
  readonly x: number;
  readonly y: number;
}

export interface AnglerPoseLayout {
  readonly artKey: HealingArtKey;
  readonly center: StagePoint;
  readonly size: number;
  readonly rodTipStage: StagePoint;
}

export const HOME_STAGE_OFFSET_Y = 40;
export const HOME_BG_WIDTH = 756;
export const HOME_BG_HEIGHT = 1344;
export const HOME_SKY_EXTEND_HEIGHT = 336;
export const HOME_SKY_EXTEND_Y = 840;

export const HOME_BASKET_POS: StagePoint = { x: 268, y: -150 };
export const HOME_BASKET_SIZE = { width: 108, height: 102 } as const;

export const HOME_CAT_POS: StagePoint = { x: 228, y: -206 };
export const HOME_CAT_SIZE = { width: 114, height: 80 } as const;

export const HOME_BOBBER_POS: StagePoint = { x: -182, y: -268 };
export const HOME_BOBBER_SIZE = { width: 38, height: 44 } as const;

export const HOME_CATTAILS_POS: StagePoint = { x: -292, y: -642 };
export const HOME_CATTAILS_SIZE = { width: 210, height: 315 } as const;

export const HOME_REEDS_RIGHT_POS: StagePoint = { x: 308, y: -595 };
export const HOME_REEDS_RIGHT_SIZE = { width: 150, height: 180 } as const;

// Measured rod tip offsets on 288x288 sprites scaled to 246x246 (scale = 0.854167)
const ANGLER_SCALE = 246 / 288;

export function resolveAnglerPoseLayout(phase: Phase): AnglerPoseLayout {
  if (phase === 'CASTING') {
    const center = { x: 126, y: -138 };
    return {
      artKey: 'home_v2_char_cast',
      center,
      size: 246,
      rodTipStage: {
        x: Math.round(center.x + -128 * ANGLER_SCALE),
        y: Math.round(center.y + 129 * ANGLER_SCALE),
      },
    };
  }
  if (phase === 'FIGHTING') {
    const center = { x: 126, y: -138 };
    return {
      artKey: 'home_v2_char_fight',
      center,
      size: 246,
      rodTipStage: {
        x: Math.round(center.x + -117 * ANGLER_SCALE),
        y: Math.round(center.y + 129 * ANGLER_SCALE),
      },
    };
  }
  if (phase === 'PAUSED') {
    const center = { x: 118, y: -144 };
    return {
      artKey: 'home_v2_char_rest',
      center,
      size: 246,
      rodTipStage: {
        x: Math.round(center.x + -76 * ANGLER_SCALE),
        y: Math.round(center.y + 129 * ANGLER_SCALE),
      },
    };
  }
  const center = { x: 118, y: -144 };
  return {
    artKey: 'home_v2_char_idle',
    center,
    size: 246,
    rodTipStage: {
      x: Math.round(center.x + -115 * ANGLER_SCALE),
      y: Math.round(center.y + 96 * ANGLER_SCALE),
    },
  };
}

export type HomePrimaryCtaKind = 'START' | 'STOP' | 'RESUME' | 'FULL_KEEP';

export interface HomeDockButtonState {
  readonly primaryKind: HomePrimaryCtaKind;
  readonly canStart: boolean;
  readonly canStop: boolean;
  readonly canResume: boolean;
  readonly needsKeepAction: boolean;
  readonly canRestoreBait: boolean;
}

export function resolveHomeDockButtonState(params: {
  readonly canCmd: boolean;
  readonly phase: Phase;
  readonly enabled: boolean;
  readonly pauseReason?: string | null;
  readonly hasPending: boolean;
  readonly count: number;
  readonly capacity: number;
  readonly baitId: string;
  readonly preferredBaitId: string;
}): HomeDockButtonState {
  const needsKeepAction = Boolean(
    params.hasPending ||
      params.count >= params.capacity ||
      params.pauseReason === 'WAREHOUSE_FULL' ||
      params.pauseReason === 'PENDING_FISH'
  );
  const canStart = params.canCmd && params.phase === 'IDLE' && !params.enabled;
  const canStop = params.canCmd && (params.enabled || params.phase !== 'IDLE');
  const canResume = params.canCmd && params.phase === 'PAUSED';
  const canRestoreBait = params.canCmd && params.baitId !== params.preferredBaitId;

  let primaryKind: HomePrimaryCtaKind = 'START';
  if (params.phase === 'PAUSED') {
    primaryKind = needsKeepAction ? 'FULL_KEEP' : 'RESUME';
  } else if (params.enabled || params.phase !== 'IDLE') {
    primaryKind = 'STOP';
  }

  return {
    primaryKind,
    canStart,
    canStop,
    canResume,
    needsKeepAction,
    canRestoreBait,
  };
}
