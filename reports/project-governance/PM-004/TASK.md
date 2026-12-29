# PM-004 · 可玩版本优先策略与风险分级治理（启动归档及路线方案）

- 日期：2026-12-12 Asia/Taipei，精确时分 UNKNOWN。
- 状态：STRATEGY_OWNER_APPROVED / STARTUP_ARCHIVED / POINTER_PENDING。制度条款为待正式审核候选的启动提案，尚未生效，不修改 PM-002、冻结规则或现有实施门禁；本文件不授权实施。
- 规范分支：docs/pm-004（PM 类）；唯一启动/权威任务入口：本 TASK.md；当前主控 GPT-6.2 为本次规划、启动归档唯一写入者（具体子档位、额度 UNKNOWN）。后续治理候选实现者、独审者、工程执行者均 UNASSIGNED，另行明确授权。
- 固定主干：e91c378c6051a9a2974a8b537e51598c281bdb0d；BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4，归档 f152de61fd5a4adeba14991e5dc3489d92eb0105；FE-003 R3 代码候选 c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3，负责人限定裁决 FE-003_R3_FINAL_PASS 归档 1df727d46759f5e0427a20c6e6f21c13722fa571（不等于整包冻结/发行通过）；BE-010 暂停前 9c36ec64383d313db1d6fcca30371972c8dfc407，暂停事件已核验 ea391455a34a6551b6d9c2b74aeb48fc504dc4e4。实际本地工作区及真机未检查 NOT_RUN。
- 负责人授权事件 PM-004-OWNER-STRATEGY-01，原文：“确认上述项目开发策略调整授权。请完成正式归档，重新制定 BE-010 最小必要修复方案及完整可玩版本开发路线。”确认所指原提案：可玩版本优先，暂停 RR4 S1，保留已有成果；授权主控制定最小修复与联调路线、建立缺陷延期及防过度工程化治理规则、同步归档；不直接授权生产代码修改、解除冻结、合并分支或 tag。此处归档授权依据及规划，暂停权威事件在 dev/be-010/reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md（BE-010-F07-R4-RR4-S1-OWNER-PAUSE-01），不重复建立状态账。
- 现有 PM-002 §4.2/4.5 继续有效：新增 main 持久任务指针须负责人另行明确授权，不能仅以本分支存在为正式恢复入口；本次仅启动归档准备及获授权的规划，不启动治理制度实施、业务任务或独审。制度候选需独立审核、负责人裁决、冻结及另行 main 合并授权。所有未关闭旧缺陷及历史证据原样保留。

## 1. 已批准产品策略与阶段边界

先使普通玩家能够建立档案、挂机钓鱼、成长、购买/配置装备、仓库/图鉴/水族馆与正常离线收益，之后再增加完整内容、美术、商业化与低频加固。首个可玩版本为内部体验，不等于发行。广告暂不可用可接受；不可伪造奖励，不允许正常游戏必须观看广告。真实发行前仍需目标平台验证、真实广告（若启用）、可靠存储与必要兼容。已确认资产、玩家可达的重复/遗漏收益、核心卡死及合法完播奖励错误（启用广告时）为当前对应阶段的阻塞风险。不能将“非当前阶段阻塞”称作技术缺陷 CLOSED 或 PASS。

## 2. 现状与最快可玩路径（规划，不启动）

已从实际远端读回 FE-003 实施报告及 FE-003-R3 最终裁决：前端已有十类 Code First 功能面板、真实 BE-009 运行时、Web IndexedDB/真实 Web Locks、隔离 Fe003Dev.scene + DevConfigFixture；BE-010 未接入。正式 MainGame.scene 在 versions:null (ISS-005) 或平台缺必要端口时 PRODUCTION_UNBOUND，微信当前 lock:null。config/rules、config/content、config/scenarios 只有 .gitkeep（FE-003 远端快照），不存在已完成正式内容。真实微信 SDK、L5/L6、可靠锁、Android/iOS、性能、IF-012 未验收。不能把正式场景强行解绑或将测试夹具混入发行包。基线代码与报告 SHA 分开；根导航快照滞后，不覆盖 FE-003 R3 具体裁决。

| 阶段（规划标签，非新任务 ID） | 具体交付 | 最小验收/门禁 | 建议职责（未任命） |
|---|---|---|---|
| P0 已有工程先运行（下一优先） | 固定 FE-003 R3 候选及 BE-009 冻结源码；核对本地独立工作区、Cocos/Node；运行既有隔离 web-mobile-fe003-dev，保留真实引擎和 IndexedDB+Web Locks；截图/录屏/真实手动操作记录、缺口表 | 正常建档→开始/停止→钓到鱼→卖鱼→升级加点→买饵/装备→切换场景/仓库→离线返回→重开不丢已确认进度；广告不可用、不假发奖；不改业务代码；缺运行前置如实阻塞。由负责人另行授权只读/运行工程任务 | Codex 工程检查，主控产品体验 |
| P1 最小真实内容 | 设计并审批小型正式内容包与成长曲线（建议 2 地区/若干钓位、约 8–12 鱼种、3 档竿线与基础免费饵、至少一个成长解锁；数量仅建议，按既有配置语义决定）；真实 RELEASE 校验，经济长期不明显失衡；不改冻结公式；必要修订另案 | 从新手到首个地区/装备解锁，免费基础饵可持续游戏、钓获/售卖/升级有反馈；配置确实通过；测试夹具不冒充正式内容；数值审批后才实施 | 主控设计，独立配置实现者及审核者 |
| P2 内部可玩联调 | 以 FE-003 R3 + BE-009 为候选，合法装配正式内容与现有平台端口；如需修改装配/构建，按所有权制定任务书、隔离新分支；先 Web，再微信开发工具与真机；广告关闭或明确不可用 | 完整 7 条体验主路径+仓库/图鉴/水族馆，连续体验 20–30 分钟、重开和短/长离线、正常切后台、基础存档失败可恢复；记录已确认资产、错误 UI、崩溃、帧率与真实平台限制。未验证微信锁前仅隔离 Web/开发演示，不宣称微信持久化通过、不绕过锁 | 前端实现与后端接口支持；独立联调审核 |
| P3 商业化并行准备/后置启用 | BE-010 最小必要修复及微信真实广告适配；五类广告逐项启用，奖励与存档回归；实际平台锁、时间证据和安全恢复专项 | 有效完播恰一次，早退/失败不发奖，后台返回、重复/延迟回调、保存失败恢复、跨日和新档隔离；不启用未验证广告类型；既有 BE-009 回归不得退化；真实微信通过前不作发行能力 | 后端、前端平台实现分开，独立审核 |
| P4 发行准备 | 正式内容/数值、美术音效、UI易用性、真机 Android/iOS、性能、存储、用户数据清除、广告合规及发布检查 | 依据正式任务书验收，真实用户存档兼容策略，必要平台/商业化门禁完成；任何未完成的发行阻塞明确保留 | 动态分配 |
| P5 发行后迭代 | 低频异常、工程证明、历史技术债务、新内容 | 依据真实使用反馈排期；每项债务有触发条件、风险/兜底、责任及复验，不默认为永久放弃 | 按任务分配 |

P0 是最短可见成果，不能被 BE-010 抽象模型审批阻塞，但执行前仍需工程任务授权。P1 可在 P0 运行评估后并行设计；P2 的正式入口须满足 RELEASE 内容及平台能力；P3 不能借暂停授权进入 R5-B；可先进行独立方案设计再授权。上述仅计划，不改变已冻结业务契约，不启动 BE-011/FE-004/WX-SPIKE/IF-012，不批准新任务执行，不合并 main。

## 3. 防过度工程化与延期规则（待独审/负责人批准/生效的最小候选提案）

G1 玩家风险六问：每个新发现写明真实触发操作、目标平台可达性及证据、影响（已确认存档/资产/奖励/离线/可玩性/发行合规）、严重度与概率或 UNKNOWN、简单安全降级、当前阶段必要性及更简单根因解法。技术模型、验证器、生产缺陷分列；静态模型反例不能直接称生产事故。真实风险可来自故障注入或平台事实，未观察频率不等于不可能；不能仅因罕见放弃严重数据安全。

G2 阶段门禁：产品阻塞 A 必修；有限支持 B 可安全拒绝/显式不可用/重试且不损害已确认进度；工程加固 C 可延期。原技术严重度/原审核结果不改写；同时记录本阶段影响、证据、责任、回归、重新开启触发（例如广告启用前、正式发行前、真实事故或平台风险出现）。负责人明确批准每项/分组延期并归档到原专项，独立审核验证实际必验与延期边界；不允许实现者自行宣布关闭、降低硬门禁、将 P1 悄然改成观察。对冲突的冻结契约，先提出最小规则变更对照，按原流程审批，不以本提案覆盖。

G3 两轮整改触发设计简化评估：同一根因或工作包连续两轮未收口，下一轮前必须由主控提供保留/简化/隔离/延期比较、当前玩家损失、最小验收与复杂度预算。不是自动放行，也不是硬性最多两轮；确有阻塞由负责人按实际风险授权继续。采用少量真实业务路径/最小反例和相邻合法对照，保留已有有效回归；无必要不新增复杂抽象、穷举规模、独立验证器层或全量历史材料重建。禁止为了通过测试降低必要断言。

G4 开发测试版本：明确隔离、版本不兼容可在告知后主动新建测试档；真实玩家已存在或测试档已承诺保留时不得擅自清档。正式发行前确定版本迁移政策和备份/恢复，保留现有 BE-009 冻结机制，不要求为了本提案重写它。不得把开发环境例外搬入正式包。

G5 每次交付采用一页业务化汇报：已能玩/不能玩、真实路径与目标平台、阻塞及证据、延期及何时复查、固定 SHA 与下一任务。原治理的授权、单一记录、独立审核、远端闭环继续保留；按阶段最小材料归档，避免重复文档和无关全量审核。

## 4. 后续制度工作最小范围与停止条件

