# Decision Ledger — Idle Fishing

> 快照日期：2026-12-08  
> 用途：记录项目长期有效决策、动态模型池原则、正式设计基线与重要任务裁决的索引。  
> 重要：本台账是索引和决策状态表，不复制全部公式、接口或验收条款；具体行为以链接的正式文档、任务书和冻结基线为准。

## 0. 状态与证据等级

### 决策状态

- `ACTIVE`：当前有效。
- `FROZEN`：已正式冻结；变更必须走正式修订/授权流程。
- `SUPERSEDED`：被后续明确决策取代，保留历史记录。
- `DEFERRED`：明确延期，不得视为遗漏或通过。
- `REJECTED`：明确否决。
- `PROPOSAL_ONLY`：曾被建议或讨论，但未确认，不是项目决策。
- `NEEDS_EVIDENCE`：现有材料不足以确定原始用户批准或当前有效性。

### 证据等级

- **A — 正式冻结/批准文档**：正式基线、负责人决策登记、冻结授权、最终验收报告。
- **B — 用户明确确认**：历史对话中用户直接确认；若当前仅能检索到摘要，需在证据索引标明“摘要可见、逐字原文待核”。
- **C — 任务/实现报告**：可证明交付、测试或分支状态，不能单独证明产品决策由用户批准。
- **D — 助手建议/推断**：不能作为用户决策。
- **E — 尚未恢复的原始证据**：待进一步检索。

## 1. 模型池与动态角色分配

### DL-MOD-001 — 当前主要模型池

- 状态：`ACTIVE`
- 证据：B（用户于 2026-12-08 在当前项目对话明确说明）
- 当前主要模型池：
  - ChatGPT：GPT-6.2 Sol、GPT-6.2 Astra
  - Gemini：Neon High、Hydrogen High
  - DeepSeek：4.1 Flash 1017
- 用户明确说明：模型角色不是固定的，取决于额度。
- 该清单是当前“主要模型池”，不是永久角色表；不代表每个模型在每个任务都可用，也不排除未来增删模型。

### DL-MOD-002 — 角色按任务动态分配，不按模型永久绑定

- 状态：`ACTIVE`
- 证据：B（2026-12-08 用户明确纠正）；历史阶段安排提供佐证。
- 项目可能需要的角色包括：项目主控/设计、任务制定、后端实现、前端实现、实现预审、独立审核、工程同步与归档。
- 每个任务单独决定由哪个可用模型承担哪些角色。当前额度和可用性是明确影响因素；任务适配性、上下文连续性和审核独立性也必须纳入安排。
- 不得将“Gemini 永远负责前端”“DeepSeek 永远负责后端”“Astra 永远负责审核”等写成长期规则。
- 每项任务应在任务书或模型分配记录中登记：任务ID、角色、实际模型名称/版本/思考等级（可得时）、分配日期、分配原因、额度/可用性快照（只记录用户提供或实际可见的信息）、中途切换点、交接 SHA 和剩余工作。

### DL-MOD-003 — 独立审核不得由本任务实现者自审替代

- 状态：`ACTIVE`
- 证据：B（2026-11-26 用户接受阶段性审核分工并要求审核独立于实现者；2026-12-07 用户明确不允许由 FE-003 实现者 Gemini Neon High 承担该候选的独立审核）。
- 独立审核模型按任务和当时额度动态选择，不固定为某一家或某个模型。
- 同一模型/代理如果实际承担了该候选的实现，不得再把它对自身实现的检查标记为独立验收。
- 实现者自测、实现者自审、项目主控预审、独立审核是不同环节，报告必须分别标注。
- 若没有合适的独立审核资源，状态应保持待审/阻塞，不得降低独立审核标准或伪造 PASS。

### DL-MOD-004 — 用户保留最终产品决策与授权权

- 状态：`ACTIVE`
- 证据：B（2026-11-28 用户确认事务性冻结、Git、推送、哈希归档、跨电脑恢复等工作可由公司 LLM 承担，最终决策/验收由用户负责；2026-12-07/08 的项目授权边界再次确认）。
- AI 可负责分析、设计草案、任务制定、实现、预审、独立审核和证据整理。
- 产品规则变更、正式任务启动授权、最终裁决、冻结、合并 main、创建 tag 等高影响动作仍按用户明确授权执行。
- 任何模型不得因额度充足、前置 READY 或任务报告建议而自行扩大授权。

