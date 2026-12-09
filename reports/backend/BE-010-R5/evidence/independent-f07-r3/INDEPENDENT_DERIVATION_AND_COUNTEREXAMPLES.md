# BE-010-R5-A2-F07-R3 独立审核推演与最小反例集

## 3.1 资料包完整性原始核验记录（证据身份：`ISOLATED_NON_DESTRUCTIVE_STATIC_CHECK`）

执行时间：`2026-12-09T22:44:41+08:00` – `2026-12-09T22:45:13+08:00`（只读读取上传 ZIP 字节流，未解压写入 `e:\idle-fishing` 仓库）：

```text
ZIP_FILE:   BE-010-F07-R3-GEMINI-OFFLINE-REVIEW.zip (2,972,055 bytes)
ZIP_SHA256: 35098f5c194d257a1189affb6e3316da50c9babcb0cef669b9f339a925ee3213
EXPECTED:   35098f5c194d257a1189affb6e3316da50c9babcb0cef669b9f339a925ee3213
MATCH:      True
ZIP_ENTRIES: 664

04_SHA256SUMS.txt VERIFICATION:    ok=663 fail=0 missing=0 total=663
03_SOURCE_MANIFEST.tsv VERIFICATION: ok=639 fail=0 missing=0 total=639 totalBytes=7374805

GIT BLOB R5_B_DESIGN_BASELINE.md: 538c587562c7a8165d98e9e1f098dc9a328af597 (expected 538c587562c7a8165d98e9e1f098dc9a328af597 match=True)
GIT BLOB F07_REWORK_REPORT.md:    7584e740d0379e85e732896eee188d653ba5952a (expected 7584e740d0379e85e732896eee188d653ba5952a match=True)
```

> 注：以上校验仅代表离线资料包字节完整性，**不代表任何运行时测试通过**。

---

## 3.2 独立形式化反例详单（证据身份：`STATIC_DERIVATION`）

### 反例 `CE-01`（对应 `F07-R3-REV-01` · P1 阻塞）
- **定位**：`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 行 268–270, 289–295。
- **前置快照**：`mode = PROVEN_FOREGROUND`（`L0 = 1000, m0 = 0, w0 = 1000, e0 = 0`），`state.cursorMs = 1000`，`state.clock.highWaterMs = 1000`，`state.offline = undefined`，`state.reports = {}`，`persistence = READY`。
- **最小事件序列**：
  1. `m = 0, w = 1000`：`onHide()` 触发（`v = 1, a = 1000`），同步创建 `claim(v=1, a=1000)` 并入队 `hideTask`。
  2. `hideTask` 出队时遇到瞬时 `CLOCK_ERROR`（`openOffline` / `sampleClock` 失败），不写盘，`claim` 按规范保留在 `pendingClaims`（`state.offline === undefined`）。
  3. `m = 10000, w = 11000`：时钟恢复正常，`onShow()` 触发（`v = 2, show.b = 11000`）。
  4. `showTask(show)` 执行：对 `claim.version (1) < show.version (2)` 调用 `ensureOwnership(claim, 11000, true)`。
- **预期不变量**：`INV-T06` / `INV-T07` / `LIFECYCLE §7` 要求 `showTask` 在 `restoreForeground` 前先建档 `offline` 再结算 `[1000, 11000]`。
- **设计推导**：进入 `ensureOwnership` → `state.offline == null` → `a = 1000, C = 1000` 得 `start = 1000, aProven = true` → `zero = (11000 <= 1000) = false` → 命中 `if showDone:`（因 `showTask` 硬编码传入 `true`！）→ `realCovered(1000, 11000) = false` → 返回 `AHEAD` → 执行 `AHEAD_UNEXPLAINED_BRANCH` → `freezePersistence('SAVE_UNCERTAIN')` 且 `recoverTask` 在 `adoptLoaded` 前永久拦截。
- **严重度与影响**：**P1 阻塞**，所有非零 `CLOCK_ERROR` 后的 `PENDING` 恢复全部进程内永久锁死。

### 反例 `CE-02A`（对应 `F07-R3-REV-02` · P1 阻塞，F07-R3 新引入）
- **定位**：`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §2.3 `realCovered` 定义、§5.5 行 242–247 & 行 274；对照 `R5_B_DESIGN_BASELINE.md` §4 与 `IMPLEMENTATION_ACCEPTANCE_PLAN.md` `ACC-F07-AHEAD-01..03`。
- **前置快照**：正式存档合法 `AHEAD_GAP`：`R1 = [10000, 11500]`；后台回调经 `away` 映射为 `11800` 并在恢复后经 `advanceConfirmedTo(11800)` 推进 `C = 11800`（`advanceLedger` 记录 `AD_MAPPING: 11500 → 11800`）；当前 `PF` 直线 `L(1200) = 11200`（`δ = 600ms <= 2·tol - e0`），`state.offline = undefined`。（等价最小情形：`ONLINE` 推进至 `C = 12000` 无报告，经合法 `basisLedger` 投影后 `L = 11500`。）
- **最小事件序列**：
  1. `m = 1200`：`onHide()` 触发（`a = L(1200) = 11200`），进入真实后台 65,000ms（尚无 `SHOW`，`b = undefined`）。
  2. `hideTask` 出队执行 `ensureOwnership(claim, b = undefined, showDone = false)`。
