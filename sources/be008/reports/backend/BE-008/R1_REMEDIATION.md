# BE-008 R1 定点整改报告

- 任务状态：AUTHORIZED；审核结论 BE-008_REVIEW_R1_REQUIRED。
- 工作区：`E:\idle-fishing-backend`，分支 `dev/be-008`。
- 整改起点候选：`ccf6f2629997dd3ad16748cf7cc5ae7111336c95`（BE-008 测试基线 108/108）。
- 前置冻结点：`678dfd956e8682240fd9fa235aeb95436ea30cb5`（dev/be-007）。
- 本轮只修复三个应用边界问题；保留既有 DeepSeek/Codex 成果，不重新开发 BE-008；未合并 main，未动其他分支。

## 1. R1-01：重复 initialize / recoverSave 回退正常业务进度（P0）

### 1.1 实际问题

`GameApplication.initialize()` 仅共享“执行中”的 Promise；完成后再次调用会重新 `save.load()` 并 `adoptLoaded()`：

1. 健康 RUNNING/READY 实例重复 `initialize()` 会重新读取旧物理存档，覆盖已经发布、尚未到自动保存间隔的合法内存进度（时间游标、阶段工作量、RNG 消耗、金币/XP/鱼获、逻辑 revision、命令元数据），并重置单调时钟锚点、重复发布运行态通知。
2. `pendingInitial`（`beginEpoch` 成功但首提交未确认）存在时，重复 `initialize()` 会再次 `load()`；若仓库仍返回 `EMPTY`，会 `beginEpoch` 第二次，**授权第二个世代**并丢弃原首提交候选的恢复路径。
3. `DELETED` 后重复 `initialize()` 会重新读取；若仓库意外返回旧 `VALID` 槽，会把已删除世代“复活”为 RUNNING。
4. `recoverSave()` 无前置门禁：健康实例误调用会进入仓库恢复流程并采纳回读旧档（`RECOVERED_VALID`），覆盖正常进度。

### 1.2 最小反例（红测，真实生产引擎 + 具备准确 load/commit 语义的可控 SaveRepository）

`tests/backend/be-008/r1-remediation.test.ts`，整改前运行结果（`evidence-r1/red-before-fix.txt`）：

| 红测 | 整改前实际 | 期望 |
|---|---|---|
| R1-01A 健康重复 initialize | 触发 `load()` 并发布 2 条 INITIALIZING/RUNNING 更新 | 返回实时状态；0 次 load；0 条通知；无新世代 |
| R1-01B 已发布未落盘进度 | 被旧物理快照覆盖：phase 回退 CASTING、work/RNG/时间丢失、revision 回退 | phase/progress/金币/fishingMs/revision 全部保留，时钟锚点不重置 |
| R1-01C 健康 recoverSave | 仓库 recover 被调用并返回 RECOVERED_VALID | `FAILED/CONCURRENT_RECOVERY_STATE_CHANGED`，不调用仓库、不改状态、不发通知 |
| R1-01E 首提交不确定后重复 initialize | `load()` 再次返回 EMPTY → **第二个 beginEpoch** 并进入 RUNNING | `ERROR` 保持；不 reload；不新建世代；随后 `recoverSave(STANDARD)` 携带同世代首提交候选并成功 |
| R1-01F DELETED 后 initialize | 采纳旧 VALID 快照，世代复活 | 仍返回 DELETED；不读取旧槽 |

（R1-01D 合法冻结恢复、G 并发 initialize 共享任务在整改前即为绿测，作为回归保护保留。）

### 1.3 修复

`packages/game-application/src/application.ts`：

- `initializeTask()` 最前置门禁（在任何 `INITIALIZING` 覆盖与 `load` 之前）：
  1. `state !== null && currentEpoch !== null`（健康已发布状态）→ 直接返回 `{state: runState, revision: state.stateRevision}`，不 load、不 adopt、不重置锚点、不发布；
  2. `pendingInitial !== null` → 返回当前 `ERROR` 状态，**不清除**首提交候选、不授权新世代、不重新读取；
  3. `DELETED + persistence DELETED` → 直接返回 `DELETED`，不读取旧槽。
