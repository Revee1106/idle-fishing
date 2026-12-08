# BE-007 / IF-007 实现报告

## 1. 基线与接管

- 开发分支：`dev/be-007`，起自 BE-006 FINAL_PASS 冻结提交 `1571892d37e4845dfbebd576165891b594e7b771`。
- 接管时 Codex 未留下任何 BE-007 提交、未提交修改、未跟踪文件、报告或测试；本包全部实现由接管执行者完成。详见 `TAKEOVER_REPORT.md`。
- 未修改 `packages/contracts`、`packages/game-config`、M01—M08 冻结公式、随机/数学/时间/环境原语、正式配置与锁文件。

## 2. 交付范围

### 2.1 正式结算端口

`packages/game-core/src/engine/settle.ts` 实现 `EngineApi['settleAttempt']`：

1. 校验尝试身份、SETTLING 阶段、终止水位与 outcome 对应的终止事实（成功计划完整、失败匹配首个失败节点、替代/空竿无鱼事实）。
2. 对 `seq <= lastTerminalAttemptSeq` 的重复请求返回 `STALE_COMMAND`；未知 ID 返回 `NOT_FOUND`；不一致终止事实返回 `INVARIANT_VIOLATION`。
3. 在输入 `GameState` 的深拷贝上执行，任何错误不改变输入（资产、时间、RNG、claims 不变）。
4. 成功后清除 active attempt、推进唯一终止水位、按锁定 cast 建立全新 PREPARING 工作；PENDING 时进入 `PAUSED / PREPARING / PENDING_FISH`。
5. `settlement` 精确填写 attemptId、at、activeElapsedMs、outcome、failure、fishId、xp、goldDelta、referenceBaitGold、eventIds、progress。

`engine/index.ts` 新增 `createProductionFishingEngine()`，生产接线只使用真实结算端口；同时保留 `createFishingEngine(settleAttempt)` 注入签名供测试。

### 2.2 收藏、纪录与统计（`catch-facts.ts`）

- CatchArchive、FishInstance、CatchFlags 由结算事务生成；结算前快照决定 `firstSpecies / firstRegion / firstColor / newRecord`。
- 五类纪录 scope：`['global']`、`['species',speciesId]`、`['color',speciesId,colorId]`、`['region',regionId]`、`['regionSpecies',regionId,speciesId]`。
- 首次建立 MIN/MAX 两条历史；严格刷新最大/最小各追加实际档案历史；平纪录只增加 ties。
- 全局与地区鱼种统计含数量、总重量、首次档案/时间、min/max、颜色/地区/位置/饵/日相/天气集合；失败与空竿统计按具体原因记录。
- 普通纪录奖励基准只在首次建档或实际发放普通纪录 XP 时更新；里程碑以 `['milestone',speciesId,grade]` 一次性键去重。

### 2.3 事件、保底与奖励（`rewards.ts`）

- 已锁定 REPLACEMENT 在回收结算时发放真实奖励并消费 claimKey；重复结算不再发奖。
- EXTRA/DISCOVERY 在有效尝试（SUCCESS、REPLACEMENT、物理可行的 FAILURE）的结算节点，以统一结算前快照筛选资格与一次性键；按 eventId 稳定排序，每个候选恰好消耗一次 `personal-event` U，总和超过 `extraCap` 时同比缩放；可多个命中。
- 软保底读取结算前 pity 计数计算倍率；有效尝试且资格满足时累计；目标发现/装备取得后归零；取消、空竿、物理必败不累计。
- RewardDef 全类型：GOLD、XP、BAIT、EQUIPMENT（含 duplicateRewardId 转换）、DISCOVERY、COSMETIC。
- BAIT 奖励尊重 `baitStockLimit` 与活动广告预留，溢出生成 `BAIT_REWARD_OVERFLOW`，实发 0 仍消费一次性键。
- FIFO 奖励队列；XP 经 `grantXp` 逐级升级；成就在捕获事实与每个改变状态的事件后按 stageGroup/stageOrder/id 评估，阶段不得跳级；发现按条件评估并写 discoveryLog、解锁地区/位置。
- 转换环与 `maxEventSteps` 越界使整笔事务以 `EVENT_LIMIT` 失败，无部分发奖。

