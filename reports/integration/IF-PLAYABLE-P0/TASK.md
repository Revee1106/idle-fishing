# IF-PLAYABLE-P0 · 现有游戏工程运行与首次体验验证

## 1. 目标与边界

P0 对应 PM-004 的可玩版本路线第一阶段。只运行现有 FE-003 R3 隔离 Web 开发场景及其真实 BE-009 业务运行时，让负责人可以亲自玩，获得实际界面和体验问题。不是实现、正式版本、平台发行、BE-010 修复、FE-004 或 IF-012 联调验收。不得为了 P0 通过改任何业务/构建源或绕过既有门禁。不要求重跑历轮全量套件、不新增测试体系。

规范类别：联调（integration）；分支 integration/if-playable-p0；静态任务书本文件；唯一动态事件记录 EVENTS.md；最终交付 RUN_REPORT.md 与必要脱敏 evidence/。任务创建、授权、角色见 EVENTS.md。启动归档由 GPT-6.2 主控完成，Codex 为负责人指定的工程执行平台；实际运行模型/档位/额度、接手会话待核实，不据平台名称猜测模型。正式独审 UNASSIGNED；工程自验不等于独审或负责人最终裁决。负责人另行确认本任务 main 持久指针、Codex 实际选型及接手确认后，完成必要远端接手归档再开展运行。不得把 PM-004 指针登记等同于本新任务已登记。

## 2. 固定输入及工作区

- 远端： https://github.com/Revee1106/idle-fishing.git
- 当前导航 main（登记 PM-004 后）：ed38639f52bc5021d71756dedde7337d9567ddf4；PM-004 启动方案 7236032696c584d869bd25a7c790d9f79c122329。启动时重新核验实际 main，若仅新增本任务指针，以实际授权登记 SHA 为准；其他关键漂移先核对。
- FE-003 R3 代码构建候选（唯一实际构建 SHA）：c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3。
- dev/fe-003 负责人 R3_FINAL_PASS 归档及本任务分支创建基线：1df727d46759f5e0427a20c6e6f21c13722fa571（不是构建代码 SHA；限定 R3 裁决，不是整包冻结）。
- BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4；冻结归档 f152de61fd5a4adeba14991e5dc3489d92eb0105。
- dev/be-010 3337c9303d2f4107d13264f8287f83fd6443ceda；RR4 S1 暂停，不接入、不写入。
- 已有工程 E:\idle-fishing、E:\idle-fishing-frontend、E:\idle-fishing-backend、E:\idle-fishing-review（实际电脑路径/状态 NOT_RUN）。先只读核对现有目录、git worktree list、status、完整 HEAD、未跟踪/未同步文件（不读取无关私密内容），不覆盖、不清理、不切换现有工作区。使用新空目录的独立 clone/工作树，例如 E:\idle-fishing-playable-p0（运行，detach 精确代码 SHA），E:\idle-fishing-playable-p0-report（归档，本任务分支），以及独立浏览器测试 profile，目录冲突则采用新唯一空目录并记录。严禁在归档分支（含 integration 报告变更）上代替精确代码候选构建。优先使用已安装工具、固定版本及锁文件；不得修改全局 Git/代理、依赖清单、锁文件、工具版本或安装未经批准依赖。

必读：实时 main PROJECT_CONTEXT.md、AGENTS.md、DEVELOPMENT_STATUS.md、DEVELOPMENT_PLAN.md、DECISIONS.md、ISSUES.md 与相关 DECISION_LEDGER；PM-002 GOVERNANCE_PROTOCOL §2–5；PM-004 TASK.md；BE-009 FINAL/FROZEN_BASELINE.md；FE-003-R3/TASK.md（含最终裁决）、IMPLEMENTATION_REPORT.md；FE-003/IMPLEMENTATION_REPORT.md；候选 apps/game-client/AGENTS.md 与实际构建脚本、Fe003DevBootEntry.ts。若本地缺固定对象，正常 fetch/clone，不替换基线。

## 3. 执行步骤

R0 接手门禁：完整枚举远端 heads，核对 main 持久指针、任务分支/HEAD、固定依赖及授权，确认当前实际 Codex 选型、额度/会话（不可见 UNKNOWN）、负责人当次无未同步撤销/缩权/角色或关键决定（NONE 或具体清单）。登记接手 EVENTS.md，正常非 force 提交推送并读回后再执行。主控启动归档后 Codex 是本任务报告唯一执行写入者，主控不同时写。未知/不符只读，停止受影响事项。原 DeepSeek 本地未同步成果仍 UNKNOWN，不读取/改动其工作区；若与本任务存在实际依赖冲突先核对。

R1 工程准备：新隔离运行工作区固定 HEAD c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3，检查冻结 BE009 祖先关系与受保护路径差异，按 FE-003 已有同步脚本执行原校验。记录 git、Node（历史 Node v24.20.0）、npm、TS 5.9.3、Cocos Creator 3.8.8、Chrome/Edge 版本和路径。检查已有 Cocos 默认路径 C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe 或本机实际同版本路径；仅当前进程环境变量 COCOS_CREATOR_EXE 允许设置，缺失/不兼容记录阻塞而不改脚本。锁文件按 npm ci 安装既有依赖，不变更 manifest/lock；构建生成物只在新运行目录的正常忽略路径，日志/证据写到外部临时目录或归档工作区。确认构建前后跟踪源码零差异、无额外非忽略未跟踪文件，若发现漂移先停止，不用 reset/clean 掩盖。

