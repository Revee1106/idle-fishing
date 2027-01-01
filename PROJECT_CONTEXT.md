# Idle Fishing 项目上下文

> 快照日期：2026-12-08  
> 项目仓库：`Revee1106/idle-fishing`  
> 本文用途：新对话统一启动入口与项目状态导航。  
> 注意：本文是项目管理汇总，不取代正式设计基线、任务书、独立审核报告或冻结授权。

## 1. 项目定位

Idle Fishing 是面向微信小游戏的轻量挂机钓鱼项目。

- 初期不建设远程业务服务端。
- “后端”指由 Node.js 与 Cocos 客户端共享的纯 TypeScript 业务规则、应用接口、配置校验及模拟能力。
- 前端采用 Cocos Creator，负责表现层、交互、平台适配和微信小游戏构建。
- 前后端由不同实现者负责；公共契约和正式设计由项目负责人统一管理。
- 前后端不得各自复制业务规则、接口类型或状态机。

## 2. 新对话启动顺序

新对话先核实远端 `main` 的 HEAD，从该 SHA 只读读取本文件 `PROJECT_CONTEXT.md`，这是唯一正式恢复入口。正式契约、任务书和报告仍从各自经核实的正式基线或任务分支读取。治理归档与审核基线见[正式冻结记录](reports/project-governance/PM-001/FROZEN_BASELINE.md)。已有业务工作区可保持在各自分支。

每个新对话开始项目工作前，按以下顺序恢复上下文：

1. 阅读本文件 `PROJECT_CONTEXT.md`，了解当前项目状态、权威来源和分支布局。
2. 阅读根目录 `AGENTS.md`，确认全局约束、文件所有权和 Git 规则。
3. 阅读 `DEVELOPMENT_STATUS.md` 与 `DEVELOPMENT_PLAN.md`，了解当前进度和下一道门禁。
4. 阅读 `DECISIONS.md` 与 `ISSUES.md`，恢复已批准决策和长期技术债务。
5. PM-002 协议生效后，先按[治理协议 §4.2](reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md)核对持久任务指针、完整枚举远端分支及定位专项任务书；未合并分支根导航只作本任务预览。
6. 根据当前任务，读取实际远端对应分支 HEAD 上的最新任务书、进度报告、问题矩阵、验收报告和冻结基线。
7. 开始任何执行前重新核实远端 HEAD；按已生效协议 §5 确认当次交接无未同步变更及授权仍有效，未知仅只读。PM-002 生效条件见协议 §4.5，候选不得当作全仓新授权。

如果任务涉及正式规则或契约，必须继续读取 `docs/` 中经批准的对应设计文档。若任务涉及冻结代码，必须读取对应 `FROZEN_BASELINE.md` 和冻结授权文件。

## 3. 权威来源与冲突处理

按以下顺序判断事实：

1. **项目负责人明确裁决与授权**：包括明确的任务授权、范围变更、审核裁决、冻结和合并授权。
2. **已批准的正式设计与冻结基线**：产品规则、公共契约、正式配置和已冻结代码，以对应批准文档及完整 SHA 为准。
3. **当前远端分支上的任务材料**：任务书、最新进度、实施报告、问题关闭矩阵、测试证据、独立审核报告。使用前先确认报告确实存在于当前远端 HEAD。
4. **根目录项目管理汇总**：`PROJECT_CONTEXT.md`、`DEVELOPMENT_STATUS.md`、`DEVELOPMENT_PLAN.md` 只负责导航和汇总，不得覆盖上位正式材料。
5. **聊天记录、模型记忆和口头摘要**：用于恢复沟通背景，不得代替远端代码、正式任务书或审核证据。

### 3.1 必须区分的状态

- `*_PREREQUISITES_READY`：工程前置条件满足，**不代表任务获得执行授权**。
- `*_READY_FOR_REVIEW`：候选已交付等待审核，**不代表审核通过**。
- `*_REWORK_REQUIRED`：必须按审核意见返工，不得当作通过。
- `*_FINAL_PASS`：对应任务在明确范围内通过，不代表整个游戏达到发行条件。
- `FROZEN` / `FREEZE_ARCHIVED`：必须有负责人裁决、正式冻结代码 SHA 和冻结归档材料；归档提交 SHA 不得冒充代码冻结 SHA。
- `CONDITIONAL_PASS`：只满足明确列出的条件，不得简写成无条件 PASS。

