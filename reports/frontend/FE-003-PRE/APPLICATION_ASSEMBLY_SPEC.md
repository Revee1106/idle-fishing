# FE-D03：正式应用装配与控制器边界规格（Application Assembly Spec）

本文响应 `FE-003-PRE` §7（FE-D03），基于固定 BE-009（`03c64fc6`）与 FE-002（`66b70242`）实际源码设计正式应用装配方案。

---

## 1. BE-009 正式装配入口与参数契约

BE-009 `packages/game-application/src/application.ts` 正式定义：
```ts
export interface PersistentGameApplicationOptions
  extends Omit<GameApplicationOptions, 'save' | 'deleteEvidence'> {
  readonly storage: Pick<ThreeSlotSaveOptions, 'files' | 'lock'>;
}

export function createPersistentGameApplication(
  options: PersistentGameApplicationOptions
): GameApplication;
```
其内部构造 `ThreeSlotSaveRepository`（自动绑定 `domain: options.storageDomain`、`versions`、`newId: () => options.identity.newId()`、`usage`、`migration`、`recoveryWall: () => options.clock.wallNowMs()`），并将该仓库同时作为 `save` 与 `deleteEvidence` 注入 `GameApplication`（开启 `this.formalSave` 正式锁内删除授权与 `FROZEN` 态合法删档路径）。

### 必需与可选依赖来源表

| 字段 | 是否必需 | 正式生产环境来源（Web / 微信） | FE-003 持久化集成测试环境来源 |
| --- | :---: | --- | --- |
| `versions` | 必需 | 未来由 `ISS-005` 正式配置经 `loadPersistentVersions(provider, compat, 'RELEASE')` 提供；**当前仍为 `null`（触发 `PRODUCTION_UNBOUND`）** | `DevConfigFixture`（`RELEASE` 校验通过的显式隔离测试包 `pack.fe003.dev.isolated`） |
| `engine` | 必需 | `createProductionFishingEngine()`（经 `BusinessRuntimeBridge.ts`） | 同左（唯一正式后端引擎） |
| `storage.files` | 必需 | Web：`WebIndexedDbFilePort`；微信：`WeChatFsFilePort`（见 FE-D02） | Web：真实 `WebIndexedDbFilePort`（隔离命名空间）；Node 故障测：真实临时目录或受控故障包装 `FilePort` |
| `storage.lock` | 必需（安全门禁） | Web：`createWebSaveDomainLock(globalThis.navigator?.locks)`；微信：`undefined`（未验证前 fail-closed，见 `DEC-03`） | Web：真实 `createWebSaveDomainLock(navigator.locks)`；Node：已验证互斥锁（非 `worker_threads.locks`） |
| `clock` | 必需 | `new RuntimeClockProvider()` | 真实 `RuntimeClockProvider`（或受控时钟测试变体用于离线/回拨测试） |
| `identity` | 必需 | `new RuntimeIdentityProvider()` | 同左（或测试固定种子变体） |
| `storageDomain` | 必需 | Web：`'prod.web.main'`；微信：`'prod.wechat.main'`（待 `DEC-04` 确认） | `'dev.fe003.web.persistent'`（严格隔离，绝不与正式域冲突） |
| `usage` | 必需（正式） | 强制 `'RELEASE'`（拒绝 `cfg.experiment === true`） | `'RELEASE'`（验证与正式相同的严格配置校验） |
| `recoveryOwner` | 推荐必传 | `{ isDestroyed: () => bootDestroyed \|\| controller.isDestroyed() }` | 同左 |
| `lifecycle` | **禁止重复传入** | **省略（`undefined`）**，见 §3 单权威生命周期规则 | **省略（`undefined`）** |
| `ad` | 预留可选 | `undefined`（保持真实 `AD_UNAVAILABLE`，预留给 BE-010） | `undefined`（不伪造广告发奖） |
| `migration` | 预留可选 | 当前 `schemaVersion === 1` 省略；未来升 Schema 2 时经 `createSaveMigration` 注入 | 按需用于迁移单测 |
| `telemetry` | 可选 | 可选有界本地诊断 | 可选 |