- `recoverTask()` 前置门禁：
  - 仅 `persistence.status === 'FROZEN'` 时进入仓库恢复（含首提交不确定）；否则返回 `{outcome:'FAILED', reason:'CONCURRENT_RECOVERY_STATE_CHANGED'}`，不调用端口、不改状态、不发通知。
  - `CONFIRM_CORRUPT_MARKER` 还必须来自当前 `FROZEN.corruptMarkerPreview.confirmation` 的同一 token，否则 `CORRUPT_MARKER_NO_VALID_SAVE`（真实绑定比对仍由仓库锁内完成）。
- 语义区分：真正允许丢弃的只有“未确认私有候选”（`commitCandidate` 内部候选 / `pendingInitial`）；任何已通过 `publish` 的普通内存进度永不因重复 initialize 回退。

### 1.4 绿测

`R1-01A—F` 全部通过（见 `evidence-r1/green-after-fix.txt`），其中：
- E 用例验证 `recoverSave(STANDARD)` 收到 `initialCommitState`（同世代首提交候选），恢复后 `READY/RUNNING` 且 `begunEpochs` 不变，随后命令正常提交；
- D 用例验证真实冻结（`SAVE_IO`）仍可经仓库恢复；
- G 用例验证并发 `initialize()` 仍共享同一 Promise 与单次 load。

## 2. R1-02：公开写入口隐藏 ID 探测（P1）

### 2.1 实际问题

`requireSelectable` / `UNLOCK_REGION` 对未披露隐藏内容返回与未知 ID 不同的公开结果：

- 隐藏未解锁地区：`LOCKED`（未知地区：`NOT_FOUND`，detail 含 ID）；
- 隐藏未发现位置：`LOCKED`；
- 未获得特殊竿：经 M02 返回 `NOT_OWNED`；
- `UNLOCK_REGION` 隐藏地区：`LOCKED`，且 detail 披露“hidden regions unlock only through discovery rewards”。

红测 `R1-02A`（真实 RELEASE 隐藏地区/隐藏位置夹具）逐项 deepEqual 失败（`evidence-r1/red-before-fix.txt`）。

### 2.2 修复（仅公开披露过滤，不改 M02）

`packages/game-core/src/engine/commands.ts`：

- 新增 `contentNotAvailable()`：统一 `NOT_FOUND` + 固定 detail `referenced content is not available`。
- `requireSelectable`：未知地区/位置/竿/线/饵、隐藏未解锁地区、隐藏未发现位置、**未获得特殊竿** 全部使用同一结果；普通未拥有装备仍由 M02 返回 `NOT_OWNED`，普通未解锁地区仍 `LOCKED`，已拥有特殊竿/已发现隐藏地区按正式准入继续。
- `UNLOCK_REGION`：未知地区与隐藏地区统一 `NOT_FOUND`；隐藏地区仍只能由发现奖励解锁（该命令永不执行解锁）。
- 公开结果无存在性差异：同类型命令对“未知 ID”和“真实但未披露 ID”返回完全相同的 `Result`（code/detail/field/retryable）。

内部 M02、随机、时间、存档语义均未改动。

### 2.3 绿测

- `R1-02A`：隐藏地区（CHANGE_SELECTION/CHANGE_REGION/UNLOCK_REGION）、隐藏位置、未获得特殊竿，与未知 ID 的完整公开结果 deepEqual；
- `R1-02B`：失败探测不取消尝试、不扣饵、不改 RNG，原等待继续；
- `R1-02C`：发现隐藏地区后换区、获得特殊竿后装备均正常工作；普通未拥有装备仍 `NOT_OWNED`；
- 既有 `TA-12`（策略隐藏鱼引用）与 `Q-T02`（查询不泄漏）继续通过。