**没有正式任务书和负责人明确授权，不得因为“前置 READY”自动开始开发。**

## 4. 职责与文件所有权

根目录 `AGENTS.md` 是文件所有权和依赖边界的基础规则：

| 责任方 | 主要职责 |
|---|---|
| 项目负责人 | 产品规则、正式设计、公共契约、正式配置、全局任务授权、最终裁决与冻结 |
| 后端实现者 | `packages/game-core/`、`packages/game-application/`、`packages/game-config/`、`apps/simulator/`、`tests/backend/`、`reports/backend/` |
| 前端实现者 | `apps/game-client/`、`tests/frontend/`、`reports/frontend/` |
| 联调任务 | 仅在正式任务书中指定责任人后修改 `tests/integration/`、`tests/fixtures/`、`reports/integration/` |
| 独立审核者 | 与本轮实现者分离，按固定候选 SHA 和原始证据审核；实现者自审不能替代独立审核 |

根构建配置、锁文件、公共工具和跨模块文件必须在任务书中指定唯一修改责任方。禁止两个实现者同时修改同一共享文件。

## 5. 远端分支与当前基线快照

以下 SHA 于 2026-12-08 从 GitHub 远端读取。每次新对话必须重新核验。

| 分支 | 远端 HEAD | 当前含义 |
|---|---|---|
| `main` | 以实时核验及[正式冻结记录](reports/project-governance/PM-001/FROZEN_BASELINE.md)为准 | 正式主干和项目治理入口；尚未合并下列 BE-009、FE-002、BE-010、FE-003 分支成果 |
| `dev/be-009` | `f152de61fd5a4adeba14991e5dc3489d92eb0105` | BE-009 最终冻结归档分支 |
| `dev/fe-002` | `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6` | FE-002 最终冻结归档分支 |
| `dev/be-010` | `71fd39334a3b7da2ac527095d08a06cd82634ef2` | BE-010 R5-A2-F07 第三轮设计返工候选 |
| `dev/fe-003` | `6bed67c72c7339028f9b0573643baf9e36d41878` | FE-003-R3 候选及后续报告/证据更新 |
| `docs/pm-002` | 以实际远端及专项交付记录为准 | PM-002 规范任务分支；本任务导航不改变其他业务分支状态 |

### 5.0 持久任务指针（PM-002 协议生效后按 §4.2 维护）

既有 §5.1～5.4 和 §10 的明确任务分支/专项材料引用继续作为定位入口，无须重复登记。以下为 PM-002 自身指针；未来新增/迁移/退役只按负责人另行授权维护导航，不将指针表当作授权台账。

| 任务 ID | 规范分支 | 权威任务书路径 | 入口登记基线 | 历史/迁移去向 |
|---|---|---|---|---|
| PM-002 | `docs/pm-002` | `reports/project-governance/PM-002/TASK.md` | `2b63dd63f1bd49dd697a606ae94152b13a0871cd` | N/A |
| PM-003 | `docs/pm-003` | `reports/project-governance/PM-003/TASK.md` | `988861409b420204a633a13eddb06e688391c87f` | N/A |
| PM-004 | `docs/pm-004` | `reports/project-governance/PM-004/TASK.md` | `7236032696c584d869bd25a7c790d9f79c122329` | N/A |
| PM-PIRTEN-NEON | `docs/pm-pirten-neon` | `reports/project-governance/PM-PIRTEN-NEON/TASK.md` | `57b58bf5b6bdae24ce22abe508564a6cb60d1ebe` | N/A |
| IF-PLAYABLE-P0 | `integration/if-playable-p0` | `reports/integration/IF-PLAYABLE-P0/TASK.md` | `9cedd70c7c93832b86fcae9508ea0a23eabafce1` | N/A |
| UI-001 | `design/ui-001` | `reports/design/UI-001/TASK.md` | `7fdc135905ea4de778eff128a8a13e6373310335` | N/A |
| FE-UI-001 | `dev/fe-ui-001` | `reports/frontend/FE-UI-001/TASK.md` | `f6b538673a948f73f428a00ce2bd44df4eebfc49` | N/A |
| FE-UI-002 | `dev/fe-ui-002` | `reports/frontend/FE-UI-002/TASK.md` | `cf9442d29d29a91c31420d0e21efc2dac5a004d7` | N/A |
| IF-CONTENT-P1 | `design/if-content-p1` | `reports/design/IF-CONTENT-P1/TASK.md` | `935504ef83a7687e66f9661274a37986bbd2dd05` | N/A |
| IF-CONTENT-P1-CONFIG | `dev/if-content-p1` | `reports/content/IF-CONTENT-P1-CONFIG/TASK.md` | `271e01a499fe095507ed1255058e55b6572ec067` | N/A |
| IF-CONTENT-P1-SIM | `dev/if-content-p1-sim` | `reports/content/IF-CONTENT-P1-SIM/TASK.md` | `cd8dbc10a8c483c88494c3ddf5ae993e39a0d50c` | N/A |
| IF-TRADE-FILTER | `dev/if-trade-filter` | `reports/content/IF-TRADE-FILTER/TASK.md` | `109a5562f7a573f0e71404b20959b9579f3a614a` | N/A |
| IF-WX-PLAYABLE-V1 | `dev/if-wx-playable-v1` | `reports/frontend/IF-WX-PLAYABLE-V1/TASK.md` | `b15e537df7f4ef13afbad50a26658a475d349d4a` | N/A |

