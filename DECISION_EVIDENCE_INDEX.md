# Decision Evidence Index — Idle Fishing

> 快照日期：2026-12-08  
> 本索引区分正式仓库证据与历史对话线索。历史对话检索摘要不等于逐字原文；需要引用用户原话时，应回到对应原始对话核对。

## 1. 证据等级

| 类型 | 含义 | 能证明什么 |
|---|---|---|
| A-APPROVED-BASELINE | 正式批准/归档的设计基线，且文档内部保留已确认/暂定/待定/后续状态 | 只能证明文档明确标记的设计范围和状态；不能把暂定数值或待定项升级为冻结 |
| A-FROZEN | 明确冻结的正式契约、冻结授权或最终冻结基线 | 对应范围的当前正式冻结规则 |
| B-OWNER | 可直接核对的用户明确确认/裁决原文 | 用户意图、授权或决策 |
| B-OWNER-SUMMARY | 历史对话检索到用户消息的日期与摘要，但未恢复逐字全文 | 可作为历史线索；正式引用须标明摘要，不伪装成原话 |
| C-REPORT | 实施、测试、审核、同步报告 | 报告范围内实际交付、测试和分支状态，不自动证明用户批准产品规则 |
| D-CHAT-REVIEW | 历史助手在对话中给出的审核结论/摘要 | 可追溯当时曾报告的审核结论；没有原始审核材料时不能替代正式审核档案，也不能证明负责人批准 |
| E-SUGGESTION | 助手建议或模型建议 | 仅供讨论，不能当成用户决定 |
| F-UNVERIFIED | 尚未取得足够原始证据 | 暂不入正式决策，需补证 |

## 2. 正式仓库文档

### 产品与技术基线 v0.2（归档 2026-11-25）

