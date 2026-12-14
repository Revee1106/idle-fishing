# IF-CONTENT-P1-CONFIG · CP0 · 稳定 ID 与资源依赖登记（ID_AND_RESOURCE_REGISTER）

- 依据：v0.24 §C1.3 "统一命名表（species/region/position/gear/bait/color/condition/reward/event/offer/tier/weather/profile 等 ID 及公开文本/assetKey），首次定名先提案，不能改历史 ID、碰撞测试 ID 或伪装旧包"；§C2.1 交 CP0 提案 ID/nameKey/assetKey/世界锚点。
- 本登记为提案（PROPOSED），需主控批准（GAP-01/GAP-02/GAP-03）。批准后即为 CP1 生成基线与后续"不得改历史 ID"的初始登记。
- 全部 ID 均满足 `^[A-Za-z0-9_.-]+$` 且避免 `__proto__`/`constructor`/`prototype`（schema KEY_SOURCE）。与开发夹具（`rod.basic`/`region.pond`/`species.carp` 等）保持命名区分并记录对照；正式包禁止复用夹具版本身份（GAP-17）。

## 1. 版本与包身份建议

| 项 | 建议值 | 状态 | 说明 |
|---|---|---|---|
| schemaVersion | 1 | CONFIRMED | 唯一受支持值（SUPPORTED_SCHEMA_VERSIONS=[1]） |
| configVersion | `ifp1.config.0.1.0`（实验）/ 正式候选另行升版（如 `ifp1.config.1.0.0`） | PROPOSED | 与夹具 `cfg.fe002.dev.1` 隔离 |
| engineVersion | `engine.v0.3` | PROPOSED（待主控确认正式支持口径，GAP-02） | 表示公式/语义版本；与夹具同名不构成包身份混用，包身份由 configVersion+contentPackId+contentHash 区分 |
| contentPackId | `pack.ifp1.core` | PROPOSED | 与夹具 `pack.fe002.dev.isolated` 隔离 |
| experiment | 实验包 true → 正式候选 false | CONFIRMED（策略） | RELEASE 拒绝 experiment=true；同三元组不同 contentHash 拒绝 |
| legacyRulesetVersion | 省略 | CONFIRMED | 正式映射表为空 |
| enabledFeatures | [] | CONFIRMED | P0 白名单为空 |
| world.anchorRealMs / anchorGameMs | 0 / 0 | PROPOSED（GAP-03） | 一经发布不得更改 |

## 2. 物种（species）12

| 稳定 ID | 中文名 | 学名 | 短码（population ID 用） | diet 标签（拟） | 稀有度 | habitHintKeys（拟，草稿） |
|---|---|---|---|---|---|---|
| sp.maisui | 麦穗鱼 | Pseudorasbora parva | maisui | OMNIVORE | COMMON | hint.small.nearshore, hint.omnivore |
| sp.jiyu | 鲫鱼 | Carassius auratus | jiyu | OMNIVORE | COMMON | hint.slowwater, hint.omnivore, hint.beginner |
| sp.liyu | 鲤鱼 | Cyprinus carpio | liyu | OMNIVORE | COMMON | hint.mudbottom, hint.persistent |
| sp.caoyu | 草鱼 | Ctenopharyngodon idella | caoyu | HERBIVORE | UNCOMMON | hint.midwater, hint.plant |
| sp.huangsang | 黄颡鱼 | Tachysurus fulvidraco | huangsang | CARNIVORE | RARE | hint.bottom, hint.shortburst |
| sp.pangpi | 高体鳑鲏 | Rhodeus ocellatus | pangpi | OMNIVORE | EPIC | hint.shallow, hint.smallhook |
| sp.wulie | 乌鳢 | Channa argus | wulie | PISCIVORE | LEGENDARY | hint.grasscover, hint.ambush |
| sp.lianyu | 鲢鱼 | Hypophthalmichthys molitrix | lianyu | PLANKTIVORE | COMMON | hint.surface, hint.filter |
| sp.qiaozui | 翘嘴鲌 | Culter alburnus | qiaozui | PISCIVORE | UNCOMMON | hint.midupper, hint.fastburst |
| sp.qingyu | 青鱼 | Mylopharyngodon piceus | qingyu | MOLLUSCIVORE | RARE | hint.midbottom, hint.highload |
| sp.guiyu | 鳜鱼 | Siniperca chuatsi | guiyu | PISCIVORE | EPIC | hint.cover, hint.ambush |
| sp.ganyu | 鳡 | Elopichthys bambusa | ganyu | PISCIVORE | LEGENDARY | hint.midupper, hint.predator |

