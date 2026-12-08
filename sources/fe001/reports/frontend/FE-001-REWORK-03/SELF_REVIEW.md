# FE-001-REWORK-03 定向对抗自审报告（SELF_REVIEW）

> 本报告逐条回答任务书第 9 节提出的 8 个定向自审问题（Q1–Q8），对照最终生产源码 `FormalAppController.ts` 与 `FormalShellView.ts` 以及自动化回归结果完成逐项核查。

---

## Q1：是否还存在任何“同步通知之后、实际发送后端请求之前”未重新核对业务前提的操作入口？

**结论：不存在。所有 4 个业务写/恢复入口及 `initialize()` 均已在 Phase 3（`publishOperationStarted` 返回之后、`app.<method>()` 调用之前，且二者间无任何同步通知）强制复核实时前提。**

- **`dispatchCommand`**：在 `publishOperationStarted('COMMAND')` 返回后立即调用 `readLiveCoreSnapshot(undefined, 1)`，核对 `destroyed`、`isOperationOwner(opToken)`、`meta.runState === 'RUNNING'`、`persistence.status === 'READY'`、`sameReadyIdentity(preIdentity, postIdentity)`、`meta.nextSeq === envelope.seq`、`meta.revision === envelope.expectedRevision`。任意一项不符即直接取消（0 次 `app.dispatch` 调用、0 次 `seq` 消耗）。
- **`recoverStandard`**：在 `publishOperationStarted('RECOVER_STANDARD')` 后重新读取 `readLiveCoreSnapshot(undefined, 1)`，核对 `isStandardRecoveryEligible(postSnap.persistence)`（`FROZEN && reason !== 'TX_STATE_CORRUPT'`），不符则 0 次 `app.recover` 调用。
- **`confirmCorruptMarkerRecovery`**：在 `publishOperationStarted('RECOVER_CORRUPT_CONFIRM')` 后重新读取 `readLiveCoreSnapshot(undefined, 1)` 及 `readCorruptMarkerPreview()`，核对 `TX_STATE_CORRUPT` 态、`postPreview.canConfirmRecovery === true`、`previewsExactlyMatch(livePreview, postPreview)` 及 `confirmationsMatch(candidate, postPreview.confirmation)`（全部 7 字段），不符则返回 `CONCURRENT_RECOVERY_STATE_CHANGED` 且 0 次 `app.recover` 调用。
- **`startNewGame`**：在 `publishOperationStarted('START_NEW_GAME')` 后重新读取 `readLiveCoreSnapshot(undefined, 1)`，核对 `meta.runState === 'DELETED' && persistence.status === 'DELETED'`，不符则 0 次 `app.startNewGame` 调用。
- **`initialize`**：在 `publishOperationStarted('INIT')` 后核对 `destroyed` 与 `isOperationOwner(opToken)`，不符则 0 次 `app.initialize` 调用并安全收口共享 Promise。
- **回归验证**：`focused-node.mjs`（`Z01`, `Z02`, `Z07`, `Z08` PASS）及 `fe001-shell.test.ts` 新增 `R3-01` 综合测试（PASS）。

---

## Q2：是否还存在任何“单次或持续 `ReadApi` 抛异常”会导致锁泄漏、假忙、误开写闸门、覆盖真实回执或破坏现有测试的情况？

**结论：不存在。**

- **保护真实回执**：所有 `await app.<method>()` 调用均放在独立紧凑 `try/catch` 内，只有真正由 `app.<method>()` 抛出的异常才会映射为调用失败；一旦拿到 `CommandReply` / `RecoveryReport` / `NewGameResult`，后续 UI 读投影异常绝不会改写该回执。
- **单次瞬态异常自愈（`Z03` / `Z09`）**：`settleOperationAndPublish()` 通过 `readLiveCoreSnapshot(undefined, MAX_LIVE_READ_ATTEMPTS)`（`MAX_LIVE_READ_ATTEMPTS = 2`）执行有界读重试，第 1 次瞬态异常后第 2 次读取立即返回最新正常快照，释放 `opToken` 并恢复真实写闸门。
- **持续读异常安全降级**：当 2 次有界读取全部失败时，`settleOperationAndPublish()` 绝不向外抛未捕获异常、绝不无限重试、绝不自动重发后端请求，而是先校验 `isOperationOwner(opToken)` 释放当前操作锁（`inFlight = false`），随后调用 `publishDegradedProjection()` 将 4 个写闸门**全部闭合为 `false`**，保留真实 `lastCommand` / `lastRecovery` / `lastNewGame` 回执，并写入显式 `READ_PROJECTION_UNAVAILABLE` 错误提示；一旦后续读通道恢复正常，刷新或操作触发的读取即可使 UI 自然自愈。
- **回归验证**：`focused-node.mjs`（`Z03`, `Z09` PASS）与 `fe001-shell.test.ts` 新增 `R3-02`（瞬态 + 持续故障与恢复）全绿。

