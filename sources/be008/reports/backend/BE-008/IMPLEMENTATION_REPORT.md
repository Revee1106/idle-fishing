# BE-008 / IF-008 实现报告

- 工作包：正式应用指令与查询接口（ApplicationApi / ReadApi / EngineApi.applyCommand）。
- 基线：`dev/be-008`，自冻结提交 `678dfd956e8682240fd9fa235aeb95436ea30cb5`（dev/be-007）创建。
- 保护分支 SHA 核验（本地）：main `6115f52e…`、dev/be-002 `492c7f9f…`、dev/be-003 `143b4ea4…`、dev/be-004 `825f2772…`、dev/be-005 `f92cf6b4…`、dev/be-006 `1571892d…`、dev/be-007 `678dfd95…`，与任务书一致。
- 未改动：公共契约、正式配置/校验器、M01—M08 冻结公式、随机/数学/时间/环境原语、BE-006/007 冻结业务行为、设计文档、apps/game-client、历史黄金与证据。

## 1. 交付范围

| 部分 | 交付 |
|---|---|
| A | `EngineApi.applyCommand` 正式业务变换 + CMD01—18 全量实现 + CMD19 依赖边界 |
| B | 新建 `@idle-fishing/game-application`：ApplicationApi 全入口、串行 FIFO、seq/requestHash、提交协调、运行态门禁、订阅、新建/删除世代协调 |
| C | 完整 ReadApi（Q01—Q17）+ 统一游标分页 + 隐藏信息过滤 |

## 2. 新增/修改文件

新增：
- `packages/game-core/src/engine/commands.ts`（1023 行）：运行时参数校验、CMD01—19 处理、命令奖励连锁、失败原子回滚。
- `packages/game-core/src/models/aquarium.ts`（26 行）：与 CMD18/Q13 共用的鱼缸空间公式。
- `packages/game-application/`：`package.json`、`tsconfig.json`、`scripts/emit-cocos-mjs.mjs`、`src/{index,application,views,pagination,queue,ports}.ts`。
- `packages/game-config/scripts/emit-cocos-mjs.mjs`：game-config Cocos 产物（供 application 链在 Cocos 下解析）。
- `tests/backend/be-008/`：fixtures + 7 个测试文件 + 消费链 4 件套。
- `reports/backend/BE-008/`：本报告集。

修改（最小语义保持）：
- `packages/game-core/src/engine/rewards.ts`：`RewardContext` 支持“非捕获持久条件事务”（`persistentOnly`/`operationId`）；结算路径行为不变。
- `packages/game-core/src/models/conditions.ts`：新增 `evaluatePersistentOnlyCondition`（上下文叶返回 `unknown`，NOT/ALL/ANY 不可被缺失上下文授权）。
- `packages/game-core/src/engine/state.ts`：抽取 `cancelCandidate`（无 revision 副作用），`cancelAttempt` 语义不变。
- `packages/game-core/src/engine/start.ts`：导出 `quoteBaitPurchase`（CMD06 复用冻结补货报价）；行为不变。
- `packages/game-core/src/models/experience.ts`：抽取 `nextLevelXp`（Q01 复用同一升级曲线），`grantXp` 数学不变。
- `packages/game-core/src/{engine,models}/index.ts`：导出 `applyCommand/validateCommand/protectedFish/baitReservation/aquariumSpaceFor/tankSpaceForFish/nextLevelXp/evaluatePersistentOnlyCondition`。
- `package.json`：注册 workspace、新增 `build:application`、`build:cocos:application`、`test:be008`、`typecheck:be008:consumers`、`smoke:be008:dist`、`verify:be008`。
- `package-lock.json`：仅 npm 生成的最小 workspace 元数据（见 §7）。
- `tsconfig.test.json`：根 `typecheck` 维持冻结基线范围；BE-008 源码/测试由 `tests/backend/be-008/tsconfig.source.json` 在 `verify:be008` 内类型检查（原因见 ISSUE_REPORT BE8-ISS-02）。

## 3. EngineApi.applyCommand（BE-008-A）

签名与返回：`applyCommand(state, command, versions) → Result<{state, reply: Omit<CommandReply,'revision'>, mustCommit}>`。