---

## 2. 模块级改造边界（8 个核心前端模块）

1. **`BusinessRuntimeBridge.ts`**：
   - 保持零复制后端源码与严格 `import type` 来自 `@idle-fishing/contracts`。
   - 从 `../runtime-dist/game-application/dist/cocos/index.mjs` 增补导出：`createPersistentGameApplication`、`createWebSaveDomainLock`、`loadPersistentVersions`、`createSaveMigration`，以及类型 `PersistentGameApplicationOptions`、`SaveDomainLock`、`WebSaveLockManager`、`ThreeSlotSaveOptions`、`SchemaMigrationStep`。
2. **`ProductionRuntimeAssembly.ts`**：
   - 将 `ProductionAssemblyPorts` 从接受抽象 `save: SaveRepository | null` 升级为接受真实持久化端口：`files: FilePort | null`、`lock: SaveDomainLock | null`、`recoveryOwner?: RecoveryOwner`（保留 `versions`、`clock`、`identity`、`storageDomain`、`ad`、`migration`、`telemetry`）。
   - 前置 fail-closed 阻断检查：
     - `!ports.versions` → `FORMAL_CONTENT_CONFIG_MISSING (ISS-005)`；`cfg.experiment` → `EXPERIMENTAL_CONFIG_FORBIDDEN_IN_RELEASE`；
     - `!ports.files` → `REAL_FILE_PORT_UNAVAILABLE`；
     - `!ports.lock` → `SAVE_DOMAIN_LOCK_UNAVAILABLE`（微信或非 Secure Context 下触发）；
     - 缺 `clock` / `identity` / `storageDomain` 各自登记明确原因。
   - 任一阻断原因非空时返回 `createProductionAppShell(null, blockedReasons)`（保持 `PRODUCTION_UNBOUND`）；全部就绪时调用 `createPersistentGameApplication({ ..., usage: 'RELEASE' })` 并返回 `bindingMode: 'PRODUCTION_REAL'`。
3. **`FormalAppEntry.ts`**：
   - 保持零 `testing/` 引用，`createProductionAppShell(realApp, blockedReasons)` 契约不变。
4. **`FormalGameBootEntry.ts`（`MainGame.scene`）**：
   - 按 `detectRuntimeEnv()` 装配对应平台的真实 `RuntimeClockProvider`、`RuntimeIdentityProvider`、`WebIndexedDbFilePort` / `WeChatFsFilePort`、`createWebSaveDomainLock`（微信为 `null`）与 `recoveryOwner: { isDestroyed: () => this.destroyedFlag }`；
   - `versions` 在 `ISS-005` 交付前仍显式传入 `null`，因此正式入口稳定停留在 `PRODUCTION_UNBOUND`，并如实展示剩余阻断原因；
   - 若未来全部端口就绪进入 `PRODUCTION_REAL`，在 `MainGameShellView` 挂载后调用 `void bundle.controller.initialize()`，并在 `onDestroy()` 中先置 `destroyedFlag = true` 再销毁 `shellView`、`controller`、`router`。
5. **`GameForegroundTicker.ts`**：
   - **无需结构性修改**：继续作为唯一前台定时驱动，仅在 `foreground && RUNNING && READY && !anyInFlight` 时调用 `controller.tick()`；`onHide`、离线结算、冻结、销毁时立即停止。
6. **`RuntimeClockProvider.ts` & `WeChatLifecycleProvider.ts`**：
   - **无需结构性修改**：直接作为正式生产时钟与生命周期实现。