### DL-MOD-005 — 历史模型安排是任务快照，不是永久配置

- 状态：`ACTIVE`（历史事实）；具体角色安排为历史记录
- 证据：B（历史对话摘要，逐字原文待按证据索引核对）
- 2026-11-26：阶段性安排为 Gemini Neon High 前端开发、DeepSeek 4.1 Flash 1017 初审、GPT-6.2 Astra High 复审；用户接受的是阶段性流程，并明确不能将临时分工升级为永久固定。
- 2026-12-03：BE-005 执行者由 DeepSeek 调整为 Codex 6.2 Sol High。
- 2026-12-04：因 DeepSeek 额度耗尽，BE-008 执行权切换至 Codex 6.2 Sol High；同日阶段性安排中，DeepSeek 承担 BE-009 整改、Codex 承担 FE-002 审核、Gemini 承担 FE-002 前端实现。
- 2026-12-07：阶段性采用 ChatGPT 负责总体设计/任务制定/技术裁决/交付预审，DeepSeek 负责后端，Gemini Neon High 负责前端，Claude Opus 5.5 负责独立质量验收。
- Codex 与 Claude Opus 5.5 是历史阶段实际使用过的模型/工具记录，不因此自动加入 2026-12-08 用户列出的当前主要模型池。
- 以上记录用于追溯“当时谁做了什么”，不得作为未来任务的固定分工。

## 2. 产品定位与玩法边界

### DL-PRD-001 — 产品定位

- 状态：`FROZEN`（设计基线）
- 证据：A（`docs/baseline-v0.2/01-产品定位与核心规则.md`；归档于 2026-11-25）
- 面向广泛用户的微信休闲挂机钓鱼小游戏，低操作负担、持续成长、随机惊喜与收藏。
- 玩家制定策略并选择地区、位置、装备、鱼饵及属性；不要求手动抛竿、控制拉力或收线。
- 首版以真实鱼种为内容基础；虚构鱼种属于后续考虑。

### DL-PRD-002 — 核心循环与自动化边界

- 状态：`FROZEN`
- 证据：A（v0.2 文档 01、03；v0.3 文档 15—20）
- 玩家选择地区/位置/装备/鱼饵/策略；系统自动完成抛竿、等待、抽取、对抗、结算和下一次准备。
- 玩家策略选择不等于实时操作战斗；不加入手动收线小游戏替代核心自动化。
- 当前地区、距离/水层和装备的准入必须同时合法，不得为了继续挂机擅自切换位置或装备。

### DL-PRD-003 — 现实时间与游戏世界时间

- 状态：`FROZEN`
- 证据：A（v0.2 文档 02、03；v0.3 文档 15—19）
- 现实 2 小时对应游戏 24 小时（12 倍世界时钟）。
- 钓鱼动作、离线额度和广告持续时间使用现实时间；天气/昼夜等世界环境按世界时钟推进。

### DL-PRD-004 — 离线额度

- 状态：`FROZEN`（具体等级节点/广告扩展数值另按配置）
- 证据：A（v0.2 文档 00、03；v0.3 文档 15、18、19）
- 初始永久离线额度 8 小时，最高 24 小时。
- 离线会话开始时锁定本次额度快照；会话期间升级带来的永久额度增加从下一次会话生效。
- 超出本次额度的现实时间不产生个人钓鱼收益；世界时间仍继续推进。
- 在线与离线必须遵循相同业务规则，不得用独立离线收益表或离线经验折扣替代。

### DL-PRD-005 — 属性与装备原则

- 状态：`FROZEN`（属性/装备具体正式数值另行验证）
- 证据：A（v0.2 文档 02、05；v0.3 文档 16）
- 五项属性：力量、技巧、敏捷、感知、幸运，各有独立职责。
- 有效属性按初始属性 + 自由加点 + 当前装备鱼竿加成计算；仅装备中的鱼竿生效，不累计持有装备加成。
- 普通鱼竿不能增加幸运；部分特殊鱼竿可增加幸运。
- 属性不能突破地区、位置、装备、鱼种及重量等硬性物理边界。
- 装备永久拥有；首版不强化、不损耗、不维修、不出售。改装为后续方向。

### DL-PRD-006 — 地区、位置与装备准入

