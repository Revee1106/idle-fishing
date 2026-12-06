# BE-009-R1 实现报告

- 任务：BE-009-R1（授权执行者 DeepSeek）
- 整改分支：`dev/be-009`
- 整改起点：`1194fdf5d7de8e703be3a1445a4979248619529c`
- 原冻结业务基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- 正式裁决：[BE-009-D01](../../../docs/interfaces/22-BE-009补充设计决议.md)

## 1. 范围与结论

本轮仅落实 C01～C04 裁决，未重新开发 BE-009，未扩大业务范围，未启动 BE-010，未合并 main。实现完成后：

- C01：保持 `onShow(): Promise<Result<void>>` 与 `initialize().reportIds`，补齐报告确认/发布/重复 SHOW/崩溃恢复回归。
- C02：新增恢复专用 `RecoveryFailureReason`，恢复流程返回结构化 `CLOCK_ERROR`，保留原持久化诊断与确认上下文。
- C03：新增内部 `CatchArchive.importantEventIds`，结算事务内精确记录重要事件，裁剪改为“UNKNOWN 保守保留 / 空数组可裁剪 / 非空永久保留”。
- C04：登记 `ACCEPTED_BOUNDARY`，补充“全部权威证据损坏”的真实文件负向实测，保留可核实证据的受控删除能力。

## 2. 修改文件清单

### 正式契约与设计

| 文件 | 变更 |
|---|---|
| `docs/interfaces/22-BE-009补充设计决议.md` | 新增 BE-009-D01 正式裁决记录（C01～C04、兼容语义、受影响接口、验收口径） |
| `docs/interfaces/contracts.ts` | `CatchArchive.importantEventIds?`；`RecoveryFailureReason`；`RecoveryResult.FAILED.reason` |
| `packages/contracts/src/index.ts` | 与设计副本一致的机械同步（新增注释说明内部字段与恢复专用原因） |

### 引擎（game-core）

| 文件 | 变更 |
|---|---|
| `packages/game-core/src/engine/settle.ts` | 结算事务内维护 `importantEvents` 集合；`runCascade` 之后、`trimSettlements` 之前写入 `archive.importantEventIds = [...set].sort()`（成功捕获必然写入，含空数组） |
| `packages/game-core/src/engine/rewards.ts` | `RewardContext.importantEvents?`；一次性事件新鲜 `claim` 命中记录事件 ID；发现真实解锁、特殊竿真实授予且来源为事件时记录事件 ID；重复转换不记录 |
| `packages/game-core/src/engine/settlement-assets.ts` | 校验 `importantEventIds` 为非空字符串、无重复；不要求当前配置可解析，避免历史内容删除导致存档失效 |

