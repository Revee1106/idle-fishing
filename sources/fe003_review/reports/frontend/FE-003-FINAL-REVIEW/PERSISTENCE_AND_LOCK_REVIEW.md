# PERSISTENCE_AND_LOCK_REVIEW（R1-04 / 三槽持久化 / Web Locks 独立复核）

- 被审候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 复核对象：冻结 BE-009 `ThreeSlotSaveRepository`（经 `runtime-dist` 原样引入，未改一行）+ `createWebSaveDomainLock` + 真实 `WebIndexedDbFilePort`
- 结论：**PASS**（R1-04 关闭成立；2 项非阻断观察见 §6）

## 1. 锁实现（`packages/game-application/src/save-domain-lock.ts`，BE-009 冻结代码）

```ts
return { run(domain, task) {
  return manager.request(`idle-fishing:save:${domain}`, { mode: 'exclusive' }, lock => {
    if (!lock) return Promise.reject(new Error('Web Locks did not grant exclusive ownership'));
    return task();
  });
} };
```

- 使用真实 `navigator.locks.request(..., {mode:'exclusive'}, ...)`：**同源跨标签页**互斥由浏览器保证，`lock === null` 视为失败（fail-closed），不是内存信号量。
- 锁名按 `storageDomain` 参数化（`idle-fishing:save:<domain>`），域间不互斥、域内串行 —— 与 DEC-04"域/lock 1:1"一致。
- `createWebSaveDomainLock(undefined)` 返回 `undefined`；`FormalGameBootEntry` 在 `navigator.locks` 缺失时得到 `lock = null` ⇒ 装配层报 `SAVE_DOMAIN_LOCK_UNAVAILABLE` 并停在 `PRODUCTION_UNBOUND`（Chrome 用例 `P13_8_missing_web_locks_fail_closed` PASS）。
- **无内存锁替代**：`SingleWriterSaveCoordinator.ts`（FE-002 时代的进程内协调器）被显式列入 `FORBIDDEN_FORMAL_MODULES`/`FORBIDDEN_FORMAL_MARKERS`，正式包与 `web-mobile-fe003-dev` 的审计均要求其出现数为 0（本轮审计 PASS）。WeChat 侧固定 `lock = null`，不伪造可靠锁（DEC-03）。
- 备注：BE-009 自身注释声明"浏览器双标签 Web Locks 验证 NOT_RUN"；本候选在 FE 层用真实 Chrome 双标签闭环，等于补齐了该平台级空白（仅限 Web）。

## 2. 真实在途关闭 + 锁移交（R1-04，本轮独立复跑）

命令：`node tests/frontend/fe-003-r1/verify-fe003-r1-chrome.mjs --out-dir=<evidence>` → **7/7 PASS**，`zero_console_or_page_errors` PASS（`errorCount=0`）。
证据：`evidence/stage-e/r1-chrome/fe003-r1-chrome-report.json`（含 3 张截图）、`evidence/stage-e/H02-r1-7.log`。

### 2.1 场景 1：`PAUSE_BEFORE write save_slot_1.json`（槽写入前真在途关闭）

- 关闭前锁状态：Tab A 持有 `idle-fishing:save:dev.fe003.r1.tx.preslot`（`mode:exclusive`）；Tab B 同域请求**处于 pending**（`pendingB` 列出 B 的 clientId）。
- Tab A 在暂停点被关闭后，Tab B 拿到锁并读到 `persistence: FROZEN, reason: PENDING_RECOVERY_REQUIRED, confirmedFloor: 1, backupRevision: 1`，文件包含 `save_tx_state.json`。
- Tab B `recoverStandard()` → `RECOVERED_VALID`；`persistence: READY`，`gold: 300`（在途 BUY **未**被计入，未被重复扣款），`revision: 7`（物理修订由恢复推进）。
- 随后 Tab B 正常 BUY → `ok:true`，最终 `gold: 290`、`bait: 0→1`、`nextSeq: 2`：整条链路只发生一次扣款。

### 2.2 场景 2：`PAUSE_BEFORE write save_history_meta.json`（历史确认前）

- 同样观测到 A 持锁 + B pending；B 恢复后 `RECOVERED_VALID`，`buyAfterOk=true`。

