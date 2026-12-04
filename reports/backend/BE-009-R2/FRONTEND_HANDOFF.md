# BE-009-R2 前端接线说明

本文件补充 BE-009-R2。公共 `ApplicationApi` / `ReadApi` 签名未变化；[BE-009-R1 FRONTEND_HANDOFF](../BE-009-R1/FRONTEND_HANDOFF.md) 继续有效，本文件说明新增行为。

## 1. 公开接口

- `onShow(): Promise<Result<void>>`、`initialize().reportIds`、`ReadApi.reports()` 不变。
- `requestDelete()` / `confirmDelete(token)` 不变。
- `CatchArchive` 新增的 `acquiredSpecialRodIds` 与既有 `importantEventIds` 都是**内部持久化字段**，不进入 `PublicCatchArchive` 或任何 ReadApi 投影；前端不读取、不推断、不展示。
- `SaveRepository`、`RecoveryResult`、`PersistenceView` 的公开结构不变。

## 2. 删除凭证

- 删除授权现在会在存储域锁内、首次写入墓碑之前再次检查有效期。即使玩家在有效期内点击确认，只要实际获得锁/读取证据期间超过 `expiresAt`，确认会返回 `CONFIRM_REQUIRED`。
- 前端处理 `CONFIRM_REQUIRED`：提示“确认已过期，请重新发起删除”，重新调用 `requestDelete()` 获取新 token；不要复用旧 token。
- 删除挑战仍然一次性；任何失败后旧 token 不可重试。
- 墓碑写入已开始后跨过有效期属于正常完成，返回成功并进入 `DELETED`。

## 3. 恢复诊断与失败原因

- `read.persistence()` 的 `confirmedFloor` / `backupRevision` 现在来自与恢复失败同一次锁内权威扫描：损坏标记漂移后显示仍可核实的当前下限与备份；证据不可核实时显示空值，不保留过期读数。
- `recoverSave({mode:'CONFIRM_CORRUPT_MARKER'})`：
  - 没有可恢复预览 → `reason = CORRUPT_MARKER_NO_VALID_SAVE`；
  - 存在本地预览但提交的是失效、跨实例、伪造或已消费凭证 → `reason = CONCURRENT_RECOVERY_STATE_CHANGED`。
  两者都零写入；UI 应刷新 `read.persistence()` 取得最新预览或提示重新确认。
- `CLOCK_ERROR` 行为保持 R1：显示时钟异常并保留原冻结诊断与确认上下文；校正后可重试同一合法恢复。
- 如果存储恢复已真实完成、后续时钟采样才异常，`read.persistence()` 会保持 `READY`，运行态为 `ERROR`；不要展示“恢复失败/数据丢失”。

## 4. 首次提交跨刷新恢复

- 首次提交的槽与可信历史已写实、仅清标失败时，刷新后的 `recoverSave({mode:'STANDARD'})` 现在可以成功恢复，并以物理 revision 2 返回。
- 其余首次候选缺失/损坏/冲突/时钟异常仍返回 `INITIAL_COMMIT_STATE_UNAVAILABLE` 或对应 `CLOCK_ERROR`；UI 不需要新增分支，按既有恢复界面处理。

## 5. 构建入口

- 根命令 `npm run typecheck`、`npm run build:cocos`、`npm run typecheck:cocos`、`npm run verify` 现在会自行完成必要的工作区预构建，可在干净检出直接执行；不依赖旧 `dist`。
- Node 与 Cocos ESM 产物路径不变；既有前端构建入口兼容。
- 真微信文件、浏览器真实多标签页、真机性能、广告 SDK 等门禁保持原状态。
