# BE-010-R5-B · 待审批内部设计基线（唯一入口；RV6 CP1 修订）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（R4 系统性收口候选 + 2026-12-11 MR2/MR3 修订 + RV6 CP0/CP1 系统性整改；**待独立审核，未冻结，未授权 R5-B 实施**）
- **MR2/MR3 修订状态**：冻结 target 一次性锁定、`RECOVERY_TAIL`、身份/世代隔离为本轮候选设计（待主控/负责人复核）；旧 R4 候选的 monotonic LOCK 已撤回，仅作负控制。
- **轮次**：F07-R4（取代 F07-R3 候选 `71fd3933…` 及更早 A1/A2 冲突条款；本文件为唯一设计入口）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **上位依据**：`reports/backend/BE-010/FINAL_DESIGN_SPEC.md`（D-01..D-19）、BE-009 冻结三槽/离线/时钟规则；冲突时以上位文件为准并报告。
- **详细算法**：[STATE_TRANSITION_SPEC.md](F07-R4/STATE_TRANSITION_SPEC.md)（本文件引用的唯一详细转换规范）
- **专项引用**：
  - 时间证明：[TIME_COORDINATE_PROOF.md](TIME_COORDINATE_PROOF.md)
  - 生命周期：[LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md)
  - 后台责任：[BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md)
  - 不变量：[INVARIANT_VERIFICATION_MATRIX.md](INVARIANT_VERIFICATION_MATRIX.md)
  - 验收：[IMPLEMENTATION_ACCEPTANCE_PLAN.md](IMPLEMENTATION_ACCEPTANCE_PLAN.md)
  - 契约追踪：[F07-R4/CONTRACT_TRACEABILITY.md](F07-R4/CONTRACT_TRACEABILITY.md)
  - 缺陷闭环：[F07-R4/DEFECT_CLOSURE_MATRIX.md](F07-R4/DEFECT_CLOSURE_MATRIX.md)
  - 模型与证据：[F07-R4/model/README.md](F07-R4/model/README.md)、[F07-R4/MODEL_VERIFICATION_REPORT.md](F07-R4/MODEL_VERIFICATION_REPORT.md)
  - 未决与限制：[F07-R4/OPEN_DECISIONS_AND_LIMITS.md](F07-R4/OPEN_DECISIONS_AND_LIMITS.md)

---

## 1. 最终时间协调器状态（模块 A）

```
LogicalTimeCoordinator {
  mode: 'PROVEN_FOREGROUND' | 'BACKGROUND_AWAY' | 'UNPROVEN_CURSOR_ONLY'
  active?:    { logical, mono, wall }              // PF 唯一直线
  anchors:    { generation, logical, mono, wall, endMono? }[]   // ≤64
  suspended?: { logical, mono, wall }              // HIDE 时 PF 快照
  away?:      { startedAt, startWall, startMono, claimVersion } // 后台墙钟证据
  fallback?:  { C, mono }                          // 仅 UN 相对推进
}
advanceLedger: {from,to,mode}[]   // 来源链（不持久化）
basisLedger:   {gen,source,oldL,newL,atMono,C}[] // 投影来源（不持久化）
```

- `e0 = L0 - w0` 显式保存；**不假定 e0=0**；`tol = clockToleranceMs` 不扩大。
- 业务坐标 `C` 与广告坐标 `L` 严格分离：业务推进 `T=max(L,C)`，广告严格 `L`；`createdAt=L(m_b)≤C`。
- 两档时钟门禁（REV-06）：
  1. **BE-009 在线门禁**（tick/命令/hideTask 的 ONLINE 推进）：`H - w > tol → CLOCK_ERROR`（业务阻断，原样）。
  2. **BE-009 恢复/删除门禁**：`restoreForeground`、自定义端口 `showTask`、三槽 `recoveryClockValid`、删档均为**零回拨** `w >= H`（`save-repository.ts:516`、`application.ts:1428`、`CLOCK-R01`）。
  3. **广告证据门禁 PF-1b**：`|Δm-Δw| > tol` 或 `m<m0` 只降级**广告证据**（UNPROVEN/请求 `broken`），不阻断普通业务、不新增 `CLOCK_ERROR`。

