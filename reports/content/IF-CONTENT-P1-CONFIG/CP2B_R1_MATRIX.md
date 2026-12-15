# IF-CONTENT-P1-CONFIG · CP2-B-R1 验收矩阵（CP2B_R1_MATRIX）

- 性质：CP2-B-R1 定点补验矩阵（F01/F02 定点缺陷 + OBS-01/02 处理）；不撤销 CP2-B 既有有效证据，CP2 整体未关闭。
- 执行者：DeepSeek 4.1 Flash 1017；主控 GPT-6.2；独审 UNASSIGNED。
- 固定实验包：contentHash=c0c27879…（experiment=true）；所有 WHITEBOX 前置保持实验身份、仅内存构造；未修改任何配置/概率/奖励/引擎/契约/验证器。
- 入口：`tests/content/if-content-p1/runtime/cp2-b/r1/cp2-b-r1.test.ts`（最终全量 run05：**tests=12 pass=12 fail=0 EXIT=0**，见 evidence/cp2-b/r1/run05/final-node-test.txt）。
- 证据路径 `r1/runNN/diags/X.json` 均指 `evidence/cp2-b/r1/runNN/diags/`；R1 运行目录严格 `run[0-9]{2}` 独占创建、diag 以 `wx` 写入、拒绝覆盖。
- 标签：E2E / E2E_WITH_CONTROLLED_RNG / WHITEBOX / REUSED_EVIDENCE / NOT_RUN / EVIDENCE_GAP。

## R01 ↔ CP2B-F01（四色合法准入与结算）

| 子项 | 标签 | 合法前置及来源 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R01-free-bait-exclusion | WHITEBOX | 固定包 P1 默认免费饵、初始化状态 | coreModels.distribution（ModelContext：config/projectEnvironment.snapshot/regionModifiers；真实 cast 与 conditionState） | pop.p1.wulie 不在候选；阳性对照存在 | 无 pop.p1.wulie；pop.p1.jiyu 概率>0 | run05/diags/R01-free-bait-exclusion.json | PASS |
| R01-gold-crucian | E2E+WHITEBOX | seed89 真实首捕 +5 金币→真实 BUY worm(-2，库存1)→CHANGE_SELECTION→START_FISHING 单次真实 CASTING→真实推进 12s 至 WAITING | randomApi 无关；coreModels.distribution 正向；同 attempt 白盒终态（id/seq/cast/baitDebitKey 不变）→真实 settleAttempt | 候选概率/色概率>0、物理/成功概率合法；首色 60 金币恰一、正确 firstColor claim | pop.p1.jiyu 概率 0.600544549；gold.crucian 概率 0.006073992；成就/claim 均满足；60 分录=1 | run05/diags/R01-gold-crucian.json | PASS |
| R01-pale-catfish | E2E+WHITEBOX | 同上（huangsang 50g NORMAL） | 同上 | 同上 | 全部满足；firstColor claim 正确 | run05/diags/R01-pale-catfish.json | PASS |
| R01-albino-snakehead | E2E+WHITEBOX | 同上（wulie 600g NORMAL；虫饵偏好 0.1） | 同上 | pop.p1.wulie 概率>0、色概率>0、物理合法 | 种群概率 0.000698962；albino 色概率 0.003644395；成就/claim/60=1 | run05/diags/R01-albino-snakehead.json | PASS |
| R01-gold-snakehead | E2E+WHITEBOX | 同上（wulie 600g NORMAL，金色） | 同上 | 同上 | 同上（gold 色候选概率>0；独立 diag 分列） | run05/diags/R01-gold-snakehead.json | PASS |
| R01-negatives | E2E+WHITEBOX | normal 色成功 / 物理通过失败 / 已获后再捕其他特殊色 | 同上 | normal 与失败不授；跨色不重复 60 | normal 未授、失败未授；跨色成就=1、60 分录=1、新色 firstColor claim 独立 | run05/diags/R01-negatives.json | PASS |
| R01-attempt-facts | E2E | 单次真实开竿后保留 | attempt/cast/seq/baitDebitKey/库存/ baitUsed/购买分录 | 单次扣饵、不二次构造 | 库存 1→0、baitUsed=1、BAIT_BUY=1、attempt id/seq/baitDebitKey 全程不变 | R01-*.json（realAttempt 字段） | PASS |

## R02 ↔ CP2B-F02（保底精确随机流）

