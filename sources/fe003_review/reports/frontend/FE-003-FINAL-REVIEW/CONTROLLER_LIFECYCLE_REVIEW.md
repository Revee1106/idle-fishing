# CONTROLLER_LIFECYCLE_REVIEW（R1-05 / NEW-03 / OBS-05 独立复核）

- 被审候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 复核文件：`apps/game-client/assets/scripts/app/FormalAppController.ts`（2571 行）、`ProductionRuntimeAssembly.ts`、`FormalAppEntry.ts`、`bootstrap/FormalGameBootEntry.ts`、`ui/MainGameShellView.ts`、`ui/panels/SaveAndReportsPanel.ts`
- 结论：**PASS**（NEW-03 关闭成立；OBS-05 独立探针 18/18；2 项非阻断观察见 §6）

## 1. 生命周期模型（源码）

### 1.1 单一所有权令牌

`acquireOperation(kind)` 生成自增 `token` 并写入 `activeOp`；每个异步入口在 `await` 前后都用 `isOperationOwner(token)` 复核；`releaseOperation(token)` 只在 token 匹配时清空。`destroy()` 直接 `activeOp = null`、`activeInitPromise = null`，因此**任何在途操作在恢复后都会发现自己不再是 owner**，从而丢弃迟到结果。

### 1.2 `destroy()`（第 2140–2176 行）

顺序：置 `destroyed=true` → 清 `activeOp`/`activeInitPromise`/`activeReconfirmationPreviewKey`/`activeReadyIdentity` → `revokeAllRetryContexts()`（把当前 retry session 标记 revoked 并清空 `activeRetryRecords`）→ `unsub()`（异常被隔离）→ 投影 `destroyed:true` 且关闭所有 `can*` 门禁 → `viewListeners.clear()`。
⇒ destroy 之后不再有订阅者回调，也不接受任何新的业务操作。

### 1.3 各入口的销毁语义（DESIGN_DISPOSITION §2.2）

| 入口 | destroy 后行为 | 是否传给后端 `RecoveryOwner` |
|---|---|---|
| `initialize()` | 立即 `NOT_RUNNING:SHELL_DESTROYED`；已进入后端时，后端完成后前端丢弃结果（仍返回 `SHELL_DESTROYED`） | 否（§2.2 规定 initialize 不感知 owner） |
| `recoverStandard()` | 立即 `CANCELLED_DESTROYED, mutationStarted:false`；后端调用前/后会再判 `destroyed`，迟到结果按后端真实结果返回但不投影 | 是（由装配层注入） |
| `confirmCorruptMarkerRecovery()` | 同上 | 是 |
| `dispatchCommand()` / `retryCommand()` / `retryPendingCommand()` | 立即 `SHELL_DESTROYED`；若后端已开始，`retryRecord.revoked = true` 并丢弃结果 | 否（§2.2 规定命令不感知 owner） |
| `startNewGame()` / `requestDelete()` / `confirmDelete()` | 立即 `SHELL_DESTROYED`；后端迟到结果被丢弃 | 否 |
| `tick()` / `handlePlatformShow()/Hide()` | 立即拒绝 / 完成后不再投影 | 否 |

`recoveryOwner` 的绑定点在 `FormalGameBootEntry`：

```ts
recoveryOwner: { isDestroyed: () => this.destroyedFlag || bundle.controller.isDestroyed() }
```

⇒ 真实控制器 `destroy()` 会同时让 BE-009 的 `recover()` 在"扫描前 / 扫描后 / 首次 mutation 前"三处检测到 owner 已销毁（BE-009 `save-repository.ts` 第 417/422/424/442/459 行），从而真正**取消**恢复而不是"写完后丢弃"。

### 1.4 迟到通知隔离

