# IF-CONTENT-P1-SIM · S2A-R1 CP1 正式任务书 v1.0

日期：2026-12-15 Asia/Taipei。依据同目录 EVENTS.md 中 IF-CONTENT-P1-SIM-OWNER-S2A-R1-CP1-STARTUP-AUTH-01。负责人正式裁决 S2A_R1_CP0_CLOSED；CP1_AUTHORIZED / HANDOFF_PENDING。原 S2A_REWORK_REQUIRED 不变。本任务书仅正式实施 R1-01/A05.b、R1-02/A03 及必要相关消费者确认验证；CP2~CP4、S2B 均 NOT_AUTHORIZED。

## 1 权威技术规格、固定输入及角色

负责人批准的完整技术规格为 [S2A_R1_CP1_SPEC_PROPOSAL.md @ ee17b5969c55b585f598ac80430b9125952514e2](https://github.com/Revee1106/idle-fishing/blob/ee17b5969c55b585f598ac80430b9125952514e2/reports/content/IF-CONTENT-P1-SIM/S2A_R1_CP1_SPEC_PROPOSAL.md)，Git blob c40dccb61a08fbf471812c6972c05e9e4f50b15c。该文件的历史 PROPOSED 状态保留，不改写；其§1~6全部技术要求、测试、预算、停止条件及复用原则经本次负责人授权纳入本正式任务书，不是可选建议。不得从本任务书摘要推断省略原规格。具体路径、用例与执行顺序按批准规格；任何实际契约矛盾、输入不成立或无法满足预算，停报主控，不自行替代。E04 原文字面 SEL L_NEW 以明确的实际枚举 SELL_NEW 为准（纯拼写释义，不改变场景）。E02 原C05第一条TIME_DESC鱼必须存在且未手锁，不允许跳过首条另挑；E06按原C02取TIME_DESC前20条中第一条未手锁鱼。E01/E06使用真实磁盘三槽，其他E组可真实仓库配独立内存FilePort。所有实际时钟、命令、受控初态及原断言以固定规格和原C02~05源码为准；固定seed89。

规范分支 dev/if-content-p1-sim；CP0交付 e6f448ee43e95b7d5638c53d0c8c08682b8bf917，CP0候选 bafe0c7b93dbdc20985984a50aa85a90fb17bf29；原工具 7559ca1df2c577699af3ae05d47dfefefb863d4c；A3交付 65fc2e4fe901739bf8ef17c0a24c842d57aaef05；CP1规格批准父基线 ee17b5969c55b585f598ac80430b9125952514e2；实际接手HEAD以本授权归档完整远端读回SHA为准，不能reset到旧候选。main 0aa69bb6def04c666a94092d2dec12091864bca7；CONFIG 025718fb204b07dab2bcfeeaeb6399b07c9edc16；DESIGN 9b63bef93b4f98ebf52b9bb509753ec1779ec2c4；BE010暂停 3337c9303d2f4107d13264f8287f83fd6443ceda；其余技术/设计/实验/S1完整SHA及七指纹以 TASK-S2A-R1.md §1、原TASK-S2A.md为准，实际重验。建议续用 E:\idle-fishing-sim，无需离线包。

主控 GPT-6.2（技术设计、任务制定、阶段预审）；DeepSeek 4.1 Flash 1017 继续唯一非UI实现者兼事务执行者，原CP0宿主Qoder Desktop，当前实际宿主/路由/额度待确认，精确未知填UNKNOWN；原Codex 6.2 Sol High EXHAUSTED历史保留；正式独审UNASSIGNED，Gemini独占UI/美术/图片/交互。不得自行设计替代算法、调整产品规则、审批证据复用、改变预算或裁决。主控预审和实现者自测不等于独审。

## 2 精确文件所有权

只允许：
- apps/simulator/if-content-p1/s2/domain.ts、observation.ts（仅必要的注入、逐笔观察和确认适配，保留原有入口兼容）；
- 新增 apps/simulator/if-content-p1/s2/r1/cp1/**（pair、trace、c06、run、独立manifest/README、必要有限进程监督与审计组件）；
- 新增 tests/content/if-content-p1/sim/s2/r1-cp1.test.ts 及 tests/content/if-content-p1/sim/s2/r1/cp1/**；
- 新增 reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp1/**，同专项 S2A_R1_CP1_IMPLEMENTATION_REPORT.md、S2A_R1_CP1_TEST_REPORT.md、S2A_R1_CP1_MATRIX.md、S2A_R1_CP1_SYNC_RECEIPT.md；
- EVENTS.md 仅追加。

其他路径一律只读（尤其原s2/statistics.ts、strategy.ts、calendar.ts、run.ts、manifest.ts、diagnostics.json、s2a-manifest.json及原边界诊断源码，S1、packages、config、契约、UI、根构建/锁、历史任务书和证据）。不新增依赖、不改根脚本；已有锁定安装/构建只生成正常忽略产物，若有tracked变更停止。新工具不借旧S2A注册清单或直接导入绕过授权，不自行启动任何旧diagnose。若需越出上述白名单，停止向主控请求明确授权。

## 3 强制检查点

P0 接手：从实际main PROJECT_CONTEXT.md恢复，读AGENTS、治理PM002/004、原TASK与S2_PLAN、R1框架、CP0事实及矩阵、批准规格、正式任务书和EVENTS；完整heads/基线/指纹/本地clean/upstream/ahead/behind/stash。负责人按PM002 §5确认当前实际HEAD、实际执行模型/额度、未同步事项NONE或清单、授权有效；未知不能自行填NONE。只允许干净工作区正常fetch/ff-only，不覆盖未知本地文件。接手事件提交推送、独立ls-remote及fetch读回后进入P1。

P1 代码及有限纯测试：严格规格§1、§2、§4实现，包含REF未包装生产引擎、OBS实际monitor、独立仓库与身份、完整Result/状态/RNG/回执/保存等价、原结算重放、逐笔确认及E04细片影子、C06合法RNG与模型/终态工具、独立只读审计、合成RED/GREEN、预占与资源守卫。先固定全部15域清单、逐条输入与命令、预算、source fingerprint、测试分类和证据位置；专用tsc及新单测、必要的既有静态相关测试。所有能推进真实游戏的测试归入P2获准域，P1禁止隐含跑真实域（静态/纯合成测试与实际模拟明确分开）；若已有测试含未批准真实模拟则列NOT_RUN及原因。固定锁必要构建/安装按原TASK-S2A规则，不更改源码依赖或锁。所有纯模型/专项测试实耗计累计30分钟；不得以构建/静态分类隐藏游戏推进。P1完成提交并读回代码、清单、source hash、精确argv和预算；未经读回不运行P2；P1未满足技术硬门禁停报。

P2 限定真实补测：顺序 E01/E02/E06 → E03/E04/E05 → R1-C06。每E组独立REF/OBS两个域；仅执行§3固定场景及规格§4三域。真实保存FAILED仅预注册同一命令注入，复原后的合法一次提交属于E06既定正例，不是自动重跑失败样本。先确认实际E盘资源与独占目录、外层wall超时/内层计数/采样守卫。每域开始前持久化预占与清单身份（本轮有限诊断防重，不冒称CP3完整恢复/硬闸），实际失败/中断均消费预算，无重试。对照差异、锚丢失、资源超限、核心风险停止受影响组及依赖项；等价或资源硬门禁失败停止后续依赖，报告主控。保留所有partial及失败原始日志，不用其他样本补数。纯重放/影子不进入真实应用域，独立记录实际成本；不得以改maxNodes的影子替代REF/OBS原始同上下文对照。C06须明确静态端点、受控真实终态、原失败与正例的区别；未命中即BLOCKED。

P3 收口：固定代码候选SHA、实际证据归档SHA分离；完整A03及A05.b逐子项、R1-01/02、原S1-OBS-03保留/待裁决、历史证据适用性、原A01~06未涉及项状态、所有失败/资源/未验证/待后续；报告、SHA256SUMS、全树diff及独立远端同步回执。每P正常commit/push后独立git ls-remote --heads origin、fetch并读回关键文件/事件/指纹；记录实际命令、stdout/stderr/exit/耗时、候选和实际HEAD、变更白名单、完成/剩余、角色额度与资源。回执不自引用，最后实际远端SHA外部核实。无force/amend/rebase或覆盖未知工作。同步失败GITHUB_SYNC_PENDING，不越门禁；额度不足保留接手记录及剩余。

## 4 批准预算（累计约束均同时成立）

普通0、短属性0、新增专项真实域最多15（E01~E06双域12、R1-C06最多3）。自然诊断累计≤34h（122400000ms），真实终态累计≤8300，短域各≤30min/20终态/2min实耗（C06 probe可5min），长域各≤8h/2000终态/5min实耗；影子仅E04首个>50切片，≤8h跨度/10000节点调用；C06每流偏移0..9999、模型词合计≤200000及≤60秒；所有实际模拟、专项、模型、纯重放和影子累计墙钟≤30min（1800000ms）；新增证据≤256MiB（268435456B），RSS采样停止阈值2GiB（2147483648B，非OS硬限制）。域、时长、终态、字节、实耗与所有失败累加，不按修复/进程重启重置。外部墙钟监督、仅本任务PID树终止、内层守卫、证据流式写入，不得删除不利证据腾配额；执行前E盘至少2GiB可用并独占临时目录，C盘不承载大型证据。原A阶段已耗普通10/属性6/专项12域/1054.522秒，独立历史保留。不得重跑H/F或7d；无自动失败重试。正式批次硬限制、恢复索引及S2B入口留CP3。

## 5 验收及复用

所有批准规格§2、§4硬必验及对应E01~06均成功、所有原始正反证据、完整状态等价/真实现金与终态/确认闭合、E04新>50及E05新>1000见证、E06真实三槽失败端口与恢复、C06真实正负及精确模型端点、预算/指纹/同步完整，方可 S2A_R1_CP1_REVIEW_READY；否则 S2A_R1_CP1_REWORK_REQUIRED 或 S2A_R1_CP1_BLOCKED（同步阻塞另标）。不得将同观察器重复运行、模型端点、合成事件或旧窗口证据冒充独立真实结果。原C03/C04 RED、C03 STOP邻例、C07/C08、H/F/7d仅保留原候选历史证据；负责人接受条件性复用方案，但对新候选的正式REUSED_EVIDENCE仍待PM004 G6.2逐组证明/审批及CP4复核，不授予自动PASS，不把旧FAIL/BLOCKED/NOT_RUN复用为PASS。保留所有S1-OBS/GAP/ISS及未验证项。CP1交付只待主控预审和负责人裁决；CP2~4未授权不得继续。

BE010继续暂停；不启动S2B/S3/P2（内容阶段）、正式非实验候选、生产绑定、正式独审、冻结、main合并、tag。禁止修改核心、固定实验配置、契约、历史交付和UI。