---

## Q3：同步重入与异步重入 `initialize()` 在成功、失败、抛异常、销毁四种路径下行为是否一致且无悬空状态？

**结论：行为完全一致，且无悬空 `activeInitPromise` 或未释放 `opToken`。**

- `initialize()` 在调用 `publishOperationStarted('INIT')` **之前**即分配 `opToken = acquireOperation('INIT')`，并同步注册 `activeInitPromise = { token: opToken, promise: sharedPromise }`。
- 无论重入发生在 `publishOperationStarted('INIT')` 的同步订阅者回调内（`Z06`），还是发生在 `await app.initialize()` 挂起期间的并发调用（`C02`），均命中 `if (this.activeInitPromise !== null) return this.activeInitPromise.promise`，严格只执行 1 次底层 `app.initialize()`。
- 四种收口路径均通过统一的 `finishInit(result)` 清空 `activeInitPromise`（仅当 `token === opToken`）并解析 `resolveShared(result)`：
  1. **成功**：返回同一成功 `InitializeResult`，所有等待方收到相同结果。
  2. **业务失败**：返回同一失败 `InitializeResult`（`ok: false`），锁已释放，可再次重试。
  3. **同步/异步抛错**：`try/catch` 捕获为 `{ ok: false, reason: ... }` 并通过 `finishInit` 解析，绝不产生未处理的 Promise Rejection 或残留 `activeInitPromise`。
  4. **销毁（`destroy()`）**：在 `destroy()` 中同步触发 `pendingInitDestroyResolver` 将挂起的 `sharedPromise` 解析为 `{ ok: false, reason: 'DESTROYED' }` 并清空 `activeInitPromise` 与锁状态，避免任何调用方永久挂起。
- **回归验证**：`focused-node.mjs`（`Z06` PASS）、`controls.mjs`（`C02` PASS）及 `fe001-shell.test.ts` 新增 `R3-03` 全路径测试 PASS。

---

## Q4：跨操作重入（如完成通知内立刻触发另一操作）是否仍严格保证旧操作绝不误释放新操作锁？

**结论：严格保证。**

- 控制器维护单调递增 `opTokenSeq` 与 `activeOpToken`，释放辅助方法 `releaseOperation(token)` 严格校验 `if (this.activeOpToken !== token) return;`，且在 `settleOperationAndPublish(opToken, ...)` 中**先按 `opToken` 释放旧锁，再调用 `notifySubscribers()`**。
- 当订阅者在旧操作完成通知中同步启动新操作（分配新 `opToken + 1`）时，旧操作的栈帧退出路径不会再触碰 `activeOpToken`，新操作锁完全保留。
- **回归验证**：`focused-node.mjs`（`Z05` PASS）与 `failure-reentry.mjs`（`C04` PASS）均零修改通过。

---

## Q5：确认按钮在触摸被取消、触摸漂移无 compat click、触摸产生 compat click、后续独立鼠标点击、后续独立触摸、隐藏/重挂载及无 `sourceCapabilities` 环境下是否均安全且无永久吞点击？

**结论：经自审发现并补齐了 1 处 `touchcancel` 细微边界加固，最终构建全场景安全且无永久吞点击。**

