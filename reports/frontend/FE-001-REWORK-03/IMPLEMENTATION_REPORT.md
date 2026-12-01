# FE-001-REWORK-03 实现报告（IMPLEMENTATION_REPORT）

## 1. 任务目标与固定基线

- **任务标识**：`FE-001-REWORK-03 — 操作生命周期与确认手势定点收口`
- **执行角色**：前端开发工程师（`Gemini High`）
- **当前声明状态**：`READY_FOR_INDEPENDENT_REVIEW`（仅代表开发侧完成自测与证据闭环，不代表正式独立审核通过）
- **独立开发工作区**：`E:\idle-fishing-fe001-rework03`
- **Git 仓库级配置**：`core.autocrlf=false`，`core.longpaths=true`
- **开发分支**：`dev/fe-001`
- **固定开发基线（HEAD）**：`5ff399fce381f9e59a09e75b86d15a637c10045c`（对应 `candidate/fe-001-rework02`）
- **R3 独立审核归档**：`archive/fe-001-r3-review` @ `5fe53f4f809b1031a1bb4d222bf2221c685bad85`（唯一父提交 `5ff399fce381f9e59a09e75b86d15a637c10045c`，证据清单 44 项核验匹配 `4fef76570901ba0608cbb44bf4a5abbfb94c966a3fe33a1c83061a25e07523d2`）
- **历史归档与并行基线（零修改、零合并）**：
  - R2 归档：`1be7f55b97bf61f3e51e0163ea3e84a595a86094`
  - R1 归档：`bff45e023e8446641eade50379213fca7d99ab7f`
  - BE-001 FINAL PASS：`14d2f40fba53b5bd1607586a255c42c678a6355a`（审核归档 `932479733419f211063655b18e5c095ad60da502`，未触碰、未合入）

## 2. 修改文件清单与 SHA-256

本轮严格遵循允许修改清单，仅修改 2 个生产源码文件、2 个 FE-001 测试文件，并新增 `reports/frontend/FE-001-REWORK-03/` 交付目录。`packages/`、`docs/`、`config/`、根构建配置、锁文件、S0 源码/测试及历史报告均为零变更。

| 文件路径 | 类型 | 变更统计 | 最终 SHA-256 |
| --- | --- | --- | --- |
| `apps/game-client/assets/scripts/app/FormalAppController.ts` | 生产源码 | `+597 / -169` | `1d0d1c83a74e9c9515f6ae6323fc50997811071dfd21e3a4d4d0ed9959f66911` |
| `apps/game-client/assets/scripts/ui/FormalShellView.ts` | 生产源码 | `+116 / -40` | `e00ed63e0dc314c358bad568d92b7839ea7acab13b252b7b365852b411c710ff` |
| `tests/frontend/fe-001/fe001-shell.test.ts` | FE-001 Node 回归测试 | `+392 / -0` | `151d50dea0a983ff04ef2cffb87ed03fe3fef719a5eb9383c905ad16a66a0b50` |
| `tests/frontend/fe-001/verify-fe001-web.mjs` | FE-001 真实 Chrome E2E | `+99 / -14` | `0e8c306a3ac2a940ac2d6d4bb63660a2e4d659467f2d74e796eff1ab7eee4d73` |

完整生产代码 diff 与哈希文件见 `evidence/production-code.diff` 及 `evidence/modified-files.sha256`。

---

## 3. 统一操作生命周期规范（Operation Lifecycle Specification）

针对 `R3-01`、`R3-02`、`R3-03` 暴露出的同步通知漂移、完成期读异常卡死及同步重入 `initialize()` 行为分歧，`FormalAppController.ts` 将所有 5 类写/初始化操作（`INIT`、`COMMAND`、`RECOVER_STANDARD`、`RECOVER_CORRUPT_CONFIRM`、`START_NEW_GAME`）统一收敛为四阶段状态机，并强制执行以下不变量。

### 3.1 四阶段定义

