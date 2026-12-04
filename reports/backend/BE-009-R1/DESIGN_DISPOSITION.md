# BE-009-R1 设计裁决落实说明（DESIGN_DISPOSITION）

- 任务：BE-009-R1（授权执行者 DeepSeek）
- 决议编号：BE-009-D01
- 正式设计记录：[docs/interfaces/22-BE-009补充设计决议.md](../../../docs/interfaces/22-BE-009补充设计决议.md)
- 整改起点：`1194fdf5d7de8e703be3a1445a4979248619529c`
- 原冻结业务基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`

## 1. 裁决落实矩阵

| 原问题 | 裁决 | 落实位置 | 专项证据 |
|---|---|---|---|
| C01 · 离线报告消费契约 | 保留 `onShow(): Promise<Result<void>>`；`initialize().reportIds` 不变；权威来源为已确认持久化的 `ReadApi.reports()`；报告事务完成后经既有 `ApplicationUpdate` 订阅通知前端重新查询 | 无需改签名；确认既有行为并新增回归 | `c01-offline-report-contract.test.ts`（C01-T01～T04） |
| C02 · 恢复时钟错误 | 恢复专用 `RecoveryFailureReason = SaveFailure \| 'CLOCK_ERROR'`；恢复流程在写前严格拒绝回拨/非法墙钟；`CLOCK_ERROR` 不覆盖原持久化诊断；保留确认上下文与待存候选 | `packages/contracts/src/index.ts`、`docs/interfaces/contracts.ts`、`save-repository.ts`、`application.ts` | `recovery-clock.test.ts`（CLOCK-R01～R04） |
| C03 · 重要事件档案 | `CatchArchive.importantEventIds?: Id[]`；事务内精确关联；缺失=UNKNOWN 保守保留，空数组=确认无关联可裁剪，非空=永久保留；公开投影不泄漏 | `settle.ts`、`rewards.ts`、`settlement-assets.ts`、`save-schema.ts`、`save-retention.ts`、`contracts` | `important-archive.test.ts`（ARCHIVE-T01～T12）、`retention.test.ts`（SAVE-T08） |
| C04 · 极端损坏边界 | 严格冻结，登记 `ACCEPTED_BOUNDARY`；不签发删除授权、不伪造世代、不重建；正常可核实证据的受控删除保留 | 既有安全边界 + 诊断保留；新增负向实测 | `corruption-boundary.test.ts`（C04-T01～T04） |

## 2. 契约影响

仅新增/调整以下正式契约内容：

1. `CatchArchive.importantEventIds?: Id[]`（内部持久化字段，公开投影不变）。
2. `RecoveryFailureReason = SaveFailure | 'CLOCK_ERROR'`，并用于 `RecoveryResult.FAILED.reason`。
3. `ApplicationApi.onShow()`、`initialize()`、`ReadApi.reports()` 均未改变。

以下类型保持不变：`LoadResult`、`PersistenceView`、`CommitResult`、`SaveFailure`、`PublicCatchArchive`。`schemaVersion` 保持 `1`，`engineVersion` 未变。

## 3. 与历史文档的关系

- 15～20 号接口文档及 `docs/interfaces/contracts.ts` 的其余内容继续有效。
- 原开发任务 F4 及后端交接中“`onShow` 返回 `reportIds`”的表述由 BE-009-D01 §2.2 作废。
- 原 BE-009 报告与证据按历史记录保留，不覆盖；其 C01～C04 状态由本目录报告更新。

## 4. 未扩大范围声明

- 未修改正式数值、内容配置或其他模型规则。
- 未修改前端、审核工作区或其他 AI 负责的文件。
- 未启动 BE-010，未合并 main。
- `schemaVersion` 未提升，未新增迁移链。