- **预期不变量**：`R5_B_DESIGN_BASELINE.md` §4、`TIME_COORDINATE_PROOF.md` §3.1 与 `ACC-F07-AHEAD-01..03` 均要求有 `advanceLedger`/`basisLedger` 合法来源的 `AHEAD_GAP` 正常开会话继续。
- **设计推导**：`C = 11800 > a = 11200` → `explainAhead(11200, 11800)` 返回 `EXPLAINED_CHAIN` → `start = 11800, aProven = true` → `zero = false` → `showDone = false` → `b == undefined` 跳过行 271 → **命中行 274 `if aProven and start > a and not realCovered(a, start): return AHEAD`**。因 `state.offline == null` 且无任何已提交报告满足 `R.startedAt <= 11200 && R.endedAt >= 11800`（`R1.endedAt = 11500 < 11800`），且 §2.3 严禁 `advanceLedger`/`basisLedger` 充当 `realCovered`，故 `realCovered(11200, 11800) = false` → 返回 `AHEAD` → 进程内永久 `SAVE_UNCERTAIN` 冻结！
- **严重度与影响**：**P1 阻塞**，`explainAhead` 除报告覆盖外的全部分支成为死代码，所有合法非报告 `AHEAD_GAP` 遇 `HIDE` 即瘫痪。

### 反例 `CE-02B`（对应 `F07-R3-REV-02` · P1 阻塞，F07-R3 新引入）
- **定位**：`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 行 271（`if b != undefined and start > b`）。
- **前置快照**：合法 `AHEAD_GAP`：`C = 10500`，`L(0) = 10000`，`wall = 10500`，`e0 = -500ms`，`δ = 500ms <= tol`，`state.offline = undefined`，无覆盖 `[10000, 10500]` 的报告。
- **最小事件序列**：
  1. 前序任务运行中，`m = 0, w = 10500`：`onHide()`（`a = L(0) = 10000`）。
  2. `m = 300, w = 10800`（真实后台 300ms）：`onShow()`（`b = L(300) = 10300`）。
  3. `hideTask` 出队执行 `ensureOwnership(claim, b = 10300, showDone = false)`。
- **预期不变量**：真实后台 300ms 应由 `openOffline` 从 `C = 10500` 建档，随后 `SHOW` 按 `wall = 10800` 结算精确 300ms `[10500, 10800]`。
- **设计推导**：`start = C = 10500`（业务 `C` 轴），`b = 10300`（广告 `L` 轴）→ 行 271 判定 `start > b`（`10500 > 10300`）为真 → `realCovered(10000, 10300) = false` → 返回 `AHEAD` → 永久 `SAVE_UNCERTAIN` 冻结。
- **严重度与影响**：**P1 阻塞**，坐标轴混比导致任意 `0 < Δ < δ` 的短后台均被误冻结。

### 反例 `CE-03`（对应 `F07-R3-REV-03` · P1 阻塞，击穿 `R3-P2-02` 与冻结 BE-009）
- **定位**：`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.5 行 255–257, 276 & §5.8；对照冻结源码 `save-validation.ts:111-112, 125`、`application.ts:1353`。
- **前置快照**：`mode = UNPROVEN_CURSOR_ONLY`（如 mono 重置后或 `PF-1b` 降级后），`C = 10000`，`H = 10000`，`offline = undefined`，`tol = 5000`，使用 `ThreeSlotSaveRepository`。
- **最小事件序列**：
  1. 墙钟正常推进至 `sampledWall = 15000`（或按 `R3-P2-02` 大幅前跳至 `sampledWall = 100000`）。
  2. `onHide()` 触发：`a = undefined`。
  3. `hideTask` 执行 `ensureOwnership`：`H - sampledWall <= tol` 通过 → `start = max(10000, 15000) = 15000`（不做 ONLINE 推进，`state.cursorMs` 维持 `10000`）→ `openOffline(15000)` 并 `commit`。
