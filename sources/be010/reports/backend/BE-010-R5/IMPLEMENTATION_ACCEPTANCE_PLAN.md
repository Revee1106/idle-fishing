# BE-010-R5-A2 · R5-B 实施验收方案（设计收口）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（验收方案已收口，**尚未授权 R5-B 实施**）
- **整体 R5-A 门禁**：原 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` 已关闭
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **A2 增量**：原 Gemini 探针、A1 八项设计验证、`R5-AUDIT-01..04`、DESIGN-01..05 新增边界（见 §4）

---

## 1. R5-B 建议实施范围（需待 R5-A2 审核通过并另行授权）

- **允许修改生产源码**：
  - `packages/game-application/src/ad-time.ts`：引入统一时间基座状态机（`PROVEN_FOREGROUND` / `BACKGROUND_AWAY` / `UNPROVEN_CURSOR_ONLY`），合并原 `anchorLogicalMs/anchorMonoMs` 职责；记录 `e0` 与 `δ=C-L(m)`（**不再要求** `projectedLogical >= confirmedCursorMs`）及后台/恢复交接方法。
  - `packages/game-application/src/application.ts`：移除独立 `anchorLogicalMs` / `anchorMonoMs` / `resetWorldAnchor()`；改写 `createGameRecord`、`adoptLoaded`、`sampleClock`、`onHide`、`hideTask`、`onShow`、`showTask`、`restoreForeground`（含严格保持“旧配置补算 → 广告收尾 → 新配置迁移”及 `PENDING_HIDE_COMMIT` 交接）。
- **绝对禁止修改范围**：
  - `packages/contracts/`、`docs/`、`config/`、`packages/game-core/`、`packages/game-config/`
  - `packages/game-application/src/save-repository.ts`、`save-format.ts`、`save-validation.ts`、`save-retention.ts`、`save-migration.ts`、`ad-reward.ts`、`ad-policy.ts`
  - 现有历史测试断言（`tests/backend/be-000` ～ `be-009` 及原 BE-010 140 项原有断言）
  - 前端 `apps/` 与历史交付报告

---

## 2. R5-B 核心验收测试矩阵（§10）

### 2.1 必须断言集（以下 14 项在每个 R5 新增场景中均须显式核验）

1. 真实 `createdAt`（精确等于发起瞬间逻辑时间基座 `trueLogicalAtBegin`）
2. 精确 `expiresAt`（`=== createdAt + cfg.ads.requestTimeoutMs`）
3. 精确 `completedAt`（成功发奖场景严格等于接收逻辑映射值；失败场景为 `undefined`）
4. 业务逻辑时间坐标与广告证据坐标关系（常规路径 `createdAt = L(m_b) = cursorMs`，误差 `0ms`；AHEAD_GAP 时记录 `e0 = L0 - w0` 与 `δ = cursorMs - L(m_b)`，满足 `δ ≤ 2·tol - e0`，且全部广告消费者使用 `L`；禁止修改 `createdAt` 归零）
5. 物理最新槽位 `cursorMs`（按场景完成有界推进；允许仍落后或按 `WORLD_ONLY` 推进到恢复终点，**不要求**通过无限追加提交追平实时墙钟；`cursorMs <= clock.highWaterMs`）
6. 广告物理终态（`REWARDED` / `FAILED` + 精确 `failureCode` / `CANCELLED`）
7. 奖励及配额次数（`usedByDay[quotaDay][quotaGroup]`、加速 `speedUntil` / 扩展 `nextOfflineExtensionMs` / 预留释放等仅生效 1 次）
8. 业务流水（`GOLD` 广告精确生成 1 条 `reason === 'AD'` 金币流水；非 `GOLD` 或失败为 0 条）
9. 离线会话及报告数量（按冻结场景判定：真实 `Δ>0` 后台对应一个 `offline` 会话与一份报告；`Δ=0 && C>=a` 且无未覆盖区间时**允许零报告**；`HIDE1→SHOW1→HIDE2` 在恢复中断时允许一份合并报告。不得无理由新增报告，也不得遗漏真实区间）
10. 离线区间覆盖情况（`report.startedAt/endedAt` 与 `offline.startedAt/deadline/settledUntil` 连续覆盖真实后台；边界相等合法；不得重叠；不得用首尾相接替代 `acc/lostMs/额度` 断言）
11. 不重复结算（同一后台区间只产出一份报告；已 `REWARDED` / `COMPLETED` 广告绝不二次发奖）
12. 不遗漏合法结算责任（每次完整 `HIDE` 后台驻留后要么存在 `offline` 会话，要么在下次 `SHOW` 后转化为完整报告）
13. 后续业务连续性（场景收尾后发送 `START_FISHING` 等合法玩家命令必须返回 `ok: true` 且物理推进）
14. 下一条新广告可用性（前一条结束后重新 `BEGIN_AD` 并在 `100ms` 完成必须正常 `REWARDED`，`createdAt` 准确）

### 2.2 关键边界测试组合表（避免无效笛卡尔积，覆盖全部必验维度）

| 用例组 ID | 覆盖维度（异步 IO 差 / 广告阶段 / 生命周期组合） | 核心场景设置 | 关键预期结论 |
|---|---|---|---|
| **ACC-TIME-01..07** | **异步时间差边界** (`0ms`, `1ms`, `3000ms`, `59999ms`, `60000ms`, `60001ms`, `65000ms`) | 分别在 **新开局首提交**（`DP-A4` 类）、**正常 `onShow` 最终报告提交**（`DP-A2` 类）、**`recoverSave` 最终报告提交**（`DP-A1` 类）的 FilePort IO barrier 内推进这 7 组典型耗时。之后立即新开广告并分别在 `100ms`、`59999ms`、`60000ms`（精确边界含）、`60001ms`（超时 1ms）完成。 | 全 7 组时间差下：`createdAt === trueLogicalAtBegin`（`lagMs === 0`）；`100ms` / `60000ms` 完成全部 `REWARDED`；`60001ms` 精确失败为 `AD_EXPIRED`；下一条广告可正常接续。 |
| **ACC-AD-01..06** | **广告 6 个全阶段** | 1. 恢复前已有活动广告（`SHOWING`，收到回调后 `HIDE` 进冻结再恢复）；<br>2. 恢复期间（`OFFLINE` / 最终报告 barrier 内）收到有效/过期/不可信回调；<br>3. 恢复完成后新发起广告；<br>4. 新广告发起后 `100ms` 合法完成；<br>5. 正常超时（`expiresAt + 1` → `AD_EXPIRED`，看门狗兜底 `AD_ABANDONED`）；<br>6. 紧接发起下一条新广告并完成。 | 恢复前/中已登记回调按登记瞬间 `mapping` 不可变执行（INV-T08）；恢复后新广告不提前过期（INV-T01）；连续多条广告配额/终态连续递增且无旧请求状态残留。 |
| **ACC-LIFE-01..03** | **双入口对称性 + `HIDE→SHOW→HIDE` + 重复 `SHOW/HIDE`** | `direct`（`app.onHide/onShow`）与 `provider`（`FakeLifecycle.emit`）成对跑：<br>1. `HIDE -> SHOW (OFFLINE 推进中 barrier) -> HIDE`（复用原 `offline`）；<br>2. 连续重复 `HIDE -> HIDE`（间隔 5s）与重复 `SHOW -> SHOW`（`NO_CHANGE`/幂等不重置基座）；<br>3. `HIDE -> SHOW` 极短交错（`HIDE` 尚未出队时立刻 `SHOW`）。 | 两条入口产生逐字段等价的 `createdAt`/`completedAt`/报告数量/物理状态；复用旧会话不额外发报告；重复 `SHOW` 不破坏连续单调基准。 |
| **ACC-LIFE-04..07** | **三大写盘窗口 `HIDE`（最终报告 / 奖励收尾 / 配置迁移）** | `direct` 与 `provider` 双入口分别在以下 barrier 内触发 `HIDE`，后台驻留 `65,000ms` 后再 `SHOW`：<br>1. 最终报告 `commitCandidate(final)` barrier（原 `IND-B1`/`DP-B1`）；<br>2. 恢复中 `concludeAdsOnRecovery` 写 `COMPLETED` 及写 `REWARDED` barrier；<br>3. `upgradeSaveConfiguration` (`MIGRATING`) barrier（原 `DP-B2`）。 | 在报告/迁移提交期间 `HIDE` 后，`hideTask` 在 FIFO 出队时创建 `offline #2` 承接 65s 后台区间；若存在未决广告且延迟在 `HIDE` 后完成，按 `away` 映射并留待下次 `SHOW`；下次 `SHOW` 生成报告 #2（`report2.startedAt >= report1.endedAt`）；新广告 `100ms` 完成 `REWARDED`。 |
| **ACC-CUSTOM-01..03** | **自定义存档端口 + `HIDE` 失败恢复** | 1. 冷加载滞后历史游标发起广告：`BEGIN_AD` 成功、请求 `SHOWING`，回调固定 `AD_TIME_UNVERIFIED`（守住原 R4 用例）；<br>2. 新开局/对齐后 `HIDE` 失败（`CLOCK_ERROR` / 写失败）经过 `65,000ms` 再 `SHOW`（原 `IND-A3`/`DP-A3`）；<br>3. 自定义端口 `recoverSave` 同进程恢复（验证 `R5-AUDIT-03`）。 | 冷加载诚实 `AD_TIME_UNVERIFIED` 且不产生 `completedAt`/配额；`HIDE` 失败后 `SHOW` 经 `suspended` 投影统一对齐业务与广告坐标，新广告 `100ms` 完成 `REWARDED`；同进程恢复不重置基座。 |
| **ACC-COLD-01..02** | **冷启动 vs 同进程恢复** | 1. 后台中 `reopen()` 冷启动：丢失内存证据，原活体 `SHOWING` 终结为 `AD_ABANDONED`，合成本次恢复后新开广告 `100ms` `REWARDED`；<br>2. 同进程 `FROZEN -> recoverSave` 恢复：保留有效内存 `away`/`anchors`/`pendingAdReceipt`。 | 冷启动不伪造历史内存证据，新广告坐标对齐；同进程恢复不断开已有有效证据链。 |
| **ACC-GEN-01** | **删除与新世代隔离** | 旧世代存在活动广告与 `PROVEN_FOREGROUND` 锚点 → `requestDelete` → `confirmDelete` → 经过 65s → `startNewGame`（首提交 barrier 推进 65s）→ 新开广告。 | 旧请求与旧 `anchors` 彻底隔离清除；新世代在 65s 首提交后新开广告仍 `REWARDED`。 |
| **ACC-CLOCK-01..03** | **单调重置与墙钟异常边界** | 1. 前台单调回退 `mono < active.mono`；<br>2. 恢复期墙钟 `< highWaterMs` → `CLOCK_ERROR` → 墙钟恢复 → `onShow()`/`recoverSave()` 重入；<br>3. 后台墙钟漂移使 `C > L(m)`（AHEAD_GAP）以及 `e0 ≠ 0` 的基座。 | 单调重置后广告证据降级为 `AD_TIME_UNVERIFIED`（业务仍按 BE-009 推进）；`CLOCK_ERROR` 期间不伪造基座；AHEAD_GAP 记录 `δ/e0`、广告仍在 `L` 上正常发奖，不以 `C` 提前超时。 |