- 输入深拷贝；成功/失败均不改输入；失败原子丢弃候选。
- 无时钟读取、无持久化、无客户端序号、无 UI。
- 边界校验：严格对象键集（缺失/额外字段拒绝）、枚举、规范 `Nat`、`slot` 正整数、批量 `fishIds` 非空且不重复、未定义指令 → `UNSUPPORTED_FEATURE`、隐藏/不存在引用分离（`LOCKED`/`NOT_FOUND`）。
- 业务顺序遵循 doc 17：内部先全量验证再在单候选执行；黄金、流水、统计、存档全部走同一候选。
- 每成功事务 `stateRevision + 1`（一次）；`NO_CHANGE` 以正式错误返回且零变更。
- `mustCommit=true` 用于所有已变更命令；应用层对所有玩家写指令立即提交。

命令要点：
- CMD01 仅 `IDLE && !enabled` 开始，设 `enabled=true` 后调用冻结 `startOnCandidate` 同刻最后启动检查；缺饵复用自动补货与 FREE/STOP 回退；未真正抛竿不生成 AttemptId、不扣饵；回执 `notices` 标记 `PAUSED:<reason>`。
- CMD02 复用 `cancelCandidate`：不退款、不发 XP/鱼/成就/保底；PREPARING 清理不撤销结算；PENDING 保留；重复停止 `NO_CHANGE`。
- CMD03 校验暂停原因真实解除（PENDING/满仓/缺饵/非法配置）；`STORAGE_ERROR`→`LOCKED`、`CLOCK_ERROR`→`CLOCK_ERROR` 不可由玩家解除；`OFFLINE_LIMIT` 在线可解除；恢复保留原 AttemptId/工作量/锁定鱼/对抗/RNG，不重复扣饵；无尝试/准备时按新启动流程。
- CMD04/05 完整 Selection 验证（解锁/位置/拥有/使用条件/几何准入/结构饵适配，不要求当刻天气与库存）；非法目标不取消原尝试；相同 `NO_CHANGE`；合法后存 `lastSelectionByRegion`、取消旧尝试/清理准备、更新 selection 与 preferred、清备用状态、保留 PENDING、仅原 enabled 才重启；免费。
- CMD06 仅在 effective≠preferred 时执行；完整准入 + 首选饵库存或（enabled 时）冻结补货 ≥1 份；未启用不允许借恢复补货；失败 `NO_BAIT` 且旧任务不取消。
- CMD07 全量替换；rule id 各数组唯一、谓词合法（AND/TopN → `UNSUPPORTED_FEATURE`）、重量范围至少一端且 `minG<=maxG`、`batch∈[1,maxBatch]`、`reserveGold` Nat；不取消尝试/不重抽/不清仓；相同 `NO_CHANGE`。
- CMD08 五项完整 Nat、sum 0 → `NO_CHANGE`、超额 `INSUFFICIENT_POINTS`；不影响当前 cast。
- CMD09 `FREE`（等级+次数）与 `GOLD`（逐次 `resetCost`，一次扣款一条 RESET 流水，`paidResets` 精确 +1）；无已分配点 `NO_CHANGE`；AD 不接受。
- CMD10 校验顺序 offer→enabled→作用域→条件→item→quantity→所有权/容量（扣除有效广告预留）→余额；永久装备/REUSABLE 数量严格 1；FREE 不售卖；不部分成交；不自动装备。
- CMD11 隐藏地区拒绝（`LOCKED`）；普通地区条件+余额；`0` 费用不写零值流水；解锁不切换。
- CMD12/13 严格链式（`previousId`），不跳档/降级；已持有鱼与鱼缸不动。
- CMD14 仅 `manualLocked`；WAREHOUSE/TANK/PENDING 均允许；保护统一 `manualLocked || retain匹配`。
- CMD15 非空不重复、全量存在性与价格先行验证；任一保护且未确认 → 整批 `FISH_PROTECTED`；确认后按稳定 ID 顺序逐条 SALE 流水；删持有留档案/纪录/图鉴；不发捕获 XP、不计 NEW_CATCH 广告口径；PENDING 售出后保持暂停。
- CMD16/17 稳定 `tankId`、slot 1 起始/容量/占用/余额；升级全价、鱼生态/重量/空间全量兼容、归属不变。
- CMD18 玩家不可移入 PENDING；同归属 `NO_CHANGE`；仓库容量、水域、SPECIAL 标签交集、`maxWeightG`、`max(1,ceil(lerp))` 空间（BigInt、排除自身）全部复用同一实现；只改归属。
- CMD19 核心恒拒绝（`AD_UNAVAILABLE`）；应用层通过注入协调器完成“参数/运行态/活动请求”校验与交接，不伪造 `adRequestId`。
- 命令奖励连锁：每个成功命令复用 `RewardProcessor`（FIFO、maxEventSteps、转换环防护、一次性键、整笔回滚），仅评估持久条件（A+B）；`FISH_*/OUTCOME/CURRENT_*/DAY_PHASE/WEATHER/ELIGIBLE_ATTEMPTS` 在非捕获事务中为 `unknown`，不会被 `NOT` 反向授权；金币/XP/鱼饵溢出/装备/发现/成就全部走同一候选与同一流水。

