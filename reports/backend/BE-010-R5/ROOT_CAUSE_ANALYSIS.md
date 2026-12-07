# BE-010-R5-A1 · 根因分析报告（PROVISIONAL）

- **阶段状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`（初步设计，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`（`§2` 独立复审原始材料读取与 `§4` 原始探针复跑登记为 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（实际源码提交 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **证据口径**：本报告的源码定位直接来自固定 R4 源码；实测复现数据全部来自本阶段在独立临时工作区运行的 `NEW_DESIGN_PROBE`（[design-probes-a1.test.ts](evidence/design-probes-a1/design-probes-a1.test.ts)、[design-probes-a1.log](evidence/design-probes-a1/design-probes-a1.log)），**未冒充 Gemini 原始独立探针（`GEMINI_ORIGINAL_PROBE`）**。凡依赖缺失 Gemini R4 原始报告才能最终闭合的结论，均标为 **PROVISIONAL**。

---

## 1. 总览：两个 P1 缺陷的共同系统性本质

固定 R4 候选源码（`packages/game-application/src/application.ts` 与 `ad-time.ts`）把“游戏时间”拆成了两套缺乏统一坐标不变量的状态机，同时把“平台可见性生命周期”过早折叠进面向用户的三态 `runStateValue` 与通知期短路判断中：

1. **BE10-R4-QA-01（P1）根因**：存在**两套各自独立演化、互相不知情的前台时间锚点**：
   - 业务推进锚点：`GameApplication.anchorLogicalMs` / `GameApplication.anchorMonoMs`（由 `resetWorldAnchor()` 与 `sampleClock()` 维护）。
   - 广告接收时间证据：`AdTimeEvidence.active` / `AdTimeEvidence.anchors` / `AdTimeEvidence.suspended` / `AdTimeEvidence.away`（由 `adTime.hide()`、`adTime.show()`、`resumeAdTime()`、`mapReceipt()` 维护）。
   - 当异步落盘（`beginEpoch` / `commit` / `advanceOffline` / `concludeAdsOnRecovery` / `upgradeSaveConfiguration`）跨越多个 `await` 时，或当 `HIDE` 失败后 `SHOW` 从非 `formalSave` / `RUNNING` 分支恢复时，`resetWorldAnchor()` 无条件将滞后的 `this.state.cursorMs`（或跨 IO 前的逻辑游标）重新绑定到当前（或不同采样时刻的）`monotonicNowMs`，**永久丢弃 IO/后台等待期间已经流逝的单调时间**；而 `AdTimeEvidence` 却通过 `initialMono`、`adBasis` 或 `suspended` 忠实向前投影至真实逻辑时刻。结果就是：**业务推进坐标停留在过去，广告证据坐标前进到真实当下**；同一系统对“现在是几点”给出了两个相差 $3\text{s}\sim 65\text{s}$ 的答案。随后发起的新广告 `createdAt = state.cursorMs` 落在过去，`expiresAt = createdAt + 60000` 提前过期，导致合法回调被判 `AD_EXPIRED`。

2. **BE10-R4-QA-02（P1）根因**：存在**通知期短路 + 异步恢复尾部抢先落入孤立 `BACKGROUND` 状态**：
   - 在 `onHide()` 通知入口（`application.ts:1287-1292`），只要**通知瞬间** `this.runStateValue === 'OFFLINE_SETTLING'`，就直接把入队任务硬编码成空操作 `async () => ({ ok: true, data: undefined })`，放弃了“FIFO 执行时重新检查实时状态”的权利。
   - 在 `restoreForeground()` 尾部（`application.ts:1504-1516`），`delete final.offline` 与 `final.reports[id]` 已经提交落盘；之后因为 `!this.foreground`，L1514 将 `this.runStateValue` 设为 `'BACKGROUND'`，而之前排队的 `hideTask` 已被通知期替换成空操作，因此**没有任何任务去为紧随其后的后台区间创建新的 `offline` 会话**。
   - 进一步审计还发现一条同源衍生路径（`R5-AUDIT-01`）：当 `HIDE` 在 `upgradeSaveConfiguration()`（`MIGRATING`，L1512/L1524）提交期间到达时，虽然 `onHide()` 未短路、确实排入了 `hideTask()`，但 `restoreForeground()` 在 L1514 抢先将 `runStateValue` 设为 `'BACKGROUND'`，导致随后出队的 `hideTask()` 在 L1298 命中 `if (this.runStateValue !== 'RUNNING') return fail('NO_CHANGE', ...)` 并提前退出，造成完全相同的孤立终态：`runStateValue === 'BACKGROUND'` 且 `state.offline === undefined`。
   - 这段孤立的后台区间没有任何结算责任归属。下一次 `onShow()` 进入 `restoreForeground(false)`（`synthesize === false`）时，因为 `!state.offline`（L1445），直接跳过离线/世界补算分支，再次调用 `resetWorldAnchor(mono)` 把滞后的 `state.cursorMs` 绑到新 `mono`，而 `resumeAdTime` 把 `suspended` 向前投影了 65s——再次制造 `QA-01` 的坐标撕裂，使新广告 100ms 即失败为 `AD_EXPIRED`。