## 2. 投影与证据关系

```
L(m) = L0 + (m - m0)
L(m) - w = e0 + (m - m0) - (w - w0)  ∈ [e0 - tol, e0 + tol]
δ = C - L(m) ≤ 2·tol - e0            // 关系，不是固定上界
```

- `project` 不重绑 `wall`：`e0_new = e0_prev + [(m-m0)-(w-w0)]`，单步 `|Δe0|≤tol`；正式恢复每次 `SHOW` 由 `adBasis`（`|e0|≤tol`）或精确 `C==w`（`e0=0`）重锚，不跨世代累计；自定义端口累计到 PF-1b 失败即降级。
- **不**设 `2·tol/3·tol` 合法性阈值，**不**夹取、**不**重开窗口；`δ` 只记录与解释。

## 3. 合法基座来源（穷举）

| 来源 | 采样关系 | e0 |
|---|---|---|
| `createGameRecord` | `(at, m0, at)` 同刻 | 0 |
| 正式 `restoreForeground` 的 `adBasis` | `(worldAtSample, finishedMono, finishedWall)`，`worldTarget==worldAtSample`，`|wall-worldAtSample|≤tol` | ≤tol |
| `!offline` 分支精确证明 | `C == w`（严格相等） | 0 |
| 自定义端口精确首建对齐 | `C==wall && target==wall`（同一 FIFO 任务、同一样本） | 0 |
| 同身份收养后的 `suspended` 投影 | 单步 `|Δm-Δw|≤tol` | 继承+Δ |

其余一律 `UNPROVEN_CURSOR_ONLY`。“时钟看起来正常”不是证明来源。

## 4. AHEAD_GAP 合法性条件

`δ = C - L(m) > 0` 时合法当且仅当：

1. PF-1b/PF-2 可采纳（否则广告证据降级，业务不阻断）；
2. `δ` 由**来源**解释：已提交报告覆盖、`advanceLedger` 连续链、或 `basisLedger` 合法投影——单位移数值 `δ≤2·tol-e0` **不是**来源；
3. 全部广告消费者使用 `L`（§6）；
4. `createdAt = L(m_b) ≤ C`（`save-validation.ts:159`）；
5. 不回滚 `C`、不重写历史报告、不把 `createdAt` 拉到 `C`。

无法解释 → `AHEAD_UNEXPLAINED`：不建档、不改 `C`、不改报告；`freeze(SAVE_UNCERTAIN)`；同进程 `recoverSave` 返回 `PENDING_RECOVERY_REQUIRED`（不静默恢复）。**不**因此阻断普通业务的其他路径。

## 5. UNPROVEN 兼容规则（冻结契约，F03）

| 项 | 规则 |
|---|---|
| `BEGIN_AD` | **成功**；`CREATED→SHOWING`；`id/seq` 正常 |
| `createdAt` | `C`（业务坐标） |
| `expiresAt` | `createdAt + requestTimeoutMs` |
| 接收登记 | 固定 `AD_TIME_UNVERIFIED`（无 `active`/`away`） |
| 终态 | `FAILED`，`completedAt` 不存在，无奖励/配额/AD 流水 |
| 正常超时 | `C > expiresAt`（R4 语义） |
| 看门狗 | `expiresAt-createdAt + 5000ms` 兜底；不写终态若冻结 |
| 恢复 | 只影响新广告；旧回调不重解释 |
| 下一条广告 | 旧终态后即可再次 `BEGIN_AD` |

原测试 `tests/backend/be-010/r4-time-evidence.test.ts:358-381` 必须保持绿测。

## 6. 时间消费者统一矩阵（F06，REV-12 补全为 21 处）

> 原则：**广告有效期/证据/仲裁统一使用广告坐标 `L`（或请求直线）；业务日/GOLD/经济统一使用业务 `C`**。行号为 R4 源码 `5d380120` 的实际定位（原独审报告若干行号有偏差，以此为准）。