---

## 3. R5-B 全量回归门禁要求（§10 & §11）

1. **原 BE-010 全部 140 项测试**：`npm run verify:be010` 全部通过（保留原有断言不删改）。
2. **补齐恢复后的 Gemini R4 全部独立探针**（`probe-r4-independent.test.mjs` 含 `IND-A1～A4`、`IND-B1` 等）在 R5-B 候选上必须全部绿测通过（先于 R5-A2 在固定 R4 基线复跑确认红测基线）。
3. **历史 Gemini R3/R2 独立探针全回归**：原 BE-010-R4 中保留的独立探针回归集合全部通过。
4. **BE-009 全套回归**：`npm run verify:be009` **246/246** 全部通过。
5. **BE-001 ～ BE-008 全历史回归**：`npm run verify` + `verify:be001` ～ `verify:be008` + 曲线一致性 + R5 29项矩阵/6项探针 + D02 9项 + SAVE-T06 + 原 19 项探针（按 D02 裁决保留 **18/19**，即 `R-A10` 保持原失败、不修改断言）。
6. **类型检查与构建产物验证**：清理 `packages/*/dist` 后全量构建，`typecheck`、`typecheck:cocos`、Node/Cocos ESM `dist-consumer` 消费验证全通过。

---

## 4. §11 已关闭问题与延期边界保护清单

