/**
 * FE-002 User-Readable Chinese Copy & Error Code Mapper.
 *
 * Maps formal ErrorCode, SaveFailure, PauseReason, RunState, Phase, Rarity, Grade,
 * Water, and AdTarget values to user-facing Chinese labels.
 *
 * Strict rules (FE-002 §12 & §14):
 * - NEVER derive business state from `error.detail`.
 * - `error.detail` is strictly for optional diagnostic context and must never leak hidden IDs.
 */
import type {
  AdTarget,
  ErrorCode,
  Grade,
  PauseReason,
  Phase,
  Rarity,
  RunState,
  SaveFailure,
  Water,
} from '@idle-fishing/contracts';

export const ERROR_CODE_TEXT: Readonly<Record<ErrorCode, string>> = {
  INVALID_ARGUMENT: '参数无效，请检查输入后重试。',
  NOT_FOUND: '目标不存在或尚未解锁发现。',
  LOCKED: '尚未满足解锁或使用条件。',
  NOT_OWNED: '尚未拥有该装备或物品。',
  ALREADY_OWNED: '已拥有该物品，无需重复购买。',
  INSUFFICIENT_GOLD: '金币不足，无法完成操作。',
  INSUFFICIENT_POINTS: '未分配属性点不足。',
  INVALID_SELECTION: '当前装备或钓位组合不合法。',
  LINE_TOO_SHORT: '鱼线长度不足以覆盖该钓位距离与水深。',
  CAST_TOO_FAR: '钓位距离超出当前钓竿最大抛投距离。',
  DEPTH_TOO_DEEP: '钓位水深超出当前钓竿最大适用深度。',
  NO_BAIT: '可用鱼饵不足，请购买或更换鱼饵。',
  STOCK_LIMIT: '鱼饵库存已达上限，无法继续增加。',
  WAREHOUSE_FULL: '仓库已满，请先出售、移动鱼获或扩容仓库。',
  FISH_PROTECTED: '包含受保护或已锁定的鱼获，需二次确认后才可出售。',
  PENDING_FISH: '存在待处理鱼获，请先决定入库、入缸或出售。',
  TANK_INCOMPATIBLE: '该鱼缸水域、标签或承重不兼容此鱼获。',
  TANK_FULL: '目标鱼缸空间不足。',
  NO_TANK_SLOT: '可用鱼缸槽位不足或目标槽位已占用。',
  NOT_NEXT_TIER: '只能按顺序升级至下一档位，不可跳级或降级。',
  NO_CHANGE: '当前已是目标状态，无需变更。',
  NOT_RUNNING: '应用当前未处于可操作运行态。',
  BUSY: '上一项操作正在执行中，请稍候。',
  STALE_REVISION: '状态已更新，正在刷新最新数据，请确认后再试。',
  STALE_COMMAND: '该指令序号已过期。',
  COMMAND_CONFLICT: '指令序号冲突，已拦截重复提交。',
  AD_UNAVAILABLE: '当前广告能力暂不可用（真实广告发奖待 BE-010 接入）。',
  AD_LIMIT: '今日广告次数或可用权益额度已达上限。',
  AD_EXPIRED: '广告奖励领取窗口已过期。',
  AD_IN_PROGRESS: '已有广告请求正在进行中，请稍候。',
  ALREADY_CLAIMED: '该广告奖励已领取。',
  CLOCK_ERROR: '检测到设备时间异常，已暂停推进以保护存档安全。',
  CONFIG_INVALID: '正式游戏配置未就绪或校验未通过。',
  VERSION_UNSUPPORTED: '当前存档版本不受此客户端支持。',
  SAVE_CORRUPT: '存档数据损坏，已冻结写入以防止覆盖。',
  SAVE_IO: '存档读写受限或失败，已冻结写入以保护数据。',
  SAVE_UNCERTAIN: '上次存档提交结果不确定，已冻结写入等待恢复核验。',
  MIGRATION_FAILED: '存档版本迁移失败，已冻结写入。',
  NUMERIC_LIMIT: '数值超出安全边界，已中止本次操作。',
  EVENT_LIMIT: '事件连锁步数超限，已安全回滚本次事务。',
  INVARIANT_VIOLATION: '检测到状态不变量异常，已拦截本次变更。',
  CONFIRM_REQUIRED: '需要重新确认当前操作或挑战凭证已失效。',
  UNSUPPORTED_FEATURE: '当前版本暂不支持该功能。',
  FILTER_VERSION_CONFLICT: '过滤方案版本已变化，请刷新最新方案后再试。',
};

