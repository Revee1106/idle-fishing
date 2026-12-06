# BE-010 · 恢复与版本顺序报告

## 1. 调整

`application.ts` `restoreForeground`：

- 移除活动广告 + 配置变化时的提前 `MIGRATION_FAILED`。
- 顺序：旧配置 load/recover → 时钟校验 → 旧配置离线补算 → `concludeAdsOnRecovery`（COMPLETED 发奖 / CREATED-SHOWING 终止）→ `upgradeSaveConfiguration` → RUNNING/READY。
- 离线分支在最终报告提交后同样先收尾再迁移。
- `migrateConfiguration` 的 `activeAdPending` 守卫保留。

## 2. 场景

| 场景 | 行为 |
|---|---|
| COMPLETED 已持久化 | 旧配置 `applyAdReward` 一次 |
| COMPLETED 旧配置缺失 | `VERSION_UNSUPPORTED` 冻结 |
| CREATED/SHOWING 冷启动 | `FAILED/AD_ABANDONED`，不重播 |
| 发奖提交不确定 | 保持 COMPLETED，三槽恢复后重试 |
| 删除/新世代 | 旧回调按 epoch/requestId 隔离 |
| 配置变化 | 广告收尾后再迁移 |

## 3. 测试

- `RECOVERY`：COMPLETED 持久化 → 重启发奖一次，不重复。
- `COLD`：CREATED 持久化 → 冷启动失败，`ad.targets.length===0`。
- `TIMEOUT-REPO`：真实三槽超时。
- BE-009 246/246：三槽/恢复/兼容/删除回归。

## 4. 限制

配置变化 + 活动广告的端到端专项未单独跑；代码顺序已调整，COMPLETED 恢复路径已测。登记于 `ISSUE_REPORT.md`。
