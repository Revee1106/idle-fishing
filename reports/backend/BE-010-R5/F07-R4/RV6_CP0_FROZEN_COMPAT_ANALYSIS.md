# BE-010-R5-A2-F07-R4 · RV6 CP0 冻结兼容性分析（RV5-P1-01 专项）

- 任务：`BE-010-R5-A2-F07-R4`（RV6 系统性整改，CP0）。
- 授权事件：`BE-010-F07-R4-RV6-SYSTEMATIC-REWORK-OWNER-AUTH-01`（归档 `f3225d2`，接手 `7f260cd`）。
- 分析依据（固定、只读）：R4 生产源码 `5d380120cdb4b39801c2265f0858feb801f1a508`；冻结测试 `tests/backend/be-010/r4-time-evidence.test.ts`（Blob `6dc2e59baf8ea271df3d0b0c98671facb6fcba73`）；`packages/game-application/src/application.ts`（Blob `79d7ecab9c590742f37fd86aad2f8c4fdc79197d`）；候选模型 `b1531e9`（当前树，治理提交之外无差异）。
- 结论先行：RV5-P1-01 指出的“候选把同进程 RECOVER 一律视为 RECOVERY_TAIL”与原冻结测试**可以通过责任分类精确共存**；不需要修改冻结规则、原测试或产品语义，也不需要在 CP0 触发 `OWNER_DECISION_REQUIRED`。条件是设计必须按 §3 的分类选择责任，而不是全称禁用合成。该结论需在 CP1 以模型场景逐条证明（尤其 :213–232 的 claim 接管路径）。

## 1. 冻结源码的关键行为（实际读取）

### 1.1 `hideTask`（`application.ts:1296–1325`）

1. 仅在 `RUNNING` 且 persistence gate 通过时执行。
2. `sampleClock()` 采样本步的 monotonic/wall；样本非法时返回 `CLOCK_ERROR`，**不**建档、不消费通知责任。
3. `runAdvance()`（正式 ONLINE 推进）后，若仍无 `offline`，调用 `openOffline(current, config, {mono, wall})`：`startedAt = cursorMs`（不是 wall），`deadline = startedAt + allowance`，`id = epoch:offline:nextObjectSeq`。
4. `commitCandidate(session)` 物理提交；提交失败 → persistence `FROZEN`，内存 committed state 仍为失败前的已确认快照（无 offline），通知责任不再继续。
5. 成功后才 `BACKGROUND` 发布。

### 1.2 `restoreForeground(synthesize)`（`application.ts:1418–1530`）

1. 严格恢复门禁：`wall >= highWaterMs`，样本必须为安全整数；失败 → `ERROR` + `clockFrozen`，`CLOCK_ERROR`。
2. **合成分支**：`if (!state.offline && synthesize && wall > state.cursorMs)` → `openOffline(deepCopy(state), config, {mono, wall})` + `commitCandidate`。该分支位于任何可见性检查之前。
3. 有 offline 时：`OFFLINE_SETTLING`；首次锁 `target = min(wall, deadline)` 并提交；`advanceOffline('OFFLINE', target)`；若 `!foreground` → `BACKGROUND`（保留会话与已锁 target，不新建报告）。
4. 可见且继续：`ADV_WORLD`→`FINAL`（报告候选、删除 offline）→`commitCandidate(final)`；无论提交结果如何，之后 `concludeAdsOnRecovery`、`upgradeSaveConfiguration`、按 `foreground` 发布 `RUNNING/BACKGROUND`。
5. 提交 final 之前发生 HIDE：保留原会话；下次可见恢复继续结算（LIFE-T01/T03：一份报告、`pausedMs=6000`、`endedAt=+15000`）。

### 1.3 `recoverSave` → `recoverTask`（`application.ts:1563–1660`）

1. 仅在 persistence `FROZEN` 时受理；`recover()` 返回 `RECOVERED_VALID` 后 `adoptLoaded`，随后（formal）调用 `restoreForeground(true)`。
2. `restoreForeground(true)` 的合成分支（1.2-2）在**同进程恢复**中真实存在；冻结测试显式依赖它（见 §2）。
3. 时钟拒绝（`CLOCK_ERROR`）保留已确认 floor 与诊断，允许时钟纠正后重试同一恢复（BE-009-D01）。