### 5.1 BE-009：已正式通过并冻结

- 最终裁决：`BE-009_FINAL_PASS`。
- 正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`。
- 当前远端 HEAD `f152de61...` 是冻结归档分支头，不是正式冻结代码 SHA。
- R6 独立审核由 Claude Opus 5.5 完成，负责人于 2026-12-06 裁决通过。
- R6-01、R6-02、R6-03 全部关闭；正式套件 246/246，历史业务与曲线 813/813。
- R6 代码/测试候选为 `32fcd63630f8dd2f83aa9e1ca1daa255c0b5c916`；冻结归档提交仅补充报告和证据，不替代正式冻结代码 SHA。
- 权威材料：
  - [最终验收报告](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FINAL_ACCEPTANCE_REPORT.md)
  - [冻结授权](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FREEZE_AUTHORIZATION.md)
  - [冻结基线](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FROZEN_BASELINE.md)
  - [BE-010 交接](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/BE-010_HANDOFF.md)

### 5.2 FE-002：已正式通过并冻结

- 最终裁决：`FE-002_FINAL_PASS`。
- 正式冻结代码 SHA：`66b702425a41a7cd64be2f7a09eac131fb845e39`。
- 当前远端 HEAD `3a3d2a5...` 包含最终归档材料，不应冒充正式冻结代码 SHA。
- 独立审核结论：`FE-002_R5_REVIEW_PASS`；独立审核者为 Claude Opus 5.5。
- FE-002-R5 解决等价重试句柄 H1..HN / 信封 E1..EN 的合法重放问题；Node 套件 117/117，Chrome E2E 14/14。
- FE-002 冻结时实际消费的后端运行时基线是 BE-008 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`；本轮未接入 BE-009。
- 权威材料：
  - [最终验收报告](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FINAL_ACCEPTANCE_REPORT.md)
  - [冻结授权](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FREEZE_AUTHORIZATION.md)
  - [冻结基线](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FROZEN_BASELINE.md)
  - [下一阶段交接](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/NEXT_PHASE_HANDOFF.md)

### 5.3 BE-010：R5-A2-F07 设计返工待审

- 当前远端 HEAD / 最新设计候选：`71fd39334a3b7da2ac527095d08a06cd82634ef2`。
- 上一轮 F07-R2 设计提交 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`；后续第三轮定点设计修订 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 是本次远端核对时的最新设计候选。后者修改 9 个 BE-010-R5 文档，包含 R5_B_DESIGN_BASELINE.md、BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md 等权威设计，不是单纯证据归档；两者均未冻结，独立审核须覆盖最新设计及相对前版的变更。
- 当前状态：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`。
- 本轮是设计文档定点返工；本次交付未修改生产源码、测试、公共契约或正式配置。
- F07-R2 后的第三轮定点修订已经提交并推送；尚未冻结，尚未进入 R5-B。
- R5-B 生产实现仍需独立审核、负责人冻结设计并下达正式任务书；不得自行开始。
- 固定 R4 基线：`1f45ee0294db8131a9160644ef4409f6498b8119`；R4 源码：`5d380120cdb4b39801c2265f0858feb801f1a508`。
- 唯一设计入口：[R5_B_DESIGN_BASELINE.md](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md)。
- 最新返工报告：[F07_REWORK_REPORT.md](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/F07_REWORK_REPORT.md)。

