# IF-CONTENT-P1-CONFIG · CP2-B 验收矩阵（CP2B_MATRIX）

- 性质：CP2-B 有限 L2 关键运行语义验收矩阵（配置 + 运行层有限场景）；不代表长期概率、全 9 钓位可捕获性、完整离线一致性、迁移或发行通过。
- 执行者：DeepSeek 4.1 Flash 1017；主控 GPT-6.2；独审 UNASSIGNED。
- 固定实验包：contentHash=c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab；全部 WHITEBOX 变体保持 experiment=true，仅内存构造；无正式包生成。
- 验证入口：`tests/content/if-content-p1/runtime/cp2-b/cp2-b.test.ts`（最终完整复跑 run04：**tests=13 pass=13 fail=0 EXIT=0**，见 evidence/cp2-b/run04/final-node-test.txt）。
- 证据 `runNN/diags/X.json` 均指 `evidence/cp2-b/runNN/diags/X.json`；迭代留痕 run01（K1）、run02/run02b/run02c（K2）、run03（K3 迭代）、run04（最终完整复跑）全部保留。
- 标签：E2E=真实初始化/合法命令/真实推进与结算；WHITEBOX=按冻结契约构造的合法前置/随机流/终态（逐例记录出处）；REUSED_EVIDENCE=既有真实证据引用。

## B01 真实实验装配

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B01 | E2E | 固定 config.json/manifest.json 字节（SHA 7b81ee77…/327448fb…） | validateConfig JSON_TEXT SIMULATOR + 真实 ConfigVersionResolver('SIMULATOR') register+activate + createProductionFishingEngine | ok、0 ERROR、唯一 CFG_WARN_EXPERIMENT_PACK、身份/hash 匹配、四引擎入口齐备、RELEASE 仍拒绝 | 全部一致；RELEASE 拒绝引用 CP2-A A02 真实运行（REUSED_EVIDENCE），未新造包 | run04/diags/B01.json；run04/final-node-test.txt | PASS |

## B02 初始可玩 E2E

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B02-init | E2E | initializeState（seed 89、锚点 0、cp2b.test.player/epoch） | 真实字段断言 | 0 金币、1 级、竹竿/尼龙/免费饵、pond/P1、wh.30、slot.1、STOP、补货关闭、无默认出售、初始未启用 | 全部一致 | run04/diags/B02.json | PASS |
| B02-first-catch | E2E | START_FISHING 命令 + 真实 advance（预算 ≤20 seeds×10 attempts×30min） | productionEngine.tryStart/advanceUntil + 真实结算 | 至少一条真实 SUCCESS，记录 cast/鱼/档/色/XP/首捕 5 金币/成就/claim | seed 89：attempt 1、模拟 30413ms、鲫 sp.jiyu 107g NORMAL normal、XP 15、goldDelta 5、claim 含 achievement ach.first.catch、鱼入库 owner WAREHOUSE | run04/diags/B02.json | PASS |
| B02-costs | E2E | 同上 | ledger/baitStock/stats 断言 | 免费饵零购买/零库存/零 baitUsed；无广告请求 | 全部一致（baitStock {}、BAIT_BUY 0、baitUsed '0'） | 同上 | PASS |
| B02-stop | E2E | STOP_FISHING 后真实推进 120s | advanceUntil | 停止后不新开尝试 | attempt undefined、nextAttemptSeq 不变（当前竿按准备边界收尾） | 同上 | PASS |

## B03 沉湖之竿保底（真实 settleAttempt）

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B03-precondition | WHITEBOX | level 8 + 600 白盒金币 → **真实 UNLOCK_REGION + CHANGE_REGION**；SETTLING 终态由真实 capture() 计划生成 | 真实命令/模型 | 前置合法可达（8 级、600 金币、水库解锁、r1 几何/物理通过） | 全部通过（清算台账含 REGION_UNLOCK -600） | run04/diags/B03-boundary.json | PASS |
| B03-boundary-miss | WHITEBOX | pity=300；同一合法 cast（luck=10，冻结 A/(A+K)）与同一构造 U=0.001113333… | 真实 settleAttempt | p(300)=0.001111111 ≤ U < p(301)=0.001115556 → 未命中、pity 300→301 恰 +1、无竿/无 claim、EXTRA 流恰耗一次 | 全部一致；输入状态未被污染；mustCommit=true | 同上 | PASS |
| B03-boundary-hit | WHITEBOX | pity=301、同 U | 同上 | 命中 → rod.sunk 一次、pity→0、claim ["event","loot.sunkrod.v1"]、eventIds=[event.loot.rod]、档案 important/acquired 关联、无 50 金币 | 全部一致（同事务另有竹竿挑战→rod.heritage，独立成就，已分列记录） | 同上 | PASS |
| B03-replay | WHITEBOX | 命中后同一 attempt id | settleAttempt | 拒绝 | Result ok=false、STALE_COMMAND | 同上 | PASS |
| B03-no-repeat | WHITEBOX | 命中后从恢复态再次合法成功（构造必命 U） | 同上 | 不再发竿、不耗 EXTRA 流、无 50 金币 | 全部一致 | 同上 | PASS |
| B03-pond | WHITEBOX | 池塘 SUCCESS、pity=5、构造必命 U | 同上 | 不累计、不消耗 EXTRA 流 | 一致（pity 保持 5、流未变） | run04/diags/B03-eligibility.json | PASS |
| B03-failure | WHITEBOX | 水库物理通过 FAILURE(HOOK)、pity=7 | 同上 | 不累计、不消耗 | 一致 | 同上 | PASS |
| B03-empty | WHITEBOX | 水库 EMPTY、pity=8 | 同上 | 不累计、不消耗 | 一致 | 同上 | PASS |
| B03-owned | WHITEBOX | 已拥有 rod.sunk、pity=9 | 同上 | pity 归 0、不重复、不消耗、不伪造 claim | 一致 | 同上 | PASS |
| B03-50g | — | claim 守卫使正常路径重复转换不可达 | — | 保留防御性配置证据 | 未删除 claim、未伪造所有权；正常一次性路径已验 | B03-boundary.json | NOT_RUN（正常路径不可达；配置保留） |

