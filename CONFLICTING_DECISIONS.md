# Conflicting / Superseded Decisions — Idle Fishing

> 快照日期：2026-12-08  
> 本文件优先区分“真正冲突”与“时间先后、范围不同或状态不同”。发现旧材料不自动代表当前规则冲突。

## 1. 已明确解决的历史版本关系

| ID | 表面冲突 | 权威关系 / 当前处理 | 状态 |
|---|---|---|---|
| CF-001 | v0.2 草案中的智能出售规则与 v0.3 E04 口径不完全相同 | v0.3 DESIGN-001 的 E04 明确修订并取代 D07 中旧候选优先等旧表述；按 v0.3 E04 执行 | `SUPERSEDED` |
| CF-002 | v0.2 00—14 与 v0.3 接口 15—20 在细节上可能存在差异 | v0.2 保留历史身份；DESIGN-001 E01—E13 明确修订项以负责人批准口径为准，其余兼容约束继续有效；遇未明确冲突时必须报告，不得自行选边 | `RESOLVED_BY_DESIGN-001` |
| CF-003 | v0.3 文档 15—20 与文档21之间可能有重叠 | 文档21声明是 2026-12-01 负责人批准的补充，不修改 15—20 和 contracts.ts；文档21明确的补充适用，其余按 15—20 | `RESOLVED_BY_DOC-21` |
| CF-004 | BE-009 R1—R5 的 REWORK_REQUIRED 与最终 FINAL_PASS 不同 | R1—R5 是中间轮次；BE-009-R6 后的最终负责人裁决和冻结归档是最终状态 | `CHRONOLOGICAL` |
| CF-005 | FE-002 R1—R4 的 REWORK_REQUIRED 与最终 FINAL_PASS 不同 | R1—R4 是中间轮次；R5 独立审核通过及最终冻结归档是最终状态 | `CHRONOLOGICAL` |
| CF-006 | 工程恢复的 `PREREQUISITES_READY` 与“未授权”并存 | 两者含义不同：前者是工程条件满足，后者是没有正式任务书/负责人授权；不得互相替代 | `NOT_A_CONFLICT` |
| CF-007 | `READY_FOR_REVIEW` 与 `FINAL_PASS` 并存 | 前者表示候选待审核，后者表示指定范围最终通过；FE-003 当前仍是 READY_FOR_REVIEW | `NOT_A_CONFLICT` |
| CF-008 | BE-009/FE-002 远端分支 HEAD 与冻结代码 SHA 不同 | 归档分支可能在代码冻结后新增报告/证据提交；必须分别记录冻结代码 SHA 与归档 HEAD | `NOT_A_CONFLICT` |

## 2. 模型角色历史差异：不是永久职责冲突

