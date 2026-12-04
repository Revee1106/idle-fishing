# BE-009-R2 设计裁决落实说明（DESIGN_DISPOSITION）

- 任务：BE-009-R2（集中整改完整独立审核问题）
- 整改起点：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 正式补充设计：[docs/interfaces/23-BE-009-R2补充设计决议.md](../../../docs/interfaces/23-BE-009-R2补充设计决议.md)
- 原审核结论：`BE-009_FULL_REVIEW_REWORK_REQUIRED`（P0 0 / P1 2 / P2 4 / P3 3；D02 与一项设计待裁决）

## 1. 裁决与落实

| 审核项 | 裁决/要求 | 落实 | 证据 |
|---|---|---|---|
| BE009-FR-001（P1） | 锁内、首次写入前复核删除授权有效期 | 应用签发墙钟 + 正式仓库 `clearAuthorized` 锁内检查 | DELETE-AUTH-T01～08；R-A05 |
| BE009-FR-002（P1） | 永久档案相邻事务不变量 | `checkArchiveTransition` + 共用 `archiveProtected` | ARCHIVE-INV-01～06；R-A10 五种 |
| BE-009-D02（Q01） | 新增 `acquiredSpecialRodIds`，覆盖真实来源 | 契约/引擎/存档/裁剪/投影 | D02-T01～09 |
| BE-009-D03（Q02） | 已确认首提交跨刷新受控恢复例外 | `trustedFirstCandidate` + rev2 检查点 | D03-T01～07；R-A03 |
| BE009-FR-003（P2） | 漂移后使用同扫描权威诊断 | 仓库内部恢复诊断 → `PersistenceView` | DIAG-T01/T02；R-A06 |
| BE009-FR-004（P2） | 先选可信恢复路径再时钟门禁 | 按分类结果决定时钟检查 | DIAG-T03；R-A07 |
| BE009-FR-005（P2） | 区分无预览与失效凭证 | 有本地预览但 token 失效 → CONCURRENT | DIAG-T04/T05；R-A06 跨实例 |
| BE009-FR-006（P2） | 留存流水余额连续 | 相邻余额与末笔余额校验；同毫秒稳定顺序 | LEDGER-T01/T02；R-A11 |
| BE009-FR-007（P3） | ARCHIVE-T08 真实文件与 UNKNOWN 独立验证 | 真实 Node 文件三态 + 隔离断言 | ARCHIVE-T08 |
| BE009-FR-008（P3） | C01 证据口径 | 原用例改为仓库读取 + 真实子进程测试 | C01-T02/T02b |
| BE009-FR-009（P3） | 干净检出构建顺序 | 根脚本自举构建；独立干净工作区验证 | CLEAN_BUILD_REPORT |

## 2. 正式契约影响

仅按 D02 最小新增：

- `CatchArchive.acquiredSpecialRodIds?: Id[]`。

`importantEventIds` 语义扩展为与 D02 并列的三态。`ApplicationApi`、`ReadApi`、`SaveRepository`、`RecoveryResult`、`LoadResult`、`PersistenceView`、`CommitResult`、`SaveFailure` 均未改变。两份正式契约逐字节一致。`schemaVersion` 保持 1，`engineVersion` 未提升，无新迁移链。

## 3. 原 D01 与 R1 历史

- D01 的 C01～C04 结论继续有效。
- R1 报告与证据不覆盖；本轮报告补充其媒介与口径修正（FR-007/FR-008）。
- Q01 由 D02 关闭；Q02 由 D03 关闭。
- C04 `ACCEPTED_BOUNDARY` 保持。

## 4. 未扩大范围

未修改正式数值、内容配置或其他模型规则；未修改前端/审核工作区；未启动 BE-010；未合并 main。