---

## 2. BE10-R4-QA-01 逐点源码证据链

| 场景 / 探针 | 固定 R4 源码精确位置 | 失步机制（源码行为） | 实测 `NEW_DESIGN_PROBE` 结果（`1f45ee0`） |
|---|---|---|---|
| **IND-A1 / DP-A1**<br>`recoverSave` 最终报告提交推进 3,000ms | `application.ts:1476-1516`<br>`application.ts:237-240` | L1476–1483 在 `WORLD_ONLY` 前采样 `finishedMono`/`finishedWall` 构造 `adBasis = { logical: worldAtSample, mono: finishedMono, wall: finishedWall }`。随后经历 `WORLD_ONLY` 提交、最终报告 `commitCandidate(final)`（L1508，barrier 内推进 3,000ms）、`concludeAdsOnRecovery()`（L1510）、`upgradeSaveConfiguration()`（L1512）。到达 L1515 时，L1515 调用 `this.resetWorldAnchor()`（默认 `mono = clock.monotonicNowMs()`，即**barrier 后**的 6000），将 `anchorLogicalMs = final.cursorMs`（**barrier 前**的 `1700000003000`）绑定到 `anchorMonoMs = 6000`；而 L1516 `this.resumeAdTime(notification, adBasis)` 把 `adBasis`（`mono=3000, logical=1700000003000`）向前投影到 `mono=6000` 得到 `AdTimeEvidence.active.logical = 1700000006000`。两者永久失步 3,000ms。 | **RED (`DP-A1`)**：`trueLogicalAtBegin = 1700000006000`，`createdAt = 1700000003000`（`lagMs = 3000`），`expiresAt = 1700000063000`。58,000ms 后（真实经过仅 58s，本应在 60s 窗口内）收到回调 `receiptWall = 1700000064000`，映射得 `1700000064000 > expiresAt` → `FAILED (AD_EXPIRED)`。 |
| **IND-A2 / DP-A2**<br>普通 `onShow` 最终报告提交推进 65,000ms | `application.ts:1515-1516`<br>`application.ts:237-240, 269-271` | 同上。`restoreForeground` 在最终报告提交 barrier 内经过 65,000ms。`resetWorldAnchor()` 把 `final.cursorMs`（`1700000002000`）绑到 `mono = 67000`；`resumeAdTime` 把 `adBasis` 从 `mono = 2000` 投影至 `mono = 67000` 得到 `active.logical = 1700000067000`。此后 `sampleClock()` 计算 `target = 1700000002000 + (67000 - 67000) = 1700000002000`，新广告 `createdAt = 1700000002000`，100ms 后 `mapReceipt` 算得 `1700000067100 > 1700000062000`。 | **RED (`DP-A2`)**：`trueLogicalAtBegin = 1700000067000`，`createdAt = 1700000002000`（`lagMs = 65000`），`expiresAt = 1700000062000`。100ms 后完成（`receiptWall = 1700000067100`）→ `FAILED (AD_EXPIRED)`。 |
| **IND-A3 / DP-A3**<br>自定义端口 HIDE 失败后经过 65,000ms 再 SHOW | `application.ts:1372-1376`<br>（及同路径 `1390-1395`） | `formalSave === null` 时：`onHide()` 在同步阶段已调用 `adTime.hide()`（L1285），关闭 `active` 并把旧 `active` 保留在 `adTime.suspended`（`ad-time.ts:122`）。随后 `hideTask()` 因 `CLOCK_ERROR`（或存储错误）失败，未创建 `state.offline`，`runStateValue` 仍为 `'RUNNING'`（或未清理的 `'BACKGROUND'`）。经过 65,000ms 后调用 `onShow()`，`showTask()` 进入 L1372–1376（或 L1390–1395）：L1374（L1392）调用 `this.resetWorldAnchor()`，将滞后的 `state.cursorMs`（`1700000000000`）绑到 `mono = 65000`；紧接着 L1375（L1393）调用 `this.resumeAdTime(notification)`，`AdTimeEvidence.resume()` 使用 `this.suspended` 向前投影 65,000ms 至 `1700000065000`。 | **RED (`DP-A3`)**：`trueLogicalAtBegin = 1700000065000`，`createdAt = 1700000000000`（`lagMs = 65000`），`expiresAt = 1700000060000`。100ms 后完成（`receiptWall = 1700000065100`）→ `FAILED (AD_EXPIRED)`。 |
| **IND-A4 / DP-A4**<br>新开局首次提交推进 65,000ms | `application.ts:575-631` | `createGameRecord` 在 `beginEpoch` 之前采样 `initialMono`（L576）和 `at = wallNowMs()`（L577），并将 `cursorMs = at`、`clock.highWaterMs = at` 写入 `initial`。随后经历 `await beginEpoch()`（L581）和 `await save.commit(initial, null)`（L601，耗时 65,000ms）。提交返回后，L630 调用 `this.resetWorldAnchor()`（以**提交后**的 `mono = 65000` 绑定**提交前**的 `initial.cursorMs = 1700000000000`）；而 L631 调用 `this.resumeAdTime(notification, { logical: at, mono: initialMono, wall: at })`，从 `initialMono = 0` 投影 65,000ms 到 `1700000065000`。 | **RED (`DP-A4`)**：`trueLogicalAtBegin = 1700000065000`，`createdAt = 1700000000000`（`lagMs = 65000`），`expiresAt = 1700000060000`。100ms 后完成（`receiptWall = 1700000065100`）→ `FAILED (AD_EXPIRED)`。 |