- **预期不变量**：`INV-T10` 要求零修改冻结 `save-validation.ts` 且提交合法落盘。
- **设计推导**：
  - 冻结 `save-validation.ts:125`：`check(... startedAt <= settledUntil && settledUntil <= cursorMs ...)`；
  - `startedAt = settledUntil = 15000 > cursorMs = 10000` → `ThreeSlotSaveRepository.commit()` 必然抛出校验失败，存档被拒并冻结！
  - 且因 `onHide` 时无 `active`/`suspended`，后续 `onShow` 时 `b` 恒为 `undefined`，§5.8 宣称的“`b` 可证明且 `start > b`”安全阀永远不可触发。
- **严重度与影响**：**P1 阻塞**，直接破坏冻结 BE-009 持久化校验。

### 反例 `CE-04`（对应 `F07-R3-REV-04` · P1 阻塞）
- **定位**：`R5_B_DESIGN_BASELINE.md` §6.1, §6.4.3（`UNPROVEN` 行）, §6.4.5。
- **前置快照**：前台 `RUNNING`，`PF`（`L0 = 1000, m0 = 0, w0 = 1000`），`C = 1000`。
- **最小事件序列**：
  1. `dispatch(BEGIN_AD)` 创建 `req`（`bornProven = true`, `createdAt = 1000`, `expiresAt = 61000`），`launchAdPlayback` 持久化 `SHOWING` 并挂载看门狗。
  2. 平台广告 SDK 卡死无回调；仍在**前台**时发生单调时钟重置（`m < m0`）或墙钟跳变（`|Δm - Δw| > tol` 触发 `PF-1b` 失败）。
  3. 系统降级 `UNPROVEN_CURSOR_ONLY`（关闭 `active`、清空 `suspended`），按 §6.1 撤销看门狗。
  4. 用户留在前台持续触发 `tick()` 与玩家写命令（如 `START_FISHING`）。
- **预期不变量**：`INV-T07`、`D-17`、基线 §6.1（“不无限保留”）。
- **设计推导**：`req` 永久保持 `bornProven`（§6.4.1）；`tick()` 调 `arbitrate(req)` → `adClockNow(req)` 返回 `undefined` → 仅执行 `markEvidenceLost(req); return`；看门狗已撤销；用户未切后台故 `onShowRestoreEnd` 永不触发 → `req` 永久停留在 `SHOWING`，所有 19 类玩家命令永久返回 `AD_IN_PROGRESS`。
- **严重度与影响**：**P1 阻塞**，前台永久活锁。

### 反例 `CE-05`（对应 `F07-R3-REV-05` · P1 阻塞）
- **定位**：`R5_B_DESIGN_BASELINE.md` §3 Row 4, §6.4.1；对照 R4 `application.ts:795, 830-833`、`tests/backend/be-010/ad-flow.test.ts:108-168`。
- **前置快照**：自定义 `SaveRepository`（`formalSave === null`）加载合法存档 `C = 1700000000000`，`clock.wall = 1700000000000`，`initialize()` 后 `adTime` 处于 `UNPROVEN_CURSOR_ONLY`（`!hasEstablishedAnchor`）。
- **最小事件序列**：
  1. 立即执行首条 `dispatch(BEGIN_AD)`（例如 `ad-flow.test.ts:116` `BE-010 GOLD`、`L142` `BAIT`、`L158` `RESET`）。
  2. `100ms` 后广告回调 `COMPLETED` 抵达。
- **预期不变量**：`GATE-REG140` 要求上述原 R4 用例零修改且 `REWARDED`。
- **设计推导**：`dispatchTask` 在 L795 先调用 `createAdRequest`（此时 `adTime` 仍为 `UNPROVEN`），按 §6.4.1 永久绑定为 `bornCursor`；L822 写盘后 L832 才调用 `resumeAdTime` 建立首建 PF 锚点，而 §6.4.1 严禁新 PF 改写已有 `bornCursor` 请求 → 回调被固定为 `AD_TIME_UNVERIFIED` → `FAILED`。
- **严重度与影响**：**P1 阻塞**，直接打红既有 BE-010 核心回归测试。

