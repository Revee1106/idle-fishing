# BE-010-R5-A2-F07-R4 · R5-B 实施验收方案（设计收口；RV6 CP3 修订）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`；**R5-B 未授权，全部运行时项 `NOT_RUN`**
- **基线**：R4 `1f45ee02…`（源码 `5d380120…`）；BE-009 冻结 `03c64fc6…`
- **模型证据**：`F07-R4/model/evidence/` 与 RV6 `evidence/rv6-rework/cp0..cp3/`（参考模型 PASS ≠ 生产运行时 PASS）

---

## 1. R5-B 建议实施范围（待另行授权）

- 允许改：`packages/game-application/src/ad-time.ts`、`application.ts`；新增/调整测试（不修改原断言）。
- 禁止改：`packages/contracts/`、`docs/`、`config/`、`packages/game-core/`、`packages/game-config/`、`save-*.ts`、`ad-reward.ts`、`ad-policy.ts`、BE-009 三槽、前端、历史报告。
- 公开契约零变更（无新错误码、`BEGIN_AD`/`AdProvider` 语义不变、不新增公共类型）。

## 2. 每个 R5 场景的强制断言集

### 2.1 基础 14 项（全部保留）

1. `createdAt` 精确等于创建采样逻辑值（PF：`L(m_b)`；UN：`C`；首建对齐：同一样本）。
2. `expiresAt === createdAt + cfg.ads.requestTimeoutMs`。
3. `completedAt` 精确（成功=登记映射值；失败=undefined）。
4. 坐标关系：前台严格 `completedAt-createdAt=m_r-m_b`；后台 `away` 偏差 ≤tol（显式记录）；`δ/e0` 记录可解释。
5. 物理最新槽 `cursorMs`、`clock.highWaterMs`、`clock.lastWallMs`（`cursor<=highWater`；有界推进，不要求无限追平）。
6. 广告物理终态（`REWARDED`/`FAILED`+`failureCode`/`CANCELLED`）。
7. 奖励与配额（`usedByDay/quotaGroup`、`speedUntil`、`nextOfflineExtensionMs`、预留释放）仅生效 1 次。
8. 业务流水（GOLD 广告 1 条 `reason==='AD'`；其余 0 条）。
9. 离线会话/报告数量按冻结场景判定（真实 Δ>0 一份 `offline`+一份报告；真实零可零报告；恢复中断可合并）。
10. 离线区间覆盖（`startedAt<=settledUntil<=cursor<=highWater`、`deadline`、报告 `startedAt/endedAt` 连续、不重叠）。
11. 不重复结算（同区间一份报告；`REWARDED/COMPLETED` 不二次发奖）。
12. 不遗漏责任（每次真实 HIDE 后必有 `offline` 或 SHOW 后完整报告，或被判真实零/覆盖）。
13. 后续业务连续性（`START_FISHING` 等返回 ok 且推进）。
14. 下一条广告可用（100ms 完成 `REWARDED`，`createdAt` 精确）。

### 2.2 R4 新增强制断言（对应 12 项缺陷）

