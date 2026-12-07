# FE-003-R1 真实在途事务关闭与销毁生命周期报告（Persistence & Lifecycle Report）

## 1. R1-04：真实在途事务持锁异常关闭（Chrome CDP 双标签 + 真实 `navigator.locks`）

除保留原 `FE-003` Chrome 25 项（含原 P13-4/5 注入失败后另持锁关页）外，[`verify-fe003-r1-chrome.mjs`](../../../tests/frontend/fe-003-r1/verify-fe003-r1-chrome.mjs) 在隔离测试域（`dev.fe003.r1.tx.*`）通过 `Fe003DevBootEntry` + 真实 `BE-009` `ApplicationApi` + 真实 `ThreeSlotSaveRepository` + 真实 Chrome Web Locks（`idle-fishing:save:<domain>`）实测了 3 个精确物理在途断点（证据：[`evidence/chrome/fe003-r1-chrome-report.json`](evidence/chrome/fe003-r1-chrome-report.json) 与 3 张截图）：

| 用例编号 | 真实在途断点 | 关页前锁观测（`navigator.locks.query`） | Tab B 获锁与恢复状态 | 恢复后资产、物理版本、世代与二次购买验证 |
| --- | --- | --- | --- | --- |
| **R1_04_1** | `save_tx_state.json` 已写入，`PAUSE_BEFORE` `save_slot_1.json` 写入前暂停 | `heldBeforeB` 含 Tab A `clientId` 独占锁 `idle-fishing:save:dev.fe003.r1.tx.preslot`；发起 Tab B 后 `pendingB` 含 Tab B `clientId` 等待中 | `FROZEN(PENDING_RECOVERY_REQUIRED, confirmedFloor="1", backupRevision="1")`，文件键含 `save_tx_state.json`；`recoverStandard()` -> `RECOVERED_VALID` | `gold="300", bait="0", stateRevision="5", persistenceRevision="7", generation="1"`, `epoch` 保持不变，`save_tx_state.json` 已清除；随后 `BUY` 单次扣款后 `gold="290", bait="1", stateRevision="7", persistenceRevision="8"`，零重复扣款 |
| **R1_04_2** | `save_slot_1.json` 已写入，`PAUSE_BEFORE` `save_history_meta.json` 确认完成前暂停 | 同域独占锁 `idle-fishing:save:dev.fe003.r1.tx.afterslot` 由 Tab A 持有、Tab B 处于 `pending` | `FROZEN(PENDING_RECOVERY_REQUIRED, confirmedFloor="1", backupRevision="2")`，文件键含 `save_slot_1.json` 与 `save_tx_state.json`；`recoverStandard()` -> `RECOVERED_VALID` | 采纳已写入新槽位：`gold="290", bait="1", stateRevision="7", persistenceRevision="8", generation="1"`, `epoch` 不变，`save_tx_state.json` 已清除；随后再购 1 份变 `gold="280", bait="2", stateRevision="9", persistenceRevision="9"`，零重复扣款 |
| **R1_04_3** | `save_history_meta.json` 已更新，`PAUSE_BEFORE` 删除 `save_tx_state.json` 前暂停 | 同域独占锁 `idle-fishing:save:dev.fe003.r1.tx.beforeclear` 由 Tab A 持有、Tab B 处于 `pending` | `FROZEN(PENDING_RECOVERY_REQUIRED, confirmedFloor="2", backupRevision="2")`；`recoverStandard()` -> `RECOVERED_VALID` | 幂等清理残余 `save_tx_state.json`：`gold="290", bait="1", stateRevision="7", persistenceRevision="8", generation="1"`, `epoch` 不变；再购后 `gold="280", bait="2", stateRevision="9", persistenceRevision="9"`，无陈旧覆盖 |

