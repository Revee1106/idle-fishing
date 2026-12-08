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
- **B — 用户确认来源**：细分 B-OWNER（直接可核原文）与 B-OWNER-SUMMARY（仅检索摘要）；若仅能检索到摘要，不将其当逐字授权，具体证据等级见索引。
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
- 证据：B（2026-11-28 16:04:22Z 用户明确授权 DESIGN-001 冻结合并；2026-12-01 用户明确裁决 S1-GATE-01 与文档21补充范围）；C（2026-12-07 审核材料明确写明“等待项目负责人正式裁决”，且未执行冻结、合并或创建 tag）。这些是具体任务授权和当前项目门禁，不把尚未恢复的 2026-11-28 泛化职责表述冒充逐字用户原话。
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
- 初始永久离线额度 8 小时，最高 24 小时；永久达到 24 小时不以观看广告为必要条件。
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
- 不开放内购；不开放强制视频、插屏、横幅或付费皮肤；只允许玩家主动选择的激励视频。
- 免费基础鱼饵始终免费且不通过广告获取。广告不得成为正常内容、特殊装备、特殊鱼种、隐藏地图、幸运/保底或永久 24 小时离线额度的强制门槛；无广告玩家仍可体验全部常规内容并取得所有特殊竿。
- 广告效率只改变执行速率，不直接改变概率、捕获、XP 或金币单价；广告权益不得自动触发或变成直接比赛分数。
- 真实广告 SDK 与真实平台资格必须通过实际平台验收；模拟或桩测试不能冒充真实广告通过。

### DL-PRD-009 — 失败经验

- 状态：`FROZEN`（具体算法按批准接口和配置）
- 证据：A（v0.2 文档 00、03、05；BE-005 任务材料）
- 失败经验有比例及绝对上限，可以为 0；客观不可捕获/物理必败路径不得保证正数经验。
- 失败不损坏装备，不额外扣金币；失败消耗已抛竿使用的消耗型鱼饵和时间。

### DL-PRD-010 — 2026-11-24 用户明确提出并确认的早期玩法边界

- 状态：`FROZEN`（顶层产品规则；具体参数和数值仍按 v0.2/v0.3 标注状态）
- 证据：B（历史用户消息摘要：2026-11-24 05:37、05:44、05:50、05:55、06:00、06:03、06:08、06:15、06:19、06:43）；A（v0.2 文档 00—07）。
- 玩家主动选择地区、鱼竿、鱼线、鱼饵及属性；水平距离和垂直水层也由玩家主动选择，且必须同时满足地区、鱼竿和鱼线支持条件。鱼种分布随位置变化。
- 用户认可五项属性职责划分及自由加点；五项为力量、技巧、敏捷、感知、幸运。详细作用按 v0.2 文档02作为正式设计基线，但五项具体曲线、K值、效果上限和初始数值仍是暂定/待模拟。
- 用户认可鱼种稀有度与个体稀有度独立、重量连续生成、特殊体色独立记录。鱼种、种群、个体三层模型及具体分布公式以 v0.2 文档02/05为设计基线，数值仍待模拟。
- 普通鱼竿仅增加力量、技巧、敏捷、感知，不增加幸运；部分特殊渠道鱼竿可以增加幸运。成就可奖励特殊鱼竿。特殊竿不保证全面优于普通竿，只有当前装备鱼竿的加成生效。
- 初期鱼获用途仅为出售或手动放入私人水族馆；不规划私人鱼塘。奖杯陈列室、好友访问、比赛等属于后续方向。
- 首版以真实鱼种为内容基础；单人玩法为主，不做 PVP、玩家交易/赠送、动态市场、强制签到/日常任务/体力或强制在线。虚构鱼种、好友访问、排行、周期比赛和奖杯室为后续方向。
- 用户接受首版 P0/P1/P2 优先级和内容预算作为规划基线；v0.2 文档07中的地区、鱼种、鱼竿、鱼线、鱼饵、成就、事件和鱼缸数量是预算/规划，不等于具体名单、参数和解锁阈值全部冻结。
- 仓库满仓时允许按玩家设置的等级/重量/稀有度等条件自动出售；自动购买鱼饵采用“主动开启 + 最低金币保留量”的方案，不得自动购买其他付费饵。
- 无限等级，后期升级经验需求显著增加；自由属性点由玩家分配。首版装备以购买替换为主，后续可考虑改装，但不做装备强化。失败经验有比例/绝对上限，无正数下限，允许为0。
- 现实2小时对应游戏24小时；初始永久离线额度8小时、最高24小时，可由等级及激励广告扩展。会话额度快照、等级升级何时生效及具体扩展量按 v0.2 文档03/06的已确认与暂定标记执行。
- 商业化：不开放内购、不开放强制广告；只允许玩家主动选择的激励视频。免费基础鱼饵不通过广告获取。用户提出钓鱼效率广告每次现实30分钟、每日最多6次（次数明确可再议）；其他鱼饵可少量通过广告补给，越稀有数量越少，高级鱼饵最多一次广告激励。以上次数/时长仍按暂定参数管理。
- 操作边界说明：v0.2 文档01确认完整钓鱼行为自动执行，不做手动抛竿、控制拉力或收线；但目前恢复到的 2026-11-24 用户原话没有逐项否决手动小游戏，故该操作边界的直接证据来自 2026-11-25 顶层设计确认及正式 v0.2 文档，而不是单独的 11-24 用户原话。