PM-004 启动归档仅含本文件；正式候选拟限定于本目录新增 POLICY.md（以上 G1–G5 经核对后的短规范）、必要审查记录及获批最小根导航引用；不修改 PM-002 冻结原文，不修改业务源/配置/测试、其他任务历史、main 或 tag。先由负责人单独授权主控在 main PROJECT_CONTEXT.md §5.0 登记本规范分支与本 TASK.md 的实际启动提交 SHA（仅导航）；读回后方可在单独确认范围内形成正式候选。独立审核只核验与 PM-002/AGENTS 相容、分类/延期不掩盖真实风险、授权与发布门禁、两轮触发和 3 个代表案例（正常路径丢档、未启用广告、模型证明缺口），不重审全仓历史，不额外建设形式模型。负责人最终批准、冻结及 main 合并另行明确授权；未生效前原制度完整有效。验收：权威入口唯一、原冻结规则零越权、延期有责任与触发、当前 BE-010 独立最小方案明确、P0 路线可由新会话恢复；暂停/授权归档经实际远端核验。停止：远端未知变化、角色/权限冲突、未同步、真实旧档风险或冻结规则冲突影响判定时停止受影响动作。

## 5. 当前状态与下一步

已批准产品优先原则与 S1 暂停；BE-010 最小必要方案由原专项动态台账追加归档。PM-004 持久指针尚未登记、制度候选未实施/独审/冻结/合并。P0 工程启动待单独授权；P1–P5 未授权。DeepSeek 本地暂停确认及未同步成果 UNKNOWN，不把远端暂停当作本机进程终止；请负责人通知。无生产测试/本地/真机运行（NOT_RUN）。本次仅规划与启动归档，后续每项任务按原 PM-002 规则明确授权。

## 6. 2026-12-12 15:41 Asia/Taipei · 持久指针登记及 P0 路线实例化（PM-004-OWNER-POINTER-01）

- 负责人原文：“确认上述授权，登记 PM-004 持久任务指针，并制定 P0 工程运行正式任务书及 Codex 完整执行提示词。优先运行现有游戏，不修改业务代码。”授权 GPT-6.2 主控仅在 main PROJECT_CONTEXT.md §5.0 追加 PM-004 指针；实际归档及远端 main ed38639f52bc5021d71756dedde7337d9567ddf4，单父 e91c378c6051a9a2974a8b537e51598c281bdb0d；重新读回验证仅增加一行任务指针，旧内容不变。入口登记基线 7236032696c584d869bd25a7c790d9f79c122329；本事件状态 STRATEGY_OWNER_APPROVED / POINTER_REGISTERED，覆盖 §5 旧 POINTER_PENDING 描述，但不代表制度候选实施、审核、冻结或生效。主控 GPT-6.2 档位/额度 UNKNOWN，不任命新治理实施者/独审者。
- P0 路线已实例化为 IF-PLAYABLE-P0（联调工程运行专项），规范分支 integration/if-playable-p0；唯一静态任务书 reports/integration/IF-PLAYABLE-P0/TASK.md，动态授权/状态唯一 EVENTS.md；实际启动归档 9cedd70c7c93832b86fcae9508ea0a23eabafce1（已核验远端，父 1df727d46759f5e0427a20c6e6f21c13722fa571），具体授权及接手门禁以 IF-PLAYABLE-P0-OWNER-STARTUP-01 为准。本节仅引用，不是该任务授权/状态总账，不代替该任务自己的 main 持久指针。P0 仅运行既有隔离场景、不修改业务代码；Codex 由负责人指定平台、实际模型尚待确认；P0 单独 main 指针尚待负责人明确授权及登记，执行尚未开始。保持 BE-010 S1 暂停，原冻结/业务代码、其他分支、PM-002 制度均不变；P1–P5 未授权。此次仅归档导航登记事实与路线引用，未开始 PM-004 制度实施或正式独审。


## 7. 2026-12-14 Asia/Taipei · 正式规范候选授权（PM-004-OWNER-POLICY-AUTH-01 / PM-004-ROLE-POLICY-01）

负责人原文（具体时分秒 UNKNOWN）：

> 授权主控 GPT-6.2 继续推进 PM-004，形成可玩版本优先、风险分级及 L1～L3 分级验收正式规范候选。
>
> 固定接手基线为 f3a8e4fa6cbace154a45115ba35cf90a2358ab33。
>
> 以 FE-UI-001 已归档分级验收草案 v0.1 为补充输入，完善 PM-004 原 G1～G5，新增 G6 分级验收及证据复用规则。
>
> 开发阶段以玩家体验、游戏内容及快速迭代为优先，不要求每次开发重复执行发行级全量验证。
>
> 授权主控在 docs/pm-004 完成正式候选、必要任务记录及 GitHub 同步与独立远端核验。
>
> 未同步关键治理变更 NONE。
>
> 不修改已冻结治理协议、产品代码、测试及历史验收结论。不授权正式独审、冻结、合并 main、创建 tag 或启动新业务开发。
>
> BE-010 继续暂停。

- 任务 PM-004 延续，不创建 PM-005。既有 TASK.md 是唯一动态记录及任务入口（沿用已登记权威路径，追加历史）；新增 POLICY.md 为规范候选唯一正文。§3 旧提案历史保留；本轮范围扩至 G6，不改变已批准产品策略、既有权限、PM-002 或其他任务结论。原候选制定者 UNASSIGNED → GPT-6.2（现主控及本轮规范设计/唯一写入者，实际模型自述 GPT-6.2；具体子档、宿主选型证据、实例标识、额度 UNKNOWN）；前期同一主控已完成启动规划，正式规范候选未完成。理由：本轮主要为规则整合、风险分层与证据复用语义设计，需要复杂判断；附带短事务归档由主控按明确授权执行，拆分给 DeepSeek 增加交接成本；无独立事务执行者，独审 UNASSIGNED。设计者不得担任本候选独审。未启动其他模型。
- 规范分支 docs/pm-004，固定接手 f3a8e4fa6cbace154a45115ba35cf90a2358ab33；main cffdf148d2693914326aba8696452d2f55058572，实际56 heads；主干 PROJECT_CONTEXT.md §5.0 已含 PM-004 指针（入口7236032696c584d869bd25a7c790d9f79c122329），无需新登记或 main 写入。补充输入 FE-UI-001 @82b483af38bfb80ff3e914a01440ab9105491c32 的 reports/frontend/FE-UI-001/TIERED_ACCEPTANCE_DRAFT.md（blob 71c6f2a7779f4546202b483f98c17c7f068b6e72）及其阶段接受事件；冻结 PM-002 协议、AGENTS、正式门禁不变。BE-009 归档 f152de61fd5a4adeba14991e5dc3489d92eb0105，FE-003 归档 1df727d46759f5e0427a20c6e6f21c13722fa571，BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 继续暂停；IF-PLAYABLE-P0 负责人通过、FE-UI-001 阶段接受以原专项记录为准。
- 本轮允许先追加本授权并提交/独立读回，再新增 POLICY.md 和 TASK.md 交付追加事件，仅上述两路径。验收：G1–G5 语义不降级；G6 有等级、任务影响分析、不可降级风险、证据复用前提与标注、实际报告与阶段裁决分离、长任务及角色管理；与 PM-002 §2–5 / AGENTS 一致，P0–P5 原路线与所有历史风险保留；以代表案例预审，不启动独审、业务测试或正式实施。正式候选应供后续独审，不因候选完成生效；审核范围建议限 G1–G6、权限与状态门禁、代表案例（§4 原三例及 G6 复用/构建隔离案例），不全仓重审。若实质冲突、远端漂移、身份/权限矛盾、同步失败停止并报告；归档失败 GITHUB_SYNC_PENDING。候选交付后停止，独审、最终裁决、冻结、main 合并、tag、新业务、BE-010 恢复须另行授权。主控本地/真机检查 NOT_RUN（直接远端归档），负责人本次未同步关键治理变更 NONE。
- 当前 PM-004_POLICY_CANDIDATE_AUTHORIZED，非制度生效。实际授权归档 SHA 及远端读回以 Git 历史与独立查询为准。


## 8. 2026-12-14 Asia/Taipei · 规范候选交付（PM-004-POLICY-CANDIDATE-DELIVERY-01）

- 授权 PM-004-OWNER-POLICY-AUTH-01 已正常单父提交 3be7a78f9bd371b07c52e61e862a74f5ae065488，独立远端读回 ref、parent 及 TASK.md blob d26c9a1d77444a134e4a7cb742d3e95187575025 一致后进入候选制作。实际模型 GPT-6.2，本轮规范设计/唯一归档者；子档/实例/额度 UNKNOWN，独审 UNASSIGNED。按原路径新增 [POLICY.md](POLICY.md)，原 TASK.md 仅追加，历史原文及 P0–P5 路线保留。候选实际 SHA 以独立读回及 Git 引入历史为准，不自引用。
- 规范内容 G1～G5 延续玩家风险六问、A/B/C 分类、两轮简化评估、测试版本/数据隔离、最小交付；G6 新增 L1～L3、任务前风险分析、相关重大风险升级、证据复用四项条件、REUSED_EVIDENCE 非本轮 PASS、耗时/检查点。区分 L3 重大风险专项与真正发行的全平台发布门禁，避免尚未发行的局部高风险变更被无关发布测试阻塞；不能削减相关风险及已承诺必验。G1–G6 为未生效候选，未改 PM-002 协议或已有冻结条款，不新增项目状态枚举。
- 主控文本预审（设计者自查，不是独立审核、不运行游戏或构建）：对照实际 main AGENTS、PROJECT_CONTEXT、PM-002 GOVERNANCE_PROTOCOL §2–5 / FROZEN_BASELINE、原 PM-004 TASK §3–4 与 FE-UI-001 草案 v0.1，权限/冻结/独审/同步门禁保留。建议独审限定下表与相容性及候选 diff，不重审全部历史、不新增验证器。实际独审 NOT_RUN，以下为规则案例的预期判读，不是已执行的业务测试或独审 PASS。

