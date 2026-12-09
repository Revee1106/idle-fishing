# Development Plan

> 计划快照：2026-12-08。根目录计划仅作项目导航；任务范围、验收标准和证据以正式任务书及专项报告为准。

## 1. 已完成阶段

| Task | Stage | Description | Status | 正式代码基线 |
|---|---|---|---|---|
| INIT-001 / BE-000 / FE-000 | S0 | 工程初始化与技术验证 | PASS | 历史冻结归档 |
| GATE-01 | S0 | 前后端构建、接口及真机联合验收 | CONDITIONAL_PASS | 12 PASS；T09 真实广告批准延后 BLOCKED，不代表通过 |
| DESIGN-001 | S1 | v0.3 正式接口契约冻结 | PASS | `b3b1e8d755b4149929449ff717f57409d24d3b72` |
| BE-001 | S1 | 正式类型契约与配置校验 | FINAL_PASS | `14d2f40fba53b5bd1607586a255c42c678a6355a` |
| FE-001 | S1 | 前端基础设施与 UI 框架 | FINAL_PASS | `85964bb6b192854fef3c02a2968bd4905c1f94c9` |
| S1-GATE-01 | S1 | BE-001 + FE-001 联合验收 | PASS / FROZEN | `d507968925dd19bea773b8e8bea9d574bec0336c` |
| BE-009 | S1+ | 存档一致性与恢复 | FINAL_PASS / FREEZE_ARCHIVED | 正式冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| FE-002 | S1+ | 前端重试、构建隔离与交互验收 | FINAL_PASS / FREEZE_ARCHIVED | 正式冻结代码 `66b702425a41a7cd64be2f7a09eac131fb845e39` |
| PM-001 / PM-001-A | 项目治理 | 项目上下文与历史决策恢复 | PASS / FROZEN | [正式冻结记录](reports/project-governance/PM-001/FROZEN_BASELINE.md)；历史证据缺口保留 |

## 2. 当前审核门禁

| Task | 当前状态 | 候选 / 基线 | 下一步 |
|---|---|---|---|
| BE-010 R5-A2-F07 | `BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW` | F07-R2 前版设计 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`；当前第三轮设计候选/远端 HEAD `71fd39334a3b7da2ac527095d08a06cd82634ef2`（9 个设计及报告文件变更，包含权威基线）；R4 基线 `1f45ee0294db8131a9160644ef4409f6498b8119` | 独立审核最新第三轮设计及前版差异；未冻结，R5-B 未授权 |
| FE-003-R3 | `FE-003_R3_READY_FOR_REVIEW` | 代码候选 `c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`；当前远端 HEAD `6bed67c72c7339028f9b0573643baf9e36d41878`（候选后 1 个报告/证据提交） | 独立审核；未 FINAL_PASS，FE-004 未授权 |

## 3. 当前治理工作及尚未授权的后续任务

| Task | Area | Status | 启动条件 |
|---|---|---|---|
| BE-010 R5-B | 广告时间模型生产实现 | NOT_STARTED / NOT_AUTHORIZED | F07 独立审核、负责人裁决、正式任务书及授权 |
| FE-004 | 前端后续集成 | NOT_STARTED / NOT_AUTHORIZED | FE-003 独立审核及最终裁决、正式任务书及授权 |
| PM-002 | 对话生命周期、角色授权、GitHub 同步与任务交接协议 | PM-002-R1_OFFLINE_REVIEW_PASS 已获负责人接受；三项 P3 保留；PM-002_FINAL_PASS；负责人已授权 Codex 冻结及快进合并 main，不创建 tag；FROZEN | [正式任务与启动登记](reports/project-governance/PM-002/TASK.md)；[候选交付](reports/project-governance/PM-002/DELIVERY.md)；[独审任务书](reports/project-governance/PM-002/INDEPENDENT_REVIEW_TASK.md)；[独审收件](reports/project-governance/PM-002/REVIEW_RECEIPT.md)；[R1 任务书](reports/project-governance/PM-002/R1_TASK.md)；[R1 交付](reports/project-governance/PM-002/R1_DELIVERY.md)；[R1 复审任务书](reports/project-governance/PM-002/R1_INDEPENDENT_REVIEW_TASK.md)；[R1 复审收件](reports/project-governance/PM-002/R1_REVIEW_RECEIPT.md)；[最终工程核验](reports/project-governance/PM-002/FINAL_VERIFICATION_TASK.md)；[FV 摘要收件](reports/project-governance/PM-002/FV_SUMMARY_RECEIPT.md)；[FV 补档任务](reports/project-governance/PM-002/FV_ARCHIVE_TASK.md)；[FV 原报告](reports/project-governance/PM-002/FINAL_VERIFICATION_REPORT.md)、[完整收件与归档证据](reports/project-governance/PM-002/FINAL_VERIFICATION_RECEIPT.md)；[主控远端复核](reports/project-governance/PM-002/FV_MAIN_CONTROL_VERIFICATION.md)；[正式冻结任务书](reports/project-governance/PM-002/FREEZE_TASK.md)；[PM-002 正式冻结记录](reports/project-governance/PM-002/FROZEN_BASELINE.md)；主干生效以实际远端 main 核验为准 |
| PM-003 | 新对话恢复验收 | PLANNED | PM-002 完成 |

## 4. 基线和授权规则

1. 远端 HEAD、代码候选 SHA、正式冻结代码 SHA、冻结归档提交 SHA 不得混用。
2. `READY_FOR_REVIEW` 不等于独立审核 PASS。
3. `PREREQUISITES_READY` 不等于执行授权。
4. `FINAL_PASS` 只覆盖对应任务范围，不代表整个游戏可发行。
5. 合并 main、创建冻结 tag、修改正式契约或配置，均需明确授权。

## 5. 专项资料

- [BE-009 最终验收](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FINAL_ACCEPTANCE_REPORT.md)
- [FE-002 最终验收](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FINAL_ACCEPTANCE_REPORT.md)
- [BE-010 F07 返工报告](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/F07_REWORK_REPORT.md)
- [BE-010 设计入口](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md)
- [FE-003 R3 实施报告](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/IMPLEMENTATION_REPORT.md)
- [FE-003 R3 问题矩阵](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/ISSUE_CLOSURE_MATRIX.md)
