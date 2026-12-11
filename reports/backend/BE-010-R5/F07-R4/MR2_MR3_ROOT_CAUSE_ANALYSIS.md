# BE-010-R5-A2-F07-R4 · MR2/MR3 与 REV/INV 根因分析（CP1）

- **任务**：`BE-010-R5-A2-F07-R4`；规范分支 `dev/be-010`；执行者 DeepSeek 4.1 Flash 1017（宿主 QoderCN；底层身份/路由/额度 `UNKNOWN`）。
- **状态**：`CP1_DESIGN_ANALYSIS_COMPLETE`（设计分析，非通过、非冻结；全部运行时项 `NOT_RUN`）。
- **固定依赖**（实际拉取核验）：设计候选 `0ddc4fa`；BE-010 R4 源码 `5d380120`（本轮 `HEAD` 对 `packages/config/docs/tests/apps` 零 diff）；BE-009 冻结代码 `03c64fc`；R3 候选 `71fd393`；Codex 归档 `6aac6a7`；主控复核 `990afa7`；交接基线 `7eca5c0`。
- **本文件用途**：为 CP2 统一设计提供逐项根因、冻结约束与合法对照；不替代 `DEFECT_CLOSURE_MATRIX.md`（最终闭环证据在 CP3/CP4 更新）。

---

## 1. 冻结约束摘要（本轮不可协商）

| 约束 | 冻结依据 | 含义 |
|---|---|---|
| 离线 target 一次性锁定且不可变 | `save-validation.ts:518-526`（`a.target===undefined \|\| a.target===b.target`）；`advance.ts:25-30`（`target<deadline && advance>target` 拒绝） | 首次 SHOW 写入 `target=min(wall,deadline)` 后不得再改；OFFLINE 结算不得越过 target |
| 离线时间线 | `save-validation.ts:128-134` | `startedAt<=settledUntil<=cursor<=highWater`；`target>=settledUntil`；`fishingMs+pausedMs===settledUntil-startedAt`；`lostMs===max(0,cursor-deadline)` |
| 建档起点 | `application.ts:1346-1353`（`startedAt=current.cursorMs`） | 任何新 offline 只能从已确认 `C` 起，不得 `max(C,wall)` |
| 结算语义 | `application.ts:1458-1469`、`advance.ts:35-53` | target 定义后只结算到 `target`；其后 `WORLD_ONLY` 推进世界，不产生钓鱼收益 |
| 恢复/删除门禁 | `application.ts:1428`、`save-repository.ts:516`、`recovery-clock.test.ts:55` | 恢复/删除零回拨 `w>=H`（容差 0），在线门禁才是 `H-w<=tol` |
| 新档初始化 | `engine/state.ts:43-90` | 新 epoch：`reports={}`、`usedByDay={}`、`quotaDay=businessDay(at)`、`nextObjectSeq='1'`、广告 `nextSeq='1'` |
| LIFE-T01/T03 | `tests/backend/be-009/application.test.ts:93-125` | 首次 SHOW 锁 target=起点+6000；结算中 HIDE；第二次 SHOW=+15000；**一份报告、`pausedMs=6000`、`endedAt=+15000`**（第二段是 `WORLD_ONLY`，不是 OFFLINE 收益） |
| 报告/会话身份 | `application.ts:1349`、`1492-1508`；`save-validation.ts:136-149` | `session.id=epoch:offline:nextObjectSeq`，原子递增；`report.id=epoch:report:seq` 由会话派生；一份会话一份报告 |
| 两次物理提交 | D-09/§2.6 | `COMPLETED`、`REWARDED` 同一 FIFO 任务连续完成，失败确定性重放一次 |

**结论**：R4 候选的“LOCK 单调结算视界”（`r4-model.ts:389-425`、`STATE_TRANSITION_SPEC §4.4`、所有权矩阵 §5.3）与冻结 target 不可变直接冲突，必须撤回；冻结语义下第二段隐藏区间的责任是 **WORLD_ONLY（只推进世界）**，不是 OFFLINE 收益。

---

## 2. 六项问题逐项分析

### 2.1 MR2-P1-01 · 一次性 target 锁定冲突

