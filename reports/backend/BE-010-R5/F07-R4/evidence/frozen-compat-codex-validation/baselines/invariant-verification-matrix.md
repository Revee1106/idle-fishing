# BE-010-R5-A2-F07-R4 · 强制内部不变量验证矩阵（最终口径）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（待独审；非 FROZEN）
- **唯一设计入口**：[R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md)；模型判定器：`F07-R4/model/src/invariants.ts`（独立 oracle，不复用转换函数）
- **标记**：`PROVEN`（由冻结字段/结构直接成立）；`CONDITIONAL_PROVEN`（条件列明且可验收）；`IMPLEMENTATION_PENDING`（设计成立，需 R5-B 实现验证）；`MODEL_PARTIAL`（模型仅验证设计级抽象）；运行时统一 `NOT_RUN`

| 编号 | 规则 | 设计机制 | 证明依据 / 条件 | 失效反例（模型复现） | 模型证据（R4 正向 / R3 缺陷 / 违例探针） | 状态 |
|---|---|---|---|---|---|---|
| **INV-T01** | 广告 `createdAt/expiresAt/completedAt` 同一逻辑坐标；完成证据必须来自登记回调（MR-P2-05） | 前台：请求创建直线严格 `completedAt-createdAt=m_r-m_b`；后台：`away` 墙钟轴（容差 ≤tol 显式记录）；UN 无 `completedAt`；`completedAt` 首次置位必须消费前态 `pendingReceipt`（已验证映射）且出生为 `PROVEN` | `TIME_COORDINATE_PROOF` PF-5；`expiresAt-createdAt=timeout` 恒等 | 夹取/重开/新世代 L 服务旧请求；无前态 pendingReceipt 直接完成；非 PROVEN 出生完成 | CE-05/CE-08（R4 正向；R3 慢漂发奖）/PRB-T01a-c；合法终态对照 2/2 | `CONDITIONAL_PROVEN` |
| **INV-T02** | 业务游标可落后，异步时间差不丢弃 | 基座 IO 前固定；`T=max(L,C)`；提交后不重绑 | 代数：`L(m2)-L(m1)=m2-m1`；模型轨迹 cursor 单调 | `resetWorldAnchor` 式重绑 | CE-01/LC-01 / PRB-T02 | `PROVEN` |
| **INV-T03** | 锚点重建必须证明逻辑与采样对应 | 5 类合法来源（基线 §3）；`active` 与 `anchors` 同代 | 每类保存 `(L,m,w)` 同次采样 | 历史 C 强行绑当前 m | CE-05（首建对齐）/ PRB-T03 | `CONDITIONAL_PROVEN` |
| **INV-T04** | 广告与业务偏移可解释 | 三类偏移（落盘滞后/来源解释的 δ/后台差 ≤tol）；`e0` 追踪 | 来源链/报告/投影；数值不足 | 无来源 AHEAD 放行 | CE-02A/02B（R4 正向；R3 冻结）/ PRB-T04 | `CONDITIONAL_PROVEN` |
| **INV-T05** | 生命周期保留通知身份，出队重检 | 翻转建 claim、配对 SHOW、版本仅仲裁 | 通知期无 NOOP；`b<=a` 同轴零 | 版本跳过/最新 SHOW 错配 | CE-10 / LC-10B / PRB-T05 | `PROVEN`（结构） |
| **INV-T06** | 每段真实后台区间有结算责任 | 物理 `offline` / 报告覆盖 / 活跃 PENDING / FROZEN；REW-01：隐藏 `FINAL` 保留会话、可见恢复合并一份非重叠报告 | 所有权矩阵 §3–§5；`start=C` | 孤立 BACKGROUND；a 不可证明用 wall 起点；隐藏 FINAL 清会话（MUT-09） | CE-01/03/07/10 / IL-01/REW-01 / PRB-T06 | `CONDITIONAL_PROVEN` |
| **INV-T07** | 恢复后命令与新广告可继续 | 证明事件重建 PF；UNPROVEN 仍可 `BEGIN_AD`（回调不可信）；前台 EVIDENCE_LOST 有界终态 | `r4-time-evidence:358-381` 保持；CE-04 | 永久拒绝/永久 SHOWING | CE-04/CE-05/LC-04 / PRB-T07 | `CONDITIONAL_PROVEN` |
| **INV-T08** | 已登记可信/不可信判定不可变 | 登记瞬间固定 `mapping`；终态单向 | `save-validation:693-699` | 恢复重算/改判 | LC-04/CE-08（R3 验证缺陷） / PRB-T08 | `PROVEN` |
| **INV-T09** | 异常时间不靠夹取/重开/未证明基座掩盖 | 无 clamp；窗口恒等；两档门禁分离 | 数学路径无容差放大 | 为消红测改窗口 | LC-04 / PRB-T09 | `CONDITIONAL_PROVEN` |
| **INV-T10** | BE-009 物理存档与离线冻结规则不变；结算覆盖可证（MR-P1-01） | 只改 `ad-time/application`；`save-*` 零修改；`start=C`；LOCK 结算视界单调延续；报告区间被推进账本精确平铺、隐藏段由 `OFFLINE_REPORT` 覆盖（`WORLD_ONLY` 仅恢复尾） | 冻结 246 项结构不变；`save-validation:130`；所有权矩阵 §5.3/§5.4 | `start>cursor` 建档；一次性 LOCK 使第二后台区间落入 `WORLD_ONLY`（MUT-10） | CE-03/IL-01/REW-01/CE-10 / PRB-T10 / MUT-10 | `CONDITIONAL_PROVEN`（实现不变，R5-B 需 `verify:be009`） |
| **INV-T11** | 持续时间坐标一致 | 业务 `T=max(L,C)`、广告 `L`；两轴禁比；请求直线 | 消费者矩阵 21 处 | `start>b`；新 L 服务旧请求 | CE-02B/CE-08/CE-09 / PRB-T11 | `IMPLEMENTATION_PENDING` |
| **INV-T12** | 责任证据层级 | claim outcome 白名单；通知/出队采样分离 | 所有权矩阵 §3/§5 | 65s 误算前台 | CE-01/10 / PRB-T12 | `IMPLEMENTATION_PENDING` |
| **INV-T13** | 广告事务连续完成（两次独立提交）；资格消费归属（MR-P2-03） | 同一 FIFO 任务 `COMPLETED→REWARDED`；失败确定性重放；SPEED 计入发起日 `usedByDay`、GOLD 恰好翻转一个报告 `adClaimed`、日高水位不回退、不发双奖 | D-09/§2.6；docs/interfaces/19 §8；模型计数 | 可见性中断/双发；GOLD 未领报告先发奖；SPEED 漏记发起日配额；水位回退 | LC-04/CE-05 / PRB-T13a-e | `CONDITIONAL_PROVEN` |
| **INV-T14** | 迁移门控 | visible/claims/offline → DEFER；活动广告 → `MIGRATION_FAILED` 守卫 | §9 拆分支；`save-migration.ts:111` | 合并 else 绕过 | CE-11 / PRB-T14 | `CONDITIONAL_PROVEN` |

