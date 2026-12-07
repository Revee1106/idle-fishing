# FE-003-R2 控制器真实销毁时序报告 (`DESTROY_LIFECYCLE_REPORT.md`)

- **对应要求**：R2-03 / NEW-03
- **涉及文件**：[r1-05-destroy-lifecycle.test.ts](file:///E:/idle-fishing-frontend/tests/frontend/fe-003-r1/r1-05-destroy-lifecycle.test.ts)
- **关联正式装配与控制器**：
  - [ProductionRuntimeAssembly.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts)
  - [FormalGameBootEntry.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts#L111-L120)
  - [FormalAppController.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/app/FormalAppController.ts#L1455-L1558)

## 1. 原始缺口分析

在 R1 原版 `r1-05-destroy-lifecycle.test.ts` 的 Case 4 中，测试仅设置独立局部变量 `let destroyed = false` 并传入 `recoveryOwner: { isDestroyed: () => destroyed }`，在 `files.readHook` 第 6 次读时仅执行 `destroyed = true`，而真正调用 `ctrl.destroy()` 发生在 `await ctrl.recoverStandard()` 返回**之后**。这虽验证了 BE-009 仓库的 `RecoveryOwner` 门禁，但尚未验证真实正式装配下、并发调用控制器 `ctrl.destroy()` 后在前后端全链路上的生命周期收口。

## 2. 补齐措施（Case 4B）

保留 R1 原版 8 项时序与仓库取消用例（Cases 1–8）全部断言不变，在 [r1-05-destroy-lifecycle.test.ts](file:///E:/idle-fishing-frontend/tests/frontend/fe-003-r1/r1-05-destroy-lifecycle.test.ts#L383-L469) 补充 **Case 4B**：

1. **正式装配与 `RecoveryOwner` 绑定**：
   使用正式装配入口 `assembleProductionApplication()`（`bindingMode === 'PRODUCTION_REAL'`），绑定与 [FormalGameBootEntry.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts#L118) 一致的 `{ isDestroyed: () => bundle.controller.isDestroyed() }`。
2. **恢复扫描完成、首次持久化写前真实调用 `ctrl.destroy()`**：
   在 `ctrl.initialize()` 进入 `FROZEN` 状态后发起 `ctrl.recoverStandard()`；在 `ThreeSlotSaveRepository.scan()` 完成全部 6 次读取（`save_generation.json`、`save_history_meta.json`、`save_tx_state.json`、`save_slot_0/1/2.json`）且 `mutate()` 尚未开始前，同步调用 **`ctrl.destroy()`**（并同步卸载 UI 标记 `uiMounted = false`）。
3. **验证全部并发与收尾不变量**：
   - `recoverStandard()` 返回 `{ outcome: 'CANCELLED_DESTROYED', mutationStarted: false }`。
   - `ctrl.isDestroyed() === true` 且 `ctrl.getState().destroyed === true`。
   - `files.writeCalls === 0`、`files.removeCalls === 0`。
   - `files.snapshot()`（破坏性写入前与返回后）字节级完全一致。
   - 订阅监听器与旧 UI 在销毁后收到 **0** 次通知 / 渲染更新（`subscriberCallsAfterDestroy === 0`、`uiRenderCallsAfterDestroy === 0`）。
   - 同 `storageDomain` 新建正式装配实例 `freshBundle` 初始化为 `FROZEN` 后执行 `recoverStandard()` 返回 `RECOVERED_VALID`（`save.kind === 'VALID'`），`persistence.status === 'READY'`、`gold === '300'`，并能正常发起后续 `BUY`（`gold === '290'`）。

## 3. 全套时序核验结果

执行 `node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs`（证据：[node-fe-003-r1.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-003-r1.log)）：

- **总计**：`13/13` PASS（含 `FE-003-R1-05 Destroy Lifecycle Timing & Snapshot Verification` 全部 3 个 test block、Cases 1–8 + **Case 4B**，退出码 `0`）。
- R1 原 P15 Chrome 销毁边界用例在 `verify-fe003-chrome-persistence.mjs` 中同步回归 **PASS**（见 [chrome-fe003-25.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/chrome-fe003-25.log)）。
- 不修改 BE-009 后端接口，不把 `RecoveryOwner` 取消能力泛化至 `initialize`、`beginEpoch` 或普通 `commit`。
