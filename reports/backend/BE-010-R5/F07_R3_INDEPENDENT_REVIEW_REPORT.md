# BE-010-R5-A2-F07-R3 独立设计审核报告

## 0. 审核元数据与总结论

| 字段 | 内容 |
|---|---|
| 任务 ID | `BE-010-R5-A2-F07-R3` |
| 唯一审核候选 SHA | `71fd39334a3b7da2ac527095d08a06cd82634ef2` |
| 前版对照 SHA（F07-R2） | `51d53c94cdf589cf3ca5fa58d13f7c3398c75106` |
| 唯一设计入口及 Blob | `reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md`（Git blob `538c587562c7a8165d98e9e1f098dc9a328af597`） |
| 返工报告及 Blob | `reports/backend/BE-010-R5/F07_REWORK_REPORT.md`（Git blob `7584e740d0379e85e732896eee188d653ba5952a`） |
| 固定依赖基线 | R4 审核基线 `1f45ee0294db8131a9160644ef4409f6498b8119`；R4 源码基线 `5d380120cdb4b39801c2265f0858feb801f1a508`；BE-009 冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4`；BE-009 冻结归档 `f152de61fd5a4adeba14991e5dc3489d92eb0105`；DESIGN-001 `b3b1e8d755b4149929449ff717f57409d24d3b72`；治理主干 `e91c378c6051a9a2974a8b537e51598c281bdb0d` |
| 正式授权事件及归档 SHA | `BE-010-F07-R3-OFFLINE-REVIEW-PROXY-AUTH-01`（包内凭证 `371ee2266b071159afca9901c1f4e7d023327ff2`；负责人通报最新 HEAD `3e8c4520627a6dbae77a5efb476a587a2ca87ff7`，实时远端复核 `NOT_RUN`） |
| 实际设计者 | DeepSeek 4.1 Flash 1017 |
| 独立审核者 | Gemini 4 Neon High（会话 `38d9a902-0c06-4fdd-b28a-069f44d5688f`） |
| 唯一预授权代归档人 | Codex |
| 项目主控 | GPT-6.2 |
| 证据身份分类 | 1. 资料包字节完整性：`ISOLATED_NON_DESTRUCTIVE_STATIC_CHECK`（ZIP SHA-256 匹配、`04_SHA256SUMS.txt` 663/663、`03_SOURCE_MANIFEST.tsv` 639/639、Git blob 2/2）；<br>2. 设计逻辑与源码一致性审核：`STATIC_DERIVATION`（静态推导与反例构造）；<br>3. 历史测试与探针结果：`ARCHIVED_HISTORICAL_EVIDENCE`（不冒充 F07-R3 运行时通过）；<br>4. 实时 GitHub 复核、F07-R3 生产运行时测试、平台/微信 SDK/真机/24h 性能：`NOT_RUN`。 |
| **审核总结论** | **`BE-010_F07_R3_INDEPENDENT_REVIEW_REWORK_REQUIRED`（不通过，退回设计返工）** |

### 核心裁决摘要

F07-R3 在方向上正确识别了 F07-R2 的 `b <= start` 零时间误判，并诚实披露了 `AHEAD_UNEXPLAINED` 跨进程重启的内存态协议限制（`R3-P2-01`）。但经独立形式化推演及对照冻结 R4/BE-009 源码（`application.ts`、`ad-time.ts`、`save-validation.ts`、`save-repository.ts`、`save-migration.ts`、`game-core/src/engine/start.ts`、`ad-flow.test.ts`、`recovery-clock.test.ts`）逐行核验，**当前候选存在 6 项 P1 阻塞性逻辑缺陷与 6 项 P2 实质缺陷**，其中：

1. **`F07-R3-REV-01`（P1，阻塞）**：`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 中 `showTask` 在 `restoreForeground` **之前**调用 `ensureOwnership(claim, show.b, true)`（传入 `showDone = true`），导致**所有**未能由 `hideTask` 建档的非零 `PENDING_HIDE_COMMIT`（例如 `CLOCK_ERROR` 后恢复）在 `showTask` 接管时必定命中 `if showDone: ... return AHEAD`，直接触发进程内不可解除的 `SAVE_UNCERTAIN` 冻结，永远无法进入 `openOffline`。
2. **`F07-R3-REV-02`（P1，阻塞，F07-R3 `R3-P1-01` 新引入）**：`R3-P1-01` 在 `ensureOwnership` 新增 `if aProven and start > a and not realCovered(a, start): return AHEAD`（并在 `reuseOrClassify` 同步叠加 `realCovered`），同时明文规定 `advanceLedger`/`basisLedger` 不是 `realCovered`。由于执行到该行时 `state.offline === null`，`realCovered(a, C)` 退化为唯一等价于 `EXPLAINED_REPORT`，导致 `explainAhead` 的 `EXPLAINED_CHAIN`（`WORLD_ONLY`/`AD_MAPPING`/`ADOPT`/`ONLINE`）与 `EXPLAINED_PROJECTION` 成为**完全死代码**——任何无单份报告覆盖的合法 `AHEAD_GAP` 在普通 `HIDE` 时即刻永久冻结（直接与 `R5_B_DESIGN_BASELINE.md` §4、`TIME_COORDINATE_PROOF.md` §3.1 及 `IMPLEMENTATION_ACCEPTANCE_PLAN.md` `ACC-F07-AHEAD-01..03` 矛盾）。此外，行 271 `start > b` 将业务坐标轴 `C` 与广告坐标轴 `L` 直接相减比较，导致任意合法 `δ = C - L > 0` 下、凡持续时间 `0 < Δ < δ` 的正常短后台均被误判冻结。
3. **`F07-R3-REV-03`（P1，阻塞，直接击穿 F07-R3 `R3-P2-02` 与 `a == undefined` wall fallback）**：设计要求在 `a` 不可证明且不做 `ONLINE` 推进时计算 `start = max(C, sampledWall)` 并执行 `openOffline(start)`。但冻结不可修改的 `save-validation.ts:125` 强制要求 `startedAt <= settledUntil && settledUntil <= cursorMs`（且 `application.ts:1353` 的 `openOffline` 恒取 `startedAt = current.cursorMs`、`save-validation.ts:111-112` 强约束 `cursorMs <= highWaterMs` 与 `quotaDay === businessDay(cursorMs)`）。一旦 `sampledWall > C`（包括正常前推与 `R3-P2-02` 大幅前跳），`openOffline(start)` 必然触发 `ThreeSlotSaveRepository` 写盘拒收（`SAVE_CORRUPT`）或非法跳跃 `cursorMs`。同时，`R3-P2-02` 宣称的唯一安全阀（`b` 可证明且 `start > b`）在 `UNPROVEN` / `PF-1b` 降级路径下 `b` 恒为 `undefined`，实际不可达。
4. **`F07-R3-REV-04`（P1，阻塞）**：前台 `PF` 期创建的 `bornProven` 广告，若在前台期间发生单调重置或 `PF-1b` 失败导致基座失效且广告 SDK 无回调，按 §6.1 / §6.4.5 撤销看门狗后，前台 `tick` 的 `arbitrate` 仅置 `markEvidenceLost` 而不终结广告，而终结入口 `onShowRestoreEnd` 仅在 `SHOW` 恢复尾执行——用户在未切后台前将陷入**永久 `AD_IN_PROGRESS` 死锁**（阻断全部 19 类玩家写命令与新广告，违背 `INV-T07` 与 `D-17`）。
5. **`F07-R3-REV-05`（P1，阻塞）**：`R5_B_DESIGN_BASELINE.md` §6.4.1 规定 `bornProven`/`bornCursor` 在 `createAdRequest` 绑定且不可变、“创建时 UNPROVEN 的请求之后即使恢复 PF 也永远 `bornCursor`，回调固定 `AD_TIME_UNVERIFIED`”。但在 R4 源码 `application.ts:795` 与 `830-833` 中，自定义存档端口加载合法存档（`C === wall`）后的首条 `BEGIN_AD` 在 `createAdRequest`（L795）时尚未建立 PF 锚点，锚点是在 `commitCandidate` 之后的 L832 才由 `resumeAdTime` 建立。按 §6.4.1 字面实现将直接导致既有 R4 回归测试 `tests/backend/be-010/ad-flow.test.ts`（`GOLD`/`BAIT`/`RESET`/`DUPLICATE`）全部退化为 `AD_TIME_UNVERIFIED` 失败，违背 `GATE-REG140` 与提交 `5d380120` 语义。
6. **`F07-R3-REV-06`（P1，阻塞）**：`R5_B_DESIGN_BASELINE.md` §2、`TIME_COORDINATE_PROOF.md` §2 `PF-1a` 与 `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.8 均将 BE-009 业务时钟门禁统一表述为 `H - w <= tol`，忽略了冻结 BE-009 源码中恢复与生命周期门禁（`application.ts:1398, 1428, 1716, 1757`、`save-repository.ts:516`、`tests/backend/be-009/recovery-clock.test.ts:55` `CLOCK-R01`）执行的是**零回拨容差 `w >= H`**（回拨 1ms 即 `CLOCK_ERROR`）。按设计字面统一将破坏冻结 BE-009 恢复门禁（违背 `INV-T10`），且使 §5.8 接受 `H - tol <= sampledWall < H` 建档后紧接 `SHOW` 在 `restoreForeground` L1428 触发 `CLOCK_ERROR` + `clockFrozen`。

因此，**不得冻结当前 F07-R3 设计，不得启动 R5-B 实施**。

---

## 1. F07-R3 三项定点修订逐条独立验证（审核重点 #1）

### 1.1 `R3-P1-01`：真实零时间与业务坐标分离 — **FAIL（修复旧反例但引入两项新的 P1 逻辑矛盾）**

- **设计者主张**：将零时间定义从 `b <= start` 改为 `a`、`b` 均可证明且 `b <= a`；对 `b > a` 要求 `realCovered(a, b)` 或 `start <= b` 且 `[a, start)` 满足 `realCovered(a, start)`；`explainAhead` 仅解释坐标不能替代 `realCovered`。
- **对原反例 `a=2000, C=65000, EXPLAINED_PROJECTION, b=3000` 的验证**：
  - 确实不再将 `3000 <= 65000` 误判为 `SKIPPED_ZERO`（`zero = (3000 <= 2000) = false`），且进入 `start > b` 分支冻结为 `AHEAD_UNEXPLAINED`。该单点反例被拦截。
- **新引入的 P1 缺陷**：
  1. **过度收紧导致 `explainAhead` 非报告分支死代码（`F07-R3-REV-02` / `CE-02A`）**：在 `ensureOwnership` 行 274（此时行 252 已排除 `state.offline != null`）强制要求 `start > a` 时必须 `realCovered(a, start)`，而 §2.3 明确定义 `realCovered` 仅包含已提交报告或覆盖 `[x, y]` 的已有 `offline` 会话且**排除** `advanceLedger`/`basisLedger`。因此，当 `state.offline == null` 时，`realCovered(a, C) ⇔ ∃R: R.startedAt <= a ∧ R.endedAt >= C ⇔ EXPLAINED_REPORT(a, C)`。这使得 `explainAhead` 的第 2 分支 `EXPLAINED_CHAIN`（`WORLD_ONLY`/`AD_MAPPING`/`ADOPT`/`ONLINE`）与第 3 分支 `EXPLAINED_PROJECTION` 在 `ensureOwnership` 与 `reuseOrClassify` 中**永远无法通过**！任何合法的 `AHEAD_GAP`（`R5_B_DESIGN_BASELINE.md` §4 允许），只要 `[a, C]` 没有被单份已提交离线报告完全覆盖，一进入 `HIDE` 就会在进程内永久 `SAVE_UNCERTAIN` 冻结，直接推翻 `ACC-F07-AHEAD-01..03`（“前两者可继续”）。
  2. **跨坐标轴直接比较的类型错误（`F07-R3-REV-02` / `CE-02B`）**：`a = L(m_hide)` 与 `b = L(m_show)` 是 **广告逻辑坐标 `L` 轴**上的读数，而 `start = C` 是 **业务游标 `C` 轴**上的读数。在合法 `AHEAD_GAP`（`δ = C - L(m) > 0`，例如 `δ = 500ms <= tol`）下，同一物理瞬间在两轴上天然相差 `δ`。若真实后台持续 `Δ = 300ms < δ`，则 `b = a + 300 < a + 500 = C = start`，物理上 BE-009 完全可以从 `startedAt = C = 10500` 结算至 `wall_show = 10800`（精确 300ms），但行 271 `start > b` 直接将两轴相比较，错误判定 `[a, b]` 在 `start` 之前并永久冻结！
  3. **未修除且被放大的 `showTask` 致命缺陷（`F07-R3-REV-01` / `CE-01`）**：`showTask` 行 291 调用 `ensureOwnership(claim, show.b, true)`，在 `restoreForeground` 运行前就传入 `showDone = true`，直接绕过 `openOffline` 进入 `if showDone: ... return AHEAD`，导致所有非零 `PENDING` 接管全部自冻结。

### 1.2 `R3-P2-01`：冷启动裁决 — **PARTIAL_PASS（诚实披露协议限制，但存在自定义端口边界遗漏）**

- **设计者主张**：`AHEAD_UNEXPLAINED`、`advanceLedger`/`basisLedger`、`PENDING` 均为内存态，跨重启丢失且在不修改冻结三槽协议前提下无法持久化；冷启动不假定旧偏移已解释，按持久化 `offline`/报告 + BE-009 `synthesize` + R4 活动广告终态恢复，记录 `COLD_START_DIAGNOSTIC`，显式将跨重启失败关闭限制交项目负责人冻结裁决，不标记 PASS。
- **独立核验**：
  - 治理诚实性：**肯定**。未通过擅自修改 `SaveEnvelope`/三槽协议绕过冻结限制，也未将跨重启风险伪装为已解决。
  - **边界遗漏（纳入 `F07-R3-REV-12`，P2）**：`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.7 第 2 条称冷启动时“活动广告请求 → R4 冷启动终态（无内存 session 的 `SHOWING` → `AD_ABANDONED`；已持久化 `COMPLETED` → `concludeAdsOnRecovery` 重放）”，但核对 R4 源码 `application.ts:448-458` 可知，冷启动 `initializeTask()` 仅在 `this.formalSave !== null`（`ThreeSlotSaveRepository`）时调用 `restoreForeground(true)`；**自定义 `SaveRepository` 端口冷启动并不调用 `restoreForeground(true)` 或 `concludeAdsOnRecovery()`**，其行为边界未在 §5.7 区分说明。
  - **待负责人冻结裁决项保留**：冷启动从最后一致存档按 BE-009 `synthesize` 恢复，意味着进程内曾因 `AHEAD_UNEXPLAINED` 冻结的区间在重启后仍可能被 BE-009 合成并产生离线收益（不追溯广告奖励、不重复报告），该业务风险必须在后续设计修正后由负责人显式裁决是否接受。