## 统一口径（消除 A1/A2/R3 冲突）

1. `C>L(m)`：先判 PF 可采纳；可采纳则记录 `δ` 并让广告取 `L`；**不因 δ 数值降级**；不可采纳才降级广告证据。业务推进不受广告墙钟交叉校验阻断。
2. 版本：仅 SHOW 恢复仲裁；**禁止**作为 hideTask 跳过依据；claim↔SHOW 按版本配对。
3. PENDING：由活跃责任（未消费 claim/队列任务）证明，不是"队列历史"。
4. `2·tol`：`e0=0` 特例关系；不改 `3·tol`、不扩大 `tol`。
5. UNPROVEN：保留 R4 公开契约（`BEGIN_AD` 成功、`SHOWING`、`AD_TIME_UNVERIFIED`、无 `completedAt`/配额）。
6. `COMPLETED/REWARDED`：两次独立物理提交、同一任务连续完成。
7. REV-01..12 的修复锚点见基线 §14 与 DEFECT_CLOSURE_MATRIX。

## F07 补充口径

1. 两台业务门禁（在线 `H-w≤tol`；恢复 `w≥H`）+ 一条广告门禁（`|Δm-Δw|≤tol`），互不替代。
2. 恢复期仲裁：`adClockNow`（请求直线/away）；无证据 → `AD_ABANDONED`（有界）；禁止超前 `C` 判 PF 广告过期。
3. `AHEAD_UNEXPLAINED`：来源缺失时冻结；进程内不静默解除。
4. offline 复用：业务轴 `startedAt<=C` 或来源解释；`offline!=null` 本身不是覆盖证据。
5. 真实零：仅同轴 `b<=a`；`b>a` 必须 `realCovered(a,b)` 或 `start<=b` 且 `[a,start)` 有覆盖；1ms/3s/65s 必建。
6. 出生标记：`createAdRequest` 绑定；精确 `C==w` 是合法证明；`launch` 不改写。
7. 跨世代：前台请求直线优先；不连续 → `broken → EVIDENCE_LOST → AD_ABANDONED`。
8. 冷启动：正式/自定义端口分别裁决；不假设旧偏移已解释；跨重启限制显式交裁决。
9. 看门狗：仅平台未决兜底；基座失效撤销；不用 `C` 兜底。
10. 自评：`INV-T10/T11/T12` 不以文档自评冒充证明；模型证据 + R5-B 运行时映射分列。

## 模型证据说明

- `model/src/invariants.ts` 为独立判定器；每个状态转换后检查全部适用项。
- 每项 INV 至少一条正向触发（`F07-R4/model/evidence/negative-controls.json` 的 `positives`）与一条违例探针（同文件 `probes`，14/14 检出）。
- 枚举 15 万+ 可达状态零违例（`enumeration.json`）；模型 PASS 不等于生产运行时 PASS，全部 `ACC-*` 保持 `NOT_RUN`。