## 4. 应用协调层（BE-008-B）

- 包：`@idle-fishing/game-application`，依赖仅 contracts/game-core/game-config。
- 构造强校验：`versions/engine/save/clock/identity/storageDomain` 必需；无默认成功保存器、无默认广告能力。
- 队列：单一 FIFO；仅合并“未开始”的连续 tick；命令/生命周期不合并；逐任务隔离错误；监听器回调中的 `dispatch` 异步入队。
- dispatch：运行态/持久化→信封结构→命令运行时校验→requestHash（规范 JSON SHA-256，含 seq/expectedRevision/command）→seq 协议→expectedRevision→时钟→推进→业务变换→回执/序号/状态同一候选提交。
- 时序：读取注入时钟，单调锚点 + 墙钟高水位/容差；`allowStartAtTarget=false`；`mustCommit` 边界先提交再继续；时钟回拨超容差拒绝 `CLOCK_ERROR`（墙钟恢复后自动恢复）。
- 回执：`seq<last`→`STALE_COMMAND`；`=last` 同 hash→原回执（不推进/不重扣/不再提交）；异 hash→`COMMAND_CONFLICT`；跳号→`INVALID_ARGUMENT`；`expectedRevision` 不匹配→`STALE_REVISION`（不消费 seq）。
- 提交：`COMMITTED` 才发布成功；`FAILED` 回滚并 `FROZEN(IO_UNAVAILABLE)`；`UNCERTAIN/CONFLICT` 冻结、不发布候选；`FROZEN` 按 reason 映射。失败/成功回执与序号同一提交。
- 运行态：仅 `RUNNING && READY && epoch 有效` 接受业务；`BACKGROUND/OFFLINE_SETTLING/DELETED/ERROR…` 拒绝；旧世代排队命令 `NOT_RUNNING/SAVE_EPOCH_CHANGED`。
- initialize：单次并发；`EMPTY` 自动建档（beginEpoch + 真实首提交）；`VALID` 校验；`DELETED` 只报告；`FROZEN/CORRUPT/UNSUPPORTED` → `ERROR` + `FROZEN` 视图（含 `confirmedFloor/backupRevision/corruptMarkerPreview`）。
- startNewGame：仅 `DELETED && persistence=DELETED`；锁内语义经仓库端口；并发 `BUSY`；完成后 `NO_CHANGE/SAVE_ALREADY_ACTIVE`；冻结/损坏/不支持/初始提交不确定全部拒绝。
- onHide/onShow：hide 推进后按冻结规则创建离线会话（永久额度+一次性扩展，≤maxMs）并提交，进入 `BACKGROUND`；show 锁定 target 并进入 `OFFLINE_SETTLING`。**完整离线补算与报告生成保留 IF-009**，`OFFLINE_SETTLING` 如实阻断业务写入。
- recoverSave：`STANDARD`（含同世代首提交候选）与 `CONFIRM_CORRUPT_MARKER`（凭证原样透传）交由 SaveRepository；`RECOVERED_VALID` 采纳回读并恢复 `READY`。
- requestDelete/confirmDelete：需要 `DeleteEvidencePort`（缺失拒绝，不伪造证据）；一次性挑战绑定域/世代/物理 revision/evidenceHash/期限；重放/过期/漂移零删除。
- subscribe：幂等退订；逐监听器深拷贝、异常隔离；`STATE_CHANGED/RUN_STATE_CHANGED/PERSISTENCE_CHANGED/NOTICE_PUBLISHED`；`runState/persistence` 变化不虚增 revision；在线自动溢出仅提交成功后经 `notices`。