| 案例 | 预期判读与证据范围 |
|---|---|
| C01 正常路径丢档、重复收益或其他 A 类玩家风险 | 停止、实证及升级；禁止以低频、轮次或 L1/L2 豁免；修复或合法安全隔离后按授权复验 |
| C02 尚未启用广告 | 显式不可用、无伪奖励且正常可玩；保留广告 NOT_RUN/延期；启用前实际验证，不恢复 BE-010 |
| C03 模型证明/验证器证据缺口 | 与生产事故分开；判断真实风险，不能冒称事故或 PASS，涉及必验/可信风险则阻塞 |
| C04 连续两轮未收口 | 主控提出四方案/最小验收，负责人裁决；无自动放行 |
| C05 局部 UI 文案、冻结 BE-009 输入匹配 | L1 + 实际受影响验证；满足全部条件并预先授权可标 REUSED_EVIDENCE；不得冒充新全量测试，输入漂移则复验 |
| C06 FE-UI-001 D 旧目标失败及负责人阶段接受 | 原六目标 FAIL/gate 6/7 不变、批准延期仅本阶段；新任务预先定范围，不回写历史门禁 |
| C07 正式运行时绑定或构建信任变更 | 按风险 L2 加相关 L3 专项或 L3；实际受影响完整来源/隔离、数据/平台边界；不以 dev 包替代正式运行，不把非发行任务升级为无关全平台发行 |
| C08 独审/冻结/合并与角色边界 | 设计者不能独审；候选及等级不授予实施；后续独审、裁决、冻结、合并分别授权；旧制度有效 |

- 项目事实引用（不复制原权威）：main cffdf148d2693914326aba8696452d2f55058572 的 PM-004 指针已登记；FE-UI-001 82b483af38bfb80ff3e914a01440ab9105491c32 仅阶段性接受、原工程 REWORK_REQUIRED/FAIL 保留；IF-PLAYABLE-P0 原专项通过；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 继续暂停。后续 P1 最小真实内容与成长、P2 正式内容/运行时装配顺序沿用原路线，只作规划，未启动。未授权新业务/测试/真机/正式独审/冻结/main 合并/tag/发行。
- 交付目标状态 PM-004_POLICY_READY_FOR_REVIEW（候选待负责人另行指定独审者及范围；不表示独审 PASS 或制度生效）。本次归档仅 TASK.md 追加与 POLICY.md 新增，实际远端 SHA/差异/同步结果由独立读回核验；若失败 GITHUB_SYNC_PENDING，停止后续依赖动作。主控本地工作区 NOT_RUN，负责人当次确认未同步关键治理变更 NONE；完成归档后停止。


## 9. 2026-12-14 Asia/Taipei · 独立审核授权（PM-004-OWNER-INDEPENDENT-REVIEW-AUTH-01 / PM-004-ROLE-INDEPENDENT-REVIEW-01）

负责人原文（具体时分秒 UNKNOWN）：

> 授权 Gemini Neon High 担任 PM-004 正式规范候选独立审核者。
>
> 固定审核候选为 0154778cddcf0d875509d2b2367b2a90e606dcaa。
>
> 审核范围仅限 POLICY.md 的 G1～G6、与现行 PM-002 及 AGENTS 的相容性、TASK.md 中 C01～C08 代表案例、授权与状态边界及实际候选差异。
>
> 不进行全仓历史重审，不执行游戏构建或历史业务回归，不新增验证器，不修改候选。
>
> 实际模型及会话接手时核验，独立性必须符合现行治理要求。
>
> 授权主控制定简洁独立审核任务书、完成授权归档及提供完整审核提示词。
>
> 未同步关键治理变更 NONE。
>
> 不授权冻结、合并 main、创建 tag、启动业务开发或恢复 BE-010。

- 原独审 UNASSIGNED → 负责人指定 Gemini Neon High，实际宿主/模型选型/会话/档位/额度 UNKNOWN，接手核验；既往 UI 实现经历不等于参与本规范，需核实本候选实际参与历史，不能默认独立。设计者 GPT-6.2（具体子档、会话、额度 UNKNOWN）不担任独审，本轮仅任务书及授权归档，完成后停止写入。审核性质为文本规则、风险/权限逻辑与反例审查，需要分析，非纯事务，故不分配 DeepSeek。附带短事务由主控按明确授权完成以免交接成本。正式审核 NOT_RUN。
- 规范分支 docs/pm-004，固定候选/归档前实际 HEAD 0154778cddcf0d875509d2b2367b2a90e606dcaa；候选 POLICY.md blob 86a831e0ee9e4f8c382b4d06ce1073b819f1b69c、TASK.md blob df4c0b7ce7ec230dd5ea64b0d6645459bd9f8589。前基线 f3a8e4fa6cbace154a45115ba35cf90a2358ab33 至固定候选实核两路径（POLICY 新增/TASK 追加，零删除）。main cffdf148d2693914326aba8696452d2f55058572，56 heads，持久指针在 main；PM-002/AGENTS 固定对象见 [INDEPENDENT_REVIEW_TASK.md](INDEPENDENT_REVIEW_TASK.md)；FE-UI-001 82b483af38bfb80ff3e914a01440ab9105491c32，BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 暂停。负责人当次确认未同步关键治理变更 NONE。主控本机 NOT_RUN。
- 允许范围/验收/停止详见 [INDEPENDENT_REVIEW_TASK.md](INDEPENDENT_REVIEW_TASK.md)。授权仅覆盖固定候选独审；本事件替代 §8 独审待授权状态，不改变候选与其他禁止。若实际具在线 GitHub 能力，经接手核验后审核者仅写本专项 TASK.md 追加接手/交付及新 INDEPENDENT_REVIEW_REPORT.md，正常提交、推送、读回，接手归档通过方正式审核。主控只负责本次授权归档，不推定后续代归档权限。离线只读例外须负责人另行明确预授权代归档人/路径、确认实际选型及交接并远端读回后才正式开始；既有他项授权不可挪用。本轮未选择/预授权离线代归档者；不要求离线包。身份/独立性/权限不符、基线漂移、材料或归档门禁不满足，停受影响操作，按 PM-002 报告。
- 当前 PM-004_POLICY_INDEPENDENT_REVIEW_AUTHORIZED / HANDOFF_PENDING。审核候选已完成、实际审核与接手未执行，制度 CANDIDATE/NOT_EFFECTIVE。仅新增 INDEPENDENT_REVIEW_TASK.md 与本 TASK.md 追加；同步以实际独立读回为准，失败 GITHUB_SYNC_PENDING；正式独审交付后主控预审及负责人裁决、冻结、main 合并、tag、新业务及恢复 BE-010 均须另行授权。


## 10. 2026-12-14 15:13 Asia/Taipei · 独立审核接手核验（PM-004-INDEPENDENT-REVIEW-HANDOFF-01）

- 事件 ID：`PM-004-INDEPENDENT-REVIEW-HANDOFF-01`；任务 ID：`PM-004`；类型：独立审核角色接手与在线门禁归档；前序事件：`PM-004-OWNER-INDEPENDENT-REVIEW-AUTH-01` / `PM-004-ROLE-INDEPENDENT-REVIEW-01`。
- 角色与身份双层核验：原独审 `UNASSIGNED` → 新独审 `Gemini 4 Neon (High)`（事前指定 `Gemini Neon High`；模型自述 `Gemini 4 Neon (High)`；实际平台选型证据：Antigravity IDE 宿主运行配置 `Model Selection = Gemini 4 Neon (High)`；宿主 `Antigravity (Windows)`；会话 ID `27431165-8131-464d-9c31-8b8a2762ef26`；额度 `UNKNOWN`）。身份与指定模型一致。
- 独立性声明：本会话未参与 PM-004 固定审核候选 `0154778cddcf0d875509d2b2367b2a90e606dcaa`（`POLICY.md` blob `86a831e0ee9e4f8c382b4d06ce1073b819f1b69c`）及补充输入 `FE-UI-001/TIERED_ACCEPTANCE_DRAFT.md`（均由主控 GPT-6.2 起草）的任何实质设计、实现或修改。既往 Gemini 参与 FE-UI-001 UI 实现的事实单列记录，不构成参与本 PM-004 规范候选，符合 PM-002 §2 独立性要求。
- 授权、基线与当次确认核验：依据 `PM-004-OWNER-INDEPENDENT-REVIEW-AUTH-01` / `PM-004-ROLE-INDEPENDENT-REVIEW-01` 与 [INDEPENDENT_REVIEW_TASK.md](INDEPENDENT_REVIEW_TASK.md)。已实际核验远端 `origin` 56 heads；规范分支 `docs/pm-004` 写前远端 HEAD `0d427b705183493dc7b79c8fec67fd6a3f23ddca`；固定审核候选 `0154778cddcf0d875509d2b2367b2a90e606dcaa`（`POLICY.md` blob `86a831e0ee9e4f8c382b4d06ce1073b819f1b69c`，候选 `TASK.md` blob `df4c0b7ce7ec230dd5ea64b0d6645459bd9f8589`）；候选前基线 `f3a8e4fa6cbace154a45115ba35cf90a2358ab33`；正式 `main` `cffdf148d2693914326aba8696452d2f55058572`（`PROJECT_CONTEXT.md` blob `be47f4e33147f8726df903d9575c4880d31409f8`、`AGENTS.md` blob `7df50f6c47bc30f1f20ee1bf48b733ec4b1dc360`、`PM-002/GOVERNANCE_PROTOCOL.md` blob `f21c65aba54f8b405b6f7fd2e969926d7bdee226`、`PM-002/FROZEN_BASELINE.md` blob `ffe0526e314f093a466b95b5da81189696349fe5`）；FE-UI-001 阶段接受归档 `82b483af38bfb80ff3e914a01440ab9105491c32`（`TIERED_ACCEPTANCE_DRAFT.md` blob `71c6f2a7779f4546202b483f98c17c7f068b6e72`）；BE-010 暂停基线 `3337c9303d2f4107d13264f8287f83fd6443ceda`。负责人当次确认未同步关键治理变更 `NONE`。其他本地任务工作区未修改、未切换（仅使用隔离临时 worktree 归档；业务代码/构建/真机 `NOT_RUN`）。
- 范围与门禁：本提交仅追加 `reports/project-governance/PM-004/TASK.md` 接手事件，不改候选、不改历史。待本提交正常单父推送并独立读回远端通过后，进入 G1～G6、C01～C08、PM-002/AGENTS 相容性及候选差异的正式独立审核并交付 `INDEPENDENT_REVIEW_REPORT.md`。当前状态：`PM-004_POLICY_INDEPENDENT_REVIEW_HANDOFF_ARCHIVED`（正式审核交付尚未归档）。