## B04 成就现场条件

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B04-bamboo-positive | WHITEBOX | pond/P1、rod.bamboo、sp.liyu、SUCCESS、1000g | 真实 capture() + settleAttempt | rod.heritage 恰一次、成就与 claim 登记 | 一致 | run04/diags/B04-bamboo.json | PASS |
| B04-bamboo-999 | WHITEBOX | 同上 999g | 同上 | 不授予 | 一致 | 同上 | PASS |
| B04-bamboo-rod | WHITEBOX | 真实 BUY 购得 rod.stream（2 级+160 金币）后捕获 | 同上 | 不授予 | 一致 | 同上 | PASS |
| B04-bamboo-species | WHITEBOX | 另一合法鱼种 caoyu 1500g（p2） | 同上 | 不授予 | 一致 | 同上 | PASS |
| B04-bamboo-failure | WHITEBOX | 物理通过 FAILURE | 同上 | 不授予 | 一致 | 同上 | PASS |
| B04-colors | WHITEBOX | gold.crucian/pale.catfish/albino.snakehead/gold.snakehead 各一成功结算 | 同上 | 均可授予；首次发 60 金币恰一条 ACHIEVEMENT 分录；firstColor XP claim 键正确 | 全部一致；normal 与非成功不授予；后续其他特殊色不重复 | run04/diags/B04-colors.json | PASS |

## B05 事件

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B05-bag-hit | E2E | 构造 personal-event 首抽 U=0.00277778 < p_bag=0.00555556（冻结公式），真实 enable+推进 | productionEngine 真实 BEFORE_DRAW | REPLACEMENT：恢复=8000ms 边界内、20 金币一次、无鱼/档案/纪录/成功计数/捕获 XP、无 claimKey、mustCommit | 全部一致（activeElapsed 8000、eventIds=[event.loot.bag]） | run04/diags/B05-bag.json | PASS |
| B05-bag-replay | E2E | 同一 attempt | settleAttempt | 拒绝 | STALE_COMMAND | 同上 | PASS |
| B05-bag-second | E2E | 另一次合法命中 | 真实推进 | 允许再得 20 | 一致（EVENT 20 分录共 2） | 同上 | PASS |
| B05-bag-miss | E2E | 构造 U=0.5 | 真实推进 | 未命中 | 一致（SUCCESS 路径，无 20 金币） | 同上 | PASS |
| B05-environment | E2E | pond 20min 实推进 + 解锁/切区 reservoir 5min 实推进 | advanceUntil 循环 | 共享 weather.main；地区状态独立推进并各自保留；active 环境事件仅在挂载范围 | 一致（pond 天气跃迁、reservoir 独立建立、pond 状态保留） | run04/diags/B05-environment.json | PASS |

## B06 原子性

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B06-buckets | WHITEBOX | 竹竿挑战成功结算 | settleAttempt | 输入不变；鱼/档案/奖励/所有权/claim/pity/RNG/ledger 余额链/watermark/mustCommit 全部一致；重放拒绝 | 全部一致；无资格时 personal-event 零消耗 | run04/diags/B06-settlement-buckets.json | PASS |
| B06-app-failed | WHITEBOX | 真实 GameApplication + 生产引擎 + MemorySave；真实推进至 mustCommit；注入 FAILED | application.tick | SAVE_IO、FROZEN、durable 无任何部分提交、确认修订不动、端口收到完整候选 | 全部一致（durable gold 0、无结算/鱼/档案） | run04/diags/B06-app-failed.json | PASS |
| B06-app-committed | WHITEBOX | 同输入无注入 | 同上 | COMMITTED、READY、结算与金币入档 | 一致（gold 5、settlement 入档） | 同上 | PASS |