## 5. ReadApi（BE-008-C）

- Q01—Q17 全部实现；同步纯读取（无时钟/随机/存档/奖励/revision 变化）。
- 全部返回白名单独立副本；不返回 `GameState/GameConfig/PlannedFish/FightPlan`。
- `player` 复用 `effectiveStats/resetCost/nextLevelXp`；`fishing.progress` 用 BigInt 比例并限 0..1；只暴露 `encounterKey`。
- `fish` 支持 owner/species/rarity/grade/color 过滤与三种稳定排序（含 BigInt 售价与并列键）；`fishArchive` 支持 archiveId/fishId 映射；`encyclopedia` 全局去重、隐藏未发现完全排除、普通未发现只给名称/剪影/习性；`records` 不公开 `rewardBaselineG`/里程碑；`recordHistory` 按 at↓/archiveId↑/MIN<MAX；`regions/offers/equipmentCatalog/admission` 公开过滤（未知与未披露统一 `NOT_FOUND`）；`tanks` 复用同一空间公式；`reports/statistics` 只读投影；`adOptions/adStatus` 仅预览；`commandMetadata/persistence` 独立诊断。
- 分页：不透明 base64url（纯 TS UTF-8/base64，无 Buffer/btoa/TextEncoder）；游标含 `v/q/f/r/k`（查询类型、规范化过滤 SHA-256、逻辑 revision、最后一项完整排序键）；拒绝非法编码/JSON/错误类型/过滤变化/排序变化/非法键 → `INVALID_ARGUMENT`；revision 过期 → `STALE_REVISION`；`total` 为过滤后总数；末页省略 `nextCursor`。

## 6. 构建与消费

- `npm run test:be008`：BE-008 测试（93 项）。
- `npm run verify:be008`：`build:contracts → build:config → build:cocos(core) → build:application → build:cocos:application(game-config + application) → 源码类型检查 → 测试 → NodeNext 声明消费 → Cocos Bundler 声明消费 → Node dist + Cocos ESM 运行链`。
- game-application 的 Cocos 产物把 `@idle-fishing/game-{core,config}` 裸包名改写为同级 `dist/cocos` 相对路径；产物中无裸 workspace 依赖（脚本自检）。
- Node dist 与 Cocos ESM 由 Node 同时加载，跑同一真实应用协议（初始化、购买、START、真实结算、回执重放、BEGIN_AD 拒绝），结果 deepEqual（`tests/backend/be-008/dist-consumer.mjs`）。
- 未把 Node 加载 Cocos ESM 冒充微信平台运行。

## 7. 锁文件差异

`package-lock.json` 仅新增：
- `workspaces` 数组增加 `packages/game-application`；
- `node_modules/@idle-fishing/game-application` 的 workspace link；
- `packages/game-application` 条目及其三个同仓依赖声明。

无任何外部生产依赖新增、移除或版本变化。

## 8. 共享能力抽取的语义一致证据

| 抽取 | 证据 |
|---|---|
| `cancelCandidate`（state.ts） | `cancelAttempt` 行为不变；BE-006 45/45 通过 |
| `nextLevelXp`（experience.ts） | `grantXp` 公式逐字等价（`ceil(A*level^B)`，finite/safe 守卫不变）；BE-007 60/60 通过 |
| `quoteBaitPurchase` 导出（start.ts） | 仅导出名变化；BE-006/007 启动与补货用例全过 |
| `RewardContext.persistentOnly`（rewards.ts） | 结算路径未启用该分支，构造参数不变；BE-007 原 60 项（含 432 次捕获 CONS 与 R1 119 次捕获 CONS、R2 六项升级累计保护）全部通过 |
| `tankSpaceForFish`（aquarium.ts） | 单一实现同时服务 CMD17/18 与 Q13；`joint` 巨大 Nat 用例验证 |
| `evaluatePersistentOnlyCondition` | 新增独立函数，原 `evaluatePersistentCondition/evaluateSettlementCondition` 未改动 |

## 9. 实现口径与边界决定（供审核）