- **原候选行为**：`LOCK: target=max(target_prev,min(w,deadline))`；`ADV_OFFLINE` 把管线中途 SHOW 的 wall 并入视界；所有权矩阵 §5.3 要求“隐藏段必须由 OFFLINE_REPORT 覆盖”。模型 `r4-model.ts:389-425` 同实现。
- **冻结约束**：`save-validation.ts:523-525` 要求 `target` 一经写入不可变；`advance.ts:25-30` 拒绝越过 `target(<deadline)` 的推进；LIFE-T01/T03 明确第二段 `6000→15000` 是 `WORLD_ONLY`，报告 `endedAt=15000`、`pausedMs=6000`。
- **合法行为**（方案 A，负责人已接受）：
  1. 首次 SHOW：`target=min(w1,deadline)` 一次性锁定；`settledUntil` 只能增长到 `target`。
  2. HIDE 中断结算：会话保留（不新开会话、不重开额度）；下一次 SHOW 继续 `OFFLINE` 至 `target`（不越过），之后 `WORLD_ONLY` 推进到本次采样。
  3. 最终报告：一份，`[startedAt, endedAt]`；`endedAt` 可大于 target（WORLD_ONLY 尾）；`acc` 只覆盖 `[startedAt, settledUntil]`；`lostMs=max(0,cursor-deadline)`。
  4. 报告之后的新 HIDE：才允许 `openOffline(C)` 建立新会话（新额度、新对象序列）。
- **合法对照**：LIFE-T01/T03 原样；CE-10 合并区间在 target 内继续 OFFLINE、target 后 WORLD_ONLY。
- **处置**：撤回 monotonic LOCK；旧候选行为改为负控制 `MUT-10 lockExtendsTarget`；oracle 增加 target 不可变与“OFFLINE 不越 target”断言（INV-T10）。

### 2.2 MR2-P1-02 · NEWGEN 新存档世代隔离

- **原候选行为**：`r4-model.ts:704-719` 的 `NEWGEN` 不要求已删除、不重置 `reports/quota/nextSeq/lastTerminalSeq`；旧报告的 `adClaimed` 可被新档流程读取；`GEN-01` 期望旧报告在新 epoch 仍 `adClaimed`。
- **冻结约束**：`application.ts:645-671` 仅确认 `DELETED` 后 `startNewGame`；`engine/state.ts:43-90` 新档清空 `reports/usedByDay/ads.nextSeq/nextObjectSeq`；同档时钟世代变化（mono 重置）不清配额/报告。
- **设计处置**：
  1. 区分三类事件：同档恢复（`RECOVER`/`CRASH`，不清配额）、同档时钟世代变化（只清广告时间基座）、真实删除→新开局（`DELETE`→`NEWGEN`）。
  2. `NEWGEN` 前置 `deleted=true`；新 epoch：清空 `reports`、`quota`、`rewards`、`nextSeq`、`nextObjectSeq`、`lastTerminalSeq`、`ads` 内存态、`tail`、`claims`；旧 `reportId`/旧回调/旧 watchdog 一律无效。
  3. 同档配额高水位 `quota.day` 只前进；跨午夜奖励归发起日；新档同日按新档配额重新开始（非跨账户反刷规则）。
  4. oracle 按 `epoch` 判定：旧报告不得出现在新档；同档世代变化不清空（负控制 `MUT-13 newgenInheritsOld`、`MUT-15 genChangeClearsQuota`）。

### 2.3 MR2-P1-03 · 报告及会话身份唯一性

- **原候选行为**：`engine-common.ts:51-61` 的 `openOffline` 用 `s.nextSeq` 建 `offline.id` 且不递增；`r4-model.ts:451-455` 的 `FINAL` 用 `s.nextSeq` 建 `report.id`；广告也使用 `nextSeq`。两次无广告的离线会话产生相同 `report.id`（LC-10B 已复现 `epoch:report:1` 碰撞），`find(reportId)` 只命中首份报告。
- **冻结约束**：`application.ts:1349` 使用独立 `nextObjectSeq` 并原子递增；`1492-1508` 报告 id 从 `session.id` 派生；`save-validation.ts:136-149` 报告/会话一一对应。
- **设计处置**：
  1. 模型新增独立 `nextObjectSeq`；`session.id=epoch:offline:n` 每次建档原子递增；`report.id=epoch:report:n` 由会话 id 派生；广告 `nextSeq` 与对象序列完全分离。
  2. 同一会话重复 SHOW/中断/恢复只产生一份报告；相邻新会话（即使无广告）id 不同；已确认报告不可覆盖/重复出具。
  3. GOLD 以 `reportId` 一次性键：每份符合条件报告独立领取一次，重复领取拒绝，不占普通日配额；资格锁定发起时 `C`（D-11）。
  4. oracle：全局 id 唯一、session↔report 一一对应、`nextObjectSeq` 单调；负控制 `MUT-14 reuseObjectSeq`。