### 反例 `CE-06`（对应 `F07-R3-REV-06` · P1 阻塞）
- **定位**：`R5_B_DESIGN_BASELINE.md` §2、`TIME_COORDINATE_PROOF.md` §2 `PF-1a`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5.8；对照 R4 `application.ts:1428`、`save-repository.ts:516`、`tests/backend/be-009/recovery-clock.test.ts:55`。
- **前置快照**：`H = 10000`，`tol = 5000`，`C = 10000`。
- **最小事件序列**：
  1. 情形 A（恢复门禁）：按文档 `PF-1a`（`H - w <= tol`）实现恢复校验，测试 `CLOCK-R01` 注入 `w = H - 1 = 9999` → 错误放行而非 `CLOCK_ERROR`，直接打红冻结 BE-009 `CLOCK-R01`。
  2. 情形 B（§5.8 与恢复错位）：`a == undefined` 时 `sampledWall = 8000`（`H - 8000 = 2000 <= tol`），按 §5.8 放行并建档；紧随 `SHOW` 在 `wall = 9000`（仍满足 `H - w <= tol`）调用 `restoreForeground` → L1428 检查 `9000 < 10000` 立即 `CLOCK_ERROR` + `clockFrozen = true`。
- **严重度与影响**：**P1 阻塞**，破坏冻结 BE-009 时钟门禁与恢复一致性。

### 反例 `CE-07`～`CE-11`（对应 P2 缺陷摘要）
- **`CE-07`（`F07-R3-REV-07`, P2）**：`a == undefined` 且 `onHide` 采得 `claim.sampledWall = H - tol - 1` → `hideTask` 返 `CLOCK_ERROR` 保留 `claim` → 设备时钟恢复至 `w = H + 5000` 后 `onShow` → `ensureOwnership` 行 256 仍检查不可变的旧 `claim.sampledWall` → 永不恢复。
- **`CE-08`（`F07-R3-REV-08`, P2）**：PF gen 1（`L0=1000, m0=0, w0=1000`）建广告（`expiresAt=61000`）→ `HIDE(m=1000, w=1000)` → 后台 `m=61000`（已超时）但墙钟慢漂 `-2500ms`（`w=58500`，`|Δm-Δw|=2500 <= tol`）→ `SHOW` 建 gen 2 `adBasis={58500, 61000, 58500}`，`|58500 - 62000| = 3500 <= tol` 使 `lineageProven = true`，`away` 算得 `59500 <= 61000` 保留 `SHOWING` → 1s 后（真实耗时 `62s > 60s`）回调映射到 `59500` 获 `REWARDED`，`completedAt - createdAt = 58500 != m_r - m_b = 62000`，违背 PF-5 并扩展窗口。
- **`CE-09`（`F07-R3-REV-09`, P2）**：`dispatchTask` L787 `await runAdvance` IO 耗时 1000ms（或期间抵达 `onHide`）：1. 若 L795 重采 `m_b`，`L(m_b) > cursorMs` 触犯 `save-validation.ts:159`；2. 若期间 `onHide` 切 `BACKGROUND_AWAY`，L795 按 §6.4.1 误判为永久 `bornCursor`。
- **`CE-10`（`F07-R3-REV-10`, P2）**：长任务阻塞期间依次抵达 `HIDE1(v1, a1=1000)→SHOW1(v2, b1=1000)→HIDE2(v3, a2=6000)→SHOW2(v4, b2=9000)`，`latestShow` 被覆写为 `SHOW2` 致 `hideTask(claim1)` 误取 `b=9000` 吞并 `[1000, 6000]`；另 `commitCandidate(final)` 未确认期间 `onHide` 无法安全重建新 `away`。
- **`CE-11`（`F07-R3-REV-11`, P2）**：热切配置（`platformVisible === true`、无挂起 `HIDE`、`offline === undefined`、`activeAdPending === true`）按 §9 `else` 分支会错误进入 `BACKGROUND`（无 `hideTask` 承接）并绕过 `BE10-OBS-A` 的 `MIGRATION_FAILED` 守卫。
