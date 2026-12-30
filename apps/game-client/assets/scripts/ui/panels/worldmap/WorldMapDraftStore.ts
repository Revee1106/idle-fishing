/**
 * FE-UI-002 B5-B Transient World Map Selection Draft & Unlock Quote Binding Store (Cocos-free).
 *
 * Guarantees:
 * - Carries full `Selection` (`regionId`, `positionId`, `rodId`, `lineId`, `baitId`)
 *   between `worldmap` and `gear` strictly in memory (never writes saves/contracts).
 * - Tracks `origin` (`'home' | 'gear'`) so back navigation and tab highlights stay exact.
 * - Rejects empty/invalid region or position targets cleanly (NEVER silently substitutes!).
 * - Binds unlock confirmation dialogs strictly to `{ saveIdentityKey, regionId, quotedCostGold }`
 *   so target drift, price changes, save switches, or safety preemption immediately invalidate
 *   stale confirmations.
 */
import type { RegionView, Selection } from '@idle-fishing/contracts';
import type { ShellViewState } from '../../../app/FormalAppController';
import { isNatGte } from './WorldMapNat';

export type WorldMapOrigin = 'home' | 'gear';

export interface WorldMapDraftEntry {
  readonly selection: Selection;
  readonly origin: WorldMapOrigin;
  readonly saveIdentityKey: string;
}

export interface UnlockQuoteBinding {
  readonly saveIdentityKey: string;
  readonly regionId: string;
  readonly quotedCostGold: string;
  readonly token: number;
}

export type DraftValidationResult =
  | { readonly valid: true; readonly selection: Selection; readonly region: RegionView }
  | { readonly valid: false; readonly reason: 'EMPTY_REGIONS' | 'MISSING_REGION' | 'EMPTY_POSITIONS' | 'MISSING_POSITION' | 'SAVE_CHANGED'; readonly message: string };

export function resolveSaveIdentityKey(state: ShellViewState): string {
  if (state.persistence.status === 'READY') {
    const id = state.persistence.identity;
    return `${id.generation}:${id.epoch}`;
  }
  return '';
}

export function validateDraftTarget(
  draft: Selection | null | undefined,
  regions: readonly RegionView[]
): DraftValidationResult {
  if (!draft) {
    return { valid: false, reason: 'MISSING_REGION', message: '所选钓位暂不可用，请重新选择' };
  }
  if (regions.length === 0) {
    return { valid: false, reason: 'EMPTY_REGIONS', message: '暂时没有可选水域，请稍后再试' };
  }
  const region = regions.find((r) => r.id === draft.regionId);
  if (!region) {
    return { valid: false, reason: 'MISSING_REGION', message: '所选水域暂不可用，请重新选择' };
  }
  if (region.positions.length === 0) {
    return { valid: false, reason: 'EMPTY_POSITIONS', message: '该水域暂无可用钓位，请重新选择' };
  }
  const pos = region.positions.find((p) => p.id === draft.positionId);
  if (!pos) {
    return { valid: false, reason: 'MISSING_POSITION', message: '所选钓位暂不可用，请重新选择' };
  }
  return { valid: true, selection: { ...draft }, region };
}

export type UnlockRevalidationResult =
  | { readonly valid: true; readonly region: RegionView }
  | { readonly valid: false; readonly reason: string };

export function revalidateUnlockQuote(
  binding: UnlockQuoteBinding,
  state: ShellViewState,
  activeToken: number
): UnlockRevalidationResult {
  if (binding.token !== activeToken) {
    return { valid: false, reason: '确认已过期，请重新点击解锁' };
  }
  if (!state.canDispatchBusinessCommands || state.runState !== 'RUNNING' || state.persistence.status !== 'READY') {
    return { valid: false, reason: '当前状态暂无法解锁，请稍后再试' };
  }
  const curSaveKey = resolveSaveIdentityKey(state);
  if (!curSaveKey || curSaveKey !== binding.saveIdentityKey) {
    return { valid: false, reason: '存档已变化，请重新确认目标水域' };
  }
  const region = state.regions.find((r) => r.id === binding.regionId);
  if (!region) {
    return { valid: false, reason: '目标水域当前不可见，已取消解锁' };
  }
  if (region.unlocked) {
    return { valid: false, reason: '该水域已解锁，无需重复操作' };
  }
  if (!region.eligible) {
    return { valid: false, reason: '暂未满足解锁条件' };
  }
  if (region.cost !== binding.quotedCostGold) {
    return { valid: false, reason: `解锁费用已更新为 ${region.cost} 金，请重新确认` };
  }
  if (!isNatGte(state.player?.gold, region.cost)) {
    return { valid: false, reason: `金币不足，需要 ${region.cost} 金` };
  }
  return { valid: true, region };
}

export class WorldMapDraftStore {
  private origin: WorldMapOrigin = 'home';
  private draft: WorldMapDraftEntry | null = null;
  private activeUnlockToken = 0;
  private activeUnlockBinding: UnlockQuoteBinding | null = null;
  private lastSaveIdentityKey = '';

  setOrigin(origin: WorldMapOrigin): void {
    this.origin = origin;
  }

  getOrigin(): WorldMapOrigin {
    return this.origin;
  }

  setDraft(selection: Selection, origin: WorldMapOrigin, saveIdentityKey: string): void {
    this.draft = {
      selection: { ...selection },
      origin,
      saveIdentityKey,
    };
    this.origin = origin;
  }

  getDraft(expectedSaveIdentityKey?: string): WorldMapDraftEntry | null {
    if (!this.draft) return null;
    if (
      expectedSaveIdentityKey !== undefined &&
      this.draft.saveIdentityKey !== expectedSaveIdentityKey
    ) {
      this.draft = null;
      return null;
    }
    return {
      selection: { ...this.draft.selection },
      origin: this.draft.origin,
      saveIdentityKey: this.draft.saveIdentityKey,
    };
  }

  clearDraft(): void {
    this.draft = null;
  }

  beginUnlockQuote(saveIdentityKey: string, regionId: string, quotedCostGold: string): UnlockQuoteBinding {
    this.activeUnlockToken += 1;
    const binding: UnlockQuoteBinding = {
      saveIdentityKey,
      regionId,
      quotedCostGold,
      token: this.activeUnlockToken,
    };
    this.activeUnlockBinding = binding;
    return binding;
  }

  getActiveUnlockToken(): number {
    return this.activeUnlockToken;
  }

  getActiveUnlockBinding(): UnlockQuoteBinding | null {
    return this.activeUnlockBinding;
  }

  invalidateUnlockQuote(): void {
    this.activeUnlockToken += 1;
    this.activeUnlockBinding = null;
  }

  /** Automatically wipes transient draft & unlock quote if save identity changed. */
  syncSaveIdentity(currentSaveIdentityKey: string): boolean {
    if (this.lastSaveIdentityKey && currentSaveIdentityKey !== this.lastSaveIdentityKey) {
      this.clearAll();
      this.lastSaveIdentityKey = currentSaveIdentityKey;
      return true;
    }
    this.lastSaveIdentityKey = currentSaveIdentityKey;
    return false;
  }

  clearAll(): void {
    this.draft = null;
    this.invalidateUnlockQuote();
  }
}