- 状态：`FROZEN`
- 证据：A（v0.2 文档 02；v0.3 文档 16）
- 玩家主动选择作钓位置（水平距离/垂直水层）；位置由地区、装备和鱼线等合法条件共同约束。
- 地区准入与位置准入分开；隐藏位置发现与装备准入分开。
- 非法新配置必须先验证，不能先取消当前有效尝试；不允许自动改选其他位置。

### DL-PRD-007 — 鱼获、收藏与首版范围

- 状态：`FROZEN`
- 证据：A（v0.2 文档 01、04、07）
- 首版鱼获主要用于出售或放入私人水族馆收藏展示。
- 水族馆只展示实际捕获的鱼，不养成、不产出资源；私人鱼塘不规划。
- 首版不做玩家交易、PVP、动态市场、强制签到/体力、内购、装备耐久维修、鱼类喂养繁殖等。

### DL-PRD-008 — 商业化边界

- 状态：`FROZEN`
- 证据：A（v0.2 文档 00、01、06；v0.3 文档 15、19）
- 不开放内购；只允许自愿激励视频，不强制广告。
- 广告不得成为正常内容、特殊装备或永久 24 小时离线额度的强制门槛。
- 真实广告 SDK 与真实平台资格必须通过实际平台验收；模拟或桩测试不能冒充真实广告通过。

### DL-PRD-009 — 失败经验

- 状态：`FROZEN`（具体算法按批准接口和配置）
- 证据：A（v0.2 文档 00、03、05；BE-005 任务材料）
- 失败经验有比例及绝对上限，可以为 0；客观不可捕获/物理必败路径不得保证正数经验。
- 失败不损坏装备，不额外扣金币；失败消耗已抛竿使用的消耗型鱼饵和时间。

## 3. 工程架构与正式契约

### DL-ARCH-001 — 初期纯客户端、无实际服务端

- 状态：`FROZEN`
- 证据：A（v0.2 文档 01、11、15；`DECISIONS.md`）
- 初期不建设 HTTP 服务端、数据库、云端必需依赖或 CDN。
- “后端”是共享 TypeScript 业务核心、应用接口、配置校验及模拟，不代表远程服务端。

### DL-ARCH-002 — 单仓库、共享纯 TypeScript 核心

- 状态：`FROZEN`
- 证据：A（v0.2 文档 11；v0.3 文档 15—20）
- 单 Git 仓库、多模块；同一份纯 TypeScript 核心供 Node 模拟器与 Cocos/微信运行时使用，禁止复制两套业务规则。
- 核心不得依赖 Cocos、微信 SDK、Node IO、`Date.now` 或 `Math.random` 等平台能力；平台能力通过适配边界注入。

### DL-ARCH-003 — 公共契约唯一来源与模块依赖

- 状态：`FROZEN`
- 证据：A（v0.2 文档 10—12；v0.3 文档 15—21；`DECISIONS.md`）
- 批准的 `docs/interfaces/` 文档定义契约语义；工程公共类型集中于 `packages/contracts/`，两者保持一致。
- 前端不得复制或擅自修改公共契约；契约/正式规则变更须先由负责人裁决，再同步文档、类型、实现与测试。
- 依赖方向及文件所有权按根目录 `AGENTS.md` 和文档 15 执行。

### DL-ARCH-004 — Cocos Code First

- 状态：`FROZEN`（具体工具版本以 GATE-01 实测）
- 证据：A（v0.2 文档 11、13、14；v0.3 前端任务报告）
- Cocos Creator + TypeScript；业务页面与 UI 主要由代码创建，保留必要启动场景，不以人工拖拽绑定业务逻辑。
- 共享核心源码供 Node/Cocos 共用；UI 只读取状态投影并发出指令，不复制业务计算。

### DL-ARCH-005 — 确定性随机与跨运行时一致性

- 状态：`FROZEN`（具体抽样实现与任务基线按 BE-002 冻结材料）
- 证据：A（v0.3 文档 15、16、19 的 E03/E09；BE-002 B-D04/B-D05 历史材料）
- PRNG 采用批准的 xoshiro128** v1；每个逻辑抽样固定两次原始输出形成 U53；稳定排序和跨运行时黄金向量用于保证可复现。
- 不得擅自改变随机调用次数、抽样公式或稳定排序规则。

### DL-ARCH-006 — 状态机、时间推进与事务结算