| 保护项 | 保护状态 | 约束要求 |
|---|---|---|
| **BE10-FINAL-QA-01 ～ 03** | `CLOSED` | 保持关闭，不得重新破坏相关逻辑（冷游标防绑定、failed-HIDE 恢复、direct/provider 入口等价性）。 |
| **BE10-OBS-A**（原 P3 热切配置） | `ACCEPTED_OBSERVATION` | 保留既有 `MIGRATION_FAILED` 防御守卫与原测试预期，不作为阻断缺陷重新打开热切 `SHOWING` 支持。 |
| **历史 R-A10** | `APPROVED_LEGACY_DIFF` | 按 D02 正式裁决保留原失败，禁止修改旧断言凑 19/19。 |
| **BE-009 / FE-002** | `FROZEN` | 零改动、零协议漂移、零前端工作区写入。 |
| **平台及真机门禁** | `NOT_RUN` | 真实微信广告 SDK、真实微信时间采样、微信真机文件系统、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、微信可靠存储锁、`IF-012` 继续保持 `NOT_RUN` / 原状态，不得因 Node 模拟通过而宣称真机通过。 |

---

## 5. R5-A2 新增验收矩阵

### 5.1 证据门禁（必须全部绿测）

| 门禁 | 内容 | 来源 |
|---|---|---|
| `GATE-ORIGINAL` | 原 Gemini `probe-r4-independent.test.mjs` 全部 11 用例在 R5-B 候选上转为绿测（`IND-A1..A4`、`IND-B1` 双入口、`B2/C1/C2/D1/QA03` 保持绿） | `evidence/gemini-r4-original/reproduction/probe-r4-independent.path-adapted.test.mjs` |
| `GATE-A1` | A1 `design-probes-a1` 8 项：`DP-CTRL-1` 保持 PASS，`DP-A1..A4`、`DP-B1`、`DP-B2` 全部转绿 | `evidence/design-probes-a1/` |
| `GATE-A2` | A2 审计 3 项：`DP-A2-AUDIT02/03/04` 全部转绿 | `evidence/design-probes-a2/` |
| `GATE-REG140` | 原 140 项 BE-010 回归零修改、全绿 | `npm run verify:be010` |