## 3. R1-03：adOptions 与实际广告能力/资格一致（P1）

### 3.1 实际问题

- `ReadApi.adOptions()` 仅按配置/业务资格计算 `available`，与注入的 `AdCoordinator` 能力、`runState/persistence` 可执行性无关：无协调器或非 RUNNING/READY 时仍显示 SPEED/EXTENSION 可用；
- `BEGIN_AD` 与预览各自计算资格；
- `BAIT` 预览只看 `ads.baitSupply` 是否存在，未校验“已解锁且正常可取得”。

红测 `R1-03A/B/D/F` 失败（`evidence-r1/red-before-fix.txt`）。

### 3.2 修复

- `ports.ts`：`AdCoordinator` 增加**可选同步只读** `isAvailable(target)`（禁止 SDK/时钟/网络/RNG/存档/配额副作用；IF-010 提供真实实现）。缺失或抛错按“能力未知 = 不可用”。
- 新增 `packages/game-application/src/ad-policy.ts`：
  - `baitAdQualification`：必须为带 `adSupplyTier` 的 `CONSUMABLE`、存在 `ads.baitSupply`、`useCondition` 已满足（已解锁）、且存在作用域内启用且条件满足的饵销售 offer（可正常取得）；否则 `AD_UNAVAILABLE`（未知饵 `NOT_FOUND`）。
  - `baitAdCapacity`：`limit - stock - reservation` 的 BigInt 空间与奖励预览 `min(供给量, 空间)`。
- `views.ts`：`ReadAccess` 增加可选 `adCapability(target)`；`adOptions` 统一定序：
  1. 非 `RUNNING/READY` → `available=false, reason=NOT_RUNNING`；
  2. 平台能力不可用 → `AD_UNAVAILABLE`；
  3. 已有活动请求 → `AD_IN_PROGRESS`；
  4. 业务资格（现有 SPEED/EXTENSION/RESET/GOLD 判定保留；BAIT 使用 qualification + 容量 + 配额）→ `AD_LIMIT/STOCK_LIMIT/AD_UNAVAILABLE`。
  预览保持只读：不占额度、不建请求、不发奖。
- `application.ts`：`beginAdOutcome` 与预览同源：先能力（`isAvailable`），再活动请求，再业务（GOLD 报告状态 / BAIT qualification + 容量），最后交给 `beginAd`；能力缺失/不可用一律 `AD_UNAVAILABLE`，不调用 `beginAd`。`createReadApi` 注入同一 `adCapability`。
- 未修改公共 `ReadApi`/`ApplicationApi` 契约；`AdCoordinator` 为应用内部端口。

### 3.3 绿测

- A：无协调器 → 全部目标不可用且 `BEGIN_AD` 返回 `AD_UNAVAILABLE`；
- B：显式不可用协调器 → 预览与命令一致 `AD_UNAVAILABLE`，`beginAd` 未被调用（targets=0）；
- C：可用测试能力 → 保留原业务资格断言（SPEED/EXTENSION 可用、RESET 无点数 `AD_UNAVAILABLE`、`BEGIN_AD` 只验证协议返回协调器 id）；
- D：BACKGROUND / OFFLINE_SETTLING / FROZEN → 不显示可执行广告（`NOT_RUNNING`）；
- E：业务缺口（无点数 RESET、SPEED 配额满）仍返回真实原因；
- F：未解锁饵、无启用销售 offer 的饵 → 预览 `AD_UNAVAILABLE` 且命令在 `beginAd` 前拒绝；合法饵只验证协议交接；
- G：库存满 `STOCK_LIMIT`、共享日配额满 `AD_LIMIT`、活动请求 `AD_IN_PROGRESS`；
- H：连续 100 次 `adOptions/adStatus` 后权威状态深度相等（无资产/配额/RNG/保存变化）。