- 状态：`FROZEN`
- 证据：A（v0.2 文档 03、12；v0.3 文档 15—20）
- 钓鱼行为按明确状态机推进；时间区间、同刻事件顺序、广告到期、离线截止和玩家命令按批准顺序处理。
- 业务结算先构造一致候选状态，再原子提交；同一 AttemptId、广告请求或奖励键不得重复扣费/发奖。
- BE-006 状态机与 BE-007 正式结算的具体实现边界以各任务报告和正式接口为准。

### DL-ARCH-007 — 本地存档与恢复安全

- 状态：`FROZEN`（BE-009 正式冻结范围）
- 证据：A（v0.3 文档 15、19；BE-009-FINAL 冻结报告）
- 本地多槽存档、版本迁移、恢复、删除标记、提交 revision 和确定性离线补算遵守冻结协议。
- 全部权威证据损坏时严格冻结，不以默认新档覆盖或伪装恢复成功；灾难重置按延期事项管理。
- BE-009 正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`。

## 4. 重要任务裁决与冻结状态（不是永久模型分工）

| 任务 | 当前正式状态 | 关键决定/边界 | 权威证据 |
|---|---|---|---|
| DESIGN-001 | FROZEN / PASS | v0.3 正式接口契约 E01—E13 冻结 | `docs/interfaces/15-20`、`reports/design/DESIGN-001/DELIVERY.md` |
| S1-GATE-01 | PASS / FROZEN | 仅 BE-001 + FE-001 第一批，不代表整个 S1 或发行完成 | `DECISIONS.md`、`docs/interfaces/21` |
| BE-002 | `BE-002_CONDITIONAL_PASS` | A/B/C 生产实现与独立审核 PASS；完整 IF-002 目标运行时/业务门禁未全部通过；G2-01/02、G3-03/04 等保留 NOT_RUN，ISS-007/008/009 OPEN | [FINAL_DISPOSITION](https://github.com/Revee1106/idle-fishing/blob/dev/be-002/reports/backend/BE-002-FINAL/FINAL_DISPOSITION.md)；冻结运行时源码 SHA `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`；dev/be-002 HEAD `492c7f9f6bcaaa34d55e44fe7d6099764a3352ff` |
| BE-003 | `DI-01 APPROVED`；整体最终状态 `NEEDS_EVIDENCE` | M01-M03 纯模型/配置认证完成其报告范围；BE003-DI-01 将等待速率上界认证从 RELEASE 阻塞收口；FSM、M04-M08、完整结算/存档/离线/广告仍未在该任务报告范围内完成 | [BE003-DI-01](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/BE003-DI-01.md)；[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/ISSUE_REPORT.md)；dev/be-003 HEAD `143b4ea4494454e4be462fb05b0335f639189a43` |
| BE-004 | `FINAL_PASS / FROZEN`（任务范围） | M04/M05/M06、零活动度种群与对抗工作上界认证；R1 修复原 RELEASE 允许超预算计划的问题；不代表 FSM/结算/真机门禁通过 | [R1_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/R1_REMEDIATION.md)；[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/ACCEPTANCE_MATRIX.md)；冻结候选/dev/be-004 HEAD `825f2772693e431b17988843e8e12f63014ed1a2` |
| BE-005 | `FINAL_PASS / FROZEN` | M07/M08 经验、纪录、升级、经济计算；失败经验按首个失败节点，物理必败为 0；BigInt 业务整数；执行模型曾按额度切换 | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/IMPLEMENTATION_REPORT.md)；[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/ACCEPTANCE_MATRIX.md)；冻结 SHA/dev/be-005 HEAD `f92cf6b406b60c4c6fea52f334ae77725e6fc910` |
| BE-006 | `FINAL_PASS / FROZEN` | 正式钓鱼状态机、时间推进、暂停/恢复/取消及阶段节点；完整结算由 BE-007 承接 | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/IMPLEMENTATION_REPORT.md)；[SETTLEMENT_HANDOFF](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/SETTLEMENT_HANDOFF.md)；冻结 SHA/dev/be-006 HEAD `1571892d37e4845dfbebd576165891b594e7b771` |
| BE-007 | `FINAL_PASS / FROZEN` | 正式结算、鱼获归属、档案/纪录、XP/奖励/成就、流水与离线归因；阻塞问题为 0，非阻塞观察及平台门禁保留 | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/IMPLEMENTATION_REPORT.md)；[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ACCEPTANCE_MATRIX.md)；冻结 SHA/dev/be-007 HEAD `678dfd956e8682240fd9fa235aeb95436ea30cb5` |
| BE-008 | `BE-008_R2_READY_FOR_REVIEW`（非 FINAL_PASS） | R2 包含广告资格与命令共用同步纯读取检查、FROZEN 初始化门禁等；远端候选已推送，但不得从验收矩阵中的 PASS 子项推导整体 FINAL_PASS | [ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ACCEPTANCE_MATRIX.md)；[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ISSUE_REPORT.md)；候选/dev/be-008 HEAD `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| BE-009 | FINAL_PASS / FROZEN | 存档一致性、恢复和对象身份完整性；正式冻结代码 SHA 见上文 | `reports/backend/BE-009-FINAL/` |
| FE-002 | FINAL_PASS / FROZEN | 前端重试、正式/开发隔离和交互验收；冻结时消费 BE-008 基线 | `reports/frontend/FE-002-FINAL/` |
| BE-010 | F07 设计返工待独立审核 | `BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`；未冻结，R5-B 未授权 | `dev/be-010` 的 R5 报告 |
| FE-003 | R3 候选待独立审核 | `FE-003_R3_READY_FOR_REVIEW`；未 FINAL_PASS，FE-004 未授权 | `dev/fe-003` 的 R3 报告 |