### 2.4 MR2-P2-01 · 独立 oracle 覆盖不足

- **原候选缺陷**：`invariants.ts:60-85` 的覆盖断言只检查“存在某个 OFFLINE_REPORT 段到达 `min(latestShowWall,deadline)`”，端点存在性 + 报告首尾平铺不能证明逐段责任；`invariants.ts:66` 在 ledger 截断时直接跳过报告校验（静默 PASS）。
- **冻结口径（方案 A）**：报告区间 = `OFFLINE_REPORT[startedAt, settledUntil]` + `WORLD_ONLY[settledUntil, endedAt]`；`settledUntil<=min(target,deadline)`；target 不可变；`lostMs` 只在超过 deadline 后累计；`WORLD_ONLY` 不改变 `acc`（除 lostMs）。
- **设计处置**：
  1. oracle 从初始已确认状态、独立读取冻结约束、原始通知/IO 确认、会话锁与实际进度**独立推导**每段期望（不调用转换函数）：无空洞/重叠、正确 epoch/session/mode、锁内 OFFLINE 累积、锁后 WORLD_ONLY、deadline 后 lostMs、报告 id/acc/金额关系。
  2. ledger 截断或必要来源缺失 → `EVIDENCE_BLOCKED`，不得静默跳过或自评 PASS；截断披露保留。
  3. 新增违例探针：target 被改写、累计器与 settledUntil 不符、报告 settledUntil 未被 OFFLINE 前缀覆盖、重复 report/session id、tail+offline/非法清除/非世界推进（PRB-T10/T15/T16）；对应旧行为 mutation `MUT-10..15`。
  4. T01 缺失 `pendingReceipt` 负控制保留（PRB-T01b）；新增非 PROVEN 出生/合法终态对照。

### 2.5 MR3-P1-01 · UNCERTAIN final 采纳后 BACKGROUND 新开离线会话

- **物理事实**（Codex 证据 `FC-T05` / `economic-impact/traces/uncertain-final-active-fishing.json`）：final 候选写入 slot（revision 14），history 未确认，返回 `UNCERTAIN`；同进程 `recoverSave(STANDARD)` 采纳物理候选；应用仍 `BACKGROUND`；`restoreForeground(true)` 在 `application.ts:1439-1444` 无 `offline`、`wall>cursor` 时调用 `openOffline(cursor)` 并提交；随后 `1471` 才检查 `foreground`，于是新 offline（8h 额度）被持久化并结算出 120,000ms 钓鱼、525 金币/XP；后续 SHOW 又产生第二份报告。
- **根因**：合成路径未以“真正可见/合法 RUNNING 边界”为前提；`foreground` 检查发生在离线建档与结算之后。
- **设计处置**：`RECOVERY_TAIL`（同进程责任，内存态、非持久化协议）：
  1. 同进程 `recoverSave` 采纳 final 候选后，若 `!visible`：**禁止**调用合成 `openOffline`；记录 `tail={reason:'UNCERTAIN_ADOPTED', reportId, originCursor, claimVersion}`；不建 offline、不分配额度、不发钓鱼收益、不出第二份报告。
  2. 下一次 SHOW：先以 `WORLD_ONLY` 推进并持久化恢复尾（`[cursor, sample]`，不超世界样本），再进入 `RUNNING`；`tail` 清除。
  3. 若 HIDE 在 WORLD_ONLY 写盘窗口到达：提交成功后保持 `BACKGROUND`，`tail` 保留且绑定更新后的 cursor；不重复推进、不新开 offline；提交失败（IO/UNCERTAIN）→ 冻结，`recoverSave` 重新裁决后再建立 tail。
  4. 只有真正进入合法 `RUNNING` 后，再发生新的 HIDE，才允许按冻结 `openOffline(C)` 建立下一份合法 offline。
  5. 冷启动（进程重启）仍按已接受的冻结合成规则；不修改三槽协议、不新增持久化字段、不宣称严格跨重启保证。
  6. 负控制：`MUT-11 recoverSynthesizesOffline`（旧行为）必须被 oracle 拒绝。

