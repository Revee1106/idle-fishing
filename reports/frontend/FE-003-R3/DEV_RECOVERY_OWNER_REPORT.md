# DEV_RECOVERY_OWNER_REPORT — R3-02 开发入口 RecoveryOwner 语义验证与修复报告

## 1. 问题核实与源码对比

- 涉及文件：`apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts`。
- 正式入口对比（`apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts:118`）：
  - 正式入口已绑定：`recoveryOwner: { isDestroyed: () => this.destroyedFlag || bundle.controller.isDestroyed() }`。
- 开发入口修复前（`Fe003DevBootEntry.ts:220`）：
  - 仅绑定 `recoveryOwner: { isDestroyed: () => this.destroyedFlag }`，且 `createBoundController()` 既用于 `primary` 也用于 `createSecondaryInstance()` 生成的多个 secondary controller。
  - 这导致两类语义偏差：
    1. 当场景组件仍存活（`this.destroyedFlag === false`）而单独销毁 primary 或 secondary 控制器（`ctrl.destroy()`）时，`recoveryOwner.isDestroyed()` 仍返回 `false`，BE-009 `ThreeSlotSaveRepository.recover()` 在等锁期间或扫描后写前无法感知控制器已销毁，继续执行磁盘写入并返回 `RECOVERED_VALID`。
    2. 当调用 `destroyPrimaryEntry()`（将 `this.destroyedFlag = true`）而场景组件与 secondary controller 仍存活时，secondary controller 会被错误的组件级 `this.destroyedFlag` 误判为已销毁。

## 2. RED 基线复现（真实 Chrome + 实际 `Fe003DevBootEntry` 装配）

执行命令：`node tests/frontend/fe-003-r3/verify-fe003-r3-dev-recovery-owner.mjs --mode=red`（针对未修改前的 `web-mobile-fe003-dev` 产物与原有 `__FE003_DEV_HARNESS__` API）。

原始证据：`reports/frontend/FE-003-R3/evidence/red/r3-02-red-chrome.json`。

- `redLock`（`sec` 在等待真实 `navigator.locks` 期间调用 `sec.destroy()`，组件存活）：
  - `secDestroyedAfterDestroy: true`
  - 实际 `recRes.outcome`: `"RECOVERED_VALID"`（预期应为 `"CANCELLED_DESTROYED"`）
  - `hadTxBefore: true` → `hasTxAfter: false`、`diskUnchanged: false`（磁盘发生实际写入与删除）。
- `redScan`（`sec` 在 `save_slot_2.json` `read` `PAUSE_AFTER` 暂停窗口即 scan 结束、首次 mutation 前调用 `sec.destroy()`，组件存活）：
  - 实际 `recRes.outcome`: `"RECOVERED_VALID"`（预期应为 `"CANCELLED_DESTROYED"`）
  - `hadTxBefore: true` → `hasTxAfter: false`、`diskUnchanged: false`。

缺陷确证复现。

## 3. 最小修复

在 `Fe003DevBootEntry.ts` 中：
1. 增加 `private componentDestroyed = false;` 并在 `onDestroy()` 中同时置 `this.componentDestroyed = true; this.destroyedFlag = true;`。
2. `createBoundController(isPrimary = false)` 捕获各自创建的 `ctrl` 实例：
   ```ts
   recoveryOwner: {
     isDestroyed: () =>
       this.componentDestroyed || (isPrimary && this.destroyedFlag) || ctrl.isDestroyed(),
   }
   ```
3. `primary` 调用 `createBoundController(true)`，`createSecondaryInstance()` 调用 `createBoundController(false)`。
4. 在 `createPassThroughFaultFilePort` 与 `__FE003_DEV_HARNESS__` 中补充最小测试观测接口（`getFileIoCounts`、`isComponentAlive`、`isPrimaryControllerDestroyed`、`destroyPrimaryControllerOnly`、`subscribePrimary` 及 secondary 的 `subscribe`/`confirmCorruptMarkerRecovery`）。
5. 严格遵守边界：未修改 BE-009 `RecoveryOwner` 契约，未将取消语义扩展到 `initialize`、普通 `commit`、`delete` 或 `startNewGame`，未修改 `FormalGameBootEntry.ts`。

## 4. GREEN 验证结果（真实 Chrome + 实际 `Fe003DevBootEntry` 装配）

执行命令：`node tests/frontend/fe-003-r3/verify-fe003-r3-dev-recovery-owner.mjs --mode=green`。

原始证据：`reports/frontend/FE-003-R3/evidence/green/r3-02-green-chrome.json`、`reports/frontend/FE-003-R3/evidence/green/logs/H03-r3-02-dev-recovery-owner.log`。

| 验收项 | 覆盖场景 | 实测结果 |
|---|---|---|
| `g1_primary_destroy_while_component_alive_cancels_pre_mutation` | 组件存活时 `destroyPrimaryControllerOnly()` 在 scan 后写前触发：`CANCELLED_DESTROYED`、`mutationStarted=false`、`writeDelta=0`、`removeDelta=0`、`diskUnchanged=true`、`notificationsAfterDestroy=0` | PASS |
| `g1_fresh_instance_takes_over_and_buys_after_primary_cancel` | 同域新实例接管恢复并继续 `BUY`：初始 `FROZEN` → `RECOVERED_VALID` → `READY` → `BUY` 后 `gold=280` | PASS |
| `g2_secondary_destroy_waiting_for_lock_cancels_with_zero_io` | secondary 等 `navigator.locks` 锁期间 `sec1.destroy()`（组件存活）：`CANCELLED_DESTROYED`、`mutationStarted=false`、0 写/删、快照不变、0 迟到通知 | PASS |
| `g2_sibling_and_primary_unaffected_by_secondary_destroy` | `sec1` 销毁后 `primary` 与 `sec2` 仍存活且 `sec2` 正常恢复并 `BUY`（`gold=280`） | PASS |
| `g3_secondary_destroy_after_scan_before_mutation_cancels_cleanly` | secondary 在 scan 后首次 mutation 前 `sec1.destroy()`：`CANCELLED_DESTROYED`、`mutationStarted=false`、0 写/删、快照不变、0 迟到通知 | PASS |
| `g3_secondary_unaffected_by_primary_entry_destroy` | `destroyPrimaryEntry()` 后仍存活的 `sec2` 不受影响，正常恢复并 `BUY`（`gold=280`） | PASS |
| `g4_destroy_after_first_mutation_completes_safely_with_zero_late_ui_updates` | 首次写入后（`PAUSE_AFTER` write）销毁控制器：`COMPLETED_AFTER_DESTROY`、`mutationStarted=true`、`result.kind=VALID`、`lateNotifications=0`、`save_tx_state.json` 已清理、新实例 `READY` 并 `BUY` 到 `280` | PASS |
| `zero_chrome_console_or_page_errors` | 全流程 Chrome console/page error 计数为 0 | PASS |

同时已复跑归档 `512f0f66...` 原 `obs05-lifecycle.mjs`（18/18 PASS）及原有 `verify-fe003-chrome-persistence.mjs`（25/25 PASS）、`verify-fe003-r1-chrome.mjs`（7/7 PASS），正式入口与历史生命周期回归全部无退化。
