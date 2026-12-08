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
- **D — 历史助手审核/对话摘要**：可记录当时助手曾给出的审核结论，但不能替代正式独立审核报告，也不能证明用户最终批准。
- **E — 助手建议/推断**：不能作为用户决策。
- **F — 尚未恢复的原始证据**：待进一步检索。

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
- 证据：B（2026-12-07 用户明确指出 FE-003 的实现者 Gemini Neon High 不能承担该候选的独立审核；2026-11-26 的模型安排作为不同模型阶段分工的历史佐证）。
- 独立审核模型按任务和当时额度动态选择，不固定为某一家或某个模型。
- 同一模型/代理如果实际承担了该候选的实现，不得再把它对自身实现的检查标记为独立验收。
- 实现者自测、实现者自审、项目主控预审、独立审核是不同环节，报告必须分别标注。
- 若没有合适的独立审核资源，状态应保持待审/阻塞，不得降低独立审核标准或伪造 PASS。

### DL-MOD-004 — 用户保留最终产品决策与授权权

- 状态：`ACTIVE`
- 证据：C（2026-12-07 项目恢复/审核材料明确写明“等待项目负责人正式裁决”，且未执行冻结、合并或创建 tag）；当前项目授权边界也要求负责人明确裁决。2026-11-28 所谓用户原始表述尚未恢复到逐字原文，不再将其记为已核实的 B 级用户原话。
- AI 可负责分析、设计草案、任务制定、实现、预审、独立审核和证据整理。
- 产品规则变更、正式任务启动授权、最终裁决、冻结、合并 main、创建 tag 等高影响动作仍按用户明确授权执行。
- 任何模型不得因额度充足、前置 READY 或任务报告建议而自行扩大授权。

### DL-MOD-005 — 历史模型安排是任务快照，不是永久配置