> 以上任务行是项目状态/裁决索引，不表示每项底层实现细节都已由用户逐字确认。报告只证明其记录范围内的交付和证据；存在“待补专项证据”时不得推断 PASS。

## 5. 工程治理原则

### DL-GOV-001 — 状态与证据必须如实

- 状态：`ACTIVE`
- 证据：A/B（v0.2 文档 13、14；v0.3 文档 20、21；2026-12-07 用户明确要求）
- `PASS`、`CONDITIONAL_PASS`、`PARTIAL`、`NOT_RUN`、`BLOCKED`、`READY_FOR_REVIEW`、`FINAL_PASS` 不得混用。
- 未运行的真实平台、真机、广告和发行测试必须保留 `NOT_RUN` 或 `BLOCKED`；不得用模拟、桩或交付摘要冒充真实验证。

### DL-GOV-002 — 固定候选 SHA 与独立审核

- 状态：`ACTIVE`
- 证据：A/B（v0.2 文档 13；任务审核报告；用户 2026-12-07 明确强调）
- 审核必须固定被审候选 SHA，核对源码差异、实际日志和测试证据。
- 实现者自测/自审不能替代独立审核；审核结论不能只依据交付摘要。
- 审核范围、未测试项和延期项必须明确记录。

### DL-GOV-003 — 冻结分支、main、tag 与授权隔离

- 状态：`ACTIVE`（具体任务授权按最新用户指令）
- 证据：B（2026-12-07/08 用户明确约束）
- 未经用户明确授权，不得修改已冻结分支、合并 main、创建 tag、扩大任务范围或启动后续任务。
- 当前特别未授权：BE-010 R5-B、BE-011、FE-004、WX-SPIKE、IF-012、合并 main 和新 tag。具体状态每次新对话重新核验。

### DL-GOV-004 — 新对话必须从正式事实来源恢复

- 状态：`ACTIVE`
- 证据：B（2026-12-08 用户同意 GitHub 文档承担长期事实来源；本次 PM 治理授权）
- 新对话首先读取 `PROJECT_CONTEXT.md`、`DECISION_LEDGER.md`、项目状态/计划、`DECISIONS.md`、`ISSUES.md`，再按任务读取最新远端报告和冻结基线。
- 聊天记忆用于发现线索，不取代 GitHub 远端事实和原始任务授权。

## 6. 明确不是已确认决策的内容

以下内容不能仅凭助手曾经提出或任务报告出现，就写成用户正式决定：

- 助手提出的永久模型分工表。
- 未经用户确认的模型能力排名、固定主审/副审关系。
- 未经批准的正式数值、内容数量、收益曲线或广告扩展数值。
- 任务报告中的“建议冻结”“建议进入下一阶段”，若无负责人裁决，不等于正式冻结或授权。
- 工程前置 `PREREQUISITES_READY` 不等于开发授权；`READY_FOR_REVIEW` 不等于审核通过。
- 历史工作区/Worktree 数量和同步报告不能自动升级为永久 Git 保留策略，除非找到用户明确确认。