| # | 消费者（实际位置） | 坐标 | PF 规则 | UNPROVEN 规则 | 后台/恢复 |
|---|---|---|---|---|---|
| 1 | `dispatchTask` 采样与推进（`application.ts:784-787`） | 业务+广告 | 入口样本固定；`runAdvance(max(L,C))` | `fallback` 推进 | 恢复中不派发命令 |
| 2 | 自定义端口精确首建对齐（`:830-833`） | 广告 | 与请求创建同任务同一样本（§4.6） | 不适用 | — |
| 3 | `createAdRequest`（`:849,871`） | 两者 | `createdAt=L(m_b)` | `createdAt=C` | — |
| 4 | `expiresAt`（`:872`） | 广告 | `createdAt+timeout`（含端点） | 同左 | — |
| 5 | `quotaDay`（`:910`） | 业务 | `state.ads.quotaDay`（`businessDay(C)`） | 同左 | 同左 |
| 6 | `adCreatedMono`（`:916`） | 广告 | 与 `createdAt` 同一 `m_b`（入口样本） | 入口样本 | — |
| 7 | `armAdWatchdog`（`:960-973`） | 广告 | `total+5000`；基座失效撤销 | R4 | — |
| 8 | `registerAdResult`（`:975-990`） | 广告 | 登记瞬间固定 `mapping` | 固定 `UNVERIFIED` | 后台经 `away` |
| 9 | `mapReceipt`/`mapAdReceipt`（`:996-1002`，`ad-time.ts:39-83`） | 广告 | 前台请求直线（§4.7） | `UNVERIFIED` | 后台 `away` 墙钟 + 双门禁 |
| 10 | `advanceConfirmedTo`（`:1018-1033`） | 业务 | 仅前台且无 `offline` | 不执行 | 不执行 |
| 11 | `adWatchdogTask`（`:1069-1084`） | 广告 | `AD_ABANDONED` 兜底 | 同左 | 冻结不写 |
| 12 | 回调窗口判定（`:1123-1125`） | 广告 | `[createdAt,expiresAt]` 含端点 | 不产生可信完成 | — |
| 13 | `completedAt`（`:1135`） | 广告 | `=mapping.logical`（登记值，不夹取） | 不存在 | 已落盘不可改 |
| 14 | 正常超时仲裁（`:1163-1172`） | 广告 | `adClockNow > expiresAt`（严格 `>`） | `C > expiresAt` | `offline`/`!visible` 不仲裁 |
| 15 | `concludeAdsOnRecovery`（`:1174-1213`） | 广告 | 回调优先；`adClockNow`；有界 `AD_ABANDONED` | `C>expiresAt`；冷启动 `AD_ABANDONED` | 恢复尾（RESUME 之后） |
| 16 | `applyAdReward`（`ad-reward.ts:45-56,108`） | 业务 | `rewardAt=COMPLETED 前态 C` | 不适用 | 重放同值 |
| 17 | `adBusinessQualification`（`ad-policy.ts:30,128`） | 业务 | `report.claimExpiresAt > C`（D-11） | 同左 | 同左 |
| 18 | 物理槽时间不变量（`save-validation.ts:159-161,693-699`） | 业务+广告 | `createdAt<=C`；`completedAt∈[createdAt,expiresAt]` | 同左 | 冻结不可改 |
| 19 | 报告裁剪（`save-retention.ts:52`） | 业务 | `claimExpiresAt <= C`（豁免活动 GOLD） | 同左 | — |
| 20 | BAIT 预留校验（`game-core/src/engine/start.ts:38,42`） | 业务+广告 | `createdAt<=C`、`completedAt` 范围 | 同左 | — |
| 21 | `speedUntil`/跨日滚动（`world.ts:29,42,51,60`、`views.ts:239`） | 业务 | 业务 `C` | 同左 | — |

### 6.1 超时仲裁不提前终止合法广告

- PF：`expiresAt=L(m_b)+timeout`，仲裁用请求直线 `L_req(m)`，`L_req(m)>expiresAt ⇔ m-m_b>timeout`（单调连续），业务 `C` 的超前不参与。
- 后台：`away` 墙钟轴（`H-w≤tol` + 可比时单调交叉校验）；`offline`/`!visible` 时不做正常超时。
- UNPROVEN：`bornCursor` 用 `C > expiresAt`（R4 冻结语义）。
- 恢复期（PF 未重建）：`adClockNow` 证据链（请求直线/away/suspended），**禁止**用超前 `C` 判定 PF 广告过期。
- 看门狗只兜底平台未决（`+5000ms`），基座失效/单调重置时撤销，不用 `C` 兜底。

