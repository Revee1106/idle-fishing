# BE-010-R1 · 广告恢复与证据生命周期报告

## 1. 证据生命周期

| 状态 | 表示 |
|---|---|
| 已收到未处理 | `pendingAdReceipt` 保留；`adProcessing=false` |
| 处理中 | `adProcessing=true`，防重入 |
| COMPLETED 未确认 | pending 保留；提交失败/不确定不丢失 |
| COMPLETED 已确认 | 持久化 `COMPLETED`；pending 可继续用于重试 |
| REWARDED 未确认 | 保持 `COMPLETED`；pending 保留 |
| 正式终态 | 成功后清 pending/session/createdMono |
| 旧实例/世代 | epoch/generation 检查；旧定时器按 requestId 失配忽略 |

## 2. 恢复语义

- 同进程 `recoverSave`：`recoverTask` → `restoreForeground(true)` → `concludeAdsOnRecovery`；可信内存证据在补算后继续处理，不等同冷启动。
- 冷启动：内存证据丢失；`COMPLETED` 旧配置发奖；`CREATED/SHOWING` → `FAILED/AD_ABANDONED`，不重播。
- `COMPLETED` 发奖失败/不确定：保持 `COMPLETED` 并冻结；恢复后重试。
- `finishAdFailure` 不会把 `COMPLETED` 降级为 `FAILED`。
- 版本顺序：旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放命令。

## 3. 自动化证据

- `BE-010 RECOVERY`：COMPLETED 持久化 → 重启发奖一次。
- `BE-010 COLD`：CREATED 持久化 → 冷启动 FAILED，`ad.targets.length===0`。
- `R1-03/R1-04`：后台结果跨补算存活并一次发奖。
- `BE-010 REPO`：伪造 REWARDED 拒绝/精确接受。
- `BE-010 TIMEOUT-REPO`：真实三槽超时。

## 4. 缺口

真实三槽写槽失败/不确定故障注入未完成专项测试（`ISSUE_REPORT.md`）。不得将本报告视为该专项已通过。
