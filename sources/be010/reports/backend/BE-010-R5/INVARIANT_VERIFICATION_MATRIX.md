# BE-010-R5-A2 · 强制内部不变量验证矩阵（复审修订终版）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（待设计冻结裁决，**非 FROZEN**）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`
- **唯一设计入口**：[R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md)
- **本文件取代** A1 矩阵与 A2 追加表的任何冲突表述；以本表为最终口径。

标记：`PROVEN` = 由冻结字段/结构直接成立；`CONDITIONAL_PROVEN` = 条件已列明且可验收；`IMPLEMENTATION_PENDING` = 设计成立但需 R5-B 实现验证。

| 编号 | 规则 | 设计机制 | 证明依据 / 条件 | 需防范失效 | 验收 | 状态 |
|---|---|---|---|---|---|---|
| **INV-T01** | 广告 `createdAt/expiresAt/completedAt` 同一逻辑坐标 | 仅 PF 下 `L(m)=L0+(m-m0)`；三元组均取 `L`；UNPROVEN 下 `createdAt=C` 且回调不可信，不产生 `completedAt` | PF 下由同一线性函数定义；`completedAt-createdAt=m_r-m_b`；UNPROVEN 不构成"同坐标三元组" | 提交后重绑基座；把 `createdAt` 拉到 `C` | `ACC-TIME-*`、`ACC-UNPROVEN-*` | `CONDITIONAL_PROVEN` |
| **INV-T02** | 业务游标可落后，异步时间差不被丢弃 | 基座在 IO 前固定；`target=max(L,C)`；禁止提交后按滞后 `C` 重绑 | 下一次采样 `L(m)` 自动包含 `Δm`；AHEAD_GAP 时 `C` 本就不落后 | `resetWorldAnchor` 式重绑 | `ACC-TIME-01..08` | `PROVEN` |
| **INV-T03** | 锚点重建必须证明逻辑与采样对应 | 仅 5 类合法源：新建存档同刻；正式 `adBasis`（`\|L0-w0\|≤tol`）；精确 `C==w`；自定义端口对齐首建；同身份 `suspended` 的 `project` | 每类都保存 `(logical, mono, wall)` 同次采样；其余一律 UNPROVEN | 历史 `C` 强行绑定当前 `m` | `ACC-COLD/CUSTOM/CLOCK` | `CONDITIONAL_PROVEN` |
| **INV-T04** | 广告与业务偏移可解释 | 三类偏移：落盘滞后；`δ=C-L(m)≤2·tol-e0`；后台墙钟/单调差 `≤tol` | `e0` 按基座携带，单次投影 `\|Δe0\|≤tol`；正式恢复重锚；不声明固定全局上界 | 用夹取/重开窗口掩盖 | `ACC-E0-*`、`ACC-ADV-*` | `CONDITIONAL_PROVEN` |
| **INV-T05** | 生命周期保留通知身份，出队重检 | `onHide` 永远入队真实 `hideTask(version, sampled*)`；版本仅用于 `showTask` 仲裁，**不得**作为 `hideTask` 跳过建档依据 | 通知期无 NOOP；责任由物理证据判定 | 版本过期跳过真实区间 | `ACC-LIFE-*`、`ACC-INTERVAL-*` | `PROVEN` |
| **INV-T06** | 每段真实后台区间有结算责任 | 责任证据 = 物理 `offline` / 已提交报告 `realCovered(a,b)` / 活跃 `PENDING` / `FROZEN_RECOVERY_REQUIRED`；队列历史不是证据 | 所有矩阵 §2–§5；真实零仅 `b<=a`；`b>a` 必须 `realCovered` 或 `start<=b` 且 `[a,start)` 有真实覆盖；`explainAhead` 不替代覆盖 | 孤立 `BACKGROUND+offline=null`；用 `b<=start` 误判零 | `ACC-LIFE-04..10`、`ACC-F07-ZERO-*` | `CONDITIONAL_PROVEN` |
| **INV-T07** | 恢复后命令与新广告可继续 | 合法证明事件重建 PF；新广告在 PF 用 `L`，UNPROVEN 仍按 R4 可进入 SHOWING（回调不可信） | `IND-C1` 实测；`r4-time-evidence:358-381` 冻结契约 | 永久拒绝/恢复后仍残留 BACKGROUND | `ACC-UNPROVEN-*`、全部场景收尾 | `CONDITIONAL_PROVEN` |
| **INV-T08** | 已登记可信/不可信判定不可变 | `registerAdResult` 同步固定 `mapping`；`completedAt` 物理锁死 | `IND-C2`/`IND-D1` PASS；`save-validation.ts:693` | 恢复后重算/重解释 | `ACC-AD-*` | `PROVEN` |
| **INV-T09** | 异常时间不靠夹取/重开/未证明基座掩盖 | 无 clamp；不重开 `expiresAt`；PF-1b 失败只降级广告证据；UNPROVEN 不再生成可信 `completedAt`；BE-009 的 `H-w>tol` 仍原样 `CLOCK_ERROR` | 数学路径无容差放大；`e0` 显式而非假定 0；两类门禁分离 | 为消除红测改窗口/游标；借广告门禁弱化 BE-009 | `ACC-TIME-05..07`、`ACC-E0-*`、`ACC-F07-GATE-*` | `CONDITIONAL_PROVEN` |
| **INV-T10** | BE-009 物理存档与离线冻结规则不变 | 只改 `ad-time.ts`/`application.ts` 与测试；三槽、`offline`、迁移校验零修改 | BE-009 246 项结构不变 | 写新协议/放宽校验 | `verify:be009` 246/246 | `PROVEN` |
| **INV-T11** | 持续时间坐标一致 | 业务 `T=max(L,C)`、广告严格 `L`；`e0`/`δ` 记录；消费者统一矩阵；`adClockNow` 需 `lineageProven`；`C>a` 需来源链 | `TIME_COORDINATE_PROOF.md`；`R5_B_DESIGN_BASELINE.md` §6 | 超时用 `C` 误杀 AHEAD_GAP 广告；跨世代用新 L | `ACC-ADV-01..03`、`ACC-EXP-01..03`、`ACC-F07-LINEAGE-*` | `IMPLEMENTATION_PENDING` |
| **INV-T12** | 责任证据层级 | 见 T06；通知采样 `a` 与出队采样分离；C<a/=a/>a 分别处理 | 所有权矩阵 §5.1–§5.5 | 把 65s 后台误算前台 | `ACC-INTERVAL-*`、`ACC-CELL-*` | `IMPLEMENTATION_PENDING` |
| **INV-T13** | 广告事务连续完成（两次独立提交） | 同一 FIFO 任务连续 `COMPLETED→REWARDED`；失败由恢复以 `COMPLETED` 前态确定性重放；不是单一物理原子事务 | D-09/§2.6；`applyAdReward` 前态 | 可见性中断事务/重复发奖 | `ACC-AD-07..08`、`ACC-UNCERTAIN-*` | `CONDITIONAL_PROVEN` |
| **INV-T14** | 迁移门控 | `offline` 或 `activeAdPending` 时不得开始迁移；报告窗口 HIDE 停 `PENDING_HIDE_COMMIT` | §2.6 顺序；`DP-A2-AUDIT02` 红测 | 活体广告跨配置 → `MIGRATION_FAILED` | `ACC-MIGRATE-01..03`、`r2-version` 5/5 | `CONDITIONAL_PROVEN` |

