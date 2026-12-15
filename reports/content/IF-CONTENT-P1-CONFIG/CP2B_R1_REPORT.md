# IF-CONTENT-P1-CONFIG · CP2-B-R1 报告（CP2B_R1_REPORT）

- 状态：**本地全部定点必验通过；最终状态以 R1C3 推送与独立远端读回后的同步回执为准**（完成前不宣称 CP2B_R1_REVIEW_READY）。
- 任务：CP2-B-R1 定点补验（TASK-CP2B-R1.md；R01–R08 / R0–R1C3）；修补 CP2B-F01/F02，处理 OBS-01/02；不撤销 CP2-B 既有有效证据，不启动核心整改，CP2 整体未关闭。

## 1. 执行身份

DeepSeek 4.1 Flash 1017（负责人当次确认选型符合；子档 UNKNOWN）；宿主 Qoder Desktop 公司电脑（实例/额度 UNKNOWN）；node v24.20.0 / npm 11.4.2；固定锁构建复用/重建（npm ci、build:contracts/build:config/build(core)/build:application/typecheck:config 均 EXIT=0）；主控 GPT-6.2；独审 UNASSIGNED。

## 2. 固定基线

接手 HEAD `911498fd99dde37f53be9a47bedc9f80f6cd8e9a`（= 任务书）；负责人固定父基线 `a401a155…`（= 其父）；CP2-B 交付 `b15a5567…` / K3 `8112286a…`；CP2-A `0a53951b…`；CP1 包 `69984617…`；main `3c5e8c3…`（未变）；技术 `7a634657…`；设计 `7e081c66…` v0.24；contentHash `c0c27879…`；版本 1/ifp1.config.0.1.0/engine.v0.3，experiment=true。

## 3. 工作区

`E:\idle-fishing-content`：接手 clean@b15a5567 → `merge --ff-only` 至 911498fd；最终 ahead/behind 0/0、clean、无 stash；未触碰其他工作区。

## 4. 检查点与同步

| 检查点 | 提交 | 远端核验 |
|---|---|---|
| R0 接手声明 | `f1a2b14` | ls-remote 一致 + 读回（期间断网，仅重试同步后完成） |
| R1C1 R01–R03 | `1a5d28c` | ls-remote 一致 + 读回（R02-stream diag 等） |
| R1C2 R04–R07 | `1dd93c5` | ls-remote 一致 + 读回（R07 diag 含 locked work 事实） |
| R1C3 R08/报告 | 本提交 | 推送后独立核验（同步回执记录） |

## 5. R01–R08 验收结果（摘要；逐子项见 CP2B_R1_MATRIX.md）

