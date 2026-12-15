# IF-CONTENT-P1-SIM · S2A-R1 CP0 调查报告（FACTS）

状态：CP0 只读事实调查完成，待主控预审。本报告覆盖 CP0-01～CP0-06 与 CP0-08 汇总；CP0-07 证据适用性见同目录 S2A_R1_CP0_EVIDENCE_MATRIX.md。

- 任务与授权：TASK-S2A-R1.md、TASK-S2A-R1-CP0.md、EVENTS IF-CONTENT-P1-SIM-OWNER-S2A-R1-STARTUP-AUTH-01（@8dfafc0）及 CP0-HANDOFF-01（@5ad8124，含负责人当次 PM-002 §5 确认：未同步事项 NONE、本会话即指定执行者、额度足够）。
- 接手基线：dev/if-content-p1-sim @ 8dfafc02a53351efd0fc01af374e3193ee7b9ffd（fetch+ff-only 同步前本地 65fc2e4 干净）。调查时 HEAD 见各证据。
- 角色：执行者自述宿主 Qoder Desktop（QoderCN agent，Windows 10 / Git Bash），底层路由/子档/剩余额度 UNKNOWN（负责人确认额度足够）；主控 GPT-6.2；独审 UNASSIGNED。
- 资源约束遵守：新增游戏模拟普通 0 / 短属性 0 / 专项 0 域 / 虚拟推进 0ms / 游戏测试 0；未运行 run/diagnose/plan/verify/registration/content-plan 等工具入口；未构建、未安装；未修改任何源码、配置、契约、历史证据。本文件与证据目录为唯一新增内容，EVENTS 仅追加。

## CP0-01 远端及完整树身份

远端（`git ls-remote --heads origin`，2026-12-15，59 heads，无重复 ref；原始输出 evidence/s2-a-r1/cp0/lsremote-heads.txt 与 cp0-01-fixed-shas.txt）：

| 固定项 | 固定值（TASK-S2A-R1 §1） | 实际 | 一致 |
|---|---|---|---|
| main | 0aa69bb6def04c666a94092d2dec12091864bca7 | origin/main 同 | 是 |
| 原工具候选 | 7559ca1df2c577699af3ae05d47dfefefb863d4c | commit，sim 分支祖先 | 是 |
| A3 交付回执 | 65fc2e4fe901739bf8ef17c0a24c842d57aaef05 | commit，sim 分支祖先 | 是 |
| 主控预审 | 4cfa8825692d0a9445d36b92692497a8e08b2fc4 | commit，sim 分支（65fc2e4 之后） | 是 |
| 调度批准基线 | 8765cee55426a9a7033200afed4b92d4e557ac93 | commit，sim 分支（8dfafc0 父提交） | 是 |
| 技术 | 7a634657e3d404ecef0137f70910b3de1aa7eea5 | commit，可达 | 是 |
| 产品设计 | 7e081c66757fc69a4359785bce5cf7a5f3f8c63e | commit，design/if-content-p1 祖先 | 是 |
| 设计分支 | 9b63bef93b4f98ebf52b9bb509753ec1779ec2c4 | origin/design/if-content-p1 head | 是 |
| CONFIG 分支 | 025718fb204b07dab2bcfeeaeb6399b07c9edc16 | origin/dev/if-content-p1 head，sim 祖先 | 是 |
| 实验候选 | 699846174aff8d575a96938cb094cefbbf226137 | commit，sim 祖先 | 是 |
| BE010 暂停 | 3337c9303d2f4107d13264f8287f83fd6443ceda | origin/dev/be-010 head | 是 |
| S1 实现/交付/预审/关闭方案 | 16c0cbd / dfb654e / dd6ecad / 2ff4c7d | commit，sim 祖先 | 是 |

接手分支实际历史为单亲线性：2ff4c7d → ccf657a → d760ca8 → 7559ca1 → 5926e78 → 65fc2e4 → 4cfa882 → 65f0e2e → 8765cee → 8dfafc0 → 5ad8124（CP0 接手提交）。`git rev-list --parents` 原始输出见 cp0-01-fixed-shas.txt。