### 2.6 MR3-P2-01 · 正常 COMMITTED 路径遗漏 WORLD_ONLY 恢复尾

- **物理事实**（`run-03/traces/final-committed.json`）：final 提交成功；HIDE 后 revision 5、`cursor=6000`；SHOW `wall=9000`；应用进入 `RUNNING`，但 history/三槽 digest 与 HIDE 后相同——`6000→9000` 的 3,000ms 未持久化。
- **根因**：`application.ts:1445-1454` 的“无 offline”分支在 `synthesize=false` 时只做 `conclude/upgrade/RUNNING/resume`，既不 `advance WORLD_ONLY` 也不提交；时间责任仅存在于内存。
- **设计处置**：
  1. 同一 `RECOVERY_TAIL` 状态扩展为 `reason:'POST_FINAL_COMMITTED'`：final 提交成功且（HIDE 在提交窗口内到达或提交后仍 `BACKGROUND`）时建立；绑定 `reportId/endedAt/cursor/claimVersion`。
  2. 下一次 SHOW 必须先 `WORLD_ONLY` 推进并持久化到本次采样（`worldTarget=max(C, wall+elapsed)`），再 `conclude/upgrade/RUNNING`；恢复尾**不得**计为 OFFLINE 收益，不得创建新 offline 补偿。
  3. 提交窗口 HIDE/SHOW 交错：写盘成功但 `!visible` → 保持 `BACKGROUND` 与 tail；写盘失败/不确定 → 冻结，恢复后从新 cursor 继续 tail；重复 SHOW 不重复推进（cursor 单调 + worldTarget 取 max）。
  4. 负控制：`MUT-12 skipWorldTail`（旧行为）必须被 oracle 拒绝；合法对照：SHOW 后全新 HIDE 建立合法 offline（新额度/新会话）正常通过。

---

## 3. 原 12 REV 对照（保留历史身份，不因相邻修复自动关闭）

