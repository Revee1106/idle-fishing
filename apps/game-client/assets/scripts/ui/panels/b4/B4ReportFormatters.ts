/**
 * FE-UI-002 B4 Pure Read-Only Formatters & Welcome Prompt Tracker.
 *
 * Zero mutations, zero business commands, zero fabricated metrics:
 * - Exact BigInt signed net gold (`goldIn - goldOut`), never double-counting
 *   `newFishAutoSaleGold` or `fishValueGold`.
 * - Real-only highlight formatting strictly from `highlightArchiveIds`,
 *   `discoveryIds`, and `achievementIds`.
 * - Once-per-save-per-report welcome prompt tracking keyed by
 *   `${identityKey}::${reportId}`.
 */
import type { Id, OfflineAccumulator, OfflineReport } from '@idle-fishing/contracts';
import { formatDurationMs } from '../../../app/ErrorMessages';
import type { ShellViewState } from '../../../app/FormalAppController';
import { localizeKey } from '../../GameTheme';

export interface SignedNetGold {
  readonly net: bigint;
  readonly signedText: string;
  readonly isNegative: boolean;
  readonly isZero: boolean;
}

export function computeSignedNetGold(goldIn: string, goldOut: string): SignedNetGold {
  let inVal = 0n;
  let outVal = 0n;
  try {
    inVal = BigInt(goldIn || '0');
  } catch {
    inVal = 0n;
  }
  try {
    outVal = BigInt(goldOut || '0');
  } catch {
    outVal = 0n;
  }
  const net = inVal - outVal;
  const signedText = net > 0n ? `+${net.toString()}` : net.toString();
  return {
    net,
    signedText,
    isNegative: net < 0n,
    isZero: net === 0n,
  };
}

export function formatBaitUsedSummary(baitUsed: Readonly<Record<string, string>>): string {
  const entries = Object.entries(baitUsed);
  if (entries.length === 0) return '仅免费饵或无消耗';
  let total = 0n;
  const parts: string[] = [];
  for (const [bid, raw] of entries) {
    let cnt = 0n;
    try {
      cnt = BigInt(raw || '0');
    } catch {
      cnt = 0n;
    }
    if (cnt <= 0n) continue;
    total += cnt;
    parts.push(`${localizeKey(bid)}×${cnt.toString()}`);
  }
  if (total === 0n) return '仅免费饵或无消耗';
  if (parts.length <= 2) return `${total.toString()} 个（${parts.join('、')}）`;
  return `${total.toString()} 个（${parts.slice(0, 2).join('、')} 等${parts.length}种）`;
}

export function formatBaitOverflowSummary(
  baitOverflow: OfflineAccumulator['baitOverflow']
): string {
  const entries = Object.entries(baitOverflow);
  if (entries.length === 0) return '无';
  return entries
    .map(([bid, val]) => `${localizeKey(bid)}:实发${val.granted}/溢出${val.overflow}`)
    .join('，');
}

export interface RealHighlightsSummary {
  readonly hasHighlights: boolean;
  readonly count: number;
  readonly text: string;
}

/**
 * Strictly reads real backend highlight/discovery/achievement IDs.
 * Never invents fake trophies or sample achievements when empty.
 */
export function buildRealHighlightsSummary(acc: OfflineAccumulator): RealHighlightsSummary {
  const parts: string[] = [];
  const totalCount =
    acc.highlightArchiveIds.length + acc.discoveryIds.length + acc.achievementIds.length;
  if (totalCount === 0) {
    return {
      hasHighlights: false,
      count: 0,
      text: '本次亮点：无新增图鉴、纪录或成就亮点（按真实结算显示）',
    };
  }
  if (acc.discoveryIds.length > 0) {
    parts.push(`新发现 ${acc.discoveryIds.length} 项`);
  }
  if (acc.highlightArchiveIds.length > 0) {
    parts.push(`亮点鱼获 ${acc.highlightArchiveIds.length} 条`);
  }
  if (acc.achievementIds.length > 0) {
    parts.push(`新成就 ${acc.achievementIds.length} 项`);
  }
  return {
    hasHighlights: true,
    count: totalCount,
    text: `本次亮点：${parts.join(' · ')}`,
  };
}

