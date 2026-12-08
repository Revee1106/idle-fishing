# BE-008 R2 最终定点整改报告

- 任务状态：AUTHORIZED；审核结论 BE-008_REVIEW_R2_REQUIRED。
- 工作区：`E:\idle-fishing-backend`，分支 `dev/be-008`。
- 整改起点候选：`120dc6777364535e2e134a2310c112722815d160`（R1 收口，BE-008 基线 125/125）。
- 前置冻结点：`678dfd956e8682240fd9fa235aeb95436ea30cb5`。
- 保留 R1 全部实现、提交、测试与原始证据；未扩大到 IF-009/010，未启动 FE-002。

## 1. R2-01：完整广告资格共用（P1，冻结前必修）

### 1.1 实际问题

R1 的共享 `ad-policy` 只覆盖 BAIT 的解锁/取得与库存容量；`beginAdOutcome` 进入 `beginAd` 前未完整检查：

- SPEED：倍率与每日配额；
- EXTENSION：剩余扩展空间与每日配额；
- RESET：已分配点与每日配额；
- BAIT：每日共享配额；
- GOLD：锁定奖励是否大于 0。

同一状态下 `ReadApi.adOptions` 已计算上述资格，因此存在“查询不可用、命令却成功交接”的不一致。

### 1.2 真实红测（真实 RELEASE 配置 + 生产引擎 + FakeAdCoordinator.isAvailable=true）

`tests/backend/be-008/r2-remediation.test.ts`，整改前（`evidence-r2/red-before-fix.txt`）：

| 红测 | 构造 | 整改前实际 | 期望 |
|---|---|---|---|
| R2-01A | 初始已分配点 0 | `BEGIN_AD RESET` 成功交接（ok:true） | `AD_UNAVAILABLE`，`beginAd` 0 次 |
| R2-01B | SPEED 当日配额已满（6/6） | `BEGIN_AD SPEED` 成功交接 | `AD_LIMIT` |
| R2-01C | EXTENSION 无剩余空间（8h 永久 + 16h 临时 = 24h） | `BEGIN_AD EXTENSION` 成功交接 | `AD_UNAVAILABLE` |
| R2-01D | 高级饵共享日配额已满（1/1） | `BEGIN_AD BAIT` 成功交接 | `AD_LIMIT` |
| R2-01E | 合法报告但 `adRewardGold="0"` | `BEGIN_AD GOLD` 成功交接 | `AD_UNAVAILABLE` |
| R2-01H | 上述拒绝后的回执协议 | 成功回执而非拒绝回执 | 拒绝回执、seq 消费、幂等重放、revision 不变 |

状态通过合法 `LoadResult.VALID`（`validStateLoad`，真实 `initializeState` 快照）注入；未构造非法正式配置冒充正常业务。

### 1.3 修复

`packages/game-application/src/ad-policy.ts` 新增统一、同步、纯读取的业务资格计算：

```text
adBusinessQualification(state, config, target) -> { available, reason?, rewardPreview? }
  SPEED      : speedMultiplier>1；当日配额未满
  EXTENSION  : maxMs - 永久额度 - 已存临时额度 > 0；当日配额；预览 min(extensionMs, room)
  RESET      : allocated 合计>0；当日配额
  GOLD       : 报告存在；未领取；未过期；adRewardGold>0；预览使用报告锁值
  BAIT       : R1 高级消耗饵/解锁/正常取得渠道；预留后库存空间；共享配额；预览 min(供给, 空间)
```