### 1.3 `R3-P2-02`：wall fallback 前向跳变 — **FAIL（直接违背冻结 `save-validation.ts:125` 且安全阀不可达）**

- **设计者主张**：`a` 不可证明且 `H - sampledWall <= tol` 时取 `start = max(C, sampledWall)`、不做 ONLINE 推进、执行 `openOffline(start)`；大幅前跳不新增拒绝/上限，若 `b` 可证明且 `start > b` 则 `AHEAD_UNEXPLAINED` 作为唯一安全阀。
- **独立核验（`F07-R3-REV-03` / `CE-03` & `F07-R3-REV-06`）**：
  1. **直接违反冻结 BE-009 `save-validation.ts:125`（P1）**：`save-validation.ts:125`（R5-B 严禁修改）强制校验 `startedAt <= settledUntil && settledUntil <= cursorMs && settledUntil <= deadline`。同时 `application.ts:1353` 的 `openOffline` 固定取 `startedAt = current.cursorMs`。只要 `sampledWall > C`（无论是正常前推还是大幅前跳），在不做 ONLINE 推进（`cursorMs` 维持为 `C`）的前提下执行 `openOffline(start)`：
     - 若将 `offline.startedAt = settledUntil = start > C`，`ThreeSlotSaveRepository.commit()` 立即以 `SAVE_CORRUPT (offline.timeline)` 拒绝并冻结持久化；
     - 若擅自将 `cursorMs` 跳至 `start` 而不经引擎模拟，将同时违背 `save-validation.ts:111`（`cursorMs <= highWaterMs`）、`112`（跨日时 `ads.quotaDay === businessDay(cursorMs)`）、`198`（环境/钓鱼状态一致性）并永久吞噬 `[C, sampledWall]` 区间。
  2. **宣称的唯一安全阀不可达（P1）**：当 `onHide` 处于 `UNPROVEN_CURSOR_ONLY` 或因 `PF-1b` 失败清除了 `suspended`（`TIME_COORDINATE_PROOF.md` PF-1b：“违反时关闭当前广告基座、清 `suspended`、降级 `UNPROVEN`”）时，`a` 为 `undefined`。此后直到 `showTask` 完成 `restoreForeground` 前，没有任何合法路径能重建 `PF` 或 `suspended`，因此 `onShow` 通知瞬间采样的 `b` **必然也为 `undefined`**。§5.8 宣称的“若 `b` 可证明且 `start > b` → `AHEAD_UNEXPLAINED`”在标准 `UNPROVEN` / `PF-1b` 路径下不可达。
  3. **回拨门禁与 BE-009 恢复门禁错位（`F07-R3-REV-06`）**：§5.8 允许 `H - tol <= sampledWall < H` 通过并建档，但 BE-009 `restoreForeground`（`application.ts:1428`）与 `recovery-clock.test.ts` `CLOCK-R01` 要求 `wall >= H`（零容差），导致合法建档后紧随的 `SHOW` 立即 `CLOCK_ERROR` + `clockFrozen`。

---

## 2. `INV-T01`～`INV-T14` 逐项独立验证矩阵（审核重点 #2）

> 说明：以下“审核结果”基于静态设计推演与冻结源码核对（证据身份：`STATIC_DERIVATION`）；所有 R5-B 运行时验证项均处于 `NOT_RUN`。