- `subscribe()` 在 `destroyed` 后返回空函数，不加入集合。
- `handleApplicationUpdate()` 首行 `if (this.destroyed || !this.app) return;`。
- `viewListeners.clear()` + `MainGameShellView` 侧 `if (this.destroyed || !isValid(this.node, true)) return;` 双重拦截。
- `MainGameShellView.dispose()` 会停 ticker、退订 platform lifecycle、退订 controller/router、移除 resize 监听（`unsubscribers` 逐项执行）。

## 2. NEW-03：Case 4B（真实 `assembleProductionApplication` + 真实 `ctrl.destroy()`）

源码（`tests/frontend/fe-003-r1/r1-05-destroy-lifecycle.test.ts` 第 384–469 行）关键点：

- 用 `assembleProductionApplication({... recoveryOwner: { isDestroyed: () => bundle.controller.isDestroyed() } })`，`bindingMode` 断言为 `PRODUCTION_REAL`；
- `readHook` 在第 6 次读（scan 完成、`mutate()` 之前）调用**真实** `ctrl.destroy()`（不再手工置布尔）；
- 断言：`CANCELLED_DESTROYED`、`mutationStarted===false`、`ctrl.isDestroyed()===true`、`getState().destroyed===true`、`writeCalls===0`、`removeCalls===0`、磁盘快照逐字节相同、`subscriberCallsAfterDestroy===0`、`uiRenderCallsAfterDestroy===0`；
- 随后同域新建 `freshBundle` 接管：`initialize ok`、`FROZEN` → `recoverStandard` `RECOVERED_VALID` → `READY` → `gold 300` → 后续 BUY `290`。

原 Case 4（手工布尔）**保留**，等价于"额外一层更严格的短路验证"，未被用来替代 4B。
本轮独立运行：`fe-003-r1` 13/13 PASS（`evidence/stage-e/N09-fe003-r1.log`）。

## 3. 独立探针 OBS-05（自建，未复用候选断言）

脚本：`probes/obs05-lifecycle.mjs`；被测代码用自己的 `tsc` 编译到 `evidence/compiled`（不改候选仓库）；结果为 **18/18 PASS**（`evidence/obs05/obs05-lifecycle.json`）。

| 场景 | 关键实测 |
|---|---|
| S1 destroy 在等待正式锁期间 | `CANCELLED_DESTROYED`、`mutationStarted=false`、`writeCalls=0`、`removeCalls=0`、磁盘快照一致、destroy 后通知 0 |
| S2 scan 后、首次 mutation 前真实 `ctrl.destroy()` | `CANCELLED_DESTROYED`、`mutationStarted=false`、0 写/删、快照一致、0 迟到通知、`getState().destroyed=true`；同域新实例可初始化+恢复 |
| S3 首次 mutation 后 destroy | `COMPLETED_AFTER_DESTROY`、`mutationStarted=true`、`result.kind=VALID`、0 迟到通知、`save_tx_state.json` 已清除、新实例读到 `READY` |
| S4 旧 retry 句柄跨实例 | 旧句柄在已销毁控制器上 → `NOT_RUNNING:SHELL_DESTROYED`；在新控制器上 → `INVALID_ARGUMENT:UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT` 且**后端写入 0 次**；新控制器 `retryPendingCommand()` → `NO_PENDING_RETRY_COMMAND` |
| S4 正常后续 BUY | 新实例恢复后 `gold=290`（在途 BUY 恰好一次），再 BUY → `gold=280`，第三实例从磁盘读到 `280` |
| S5 新世代与旧句柄 | `requestDelete` + `confirmDelete` + `startNewGame` 后 `generation: 1 → 3`、`epoch` 变化；旧句柄 → `STALE_COMMAND:RETRY_CONTEXT_REVOKED` 且写入 0 次 |
| S6 destroy 后入口隔离 | `dispatch`→`SHELL_DESTROYED`、`recoverStandard`→`CANCELLED_DESTROYED`、`startNewGame`/`requestDelete`→失败、0 写/删、磁盘快照一致、0 迟到通知 |