| 子项 | 标签 | 前置/输入 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R02-boundary | WHITEBOX | pity 300/301；同一合法 cast（luck=10，A/(A+K)）与同一构造词；白盒水库前置（8 级+unlockedRegions+selection，合法可达已由 CP2-B 与真实命令路径支持） | 真实 randomApi.next 在输入 RNG 副本预读；真实 settleAttempt | p300=0.001111111≤U=0.001113333<p301=0.001115556；miss 恰一次推进；hit 全同 | 预读 U=0.0011133331731241203；miss 后 personal-event 四词=[3466818092,2611427724,4074590505,698793206] 与预期一致，其余流逐词不变；hit 同步一致 | run05/diags/R02-stream.json | PASS |
| R02-ineligible | WHITEBOX | pond/failure/empty/owned + 必命词 | 同上 | 资格外零消耗 | 整份 rng.streams 前后完全相等 | 同上 | PASS |
| R02-followup | WHITEBOX | 命中后再次合法成功 | 同上 | 不重复、不耗流、无 50 金币 | 流不变、竿=1、无 EVENT 50 | 同上 | PASS |
| R02-50g | — | 正常路径重复转换不可达 | — | 保留 NOT_RUN | 未强造非法状态 | 同上 | NOT_RUN（原样保留） |

## R03 ↔ CP2B-F02（竹竿现场/切竿取消）

| 子项 | 标签 | 前置/输入 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R03-cancel | E2E | 2 级+160 白盒资金（来源记录）→真实 BUY rod.stream→START_FISHING→12s 至 WAITING→CHANGE_SELECTION | 真实 commands.ts applySelectionChange（cancelCandidate→改选→tryStartNow） | 旧 attempt 取消、不可再结算；新 attempt 锁新竿 | cancelled+1、watermark=seq1、旧 id 结算 STALE_COMMAND、新 attempt 锁 rod.stream、再推进至 WAITING 正常 | run05/diags/R03-cancel.json | PASS |
| R03-unreachable | WHITEBOX+源码 | 冻结源码引用 | — | 旧锁定竿≠当前竿的成功终态合法不可达 | 已记录 commands.ts:588-602 / state.ts:141-160 依据；不拼接假成功 | 同上 | PASS（不可达记录） |
| R03-history | WHITEBOX | 合法非竹竿 1000g 鲤鱼纪录（rod.stream 真实购买+白盒现场） | 真实 settleAttempt | 纪录存在但未触发挑战；后续 999g/另一鱼不触发 | record maxG=1000 存在、挑战未触发；999g liyu 与 1500g caoyu 均不授予；未删除成就/claim | run05/diags/R03-history-negative.json | PASS |

## R04 ↔ CP2B-F02（应用保存失败公开状态）

| 子项 | 标签 | 前置/输入 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R04 | WHITEBOX | 真实 GameApplication+生产引擎+MemorySave；mustCommit 前公开切片与确认态记录；注入一次 FAILED | application.tick | SAVE_IO、FROZEN、confirmedFloor=确认物理修订、durable 零变化、公开投影不宣布候选、端口收到完整桶；COMMITTED 对照 | 全部满足（confirmedFloor=durableBefore.revision；durable gold 0/无档案；control COMMITTED gold 5） | run05/diags/R04-app-failed.json | PASS |

## R05 ↔ CP2B-F02（广告完整业务对照）

| 子项 | 标签 | 前置/输入 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R05-capability | E2E | 无 coordinator、RUNNING/READY、停钓、合法 seq/revision | read.adOptions+dispatch BEGIN_AD | 五类 AD_UNAVAILABLE；业务切片逐命令不变 | 全部一致 | run05/diags/R05-ads.json | PASS |
| R05-business | E2E | 探针 coordinator（isAvailable=true，beginAd 计数） | 同上 | SPEED AD_UNAVAILABLE、EXTENSION AD_LIMIT、RESET AD_UNAVAILABLE、BAIT AD_UNAVAILABLE；切片不变 | 全部一致；beginAd=0 | 同上 | PASS |
| R05-reset-allocated | WHITEBOX+E2E | 载入 2 级状态、真实 ALLOCATE 1 点 | 同上 | RESET 行与命令 AD_LIMIT；业务字段不变 | 一致 | 同上 | PASS |
| R05-gold | E2E | 真实持久化 app：START_FISHING→onHide→30min→onShow→STOP_FISHING；真实仓储读回 | read.reports + dispatch + ThreeSlotSaveRepository.load | 报告零广告收益、未领取、未过期；GOLD AD_UNAVAILABLE；持久切片不变 | report cp2b.id.2:report:1、adEligibleGold '0'、未领取、claimExpiresAt=88260000 > wall=1860000；双层读回一致 | 同上 | PASS |
| R05-runtime-ad | — | 真实广告平台 | — | — | 未执行 | — | NOT_RUN（未授权） |