- **R01（F01，原 B04 两乌鳢色使用非法免费饵）**：真实 `coreModels.distribution` 证明 P1 免费饵候选**不含 pop.p1.wulie**（固定 `bySpecies['sp.wulie']=0`），阳性对照 pop.p1.jiyu 概率 0.6005>0。四色各以真实首捕 5 金币为资金、真实 BUY `offer.bait.worm`（1 级、-2 金币、库存 1）、真实 CHANGE_SELECTION、真实 START_FISHING **单次** CASTING、真实推进 12s 至 WAITING（无咬钩），再用该 cast 的真实 distribution 证明目标 population/species/grade/color 概率/权重>0（jiyu 0.6005 / gold.crucian 0.00607；wulie 0.000699 / albino 0.00364 / gold 色>0），并在**同一 attempt**（id/seq/cast/baitDebitKey/扣饵事实不变）上附白盒终态后调用真实 settleAttempt：四色均获 ach.special.color、正确 `["firstColor",species,color]` claim、60 金币分录恰一；normal 与非成功不授；跨色不重复；两乌鳢色独立归档。单次扣饵（库存 1→0、baitUsed=1、BAIT_BUY=1）。
- **R02（F02，保底流精确验证）**：真实 `randomApi.next` 在输入 RNG 副本预读：p300=0.001111111≤U=0.0011133331731241203<p301=0.0011155555555555556；结算后整份 `rng.streams` 等于「仅 personal-event 推进一次」的预期四词（[3466818092,2611427724,4074590505,698793206]），其余流逐词不变；n=300→+1 至 301、n=301 命中/归 0；资格外零消耗；命中后不重复、不耗流、无 50 金币（正常路径重复转换 NOT_RUN 保留）。
- **R03（F02，竹竿现场）**：真实 BUY rod.stream 后 START_FISHING→WAITING→CHANGE_SELECTION 触发冻结语义（commands.ts:588-602 cancelCandidate→改选→tryStartNow；state.ts:141-160 取消约束）：旧 attempt 取消（cancelled+1、watermark 前进）、旧 id 结算 STALE_COMMAND、新 attempt 锁定 rod.stream；旧锁定竿≠当前竿的成功终态经合法命令**不可达**（源码依据+实况记录，不拼接假成功）。历史纪录对照：合法非竹竿 1000g 鲤鱼纪录在案，后续 999g 同鱼与 1500g 草鱼真实现场均不授竹竿挑战，且未删除任何成就/claim。
- **R04（F02，应用失败公开态）**：记录失败前公开切片与确认持久态；注入一次 FAILED→SAVE_IO、FROZEN、confirmedFloor=最后确认物理修订、durable 零变化、公开投影不宣布候选；端口收到完整结算候选（结算/鱼/档案/金币/claim/ledger/水位）；COMMITTED 对照正常（金币 5、结算入档）。
- **R05（F02，广告完整业务对照）**：逐组/逐命令完整业务切片（gold/level/xpInLevel/totalXp/allocated/unspent/totalPointsGranted/baitStock/ads/claims/报告领取标记）前后全等；分点后 RESET（行与命令）AD_LIMIT 且字段不变；真实持久化离线 30min 报告（adEligibleGold '0'、未领取、claimExpiresAt 88260000 > 当前 1860000 未过期）经真实仓储双层读回确认；BEGIN_AD GOLD→AD_UNAVAILABLE；beginAd 全程 0 次；未接真实 SDK。
- **R06（F02，新仓储实例恢复）**：三独立域；每组写入后以**新 repository 实例** load VALID（非原 writer）并核对版本/身份/pity/所有权/claim/成就/档案/金币/ledger/水位；未命中继续 302 再提交读回；命中恢复后再捕不重复/无 50；传承恢复后再次合法 1000g 竹竿挑战：竿/成就/claim 唯一、重复捕获档案无新特殊竿获取关联；均二次 COMMITTED+新实例读回。
- **R07（F02/OBS-02，首捕与钱袋口径）**：seed89 首捕 +5 金币为独立 ACHIEVEMENT 分录恰一（记录 balanceAfter，不以总额替代）；钱袋 E2E_WITH_CONTROLLED_RNG 实际观察到锁定 FIGHTING 窗口：work.required=4000000000（=4000ms×10^6）、done=44000000、stageActiveMs=44、attemptElapsedMs=25000，结算 REPLACEMENT 的 activeElapsedMs 与恢复工作量明确区分；旧 8000ms/28956ms 口径已在**新报告**更正，旧报告未改。
- **R08（OBS-01，历史证据与复跑）**：在 /tmp 存活的原始终端片段（run02/run02b/run03 与 R1 迭代共 8 份 tail 片段）已原样复制至 `original-recovered/` 并登记来源/mtime/字节/SHA-256；完整原始终端转录从未持久化 → **EVIDENCE_GAP**（不重造、不冒充）；原 13 测试以 `CP2B_RUN=r1-replay-01` 新目录完整复跑 13/13；R1 全套在 run05 全量复跑 12/12。

## 6. 四种特殊体色合法分布证据

- 负向：P1+免费饵真实 distribution 无 pop.p1.wulie（修复前 B04 白盒乌鳢终态确证不可达）。
- 正向：虫饵（0.1 偏好）下 pop.p1.wulie 真实候选概率 0.000699，albino 色 0.00364、gold 色正概率；鲫/黄颡同理；四色均真实结算并各留独立 diag。