1. **时钟门禁**：`wall + clockToleranceMs < clock.highWaterMs` 时拒绝 `dispatch/tick`（`CLOCK_ERROR`），墙钟恢复后自动恢复；不冻结 cursor、不发离线收益。真实 CLOCK-T 完整门禁留后续包（任务 §30）。
2. **离线恢复门禁**：`onShow` 只锁 target 并进入 `OFFLINE_SETTLING`；补算/报告生成/检查点恢复未实现，业务写入如实 `NOT_RUNNING`（§29 允许）。
3. **广告门禁**：核心 `BEGIN_AD` 恒 `AD_UNAVAILABLE`；应用层仅在注入 `AdCoordinator` 时交接目标并返回协调器给出的 `adRequestId`（测试协调器只验证协议，商品/配额/发奖留 IF-010）。
4. **删除证据**：`requestDelete` 必须注入 `DeleteEvidencePort`；否则 `SAVE_IO/DELETE_EVIDENCE_UNAVAILABLE`。应用挑战绑定当前 identity（generation 为实例级计数）、物理 revision 与 evidenceHash；锁内真实比对由仓库实现（IF-009）。
5. **PersistenceView 冻结 reason**：使用冻结类型的合法值（`IO_UNAVAILABLE/SAVE_CORRUPT/SAVE_UNCERTAIN/VERSION_UNSUPPORTED` 等），业务错误码另行映射（`SAVE_IO/...`）。
6. **命令回执的 `notices`**：采用稳定键 `PAUSED:<reason>`（Id 字符串），`baitOverflow` 走正式 `BaitOverflowNotice`。
7. **`goldDelta`**：包含命令内自动补货与命令连锁奖励的直接净变化，不包含 `advanceUntil` 产生的收益；`BEGIN_AD` 协调成功时 `changed=false` 且无资产变化。
8. **策略谓词 ID**：玩家指令仅可引用可披露的物种和对应体色，既有配置内部策略照常执行。
9. **升级鱼缸的生态不可兼容分支**：CFG10 保证升级链同水域、重量与空间非降，因此“合法配置下升级不兼容”不可达；该防御分支仅由共享校验实现覆盖（MOVE_FISH 与测试配置中的独立鱼缸验证同一函数）。

## 10. 明确未实现（与任务 §29 一致）

真实三槽存档、物理扫描/恢复、跨实例锁、真实删除/新建世代持久化、完整离线补算与报告生成、版本迁移、真实广告 SDK/回调、正式数值模拟器、正式 Cocos 页面、正式内容与调参。未以完整公开接口为理由提前实现。

## 11. 接管续接实现

接管时的 93 项测试及两个消费链实际通过，前任的命令结构、应用依赖注入、只读查询、构建与历史证据全部延用。 [接管记录](TAKEOVER_REPORT.md)

- 结算必须提交时，应用只在 SaveRepository 确认后采纳候选并发通知。私有分片、命令回执和新仓储结果不会在 await 期间出现在 ReadApi。失败、冲突、冻结或不确定时返回最近确认快照。
- 请求在入队时校验并计算 SHA-256，执行时复核世代、运行态、序号及 revision。正常拒绝的回执随合法时间推进提交。奖励、数值或技术错误丢弃未提交候选，序号未消费，已确认检查点保留。
- 命令时刻预推进禁启下一竿。正式命令返回后再检查合法启动，自动作钓的后续变化计入最终 revision，仍按命令本身计算 goldDelta。
- 每笔钱包变化向同一个 RewardProcessor 发布真实 GOLD_CHANGED。批售的中间 goldIn=100 能完成 EQ 100 成就，随后累计到 200 并发 25 金币。沿用 BE-007 的一次性键、FIFO、maxEventSteps、转换环和升级次数保护。
- 调整隐藏地区、未获得特殊竿、策略中的隐藏鱼与未知 ID 的处理，并校验游标编码和稳定排序键。具名单的既有正式配置可继续由引擎评估。
- RELEASE 初始化拒绝未经发布许可的实验快照。删除挑战拒绝与活动世代和物理 revision 不符的观察，删除不确定进入 FROZEN。onShow 拒绝低于已接受边界的墙钟。

验证与提交信息见 [测试报告](TEST_REPORT.md)。当前候选的精确哈希可在候选检出时用 git rev-parse HEAD 获取。