### 源码审计补充发现的同类隐患（PROVISIONAL）

- **`R5-AUDIT-03`（`application.ts:557`）**：`adoptLoaded()` 在同进程同身份恢复路径下（`this.identityValue?.epoch === nextIdentity.epoch && generation === ...`）仅保留 `adTime` 内存证据，但 L557 仍无条件执行 `this.resetWorldAnchor()`。虽然在 `formalSave` 下后续会调用 `restoreForeground(true)`，但在自定义 `SaveRepository`（`formalSave === null`）经 `recoverSave` 恢复时，L1613 `if (this.formalSave)` 不执行，于是 `adoptLoaded()` 的 `resetWorldAnchor()` 会直接破坏自定义端口同进程恢复后的业务单调增量。
- **`R5-AUDIT-04`（`application.ts:1451-1453`）**：`restoreForeground` 的 `!this.state!.offline` 分支在 L1427 采样了 `mono`/`wall`，之后经历 `await concludeAdsOnRecovery()`（L1446）与 `await upgradeSaveConfiguration()`（L1448），再于 L1451 调用 `this.resetWorldAnchor(mono)`，把**当前（可能已由 `concludeAdsOnRecovery -> adResultTask -> advanceConfirmedTo` 推进过的）`state.cursorMs`** 绑定到了**两段 `await` 之前采样的旧 `mono`**！同时 L1452 的 `state.cursorMs === wall` 判断引用的是函数入口局部变量 `const state = this.state`（旧引用）而非 `this.state!`。

---

## 3. BE10-R4-QA-02 逐点源码证据链