### 1.4 关键不变量（冻结）

- 已确认 `offline.target` 一次性锁定、不可改值（`save-validation.ts:518–526`）；`settledUntil <= min(target, deadline)`；OFFLINE 不越 target。
- `cursor` 可以合法超过 `deadline`；`lostMs = max(0, cursor - deadline)`（`save-validation.ts:123–134`）。不存在 `cursor <= deadline` 的冻结约束。
- 报告身份 `epoch:report:n` 由 `epoch:offline:n` 派生，`nextObjectSeq` 独立原子递增；已确认报告不可回滚、不可重复结算。
- 新档只能由已确认 DELETED 或 EMPTY 初始化；新 epoch 清空 reports/quota/序列/广告内存态。

## 2. 原冻结测试的实际断言（必须保留的行为）

### 2.1 `r4-time-evidence.test.ts:213–232`（direct/provider 各一）

- `advance(1000)` → `failWrite()` → `notify('HIDE')`：断言 persistence `FROZEN`，且**已确认槽位 `offline === undefined`**（建档物理提交失败，未落盘）。
- `notify('SHOW')` → `hold(state => state.offline !== undefined)` → `advance(5000)` → `recoverSave(STANDARD)`。
- 断言恢复路径**实际产生 offline 候选**（`gate.reached` 仅在 offline 出现时触发），随后投递回调、`RECOVERED_VALID`，`check(w, clock.wall)` 通过。

⇒ 这是“真实 HIDE 已通知、离线建档未落盘、存储恢复且可见”的场景（分类 E）。冻结契约要求同进程恢复**接管该未完成建档**并建立离线会话；把此场景归入 RECOVERY_TAIL 会让 `state.offline` 永不出现，原测试超时失败。

### 2.2 `r4-time-evidence.test.ts:298–329`（realHide × offset −1/0/+1）

- `realHide=true`：HIDE 先成功（offline 已确认），随后 `failWrite()`，SHOW 触发锁 target 的提交失败 → `FROZEN`，`failed.ok === false`。57s 后 `recoverSave`；`hold(state => state.offline === undefined && reports > 0)` 在 final 提交屏障触发；断言恢复候选 `ads.request.status === 'SHOWING'`，`persisted.offline` 存在（屏障前的已确认快照），随后按 `expiresAt ± offset` 投递回调并 `RECOVERED_VALID`。
- `realHide=false`：无 HIDE，`tick()` 写盘失败 → `FROZEN`；57s 后 `recoverSave`，同样在 final 屏障触发并断言 `persisted.offline` 存在。

⇒ `realHide=true` 属于分类 A（已有合法 offline session，恢复继续结算，target 已锁或待锁）；`realHide=false` 属于分类 F（普通在线写盘失败后的恢复，前台仍在）。两者都依赖“无 offline 时按冻结合成路径建立会话”。全称“同进程 RECOVER 不得合成 offline”会让 `realHide=false` 与 :213–232 失败。

### 2.3 `r4-time-evidence.test.ts:333–…`（second HIDE at final report commit）

- 在 final 报告提交屏障（`offline === undefined && reports > 0`）中投递已登记回调/第二次 HIDE；断言已登记 receipt 不被丢弃、恢复成功。
- 属于分类 C 的边界：final 已确认（或即将确认）但尚未建立合法 RUNNING；恢复尾必须以 WORLD_ONLY 接管，已登记回调按冻结规则仲裁。

### 2.4 BE-009 `application.test.ts:93–125`（LIFE-T01/T03）

- 第一次 SHOW=起点+6000ms 锁定 target；结算中 HIDE；第二次 SHOW=起点+15000ms；断言一份报告、`pausedMs=6000`、`endedAt=起点+15000`。
- 属于分类 A：已确认 offline 存在时，一次锁定、OFFLINE 不越 target、其余 WORLD_ONLY；RECOVERY_TAIL 不得干预已有 offline 的合法结算。

## 3. 恢复责任分类表（设计级，CP0 建立）

区分维度：已确认物理快照中是否存在 offline / 已确认 final 报告；内存中是否存在未消费 HIDE claim、pendingFinal、tail；当前可见性与通知版本；进程是否重启。