三段完整差异（本地 Git 对象，非 API；name-status 全文见 cp0-01-segments.txt 与 segments/*-raw.bin）：
- seg1 ccf657a→7559ca1（S2A A0～A2 工具）：291 路径，允许 291、白名单外 0。
- seg2 7559ca1→65fc2e4（A3 运行/报告/回执）：362 路径，允许 362、白名单外 0。此前主控受 GitHub API 300 文件上限未能全量核验的即此段（362>300），本次已用本地完整 Git 对象逐路径补齐并分类。
- seg3 65fc2e4→5ad8124（R1 启动 4 提交 + CP0 接手提交）：6 路径（EVENTS.md、TASK-S2A-R1.md、TASK-S2A-R1-CP0.md、evidence/s2-a-r1/cp0/ 3 个 handoff 文件），全部在白名单内（EVENTS 追加 + R1 任务书 + CP0 证据）。
- EVENTS.md 三段均为纯追加（numstat 29/0、16/0、52/0，删除 0）。

保护路径与基线对照（cp0-01-protection.txt）：
- `git diff ccf657a..HEAD -- packages/ config/ docs/ apps/game-client/ package.json package-lock.json tsconfig* tools/ tests/backend/ tests/integration/` 为空。
- 技术基线 `7a63465..HEAD -- packages docs/interfaces package.json package-lock.json` 为空；实验配置基线 `69984617..HEAD -- config tools` 为空。
- S1 源码（apps/simulator/if-content-p1 除 s2、tests/.../sim/s1.test.ts、apps/simulator/AGENTS.md、README）自 2ff4c7d 无变化；TASK.md blob 5af99dfe…、S2_PLAN.md blob f33b9388…、TASK-S2A.md blob 7977e5a8… 均未变。

七项固定配置指纹（cp0-01-fingerprints.txt；Git blob 内容 SHA256 与工作树 SHA256 分别计算，且与 S1 K0 记录一致）：
| 文件 | blob | SHA256（blob=工作树） | EOL |
|---|---|---|---|
| config/rules/if-content-p1/identity.json | dcd1801c | 6e07f679…9569559 | i/lf w/lf |
| config/rules/if-content-p1/rules.json | b957ce37 | ca1946f6…cb20793a | i/lf w/lf |
| config/content/if-content-p1/content.json | c9a4d90d | 42691421…9e1f7706 | i/lf w/lf |
| tools/if-content-p1/pack/build-pack.mjs | f484044a | 1f20139f…f60973 | i/lf w/lf |
| config/scenarios/if-content-p1/config.json | ed94ec9c | 7b81ee77…f974d2b3 | i/none w/none |
| config/scenarios/if-content-p1/manifest.json | 9e6245ee | 327448fb…5699c7d | i/none w/none |
| config/scenarios/if-content-p1/validation-report.json | 106b8c46 | d15f6229…67898567 | i/lf w/lf |
全部 WORKTREE_MATCHES_HEAD，无 CRLF 偏差；contentHash c0c27879…（S1 记录）未重算、按原证据引用。i/none w/none 为 Git 对该两个文件的 EOL 判定，未见工作树字节差异。

## CP0-02 环境能力

证据：cp0-02-environment.txt。只读版本/资源查询，未安装、未构建、未压力测试、未改系统配置。
- OS/宿主：Windows 10 Pro（NT 10.0.19045），i5-8600K 6 核，物理内存 17,132,781,568 B（约 16 GiB）。
- Node v24.20.0；npm 11.4.2；TypeScript 5.9.3（node_modules 本地二进制查询）；Git 2.50.1.windows.1；Windows PowerShell 5.1.19041.6456。
- 磁盘：C: 232G 总/余 5.4G（98% 用），E: 196G 总/余 44G（78% 用）。工作区 E:\idle-fishing-sim 可写；node_modules 已存在（.bin 仅 tsc/tsserver，说明依赖为最小安装，未重跑 npm ci）。
- 进程监督平台能力（仅查询本机能力与操作系统既有接口）：
  - Node 可用 `process.resourceUsage().maxRSS`（自进程高水位）与 `process.memoryUsage()`；Node 无 Job Object 原生绑定，`process.kill` 只作用于单进程。
  - `taskkill.exe /T /F` 可用（进程树终止）；`wevtutil.exe` 存在。
  - PowerShell 5.1 的 `Add-Type` 可用，可 P/Invoke Win32 `CreateJobObjectW/AssignProcessToJobObject/SetInformationJobObject`，Windows 内核 Job Object 支持内存/活动进程硬限与 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`；但需新写外部监督代码/脚本，仓库内无现成实现（CP0 未编写、未执行）。
  - 结论：现有 CLI 内嵌检查为「进程内采样+自断言」（见 CP0-06），无外部硬限；实现批次级硬资源闸需新授权的外部监督组件（Windows Job Object 或其他现成接口），属 CP3 范围。
  - 局限：maxRSS 为自报高水位，无法防止失控前越过阈值；wall/RSS 检查只在 guard 采样点生效，不是 OS 强制；C: 空间紧张，大体积临时文件应落在 E:（工作区）；E: 剩余 44G 对完整 12×100 长样本（主控预审按 H07 线性外推约 116GB 原始轨迹）不足，属 S2B 规划约束。

## CP0-03 观察/保存调用链事实

s2 工具侧（apps/simulator/if-content-p1/s2/）：
- domain.ts:92 `domain(pack, seed, key, write, files=memoryFiles())`：封装虚拟 Clock（:`15`，`advanceTo` 禁止回拨）、Identity（:`25`，`seed32` 固定、`newId`→`s2.id.N`）、SaveDomainLock（:`98` 串行 promise 链）、`options={files,lock,domain:key,versions,usage:'SIMULATOR',newId,recoveryWall}`（:`106`）。
- domain.ts:108 `class ObservedRepository extends ThreeSlotSaveRepository` 覆写 `commit(state, expectedRevision)`：受控失败 `failNext` → 返回 `{kind:'FAILED',detail:'S2A_C02_CONTROLLED_FAILURE'}` 并调用 `observer.committed(state,expectedRevision,failed)`；正常路径 `super.commit` 后同样回报观察器。仓库实例以 `save` 与 `deleteEvidence` 双角色注入 createGameApplication（:`123`）。
- domain.ts:122 `start()` → `createGameApplication({versions, engine:observer.engine, save:repository, deleteEvidence:repository, clock, identity, storageDomain:key, usage:'SIMULATOR'})`；`initialize()` 断言 `RUNNING`；`:130` dispatch 包装为 `{command, expectedRevision: revision, seq: nextSeq}` 并断言前景。
- observation.ts:60 `monitor(write)`：`production=createProductionFishingEngine()`（:`61`）；`observe(from,state,origin,settlement)`（:`74`）用 `cashBetween`（:`34`，要求前一 lastGold 边界仍存在，逐笔 delta/balanceAfter/goldIn/out 闭合）与终态序列、XP=settlement.xp、结算金币、`settlement.at===cursorMs` 断言，生成 candidate 事件（含 settlement/archive/fish/attempt/sessionId）。
- observation.ts:100 `advancing = createFishingEngine((input,attemptId,versions)=>{...production.settleAttempt(input,attemptId,versions)...})` —— 自定义 settle 钩子委托**未包装的 production 引擎**完成真实结算，再观察前后状态；`:114` 组装 EngineApi：`tryStart`（:`116`）、`applyCommand`（:`124`）、`advanceUntil`（:`134`，内部调用 `advancing.advanceUntil` 并记录 advance/foreground-boundary 事件）、`beforeHide`（:`171`）。
- observation.ts:176 `committed(state,expected,result)`：非 COMMITTED → `unconfirmed` 事件；COMMITTED 断言物理前驱 revision、`result.revision=expected+1`、逻辑 stateRevision/XP/终态单调、已确认现金连续性（gold+goldIn−goldOut）、claims 唯一、PENDING 鱼 ≤1。
- calendar.ts:12 `loginIntervals(rate,end)`（1/2/4，cadence 24/12/6h，终点登录 `terminal:true`）；:22 `foreground` 以 **1000ms 虚拟步长** 调用 `app.tick()`；:34 `calendar` 逐登录 `onShow` 断言真实离线报告 `fishingMs+pausedMs+lostMs=区间`（:`58`），未返回后台边界写 `PENDING_CONFIRMATION/stateAtBoundary:'NOT_OBSERVED'`（:`47-51,83-87`），`onHide` 用 `beforeHide` 标记边界（:`72`），前台/后台/离线口径守恒（:`91-95`）。
- sample.ts:16 `sample(pack,config,id,parent,manifestHash)`：预占 `reserved-<id>.json`（:`18`，flag `wx`）→ 建目录 → `trace.jsonl` `wx`（:`21`）→ 1 GiB 证据帽（:`29`）；`guard` 检查 wall/RSS/终态（:`38-42`）；mode A 受控 8 级 760 金开局（:`51-67`）；mode B 日历/REFERENCE（:`69-90`）；异常写 anomaly 并置 FAIL/BUDGET_EXCEEDED（:`94-98`）；summary 含 traceSha256、资源、observer totals、business 汇总（:`102-110`）。
- boundary-diagnostics.ts：C03 `longWindow`（:`67`）、C04 `ledgerWindow`（:`85`）、C05 `payments`（:`107`）、C06 `colorsAndLoads`（:`133`）、C07 `reservoir`（:`159`）、C08 `moneyBag`（:`183`）；fixture 固定 seed 89（:`43`）。
- content.ts:25 `controlledState`（initializeState+grantXp）、:36 `prime`（beginEpoch+commit(state,null)）、:57 `contextFor`（观测派生的真实 attempt + `coreModels.distribution`）、:86 `endpoint`（midpoint draw + individual/combat/capture）、:105 `bagWord`（≤10,000 受控词搜索）。

生产侧：
- packages/game-core/src/engine/index.ts:22 `createFishingEngine(settleAttempt)` → `{tryStart, advanceUntil: advanceWith(settleAttempt)}`；:28 `createProductionFishingEngine()` → 加 `settleAttempt: productionSettle, applyCommand`。
- advance.ts:55 `runAdvance(input,target,context,settle)`：校验 OFFLINE deadline/allowance 与 `settledUntil`（:`14-33`），同刻组排空（:`81-99`），OFFLINE_LIMIT 暂停（:`102-104`），`startOnCandidate`（:`106-115`），停止条件 `at===target || mustCommit || processedNodes>=maxNodes`（:`117`），边界取 `target/nextRightsAt/deadline/stageBoundaries` 最小值（:`122-125`），时间记账（:`35-53`：fishingMs、session acc fishing/paused/lost），revision 至多加 1（:`139-144`）；:145 返回 `{state,reachedTarget,processedNodes,mustCommit,notices,baitOverflow}`；:149 `advanceWith` 捕获 CoreFault/SettlementRejected 为 Result。
- settle.ts:260 `settleAttempt`（Result 包装）；:47 `settle`：终端水位防重 `STALE_COMMAND`（:`51`），`validateTerminal`（:`58`），捕获归档/成功/失败事实（:`75-86`），XP（:`88-111`；FAILURE 亦经 `xpSettlement`），保底/额外事件（:`113-119`），奖励处理（:`121-149`），`assignCatch` 自动售/待处理（:`151-165`），归档关联与 session 累计（:`171-192`），`prepare` 相位与 `PENDING_FISH` 暂停（:`196-215`），`AttemptSettlement` 字段（:`219-231`：attemptId/at/activeElapsedMs/outcome/failure?/fishId?/xp/goldDelta/referenceBaitGold/eventIds/progress），`recentSettlements` 裁剪（:`232-233`），`mustCommit` 条件（:`235-238`，含首捕/新纪录/特殊色/claim/待处理）。
- terminal.ts:15 终端 seq 解析（attempt id=`${epoch}:attempt:${seq}`）；:35 `checkFight`：SUSTAIN/BURST 失败节点决定 `physicalPass`（:`67`），负载超限判定 `line<=rod ? load>line→LINE_* : load>rod→ROD_*`（:`91-96`），最早失败节点约束（:`98-107`）；:110 `validateTerminal` 校验 outcome 枚举与 attempt 水位（:`117-122`）。
- gold.ts:36 `recordGold`：条目 `{id:'epoch:gold:nextObjectSeq', at:cursorMs, delta, balanceAfter, configVersion, attemptId?, sessionId?, reason, autoSale?}`；:19 `trimLedger` 保留窗口 `inventory.maxLedgerEntries=1000`（config/rules rules.json）；AUTO_SALE 必须带 `{origin:'NEW_CATCH'|'WAREHOUSE_CLEANUP', fishId}`（:`40`）。
- ownership.ts:82 `assignCatch`：保护/出售谓词判定，STOP→PENDING（:`114`），SELL_NEW→直接售新鱼（:`115-118`），否则按售价/时间/id 比较淘汰旧鱼（`WAREHOUSE_CLEANUP`）（:`120-136`）；:63 自动售写 AUTO_SALE 且会话累计 `newFishAutoSaleGold`。
- experience.ts:38 `failureXp`：`!fight.physicalPass || at===0n → '0'`（:`51-52`）；否则 `failRatio 0.05 × 进度 × 成功率^1`，上限 `failXpCap 3`（:`54-60`）。成功 XP 含普通/体色/首捕/首地域/首体色/纪录/里程碑（:`67-143`）。
- state.ts:43 `initializeState`：RNG=`XOSHIRO128SS_V1`（contracts index.ts:121），`fishing.nextAttemptSeq='1'、lastTerminalAttemptSeq='0'`、`nextObjectSeq='1'、lastClientCommandSeq='0'`（:`62-90`）。
- start.ts:126 `startOnCandidate`：STOP 满仓→`WAREHOUSE_FULL`、PENDING→`PENDING_FISH`（:`130-137`）；耗材饵缺货时按 replenish 策略真实 BAIT_BUY 或冻结 FREE 回退（:`144-166`）；attempt id/`baitDebitKey`/cast 快照（:`167-187`）；耗饵扣减与维度统计（`recordDebit` :101）。
- commands.ts:1023 `applyCommand`：候选副本、operationId=`${epoch}:command:${stateRevision}`、类型分发、stateRevision+1、reply `{goldDelta,fishIds,objectIds,notices}`（:`981-1021`）。金币 reasons：EQUIPMENT_BUY/BAIT_BUY（:`722,729,739,753`）、REGION_UNLOCK（:`774`）、WAREHOUSE（:`787`）、SLOT（:`800`）、SALE（`:833`，逐鱼入账、无 fishId）。
- application.ts：`createGameApplication` @1378。initialize（:`337`/`348`）幂等；dispatch（:`688`）校验 seq（STALE_COMMAND/同 seq receipt 重放/COMMAND_CONFLICT/连续性）+ expectedRevision（STALE_REVISION）→ 先 `runAdvance`（:`737`）再 applyCommand → enabled&IDLE 自动 tryStart（:`750`）→ 写 receipt（:`761-762`）→ `commitCandidate`（:`763`）；commitCandidate（:`289`）正式仓库路径先 `trimSaveHistory`（:`298`）再 `save.commit(deepCopy, physicalRevision)`，COMMITTED 记录物理 revision，CONFLICT/FAILED/UNCERTAIN→`freezePersistence`（SAVE_UNCERTAIN/SAVE_IO）。tick（:`811`）按 `autoSaveIntervalMs=30000` 合并提交（:`829-846`）。onHide（:`855`）：advance→`openOffline`（:`895`，按等级选 8/12/16/20/24h allowance + 广告扩展，`maxMs=86400000`）→commit→BACKGROUND。onShow/restoreForeground（:`923`/`978`）：重复 show 幂等，锁定 `offline.target=min(wall,deadline)` 并提交（:`1017-1024`），`advanceOffline`（:`1093`，`maxNodes=checkpointMaxNodes=500` 分片提交）至目标；finalize 生成 OfflineReport（`${epoch}:report:${seq}`，:`1043-1057`）并提交。epoch/playerId 由 identity.newId 生成（`createGameRecord` :519），无内在全局唯一性。
- save-repository.ts:86 `ThreeSlotSaveRepository`：`withLock`（:`118`，经 SaveDomainLock）；`scan`（:`132`）读取 generation/history/transaction + 3 槽并分类；`load`（:`255`）→ EMPTY/DELETED/VALID/FROZEN/CORRUPT/UNSUPPORTED；`commit(state,expectedRevision)`（:`376`）：epoch 一致、非初始时要求 `load.revision===expectedRevision` 否则 CONFLICT，`validateSaveStateWithIdentity` + ledger 容量 + `validateSaveTransition`，成功 COMMITTED 并返回新 revision。
- 观察器确认语义：candidate=引擎候选/未提交；confirmed 仅在 ObservedRepository 观察到 `COMMITTED` 后记录（含物理 revision、epoch、assets）；FAILED/UNCERTAIN/CONFLICT 记为 unconfirmed，按正式保存语义不计收益（observation.ts:176-200；run.ts C02 失败域验证 FROZEN+重开）。50 终态/1000 流水窗口来源：config/rules/if-content-p1/rules.json `inventory.maxRecentSettlements=50`、`maxLedgerEntries=1000`。
- 身份字段与生成规则：attempt `${epoch}:attempt:<seq>`（start.ts:174）、fish `${epoch}:fish:<seq>`（terminal.ts:38）、archive `${epoch}:archive:<seq>`（catch-facts.ts archiveId）、gold `${epoch}:gold:<nextObjectSeq>`、offline `${epoch}:offline:<nextObjectSeq>`（application.ts:912）、report `${epoch}:report:<seq>`、command operationId `${epoch}:command:<stateRevision>`；`seq` 单调，`stateRevision` 逻辑版本，物理 revision 为仓库槽 revision。跨域观察：s2 Identity 每次新域从 `s2.id.1` 起（playerId=`s2.id.1`、epoch=`s2.id.2`），因此独立域之间原始 ID 字符串重复；唯一性只在各自存档域/运行目录内成立，跨域证据需以 run-id 目录隔离，聚合时必须按域重置断言（现状：evidence/s2-a/a3/audit_traces.py 按域重置）。
- 独立对照能力：`createProductionFishingEngine()` 与观察器 `advancing`（createFishingEngine+自定义 settle 钩子）都是 EngineApi 同级对象，可在相同 `Readonly<GameState>`、相同 target/context 上并排调用 `tryStart/advanceUntil/settleAttempt/applyCommand` 比较结果（是否变异：引擎函数均为 copy-on-write，不修改入参）。未包装生产引擎可经既有公开接口独立对照，无需改源码。不可见/需注意：观察器内部断言失败会中断 advance（结果不等价于纯生产路径）；observation 只暴露 candidate/advance/confirmed/unconfirmed 事件与 assets 快照，不含引擎内部节点时间线（processedNodes 仅计数）。

## CP0-04 C06 前置事实（静态，未执行）

C06 失败链（原始证据 evidence/s2-a/a3/a3-C06.json|stdout|stderr 与 a3-c06-89/summary.json）：
- argv：`node apps/simulator/if-content-p1/s2/run.ts diagnose --case C06 --seed 89 --run-id a3-c06-89`；exit=1，status FAIL，virtualMs=0、terminals=0、domains=1、trace 3,121 B。
- 错误：`AssertionError: assert(heavy)` @ boundary-diagnostics.ts:152:3 —— C06（boundary-diagnostics.ts:133 colorsAndLoads）以新档默认选择（P1 竹竿/尼龙/免费饵）构造真实锁定 cast，`contextFor` 的 candidates 中不存在 `pop.p1.wulie`；失败发生在候选选择，物理判据未执行，最终模型结果未归档。

原因（静态代码+配置）：bait.free `speciesPreference.bySpecies["sp.wulie"]=0`（config/content/if-content-p1/content.json），distribution.ts:97-98 `baitPreference===0 → continue`，该种群不进入候选。原脚本未替换鱼种、保留原始失败。

静态配置事实：
- P1 初始装备：rod.bamboo `capacityN=18, control=1, maxCastM=8, maxDepthM=2.5`；line.nylon `capacityN=18, stealth=0.55, burstBuffer=0.35`；bait.free FREE `attraction=1, referenceGold="0"`，对 sp.wulie=0、sp.caoyu=0.3、sp.jiyu=1。
- 乌鳢：`pop.p1.wulie` baseWeight=1，gradeMultipliers GIANT=0.15/RECORD=0；sp.wulie GIANT 3,001–6,000 g，combat `referenceG=1000, sustainN=6, sustainExponent=0.7, burstExtraN=10, burstExponent=0.75`。免费饵下权重为零（上条）。
- 草鱼：`pop.p1.caoyu` baseWeight=10，gradeMultipliers LARGE=0.4；sp.caoyu LARGE 3,001–6,000 g（名义最大合法 6000 g），combat `referenceG=1500, sustainN=7, sustainExponent=0.7`；免费饵偏好 0.3（>0，候选应可生成）。静态算术（确定性公式，非运行结果）：6000/1500=4，7×4^0.7≈18.47 N > 18 N（竿线容量），按 capture.ts:61-65/terminal.ts:91-96 应判 `LINE_PHYSICAL`、physicalPass=false；实际运行时正权与物理终态 **NOT_RUN**（CP1 实测项）。
- 鲫鱼：`pop.p1.jiyu` baseWeight=70，NORMAL 乘数 0.7；sp.jiyu NORMAL 81–200 g；colors normal baseWeight=1000、gold.crucian baseWeight=5（特殊色，`probability.specialColorCap=0.05`）；combat `referenceG=120, sustainN=1.4, burstExtraN=1`，200 g 静态负载≈2.0 N（sustain）/2.75 N（peak）< 18 N。端点/同重金色对照的模型输入由 content.ts:86 endpoint 的 midpoint draw（grade/weight/color 各自中点，weight min=0、max=1−2^-53）构造，`captureDraws` 固定 {strength/hook/error/strengthAt/hookAt}=0.5。
- 物理判据代码位置：packages/game-core/src/models/capture.ts:61-65 overload、:113-122 peak/operation load 与 physicalPass/successProbability；terminal.ts:61-77/91-96 由 SUSTAIN/BURST 失败节点复核 physicalPass 与负载一致性；失败 XP 0 见 experience.ts:51-52（!physicalPass 或 at==0），非物理失败按 0.05 比例/上限 3 计（:54-60）。
- 合法受控 RNG 输入（静态字段）：`draws.grade/weight/color`（individual.ts:63-73 weightDraw/sampleWeightG U53 格点）；`captureDraws` 五概率 draw（capture.ts:97 校验）；钱袋事件用 `randomApi.next(state.rng, rootSeed, STREAM_PERSONAL_EVENT)` ≤10,000 搜索（content.ts:105-118，C08 实测 318 次命中）。C06 自身未调用随机模型（断言前失败）。

## CP0-05 策略与统计数据源

- 策略注册：strategy.ts:7 `strategyVersion='s2a.1'`；:9 九策略 = balanced + strength/skill/agility/perception/luck + economy/leveling/collection；manifest.ts:14-16 `matrix` 生成 12 个 B-H cell（L1/L2/L4 × STOP/SELL × W30/WUP），与 TASK-S2A §4 一致；B-G 计划标签 8 个（`B-G-L2-SELL-WUP-<strategy>`）、B-F 20 个、B-C 4 个（manifest.ts:82-99，candidatePlan 共 44 cell × 1..100 seed，executionAuthorized=false）。
- 公开接口使用：strategy.ts:42 warehouseFish 分页 `read.fish({owner:WAREHOUSE, limit:50, sort:TIME_DESC})`；:53 saleBatches 每批 ≤20（rules `inventory.maxBatch=20`）；:73 action 只用 `read.fishing/equipmentCatalog/offers/regions/admission` 与本地历史 Performance；:116 playerStrategy 用 `read.player/inventory/policies/statistics/tanks/tankCatalog/regions`，命令经 app.dispatch（真实 Command）。策略无关内部概率或未来结果；探索每第 4 登录重探最久未测（strategy.ts:97-99），已采样判据=终态≥3 或 activeMs≥120,000（:93）。
- 交易流水字段（GoldEntry，contracts index.ts 与 gold.ts:44-56）：`{id, at, delta, balanceAfter, configVersion, reason, attemptId?, sessionId?, autoSale?:{origin, fishId}}`。reason 集合（引擎/命令实际产生）：SALE（手动逐鱼）、AUTO_SALE、BAIT_BUY、EQUIPMENT_BUY、REGION_UNLOCK、WAREHOUSE、SLOT、EVENT、ACHIEVEMENT（奖励处理）。手动 SALE 条目**不带 fishId**；AUTO_SALE 带 fishId+origin；BAIT_BUY 带 attemptId；装备/解锁/仓储/点位条目不携带目标物品 id。
- 鱼获来源与跨钓位出售归属：
  - PublicFish（contracts:138）=`{id,speciesId,nameKey,weightG,grade,colorId,catchAt,owner,manualLocked,protected,saleGold}`，**不含原始 cast/钓位**。
  - 原始组合经 `read.fishArchive(id)`（PublicCatchArchive，contracts:137，含 selection/stats/level/environment/catchEnvironment/version/flags）可查；fish.id=`${epoch}:fish:<seq>` 与 archive.id=`${epoch}:archive:<seq>` 同 seq 对应。
  - 但存档内归档会被裁剪：save-retention.ts:37-63 仅保留被 持鱼/recordHistory/discoveryLog/报告 highlight/offline acc/firstFishId/最近 50 终态 fishId/最近 1000 条 AUTO_SALE/最后命令回执引用，或带 flags/重要事件/特殊竿关联的归档；**普通手动出售、跨窗口后的无保护归档可被删除**。因此：对已归档 s2 轨迹，candidate 结算事件内含 archive（observation.ts:95-96,194-195），可按 fishId 联结 SELL 命令 fishIds 恢复原始组合；对仅存存档快照，超出保护范围后不可恢复。
  - statistics.ts:69-71 `account` 将区间内**全部金币流水**（除 ACHIEVEMENT/EVENT，:80）记到 `archive?.cast.selection ?? before.selection` 组合：跨钓位手售、装备购买、解锁、仓储/点位支出都会误归当前组合；无来源时也无 UNKNOWN 标记。此为 R1-04 事实基础。
- 现金/一次性奖/资本支出：AUTO_SALE/BAIT_BUY 走 recordGold；EVENT/ACHIEVEMENT 经奖励处理器；统计 aggregate 将 ACHIEVEMENT/EVENT 排除在组合现金外（:80），但 confirmedCashIn/Out 含全部条目做总账闭合（:77-78,118）。
- 首事件观测：firstCapture=首个 SUCCESS settlement.at（statistics.ts:90）；firstLevel=首次等级变化（:98）；firstPurchase=首个 EQUIPMENT_BUY 条目 at（:81，无物品 id）；`reservoir`=首个 REGION_UNLOCK 条目 at（:82）——仅首次**解锁**，不能代表首次水库售鱼/首捕；首个 SALE 时间可由 ledger 首条 SALE 得到，但无鱼/组合归属。discoveryLog/记录/成就另有各自档案。
- 保护/待处理：protected=manualLocked||retain 谓词（ownership.ts:34）；PENDING 仅 1 条（ownership.ts:105-112，settle 断言）；策略对保护鱼先移缸、非收藏策略显式 confirmProtected 出售（strategy.ts:181-196）；SELL 策略在登录 0 设 overflow=SELL_NEW + retain FIRST_COLOR（:164-168）。
- 补货与付费饵成本：start.ts:144-166 缺货时真实 BAIT_BUY（`recordPurchase` :77，attemptId+sessionId，`session.acc.bought/consumedBaitReferenceGold`），费用为 offer 价格=饵 referenceGold；`CastSnapshot.baitReferenceGold` 与 `AttemptSettlement.referenceBaitGold` 单列参考成本；免费饵 referenceGold="0"。
- 登录轮次与离线归因：唯一登录事件在 s2 轨迹（calendar.ts:64 `kind:'login'`）与 OfflineReport（startedAt/endedAt/deadline/acc）。存档内 OfflineReport 保留最近 `maxClosedReports=20`（save-retention.ts:57），旧报告删除；statistics 实时路径用 `acc.login(index)`（sample.ts:86）维护 history.lastLogin，但 `summarize()` 重放时对 login 行直接忽略（statistics.ts:105-123 仅处理 candidate/confirmed/unconfirmed），导致只读复算的 lastLogin 恒为 0（在线/只读统计不一致，R1-04 事实）。
- 原 TASK §4/§2 与当前实现差异（事实，不评价）：B-C 仅有计划标签，无执行实现；B-F 容量组（W30/60/120/240）无执行场景；动态策略仅 3 类且基于历史 Performance；`exploration` 采用固定 44 cell 计划而非 TASK 中「每次登录最多一次探索/利用」的完整口径仍部分实现（登录轮次内一次选择已实现，重探规则按每 4 登录）；其余 9 策略资格/保护分支详见矩阵 BLOCKED 项。

## CP0-06 批跑入口/恢复事实

- CLI（apps/simulator/if-content-p1/s2/run.ts:34 parseArguments）：verbs=`diagnose|plan|validate|run|summarize|verify|content-plan|registration`，严格选项白名单；seed 必须 1..100（:22）；run-id 正则 `[a-z0-9][a-z0-9_-]{0,63}`（:29）；diagnose 仅 C01–C08、seed=89、run-id 固定 `a1-|a3-<case>-89`（:48-56）；run 仅接受与 `registeredManifest()` 深度相等且 realpath==manifestPath 的清单（:224-225），cell/seed 必须命中注册行且 run-id 固定 `a3-<cell>`（:230-231）；`registration`/`content-plan`/`plan` 只输出不推进（:208-215）。
- manifest：manifest.ts:62 `registeredManifest()` 动态计算 `codeFingerprint`（:53，对 s2/*.ts+diagnostics.json 按 name\0len\0bytes 排序散列；当前实测 4dc64550…，与 A2 冻结 source fingerprint 一致）；s2a-manifest.json 文件 SHA256=4ae16f85…（与 A2 冻结一致）；readManifest 与注册输出 deepEqual（:71-79），清单内容变更即拒绝。
- 预占/唯一键：诊断每 case 固定 `<case>-reserved.json`（run.ts:97，wx；重跑同 case 即失败）；样本 `reserved-<id>.json`（sample.ts:18）+ 目录 + `trace.jsonl`（wx）+ `summary.json`（wx，run.ts:133 / sample.ts:108）；run-id 唯一由路径排他保证；唯一键语义=case×seed 固定、run-id 固定，无跨进程原子预占机制（TOCTOU 依赖文件系统 wx）。
- 预算检查位置：诊断 ceilings（run.ts:90-91、:116-122：wall/virtual/terminals/bytes/rss，C03/C04 加长），样本 guard（sample.ts:38-42：wall/RSS/terminals + 证据 1 GiB 上限），manifest limits（manifest.ts:50-51：12 普通、14 自然日、6 属性、16 域、7.2e6ms wall、1 GiB、2 GiB RSS）。均为**进程内采样+断言**，无外部硬闸；达限抛 BUDGET_EXCEEDED 并写 anomaly/summary（证据保留）。
- 中断恢复事实：无 resume 逻辑；中断后保留 reservation（阻止重跑同 id）、部分 trace、无 summary（若在 finally 前崩溃）；无索引重建工具；`summarize/verify` 只读已有目录并校验 traceSha256（statistics.ts:133-145）。`run.ts` 不写全局索引；S2A 的 575 项索引为人工/脚本生成（evidence/s2-a/SHA256SUMS）。
- B0/B1/B2：candidatePlan 生成 1/10/100 行（44 cell × N），全部 `status:'NOT_RUN', executionAuthorized:false`；当前 CLI 无法执行这些计划（run 拒绝非注册清单）；B-H/B-G/B-F/B-C 场景缺口见 S2A_MATRIX（B-C 无实现、B-F 容量、R01–R22 大多 NOT_RUN）。
- 进程级限额与单进程检查区别：现有全部是单进程内检查（自报 maxRSS、墙钟、终态计数、字节数），无 OS/Job Object 强制；无法防止单 tick 卡死或 OOM 前的越限；外部监督（Job Object / taskkill /T /F）为 CP3 设计输入（见 CP0-02 能力事实）。

## CP0-08 汇总与主控待决事项

CP0 完成不等于 A01~06 通过。R1 六组事实归纳（详细矩阵见 S2A_R1_CP0_EVIDENCE_MATRIX.md）：
- R1-01（A05/C06）：静态配置与代码位置已列；C06 原失败链已复核保留；新候选（P1 竹竿/尼龙/免费饵 + 草鱼 LARGE 名义 6000g、鲫鱼 NORMAL 81/200g 同重金色）的运行时正权/物理终态 **NOT_RUN**，待 CP1 固定输入实测。
- R1-02（A03）：观察器与未包装生产引擎同级可比，50/1000 窗口来源明确；D01–D03 仅同适配器对照，完整短长片独立对照 **NOT_RUN/BLOCKED**（S1-OBS-03 保留）。
- R1-03（A01）：CLI/manifest/预占/预算位置已列；跨进程预算账本、原子预占、只续未启动键、索引重建 **不存在**（事实缺口）。
- R1-04（A04）：九策略资格/保护/批量/分页已实现或部分实现；统计归属把非组合现金并入当前组合、login 行离线复算忽略、无费用/收入分离字段（事实缺口）。
- R1-05（A06/A02）：per-cell 统计、日历/确认时刻、OfflineReport 字段可观测；首次水库解锁≠首售、手动出售无鱼 id、报告仅保留 20 条、后台状态字段 NOT_OBSERVED（事实缺口）。
- R1-06（A06/A05）：candidatePlan 只读可校验、默认拒绝未授权批次；缺获批 S2B 执行入口/argv 注册/批次资源硬闸（事实缺口）。

主控需基于本报告裁定的输入（不含设计建议）：CP1 固定输入与用例（C06 新候选的正权/物理正反与零 XP 断言、未包装引擎对照方法）、CP2 统计归属规范、CP3 预占/监督/预算硬闸方案、CP4 证据复用审批（PM-004 G6.2）。所有历史 FAIL/BLOCKED/NOT_RUN/证据缺口保留，不因本报告关闭。S2B/S3/P2/生产绑定/正式独审/冻结/main 合并/tag 未启动；BE-010 继续暂停。