### DL-PRD-011 — v0.2 顶层设计批准的范围

- 状态：`FROZEN`（顶层方向/结构）；具体数值、公式、Schema和技术门禁不因此冻结。
- 证据：B（2026-11-25 01:12 用户“可以”确认完整顶层设计方向及状态机/结算事务方案；历史对话检索摘要）；A（v0.2 文档00、09及各专项文档）。
- 用户确认覆盖：产品定位与首版范围、八个核心模型结构、逻辑配置方向、技术路线、运行状态机与结算事务的顶层方案。
- 2026-11-28 后续 DESIGN-001 审核中，用户明确确认 E04 采用 B（新旧未保护鱼共同排序）、新玩家策略 A、鱼饵溢出 A；E01—E13 其余按审查基线接受，未批准项仍仅限正式数值/内容配置、实验映射白名单/Schema支持列表及相关性能/广告事项。
- 用户于 2026-11-28 16:04:22Z 明确授权 DESIGN-001 冻结；该授权仅覆盖设计冻结，不自动启动 BE-001/FE-001。
- 明确不覆盖：正式数值、完整鱼种配置、具体公式系数/舍入及随机精度、可执行 JSON Schema 的全部字段约束、工具链精确版本、真实平台能力、性能阈值、真机/广告/发行验收。
- v0.2 文档00规定“已确认/暂定/待定/后续”四种状态。任何示例数值、内容候选或助手建议不得因为文档归档就升级为正式发布常量或用户逐项批准。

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

### DL-ARCH-008 — 纯客户端、Code First 与本地存储演进方向

- 状态：`FROZEN`（架构方向；具体工具链/平台行为待验证）
- 证据：A（v0.2 文档11—14）；B（2026-11-25 用户对顶层技术路线的确认，历史对话摘要）。
- P0 初期纯客户端，不购买/依赖自建服务器、数据库、云函数或 CDN；使用微信本地文件存档和共享 TypeScript 核心。Node 模拟器与 Cocos/微信运行时复用同一业务源码。
- 技术路线为 Cocos Creator + TypeScript Code First；优先考虑 Cocos 3.8 LTS，但精确版本、构建工具、微信文件系统语义、前后台、真机性能和真实广告能力必须通过技术验证。
- P0 本地多槽备份、迁移、单本地有效任务、幂等和故障恢复；P1 云账号/云备份/跨设备恢复；P2 服务端权威计算。不得把 P1/P2 当作首版必须依赖。
- 2026-11-25 对顶层架构的确认不等于 SPIKE-001 已执行或技术门禁 PASS；v0.2 文档14明确当时尚未开始工程开发。