### 2.3 场景 3：`PAUSE_BEFORE remove save_tx_state.json`（清事务前，历史已确认）

- B 恢复前 `FROZEN(PENDING_RECOVERY_REQUIRED, confirmedFloor: 2)`；恢复后 `RECOVERED_VALID`，`gold: 290`、`bait: 1`（在途 BUY 的效果**恰好一次**被保留），`revision: 8`。
- 恢复后 BUY → `ok:true`，最终 `gold: 280`、`bait: 2`、`nextSeq: 3` ⇒ 无重复扣款、无重复发放。

## 3. 三槽/修订/世代语义（源码 + 运行）

- 物理修订（`persistence.revision`）与业务修订（`stateRevision`）在真实恢复中被观察到单调推进（如 1 → 7/8 → 8/9），与 DESIGN_DISPOSITION §2.3"重开可能推进物理修订"一致；本审核不对其绝对值做断言。
- 世代（`generation`）在同一存档的恢复/接管中保持不变（`1`）；只有在删除+新游戏后才变化（本轮独立探针实测 `1 → 3`，见 `CONTROLLER_LIFECYCLE_REVIEW.md` §4 S5）。
- 恢复结果分类只来自 BE-009（`RECOVERED_VALID` / `FAILED(reason)` / `CANCELLED_DESTROYED` / `COMPLETED_AFTER_DESTROY`），前端不重写分类。
- `save_tx_state.json` 是跨标签页共享的事务标记；恢复成功后必须消失（本次三场景的 `tabBAfterRec.fileKeys` 均不含 `save_tx_state.json`）。

## 4. 写入/删除正确性（源码层）

- `write` 走 `readwrite` 事务 + `tx.oncomplete` 才 resolve；`onerror`/`onabort` 映射 `WRITE_IO_ERROR`/`QUOTA_EXCEEDED`。
- `remove` 同样以 `tx.oncomplete` 结算；`list` 以 `getAllKeys` + `oncomplete` 结算。
- 任何 IO 错误都不会被降级为"空存档"（`read` 的 `count===0` 才返回 `null`），保证"缺失 ≠ 损坏 ≠ 不可用"三态可分。

## 5. 正式入口的零副作用（DEC-05）

Chrome 用例 `R1_02_formal_maingame_zero_prod_db`（本轮复跑 PASS）实测：

```
bindingMode: PRODUCTION_UNBOUND
blockedReasons: ["FORMAL_CONTENT_CONFIG_MISSING (ISS-005: config/rules & config/content not yet delivered)"]
hasProdDb: false
```

即 `MainGame.scene` 在当前状态下：不调用 `initialize()`、不创建 `idle_fishing_prod_v1`、不写入任何槽/世代/标记，且阻断原因**仅** ISS-005（其余端口均已就绪）——与 DEC-05"当所有端口就绪时才可断言 only ISS-005"一致。

## 6. 观察项（非阻断）

- **O-1（浏览器关闭页面时锁的释放语义未在真实进程级关闭中验证）**：本次 3 个场景是"暂停后关闭标签页"，由 CDP 关闭目标页面，锁释放由浏览器按 clientId 处理；未覆盖"进程被强杀/崩溃"时的锁回收。属于平台层行为，建议与 L5/L6 真机阶段一并评估。
- **O-2（Web Locks 缺 `ifAvailable` 的快速失败路径）**：当前 `run()` 为阻塞排队；若某标签页持有锁且长期不释放，其它标签页会一直等待。业务层已有超时/取消路径（`CANCELLED_DESTROYED`、`FROZEN`），但 UI 层未提示"等待他人释放"。属体验问题，非正确性问题。

## 7. 结论

R1-04 主张成立：真实 `WebIndexedDbFilePort` + 真实 `navigator.locks` + 真实 `ThreeSlotSaveRepository` 下，三种真在途关闭窗口都能由第二标签页经恢复闭环接管，且**不产生重复扣款/发放**；正式入口在 ISS-005 缺失时零建库、零写入。**判定：CLOSED**（Web 范围；WeChat 见 `DEFERRED_ITEMS.md`）。
