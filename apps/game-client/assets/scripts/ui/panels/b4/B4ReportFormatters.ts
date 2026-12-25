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
 * Ensures each confirmed latest report ID triggers the read-only welcome
 * postcard prompt AT MOST ONCE per save identity (`generation:epoch`).
 * Never prompts without reliable identity + report ID.
 */
export class WelcomeReportPromptTracker {
  private readonly promptedKeys = new Set<string>();
  private lastIdentityKey: string | null = null;
  private seededOnIdentity = false;
  private lastKnownTopReportId: Id | null = null;

  /**
   * Resets internal state on explicit shell/view dispose.
   */
  clear(): void {
    this.promptedKeys.clear();
    this.lastIdentityKey = null;
    this.seededOnIdentity = false;
    this.lastKnownTopReportId = null;
  }

  /**
   * Records that a report has been observed or dismissed/acknowledged manually.
   */
  markPrompted(identityKey: string, reportId: Id): void {
    if (!identityKey || !reportId) return;
    this.promptedKeys.add(`${identityKey}::${reportId}`);
  }

  hasPrompted(identityKey: string, reportId: Id): boolean {
    return this.promptedKeys.has(`${identityKey}::${reportId}`);
  }

  /**
   * Evaluates whether a new confirmed report arrived that should open the
   * read-only welcome postcard right now.
   *
   * - On first ready observation of a save identity: if `allowInitialPrompt` is
   *   true and a report exists, it can prompt once; otherwise it seeds the baseline
   *   so only newly arriving reports after ON_SHOW prompt.
   * - Subsequent observations only return true when `topReportId` changed to an
   *   unprompted ID (or `forceCheckAfterShow` is true and ID is unprompted).
   */
  evaluate(options: {
    readonly identityKey: string | null;
    readonly topReportId: Id | null;
    readonly allowInitialPrompt: boolean;
    readonly isAfterShowReturn: boolean;
  }): boolean {
    const { identityKey, topReportId, allowInitialPrompt, isAfterShowReturn } = options;
    if (!identityKey) {
      this.lastIdentityKey = null;
      this.seededOnIdentity = false;
      this.lastKnownTopReportId = null;
      return false;
    }

    if (this.lastIdentityKey !== identityKey) {
      this.lastIdentityKey = identityKey;
      this.seededOnIdentity = true;
      this.lastKnownTopReportId = topReportId;
      if (!topReportId) return false;
      if (!allowInitialPrompt) return false;
      if (this.hasPrompted(identityKey, topReportId)) return false;
      return true;
    }

    if (!topReportId) {
      this.lastKnownTopReportId = null;
      return false;
    }

    const changed = topReportId !== this.lastKnownTopReportId;
    this.lastKnownTopReportId = topReportId;
    if (!changed && !isAfterShowReturn) {
      return false;
    }
    if (!this.seededOnIdentity) {
      this.seededOnIdentity = true;
    }
    return !this.hasPrompted(identityKey, topReportId);
  }
}