说明：S4/S5 的"旧身份 vs 新世代"覆盖了两种不同拒绝原因（跨控制器 = 不可信上下文；同控制器世代变更 = 已撤销），并各自断言"被拒绝时不产生任何后端写入"。

## 4. 重试身份与世代（源码要点，第 1193–1284 行）

- `retryContexts` 是 `WeakMap`，键为句柄/信封对象本身 → 其它控制器实例**天然无法识别**（跨实例返回 `UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`）。
- 记录绑定 `controller`、`app`、`session`、`generation`、`epoch`、`storageDomain`、规范 JSON；篡改任一字段 → `RETRY_ENVELOPE_MODIFIED`。
- 世代/纪元/域不匹配 → 标记 `revoked` 并 `STALE_COMMAND`（`RETRY_CONTEXT_GENERATION_MISMATCH` / `RETRY_STORAGE_DOMAIN_MISMATCH`）。
- `destroy()`/世代变更时 `revokeAllRetryContexts()` → 旧句柄统一 `STALE_COMMAND:RETRY_CONTEXT_REVOKED`。
- `retryPendingCommand()` 在没有 pending 记录时返回 `NO_PENDING_RETRY_COMMAND`，不会"猜"上一条命令。

## 5. 装配层与 UI 层

- `assembleProductionApplication()`：先收集**全部**阻断原因（ISS-005 / files / lock / clock / identity / storageDomain / 额外原因），有任一原因即 `createProductionAppShell(null, reasons)` → `bindingMode='PRODUCTION_UNBOUND'`，**不构造** `createPersistentGameApplication`，因此不会产生任何存档副作用。
- 时钟门禁：`monotonicSupported === false`、缺方法、样本非安全整数或负值都会阻断（§2.1）；身份门禁：`supported === false`、缺 `newId`/`seed32`、`isSupported()` 为 false 都会阻断（§2.4）。
- `usage: 'RELEASE'` 硬编码，且 `experiment` 配置会被拒绝（`EXPERIMENTAL_CONFIG_FORBIDDEN_IN_RELEASE`）。
- `MainGameShellView`：单一 `GameForegroundTicker`（HIDE 停、SHOW 起、destroy 停），单一 `RuntimeLifecycleProvider`，`enableAutoTicker:false` 时正式入口不自动 tick；`SaveAndReportsPanel` 的恢复/删除/新游戏按钮均以 `can*` 门禁 + `interactable` 双重约束，删除走两步确认（`ConfirmDialog`）。

## 6. 观察项（非阻断）

- **O-1（dev 入口的 RecoveryOwner 未绑定控制器）**：`testing/Fe003DevBootEntry.ts` 的 `recoveryOwner.isDestroyed` 只返回 `this.destroyedFlag`，未包含 `controller.isDestroyed()`。正式入口（`FormalGameBootEntry`）已正确绑定控制器；dev 入口仅用于开发/测试装配，其控制器层仍会在 `await` 后丢弃迟到结果，因此不构成正式路径缺陷，但**dev 环境无法复现"控制器销毁即取消后端恢复"**，建议后续统一。
- **O-2（`initialize()` 不可被 owner 取消）**：按 §2.2 设计如此（BE-009 `initialize` 不感知 owner），表现为"后端完成初始提交、前端丢弃结果"。审计确认磁盘最终状态是干净可接管的（S2/E2），但会留下一次真实写入；这是既定设计而非缺陷，建议在真机/中断频繁场景评估其成本。

## 7. 结论

R1-05 的 8 个时序点在源码层有对应实现，NEW-03 用真实装配 + 真实 `ctrl.destroy()` 补足了"只手工置布尔"的验收缺口；独立探针在真实 BE-009 三槽仓储上复现了 S1–S6 全部语义（含旧 retry 身份、新世代、销毁后隔离、磁盘一致性）。**判定：CLOSED**，附 2 项非阻断观察。
