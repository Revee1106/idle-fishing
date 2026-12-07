# BE-010-R5-A2 · 待办清单与公司电脑恢复说明

- **依据**：[TASK-A1-HOME.md](TASK-A1-HOME.md) §8 强制交付文档
- **当前阶段状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`
- **当前 R5-A 总体门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`（`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`）
- **固定候选基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（R4 源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 1. 尚缺失的原独立审核材料

家庭电脑经核验缺失以下原始目录及文件（对应 [TASK-A.md](TASK-A.md) §2）：

- 缺失原审核工作区：`E:\idle-fishing-review-be010-gemini-r4`
- 缺失原审核输出目录：`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`
- 具体缺失核心文件清单（共 12 类主体及子目录，参考同步索引 [REVIEW_EVIDENCE_AVAILABILITY.md](file:///E:/idle-fishing-home-sync-20261207/REVIEW_EVIDENCE_AVAILABILITY.md) 与 [TASK-A.md](TASK-A.md) §2）：
  1. `REVIEW_REPORT.md`
  2. `ISSUE_LIST.md`
  3. `ISSUE_CLOSURE_MATRIX.md`
  4. `TIME_EVIDENCE_CODE_REVIEW.md`
  5. `INDEPENDENT_PROBE_REPORT.md`
  6. `TEST_VERIFICATION.md`
  7. `P3_MIGRATION_DISPOSITION.md`
  8. `ACCEPTANCE_CHECKLIST.md`
  9. `EVIDENCE_MANIFEST.md`
  10. `SHA256SUMS.txt`
  11. `probes/` 及原始探针脚本 `probe-r4-independent.test.mjs`
  12. `evidence/` 及原始探针实际运行日志 `probe-r4-independent.test.log`

---

## 2. 尚未复跑的原始探针

- 原始独立探针脚本：`probe-r4-independent.test.mjs`（**当前尚未复跑，登记 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`**）
  - **QA-01**：`IND-A1`（`recoverSave` 提交推进 3s）、`IND-A2`（普通 `onShow` 最终报告提交推进 65s）、`IND-A3`（自定义端口 `HIDE` 失败后经过 65s 再 `SHOW`）、`IND-A4`（新开局首提交推进 65s）
  - **QA-02**：`IND-B1`（`direct` 与 `provider` 双入口：最终报告写盘窗口收到 `HIDE` → 后台 65s → `SHOW` → 新开广告 100ms 完成）
  - 以及该原脚本中可能包含的其他对照或边界检查用例（需在公司电脑读取原脚本后逐一核对）。

---

## 3. 已完成的设计分析（R5-A1）

以下 9 项设计分析与文档已在固定 R4 SHA `1f45ee0` 上完成（均处于 `PROVISIONAL` 阶段）：
1. [ROOT_CAUSE_ANALYSIS.md](ROOT_CAUSE_ANALYSIS.md)：完成 QA-01 与 QA-02 的全链路源码精确定位，以及 `R5-AUDIT-01..04` 衍生缺陷审计。
2. [TIME_MODEL_ANALYSIS.md](TIME_MODEL_ANALYSIS.md)：完成 §5 全部 20 项时间来源/使用方的 12 维表格梳理，以及 §6 全部 18 条锚点重建与时间路径审查（含 BE-009 vs BE-010 边界划分）。
3. [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md)：完成 §7 8 维正交生命周期状态模型、合法过渡态 `PENDING_HIDE_COMMIT` vs 非法孤立 `BACKGROUND` 区分，以及 14 个 `HIDE` 到达阶段的完整转换矩阵（含 8 项必答）。
4. [PROPOSED_TIME_MODEL.md](PROPOSED_TIME_MODEL.md)：完成 §8 方案 A / B / C 的 9 维比较，给出推荐方案 B（统一逻辑时间基座 `LogicalTimeCoordinator`）详细设计及 10 项禁止手段核查。
5. [INVARIANT_VERIFICATION_MATRIX.md](INVARIANT_VERIFICATION_MATRIX.md)：完成 §9 `INV-T01～INV-T10` 逐条设计证明及潜在失效模式核验（未发现规则冲突）。
6. [IMPLEMENTATION_ACCEPTANCE_PLAN.md](IMPLEMENTATION_ACCEPTANCE_PLAN.md)：完成 §10 R5-B 实施范围、7 个异步 IO 时间差边界（`0/1/3000/59999/60000/60001/65000ms`）、6 个广告阶段、7 类生命周期组合、14 项强制断言及 §11 已关闭/延期边界保护。
7. [DESIGN_ISSUE_REPORT.md](DESIGN_ISSUE_REPORT.md)：正式登记 `R5-BLK-01`、2 项 P1 及 4 项审计衍生缺陷。
8. [PROGRESS.md](PROGRESS.md)：记录 R5-A1 全阶段推进日志与双层交付状态。
9. [EVIDENCE_MANIFEST.md](EVIDENCE_MANIFEST.md) + [SHA256SUMS.txt](evidence/design-probes-a1/SHA256SUMS.txt)：完整哈希与证据类别清单。

---

## 4. 已完成的新增设计级红测（`NEW_DESIGN_PROBE`）

已在独立临时工作区（固定 R4 SHA `1f45ee0294db8131a9160644ef4409f6498b8119`）运行 [design-probes-a1.test.ts](evidence/design-probes-a1/design-probes-a1.test.ts)，全部保留真实退出码 `1` 与原始输出 [design-probes-a1.log](evidence/design-probes-a1/design-probes-a1.log)（`1 pass / 7 fail`）：
- `DP-CTRL-1`（PASS 对照）：0ms IO 延迟下新广告正常 `REWARDED`（`lagMs=0`）。
- `DP-A1`（RED）：`recoverSave` 最终报告提交 barrier 推进 `3000ms` → 新广告 `createdAt=1700000003000` 落后 `trueLogicalAtBegin=1700000006000` 达 `3000ms`，58s 后完成误判 `AD_EXPIRED`。
- `DP-A2`（RED）：普通 `onShow` 最终报告提交 barrier 推进 `65000ms` → `lagMs=65000`，新广告 100ms 完成误判 `AD_EXPIRED`。
- `DP-A3`（RED）：自定义 `SaveRepository` `HIDE` 失败后经过 `65000ms` 再 `SHOW` → `lagMs=65000`，新广告 100ms 完成误判 `AD_EXPIRED`。
- `DP-A4`（RED）：新开局首次提交 barrier 推进 `65000ms` → `lagMs=65000`，新广告 100ms 完成误判 `AD_EXPIRED`。
- `DP-B1-direct`（RED）：direct 入口最终报告写盘中 `HIDE` → 后台 65s 期间 `offline=null`、`reports=1`、`cursorMs=1700000002000` → `SHOW` 后新广告 `lagMs=65500`、100ms 完成误判 `AD_EXPIRED`。
- `DP-B1-provider`（RED）：provider 入口完全同等序列 → `offline=null`、`lagMs=65500`、新广告 100ms 完成误判 `AD_EXPIRED`。
- `DP-B2`（RED）：direct 入口 `MIGRATING` 尾部提交中 `HIDE` → `hideTask` 因 L1514 抢占设 `BACKGROUND` 而返回 `NO_CHANGE` → `offline=null`、`lagMs=65500`、新广告 100ms 完成误判 `AD_EXPIRED`。

---

## 5. 尚未获得充分证据支持的结论（`PROVISIONAL` 标记项）

1. 本阶段设计假设 Gemini 原始 `IND-A1～A4` 与 `IND-B1` 的触发路径及输入参数形态与本阶段 `DP-A1～A4` / `DP-B1` 一致（例如 `IND-A3` 自定义端口具体如何制造 `HIDE` 失败、`IND-A1` 具体是在恢复哪个 IO 节点推进 3s、原探针是否存在其他未见变体用例）。在读到原始 `probe-r4-independent.test.mjs` 前，**此映射仅能视为 `PROVISIONAL`**。
2. 方案 B 及 8 维生命周期模型是否覆盖原 Gemini `TIME_EVIDENCE_CODE_REVIEW.md` 与 `ISSUE_LIST.md` 中的**全部**技术审视意见与潜在边界条件，尚未经原件逐条比对确认。
3. 尚未拿到 Gemini 原始日志中全部精确时间戳、物理 `revision` 与断言集合，因此不能宣称原探针红测已完全闭合。

---

## 6. 原始证据恢复后必须执行的验证（R5-A2 恢复步骤）

到达公司电脑后，执行 `git pull` 拉取 `dev/be-010` 全部 R5-A1 成果，随后按以下顺序执行 R5-A2：
1. 只读打开 `E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI\` 全部 12 项原始材料与 `E:\idle-fishing-review-be010-gemini-r4\`，核验原始 `SHA256SUMS.txt` 与固定 R4 SHA `1f45ee0294db8131a9160644ef4409f6498b8119` 的一致性。
2. 将原 `probe-r4-independent.test.mjs` 复制到独立临时工作区（固定 R4 SHA `1f45ee0`），仅做必要的非断言路径适配并记录逐项差异，**完整复跑**并归档真实运行命令、退出码、原始日志至 `reports/backend/BE-010-R5/evidence/gemini-r4-original/`。
3. 将原始 `probe-r4-independent.test.mjs` 中的每个测试场景及实测数字逐条与本阶段 `ROOT_CAUSE_ANALYSIS.md`、`PROPOSED_TIME_MODEL.md`、`LIFECYCLE_TRANSITION_DESIGN.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md` 对照核验。
4. 核对 `TIME_EVIDENCE_CODE_REVIEW.md`、`INDEPENDENT_PROBE_REPORT.md`、`P3_MIGRATION_DISPOSITION.md` 中是否还包含超出本阶段已知摘要的额外审视点或边界断言。

---

## 7. 哪些设计结论可能需要根据原始证据重新调整

1. **`PROPOSED_TIME_MODEL.md` 中的 `DP-A3` / 自定义端口失败恢复细则**：若原 `IND-A3` 使用的是自定义端口**存储提交失败**（触发 `FROZEN` → `recoverSave`）而非 `CLOCK_ERROR` 失败，则需核实方案 B 对 `adoptLoaded`（`R5-AUDIT-03`）及自定义端口 `recoverSave` 的投影恢复逻辑是否完全覆盖该路径。
2. **`LIFECYCLE_TRANSITION_DESIGN.md` 中的 `concludeAdsOnRecovery` + `upgradeSaveConfiguration` 交互边界**：若原 `INDEPENDENT_PROBE_REPORT.md` 对恢复尾部活动广告或版本迁移有特定物理提交序号或异步回调时序要求，需按原报告原文修订 §4 转换矩阵的细节。
3. **`IMPLEMENTATION_ACCEPTANCE_PLAN.md` 中的回归与兼容用例清单**：需将原 `probe-r4-independent.test.mjs` 全部原始用例纳入 R5-B 必验绿测门禁（不得弱化任何原断言），并根据需要增补 `R5-AUDIT-01..04` 对应测试。
4. **`TIME_MODEL_ANALYSIS.md` 细节补充**：若 `TIME_EVIDENCE_CODE_REVIEW.md` 指出除这 20 项及 18 条路径外另有特定审查点，需补充完善并移除 `PROVISIONAL` 标记。

---

## 8. R5-A2 收口条件

仅当以下条件 **100% 全部满足** 时，方可移除 `PROVISIONAL` 标记并关闭 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`，将状态更新为 `BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（或如发现不可调和冲突则报 `BE-010_R5_A_DESIGN_BLOCKED`）：
1. Gemini R4 原始审核包全部文件已读毕并在 `EVIDENCE_MANIFEST.md` 登记可追溯原文与原 SHA-256；
2. 原 `probe-r4-independent.test.mjs` 已在固定 R4 SHA 独立临时工作区真实复跑完成，所有实际结果（含任何与原报告有差异之处）均已如实记录；
3. 全部 10 份设计交付文档已结合原始证据完成终校，消除所有未核验的 `PROVISIONAL` 假设；
4. 仍保持零生产源码改动、零契约/配置/BE-009 改动、零现有测试断言改动；
5. 提交并正常推送 R5-A2 最终收口报告至 `dev/be-010`，等待项目负责人设计审核与 R5-B 正式实施授权。