### 5.2 新增边界用例

| 用例 ID | 场景 | 必验断言 |
|---|---|---|
| `ACC-INTERVAL-01..04` | `HIDE` 与 `SHOW` 同时排在前序长任务之后，两通知间隔 `0ms / 1ms / 3000ms / 65000ms`（direct + provider） | 0ms：无新报告且无时间空洞（`b<=a && C>=a`）；1ms/3s/65s：物理出现 `offline` 会话或报告覆盖；`report.startedAt/endedAt` 精确；`reports` 数量与真实区间一一对应；新广告 `createdAt` 等于 `SHOW` 后逻辑时刻 |
| `ACC-INTERVAL-05..07` | `HIDE→SHOW→HIDE`；重复 `HIDE`；`SHOW` 在 `advanceOffline` 中被打断 | 第一段/第二段各自责任；无重复额度；无重复报告；第二段 `startedAt >= 第一段 endedAt` |
| `ACC-INTERVAL-08..10` | 报告提交中短区间（0/1ms）与长区间（65s）；报告已提交后新 `HIDE`；`offline` 已存在时新 `HIDE` | 报告 #1 不回滚；报告 #2（若有）覆盖新区间；复用会话不产生新额度/新报告 |
| `ACC-MIGRATE-01` | 正式冷启动升级 + 最终报告提交中 `HIDE` + 旧配置活体 `SHOWING`（`DP-A2-AUDIT02` 绿测化） | 不冻结；旧配置保持；活体广告 `SHOWING`；新后台区间由 `hideTask` 建档；下次 `SHOW` 先广告收尾再迁移 |
| `ACC-MIGRATE-02` | `r2-version` 5/5（ORDER/SHOWING/REWARDED/MISSING/SAME-PROCESS） | 原顺序与冻结守卫不变；`MIGRATION_FAILED` 仅在真正非法前态发生 |
| `ACC-MIGRATE-03` | `MIGRATING` 提交中 `HIDE`（`DP-B2` 绿测化） | `hideTask` 不再 `NO_CHANGE`；新会话承接；`runStateValue` 不被抢设 |
| `ACC-AUDIT-04` | 孤立后台 + 后台登记回调 + 65s 后 `SHOW`（`DP-A2-AUDIT04` 绿测化） | 新广告 `createdAt` 等于 `SHOW` 后 `L`；`cursor` 与 `wall` 同刻；`completedAt` 精确；旧回调映射不变 |
| `ACC-CUSTOM-04` | 自定义端口同进程 `recoverSave` + 65s（`DP-A2-AUDIT03` 绿测化） | 不重置同身份基座；`lagMs === 0`；新广告 `REWARDED`；`completedAt = createdAt + 100ms` |
| `ACC-ADV-01..03` | AHEAD_GAP：构造 `WORLD_ONLY`/已登记回调使 `C > L`；分别覆盖 `δ=0`、`δ>0` 且 `e0≠0`、PF-1 失效 | `δ=0` 常规恒等；`δ>0` 且 PF 可采纳：广告仍 `REWARDED`，`createdAt=L≤C`，`δ/e0` 被记录且可解释，**不按 δ 数值降级**；只有 PF-1 失效才把广告回调降为 `AD_TIME_UNVERIFIED`（不夹取），业务推进不受阻 |
| `ACC-UNPROVEN-01..04` | mono 重置后广告仍可创建但回调不可信；墙钟恢复但无证明事件不升级；HIDE→SHOW 重建后新广告成功；自定义端口/新世代 | 旧回调固定不可信；UNPROVEN 下 `BEGIN_AD` 成功、最终 `AD_TIME_UNVERIFIED`、无 `completedAt`/配额；证明事件后新广告 `REWARDED`；不永久拒绝 |
| `ACC-UNCERTAIN-01..03` | `COMPLETED` 写失败/`SAVE_UNCERTAIN`/恢复中重放 | `applyAdReward` 前态确定；奖励仅 1 次；`completedAt` 不变；配额/流水仅 1 条 |
| `ACC-AD-07..08` | `HIDE` 在 `COMPLETED` 写入中、`REWARDED` 写入中 | 事务连续完成；`hideTask` 在其后建档；终态不可撤销；无可见性导致的中断 |
| `ACC-TIME-08` | `createdAt/expiresAt/completedAt` 精确性 | `expiresAt = createdAt + cfg.ads.requestTimeoutMs`；`completedAt = L(m_r)`；无夹取、无重开 |