## 统一口径说明（消除 A1/A2 冲突）

1. **`C > L(m)`**：不是"直接降级"也不是"无界 AHEAD_GAP"。先判定 PF 可采纳；可采纳则记录 `δ` 并让广告使用 `L`；不可采纳才把**广告证据**降级。业务推进不受广告墙钟交叉校验额外阻断。
2. **版本过期**：只用于 `SHOW` 仲裁；**禁止**作为 `hideTask` 跳过真实区间的依据。
3. **PENDING 证明**：由**活跃结算责任**（通知已到达且未物理建档、未被报告覆盖）证明，**不是**"队列里曾有 hideTask"。
4. **`2·tol`**：只是 `e0=0` 的特例关系，不是冻结参数；不机械改为 `3·tol`，也不扩大 `clockToleranceMs`。
5. **UNPROVEN**：保留 R4 公开契约（`BEGIN_AD` 成功、`SHOWING`、`AD_TIME_UNVERIFIED`、无 `completedAt`、无配额消耗）。
6. **COMPLETED/REWARDED**：两次独立物理提交，同一业务任务内连续完成；不是单一原子事务。

## F07 补充口径（与基线 §2/§6.4 一致）

1. **两类门禁分离**：`H-w>tol` 是 BE-009 业务门禁（`CLOCK_ERROR`，可阻断业务）；`|Δm-Δw|>tol`/`m<m0` 只降级广告证据（`UNPROVEN`），不阻断普通业务，不新增 `CLOCK_ERROR`。
2. **恢复期广告仲裁**：PF 期创建的广告在 PF 未重建时用 `adClockNow`（请求锚点/`away`/`suspended`）判定；证据可用且 `≤expiresAt` → 保留；`>expiresAt` → `AD_EXPIRED`；证据不可用 → `EVIDENCE_LOST` → SHOW 收尾 `AD_ABANDONED`；**禁止**用超前 `C` 判定过期。`C` 只用于 `bornCursor`（R4 UNPROVEN 契约）。
3. **`AHEAD_UNEXPLAINED`**：`C>a` 且无报告/`δ` 解释时，不建档、不改 `C`、不改报告；冻结 `SAVE_UNCERTAIN` 走 `recoverSave`，属失败关闭。
4. **`offline` 复用**：必须验证 `offline.startedAt <= a`（或 `startedAt>a` 时有报告/`δ` 解释）；`offline != null` 本身不是覆盖证据。
5. **UNPROVEN**：所有文档统一为"广告仍可创建、回调不可信、无 `completedAt`/配额/奖励"。正文若有冲突，以 `R5_B_DESIGN_BASELINE.md §5` 为准。
6. **零时间/跳过**：真实零 = `a`、`b` 可证明且 `b<=a`；`b>a` 必须 `realCovered(a,b)` 或 `start<=b` 且 `[a,start)` 有真实覆盖；`b<=start`/`a==C` 不足；1ms/3s/65s 必须建档。
7. **三阶段**：`onHide` 创建 PENDING；`hideTask` 在 `showTask` 未完成时必须先建档；`showTask` 先消费 PENDING 再结算。
8. **`a` 不可证明**：唯一规则 = BE-009 wall 门禁 fallback，否则 `CLOCK_ERROR`；不伪造 `a`、不做 ONLINE。
9. **`C>a` 来源**：`advanceLedger` 连续链 / 报告覆盖 / `basisLedger` 合法投影；数值 `δ` 不足；重启后仅报告可用。
10. **出生标记**：`createAdRequest` 绑定，不可变；`launchAdPlayback` 不改写；新 PF 只影响新请求。
11. **跨世代**：`adClockNow` 仅在 `lineageProven` 时可用当前 `L`；否则 `away`/原 anchor，最后 `EVIDENCE_LOST`。
12. **AHEAD 终态**：`recoverSave` 物理成功不清诊断；进程内保持冻结/PENDING，不静默恢复。
13. **冷启动**：不假设旧 AHEAD 已解释；只按持久化 `offline`/报告 + BE-009 `synthesize` + R4 活动广告终态恢复；记录冷启动诊断；跨重启保留诊断需改协议（禁止），限制交冻结裁决。
14. **wall fallback 前向跳变**：回拨按 BE-009 `CLOCK_ERROR`；正常/大幅前跳均不新增拒绝/上限，仅用 `start>b && !realCovered` 的覆盖不可行判定冻结。
