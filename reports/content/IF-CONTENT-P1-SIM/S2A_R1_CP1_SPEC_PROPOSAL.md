# S2A-R1 CP1 · 主控技术规格及有限补测提案 v0.1

状态 PROPOSED / NOT_AUTHORIZED。依据 TASK-S2A-R1.md、CP0 FACTS/矩阵及负责人原R1框架授权。此文不构成CP1实施授权；负责人须明确接受CP0、批准本规格/预算/复用组及CP1执行，归档并按PM002 §5当次接手后方可实施。执行者仍指定DeepSeek 4.1 Flash 1017（具体当前额度/宿主须确认），主控GPT-6.2，独审UNASSIGNED。当前固定调查交付 e6f448ee43e95b7d5638c53d0c8c08682b8bf917，原工具 7559ca1df2c577699af3ae05d47dfefefb863d4c，原A3交付65fc2e4fe901739bf8ef17c0a24c842d57aaef05；其余固定SHA/七指纹见TASK-S2A-R1.md。CP1仅R1-02/A03、R1-01/A05.b及受影响的消费者确认验证；CP2~CP4、S2B均不授权。

## 1 最小实现结构

保留真实生产规则、1秒参考、原普通策略和历史清单/证据。建议新增 s2/r1/cp1/{pair,trace,c06,run}.ts 与同测试目录 r1-cp1.test.ts；仅必要改 s2/domain.ts、observation.ts（明确适配/观察注入），不改statistics/strategy/calendar/run/manifest/历史diagnostics或历史s2a-manifest；新增CP1专用manifest.json、README，代码指纹另计算，不用旧A2清单重新注册或执行。新增文件位于 apps/simulator/if-content-p1/s2/，测试位于 tests/content/if-content-p1/sim/s2/。不得新依赖、改packages/config/契约/S1/UI/根构建锁、复制核心算法、修改原证据。新增 evidence/s2-a-r1/cp1/**、S2A_R1_CP1_IMPLEMENTATION_REPORT.md、S2A_R1_CP1_TEST_REPORT.md、S2A_R1_CP1_MATRIX.md、S2A_R1_CP1_SYNC_RECEIPT.md；EVENTS仅追加。旧入口保留默认拒绝S2B，不利用导入绕过门禁。

## 2 R1-02 观察器可信度

### 2.1 双域与逐调用等价

pair固定seed89、固定config resolver（每侧独立实例且相同七指纹）、独立Clock/Identity/ThreeSlotSaveRepository/存储、相同初始状态、相同命令及自然时间。REF使用未包装createProductionFishingEngine()，不走monitor、不得以另一monitor充当参考；OBS使用实际待交付monitor.engine。外层仅记录每次引擎接口/真实仓库操作的输入、返回、commit预期与实际结果，不改入参、返回、时间、节点/保存策略；REF/OBS各自独立运行，不共享可变state、RNG、文件或锁。可用外层委托记录器捕获tryStart/applyCommand/advanceUntil/settleAttempt；REF内部结算不可见，不能冒称直接观察。相同根seed/ID生成序列使业务原始ID可逐字比较，域隔离使用run-id+side+domainKey；若正式storageDomain导致合法身份字段必然不同，预先列精确字段映射（不允许模糊删除全部ID/epoch/revision），其他完整结构deepStrictEqual。所有调用前后输入不变；逐次比较完整Result（包含失败码）、state（含RNG、environment、fish/owner/archive、记录/claims、ledger、stats、offline/report、命令receipt、逻辑revision/seq、cursor/phase/attempt/prepare），processedNodes/reachedTarget/mustCommit/notices/baitOverflow。仓库真实load完整state/epoch/revision及commit kind、expected/actual物理revision逐次对照；每生命周期/命令返回后比较完整公开回执与读视图及确认态，不仅资产摘要。结构化差异首个JSON路径、实际值、调用序号留档；大状态用稳定排序键的canonical JSON SHA256与深比较，不能仅哈希部分字段。无失败/中断时每个计划域必须到实际期限，重复同刻/同seq真实操作一致。FAILED注入只发生在OBS与REF各自同一个预注册命令的真实保存端口前，明确为受控端口故障，不冒称实际磁盘事故；保留冻结态、磁盘load未变、同域重开、合法再提交一次成功。

### 2.2 逐笔事件、确认水位和跨窗

建议最小新增记录schema（只模拟工具）：每行 domainId/runId/side/epoch、eventSeq、engineCallId、kind；candidate包含before/after资产、lockedAttemptId/cast（从结算入参取，不从结算后选择猜）、settlement完整结果、cash entries原字段、来源（TRY_START/COMMAND/SETTLEMENT/ADVANCE_GAP/ADVANCE_TAIL）、command envelope/结果关联ID、pre/post state hash、sessionId。每笔源键JSON.stringify([domainId,epoch,entry.id])、每终态键[domainId,epoch,attemptId]，命令seq与commit物理revision独立；不通过改业务epoch制造跨域全局唯一。涉及取消须另记录真实CANCELLED/水位增量，不能计成钓获。对每次成功settle保留完整输入或可独立复原的证据，并以新建的原始production.settleAttempt(copy(input),id,resolver)作只读独立重放，比对完整Result（含state、settlement、mustCommit、baitOverflow）；重放不进入实际域、不计自然终态，不把它当独立自然样本。逐笔现金以每个短观察边界lastGold锚点查找+balanceAfter/GoldIn/GoldOut闭合，锚失踪立即失败；raw REF每个顶层engine call独立比较before/after ledger保留差集及累计计数，在窗口可恢复时与OBS同call逐条同序比；窗口不可恢复标RED而非伪造，必须用OBS逐笔与真实累计、原始结算重放交叉验证。逐次终态序号/数量闭合、REF窗口内实际保留项与OBS对应、每slice tail及完整state与REF相等；在长例至少取得单真实slice>50终态及实际跨1000流水，旧末态差集RED、OBS不漏且逐结算重放及累计闭合。额外独立参考：仅对E04首个>50切片，允许用其REF原始输入、相同target/context/正式引擎且maxNodes=1逐片推进到原slice cursor（原切片未达原target时不得引入额外start，遵循原推进在该边界可start语义），独立提取各片新终态/流水，比较OBS同slice全量顺序与最终业务状态；微切片引起的逻辑revision差异仅在此独立影子校验允许并披露，不与双域精确对照混淆。不保存影子、不创造新登录、不拆真实会话；若同刻组/边界导致无法严格等价，保存反例并BLOCKED，不改变正式推进。若重放/影子成本超预算停止；重放与影子计实耗、内存、证据，影子虚拟跨度单列且≤8h、节点调用≤10000，不计独立自然样本。

确认流：以真实仓库COMMITTED为唯一确认信号；记录commitId、domain/epoch、expected/revision、afterEvent/through及实际提交state hash与资产。每个candidate至多归入一个决定区间；FAILED/CONFLICT记录被拒区间、不得计收益，重复同刻/重开不得重复计；UNCERTAIN只能记未确认并冻结/停止该域，不能断言磁盘未写成功、不得自动认定回滚或继续统计（实际UNCERTAIN全矩阵非本次授权）。COMMITTED前后的全量差异、真实终态/金币/XP/点数/claims/鱼所有权和库存上限均需验证；事件被后续丢弃时保留原始记录。REF提交累计和OBS已确认账本闭合，gold非负、points守恒、XP及水位单调、唯一fish/terminal/claim、PENDING≤1、仓容量规则；不假设已出售归档永远保留。保留实际ID与完整来源供CP2使用；本轮不改归属算法，不把未提供fishId的手售条目强配来源。只读审计需按domain隔离、独立从trace复算确认区间/收支/终态；同样的金额不等于同一笔流水。合成负向最少：跨域同原ID不误去重、同域重复拒绝、cash锚丢失、等额正负漏记、未确认计入、区间重叠/跳号、篡改一项完整状态/RNG触发差异。保留RED→GREEN，不伪造生产失败。

## 3 固定CP1真实补测清单（提案）

所有E组seed89，两独立真实域REF/OBS（12域），均实际应用/仓库。时间单位虚拟ms，使用原C02~05脚本已知合法动作，禁止更换seed、挑结果、另加自然样本。E01: C02磁盘域：新档START，30,000 hide，210,000 show，重复同刻show、同域重开，完整读回。E02: C05手售受控1级20金、买虫饵、真实START/tick70,000，按原C05固定TIME_DESC首个可用鱼且原断言、SELL_FISH合法确认；E03: C05自动售及补货受控1级30金，retain空、sell WEIGHT>=1、补货batch1 reserve0 STOP、虫饵，hide→240,000 show；E04: C03真实新档SEL L_NEW（即实际enum SELL_NEW，retain/sell空）、免费饵、hide→28,800,000 show，必须新见单slice>50终态；E05: C04受控8级20000金、SELL_NEW、retain空、WEIGHT>=1、补货batch1 reserve0 STOP、虫饵，hide→28,800,000 show，真实累计>1000流水且旧末态差集漏记；E06: C02失败域，新档START、tick60,000、按原C02固定TIME_DESC首尾条件选择未手锁鱼（第一条符合），故障注入下一真实commit，合法SELL_FISH confirmProtected=true 返回SAVE_IO、真实load不变、重开后同命令一次成功且现金只增一次。E01与E06必须真实三槽磁盘域，各用E盘独占临时目录，其他内存FilePort仍真实ThreeSlotSaveRepository。短例每域≤20终态，长例每域≤2000终态，原始输入不成立即BLOCKED，不替换用例。实际离线回执、已确认状态及完整轨迹均保留。C03原STOP邻例和历史跨窗RED只作为历史见证（见§5），不新增STOP长跑。

## 4 R1-01 C06精确验证

原乌鳢免费饵零权断言FAIL保持原样；新case名 R1-C06，不覆盖旧C06目录/manifest。固定P1/竹竿/尼龙/免费饵/1级0金/seed89，不修改规则、配置、鱼、fight节点、终态字段或伪造RNG。新增最多3真实域（probe、overload、legal）。以官方randomApi.next（独立纯调用）、官方weightDraw（@idle-fishing/game-core/math）、coreModels.distribution/individual/combat/capture等公开接口；不得复制业务抽样算法、改引擎或直接构造假terminal。所有受控输入明示 CONTROLLED_RNG，不计普通样本。

C06.a 第一域probe：隔离1级0金受控初始态（真实initializeState/固定配置），如需排除替代事件只预先沿STREAM_PERSONAL_EVENT真实next推进至第一个u>=config.probability.replacementCap的前置状态，记录所有偏移及实际u；wait与environment流不改变。用真实START/正式advance，maxNodes=1到首次实际FIGHTING/锁定bite，记录确切biteAt、cast、真实环境、分布与前置状态；不改配置，若30min内无合法bite或不具备所需正权则BLOCKED。该域不要求终态，仅诊断锁定输入，明确未完成。相同初始态/环境时间及待验证的RNG流独立性是后两域前提。

C06.b 使用实际bite的cast/context及正式分布，明确pop.p1.wulie不入正权、pop.p1.caoyu正权且LARGE>0，pop.p1.jiyu NORMAL及normal/gold.crucian均正权。采用官方grade顺序GIVEN、颜色BY_ID；选正区间中点并量化到U53 lattice（再用官方weightDraw断言实际所选），重量draw=0及1-2^-53；输出鲫鱼NORMAL 81/200g，normal/gold.crucian同重的完整fish、combat、capture（五固定draw=0.5）及公开售价/XP口径可观察结果，比较战斗与捕获计划相等；草鱼LARGE 6000g正常色公开模型physicalPass=false及实际sustain/burst/load、failure node，鲫鱼正例physicalPass=true。不能把端点模型输出说成真实自然捕获。

C06.c 后两域真实终态：用同一初始状态/合法START与相同真实时钟，纯RNG前置搜索在seed89的独立species/individual/capture流选择最早合法窗口，personal-event非替代沿用probe前置，wait/environment原样。species按官方weightDraw实际锁定分布命中固定种群；individual按连续三词调用正式individual，负例固定草鱼LARGE正常色5900..6000g、正例固定鲫鱼NORMAL正常色81..200g；capture按连续五词调用正式capture，负例首个failure node必须为LINE_PHYSICAL（杆线同18N，实际正式判据），正例无failure node；选择每流最早满足预注册谓词的前置RngState，仅用真实next递推可达词，不直接编辑随机字或fish/fight。每流候选偏移0..9999，全部模型词调用合计≤200000、实耗≤60秒（计入总预算），不可命中则BLOCKED，禁止扩搜索或改目标。完整记录初始RngState、stream偏移、U53词、实际bite与锁定结果；真实应用推进（1秒参考）至第一真实终态，确认实际锁定fish/cast/environment与预测匹配，负例FAILURE/LINE_PHYSICAL/physicalPass=false且实际失败XP=0（若存在独立正式奖励则如实分列并报主控，不篡改总XP）、无捕获/销售收益，正例SUCCESS及合法鱼获/XP/所有权；实际保存COMMITTED及load证明确认，若需要以同刻onHide正式提交，禁止为取样制造额外终态。原C06只证明零权错误，不认定核心缺陷；本轮如生产真实结果矛盾即停止上报，不修核心。实际真实重量范围与精确6000g模型端点明确区分。

## 5 预算及历史证据复用申请

CP1新增上限：普通0、短属性0、专项15真实域（E01~06各2+C06最多3，任何失败/中断均计数，无自动重试），累计自然诊断时长≤34h；短域各≤30min虚拟/20终态/2min墙钟（C06 probe可5min墙钟），长域各≤8h/2000终态/5min墙钟；全体真实终态≤8300；影子和纯重放非自然域但计墙钟/资源，影子上限见§2.2；累计模拟/专项/纯模型及影子实际墙钟≤30min，不含依锁构建/安装、Git、文档；新增证据累计≤256MiB，RSS采样停止阈值2GiB，单进程记录峰值。原A阶段预算/消耗独立保留不重置，不启动任何H/F/7d/S2B。CP0显示C盘仅5.4G、E盘44G，运行前重查E盘至少2GiB可用且独占临时目录，临时档/证据置E盘；资源不足停止。有限CP1用外层wall超时监控、taskkill /T /F（核对本任务子进程PID/树，不杀其他任务）、内层每边界守卫及证据字节计数；外部RSS采样可辅助，2GiB不是OS硬限，超限/超时保留日志和partial；正式Job Object/批次硬闸留CP3，不称A01.c或A06.c关闭。若连有限监督也不可实现，停止并报告，不增加未经批准组件。先固定清单/argv/source hash/budget远端读回后运行。所有资源实际计数，任何失败不擅自复跑。

复用请求（需负责人批准且逐组满足PM004 G6.2）：原C03/C04 RED只保留历史反例，本轮E04/E05须新实测；原C03 STOP邻例、C07/C08原特定模型/事件见证可作为原候选历史证据，不当CP1新增PASS；原H/F/7d及日历、策略结果仅保留历史有效见证，CP1不重跑不意味着新候选复用通过；C02/C05正反本轮E组定点重验；涉及新源码的正式复用结论到CP4按受影响依赖及消费者实测逐组确认。所有历史失败、GAP/ISS/S1-OBS保留。

## 6 检查点、验收及授权边界

P0接手：确认实际HEAD、角色/额度/NONE或清单、全heads/clean/固定指纹，事件提交读回；P1工具与单测：固定输入/命令/预算、RED合成负例及GREEN，专用tsc/现有锁构建（必要时npm ci依锁，不改锁）、新增专用单测，原静态相关测试，提交候选/manifest/source hash并读回；P2仅E01~06与R1-C06有限补测（先E01/E02/E06，再E03/E04/E05，最后C06；首个异常保留并停受影响组，预算/核心风险/等价失败即停止所有依赖组，报告主控）；P3报告、A03/A05.b闭合矩阵、原始证据SHA256和独立远端读回。全部硬必验成功才能S2A_R1_CP1_REVIEW_READY，仍待主控预审，失败BLOCKED/REWORK_REQUIRED；S1-OBS-03是否关闭由主控在证据完整后裁决，不由实现者自封。CP2~4以及其他A项不自动关闭；正式独审不启动。每段正常commit/push、独立ls-remote --heads origin、fetch读回、完整白名单/实际SHA/命令退出码/资源/剩余/失败留档；不force/amend/rebase。同步失败GITHUB_SYNC_PENDING。禁止改固定引擎/配置/契约/UI/历史证据、BE010继续暂停、不进入S2B/S3/P2/正式非实验包/生产绑定/正式独审/冻结/main合并/tag。