| 阶段 | 名称 | 核心职责 | 强制不变量 |
| --- | --- | --- | --- |
| **Phase 1** | Entry Gate & Live Pre-Check | 检查销毁态、未绑定态、操作互斥锁（`activeOpToken` / `activeInitPromise`），并通过 `readLiveCoreSnapshot()` 安全读取当前实时 `commandMetadata` 与 `persistence`。 | 1. 读异常绝不向外抛未捕获异常，直接失败闭合返回受控失败并刷新投影。<br>2. 任一时刻仅允许一个 `activeOpToken` 持有操作所有权（唯一例外：`INIT` 重入共享 `activeInitPromise`）。 |
| **Phase 2** | Lock Acquisition & Start Publication | 分配单调递增 `opToken = acquireOperation(kind)`；对 `INIT` 先创建并挂载 `activeInitPromise = { token: opToken, promise }`，随后调用 `publishOperationStarted(kind)` 向订阅者广播 `inFlight=true` 且全部 4 个写闸门置 `false`。 | 1. 订阅者回调执行期间，`activeOpToken === opToken` 已生效，跨操作重入必被拒绝（`BUSY`），`INIT` 同步重入必命中 `activeInitPromise` 共享同一待决结果（**关闭 R3-03 / Z06**）。<br>2. `publishOperationStarted` 内部的同步订阅者异常由 `notifySubscribers()` 隔离，不得破坏锁归属。 |
| **Phase 3** | Post-Publish Pre-Dispatch Re-Validation | 在 `publishOperationStarted(kind)` 返回之后、调用 `app.<method>()` **之前**（二者之间不再插入任何同步订阅者通知），再次验证 `destroyed`、`isOperationOwner(opToken)`，并调用 `readLiveCoreSnapshot(undefined, 1)` 重新核对实时 `ReadApi` 业务前提。 | 1. 任一业务前提在同步通知期间发生漂移，或再次读 `ReadApi` 抛出异常，**立即中止调用**：0 次 `app.<method>()` 派发、0 次 `seq` 消耗、0 次自动重绑定/自动重放、仅释放 `opToken` 并刷新投影（**关闭 R3-01 / Z01, Z02, Z07, Z08**）。<br>2. 绝不复用 Phase 1 通知前的陈旧前提向后端发送过期请求。 |
| **Phase 4** | Tight API Execution & Bounded Settlement | 将 `await app.<method>()` 置于独立紧凑 `try/catch` 内保留真实回执；收到回执或捕获异常后，统一通过 `settleOperationAndPublish(opToken, buildOverrides)` 执行有界实时读取（`MAX_LIVE_READ_ATTEMPTS = 2`）、**仅按 owner 令牌释放锁**并发布最新投影。 | 1. `app.<method>()` 的真实回执（`CommandReply` / `RecoveryReport` / `NewGameResult`）绝不被后续 UI 读投影异常覆盖或改写为虚假失败。<br>2. 单次瞬态 `ReadApi` 异常由第 2 次有界读取立即自愈，返回精确可操作投影（**关闭 R3-02 / Z03, Z09**）。<br>3. 持续 `ReadApi` 故障时进入显式降级投影 `publishDegradedProjection`：先释放 `opToken`（`inFlight=false`），同时**所有 4 个写闸门闭合为 `false`**，显式记录 `READ_PROJECTION_UNAVAILABLE`、保留真实回执，绝不无限重试、绝不自动重发；待后续读通道恢复后自动回到可操作态。<br>4. 锁释放严格校验 `isOperationOwner(opToken)`，在订阅者同步重入新操作场景下绝不误释放新 owner 的锁（保持 `Z05` / `C04` 不变量）。 |

### 3.2 各操作在 Phase 3 的精确业务前提核验矩阵

