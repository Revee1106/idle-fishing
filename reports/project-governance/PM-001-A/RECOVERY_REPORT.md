# PM-001-A 历史决策重建报告

- 状态：`PARTIAL_RECOVERY_COMPLETE / EVIDENCE_GAPS_REMAIN`
- 日期：2026-12-08
- 分支：`docs/project-context-governance`
- 范围：Idle Fishing 历史决策、模型池/角色分配、正式设计基线与任务状态索引。
- 不包含：业务源码整改、冻结规则变更、BE/FE 后续任务启动、main 合并。

## 1. 本轮结果

新增：
- `DECISION_LEDGER.md`：决策台账，区分当前有效、冻结、历史安排、延期和证据不足。
- `DECISION_EVIDENCE_INDEX.md`：正式仓库文档与历史对话证据索引。
- `MISSING_DECISIONS.md`：缺失证据清单，避免把未知内容当作决策。
- `CONFLICTING_DECISIONS.md`：已解决版本关系、模型角色历史差异和待补冲突。

更新：
- `PROJECT_CONTEXT.md`：加入当前主要模型池、动态角色分配原则和决策台账入口。
- `AGENTS.md`：要求新对话恢复决策台账并按任务动态分配模型角色。
- `DEVELOPMENT_STATUS.md` / `DEVELOPMENT_PLAN.md`：将 PM-001-A 标记为部分恢复完成，保留证据缺口。
- `reports/project-governance/PM-001/CHANGE_REPORT.md`：修正 PM-001 总体审核状态，等待 PM-001-A 完成后再进入独立审核。

## 2. 当前模型池与分工裁决

用户于 2026-12-08 明确：
- ChatGPT：GPT-6.2 Sol、GPT-6.2 Astra。
- Gemini：Neon High、Hydrogen High。
- DeepSeek：4.1 Flash 1017。
- 模型角色不是固定的，取决于额度。

因此：
- 模型池作为当前主要模型池记录；不把某模型永久绑定前端、后端、设计或审核角色。
- 每项任务单独记录主控、实现、预审、独立审核和工程操作模型。
- 独立审核必须与该候选的实现者分离；实现者自审不能冒充独立验收。
- 历史 Codex 6.2 Sol High、Claude Opus 5.5 分工保留为历史任务记录，不自动加入当前主要模型池。

## 3. 重要历史模型分配轨迹

历史对话检索摘要显示：
- 2026-11-26：Neon 前端开发、DeepSeek 初审、Astra 复审，是当时阶段性安排；用户明确不应升级为永久固定分工。
- 2026-12-03：BE-005 执行者从 DeepSeek 切换至 Codex 6.2 Sol High。
- 2026-12-04：DeepSeek 额度耗尽后，BE-008 执行权切换至 Codex 6.2 Sol High；同日 DeepSeek 承担 BE-009 整改、Codex 审核 FE-002、Gemini 承担 FE-002 前端实现。
- 2026-12-07：阶段性采用 ChatGPT 主控/设计/预审、DeepSeek 后端、Gemini Neon 前端、Claude Opus 5.5 独立验收。

这些历史轨迹证明角色曾按额度和任务调整；本报告不把它们固化为未来角色表。部分历史内容目前来自对话检索摘要而非逐字原文，已在证据索引标明。

## 4. 正式设计证据

本轮读取了 main @ `6115f52e95866e577ac1424a8be8d8ab74c34253` 上：
- `DECISIONS.md`
- `ISSUES.md`
- `docs/baseline-v0.2/00-14`
- `docs/interfaces/15-21`
- `reports/design/DESIGN-001/DELIVERY.md`

同时读取了 BE-009-FINAL、FE-002-FINAL、BE-010-R5、FE-003-R3 的相关分支材料。

正式规则以 v0.3 DESIGN-001 E01—E13 及负责人批准的文档21补充为准；v0.2 保留历史身份，不能忽略后续明确修订。BE-009/FE-002 中间返工轮次由最终冻结报告和负责人最终裁决收敛。

## 5. 本轮新增核对与纠错

进一步检索了 `dev/be-002` 至 `dev/be-008` 的真实远端分支和专项报告：
- BE-002 最终裁决为 `BE-002_CONDITIONAL_PASS`，不是无条件 PASS；完整目标运行时和业务门禁仍有 NOT_RUN。
- BE-003 的 `BE003-DI-01` 已 APPROVED，16/16 GREEN；但当前未找到足以证明 BE-003 整体 FINAL_PASS 的最终裁决，因此保持 NEEDS_EVIDENCE。
- BE-004 R1 关闭原 RELEASE 允许零活动度种群/超预算工作量的反例；结合用户历史裁决，记录为任务范围 FINAL_PASS/FROZEN。
- BE-005、BE-006、BE-007 的实施报告、验收矩阵和冻结分支 HEAD 已找到，任务职责边界已补入台账。
- **BE-008 纠错**：远端 `dev/be-008 @ 90fb179b...` 对应 `BE-008_R2_READY_FOR_REVIEW`；不得因为 137/137 子项通过而标成整体 FINAL_PASS。

## 6. 仍需补证

见 `MISSING_DECISIONS.md`，主要包括：
- 模型历史分配的逐字原文和完整任务切换记录。
- BE-004/005/006/007 的独立审核归档与冻结授权材料是否存在及其路径。
- BE-003 整体最终裁决（若曾作出）。
- 2026-12-08 工程恢复报告原文件。
- v0.2 每条用户确认规则与最初对话的逐条映射。
- 当前模型额度不做静态记录，需按任务开工时更新。

## 6. 重要边界

- 本轮未改写 `DECISIONS.md`、`ISSUES.md` 或正式设计文档。
- 未修改任何 BE/FE 业务代码、测试、契约或配置。
- 未修改 main、冻结分支或 BE/FE 业务分支。
- 未启动 BE-010 R5-B、FE-004、WX-SPIKE、IF-012。
- 未合并 main、未创建 tag。
- 本报告不是 PM-001 独立审核，也不是 PM-001 合并授权。

## 7. 当前裁决

`PM-001-A` 首轮历史决策重建已完成，可供独立审核者审查；但因部分历史对话逐字原文和若干专项报告尚未完整恢复，状态保持 `PARTIAL_RECOVERY_COMPLETE / EVIDENCE_GAPS_REMAIN`。

下一步先补关键证据，再执行 PM-001 独立审核。不得要求用户凭记忆重建全部历史决策。