### 6.2 跨业务日与 GOLD

`quotaDay`、`usedByDay`、GOLD `claimExpiresAt` 均以业务 `C`；广告窗口以 `L`；分别断言，不混用。

- **冻结经济口径（docs/interfaces/19 §8.1–8.3，E10）**：`day = floor((C + quotaTimezoneOffsetMinutes*60000)/86400000)`（UTC+8 固定 480）；SPEED/EXTENSION/RESET 组独立日限；BAIT 按 `quotaGroup`（高级共享日上限 1）；GOLD 以 `reportId` 一次性键、**不占**日配额；配额只在奖励成功提交后计入**发起日**；`quotaDay` 只前进不回退；GOLD 资格以发起时为准（D-11），播放期间领取窗口到期不影响合法完成。
- **F07-R4 最小设计级资格模型（已可执行）**：模型实现 SPEED 日限 + GOLD 报告资格（存在/未领/未过期/锁值>0）、发起日计数、`quota.day` 高水位、NEWGEN 隔离；覆盖同日/跨日/边界时刻/单次与重复奖励（`BND-09..13`）。真实经济公式（鱼获/离线金额/`applyAdReward`、BAIT/RESET/EXTENSION 组配额）仍为 `MODEL_PARTIAL` → R5-B 运行时验收（`ACC-CROSSDAY-*`）。

### 6.3 SDK 延迟与异步提交

`createdAt` 在请求创建采样时固定；SDK 启动延迟、`persistAdShowing` 异步提交耗时只消耗窗口（D-02），不顺延/不重开。

## 7. 后台区间责任算法（F04，REV-01/02/03/07/10 收口）

权威细节见 [BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md)。

