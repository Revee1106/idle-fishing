# IF-CONTENT-P1-SIM · S2A-R1 CP0 正式任务书 v1.0

依据同目录 TASK-S2A-R1.md 与 OWNER-S2A-R1-STARTUP-AUTH-01。执行者 DeepSeek 4.1 Flash 1017，主控 GPT-6.2；仅工程接手、只读事实调查及必要归档。规范分支 dev/if-content-p1-sim；建议现有 E:\idle-fishing-sim（目录未知先核验；无需离线包）。禁止修改任何模拟器/业务/测试源码，禁止新游戏推进、诊断、构建、安装或执行测试套件。CP1~CP4未授权。任务性质事务性调查和证据整理，不要求执行者设计整改。

## 1 接手先决门禁

先只读核验实际远端 main 及目标完整HEAD、实际分支和完整heads；读取 main PROJECT_CONTEXT.md、AGENTS.md、DEVELOPMENT_STATUS.md、DEVELOPMENT_PLAN.md、DECISIONS.md、ISSUES.md、PM002/PM004、专项TASK/EVENTS/原S2A任务书/报告/预审/新任务书及适用AGENTS。当前授权归档提交实际远端HEAD须与主控提供的完整SHA一致。负责人按PM002 §5明确当前接手任务、实际SHA、DeepSeek实际平台模型/可用额度、未同步撤销/缩权/角色或授权变化及影响任务的关键决定 NONE 或清单；未获得则只读，不能自行写NONE。实际宿主/路由/精确剩余额度可UNKNOWN。核对git status --porcelain=v1 -uall、branch/upstream、ahead/behind、stash、remote、绝对路径（远端URL去除凭证），不修改其他工作区。允许确认后仅正常 fetch/ff-only 同步干净目标工作区；若本地存在独有提交/未提交/未预期修改或SHA漂移，停止报告，不清除。接手事件记录并push/独立读回后才进入调查。已明确授权的必要归档与一般交接门禁区分。

## 2 必验调查清单（CP0-01~08）

CP0-01 远端及完整树身份：git ls-remote --heads origin 完整输出；对照TASK-S2A-R1.md 全部固定SHA；git rev-parse HEAD、git rev-list --parents 和 git diff --name-status / --raw -z 等完整本地Git对象差异（不得仅用API 300条）；比较原S2A启动 ccf657a106b87fd48b3fb4dce43e7dfb0cd3a2d8→A2工具、A2→交付、交付→当前接手，列实际路径数、状态、白名单外差异；分别证明S1及历史材料、packages/core/application/contracts/config、根构建/锁/UI保护，技术基线相关树对照；七项固定配置实际Git blob及工作树SHA256、CRLF情况单列，不擅自修正；发现差异立即停。后续只读核验不可冒称构建/运行通过。

CP0-02 环境能力：实际Windows/PowerShell/Node/npm/现有TS与Git版本（只读版本或本地元数据，不npm ci、npx联网或构建）；工作区/磁盘可用容量、路径/权限、已有依赖状态。调查外部子进程超时、进程树终止、峰值RSS与采样/硬限制的现成平台能力（Windows Job Object或其他现成接口是否可用、可观察性及局限）；仅查询文档/本机能力，不启动游戏、压力进程或编写/执行新的监督脚本，不改系统配置。UNKNOWN如实记录，不能以采样值宣称硬限。

CP0-03 观察/保存调用链事实：针对 s2/domain.ts、observation.ts、calendar.ts、sample.ts、boundary-diagnostics.ts 及实际解析到的生产 engine/application/save 实现、类型定义，给出函数签名、文件:行号、调用方向、输入输出、是否变异、真实 onHide/onShow/tick/applyCommand/advanceUntil/settleAttempt 边界、maxNodes/cursor/mustCommit/reachedTarget、同刻组/自动补货、50终态与1000流水窗口来源、所有正式commit结果与重开/FAILED确认。列完整 GameState/RNG、epoch/revision/seq、终态/流水/鱼/claim身份字段和实际生成规则，尤其跨域重名与确认范围。指出未包装生产引擎能否由现有接口独立对照、哪些数据可见及不可见，不编写方案或更改实现。

CP0-04 C06前置事实：读取固定配置及正式distribution/individual/combat/capture/settle实现和旧C06脚本/摘要/trace；输出P1竹竿/尼龙/免费饵、原乌鳢零偏好、草鱼LARGE静态档/倍率/偏好/克端点、鲫鱼NORMAL与金色条件；列真实锁定cast、正权、物理终态与失败XP、合法受控RNG输入的正式字段/代码位置、已有C06失败链。只核对静态事实，不调用模型、不抽随机、不选择替代样本；物理结果和运行时正权保持NOT_RUN。