### 应用与持久化（game-application）

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/save-repository.ts` | 恢复在锁内扫描后、任何写入前执行 `recoveryClockValid`；无效墙钟或低于可信 `highWater` 返回 `{outcome:'FAILED', reason:'CLOCK_ERROR'}`，不进入恢复写入 |
| `packages/game-application/src/application.ts` | 恢复失败 `CLOCK_ERROR` 时保留原冻结诊断/确认上下文并设置时钟冻结；恢复成功但后续采样时钟异常时如实返回 `CLOCK_ERROR` 且保持真实 `READY` 提交状态；无法证明身份且无新预览的 `CONCURRENT_RECOVERY_STATE_CHANGED` 不再降级既有冻结/损坏诊断；`trimSaveHistory` 调用同步 |
| `packages/game-application/src/save-schema.ts` | 捕获档案 schema 增加 `importantEventIds: optional(ids)` |
| `packages/game-application/src/save-retention.ts` | 删除旧的“配置存在 EXTRA 事件即保留所有档案”逻辑；改为基于 `importantEventIds` 的 UNKNOWN/空/非空语义 |

### 测试

| 文件 | 变更 |
|---|---|
| `tests/backend/be-009/c01-offline-report-contract.test.ts` | 新增 C01-T01～T04 |
| `tests/backend/be-009/recovery-clock.test.ts` | 新增 CLOCK-R01、R01b、R01c、R01d、R02、R03、R04 |
| `tests/backend/be-009/important-archive.test.ts` | 新增 ARCHIVE-T01～T12 |
| `tests/backend/be-009/corruption-boundary.test.ts` | 新增 C04-T01～T04 |
| `tests/backend/be-009/retention.test.ts` | SAVE-T08 更新为正式 UNKNOWN/空/非空语义，保留原覆盖范围并增加重要关联与未知关联用例 |

## 3. 关键行为说明

### 3.1 离线报告（C01）

- 无公共签名或报告数据源变化。
- `restoreForeground` 在报告候选提交成功后才发布 `STATE_CHANGED / RUN_STATE_CHANGED / PERSISTENCE_CHANGED`；`ObservableRepository` 回归证明 `commit:report` 早于 `publish:running`。
- 重复 `onShow` 在 `RUNNING/READY` 下只重建锚点；已持久化报告可跨实例查询且不重复入账。

### 3.2 恢复时钟（C02）

- 仓库层时钟门禁顺序：`owner.isDestroyed()` → `scan()` → `owner.isDestroyed()` → `recoveryClockValid` → `recoverScan`。时钟失败发生在任何写前标记/槽位写入/检查点之前。
- 应用层对 `CLOCK_ERROR` 不更新 `persistenceValue`，保留 `reason`、`confirmedFloor`、`backupRevision`、`corruptMarkerPreview`（含 token）与 `pendingInitial`。
- 恢复成功后 `restoreForeground` 的时钟失败仍返回 `CLOCK_ERROR`，但 `adoptLoaded` 已确认的 `READY` 状态与磁盘真实提交不回滚；业务写入由 `runState=ERROR` 门禁阻塞。
- 时间校正后同一实例、同一确认凭证可完成合法恢复；凭证消费后重放仍被拒绝。

### 3.3 重要事件档案（C03）

- 一次性事件判定基于本次事务新建 `['event', claimKey]`，不是“配置里存在该事件”。
- 发现/特殊竿的关联基于真实 `unlockDiscovery` / `grantEquipment(isSpecial)` 返回值；重复或未生效不记录。
- `importantEventIds` 与捕获、奖励、统计、归属同一候选提交；在 `recentSettlements` 裁剪前完成。
- 裁剪只删除“`importantEventIds === []` 且无持有、报告、纪录历史、统计首次、流水、回执引用、无捕获标志”的档案。
- `undefined`（旧档）永久保守保留；未回填、未清档、未提升 `schemaVersion`。
- 公开投影 `PublicCatchArchive` 不含该字段。
- 未修改 RNG、奖励计算、一次性键或结算顺序。

### 3.4 极端损坏（C04）

- 全部权威证据（世代、历史、事务标记、三槽）损坏时：
  - `load()` 报 `CORRUPT`；
  - `recover()` 拒绝且零写入；
  - `observe()` 无身份、`clear()` 无有效绑定、`beginEpoch()` 拒绝；
  - 应用层反复 `initialize`、`startNewGame`、`recoverSave`、`requestDelete`、`confirmDelete` 均不重建、不授权、不改写文件；
  - 旧确认凭证在证据全毁后不能授权。
- 仅世代损坏但历史可核实时，受控删除仍工作并可从新世代 rev 1 重建。

## 4. 未修改项与边界

- 未修改正式数值、内容配置及其他模型规则。
- 未修改 `ApplicationApi` / `ReadApi` 的既有签名。
- 未提升 `schemaVersion` 或 `engineVersion`，未新增迁移链。
- 未修改前端及审核工作区。
- 真微信文件、浏览器真实多标签页、真机性能、广告 SDK 等门禁保持原状态。
- Node 锁覆盖范围仅为同一进程内的存储域串行；不作为跨进程或多标签页互斥验收。

## 5. 代码 SHA

- 整改起点：`1194fdf5d7de8e703be3a1445a4979248619529c`
- 本轮提交：见 [PROGRESS.md](PROGRESS.md) 与最终交付说明（`git rev-parse HEAD` 与远端 `dev/be-009` 对照）。