### 5.4 FE-003：R3 候选待独立审核

- 当前远端 HEAD：`6bed67c72c7339028f9b0573643baf9e36d41878`。
- R3 代码与测试候选 SHA：`c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`。
- 候选之后的远端提交只更新 `reports/frontend/FE-003-R3/` 下的报告、证据、构建记录与 SHA256 清单；未改变该候选的业务代码。
- R3-01（最终构建产物来源闭环）和 R3-02（开发入口 RecoveryOwner 语义）状态均为 `CLOSED (READY FOR REVIEW)`。
- 当前任务状态为 `FE-003_R3_READY_FOR_REVIEW`，不是 `FINAL_PASS`。
- R3 不代表 BE-009/BE-010 已全部接入，也不代表微信真机、真实广告或发行门禁通过。
- 权威材料：
  - [实施报告](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/IMPLEMENTATION_REPORT.md)
  - [问题关闭矩阵](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/ISSUE_CLOSURE_MATRIX.md)
  - [测试报告](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/TEST_REPORT.md)

## 6. 最近一次工程恢复裁决

2026-12-08 的跨电脑恢复报告记录：

| 维度 | 结果 |
|---|---|
| 工程同步状态 | `WORKSPACE_SYNC_READY` |
| 后端 A2 工程前置 | `BE010_R5_A2_PREREQUISITES_READY` |
| 前端 R3 工程前置 | `FE003_R3_PREREQUISITES_READY` |

该报告的历史时点仅确认工程前置 READY，当时两份任务书仍待恢复，不能视为执行授权。随后已找回 A2 与 R3 原始任务书及后续返工任务书，见 §12.3；以各自具体授权范围与后续裁决为准。本快照不构成 R5-B 或 FE-004 的开发授权。完整工程恢复报告原件尚未定位。

## 7. 已知过期的状态文档

以下文件在主干快照中明显滞后，不能单独用来判断当前任务状态：

- `reports/backend/DEVELOPMENT_STATUS.md`：仍停留在 2026-11-25 的 BE-000-R1。
- `reports/frontend/DEVELOPMENT_STATUS.md`：仍停留在 FE-000-R1。

这两个文件位于后端/前端报告所有权范围内。本次项目治理分支不越权修改它们；后续应由对应责任方在获授权的任务中更新。当前进度以本文件的远端分支快照和各任务最新正式报告为准。

根目录 `ISSUES.md` 仍保留原有 ISS-001～ISS-020 主账。BE/FE 各任务新增的问题、延期项和关闭结论，应继续以对应任务的专项问题报告和冻结归档为准，不得因为根主账未同步就忽略专项问题。

## 8. 当前不可越过的门禁

1. BE-010 R5-B 尚未获得正式任务书和执行授权。
2. FE-003 R3 尚未取得最终独立审核与负责人最终裁决；不得宣布 FINAL_PASS。
3. `PREREQUISITES_READY` 不等于 `AUTHORIZED`。
4. `READY_FOR_REVIEW` 不等于 `FINAL_PASS`。
5. BE-009_FINAL_PASS 和 FE-002_FINAL_PASS 仅代表各自任务范围通过，不代表整个游戏可发行。
6. 正式内容配置、真实微信广告、微信存储/锁、Android/iOS 真机、多机型性能、平台数据清除及其他延期事项，按 `ISSUES.md`、各冻结归档的 `DEFERRED_ITEMS.md` 和后续正式任务书管理。

## 9. 新任务标准流程

每个新任务必须具备以下闭环：

1. 核实远端分支、完整 HEAD SHA、工作区状态和固定依赖基线。
2. 读取上游冻结基线、当前问题报告和相关历史审核证据。
3. 编写独立任务书，明确执行者、唯一基线、允许修改文件、禁止修改范围、验收标准、测试证据和停止条件。
4. 等待项目负责人明确授权；前置条件满足不能替代授权。
5. 实现者按任务书执行，正常提交并推送，不得擅自 amend、rebase、force push。
6. 报告候选 SHA、实际远端 SHA、变更范围、测试结果、未解决问题和证据路径。
7. 独立审核者固定候选 SHA 审核；不得把实现者自审当作独立验收。
8. 项目负责人作出最终裁决。冻结、合并 main、创建 tag 必须分别取得明确授权。