- nameKey：`name.species.<短码>`（12 项）。
- publicRegionIds 见 MAPPING §8.1（[pond]/[reservoir]/[pond,reservoir]）。
- diet 为 6 值标签集（OMNIVORE/HERBIVORE/CARNIVORE/PISCIVORE/PLANKTIVORE/MOLLUSCIVORE）；当前饵 byDiet 为空，不影响抽取；若未来启用 byDiet 须另经设计裁决。
- 资源：物种本体无 assetKey 字段（见 §9 说明）。

## 3. 地区（regions）与位置（positions）

| 稳定 ID | 中文名 | nameKey | 引用 |
|---|---|---|---|
| region.pond | 乡间池塘 | name.region.pond | weather.main；event.pond.school |
| region.reservoir | 大型水库 | name.region.reservoir | weather.main；eventIds=[] |

| 稳定 ID | regionId | 中文 | distanceBand / depthBand | nameKey（拟） |
|---|---|---|---|---|
| pos.p1 | region.pond | 池塘近岸浅水 | near / shallow | name.position.p1 |
| pos.p2 | region.pond | 池塘近岸中层 | near / middle | name.position.p2 |
| pos.p3 | region.pond | 池塘中距浅水 | mid / shallow | name.position.p3 |
| pos.p4 | region.pond | 池塘中距中层 | mid / middle | name.position.p4 |
| pos.r1 | region.reservoir | 水库近岸浅水 | near / shallow | name.position.r1 |
| pos.r2 | region.reservoir | 水库近岸中层 | near / middle | name.position.r2 |
| pos.r3 | region.reservoir | 水库中距中层 | mid / middle | name.position.r3 |
| pos.r4 | region.reservoir | 水库中距深水 | mid / deep | name.position.r4 |
| pos.r5 | region.reservoir | 水库远距深水 | far / deep | name.position.r5 |

## 4. 种群（populations）确定性生成

生成规则（PROPOSED）：对 A2.7 baseWeight>0 的每个 (位置, 物种) 组合创建 `pop.<位置短码>.<物种短码>`；位置短码 p1–p4/r1–r5 与 `pos.<短码>` 对应；物种短码见 §2。共 65 条，全部 `eligibility=ALL[]`、`activityMultiplier=1`、`environmentProfileId` 按 §8 分组。示例：`pop.p1.maisui`、`pop.r5.qingyu`。规则可逆、无枚举歧义、不产生 0 权重种群。

## 5. 装备（rods / lines / baits）

| 类别 | 稳定 ID | 中文名 | nameKey | 特殊 |
|---|---|---|---|---|
| rod | rod.bamboo | 初始竹竿 | name.rod.bamboo | 初始免费 |
| rod | rod.stream | 轻型溪流竿 | name.rod.stream | |
| rod | rod.leisure | 综合休闲竿 | name.rod.leisure | |
| rod | rod.heavy | 重型巨物竿 | name.rod.heavy | |
| rod | rod.surf | 远投竿 | name.rod.surf | 唯一 R5 距离竿 |
| rod | rod.deep | 深水竿 | name.rod.deep | |
| rod | rod.heritage | 传承竹竿 | name.rod.heritage | isSpecial=true；成就奖励 |
| rod | rod.sunk | 沉湖之竿 | name.rod.sunk | isSpecial=true；事件+软保底 |
| line | line.nylon | 基础尼龙线 | name.line.nylon | 初始免费 |
| line | line.stretch | 高延展尼龙线 | name.line.stretch | |
| line | line.braid | 高强度编织线 | name.line.braid | |
| line | line.carbon | 高隐蔽碳素线 | name.line.carbon | |
| bait | bait.free | 免费基础饵 | name.bait.free | FREE（唯一） |
| bait | bait.worm | 蚯蚓 | name.bait.worm | CONSUMABLE |
| bait | bait.corn | 玉米 | name.bait.corn | CONSUMABLE |
| bait | bait.shrimp | 鱼虾饵 | name.bait.shrimp | CONSUMABLE |
| bait | bait.snail | 螺肉饵 | name.bait.snail | CONSUMABLE |
| bait | bait.cloud | 雾化饵 | name.bait.cloud | CONSUMABLE |
| bait | bait.spinner | 亮片拟饵 | name.bait.spinner | REUSABLE（装备池成员） |