| 分类 | 场景 | 已确认快照 | 同进程内存证据 | 责任与行为 | 冻结依据 |
|---|---|---|---|---|---|
| A | final 未确认，原 offline 仍有效 | offline 存在（target 已锁或未锁） | claim 可能已消费 | 恢复/继续结算原 offline；一次锁 target；OFFLINE≤target；隐藏时保留会话；不得新建第二会话 | 1.2-3、LIFE-T01/T03 |
| B | final 确定失败或不确定且未落盘 | offline 存在（final 提交失败不改快照） | pendingFinal 结果已定 | 按旧快照恢复原 offline；报告未确认不得视为存在；允许时钟纠正后重试 | 1.3、:298–329 |
| C | final 已确认，但尚未建立合法 RUNNING | 无 offline；已有对应 final 报告 | **不得**存在未消费的未建档 HIDE claim；同进程 tail 可存在 | `RECOVERY_TAIL`：仅 WORLD_ONLY 推进并持久化；不建 offline、不发额度/收益、不出第二报告；新 HIDE 只有在合法 RUNNING 后建会话 | `POST_FINAL_COMMITTED` / MR3 |
| D | final 不确定提交经 recoverSave 确认采纳 | 采纳后快照含 final 报告 | 同 C | 同 C（tail.reason=`UNCERTAIN_ADOPTED`）；不得因采纳而合成 offline | MR3-P1-01、Codex FC-T05 |
| E | 真实 HIDE 已发生，离线建档写盘失败 | 无 offline、无 final 报告 | 未消费 HIDE claim 存活；通知版本可核验 | **claim 接管**：按该 HIDE 的同一次建档意图重建 offline（`startedAt=C`、原 allowance/deadline 公式、同一 `nextObjectSeq` 意图）；不产生第二次额度；可见性/恢复入口仍须过严格 wall 门禁 | `:213–232`、`hideTask` 1.1 |
| F | 普通在线写盘失败后的恢复（无 HIDE） | 可能无 offline、无 final 报告 | 无 HIDE claim；前台/可见证据 | 冻结合成路径：`wall > cursor` 且无已确认 final 尾时建立 offline 并结算；不得在已有 final 报告的 C/D 场景复用本路径 | `:298–329 realHide=false`、1.2-2 |
| G | 已合法恢复 RUNNING 后发生新的 HIDE | 与当前快照一致 | 无 tail/pendingFinal | 正常 `openOffline`（新会话、新额度），提交后 BACKGROUND；仅在该边界之后允许新额度 | frozen `hideTask` |
| H | 进程重启 / 冷启动 | 可能是 A/B/C 任一持久形态 | 内存证据丢失（tail/claim 不可依赖） | 按冻结 `synth='COLD'` 合成规则；C/D 的“同进程尾”不可恢复 → 属于负责人已接受的**特殊跨重启限制**，不扩展为严格保证 | 1.2-2、ACCEPTED_LIMITATION |

### 3.1 分类判别器（写进 CP1 设计/模型的最低要求）

同一进程恢复（`RECOVERED_VALID` 后）按下列顺序判定，禁止只按“是否有 offline”二元分支：

1. 已确认快照含 final 报告（含本次采纳的 UNCERTAIN final）且无未消费的未建档 HIDE claim → **C/D（tail）**。
2. 已确认快照无 final 报告，且存在未消费 HIDE claim（E）→ **E（claim 接管建档）**；可见/隐藏均可建立，但必须复用该 claim 的同一建档意图，不得新增额度。
3. 已确认快照无 final 报告、无未消费 HIDE claim（F，含无 HIDE 的在线写盘失败）→ **F（冻结合成）**；仅可见、`wall > cursor` 时建立。
4. 已确认快照已有 offline（A/B）→ **A/B（继续原会话）**，永不 tail、永不第二次建档。
5. 以上都不满足 → 保持冻结/诊断（`PENDING_RECOVERY_REQUIRED`），不得默认放行。

判别所需证据（设计级）：已确认快照内容（offline/final 报告/identity）、同进程 claim 表（版本、是否消费、a）、通知版本/可见性、pendingFinal 结果、tail。全部为 R4/BE-009 已存在或内存可得的语义，不需要新存档字段。