## 4. 后续工作包交接（仅登记，未提前实现）

| 编号 | 承接 | 内容 |
|---|---|---|
| H01 | IF-009 | `SaveIdentity.generation` 必须由持久化世代标记提供权威身份；不得以应用实例内 `generationBig` 作为跨实例真实世代依据 |
| H02 | IF-009 | FROZEN/CORRUPT/UNSUPPORTED 下的合法受控删除；观察不完整不得签发挑战；null 身份/revision 不作通配符；真实删除标记、锁内重扫、代际验证与清理交由正式仓库 |
| H03 | IF-009 | 启动及恢复时严格检查 wall/highWater，不以前台回拨容差替代；完整 CLOCK/LIFE/SAVE 门禁留后续 |
| H04 | IF-010 | `BEGIN_AD` 必须重构为“候选 AdRequest 创建 + 确认提交 → 队列外启动 SDK”，不得先调用可能产生外部播放副作用的协调器再补写回执；`isAvailable` 由真实平台能力提供 |
| H05 | IF-010 | 活动广告期间普通资产命令阻断；COMPLETED 持久化与恢复发奖；超时、库存预留释放及配额幂等 |
| H06 | 后续 | BE8-ISS-02 的 TS2742 检查工程范围保持现状；不修改历史 BE-002 源码 |

以上同时写入 `PERSISTENCE_HANDOFF.md` §7/§10。

## 5. 设计裁决与既有口径

- 接受 BE8-ISS-04：`PersistenceView` 使用合法冻结 reason（`IO_UNAVAILABLE` 等），公开业务错误码正确映射。
- 接受 BE8-ISS-06：保持合法鱼缸升级链的配置约束。
- 接受 BE8-ISS-08：首次锁定 `offline.target` 属于真实业务状态变化，可增加逻辑 revision；单纯 runState/persistence 通知不增加 revision。
- 撤销 BE8-ISS-11 原“完成后重复 initialize 一律重新 load”的口径（按 R1-01 修正）。
- R1 新增口径：
  1. 健康实例 `recoverSave` 拒绝原因使用现有 `SaveFailure` 值 `CONCURRENT_RECOVERY_STATE_CHANGED`（不扩展联合类型）；`CONFIRM_CORRUPT_MARKER` 无当前预览凭证时 `CORRUPT_MARKER_NO_VALID_SAVE`。
  2. 公开写入口的“未披露”包括：隐藏未解锁地区、隐藏未发现位置、未获得特殊竿；普通未拥有装备/未解锁地区保持正式 `NOT_OWNED/LOCKED`。
  3. 广告 `available` = 可执行（RUNNING/READY）+ 平台能力（协调器投影）+ 无活动请求 + 业务资格；未知能力不冒充可用。
  4. BAIT “正常可取得” = 作用域内启用且条件满足的销售 offer；纯奖励/无渠道饵不获得广告资格。

## 6. 回归

完整回归结果见 `TEST_REPORT.md` 与 `evidence-r1/full-regression.txt`（本轮）：BE-001 199/199、BE-002 155/155、BE-003 40/40、BE-004 64/64、BE-005 25/25、BE-006 45/45、BE-007 60/60、BE-008 125/125（原 108 + R1 17）、BE-000 82/82、双包 6/6；`verify`/`typecheck`/`build:cocos`/`typecheck:cocos` 全绿。

## 7. 交付边界

- 真实三槽、物理扫描/恢复、跨实例锁、离线补算与报告、真实广告 SDK/回调、目标端与 24h 性能门禁保持原状（IF-009/010 及后续）。
- `ISS-006 = DEFERRED_NON_BLOCKING`；`ISS-007/008/009 = OPEN`；`SAVE-T06`、真实存档、真实广告、目标端、24h 性能及发行门禁未关闭。
- `engineVersion=engine.v0.3`，`schemaVersion=1`。
- 未启动 BE-009/BE-010/FE-002。