- 责任证据：物理 `offline` / 已提交报告覆盖（业务轴）/ 活跃 `PENDING`（未消费 claim）/ `FROZEN_RECOVERY_REQUIRED`；**版本号与队列历史不是证据**。
- 三阶段：`onHide` 同步建 `PENDING`（含通知样本 `a`）；`hideTask` 出队先保证责任；`showTask` 先消费遗留 PENDING 再做 restore。**单一 FIFO 执行者（RV6 WP-A）**：每条通知进入全局 `taskOrder`，只有最旧任务可出队，任一时刻至多一个任务执行；`DEQUEUE` 乱序返回 `FIFO_ORDER`，执行中再出队返回 `BUSY`。restore 的新通知可到达，但旧 restore 在 `MIGRATE` 处若 `showVersion` 落后于当前 `version`、队列非空或 claim 未处置，必须停在 `BACKGROUND` 并保留 tail/会话，不得清除 tail 或发布 `RUNNING`。
- `onHide` 固定 `a = sampledLogical`；出队采样仅用于建档参数/诊断；**ONLINE 推进上限 = a**（不用出队时刻）。
- **业务轴起点恒为 `start=C`**（BE-009 `openOffline`：`startedAt=cursorMs`）；`a>C` 时先 `runAdvance(a)`；`a` 不可证明时**不推进、`start=C`**（`HIDE_SAMPLE_UNPROVEN` 诊断）。
- 真实零：`a`、`b` 均可证明且 **`b<=a`（L 轴）**；永不用 `start` 与 `b` 跨轴比较。
- `C>a`：`explainAhead` 来源链/报告/投影；数值 `δ` 不足；否则 `AHEAD_UNEXPLAINED`。
- 多事件交错：claim 与**其配对的第一条** `SHOW`（version 递增序）配对；`showTask` 用自身版本；`SHOW1→HIDE2` 归属按 SHOW1 完成度（未完成 → bg1 复用合并；已 final → 新会话；已 RUNNING → 真前台）。
- **未完成 restore 的结算延续（MR2-P1-01 冻结口径）**：首次 `SHOW` 一次性锁定 `target=min(w,deadline)` 后**不可变**（冻结 `save-validation.ts:518-526`、`advance.ts:25-30`）；被 `HIDE` 中断后保留原会话，下一次 `SHOW` 只继续 `OFFLINE` 至同一 `target`（不越过、不重开额度、不新增会话），其后以 `WORLD_ONLY` 推进到本次采样。R4 候选的“LOCK 单调扩展、隐藏段必须 OFFLINE 覆盖”已**撤回**，旧行为仅保留为 MUT-10 负控制。
- **合并报告的结算覆盖（冻结口径）**：报告 `[startedAt, endedAt]` = `OFFLINE_REPORT[startedAt, settledUntil]` + `WORLD_ONLY[settledUntil, endedAt]`；`settledUntil<=min(target,deadline)`；`WORLD_ONLY` 不产生个人收益；target 不可变；仅报告首尾/端点存在不构成覆盖证明；ledger 截断无法核验 → `EVIDENCE_BLOCKED`。
- **RECOVERY_TAIL（MR3-P1-01/P2-01 / RV5-P1-01，同进程内存态）**：final 已物理确认但尚未建立合法 `RUNNING` 边界时（`UNCERTAIN_ADOPTED` 或 `POST_FINAL_COMMITTED`），由 `tail{reportId,originCursor,claimVersion,persistedThrough}` 承担责任：不建 offline、不分配额度、不发钓鱼收益、不出第二份报告；下一次 `SHOW` 先 `WORLD_ONLY` 推进并持久化恢复尾，再 `conclude/upgrade/RUNNING`；仅合法 `RUNNING` 后新的 `HIDE` 才允许 `openOffline(C)`。**同进程恢复按 RV6 恢复责任分类选择**（详见 `F07-R4/RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`）：A/B 继续原 offline；C/D（内存 tail 存活）只推进 WORLD_ONLY；**E**（真实 HIDE 的建档未落盘、claim 未消费）由 claim 接管按原冻结公式重建同一会话；**F**（无 claim 的普通在线写盘失败）保留冻结的同进程合成；H（冷启动）保留已接受的冻结合成路径。禁止把“无 offline 的同进程恢复”一律归入 tail。恢复尾的物理提交同样适用 §8 事务四结果；`persistedThrough` 未确认时不得发布 `RUNNING`。
- 最终报告窗口：`[R_end,a]` 前台（可证明时先 `runAdvance(a)`），`[a,b]` 后台；新会话 `startedAt=max(R_end, a)`；必须同时断言 `offline` 边界、`acc/lostMs`、额度与金额。
- 0ms 仅真实零或 `realCovered(a,b)`（报告/已结会话，业务轴）时跳过；1ms/3s/65s 一律建档或复用；不新增额度。

## 8. 广告事务交接

- `COMPLETED`、`REWARDED` 为**两次独立物理提交**，同一 FIFO 业务任务内连续完成（不是单一原子事务）。设计级事务抽象（RV6 WP-B）统一区分：已确认快照 / 待提交候选 / 写盘请求 / 写盘结果（`OK`、`IO_FAIL`、`UNCERTAIN_APPLIED`、`UNCERTAIN_NOT_APPLIED`）/ 未确认落盘 / 恢复裁决；覆盖 offline 建档、首次 target 锁定、OFFLINE 推进、WORLD_ONLY/tail 推进、FINAL 报告、广告 COMPLETED、广告 REWARDED、配置迁移。合法的 `COMPLETED-only`（`completed=+1, rewarded=0`）中间态必须可表达，只允许 `AD_REWARDED` 确认后再发奖；未确认结果不得当作事实。
- 允许在事务开始前暂停（结果已登记但任务未开始 → 后台/`offline` 时早退，保留映射，下一次 SHOW 继续）；事务一旦开始必须连续完成。
- `UNCERTAIN/SAVE_IO`：`freezePersistence`；`recoverSave` 先物理裁决，再以 `COMPLETED` 前态 `applyAdReward` 确定性重放一次。
- 不重复发奖、不追溯、`completedAt` 固定、`rewardAt=前态 C`、`request.reward` 锁定（D-09/D-15/D-18）。
- 拒绝 A1 的"延期 COMPLETED"（改变 D-09/§2.6 语义）；如未来需要，须设计方正式改规则。