| 文档 | 内容 | 证据 |
|---|---|---|
| [00 阅读指南与基线索引](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/00-阅读指南与基线索引.md) | 已确认/暂定/待定/后续状态定义；关键修订与阅读优先级 | A-APPROVED-BASELINE |
| [01 产品定位与核心规则](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/01-产品定位与核心规则.md) | 产品定位、核心循环、硬边界与首版不做内容 | A-APPROVED-BASELINE |
| [02 角色装备与地区生态](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/02-角色装备与地区生态.md) | 属性、鱼竿/鱼线/鱼饵、地区位置、生态和世界时间 | A-APPROVED-BASELINE（配置、名称、数值仍暂定） |
| [03 挂机与结算规则](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/03-挂机与结算规则.md) | 在线/离线、自动补货、仓库、配置变更 | A-APPROVED-BASELINE |
| [04 收藏记录与随机事件](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/04-收藏记录与随机事件.md) | 图鉴、纪录、成就、水族馆和事件 | A-APPROVED-BASELINE |
| [05 核心计算模型](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/05-核心计算模型.md) | 八个核心模型结构与依赖 | A-APPROVED-BASELINE（系数、概率、时间边界、配置值待模拟） |
| [06 经济成长与商业化](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/06-经济成长与商业化.md) | 金币、经验、重置、补货、广告权益 | A-APPROVED-BASELINE（广告时长/次数、费用和收益系数保留暂定状态） |
| [07 首版范围与内容规划](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/07-首版范围与内容规划.md) | P0/P1/P2 和首版内容预算 | A-APPROVED-BASELINE（预算认可不等于具体鱼种/装备名单和阈值冻结） |
| [08 数值模拟与验收](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/08-数值模拟与验收.md) | 模拟策略、指标和验收 | A-APPROVED-BASELINE（验收目标不等于已通过） |
| [09 待决事项与开发交接](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/09-待决事项与开发交接.md) | 当时待决事项 | A-HISTORICAL；必须结合后续 15—21 和任务报告 |
| [10 数据配置结构与模型契约](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/10-数据配置结构与模型契约.md) | 数据配置与模型契约 | A-HISTORICAL；由 v0.3 对应接口文档修订/补充 |
| [11 技术架构与零成本存储](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/11-技术架构与零成本存储.md) | 共享核心、平台适配和存储架构 | A-HISTORICAL；结合后续冻结 |
| [12 运行状态机与结算事务](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/12-运行状态机与结算事务.md) | 状态机、同刻事件和原子结算 | A-HISTORICAL；结合 v0.3 15—20 |
| [13 AI 开发规范与验收门禁](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/13-AI开发规范与验收门禁.md) | Code First、AI交付与测试门禁 | A-HISTORICAL；结合当前 AGENTS 与任务书 |
| [14 开发路线与技术验证任务](https://github.com/Revee1106/idle-fishing/blob/main/docs/baseline-v0.2/14-开发路线与技术验证任务.md) | S0—S6 路线及 SPIKE-001 | A-HISTORICAL；状态以实际 GATE-01 和后续任务为准 |

### 2026-11-24 至 2026-11-25 用户明确产品决定（历史对话摘要 + v0.2 正式基线）

> 本节中的用户消息由历史对话检索恢复为带时间戳的摘要，不是逐字引文；对应 v0.2 正式文档用于确认归档规则。不得将助手提案、暂定参数或文档中的示例值误写成用户原话。

| 日期/时间 | 用户明确确认或提出的内容 | 尚未因此冻结的内容 | 证据 |
|---|---|---|---|
| 11-24 05:37 | 初始方向为微信挂机钓鱼；玩家选择地区、鱼竿、鱼饵、鱼线和属性；地区有不同鱼种/重量，并支持成就 | 具体鱼种名单、数量、权重、售价 | B-OWNER-SUMMARY + v0.2 01/02/07 |
| 11-24 05:44 | 初期鱼获只用于出售或私人水族馆；不规划私人鱼塘；奖杯陈列室留到后期比赛 | 鱼缸规格、空间、价格及具体 UI | B-OWNER-SUMMARY + v0.2 01/04/07 |
| 11-24 05:50—05:55 | 用户认可五项属性职责划分和自由加点；主动选择地区、水平距离和水层，受地区、鱼竿、鱼线支持约束 | 五项属性的具体曲线、K值、数值上限、初始点数；具体装备参数 | B-OWNER-SUMMARY + v0.2 02/05 |
| 11-24 06:00 | 用户认可鱼种稀有度与个体稀有度独立、重量连续生成、特殊体色独立记录 | 稀有权重、重量分布、体色概率和40组配置 | B-OWNER-SUMMARY + v0.2 02/05 |
| 11-24 06:03 | 现实2小时=游戏24小时；接受自动钓鱼/离线挂机方向；初始离线8小时、最高24小时，可由等级/激励广告提升 | 等级节点、广告单次扩展量、离线补算性能 | B-OWNER-SUMMARY + v0.2 03/06/11/12 |
| 11-24 06:08 | 无限等级、后期经验需求显著增加；首版装备购买替换、后期可改装但不强化；失败经验有上限、无正数下限、允许为0 | XP系数、上限、等级曲线、装备价格和改装细节 | B-OWNER-SUMMARY + v0.2 01/02/05/06 |
| 11-24 06:15 | 仓库满时按玩家配置自动出售，可按个体等级/重量/鱼种稀有度等条件；自动购买鱼饵采用主动开启+最低金币保留量；离线额度8—24小时 | 初始仓库容量、上限、补货阈值/批次、自动出售完整组合与优先级细节 | B-OWNER-SUMMARY + v0.2 03/06/09/12 |
| 11-24 06:19 | 成就可奖励特殊鱼竿；常规鱼竿仅增加力量、技巧、敏捷、感知，排除幸运；特殊渠道鱼竿可以额外增加幸运 | 每根鱼竿的具体加点和物理数值；特殊竿不保证全面优于常规竿 | B-OWNER-SUMMARY + v0.2 02/04/07 |
| 11-24 06:43 | 明确不开放内购；不开放强制广告；仅玩家主动选择激励视频；免费基础鱼饵不通过广告获取；效率广告每次现实30分钟、每日最多6次（次数可再议）；其他鱼饵可少量广告获取，越稀有数量越少，高级鱼饵最多一次广告激励 | 广告倍率、确切次数/跨日口径、各鱼饵广告数量、SDK资格与平台回调 | B-OWNER-SUMMARY + v0.2 00/06/09 |
| 11-25 01:12 | 用户“可以”确认完整顶层产品方向、首版P0/P1/P2范围/规划预算，以及状态机/结算事务方案 | 不代表每个具体数值、公式、Schema字段、工具链版本或技术门禁都获批准/通过；v0.2 07中的数量为规划预算，不是逐项内容冻结 | B-OWNER-SUMMARY + v0.2 00/07/09/11—14 |

**自动化边界的证据说明：** v0.2 文档01明确完整钓鱼行为由系统自动执行，不做手动抛竿、控制拉力或收线；历史 11-24 用户消息明确的是“挂机钓鱼/自动钓鱼”方向，没有恢复到用户逐项否决手动小游戏的原句。该边界应引用 11-25 顶层确认和正式 v0.2 基线，不应伪称为 11-24 的逐字用户原话。

### v0.3 正式接口与设计冻结

- [15 接口总则与开发交接](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/15-接口总则与开发交接.md)：E01—E13 决策矩阵、模块职责、数据和错误约定。
- [16 核心计算与配置接口](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/16-核心计算与配置接口.md)：批准算法及配置验证。
- [17 应用指令与查询接口](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/17-应用指令与查询接口.md)：应用命令、查询和版本语义。
- [18 状态机与结算事务接口](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/18-状态机与结算事务接口.md)：状态机、事件顺序和事务边界。
- [19 平台适配存档广告与版本接口](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/19-平台适配存档广告与版本接口.md)：平台、存档、广告、时钟和版本。
- [20 验收用例与开发任务拆分](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/20-验收用例与开发任务拆分.md)：验收和 IF 任务拆分。
- [21 S1 第一批设计补充与技术债务](https://github.com/Revee1106/idle-fishing/blob/main/docs/interfaces/21-S1第一批设计补充与技术债务.md)：2026-12-01 用户批准的 S1-GATE-01 验收登记、BE001-DI-01～DI-07 与技术债务补充；不修改 15—20 及 contracts.ts。
- [DESIGN-001 DELIVERY](https://github.com/Revee1106/idle-fishing/blob/main/reports/design/DESIGN-001/DELIVERY.md)：v0.3 正式接口契约冻结交付，候选 SHA `b3b1e8d755b4149929449ff717f57409d24d3b72`。
- [DECISIONS.md](https://github.com/Revee1106/idle-fishing/blob/main/DECISIONS.md)：项目级正式决策和 S1-GATE-01 登记。
- [ISSUES.md](https://github.com/Revee1106/idle-fishing/blob/main/ISSUES.md)：ISS-005—ISS-020 等技术债务主账。

### 任务冻结与最新状态材料

| 任务 | 关键材料 | 证明范围 |
|---|---|---|
| BE-009 | [FINAL_ACCEPTANCE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FINAL_ACCEPTANCE_REPORT.md)、[FREEZE_AUTHORIZATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FREEZE_AUTHORIZATION.md)、[FROZEN_BASELINE](https://github.com/Revee1106/idle-fishing/blob/dev/be-009/reports/backend/BE-009-FINAL/FROZEN_BASELINE.md) | BE-009_FINAL_PASS、冻结代码 SHA 和任务范围 |
| FE-002 | [FINAL_ACCEPTANCE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FINAL_ACCEPTANCE_REPORT.md)、[FREEZE_AUTHORIZATION](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FREEZE_AUTHORIZATION.md)、[FROZEN_BASELINE](https://github.com/Revee1106/idle-fishing/blob/dev/fe-002/reports/frontend/FE-002-FINAL/FROZEN_BASELINE.md) | FE-002_FINAL_PASS、冻结代码 SHA 和任务范围 |
| BE-010 | [F07_REWORK_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/F07_REWORK_REPORT.md)、[R5_B_DESIGN_BASELINE](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md) | 当前设计返工候审状态，不代表冻结或 R5-B 授权 |
| FE-003 | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/IMPLEMENTATION_REPORT.md)、[ISSUE_CLOSURE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/ISSUE_CLOSURE_MATRIX.md) | R3 候选和问题关闭证据，不代表 FINAL_PASS |

### BE-002 至 BE-008 后端专项材料（按各分支当前可读 HEAD）

| 任务 | 分支 HEAD | 主要证据 | 当前能证明的范围 |
|---|---|---|---|
| BE-002 | `dev/be-002 @ 492c7f9f6bcaaa34d55e44fe7d6099764a3352ff` | [FINAL_DISPOSITION](https://github.com/Revee1106/idle-fishing/blob/dev/be-002/reports/backend/BE-002-FINAL/FINAL_DISPOSITION.md)、[TEST_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-002/reports/backend/BE-002-FINAL/TEST_REPORT.md) | `BE-002_CONDITIONAL_PASS`；生产源码冻结 SHA 为 `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`；原生 Android/iOS、完整捕鱼 G3-03、G3-04 等保持 NOT_RUN |
| BE-003 | `dev/be-003 @ 143b4ea4494454e4be462fb05b0335f639189a43` | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/IMPLEMENTATION_REPORT.md)、[BE003-DI-01](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/BE003-DI-01.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/ISSUE_REPORT.md) | DI-01 已有批准记录；截至本轮未找到整体 FINAL_PASS/FROZEN 的单独负责人批准原文，亦未找到明确拒绝整体冻结的原文；不得将证据缺口写成明确拒绝。 证据：B-OWNER-SUMMARY + C。 |
| BE-004 | `dev/be-004 @ 825f2772693e431b17988843e8e12f63014ed1a2` | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/ISSUE_REPORT.md)、[R1_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/R1_REMEDIATION.md) | 用户提交候选并等待独立审核；历史助手对话报告 `BE-004_FINAL_PASS`（64/64），但仓库未发现独立审核报告或负责人冻结授权；BE-005 后续将该 SHA 用作冻结基线。R1 技术整改不等于全局 G2/G3/SAVE/真机门禁通过。证据：C + D-CHAT-REVIEW |
| BE-005 | `dev/be-005 @ f92cf6b406b60c4c6fea52f334ae77725e6fc910` | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/ISSUE_REPORT.md)、[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/ACCEPTANCE_MATRIX.md) | 用户提交候选并等待独立审核；历史助手对话报告 `BE-005_FINAL_PASS`，BE-006 下游报告把它当冻结基线；未找到独立审核原始文件或用户单独冻结授权。G2、SAVE-T06、G3 等仍有 NOT_RUN。证据：C + D-CHAT-REVIEW |
| BE-006 | `dev/be-006 @ 1571892d37e4845dfbebd576165891b594e7b771` | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/ISSUE_REPORT.md)、[SETTLEMENT_HANDOFF](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/SETTLEMENT_HANDOFF.md) | 用户提交候选并等待独立审核；历史助手对话报告 `BE-006_FINAL_PASS`，BE-007 下游报告把它当冻结基线；未找到独立审核原始文件或用户单独冻结授权。实际结算/存档/平台门禁仍交后续任务。证据：C + D-CHAT-REVIEW |
| BE-007 | `dev/be-007 @ 678dfd956e8682240fd9fa235aeb95436ea30cb5` | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/SELF_REVIEW.md)、[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ACCEPTANCE_MATRIX.md)、[R2_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/R2_REMEDIATION.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ISSUE_REPORT.md)、[BE-008 IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/90fb179b029bbe3a894118bfe2fd93d53eacec3d/reports/backend/BE-008/IMPLEMENTATION_REPORT.md) | R2 60/60；2026-12-04 02:35Z 送审是中间状态，02:36:02Z 历史助手明确报告 FINAL_PASS、正式冻结、不安排 R3、进入 BE-008；BE-008 实施报告明确从该冻结提交创建。尚未恢复负责人单独冻结授权原文与完整独立审核日志；ISS-006 延期、ISS-007/008/009 OPEN、SAVE-T06 与平台门禁不因本裁决关闭。 证据：D-CHAT-REVIEW + C。 |
| BE-008 | `dev/be-008 @ 90fb179b029bbe3a894118bfe2fd93d53eacec3d` | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/IMPLEMENTATION_REPORT.md)、[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ACCEPTANCE_MATRIX.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ISSUE_REPORT.md)、[补证记录](reports/project-governance/PM-001-A/evidence/HISTORICAL_REVIEW_RECOVERY_20261208.md) | 2026-12-04 07:32Z 静态审核建议通过尚未冻结；07:39Z 归档的《渠道.txt》明确最终审核通过、正式冻结、不安排 R3；历史对话摘要恢复用户以“可以”接受 BE-009/FE-002 并行，07:42:49Z 助手以此为共同冻结基线下达任务。BE-009 实施报告、FE-002 正式冻结档均交叉确认同一 SHA。137/137 为已报告测试结果，不是本轮复跑；不宣称真实广告、平台等门禁通过。 证据：历史留存文本 + B-OWNER-SUMMARY + C。 |
**BE-004 至 BE-007 审核归档检索范围说明：** 本轮检查了对应 `dev/be-004`—`dev/be-007` 的完整 Git tree、当前远端分支列表及 GitHub Pull Requests（当前列表为空）。四个 dev 分支均只找到实现者 `SELF_REVIEW.md`，未发现独立审核报告或对应 archive review 分支；BE-004/005/006 的历史审核结论目前只从旧对话恢复，BE-007 的早期送审记录已找到后续 FINAL_PASS 历史助手裁决，且下游 BE-008 确认冻结父基线。此结论仅表示当前仓库/PR范围内未找到材料，不排除曾存在于外部工具或未归档对话中的材料。

### 2026-12-08 两份正式任务书原文（远端原件，不是重建稿）

| 任务书 | 原始路径 | 原始归档提交 | 当前分支 HEAD | 文件 Git blob SHA-1 |
|---|---|---|---|---|
| BE-010-R5-A2 | [TASK-A2.md](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/TASK-A2.md) | `41f15b365e2b57fdf3118660c5fb2a1193ccf868`（2026-12-08 02:40:59Z） | `dev/be-010 @ 71fd39334a3b7da2ac527095d08a06cd82634ef2` | `b67b8f7ee5b24644ddae09b7dab5795f598302cd` |
| FE-003-R3 | [TASK.md](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/TASK.md) | `b02cf486a28610a5b84b0dc4c2e57604e465a6e5`（2026-12-08 02:21:40Z） | `dev/fe-003 @ 6bed67c72c7339028f9b0573643baf9e36d41878` | `5d6a8ce2b72c2045cc5eb6598fe8738c92c60d53` |

另有后续任务书 [BE-010-R5-A2-REVIEW-REWORK](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md)，归档提交 `e11c938a17d56edec780b91746f5864c8908373f`（2026-12-08 03:26:42Z），文件 Git blob SHA-1 `3103a6594ed730c89d840b2beadd047d3af7c261`。它是 A2 之后的负责人定点设计返工任务，不是上述两份原始任务书之一。

任务书内容边界：BE-010-R5-A2 明确 R5-A 证据门禁当时为 `BE-010_R5_A_EVIDENCE_BLOCKED`，方案 B 仅为原则认可、最终内部设计未批准、R5-B 未授权；FE-003-R3 明确只授权 R3-01 / R3-02 两项定点收口，其余观察项延期。任务书归档本身不改变后续授权状态。

### 2026-12-08 02:10Z 用户提供的七分支远端快照（历史时点，不是当前 HEAD）

| 分支 | 当时 SHA | 后续核对说明 |
|---|---|---|
| `main` | `6115f52e95866e577ac1424a8be8d8ab74c34253` | 后续仍为 main 基线；本治理分支不合并 main |
| `dev/be-008` | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | 当时/早期送审状态不得覆盖 12/04 后续 FINAL_PASS 记录 |
| `dev/be-009` | `f152de61fd5a4adeba14991e5dc3489d92eb0105` | 后续冻结归档 HEAD；冻结代码 SHA 单独记录 |
| `dev/be-010` | `67b5e2821b1a6d8425407ef4b905cbf9025bced4` | 当时 R5-A1 候选；后续分支推进至 `71fd39334a3b7da2ac527095d08a06cd82634ef2` |
| `dev/fe-002` | `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6` | 后续冻结归档 HEAD；冻结代码 SHA 单独记录 |
| `dev/fe-003` | `20f2e3746c14973dadb683ce8ee088670b2f3055` | 当时 R3 固定整改起点；后续分支推进至 `6bed67c72c7339028f9b0573643baf9e36d41878` |
| `archive/fe-003-final-review-20261207` | `512f0f668af44583cada73cdbccfd70b05f81dfb` | 独立审核归档分支，保持只读，不与生产开发分支合并 |

证据类型：B-OWNER-SUMMARY（用户于 2026-12-08 02:10:50Z 提供的分支快照摘要）。这些 SHA 仅表示当时远端快照；当前分支 HEAD 必须每次从 GitHub 重新读取。完整 `WORKSPACE_SYNC_READY` 报告原文件仍未找回。

**同名/相近工程恢复报告的区分：** 历史文件 `貼上的文字 (1)(8).txt` 的创建/修改时间为 2026-12-01，标题为“ S1-GATE-01 家庭电脑工程恢复 — 最终报告”，状态 `SUCCESS`；它记录当时 42 个历史目录、17 个 worktree、18 个本地分支及 `main @ 6115f52...` 的恢复事实。该文件不是 2026-12-08 的 `WORKSPACE_SYNC_READY` 报告，不得拿它替代后者，也不得把 12/01 的工作区数量/分支状态当作 12/08 当前状态。

## 3. 历史对话线索（按时间）

> 以下是对历史对话的检索索引，不是逐字引文。需要在正式审核报告中引用原话时，应回到原对话查看上下文。

| 日期 | 对话主题/任务 | 可恢复的用户决策或事实 | 当前用途 |
|---|---|---|---|
| 2026-11-24 | 挂机钓鱼小游戏设计 | 产品定位、玩法偏好、地区/属性/装备/离线等早期规则讨论 | 与 v0.2 基线交叉核对 |
| 2026-11-26 | 模型分工讨论 | 用户阶段性指定 Neon 前端、DeepSeek 初审、Astra 复审 | 记录当时安排，不固定未来职责 |
| 2026-11-27 | 审核路径与额度调整 | 用户接受 REWORK-05 后跳过 DeepSeek、直接由 Astra 审核；另有 Codex 五小时额度不足后改用 Gemini 会话、Opus 额度不足后再切回 Codex/Astra 的历史记录 | 证明模型会按任务与额度切换 |
| 2026-11-28 14:27:30Z | DESIGN-001 决策审核 | 用户明确 E04 选 B（新旧未保护鱼共同排序）、新玩家策略 A、鱼饵溢出 A；E01—E13 其余按审核基线接受；未批准项限正式数值/内容配置、实验映射白名单/Schema支持列表及相关性能/广告事项 | DESIGN-001 设计决策的用户批准证据 |
| 2026-11-28 16:04:22Z | DESIGN-001 冻结授权 | 用户明确授权 DESIGN-001 冻结合并；仅允许状态文字修改，保护文档15—20、contracts.ts、源码和历史基线；不启动 BE-001/FE-001 | 设计冻结授权，不代表业务任务授权 |
| 2026-11-28（一般原则） | 项目负责人最终裁决 | 尚未恢复到足以逐字引用的泛化职责原话；但 12/07 审核材料明确写明独立审核完成后等待项目负责人正式裁决 | 只保留可核实的任务授权边界，不把旧摘要冒充用户原话 |
| 2026-12-01 08:14—08:39Z | S1-GATE-01 与文档21 | 用户明确 S1-GATE-01 仅覆盖 BE-001 + FE-001；文档21登记 BE001-DI-01～DI-07 与技术债务；批准的修正文档范围仅文档21、ISSUES.md、DECISIONS.md，15—20、v0.2目录和 contracts.ts 不变 | 负责人补充及范围保护证据 |
| 2026-12-03 07:28:17Z | BE-003 | 用户明确批准的仅为 BE003-DI-01，M01-M03 通过；完整 EMPTY/暂停/结算/FSM/存档/广告/目标端/24h捕鱼性能/G2/G3 未完成或未运行。此前助手于 07:29 声称整体 FINAL_PASS，现已纠正 | 用户最终裁决优先于旧助手摘要 |
| 2026-12-03 13:50 | BE-004 | 用户提供候选 `825f277...` 并明确等待独立审核；随后历史助手对话报告 `BE-004_FINAL_PASS`（64/64），但未找到用户另行正式冻结授权 | 区分助手审核结论与负责人裁决 |
| 2026-12-03 14:00 | BE-005 模型切换 | 用户明确将 BE-005 执行者从 DeepSeek 4.1 Flash 1017 改为 Codex 6.2 Sol High | 额度/可用性驱动的任务级切换 |
| 2026-12-03 14:21—14:23 | BE-005 | 用户提供 `f92cf6...` 并等待独立审核；随后历史助手对话报告 `BE-005_FINAL_PASS`；BE-006 实施报告把该候选作为冻结基线 | 没有将助手报告写成用户冻结授权 |
| 2026-12-03 14:47—14:49 | BE-006 | 用户提供 `1571892...` 并等待独立审核；随后历史助手对话报告 `BE-006_FINAL_PASS`；BE-007 实施报告把该候选作为冻结基线 | 没有将下游依赖关系写成负责人批准 |
| 2026-12-04 02:01—02:36Z | BE-007 | 02:35Z 送审；02:36:02Z 历史助手报告 FINAL_PASS、冻结、不安排 R3，进入 BE-008 | 后续裁决取代早期送审，负责人独立授权原话仍待核 |
| 2026-12-04 04:25 | BE-008 | 用户明确因 DeepSeek 额度用完，要求 GPT-6.2 Sol High 接手 | 模型动态分配的直接证据 |
| 2026-12-04 | BE-009、FE-002 | Codex/DeepSeek/Gemini 的任务级并行分工出现在当日任务/交接材料中 | 作为任务分配记录，不永久绑定角色 |
| 2026-12-05 | BE-009-D04 | 历史流水兼容与新事务严格分离、资产优先、禁止伪造、原子提交等裁决 | 与 BE-009 R 报告交叉核对 |
| 2026-12-06 | BE-009-R6 | 独立审核建议冻结后，材料仍等待项目负责人正式裁决；负责人随后完成最终裁决 | 说明审核 PASS/建议不自动等于最终冻结 |
| 2026-12-07 | 项目开发恢复衔接 | 用户当时阶段性安排 ChatGPT 总体设计/裁决、DeepSeek 后端、Neon 前端、Claude Opus 5.5 独立验收；用户随后说明 Opus 5.5 额度用完 | 记录当时分配和后续额度切换 |
| 2026-12-08 02:10:50Z | 工程恢复与任务授权边界 | 用户确认 `WORKSPACE_SYNC_READY`、`BE010_R5_A2_PREREQUISITES_READY`、`FE003_R3_PREREQUISITES_READY`；同时明确工程就绪不等于执行授权，两份正式任务书当时仍待找回。用户提供的七分支 SHA 是当时快照，不得覆盖后续更新 HEAD | 记录当时状态，不将前置 READY 升级为任务授权 |
| 2026-12-08 02:13—03:26Z | 两份正式任务书恢复 | 用户明确要求找回 BE-010-R5-A2 与 FE-003-R3 原文，不得重生成冒充；随后远端提交分别归档 `TASK-A2.md`、`FE-003-R3/TASK.md`，并另归档 A2 后续 REVIEW-REWORK 任务书 | 以原始文件、提交和 SHA 为证据，不用摘要替代 |
| 2026-12-08 08:26Z | 模型池澄清 | 用户明确当前主要模型池为 GPT-6.2 Sol、GPT-6.2 Astra、Gemini Neon High、Gemini Hydrogen High、DeepSeek 4.1 Flash 1017；角色取决于额度 | 当前模型池权威来源 |

### 新增后续裁决与恢复证据（2026-12-08 第二轮）

- BE-007：2026-12-04 02:36:02Z 历史助手最终裁决，BE-008 真实实施报告交叉核对。
- BE-008：2026-12-04 07:39Z 留存《渠道.txt》与后续用户接受并行研发的历史对话摘要；07:42:49Z 共同冻结基线任务安排。摘录、固定 SHA 链接及证据局限见 [补证记录](reports/project-governance/PM-001-A/evidence/HISTORICAL_REVIEW_RECOVERY_20261208.md)。
- BE-004/005/006：后续用户已提交下一任务候选（BE-004→005、BE-005→006、BE-006→007），证明工程推进事实；未恢复每项单独冻结批准措辞，不能据此伪造逐项授权。
- 2026-12-08 02:10—02:13Z 工程恢复报告历史摘要：三项 READY 获主控接受；原始 Gemini R4 61/61、FE-003 221/221、归档 229/229 校验曾报告通过；本轮未复算原始文件，完整15项报告原文仍未定位。
- 证据缺失是来源完整性问题，不是已证明历史未批准，更不构成重新打开既有任务或否定下游冻结基线的指令。

## 4. 仍需补取原始对话/报告的证据

- 2026-11-26—2026-12-07 模型分工和额度切换的完整逐字对话；目前已恢复关键用户消息的日期/摘要，但仍不能当作逐字引文。Hydrogen High 的历史任务分配尚未恢复。
- 2026-11-28 关于“最终决策/验收责任”泛化原则的原始对话全文；已恢复到 DESIGN-001 具体冻结授权（16:04:22Z），但不把该具体授权扩大解释为未恢复的泛化逐字表述。
- BE-003 整体最终裁决原文（若曾作出）；DI-01 已批，不将缺口等同拒绝。
- BE-004/005/006 的历史独立审核原始材料与负责人冻结授权；目前只恢复到历史助手审核结论及下游任务对冻结基线的引用。
- BE-007 R2 完整独立审核材料与负责人单独冻结授权原话（历史 FINAL_PASS 已恢复）；BE-008 原始独立审核日志、完整用户确认上下文（历史最终裁决和后续采用已恢复）。
- 2026-12-08 工程恢复报告原文件及七个分支 SHA 的完整证据路径；本项目上下文记录有摘要，但需归档到仓库可长期访问的位置。

## 5. 使用规则

1. 正式文档和冻结报告优先于历史对话摘要。
2. 历史对话用于确认“为什么这样决定”和“用户是否明确同意”，不得代替正式代码/任务验收。
3. 实现报告能证明实现者做了什么，不能单独证明用户批准了新的产品规则。
4. 助手建议不得升级为用户决策。
5. 对证据不足的条目写入 `MISSING_DECISIONS.md`，不得猜测补齐。

### 审核前核对：BE-010 最新设计候选

上一轮 F07-R2 设计提交 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`；后续第三轮定点设计修订 `71fd39334a3b7da2ac527095d08a06cd82634ef2` 是本次远端核对时的最新设计候选。后者修改 9 个 BE-010-R5 文档，包含 R5_B_DESIGN_BASELINE.md、BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md 等权威设计，不是单纯证据归档；两者均未冻结，独立审核须覆盖最新设计及相对前版的变更。

- [第三轮定点设计修订提交](https://github.com/Revee1106/idle-fishing/commit/71fd39334a3b7da2ac527095d08a06cd82634ef2)
- [固定最新设计入口](https://github.com/Revee1106/idle-fishing/blob/71fd39334a3b7da2ac527095d08a06cd82634ef2/reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md)
