# BE-010 · 实现报告

- Phase 0 冻结提交：`24e38e9e5f478dff8b07b26bc9c46b74153a645e`
- 实施起点：`129737efa97390593f03f3c347b73c589b1cf39d`
- 代码基线：BE-009 `03c64fc…`；未改 `schemaVersion/engineVersion`、三槽协议、经济配置。

## 1. 变更文件

| 文件 | 变更 |
|---|---|
| `packages/contracts/src/index.ts` | 新增 `AdPlaybackResult/AdResultReceiver`；`AdProvider.show(requestId,target,onResult):void` |
| `docs/interfaces/contracts.ts` | 与工程契约逐字节一致 |
| `packages/game-application/src/ports.ts` | `AdCoordinator.beginAd` 退役；新增 `AdBoundary = AdProvider`；options 使用 `AdBoundary` |
| `packages/game-application/src/index.ts` | 导出 `AdBoundary` |
| `packages/game-application/src/ad-time.ts` | 锚点/离线精确时间映射；无夹取 |
| `packages/game-application/src/ad-reward.ts` | 唯一确定性 `applyAdReward`（五类权益、配额、终态、AD 流水、级联、R5 保留） |
| `packages/game-application/src/application.ts` | 请求创建、同步结果登记、`AdArbiter`、看门狗、活动准入、恢复收尾、锚点历史 |
| `packages/game-application/src/save-repository.ts` | `adRewardVerifier`；commit/recoverScan 精确重算校验 |
| `packages/game-application/src/save-validation.ts` | 请求 ID、`REWARDED⇒completedAt`、`FAILED⇒failureCode` |
| `packages/game-core/src/engine/start.ts` | 活动三态持续 BAIT 预留；终态释放 |
| `packages/game-core/src/engine/world.ts` | 核心退出广告超时；保留 SPEED/业务日 |
| `packages/game-core/src/engine/index.ts` | 导出 `recordGold/RewardProcessor` 供共享变换 |
| `tests/backend/be-006/boundary.test.ts` | 核心广告超时断言迁移（processedNodes 3→2，mustCommit true→false，请求保持 SHOWING） |
| `tests/backend/be-006/start.test.ts` | D-18 预留断言迁移（过期 SHOWING 仍预留） |
| `tests/backend/be-008/*` | `FakeAdCoordinator`→`FakeAdProvider`；成功断言改用应用请求 ID；消费者类型 `AdBoundary` |
| `tests/backend/be-010/*` | Phase 0 时间、应用流程、仓库/恢复/超时、冷启动测试 |

## 2. 关键行为

- `BEGIN_AD`：应用分配 `epoch:ad:nextSeq`，锁字段，CREATED 与回执同一提交；提交后才 `show()`；`SHOWING` 独立提交；极快回调允许 `CREATED→COMPLETED`。
- 活动窗口：`CREATED/SHOWING/COMPLETED` 阻断全部 19 类玩家新写；自动钓鱼/出售/补货、内部奖励、tick、只读、生命周期、幂等重放、恢复/删除保持。
- 回调：同步登记不可变证据；`AD_TIME_UNVERIFIED` 无证据失败；重复通知只生效一次。
- 仲裁：应用 `AdArbiter` 在 `expiresAt+1` 失败；看门狗 5000ms 仅兜底；核心不再终止广告。
- 发奖：COMPLETED 独立提交→`applyAdReward`→REWARDED 原子提交；仓库以确认前态重算精确比较。
- 恢复：旧配置恢复/补算→广告收尾→新配置迁移；COMPLETED 旧配置缺失冻结；冷启动 CREATED/SHOWING 失败不重播。

## 3. 未修改

前端、其他公共业务契约、正式经济配置、`schemaVersion/engineVersion`、BE-009 冻结报告、三槽协议、其他冻结分支。