## 9. 迁移门控（REV-11 拆分支）

`MIGRATE`（显式配置变更请求）前必须：

1. `platformVisible` 且无未消费 `PENDING`/`hideQueue`（否则 **DEFER**，停在 `PENDING_HIDE_COMMIT`/`BACKGROUND`，由 `hideTask` 建档，下次 SHOW 继续）；
2. `state.offline === undefined`（否则 **DEFER**，先结算）；
3. `!activeAdPending(state)`（否则按 BE10-OBS-A **`MIGRATION_FAILED` 守卫原样保留**，不重开热切）。

顺序保持：旧配置补算 → 广告收尾 → 新配置迁移 → 开放命令。修复 `R5-AUDIT-02`（`DP-A2-AUDIT02`）。

## 10. 持久化失败出口

见 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md) §7 与 [STATE_TRANSITION_SPEC.md](F07-R4/STATE_TRANSITION_SPEC.md) §4.10/§4.12：`CLOCK_ERROR` 保持 `PENDING`；`SAVE_IO/SAVE_UNCERTAIN/FROZEN` → `FROZEN_RECOVERY_REQUIRED`；`recoverSave` 先物理裁决；**同进程恢复按 RV6 A–H 分类**（tail 存活 → 仅 WORLD_ONLY；E/F 保留冻结的 claim 接管/合成路径；不建第二额度）；冷启动保留冻结合成（已接受限制）；同一 `id` 不重复分配；`SAVE_UNCERTAIN` 不双开会话；`AHEAD_UNEXPLAINED` 不因物理恢复成功而解除（进程内）。

## 11. INV-T01～T18

以 [INVARIANT_VERIFICATION_MATRIX.md](INVARIANT_VERIFICATION_MATRIX.md) 为唯一口径；模型层实现见 `model/src/invariants.ts`（独立 oracle）。INV-T01..T14 的 MR2/MR3 证据见 `F07-R4/evidence/rework-mr2-mr3/negative-controls.json`；INV-T15/T16 为 MR2/MR3 新增；**INV-T17（FIFO/合法 RUNNING）与 INV-T18（事务确认分离）为 RV6 CP1 新增**，证据见 `evidence/rv6-rework/cp1..cp3/`。

## 12. R5-B 实施边界（待另行授权）

- 允许改：`packages/game-application/src/ad-time.ts`、`application.ts`；新增/调整测试（不修改原断言）。
- 禁止改：`packages/contracts/`、`docs/`、`config/`、`packages/game-core/`、`packages/game-config/`、`save-*.ts`、`ad-reward.ts`、`ad-policy.ts`、BE-009 三槽、前端、历史报告。
- 公开契约：零新增错误码；`BEGIN_AD`/`AdProvider` 语义不变；不新增公共类型；`mapReceipt` 内部仲裁实现变化但登记固定语义不变。

## 13. 新增验收场景（设计阶段，不伪造 R5-B 绿测）

`ACC-E0-*`、`ACC-EXP-*`、`ACC-UNPROVEN-*`、`ACC-CELL-*`、`ACC-INTERVAL-*`、`ACC-CROSSDAY-*`、`ACC-SDK-*`、`ACC-F07-*`（见 [IMPLEMENTATION_ACCEPTANCE_PLAN.md](IMPLEMENTATION_ACCEPTANCE_PLAN.md) §5–§7）；原 `GATE-ORIGINAL`、`GATE-A1`、`GATE-A2`、`GATE-REG140` 全部保留。

## 14. 已作废的历史规则与历史材料优先序（R4 + RV6 追加）