- `ReadApi.adOptions()` 与 `ApplicationApi.BEGIN_AD` 均调用该函数；不再存在第二套资格规则。
- `views.ts`：`adOptions` 仅保留 R1 已裁决的“运行态 → 平台能力 → 活动请求 → 业务资格”门禁顺序；GOLD 仅展示通过业务资格（存在/未领/未过期/正奖励）的报告（已关闭报告继续不展示）；BAIT 保留合法数量预览。
- `application.ts`：`beginAdOutcome` 在能力与活动请求门禁之后调用同一函数；`available=false` 时直接以 `reason` 返回正式业务拒绝，不调用 `beginAd`。
- 统一了 `offlineAllowanceMs` 与 `adQuotaUsed` 两个纯读取辅助（未改公共契约、未改正式配置/校验器）。
- 事务边界：不创建 AdRequest、不写配额/预留、不发奖、不推进 SDK；业务拒绝仍保存拒绝回执并消费合法新 seq；平台能力/活动请求门禁保持 R1 口径。

### 1.4 查询与命令对照矩阵（绿测）

| 目标 | 业务状态 | 查询 | 命令 | `beginAd` 调用 |
|---|---|---|---|---|
| SPEED | 倍率 ≤1 / 配额满 | `available=false`，`AD_LIMIT`/`AD_UNAVAILABLE` | 同 code | 0 |
| EXTENSION | 无剩余空间 / 配额满 | `available=false`，`AD_UNAVAILABLE`/`AD_LIMIT` | 同 code | 0 |
| RESET | 无已分配点 / 配额满 | `available=false`，`AD_UNAVAILABLE`/`AD_LIMIT` | 同 code | 0 |
| BAIT | 未解锁/无渠道/库存不足/配额满 | `AD_UNAVAILABLE`/`STOCK_LIMIT`/`AD_LIMIT`（保留预览） | 同 code | 0 |
| GOLD | 不存在/已领取/过期/零奖励 | 不展示（关闭类）或对应原因 | `NOT_FOUND`/`ALREADY_CLAIMED`/`AD_EXPIRED`/`AD_UNAVAILABLE` | 0 |
| 平台能力不足 | 协调器 `isAvailable=false` | `AD_UNAVAILABLE` | 同 code | 0 |
| 活动请求 | CREATED/SHOWING 存在 | `AD_IN_PROGRESS` | 同 code | 0 |
| 五类合法目标 | 业务资格满足 | `available=true` | 协议交接，返回协调器 `adRequestId`，业务 revision 不变 | 1/次 |

每个拒绝场景核验：查询与命令原因一致、`beginAd` 次数不增、无伪造请求（`adStatus()` 为空）、无额度/奖励写入、拒绝回执幂等重放、seq 消费且 revision 不变。五类合法目标各自获得独立 `adRequestId`。连续 100 次查询零副作用由 R1-03H 与本轮同源函数共同保证。

## 2. R2-02：无活动状态的 FROZEN 初始化门禁（P1，冻结前必修）

### 2.1 实际问题

`initializeTask` 已有“活跃已发布状态 / pendingInitial / DELETED”门禁，但 `state=null && pendingInitial=null && persistence=FROZEN && runState=ERROR`（首次 load 返回 FROZEN/CORRUPT/UNSUPPORTED 或 IO 失败）不受保护。重复 `initialize()` 会重新 `load()`，若仓库返回 VALID/EMPTY 就会覆盖冻结诊断或创建新世代。

### 2.2 真实红测（可控仓库端口故障注入）

| 红测 | 构造 | 整改前实际 | 期望 |
|---|---|---|---|
| R2-02A/B | 首次 load 返回合法 FROZEN（reason/confirmedFloor/backup/corruptMarkerPreview）；随后 load=VALID | 采纳旧 VALID → RUNNING（世代复活） | 保持 ERROR/FROZEN，不 reload |
| 同上 | 随后 load=EMPTY | 新建世代 | 不授权新世代 |
| R2-02C | CORRUPT / UNSUPPORTED / 首次 load 抛 IO | 重复 initialize 后复活或新建 | 全部保持冻结 |
| R2-02D | 冻结诊断保真 | 被 VALID 覆盖 | `confirmedFloor/backupRevision/corruptMarkerPreview` 深度相等 |
| R2-02E | 合法 recoverSave | —（保留） | STANDARD 与 CONFIRM_CORRUPT_MARKER 正常；错 token 不进入仓库 |