15. **两档门禁**：在线 `H-w===tol` 通过、`tol+1` → `CLOCK_ERROR`；恢复 `w===H` 通过、`H-1` → 恢复 `CLOCK_ERROR`（CE-06/MUT-06）。
16. **UNPROVEN 契约**：冷加载自定义端口 `BEGIN_AD` 成功、`SHOWING`、回调 `FAILED/AD_TIME_UNVERIFIED`、无 `completedAt`/配额（`r4-time-evidence:358-381`）。
17. **首建对齐**：自定义端口精确 `C==w` 首条广告 `REWARDED`（CE-05）。
18. **前台 EVIDENCE_LOST**：单调重置/基座失效 + 无回调 → 有界 `AD_ABANDONED`，后续命令可用（CE-04）。
19. **AHEAD 来源**：合法来源（报告/ledger/投影）可建档；无来源冻结 `PENDING_RECOVERY_REQUIRED`（CE-02A）。
20. **跨轴禁令**：`0<Δ<δ` 短后台不得冻结（CE-02B）；`start>b`、`realCovered(a,start)` 不得出现在实现。
21. **a 不可证明**：`start=C` 建档、不做 ONLINE、`HIDE_SAMPLE_UNPROVEN`；`start=max(C,wall)` 禁止（CE-03）。
22. **CLOCK_ERROR 重试**：每次重新采样，恢复后成功建档（CE-07）。
23. **请求直线**：慢漂/跨世代不得用新世代 `L` 服务旧请求（CE-08）。
24. **配对**：claim 与首条后续 SHOW 配对；`SHOW1→HIDE2` 按完成度归属（CE-10/LC-10B）。
25. **迁移拆分支**：活动广告 + 可见迁移 → `MIGRATION_FAILED`；后台/未消费 → DEFER（CE-11）。
26. **事务**：`COMPLETED`/`REWARDED` 两次独立提交；故障重放奖励恰 1 次。
27. **target 冻结**：首次 SHOW 后 target 不可变；HIDE 中断后 SHOW 续算不越过 target；target 之后仅 WORLD_ONLY；一份报告（LIFE-T01/T03 原样；旧单调扩展必须被拒）。
28. **RECOVERY_TAIL**：同进程 UNCERTAIN 采纳且仍 BACKGROUND → 不建 offline、不分配额度、不发钓鱼/金币/XP、不出第二报告；下一次 SHOW 先 WORLD_ONLY 尾并持久化；HIDE 插入写盘窗口不重复推进/不丢责任；正常 COMMITTED 尾同样持久化。
29. **身份**：两次相邻离线会话（中间无广告）session/report id 唯一；session↔report 一一对应；GOLD 各报告独立领取一次。
30. **新世代**：仅确认 DELETED 后 `startNewGame`；新档清空 reports/usedByDay/nextObjectSeq/ads.nextSeq；旧 reportId/回调/watchdog 无效；同档时钟世代变化不清配额/报告。
31. **提交结果**：final 的 OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED 四态与 HIDE/SHOW 交错；未确认写盘不得先开放 RUNNING/新额度。

## 3. 关键边界组合（保留原表并扩充）

| 组 | 覆盖 | 关键预期 |
|---|---|---|
| `ACC-TIME-01..07` | IO 差 0/1/3000/59999/60000/60001/65000ms × 三类提交 | `createdAt` 精确、端点行为、下一条广告可用 |
| `ACC-AD-01..06` | 广告全阶段/恢复期回调/超时/看门狗/连续广告 | 登记不变、窗口严格、无残留 |
| `ACC-LIFE-01..03` | 双入口、`HIDE→SHOW→HIDE`、重复通知 | 逐字段等价、复用不重报 |
| `ACC-LIFE-04..07` | 三大写盘窗口 HIDE（final/conclude/migrate） | `hideTask` 建档 #2、报告连续不重叠 |
| `ACC-CUSTOM-01..03` | 自定义端口冷加载/失败-HIDE/同进程恢复 | UNPROVEN 契约、不重置基座 |
| `ACC-COLD-01..02` | 冷启动 vs 同进程恢复 | `AD_ABANDONED`/证据保留 |
| `ACC-GEN-01` | 删除与新世代 | 隔离、65s 首提交后广告正常 |
| `ACC-CLOCK-01..03` | 单调重置/墙钟异常/AHEAD_GAP+e0 | 两档门禁、广告降级、业务不阻断 |

## 4. 历史保护项（不变）

| 保护项 | 状态 | 约束 |
|---|---|---|
| BE10-FINAL-QA-01..03 | CLOSED | 冷游标、failed-HIDE、入口等价不得回退 |
| BE10-OBS-A | ACCEPTED_OBSERVATION | 保留 `MIGRATION_FAILED` 守卫 |
| 历史 R-A10 | APPROVED_LEGACY_DIFF | 保留原失败，不改断言 |
| BE-009 / FE-002 | FROZEN | 零漂移 |
| 平台/真机/SDK/24h/ISS-005/IF-012 | NOT_RUN | 不得由 Node 模拟推导通过 |

## 5. R5-A2 证据门禁（保留）

`GATE-ORIGINAL`（11 用例转绿）、`GATE-A1`（8 项）、`GATE-A2`（3 项）、`GATE-REG140`（140 项零修改全绿）；`verify:be009` 246/246。

## 6. 新增/修订边界用例（R4）