## B07 广告休眠

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B07-capability | E2E | 无 coordinator、RUNNING/READY、合法 seq/expectedRevision | read.adOptions + dispatch BEGIN_AD | SPEED/EXTENSION/RESET 行 available=false 且 AD_UNAVAILABLE；五类命令全部拒绝；无副作用 | 全部一致；业务切片不变 | run04/diags/B07-ads.json | PASS |
| B07-business | E2E | 探针 coordinator isAvailable=true、beginAd 计数 | 同上 | SPEED→AD_UNAVAILABLE；EXTENSION→AD_LIMIT；RESET(无点)→AD_UNAVAILABLE；BAIT→AD_UNAVAILABLE；beginAd 0 次 | 全部一致 | 同上 | PASS |
| B07-reset-allocated | WHITEBOX+E2E | 载入 2 级合法状态、真实 ALLOCATE 1 点 | dispatch | RESET→AD_LIMIT；beginAd 0 | 一致 | 同上 | PASS |
| B07-gold | E2E | 真实持久化离线会话（START_FISHING→onHide→30min→onShow）生成报告 | read.reports + dispatch BEGIN_AD GOLD | 报告 adEligibleGold '0'、未领取；命令拒绝 AD_UNAVAILABLE；beginAd 0 | 一致（report cp2b.id.2:report:1） | run04/diags/B07-gold-report.json | PASS |
| B07-side-effects | E2E | 上述全部拒绝 | 业务切片对比 | 拒绝命令可能留回执/推进 revision；金币/等级/点数/饵库存/ads/claims/领取标记无广告收益 | 一致 | B07-ads.json | PASS |
| B07-runtime-ad | — | 真实广告回调/领取/正向收益 | — | — | 未执行 | — | NOT_RUN（未授权，BE-010 暂停） |

## B08 有限隔离保存恢复

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B08-miss | WHITEBOX+E2E | 沉湖未命中 pity=301 结算态；OS 临时隔离目录 cp2b-save-* | ThreeSlotSaveRepository（SIMULATOR）beginEpoch→commit→load（新实例） | 真实存档校验 COMMITTED；pity/version/ledger/watermark 还原；继续结算 pity→302 并再次 COMMITTED/load | 全部一致 | run04/diags/B08-save.json | PASS |
| B08-hit | WHITEBOX+E2E | 沉湖命中态（竿/claim/档案/pity=0） | 同上 | 校验 COMMITTED；所有权/claim/档案关联/金币还原；恢复后合法结算不重复、无 50 金币；二次 COMMITTED | 全部一致 | 同上 | PASS |
| B08-heritage | WHITEBOX+E2E | 传承成就态 | 同上 | 校验 COMMITTED；成就/竿/claim 还原 | 一致 | 同上 | PASS |
| B08-boundary | — | 崩溃矩阵/并发/迁移/长期离线/真机 | — | — | 未执行 | — | NOT_RUN（任务书排除） |

## B09 鱼缸单体上限补充对照

| ID | 标签 | 前置/输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| B09 | WHITEBOX | 固定包内存深复制：仅 tank.medium.maxWeightG=499（spaceUnits '60' 不变），重封印 | validateConfig PARSED_PACK SIMULATOR | ok=false、无快照、CFG10_TANK_DOWNGRADE@/config/tanks/tank.medium/upgradeFromIds、无哈希噪声；原 3000g 正向 ok | 全部一致；experiment=true；未落盘变体 | run04/diags/B09.json | PASS |

## B10 最终交付

| ID | 标签 | 内容 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|
| B10-final-run | E2E | 最终完整复跑（新目录 run04） | tests=13 pass=13 fail=0 skipped=0 EXIT=0（约 3.1s 测试阶段） | run04/final-node-test.txt | PASS |
| B10-scope | E2E | 受保护路径零差异 + CP1 指纹 + CP2-A 历史零差异 | config/tools/packages/apps/docs/tests/backend/根构建/锁/CI 零差异；CP1 三源三产物+工具哈希不变；CP2-A 路径零差异 | evidence/cp2-b/09-b10-scope-and-protected-paths.txt | PASS |
| B10-index | E2E | 证据 SHA-256 清单 | 见 10-sha256-index.txt | evidence/cp2-b/10-sha256-index.txt | PASS |
| B10-report | E2E | CP2B_REPORT/CP2B_MATRIX | 本文件与报告 | — | PASS |

## 统计与范围边界

- 专项测试套件：13 个 node:test 测试（含 E2E 与 WHITEBOX），最终 run04 全过；另有 run01/run02/run02b/run02c/run03 迭代记录（修正过程原始失败已保留）。
- 本方矩阵判别子用例 40+ 行；**矩阵行数与 diag 数量不计为独立测试数量**。
- NOT_RUN/EVIDENCE_GAP 保留：真实广告回调与正向收益、正常路径 50 金币重复转换（claim 守卫下不可达）、全 9 钓位实际可捕获性、长期概率/经济、完整离线一致性、迁移/崩溃矩阵、真实平台存储/真机、PRODUCTION_UNBOUND/ISS-005/006；CP1-OBS-02 历史原始日志缺口保持 EVIDENCE_GAP（CP2-A B09 已补独立对照）。