| 来源 | 作废规则 | 替代 |
|---|---|---|
| R4 候选 `R5_B` §7 / `STATE` §4.4 / 所有权矩阵 §5.3 | `LOCK` 单调结算视界、隐藏段必须 OFFLINE 覆盖 | 冻结 target 一次性锁定；OFFLINE 只到 target，其后 WORLD_ONLY（MR2-P1-01，2026-12-11） |
| R4 候选模型 `r4-model.ts` LOCK/ADV_OFFLINE | restore 中途 SHOW 采样并入 OFFLINE 视界 | 撤回；旧行为仅作 MUT-10 负控制 |
| R4 候选同进程恢复（`RECOVER`） | 无 offline 时无条件 `synthesize` 建档（含 final 已确认、BACKGROUND） | 按 RV6 分类：C/D（tail 存活）只推进 WORLD_ONLY；E claim 接管、F 普通失败保留冻结合成；不得一律合成或一律 tail（RV5-P1-01 / RV6 CP0） |
| A1 `LIFECYCLE` §3 L2 | 更新 `SHOW` 可覆盖 `HIDE` 并跳过新会话 | 责任证据判定（§7） |
| A1 `LIFECYCLE` §5 | `currentVersion !== hideVersion` 即跳过建档 | 禁止；仅报告/会话覆盖或真实零 |
| A1 `LIFECYCLE` #8/#9/#10 | 新 SHOW 直接恢复；下次 SHOW 发奖 | 覆盖检查 + 连续事务 |
| A2 `TIME_COORDINATE_PROOF` PF-4 | `C-L≤2·tol` 全局上界 | `δ≤2·tol-e0` 关系；e0 追踪 |
| A2 `PROPOSED` §3.3 | `δ>2·tol` 或 UNPROVEN 直接拒绝 | 按 PF 可采纳性；UNPROVEN 保留 R4 契约 |
| A2 `BACKGROUND` §5 | `hideTask` 用出队采样作推进目标 | 通知 `a` 为 ONLINE 上限 |
| R3 `BACKGROUND` §5.5 | `showTask` 传 `showDone=true` | 统一 `ensureOwnership`（REV-01） |
| R3 `BACKGROUND` §2.3/§5.5 | `realCovered(a,start)` 与 `start>b` 跨轴判定 | 业务轴/广告轴分离（REV-02） |
| R3 `BACKGROUND` §5.8 | `a==undefined → start=max(C,sampledWall)` | `start=C`；不推进（REV-03） |
| R3 `R5_B` §6.4.5 | 前台 `EVIDENCE_LOST` 仅标记 | 有界 `AD_ABANDONED`（REV-04） |
| R3 `R5_B` §6.4.1 | 出生标记字面绑定创建时 mode | 精确 `C==w` 证明 + 同任务对齐（REV-05） |
| R3 `PF-1a` | 恢复门禁 `H-w≤tol` | 两档门禁（REV-06） |
| R3 `LIFECYCLE` §7 | `CLOCK_ERROR` 重试复用旧样本 | 每次重采（REV-07） |
| R3 `R5_B` §6.4.2 | `conclude` 先于 `resume`；新 L 服务旧请求 | RESUME 先行；请求直线（REV-08） |
| R3 `R5_B` §6.4.5 | `dispatchTask` 重采 `m_b` | 入口样本（REV-09） |
| R3 `BACKGROUND` §5.5 | 单一 `latestShow` 标量 | claim 配对（REV-10） |
| R3 `R5_B` §9 | 迁移门控合并 else 分支 | 拆分支（REV-11） |
| R3 `INVARIANT` | `INV-T10` 自评 PROVEN；消费者 15 行 | 21 消费者 + 条件化自评（REV-12） |

**RV6 历史材料优先序（RV5-P2-01 收口）**：`F07-R4/DESIGN_REWORK_REPORT.md`、`DESIGN_EXECUTION_CHECKPOINTS.md`、`FINAL_HANDOFF_REPORT.md`、`MODEL_VERIFICATION_REPORT.md`、`DEFECT_CLOSURE_MATRIX.md` 等在本轮之前形成的描述保留为历史记录，不追溯改写；其中与本基线和 §7–§13 当前修订冲突的表述（尤其“同进程 RECOVER 一律不合成/一律 tail”）不再具有权威效力，以本文件及 `LIFECYCLE_TRANSITION_DESIGN.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`STATE_TRANSITION_SPEC.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`、`CONTRACT_TRACEABILITY.md` 的 RV6 CP1–CP3 修订为准。新增报告不得成为第二权威入口。