| 编号 | 不变量 | 候选文档自评 | 独立审核证据与反例尝试 | 独立审核结论 | 未覆盖边界 / 剩余缺口 |
|---|---|---|---|---|---|
| **INV-T01** | 广告 `createdAt/expiresAt/completedAt` 同一逻辑坐标 | `CONDITIONAL_PROVEN` | **反例成立（`CE-08`, P2；`CE-09`, P2）**：1. 跨 `HIDE→SHOW` 世代重锚时，`lineageProven` 允许新基座 `adBasis` 与请求直线偏差 `≤ tol`（5000ms），导致同一广告的 `completedAt = L_gen2(m_r)` 偏离 `createdAt + (m_r - m_b)` 最高 `±tol`，直接推翻 `TIME_COORDINATE_PROOF.md` PF-5“严格 `completedAt - createdAt = m_r - m_b`”；2. `dispatchTask` L784 采样与 L795 `createAdRequest` 之间跨越 `await runAdvance`，若在 L795 重新采样 `m_b` 会导致 `createdAt > cursorMs`（违反 `save-validation.ts:159`）。 | **FAILED_IN_DESIGN** | 跨世代偏移口径须明确是“单世代严格相等、跨世代容忍 `±tol`”还是改为跨世代仍以创建锚点/禁止漂移窗口；须锁定 `m_b` 在 `runAdvance` 前采集。 |
| **INV-T02** | 业务游标可落后，异步时间差不永久丢弃 | `PROVEN` | 正向验证：在 `PF` 模式下移除提交后 `resetWorldAnchor()`、用唯一基座 `(L0, m0)` 投影 `T(m) = max(L(m), C)`，代数上 `L(m_2) - L(m_1) = m_2 - m_1` 确实保留 IO 期间 `Δm`（覆盖 `IND-A1/A2/A4` 根因）。反例尝试：在 `UNPROVEN` 下使用 `worldFallback`，若 `adoptLoaded` 同身份不重置则同样保留；仅当单调时钟重置 `m < m0` 时必然重置相对基点（属合理物理边界）。 | **DESIGN_SOUND（运行时 `NOT_RUN`）** | R5-B 尚未实施与实测；`createGameRecord` / `restoreForeground` 在 `HIDE` 并发时的基座留存需结合 `F07-R3-REV-10` 收口。 |
| **INV-T03** | 锚点重建必须证明逻辑与采样对应 | `CONDITIONAL_PROVEN` | **反例成立（`CE-05`, P1）**：设计列出的 5 类合法基座来源（含自定义端口首建对齐 `C == wall && target == wall`）在 `application.ts:795` vs `832` 的执行顺序中与 §6.4.1 不可变 `bornCursor` 冲突——首条广告创建时未建 PF，提交后建 PF 又被 §6.4.1 禁止回溯，直接破坏自定义端口首条合法广告。 | **FAILED_IN_DESIGN** | 自定义端口首建对齐的 PF 建立时机必须在 `createAdRequest` 之前明确，且 `adoptLoaded` 同身份保留需校验 `highWater` 兼容性。 |
| **INV-T04** | 广告与业务偏移可解释 | `CONDITIONAL_PROVEN` | 代数核验：`δ = C - L(m) ≤ 2·tol - e0` 与 `e0_new = e0_prev + (Δm - Δw)` 的推导本身正确；**但反例成立（`CE-02A`/`CE-02B`, P1）**：`R3-P1-01` 把可解释的坐标偏移 `δ > 0`（`EXPLAINED_CHAIN` / `EXPLAINED_PROJECTION`）错误当作未结算真实后台区间要求 `realCovered(a, C)`，导致 §4 声称合法的 `AHEAD_GAP` 在 `HIDE` 时全部冻结。 | **FAILED_IN_DESIGN** | 必须区分“两轴坐标偏移 `δ`”与“真实未结算时间区间”；跨重启 `advanceLedger` 丢失后仍只能靠报告覆盖。 |
| **INV-T05** | 生命周期保留通知身份，出队重检 | `PROVEN` | **部分反例成立（`CE-10`, P2）**：取消 `onHide` 对 `OFFLINE_SETTLING` 的 NOOP 短路并保留 `hideTask` 方向正确；但在长任务阻塞下发生 `HIDE1(v1)→SHOW1(v2)→HIDE2(v3)→SHOW2(v4)` 时，`BACKGROUND` §5.5 仅使用单一标量 `latestShow`（被 `SHOW2` 覆写），导致 `hideTask(claim1)` 错配 `SHOW2.b` 而非其配对的 `SHOW1.b`。 | **PARTIAL_GAP（P2）** | 需将 `latestShow` 改为按版本配对的下一条 `SHOW` 通知记录，并明确 `onHide` 处于 `commitCandidate(final)` 未确认期间的同步采样边界。 |
| **INV-T06** | 每段真实后台区间有结算责任 | `CONDITIONAL_PROVEN` | **多项 P1 反例成立（`CE-01`, `CE-02A`, `CE-02B`, `CE-03`, `CE-07`）**：1. `showTask` 传 `showDone = true` 使所有 `PENDING` 接管自冻结；2. `R3-P1-01` 行 274/271 冻结所有非报告 `AHEAD_GAP` 及 `Δ < δ` 短后台；3. `a == undefined` 的 `openOffline(max(C, sampledWall))` 违反冻结 `save-validation.ts:125`；4. `CLOCK_ERROR` 重试复测不可变坏 `claim.sampledWall` 导致永不恢复。 | **FAILED_IN_DESIGN** | 同时受冷启动跨重启无法持久化 `AHEAD_UNEXPLAINED` 协议限制影响（已显式披露，待裁决）。 |
| **INV-T07** | 恢复后命令与新广告可继续 | `CONDITIONAL_PROVEN` | **多项 P1 反例成立（`CE-01`, `CE-04`, `CE-05`）**：1. `CE-04` 前台 `bornProven` 广告基座失效 + 撤销看门狗 → 永久 `AD_IN_PROGRESS` 死锁，阻断一切玩家命令与新广告；2. `CE-01` `CLOCK_ERROR` 后 `SHOW` 永久进程内冻结；3. `CE-05` 自定义端口首条对齐广告永久 `bornCursor` 失败。 | **FAILED_IN_DESIGN** | 必须为前台 `EVIDENCE_LOST` 给出有界确定性终态出口，修复 `showTask` 与自定义端口首建顺序。 |
| **INV-T08** | 已登记可信/不可信判定不可变 | `PROVEN` | 正向核验：沿用 R4 `registerAdResult`（`application.ts:989-990`）同步固定 `pendingAdReceipt.mapping`、`save-validation.ts:693` 锁死 `completedAt`，并保留原探针 `IND-C2`/`IND-D1` 语义。未发现破坏 `mapping` 不可变性的路径。 | **DESIGN_SOUND（运行时 `NOT_RUN`）** | 需确保 R5-B 实现时 `concludeAdsOnRecovery` 优先消费 `pendingAdReceipt` 且不在 `adTime.resume` 后重算 `mapping`。 |
| **INV-T09** | 异常时间不靠夹取/重开/未证明基座掩盖 | `CONDITIONAL_PROVEN` | 正向：未见夹取 `completedAt`、扩大 `clockToleranceMs` 或重开 `expiresAt`；两类门禁分离方向正确。**但存在反例（`CE-06`, P1；`CE-08`, P2）**：1. `PF-1a` 误将 BE-009 全部业务时钟门禁写成 `H - w <= tol`，弱化了恢复路径的 `w >= H` 门禁；2. `lineageProven` 允许跨世代 `±tol` 偏移变相放宽广告窗口最多 `+tol`。 | **FAILED_IN_DESIGN** | 必须分列 BE-009 在线门禁（`H - w <= tol`）与恢复/删除门禁（`w >= H`）。 |
| **INV-T10** | BE-009 物理存档与离线冻结规则不变 | `PROVEN` | **两项 P1 冲突（`CE-03`, `CE-06`）**：1. `openOffline(max(C, sampledWall))` 直接违反冻结 `save-validation.ts:125`（`startedAt <= settledUntil <= cursorMs`）与 `application.ts:1353`；2. 将 BE-009 恢复门禁误述为 `H - w <= tol` 直接冲突于 `save-repository.ts:516`、`application.ts:1428` 与 `CLOCK-R01` 冻结测试。文档标 `PROVEN` 不成立！ | **FAILED_IN_DESIGN** | 文档自评 `PROVEN` 失实，必须降级并按冻结 `save-validation.ts` 与 `recovery-clock.test.ts` 重构 `a == undefined` 建档与时钟门禁表述。 |
| **INV-T11** | 持续时间坐标一致 | `IMPLEMENTATION_PENDING` | 存在 `CE-02B`（`start > b` 混用 `C`/`L` 两轴）、`CE-08`（跨世代 `±tol` 偏离 `L` 直线）、`CE-09`（`dispatchTask` `m_b` 采样时机未锁定）、以及 §6 消费者表漏列源码消费点（`application.ts:1123`、`start.ts:38/42`、`save-validation.ts:159` 等）。 | **FAILED_IN_DESIGN** | 须补全全部源码消费者并消除 `C`/`L` 轴跨轴直接比较。 |
| **INV-T12** | 责任证据层级 | `IMPLEMENTATION_PENDING` | 被 `CE-01`、`CE-02A`、`CE-02B`、`CE-03`、`CE-07`、`CE-10` 击穿；通知采样 `a` 与出队采样分离的理念正确，但执行算法 §5.5 未能自洽实现该层级。 | **FAILED_IN_DESIGN** | 须重写 `ensureOwnership`、`showTask`、`reuseOrClassify` 与配对 `nextShow` 逻辑。 |
| **INV-T13** | 广告事务连续完成（两次独立物理提交） | `CONDITIONAL_PROVEN` | 正向：明确坚持 D-09 两次独立物理提交（`COMPLETED`、`REWARDED`）在同一 FIFO 任务连续完成，拒绝 A1 延期 `COMPLETED` 越权方案，与 `save-validation.ts:648`、`ad-reward.ts`、`save-repository.ts:1848` 兼容。观察（`OBS-01`）：R4 `adResultTask` 在 `COMPLETED` 已落盘且 `pendingAdReceipt !== null` 时同进程恢复会多写一次无害的 `COMPLETED -> COMPLETED` 提交。 | **DESIGN_SOUND（含非阻塞观察 `OBS-01`，运行时 `NOT_RUN`）** | `rewardAt` 在 `REWARDED` 写失败后跨 `restoreForeground(true)` 重放时等于重放时的 `before.cursorMs`（可能已因合成离线推进），符合 `ad-reward.ts:45` 与 `adRewardVerifier`，建议在 §8 明确措辞避免误解为原 `COMPLETED` 写入刻 `C`。 |
| **INV-T14** | 迁移门控 | `CONDITIONAL_PROVEN` | **反例成立（`CE-11`, P2）**：§9 将 `state.offline === undefined`、`!activeAdPending(state)`、无 `PENDING_HIDE_COMMIT` 三个条件合用同一个 `else` 分支（“停在 `PENDING_HIDE_COMMIT`/`BACKGROUND` 由 `hideTask` 建档”），导致当 `platformVisible === true` 且无挂起 `HIDE` 但 `activeAdPending === true`（热切 `BE10-OBS-A`）时既无 `hideTask` 可建档、又会绕过 `MIGRATION_FAILED` 守卫。 | **PARTIAL_GAP（P2）** | 须将 `!platformVisible / PENDING_HIDE_COMMIT` 延后分支与 `platformVisible && activeAdPending` 的 `MIGRATION_FAILED` 守卫显式拆开。 |

