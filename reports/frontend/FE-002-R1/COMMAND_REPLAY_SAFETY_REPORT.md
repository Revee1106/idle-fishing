# FE-002-R1 跨世代命令重放安全报告（COMMAND_REPLAY_SAFETY_REPORT）

## 1. 原问题与实际根因

- **原问题**：在真实 BE-008 应用上先购买一次鱼饵（`seq="1", expectedRevision="0"`），保存该信封；随后两步删档并显式 `startNewGame()`，新档初始 `nextSeq="1", revision="0", gold="300"`。调用 `FormalAppController.dispatchCommandWithEnvelope(oldEnvelope)` 时，旧信封被直接转发给新世代 `app.dispatch` 并成交扣款，新档金币从 `300` 变为 `290`；此外，当同步监听器在 `publishOperationStarted` 时将状态翻为 `ERROR`，重试入口仍会转发 `app.dispatch`。
- **实际根因**：
  1. `dispatchCommandWithEnvelope` 直接信任外部传入的裸 `CommandEnvelope`，未绑定生成该信封的控制器实例、应用实例、存储域及 `SaveIdentity (generation, epoch)`。
  2. 未对原信封建立深度不可变快照与内容规范哈希校验。
  3. 删档（`confirmDelete`）、新建（`startNewGame`）、世代切换与控制器销毁（`destroy`）未使旧重试上下文失效。
  4. `dispatchCommandWithEnvelope` 缺少与 `dispatchCommand` 等效的 Phase 3（发布操作开始通知后、零中间同步通知前的实时 `ReadApi` 复核）。

## 2. 整改方案（`FormalAppController.ts`）

1. **不可伪造内部重试上下文与不透明句柄**：
   - 新增 `CommandRetryHandle` 与 `retryCommand(handle)`，`dispatchCommand` 仅在 Phase 3 通过、准备进入 `app.dispatch` 时创建深度冻结的 `envelopeSnapshot`、`retryHandle` 与 `InternalRetryRecord`（绑定 `controller`、`app`、`generation`、`epoch`、`storageDomain`、`canonicalSnapshotJson`、`revoked`），并注册到控制器私有的 `WeakMap<object, InternalRetryRecord>` 与 `activeRetryRecords`。
2. **严格来源与篡改拒绝**：
   - `dispatchCommandWithEnvelope(target)`（及 `retryCommand`）必须命中本控制器私有 `WeakMap`，校验 `record.controller === this && record.app === this.app && !record.revoked` 及规范 JSON 摘要一致；任何裸构造对象、`JSON.parse` 克隆、修改字段或跨控制器/跨应用信封在进入操作队列前直接拒绝（`INVALID_ARGUMENT` / `STALE_COMMAND`），`0` 次 `app.dispatch`。
3. **世代生命周期撤销与 Phase 3 门禁**：
   - `confirmDelete` 成功、`startNewGame` 成功、`destroy()` 以及 `publishProjectionFromSnapshot` 检测到 `DELETED` 或 `(generation, epoch)` 变更时，立即调用 `revokeAllRetryContexts()` 将所有旧记录标为 `revoked = true` 并清空集合。
   - `dispatchCommandWithEnvelope` 完整执行 Phase 1 + Phase 2 + Phase 3（`publishOperationStarted('COMMAND')` 后无中间通知立即重读 `ReadApi` 复核 `RUNNING`、`READY`、原 `(generation, epoch)` 与未撤销状态），失败时 `0` 次 `app.dispatch`。
   - Phase 4 核查提交前后世代未漂移才更新 `lastCommand`，防止迟到回执污染新世代 UI。
4. **同世代合法幂等重放保留**：
   - 不要求合法重试的 `seq` 必须等于当前 `nextSeq`，保证同世代已消费 `seq` 回执重放及 `SAVE_UNCERTAIN` 恢复后通过 `retryHandle` / 原冻结信封合法重试均保持原语义。

## 3. 红绿对比证据

- **红证据**（`evidence/red/red-controller-replay-probe.json`）：
  - `retired-session-envelope-red`：旧世代 `generation="1", epoch="dev.id.2"` 购买信封在新世代 `generation="2", epoch="dev.id.5"` 被接受，金币 `300 -> 290`（`reproduced300To290: true`）。
  - `retry-live-post-publish-state-red`：同步监听器使 `runState='ERROR'` 后仍调用 `app.dispatch`（`forwarded: 1`）。
- **绿证据**（`evidence/logs/06-fe002-r1-11.log`）：
  - `R1-02-01`：同世代已提交信封及 `retryHandle` 重放返回原回执，金币保持 `290`。
  - `R1-02-02`：同世代 `SAVE_UNCERTAIN` → `FROZEN`（拒绝）→ `recoverStandard()` → `retryHandle` 成功重试一次（`300 -> 290`），再次重放保持 `290`。
  - `R1-02-03 & R1-02-04`：删档并 `startNewGame()` 后，新档 `seq="1", rev="0", gold="300"` 且库存足够，旧信封与旧句柄均返回 `STALE_COMMAND`，明确断言：`app.dispatch` 调用增加 `0`、金币保持 `300`、鱼饵库存不变、业务 `revision="0"`、客户端 `nextSeq="1"`、提交计数不变、`lastCommand === null`。
  - `R1-02-05..10`：未知来源/裸信封/重包克隆拒绝（0 dispatch）、深冻结防篡改（抛 `TypeError`）、跨控制器/跨应用实例拒绝（0 dispatch）、同步监听状态/身份漂移拒绝（0 dispatch）、跨世代迟到回执隔离与 `destroy()` 失效全部 PASS。