export function buildReportDetailBody(r: OfflineReport, currentGold: string | null | undefined): string {
  const net = computeSignedNetGold(r.acc.goldIn, r.acc.goldOut);
  const ovEntries = Object.entries(r.acc.baitOverflow)
    .map(([bid, val]) => `${localizeKey(bid)}：实发 ${val.granted} 个 / 溢出 ${val.overflow} 个`)
    .join('\n  ');
  const usedEntries = Object.entries(r.acc.baitUsed)
    .map(([bid, cnt]) => `${localizeKey(bid)} ×${cnt}`)
    .join('、');
  const boughtEntries = Object.entries(r.acc.baitBought)
    .map(([bid, cnt]) => `${localizeKey(bid)} ×${cnt}`)
    .join('、');
  const hl = buildRealHighlightsSummary(r.acc);

  const lines = [
    `有效垂钓：${formatDurationMs(r.acc.fishingMs)} | 暂停：${formatDurationMs(r.acc.pausedMs)} | 超上限：${formatDurationMs(r.acc.lostMs)}`,
    `抛竿尝试：${r.acc.attempts} 次 | 成功上钩：${r.acc.successes} 条 | 空竿：${r.acc.empty} 次 | 替换：${r.acc.replacement} 条`,
    `获得经验：+${r.acc.xp} XP（升级 +${r.acc.levels}）`,
    `实际金币收入：+${r.acc.goldIn} 金 | 实际金币支出：-${r.acc.goldOut} 金`,
    `实际净入账：${net.signedText} 金（已含自动售鱼 ${r.acc.newFishAutoSaleGold} 金，不重复计入）`,
    `报告期鱼获估值：${r.acc.fishValueGold} 金（仅供参考估值，非直接金币入账）`,
    `当前实时余额：${currentGold ?? '-'} 金`,
    `消耗鱼饵：${usedEntries || '仅免费饵或无消耗'}`,
    `自动购饵：${boughtEntries || '无'}`,
    `鱼饵溢出记录：${ovEntries || '无溢出'}`,
    hl.text,
    `广告奖励锁值：${r.adRewardGold} 金（基数 ${r.adEligibleGold} 金，已领=${String(r.adClaimed)}；BE-010 暂停暂不开放领取）`,
  ];
  return lines.join('\n');
}

export function resolveWelcomeSaveIdentityKey(s: ShellViewState): string | null {
  if (s.bindingMode === 'PRODUCTION_UNBOUND' || !s.bound || s.destroyed || !s.initialized) {
    return null;
  }
  if (s.runState !== 'RUNNING' || s.persistence.status !== 'READY') {
    return null;
  }
  const { generation, epoch } = s.persistence.identity;
  if (!generation || !epoch) return null;
  return `${generation}:${epoch}`;
}

/**
 * Produces a compact display label for long UUID-prefixed report IDs while
 * preserving the trailing report sequence number (e.g. `…:report:26`).
 * Full verbatim IDs remain shown inside the reconciled detail dialog.
 */
export function formatShortReportId(id: Id): string {
  if (!id) return '';
  if (id.length <= 18) return id;
  const repIdx = id.lastIndexOf(':report:');
  if (repIdx >= 0) {
    return `…${id.slice(repIdx)}`;
  }
  return `${id.slice(0, 6)}…${id.slice(-8)}`;
}