export const SAVE_FAILURE_TEXT: Readonly<Record<SaveFailure, string>> = {
  LOCK_UNAVAILABLE: '存储独占锁不可用，可能有其他实例正在写入。',
  IO_UNAVAILABLE: '存储空间不足或读写权限受限。',
  PARTIAL_IO_UNAVAILABLE: '部分存档槽位不可读，为防止静默回滚已冻结写入。',
  TX_STATE_CORRUPT: '事务标记损坏，需核验受控预览后由玩家明确确认恢复。',
  TX_STATE_UNREADABLE: '事务标记无法读取，请恢复存储可用性后重试。',
  TX_STATE_CLEAR_FAILED: '事务标记清理失败，请执行标准恢复检查。',
  PENDING_RECOVERY_REQUIRED: '存在未确认的存档事务，需先执行存档恢复。',
  HISTORY_STATE_UNREADABLE: '历史版本记录不可读，已冻结写入。',
  HISTORY_STATE_CORRUPT: '历史版本记录损坏，已冻结写入。',
  HISTORY_STATE_WRITE_FAILED: '历史版本记录写入失败，请清理存储空间后重试。',
  SAVE_DISAPPEARED_PENDING_RECOVERY: '已确认存档消失，为防止静默重置已冻结写入。',
  REVISION_REGRESSION_PENDING_RECOVERY: '检测到存档版本回退，已冻结写入。',
  WRITE_CAPABILITY_UNAVAILABLE: '可读到备份，但当前仍无可用写入权限或空间。',
  INITIAL_COMMIT_STATE_UNAVAILABLE: '首次建档未确认且原待存状态已丢失，无法安全恢复。',
  PROBE_FAILED: '存储探测失败，当前存储不可写。',
  CONCURRENT_RECOVERY_STATE_CHANGED: '恢复状态已发生变化，请重新核验最新预览后再确认。',
  CORRUPT_MARKER_NO_VALID_SAVE: '未找到满足安全下限的可验证有效存档，无法确认恢复。',
};

export const PAUSE_REASON_TEXT: Readonly<Record<PauseReason, string>> = {
  OFFLINE_LIMIT: '已达本次离线挂机时长上限',
  WAREHOUSE_FULL: '仓库已满（策略：停止作钓）',
  PENDING_FISH: '有待处理鱼获，请先入库、入缸或出售',
  NO_BAIT: '鱼饵不足且无法自动补货/回退',
  INVALID_CONFIG: '当前装备或钓位配置无效',
  STORAGE_ERROR: '存档状态异常，已暂停作钓',
  CLOCK_ERROR: '设备时钟异常，已暂停作钓',
};

export const RUN_STATE_TEXT: Readonly<Record<RunState, string>> = {
  INITIALIZING: '初始化中',
  MIGRATING: '版本迁移中',
  OFFLINE_SETTLING: '离线结算中',
  RUNNING: '正常运行',
  BACKGROUND: '后台挂起',
  RECOVERING: '恢复核验中',
  DELETED: '存档已删除',
  ERROR: '异常/已冻结',
};

export const PHASE_TEXT: Readonly<Record<Phase, string>> = {
  IDLE: '空闲待命',
  CASTING: '抛竿中',
  WAITING: '等鱼咬钩',
  FIGHTING: '搏鱼对抗中',
  SETTLING: '结算中',
  PREPARING: '整备下一竿',
  PAUSED: '已暂停',
};

export const RARITY_TEXT: Readonly<Record<Rarity, string>> = {
  COMMON: '普通',
  UNCOMMON: '优良',
  RARE: '稀有',
  EPIC: '史诗',
  LEGENDARY: '传说',
};

export const GRADE_TEXT: Readonly<Record<Grade, string>> = {
  TINY: '微小',
  SMALL: '偏小',
  NORMAL: '标准',
  LARGE: '大型',
  GIANT: '巨型',
  RECORD: '纪录级',
};

export const WATER_TEXT: Readonly<Record<Water, string>> = {
  FRESH: '淡水',
  SALT: '海水',
  SPECIAL: '特殊水域',
};

export function formatErrorCode(code: ErrorCode | 'APP_UNBOUND'): string {
  if (code === 'APP_UNBOUND') {
    return '正式业务装配未完成：当前构建缺少正式内容包或真实持久化端口，已安全阻断。';
  }
  return ERROR_CODE_TEXT[code] ?? `操作失败（${code}）`;
}

export function formatSaveFailure(reason: string): string {
  if (reason in SAVE_FAILURE_TEXT) {
    return SAVE_FAILURE_TEXT[reason as SaveFailure];
  }
  if (reason in ERROR_CODE_TEXT) {
    return ERROR_CODE_TEXT[reason as ErrorCode];
  }
  return `存储异常（${reason}）`;
}

export function formatAdTargetLabel(target: AdTarget): string {
  switch (target.kind) {
    case 'SPEED':
      return '垂钓加速（SPEED）';
    case 'EXTENSION':
      return '离线延时（EXTENSION）';
    case 'RESET':
      return '广告重置属性（RESET）';
    case 'GOLD':
      return `离线报告金币加成（GOLD: ${target.reportId}）`;
    case 'BAIT':
      return `广告补给鱼饵（BAIT: ${target.baitId}）`;
  }
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0秒';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}小时${m}分`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}