## 11. 2026-12-14 15:15 Asia/Taipei · 独立审核交付（PM-004-INDEPENDENT-REVIEW-DELIVERY-01）

- 事件 ID：`PM-004-INDEPENDENT-REVIEW-DELIVERY-01`；任务 ID：`PM-004`；类型：独立审核报告交付；前序事件：`PM-004-INDEPENDENT-REVIEW-HANDOFF-01`（已核验远端接手提交 `d16a0ee72cec4411405792c83bb0e4b60f8c94b5`）。
- 审核者与身份：`Gemini 4 Neon (High)`（事前指定 `Gemini Neon High`；宿主 `Antigravity (Windows)`；平台设置 `Model Selection = Gemini 4 Neon (High)`；会话 `27431165-8131-464d-9c31-8b8a2762ef26`；额度 `UNKNOWN`；独立性核验通过，未参与本候选及补充草案的实质设计/实现/修改）。
- 固定审核对象：候选 `0154778cddcf0d875509d2b2367b2a90e606dcaa`（`POLICY.md` blob `86a831e0ee9e4f8c382b4d06ce1073b819f1b69c`，候选 `TASK.md` blob `df4c0b7ce7ec230dd5ea64b0d6645459bd9f8589`）；前基线 `f3a8e4fa6cbace154a45115ba35cf90a2358ab33`；授权归档 `0d427b705183493dc7b79c8fec67fd6a3f23ddca`；正式 `main` `cffdf148d2693914326aba8696452d2f55058572`（56 heads）；`FE-UI-001` `82b483af38bfb80ff3e914a01440ab9105491c32`；`BE-010` `3337c9303d2f4107d13264f8287f83fd6443ceda` 继续暂停。
- 审核交付与结论：新增 [INDEPENDENT_REVIEW_REPORT.md](INDEPENDENT_REVIEW_REPORT.md)。最终独立审核裁决：**`PM-004_POLICY_INDEPENDENT_REVIEW_REWORK_REQUIRED`**。
  - 通过项：G1、G2、G3、G4、G6，案例 C01～C07，以及实际候选 Git 差异核验（仅 `POLICY.md` 新增与 `TASK.md` 零删除追加、`POLICY.md` blob 零漂移）。
  - 唯一阻断缺陷：`PM-004-IR-01`（G5 第 2 段将 Gemini 与 UI/表现层永久硬绑定为“不由其他模型代写；其余模型按实际任务动态分配”，与冻结 `PM-002 §2`、`AGENTS.md`、`DECISION_LEDGER.md DL-MOD-002` 实质冲突；同步影响 C08 角色边界），建议 1 句最小修订为“当前阶段优先分配 Gemini、未获负责人明确授权不得代写，受额度/可用性/独立性冲突或负责人调整时按 PM-002 §2 与 AGENTS.md 动态分配”。
  - 非阻断观察 3 项：`PM-004-IR-OBS-01`（`PM-002 §4.5` 冻结升格机械白名单与文首现时态表述）、`PM-004-IR-OBS-02`（G6.2 昂贵套件重跑决定主语清晰度）、`PM-004-IR-OBS-03`（G6.2 示例文件数/套件数时效）。
- 归档边界与停止：本次提交仅新增 `reports/project-governance/PM-004/INDEPENDENT_REVIEW_REPORT.md` 与追加本 `TASK.md` 交付事件；不修改 `POLICY.md`、不修改冻结协议/业务代码/测试/配置/历史报告；无构建/业务回归/真机运行（`NOT_RUN`）；不宣布 `FINAL_PASS`/`FROZEN`/生效，不合并 `main`、不创建 tag、不启动其他业务或恢复 `BE-010`。实际提交 SHA 与远端 HEAD 以独立远端读回为准，同步失败则标记 `GITHUB_SYNC_PENDING`。交付并读回验证完成后立即停止，等待主控预审与项目负责人裁决。


## 12. 2026-12-14 Asia/Taipei · 负责人接受独审与 R1 授权（PM-004-OWNER-R1-AUTH-01 / PM-004-R1-ROLE-01）

负责人原文（具体时分秒 UNKNOWN）：

> 接受 PM-004 独立审核结论 PM-004_POLICY_INDEPENDENT_REVIEW_REWORK_REQUIRED。
>
> 授权 GPT-6.2 主控执行 PM-004-R1 最小定点修订，关闭 PM-004-IR-01，并一并处理 OBS-01～03 及接手 SHA 文字勘误。
>
> 固定接手基线为 422b71e9885c61482d732fe87de32fe4f62a986b。
>
> 保留现行动态模型分配规则，同时保持本人此前明确的 UI 开发授权底线。Gemini 不可用或额度不足时，暂停相关 UI 工作，不允许 Codex、DeepSeek 或其他未经明确授权的模型代为设计、实现及整改。
>
> 授权主控在 docs/pm-004 完成 R1 修订、必要记录、GitHub 同步及独立远端核验。
>
> 未同步关键治理变更 NONE。
>
> 不扩大整改范围，不修改 PM-002 冻结协议、AGENTS.md、历史审核原件、业务代码或测试。
>
> 本次不授权正式复审、冻结、合并 main、创建 tag、启动新业务或恢复 BE-010。

- 负责人接受原独审裁决（非 FINAL_PASS），固定原候选 0154778cddcf0d875509d2b2367b2a90e606dcaa，原报告 INDEPENDENT_REVIEW_REPORT.md blob ae6170eaee5414efa568a646096ac8ffa33a7b82 保持原样。原审核者 Gemini 4 Neon (High)，Antigravity (Windows)，会话 27431165-8131-464d-9c31-8b8a2762ef26，额度 UNKNOWN，已交付停止；独审授权仅针对原候选，不延伸至 R1。R1 规范修订角色 UNASSIGNED → GPT-6.2 主控（实际模型自述 GPT-6.2，子档/宿主/会话/额度 UNKNOWN），延续原规范设计者及本次唯一写入者；语义修订与权限判断需要分析，附带短事务直接归档以免另行 DeepSeek 交接。正式复审者 UNASSIGNED，设计者不得担任本候选独审；无其他模型启动。
- 固定接手与实际远端 HEAD 422b71e9885c61482d732fe87de32fe4f62a986b，main cffdf148d2693914326aba8696452d2f55058572，56 heads，PM-004 指针已登记；原独审接手 d16a0ee72cec4411405792c83bb0e4b60f8c94b5 与交付 422b71e9885c61482d732fe87de32fe4f62a986b 为正常单父链；候选 POLICY blob 86a831e0ee9e4f8c382b4d06ce1073b819f1b69c。原报告 §1、§2 对接手 SHA 的误写 d16a0ee72cec4411405792c8fec67fd6a3f23ddca 在本事件勘误：实际完整 SHA 为 d16a0ee72cec4411405792c83bb0e4b60f8c94b5（Git 真实父链及 TASK §11 核验一致），不改独审原件。FE-UI-001 82b483af38bfb80ff3e914a01440ab9105491c32；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 继续暂停。
- R1 仅允许先追加本 TASK.md 授权并提交、读回，再定点修改 POLICY.md 文首生效条件、G5 第2段、G6.2 末段及在 TASK.md 追加未来机械冻结白名单和交付证据。验收：IR-01 解除永久绑定歧义且负责人当前 UI 授权边界、暂停及另行授权归档门禁不削弱；OBS-01 条件式生效与可审核的最小升格白名单；OBS-02 主控提出且负责人批准重跑；OBS-03 数量为当前例子；SHA 勘误原报告不变。其他 G1–G4、G6.1/G6.3、复用四条件和既有历史逐字保留。只作设计者文本/差异自检，不宣称独审关闭或 PASS。候选完成即停止，正式复审、最终裁决、冻结、main 合并、tag、新业务、BE-010 恢复分别授权；不修改冻结协议、AGENTS、业务或测试。远端/授权/历史冲突或超范围立即停止，归档失败 GITHUB_SYNC_PENDING。主控直接远端操作，本地检查 NOT_RUN；负责人当次确认未同步关键治理变更 NONE。
- 当前 PM-004-R1_AUTHORIZED，原独审 REWORK_REQUIRED 历史保留，规范仍 CANDIDATE/NOT_EFFECTIVE。实际归档与远端读回 SHA 以 Git 查询为准。


## 13. 2026-12-14 Asia/Taipei · R1 定点修订交付（PM-004-R1-DELIVERY-01）

授权事件 PM-004-OWNER-R1-AUTH-01 已正常单父提交 6829c6c053d20111cabaad7eff0d11672b87ac8a（TASK.md blob 357ad2275967d2dc7c8502dc182d8a6317077dfb），独立远端读回 ref、parent 与权威文件一致后进入 R1。原始接手基线 422b71e9885c61482d732fe87de32fe4f62a986b，原固定独审候选 0154778cddcf0d875509d2b2367b2a90e606dcaa。设计/修订及本轮唯一写入者 GPT-6.2，实际子档/会话/额度 UNKNOWN；原独审 Gemini 已交付停止，新候选独审 UNASSIGNED。负责人当次确认未同步关键治理变更 NONE。