| 操作 | Phase 3 核验条件（必须在调用 `app.<method>()` 前全部成立） | 漂移时的安全处置 |
| --- | --- | --- |
| `dispatchCommand` (`Z02`) | `postSnap.ok === true` 且 `meta.runState === 'RUNNING'`、`persistence.status === 'READY'`、`sameReadyIdentity(preIdentity, postIdentity)`、`meta.nextSeq === envelope.seq`、`meta.revision === envelope.expectedRevision` | 不调用 `app.dispatch`；返回 `CMD_NOT_READY` / `CMD_STALE_REVISION`；释放 `opToken`；同步投影刷新。 |
| `recoverStandard` (`Z01`) | `postSnap.ok === true` 且 `isStandardRecoveryEligible(postSnap.persistence)`（即 `status === 'FROZEN' && reason !== 'TX_STATE_CORRUPT'`） | 不调用 `app.recover`；返回 `outcome: 'FAILED', reason: 'NOT_ELIGIBLE_FOR_STANDARD_RECOVERY'`；释放 `opToken`；同步投影刷新。 |
| `confirmCorruptMarkerRecovery` (`Z08`) | `postSnap.ok === true` 且 `persistence.status === 'FROZEN' && reason === 'TX_STATE_CORRUPT'`，调用 `readCorruptMarkerPreview()` 获取 `postPreview`，验证 `postPreview.canConfirmRecovery === true`、`previewsExactlyMatch(livePreview, postPreview)`、`confirmationsMatch(candidate, postPreview.confirmation)`（覆盖全部 7 项凭据字段） | 不调用 `app.recover`；返回 `outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED'` 并携带最新 `postPreview`；释放 `opToken`；绝不静默重签。 |
| `startNewGame` (`Z07`) | `postSnap.ok === true` 且 `meta.runState === 'DELETED' && persistence.status === 'DELETED'` | 不调用 `app.startNewGame`；返回 `{ ok: false, reason: 'NOT_DELETED_STATE' }`；释放 `opToken`；同步投影刷新。 |
| `initialize` (`Z06`, `C02`) | `activeInitPromise` 在 `publishOperationStarted('INIT')` 前登记；启动回调后若 `destroyed` 或失去 `opToken` 则不调用 `app.initialize()` 并安全收口 `sharedPromise`；所有等待方共享最终结果且销毁态统一收口为 `DESTROYED` | 同步/异步重入均不产生第二次 `app.initialize()` 调用，且无悬空未决 Promise。 |

### 3.3 `C03` / `X04` 历史不变量保持

在 `recoverStandard` 与 `confirmCorruptMarkerRecovery` 完成态投影中，仍严格以实时 `ReadApi.getPersistenceStatus()` 决定最终路由与 `corruptMarkerPreview` 可见性：若最新持久化已跃迁至 `READY` 或 `DELETED`，即使晚到的恢复失败回执包含旧预览，也强制清除 `corruptMarkerPreview = null`（保持 `Z04-READY`、`Z04-DELETED`、`C03`、`X04` 绿灯）。

---

## 4. 确认手势状态机与状态迁移表（Confirmation Gesture State Machine）

### 4.1 R3-04 根因分析

真实 Chrome DOM 事件跟踪（`baseline-gesture-trace.json`）证明了 REWORK-02 中 `G05` 与 `G06` 失败的双重根因：
1. **无条件布尔标志污染下一独立鼠标点击**：当触摸在确认按钮上开始后漂移滑出按钮并抬起（`touchstart(firesTouch=true) -> touchmove(firesTouch=true) -> touchend(firesTouch=true)`），浏览器因手势发生位移**不会**合成派生兼容性鼠标事件（`mousedown/mouseup(firesTouch=true)`）。旧实现无条件将 `suppressNextCompatMouse = true`，导致后续完全独立的真实鼠标点击（`mousedown(firesTouch=false) -> mouseup(firesTouch=false)`）被错误吞掉（`G05` 失败）。
2. **Cocos 事件拦截导致标志永不清除**：Cocos `NodeEventProcessor._handleMouseUp` 在按钮释放时将 `propagationStopped = true`，阻止事件冒泡到全局 `input.on(Input.EventType.MOUSE_UP)`，使 `suppressNextCompatMouse` 在 `G05` 被吞后仍保持 `true`，进而连带吞掉 `G06` 及后续所有真实鼠标点击。

