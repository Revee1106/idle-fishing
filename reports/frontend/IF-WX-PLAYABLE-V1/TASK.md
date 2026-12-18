# IF-WX-PLAYABLE-V1 第一阶段微信开发者工具首钓任务书

## AUTH-01 · 2026-12-18 Asia/Taipei，具体时分 UNKNOWN

项目负责人在当前会话明确批准如下事项，原文保留。

> 批准 IF-WX-PLAYABLE-V1 第一阶段微信开发试玩方案，接受首轮使用隔离临时测试存储、退出后允许丢失测试进度。授权主控制定正式任务书、验收标准、文件白名单及隔离方案，完成 GitHub 授权归档和任务指针登记。拟由 DeepSeek 4.1 Flash 1017 执行非 UI 开发及家机验证，Gemini 保留 UI 独占权限。仅以微信开发者工具首钓闭环为目标，不批准正式发布、上传、生产存档接入、其他专项恢复、冻结或合并。未同步事项及执行模型额度在接手时确认。

**状态** 方案已批准，任务书与授权登记，待接手确认和实施授权。WX-01～10 全部 NOT_RUN。无家机工作区、额度或未同步事项 NONE 的推断。既往只读评估不算工程验收。

- 类别为微信客户端研发专项，规范分支 dev/if-wx-playable-v1，唯一权威入口 reports/frontend/IF-WX-PLAYABLE-V1/TASK.md。依 PM-002 §4.2 在 main 的 PROJECT_CONTEXT.md §5.0 仅追加一行，入口 SHA 指本文件首次归档提交。先读回分支，再登记、读回 main。任一失败标 GITHUB_SYNC_PENDING 并停止依赖动作。
- 固定代码起点 7a634657e3d404ecef0137f70910b3de1aa7eea5（FE-UI-001 C-R1，D 所用候选）。阶段接受记录在 dev/fe-ui-001 的 82b483af38bfb80ff3e914a01440ab9105491c32，见 reports/frontend/FE-UI-001/CHECKPOINT_D_STAGE_ACCEPTANCE.md。正式治理以 main b74567c933ec55631583414c7b9daf09999bac64 及后续已核验有效记录为准，不能用旧代码树根导航替代。保留 D 原失败及延期、微信锁与时钟未验、正式内容未绑定状态。
- ROLE-01 同日，原专项角色无。负责人指定当前主控 ChatGPT（Codex 工作会话，GitHub 连接器，具体模型版本、实例、额度 UNKNOWN）为本次任务设计及两处登记唯一写入者。依据 PM-004 G5，复杂风险判断与短归档同一会话闭环，避免机械转接。写入止于本任务书与 main 指针，无工程执行权。拟任 DeepSeek 4.1 Flash 1017 负责非 UI 和家机实测，实际执行者、独审均 UNASSIGNED。Gemini 独占 UI，未启动 UI 工作。主控、设计者、实现者不得独审自身成果。
- 接手前按 PM-002 §5 只读复核完整 refs、main 指针、专项 HEAD、依赖及本地工作区。负责人确认本任务书范围、实施授权、验收等级、唯一写入者、该 SHA 至本棒未同步事项 NONE 或差异，核实实际宿主、模型选型、可用额度（不可见细项 UNKNOWN）。先追加接手授权事件并提交推送、独立读回，再实施。冲突、漂移、未确认、额度不足或中断即停，记录已做/剩余、证据、SHA 和同步状态，其他模型经重新授权及同样交接后可续做，独审标准不变。无需离线包。

## 工程边界及封闭白名单（实施授权后适用）

目标 wechatgame-v1-dev，仅家机微信开发者工具模拟器前台单会话。采用独立临时 Cocos 工程与独立输出，在仓库外唯一新目录暂存，禁止覆盖历史包、已有工作区或正式输出。只允许以下路径。

- apps/game-client/scripts/wx-v1-dev/ 下 build.mjs、verify.mjs、buildConfig_wechatgame_v1_dev.json。独立构建、来源核对及专用目标配置，不改旧目标映射或旧验证器。
- apps/game-client/wx-v1-dev/ 下 WxV1DevBootEntry.ts、SessionFilePort.ts、SessionLock.ts、SessionIdentity.ts、SessionClock.ts 及必要同名 .meta。只在暂存工程装入开发入口，复用 Fe003Dev.scene 副本的组件挂载位，仅替换启动绑定，不调整节点、布局、表现、交互或原资源。挂载如需 UI 改动即停报 Gemini。
- tests/frontend/if-wx-playable-v1/ 下 session.test.mjs、isolation.test.mjs。reports/frontend/IF-WX-PLAYABLE-V1/ 下 TASK.md 仅获授权事件追加，REPORT.md、evidence/ 仅脱敏证据。禁止提交 AppID、密钥、账户、个人路径、存档、包体、缓存、生成运行库。
- 其余只读。禁止修改原 assets、共用构建/校验链、依赖锁、packages、配置与契约、旧证据、UI、正式入口及安全保护。不得启用 V2、BE-010、交易过滤或其他专项。禁止真机、平台上传/预览分发、发布、冻结、合并、tag、强推。GitHub 仅同步授权源码与脱敏记录。

## 隔离与风险

复用冻结 BE-009 真实 createPersistentGameApplication、createProductionFishingEngine、已校验 DevConfigFixture、现有控制器和 UI。沿用现有运行库、校验与命令语义。不得整包带入 Web 测试入口、控制台写档、调时、故障注入、假广告、模拟结算或强刷鱼获。开发身份使用独立会话域、唯一 ID 与正常随机种子，不依赖真实账号，不固定结果。时钟以实际经过时间交叉核对毫秒单位及单调性，异常停止，不用墙钟代替单调钟。