| 阶段 / 源码位置 | 固定 R4 源码实际执行顺序 | 结果与失责点 |
|---|---|---|
| **1. HIDE 通知入队**<br>`application.ts:1276-1294` | `onHide()` 先同步更新 `this.adTime.hide(...)`（L1277–1286），关闭 `active`、将 `active` 存为 `suspended`、设置 `away`。随后在 `this.formalSave` 分支（L1287–1292）：设置 `this.foreground = false`；**若此刻 `this.runStateValue === 'OFFLINE_SETTLING'`，L1290 直接入队空函数 `async () => ({ ok: true, data: undefined })`**，而不是入队 `hideTask()`。 | `HIDE` 事件的队列身份被丢弃；队列中只剩一个永远成功、什么都不做的空占位任务，无法在出队时感知 `restoreForeground` 是否已经删除了 `state.offline`。 |
| **2. 最终报告提交 & 状态收尾**<br>`application.ts:1492-1518` | `restoreForeground` 在 L1492–1508 构造并提交 `final`（`reports[id]` 写入，`delete final.offline`）。因为 `HIDE` 是在 `commitCandidate(final)`（L1508）期间才被接收并把 `this.foreground` 置为 `false`，L1487 的 `if (!this.foreground)` 检查**已经过去**。L1508 物理提交成功后，`final.offline` 已永久清除。随后 L1510 `concludeAdsOnRecovery()` 内部因 `!this.foreground` 跳过收尾（若有活动广告则保持 `SHOWING`）；**L1512 却仍然执行 `upgradeSaveConfiguration()`**；最终 L1514 执行 `this.runStateValue = this.foreground ? 'RUNNING' : 'BACKGROUND'`，L1515 调用 `this.resetWorldAnchor()`，L1516 调用 `this.resumeAdTime(notification, adBasis)`（因 `notification !== this.adTime.version` 而被 L143 忽略）。 | 形成孤立状态：`runStateValue === 'BACKGROUND'`、`state.offline === undefined`、`adTime.active === undefined`、`adTime.suspended === active(pre-SHOW1)`、`adTime.away === hide:v`（基于旧 `pre-SHOW1` 锚点，而非 `final.cursorMs`！）。接着空操作任务出队并返回 `{ ok: true }`，**65s 后台区间无任何 `offline` 会话承接**。 |
| **3. 衍生场景：MIGRATING 期间到达的 HIDE (`R5-AUDIT-01` / `DP-B2`)**<br>`application.ts:1512-1514, 1298` | 当 `HIDE` 在 L1512 `upgradeSaveConfiguration()` 期间到达时，`runStateValue` 已在 L1524 被改为 `'MIGRATING'`，因此 `onHide()`（L1289）未将其变为 noop，而是正常入队 `hideTask()`。但 L1512 返回后，L1514 仍把 `this.runStateValue` 设为 `'BACKGROUND'`，随后 `hideTask()` 出队并在 L1298 检测到 `this.runStateValue !== 'RUNNING'` 返回 `NO_CHANGE`！ | 即使 `onHide()` 入队了真实 `hideTask()`，L1514 的越权设态同样扼杀了 `hideTask()`，制造出与 `IND-B1` 完全相同的孤立 `BACKGROUND + offline===undefined` 与 65,500ms 失步。 |
| **4. 衍生顺序违例 (`R5-AUDIT-02`)**<br>`application.ts:1510-1512` | `HIDE` 在最终报告提交期间到达，L1510 `concludeAdsOnRecovery()` 因 `!this.foreground`（L1201）延期处理活动广告；但 L1512 未检查 `this.foreground` 或是否存在待收尾活动广告，直接运行 `upgradeSaveConfiguration(active.data)`。 | 违反 [FINAL_DESIGN_SPEC.md](../BE-010/FINAL_DESIGN_SPEC.md) §2 第 6 条（"旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放命令"）。 |
| **5. 下一次 SHOW 恢复**<br>`application.ts:1368-1370, 1445-1455` | 经过 65,000ms 后调用 `onShow()`，`this.foreground` 恢复为 `true`，`showTask` 调用 `restoreForeground(this.clockFrozen /* false */, notification)`。进入 L1445 `if (!this.state!.offline)`（跳过全部离线补算与世界补算，因为 `synthesize` 为 `false` 且无 `offline`），运行 L1451 `this.resetWorldAnchor(mono)`（把滞后的 `1700000002000` 绑到新 `mono = 67500`）和 L1453 `this.resumeAdTime(notification, undefined)`（从旧 `suspended` 向前投影 65,500ms 至 `1700000067500`）。 | `DP-B1-direct`、`DP-B1-provider`、`DP-B2` 实测全部复现：`midBackgroundOfflineId = null`、`reportsCount = 1`、`createdAt = 1700000002000`、`lagMs = 65500`、`adStatus = FAILED (AD_EXPIRED)`。 |

