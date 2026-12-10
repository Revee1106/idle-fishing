# BE-010-R5-A2-F07-R4 · 缺陷闭环矩阵（REV-01..12）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`；全部 R5-B 运行时项 `NOT_RUN`
- **证据口径**：`R3` = 基线解释器在模型环境复现的缺陷结果；`R4` = 候选参考模型结果；二者均为**设计级**（非生产运行时）
- **证据路径**：最新一轮为 `F07-R4/evidence/rework-mr-p1p2/`（`scenario-traces.json` 逐事件轨迹、`negative-controls.json` mutation/探针/正向/合法对照、`dedup-proof.json`、`boundary-matrix.json`、`model-verification.log`）；`model/evidence/*` 为早期轮次引用，历史未改写

| ID | 级别 | 原缺陷（R3 审核） | 原/最小反例 | R3 复现结果（模型） | R4 修正规则 | R4 结果（模型） | 相邻合法对照 | INV/条款 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| REV-01 | P1 | `showTask` 以 `showDone=true` 接管 PENDING 自冻结 | CE-01（CLOCK_ERROR 后 SHOW 接管） | `AHEAD_UNEXPLAINED` 冻结、无报告 | 统一 `ensureOwnership`，无 showDone 快捷语义 | `OWNED`、报告 `[5000,11000]` | LC-01（直接成功 HIDE→SHOW） | T05/T06/T12；§7/§4.4 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-02 | P1 | `start>b` 跨轴 + `realCovered(a,start)` 死代码 | CE-02A / CE-02B（合法 AHEAD、短后台） | 两者均冻结 | 业务轴起点/报告覆盖分离；`C>a` 只要求来源 | 建报告 `[10500,11100]`、`[10500,10900]` | LC-02（δ=0 短后台） | T04/T06/T11；§4/§3.1 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-03 | P1 | `a==undefined → start=max(C,sampledWall)` 违反冻结校验 | CE-03（UNPROVEN HIDE） | `SAVE_CORRUPT` 冻结、无报告 | `start=C`；不推进；`HIDE_SAMPLE_UNPROVEN` | 报告 `[10000,75000]`、无冻结 | LC-01 | T06/T10；§7/§5.8(作废) | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-04 | P1 | 前台 EVIDENCE_LOST 仅标记 → 永久 `SHOWING` | CE-04（mono 重置 + 无回调） | `SHOWING` 保留、`EVIDENCE_LOST`，后续命令被 `AD_IN_PROGRESS` 阻断 | 有界终态 `AD_ABANDONED` | `FAILED/AD_ABANDONED`，命令恢复 | LC-04 | T07；§6.1/§6.4.5 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-05 | P1 | 不可变 `bornCursor` 早于自定义首建对齐 | CE-05（`C==w` 首条 GOLD） | `FAILED/AD_TIME_UNVERIFIED` | 精确 `C==w` 出生证明 + 同任务同一样本对齐 | `REWARDED`、`completedAt=17250` | LC-04 | T03/T07/T11；§4.6/§6.4 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-06 | P1 | 恢复门禁误用 `H-w≤tol` | CE-06（恢复 `w=H-101`） | 错误接受、正常出报告 | 两档门禁（在线容差 / 恢复零回拨） | `ERROR` + `clockFrozen` | LC-01（`w≥H`） | T09/T10；§2 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-07 | P2 | 重试复用不可变 `claim.wall` | CE-07（墙钟恢复后重试） | 永不建档、claim 未消费 | 每次重试重新采样 | 首次即建档、报告 `[1000,11000]` | LC-01 | T05/T06；§5.1 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-08 | P2 | `conclude` 先于 `resume`；新世代 `L` 服务旧请求；慢漂放宽窗口 | CE-08（后台 63.4s、墙钟慢漂 2500ms） | `REWARDED`、`completedAt=59000`（实际 63.4s） | `RESUME` 先行；前台用请求创建直线；不连续 → `AD_ABANDONED` | `FAILED/AD_EXPIRED`、无奖励 | LC-07（31s 合法广告成功） | T01/T04/T11；§6.4 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-09 | P2 | `m_b` 采样时机未锁（`await` 后重采/竞态） | CE-09（入口样本） | 入口样本一致（R3 该点亦正） | 入口样本绑定 `createdAt/createdAdMono`；出生于任务入口判定 | `createdAt===anchor.L`、`createdMono=100`、`createdAt<=cursor` | LC-04 | T11；§4.6 | `DESIGN_CLOSED / RUNTIME_NOT_RUN`；`await` 内竞态标 MODEL_PARTIAL |
| REV-10 | P2 | 单一 `latestShow` 错配 + restore 期 away 重建不可实现；中断续算不更新结算视界 | CE-10（长任务交错 + 中断）；IL-01/REW-01（第二后台区间覆盖） | 冻结（wall fallback 崩溃）；旧 LOCK 一次性锁定 → 第二段落入 `WORLD_ONLY`（MUT-10 复现） | claim 配对首条后续 SHOW；restore 子步骤 `!visible` 停 BACKGROUND；`away` 不重建；LOCK 视界单调延续 + 管线中途 SHOW 采样并入；ledger 覆盖断言 | 报告 `[7000,9100]`、claim1 `ZERO`、claim2 `OWNED`；IL-01 `OFFLINE[2200,6430]`；REW-01 `OFFLINE[2000,2700]+OFFLINE[2900,6200]` | LC-10B（完成 SHOW 后新 HIDE 二报告）；LC-01 | T05/T06/T10/T12；§5.3/§5.4 | `DESIGN_CLOSED / RUNTIME_NOT_RUN`（REW-01 候选语义待复核） |
| REV-11 | P2 | 迁移门控合并 else 分支绕过守卫 | CE-11（可见 + 活动广告迁移） | `MIGRATION_DEFERRED`（未按守卫失败） | 拆分支：后台/未消费 → DEFER；活动广告 → `MIGRATION_FAILED` | `FROZEN/MIGRATION_FAILED` | —（OBS-A 行为保持） | T14；§9 | `DESIGN_CLOSED / RUNTIME_NOT_RUN` |
| REV-12 | P2 | 消费者漏列/冷启动边界/自评失实/文档状态 | 静态串查清单 | — | 21 消费者矩阵、正式/自定义冷启动分列、INV 条件化自评、状态头统一、`### 3.5` 重号修复 | CONTRACT_TRACEABILITY / INVARIANT 矩阵 | — | 全部 INV | `DESIGN_CLOSED / DOC_RUNTIME_NOT_RUN` |