### 4.2 真实 Chrome DOM 实证特征与结构化状态机

经由真实 Chrome CDP 探针验证：
- **静止触摸派生的兼容性鼠标事件**：`pointerdown(pointerType='touch')` → `touchstart(firesTouchEvents=true)` → `pointerup(pointerType='touch')` → `touchend(firesTouchEvents=true)` → `mousedown(firesTouchEvents=true)` → `mouseup(firesTouchEvents=true)`。
- **独立真实鼠标点击**：`pointerdown(pointerType='mouse')` → `mousedown(firesTouchEvents=false)` → `pointerup(pointerType='mouse')` → `mouseup(firesTouchEvents=false)`。

`FormalShellView.ts` 废除了旧的 4 个散落布尔值，改为单一结构化状态 `pendingDomTouchCompat: PendingDomTouchCompatState | null` 与 `suppressCurrentDerivedCompatPress: boolean`，并挂载受保护的 Web DOM 捕获期监听（`pointerdown`、`mousedown`、`mouseup`、`touchstart`、`touchend`、`touchcancel`、`mouseleave`，`dispose()` 完整卸载；微信小游戏等无 `document/window` 环境自动跳过且零报错）及按钮级 `Node.EventType.MOUSE_UP`。

### 4.3 确认手势完整状态迁移表

| 当前状态 | 输入 / 事件 | 判定条件 | 下一状态 | 副作用与业务动作 |
| --- | --- | --- | --- | --- |
| 任意 | `NODE TOUCH_START`（按钮内按下） | 有效交互态 & 当前有绑定确认凭据 | `confirmGesture = { inputKind: 'TOUCH', touchId, previewSnapshot }`；若存在 `pendingDomTouchCompat`，`handledByCocos = true` | 清除残留 `suppressCurrentDerivedCompatPress`；绑定本次手势起点的完整预览快照。 |
| 任意 | `NODE MOUSE_DOWN`（按钮内按下） | `suppressCurrentDerivedCompatPress === true` | 保持抑制态，**不创建** `confirmGesture` | 拦截被取消静止触摸派生的兼容性鼠标按下，绝不授权确认。 |
| 任意 | `NODE MOUSE_DOWN`（按钮内按下） | `suppressCurrentDerivedCompatPress === false` | `confirmGesture = { inputKind: 'MOUSE', previewSnapshot }` | 绑定本次鼠标点击的完整预览快照。 |
| `confirmGesture` 活跃 | `TOUCH_MOVE` 滑出按钮 / `TOUCH_CANCEL` / `MOUSE_LEAVE` / `canvas mouseleave` / 预览凭据变化 / `onHide` / `render` 按钮不可交互 / `remount` | 任一取消条件触发 | `confirmGesture = null`；若为活跃 DOM 触摸，置 `pendingDomTouchCompat.cancelled = true` | 立即撤销未完成手势授权；若触摸已结束则同时开启 `awaitingDerivedCompatMouse = true`。 |
| `pendingDomTouchCompat` 活跃（触摸中） | DOM 捕获期 `touchend` | `cancelled === true` 或 `handledByCocos === true` | `active = false`；`awaitingDerivedCompatMouse = true` | 准备仅识别并吞掉随后可能由该触摸派生的兼容性鼠标按下（`firesTouchEvents !== false`）。 |
| `pendingDomTouchCompat` 活跃（触摸中） | DOM 捕获期 `touchcancel` | `active === true` | `cancelled = true`；`active = false`；`awaitingDerivedCompatMouse = true` | 自审 Q5 加固：即时撤销手势并防范异常中断触摸后偶发派生 compat mouse，同时允许下一次独立触摸或真实鼠标立即生效。 |
| `pendingDomTouchCompat.awaitingDerivedCompatMouse === true` | DOM 捕获期 `pointerdown` | `ev.pointerType && ev.pointerType !== 'touch'`（真实鼠标/触控笔） | `pendingDomTouchCompat = null`；`suppressCurrentDerivedCompatPress = false` | **确定性区分独立非触摸输入**：立即结束等待态，放行本次独立鼠标点击（`G05` / `G06` 通过）。 |
| `pendingDomTouchCompat.awaitingDerivedCompatMouse === true` | DOM 捕获期 `mousedown` | `ev.sourceCapabilities?.firesTouchEvents === false` | `pendingDomTouchCompat = null`；`suppressCurrentDerivedCompatPress = false` | **确定性区分独立真实鼠标**：无固定时间窗竞态，立即放行本次真实鼠标点击（`G05` / `G06` 通过）。 |
| `pendingDomTouchCompat.awaitingDerivedCompatMouse === true` | DOM 捕获期 `mousedown` | `ev.sourceCapabilities?.firesTouchEvents !== false`（包含 `true` 与缺失能力字段的保守回退） | `awaitingDerivedCompatMouse = false`；`consumingDerivedCompatMouse = true`；`suppressCurrentDerivedCompatPress = true` | 仅抑制**当前这一次**派生兼容性鼠标按下；防止静止触摸被取消后借由派生点击绕过确认。 |
| `consumingDerivedCompatMouse === true` | DOM 捕获期 `mouseup`（`GameCanvas` 或 `window`）或 `NODE MOUSE_UP` / `INPUT MOUSE_UP` | 对应派生鼠标释放 | `pendingDomTouchCompat = null`；`suppressCurrentDerivedCompatPress = false` | 无论事件在按钮内（Cocos 阻断冒泡）还是按钮外释放，均保证标志立即归零，绝不泄漏到下一点击。 |
| 任意 | DOM 捕获期 `touchstart` | 新的触摸序列开始 | 覆盖重建新 `pendingDomTouchCompat = { active: true, handledByCocos: false, cancelled: false, awaitingDerivedCompatMouse: false, consumingDerivedCompatMouse: false }`；`suppressCurrentDerivedCompatPress = false` | 独立新触摸立即生效，不受历史取消触摸残留影响。 |
| `confirmGesture` 活跃 | `NODE TOUCH_END`（按钮内抬起） / `NODE MOUSE_UP`（按钮内抬起） | 手势未被取消，且按钮当前仍 `interactable`、当前最新预览与起手快照的 7 项凭据完全一致 | `confirmGesture = null`（一次性消费） | 触发唯一一次 `confirmCorruptMarkerRecovery(exactCredential)`；绝不重复触发。 |