---

## 3. 专题深度独立推演与反例（审核重点 #3～#13）

### 3.1 真实零时间判定与持久化业务游标分离（审核重点 #3）

- **采样层**：`onHide` 同步记录 `a = sampledLogical`（`PF` 取 `L(m_hide)`，`BA` 取 `project(suspended)`，`UN` 取 `undefined`）；`onShow` 同步记录 `b = sampledLogical`。
- **问题定位（维度分析）**：
  - 真实后台物理时长在单调连续条件下为 $\Delta_{\text{real}} = m_{\text{show}} - m_{\text{hide}} = b - a$（同属 `L` 轴）。
  - 业务持久化游标为 $C = \text{state.cursorMs}$（属 `C` 轴）。在合法 `AHEAD_GAP` 下，$C = L(m_{\text{hide}}) + \delta = a + \delta$（$\delta > 0$）。
  - F07-R3 虽把“零时间判定”正确分离为 $b \le a$（`L` 轴内比较），但在 `ensureOwnership` 后续两行却重新把 `C` 轴与 `L` 轴混在一起：
    - 行 271：`if b != undefined and start > b` → 用 `C` 轴的 `start = C` 去比较 `L` 轴的 `b`！只要 $0 < b - a < \delta$，就会误判 `[a, b]` 无法结算（`CE-02B`）。
    - 行 274：`if aProven and start > a and not realCovered(a, start)` → 把纯坐标偏移 $\delta = C - a$ 当成了一段尚未结算的真实后台时间 `[a, C)`，要求必须有已提交离线报告覆盖 `[a, C]`（`CE-02A`）。
- **结论**：F07-R3 **并未真正完成**“真实时间与业务坐标分离”；它仅在 `zero` 一行完成了分离，随即在行 271 和行 274 用错误的方式把两个坐标轴重新耦合，导致 `AHEAD_GAP` 业务路径大面积瘫痪。

### 3.2 `AHEAD_GAP` 与 `AHEAD_UNEXPLAINED` 分类、来源证明、恢复路径与终态（审核重点 #4）

- **来源证明机制（`advanceLedger` / `basisLedger` / 报告）**：
  - 区分“仅数值满足 $\delta \le 2\cdot\text{tol} - e_0$”与“有可追溯的合法事务来源”的设计思想本身是正确的（防止无来源的游标损坏被容差掩盖）。
- **逻辑自相矛盾**：
  - 如 `CE-02A` 所示，由于 `ensureOwnership` 行 274 和 `reuseOrClassify` 行 245 在 `explainAhead != UNEXPLAINED` 之后又强加了 `and realCovered(...)`（而 `realCovered` 显式排除了 `advanceLedger` 与 `basisLedger`），导致 `EXPLAINED_CHAIN` 与 `EXPLAINED_PROJECTION` **在执行算法中毫无作用**，唯一能存活的只有 `EXPLAINED_REPORT`。
- **终态与不可恢复路径**：
  - 进程内 `AHEAD_UNEXPLAINED` 触发 `freezePersistence('SAVE_UNCERTAIN')` 后，`recoverTask` 在 `adoptLoaded` 之前拦截并返回 `{ outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' }`。
  - 这意味着进程内一旦误入 `AHEAD_UNEXPLAINED`（例如触发 `CE-01`、`CE-02A` 或 `CE-02B`），**即使玩家调用 `recoverSave` 也彻底无法恢复**，只能强杀进程冷重启——极大放大了 `CE-01`/`CE-02A`/`CE-02B` 的线上破坏半径！

### 3.3 冷启动与同进程恢复逐步推演（审核重点 #5）

| 恢复场景 | 推演路径 | 审核结果与发现 |
|---|---|---|
| **冷启动（正式 `ThreeSlotSaveRepository`）** | `initialize` → `adoptLoaded`（新实例，`adTime` 初始 `UNPROVEN`，无 `adSession`/ledger）→ `restoreForeground(true)`：有 `offline` 则结算；无 `offline` 且 `wall > C` 则 `synthesize`；`concludeAdsOnRecovery` 将冷 `SHOWING` 终结为 `AD_ABANDONED`、已落盘 `COMPLETED` 重放 `applyAdReward`；最后 `adBasis` 或 `C == wall` 重建 `PF`。 | 基本成立；但 `AHEAD_UNEXPLAINED` 跨重启丢失（`R3-P2-01` 已显式交负责人裁决）。需注意若冷启动 `wall < H`（哪怕 1ms），`restoreForeground` L1428 必返 `CLOCK_ERROR`（`F07-R3-REV-06`）。 |
| **冷启动（自定义 `SaveRepository`）** | `initialize` → `adoptLoaded` → 直接返回（`application.ts:448-458` 不调 `restoreForeground(true)`）。`adTime` 停在 `UNPROVEN`。 | 1. §5.7 未说明自定义端口冷启动不运行 `synthesize`/`concludeAdsOnRecovery`（`F07-R3-REV-12`）；<br>2. 首条 `BEGIN_AD` 在 `C == wall` 时被 §6.4.1 永久标 `bornCursor` 导致回归失败（`F07-R3-REV-05`）。 |
| **同进程 `recoverSave`（同身份）** | `adoptLoaded` 检测到 `epoch + generation` 一致 → 不清空 `adTime`（修复 `R5-AUDIT-03`），若 `m < active.mono` 降级 `UNPROVEN`；若 `responsibility === AHEAD_UNEXPLAINED` 则在 `adoptLoaded` 前拦截冻结。 | 修复 `DP-A2-AUDIT03` 方向正确；但需注意若 `recoverSave` 在 `COMPLETED` 已落盘（`SAVE_UNCERTAIN`）或 `REWARDED` 写失败（`SAVE_IO`）后重入，且 `pendingAdReceipt !== null`，R4 `concludeAdsOnRecovery` → `adResultTask` 会产生一次无害但冗余的 `COMPLETED -> COMPLETED` 提交（`OBS-01`）。 |
| **恢复中断（`HIDE` 发生在 `restoreForeground` 各阶段）** | 报告提交前中断：保留 `offline`，`BACKGROUND`，下次 `SHOW` 续算（符合 `LIFE-T01/T03`）；<br>报告提交中/提交后中断：保留报告 #1，暂停 `concludeAds`/`upgradeConfig`，转 `PENDING_HIDE_COMMIT`，交由 `hideTask` 建 `offline #2`。 | 方向正确（修复 `IND-B1`/`DP-B1`/`DP-B2`/`DP-A2-AUDIT02`），但：`LIFECYCLE §4 #8` 要求在 `commitCandidate(final)` 未返回时 `onHide` 同步按 `final.cursorMs` 建新 `away` 不可实现且会破坏 `r4-time-evidence.test.ts:333-355`（`F07-R3-REV-10`）；且 `upgradeSaveConfiguration` 门控与 `BE10-OBS-A` 混写（`F07-R3-REV-11`）。 |