仅进程内私有 FilePort，保留三槽、回读及失败语义。同一存储的所有访问者共享真正串行排他锁，禁止空锁、共享持久化和跨会话复用。退出销毁，重开新档，不计跨会话离线。旧域、正式档、微信文件和持久化存储均不得作为业务读写、枚举、删除或回退端口。用隔离替身计数并以故意违规对照证明能检出，绝不探测真实档。测试 AppID 仅置于仓库外新副本，记录差异并脱敏，保留原始产物。

按 PM-004 建议 L2 内部可玩，存储隔离和构建信任按 L3 相关专项核验。新增入口直接影响时钟、身份、存储、启动和打包，间接影响结算与页面读数。历史 Web 结果仅作对照，旧微信包不能替代本轮。核对依赖、冻结指纹及原工具链，若影响共享来源、正式白名单、冻结机制或契约，停报并另批受影响完整门禁，不得临时删项。正式持久化、跨次离线、真机、发布、历史无关构建不在本轮结论内。

## 验收与证据

| 编号 | 必验与通过条件 |
|---|---|
| WX-01 | 固定干净源码提交，锁定工具版本，独立构建退出 0。核对场景、运行库、配置、输入清单与产物逐文件 SHA-256、总摘要。篡改副本及错误目标必须被拒。 |
| WX-02 | 开发者工具正确导入隔离副本，记录版本、首屏和首条错误。无启动阻断，真实计时单位及身份可用。 |
| WX-03 | 现有主页和主要按钮可达，320×568、360×640、430×900 检查，记录实际尺寸、首屏耗时和操作响应。 |
| WX-04 | 新会话正常建档、免费饵可用，记录初始鱼护、鱼饵、等级经验、金币和装备。 |
| WX-05 | 正常操作开始钓鱼，状态及时间自然推进，非法重复操作不产生重复收益。 |
| WX-06 | 亲自通过界面自然等待首条鱼，留首获前后截图、时间和公开鱼获标识，禁止注入、改钟或改档。 |
| WX-07 | 按真实规则逐笔核对鱼护、经验含升级、饵耗及金币，区分空竿与捕获，不重复、不丢失。 |
| WX-08 | 正常停钓，观察至少一个原钓鱼周期无新增结算。前后台切换不重复入账，退出重开仅新测试档。 |
| WX-09 | 私有端口真实读写回读、失败拒绝、锁竞争及释放、会话互不可见；旧域四类访问均零且负对照有效。 |
| WX-10 | 复核正式 Web/微信目标白名单与原安全门禁未变，开发入口和夹具不得渗入。实际重建并验证受影响正式目标，开发标记混入副本必须检出。正式未绑定仍受保护。 |

## 检查点及交付

