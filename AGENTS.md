# AGENTS.md - Idle Fishing

## 新对话上下文恢复（强制）
- 新对话先核实远端 `main` 的 HEAD，从该 SHA 只读读取根目录 [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md)，这是唯一正式恢复入口。正式契约、任务书和报告仍从各自经核实的正式基线或任务分支读取。治理归档与审核基线见[正式冻结记录](reports/project-governance/PM-001/FROZEN_BASELINE.md)。已有业务工作区可保持在各自分支。
- 每个新对话开始项目工作前，先阅读主干根目录 `PROJECT_CONTEXT.md`，再阅读 `DEVELOPMENT_STATUS.md`、`DEVELOPMENT_PLAN.md`、`DECISIONS.md`、`ISSUES.md`。
- 从 `DECISION_LEDGER.md` 定位本任务相关决策，再按需读取 `DECISION_EVIDENCE_INDEX.md`、`MISSING_DECISIONS.md` 和 `CONFLICTING_DECISIONS.md` 对应章节，区分有效决策、证据缺口和历史冲突；涉及新授权、冻结或冲突时核对相关完整条款。不得为节省上下文跳过相关正式规则、契约及门禁。
- 每个任务按当时额度动态分配模型角色，不得把历史分工固化为永久职责；记录任务级模型分配和中途切换。
- 根据任务读取对应分支的最新任务书、专项报告和冻结基线；读取前必须核实 GitHub 远端分支 HEAD。
- 本文件与 `PROJECT_CONTEXT.md` 只负责规则和导航，不取代正式设计、任务书、独立审核材料和冻结授权。
- `PREREQUISITES_READY` 不等于 `AUTHORIZED`；没有正式任务书和项目负责人明确授权，不得开始实现。
- `READY_FOR_REVIEW` 不等于 `FINAL_PASS`；实现者自审不能替代独立审核。
- 历史助手在对话中报告的审核 PASS，不自动等于项目负责人已批准冻结；下游任务引用某 SHA 为冻结基线，也不自动证明负责人授权。必须区分独立审核原始材料、负责人最终裁决和冻结授权。
- 仅有 `SELF_REVIEW.md`、验收矩阵子项 PASS 或实现者自测时，不得登记为独立审核 PASS。
- 正式冻结代码 SHA、远端分支 HEAD、冻结归档提交 SHA 必须分别记录。

## 关键节点归档与交接（PM-002）

PM-002 状态展示：CANDIDATE

- [PM-002 治理协议](reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md)定义生效条件及冻结升格；仅在正式冻结授权及实际 main 合并核验后作为全仓通用规则，未生效候选不得扩大授权。
- 从 main 恢复后先按协议 §4.2 发现任务并核对持久指针、实际远端任务分支和专项记录；未合并根导航副本不得覆盖其他任务。
- 所有跨会话/跨模型接手按 §5 核对负责人当次确认及授权边界；无确认只读。关键角色、授权、决策、候选、审核、冻结及状态事件先归档、远端复核后才进入依赖阶段；撤销/缩权立即停止，未同步标记 GITHUB_SYNC_PENDING。预授权离线只读例外仅按 §4.4，报告与声明同步后方可推进依赖裁决。
- 独审任命、更换及范围变更必须由负责人直接明确授权；日常记录仅限已授权路径/分支；制度变更、冻结、main 合并、tag 分别按正式门禁。

## 项目定位
单 Git 仓库、多模块、前后端分离开发。前端和后端由两个独立 AI 负责。
本项目初期不建设实际服务端；“后端”指客户端及 Node.js 共用的 TypeScript 业务规则引擎。

## 全局约束
- 必须遵守 docs 中经批准的设计基线。
- 不得擅自修改产品规则、计算公式、接口契约或正式数值。
- 不得擅自改变目录结构、模块职责及依赖方向。
- 不得重复实现公共类型或核心业务算法。
- 不得引入未经批准的框架、插件、服务或付费依赖。
- 不得修改其他 AI 负责的文件。
- 未经授权不得提交、推送或合并主分支。

## 代码所有权
设计方维护：docs/、packages/contracts/ 正式契约、config/rules/ 正式数值、config/content/ 正式内容及全局设计规范。
后端 AI 维护：packages/game-core/、packages/game-application/、packages/game-config/、apps/simulator/、tests/backend/、reports/backend/。
前端 AI 维护：apps/game-client/、tests/frontend/、reports/frontend/。
联调共享：tests/integration/、tests/fixtures/、reports/integration/。
根构建配置、锁文件和公共工具必须在任务开始前指定唯一修改责任方。禁止两个 AI 同时修改同一共享文件。

## 模块依赖
- contracts 不依赖其他业务模块。
- game-core 仅依赖 contracts。
- game-config 仅依赖 contracts。
- game-application 可依赖 contracts、game-core、game-config。
- game-client 通过公共契约和应用接口访问业务能力。
- simulator 使用正式业务接口执行模拟。
- 禁止循环依赖。
- 后端纯业务模块不得依赖 Cocos 或微信 SDK。

## 公共契约
docs/interfaces 中经批准的契约是设计依据；packages/contracts 是工程公共契约位置。
两者必须保持一致。禁止前后端分别复制定义业务类型。
契约变更必须先提交问题，由设计方批准后同步修改文档、类型、实现及测试。

## 开发流程
每项任务必须阅读文档、确认范围和文件所有权、按文档实现、执行测试并输出实现报告/测试报告/问题报告。
非阻塞问题记录后继续；阻塞问题暂停受影响部分并标记 BLOCKED。
不得猜测需求、硬编码绕过或降低验收标准。
完成当前任务后停止，等待独立审查。

## 文件及 Git
不得覆盖用户已有文件或未提交修改；不得执行未经授权的破坏性 Git 操作或强制推送。
构建产物和缓存不得混入源码。不得提交凭证、API Key 或其他敏感信息。
下级 AGENTS.md 可以细化本规范，但不得与本文件冲突。