## 7. 保底精确随机流

真实 API 副本预读一次 → 结算后整份流与预期一致（含四词）；资格外与命中后零消耗；n=300/301 判别完整保留。

## 8. 竹竿现场条件

切竿取消语义、旧尝试不可结算、新竿锁定真实执行；历史纪录不能替代现场（999g/另一鱼真实现场均不授）。

## 9. 应用失败后的真实确认状态

FROZEN + confirmedFloor 契约内、公开投影与 durable 均为最后确认态、无部分提交；COMMITTED 对照完整。

## 10. 广告完整业务对照

五类能力/业务拒绝逐命令切片一致、分点 RESET 与真实零收益 GOLD 双层存储读回、beginAd=0、无任何广告经济/配额/领取副作用（合法回执/revision 允许）。

## 11. 三组新仓储实例及奖励去重

未命中/命中/传承三域均新实例 load VALID；后续结算不复重、无 50、竿与成就 claim 唯一、无新获取关联；二次提交读回一致。

## 12. 首捕、钱袋工作量与报告更正

首捕 +5 为独立分录；钱袋锁定 work.required=4e9 μms、阶段 work 与 attempt activeElapsed 分列；**更正 CP2-B 报告 8000ms 口径**：该数字不是恢复工时；run04 的 28956ms 为整次尝试 elapsed；恢复工作量为 4000ms（要求 4×10^6 微毫秒），本轮以真实 FIGHTING 窗口观测 + terminal.ts 强制校验双重证明。历史 CP2B_REPORT/MATRIX 未修改。

## 13. 历史日志缺口处理

8 份存活 tail 片段已原样恢复并登记；完整转录 EVIDENCE_GAP；时间元数据仅为 mtime，保留历史时间不一致观察，不据此推定伪造。

## 14. 独立测试统计

| 套件 | 命令 | 结果 |
|---|---|---|
| R1 新增 | `R1_RUN=run05 node --test ... r1/cp2-b-r1.test.ts` | tests=12 pass=12 fail=0 skipped=0 EXIT=0（≈8.4s） |
| 原 13 复跑 | `CP2B_RUN=r1-replay-01 node --test ... cp2-b.test.ts` | tests=13 pass=13 fail=0 skipped=0 EXIT=0 |

矩阵行数与 diag 数量不计为独立测试数量。

## 15. 指纹与历史保护

CP1 三源/三产物/工具指纹不变（6e07f679…/ca1946f6…/426914218…/7b81ee77…/327448fb…/d15f6229…/1f20139f…）；受保护路径相对 911498f 零差异；CP2-B 及 CP2-A 历史文件零差异（证据 09-r1c3-scope…）。

## 16. 失败、观察与未完成

- 定点必验失败：无。
- 观察保留：CP1-OBS-01~03、CP2A-OBS-01~03、CP2B-F01/F02（本轮已由 R01–R07 定点补验，历史原文保留）、CP2B-OBS-01（部分恢复+完整转录缺口）、CP2B-OBS-02（已更正于本报告）；GAP/ISS/PRODUCTION_UNBOUND/BE-010 暂停全部保留。
- NOT_RUN：真实广告平台收益、50 金币正常路径重复转换、长期概率/经济、全 9 钓位可捕获性、迁移/崩溃矩阵、真机/平台存储。
- 未完成：CP3、SIM、P2、BE-010、正式独审、冻结、合并、tag（未授权）。

## 17. 候选、远端与待同步

R1C1 `1a5d28c`、R1C2 `1dd93c5`；R1C3 提交 SHA 与实际远端 HEAD 以外部 ls-remote + fetch 读回为准（同步回执记录）。待同步项：NONE（R1C3 推送读回后由回执确认）。

## 18. 下一道门禁

GPT-6.2 主控复审 → 负责人裁决。CP2-B-R1 通过不自动关闭 CP2 整体，不启动 CP3；所有未授权事项需分别明确授权。
