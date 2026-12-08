# BE-010-R5-A2-F07 · 定点设计返工报告

- **起点**：`3b006a39942c54fad2c9c9c6954625228fa15fc6`
- **状态**：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`（第三轮定点修订；未冻结、未进入 R5-B）
- **唯一权威基线**：[R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md)
- **范围**：仅 `reports/backend/BE-010-R5/` 设计文档；生产源码/测试/契约/配置零修改
- **轮次说明**：前半部分为 F07-R1 记录；**F07-R2（文末）已取代**其中"`δ/e0` 数值可解释 `C>a`""`a==C` 可零时间"等表述。当前权威规则以 [R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md) 与 [BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md) 为准。

---

## F07-01 清除 UNPROVEN 规则冲突（P1）

**原问题**：A2 文档仍残留"UNPROVEN 禁止创建广告"。

| 原文件/章节 | 修订 |
|---|---|
| `LIFECYCLE_TRANSITION_DESIGN.md` §6.1（原"禁止创建广告"） | 改为允许 `BEGIN_AD`，按 R4 契约进入 `CREATED→SHOWING` |
| `TIME_COORDINATE_PROOF.md` §4 INV-T01"非前提"（原"不得创建广告"） | 改为"广告仍按 R4 创建，但回调不可信、无 `completedAt`" |
| 全文其他残留 | 见 §5 全目录检查 |

**权威规则（=基线 §5）**：

- `BEGIN_AD` 成功 → `CREATED → SHOWING`；`createdAt=C`；`expiresAt=createdAt+requestTimeoutMs`。
- 回调登记即固定 `AD_TIME_UNVERIFIED`；最终 `FAILED`；无 `completedAt`；不消耗配额；不发奖；无 AD 流水。
- 正常超时 `C > expiresAt`；看门狗 R4 语义；时钟恢复不重解释已登记回调。
- 只有出现合法证明事件后，**新**广告才使用 PF；原回调不变。
- 原测试 `tests/backend/be-010/r4-time-evidence.test.ts:358-381` 不改、必须通过。

**反例验证**：冷加载滞后游标（`C=anchor`，`wall=anchor+59000`）发起广告：旧规则会拒绝或改变公开语义；新规则返回成功、`SHOWING`，回调 `AD_TIME_UNVERIFIED`、`completedAt` 不存在、`usedByDay[quotaDay].SPEED === undefined`。

**兼容性**：不新增错误码；不改 `AdProvider`/`AdRequest`；不改 BE-009；不改原测试。

**未解决**：无设计冲突。R5-B 需以 `ACC-F07-UNPROVEN-01`、`ACC-UNPROVEN-05` 实测。

---

## F07-02 统一后台区间责任矩阵与执行算法（P1）

### 问题 A：offline 复用条件不一致

- 原 §2 要求 `offline.startedAt <= a`；原 §5.5 伪代码 `if (offline != null) return OK`。
- **修订**：伪代码改为 `reuseOrClassify(offline,a,C)`：`startedAt <= a`（或 `a` 不可证明且 `startedAt <= C`）才复用；`startedAt > a` 必须由已提交报告覆盖或 `δ/e0` 解释；否则 `AHEAD_UNEXPLAINED`。LIFECYCLE §3 L2、14 阶段矩阵统一加此前置条件。

### 问题 B：AHEAD_UNEXPLAINED 未进入执行算法

- **修订（R1 记录；R2 已改为 `explainAhead` 来源链）**：新增 `classifyAhead(C,a)` 与 `AHEAD_UNEXPLAINED_BRANCH`：
  - `EXPLAINED_BY_REPORT`：`R.startedAt<=a && R.endedAt>=C`；
  - `EXPLAINED_BY_DELTA`（R1；R2 不充分）：PF 可采纳且 `C>a` 由 `δ/e0` 解释；
  - `UNEXPLAINED`：**不建档、不改 `C`、不改报告**；记录诊断 → 复用既有 `SAVE_UNCERTAIN` 冻结 → `recoverSave`（失败关闭，不新增错误码/协议）。

### 问题 C：HIDE/SHOW 采样责任

- **修订**：四个采样点分离（矩阵 §5.6）：
  - HIDE 通知 `a`：ONLINE 推进上限、区间起点、责任判定；
  - HIDE 出队 `(m_x,w_x)`：仅 `openOffline` 参数/诊断，不作推进目标；
  - SHOW 通知 `b`：仅 SHOW 结算/覆盖审计；
  - SHOW 出队采样：恢复参数/诊断。
- `hideTask` **不依赖未来 `b`**：只负责"当前区间已被拥有/可以拥有"；未收到 SHOW 时照常建档。`a` 不可证明时用 `sampledWall` 作为 BE-009 恢复语义的起算下界（通过 highWater 门禁），不算作 ONLINE 推进。

**必覆盖 12 场景**：矩阵 §3.1 逐项列出（`C<a/C=a/C>a` 可解释与不可解释、offline 覆盖/不覆盖、报告覆盖、`HIDE→SHOW→HIDE` 三阶段、0/1/3/65ms~65s）。

**反例验证**：
- `offline.startedAt=3000, a=1000` 且无报告/`δ` → 旧伪代码直接复用（错误）；新算法 `AHEAD_UNEXPLAINED`。
- `C=65000, a=2000` 且 PF 的 `δ/e0` 可解释 → 复用/从 `C` 建档，但**不**把 `[a,C]` 当作新的离线时间；不可解释 → 冻结恢复。
- HIDE 出队晚于 SHOW：旧 `sampleClock()` 会把 65s 当成前台；新算法只推进到 `a`，`a` 之后归后台。

**兼容性**：复用/新建仍走 BE-009 `openOffline`；不扩额度、不改 `offline`/报告结构；不在每次 HIDE 强制出报告。

**未解决**：`AHEAD_UNEXPLAINED` 的 `SAVE_UNCERTAIN` 冻结是**失败关闭**；若 R5-B 发现合法但未枚举的提交模式，必须回到设计补充合法解释，不得放宽为静默放行。

---

## F07-03 修正 AHEAD_GAP 恢复期广告超时仲裁（P1）

**原问题**：基线 §6.1 允许"恢复期 PF 未重建时对无回调 `SHOWING` 用 `C` 判定"，在

```
createdAt=1000, expiresAt=61000, C=65000, L(m)=2000
```

下会误判 `AD_EXPIRED`（广告实际仅过 1000ms）。

**修订**：

1. 引入内部 `bornProven` / `bornCursor` 标记（仅内存，不改公开契约）；进程重启丢失 → R4 冷启动路径。
2. `adClockNow(req)` 只用广告自身证据链：
   - PF → `L(m)`；
   - 请求自身 anchor 覆盖且墙钟合法 → `anchorLogical+(m-anchorMono)`；
   - `away` 合法 → `away.startedAt+(w-away.startWall)`；
   - `suspended.project` 成功 → projected；
   - 否则 `undefined`。
   **禁止**用业务 `C`。
3. 仲裁状态表（基线 §6.4.3）：
   - 已登记回调：先按固定 `mapping` 处理（D-15），跨恢复不改判；
   - `bornProven` 无回调：`adClockNow>expiresAt` → `AD_EXPIRED`；`≤` → 保留；`undefined` → `EVIDENCE_LOST`；
   - `EVIDENCE_LOST` 在本次 SHOW 收尾单次 `AD_ABANDONED`（不是 `AD_EXPIRED`），不无限保留；
   - `bornCursor`：R4 `C>expiresAt`；
   - 冷启动：无 session → R4 `AD_ABANDONED`，不用 `C` 过期。
4. 严格 `>`，`expiresAt` 含端点；后台/`!foreground` 不做正常超时；仲裁点唯一，终态守卫防重复。
5. 看门狗：`bornProven` 且单调连续时按 `total+5000ms`；基座失效/单调重置撤销，不用 `C` 兜底；`bornCursor` 保持 R4。
6. `COMPLETED`、`REWARDED` 仍为两次独立物理提交、同一 FIFO 任务连续完成。

**反例验证**：`adClockNow=2000` → 保留 `SHOWING`（旧设计误过期）；真实后台使 `adClockNow=65000` → `AD_EXPIRED`（正确）；证据不可用 → `AD_ABANDONED`（有界、非过期）；可信/不可信回调均先处理，不被超时覆盖。

**兼容性**：D-02/D-03/D-09/D-15/D-17/D-18；R4 既有 `AD_EXPIRED`/`AD_ABANDONED`/`AD_TIME_UNVERIFIED` 语义；不新增错误码；不改窗口/端点。

**未解决**：`bornProven` 标记是内存态；同进程恢复可判定，进程重启后退化为 R4 冷启动（无 `session` → `AD_ABANDONED`）。R5-B 需以 `ACC-F07-RECOVERY-01..04` 实测；若平台允许"无 session 但仍有可恢复证据"，需另行设计，不在本轮扩大。

---

## F07-04 区分 BE-009 时钟门禁与广告证据门禁（P2）

**原问题**：PF-1 把 `H-w<=tol` 与 `|Δm-Δw|<=tol` 混为一个条件。

**修订**（`TIME_COORDINATE_PROOF.md` PF-1a/1b/PF-3）：

| 门禁 | 条件 | 失败后果 | 业务 |
|---|---|---|---|
| BE-009 业务时钟 | `H-w>tol` 或样本非法 | `CLOCK_ERROR`、`clockFrozen`/阻止该次提交或恢复（原样） | **阻断**（不得弱化） |
| 广告时间证据 | `\|Δm-Δw\|>tol` 或 `m<m0` | 关闭广告基座、`UNPROVEN`；已登记回调固定；新广告 R4 契约 | **不阻断** |

- 实现顺序：先 BE-009 门禁，再广告门禁。
- 不扩大 `clockToleranceMs`；不把广告门禁实现为 `CLOCK_ERROR` 或 `clockFrozen`。
- 更新 `INV-T09`、`ACC-CLOCK`、`ACC-F07-GATE-*`。

**反例验证**：仅 `|Δm-Δw|>tol` 时，普通 `tick`/在线推进仍成功，广告回调 `AD_TIME_UNVERIFIED`；仅 `H-w>tol` 时，业务按 BE-009 `CLOCK_ERROR`，不得被广告门禁逻辑吞掉。

**未解决**：无。

---

## 全目录一致性检查

对 `reports/backend/BE-010-R5/*.md`（不含 TASK/原始证据）执行检索：

| 检查项 | 结果 |
|---|---|
| UNPROVEN 禁止 `BEGIN_AD` | 无残留（仅历史报告中的"曾要求"描述） |
| 广告时间 C/L 混用 | `C` 仅用于业务推进、`bornCursor` UNPROVEN、GOLD/业务日；广告窗口/映射/仲裁用 `L`/`adClockNow` |
| AHEAD_GAP 静默放行 | 无；`AHEAD_UNEXPLAINED` 有冻结分支（全文 38 处引用，含状态表/验收/作废记录） |
| offline 复用条件 | 矩阵/LIFECYCLE §3/14 阶段/时间模型均要求 `startedAt<=a` 或可解释 |
| HIDE/SHOW 采样 | 四采样点表；`hideTask` 不依赖 `b` |
| 恢复期超前 C | 禁止；`adClockNow` 证据链 |
| 正常超时/看门狗 | 严格 `>`；`offline`/`!foreground` 不仲裁；失效基座撤销看门狗；终态守卫 |
| COMPLETED/REWARDED | 统一为两次独立物理提交、同一 FIFO 任务连续完成 |
| BE-009 门禁 | PF-1a 原样保留，未修改 |
| 文档权威 | `R5_B_DESIGN_BASELINE.md` 为唯一入口；其他文档引用其 §2/§5/§6.4 |

---

## 冻结契约保护

- 未修改 `packages/`、`tests/`、`config/`、`docs/`、前端、BE-009 三槽/离线协议、BE-010 公共契约、`clockToleranceMs`。
- 未修改原 R4 测试或历史审核证据。
- 未修改 `.gitignore`/Git 配置；未 amend/rebase/force push。

## 剩余风险与 R5-B 实测项

1. `adClockNow` 四种证据源的优先级与边界（`ACC-F07-RECOVERY-01..04`）。
2. `EVIDENCE_LOST` 的 `AD_ABANDONED` 收尾是否与平台真实会话一致（需固定 R4 验证 + R5-B）。
3. `AHEAD_UNEXPLAINED` 的 `SAVE_UNCERTAIN` 冻结/R5-B 诊断（`ACC-F07-AHEAD-01`）。
4. `reuseOrClassify` 的 `startedAt>a` 分支（`ACC-F07-OWN-01..03`）。
5. 四采样点与长任务排队（`ACC-F07-SAMPLE-01`、`ACC-INTERVAL-11..13`）。
6. 两类门禁分别注入（`ACC-F07-GATE-01..02`）。
7. 看门狗撤销/不重复（`ACC-F07-WATCHDOG-01`）。

以上仅为设计证明与验收方案；未在 R5-B 上伪造绿测。

---

# 第二轮（F07-R2）定点修订

起点：`9ee3ec57215fad7de98aab4c2a202f2a9794d7ce`。**F07 当前只有设计推演，无 F07 专项运行时绿测。**

## P1-01 后台责任三阶段交接

**原问题**：`a==C` 被当作零时间；§2 与 §5.5 分支不一致；LIFECYCLE L2 与矩阵冲突；`platformVisible=true` 不代表 `showTask` 已接管。

**修订**（矩阵 §2、§5.5；LIFECYCLE §3/§5）：

- **三阶段**：`onHide` 同步创建 `PENDING_HIDE_COMMIT`；`hideTask` 出队先保证责任（即使可见性已回 true，若 `lastCompletedShowVersion < latestShow.version` 也必须先建档）；`showTask` 先消费遗留 PENDING 再 `restoreForeground`。
- **零时间唯一条件**：真实零区间 = `a`、`b` 均可证明且 **`b<=a`**；`b>a` 必须 `realCovered(a,b)` 或 `start<=b` 时由新会话覆盖且 `[a,start)` 有真实覆盖；`b<=start`/`a==C` 不足；1ms/3s/65s 不得跳过（F07-R3）。
- **PENDING 生命周期**：创建/保留/消费/清除/禁止表（矩阵 §2.2）。
- **14 阶段表**：统一加 `reuseOrClassify` 前置条件。

**反例**：`a=C=1000`，SHOW `b=1001` → 旧规则跳过（丢失 1ms）；新规则必须建档。`a=C`，SHOW 尚未到达 → 旧规则可能跳过；新规则必须建档。

## P1-02 `a` 不可证明的唯一规则

**原问题**：§2 → `UNEXPLAINED`，§5.5 → wall fallback，同一输入两种结果。

**修订**：唯一规则 = 若 BE-009 wall 门禁通过（`H-sampledWall<=tol`）则 `start=max(C,sampledWall)` 并标记 `HIDE_SAMPLE_UNPROVEN`；否则 `CLOCK_ERROR`（claim 保留）。不调用 `explainAhead`，不伪造 `a`，不做 ONLINE 推进。

## P1-03 `C>a` 的来源证明

**原问题**：`C-L(m_hide)` 匹配 `δ/e0` 不是来源证明。

**修订**：新增内存 `advanceLedger`（`OFFLINE_REPORT/WORLD_ONLY/AD_MAPPING/ADOPT/CREATE/ONLINE`）、`basisLedger` 与 `explainAhead`：
- 只接受连续推进链、已提交报告覆盖，或 `basisLedger` 记录的一次合法投影（把 `L` 从 `≥C` 降至当前 `L` 且其后无 `C` 推进）；
- **数值匹配但无来源 → `UNEXPLAINED`**；
- 重启后 ledger 丢失，仅报告覆盖可解释；否则冻结。

**反例**：`C=65000, a=2000, δ` 数值在 `2tol-e0` 内，但 ledger 无 63000ms 推进、无报告 → 必须 `AHEAD_UNEXPLAINED`。

## P1-04 出生标记绑定 `BEGIN_AD`

**原问题**：`launchAdPlayback` 记录出生标记，可能被创建后的生命周期变化污染。

**修订**（基线 §6.4.1）：
- `createAdRequest` 时确定 `bornProven/bornCursor` 与 `creationAnchor`，并记录 `adCreatedMono`；
- 出生标记不可变：创建 UNPROVEN 永远 `bornCursor`；创建 PF 即使 SDK 延迟也保持 `bornProven`；
- 新 PF 只影响之后新创建广告；启动不得改写。

## P1-05 `adClockNow` 跨世代

**原问题**：当前 `mode==PF` 直接使用 `L(m)`，未证明新基座与请求原世代连续。

**修订**（基线 §6.4.2）：请求记录 `creationGeneration`；基座记录 `parent/source`；`lineageProven(req,gen)` 要求每条边满足：
- `project(suspended)` 同 lineage；
- 正式 `adBasis`：新基座在 `finishedMono` 的逻辑值与请求直线延伸差 `≤tol`；
- 精确 `C==w`：`|C-reqL(m)|≤tol`；
- 同身份 `adoptLoaded` 保留原基座。

`adClockNow` 优先级：`away`（仅当 HIDE 时请求未 broken）→ 请求原 anchor → **lineage 证明后的当前 L** → lineage 的 suspended → `EVIDENCE_LOST`。不连续 → 请求 `broken`，不得用新 L；`away` 清除后仍 broken → `EVIDENCE_LOST → AD_ABANDONED`。

**反例**：请求直线应为 65000，恢复后新 `adBasis` 为 2000；旧规则用 2000 保留并可能发奖；新规则 lineage 不连续 → `AD_ABANDONED`。

## P2-01 `AHEAD_UNEXPLAINED` 恢复终态

**修订**（矩阵 §5.5）：
- `SAVE_UNCERTAIN` 只是失败关闭入口；`recoverSave` 物理成功**不等于**偏移已解释；
- 进程内 `responsibility=AHEAD_UNEXPLAINED` 保留，`persistence` 保持 `FROZEN('SAVE_UNCERTAIN')`、`runState=ERROR`，不开放业务、不建档、不宣称覆盖；
- 只有设计方数据修复/版本升级可解除；进程重启丢失诊断为已知内存态限制，需冻结裁决确认是否接受。

## P2-02 证据表述

- 61/61、8/8、6/6、4/4 均为**远端文件 SHA-256 数量**，不是测试通过。
- A2 设计探针实际 `3 tests / 0 pass / 3 fail`（预期 RED）。
- F07 当前无专项运行时绿测；所有 F07 结论为设计推演 + 验收方案。

## 兼容性与未解决

- 未修改生产源码/测试/契约/配置/BE-009；未扩大容差；未改窗口/端点；`COMPLETED/REWARDED` 仍两次独立提交。
- 未解决/需冻结裁决：`AHEAD_UNEXPLAINED` 诊断在进程重启后丢失（内存态限制）；`advanceLedger` 跨重启丢失后只能依赖报告覆盖；`lineageProven` 的 `tol` 边界需 R5-B 实测。
- R5-B 必测：`ACC-F07-OWN-01..06`、`ACC-F07-AHEAD-01..04`、`ACC-F07-LINEAGE-01..06`、`ACC-F07-BORN-01..02`、`ACC-F07-MIGRATE`、`ACC-F07-WATCHDOG`、`ACC-F07-GATE`。

---

# 第三轮（F07-R3）定点修订

起点：`51d53c94cdf589cf3ca5fa58d13f7c3398c75106`。不重写已通过的 P1-02～P1-05。

## R3-P1-01：真实零时间与业务坐标分离

**原问题**：`b<=start` 被当作零时间；`C>a` 时 `start=C` 可大于 `a`，反例 `a=2000,C=65000,b=3000` 有 1000ms 真实后台却被误判零。

**修订**：
- 真实零区间唯一条件：`a`、`b` 均可证明且 **`b<=a`**。
- `b>a`：必须 `realCovered(a,b)`（已提交报告/已结会话）或 `start<=b` 且 `[a,start)` 有真实覆盖；`explainAhead` 只解释坐标，**不能**替代覆盖。
- `start>b` 且无覆盖 → `AHEAD_UNEXPLAINED`（不建档、不回滚）。
- 反例：`a=2000,C=65000,EXPLAINED_PROJECTION,b=3000` → `start=65000>b`、无报告 → 冻结，不得因 `3000<=65000` 判零。
- `offline.startedAt>a` 复用需 `explainAhead` **且** `realCovered(a,startedAt)`。
- `INV-T06` 同步改为 `b<=a`/`realCovered`，不是文本替换。

## R3-P2-01：冷启动裁决

**修订**（矩阵 §5.7，基线 §7）：
- 冷启动不假设旧 AHEAD 已解释，不重建内存 ledger。
- 只按持久化 `offline`/报告 + BE-009 `synthesize` 恢复；活动广告按 R4 终态（无 session `SHOWING`→`AD_ABANDONED`；持久化 `COMPLETED`→确定性重放）；不发未证明奖励。
- 记录 `COLD_START_DIAGNOSTIC`；不声称旧偏移已解释。
- **显式限制**：失败关闭仅限进程生命周期；跨重启保留诊断需修改三槽协议（禁止）。影响：被冻结区间可能由 BE-009 重新合成或不被补算；不追溯广告奖励。该限制交项目负责人冻结裁决，不标记 PASS。

## R3-P2-02：wall fallback 前向跳变

**修订**（矩阵 §5.8）：
- 回拨超过容差 → BE-009 `CLOCK_ERROR`，不 fallback。
- 正常前跳 → `start=max(C,sampledWall)`，不做 ONLINE。
- 大幅前跳 → BE-009 未禁止，不新增拒绝/上限/容差；仍取同一 `start`；若 `b` 可证明且 `start>b` → `AHEAD_UNEXPLAINED`；否则按 BE-009 结算。
- 唯一安全阀是 `realCovered`/真实零；离线收益公式不变。

## R3 兼容性与未解决

- 未改 P1-02～P1-05 的 wall fallback/来源链/出生标记/lineage 设计。
- 未改生产源码/测试/契约/配置/BE-009；未扩大容差；未改窗口/三槽。
- 未解决（需冻结裁决）：冷启动无法保留 AHEAD 诊断（协议限制）；`realCovered` 依赖持久化报告，跨重启后仅报告可用；`start>b` 的冻结行为需 R5-B `ACC-F07-ZERO/COVER/COLD/WALL` 实测。