---

## 4. `NEW_DESIGN_PROBE` 实测对照汇总（`1f45ee0294db8131a9160644ef4409f6498b8119`）

> 下列全部数据均为本阶段在独立临时克隆中执行 `node --test tests/backend/be-010/design-probes-a1.test.ts`（`EXIT_CODE = 1`，`1 pass / 7 fail`）的真实输出，证据类型 `NEW_DESIGN_PROBE`。原 Gemini R4 探针 `IND-A1～A4`、`IND-B1` 当前状态为 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`，将在 R5-A2 补跑。

| Probe ID | 入口 / 屏障条件 | `trueLogicalAtBegin` | 实际 `createdAt` | `lagMs` | 回调逻辑时刻 | 最终状态 / 失败码 | 对照 R4 问题 |
|---|---|---:|---:|---:|---:|---|---|
| `DP-CTRL-1` | direct，0ms 屏障（对照） | `1700000002000` | `1700000002000` | `0` | `1700000002100` | `REWARDED` (`completedAt=1700000002100`) | PASS（基线对照正常） |
| `DP-A1` | direct，`recoverSave` 报告屏障 +3,000ms | `1700000006000` | `1700000003000` | **`3000`** | `1700000064000` (+58s) | `FAILED` / `AD_EXPIRED` | 验证 QA-01 (`IND-A1` 同类根因) |
| `DP-A2` | direct，`onShow` 报告屏障 +65,000ms | `1700000067000` | `1700000002000` | **`65000`** | `1700000067100` (+100ms) | `FAILED` / `AD_EXPIRED` | 验证 QA-01 (`IND-A2` 同类根因) |
| `DP-A3` | custom save port，HIDE 失败后 +65,000ms SHOW | `1700000065000` | `1700000000000` | **`65000`** | `1700000065100` (+100ms) | `FAILED` / `AD_EXPIRED` | 验证 QA-01 (`IND-A3` 同类根因) |
| `DP-A4` | direct，新开局首提交屏障 +65,000ms | `1700000065000` | `1700000000000` | **`65000`** | `1700000065100` (+100ms) | `FAILED` / `AD_EXPIRED` | 验证 QA-01 (`IND-A4` 同类根因) |
| `DP-B1-direct` | direct，报告提交中 HIDE +65,000ms 后台 | `1700000067500` | `1700000002000` | **`65500`** | `1700000067600` (+100ms) | `FAILED` / `AD_EXPIRED` (`offline=null`) | 验证 QA-02 (`IND-B1` 同类根因) |
| `DP-B1-provider` | provider，报告提交中 HIDE +65,000ms 后台 | `1700000067500` | `1700000002000` | **`65500`** | `1700000067600` (+100ms) | `FAILED` / `AD_EXPIRED` (`offline=null`) | 验证 QA-02 (`IND-B1` 同类根因) |
| `DP-B2` | direct，`MIGRATING` 尾部 HIDE +65,000ms 后台 | `1700000067500` | `1700000002000` | **`65500`** | `1700000067600` (+100ms) | `FAILED` / `AD_EXPIRED` (`hide2=NO_CHANGE`) | 验证 `R5-AUDIT-01`（QA-02 同源派生） |

---

## 5. R5 收口方向（PROVISIONAL）

禁止局部补丁（如单独修改 4 处 `resetWorldAnchor()` 参数），必须同时完成两项架构收口：
1. **统一逻辑时间坐标（见 [PROPOSED_TIME_MODEL.md](PROPOSED_TIME_MODEL.md)）**：消除 `anchorLogicalMs/anchorMonoMs` 与 `AdTimeEvidence.active` 的双轨制，建立单一可信时间基座（区分 `PROVEN_FOREGROUND`、`BACKGROUND_AWAY`、`UNPROVEN_CURSOR_ONLY`），使 `sampleClock()` 与 `mapReceipt()` 共享完全一致的 `(logical, mono)` 原点。
2. **显式生命周期状态机与结算责任（见 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md)）**：消除 `onHide()` 通知期 `NOOP` 短路及 `restoreForeground()` 尾部的无条件 `BACKGROUND` 抢占，使每个合法后台区间都通过 FIFO 队列实际执行时重检得到明确的 `offline` 会话结算责任。