红测证据：`evidence-r2/red-before-fix.txt`（实际 `RUNNING` vs 期望 `ERROR`）。

### 2.3 修复

`packages/game-application/src/application.ts` 在 initialize 既有门禁之后增加：

```text
if (persistence.status === 'FROZEN') return { state: runState, revision: '0', reportIds: [] }
```

- 不重新 load、不 adopt、不 `beginEpoch`、不清 `pendingInitial`、不改冻结原因/下限/备份/预览、不重置锚点、不虚增 revision、不发布重复通知；
- 恢复只能经 `recoverSave`（R1 门禁：仅 FROZEN 可进入；`CONFIRM_CORRUPT_MARKER` 需当前预览 token）；
- 健康 RUNNING/BACKGROUND/OFFLINE_SETTLING 与首提交不确定、DELETED 的既有 R1 行为全部保留；
- 首次正常 INITIALIZING（非冻结）流程未改变。

### 2.4 绿测

- A/B：冻结跨重复 initialize 保真，旧 VALID 不采纳，EMPTY 不建档；
- C：CORRUPT、UNSUPPORTED、首次 load IO 失败保持冻结（IO 场景第二次 initialize 不再调用 load）；
- D：诊断（含 corruptMarkerPreview）深度保持；错误 confirm token 在应用层被拒绝且不进入仓库；正确 token 原样透传 `CONFIRM_CORRUPT_MARKER`；
- E：`recoverSave(STANDARD)` 返回 `RECOVERED_VALID` 后恢复 `READY/RUNNING`，真实命令可正常提交；
- F/G：R1-01A—G 与 CMD-T22 等既有用例全部保留通过（BE-008 全套 137/137）。

## 3. 修改范围

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/ad-policy.ts` | 新增统一业务资格 `adBusinessQualification`；共享 `offlineAllowanceMs`/`adQuotaUsed`；保留 R1 BAIT 资格与容量 |
| `packages/game-application/src/views.ts` | `adOptions` 改用统一资格；删除本地重复 `quotaUsed`/延伸额度计算；GOLD/BAIT 展示规则按 R2 口径 |
| `packages/game-application/src/application.ts` | `initializeTask` 增加无状态 FROZEN 门禁；`beginAdOutcome` 改用统一资格 |
| `tests/backend/be-008/r2-remediation.test.ts` | 新增 12 项 R2 定点测试 |
| `tests/backend/be-008/fixtures.ts` | 测试端口补充 `loadThrows`、`validStateLoad`、`offlineReport` |
| `reports/backend/BE-008/` | 本报告、`evidence-r2/`、验收矩阵/交接/问题报告更新 |

未修改：公共契约、正式配置与校验器、M01—M08、BE-006/007 冻结行为、FIFO 队列、随机/数学/时间/环境原语、生产依赖与锁文件、`apps/game-client`。

## 4. 回归

完整结果见 `TEST_REPORT.md` 与 `evidence-r2/full-regression.txt`：BE-001 199/199、BE-002 155/155、BE-003 40/40、BE-004 64/64、BE-005 25/25、BE-006 45/45、BE-007 60/60、**BE-008 137/137**（原 125 + R2 12）、BE-000 82/82、双包 6/6；`verify`/`typecheck`/`build:cocos`/`typecheck:cocos` 全绿。

## 5. 后续门禁（原样保留）

H01—H06（PERSISTENCE_HANDOFF §11）不变：世代权威、冻结下受控删除、严格时钟门禁、AdRequest 先提交后 SDK、活动广告资产命令阻断与完成发奖、TS2742 检查范围。

保持：ISS-006 = DEFERRED_NON_BLOCKING；ISS-007/008/009 = OPEN；SAVE-T06、真实存档/广告、目标端、完整 24h 性能及发行门禁原状；`engineVersion=engine.v0.3`，`schemaVersion=1`。未启动 BE-009/BE-010/FE-002。
