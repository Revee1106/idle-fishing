# IF-CONTENT-P1-CONFIG · 实验配置实现报告（IMPLEMENTATION_REPORT）

- 性质：CP3 实验配置候选的**实验性**实现汇总；L1 事务性整理，不重新验收业务、不生成新包、不是正式发布候选、不是冻结或生产绑定。
- 唯一固定实验配置候选：Git commit `699846174aff8d575a96938cb094cefbbf226137`；全部内容以该提交的固定 JSON 与 CP1_MANIFEST.md 为准；本报告不重复抄录配置文件。
- 固定身份：schemaVersion=1 / configVersion=`ifp1.config.0.1.0` / engineVersion=`engine.v0.3` / contentPackId=`pack.ifp1.core` / experiment=true / enabledFeatures=[] / 无 legacyRulesetVersion；contentHash=`c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab`（config 与 manifest 一致）。
- 字节指纹（工作树=固定 blob=CP1_MANIFEST，实测见 evidence/cp3/02-d01-identity-and-fingerprints.txt）：

| 文件 | 字节 | SHA-256 |
|---|---|---|
| config/rules/if-content-p1/identity.json | 183 | 6e07f679…569559 |
| config/rules/if-content-p1/rules.json | 4545 | ca1946f6…b20793a |
| config/content/if-content-p1/content.json | 92540 | 426914218…e1f7706 |
| tools/if-content-p1/pack/build-pack.mjs | 5509 | 1f20139f…3f60973 |
| config/scenarios/if-content-p1/config.json | 71648 | 7b81ee77…cf974d2b3 |
| config/scenarios/if-content-p1/manifest.json | 2716 | 327448fb…c75699c7d |
| config/scenarios/if-content-p1/validation-report.json | 3728 | d15f6229…b9c67898567 |

## 1. 22 个配置集合（固定包实际内容）

rules（切片 1）、rods 8、lines 4、baits 7、regions 2、positions 9、populations 65、species 12、weather 1、environment 4、events 3、pity 1、discoveries 0、achievements 10、rewards 13、offers 14、warehouse 4、slots 4、tanks 4、cosmetics 0、world 1、initial 1。22 项集合摘要（count 与 sha256，UTF-16 排序）见固定 manifest.collections（实测打印于 evidence/cp3/02-d01-identity-and-fingerprints.txt）。

## 2. 内容结构（以固定 JSON 实际内容为准）