### 5.3 每个新增场景的强制断言集

除 §2.1 的 14 项外，A2 新增场景必须同时核验：

1. 广告逻辑坐标 `L` 与业务 `cursor` 的关系（含 `δ` 上界）；
2. 物理最新槽 `cursorMs`、`clock.highWaterMs`、`clock.lastWallMs`；
3. `offline.startedAt/deadline/settledUntil` 与报告 `startedAt/endedAt` 的覆盖关系；
4. 离线额度、`lostMs`、报告 `adEligibleGold/adRewardGold`；
5. `sessionId` 与 `offline` 序号身份（无重复分配）；
6. `COMPLETED` 前态的 `reward`、`quotaDay/quotaGroup`、`configVersion` 与迁移后一致性；
7. `applyAdReward` 前后 `ledger` 仅 1 条 `AD`；
8. 迁移前后旧配置权益锁定、新配置命令可用；
9. 下一条广告与普通命令连续性；
10. 不存在未解释的报告重叠/空洞。

---

## 6. 复审定点新增验收场景（F02/F03/F06）

| 用例 ID | 场景 | 必验断言 |
|---|---|---|
| `ACC-E0-01..03` | 非零初始偏差：`adBasis` 的 `\|L0-w0\| = 0`、`tol/2`、`tol`；随后多次合法 `project` | 记录 `e0` 与 `δ = C - L(m)`；`δ ≤ 2·tol - e0` 仅作关系记录，不作为降级阈值；投影单步 `\|Δe0\| ≤ tol`；PF-1 失效时广告证据才降级 |
| `ACC-E0-04` | 自定义端口连续 `HIDE→SHOW` 多轮（每次 `project`） | `e0` 可累计但不被静默夹取；累计到 PF-1 不成立时广告回调 `AD_TIME_UNVERIFIED`；业务推进不受阻 |
| `ACC-EXP-01..03` | AHEAD_GAP 下回调时刻为 `expiresAt-1 / expiresAt / expiresAt+1` | `expiresAt-1`、`expiresAt`（含）`REWARDED`；`expiresAt+1` 精确 `AD_EXPIRED`；超时仲裁使用 `L`，不使用超前 `C` |
| `ACC-UNPROVEN-05` | 冷加载自定义端口（原 R4 测试 358-381） | `BEGIN_AD` 成功；`SHOWING`；回调 `FAILED/AD_TIME_UNVERIFIED`；`completedAt === undefined`；`usedByDay[quotaDay].SPEED === undefined`；后续新广告仍可发起 |
| `ACC-UNPROVEN-06` | UNPROVEN 下正常超时与看门狗 | 超时按 `C > expiresAt`；看门狗 `expiresAt-createdAt+5000ms` 兜底；不产生奖励/配额 |
| `ACC-CELL-01..03` | `C<a`、`C=a`、`C>a`（HIDE 出队时） | `C<a`：先 `runAdvance(a)` 再开会话；`C=a`：直接开（除非 `b<=a` 真零或 `realCovered`）；`C>a`：不回滚、不重写报告，必须 `explainAhead` 来源链/报告；数值 `δ` 匹配不足 → `AHEAD_UNEXPLAINED` |
| `ACC-INTERVAL-11..13` | HIDE/SHOW 同时排在长任务后；`HIDE1→SHOW1(中断)→HIDE2→SHOW2` | 区分 bg1/bg2；恢复中断复用旧会话（一份报告）；报告已提交后再 HIDE 建新会话；不得把 SHOW1→HIDE2 无条件算作第二后台 |
| `ACC-CROSSDAY-01..02` | 跨业务日 + GOLD 报告领取边界 | `quotaDay` 使用业务 `C`；GOLD 资格用 `report.claimExpiresAt` 与 `C`（D-11）；广告窗口用 `L`；三者口径分别断言，不混用 |
| `ACC-SDK-01` | SDK 延迟启动 / 异步 `persistAdShowing` | `createdAt` 固定在请求创建采样；SDK 延迟与异步提交耗时只消耗窗口，不重开/不顺延 |
| `ACC-AD-PHYS-01..02` | `COMPLETED` 与 `REWARDED` 分别故障 | 两者为两次独立物理提交；同一任务连续完成；任一失败由 `recoverSave` 按 `COMPLETED` 前态重放，奖励仅 1 次 |

