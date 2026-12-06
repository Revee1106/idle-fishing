# BE-010-PRE · 正式广告事务实施前设计

- 任务编号：BE-010-PRE
- 执行者：DeepSeek
- 状态：`DESIGN_AUTHORIZED`（仅设计，不实现）
- 最终状态：见 `DESIGN_SUMMARY.md`（历史 PRE → `BE-010_PRE_DESIGN_DECISION_REQUIRED`；R1 → `BE-010_PRE_R1_DESIGN_READY_FOR_REVIEW` 已被取代；**最终见 `../BE-010-PRE-R2/DESIGN_SUMMARY.md`：`BE-010_PRE_R2_CONTRACT_BLOCKED`**）
- 日期：2026-12-06
- 分支：`dev/be-010`（从 BE-009 冻结归档提交 `f152de61fd5a4adeba14991e5dc3489d92eb0105` 建立）

## 1. 授权范围

本项目仅授权：

- 正式广告事务的实施前设计；
- 源码依赖分析；
- 状态转换规范；
- 验收矩阵编制；
- 设计报告提交与 `dev/be-010` 分支推送。

明确不授权：

- 生产代码实现；
- 公共契约、持久化格式、正式配置、历史测试、前端修改；
- 直接进入 BE-010 编码；
- 合并 `main`、修改 `dev/be-009`、创建冻结 tag。

## 2. 固定基线

| 项目 | 值 |
|---|---|
| 后端工作区 | `E:\idle-fishing-backend` |
| BE-009 正式冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| BE-009 冻结归档提交 | `f152de61fd5a4adeba14991e5dc3489d92eb0105` |
| BE-008 冻结基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| `main` 已知基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| 新分支 | `dev/be-010`（基于冻结归档提交） |

## 3. 必读材料（本设计依据）

- `reports/backend/BE-009-FINAL/BE-010_HANDOFF.md`
- `reports/backend/BE-009-FINAL/FROZEN_BASELINE.md`
- `reports/backend/BE-009-FINAL/DEFERRED_ITEMS.md`
- `docs/interfaces/15-接口总则与开发交接.md`
- `docs/interfaces/16-核心计算与配置接口.md`
- `docs/interfaces/17-应用指令与查询接口.md`
- `docs/interfaces/18-状态机与结算事务接口.md`
- `docs/interfaces/19-平台适配存档广告与版本接口.md`（**§8 广告接口事务、§9 版本切换**为重点）
- `docs/interfaces/20-验收用例与开发任务拆分.md`（AD-T01～AD-T08、TX-T19、CFG-T08、SAVE-T08 等）
- `docs/interfaces/21/22/23`（S1 技术债、BE-009-D01/D02/D03、FR-001～006）
- BE-008 正式冻结报告（`PERSISTENCE_HANDOFF.md`、`ISSUE_REPORT.md`、`FRONTEND_HANDOFF.md`、`ACCEPTANCE_MATRIX.md`）
- 冻结代码：`packages/contracts/src/index.ts`、`packages/game-application/src/*`、`packages/game-core/src/**`

## 4. 交付物

本目录 13 份文档：

| 文档 | 内容 |
|---|---|
| `TASK.md` | 任务与授权记录 |
| `BASELINE_AND_DEPENDENCY_REPORT.md` | 基线、源码依赖、现状与缺口 |
| `AD_TRANSACTION_SPEC.md` | AD-D01～AD-D06 完整事务与时序 |
| `AD_STATE_TRANSITION_MATRIX.md` | 请求/权益/配额状态转换 |
| `AD_COMMAND_ADMISSION_MATRIX.md` | 全部 Command 在活动广告期间的准入 |
| `AD_REWARD_AND_RESERVATION_SPEC.md` | 五类权益发奖与 BAIT 预留 |
| `AD_RECOVERY_MATRIX.md` | 故障恢复、生命周期、版本 |
| `AD_PERSISTENCE_INVARIANTS.md` | 单状态与相邻事务不变量 |
| `CONTRACT_AND_VERSION_IMPACT.md` | 端口/契约/版本影响评估 |
| `ACCEPTANCE_MATRIX.md` | 9 类验收矩阵 |
| `DESIGN_DECISIONS_REQUIRED.md` | 待负责人裁决清单 |
| `IMPLEMENTATION_PLAN.md` | 后续实现计划（不执行） |
| `DESIGN_SUMMARY.md` | 设计摘要与最终判定 |

## 5. 边界声明

- 本设计不修改 `packages/`、`docs/`、`config/`、`tests/`、`apps/` 任何文件。
- 设计中的"建议"不等于"已批准决议"；所有未在 15～23 号文档中明确批准的规则，均登记于 `DESIGN_DECISIONS_REQUIRED.md`。
- 不新增广告类型、不调整广告收益数值、不引入强制广告、不做服务端。
