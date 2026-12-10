# BE-010-R5-A2-F07-R4 · 未决事项与设计限制

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`；以下限制不隐藏、不标 PASS，交主控复核与负责人冻结裁决。

---

## 1. 协议限制（需负责人裁决）

1. **冷启动/跨重启诊断丢失**（R3-P2-01 保留）：`AHEAD_UNEXPLAINED`、`advanceLedger/basisLedger`、`PENDING` 均为内存态；不修改三槽协议无法跨重启保留。失败关闭仅在进程生命周期内成立；重启后冻结区间可能被 BE-009 `synthesize` 重新计入（`wall>cursor`）或被跳过（`wall<=cursor`），不追溯广告奖励、不重复报告。若要求跨重启失败关闭，必须正式修改存档协议（本轮禁止）。
2. **后台墙钟容差**（冻结语义锁定）：`mono` 不可比时（`sleep-mono`/`reset`），后台回调仅能由 `away` 墙钟证据映射，精度受 `clockToleranceMs` 约束（`r4-time-evidence` reset 用例锁定）。R5 设计不扩大该容差，但无法在保持冻结测试的前提下收紧为零；跨世代慢漂的**新世代 L** 路径已被请求直线消除（CE-08），剩余容差属 BE-010 冻结语义。是否在 R5-B 之后收紧，需设计方正式改规则。
3. **`AHEAD_UNEXPLAINED` 进程内不可自愈**：物理 `recoverSave` 成功不等于偏移已解释；解除需设计方数据修复/版本升级或进程重启（与 1 相关）。

## 2. 模型边界（MODEL_PARTIAL / 未覆盖）

4. **`await` 内竞态**：REV-09 的"`dispatchTask` 在 `runAdvance` 的 `await` 期间收到 `onHide`"以"通知到达序 + 入口样本绑定"等价建模；真实 Node 事件循环中的微任务顺序、`scheduleAdLaunch` 的 `setTimeout(0)` 时序须 R5-B 实测。
5. **经济与三槽**：模型以 `advanceTo` 摘要离线结算、以计数表达两次提交；真实 `applyAdReward`、三槽故障注入、`SAVE_UNCERTAIN` 物理裁决不在模型内。
6. **枚举有界**：两组枚举均在节点预算处停止（formal 150k / custom 60k，`nodeLimitHit=true`）；深度 6 达成但非完备证明；ledger 截断（32/16）使极早来源链不可解释（冻结方向安全）。
7. **restore 微步骤**：关键反例显式展开 8 子步骤；未对每条深度 6 轨迹展开全部内部子步骤。

## 3. 设计残留审计要求（R5-B 必查）

8. 实现中**不得**出现：`showDone` 语义、`start>b` 跨轴比较、`realCovered(a,start)` 建档条件、`start=max(C,wall)`、复用不可变 `claim.wall`、`conclude` 先于 `resume`、新世代 `L` 服务旧请求。
9. 实现中**必须**：入口样本绑定 `createdAt/adCreatedMono`；精确 `C==w` 首建对齐同任务同样本；前台 EVIDENCE_LOST 有界 `AD_ABANDONED`；claim 与首条后续 SHOW 配对；迁移门控三分支；两档时钟门禁。
10. `INV-T10` 的实现保持依赖 `verify:be009` 246/246；`GATE-REG140` 依赖原 140 项零修改全绿。

## 4. 历史与运行时缺口（保持原状态）

11. 原 Gemini R4 `61/61`、复跑 `8/8`、A1 `4/4`、A2 `6/6` 仅为文件 SHA-256 完整性；历史测试 `11/5/6`、`1/7`、`0/3` 为原缺陷证据；本轮未重跑生产测试（无源码修改）。
12. 真实微信广告 SDK、微信时间采样、真机文件系统、Android/iOS 真机、24h 性能、平台数据彻底清除、发行专项、`ISS-005`、可靠存储锁、`IF-012`：全部 `NOT_RUN`，不得由 Node 模型推导通过。
13. `OBS-01`（冗余 COMPLETED 写盘）、`OBS-02`（跨重启/编号）保留；编号问题已修复，协议风险见 §1。
14. 原 R3 独审报告行号个别偏差（如 `save-validation.ts:125`→实际 `:130`）以 `CONTRACT_TRACEABILITY` 为准；不修改原报告。

## 5. 后续独立授权项

15. R5-B 实施授权、设计冻结、代码冻结、main 合并、tag、BE-011/FE-004：均未授权；本候选仅为送审材料。
16. 独立审核者由项目负责人直接任命；设计执行者（本会话）不得担任或代写独审。