### 3.4 墙钟前跳、回退与冻结 BE-009 时钟门禁（审核重点 #6）

- **两类门禁分离原则（F07-04）**：将 `|Δm - Δw| > tol` 限定为仅降级广告证据（`UNPROVEN`）而不阻断普通业务推进，避免对 BE-009 新增业务阻断，方向正确。
- **冻结 BE-009 时钟门禁核对（`F07-R3-REV-06`, P1）**：
  - 核对源码发现 BE-009 实际存在两档业务门禁，而非文档声称的单一 `H - w <= tol`：
    1. 在线采样 `sampleClock`（`application.ts:268`）：`state.clock.highWaterMs - wall > tolerance` → `CLOCK_ERROR`（允许 `≤ tol` 回退）；
    2. 正式恢复 `restoreForeground`（`application.ts:1428`）、自定义 `showTask`（`application.ts:1398`）、三槽仓库 `recoveryClockValid`（`save-repository.ts:516`）、删档授权（`application.ts:1716, 1757`）：**严格 `wall < highWaterMs` 即 `CLOCK_ERROR`**（见 `tests/backend/be-009/recovery-clock.test.ts:55` `CLOCK-R01`：回退 1ms 即失败）。
- **墙钟前跳与 `R3-P2-02`（`F07-R3-REV-03`, P1）**：
  - BE-009 确实不拒绝墙钟前跳；但 BE-009 合法建档方式永远是 `offline.startedAt = state.cursorMs`（`application.ts:1353`），待 `SHOW` 时以 `min(wall, deadline)` 结算 `[cursorMs, wall]`。
  - F07-R3 在 `a == undefined` 时改成 `start = max(C, sampledWall)` 且不做 ONLINE 推进、直接 `openOffline(start)`，彻底违背 `save-validation.ts:125`（`startedAt <= settledUntil <= cursorMs`）。
- **广告门禁作用范围**：`PF-1b` 失败后广告证据降级 `UNPROVEN` 时，必须同时处理在途 `bornProven` 广告的终态出口（见 `F07-R3-REV-04`），不得仅撤看门狗而令其永远停在 `SHOWING`。

### 3.5 `PENDING_HIDE_COMMIT` 状态保证、后台覆盖及责任移交（审核重点 #7）

- **三阶段交接设计目标**：`onHide` 同步建 `pendingClaim` → `hideTask` 保证建档/覆盖 → `showTask` 兜底消费未结 `pendingClaim` 后再 `restoreForeground`。
- **三处实现级设计缺陷**：
  1. **`F07-R3-REV-01`（P1）**：`showTask` 调用 `ensureOwnership(claim, show.b, true)` 传入了错误的 `showDone = true`，直接切断了“由 `showTask` 代为建档”的唯一路径，导致 `CLOCK_ERROR` 等失败后残留的 `PENDING_HIDE_COMMIT` 全部触发永久 `AHEAD_UNEXPLAINED` 冻结。
  2. **`F07-R3-REV-07`（P2）**：`ensureOwnership` 行 256 对 `a == undefined` 的 `CLOCK_ERROR` 重试仍检查最初同步捕获且不可变的 `claim.sampledWall`，即使设备墙钟后续恢复正常，重试也会无限返回 `CLOCK_ERROR`，与 `LIFECYCLE §7`“时钟恢复后重采”自相矛盾。
  3. **`F07-R3-REV-03`（P1）**：`a == undefined` 且 `sampledWall > C` 时试图 `openOffline(sampledWall)` 违反 `save-validation.ts:125`。

### 3.6 HIDE/SHOW 长任务排队与多区间交错（审核重点 #8）

- **构造交错序列**：前序慢 IO 任务 `T0` 耗时 10s，期间依次入队：
  `HIDE1(v=1, a1=1000) → SHOW1(v=2, b1=1000) → HIDE2(v=3, a2=6000) → SHOW2(v=4, b2=9000)`。
- **独立推演（`F07-R3-REV-10`, P2）**：
  - `T0` 结束后 `hideTask(claim1)` 出队，按 §5.5 行 282 取 `latestShow.b`。此时 `latestShow` 已被 `SHOW2` 覆写为 `{v=4, b=9000}`，于是 `hideTask(claim1)` 误判 `b = 9000 > a1 = 1000`，以 `startedAt = 1000` 建档 `offline #1`；随后 `showTask(v=2)` 因非最新 SHOW 跳过恢复，`hideTask(claim2)` 复用 `offline #1`，`showTask(v=4)` 结算 `[1000, 9000]`——原本 0ms 的 `bg1` 与 5s 的 `[1000, 6000]` 被静默吞并成离线区间！
  - 此外，当 `HIDE` 落在 `commitCandidate(final)` 的异步 IO 窗口内（`LIFECYCLE §4 #8`），`final` 尚未物理确认，不能在 `onHide` 同步阶段覆写 `away`；应保持既有 `away`（以兼容 `r4-time-evidence.test.ts:333-355`）并在 `commitCandidate(final)` 确认后、`hideTask` 建档 `offline #2` 时交接。

### 3.7 `bornProven`、`bornCursor`、`adClockNow` 与回调证据连续性（审核重点 #9）

经逐行追踪，发现四项结构性缺陷：

1. **自定义端口首建对齐冲突（`F07-R3-REV-05`, P1）**：`createAdRequest`（L795）早于自定义端口首建对齐 `resumeAdTime`（L832），按 §6.4.1“创建时非 PF 永久 `bornCursor`”规则，直接破坏 `ad-flow.test.ts` 的 `GOLD`/`BAIT`/`RESET`/`DUPLICATE` 既有回归测试。
2. **前台 `EVIDENCE_LOST` 永久死锁（`F07-R3-REV-04`, P1）**：`bornProven` 广告在前台遭遇基座失效（mono 重置或 `PF-1b` 失败）且无回调时，看门狗被撤、前台 `tick` 仅标 `markEvidenceLost`、`onShowRestoreEnd` 永不触发 → 永久 `SHOWING` / `AD_IN_PROGRESS`。
3. **跨世代 `lineageProven` 与 `adClockNow` 四项偏差（`F07-R3-REV-08`, P2）**：
   - `lineageProven` 规则 2/3 允许新基座与请求直线在同刻偏差 `≤ tol`（5000ms），跨 `HIDE→SHOW` 后用新世代 `L_gen2` 映射回调会使 `completedAt - createdAt` 偏离 `m_r - m_b` 最高 `±tol`，且在墙钟慢漂 `-2500ms` 时使实际经过 `62,000ms`（超过 `60,000ms` 窗口）的广告仍被判 `REWARDED`（`CE-08`），违背 `TIME_COORDINATE_PROOF.md` PF-5；
   - `adClockNow` 优先级 1（`away`）仅写“墙钟/highWater 合法”，未写明 `mapAdReceipt`（`ad-time.ts:76`）强制要求的 `|offset - (mono - startMono)| <= tolerance`；
   - `adClockNow` 优先级 2（原 anchor 世代仍覆盖 `m`）在 `HIDE` 后因 `AdTimeEvidence.close(hideMono)` 已设定 `endMono = hideMono` 而不可达；
   - `restoreForeground` 中 `concludeAdsOnRecovery`（L1510）先于 `resumeAdTime`（L1516）执行，当 `away` 在 L1510 保留了 `SHOWING` 而 L1516 `resumeAdTime` 才判定新世代 `lineageProven = false`（`broken = true`）并清除 `away`/`suspended` 时，若 `onShowRestoreEnd` 未安排在 `resumeAdTime` 之后再次检查，将滑入前台死锁。
4. **`dispatchTask` 跨越 `await runAdvance` 的采样与 `onHide` 竞态（`F07-R3-REV-09`, P2）**：`m_b` 若在 `createAdRequest`（L795）重采将导致 `L(m_b) > cursorMs`（违反 `save-validation.ts:159`）；若 `onHide` 在 `await runAdvance`（L787）期间抵达，`adTime.mode` 已切为 `BACKGROUND_AWAY`，按 §6.4.1 会误将 PF 发起的 `BEGIN_AD` 降格为永久 `bornCursor`。

### 3.8 按 R4 源码穷举全部广告时间消费者与端点边界（审核重点 #10）

基于对固定 R4 源码快照 `5d380120cdb4b39801c2265f0858feb801f1a508` 下全部 `packages/**/*.ts` 的静态扫描，完整广告时间消费者共 **21 处**（比 `R5_B_DESIGN_BASELINE.md` §6 的 15 行多出 **6 处未列明源码消费点**）：