---

## 7. F07 定点验收

| 用例 ID | 场景 | 必验断言 |
|---|---|---|
| `ACC-F07-RECOVERY-01` | 任务书反例：`createdAt=1000, expiresAt=61000, C=65000, adClockNow=2000` | 恢复期**不得** `AD_EXPIRED`；保留 `SHOWING`；PF 重建后仅 `adClockNow>61000` 才过期；`C` 不参与 |
| `ACC-F07-RECOVERY-02` | 同上但 `adClockNow` 不可用（mono 重置且无 `away`） | SHOW 收尾单次 `AD_ABANDONED`（非 `AD_EXPIRED`），不无限保留；不发奖、无 `completedAt` |
| `ACC-F07-RECOVERY-03` | 已登记可信/不可信回调 + 恢复窗口 | 先处理固定 `mapping`（D-15），跨恢复不改判；不重复仲裁 |
| `ACC-F07-RECOVERY-04` | 真实后台使 `adClockNow>expiresAt` | 正常 `AD_EXPIRED`（严格 `>`，含端点合法） |
| `ACC-F07-OWN-01..06` | `offline.startedAt<a/=a/>a`；`a==C` 且 `b>a`；`showTask` 未完成；`a` 不可证明 | 仅 `<=a` 或来源链**且** `realCovered` 时复用；`a==C` 且 `b>a` 必须建档/覆盖；`showTask` 未完成时 `hideTask` 先建档；`a` 不可证明仅 wall 门禁 fallback，否则 `CLOCK_ERROR` |
| `ACC-F07-ZERO-01..04` | 真实零 `b<=a`；`a==C, b>a`；`b<=start` 但 `b>a`；任务书反例 `a=2000,C=65000,b=3000` | 只有 `b<=a` 跳过；其余必须 `realCovered` 或建档；反例必须 `AHEAD_UNEXPLAINED`，不得因 `b<=start` 判零 |
| `ACC-F07-COVER-01..02` | `explainAhead` 成功但无报告/会话；`offline.startedAt>a` 有投影无覆盖 | 不得代替 `realCovered`；必须 `AHEAD_UNEXPLAINED` |
| `ACC-F07-COLD-01..03` | AHEAD 冻结 → 进程退出 → 冷启动（有/无 `offline`、有活动广告） | 不假设旧偏移已解释；按 BE-009 `synthesize`/R4 活动广告终态恢复；不发未证明奖励、不重复报告；记录 `COLD_START_DIAGNOSTIC`；限制显式 |
| `ACC-F07-WALL-01..03` | wall fallback：回拨、正常前跳、大幅前跳 | 回拨 `CLOCK_ERROR`；前跳不新增拒绝/上限；`start>b` 且无 `realCovered` → `AHEAD_UNEXPLAINED`；不做 ONLINE |
| `ACC-F07-AHEAD-01..03` | `C>a`：报告来源 / `advanceLedger` 链（WORLD_ONLY/AD_MAPPING/ADOPT）/ 数值匹配但无来源 | 前两者可继续；**数值匹配但无来源必须冻结**；不建档、不改 `C`、不改报告；诊断上报 |
| `ACC-F07-AHEAD-04` | `AHEAD_UNEXPLAINED` 后 `recoverSave` 成功 | 物理恢复成功不等于偏移解释；进程内保持冻结/诊断/PENDING，不开放业务；不静默恢复 |
| `ACC-F07-LINEAGE-01..03` | 非零 `e0` 跨世代：`adBasis` 连续、`project` 连续、不连续（新 L 与请求直线差 > tol） | 连续→`adClockNow` 可继续；不连续→请求 `broken` → `EVIDENCE_LOST` → `AD_ABANDONED`；不得用新 PF 的 L 误保留已过期广告 |
| `ACC-F07-LINEAGE-04..06` | `expiresAt-1 / expiresAt / expiresAt+1`（跨世代、非零 `e0`） | 前两者 `REWARDED`，`+1` 精确 `AD_EXPIRED`；端点含、严格 `>` |
| `ACC-F07-BORN-01..02` | 创建时 UNPROVEN→随后 PF；创建时 PF→SDK 启动延迟/生命周期变化 | 前者永远 `bornCursor`、回调 `UNVERIFIED`；后者保持 `bornProven`，不被启动改标记；新 PF 只影响新请求 |
| `ACC-F07-SAMPLE-01` | HIDE/SHOW 通知采样与出队采样 | ONLINE 推进上限 = HIDE 通知 `a`；出队时刻不得作为目标；`hideTask` 不依赖未来 `b` |
| `ACC-F07-GATE-01..02` | BE-009 `H-w>tol` 与广告 `\|Δm-Δw\|>tol` 分别注入 | 前者 `CLOCK_ERROR`、阻断业务（原样）；后者仅广告 `UNPROVEN`，普通业务推进成功 |
| `ACC-F07-WATCHDOG-01` | 基座失效/单调重置 + 看门狗 | 撤销看门狗，不用 `C` 兜底；终态仅由 SHOW 收尾或回调产生；不重复 |
| `ACC-F07-UNPROVEN-01` | 全目录 UNPROVEN 规则 | `BEGIN_AD` 成功、`SHOWING`、`AD_TIME_UNVERIFIED`、无 `completedAt`/配额/奖励/流水；原 `r4-time-evidence:358-381` 不变 |