1. 接手读回后先核对 git status --short、git ls-remote --heads origin、工具版本、锁文件和 Cocos 路径。仅干净独立环境按原锁安装。先做受影响类型检查及 node --test tests/frontend/if-wx-playable-v1/*.test.mjs，优先 WX-09、10 隔离反例。固定源码提交后从干净候选验证。
2. 仓库根依次运行 node apps/game-client/scripts/wx-v1-dev/build.mjs 和同目录 verify.mjs（以上为待实现命令）。正式对照对 web-mobile、wechatgame 分别运行 node apps/game-client/scripts/build-cocos.mjs <目标> 和 node apps/game-client/scripts/verify-build-artifacts.mjs --targets=<目标>，沿用原隔离与微信审计，禁止把开发包传给正式验证器冒充正式目标。随后在开发者工具走 WX-02～08。
3. 每组一次，历史同目标耗时未知。单次构建 30 分钟、首钓观察 10 分钟为停查点，超时记 BLOCKED 并保留现场，不据此判业务失败。异常、无进展、资源不足、验证失败或需扩权即停报，不自动重试。记录实际命令、耗时、退出码、环境、变更清单、证据及各项 PASS/FAIL/BLOCKED/NOT_RUN/EVIDENCE_GAP。已有同候选有效证据不重复跑。
4. 每个关键节点在专项分支正常 Git 提交、非强制推送，独立远端核对 SHA、父链、路径和内容。分列源码 SHA 与报告 HEAD。失败标 GITHUB_SYNC_PENDING，停止依赖动作。十项均通过才可报模拟器首钓工程通过待审；不替代独审、负责人裁决或发布。未通过保留原始失败和待复验项。当前仅启动归档，下一步为家机只读接手与负责人确认。

## EVENTS（PM-002 追加记录）

### IF-WX-PLAYABLE-V1-OWNER-AUTH-02 · 2026-12-18 Asia/Taipei（记录时点 14:50 +08:00，授权消息具体时分 UNKNOWN）

- Event ID: IF-WX-PLAYABLE-V1-OWNER-AUTH-02
- Task ID: IF-WX-PLAYABLE-V1（第一阶段，微信开发者工具首钓闭环）
- Type: 接手确认 + 实施授权 + 环境裁决
- Source & authority: 项目负责人本会话明确授权（以下为原文摘录）
- Previous event ID: AUTH-01 / ROLE-01

负责人原文摘录（保留）：

> 我作为项目负责人，批准 IF-WX-PLAYABLE-V1 第一阶段正式启动实施。
>
> 固定专项接手基线：b15e537df7f4ef13afbad50a26658a475d349d4a
> 固定 main：dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19
> 确认自上述专项基线至本次接手，未同步的撤销、缩权、角色变更、授权变更及影响本任务的关键决定为 NONE。
> 已核对当前 Qoder Desktop 模型选型为 DeepSeek 4.1 Flash 1017，额度可用。内部路由、实例、精确余额等不可见信息记 UNKNOWN。
>
> 批准现行 TASK.md 全部实施范围、文件白名单、隔离方案及 WX-01～10 验收标准。
> 批准 L2 内部可玩验收，存储隔离及构建信任按 L3 相关专项核验。
> 授权 DeepSeek 4.1 Flash 1017 为本轮唯一非 UI 工程实现者、家机验证执行者及专项分支写入者。
> Gemini 保留 UI 独占权限。独立审核者暂为 UNASSIGNED。
>
> 同意使用家机当前安装的微信开发者工具 2.02.2612010，启动后核实实际运行版本，作为本轮实测基线并留档。
> 历史 2.01.2510280 记录原样保留，无需降级、重装或复现历史版本。
> 允许创建独立专项工作区、仓库外临时 Cocos 工程及独立构建输出目录。
> 不要求同步其他历史工作区，不得清理或覆盖既有文件及历史构建包。
>
> 沿用本次已经完成且仍有效的只读核验结果，执行前重新核实关键远端 HEAD。
> 先追加本次接手、实施授权、模型分配及环境裁决事件，提交 Git、普通推送、独立远端读回。
> 归档核验完成后直接继续工程实施，无需再次等待普通步骤确认。
> ... 全过程留档，关键节点提交 Git、普通推送并独立远端读回核验。
> 额度不足时保留完整交接记录，允许其他模型经重新授权后接手。无需离线包。
> 不批准扩大文件白名单、修改正式安全门禁、UI、冻结业务引擎、公共契约、生产存档、恢复其他专项、微信平台上传、正式发布、冻结、合并或 tag。
> 遇到正式停止条件时保留现场并报告主控，不得自行扩大整改范围。

- 允许：现行 TASK.md 封闭白名单内实施（独立 wechatgame-v1-dev 构建目标、开发入口/会话存储与锁/身份/时钟模块、专项测试、脱敏报告与证据）；创建独立专项工作区、仓库外临时 Cocos 工程及独立构建输出；家机微信开发者工具模拟器实测与必要 Git 提交/普通推送。
- 禁止：扩大文件白名单、修改正式安全门禁、UI、冻结业务引擎、公共契约、正式配置、生产存档、恢复其他专项、微信平台上传/预览分发、正式发布、冻结、合并 main、tag、强推。
- 固定基线与依赖：专项分支 HEAD b15e537df7f4ef13afbad50a26658a475d349d4a；固定 main dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19；固定代码起点/技术候选 7a634657e3d404ecef0137f70910b3de1aa7eea5；FE-UI-001 阶段接受记录 82b483af38bfb80ff3e914a01440ab9105491c32。
- 验收：L2 内部可玩；WX-01～10 按本任务书必验；存储隔离与构建信任按 L3 相关专项核验；独立审核者 UNASSIGNED。
- 未同步事项确认：NONE（项目负责人本会话确认，自 b15e537 至本次接手无未同步撤销、缩权、角色/授权变更及关键决定）。
- 环境裁决：采用家机当前安装的微信开发者工具 2.02.2612010，启动后核实实际运行版本并作为本轮实测基线留档；历史 2.01.2510280 记录原样保留；不清理、不覆盖既有文件及历史构建包；不要求同步其他历史工作区。
- 停止条件：按本任务书（远端漂移、工作区冲突、授权/材料矛盾、需改白名单外文件、需改正式安全门禁、资产或存档风险、构建/测试失败需技术决策、超时或异常循环、必需 UI 改动）。
- 后续须独立授权事项：独立审核、最终裁决、冻结、合并 main、创建 tag、正式发布、上传/分发等。
- 被替代/撤销事件 ID：NONE（AUTH-01 继续有效，由本事件确认并进入实施）。

### IF-WX-PLAYABLE-V1-ROLE-02 · 2026-12-18 Asia/Taipei（记录时点 14:50 +08:00）

- Event ID: IF-WX-PLAYABLE-V1-ROLE-02
- Task ID: IF-WX-PLAYABLE-V1
- Type: 角色分配 / 会话接手
- Source & authority: 项目负责人本会话明确授权（见 IF-WX-PLAYABLE-V1-OWNER-AUTH-02）
- Previous event ID: ROLE-01
- 原执行者：UNASSIGNED（ROLE-01 中实际执行者、独审均未定）
- 新执行者：DeepSeek 4.1 Flash 1017（实际宿主：Qoder Desktop / Qoder CN，宿主机 DESKTOP-SU4QKI6；会话实例标识由宿主控制，UNKNOWN）
- 身份核验：事前指定模型 DeepSeek 4.1 Flash 1017；负责人确认当前 Qoder Desktop 模型选型为 DeepSeek 4.1 Flash 1017；执行者自述无法自省内部路由、子版本及实例，记 UNKNOWN；额度：负责人确认可用，精确余额 UNKNOWN。
- 承担角色与权限边界：本轮唯一非 UI 工程实现者、家机验证执行者及专项分支 dev/if-wx-playable-v1 写入者；在 TASK.md 封闭白名单内实施、测试、构建、模拟器实测并归档脱敏证据。不承担独立审核、最终裁决、冻结、合并或发布。
- UI 边界：Gemini 保留 UI 独占权限；本执行者不得修改 UI、设计、表现层或交互，挂载如必需 UI 改动即停报主控。
- 独立审核：UNASSIGNED；实现者、实质设计者及本轮提交者不得担任同一候选独立审核者。
- 交接完整基线：专项 b15e537df7f4ef13afbad50a26658a475d349d4a；固定代码起点 7a634657e3d404ecef0137f70910b3de1aa7eea5；main dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19。
- 已完成：只读接手核验（远端完整 heads、main 指针、专项 HEAD、任务书、依赖、本地工作区、工具环境）。
- 未完成：WX-01～10 全部 NOT_RUN，待实施。
- 待同步项：NONE。
- 模型分配原因：PM-004 G5 机械工程工作优先 DeepSeek 4.1 Flash 1017，负责人明确批准。

### IF-WX-PLAYABLE-V1-SYNC-01 · 2026-12-18 Asia/Taipei

- Event ID: IF-WX-PLAYABLE-V1-SYNC-01
- Type: 归档同步记录（随本事件一并提交）
- 目标分支/路径：dev/if-wx-playable-v1，reports/frontend/IF-WX-PLAYABLE-V1/TASK.md
- 写入前远端 HEAD：b15e537df7f4ef13afbad50a26658a475d349d4a
- 提交 SHA：由独立远端读回核验后记入后续 REPORT.md 证据（提交不能自含自身 SHA）
- 结果：提交后普通推送并按远端独立读回核验 SHA、父链、路径与内容；若失败按 GITHUB_SYNC_PENDING 处理并停止依赖动作。


## IF-WX-PLAYABLE-V1-PREVIEW-01 / REVIEW-AUTH-01 · 2026-12-18 Asia/Taipei（时分 UNKNOWN）

项目负责人本次直接裁决及授权原文

> 认可 IF-WX-PLAYABLE-V1 主控预审建议，保留当前源码候选，接受五项观察的阶段性处理建议。批准 Gemini Neon High 对本轮微信开发试玩增量进行只读独立审核，重点核验存档隔离、真实结算、构建隔离、诊断数据来源及类型检查证据。授权主控归档预审结论和独审授权，制定完整审核提示词。不启动整改、其他专项、冻结、合并或发布。

### 固定输入与预审

- 治理 main dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19。专项 dev/if-wx-playable-v1。技术起点 7a634657e3d404ecef0137f70910b3de1aa7eea5，唯一独审源码候选 4b736efb098eba8671fd5db80ebcf013a178f1cb，实测报告 01c474a8f6ca00bb23c94789b030485ab5763673，证据与本笔接手 HEAD fe1f30fea1315e1be4141f483d9bf1935d95b525。启动任务书、[报告](REPORT.md)与 [证据](evidence/) 按该证据 HEAD 读取。本笔提交仅追加任务书，授权 SHA 由远端提交定位。
- 主控远端只读预审支持模拟器首钓闭环，保留候选待独审。工程方 WX-01～10 报 PASS，主控未在家机复跑。复核源码增量 15 个非报告文件，候选至证据 HEAD 的 5 笔仅改本专项目录。逐笔记录复算 8 个不同鱼获 ID、796g、509 XP、成就金币增加 100、未售价值 200，首获池塘鲤鱼 180g，鱼护 8/8 后自动暂停。复算只证明记录间一致，数据来源仍需独审。
- 负责人阶段接受以下观察，均只限本次隔离开发体验。① 无自然空竿样本，不补刷，不推断空竿路径已实测。② 以首屏及响应观察窗为证，未测精确性能。③ Cocos 共享 chunk 名称变化导致摘要不同，按每次真实产物绑定验证，未证明逐字节可复现。④ 满仓 PAUSED 后手动停钓至 IDLE 且 10 秒无新增结算，活跃中直接停钓未测。⑤ math.random.fallback 仅限临时开发会话，不能用于证明正式身份或随机安全。上述观察本轮不追加测试；若发现真实结算、隔离或来源风险，或后续涉及正式能力，须重新评估。未任命整改人。
- 两项待核实。WxV1DevBootEntry.ts 中三处 queryFish 的 limit=200 超出上限 50，诊断可能返回 err/null。区分日志与实际 UI、合法查询和结算取证，查明是否影响 WX-06/07。受影响类型检查的命令、覆盖及退出结果未定位，保持待核实，缺证不得计 PASS。以上不授权修复或补跑。

### ROLE-03 · 独审及交接

- 负责人直接指定本轮独审由 UNASSIGNED 变为 Gemini Neon High，仅审上述固定增量与必要依赖，理由为独立核实微信平台适配、存储与结算风险。DeepSeek 4.1 Flash 1017 工程交付后已停，无新增写入任务。当前主控 ChatGPT（Codex 工作会话，具体版本、实例、额度 UNKNOWN）按本次授权直接完成预审与独审授权短归档，避免重复转交，仅本笔唯一写入者。主控、实质设计者、实现者和改动者不得兼任本候选独审。
- 状态为已授权待接手。Gemini 实际平台、选型、会话、额度、参与史及本棒未同步事项待核实，未知 UNKNOWN。先核验本笔远端归档，按 PM-002 §2、§4.4、§5 确认平台选型、当次 NONE 或差异及独立性，披露既往 UI 参与和与增量的关系。无法确认独立性、缺关键材料、授权变化、基线漂移或额度不足即停止受影响工作并列明已审、未审项；换人须负责人直接另批并归档。若走离线只读交接，须先明确授权代归档人和路径并远端核验；本次不推定未来报告代写权。
- 维持原 WX-01～10、L2 与存储隔离及构建信任 L3 相关专项标准。逐项引用源码、测试、证据并给出独立判断，检查真实三槽与锁、旧域零访问及反例、逐笔结算和满仓、正式构建隔离与来源反例、诊断查询链及类型检查覆盖。仅返回原始接手声明和审核报告，区分实证缺陷、缺证、未运行及观察，交付即停。只读，不写 Git 或本地工程，不构建、复跑、启动客户端、改 UI、改证据、上传、接入生产档或扩展范围。不批准整改、其他专项、冻结、合并、tag 或发布。正式结论待审核原文同步核验及负责人另行裁决。


## IF-WX-PLAYABLE-V1-ARCHIVE-AUTH-01 / SUPPLEMENT-01 / REVIEW-CONFIRM-01 · 2026-12-18 Asia/Taipei（时分 UNKNOWN）

负责人本轮原文

> 认可主控处理建议。确认自 0207506581d893df1ce11ecb406eeb40bc4c2805 至本次接手，未同步事项 NONE。已核对 Gemini Neon High 及 DeepSeek 4.1 Flash 1017 选型，额度可用，精确余额 UNKNOWN。授权当前主控作为唯一代归档人，原样归档 Gemini 本次报告、接手声明及治理程序缺口，不追溯虚构事前授权。批准 DeepSeek 1017 仅执行 GAP-01、GAP-02 定点补证及 OBS-03 勘误。批准 Gemini Neon High 在完成交接登记后进行固定候选独审确认及补证复核，并由主控原样代归档。授权主控制定任务书和完整执行提示词。不批准修改源码、重新构建、重跑首钓、恢复其他专项、冻结、合并或发布。

### 1. GAP-03 与本次交接

- 规范分支 dev/if-wx-playable-v1，唯一任务入口仍为本文件。接手 0207506581d893df1ce11ecb406eeb40bc4c2805，治理 main dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19。技术起点 7a634657e3d404ecef0137f70910b3de1aa7eea5，固定源码 4b736efb098eba8671fd5db80ebcf013a178f1cb，原工程报告 01c474a8f6ca00bb23c94789b030485ab5763673，原证据 fe1f30fea1315e1be4141f483d9bf1935d95b525。沿用 WX-01～10、L2 和存储隔离及构建信任 L3 相关专项要求。
- 初次审核前已有 REVIEW-AUTH-01，但缺 PM-002 §4.4 事前具名代归档和 §5 当棒确认记录。此次 NONE 仅按上文范围登记，保留程序缺口，不追认事前手续或初稿为正式通过。[首次交付原件](evidence/GEMINI-REVIEW-01-ORIGINAL.txt) 含操作记录、报告及 §2/§12 声明，原始 40158 字节，SHA-256 ca7e06b6f70924bc9e4448e4d261285f944093a55c87d8a116218aef24b89e7f。先登记授权，随后原样提交；两笔均自远端核实后方可补证。原文中的待同步状态为收件时记录。
- 同日分工。原独审 Gemini Neon High 继续只读复核，初次自述 Gemini 4 Neon (High)、Antigravity，历史 UI 参与及独立性须重新核对。原工程执行者 DeepSeek 4.1 Flash 1017 仅承接下述三项，因掌握原取证环境，不能独审。两者选型和额度由负责人确认如上，内部路由、精确余额 UNKNOWN。原未具名代归档人现指定当前主控 ChatGPT（Codex 工作会话，GitHub 连接器，具体版本及额度 UNKNOWN）唯一原样代归档，以避免额外转交。主控不兼任独审。按顺序单写，主控归档完毕停止写入，1017 仅提交自身补证，交回后仅主控归档复核原文。
- 每棒开始核对 main 指针、专项实际完整 HEAD、固定材料、权限、参与史、选型及当次未同步事项。不得把本次 NONE 自动延用至后续变更。发现未授权漂移、撤销、独立性冲突、关键材料缺失或额度不足，停止受影响动作，保存已做、剩余、指纹和同步状态。换人另批并登记，独审不得由主控或实现者接管。全过程留档，无需离线包。

### 2. 1017 定点补证任务书

仅可追加本文件的接手、交付事件及新增本目录 evidence/SUPPLEMENT-01/ 下的补证说明、独立临时配置副本、脱敏日志与指纹清单。先登记接手并远端读回再实作，原件、原报告、旧证据、工程配置与源码均禁改。先查只读历史记录，再做一次专项检查，避免因后续检查中止丢失既有材料。

1. GAP-02 追溯 SIM-WX06/07 的实际取证。逐项列原命令或可核对的原始记录、合法查询参数、响应、时间、鱼获及档案 ID 与逐笔字段来源。区分启动日志、journal、getDiagnostics 三处 limit=200 超限的影响与合法接口能力。仅有代码可行性、回忆或汇总一致时分开标注，缺项 EVIDENCE_GAP，禁止假定实际使用 limit=50 或重新采集。
2. OBS-03 只作附加勘误表。对照 REPORT.md 与 WX-01_VERIFY.json 正向项数、SIM-WX02_STARTUP.json 时钟校准样本、两张首屏与控制台截图的警告数，列原值、证据定位、核定值和影响；不同瞬间分列，不改原报告。
3. GAP-01 在干净固定源码与匹配的既有依赖及 Cocos 声明上，用仓库外临时配置继承原客户端类型约束，显式纳入 apps/game-client/wx-v1-dev/ 五个 TS 文件、实际依赖、cc.d.ts，保持原路径语义。用既有 TypeScript 执行一次 tsc -p <临时配置> --noEmit --listFiles --pretty false 或等价非写入检查。不得放宽检查、造声明、改导入或触发安装、生成与构建。记录实际编译器版本、工作目录、配置与声明来源、完整命令、脱敏输出、文件覆盖、耗时及真实退出码。五文件与必要依赖实际覆盖且无类型错误方可判 PASS。缺依赖或需暂存映射而无法证明等价则 BLOCKED，诊断错误如实 FAIL，不擅自修复或重试。
4. 逐项报告 PASS、FAIL、BLOCKED、EVIDENCE_GAP 或 NOT_RUN，保留首个失败及已得结果。正常提交 Git、普通推送，独立读回完整 HEAD、父链、路径、指纹和内容。交付后停止，不改 DEF-01，不扩 OBS-01/02/04。后续复核以实际核验的补证提交为固定补充输入，源码不变。

### 3. Gemini 只读确认及代归档任务书

- 启动条件为上述归档远端读回、补证交付身份核验及当次交接登记完成。由主控在本文件追加复核交接事件，固定补证 SHA、负责人当棒确认与平台选型、唯一代归档人和路径，远端读回后交 Gemini。若离线，仅允许按 PM-002 §4.4 使用已核验固定材料。先形成当次独立性及接手声明，随报告返回。
- 复核原报告 A01～08、WX-01～10 的适用性和新增证据，逐项说明沿用依据、变化、缺口和阻断性。核验 GAP-01 实际类型覆盖、GAP-02 实际查询链、OBS-03 原证据及 GAP-03 手续时间线。保留 DEF-01 和其他观察，尤其区分未接入的 legacyPort 替身与完整应用隔离证明，不把缺证写成 PASS。无需重复无变化的工程实测。输出可独立成立的新结论，不以原结论替代确认。
- Gemini 仅返回原始声明及报告，不写 Git、不改工作区。预授权当前主控在上述专项分支本目录 evidence/GEMINI-REVIEW-CONFIRM-01.txt 原样归档合并交付的声明和报告，若分件则声明单存 evidence/GEMINI-HANDOVER-CONFIRM-01.txt；仅追加本文件必要索引。正常推送并独立读回。任何同步失败标 GITHUB_SYNC_PENDING，暂停依赖动作。
- 全程禁止修改源码、UI、测试和正式链路，禁止重建、重测首钓、启动客户端、整改、恢复其他专项、上传、冻结、合并、tag 或发布。复核归档后停等负责人裁决。现为补证及复核已授权，均未执行，未 FINAL_PASS。

### IF-WX-PLAYABLE-V1-SUPPLEMENT-01-HANDOVER-01 · 2026-12-18 Asia/Taipei（记录时点 21:12 +08:00，授权消息具体时分 UNKNOWN）

- Event ID: IF-WX-PLAYABLE-V1-SUPPLEMENT-01-HANDOVER-01
- Task ID: IF-WX-PLAYABLE-V1 / IF-WX-PLAYABLE-V1-SUPPLEMENT-01（定点补证）
- Type: 接手核验 / 角色与授权确认
- Occurred at: 2026-12-18 21:12 +08:00
- Source & authority: 项目负责人经主控归档的本轮授权（TASK.md `ARCHIVE-AUTH-01 / SUPPLEMENT-01 / REVIEW-CONFIRM-01` 负责人原文）及本次会话交接指令
- Previous event ID: IF-WX-PLAYABLE-V1-ARCHIVE-AUTH-01 / SUPPLEMENT-01 / REVIEW-CONFIRM-01
- 执行者：DeepSeek 4.1 Flash 1017（Qoder Desktop / Qoder CN；宿主机 DESKTOP-SU4QKI6；会话/内部路由实例 UNKNOWN）
- 执行者角色：原工程实现者、本轮唯一专项补证执行者；仅执行 GAP-02、OBS-03、GAP-01；不承担独立审核或最终裁决。
- 主控：ChatGPT（Codex 工作会话；具体版本、实例、额度 UNKNOWN）；独审：Gemini Neon High（原独审及后续复核，不参与本轮补证）。
- 选型与额度：负责人已确认 DeepSeek 4.1 Flash 1017 与 Gemini Neon High 选型，额度可用；精确余额、内部路由/实例 UNKNOWN。
- 固定基线核验：
  - 远端 `main` = `dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19`
  - 规范分支 `dev/if-wx-playable-v1` 本次接手 HEAD = `1b7ae69840b30a2522326dbc848e12af084c2c2c`
  - 补证授权提交 = `00aca1fe279c757a286d6ec50e606229f70d650c`
  - 固定源码候选 = `4b736efb098eba8671fd5db80ebcf013a178f1cb`
  - 原工程报告 = `01c474a8f6ca00bb23c94789b030485ab5763673`
  - 原工程证据 HEAD = `fe1f30fea1315e1be4141f483d9bf1935d95b525`
  - Gemini 原始独审报告 = `reports/frontend/IF-WX-PLAYABLE-V1/evidence/GEMINI-REVIEW-01-ORIGINAL.txt`（随 `1b7ae698` 原样归档）
- 接手确认：负责人明确确认自 `0207506581d893df1ce11ecb406eeb40bc4c2805` 至本次接手未同步事项为 NONE；自最后核验的专项 HEAD 至本次接手无未同步撤销、缩权、角色/授权变更或影响本任务的关键决定。已按 PM-002 §4.2 完整枚举远端 heads，除本任务已归档提交外无其他适用于本交接的变更；本地专项工作区干净，位于 `1b7ae69840b30a2522326dbc848e12af084c2c2c`。工作区：`E:\idle-fishing-wx-playable-v1`（CLEAN）。
- 已读取正式材料：`main:dbe7bf68` 的 `PROJECT_CONTEXT.md`、`DEVELOPMENT_STATUS.md`、`DEVELOPMENT_PLAN.md`、`DECISIONS.md`、`ISSUES.md`、PM-002 治理协议、PM-004 政策；专项 `1b7ae698` 的完整 `TASK.md`（含 `ARCHIVE-AUTH-01 / SUPPLEMENT-01 / REVIEW-CONFIRM-01`）与 `GEMINI-REVIEW-01-ORIGINAL.txt` 原件。
- 允许：仅在 `reports/frontend/IF-WX-PLAYABLE-V1/TASK.md` 追加本次接手/交付事件；在 `reports/frontend/IF-WX-PLAYABLE-V1/evidence/SUPPLEMENT-01/` 新增补证说明、独立临时类型检查配置副本、脱敏日志和指纹清单；执行 GAP-02 原始取证路径追溯、OBS-03 勘误、GAP-01 受影响范围一次性独立类型检查。
- 禁止：修改任何源码、UI、测试、正式 tsconfig、业务配置、构建脚本、验证器、原报告、原始证据、Gemini 报告及历史授权；修复 DEF-01；扩至 OBS-01/02/04；安装、重新生成、重建、运行原工程测试套件、启动微信开发者工具或重新首钓；上传、冻结、合并 main、tag、amend、rebase、force push；自行启动 Gemini 复核。
- 已完成：只读门禁核验与授权事件归档准备。
- 未完成：GAP-02、OBS-03、GAP-01 待执行；补证报告待提交与远端读回。
- 待同步项：NONE（本事件提交后以远端实际核验为准）。
- 下一步门禁：完成本事件提交/普通推送/独立远端读回后直接进入定点补证；补证交付后停止，等待主控预审与后续 Gemini 复核。

### IF-WX-PLAYABLE-V1-SUPPLEMENT-01-DELIVERY-01 · 2026-12-18 Asia/Taipei（记录时点 21:22 +08:00）

- Event ID: IF-WX-PLAYABLE-V1-SUPPLEMENT-01-DELIVERY-01
- Task ID: IF-WX-PLAYABLE-V1 / IF-WX-PLAYABLE-V1-SUPPLEMENT-01（定点补证）
- Type: 定点补证交付 / Git 同步记录
- Occurred at: 2026-12-18 21:22 +08:00
- Source & authority: TASK.md `ARCHIVE-AUTH-01 / SUPPLEMENT-01 / REVIEW-CONFIRM-01` 与 `SUPPLEMENT-01-HANDOVER-01`
- Previous event ID: IF-WX-PLAYABLE-V1-SUPPLEMENT-01-HANDOVER-01
- 执行者：DeepSeek 4.1 Flash 1017；角色与禁止项沿用接手事件，未扩大范围。
- 固定基线：`main=dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19`；固定源码候选 `4b736efb098eba8671fd5db80ebcf013a178f1cb`；原报告 `01c474a8f6ca00bb23c94789b030485ab5763673`；原证据 HEAD `fe1f30fea1315e1be4141f483d9bf1935d95b525`。
- 结果：
  - **GAP-01 PASS**：既有 TypeScript `5.9.3`、Node `v24.20.0`，仓库外临时配置继承 `apps/game-client/tsconfig.typecheck.json`，执行一次 `tsc --noEmit --listFiles --pretty false`，退出码 `0`、耗时 `1913 ms`、115 个文件实际覆盖（含 5 个 `wx-v1-dev` 目标、真实 contracts/runtime-dist 声明和真实 Cocos 3.8.8 `cc.d.ts`），无类型错误；未修改源码或放宽约束。
  - **GAP-02 PASS**：原会话操作记录与原始快照证实保存 `SIM-WX06/07` 数据时实际调用 `queryFish({limit:50,sort:'TIME_DESC'})` 与 `queryFishArchive('…:fish:1')`；`limit=200` 仅导致启动日志 `fishTotal=err`、journal `fishCount:null`、`getDiagnostics().fishList=null/fishArchives=[]`，未被用于结算取数。逐笔鱼 ID↔journal 成功事件为顺序/时间间接关联、单鱼瞬时 JSON 快照缺失，已作为非阻断局限记录，无核心 EVIDENCE_GAP。
  - **OBS-03 COMPLETED**：新增三项勘误：`verify.mjs` 正向项为 17 非 15；归档时钟样本为 `207/207.7 ms`（`204/204.4 ms` 属较早另一会话）；首屏截屏警告徽标 2 与较晚控制台状态条 `Errors:0, Warnings:1` 属不同时刻，原报告未分列。不改原报告及原证据，结论影响均为无。
- 新增文件（仅 `reports/frontend/IF-WX-PLAYABLE-V1/evidence/SUPPLEMENT-01/`）：`SUPPLEMENT-01_REPORT.md`、`GAP-01_TYPECHECK.json`、`GAP-01_TSCONFIG.json`、`GAP-01_SHOW_CONFIG.json`、`GAP-01_TSC_OUTPUT.txt`、`GAP-02_ORIGINAL_EXCERPTS.json`、`GAP-02_RAW_FIELD_EXCERPTS.json`、`FINGERPRINTS.json`（以及随后同步回执，若另行追加）。
- 源码变化：NONE；未修改原报告、原证据、Gemini 报告、测试、配置、构建/验证脚本；未修复 DEF-01；未启动开发者工具、未重新首钓、未运行原工程测试套件、未构建/安装/生成声明。
- Git 同步：目标分支 `dev/if-wx-playable-v1`；写入前远端 HEAD `53ab412b7210962c98473ac95ced995d570374d6`；本事件及补证文件以普通提交、非强制推送并独立远端读回核验父链、路径、SHA 与内容。提交 SHA 由外部读回记录（文件不能自含自身 SHA）；若同步失败则标记 `GITHUB_SYNC_PENDING` 并停止依赖动作。
- 下一步门禁：补证交付后停止；等待主控预审及后续 Gemini 独审确认/补证复核，未获授权不自行启动复核或整改。


## IF-WX-PLAYABLE-V1-REVIEW-CONFIRM-01 · HANDOVER-01 · 2026-12-18 Asia/Taipei

项目负责人在本次主控会话明确确认如下（重复确认合并为同一事件）。

> 确认自 8c14de765b4014968437cd1d2c2329bbc59e1294 至本次主控登记及 Gemini 复核接手，未同步事项 NONE。Gemini Neon High 选型及额度仍然有效，精确余额 UNKNOWN。

- **交接依据与状态。** 依 PM-002 §2、§4.4、§5 及 00aca1fe279c757a286d6ec50e606229f70d650c 预授权。此前 Gemini 于 21:26 +08 仅核验前置条件，因缺登记及当次确认而停步，未开始正式复核。本事件落实当次确认和事前登记，提交并远端读回一致后可进入只读复核。保留首次 GAP-03 程序缺口，不追溯补造，不宣告独审通过。
- **固定输入。** main dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19 的指针已核实。dev/if-wx-playable-v1 技术起点 7a634657e3d404ecef0137f70910b3de1aa7eea5，唯一源码候选 4b736efb098eba8671fd5db80ebcf013a178f1cb，工程报告 01c474a8f6ca00bb23c94789b030485ab5763673，原证据 fe1f30fea1315e1be4141f483d9bf1935d95b525，首次独审原文 1b7ae69840b30a2522326dbc848e12af084c2c2c。已核对 1017 接手 53ab412b7210962c98473ac95ced995d570374d6 → [补证报告及证据](evidence/SUPPLEMENT-01/SUPPLEMENT-01_REPORT.md) 411019b2ee8a2f858f938083ee77b858d19f38a2 → [同步回执](evidence/SUPPLEMENT-01/SYNC_RECEIPT.md) 8c14de765b4014968437cd1d2c2329bbc59e1294（本笔写入前远端 HEAD）。源码候选至回执仅本专项报告目录变更。
- **主控预审。** GAP-01 归档 TypeScript 5.9.3 检查退出 0，列出五个新增 TS 文件与 cc.d.ts，沿用原类型约束。GAP-02 历史摘录见 limit=50 查询及首鱼档案调用，8 条鱼获 ID、重量、时间和售价与原表一致；journal 无 fishId，仅按顺序及时间关联，无逐鱼独立瞬时完整快照。OBS-03 正向 17 项、归档校准样本 207/207.7 ms、两次截图警告数分列。预审支持送审，未在家机复跑；DEF-01 及 OBS-01/02/04 仍保留。
- **人员及权限。** DeepSeek 4.1 Flash 1017 已结束补证。原指定独审 Gemini Neon High 续任，仅对本轮增量及补证独立确认。前置回报为 Antigravity IDE、Gemini 4 Neon (High)、会话 63a08253-91f4-4749-b993-5e2bc573703e，内部路由与实例 UNKNOWN。既有 UI 参与须披露，接手时重新核实未参与本轮候选实质设计、实现、改动或补证。当前主控 ChatGPT（Codex 工作会话，GitHub 连接器，具体版本、额度 UNKNOWN）为唯一代归档人，不参与独审。指定分支 dev/if-wx-playable-v1 下 reports/frontend/IF-WX-PLAYABLE-V1/evidence/GEMINI-REVIEW-CONFIRM-01.txt 原样存声明及报告；若分件，声明另存同目录 GEMINI-HANDOVER-CONFIRM-01.txt。仅追加 TASK.md 必要索引，普通推送并独立远端读回。
- **交付与停止。** Gemini 核实本笔实际 SHA、固定材料和确认，先形成当次声明，随独立报告返回。沿用原 L2 与相关 L3 标准，逐项确认 A01～08、WX-01～10 及补证，区分沿用、实证缺陷、证据缺口和观察，限定 legacyPort 证明范围。禁止写仓库或工作区、重跑、构建、启动客户端、改源、整改、扩项、上传、冻结、合并、tag 或发布。材料缺失、非预期漂移、撤销缩权、独立性或额度问题即停报；换人另批。归档或核验失败标 GITHUB_SYNC_PENDING。复核交付即停，待主控原样归档读回及负责人裁决。

## IF-WX-PLAYABLE-V1-REVIEW-CONFIRM-01 · 收件与归档 · 2026-12-18 Asia/Taipei（具体时刻 UNKNOWN）

- 承接 HANDOVER-01，写前基线 1e8959e5ca23decc5b14bb8b1e50a0f30a0bab2b。负责人在本次会话明确授权主控仅将本机路径前缀替换为 `<WORKSPACE>`，归档脱敏副本并登记差异，原件留在 Library。仅调整本份报告原样入库要求，保留原授权历史。主控 ChatGPT（Codex 工作会话，型号细分及额度 UNKNOWN）按既定唯一代归档权限执行，无角色变化。仅新增副本并追加本索引，普通提交并读回，失败记 GITHUB_SYNC_PENDING 并停止。
- Gemini Neon High 的[操作记录、§2 接手声明及复核报告脱敏副本](evidence/GEMINI-REVIEW-CONFIRM-01.txt) 提交 cf3bd8228c3517b0a662a9f124d959f1de747ed3，已远端读回一致。原件 Library ID libfile_2e2d0c28b2e88191afe111c105e9986a，31,375 字节，SHA-256 `6af4b92b2f54b978a079118b548cc5714bd064152764a3f52cc01a64e6986803`。副本 31,335 字节，SHA-256 `7b609225570a518e9e0bc3c69dfb3b539e4fe605015cdeff9af396dcc949d3d7`。仅第 37、49、126、128、129、182、194 行共 13 处替换（工作区 11 处、用户目录规则示例 2 处），其余字节含 CRLF 保持。副本六条路径及敏感模式静态检查零命中。报告内待同步状态为交付时快照。
- 独审结论 PASS_WITH_OBSERVATIONS，限源码 4b736efb098eba8671fd5db80ebcf013a178f1cb 的模拟器隔离临时存储首钓。GAP-01/02、OBS-03 经复核闭合，GAP-03 本次手续满足，首次缺口保留。DEF-01、OBS-01/02/04 和既有观察延续。新增 OBS-05 经主控静态核对，旧归档 7 文件 163 处仍触发 WX-10 路径规则，未重跑测试，未改旧证据、测试或源码。禁止据此宣称分支全绿。
- 收件后停止，待负责人裁决阶段接受与 OBS-05 后续处理。未授权整改、下一阶段、冻结、合并、tag、上传或发布。