| # | 源码位置 | 消费行为 | 坐标口径 | 是否在基线 §6 列出 | 端点 / 缺证核验 |
|---|---|---|---|---|---|
| 1 | `application.ts:784-787` | `dispatchTask` 采样并 `runAdvance(max(L,C))` | 业务 `max(L,C)` + 广告 `L` | 是（#1） | 缺 `m_b` 绑定与 `await runAdvance` 期间 `onHide` 规则（`F07-R3-REV-09`） |
| 2 | `application.ts:830-833` | 自定义端口首建对齐 `resumeAdTime` | `C == wall && target == wall` | 否（仅在 §3） | **与 §6.4.1 冲突（`F07-R3-REV-05`, P1）** |
| 3 | `application.ts:849, 871` | `createAdRequest` 写入 `createdAt` | PF 取 `L(m_b)`；UN 取 `C` | 是（#2/#3） | 必须满足 `createdAt <= next.cursorMs`（`save-validation.ts:159`） |
| 4 | `application.ts:872` | `expiresAt = createdAt + requestTimeoutMs` | 同 `createdAt` | 是（#4） | 含端点；安全整数越界 → `NUMERIC_LIMIT` |
| 5 | `application.ts:910` | `quotaDay = state.ads.quotaDay` | 业务 `C`（`businessDay(C)`） | 是（#14） | 正确，不与 `L` 混用 |
| 6 | `application.ts:916` | `adCreatedMono.set(id, createdMono)` | 广告 `m_b` | 是（#5） | 须与 `createdAt` 同一 `m_b`，不能等 `runAdvance` 后重采 |
| 7 | `application.ts:960-973` | `armAdWatchdog`（`total = expiresAt - createdAt`，`+5000ms`） | 广告单调增量 | 是（#10） | 基座失效撤看门狗但前台无替代终态（`F07-R3-REV-04`, P1） |
| 8 | `application.ts:975-990` | `registerAdResult` 同步固定 `pendingAdReceipt.mapping` | 广告 `adTime.map` | 是（#6） | 缺证固定 `AD_TIME_UNVERIFIED` 且不可变（`INV-T08` 成立） |
| 9 | `application.ts:996-1002` + `ad-time.ts:39-83, 169-174` | `mapReceipt` / `mapAdReceipt` | PF 唯一 anchor / BA `away` | 是（#7） | 严格检查 `highWater - wall <= tol` 与 `|Δm - Δw| <= tol` |
| 10 | `application.ts:1018-1033` | `advanceConfirmedTo(mapping.logical)` | 业务 `C ← max(C, mapping.logical)` | 是（#8） | `offline !== undefined \|\| !foreground` 不执行 |
| 11 | `application.ts:1069-1084` | `adWatchdogTask` → `AD_ABANDONED` | 平台未决兜底 | 是（#11） | 冻结/非 READY 不写；见 #7 前台撤看门狗死锁 |
| 12 | `application.ts:1123-1125` | **回调窗口判定** `mapping.logical < createdAt \|\| mapping.logical > expiresAt` | 广告 `L` | **否（漏列）** | `expiresAt - 1` 合法、`expiresAt` 合法（含端点）、`expiresAt + 1` → `AD_EXPIRED`（严格 `>`） |
| 13 | `application.ts:1135` | `completedRequest.completedAt = mapping.logical` | 广告 `L` | 是（#12） | 缺证路径无 `completedAt` |
| 14 | `application.ts:1163-1172` | `adTimeoutAfterAdvance` 正常超时仲裁 | PF 用 `adClockNow > expiresAt`；UN `bornCursor` 用 `C > expiresAt` | 是（#9） | `expiresAt - 1` / `expiresAt` 保留，`expiresAt + 1` → `AD_EXPIRED`；缺证 `bornProven` 前台死锁（`F07-R3-REV-04`） |
| 15 | `application.ts:1174-1213` | `concludeAdsOnRecovery`（含 L1205 活体 `SHOWING` 超时判定） | 回调优先 → `bornProven` 用 `adClockNow` / `bornCursor` 用 `C` / 冷启动 `AD_ABANDONED` | 仅在 §6.4，**表内漏列 L1205** | 与 `resumeAdTime` 顺序交互存在 `broken` 漏收尾风险（`F07-R3-REV-08`） |
| 16 | `ad-reward.ts:45-56, 108` | `applyAdReward`（`rewardAt = before.cursorMs`、`speedUntil`、`usedByDay[quotaDay]`） | 业务 `C` | 是（#13） | 冻结不可改；重放与首次等价 |
| 17 | `ad-policy.ts:30, 128` | `adBusinessQualification`（`report.claimExpiresAt <= state.cursorMs`） | 业务 `C` | 是（#15） | 冻结不可改；`GOLD` 资格以发起时 `C` 为准（D-11） |
| 18 | `save-validation.ts:159-161, 693-699` | **物理槽时间不变量** `createdAt <= cursorMs`、`completedAt ∈ [createdAt, expiresAt]` | 业务 `C` + 广告 `L` | **否（漏列）** | 冻结不可改；约束 `m_b` 采样必须早于 `runAdvance` |
| 19 | `save-retention.ts:52` | **报告裁剪** `report.claimExpiresAt <= state.cursorMs`（豁免活动 GOLD 请求） | 业务 `C` | **否（漏列）** | 冻结不可改；与业务日/GOLD 口径一致 |
| 20 | `game-core/src/engine/start.ts:38, 42` | **BAIT 预留校验** `createdAt > cursorMs \|\| expiresAt <= createdAt` 及 `completedAt` 范围 | 业务 `C` + 广告 `L` | **否（漏列）** | 冻结不可改；`createdAt = L(m_b) <= C` 时兼容 |
| 21 | `game-core/src/engine/world.ts:29, 42, 51, 60` + `views.ts:239` | **`speedUntil` 生效/到期边界与 `quotaDay` 跨日滚动** | 业务 `C` | **否（漏列）** | 冻结不可改；均属业务坐标 `C` |

- **`expiresAt - 1` / `expiresAt` / `expiresAt + 1` 边界核验**：
  - 回调路径（`application.ts:1123`）：`mapping.logical > request.expiresAt` 为严格大于，故 `expiresAt - 1` 与 `expiresAt` 合法发奖，`expiresAt + 1` 为 `AD_EXPIRED`；
  - 正常超时路径（`R5_B_DESIGN_BASELINE.md` §6.4.5）：`now > req.expiresAt` 为严格大于，与 `FINAL_DESIGN_SPEC.md` §2.3 & §3 一致；
  - 缺证路径：`bornCursor` 按 R4 走 `C > expiresAt`、回调 `AD_TIME_UNVERIFIED`；`bornProven` 缺证时恢复期收尾 `AD_ABANDONED`，但**前台缺证路径存在死锁缺陷（`F07-R3-REV-04`）**。

### 3.9 `COMPLETED`、`REWARDED` 两次物理提交异常窗口、复跑与重复回调（审核重点 #11）

- **两次提交边界**：
  1. 物理提交 #1（`application.ts:1137`）：写入 `COMPLETED` + `completedAt = mapping.logical` + `stateRevision + 1`；
  2. 物理提交 #2（`application.ts:1150`）：调用确定性纯函数 `applyAdReward(this.state!)` 写入 `REWARDED` + 奖励 + 配额 + AD 流水 + 级联 + `stateRevision + 1`。
- **异常窗口核验**：
  - 提交 #1 失败（`SAVE_IO`）：`freezePersistence`，`pendingAdReceipt` 保留；同进程 `recoverSave` 读回 `SHOWING` 并重试；跨进程重启丢失 `pendingAdReceipt`，冷启动终结为 `AD_ABANDONED`（不发未证明奖励）。
  - 提交 #1 `SAVE_UNCERTAIN`（物理槽可能已写 `COMPLETED`）：`recoverSave` 扫描三槽裁决。若已写 `COMPLETED`，进入 `concludeAdsOnRecovery` 重放 `applyAdReward` 一次；若未写，同进程重试或冷启动 `AD_ABANDONED`。
  - 提交 #2 失败（`SAVE_IO` / `SAVE_UNCERTAIN`）：`COMPLETED` 已在盘上；若 `REWARDED` 已落盘（`SAVE_UNCERTAIN`），`adoptLoaded` 读回 `REWARDED`，`adResultTask` L1105 直接清理返回，绝不二次发奖；若 `REWARDED` 未落盘，由 `concludeAdsOnRecovery` 按盘上 `COMPLETED` 前态重放一次 `applyAdReward`。
  - **非阻塞观察（`OBS-01`）**：在 R4 `application.ts:1105-1137` 与 `1175-1197` 中，当 `COMPLETED` 已落盘且同进程 `pendingAdReceipt` 仍未清空时，`concludeAdsOnRecovery` 会先调用 `adResultTask`，而 L1105 未对 `COMPLETED` 提前跳转，导致先多执行一次 `COMPLETED -> COMPLETED` 物理写盘再执行 `applyAdReward`。虽然 `save-validation.ts:648` 允许且不重复发奖，但会多消耗一次物理 `stateRevision` 写盘，建议在 R5-B 实施设计中明确是否短路跳过重复 `COMPLETED` 提交。
- **重复回调**：`registerAdResult`（`application.ts:977, 984`）同步检查 `session.settled` 并立即置 `true`，同一 `requestId` 重复回调被幂等忽略；终态由 `save-validation.ts:649-651, 693-699` 物理锁死。

### 3.10 文档串查与 R5-B 实施验收计划可执行性/可判定性核验（审核重点 #12）