## 10. 项目管理治理工作

PM-001 / PM-001-A 的治理成果已获项目负责人正式冻结。固定独立审核候选为 `84229b896555ebf87605a480958f6836df374bbc`，裁决及归档路径见[正式冻结记录](reports/project-governance/PM-001/FROZEN_BASELINE.md)。

- PM-001：统一项目上下文、刷新项目状态和任务看板、建立新对话启动规则。
PM-002 状态展示：FROZEN

- PM-002：对话生命周期、动态角色、授权变更、关键节点 GitHub 同步与交接协议。已获启动授权，首轮独审 REWORK_REQUIRED，负责人于 2026-12-09 确认实际审核模型 Gemini Neon High 并接受结论、授权 R1。规范任务分支 `docs/pm-002`，入口 [TASK.md](reports/project-governance/PM-002/TASK.md)，[R1 任务书](reports/project-governance/PM-002/R1_TASK.md)，[治理协议](reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md)。2026-12-09 获负责人批准冻结，Codex 执行升格；见[PM-002 正式冻结记录](reports/project-governance/PM-002/FROZEN_BASELINE.md)。生效依协议 §4.5。
- PM-003：新对话恢复验收。

PM-001 冻结授权仅覆盖当时治理归档和合并。4 项 P3 观察与 22 项历史证据缺口继续保留。PM-002 已取得单独启动授权；PM-003 及其他后续任务仍需独立授权。


## 11. 模型池与任务角色动态分配

### 11.1 当前主要模型池（2026-12-08 用户确认）

| 平台 | 当前主要模型 |
|---|---|
| ChatGPT | GPT-6.2 Sol、GPT-6.2 Astra |
| Gemini | Neon High、Hydrogen High |
| DeepSeek | 4.1 Flash 1017 |

模型角色**不是固定的**，会根据额度和当时可用情况动态分配。不得将某模型永久绑定为前端、后端、设计或审核模型。历史上使用过的 Codex 6.2 Sol High、Claude Opus 5.5 应保留在具体任务的历史分配记录中，不自动视为当前主要模型池成员。

### 11.2 每个任务单独分配角色

每项任务按当时额度、可用性、任务适配性和审核独立性，分别指定：
- 项目主控/设计与任务制定；
- 后端或前端实现；
- 实现预审；
- 独立审核；
- 工程同步、Git 操作和证据归档。

任务书必须记录实际模型名称、角色、分配时间、分配原因、可获得的额度快照、中途切换点、交接 SHA 和未完成工作。额度不可见时标记未知，不得猜测。

### 11.3 独立审核约束

独立审核模型按每项任务动态选择，但不得由该候选的实际实现者自审代替；PM-002 生效后，独审指定、更换及范围变更按其 §2 由负责人直接明确授权。实现者自测、实现预审、项目主控预审和独立审核必须分开标注。没有独立审核资源时保持待审，不降低门禁。

### 11.4 历史分工仅作为历史记录

2026-11-26 至 2026-12-07 的阶段性模型分工曾多次调整，详见 `DECISION_LEDGER.md` 和 `DECISION_EVIDENCE_INDEX.md`。这些安排用于追溯历史，不构成未来任务的永久分工表。

## 12. 历史决策台账

新对话恢复时，除 `DECISIONS.md` 外，还应定位并读取下列文档与当前任务有关的章节（完整审查按任务需要）：
- `DECISION_LEDGER.md`：当前有效决策及历史任务裁决索引。
- `DECISION_EVIDENCE_INDEX.md`：正式文档和历史对话来源。
- `MISSING_DECISIONS.md`：证据缺口，不要自行猜测。
- `CONFLICTING_DECISIONS.md`：已解决的版本关系与待补冲突。

这四份文件用于帮助恢复决策，不取代正式设计文档、任务书、冻结报告或用户最终裁决。

### 12.1 历史任务审核状态证据提醒