- **地区 2**：region.pond（乡间池塘，免费初始）、region.reservoir（大型水库，8 级 + 600 金币解锁；切换免费）。
- **钓位 9**：池塘 pos.p1–p4、水库 pos.r1–r5；距离/深度按设计表（5/1、5/2.5、15/1.5、15/3；8/2、8/5、25/6、25/12、45/18），全部 enabled、hidden=false。
- **鱼种 12**：sp.maisui/sp.jiyu/sp.liyu/sp.caoyu/sp.huangsang/sp.pangpi/sp.wulie/sp.lianyu/sp.qiaozui/sp.qingyu/sp.guiyu/sp.ganyu；稀有度按 A2.7（普 4/少 2|1/稀 2|2/珍 2/传 2 按图分布）；每条鱼六档整数克连续互斥（首档=minG、末档=maxG），baseWeight 200/350/350/80/18/2、shapeAlpha=1。
- **种群 65**：按 A2.7 非零权重位置×物种逐格生成 `pop.<位置>.<短码>`；全部 eligibility=ALL[]、activityMultiplier=1；池塘模板 P4/P5/P6、水库模板 R6（显式 0 禁档保留）；R5 青鱼 `gradeMultipliers.RECORD=0`（GIANT 10001–30000g 保留），池塘青鱼最高完整档 LARGE（≤10000g），R4 青鱼保留 RECORD。
- **地区鱼种组合 19**：池塘 8、水库 11、共享 7（8+11−7=12）。
- **竿 8 = 6 普通 + 2 特殊**：rod.bamboo（初始免费）/stream/leisure/heavy/surf/deep + rod.heritage（竹竿挑战奖励）/rod.sunk（沉湖事件+软保底）；普通竿 luck 恒 0；特殊竿无商店入口。
- **线 4**：line.nylon（初始）/stretch/braid/carbon；几何准入按 hypot(distance,depth) ≤ length×(1−0.1)。
- **饵 7**：bait.free（唯一 FREE，参考价 0）/worm/corn/shrimp/snail/cloud（消耗型，参考价=商店价）/spinner（REUSABLE，商店 900）；免费饵对 sp.wulie 偏好为 **0**（结构禁止，CP2-B-R1 已实际验证真实分布排除）。
- **商店 14**：5 竿 + 3 线 + 5 消耗饵 + 1 拟饵；等级条件与价格按 B1；FREE 饵不上架、特殊竿不上架。
- **成就 10**：stageGroup 连续 0..2（successes）与 0..1（species）；竹竿挑战授予 rod.heritage；异色惊喜覆盖四种特殊体色（ANY）。
- **事件 3**：event.pond.school（ENVIRONMENT，池塘 P1 麦穗/鲫，check 30 游戏分钟/chance .12/持续 45 游戏分钟）、event.loot.bag（REPLACEMENT，chance .005，+20 金币，无 claimKey）、event.loot.rod（EXTRA，水库成功且未拥有，chance .001，claimKey=loot.sunkrod.v1，pity.sunk.rod 软保底 curve (0,1)(300,1)(800,3)(1600,8) max 8）。
- **奖励 13**：10 成就金币奖励 + moneybag(20G) + sunkrod(rod.sunk，duplicate→reward.dup.sunkrod 50G 防御性) + dup.sunkrod(50G)；heritage 奖励无 duplicateRewardId。
- **六档重量结构**：整数克闭区间、逐档连续（前档 max+1）、α=1 且分辨率认证通过（CP1 真实校验）。
- **初始**：region.pond / pos.p1 / rod.bamboo / line.nylon / bait.free / wh.30 / slot.1 / gold='0'；角色 1 级。
- **鱼护/缸位**：warehouse 30/60/120/240（250/1000/4000 金币）；slots 1–4（500/1800/6000）；tanks 淡水小型/中型/大型/超大型（500/3000/15000/100000g，30/60/120/240 空间，120/450/1600/6000 金币）。
- **默认策略（引擎默认值，非配置集合字段）**：overflow=STOP、replenish.enabled=false、retain/sell 空、无默认自动出售（GAP-18 记录）。
- **库存与持久化**：inventory.baitStockLimit='1000'；persistence.autoSaveIntervalMs=30000。
- **广告休眠**：speedMultiplier=1、speedDailyLimit=0、extensionDailyLimit=0、goldRate=0、goldCap='0'、baitSupply={}、resetDailyLimit=0、quotaTimezoneOffsetMinutes=480；未接任何广告 SDK，P3 前显式休眠。
- **天气/环境**：weather.main 单一共享档案（晴/阴/小雨，初始 65/25/10，转移矩阵与游戏时长按 B3.3）；地区**运行状态独立**（引擎冻结语义，CP2-B B05 实际推进验证）；environment 4 组 A–D（昼夜 activity 通道）。
- **世界时间**：anchorRealMs=0 / anchorGameMs=0 / speed=12；五段日相 0–300/300–480/480–1020/1020–1200/1200–1440。
- **资源键（CP1 最终确认）**：12 个普通色独立键 `asset.color.<短码>.normal`（maisui/jiyu/liyu/caoyu/huangsang/pangpi/wulie/lianyu/qiaozui/qingyu/guiyu/ganyu）+ 4 个特殊色键 `asset.color.crucian.gold` / `asset.color.catfish.pale` / `asset.color.snakehead.albino` / `asset.color.snakehead.gold`；**不沿用 CP0 旧 5 键提案**。以上仅为配置侧占位 Id，**资产与文案尚未制作**（GAP-11）。

## 3. 必须区分的含义

| 区分 | 实际状态 |
|---|---|
| 获批实验初值 vs 正式数值冻结 | 本包全部数值为获批的实验初值（v0.24 + C2.1），**非正式数值冻结**；GAP-04/05/06 等正式前需补证或负责人裁决 |
| 固定实验包 vs 旧开发夹具 | 独立三元组 `ifp1.config.0.1.0/engine.v0.3` + `pack.ifp1.core`，experiment=true；与 `cfg.fe002.dev.1/pack.fe002.dev.isolated` 隔离（GAP-17） |
| SIMULATOR 接受 vs RELEASE 拒绝 | 真实 ConfigApi 在 SIMULATOR 接受（CP1/CP2-A 实测）；同一字节 RELEASE 被 `CFG_RELEASE_EXPERIMENT` 拒绝（CP2-A A02 实测，CP2-B-R1 复用） |
| 真实核心引擎可运行 vs 生产内容未绑定 | 固定包可经真实 production engine/application 完成有限场景（CP2-B/R1）；生产装配仍 PRODUCTION_UNBOUND（ISS-005 保持，未关闭） |

## 4. 引用

MAPPING.md（22 集合逐字段映射）、CP1_MANIFEST.md（字节指纹）、GAP_REGISTER.md 与 OWNER-CP0-CLOSE-CP1-AUTH-01/GAP 裁决事件（命名/身份/锚点/保底条件）、C2.2（候选交付要求，仅实验限定）。本报告不构成新的业务决策。