| 原问题 | R1 修订及设计者自查（非独审关闭结论） |
|---|---|
| PM-004-IR-01 | POLICY.md G5 第2段：明确全部模型逐任务动态分配；当前 UI/图像/美术/交互/表现层负责人授权边界不变；Gemini 不可用、额度不足或独审冲突暂停相关 UI 工作、报告，负责人另行明确角色调整与授权并归档读回后方可恢复；工程权限不构成接管权。禁止永久岗位绑定与无授权替代两者并存。 |
| PM-004-IR-OBS-01 | 文首改条件式生效，避免冻结时需要重写正文；本节定义后续机械升格最小白名单供独审，不执行冻结或 main 写入。 |
| PM-004-IR-OBS-02 | G6.2 昂贵套件是否重跑由主控预先提出并经负责人批准，执行者不能自行省略。 |
| PM-004-IR-OBS-03 | G6.2 160文件指纹及 R3 来源11项明确为当前示例，非固定数量。 |
| 原独审接手 SHA 误写 | §12 已勘误原报告 §1、§2；实际 d16a0ee72cec4411405792c83bb0e4b60f8c94b5。原审核报告 blob ae6170eaee5414efa568a646096ac8ffa33a7b82 不改。 |

文本自查：仅 POLICY.md 四个唯一匹配文本片段定点替换，逆转换逐字恢复原 POLICY blob 内容；G1–G4、G5 首段及 DeepSeek 优先、G6.1、G6.2 四项复用门禁及其余句子、G6.3 均不变。TASK.md 仅追加。C08 反例预期：Gemini 可用按当前授权执行；额度不足/不可用/独审冲突则停受影响 UI 工作，其他无依赖且获授权工作不连带阻断；不能仅凭工程协助或动态调度自行替代；负责人另行明确调整且归档核验后按新授权恢复，不自动改冻结规则。C05 反向预期：即便主控认为历史昂贵测试不必重跑，也必须由负责人事前批准任务书，复用前提不满足则复验或 BLOCKED；原任务书明定必验仍有效。均为设计者静态判读，正式复审 NOT_RUN，不宣称缺陷独立关闭。

### 后续机械冻结升格白名单（候选，须经 R1 独审及负责人单独授权）

依据现行 PM-002 §4.5，若固定 R1 候选正式独审通过、必要工程核验及负责人最终裁决与冻结授权完成，拟仅允许以下升格差异（本次不执行）：
- 本目录 POLICY.md 唯一独立状态行“状态展示：CANDIDATE”改为“状态展示：FROZEN”，除此一处枚举值外正文逐字节一致；升格逆转换与固定复审候选全文件逐字节核验。
- 本目录 TASK.md 仅追加实际授权、接手、复审、交付、裁决、冻结及核验事件，不改既有前缀；新增获单独授权的本专项复审任务书/原始复审报告/必要核验与收件记录，以及 FROZEN_BASELINE.md（指向实际固定审核候选、正式审核报告、负责人裁决与冻结授权、归档身份、保留事项及生效条件），原历史审核/证据保持原样。具体文件路径须在各阶段授权明确，非本白名单自动授权。
- 不修改 main 根导航、AGENTS.md、PM-002 冻结协议、业务、测试或其他任务材料；现有 main PROJECT_CONTEXT.md §5.0 PM-004 持久指针已登记，无需根文件状态升格。实际 main 合并须另行明确授权，先检查当时分支祖先关系及拟合并全差异，不覆盖较新的 main 导航/其他任务；若需要额外规范、根索引或冲突处理，停止并另行明确授权，实质规范变动须重新审核。不得自行假设可快进、创建 tag 或强制推送。
- 固定审核候选之后到拟冻结提交全量 diff 只允许经授权的上述记录与单一状态行变化。不得修改此前报告或以新状态掩盖未完成审核；无白名单外变化且实际远端 main 经授权合并并核验后方可声明全仓生效。冻结提交与候选、报告归档 HEAD 分别记录。

交付状态：PM-004-R1_READY_FOR_REVIEW（仅 R1 设计者自查完成、待负责人另行授权正式定点复审，不表示原 IR-01 已独立关闭）。建议复审范围限 IR-01、OBS-01～03、SHA 勘误、白名单、C08 与 C05 相关反向分支及完整差异零退化；原通过项保留，若发现新实质退化如实报告，不扩展全仓。实际候选 SHA 与远端读回以独立 Git 查询为准。本地检查、构建、业务回归、真机、正式复审均 NOT_RUN；BE-010 继续暂停；不冻结、不合并 main、不创建 tag、不启动新业务。完成本次两文档归档及远端核验后停止。


## 14. 2026-12-14 Asia/Taipei · R1 定点复审授权（PM-004-OWNER-R1-REVIEW-AUTH-01 / PM-004-R1-ROLE-REVIEW-01）

负责人原文（具体时分秒 UNKNOWN）：

> 授权 Gemini Neon High 继续担任 PM-004-R1 独立定点复审者，沿用原独审会话 27431165-8131-464d-9c31-8b8a2762ef26。
>
> 固定 R1 审核候选及接手基线为 8490c0fc482d15e302a58ea4a11422e6e6d05ebc。
>
> 复审范围仅限 PM-004-IR-01、OBS-01～03、接手 SHA 勘误、冻结升格白名单、C08、C05 相关反向分支及候选差异零退化核验。
>
> 保留原独审已通过的其他结论，不重新进行全量审核，不执行构建、业务回归或新增验证器。
>
> 保持本人当前 UI 开发授权底线及现行动态模型分配规则。
>
> 授权主控归档复审授权、制定简洁复审任务书并提供完整执行提示词。
>
> 未同步关键治理变更 NONE。
>
> 不授权修改候选、冻结、合并 main、创建 tag、启动新业务或恢复 BE-010。

- R1 独审 UNASSIGNED → 负责人指定 Gemini Neon High，沿用原独审会话 27431165-8131-464d-9c31-8b8a2762ef26；历史实际 Gemini 4 Neon (High)、Antigravity (Windows)，本次实际模型/会话/宿主/额度待接手核验，未知 UNKNOWN；须核实未参与 R1 实质设计/修改及独立性。原审核已完成，IR-01/OBS 待复审，原独审 REWORK_REQUIRED 与其他通过项保留。GPT-6.2 设计者仅本次任务书与授权归档唯一写入者（实际子档/会话/额度 UNKNOWN），归档后停止，不代替独审。文本规则与风险/权限逻辑复审需要判断，不分配 DeepSeek；附带短事务由主控按授权执行以免交接成本。正式复审 NOT_RUN。
- 固定接手及实际远端 HEAD 8490c0fc482d15e302a58ea4a11422e6e6d05ebc；POLICY blob d6efad33c2a79241e9a4820d9ecfc0c1e2275fad、TASK blob a2c6e0af8ff86ceef9de1fdfae7f1030138c4958。原独审交付 422b71e9885c61482d732fe87de32fe4f62a986b，原报告 blob ae6170eaee5414efa568a646096ac8ffa33a7b82；至 R1 实际两提交仅 POLICY 3行替换、TASK 51行追加零删除。正式 main cffdf148d2693914326aba8696452d2f55058572，实际56 heads，PM-004 持久指针有效；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 暂停。负责人本次确认未同步关键治理变更 NONE；主控本地 NOT_RUN。
- 范围/验收/停止：[R1_INDEPENDENT_REVIEW_TASK.md](R1_INDEPENDENT_REVIEW_TASK.md)；仅指定 R1 定点复审及差异核验，不能改候选或扩展历史回归。在线接手核验后审核者为唯一复审归档写入者，允许本专项 TASK.md 追加接手/交付及新增 R1_INDEPENDENT_REVIEW_REPORT.md，正常提交、非强推、独立读回，接手归档完成方开展正式复审。未预授权离线代归档人，在线失败按 PM-002 §4.4/5 停止受影响工作并报告，不自动继承其他任务代归档授权。后续负责人裁决、必要工程核验、冻结、main 合并、tag、新业务、恢复 BE-010 另行授权。
- 当前 PM-004-R1_INDEPENDENT_REVIEW_AUTHORIZED / HANDOFF_PENDING，规范仍 CANDIDATE/NOT_EFFECTIVE。只新增 R1_INDEPENDENT_REVIEW_TASK.md 与本 TASK.md 追加，实际归档 SHA/读回以 Git 核验为准，失败 GITHUB_SYNC_PENDING。


## 15. 2026-12-14 15:35 Asia/Taipei · R1 定点复审接手核验（PM-004-R1-REVIEW-HANDOFF-01）

- 事件 ID：`PM-004-R1-REVIEW-HANDOFF-01`；任务 ID：`PM-004-R1`；类型：R1 独立定点复审角色接手与在线门禁归档；前序事件：`PM-004-OWNER-R1-REVIEW-AUTH-01` / `PM-004-R1-ROLE-REVIEW-01`。
- 角色与身份双层核验：原 R1 独审 `UNASSIGNED` → 新 R1 独审 `Gemini 4 Neon (High)`（事前指定 `Gemini Neon High`；沿用原独审会话 `27431165-8131-464d-9c31-8b8a2762ef26`；模型自述 `Gemini 4 Neon (High)`；实际平台选型证据：Antigravity IDE 宿主运行配置 `Model Selection = Gemini 4 Neon (High)`；宿主 `Antigravity (Windows)`；额度 `UNKNOWN`）。身份与会话核验一致。
- 独立性声明：本会话未参与 R1 固定审核候选 `8490c0fc482d15e302a58ea4a11422e6e6d05ebc`（`POLICY.md` blob `d6efad33c2a79241e9a4820d9ecfc0c1e2275fad`）及 `TASK.md §12–13`（均由主控 GPT-6.2 起草修订）的任何实质设计、实施或修改。原首轮独审中提出缺陷与最小修订建议本身不等于参与 R1 实施，符合 `PM-002 §2` 独立性要求。
- 授权、基线与当次确认核验：依据 `PM-004-OWNER-R1-REVIEW-AUTH-01` / `PM-004-R1-ROLE-REVIEW-01` 与 [R1_INDEPENDENT_REVIEW_TASK.md](R1_INDEPENDENT_REVIEW_TASK.md)。已实际核验远端 `origin` 56 heads；规范分支 `docs/pm-004` 写前远端 HEAD `2f69acd40ae656b864396a123061758373f40cdd`；唯一 R1 固定审核候选 `8490c0fc482d15e302a58ea4a11422e6e6d05ebc`（`POLICY.md` blob `d6efad33c2a79241e9a4820d9ecfc0c1e2275fad`，R1 候选 `TASK.md` blob `a2c6e0af8ff86ceef9de1fdfae7f1030138c4958`）；R1 修订授权提交 `6829c6c053d20111cabaad7eff0d11672b87ac8a`；原独审候选 `0154778cddcf0d875509d2b2367b2a90e606dcaa`；原独审交付 `422b71e9885c61482d732fe87de32fe4f62a986b`（原报告 blob `ae6170eaee5414efa568a646096ac8ffa33a7b82` 保持不变）；正式 `main` `cffdf148d2693914326aba8696452d2f55058572`（PM-004 持久指针有效）；`BE-010` 暂停基线 `3337c9303d2f4107d13264f8287f83fd6443ceda`。负责人本次确认未同步关键治理变更 `NONE`。其他本地任务工作区未修改、未切换（仅使用隔离临时 worktree 归档；构建/业务回归/真机 `NOT_RUN`）。
- 范围与门禁：本提交仅追加 `reports/project-governance/PM-004/TASK.md` 接手事件，不改 R1 候选、不改原报告、不改历史。待本提交正常单父推送并独立读回远端通过后，开展 R01～R06 定点复审并交付 `R1_INDEPENDENT_REVIEW_REPORT.md`。当前状态：`PM-004-R1_INDEPENDENT_REVIEW_HANDOFF_ARCHIVED`。