> [!NOTE]
> 如 `FE003-OBS-02` 所述，Chrome 标签异常关闭后 Tab B `initialize()` + `recoverStandard()` 会触发 `BE-009` 合成离线会话关闭与恢复，使 `stateRevision`（`1 -> 5` 或 `7`）及 `persistenceRevision`（`1 -> 7` 或 `8`）按 BE-009 正式协议单调推进，测试同时校验 `generation="1"` 与 `epoch` UUID 前后严格一致。

## 2. R1-05：销毁生命周期全部 8 项实际时序验证

除保留原 Chrome `P15` 与 `FE-003` Node 销毁用例外，新增 [`r1-05-destroy-lifecycle.test.ts`](../../../tests/frontend/fe-003-r1/r1-05-destroy-lifecycle.test.ts) 对 `FormalAppController` 与真实 `BE-009` `createPersistentGameApplication` 实测全部 8 个时序点，并对比 `SnapshotTrackedFilePort.snapshot()` 真实文件快照（日志见 [`evidence/node-fe-003-r1.log`](evidence/node-fe-003-r1.log)）：

| 时序点 | 实际触发位置 | 验证结论与磁盘快照观测 |
| --- | --- | --- |
| **1. `initialize` 调用后端前销毁** | 订阅监听到 `initInFlight=true` 立即调 `ctrl1.destroy()` | 返回 `SHELL_DESTROYED`，`backendInitCalls === 0`，`writeCalls === 0`，前后磁盘文件快照完全相等 |
| **2. `initialize` 已进入后端后销毁** | 在 `save_slot_0.json` 写入挂起时调 `ctrl2.destroy()` | `ctrl2` 返回 `SHELL_DESTROYED`、`lateViewUpdates2 === 0`；未泛化取消 `initialize`，后端安全写完 `save_generation.json`/`save_slot_0.json`/`save_history_meta.json` 且无 `save_tx_state.json`；同域新实例接管恢复为 `gold="300"` |
| **3. `recoverSave` 等锁期间销毁** | 另行持锁 `holdLock(domain)`，`recoverStandard()` 等锁时 `destroyed=true; ctrl.destroy()` | `RecoveryOwner` 返回 `CANCELLED_DESTROYED`（`mutationStarted=false`），`writeCalls === 0, removeCalls === 0`，磁盘快照零变化 |
| **4. `recoverSave` 扫描完成、首次持久化修改前销毁** | 第 6 次读（扫描最后一槽）后置 `destroyed=true` | `RecoveryOwner` 返回 `CANCELLED_DESTROYED`（`mutationStarted=false`），`writeCalls === 0, removeCalls === 0`，磁盘快照与恢复前完全一致 |
| **5. `recoverSave` 首次持久化修改已开始后销毁** | `writeHook` 在写入 `save_tx_state.json` 时置 `destroyed=true; ctrl.destroy()` | 按实际 BE-009 契约返回 `COMPLETED_AFTER_DESTROY`（`mutationStarted=true, result.kind="VALID"`），`postDestroySubscriberNotifications === 0`，磁盘完成恢复且清除 `save_tx_state.json`，同域新实例读取 `READY / gold="300"` |
| **6. 普通 `commit` 进入后端后销毁** | `BUY` 写入 `save_slot_*` 挂起时销毁控制器 | 不强行打断已进入三槽事务的提交，磁盘完整落地 `gold="290", bait="1"`；调用方拿到 `SHELL_DESTROYED` 且无销毁后 UI 渲染 |
| **7. 销毁后迟到状态通知与 UI 更新拦截** | 销毁后直接对捕获的 `ApplicationUpdate` 回调推送 `revision="99"`，并再调 `dispatchCommand`/`recoverStandard`/`startNewGame` | `uiRenderCallsAfterDestroy === 0`，所有后续操作被拒绝（`SHELL_DESTROYED` / `CANCELLED_DESTROYED`），`writeCalls === 0` 且磁盘快照零变化 |
| **8. 同域新实例接管** | 案例 2、5、6 均创建同 `storageDomain` 新控制器实例重读验证 | 均干净 `initialize()` 为 `READY`，状态与资产精确吻合上次已安全收尾的持久化状态 |