7. **`FormalAppController.ts`（最小必要适配，100% 冻结重试内核）**：
   - **绝对不动**：`retryContexts`（`WeakMap<object, RetryContextBinding>`）、`activeRetryRecords`、`sameLogicalRetryCommand`、`retainAndPruneRetryRecord`、`dispatchCommandWithEnvelope`、`retryPendingCommand`、`revokeAllRetryContexts` 等全部 FE-002-R5 冻结逻辑保持原样；
   - **3 处最小适配**：
     1. **类型对齐（BE-009-D01 C02）**：将 `LastRecoveryFeedback.reason` 由 `SaveFailure` 扩宽为 `RecoveryFailureReason`（`SaveFailure | 'CLOCK_ERROR'`），使控制器在 BE-009 契约下通过严格类型检查，并保留 `CLOCK_ERROR` 期间原有 `corruptMarkerPreview` 与确认上下文不被清空；
     2. **冻结态合法删档（关闭 `FE002-H02`）**：在 `publishProjectionFromSnapshot` 中将 `canRequestDelete` 调整为 `!this.destroyed && !anyInFlight && ((runState === 'RUNNING' && persistence.status === 'READY') || persistence.status === 'FROZEN')`，并在 `persistence.status === 'FROZEN'` 时保留 `activeDeleteChallenge` 直到确认/取消/状态变化；
     3. **`handlePlatformShow()` 投影刷新强化（BE-009-D01 C01）**：`await this.app.onShow()` 返回后，若控制器未销毁则确保 `syncFromReadApi()` 同步最新 `read.reports()` 与 `runState`/`persistence`（与 `subscribe` 通知幂等，不触发二次发奖）。

---

## 3. 单一权威生命周期驱动规则（防双订阅缺陷）

核查源码确认：
- `BE-009 application.ts:132` 若传入 `options.lifecycle`，构造器会直接执行 `options.lifecycle.subscribe(...)` 且**未保存退订函数、未提供 `app.dispose()`**；
- `MainGameShellView.ts:326` 已持有并管理唯一的 `this.platformLifecycle = new RuntimeLifecycleProvider()`，在 `HIDE` 时先 `this.ticker.setForeground(false)` 再 `controller.handlePlatformHide()`，在 `SHOW` 时 `this.ticker.setForeground(true)` 再 `controller.handlePlatformShow()`，并在 `dispose()` 时调用 `unsubLc()` 与 `platformLifecycle.dispose()`。

**强制装配规则**：
1. 任何挂载 `MainGameShellView` 的正式或开发入口，传给 `createPersistentGameApplication` 的 `options.lifecycle` **必须为 `undefined`**；
2. `MainGameShellView.platformLifecycle` → `FormalAppController.handlePlatformHide/Show()` → `app.onHide()/onShow()` 是全应用**唯一权威生命周期驱动链路**；
3. 如此既保证 `ticker` 与离线会话严格同步（先停 tick 再入后台），又避免重复注册 `wx.onShow/onHide` 或 `visibilitychange`，且在 Cocos 场景卸载/组件 `onDestroy()` 时 100% 干净解绑平台钩子，无内存泄漏与迟到回调。

---

## 4. 异步初始化、组件销毁与迟到结果处理

- **销毁前检查**：组件 `onDestroy()` 同步置 `destroyedFlag = true` → `shellView.dispose()`（停 ticker、退订生命周期与控制器）→ `controller.destroy()`（解绑 `app.subscribe`、清空监听器与撤销全部重试上下文）。
- **`RecoveryOwner` 协同**：`recoveryOwner.isDestroyed()` 读取同一 `destroyedFlag || controller.isDestroyed()`；当 `recoverSave()` 正在等待锁或准备首写时若组件销毁，BE-009 仓库返回 `CANCELLED_DESTROYED`（0 磁盘副作用）；若持久化变更已启动则安全完成并返回 `COMPLETED_AFTER_DESTROY`，控制器与视图均不再重新激活或渲染已销毁 UI。
- **初始化结果与报告投影**：`initialize()` 返回 `{ state, revision, reportIds }` 后，`FormalAppController` 以 `app.read`（`commandMetadata()`、`persistence()`、`reports()`）为唯一权威投影源，不自行写入 `GameState`、不推算任何金币/经验/鱼获。