## 4. RV5-P1-01 裁决

- 原发现成立：候选 `R5_B_DESIGN_BASELINE.md` §7、`STATE_TRANSITION_SPEC.md` §4.4/4.10 与模型 `r4-model.ts` START 分支把“同进程 RECOVER 永不合成 offline”扩大为普遍规则，会使 `:213–232` 与 `:298–329 realHide=false` 无法到达其候选屏障，构成冻结测试兼容性冲突。
- 兼容路径成立：§3 分类把“已确认 final 尾”（C/D）与“未建档 HIDE claim”（E）、“普通在线失败”（F）区分后，方案 A（RECOVERY_TAIL）与冻结合成行为可以同时保留；不需要修改冻结测试、收益规则、协议或存档格式。
- 必须同时满足的约束：
  1. E/F 的建档复用原冻结公式与门禁；不得借“claim 接管”扩大 allowance、延长 deadline 或产生第二次额度；
  2. C/D 不得再落入 R4 `restoreForeground` 的“先合成后检查 foreground”顺序；BACKGROUND 下的 tail 只推进 WORLD_ONLY；
  3. H 仅保留负责人已接受的精确范围（特殊跨重启不可区分风险），不宣称严格跨重启保证；
  4. 分类判别与尾释放条件必须由独立 oracle 校验（版本、claim、队列、持久化确认、合法 RUNNING 边界），不能以终态 `visible/RUNNING/!offline` 自证（RV1-P2-02）。
- 结论：`RV5-P1-01 = COMPATIBILITY_PATH_IDENTIFIED`（不触发 OWNER_DECISION_REQUIRED）；CP1 必须以模型场景 `FRZ-E-01`（对应 :213–232）、`FRZ-F-01`（realHide=false）、`FRZ-A-01`（realHide=true）、`FRZ-C-01`（MR3-COMMITTED/UNCERTAIN）逐条证明，并在 CP4 与冻结测试逐字对照。

## 5. CP0 可达性 RED 基线（动态复现）

执行 `node reports/backend/BE-010-R5/F07-R4/model/src/rv6-cp0-probes.ts`（Node v24.20.0，exit 0）：

| 探针 | 结论 | 关键快照 |
|---|---|---|
| RV1-P1-01 | **REPRODUCED** | MIGRATE 前：version=6、restore.showVersion=4、未消费 claim v5、showTasks=[6]；MIGRATE 后 tail 清除、phase=RUNNING；随后 DEQUEUE_HIDE 生成 `1:offline:2`（startedAt=4900）。候选不变量 0 违例。 |
| RV3-P2-03 | **REPRODUCED** | `RECEIPT` 后的首个 `TICK` 转换同时 `completed +1` 与 `rewarded +1`；不存在 COMPLETED-only 合法中间态。候选不变量 0 违例。 |
| RV4-P1-01 | **REPRODUCED** | HIDE 时 `H-w=3000 > tol=2000`；首次 DEQUEUE_HIDE 仍消费 claim（outcome=OWNED）并建档 `1:offline:1`；冻结业务门禁被跳过。候选不变量 0 违例。 |

三项均证明：原反例在固定候选上实际可达，且候选自带 oracle（INV-T14/T16、INV-T13 等）不能独立检出（对应 RV1-P2-02 与 RV3-P2-04）。原始逐事件证据见 `evidence/rv6-rework/cp0/rv6-cp0-probes.json`。

其余 16 项在 CP0 以固定源码/模型静态追踪确认可达性或证据缺口，逐项状态见 `RV6_DEFECT_TRACKING_MATRIX.md`；动态复跑安排在各工作包检查点。

## 6. 结论与下一门禁

- CP0 冻结兼容性收口完成：RV5-P1-01 以分类表获得兼容路径，无冻结规则冲突需要负责人裁决。
- CP1 先固定失败轨迹：在模型中加入 E/F/A/C 四个冻结兼容场景与 `EVIDENCE_FROZEN` 判别，并先以 RED（当前候选不满足）建立基线，再修改生命周期/事务模型。
- 本分析不改变任何冻结规则、生产源码、原测试或任务书验收标准；所有生产运行时验证继续 `NOT_RUN`。