### DL-ARCH-009 — v0.3 E01—E13 设计批准与冻结

- 状态：`FROZEN`（仅 v0.3 正式接口契约及明确批准的设计决策）
- 证据：B（2026-11-28 14:27:30Z 用户确认 E04=B、新玩家策略=A、鱼饵溢出=A，接受 E01—E13 其余审查基线；2026-11-28 16:04:22Z 用户授权 DESIGN-001 冻结）；A（`reports/design/DESIGN-001/DELIVERY.md`、`docs/interfaces/15-20`、`DECISIONS.md`）。
- 设计候选 SHA：`b3b1e8d755b4149929449ff717f57409d24d3b72`，分支 `design/v0.3-contract-freeze`。DESIGN-001 最终审查 PASS，E01—E13 及补充决策冻结。
- E04 采用新旧未保护鱼共同排序；新玩家策略和鱼饵溢出按用户明确选择的 A 方案；其他 E 项按用户接受的审查基线执行。
- 未批准/未冻结：正式数值与完整内容配置、实验映射白名单/Schema支持列表及相关性能/广告事项。E13 明确保留正式数值、内容、广告收益及性能阈值待模拟/真机。
- GATE-01 保持 `CONDITIONAL_PASS`，T09 真实激励广告为批准延后 `BLOCKED`；设计冻结不等于真实广告通过。
- 2026-11-28 的设计冻结授权不启动 BE-001/FE-001；后续任务仍需各自任务书和授权。

## 4. 重要任务裁决与冻结状态（不是永久模型分工）