| 串查项 | 发现的不一致 / 不可执行项 | 严重度 |
|---|---|---|
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 vs `IMPLEMENTATION_ACCEPTANCE_PLAN.md` §7 `ACC-F07-AHEAD-01..03` | 验收计划要求 `advanceLedger` 链（`WORLD_ONLY`/`AD_MAPPING`/`ADOPT`）“可继续”，但设计算法行 274 必然返回 `AHEAD` 并永久冻结——**验收与设计直接冲突，不可能同时满足**。 | **P1**（归入 `F07-R3-REV-02`） |
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 vs `LIFECYCLE_TRANSITION_DESIGN.md` §7 & `ACC-CUSTOM-02` / `ACC-CLOCK-02` | `LIFECYCLE §7` 要求 `CLOCK_ERROR` 后保留 `PENDING` 并由下次 `SHOW` 在 `showTask` 内建档后结算，但 `showTask` 传 `showDone = true` 必然自冻结且重试复测不可变坏 `claim.sampledWall`——**设计不可执行**。 | **P1**（归入 `F07-R3-REV-01`、`F07-R3-REV-07`） |
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.8 vs `IMPLEMENTATION_ACCEPTANCE_PLAN.md` §7 `ACC-F07-WALL-01..03` | 验收要求测试 `a` 不可证明时前跳 `start > b` 冻结及 `openOffline(max(C, sampledWall))`，但 `save-validation.ts:125` 禁止 `startedAt > cursorMs`，且 `UNPROVEN` 下 `b` 不可证明——**用例前置条件无法合法构造**。 | **P1**（归入 `F07-R3-REV-03`） |
| `R5_B_DESIGN_BASELINE.md` §6.4.5 vs `IMPLEMENTATION_ACCEPTANCE_PLAN.md` §7 `ACC-F07-WATCHDOG-01` | 验收断言“撤销看门狗，不用 `C` 兜底；终态仅由 SHOW 收尾或回调产生”，直接将前台 `EVIDENCE_LOST` 死锁固化为验收标准。 | **P1**（归入 `F07-R3-REV-04`） |
| `R5_B_DESIGN_BASELINE.md` §6.4.1 vs `IMPLEMENTATION_ACCEPTANCE_PLAN.md` §5.1 `GATE-REG140` | `GATE-REG140` 要求原 140 项 BE-010 回归零修改全绿，但 §6.4.1 不可变 `bornCursor` 会直接打红 `ad-flow.test.ts` 的自定义端口测试。 | **P1**（归入 `F07-R3-REV-05`） |
| 文档元数据与编号一致性 | `INVARIANT_VERIFICATION_MATRIX.md` 与 `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` 顶部仍标 `BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（未同步更新为 `BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`）；`PROPOSED_TIME_MODEL.md` 存在两个 `### 3.5` 标题；`INVARIANT_VERIFICATION_MATRIX.md` 将 `INV-T10` 标为 `PROVEN` 与实查冲突。 | **P2 / OBS**（归入 `F07-R3-REV-12`、`OBS-02`） |

### 3.11 冻结规则、公共契约、BE-009 三槽与恢复不变量兼容性（审核重点 #13）

- **公共契约（`packages/contracts/src/index.ts`、`docs/interfaces/contracts.ts`）**：F07-R3 坚持零新增错误码、零修改 `AdProvider`/`AdRequest`/`AdPlaybackResult`/`SaveEnvelope`，**方向兼容**。
- **冻结 BE-009 兼容性破口**：
  1. `save-validation.ts:125`（`startedAt <= settledUntil <= cursorMs`）与 `application.ts:1353` 被 `F07-R3-REV-03` 直接打破；
  2. `save-repository.ts:516`、`application.ts:1428` 与 `CLOCK-R01`（`wall >= highWaterMs` 零容差恢复门禁）被 `F07-R3-REV-06` 误述；
  3. `save-validation.ts:159` 与 `game-core/src/engine/start.ts:38`（`createdAt <= cursorMs`）对 `dispatchTask` `m_b` 采样时机提出硬约束（`F07-R3-REV-09`）。

---

## 4. 历史缺陷、原始证据与当前验证覆盖边界映射（审核重点 #14）

> **证据身份严格区分**：
> - `61/61`、`8/8`、`4/4`、`6/6` 以及本轮实测 `663/663`、`639/639` **仅证明文件字节完整性（SHA-256），不代表任何运行时测试通过**。
> - F07-R3 尚无任何生产源码修改，**F07-R3 生产运行时绿测数为 0（`NOT_RUN`）**。

| 历史缺陷 / 证据源 | 归档历史结果（`ARCHIVED_HISTORICAL_EVIDENCE`） | 对应设计约束 | 当前 F07-R3 设计覆盖状态（`STATIC_DERIVATION`） | 当前覆盖边界与未关闭风险 |
|---|---|---|---|---|
| **原 Gemini R4 `BE10-R4-QA-01`**（`IND-A1/A2/A3/A4`） | 原日志与固定 R4 复跑一致：`11 tests / 5 pass / 6 fail`（`IND-A1..A4` 与 `IND-B1` 双入口 FAIL；`QA03/B2/C1/C2/D1` PASS）；原 `SHA256SUMS.txt` `61/61` 完整 | 统一时间协调器（移除提交后 `resetWorldAnchor()`）、`createGameRecord`/`restoreForeground` 同基座、`suspended` 投影 | `IND-A1/A2/A4` 根因设计闭环；**但 `IND-A3`（failed-HIDE `CLOCK_ERROR` 后恢复）被 `F07-R3-REV-01` 与 `F07-R3-REV-07` 重新破坏** | 无 R5-B 运行时验证（`NOT_RUN`） |
| **原 Gemini R4 `BE10-R4-QA-02`**（`IND-B1 direct/provider`） | 原始与复跑均 FAIL（双入口均 `cursor=T+2000, now=T+67600, AD_EXPIRED`） | `onHide` 取消 `OFFLINE_SETTLING` NOOP、L3 报告后暂停转 `PENDING_HIDE_COMMIT`、`hideTask` 建 `offline #2` | 主路径闭环，但受 `F07-R3-REV-10`（`commitCandidate(final)` 期间 `away` 语义冲突）及 `F07-R3-REV-02`（`AHEAD_GAP` 叠加时冻结）牵连 | 无 R5-B 运行时验证（`NOT_RUN`） |
| **A1 设计红测**（`DP-CTRL-1`, `DP-A1..A4`, `DP-B1`, `DP-B2`） | `8 tests / 1 pass / 7 fail`（`DP-CTRL-1` PASS；其余 7 项预期 RED，证明 R4 缺陷存在） | 统一坐标基座 + L1/L2/L3 + `MIGRATING` 期间允许 `hideTask` 建档 | `DP-A1/A2/A4/B1/B2` 根因设计对齐；**`DP-A3` 受 `F07-R3-REV-01`/`07` 破坏** | 属 `NEW_DESIGN_PROBE` 红测基线，非 R5-B 绿测 |
| **A2 审计红测**（`DP-A2-AUDIT02/03/04`） | `3 tests / 0 pass / 3 fail`（全 RED，证实 `R5-AUDIT-02/03/04` 为真实缺陷） | `R5-AUDIT-02`：§9 迁移门控；<br>`R5-AUDIT-03`：`adoptLoaded` 同身份不重置；<br>`R5-AUDIT-04`：统一坐标不拆轨 | `AUDIT-03` 与 `AUDIT-04` 根因清晰；**`AUDIT-02` 的 §9 门控存在与 `BE10-OBS-A` 混写缺陷（`F07-R3-REV-11`）** | 属 `NEW_DESIGN_PROBE` 红测基线，非 R5-B 绿测 |
| **R4 既有 140 项回归 + BE-009 246 项** | R4 归档日志显示当时通过（未在 F07-R3 重跑） | `GATE-REG140`、`verify:be009` 246/246 零破坏 | **静态推演检出直接回归冲突**：`F07-R3-REV-05` 破坏 `ad-flow.test.ts` 自定义端口用例；`F07-R3-REV-03` 与 `F07-R3-REV-06` 破坏 `save-validation.ts:125` 与 `recovery-clock.test.ts` `CLOCK-R01` | 本轮均未运行（`NOT_RUN`） |
| **平台真机 / 微信 SDK / 24h 性能 / `ISS-005` / `IF-012`** | 历史 `NOT_RUN` | 不因本轮设计改变状态 | 保持 `NOT_RUN` | 不得由 Node 模拟推导真机通过 |

---

## 5. 完整缺陷、观察、证据限制与 `NOT_RUN` 清单

### 5.1 阻塞缺陷（P1 — 必须返工解决后方可重新送审）