- **自审发现与即时加固**：初版 `onWebCanvasTouchCancel` 直接清空 `pendingDomTouchCompat = null`。对抗审查时考虑极端移动 WebView 若在 `touchcancel` 后仍迟发派生 compat mouse，因此将 `onWebCanvasTouchCancel` 加固为：若当前触摸活跃（`active === true`），置 `cancelled = true; active = false; awaitingDerivedCompatMouse = true`，与 `touchend` 保持一致保护；同时由于独立新触摸（`touchstart`）与独立真实鼠标（`pointerdown(pointerType !== 'touch')` / `mousedown(firesTouchEvents === false)`）均会立即清空该等待态，因此不会造成任何后续合法输入被吞。该加固已在最终构建与全部 23 项验证前合入。
- **逐场景核对**：
  1. 触摸漂移取消且无 compat click → 后续连续独立鼠标点击：`G04 -> G05 -> G06`（`23-r3-gesture-trace.log` PASS）及 `fe001_web_rework03_r3_04_cancelled_touch_without_compat_allows_next_two_mouse_clicks`（PASS）。
  2. 静止触摸取消且产生 compat click → 抑制该次 compat click → 紧随独立鼠标 + 新独立触摸：`fe001_web_rework03_r3_04_cancelled_stationary_touch_suppresses_compat_then_allows_mouse_and_touch`（PASS）。
  3. 按钮内 `mouseup` 被 Cocos 停止冒泡：额外注册按钮级 `Node.EventType.MOUSE_UP` 与捕获期 `GameCanvas`/`window` `mouseup`，保证任何释放路径均清标（`G06` PASS）。
  4. `onHide` / `remount` / `dispose`：`Y02`、`Y03`、`XW11`、`XW12` 全通过；`dispose()` 完整卸载所有 DOM 监听。
  5. 无 `sourceCapabilities` 环境：优先依赖 `pointerdown(pointerType !== 'touch')` 识别独立鼠标；若两者皆无，仅 fail-closed 抑制取消后紧邻的一次 `mousedown` 并在 `mouseup` 立即清标，绝不永久锁死。

---

## Q6：恢复失败回执晚到时，是否仍坚持以最新实时 `ReadApi` 状态为准、绝不复活陈旧预览或过期恢复按钮？

**结论：严格坚持。**

- `recoverStandard` 与 `confirmCorruptMarkerRecovery` 的完成态投影均调用 `buildPostRecoveryOverrides(livePersistence, report)`，仅当最新实时 `livePersistence.status === 'FROZEN' && livePersistence.reason === 'TX_STATE_CORRUPT'` 时才允许展示/更新 `corruptMarkerPreview`；若实时持久化已变为 `READY` 或 `DELETED`，强制 `corruptMarkerPreview = null` 并同步路由至 `home` 或 `deleted`。
- **回归验证**：`focused-node.mjs`（`Z04-READY`, `Z04-DELETED` PASS）、`controls.mjs`（`C03` PASS）、`delta-node.mjs`（`X04` PASS）、`delta-platform.mjs`（`Y01` PASS）。

---

## Q7：是否引入了任何未批准的依赖、契约变更、跨边界修改，或影响了 S0 基线 / WeChat 构建 / BE-001 隔离？

**结论：零越界、零未批准依赖、零影响。**

- `git status --short` 仅包含允许清单内的 4 个修改文件与 `reports/frontend/FE-001-REWORK-03/` 目录；Cocos 构建期间自动改写的 `apps/game-client/settings/v2/packages/information.json`（临时表单 `sid`）已精确核验 diff 并还原至 `HEAD`。
- `packages/`、`docs/`、`config/`、`package.json`、`package-lock.json`、S0 源码/测试及历史报告均为零改动；BE-001 FINAL PASS（`14d2f40fba53b5bd1607586a255c42c678a6355a`）零触碰、零合入。
- S0 回归全绿：`09-s0-frontend-node`（36/36）、`10-s0-web-e2e`（40/40）、`11-build-wechat`（raw 36 / wrapper 0）、`12-verify-wechat`（10/10）、`13-s0-backend-verify`（82/82）。

---

## Q8：最终运行证据是否全部基于最终代码与最终重新构建的 Web / WeChat 产物产出，且 12 份历史审核脚本未被篡改？

**结论：全部基于最终代码与最终构建产物新跑产出，12 份历史审核脚本 100% 字节一致。**

- 所有 23 项命令（13 项工程命令 + 10 项可执行独立审核套件）均在最终源码定稿（含 Q5 `onWebCanvasTouchCancel` 加固与新增测试）之后重新依次执行，且 `06-build-web` 与 `11-build-wechat` 均重新编译了最新产物。
- 12 份复制到 `evidence/` 的历史审核脚本已与 `archive/fe-001-r3-review`（`5fe53f4f809b1031a1bb4d222bf2221c685bad85`）逐一做 SHA-256 比对，12/12 完全一致（`match=True`）。
