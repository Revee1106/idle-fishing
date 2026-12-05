# FE-002-R4 实现报告

## 1. 概述与基线

- 整改起点：`0b473acadb455633d8596033b9b96818a530dd37`
- 代码与测试提交：`4d07b233c5c4682488b9ba719947f500fe31be6e`
- BE-008 冻结基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`（`146` 文件 / `73` `.mjs` 模块 / `combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`）

仅修改以下前端所属生产与测试文件：

1. `apps/game-client/assets/scripts/app/FormalAppController.ts`
2. `apps/game-client/scripts/build-cocos.mjs`
3. `tests/frontend/fe-002-r4/`（`.gitignore`、`run-fe002-r4-tests.mjs`、`fe002-r4-tests.mjs`）

## 2. R4-01：`NEW-03` 同序号未决命令记录有界化

### 根因回顾

在 `0b473ac` 中，`FormalAppController.retainAndPruneRetryRecord` 在处理 `pendingUncertain` 记录时仅根据 `readyNextSeq > existingSeq` 清理旧记录，未对同一 `seq` 上重复出现的 `SAVE_UNCERTAIN` 做等价合并/替换。当同一逻辑命令（或同 `seq` 不同命令）连续经历 `SAVE_UNCERTAIN -> recoverStandard()` 时，`activeRetryRecords` 中保留的强引用线性增长（20 轮由 `1` 增至 `20`）。

### 最小实现改动

位置：`apps/game-client/assets/scripts/app/FormalAppController.ts`

1. 新增精确身份判断辅助函数：
   - `sameRetryCommandScope(a, b)`：同时比较 `controller`、`app`、`session`（含双方及 session 未撤销）、`generation`、`epoch`、`storageDomain`、`envelopeSnapshot.seq`。
   - `sameLogicalRetryCommand(a, b)`：在 `sameRetryCommandScope` 成立的基础上，进一步严格比对规范化信封摘要 `canonicalSnapshotJson`。
2. 在 `retainAndPruneRetryRecord` 中对同 `seq` `pendingUncertain` 记录按身份精确分流：
   - **等价逻辑命令重复 `SAVE_UNCERTAIN`**：保留最早的单一权威 `existing` 记录及其原始不可变 `envelopeSnapshot` 与 `handle`；清理本次临时 `record`，并将其 `handle` / `envelopeSnapshot` 在 `WeakMap retryContexts` 中重新绑定至权威 `existing`（旧句柄、新句柄与 `retryPendingCommand()` 均指向同一权威上下文，`activeRetryRecords.size` 恒为 `1`，中间临时键可在切换后正常被 GC 回收）。
   - **同 `seq` 不同规范信封出现 `SAVE_UNCERTAIN`**：严禁合并；将较早的 `existing` 标记 `pendingUncertain = false`、`revoked = true` 并从 `activeRetryRecords` 删除，使最新进入不确定的 `record` 成为该 `seq` 唯一权威未决上下文。旧句柄/信封在重试时直接以 `STALE_COMMAND`（`RETRY_CONTEXT_REVOKED`，`0` 次 `app.dispatch`）拒绝，同时确保强引用数有界（`1`）。
   - 保留原有 `historical replay`、`BUSY`/`NOT_RUNNING` 不误清除、`supersededByNewerCommit` 权威释放及跨代 `revokeAllRetryContexts()`。
3. 在 `dispatchCommand` 中移除 `await app.dispatch(...)` 之前的预插入 `this.activeRetryRecords.add(retryRecord)`，统一由结算路径 `retainAndPruneRetryRecord` 入表，并在销毁或所有权丢失早退路径同步撤销临时 `retryRecord`。

## 3. R4-02：`NEW-06` 合法目标构建配置缺失使旧正式包失效

### 根因回顾

在 `0b473ac` 中，`apps/game-client/scripts/build-cocos.mjs:321-324` 在第 359 行 `fs.rmSync(outDir, { recursive: true, force: true })` 之前检查 `configPath` 是否存在并 `process.exit(2)`，导致合法目标缺少 `buildConfig_<target>.json` 时退出 2 却遗留旧产物并让独立隔离审计返回 exit 0。

### 最小实现改动

位置：`apps/game-client/scripts/build-cocos.mjs`

1. 保留第 47-52 行的目标白名单校验（拒绝未知/`../escape` 等非法目标）与第 311-320 行的输出目录越界校验（拒绝不安全路径），确保非法目标或不安全路径仍在任何破坏性文件操作前 `exit 2` 拒绝。
2. 将 `configPath` 存在性检查移除前置区，移入 `fs.rmSync(outDir, { recursive: true, force: true })` 之后、`try { ... } catch / finally { ... }` 统一异常块顶部，缺失时抛出 `buildExitError(..., 2)`。
3. 失败后由 `catch` 保证 `outDir` 清除且 `process.exitCode = 2`，`finally` 保证清理 `.build-staging/<target>`，其他兄弟构建目标保持完整不受影响，独立隔离审计 `audit-build-isolation.mjs` 返回非零失败（`exit 1`）。