CP0-05 策略/统计数据源：检查 strategy.ts、statistics.ts、manifest.ts、calendar.ts、sample.ts、run.ts、公开ReadApi/Command及正式GoldEntry/AttemptSettlement/CatchArchive/Fish及售卖/补货/升级/奖励处理。列现金reason、每笔流水的源ID/关联鱼ID/attempt/cast/selection/数量与时间、是否可由已归档trace唯一恢复；手动批售跨钓位、自动售、付费饵成本、一次性奖、装备/鱼护支出、受保护鱼、pending、确认失败、登录事件、首次水库解锁/捕获/出售、仓储与时间归因分别给可观测证据/缺失字段。列九策略与12cell当前实现和原TASK要求差异（含资格/预算/保护/分页/批售/探索/选择及离线禁止命令）；只陈述事实，无法归属标UNKNOWN/NOT_OBSERVED，不提自定算法。

CP0-06 批跑入口/恢复事实：列当前注册manifest、诊断、CLI选项/命令、路径/预占/唯一键/索引、hash输入、预算检查位置和中断后保留情况；B0/B1/B2计划实际可执行性、B-H/B-G/B-F/B-C与R01~22场景缺口，现有进程级限额和单进程检查的区别。只读代码和历史日志，禁止运行run/diagnose/plan/registration/verify/summarize等工具入口；不伪造批次授权。

CP0-07 原证据及复用事实：在Git对象或实际工作树原始字节上独立核验A3 575项SHA256索引、回执独立索引、各关键报告和固定工具指纹，记录总数/匹配/缺失/不匹配，区分blob及CRLF；保留原数据不修改。以A01~06矩阵和R1-01~06逐项列已有原证据SHA/路径/实际结论/适用条件/受影响依赖/缺口、建议主控考虑复用的组（C03/C04旧RED、H/F等），但不得批准复用或将旧FAIL当PASS。列普通10/属性6/专项12域/1054.522秒等历史消耗及证据量来源、原08 R01~22保留状态。只做文件哈希与读取原轨迹，不新增模拟；大型轨迹允许流式读取，禁止整份复制或生成重复大证据。

CP0-08 交付完整性：报告所有CP0-01~07结果，按R1六组列主控需要解决的真实问题、文件/接口及证据定位、无法确定的字段与依赖，列后续待批准项目（CP1输入/精确规格/预算等），无自行设计或实施建议冒充决策。全路径白名单检查、证据索引、提交/远端读回、实际模型和交接信息。主控后续将据此制定CP1；CP0完成不等于A01~06通过。

## 3 写入白名单与资源

仅允许新增同专项目录下 S2A_R1_CP0_FACTS.md（CP0-01~06、08）、S2A_R1_CP0_EVIDENCE_MATRIX.md（CP0-07与A/R项）、S2A_R1_CP0_SYNC_RECEIPT.md、新证据目录 evidence/s2-a-r1/cp0/**（含handoff/readback、命令stdout/stderr/exit/耗时及SHA256SUMS），以及 EVENTS.md 追加事件。TASK-S2A-R1.md、TASK-S2A-R1-CP0.md及一切其他路径只读。允许临时调查文件在独占临时目录或上述证据目录，禁止复制旧大型轨迹、泄露凭证/私人资料；禁止全局Git/环境配置变更、安装、构建、实际模型/游戏调用。新增游戏预算普通0、属性0、专项0域、自然推进0ms、游戏测试0次。调查证据新增建议硬帽32 MiB（原证据只做哈希/引用；超限先停申请，不删除失败证据），不新增任何游戏测试预算。该帽为本任务框架内保守调查约束，不扩大资源授权。

## 4 同步与完成

H0：当次负责人确认、正常同步并独立读取后追加接手事件，提交推送并读回才开始调查。
H1：CP0-01~07只读调查；按检查点留档，原始证据SHA索引不自引用；有缺失明确标记。
H2：CP0-08报告及事件，正常commit/push；git ls-remote --heads origin 独立查询并保留输出、fetch、读回具体文件及SHA256；另行同步回执时记录前一实际候选和回执最终实际HEAD，不自引用。读回所有新增报告及证据索引，核验新旧树仅白名单路径、EVENTS原文完整保留、保护分支不变。报告最终实际完整SHA/路径、本地clean、实际已执行与NOT_RUN、模型/额度、未同步清单、剩余工作。若遇SHA漂移、冲突、证据不一致、权限/额度/平台能力异常，停止受影响工作，保留日志、报告主控；同步失败GITHUB_SYNC_PENDING，不越门禁。不自行调整工程实现或测试标准。

完成标准：全部调查项均提供可核验事实和明确未知/缺口，保护/身份/归档闭环成立，才能 CP0_REVIEW_READY（不是验收通过）；若必要调查/安全/同步阻塞则 CP0_BLOCKED 或 GITHUB_SYNC_PENDING。CP0不能宣布S2A_R1通过、关闭R1问题或继续CP1。后续CP1~CP4另行授权。BE010暂停、Gemini独占UI及全部禁止项保持。
