# BE-010-R5-A2-F07-R4 · 未决事项与设计限制

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`；以下限制不隐藏、不标 PASS，交主控复核与负责人冻结裁决。

---

## 1. 协议限制（需负责人裁决）

1. **冷启动/跨重启诊断丢失**（R3-P2-01 保留）：`AHEAD_UNEXPLAINED`、`advanceLedger/basisLedger`、`PENDING` 均为内存态；不修改三槽协议无法跨重启保留。失败关闭仅在进程生命周期内成立；重启后冻结区间可能被 BE-009 `synthesize` 重新计入（`wall>cursor`）或被跳过（`wall<=cursor`），不追溯广告奖励、不重复报告。若要求跨重启失败关闭，必须正式修改存档协议（本轮禁止）。**同进程 MR3-P1-01/P2-01 已由 `RECOVERY_TAIL` 设计处理（不建 offline/不发收益；恢复尾 WORLD_ONLY 持久化）；RV5-P1-01 进一步按 A–H 分类保留 E/F 的冻结同进程合成（claim 接管 / 普通失败），C/D 仅 tail；跨重启仍按已接受限制，不宣称严格保证。**
2. **后台墙钟容差**（冻结语义锁定）：`mono` 不可比时（`sleep-mono`/`reset`），后台回调仅能由 `away` 墙钟证据映射，精度受 `clockToleranceMs` 约束（`r4-time-evidence` reset 用例锁定）。R5 设计不扩大该容差，但无法在保持冻结测试的前提下收紧为零；跨世代慢漂的**新世代 L** 路径已被请求直线消除（CE-08），剩余容差属 BE-010 冻结语义。是否在 R5-B 之后收紧，需设计方正式改规则。
3. **`AHEAD_UNEXPLAINED` 进程内不可自愈**：物理 `recoverSave` 成功不等于偏移已解释；解除需设计方数据修复/版本升级或进程重启（与 1 相关）。

## 2. 模型边界（MODEL_PARTIAL / 未覆盖）

4. **`await` 内竞态 / tail 写盘窗口**：REV-09 的"`dispatchTask` 在 `runAdvance` 的 `await` 期间收到 `onHide`"以"通知到达序 + 入口样本绑定 + 单一 FIFO 执行者"等价建模；RV6 CP1 起 `RECOVERY_TAIL` 的 `WORLD_ONLY` 尾是可暂存事务（`stagedTx`）：`UNCERTAIN_NOT_APPLIED` 不推进 `persistedThrough`、不发布 `RUNNING`，恢复后重试一次（`TX-TAIL-01`）；真实 Node 事件循环时序、三槽提交窗口仍须 R5-B 实测（`ACC-RECOVERY-TAIL-WINDOW-01..02`）。
5. **经济与三槽**：模型以 `advanceTo` 摘要离线结算；RV6 CP1 起两次广告提交以 `AD_COMPLETED/AD_REWARDED` 两个事务表达（`STAGED` 模式显式暴露 `COMPLETED-only` 中间态，`AUTO` 模式仍记录两条事务）；真实 `applyAdReward`、三槽故障注入、`SAVE_UNCERTAIN` 物理裁决不在模型内。
5a. **事务模式分解（§5.4 允许的可证明分域）**：主枚举在 `AUTO`（原子等价）模式运行以保持既有证据；关键事务的四结果与并发交错由 `STAGED` 定向场景覆盖（`FRZ-*`、`TX-AD-*`、`TX-TAIL-01`、`TX-MIG-01`）。该分解不声称 STAGED 覆盖全部笛卡尔组合；CP4 将补充联合交错与覆盖统计。
6. **枚举有界**：三组枚举均在节点预算处停止（formal 40 万 / custom 15 万 / lifecycle DFS 15 万，`nodeLimitHit=true`）；深度 7/6/8 达成，lifecycle DFS 实测 `maxSteps=22`（原文档“24”为误记，RV5-P2-01 已更正；CP4 将按扩展事件域重新报告）；均 `nodeLimitHit=true`，非完备证明；ledger 截断（32/16）使极早来源链不可解释（冻结方向安全）；报告/ledger 平铺断言在留存窗口不覆盖报告起点时跳过（截断披露）。
7. **restore 微步骤**：关键反例显式展开 8 子步骤；未对每条深度轨迹展开全部内部子步骤。
8. **跨业务日/GOLD（MR-P2-03 后的状态）**：模型已实现冻结口径的**最小设计级资格**（UTC+8 业务日、SPEED 发起日日限、GOLD `reportId` 一次性键与发起时资格、`quota.day` 高水位、NEWGEN 隔离），并覆盖同日/跨日/边界时刻/单次与重复奖励；**真实经济公式与其余配额组（BAIT/RESET/EXTENSION）仍未建模** → 该边界保持 `MODEL_PARTIAL`（设计级），生产运行时 `NOT_RUN`。模型报告金 `adRewardGold=100` 为占位值，不是正式数值。

## 3. 设计残留审计要求（R5-B 必查）

8. 实现中**不得**出现：`showDone` 语义、`start>b` 跨轴比较、`realCovered(a,start)` 建档条件、`start=max(C,wall)`、复用不可变 `claim.wall`、`conclude` 先于 `resume`、新世代 `L` 服务旧请求、**target 单调扩展/改写已确认 target**、**无条件同进程合成或一律 tail**（按 RV6 A–H 分类）、**陈旧 restore 清除 tail/发布 RUNNING**、**并行出队覆盖 restore**、**跳过 WORLD_ONLY 恢复尾**、**单次原子转换冒充两次广告提交**、**tail 未确认仍发布 RUNNING**、**会话/报告共用广告序列**、**NEWGEN 继承旧档报告/配额**。
9. 实现中**必须**：入口样本绑定 `createdAt/adCreatedMono`；精确 `C==w` 首建对齐同任务同样本；前台 EVIDENCE_LOST 有界 `AD_ABANDONED`；claim 与首条后续 SHOW 配对；迁移门控三分支；两档时钟门禁；**target 一次性锁定且 OFFLINE 不越过**；**RECOVERY_TAIL 只推进 WORLD_ONLY 并持久化，终止于合法 RUNNING**；**独立 `nextObjectSeq` 与报告 id 派生**；**NEWGEN 前置删除并全量隔离**；**GOLD 以 reportId 一次性键且不占日配额；SPEED 配额按发起日归属**；**覆盖按 OFFLINE+WORLD_ONLY 分段核验，截断即 EVIDENCE_BLOCKED**。
10. `INV-T10` 的实现保持依赖 `verify:be009` 246/246；`GATE-REG140` 依赖原 140 项零修改全绿。

## 4. 历史与运行时缺口（保持原状态）

11. 原 Gemini R4 `61/61`、复跑 `8/8`、A1 `4/4`、A2 `6/6` 仅为文件 SHA-256 完整性；历史测试 `11/5/6`、`1/7`、`0/3` 为原缺陷证据；本轮未重跑生产测试（无源码修改）。
12. 真实微信广告 SDK、微信时间采样、真机文件系统、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、可靠存储锁、`IF-012`：全部 `NOT_RUN`，不得由 Node 模型推导通过。
13. `OBS-01`（冗余 COMPLETED 写盘）、`OBS-02`（跨重启/编号）保留；编号问题已修复，协议风险见 §1。
14. 原 R3 独审报告行号个别偏差（如 `save-validation.ts:125`→实际 `:130`）以 `CONTRACT_TRACEABILITY` 为准；不修改原报告。
15. **`OBS-03`（迁移队列非对称，保留待裁决）**：直接 `MIGRATE` 事件在 `fifoBusy`（含排队 SHOW 任务）时拒绝；restore 管线尾部的 `MIGRATE` 子步骤按冻结 `migrateGate`（可见/hideQueue/claims/offline/活动广告）允许带排队 SHOW 任务完成迁移。模型未把该非对称断言为不变量，冻结迁移门控未改动；是否收紧须设计负责人裁决。
16. **`OBS-REW-01`（2026-12-11 更新）**：隐藏态 `FINAL` 保留会话与冻结 R4 `!foreground` 分支一致，不再作为新规则；R4 候选的 `LOCK` 单调扩展已**撤回**（与冻结 target 不可变冲突）。可见恢复时报告合并两段后台区间，但 OFFLINE 只到冻结 `target`，其后为 `WORLD_ONLY`（不产生收益；LIFE-T01/T03）。旧单调扩展行为仅作为 MUT-10 负控制。

## 5. 后续独立授权项

15. R5-B 实施授权、设计冻结、代码冻结、main 合并、tag、BE-011/FE-004：均未授权；本候选仅为送审材料。
16. 独立审核者由项目负责人直接任命；设计执行者（本会话）不得担任或代写独审。
