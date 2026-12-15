# S2A-R1 CP1 · P1-R1 定点整改与受控恢复提案 v0.1

2026-12-16 Asia/Taipei。PROPOSED / OWNER_DECISION_PENDING；不构成修改冻结候选、增加预算或重跑授权。原TASK-S2A-R1-CP1.md与已批准CP1规格仍生效。固定P1工具29169b399b3cd25ca19949f3887698a685490d7b，原中止交付df58878a7375155e07654f7a3740dff4bcdbfc5e，原授权7eb5ab1dcd8b1be85797146965838f0f7445dcb8；原A2工具、实验配置、技术/设计等固定值不变。主控GPT-6.2，DeepSeek 4.1 Flash 1017拟继续唯一非UI实现者，实际宿主/额度及PM002 §5另确认，独审UNASSIGNED。CP1_BLOCKED，P1历史候选不改写；未达成A03/A05.b或R1-01/02，P3尚未启动。

## 1 裁决建议与资源

E01 attempt1确实建立两个真实域、真实initialize/START/commit，虚拟0ms/终态0/监督wall1044ms，不能豁免原2域。预算账本原记录8000B、最终含磁盘证据报告约69KB；实际全部证据字节及第二次拒绝启动/已执行纯测试实耗须据实复核并追加调整条，不删除原条、不猜为0。第二次supervise据执行者报告因wx EEXIST拒绝且未新增真实域；源码在spawn后才写supervisor，实际是否spawn及消费须核实；缺证标UNKNOWN并停止受影响预算放行，不凭报告断定零额外。旧目录曾落apps/reports、仓库内tmp；已保留迁移证据，不再回写；核对全工作区无残留/越权，若有未知文件停报，不清理他人数据。

建议仅将CP1累计真实域上限15→17，原失败2 + 原定15；E01一次新增明确run-id cp1-e01-attempt2，其余原case/run-id不变；不得再次运行attempt1或产生attempt3。其他累计上限全部不变（34h自然域累计、8300真实终态、30min实耗、256MiB证据、2GiB采样阈值、0普通/属性、C06/影子子上限）；按两个真实域分别计时和终态，不能只记REF/OBS一侧。所有失败/部分/纯专项、模型搜索与重放/影子计实耗；重放/影子不是自然域，但仅允许原规格定义的操作，不可额外推进完整应用或重新probe。原预算若不足停止申请，不自动增加。初次真实域0/0不抵扣任何既有失败；无授权则保持BLOCKED。

## 2 定点修复与硬验收（均需纯/合成RED→GREEN，不新建真实游戏域）

F01 比较器/输入不变性（已实证crash）：pair.ts:214-237。按EngineName对比结构，tryStart比较permit（当前未记录），applyCommand比较command，advanceUntil比较target/context全部正式参数（resolver以各自同指纹验证、不序列化函数），settleAttempt比较attemptId；可选字段双缺失合法、单侧缺失拒绝、两侧值不同拒绝。禁止全局将undefined映射null或静默删除不匹配字段；明确区分对象字段缺失、undefined、null及序列化契约，先在实际调用前取完整输入快照/哈希，调用后验证输入未变（现wrapEngine在run后才hash）。比较完整Result和commit/load/回执，结构化差异写原始日志。用同一实际比较函数的合成记录测试四种fn、双缺失、单侧缺失、context不同、permit不同、嵌套optional、RNG/返回篡改及输入变异，不得只测hash helper。确认每步公开read结果（含原规格要求的分页鱼/报告、命令回执）而非只摘要。原异常应RED并GREEN。

F02 路径安全：run.ts:23-26五级根应六级或由本模块向上查固定根标记，realpath校验实际Git根、PROJECT_CONTEXT/固定包身份、evidenceRoot严格属于repo/reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp1、tempRoot为同E盘独占目录（仓库外优先），不依赖CWD。拒绝逃逸、symlink/junction、错根、已有未知临时档。纯路径测试Windows路径/不同cwd/错误标记/越界；无真实游戏域。原错误路径与历史证据不覆盖，任何迁移另留原路径/哈希与处理记录。

F03 预占/失败/资源：run.ts:578-604先spawn后wx回执；main run可直接进入，ledger只在成功尾追加；assertBudgetProjection未检查累计虚拟/证据，runPairUnit只记一个域的虚拟时长及终态，终态混计重放/影子。新入口启动前核准清单/唯一attempt/run-id/前序状态、已有reserved/supervisor/summary/历史归档/ledger并原子预占；原cp1-e01必须永拒、attempt2仅负责人追加授权且预审放行后一次；其他未启动键一次。worker必须绑定该次预占/授权，直接run/重复/错误路径/错误manifest/未批准case不spawn不写游戏档；验证两个并发争同键仅一预占（合成进程/临时文件，不运行游戏），异常退出/超时/中断保留partial/最终或保守预占消耗；累计真实域逐域时长/终态、所有专项实耗、影子/重放单列、全部证据含日志/磁盘/索引按实际字节汇总，历史账本追加校正。运行中以剩余预算约束写入/时间/采样，拒绝超过剩余总额的最坏预占或按严格剩余硬停止；外层timeout不得额外赠15秒，监督实际时间计入，PID树仅本任务；RSS仍采样非OS硬限。缺失预算记录不得默认0。不得用全局删除/移动原预占实现再运行；完整CP3框架仍不提前建设。