PM-001-A 历史裁决补证（以最新检索为准）：BE-003 的 DI-01 已有批准记录；截至本轮未找到整体 FINAL_PASS/FROZEN 的单独负责人批准原文，亦未找到明确拒绝整体冻结的原文；不得将证据缺口写成明确拒绝。 BE-004/005/006 历史助手报告 FINAL_PASS，下游工程采用相应固定 SHA；后续用户已提交下一任务候选（BE-004→005、BE-005→006、BE-006→007），证明工程推进事实；未恢复每项单独冻结批准措辞，不能据此伪造逐项授权。 BE-007：R2 60/60；2026-12-04 02:35Z 送审是中间状态，02:36:02Z 历史助手明确报告 FINAL_PASS、正式冻结、不安排 R3、进入 BE-008；BE-008 实施报告明确从该冻结提交创建。尚未恢复负责人单独冻结授权原文与完整独立审核日志；ISS-006 延期、ISS-007/008/009 OPEN、SAVE-T06 与平台门禁不因本裁决关闭。 BE-008：2026-12-04 07:32Z 静态审核建议通过尚未冻结；07:39Z 归档的《渠道.txt》明确最终审核通过、正式冻结、不安排 R3；历史对话摘要恢复用户以“可以”接受 BE-009/FE-002 并行，07:42:49Z 助手以此为共同冻结基线下达任务。BE-009 实施报告、FE-002 正式冻结档均交叉确认同一 SHA。137/137 为已报告测试结果，不是本轮复跑；不宣称真实广告、平台等门禁通过。 证据缺失是来源完整性问题，不是已证明历史未批准，更不构成重新打开既有任务或否定下游冻结基线的指令。 详见 DECISION_LEDGER.md、DECISION_EVIDENCE_INDEX.md 和 MISSING_DECISIONS.md。

### 12.2 早期产品决策恢复摘要

PM-001-A 已将 2026-11-24 至 11-25 的关键产品决定映射到 `DECISION_LEDGER.md` 与 `DECISION_EVIDENCE_INDEX.md`。已恢复的用户确认包括：挂机钓鱼方向及玩家选择地区/装备/鱼饵/属性/钓位；鱼获出售或私人水族馆（无私人鱼塘）；五项属性和自由加点；鱼种/个体稀有度、重量和体色的独立模型；现实2小时=游戏24小时、离线8—24小时；无限等级、装备不强化、失败经验可为0；仓库自动出售与主动开启的保留金币补货；特殊鱼竿来源；无内购、无强制广告、仅自愿激励视频且免费基础饵不广告门槛。

2026-11-25 用户确认的是完整顶层方向、八模型结构、技术路线、状态机与结算事务方案；**不代表**具体数值、公式系数、随机精度、Schema字段、工具链版本、真实平台/真机/广告门禁已冻结或通过。v0.2 文档00/09的已确认/暂定/待定/后续标记必须保留。具体历史证据及尚未恢复的逐字原文见 `DECISION_EVIDENCE_INDEX.md` 和 `MISSING_DECISIONS.md`。

此外，2026-11-28 用户明确批准 DESIGN-001 的 E01—E13 审核基线（E04=B、新玩家策略=A、鱼饵溢出=A）并于 16:04:22Z 授权设计冻结；未批准的正式数值/内容配置、实验映射白名单/Schema支持列表及相关性能/广告事项继续待定。2026-12-01 用户明确 S1-GATE-01 仅覆盖 BE-001 + FE-001，并批准文档21登记 BE001-DI-01～DI-07 与技术债务；文档15—20、v0.2目录和 contracts.ts 保持不变。详见决策台账与证据索引。
### 12.3 2026-12-08 两份正式任务书已从远端找回

用户要求原样恢复的两份任务书已定位到真实远端文件及原始归档提交：
- BE-010-R5-A2：`dev/be-010/reports/backend/BE-010-R5/TASK-A2.md`，原始提交 `41f15b365e2b57fdf3118660c5fb2a1193ccf868`。
- FE-003-R3：`dev/fe-003/reports/frontend/FE-003-R3/TASK.md`，原始提交 `b02cf486a28610a5b84b0dc4c2e57604e465a6e5`。
- 后续 BE-010 定点返工任务书 `TASK-A2-REVIEW-REWORK.md` 单独归档于提交 `e11c938a17d56edec780b91746f5864c8908373f`，不得与前两份混淆。

这两份任务书是远端原始文件，不是重生成稿。BE-010 R5-B 仍未获授权；FE-003-R3 的任务书仅授权 R3-01/R3-02 范围，当前状态与后续授权以远端分支和项目负责人裁决为准。详见 `DECISION_EVIDENCE_INDEX.md`。