| ID | 级别 | 问题简述 | 核心定位 | 对应最小反例 |
|---|---|---|---|---|
| `F07-R3-REV-01` | **P1** | `showTask` 在 `restoreForeground` 前以 `showDone = true` 调用 `ensureOwnership`，导致所有非零 `PENDING_HIDE_COMMIT` 接管直接 `AHEAD_UNEXPLAINED` 永久冻结 | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 L268–270, L289–295 | `CE-01` |
| `F07-R3-REV-02` | **P1** | `R3-P1-01` 行 274/245 强加 `realCovered`（排除 ledger）使 `explainAhead` 非报告分支全部成为死代码、合法 `AHEAD_GAP` 一 HIDE 即冻结；且行 271 `start > b` 混比 `C` 轴与 `L` 轴导致 `0 < Δ < δ` 短后台误冻结 | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §2.3, §5.5 L242–247, L271–275；`R5_B_DESIGN_BASELINE.md` §4, §7；`IMPLEMENTATION_ACCEPTANCE_PLAN.md` `ACC-F07-AHEAD-01..03` | `CE-02A`, `CE-02B` |
| `F07-R3-REV-03` | **P1** | `a == undefined` wall fallback（含 `R3-P2-02` 前向跳变）执行 `openOffline(max(C, sampledWall))` 且不做 ONLINE 推进，直接违反冻结 `save-validation.ts:125`（`startedAt <= settledUntil <= cursorMs`）与 `application.ts:1353`；且 §5.8 宣称的 `b` 安全阀在 `UNPROVEN`/`PF-1b` 下不可达 | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §2.3, §5.5 L255–257, L276, §5.8；R4 `save-validation.ts:111-112, 125`、`application.ts:1353` | `CE-03` |
| `F07-R3-REV-04` | **P1** | 前台 `bornProven` 广告遇基座失效（mono 重置或 `PF-1b` 失败）且无回调时，看门狗被撤销而 `arbitrate` 仅标 `markEvidenceLost` 不终结、`onShowRestoreEnd` 永不触发，造成永久 `AD_IN_PROGRESS` 死锁 | `R5_B_DESIGN_BASELINE.md` §6.1, §6.4.3, §6.4.5；`IMPLEMENTATION_ACCEPTANCE_PLAN.md` `ACC-F07-WATCHDOG-01` | `CE-04` |
| `F07-R3-REV-05` | **P1** | §6.4.1 不可变 `bornCursor` 绑定在 `createAdRequest`（L795），早于自定义端口首建对齐 `resumeAdTime`（L832），导致既有的自定义端口首条对齐广告（`ad-flow.test.ts` `GOLD`/`BAIT`/`RESET`/`DUPLICATE`）全部退化为 `AD_TIME_UNVERIFIED` 失败 | `R5_B_DESIGN_BASELINE.md` §3, §6.4.1；R4 `application.ts:795, 830-833`、`tests/backend/be-010/ad-flow.test.ts:108-168` | `CE-05` |
| `F07-R3-REV-06` | **P1** | 将 BE-009 业务时钟门禁统一误述为 `H - w <= tol`，忽略恢复/删除路径（`application.ts:1398, 1428, 1716, 1757`、`save-repository.ts:516`、`CLOCK-R01`）的零回拨门禁 `w >= H`，引发 BE-009 回归风险及 `R3-P2-02` 建档与恢复门禁错位 | `R5_B_DESIGN_BASELINE.md` §2；`TIME_COORDINATE_PROOF.md` §2 `PF-1a`/`PF-3`；`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.8；R4 `recovery-clock.test.ts:55` | `CE-06` |

### 5.2 重要设计缺陷（P2 — 须在同轮返工一并修补）

| ID | 级别 | 问题简述 | 核心定位 | 对应反例 |
|---|---|---|---|---|
| `F07-R3-REV-07` | **P2** | `a == undefined` 遇 `CLOCK_ERROR` 保留 `claim` 后，`ensureOwnership` 行 256 重试仍校验不可变旧 `claim.sampledWall`，时钟恢复后仍永不恢复 | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 L256 vs `LIFECYCLE_TRANSITION_DESIGN.md` §7 | `CE-07` |
| `F07-R3-REV-08` | **P2** | `adClockNow` 与 `lineageProven` 四处缺口：跨世代 `±tol` 偏移破坏 PF-5 `completedAt - createdAt = m_r - m_b` 并最多放宽窗口 `+tol`；Branch 1（`away`）漏写 `|Δm - Δw| <= tol`；Branch 2（原 anchor）在 `close(hideMono)` 后不可达；`concludeAdsOnRecovery` 早于 `resumeAdTime` 存在 `broken` 漏收尾风险 | `R5_B_DESIGN_BASELINE.md` §6.4.2–§6.4.5；`TIME_COORDINATE_PROOF.md` PF-5；R4 `ad-time.ts:76, 181, 248`、`application.ts:1510-1516` | `CE-08` |
| `F07-R3-REV-09` | **P2** | `dispatchTask` 中 `m_b` 采样时机未锁定在 `await runAdvance`（L787）前（重采则破坏 `save-validation.ts:159`）；且 `await runAdvance` 期间抵达 `onHide` 会令 `createAdRequest`（L795）误将 PF 发起的广告降格为永久 `bornCursor` | `R5_B_DESIGN_BASELINE.md` §6, §6.4.1；R4 `application.ts:784-795, 916`、`save-validation.ts:159` | `CE-09` |
| `F07-R3-REV-10` | **P2** | 长任务阻塞下的多区间交错（`HIDE1→SHOW1→HIDE2→SHOW2`）用全局标量 `latestShow` 导致 `claim1` 错配 `SHOW2.b` 吞并前台；且 `LIFECYCLE §4 #8` 要求 `commitCandidate(final)` 未返回时 `onHide` 同步按 `final.cursorMs` 重建 `away` 不可实现且破坏 `r4-time-evidence.test.ts:333-355` | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 L282；`LIFECYCLE_TRANSITION_DESIGN.md` §4 #8, §3 L3 | `CE-10` |
| `F07-R3-REV-11` | **P2** | §9 迁移门控把 `!platformVisible / PENDING_HIDE_COMMIT` 延后逻辑与 `platformVisible && activeAdPending` 热切 `MIGRATION_FAILED` 守卫（`BE10-OBS-A`）合并至同一 `else` 分支 | `R5_B_DESIGN_BASELINE.md` §9 L272–278；R4 `save-migration.ts:111` | `CE-11` |
| `F07-R3-REV-12` | **P2** | 基线 §6 广告时间消费者矩阵漏列 6 处源码消费点；§5.7 冷启动裁决未区分自定义端口不走 `restoreForeground(true)` 的边界；`INV-T10` 自评 `PROVEN` 失实且若干文档头部状态标识滞后 | `R5_B_DESIGN_BASELINE.md` §6；`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.7；`INVARIANT_VERIFICATION_MATRIX.md` | 静态串查清单 |

### 5.3 非阻塞观察与协议限制（Observation / Governance Decision）

- **`OBS-01`（非阻塞观察）**：R4 `application.ts:1105-1137` + `1175-1197` 在 `COMPLETED` 已落盘且同进程 `pendingAdReceipt !== null` 时会经 `adResultTask` 写一次冗余 `COMPLETED -> COMPLETED` 提交再发奖（不双发奖励，`save-validation.ts:648` 允许）；建议在 R5-B 实施时直接由 `COMPLETED` 进入 `applyAdReward`。
- **`OBS-02`（非阻塞观察 + 待负责人冻结裁决）**：`R3-P2-01` 披露的“`AHEAD_UNEXPLAINED` 与 `advanceLedger`/`basisLedger` 跨进程重启丢失（不改三槽协议无法持久化）”属真实协议边界，须由项目负责人在后续候选重新送审通过后显式裁决是否接受；另 `PROPOSED_TIME_MODEL.md` 存在重复章节号 `### 3.5`（轻微笔误）。

### 5.4 明确标记为 `NOT_RUN` 的事项

1. 实时 GitHub 远端分支 HEAD（含 `3e8c4520627a6dbae77a5efb476a587a2ca87ff7`）及授权实时复核：`NOT_RUN`（离线只读模式）。
2. F07-R3 任何生产源码修改与运行时测试（`ACC-*`、`GATE-*`）：`NOT_RUN`（当前为设计阶段，无 R5-B 代码）。
3. 固定 R4 基线源码快照在隔离工作树内的本机构建与测试重跑（`npm run verify:be010`、`verify:be009`、Node/Cocos `dist-consumer`）：`NOT_RUN`（本轮纯静态源码核验已检出 6 项 P1 设计级阻塞缺陷，无需为通过性作无意义运行）。
4. 真实微信广告 SDK、微信时间采样、微信文件系统与可靠存储锁、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、`IF-012`：`NOT_RUN`。

---

## 6. 建议的下一步门禁

1. 由唯一预授权代归档人 **Codex** 将本声明、本报告及下列推演/证据原样代归档至 `dev/be-010` 授权路径，并在 `TASK-A2-REVIEW-REWORK.md` 追加代归档事件与远端读回验证（此前记为 `GITHUB_SYNC_PENDING`）。
2. 由项目主控 **GPT-6.2** 与项目负责人复核上述 6 项 P1 与 6 项 P2 缺陷，在正式授权下一轮定点设计返工（F07-R4）前，**保持设计未冻结、R5-B 未启动**。
3. 下一轮返工须至少解决：`showTask` 传参 `showDone = false` 与 `CLOCK_ERROR` 重采、`AHEAD_GAP` 两轴坐标分离重构（消除行 274 死代码与行 271 跨轴比较）、`a == undefined` 回归 BE-009 合法 `startedAt = current.cursorMs` 建档语义、前台 `bornProven` `EVIDENCE_LOST` 有界终态出口、自定义端口首建对齐与 `bornProven` 顺序、BE-009 在线/恢复两档时钟门禁精确区分。