| ID | R3 缺陷 | R4 修复（保留） | 本轮变化 | 状态 |
|---|---|---|---|---|
| REV-01 | `showTask(showDone=true)` 自冻结 | 统一 `ensureOwnership` | 无 | 保留 `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-02 | `start>b` 跨轴 + `realCovered` 死代码 | 业务轴起点/来源分离 | 无 | 保留 |
| REV-03 | `start=max(C,wall)` 违反冻结校验 | `start=C` | 无 | 保留 |
| REV-04 | 前台 EVIDENCE_LOST 永久 SHOWING | 有界 `AD_ABANDONED` | 无 | 保留 |
| REV-05 | 首建对齐前 `bornCursor` | 精确 `C==w` 出生证明 | 无 | 保留 |
| REV-06 | 恢复门禁误用容差 | 两档门禁 | 无 | 保留 |
| REV-07 | 复用不可变 `claim.wall` | 每次重采样 | 无 | 保留 |
| REV-08 | CONCLUDE 先于 RESUME、新 L 服务旧请求 | RESUME 先行、请求直线 | 无 | 保留 |
| REV-09 | `m_b` 采样时机未锁 | 入口样本绑定 | 无 | 保留 |
| REV-10 | `latestShow` 标量错配；restore 期 away 重建；结算视界 | claim 配对、away 不重建、隐藏 FINAL 保留会话 | **LOCK 语义改为冻结一次性 target**；第二段隐藏区间为 `WORLD_ONLY`（不是 OFFLINE）；覆盖断言按冻结口径重写 | 保留，语义修订（OBS-REW-01 更新） |
| REV-11 | 迁移门控合并 else | 拆分支 | 无 | 保留 |
| REV-12 | 消费者/冷启动/自评缺口 | 21 消费者矩阵 | 补 RECOVERY_TAIL/WORLD_ONLY 消费者与新 INV | 保留，补充 |

---

## 4. 原 14 INV 对照（增量修订点）

| INV | 本轮修订 |
|---|---|
| T01 | 无变化（完成证据来自登记回调；WOLRD_ONLY 不产生 completedAt） |
| T02 | 增加：RECOVERY_TAIL 的 WORLD_ONLY 推进单调、不重复 |
| T03 | 无变化 |
| T04 | 无变化（`explainAhead` 来源链保留） |
| T05 | 无变化（claim 配对；新增 tail 消费 outcome `TAIL`） |
| T06 | 修订：隐藏区间责任 = offline / claim / tail；tail 仅推进世界；不得以“报告首尾”替代责任 |
| T07 | 无变化 |
| T08 | 无变化 |
| T09 | 无变化（不夹取/不重开/不扩大容差） |
| T10 | 重写：target 一次性锁定不可变；OFFLINE 不越 target；`settledUntil<=min(target,deadline)`；`acc` 等式；`lostMs` 口径；报告覆盖 = OFFLINE+WORLD_ONLY 分段；截断 → EVIDENCE_BLOCKED |
| T11 | 无变化 |
| T12 | 扩展 outcome 词表 `OWNED/ZERO/COVERED/TAIL` |
| T13 | 无变化（两次提交、单次发奖、GOLD/SPEED 归属） |
| T14 | 无变化 |
| **新增 T15** | 身份与世代：session/report id 唯一、`nextObjectSeq` 单调、session↔report 一一对应、NEWGEN 隔离、同档世代变化不清配额 |
| **新增 T16** | RECOVERY_TAIL：不建 offline/不发收益/不出第二报告；WORLD_ONLY 尾持久化；仅合法 RUNNING 后可新建会话 |

---

## 5. 已接受限制与保留项（不隐藏、不升格）

1. **跨重启**：冷启动合成规则导致的特殊不可区分风险已由负责人接受；本轮不改三槽协议、不新增持久化字段、不宣称严格跨重启保证。
2. **OBS-01** 冗余 `COMPLETED→COMPLETED` 写盘：保留观察。
3. **OBS-02** 跨重启诊断/ledger 丢失：保留，待负责人冻结裁决。
4. **OBS-03** 迁移队列非对称：保留，未改冻结门控。
5. **OBS-REW-01**：隐藏 FINAL 保留会话与冻结 R4 行为一致；**旧 LOCK 单调扩展撤回**，改为 `MUT-10` 负控制；候选语义不再引入新的冻结规则。
6. **MODEL_PARTIAL**：真实经济公式、BAIT/RESET/EXTENSION 配额、Node 事件循环微时序。
7. **NOT_RUN**：R5-B、双入口真实测试、微信 SDK、真机、24h 性能、数据清除、ISS-005、IF-012。

---

## 6. CP2 设计决定（待写入权威文档）

1. **D-CP2-01**：撤回 LOCK 单调扩展；target 一次性锁定、不可变；第二段隐藏区间责任为 WORLD_ONLY；覆盖率断言按“OFFLINE 至 settledUntil + WORLD_ONLY 至 endedAt”。
2. **D-CP2-02**：新增 `RECOVERY_TAIL`（同进程内存态）状态：`POST_FINAL_COMMITTED` / `UNCERTAIN_ADOPTED`；绑定 `reportId/cursor/claimVersion`；禁止合成新 offline/额度/收益；下一次 SHOW 先 WORLD_ONLY 持久化再 RUNNING；仅合法 RUNNING 后新 HIDE 才可建 offline。
3. **D-CP2-03**：同进程 `RECOVER` 永不合成 offline；仅冷启动（`CRASH`）保留已接受的冻结合成路径。
4. **D-CP2-04**：模型引入提交结果维度（OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED），覆盖 final 与关键提交窗口的 HIDE/SHOW 交错。
5. **D-CP2-05**：独立身份序列 `nextObjectSeq`；session/report id 派生与一一对应；GOLD 一次性键；NEWGEN 前置删除、全量隔离。
6. **D-CP2-06**：oracle 分段覆盖 + 截断即 `EVIDENCE_BLOCKED`；新增 MUT-10..17 覆盖六项问题（含旧行为负控制）。
7. **D-CP2-07**：更新七份设计文档与 F07-R4 矩阵；保留全部历史身份与 NOT_RUN。

---

## 7. 证据与身份

- 固定源码零 diff 核验：`git diff 5d380120..HEAD -- packages config docs tests apps` 为空。
- Codex 物理证据：`F07-R4/evidence/frozen-compat-codex-validation/`（`VALIDATION_REPORT.md`、`economic-impact/traces/uncertain-final-active-fishing.json`、`run-03/traces/final-committed.json`）。
- 本分析为 `STATIC_DERIVATION` + 归档物理证据阅读；未重新运行生产测试（无生产改动），生产运行时 `NOT_RUN`。