/**
 * Ensures each genuinely newly arriving confirmed report ID triggers the
 * read-only welcome postcard prompt AT MOST ONCE per save identity
 * (`generation:epoch`).
 *
 * B4-DEFECT-01 Fix:
 * - Never wipes seeded/known/prompted state on temporary unreadable states
 *   (e.g. `BACKGROUND`, `INITIALIZING`, `FROZEN`, `OFFLINE_SETTLING`).
 * - On the first readable observation of an unseeded save identity, ALL
 *   existing `reportIds` are seeded as `known` and `evaluate()` returns `false`
 *   even if `isAfterShowReturn === true` or reports are unacknowledged.
 * - On subsequent observations of a seeded identity, `evaluate()` returns `true`
 *   ONLY when `topReportId` is strictly NEW (not previously seen in `known` for
 *   that identity) AND not already in `prompted`. Never prompts solely because
 *   of `isAfterShowReturn`, same-ID refresh, list rollback, or unacked state.
 */
export class WelcomeReportPromptTracker {
  private readonly seededIdentities = new Set<string>();
  private readonly knownByIdentity = new Map<string, Set<Id>>();
  private readonly promptedByIdentity = new Map<string, Set<Id>>();

  private getOrCreateSet(map: Map<string, Set<Id>>, identityKey: string): Set<Id> {
    let set = map.get(identityKey);
    if (!set) {
      set = new Set<Id>();
      map.set(identityKey, set);
    }
    return set;
  }

  /**
   * Resets internal state on explicit shell/view dispose.
   */
  clear(): void {
    this.seededIdentities.clear();
    this.knownByIdentity.clear();
    this.promptedByIdentity.clear();
  }

  /**
   * Records that a report has been observed/dismissed/acknowledged for this save identity.
   */
  markPrompted(identityKey: string, reportId: Id): void {
    if (!identityKey || !reportId) return;
    this.seededIdentities.add(identityKey);
    this.getOrCreateSet(this.knownByIdentity, identityKey).add(reportId);
    this.getOrCreateSet(this.promptedByIdentity, identityKey).add(reportId);
  }

  hasPrompted(identityKey: string, reportId: Id): boolean {
    return this.promptedByIdentity.get(identityKey)?.has(reportId) ?? false;
  }

  hasKnown(identityKey: string, reportId: Id): boolean {
    return this.knownByIdentity.get(identityKey)?.has(reportId) ?? false;
  }

  /**
   * Seeds all currently present reports for a save identity without prompting.
   */
  seed(identityKey: string | null, reportIds: readonly Id[]): void {
    if (!identityKey) return;
    this.seededIdentities.add(identityKey);
    const known = this.getOrCreateSet(this.knownByIdentity, identityKey);
    for (const id of reportIds) {
      if (id) known.add(id);
    }
  }

  /**
   * Evaluates whether a genuinely newly arrived confirmed report should open
   * the read-only welcome postcard right now.
   */
  evaluate(options: {
    readonly identityKey: string | null;
    readonly topReportId: Id | null;
    readonly reportIds?: readonly Id[];
    readonly allowInitialPrompt: boolean;
    readonly isAfterShowReturn: boolean;
  }): boolean {
    const { identityKey, topReportId, reportIds, allowInitialPrompt } = options;
    if (!identityKey) {
      // Preserve seeded/known/prompted sets across temporary unreadable transitions
      // (BACKGROUND / INITIALIZING / FROZEN / OFFLINE_SETTLING) so returning to
      // READY with the same existing report never causes a false prompt.
      return false;
    }

    const observedIds = reportIds && reportIds.length > 0
      ? reportIds
      : topReportId
        ? [topReportId]
        : [];
    const known = this.getOrCreateSet(this.knownByIdentity, identityKey);

    if (!this.seededIdentities.has(identityKey)) {
      this.seededIdentities.add(identityKey);
      for (const id of observedIds) {
        if (id) known.add(id);
      }
      if (!allowInitialPrompt || !topReportId) {
        return false;
      }
      return !this.hasPrompted(identityKey, topReportId);
    }

    const isTopNew = topReportId !== null && !known.has(topReportId);
    for (const id of observedIds) {
      if (id) known.add(id);
    }
    if (!isTopNew || !topReportId) {
      return false;
    }
    return !this.hasPrompted(identityKey, topReportId);
  }
}