- 状态：`ACTIVE`（历史事实）；具体角色安排为历史记录
- 证据：B/D（以下用户消息由历史对话检索摘要恢复；部分逐字原文待核。助手补充的角色说明单独标记为 D，不视为用户决定）
- 2026-11-26：用户阶段性指定 Gemini Neon High 开发前端、DeepSeek 4.1 Flash 1017 初审、ChatGPT GPT-6.2 Astra High 复审；这是当时任务安排，不构成永久职责。
- 2026-11-27：用户接受 REWORK-05 后跳过 DeepSeek、直接由 Astra 审核；同日因 Codex 五小时额度不足切换到 Gemini 新会话审核，随后又因 Opus 额度不足切回 Codex/Astra。具体逐字上下文仍待补。
- 2026-12-03 14:00：用户明确将 BE-005 执行人由 DeepSeek 4.1 Flash 1017 改为 Codex 6.2 Sol High。
- 2026-12-04 04:25：用户明确说明 DeepSeek 额度用完，要求 GPT-6.2 Sol High 接手 BE-008。
- 2026-12-04：BE-009/FE-002 的并行分工记录为 Codex 处理后端 BE-009、Gemini Neon High 处理前端 FE-002；该项目前恢复到的来源主要是任务/交接材料，不能当作永久角色。
- 2026-12-07：用户当时列出的阶段安排为 ChatGPT 总体设计/裁决、DeepSeek 后端、Gemini Neon High 前端、Claude Opus 5.5 独立质量验收；同日用户说明 Opus 5.5 额度用完，触发审核模型切换。
- Codex 6.2 Sol High 与 Claude Opus 5.5 是历史阶段实际使用过的模型/工具记录，不因此自动加入 2026-12-08 用户列出的当前主要模型池。
- 以上记录用于追溯“当时谁做了什么”，不得作为未来任务的固定分工；Gemini Hydrogen High 当前属于主要模型池，但尚未恢复其历史任务角色分配。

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
| BE-004 | `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED` | 2026-12-03 用户提交候选 `825f277...` 并说等待独立审核；历史助手审核随后报告 `BE-004_FINAL_PASS`（64/64）。仓库仅找到实现/自审/问题/验收/R1 整改材料，未找到独立审核报告或负责人冻结授权；BE-005 实施报告后来将该 SHA 作为冻结基线使用。G2、目标端、FSM/结算、SAVE-T06 等仍有 NOT_RUN | [R1_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/R1_REMEDIATION.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/ISSUE_REPORT.md)、[BE-005 下游基线引用](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/IMPLEMENTATION_REPORT.md)；候选 `825f2772693e431b17988843e8e12f63014ed1a2` |
| BE-005 | `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED` | 用户于 2026-12-03 14:21 提交 `f92cf6...` 并等待独立审核；历史助手审核于 14:23 报告 `BE-005_FINAL_PASS`。仓库仅找到实现/自审/问题/验收材料，未找到独立审核报告或负责人冻结授权；BE-006 实施报告后来将该 SHA 作为已独立通过的冻结基线。G2 完整业务/目标端、SAVE-T06、G3 等仍 NOT_RUN | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/ISSUE_REPORT.md)、[BE-006 下游基线引用](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/IMPLEMENTATION_REPORT.md)；候选 `f92cf6b406b60c4c6fea52f334ae77725e6fc910` |
| BE-006 | `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED` | 用户于 2026-12-03 14:47 提交 `1571892...` 并等待独立审核；历史助手审核于 14:49 报告 `BE-006_FINAL_PASS`。仓库仅找到实现/自审/问题/验收/结算交接材料，未找到独立审核报告或负责人冻结授权；BE-007 实施报告后来将该 SHA 作为 BE-006 FINAL_PASS 冻结基线。实际结算、XP/奖励归属、存档恢复、真机和发行门禁仍由后续任务承接/NOT_RUN | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/ISSUE_REPORT.md)、[BE-007 下游基线引用](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/IMPLEMENTATION_REPORT.md)；候选 `1571892d37e4845dfbebd576165891b594e7b771` |
| BE-007 | `BE-007_R2_READY_FOR_INDEPENDENT_REVIEW`（非 FINAL_PASS） | R1 候选 `9a087ad...` 的独立审核发现 R2-01 累计升级上限缺口；R2 候选 `678dfd...` 修复并达到 60/60，但用户于 2026-12-04 02:35 明确仍在等待独立审核。远端仅找到实现者 SELF_REVIEW、验收矩阵和 R2 整改报告，未找到独立审核报告或负责人冻结授权；ISS-006 延期、ISS-007/008/009 OPEN，SAVE-T06 与平台门禁未完成 | [R2_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/R2_REMEDIATION.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/SELF_REVIEW.md)、[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ACCEPTANCE_MATRIX.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ISSUE_REPORT.md)；候选 `678dfd956e8682240fd9fa235aeb95436ea30cb5` |
| BE-008 | `BE-008_R2_READY_FOR_REVIEW`（非 FINAL_PASS） | R2 包含广告资格与命令共用同步纯读取检查、FROZEN 初始化门禁等；远端候选已推送，但不得从验收矩阵中的 PASS 子项推导整体 FINAL_PASS | [ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ACCEPTANCE_MATRIX.md)；[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ISSUE_REPORT.md)；候选/dev/be-008 HEAD `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| BE-009 | FINAL_PASS / FROZEN | 存档一致性、恢复和对象身份完整性；正式冻结代码 SHA 见上文 | `reports/backend/BE-009-FINAL/` |
| FE-002 | FINAL_PASS / FROZEN | 前端重试、正式/开发隔离和交互验收；冻结时消费 BE-008 基线 | `reports/frontend/FE-002-FINAL/` |
| BE-010 | F07 设计返工待独立审核 | `BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`；未冻结，R5-B 未授权 | `dev/be-010` 的 R5 报告 |
| FE-003 | R3 候选待独立审核 | `FE-003_R3_READY_FOR_REVIEW`；未 FINAL_PASS，FE-004 未授权 | `dev/fe-003` 的 R3 报告 |

> 以上任务行严格区分实现/自审、历史助手独立审核结论、下游任务基线引用和负责人最终授权。历史助手曾给出 REVIEW PASS，不等于负责人已经批准冻结；下游报告把某 SHA 当作冻结基线，也只证明当时的工程依赖关系。没有独立审核原始材料或负责人冻结授权时，不得把任务登记为正式 FROZEN。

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