## OBS / 历史缺口（不关闭、不降级）

| 项 | 处置 |
|---|---|
| OBS-01（冗余 `COMPLETED→COMPLETED` 写盘） | 保留为非阻塞观察；R5-B 实施建议直接由 `COMPLETED` 进入 `applyAdReward`；本轮不修改冻结事务 |
| OBS-02（跨重启诊断/ledger 丢失、文档编号） | 协议限制显式保留（`OPEN_DECISIONS_AND_LIMITS.md`），交负责人冻结裁决；编号问题已修复 |
| OBS-03（迁移队列非对称） | 直接 `MIGRATE` 拒绝排队 SHOW（`fifoBusy`），restore 管线 `MIGRATE` 子步骤按冻结 `migrateGate` 允许；不擅改冻结门控，交设计负责人裁决 |
| OBS-REW-01（REW-01 候选语义） | 隐藏 FINAL 保留会话 + 合并报告 + LOCK 视界延续为候选修订，待主控/负责人复核；旧行为保留为 MUT-09/MUT-10 |
| 历史 R4 11/5/6、A1 1/7、A2 0/3 | 原缺陷证据身份保留；未重制原始日志 |
| 平台/真机/SDK/24h/ISS-005/IF-012 | `NOT_RUN` 保持 |

## 结论

12/12 原 ID 均有设计闭环证据与相邻合法对照；R3 解释器对 11 个可复现反例给出预期缺陷结果（CE-09 为正向一致性检查）；R4 参考模型全部通过并附独立不变量证据。**该闭环不构成 R5-B 运行时通过、独审 PASS 或设计冻结**。