| 用例 | 场景 | 必验断言 |
|---|---|---|
| `ACC-E0-01..03` | `|e0|=0/tol/2/tol` + 多次投影 | 记录 `e0/δ`；单步 `|Δe0|≤tol`；PF-1b 失败才降级广告 |
| `ACC-E0-04` | 自定义端口多次 `HIDE→SHOW` | 累计不静默夹取；失效即 `AD_TIME_UNVERIFIED` |
| `ACC-EXP-01..03` | AHEAD 下 `expiresAt-1/= /+1` | 前两者 `REWARDED`，`+1` 精确 `AD_EXPIRED`（严格 `>`） |
| `ACC-UNPROVEN-01..06` | UNPROVEN 创建/超时/看门狗/恢复/冷加载 | 保留 R4 公开契约；恢复只影响新广告 |
| `ACC-CELL-01..03` | `C<a/=a/>a` | `C<a` 先推进到 a；`C=a` 非零；`C>a` 需来源 |
| `ACC-INTERVAL-11..13` | 长任务排队、`HIDE1→SHOW1(中断)→HIDE2→SHOW2` | 配对/完成度归属；恢复中断合并；报告不重叠 |
| `ACC-INTERVAL-14` | 合并报告结算覆盖（MR-P1-01） | 报告 `[startedAt,endedAt]` 被推进账本精确平铺；隐藏段由 OFFLINE 结算覆盖；仅报告首尾不算通过 |
| `ACC-CROSSDAY-01..03` | 跨业务日 + GOLD 边界 | `quotaDay/C` 与窗口 `L` 分别断言；发起日归属、跨午夜完成、GOLD 一次性键（模型层已由 BND-09..13 覆盖设计级资格；运行时仍须以真实经济/配额断言） |
| `ACC-SDK-01` | SDK 延迟/异步提交 | 只消耗窗口，不重开 |
| `ACC-AD-PHYS-01..02` | `COMPLETED/REWARDED` 分别故障 | 两次独立提交；重放恰一次 |
| `ACC-F07-RECOVERY-01..04` | 恢复窗口仲裁 | `adClockNow` 不误杀；EVIDENCE_LOST 有界；回调优先 |
| `ACC-F07-OWN-01..07` | offline 复用/`a` 不可证明/中断续算 | 业务轴复用；`start=C`；CLOCK_ERROR 保留；未完成 restore 被 HIDE 中断后下一次 SHOW **不修改已锁 target**，OFFLINE 至 target、其后 WORLD_ONLY（不重复结算；旧单调扩展必须被拒） |
| `ACC-F07-ZERO-01..04` | 真实零/覆盖 | 仅 `b<=a` 或 `realCovered`；反例冻结 |
| `ACC-F07-COVER-01..02` | `explainAhead` 成功但无覆盖 | 不得替代 `realCovered`（业务轴） |
| `ACC-F07-COLD-01..03` | AHEAD 冻结后冷启动 | 按持久化证据；不追溯；诊断/限制显式 |
| `ACC-F07-WALL-01..03` | 墙钟前跳/回拨 | 回拨 `CLOCK_ERROR`；前跳不新增拒绝；安全阀真实可构造 |
| `ACC-F07-AHEAD-01..04` | 来源/数值/恢复成功 | 数值不足冻结；物理恢复不清诊断 |
| `ACC-F07-LINEAGE-01..06` | 跨世代 `e0/expiresAt±1` | 连续可继续；不连续 `AD_ABANDONED` |
| `ACC-F07-BORN-01..02` | 出生标记绑定/不可改写 | 创建绑定；launch 不改写 |
| `ACC-F07-SAMPLE-01` | 通知 vs 出队采样 | ONLINE 上限 = 通知 `a` |
| `ACC-F07-GATE-01..02` | 两类门禁分别注入 | 在线阻断 / 广告降级 |
| `ACC-F07-WATCHDOG-01` | 基座失效 + 看门狗 | 撤销；终态由仲裁/回调产生；不重复 |
| `ACC-F07-UNPROVEN-01` | 全目录 UNPROVEN | 冻结契约保持 |
| `ACC-TARGET-LOCK-01..03` | 首次 SHOW 锁 target；结算中 HIDE；第二次 SHOW `+15000` | target 不可变；OFFLINE 只到 target；一份报告、`pausedMs=6000`、`endedAt=+15000`（LIFE-T01/T03）；旧单调扩展被拒 |
| `ACC-RECOVERY-TAIL-01..04` | UNCERTAIN final 采纳（BACKGROUND）/ 正常 COMMITTED 后 SHOW / HIDE 插入写盘窗口 / 重复 SHOW | 无新 offline/额度/收益/第二报告；WORLD_ONLY 尾持久化；仅合法 RUNNING 后新 HIDE 建会话；重复 SHOW 不重复推进 |
| `ACC-RECOVERY-TAIL-WINDOW-01..02` | tail WORLD_ONLY 提交窗口内的 HIDE/SHOW 交错与提交失败 | 提交成功但 `!visible` 保留 tail、不重复推进；提交失败冻结并由 `recoverSave` 重新裁决；不新开额度/收益 |
| `ACC-NEWGEN-DELETE-01` | 冻结两阶段删除确认（token）与新开局 | 仅确认 DELETED 后新 epoch；旧回调/watchdog/报告键无效；实现不得绕过冻结删除协议 |
| `ACC-IDENTITY-01..03` | 相邻会话无广告 / 同会话中断恢复 / GOLD 重复领取 | id 唯一、session↔report 1:1、每报告 GOLD 恰一次 |
| `ACC-NEWGEN-01..03` | 删除→新开局 / 同档时钟世代变化 / 旧回调 | 新档隔离清空；同档不清配额；旧 reportId/回调无效 |
| `ACC-COMMIT-01..02` | final OK/IO_FAIL/UNCERTAIN 落盘与未落盘 × HIDE/SHOW | 未确认不开放 RUNNING/新额度；已确认不回滚；确定性重放 |

