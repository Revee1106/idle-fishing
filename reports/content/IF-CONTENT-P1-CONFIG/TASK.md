# IF-CONTENT-P1-CONFIG · CP0 配置实施前置核验（正式任务书）

类别：其他研发专项（内容配置），L1 前置静态盘点。规范分支 dev/if-content-p1（负责人明确指定）；权威静态入口本 TASK.md，动态授权、角色和状态唯一同目录 EVENTS.md。专项 reports/content/IF-CONTENT-P1-CONFIG。授权仅 CP0，启动指针待登记，实际状态以最新事件为准。CP1～CP3、SIM、P2、独审、冻结及发行不在本次授权内。

## 1. 固定输入与角色

- 设计输入 design/if-content-p1 @7e081c66757fc69a4359785bce5cf7a5f3f8c63e，reports/design/IF-CONTENT-P1/PRODUCT_DESIGN.md v0.24 全文，尤其 C2.1/2.2 及最新裁决覆盖关系，同 SHA TASK.md、EVENTS.md。技术参数获批准为待验证配置初值，不是正式数值冻结；不合并设计分支树。
- 技术父基线 7a634657e3d404ecef0137f70910b3de1aa7eea5（FE-UI-001 可玩代码，不是正式冻结或发行）；FE-UI-001 阶段归档 82b483af38bfb80ff3e914a01440ab9105491c32；P0 归档 96adda3a60da6feb273e79066079f537c35488d5；BE-009 冻结 03c64fc6e1057c9cee8c813450d1b43b447384f4；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 暂停。保留历史 FAIL/REWORK_REQUIRED/NOT_RUN/ISS-005 PRODUCTION_UNBOUND。
- 授权前 main d7d0cb8c80dd6bd7a89192f5cfaddd4b86a7bf5e；实际接手 main 以指针登记后核验及 EVENTS 为准。阅读 PM-002 GOVERNANCE_PROTOCOL、PM-004 生效 POLICY（docs/pm-004 @87e9d80cea5afb18489f2175b4a85d0019a1acca）、AGENTS、v0.2 与冻结接口16–19及21补充、DECISIONS/ISSUES 等。
- 独立工作区 E:\idle-fishing-content；主控本地 NOT_RUN。接手者检查目录、clean、分支/upstream/ahead/behind/stash，不存在时允许从授权远端建立独立工作区，非预期即停止，不碰其他工作区。
- 指定 DeepSeek 4.1 Flash 1017 唯一 CP0 事务执行者（静态映射、证据、报告、Git 同步）；实际宿主/平台选型/自述/会话/额度在接手核对，未知 UNKNOWN。GPT-6.2 主控负责复杂设计裁决、启动与导航归档、预审，直接完成短归档减少交接成本。主控归档后移交唯一报告写入权，禁止并行写 EVENTS。独审 UNASSIGNED，主控与执行者不可独审自身候选；Gemini 独占UI/美术/交互不变且不启动，Codex 不启动。

## 2. 启动门禁

按 PM-002 §4.2/§5 从实际 main 恢复、核对完整远端 heads、唯一指针、正式任务书、最新授权、固定依赖与工作区。取得负责人适用于本次 DeepSeek 接手的确认：无未同步撤销/缩权/角色或授权变更/关键决定，明确 NONE 或具体清单；核对实际模型选型。授权原文未明确未同步清单，不代填 NONE。未满足仅只读恢复，不能普通写入；已授权启动归档例外。在线接手先追加接手声明（身份、角色、实际授权及 HEAD、额度、工作区、已完成/未完成、独审关系、待同步项），提交并独立远端核验，方可开展 CP0。不擅自切换模型。

## 3. CP0 实施范围与验收

仅只读核对 schema.ts、semantics.ts、manifest.ts、config-api.ts、version-resolver.ts、contracts、实际消费者、配置目录与测试入口；允许非破坏性 Git/环境版本查询、独立工作区准备和专项报告归档，不构建、不安装依赖、不执行业务测试/模拟、不生成配置。22 集合逐字段记录实际类型/单位/约束、设计来源及拟值，状态 CONFIRMED/PROPOSED/MISSING/CONFLICT/BLOCKED，完整覆盖 ID、引用、版本、资源依赖；不得猜测或以提案冒称实测。
- 必查双地图9位置12鱼19地区组合；六档整数克连续互斥、零权与 R5 青鱼 RECORD=0、颜色及物理边界；免费饵/初始几何、6普通+2特殊竿/4线/7饵、商店、鱼护/缸位链、4色/10成就/3事件、软保底上下文、昼夜天气、属性/对抗/耗时/XP/经济/离线、持久化与休眠广告。
- C2.1 全部技术参数为获批待验证初值：1000饵库存、30s保存、成就 stageOrder 0/1/2及0/1、广告0配额休眠、饵购买条件、默认STOP等。与实际实现冲突报告，不改规则/验证器。核对 schemaVersion=1、22摘要、enabledFeatures=[]、新旧版本隔离、正式引擎身份及无正式旧ruleset映射；稳定ID/nameKey/assetKey、diet、世界锚点与历史兼容建议交主控。三种暂定重量上限、野外体色、保护名录/钓法及原始证据缺口不得编造或关闭。静态盘点不等于实际捕获、概率、经济、RELEASE、存档及平台验收。
- 交付本目录 MAPPING.md、GAP_REGISTER.md、ID_AND_RESOURCE_REGISTER.md、CP0_REPORT.md、追加 EVENTS.md。覆盖每个集合及字段、缺口证据/严重度/归属/建议/CP1阻断性；列真实现有命令入口（verify:be001/build:config/typecheck:config 等核对实际脚本）、依赖和后续测试建议，未运行标 NOT_RUN。C0_REVIEW_READY 表示盘点完整可交主控（非缺口全闭或 CP1 可开工）；无法完成盘点、关键材料/授权/基线缺失或重大冲突阻断本轮则 C0_BLOCKED。保留未知，不隐瞒缺口。

## 4. 文件所有权与停止

CP0 唯一写入白名单：本目录四份报告、EVENTS.md、必要只读原始 evidence/（不含秘密/无关隐私）；TASK.md 启动后执行者只读。禁止 config/**、tools/**、tests/**、packages/**、apps/**、docs/**、根配置/锁/CI、旧fixture、其他专项/main、真实或既有试玩存档；不合并、不tag、不force、不amend/rebase已发布历史。主控本次只写新 TASK/EVENTS、main PROJECT_CONTEXT.md §5.0 一行、设计专项必要引用；不得合并业务树。后续 CP1～3拟范围见C2.2，未授权。
基线漂移、非预期工作区、权限/冻结/所有权冲突、真实资产风险、需改核心或自主产品决定、同步失败、额度不足即停止受影响动作并保留证据；必要L2/L3另案。缺口可列证据但不擅自解决争议。无实测不标PASS。

## 5. Git、交付与后续

每关键检查点正常提交、push授权分支、检查实际diff/所有权、单父非force、独立 git ls-remote --heads origin 及远端文件读回，记录实际SHA、命令、证据、已完成/剩余及角色/额度；额度不足后续经授权接手。无法同步 GITHUB_SYNC_PENDING，不越门禁。结束停在 C0_REVIEW_READY/C0_BLOCKED，主控预审后负责人另授权 CP1；CP2/3、长期模拟、UI/客户端、广告、BE-010、独审、冻结、main合并和tag仍需分别批准。正式独审由负责人直接任命。
