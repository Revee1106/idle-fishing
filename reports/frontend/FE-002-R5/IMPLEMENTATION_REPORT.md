# FE-002-R5 实现报告

## 1. 基线与范围

- 整改起点：`93f2ed5eec4a48a8593a17d032a9c8c7b0b17a32`
- 代码/测试提交：`86647d2b26385b28d157f30f60788d7264270f08`
- BE-008 冻结基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`（`146` 同步文件 / `73` `.mjs` 模块 / `combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`）

仅修改与新增：

1. `apps/game-client/assets/scripts/app/FormalAppController.ts`
2. `tests/frontend/fe-002-r5/`（`.gitignore`、`run-fe002-r5-tests.mjs`、`fe002-r5-tests.mjs`）

## 2. 根因分析与最小修复

### 根因（`FE002-R4-F01`）

R4 在 `retainAndPruneRetryRecord` 将同一逻辑命令在 `SAVE_UNCERTAIN` 下重复生成的句柄 `H2..HN` 与信封 `E2..EN` 重新映射至权威未决记录 `canonicalPendingReuse`。但 `dispatchCommandWithEnvelope` 仍以 `target !== record.handle` 判断是否跳过信封规范 JSON 校验：由于 `H2..HN !== H1`（权威记录的 `.handle` 为首轮 `H1`），等价句柄 `H2..HN` 被拿去与信封规范 JSON（`canonicalSnapshotJson`）比较，必然不相等并返回 `INVALID_ARGUMENT / RETRY_ENVELOPE_MODIFIED`。

### 最小修复（`FormalAppController.ts`）

1. **强类型区分 `WeakMap` 登记类别与对象身份**：
   - 新增 `RetryContextKind = 'HANDLE' | 'ENVELOPE'` 与 `RetryContextBinding = { readonly record: InternalRetryRecord; readonly kind: RetryContextKind }`。
   - `InternalRetryRecord` 增加不可变字段 `readonly canonicalHandleJson: string`（记录权威 `CommandRetryHandle` 规范 JSON）。
   - `retryContexts` 从 `WeakMap<object, InternalRetryRecord>` 调整为 `WeakMap<object, RetryContextBinding>`。
2. **登记与等价合并保持一致**：
   - `dispatchCommand` 签发句柄/信封时分别写入 `{ record: retryRecord, kind: 'HANDLE' }` 与 `{ record: retryRecord, kind: 'ENVELOPE' }`。
   - `retainAndPruneRetryRecord` 在 `canonicalPendingReuse !== null` 时将新临时句柄 `record.handle` 绑定为 `{ record: canonicalPendingReuse, kind: 'HANDLE' }`、将新信封 `record.envelopeSnapshot` 绑定为 `{ record: canonicalPendingReuse, kind: 'ENVELOPE' }`。不新增任何无界强引用集合，中间句柄与信封继续由 `WeakMap` 弱键管理。
3. **基于绑定类别的规范完整性校验（`dispatchCommandWithEnvelope`）**：
   - 先通过 `this.retryContexts.get(target)` 验证对象身份、当前控制器/应用绑定及撤销状态；未登记对象/外部克隆立即以 `INVALID_ARGUMENT / UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`（0 dispatch）拒绝；已撤销记录以 `STALE_COMMAND / RETRY_CONTEXT_REVOKED`（0 dispatch）拒绝。
   - 根据 `binding.kind` 选择比对基准：`kind === 'HANDLE'` 比对 `record.canonicalHandleJson`；`kind === 'ENVELOPE'` 比对 `record.canonicalSnapshotJson`。杜绝类型混用，且确保 `H1..HN` 与 `E1..EN` 均通过校验并路由至同一权威未决上下文。
   - 保持 R4 同序号不同规范信封撤销策略、历史成功回执不清除未决记录、跨代 `revokeAllRetryContexts()`、`retryPendingCommand()` 与 `1200/3000` 普通命令有界性。