辅助标签（自由 Id，写死在配置但仅供分类展示）：rod.type ∈ {type.basic,type.stream,type.multi,type.heavy,type.surf,type.deep,type.special}；rod.quality ∈ {quality.normal,quality.special}；line.material ∈ {material.nylon,material.braid,material.carbon}；line.quality 同 rod.quality 集。全套辅助标签字面 PROPOSED。

## 6. 颜色（colors）

| 稳定 ID | 所属物种 | 名称 | assetKey（拟，占位） | 资源状态 |
|---|---|---|---|---|
| normal | 全部 12 鱼 | 普通 | asset.color.normal | 资产未制作（GAP-11） |
| gold.crucian | sp.jiyu | 金色 | asset.color.crucian.gold | 资产未制作 |
| pale.catfish | sp.huangsang | 浅色 | asset.color.catfish.pale | 资产未制作 |
| albino.snakehead | sp.wulie | 白化 | asset.color.snakehead.albino | 资产未制作 |
| gold.snakehead | sp.wulie | 金黄色 | asset.color.snakehead.gold | 资产未制作 |

约束：每鱼恰一 `normal`（CFG03）；颜色 ID 在鱼种内唯一（CFG01）；FISH_COLOR 条件引用（ach.special.color）指向四个特殊色 ID。colorLuck 字典键 = 本表 5 个 ID。specialColorCap 归一化在运行时处理。

## 7. 环境（weather / environment / world）

| 稳定 ID | 类型 | 说明 |
|---|---|---|
| weather.main | WeatherProfile | 共享档案（GAP-14）；state：sunny/overcast/lightrain（字面 PROPOSED） |
| sunny / overcast / lightrain | weather state | 晴/阴/小雨；被 environment.byWeather 与 WEATHER 条件引用 |
| night.late / dawn / day / dusk / night.early | DayPhase | 5 日相（0–300/300–480/480–1020/1020–1200/1200–1440 游戏分钟） |
| env.groupA | EnvironmentProfile | 麦穗/鲫/鲤/草 活动组 |
| env.groupB | EnvironmentProfile | 黄颡 |
| env.groupC | EnvironmentProfile | 乌鳢/鳜 |
| env.groupD | EnvironmentProfile | 鲢/翘嘴/青/鳡/鳑鲏 |

## 8. 事件 / 保底 / 成就 / 奖励 / 商店 / 容量链

### 8.1 事件与保底

| 稳定 ID | 类型 | 关键引用 |
|---|---|---|
| event.pond.school | ENVIRONMENT | region.pond；modifiers→pos.p1×sp.maisui/sp.jiyu；stackGroup=pond.school |
| event.loot.bag | REPLACEMENT | reward.event.moneybag；luck k80/×2；recoveryMs 4000 |
| event.loot.rod | EXTRA | pity.sunk.rod；reward.event.sunkrod；claimKey=loot.sunkrod.v1（拟） |
| pity.sunk.rod | PityDef | targetEquipmentId=rod.sunk；curve (0,1)(300,1)(800,3)(1600,8)；maxMultiplier 8 |

### 8.2 成就（10）与奖励（13）

| 成就 ID | nameKey（拟） | rewardId |
|---|---|---|
| ach.first.catch | name.ach.first.catch | reward.ach.gold5 |
| ach.catches.100 | name.ach.catches.100 | reward.ach.gold60 |
| ach.catches.1000 | name.ach.catches.1000 | reward.ach.gold300 |
| ach.species.6 | name.ach.species.6 | reward.ach.gold60b |
| ach.species.12 | name.ach.species.12 | reward.ach.gold200 |
| ach.pond.8 | name.ach.pond.8 | reward.ach.gold100 |
| ach.reservoir.11 | name.ach.reservoir.11 | reward.ach.gold150 |
| ach.qing.10kg | name.ach.qing.10kg | reward.ach.gold150b |
| ach.special.color | name.ach.special.color | reward.ach.gold60c |
| ach.bamboo.challenge | name.ach.bamboo.challenge | reward.ach.heritage |

stageGroup ID（拟）：ach.stage.successes（0/1/2）、ach.stage.species（0/1）。奖励明细见 MAPPING §15；reward.event.moneybag（GOLD '20'）、reward.event.sunkrod（EQUIPMENT rod.sunk→reward.dup.sunkrod）、reward.dup.sunkrod（GOLD '50'）。