## 16. 2026-12-14 15:37 Asia/Taipei · R1 定点复审交付（PM-004-R1-REVIEW-DELIVERY-01）

- 事件 ID：`PM-004-R1-REVIEW-DELIVERY-01`；任务 ID：`PM-004-R1`；类型：R1 独立定点复审报告交付；前序事件：`PM-004-R1-REVIEW-HANDOFF-01`（已核验远端接手提交 `649b203bbd9692322b9a6795131cf058b7223533`）。
- 复审者与身份：`Gemini 4 Neon (High)`（事前指定 `Gemini Neon High`；沿用原独审会话 `27431165-8131-464d-9c31-8b8a2762ef26`；宿主 `Antigravity (Windows)`；平台设置 `Model Selection = Gemini 4 Neon (High)`；额度 `UNKNOWN`；独立性核验通过，未参与 R1 候选的实质设计、实施或修改）。
- 固定复审对象：唯一 R1 固定审核候选 `8490c0fc482d15e302a58ea4a11422e6e6d05ebc`（`POLICY.md` blob `d6efad33c2a79241e9a4820d9ecfc0c1e2275fad`，R1 候选 `TASK.md` blob `a2c6e0af8ff86ceef9de1fdfae7f1030138c4958`）；复审授权归档 `2f69acd40ae656b864396a123061758373f40cdd`；原独审交付 `422b71e9885c61482d732fe87de32fe4f62a986b`（原报告 blob `ae6170eaee5414efa568a646096ac8ffa33a7b82` 不变）；正式 `main` `cffdf148d2693914326aba8696452d2f55058572`（56 heads）；`BE-010` `3337c9303d2f4107d13264f8287f83fd6443ceda` 继续暂停。
- 复审交付与结论：新增 [R1_INDEPENDENT_REVIEW_REPORT.md](R1_INDEPENDENT_REVIEW_REPORT.md)。最终独立复审裁决：**`PM-004-R1_INDEPENDENT_REVIEW_PASS`**。
  - R01～R06 全部 `STATIC_PASS`；原阻断缺陷 `PM-004-IR-01` 已独立关闭（`C08` 闭合）；`PM-004-IR-OBS-01`～`03` 已关闭；原独审接手 SHA 勘误与真实父链一致且原报告零修改；`422b71e9..8490c0fc` 两正常单父提交仅 `POLICY.md` 3 行替换与 `TASK.md` 51 行追加零删除，其余条款零退化。
  - 保留原首轮 `PM-004_POLICY_INDEPENDENT_REVIEW_REWORK_REQUIRED` 历史记录；无新阻断缺陷。
- 归档边界与停止：本次提交仅新增 `reports/project-governance/PM-004/R1_INDEPENDENT_REVIEW_REPORT.md` 与追加本 `TASK.md` 交付事件；不修改 R1 `POLICY.md`、不修改原独审报告、不修改冻结协议/业务/测试/配置；无构建/业务回归/真机运行（`NOT_RUN`）；不宣布 `FINAL_PASS`/`FROZEN`/生效，不合并 `main`、不创建 tag、不启动新业务或恢复 `BE-010`。实际提交 SHA 与远端 HEAD 以独立远端读回为准，同步失败则标记 `GITHUB_SYNC_PENDING`。交付、读回核验并清理隔离临时 worktree 后立即停止，等待主控预审与项目负责人裁决。


## 17. 2026-12-14 Asia/Taipei · 负责人最终裁决与冻结/合并授权（PM-004-OWNER-FINAL-PASS-01）（具体时分 UNKNOWN）

负责人原文：

> 接受 PM-004-R1_INDEPENDENT_REVIEW_PASS 及主控预审结论。
>
> 正式裁决 PM-004_FINAL_PASS，关闭 IR-01 及 OBS-01～03，保留原审核历史、SHA 勘误、全部 NOT_RUN 和已披露非阻断观察。不安排 R2。
>
> 固定审核候选：8490c0fc482d15e302a58ea4a11422e6e6d05ebc
>
> 固定复审交付及接手基线：32a7da6f529f58c3fcda6dcd1d7844b13d8ab67e
>
> 固定合并前 main：cffdf148d2693914326aba8696452d2f55058572
>
> 授权 GPT-6.2 主控完成最终裁决归档、冻结及合并任务书制定。
>
> 指定 DeepSeek 4.1 Flash 1017 为本次事务执行者，并分别授权：
>
> 1. 按已通过独审的机械升格白名单，完成 PM-004 正式冻结及必要工程核验。
> 2. 冻结核验通过后，将 PM-004 合规冻结成果正常合并至 main，保留 main 已有新增任务指针及双方提交历史。
> 3. 完成 GitHub 同步、独立远端读回及制度生效核验。
>
> 如发现基线漂移、合并冲突、白名单外差异或无法证明规范正文零漂移，停止受影响操作并报告主控。
>
> 未同步关键治理变更 NONE。
>
> 不修改规范实质正文、PM-002、AGENTS.md、业务代码、测试或历史审核原件。不执行游戏构建或历史业务回归。
>
> 不创建 tag，不启动新业务，不恢复 BE-010。

