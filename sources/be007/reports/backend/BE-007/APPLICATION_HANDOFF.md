# IF-007 → IF-008/IF-009 应用交接

## 1. 可用入口

```ts
import { createProductionFishingEngine, settleAttempt } from '@idle-fishing/game-core/engine';
```

- `createProductionFishingEngine()` 返回 `{ tryStart, advanceUntil, settleAttempt }`，内部只绑定真实 IF-007 结算。
- `createFishingEngine(port)` 保留注入签名；生产应用不得注入测试结算器。
- 应用层通过 `advanceUntil` 推进时间，结算在合法终止节点由引擎自动调用；IF-008 若直接调用 `settleAttempt`，需自行遵守事务 revision 规则（见 BE007-OBS-01）。

## 2. 提交与通知

- 结算结果返回 `mustCommit`。为 true 时应用必须在继续推进/响应前提交完整候选状态；完整同刻事件组不得拆分。
- `baitOverflow` 必须在提交成功后随命令回执或 `ApplicationUpdate.notices` 发布；不得重复入账。
- 普通结算（无首次、纪录、特殊色、claim、发现、成就、特殊竿、PENDING）可仅内存原子提交，由应用按存档节奏落盘。

## 3. PREPARING 与 PENDING

- 成功结算后引擎总是建立 PREPARING；应用不得在准备完成前扣下一份饵或启动新尝试。
- PENDING 结算返回 `PAUSED / pausedFrom=PREPARING / pauseReason=PENDING_FISH`，准备被保留；PENDING 鱼不可丢弃。
- IF-008 的 `MOVE_FISH` 把唯一 PENDING 移出后，`RESUME_FISHING` 恢复 PREPARING；不得再次发捕获奖励或 XP。
- 第二条 PENDING 为 INVARIANT_VIOLATION；启动检查必须先于仓库容量和准入。

## 4. 经济与流水

- 所有金币变化已写入 `state.ledger`（BigInt delta、balanceAfter、reason、attemptId/sessionId、AUTO_SALE origin+fishId）。
- 自动出售使用当前有效配置定价；档案、统计与纪录历史不因出售删除。
- 流水按 `maxLedgerEntries`、结算明细按 `maxRecentSettlements` 裁剪；幂等依赖 `lastTerminalAttemptSeq` 与永久 claims，不依赖被裁剪明细。
- 应用购买/重置/解锁等命令仍需写同一 ledger，并使用 `configVersion`。

## 5. 离线会话归因（IF-009 报告输入）

结算已维护 `state.offline.acc`：

- `completedAttempts/successes/failures/empty/replacement`、`xp/levels`、`goldIn/goldOut`；
- `newFishAutoSaleGold`：仅当次新鱼即时自动售；
- `fishValueGold`：会话内成功捕获按当前售价的鱼价值；
- `highlightArchiveIds`：首次/纪录/特殊色/特殊纪录档案；
- `discoveryIds/achievementIds`；
- `baitOverflow[baitId]={granted,overflow}`。

IF-009 生成报告时使用上述累计与 `offlineGold(acc, config)` 计算广告资格；不得重新按已售旧鱼计算新鱼收入。

## 6. 事件与奖励

- REPLACEMENT 奖励在回收成功结算时发放；取消不消费 claim、不发奖。
- EXTRA/DISCOVERY 仅在有效尝试触发；事件资格使用结算前快照；每个候选一次 `personal-event` U。
- 默认探索保底只对 SUCCESS 累计；其他合法结果需配置白名单与满足条件分支中的明确 OUTCOME。每次尝试按 pityId 累计最多一次，目标取得归零。
- 同一候选内先处理个人事件直接奖励，再做鱼获归属与自动出售，最后按 FIFO 领域事件统一处理 XP、升级与成就连锁。每个事件保存自身的中间事实。IF-008 使用完成后的金币及库存，无需重复判定或发奖。
- `lastTerminalAttemptSeq` 优先于当前活动尝试身份。合法历史 ID 在下一尝试存在时仍返回 STALE_COMMAND；失败计划鱼不进入捕获条件。
- 成就条件使用当前玩家等级；与捕获现场相关的 FISH_* 成就仅在真实捕获结算中评估。

## 7. 查询投影注意

- `stats.bySpecies` 为全局鱼种统计；`stats.byRegionSpecies` 键为 `JSON.stringify(['regionSpecies',regionId,speciesId])`。
- 纪录 `scopeKey` 固定五类 JSON 数组；`rewardBaselineG` 为内部字段，ReadApi 不得公开。
- `discoveryLog` 的 `sourceId` 为触发事件/成就 ID 或 `'settlement'`。真实捕获时可关联实际 `CatchArchive.id`；其余结果没有捕获档案引用。查询层按公开规则过滤。
- 已售普通鱼档案仍存在；裁剪策略与引用保护由 IF-009 完成。

## 8. 未实现边界

- 无 `applyCommand`、`ApplicationApi`、`ReadApi` 实现。
- 无存档三槽、迁移、删除、广告请求/回调、报告关闭与广告领取。
- 无微信真机、Cocos 工程运行或正式内容；不得将本交接视为平台验收。