| 任务 | 当前正式状态 | 关键决定/边界 | 权威证据 |
|---|---|---|---|
| DESIGN-001 | FROZEN / PASS | 用户于 2026-11-28 16:04:22Z 授权冻结；候选 SHA `b3b1e8d755b4149929449ff717f57409d24d3b72`；E04=B、新玩家策略=A、鱼饵溢出=A，其余 E01—E13 按审查基线接受；正式数值/内容/真机广告性能仍未冻结 | `docs/interfaces/15-20`、`reports/design/DESIGN-001/DELIVERY.md`、`DECISIONS.md` |
| S1-GATE-01 | PASS / FROZEN | 仅 BE-001 + FE-001 第一批，不代表整个 S1 或发行完成 | `DECISIONS.md`、`docs/interfaces/21` |
| BE-002 | `BE-002_CONDITIONAL_PASS` | A/B/C 生产实现与独立审核 PASS；完整 IF-002 目标运行时/业务门禁未全部通过；G2-01/02、G3-03/04 等保留 NOT_RUN，ISS-007/008/009 OPEN | [FINAL_DISPOSITION](https://github.com/Revee1106/idle-fishing/blob/dev/be-002/reports/backend/BE-002-FINAL/FINAL_DISPOSITION.md)；冻结运行时源码 SHA `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`；dev/be-002 HEAD `492c7f9f6bcaaa34d55e44fe7d6099764a3352ff` |
| BE-003 | `DI01_APPROVED / OVERALL_OWNER_FREEZE_NOT_VERIFIED` | DI-01 已有批准记录；截至本轮未找到整体 FINAL_PASS/FROZEN 的单独负责人批准原文，亦未找到明确拒绝整体冻结的原文；不得将证据缺口写成明确拒绝。 M01–M03 验收通过，其余门禁保持原任务范围与未验状态；旧助手曾报告整体 FINAL_PASS。 | [BE003-DI-01](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/BE003-DI-01.md)、[IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-003/reports/backend/BE-003/ISSUE_REPORT.md)；dev/be-003 HEAD `143b4ea4494454e4be462fb05b0335f639189a43` |
| BE-004 | `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED` | 2026-12-03 用户提交候选 `825f277...` 并说等待独立审核；历史助手审核随后报告 `BE-004_FINAL_PASS`（64/64）。仓库仅找到实现/自审/问题/验收/R1 整改材料，未找到独立审核报告或负责人冻结授权；BE-005 实施报告后来将该 SHA 作为冻结基线使用。G2、目标端、FSM/结算、SAVE-T06 等仍有 NOT_RUN 后续用户已提交下一任务候选（BE-004→005、BE-005→006、BE-006→007），证明工程推进事实；未恢复每项单独冻结批准措辞，不能据此伪造逐项授权。 | [R1_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/R1_REMEDIATION.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-004/reports/backend/BE-004/ISSUE_REPORT.md)、[BE-005 下游基线引用](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/IMPLEMENTATION_REPORT.md)；候选 `825f2772693e431b17988843e8e12f63014ed1a2` |
| BE-005 | `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED` | 用户于 2026-12-03 14:21 提交 `f92cf6...` 并等待独立审核；历史助手审核于 14:23 报告 `BE-005_FINAL_PASS`。仓库仅找到实现/自审/问题/验收材料，未找到独立审核报告或负责人冻结授权；BE-006 实施报告后来将该 SHA 作为已独立通过的冻结基线。G2 完整业务/目标端、SAVE-T06、G3 等仍 NOT_RUN 后续用户已提交下一任务候选（BE-004→005、BE-005→006、BE-006→007），证明工程推进事实；未恢复每项单独冻结批准措辞，不能据此伪造逐项授权。 | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-005/reports/backend/BE-005/ISSUE_REPORT.md)、[BE-006 下游基线引用](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/IMPLEMENTATION_REPORT.md)；候选 `f92cf6b406b60c4c6fea52f334ae77725e6fc910` |
| BE-006 | `REVIEW_PASS_REPORTED / OWNER_FREEZE_NOT_VERIFIED` | 用户于 2026-12-03 14:47 提交 `1571892...` 并等待独立审核；历史助手审核于 14:49 报告 `BE-006_FINAL_PASS`。仓库仅找到实现/自审/问题/验收/结算交接材料，未找到独立审核报告或负责人冻结授权；BE-007 实施报告后来将该 SHA 作为 BE-006 FINAL_PASS 冻结基线。实际结算、XP/奖励归属、存档恢复、真机和发行门禁仍由后续任务承接/NOT_RUN 后续用户已提交下一任务候选（BE-004→005、BE-005→006、BE-006→007），证明工程推进事实；未恢复每项单独冻结批准措辞，不能据此伪造逐项授权。 | [IMPLEMENTATION_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/IMPLEMENTATION_REPORT.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/SELF_REVIEW.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-006/reports/backend/BE-006/ISSUE_REPORT.md)、[BE-007 下游基线引用](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/IMPLEMENTATION_REPORT.md)；候选 `1571892d37e4845dfbebd576165891b594e7b771` |
| BE-007 | `BE-007_FINAL_PASS`（历史审核裁决已恢复；工程冻结基线已采用；负责人单独冻结授权原话未核实） | R2 60/60；2026-12-04 02:35Z 送审是中间状态，02:36:02Z 历史助手明确报告 FINAL_PASS、正式冻结、不安排 R3、进入 BE-008；BE-008 实施报告明确从该冻结提交创建。尚未恢复负责人单独冻结授权原文与完整独立审核日志；ISS-006 延期、ISS-007/008/009 OPEN、SAVE-T06 与平台门禁不因本裁决关闭。 | [R2_REMEDIATION](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/R2_REMEDIATION.md)、[SELF_REVIEW](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/SELF_REVIEW.md)、[ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ACCEPTANCE_MATRIX.md)、[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-007/reports/backend/BE-007/ISSUE_REPORT.md)；候选 `678dfd956e8682240fd9fa235aeb95436ea30cb5`；[BE-008 实施报告](https://github.com/Revee1106/idle-fishing/blob/90fb179b029bbe3a894118bfe2fd93d53eacec3d/reports/backend/BE-008/IMPLEMENTATION_REPORT.md)；[补证记录](reports/project-governance/PM-001-A/evidence/HISTORICAL_REVIEW_RECOVERY_20261208.md) |
| BE-008 | `BE-008_FINAL_PASS / HISTORICAL_FREEZE_ACCEPTED`（历史审核与后续采用已核实，原始审核日志待补） | 2026-12-04 07:32Z 静态审核建议通过尚未冻结；07:39Z 归档的《渠道.txt》明确最终审核通过、正式冻结、不安排 R3；历史对话摘要恢复用户以“可以”接受 BE-009/FE-002 并行，07:42:49Z 助手以此为共同冻结基线下达任务。BE-009 实施报告、FE-002 正式冻结档均交叉确认同一 SHA。137/137 为已报告测试结果，不是本轮复跑；不宣称真实广告、平台等门禁通过。 | [ACCEPTANCE_MATRIX](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ACCEPTANCE_MATRIX.md)；[ISSUE_REPORT](https://github.com/Revee1106/idle-fishing/blob/dev/be-008/reports/backend/BE-008/ISSUE_REPORT.md)；候选/dev/be-008 HEAD `90fb179b029bbe3a894118bfe2fd93d53eacec3d`；[BE-009 实施报告](https://github.com/Revee1106/idle-fishing/blob/f152de61fd5a4adeba14991e5dc3489d92eb0105/reports/backend/BE-009/IMPLEMENTATION_REPORT.md)；[FE-002 冻结记录](https://github.com/Revee1106/idle-fishing/blob/3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6/reports/frontend/FE-002-FINAL/FROZEN_BASELINE.md)；[补证记录](reports/project-governance/PM-001-A/evidence/HISTORICAL_REVIEW_RECOVERY_20261208.md) |
| BE-009 | FINAL_PASS / FROZEN | 存档一致性、恢复和对象身份完整性；正式冻结代码 SHA 见上文 | `reports/backend/BE-009-FINAL/` |
| FE-002 | FINAL_PASS / FROZEN | 前端重试、正式/开发隔离和交互验收；冻结时消费 BE-008 基线 | `reports/frontend/FE-002-FINAL/` |
| BE-010 | F07 设计返工待独立审核 | `BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`；F07-R2 前版 `51d53c94cdf589cf3ca5fa58d13f7c3398c75106`，最新第三轮设计候选/远端 HEAD `71fd39334a3b7da2ac527095d08a06cd82634ef2`（9 个设计及报告文件变更，包含权威基线；须审核最新设计）；未冻结，R5-B 未授权 | [原始 TASK-A2](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/TASK-A2.md)、[后续 TASK-A2-REVIEW-REWORK](https://github.com/Revee1106/idle-fishing/blob/dev/be-010/reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md)、F07 报告及设计基线 |
| FE-003 | R3 候选待独立审核 | `FE-003_R3_READY_FOR_REVIEW`；代码候选 `c27b7ae0...`，当前远端 HEAD `6bed67c72c7339028f9b0573643baf9e36d41878`（候选后 1 个报告/证据提交）；未 FINAL_PASS，FE-004 未授权 | [原始 R3 TASK.md](https://github.com/Revee1106/idle-fishing/blob/dev/fe-003/reports/frontend/FE-003-R3/TASK.md)、R3 实施报告和问题矩阵 |
| PM-001 / PM-001-A | PASS / FROZEN | 2026-12-08 负责人批准治理冻结及本次归档、合并和推送；4 项 P3 与 22 项缺口保留；后续研发另需授权 | [正式冻结记录](reports/project-governance/PM-001/FROZEN_BASELINE.md) |

> 以上任务行严格区分实现/自审、历史助手独立审核结论、下游任务基线引用和负责人最终授权。历史助手曾给出 REVIEW PASS，不等于负责人已经批准冻结；下游报告把某 SHA 当作冻结基线，也只证明当时的工程依赖关系。没有独立审核原始材料或负责人冻结授权时，不得把任务登记为正式 FROZEN。

> 证据缺失是来源完整性问题，不是已证明历史未批准，更不构成重新打开既有任务或否定下游冻结基线的指令。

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