F04 独立重放/影子（静态发现，P2未到）：run.ts:416-437重新new Solo并runCase全场景，实际上新增一个完整推进域，超出批准的仅逐结算纯重放；replay.settled包含stateHash而observedSettlements没有，canonicalHash比较结构不一致。取消整场景Solo重跑路径，直接在OBS每个真实settle回调捕获完整不可变输入，独立未包装production.settleAttempt(copy(input),id,resolver)比对完整Result，不进Application/仓库/时钟；原/重放同schema，实际结算、全状态、mustCommit与baitOverflow严格比，原始输入或可独立复原证据持久化（可用有界检查点/无损delta，必须证明恢复并比对hash），记录实际成本。逐顶层REF/OBS call在窗口可恢复时比较逐笔差集同序；窗口失效明确RED。E04影子当前用createFishingEngine自定义钩子（run.ts:265-299）而非纯production.advanceUntil，且只采settle内金币、按cursor必须增加可能错拒同刻合法节点，输出shadow.matched未assert（389-403）。改为原始production.advanceUntil maxNodes=1，按前后合法窗口提取全量终态/现金（含非结算补货）、同刻合法状态推进判据和严格调用/时长界，禁止越过原切片cursor或额外start，唯一允许差异逻辑revision；shadow.matched必须硬断言，无法证明等价BLOCKED，不能放宽。只执行E04首个>50切片，不增加其他影子。用合成测试验证重放比较shape、shadow false必失败、非结算现金与边界、同刻合法推进及无进展拒绝；不得伪造真实通过。

F05 C06域/随机门禁（静态发现，未运行）：run.ts:523-531两终态单元各重新deriveProbe()实际引擎推进，违反三域上限；probe必须只运行一次，持久化可无推进恢复的真实start/biteState、cast/context、分布、stream前置及hash（配置resolver重新只读构造校验，不重放probe）。c06.ts:260-278每窗口current=cursor是步长3/5并非连续偏移，须每次只沿该stream真实next前进1词，按最早满足0..9999，记录实际offset/词/前置状态；terminalState:347-363不得把offset0未初始化流写成undefined，沿正式next顺次构建或保持stream不存在，验证待采词相等。endpoint的color按官方BY_ID顺序、grade按正式GIVEN顺序（非猜测数组顺序），midpoint量化U53并正式weightDraw/individual断言；每次搜索和重建词调用/实耗实时累计，含personal-event、失败、offset重建，累计200000/60s，未命中停。个体候选直接用正式individual验证，不复制业务算法。probe与终态的锁定输入、RNG和真实终态/保存仍按原规格，不改seed/鱼/重量/条件。纯合成流测试含offset0、offset1非整块边界、最早匹配、末端9999/越界拒绝、累计词/时间硬停止、序列化probe重读不调用advance；实际probe与模型调用只在批准P2域，不借测试推进游戏。

F06 逐笔审计/证据可靠性（静态发现，未运行）：trace.ts:115-221以domainId='obs'泛化，跨run及epoch碰撞；终态时间唯一不是正式业务唯一键；末尾pending断言对任意candidate都真；confirmed仅看累计资产而未要求当期pending收入/支出与该物理提交变化闭合；EvidenceWriter.records全量留内存、Pair.calls/loads保留完整结果，资源风险。按批准schema真实runId/side/domainKey/epoch构造来源键、commitId/engineCallId及决定区间；允许真实不同attempt同刻，不允许同attempt重复；区分完成态无未决定事件与明确partial未确认；FAILED/CONFLICT丢弃收益，UNCERTAIN保持未决冻结停止，物理revision链及确认增量与逐笔pending严格闭合（初始受控基线单列）。取消事件独立记，不冒鱼获；保留真实command envelope/reply/关联鱼ID，不替CP2猜归属。独立审计从实际磁盘JSONL/无损记录读取，不能只用writer.records内存证明；有界缓存/流式比较与分块证据，保留必要E04首slice和完整差异，不累积全量state/trace；完整state输入哈希及重放可复验。合成负例：跨run同raw ID合法、同域同epoch重复拒绝、同刻不同attempt合法、pending尾未确认不能完成、缺失流水但提交累计变化、失败/不确定被计收益、区间重叠/跳号、状态/RNG篡改、预算/证据超限。若在固定资源内无法保存可复验证据则BLOCKED，不降标准。

## 3 执行与门禁（待负责人批准）

R0: 同分支实际HEAD、角色/额度/当次NONE或清单、旧中止文件SHA256/原始账本/实际资源核对；接手归档。
R1: 仅上述F01~06必要改动，原CP1白名单（domain/observation、cp1新工具/测试、cp1新证据/报告、EVENTS追加），旧证据不可改，budget-ledger仅追加。零新增真实域，原P1+新增纯RED/GREEN，必要静态tsc/固定依赖构建；冻结新manifest/指纹/精确argv、预算、原失败绑定，保留旧SHA。提交/推送/独立读回，停在 P1_R1_REVIEW_READY 由主控逐项预审。
R2: 主控明确放行后，仅E01 attempt2双域一次，完成原E01全断言、实际资源/原始日志/读回并停止待主控预审。若不通过不继续，不再追加尝试；若通过且预算充足，主控按负责人已批准范围放行原剩余顺序E02/E06→E03/E04/E05→C06各一次。P3仍按原任务书收口。所有节点正常Git提交、独立ls-remote/fetch读回，额度不足/同步失败/保护冲突/真实业务不等价/超预算停报；GITHUB_SYNC_PENDING不越门禁。CP2~4、S2B、BE010、核心/配置/契约/UI、历史证据、正式独审、冻结、main合并/tag等禁止项不变。此提案不授任何执行权；负责人需明确批准17域及F01~06、唯一E01再试和主控分段门禁，归档后才实施。