### 2.4 鱼获归属与经济（`ownership.ts`、`gold.ts`）

- retain（含 manualLocked）优先于 sell；显式 sell 直接 AUTO_SALE；仓库未满直接入库。
- STOP / SELL_NEW / SMART_SELL 全矩阵；SMART 将新鱼与合法未保护旧鱼按当前售价、捕获时间、UTF-16 ID 统一排序；旧鱼仅限 WAREHOUSE。
- 新鱼受保护且无合法旧候选时唯一 PENDING 并暂停；第二条 PENDING 为 INVARIANT_VIOLATION。
- 售价使用当前有效配置；所有金币变化写 BigInt 流水并维护 balanceAfter/goldIn/goldOut；AUTO_SALE 必带 origin 与 fishId。
- 仅 `NEW_CATCH` 自动出售计入离线 `newFishAutoSaleGold`；旧鱼清仓不计。
- 流水按 `maxLedgerEntries`、结算明细按 `maxRecentSettlements` 裁剪，终止水位永久保留。
- 离线会话累计成功/失败/空竿/替代、XP、等级、goldIn、新鱼自动售收入、鱼价值、高亮档案、发现与成就、鱼饵溢出。

### 2.5 条件上下文（`models/conditions.ts`）

新增 `evaluateSettlementCondition` 与 `conditionNeedsFish`：

- 支持 A+B+C+D+E 谓词的结算期统一求值。
- 事件/保底使用锁定 cast.level；成就/发现使用当前玩家等级。
- 无捕获事实时 FISH_* 树不被求值（由调用方跳过），避免缺失上下文被静默转换为 false。

## 3. 关键约束落实

| 约束 | 落实位置 |
|---|---|
| 真实 `createFishingEngine(settleAttempt)` 组合 | `engine/index.ts`、`engine-chain.test.ts`、`dist-consumer.mjs` |
| XP/金币/库存/点数/计数 Nat+BigInt | 全部结算路径 |
| 复用 CoreApi 17 方法 | `settle.ts` 调用 xpSettlement/grantXp/prepareWork/salePrice 等 |
| 失败 XP 使用真实首失败节点 | `xpSettlement` + 终止校验 |
| 首次、纪录基准、实际纪录分离 | 快照 flags、`rewardBaselineG`、`records` |
| 统一结算前事件资格 | `selectExtraEvents(snapshot)` |
| FIFO 与原子失败 | `RewardProcessor`、`EVENT_LIMIT` |
| SMART 统一排序 | `assignCatch` |
| 捕获经验锁定配置、售价当前配置 | `settle.ts` locked/current |
| 离线新鱼收入口径 | `ownership.sell` + `engine-chain` TX-T13 |
| 终止水位与永久 claimKey | `settle.ts`、`rewards.ts` |
| 事务失败输入不变 | 深拷贝 + `boundary/maxEventSteps` 测试 |
| 禁止半完成 SETTLING | 仅返回 PREPARING 或 PAUSED |
| PENDING 不得重复结算 | 启动阻断 + 水位 |
| 不改变冻结语义 | 未修改公式/契约/配置 |

## 4. 修改范围

新增：`engine/settle.ts`、`engine/catch-facts.ts`、`engine/rewards.ts`、`engine/ownership.ts`、`engine/gold.ts`。

修改：`engine/index.ts`（生产接线导出）、`engine/start.ts`（仅导出既有 `baitReservation` 供奖励容量复用）、`models/conditions.ts`（新增结算条件求值）、`package.json`（`test/typecheck/verify:be007`）、`tsconfig.test.json`（纳入 be-005～007）。

测试与报告：`tests/backend/be-007/`、`reports/backend/BE-007/`。原始 scope 见 `evidence/scope.txt`。

## 5. 验收结果

`npm run verify:be007` 退出 0：源码类型检查、33/33 测试、NodeNext/Cocos Bundler 声明消费、Node dist 与 Node 加载 Cocos ESM 正式闭环全部通过。历史联合回归全部通过，见 `TEST_REPORT.md` 与 `ACCEPTANCE_MATRIX.md`。