R2 仅构建现有目标：在运行仓库根目录执行 npm ci；node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev；node apps/game-client/scripts/verify-build-artifacts.mjs --targets=web-mobile-fe003-dev（可选 --out 指向外部报告路径）。按脚本真实退出码/检查结果判定，保留原始日志、实际 artifact provenance/最终 gate JSON（脱敏），不要自行生成 PASS。若缺工具、构建失败、冻结指纹/产物校验不通过，记录命令与真实原因；不修改任何构建脚本、配置、场景、测试，也不复用未经验证旧包冒充成功。唯一目标 apps/game-client/build/web-mobile-fe003-dev/，不要求其他五目标、正式 MainGame 或微信包重构建。

R3 运行：使用现有本机静态服务（如已安装 Python 的 py -m http.server 8765 --bind 127.0.0.1 --directory "<实际运行目录>/apps/game-client/build/web-mobile-fe003-dev"），选择未占用端口；只暴露该构建输出目录到 loopback，不对公网/局域网开端口，不安装新依赖。记录实际启动命令、URL、浏览器 profile 及复现步骤。以新独立 profile、同一固定 localhost origin 实际访问，验证 indexedDB、navigator.locks、加密随机能力及真实 UI READY。使用普通 URL、默认真实时钟/autoTick；不传 autoTick=0、wallOffsetMs/monoOffsetMs、deferInit 等故障控制，不调用 harness 修改业务状态、直接写档、发奖或跳过 UI。可只读观察状态/控制台，明确区分手动真实操作、自动化 UI 操作、历史报告。仅测试存档，不触碰用户旧档；保持 origin/profile 一致以验证重开。服务如仍运行，告知实际 PID/端口及停止方式；若执行环境不允许保持进程，给负责人原样重启命令和固定目录，不声称后台持续运行。

R4 最小体验矩阵（用真实 UI、正常游戏时间和实际结果；不要为了达到条件伪造资产/鱼获/经验）：
- P0-01 建档并进入主界面，观察初始状态、可用免费钓鱼入口、无致命控制台异常。
- P0-02 地区/钓位/装备/鱼饵选择、开始、停止、继续；真实捕获至少一条鱼，记录等待时间/鱼获前后。
- P0-03 按既有 UI 支持出售鱼获、金币/经验/等级变化，验证基础交易；不要假设出售必定发 XP，按冻结规则观察。
- P0-04 在真实成长和可负担条件下验证升级/加点、购买鱼饵/装备、解锁反馈；条件未达到记 BLOCKED_BY_TEST_FIXTURE 或 NOT_RUN，不修改数值或强行刷资源。
- P0-05 打开仓库、图鉴、水族馆及其他已有主要入口，按实际可达条件查看/操作，记录空态和易用性。
- P0-06 正常切后台/返回、关闭页面后用同 origin/profile 重开，观察真实离线报告和已确认进度。记录离开/回归实际时间、金/鱼/经验/报告前后、是否重复结算；时间过短或未满足冻结门禁如实说明，不强制推进系统时钟。
- P0-07 广告显示不可用或明确受限，不出现真实/伪造发奖；核心钓鱼无强制广告依赖。若 UI 允许安全尝试，仅观察合法拒绝；不调用真实 SDK。
- P0-08 界面体验：正常竖屏窗口，截图主界面、钓鱼结果、商店/仓库/图鉴/水族馆代表页、重开或离线报告；记录实际操作路径、界面不足与可复现阻塞；如无法操作浏览器，至少验证构建和可访问并交给负责人手工操作，不伪造截图。

每项 PASS/FAIL/BLOCKED/NOT_RUN、证据与未达条件。业务代码缺陷只报不修；正常玩家丢确认存档、卡死、重复收益等标阻塞。不得因界面简陋/内容为开发夹具阻断已可运行交付；同时不把隔离测试内容当正式配置。可以分阶段完成：启动成功但部分玩法未验证报告 PARTIAL，不要求无休止长时间挂机等条件，保持实际结果。

## 4. 交付与停止

在 integration/if-playable-p0 唯一允许写入 reports/integration/IF-PLAYABLE-P0/EVENTS.md、RUN_REPORT.md、evidence/（必要脱敏截图/最小日志/真实校验 JSON；不提交游戏存档、浏览器 profile、密钥、机器私有信息、构建包、node_modules、临时缓存）。TASK.md 静态任务书保持；无业务代码、测试、配置、其他报告或 main 写权限。原始大日志保存于本地路径，给摘要/哈希；不得改全局 .gitignore，必要明确日志以受控方式单独纳入。对非日志敏感数据先检查，不泄露私人信息。每次报告提交前核对远端 HEAD、单父非 force 正常推送、独立读回 SHA 与文件路径、保护范围零差异。若并发/权限失败停，GITHUB_SYNC_PENDING 与具体补档内容交付；不强推、不回滚别人。最终报告一页核心摘要＋必要证据，含可玩 URL/启动命令、实际运行目录/profile、构建 SHA/版本/结果、P0-01～08、已能玩/不能玩、缺口及重现、NOT_RUN、远端与本地状态、未同步事项。结果标签 IF_PLAYABLE_P0_RUN_READY（构建及真实启动通过且可复现；玩法逐项披露，非最终验收）、IF_PLAYABLE_P0_PARTIAL（部分运行/验证）、IF_PLAYABLE_P0_BLOCKED（无法运行或核心阻塞）；均待主控/负责人验收。真实微信、正式发行、广告、平台锁、正式配置、FE-004、R5-B 全部未授权/NOT_RUN。完成即停止，不开启后续任务。

停止条件：授权/实际角色未知或不符、未登记指针、固定基线漂移、受保护源码变更、已有工作区或数据风险、缺工具或已有门禁不通过、未知并发/归档失败；仅必要已获授权记录可进行。不得绕过错误或擅自修复。后续 P1 内容、P2 正式联调、BE-010、冻结/合并/tag、正式独审等全部独立授权。