| ID | 历史表述 | 正确解释 |
|---|---|---|
| CF-010 | 2026-11-26 Neon 前端、DeepSeek 初审、Astra 复审 | 当时接受的阶段性工作流，不是永久角色绑定 |
| CF-011 | 2026-12-03 BE-005 从 DeepSeek 切换至 Codex 6.2 Sol High | 当时的任务级执行人调整 |
| CF-012 | 2026-12-04 因 DeepSeek 额度耗尽，BE-008 切换至 Codex 6.2 Sol High | 额度驱动的任务级切换 |
| CF-013 | 2026-12-04 DeepSeek 整改 BE-009、Codex 审核 FE-002、Gemini 实现 FE-002 | 当时按任务安排的不同角色，不代表长期绑定 |
| CF-014 | 2026-12-07 ChatGPT 主控、DeepSeek 后端、Gemini Neon 前端、Claude Opus 5.5 独立验收 | 当时阶段性安排；2026-12-08 用户明确当前主要模型池及动态角色原则，后者优先 |
| CF-015 | 助手曾建议 Astra 永久负责总设计/最终复审，或 DeepSeek/Gemini 永久固定后端/前端 | 这些建议不构成用户决策；若被写入过任何摘要，应删除固定角色含义 |
| CF-016 | 旧助手摘要曾把 BE-008 写成 FINAL_PASS/FROZEN | 当前可核实的 dev/be-008 HEAD 为 `90fb179b...`，历史任务状态为 `BE-008_R2_READY_FOR_REVIEW`；R2 的 137/137 子项 PASS 不等于整体 FINAL_PASS。按 READY_FOR_REVIEW 管理，等待独立审核和负责人裁决 |
| CF-017 | 旧版决策台账将 BE-004/005/006 标为 `FINAL_PASS / FROZEN` | 现已恢复到的历史对话显示：用户先明确等待独立审核，随后历史助手报告 BE-004/005/006 review PASS；仓库未找到这三项独立审核原始报告或负责人冻结授权。BE-005/006 下游报告将前置 SHA 当冻结基线，只能证明工程依赖关系。修正为 `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED`，保留各自技术门禁 NOT_RUN |
| CF-018 | 旧版决策台账将 BE-007 标为 `FINAL_PASS / FROZEN` | 用户对 R2 候选 `678dfd...` 明确表示仍等待独立审核；远端只有实现者 SELF_REVIEW、R2 整改和验收矩阵，未发现独立审核材料。修正为 `BE-007_R2_READY_FOR_INDEPENDENT_REVIEW`，不认定冻结 |
| CF-019 | 旧版 DL-MOD-004 将 2026-11-28 的最终决策权描述为已核实用户原话 | 当前未恢复到该日期的用户原始全文；项目文件能证明独立审核完成后仍等待项目负责人正式裁决。修正证据等级和归因，不再把摘要写成逐字用户确认 |
| CF-023 | v0.2 于 2026-11-25 归档并标注顶层规则已确认，是否意味着所有公式、参数、Schema和技术门禁均已冻结 | 不是冲突。v0.2 文档00/09明确区分已确认、暂定、待定、后续；用户“可以”确认完整顶层方向及状态机/结算事务方案，不等于批准所有具体数值、公式系数、可执行Schema或技术验证结果。按文档自身状态标注执行 | `NOT_A_CONFLICT` |
| CF-024 | 旧助手曾将 BE-003 整体标为 `FINAL_PASS`，但用户最终批准记录只有 DI-01 | 用户于 2026-12-03 明确批准的仅为 `BE003-DI-01`，M01-M03 通过；完整 EMPTY/暂停/结算/FSM/存档/广告/目标端/24h捕鱼性能/G2/G3 仍 NOT_RUN/后续范围。旧助手的 `BE-003_FINAL_PASS` 声称不构成负责人批准。现统一修正为 `BE003_DI01_APPROVED_ONLY / NO_OVERALL_FINAL_PASS_APPROVAL` |

当前有效规则：主要模型池为 GPT-6.2 Sol、GPT-6.2 Astra、Gemini Neon High、Gemini Hydrogen High、DeepSeek 4.1 Flash 1017；角色按任务及额度动态分配。独立审核仍须与该候选实现者分离。

## 3. 项目状态文档与远端任务报告的差异

| ID | 差异 | 处理 |
|---|---|---|
| CF-020 | main 上的后端/前端 DEVELOPMENT_STATUS 仍停留在早期任务，而 dev 分支已有 BE-009/010、FE-002/003 进展 | 根目录治理汇总只做导航；各分支专项报告按对应远端 HEAD 核验。未获授权前不越权改写 reports/backend 或 reports/frontend 所有权文件 |
| CF-021 | 早期 BE-009/FE-002 返工摘要与当前冻结结果不同 | 以最新 FINAL_ACCEPTANCE_REPORT、FREEZE_AUTHORIZATION、FROZEN_BASELINE 和用户最终裁决为准 |
| CF-022 | 当前 BE-010 设计候选与 FE-003 R3 候选的状态不同 | BE-010 F07-R2 是设计返工候审；FE-003 R3 是代码候选待独立审核；二者均未取得后续实现授权 |

## 4. 尚未解决、需要补证的潜在冲突

- v0.2 00—14 中的每一项“已确认”规则，是否都已在后续 15—21 或任务材料中有清晰对应？需逐条核对，不因文档归档就假设所有细节无冲突。
- BE-003 整体 FINAL_PASS 已明确未获用户批准，只有 DI-01 获批；BE-004/005/006 的负责人冻结授权未恢复；BE-007 R2 独立审核未找到。历史助手 review PASS 和下游冻结基线引用不得取代负责人裁决。
- 早期对话中被否决或放弃的数值/功能方案，需要原始上下文才能标为 `REJECTED`；仅未出现在正式基线中不能自动判定用户明确否决。

本文件没有发现需要用户立即重选的产品规则。若后续发现真正冲突，先提供两边原始证据、时间和影响，再请求负责人裁决。