## R06 ↔ CP2B-F02（新仓储实例恢复）

| 子项 | 标签 | 前置/输入 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R06-miss | WHITEBOX+E2E | pity=301 结算态；独立 OS 临时域 cp2b-r1-save-* | ThreeSlotSaveRepository(SIMULATOR)：writer beginEpoch/commit；**新实例 load** | COMMITTED→新实例 VALID（pity/身份/ledger/水位）；继续 302 并再提交/读回 | 全部一致 | run05/diags/R06-save.json | PASS |
| R06-hit | 同上 | 命中态（竿/claim/档案/pity0） | 同上 | 新实例还原；恢复后再捕不重复、无 50、二次提交/读回 | 全部一致 | 同上 | PASS |
| R06-heritage | 同上 | 传承成就态 | 同上 | 新实例还原；恢复后再次合法 1000g 竹竿挑战：竿/成就/claim 唯一、无新特殊竿档案关联；二次提交/读回 | archive=cp2b.r1.epoch:archive:2、newAcquisitionAssociation=false、唯一性全满足 | 同上 | PASS |

## R07 ↔ CP2B-F02 / OBS-02（首捕与钱袋工作量口径）

| 子项 | 标签 | 前置/输入 | 真实入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R07-firstcatch | E2E | seed89 真实运行 | 真实推进/ledger | +5 金币为独立 ACHIEVEMENT 分录恰一（非 >=5 总额） | 恰一条、成就 claim 正确、balanceAfter 记录 | run05/diags/R07-firstcatch-and-bag.json | PASS |
| R07-bag-work | E2E_WITH_CONTROLLED_RNG | 真实 BEFORE_DRAW + 受控随机词；真实 FIGHTING 窗口实际观察 | advanceUntil + 真实结算 | work.required=4000×10^6、done/阶段耗时、attemptElapsedMs 分列；结算 activeElapsedMs 与恢复工时明确区分 | 锁定观测：phase=FIGHTING、required=4000000000、done=44000000、stageActiveMs=44、attemptElapsedMs=25000；结算 REPLACEMENT、+20、eventIds=[event.loot.bag] | 同上 | PASS |
| R07-correction | — | OBS-02 报告口径 | — | 新报告更正 8000ms/28956ms 口径，不改旧报告 | 已在本报告 §12 更正 | 本矩阵/报告 | PASS |

## R08 ↔ CP2B-OBS-01（历史证据与复跑）

| 子项 | 标签 | 输入 | 入口 | 预期 | 实际 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| R08-recovered | 恢复证据 | /tmp 存活的原始终端片段（run02/run02b/run03 与 R1 迭代） | 只读复制 | 原样复制+来源/哈希/时间限制；不存在不补造 | 8 份 tail 片段原样恢复并登记（mtime/字节/SHA-256） | evidence/cp2-b/r1/original-recovered/00-recovered-manifest.txt | PASS（含限制说明） |
| R08-full-transcripts | — | 完整原始终端转录 | — | 从未持久化 | 原始文件不存在且未入库 → 不重造 | 00-recovered-manifest.txt | EVIDENCE_GAP（完整转录，如实保留） |
| R08-replay13 | E2E | 原 13 测试源码未改 | `CP2B_RUN=r1-replay-01 node --test ... cp2-b.test.ts` | 记录实际数量 | tests=13 pass=13 fail=0 skipped=0 EXIT=0 | evidence/cp2-b/r1-replay-01/node-test.txt | PASS |
| R08-r1-full | E2E | R1 新入口 | `R1_RUN=run05 node --test ... r1/cp2-b-r1.test.ts` | 记录实际数量 | tests=12 pass=12 fail=0 skipped=0 EXIT=0（约 8.4s） | evidence/cp2-b/r1/run05/final-node-test.txt | PASS |
| R08-old-B04-closure | — | 原 B04 乌鳢饵前置缺陷 | — | 不因旧套件 PASS 自动关闭；以 R01 新证据取代 | R01 合法准入证据已归档；旧证据保留原貌 | R01-*.json | PASS（替代证据） |

## 统计

- R1 新测试套件：12 个 node:test（最终 run05 全过）；原 13 测试独立复跑 13/13（r1-replay-01）。
- 矩阵行数与 diag 数量不计为独立测试数量。
- NOT_RUN/EVIDENCE_GAP 保留：真实广告平台收益、50 金币正常路径重复转换、完整历史终端转录（仅存 tail 片段）、长期概率/经济、全 9 钓位可捕获性、迁移/崩溃矩阵、真机/平台存储。