### 8.3 商店（offers 14）与容量链

offer ID 规则（拟）：`offer.<类别>.<短码>`——offer.rod.stream/leisure/heavy/surf/deep；offer.line.stretch/braid/carbon；offer.bait.worm/corn/shrimp/snail/cloud/spinner（条件与价格见 MAPPING §16）。
容量链：`wh.30→wh.60→wh.120→wh.240`（previousId 链，容量 30/60/120/240）；`slot.1→slot.2→slot.3→slot.4`（容量 1/2/3/4）；鱼缸 `tank.small→tank.medium→tank.large→tank.xl`（upgradeFromIds 链）。

## 9. 资源依赖与资产缺口

| 资源类别 | 配置引用点 | 当前状态 | 责任方 |
|---|---|---|---|
| 颜色图像（5 个 assetKey） | ColorDef.assetKey | 未制作；占位 Id 已登记 | Gemini（UI/美术，负责人另行授权） |
| 物种展示名/描述文本 | nameKey（species/rod/line/bait/region/position/achievement）| 文本未定稿；键已登记 | 主控文案→Gemini 表现层 |
| 装备/鱼种图标 | 无配置字段承载（EquipmentView/SpeciesView 由表现层取 nameKey 后映射） | 未制作 | Gemini |
| 习性提示文案 | habitHintKeys（拟） | 键草案已登记，文本未定稿 | 主控/Gemini |
| 天气/日相表现 | weather state/dayPhase id | 未制作 | Gemini |
| 特殊竿/鱼缸/UI 素材 | 无配置字段 | 未制作；P2 阻断（GAP-11） | Gemini |

明确：本任务未制作/修改任何 UI、美术、图像、交互或表现层内容；配置侧只登记 ID 与依赖。测试 fixture 不得冒充正式资产（v0.24 §C1.3）。

## 10. 引用关系总图（校验口径）

- initial → regions/positions/rods/lines/baits/warehouse/slots（CFG01 REF；CFG02 初始条件/几何/可捕获；CFG07_CHAIN_INITIAL）。
- populations → positions/species/environment；colorMultipliers 键 ⊆ species.colors（CFG01）。
- regions → weather（weatherProfileId）、events（eventIds 仅同 region 的 ENVIRONMENT）（CFG01_EVENT_SCOPE）。
- events.REPLACEMENT/EXTRA → rewards、pity（CFG01）；EXTRA 条件含 rod.sunk（EQUIPMENT_OWNED）；pity → rods（特殊竿）。
- achievements → rewards；异色惊喜 → 4 特殊颜色 ID；竹竿挑战 → rod.bamboo/sp.liyu。
- rewards → rods（EQUIPMENT rod.heritage/rod.sunk）、自身（duplicateRewardId=reward.dup.sunkrod，单向无环）。
- offers → rods/lines/baits（kind+id 全局唯一启用）；warehouse/slots 链 references 自身（previousId）；tanks 链 upgradeFromIds。
- conditions → regions/positions/discoveries/achievements/baits/rods/dayPhases/weather states/species/pity（按谓词，REF_MISSING/白名单见 MAPPING §0.2 与冻结 21 §4.2）。
- 版本：manifest.version == config.version；两 contentHash == 计算值；22 集合摘要按 UTF-16 升序。

## 11. 与开发夹具的对照（隔离证据）

| 项 | 开发夹具（testing/，仅开发） | 本提案（正式专项） |
|---|---|---|
| configVersion | cfg.fe002.dev.1 | ifp1.config.0.1.0 |
| contentPackId | pack.fe002.dev.isolated | pack.ifp1.core |
| engineVersion | engine.v0.3 | engine.v0.3（同公式版本；待主控确认口径） |
| initial.gold | '300' | '0' |
| inventory.baitStockLimit | '50' | '1000' |
| ads | 启用态（speedMultiplier 2、日限 6、goldRate 0.5） | 休眠态（1/0/0/0…） |
| 日相 | 2 段（phase.day/phase.night） | 5 段（night.late/dawn/day/dusk/night.early） |
| 装配 | Fe003Dev.scene / testing 入口 | 正式运行时缺正式包即 PRODUCTION_UNBOUND，失败关闭 |

正式包不得照抄夹具任何数值或身份；夹具仅作结构与校验路径参照（GAP-17）。