## 7. 模型 → 未来运行时映射

参考模型的 `CE-01..11`、`LC-01/04/07/10B`、`MUT-01..06`、`INV` 探针与两组枚举统计（`model/evidence/`）仅证明**设计级可执行一致性**；R5-B 实现后须以本节 `ACC-*` 在真实 `GameApplication` 上复跑并附原始日志。模型通过**不得**用于宣称生产运行时通过、冻结或合并。

## 8. RV6 系统性整改新增验收映射（设计级；运行时仍 NOT_RUN）

1. **生命周期/FIFO（WP-A）**：`CP2`/`CP1` 证据中的 `RV1-FIFO-01`、`FIFO-ORDER-01`、`RV1-FIFO-MUT-STALE`；对应 R5-B 运行时测试必须验证单一 FIFO 执行者、陈旧 restore 不释放 tail、乱序出队拒绝、`TAIL_RELEASE_DEFERRED`。
2. **物理事务（WP-B）**：`TX-AD-01/02`（两次广告提交四结果与合法中间态）、`TX-TAIL-01`（tail 未确认不发布 RUNNING）、`TX-MIG-01`（迁移在飞行中 HIDE）、`FRZ-E/F`（离线建档失败/普通失败恢复）；R5-B 需在真实三槽上验证 `OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED` 与恢复裁决，不得以模型结果冒充。
3. **时间/证据（WP-C）**：`CP2-TARGET-*`（入口样本绑定）、`CP2-HIDEGATE-01`（建档门禁零写入+纠正重试）、`CP2-EVID-DEGRADE/LEGAL-01`、`CP2-AWAY-*`（可见 restore 期间 away 窗口与 `expiresAt±1`）；R5-B 双入口 direct/provider 均须覆盖。
4. **异步/世代（WP-D）**：`CP2-ASYNC-ID-01`（旧档回调拒绝）、`CP2-NEWGEN-01`（跨 epoch 全量隔离）、`CP2-ORPHAN-01`（冷启动孤儿 CREATED 有界终态）；真实平台回调与看门狗须实测。
5. **业务日/文档（WP-E）**：`CP3-DAYROLL-TICK/OFFLINE/AD`（确认推进滚动业务日、发起日配额）、`CP3-FROZEN-INEQ`（`settledUntil<=min(target,deadline)`、`cursor` 可超 `deadline`、`lostMs` 精确）；`INV-T17/T18` 已纳入不变量矩阵。
6. 原 `GATE-ORIGINAL 11 / GATE-A1 8 / GATE-A2 3 / GATE-REG140 / verify:be009 246` 与全部历史 NOT_RUN/延期不降低；RV6 新增场景不替代原断言。