- 裁决与范围：接受 R1 独立复审 `PM-004-R1_INDEPENDENT_REVIEW_PASS`（复审报告 [R1_INDEPENDENT_REVIEW_REPORT.md](R1_INDEPENDENT_REVIEW_REPORT.md)，复审者 Gemini 4 Neon (High)，会话 27431165-8131-464d-9c31-8b8a2762ef26，额度 UNKNOWN）及主控预审结论；正式裁决 `PM-004_FINAL_PASS`；`PM-004-IR-01` 与 `PM-004-IR-OBS-01`～`03` 关闭；原首轮历史裁决 `PM-004_POLICY_INDEPENDENT_REVIEW_REWORK_REQUIRED`、原报告原件、接手 SHA 勘误、全部 `NOT_RUN` 与非阻断观察保留。不安排 R2。
- 固定对象：唯一 R1 审核候选 `8490c0fc482d15e302a58ea4a11422e6e6d05ebc`（`POLICY.md` blob `d6efad33c2a79241e9a4820d9ecfc0c1e2275fad`）；固定复审交付及接手基线 `32a7da6f529f58c3fcda6dcd1d7844b13d8ab67e`（分支写前 HEAD）；固定合并前 main `cffdf148d2693914326aba8696452d2f55058572`（56 heads，PM-004 持久指针已登记）；`BE-010` `3337c9303d2f4107d13264f8287f83fd6443ceda` 继续暂停。
- 角色：冻结/合并事务执行者 `DeepSeek 4.1 Flash 1017`（实际宿主登记 `DeepSeek-Flash`/内部键 dfmodel，Qoder CN Desktop 0.6.8，会话 `bbe44eec-f9fe-4e30-a7a2-6d73c2e25241`；「4.1/1017」子版本宿主未暴露 `UNKNOWN`；额度 `UNKNOWN`）。原设计者/修订者 GPT-6.2 主控获授权完成最终裁决归档、冻结及合并任务书制定；本事件为先归档的负责人裁决与职责边界（PM-002 §3：授权事件先远端归档后推进）。独立复审已完成，冻结与合并不改变审核独立性。负责人本次确认未同步关键治理变更 `NONE`。
- 授权边界：仅按 [§13 机械冻结升格白名单](#13-2026-12-14-asiatipei--r1-定点修订交付pm-004-r1-delivery-01) 执行冻结（`POLICY.md` 唯一状态行 `状态展示：CANDIDATE` → `状态展示：FROZEN`；`TASK.md` 仅追加合法事件；新增获授权 `FROZEN_BASELINE.md` 及必要核验记录），冻结核验通过后正常合并 `main` 并保留双方历史；不修改规范实质正文、`PM-002`、`AGENTS.md`、业务代码、测试或历史审核原件；不执行游戏构建或历史业务回归；不创建 tag、不启动新业务、不恢复 `BE-010`；基线漂移、合并冲突、白名单外差异或无法证明规范正文零漂移时停止受影响操作并报告主控。
- 当前状态：`PM-004_FINAL_PASS / FREEZE_AUTHORIZED`；规范仍 `CANDIDATE/NOT_EFFECTIVE`，直到冻结核验、`main` 合并及远端核验通过。`main` 合并前须复核当时分支祖先关系与拟合并全差异，不覆盖较新 `main` 导航或其他任务材料；失败标记 `GITHUB_SYNC_PENDING`。


## 18. 2026-12-14 Asia/Taipei · PM-004 正式冻结执行（PM-004-FROZEN-01）

- 事件 ID：`PM-004-FROZEN-01`；任务 ID：`PM-004`；类型：机械冻结升格（status-only promotion）；前序事件：`PM-004-OWNER-FINAL-PASS-01`（裁决与授权归档 `af59cf7f12af35984d4c4ba53f288b29c46d6c9c`，已独立远端读回）。
- 执行者与身份：负责人指定事务执行者 `DeepSeek 4.1 Flash 1017`（实际宿主登记 `DeepSeek-Flash`／内部键 dfmodel，Qoder CN Desktop 0.6.8，会话 `bbe44eec-f9fe-4e30-a7a2-6d73c2e25241`；「4.1/1017」子版本宿主未暴露 `UNKNOWN`；额度 `UNKNOWN`）。执行时远端 `docs/pm-004` HEAD `32a7da6f529f58c3fcda6dcd1d7844b13d8ab67e`；负责人同次裁决已授权 GPT-6.2 主控完成冻结及合并任务书制定，但执行时未存在独立任务书文件；执行者依据负责人明确授权（PM-002 §3 权限来源）与 §13 已批准白名单执行，并在此如实记录。独立复审关系不因冻结/合并不变。
- 授权与白名单核验：仅执行 §13 白名单差异——`POLICY.md` 唯一状态行 `状态展示：CANDIDATE` → `状态展示：FROZEN`（全文件唯一，1 处）；`TASK.md` 追加 §17/§18（既有前缀零修改）；新增 [FROZEN_BASELINE.md](FROZEN_BASELINE.md)。未修改 `main` 根导航、`AGENTS.md`、PM-002 协议、业务、测试、历史审核原件或其他任务材料。
- 静态工程核验：①逆转换（`FROZEN`→`CANDIDATE`）后 `POLICY.md` 与固定候选 blob `d6efad33c2a79241e9a4820d9ecfc0c1e2275fad` 逐字节一致（sha256 `adaebafeae50f11aabb60a67d00b718e2a767b7c638565327a0e9a03f06e8757`）；②原首轮报告 blob `ae6170ea...` 与 R1 复审报告 blob `e5b018b16785cb0f7580b1c7288e99a17a20b9be` 零修改；③固定候选至冻结提交全量 diff 仅含上述白名单项；④`docs/pm-004` 对 `main` 合并基 `e91c378c...` 的全部差异仅在 `reports/project-governance/PM-004/**`，未触及 `main` 较新根导航与其他任务指针，预期合并无冲突、无覆盖。未执行构建/业务回归/真机（`NOT_RUN`）。
- 保留事项：原首轮 `REWORK_REQUIRED` 历史、SHA 勘误、全部 `NOT_RUN` 与非阻断观察保留（详见 [FROZEN_BASELINE.md §5](FROZEN_BASELINE.md)）。`BE-010` 继续暂停。
- 当前状态：`PM-004_FROZEN / MAIN_MERGE_PENDING`；规范在分支内展示 `FROZEN`，全仓生效待 `main` 合并及远端核验（`PM-004-MERGE-VERIFIED-01`）。冻结提交以正常单父提交、非强推推送并独立读回；失败标记 `GITHUB_SYNC_PENDING` 并停止受影响操作。


## 19. 2026-12-14 Asia/Taipei · PM-004 合并与制度生效核验（PM-004-MERGE-VERIFIED-01）

- 事件 ID：`PM-004-MERGE-VERIFIED-01`；任务 ID：`PM-004`；类型：合规冻结成果合并与制度生效核验；前序事件：`PM-004-FROZEN-01`（冻结提交 `cd174928024bb7f5373afc8a7f88e4fd475a526e`，已独立远端读回）。
- 执行者与身份：`DeepSeek 4.1 Flash 1017`（实际宿主登记 `DeepSeek-Flash`，Qoder CN Desktop 0.6.8，会话 `bbe44eec-f9fe-4e30-a7a2-6d73c2e25241`；「4.1/1017」子版本 `UNKNOWN`；额度 `UNKNOWN`）。负责人同次裁决授权执行合并与生效核验。
- 合并前核验（实际执行）：①固定合并前 main 经 ff-only 同步至 `cffdf148d2693914326aba8696452d2f55058572`（与裁决一致）；②`main` 与 `docs/pm-004` 合并基 `e91c378c6051a9a2974a8b537e51598c281bdb0d`，分支侧三点差异仅 7 个 `reports/project-governance/PM-004/**` 文件（全部新增），对 main 既有文件零删除、零修改；`git merge-tree` 试运行无冲突（写入树 `68c939f2...`）；③main 较新根导航、状态/计划/决策台账、其他任务指针均不在分支差异内。
- 正常合并（非强制、保留双方历史）：合并提交 `1c2c1f9d21506a87638a355d122db61968a22d85`，父提交为 `cffdf148d2693914326aba8696452d2f55058572`（main）与 `cd174928024bb7f5373afc8a7f88e4fd475a526e`（冻结）。`git push origin main` 非强推成功（`cffdf14..1c2c1f9`）。
- 独立远端读回与生效核验：远端 main 读回 `1c2c1f9d21506a87638a355d122db61968a22d85`，父链一致；冻结提交 `cd17492...` 为 main 祖先；main 上 `POLICY.md` blob `8e92deffc3ede6a5133571909fc407c645c6be75` 与分支冻结一致，逆转换（`FROZEN`→`CANDIDATE`）后与固定候选 blob `d6efad33...` 逐字节一致；main 对 `cffdf148` 的全部差异仅上述 7 个 PM-004 文件；`AGENTS.md`、`PROJECT_CONTEXT.md`（含 §5.0 PM-004 持久指针）、`DECISIONS.md`、`ISSUES.md`、`DEVELOPMENT_STATUS.md`、`DEVELOPMENT_PLAN.md`、根构建/锁文件、PM-002 协议与冻结记录 blob 全部与 `cffdf148` 一致；业务/测试/docs 差异 0；未创建任何 tag（远端 tag 列表无 PM-004 相关项）；`BE-010` `3337c930...` 未变。据此 **PM-004 制度正式生效**（`PM-004_FROZEN / EFFECTIVE`），满足 PM-002 §4.5 与 `POLICY.md` 文首生效条件。
- 本事件提交（追加本 §19）随后以同一规范分支正常单父提交、非强推推送并再次合并至 main（第二次正常合并，保留双方历史）；最终 main HEAD 与本事件提交 SHA 以独立远端读回及交付记录为准。失败则标记 `GITHUB_SYNC_PENDING` 并停止受影响操作。
- 保留事项：原首轮 `REWORK_REQUIRED` 历史、SHA 勘误、全部 `NOT_RUN`、非阻断观察及 [FROZEN_BASELINE.md §5](FROZEN_BASELINE.md) 所列项不变；未执行构建/业务回归/真机；未启动新业务；`BE-010` 继续暂停。


## 20. 2026-12-14 Asia/Taipei · 负责人确认生效及收尾（PM-004-OWNER-CLOSEOUT-01）

负责人本次直接确认原文（具体时分秒 UNKNOWN）：

> 确认 PM-004 负责人授权真实有效，接受正式冻结及制度生效结果，保留已披露的流程偏差。
>
> 授权 GPT-6.2 主控完成收尾归档，并启动 P1 最小真实内容与成长体系设计，暂不授权代码实施。
>
> BE-010 继续暂停。

- 主控 GPT-6.2 独立复核实际 main 0035a9855e0830bfbe553b2bf7391dbdd7f38a0d、规范分支 ee8d0bf552ae0b12073c31bfcefc55dacfc17230、冻结 cd174928024bb7f5373afc8a7f88e4fd475a526e、固定审核候选 8490c0fc482d15e302a58ea4a11422e6e6d05ebc 及双父合并历史；冻结 POLICY blob 8e92deffc3ede6a5133571909fc407c645c6be75 唯一状态行逆转换与候选内容完全一致，原独审 ae6170eaee5414efa568a646096ac8ffa33a7b82 和 R1 复审 e5b018b16785cb0f7580b1c7288e99a17a20b9be 原件不变；合并前 main 至实际 main 仅新增7个本专项文档，既有 PROJECT_CONTEXT 指针不变。负责人明确确认 §17 授权原文真实有效并接受生效结果。保留 §18 已披露的执行前未形成独立主控冻结/合并任务书、归档与交接顺序偏差；不追溯补造、不重新审核/冻结/合并，不将本次接受视为未来跳过任务书或接手门禁的先例。DeepSeek 宿主实际 DeepSeek-Flash，子版本及额度 UNKNOWN，已报告停止，主控未检查其本机。Gemini 复审结束。PM-004_FINAL_PASS / FROZEN / EFFECTIVE / CLOSEOUT；所有历史裁决、NOT_RUN、观察、延期及未关闭事项保留。
- 本次仅追加本 TASK.md 作为规范分支唯一权威收尾事件，主控明确获授权直接执行短事务以避免额外交接；不修改 POLICY、冻结原件或 main（已生效 main 仍可经现有持久指针恢复本最新事件），不创建 tag。本次独立读回以 Git 历史为准；无已知未同步关键治理变更之外推，不将未核查本地状态冒称已核查。
- P1 仅授权主控产品规则/最小真实内容与成长体系设计，非代码实施、非正式配置改动、非冻结/独审/合并授权。拟独立设计任务入口及固定依赖按 PM-002 与当前 PM-004 制定，具体内容待负责人确认；不得将本事件当作新业务实现任务书。BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 继续暂停。


## 21. 2026-12-17 Asia/Shanghai · PM-004 调度补充候选登记（PM-004-DISPATCH-ADDENDUM-CANDIDATE-01）

- 负责人在主控对话提出项目设定第 9 节调度补充，GitHub 对应 PM-004 G5。于 2026-12-17 13:21:02 +08 回复「确认 NONE，授权候选归档」；自 `87e9d80cea5afb18489f2175b4a85d0019a1acca` 至本次接手未同步事项 `NONE`。
- 唯一写入者为 OpenAI Dot（当前主控对话，直接使用 GitHub 连接器；底层模型、实例及额度未核实，记 `UNKNOWN`）。白名单：新增 [DISPATCH_ADDENDUM_CANDIDATE.md](DISPATCH_ADDENDUM_CANDIDATE.md)，仅在本 TASK.md 末尾追加本事件和索引。
- 本分支候选归档前实际 HEAD 为 `87e9d80cea5afb18489f2175b4a85d0019a1acca`，main 核验点为 `0aa69bb6def04c666a94092d2dec12091864bca7`。候选所在提交由本事件的 Git 历史定位。未修改冻结 POLICY.md、main、历史审核原件或业务文件；未建枝、未运行工程、未冻结或合并。候选尚未生效，独立审核人未任命，下一步等待负责人单独授权独立审核。

## 22. 2026-12-17 Asia/Shanghai · PM-004 调度补充独审任命（PM-004-DISPATCH-ADDENDUM-REVIEW-AUTH-01）

- **负责人授权。** 2026-12-17 13:22:32 +08，负责人在主控对话对本轮问题回复「确认 NONE，授权任命与登记」；自 `32b21a9cc152485bd570d02d7f4de79b84e00520` 至主控本次登记接手未同步事项 `NONE`。当前 OpenAI Dot 为本笔唯一写入者，经 GitHub 连接器仅追加本事件；底层模型、实例和额度未核实，记 `UNKNOWN`。
- **任命与固定候选。** 负责人指定未参与本候选起草或改动的 Gemini 4 Neon（High）作限定范围的只读独审。候选固定于 `32b21a9cc152485bd570d02d7f4de79b84e00520` 的 [DISPATCH_ADDENDUM_CANDIDATE.md](DISPATCH_ADDENDUM_CANDIDATE.md)，blob `a841ec41ac42eef210c5e5293a8c19b2e08ff608`；对照冻结 POLICY.md blob `8e92deffc3ede6a5133571909fc407c645c6be75`、治理 main `0aa69bb6def04c666a94092d2dec12091864bca7`。实际选型、独立性、额度、材料及审核者自授权归档后实际 HEAD 起的当次交接待开审核实，未核实不启动；主控本轮的 NONE 不替代 Gemini 交接。
- **限定范围。** 仅查项目设定第 9 节补充所定义的小型事务主控直办、须用其他执行者时的 DeepSeek 优先及分流边界，以及 PM-004 G5、PM-002 §2–5 的授权、唯一写入者、固定基线、文件所有权、独立审核、正常提交及远端读回是否完整保留；检查连续会话避免重复确认与当次交接门禁是否兼容，不扩大到工程或业务验收。只读交原始报告即停，不代负责人裁决。
- **停点。** 本事件生效以正常提交和远端读回为准；仅登记任命，不代开审、不授权写入尚未出具的报告，不改候选、冻结规范、main 或业务，不建枝、不运行工程、不冻结或合并。候选仍未生效。

## 23. 2026-12-17 Asia/Shanghai · PM-004 调度补充独审归档及负责人接受（PM-004-DISPATCH-ADDENDUM-OWNER-ACCEPT-01）

- **当次确认与执行者。** 负责人于 2026-12-17 13:44:10 +08 回复「确认 NONE，归档并接受候选」。确认自 `ff3ab89c6898057e70ff5e3860895dc2e407649f` 至本次接手未同步事项 `NONE`；本次唯一写入者为 OpenAI Dot（当前主控对话，直接通过 GitHub 连接器；底层模型、实例、额度未核实，记 `UNKNOWN`）。仅新增报告、追加本台账事件。
- **独审归档。** [Gemini 4 Neon（High）在线只读独立审核报告](DISPATCH_ADDENDUM_INDEPENDENT_REVIEW.md)，blob `c95e9924f5aae55c6f8e8ee302b88320b0580c51`。按附件正式标题起至末尾原样归档正文，不包含工具输出和标题前导语；引用 PM-004-DISPATCH-ADDENDUM-REVIEW-AUTH-01。报告注明独立性、在线开审核验及审核者本次交接 NONE；结果「可提交裁决」，零阻断、四项非阻断，构建、测试及未执行项继续为 `NOT_RUN`。
- **负责人裁决。** 接受固定候选 `32b21a9cc152485bd570d02d7f4de79b84e00520` 的 [调度补充候选](DISPATCH_ADDENDUM_CANDIDATE.md)（blob `a841ec41ac42eef210c5e5293a8c19b2e08ff608`）及报告四项非阻断观察：NB-01 冻结升格白名单尚未定义；NB-02 保留负责人确认后续型号的弹性；NB-03 连续会话不重复确认不免写前核验、远端独立读回及必要重新交接；NB-04 保留完整 UI 授权边界和 GitHub 权威口径。不退回返修；冻结路径尚待单独授权，不在本轮推断升格白名单。
- **状态与边界。** 已接受候选不等于生效。未授权冻结、合并、改候选、改冻结规范或 main，未建枝、未运行工程或启动任何业务。仅在 `docs/pm-004` 以 `ff3ab89c6898057e70ff5e3860895dc2e407649f` 为唯一父提交正常提交，非强制更新并远端读回。下一步停待负责人另批冻结及其路径；合并和生效另行核验和授权。

## 24. 2026-12-17 Asia/Shanghai · PM-004 调度补充零改动冻结（PM-004-DISPATCH-ADDENDUM-FROZEN-01）

- **授权及交接。** 负责人在 13:46:25 +08 回复「确认 NONE，授权零改动冻结」，确认自 `d35e210f523866ed68a12030dd8e460d80dbaca3` 至当次接手未同步事项 `NONE`。实际唯一写入者 OpenAI Dot（GitHub 连接器；实际底层模型、实例及额度 UNKNOWN）。
- **冻结依据与方式。** 固定候选 `32b21a9cc152485bd570d02d7f4de79b84e00520` / blob `a841ec41ac42eef210c5e5293a8c19b2e08ff608`，依 Gemini 独审原文和 §23 负责人接受（`d35e210f523866ed68a12030dd8e460d80dbaca3`）进行零改动冻结。新增 [DISPATCH_ADDENDUM_FROZEN_BASELINE.md](DISPATCH_ADDENDUM_FROZEN_BASELINE.md) 并仅追加本索引；原候选、报告与 POLICY.md 均不变，不作文本升格。四项非阻断观察原样保留。
- **停点。** 仅在 `docs/pm-004` 完成正常非强制提交并独立远端读回；冻结提交以实际 Git 历史为准。不改 main、不合并、不宣布生效、不运行工程或开启业务。合并须负责人另行授权。

## 25. 2026-12-17 Asia/Shanghai · PM-004 调度补充主干合并及生效核验（PM-004-DISPATCH-ADDENDUM-MERGE-VERIFIED-01）

- **负责人授权。** 2026-12-17 13:47:40 +08 回复「确认 NONE，授权合并并登记」，确认自 `main@0aa69bb6def04c666a94092d2dec12091864bca7` 及 `docs/pm-004@2b1da03d2d6dc909c8ca02744721411541be34ea` 至本次接手均无未同步事项。唯一写入者为 OpenAI Dot（当前主控对话，GitHub 连接器；底层模型、实例、额度 UNKNOWN），仅合并已冻结的四份治理文档，并在主干追加本次读回记录。
- **实际合并与读回。** 合并提交 `021d53087b58a0ad72a4c5859c14b261fa340b04`，保留原 main 与冻结分支两条父链，以正常非强制方式更新 main，并独立读回两条祖先关系。相对合并前 main，只引入 [固定候选](DISPATCH_ADDENDUM_CANDIDATE.md)、[独审报告](DISPATCH_ADDENDUM_INDEPENDENT_REVIEW.md)、[冻结记录](DISPATCH_ADDENDUM_FROZEN_BASELINE.md) 和本 TASK.md 的既有治理追加内容；四文件与冻结分支 blob 一致，冻结 POLICY.md blob `8e92deffc3ede6a5133571909fc407c645c6be75` 未改，未覆盖 main 其他内容。规范分支仍指向 `2b1da03d2d6dc909c8ca02744721411541be34ea`。
- **生效裁定。** 经负责人接受、零改动冻结、另行授权正常合并及独立主干读回，PM-004 G5 调度补充已在主干生效。已审正文 blob `a841ec41ac42eef210c5e5293a8c19b2e08ff608` 及原文件名、标题完全保留；原文中的「候选／尚未生效」是起草历史字样，当前生效状态以本记录和实际主干为准。与既有冻结 G5 并读，其授权、验收及所有权边界不变。NB-01 至 NB-04 保留；本轮未运行工程、未改业务，也未授权任何实施、测试、正式契约映射或冻结其他任务。本登记自身提交以实际远端历史定位。

## 26. 2026-12-29 Asia/Taipei · 日常开发与验收工具调试手册（PM-004-DEBUG-GUIDE-01）

- 负责人在本次主控会话确认三级排错方案并要求“可以，把优化后的日常开发和验收工具调试流程更新到git上，避免后续重复”。由当前主控 Codex 负责本次文档整理与同步，具体档位、额度 UNKNOWN。规范分支 `docs/pm-004` 原头 `2b1da03d2d6dc909c8ca02744721411541be34ea`，以已包含该提交及 §25 的 `main@3845f911eab7eb7ee9e1163aa9ce63c12786900e` 为文档基线。
- 后续任务编写 G6.3 重试、超时与停报条款时，直接引用[日常开发与验收工具调试手册](DEVELOPMENT_AND_ACCEPTANCE_DEBUGGING.md) §1 模板。将只读纠错、隔离工具调试、产品风险分开处理，普通问题集中记录，正式验收独立计数。一级补试 2 次是本手册建议上限，二级最多 3 轮并保留 G3 两轮评估与裁决。
- 本次按既有 G3、G5、G6.3 归档可复用的任务书写法和工程经验。未改变冻结条文、所有权或正式验收门槛。具体操作以专项任务有效授权为准，旧停报条款须明确替代。本记录不恢复 FE-UI-002 B5-A，不追加探针或正式验收额度，不追认历史偏差，不授予独审、冻结、合并或发布权限。