### 4.4 `sourceCapabilities` 缺失/回退边界说明

- **标准 Chrome / Blink 浏览器**：同时具备 `PointerEvent.pointerType` 与 `InputDeviceCapabilities.firesTouchEvents`，在捕获期可 100% 确定性识别真实鼠标（`pointerType='mouse'` / `firesTouchEvents=false`）与触摸派生鼠标（`firesTouchEvents=true`），**不依赖任何固定时间窗（如 500ms）**。
- **不支持 `sourceCapabilities` 的非 Blink Web 运行时**：
  - 若支持 `PointerEvent`（现代 Safari / Firefox 均支持），真实鼠标的 `pointerdown(pointerType='mouse')` 仍先于 `mousedown` 触发并立即清空 `pendingDomTouchCompat`，独立鼠标点击正常放行。
  - 若两者皆缺失（极端旧内核 WebView），`firesTouchEvents !== false` 分支按**安全闭环原则（fail-closed）**仅抑制取消触摸后的紧邻一次 `mousedown`，并在该次 `mouseup`（捕获期 `window`/`GameCanvas` + 节点 `MOUSE_UP`）后立即清空，随后所有操作恢复正常，绝不出现永久吞点击或误提交破坏性确认。
- **微信小游戏等无 DOM 运行时**：`attachWebDomListeners()` 通过 `typeof document !== 'undefined'` 安全短路，不访问任何 DOM API，手势由 Cocos 原生节点事件驱动且不产生浏览器兼容性派生鼠标事件。
