# IF-CONTENT-P1-CONFIG · CP0 · 22 集合逐字段映射（MAPPING）

- 任务：IF-CONTENT-P1-CONFIG · CP0 配置实施前置核验（仅静态只读盘点）。
- 执行者：DeepSeek 4.1 Flash 1017（宿主 Qoder Desktop，额度 UNKNOWN）；主控 GPT-6.2；独审 UNASSIGNED。
- 固定技术基线：`7a634657e3d404ecef0137f70910b3de1aa7eea5`（代码树与当前 dev/if-content-p1 逐字节一致，仅多 TASK/EVENTS 两文档）。
- 固定设计输入：`7e081c66757fc69a4359785bce5cf7a5f3f8c63e`（PRODUCT_DESIGN.md v0.24 全文 + 设计 TASK/EVENTS）。
- 语义依据：`packages/game-config/src/schema.ts`、`semantics.ts`（CFG01–CFG10）、`manifest.ts`、`config-api.ts`、`version-resolver.ts`、`packages/contracts/src/index.ts`（v0.3 冻结契约）及 docs/interfaces 16–19、21。
- 覆盖范围：22 个集合的全部实际 Schema 字段及必要嵌套字段（含 discriminated union 分支）；每项记录实际 Schema 路径、类型/单位、枚举或值域、实际语义校验约束、设计来源、拟配置值或确定性生成规则、引用关系、确认状态与裁决需求。
- 重要声明：本文件是静态字段盘点，不是正式配置、不是数值冻结、不是校验/模拟/验收结果。全部数值为"获批待验证初值"或"待裁决提案"；未运行任何构建、校验、业务测试或模拟（NOT_RUN）。

## 0. 阅读约定

### 0.1 状态定义（本任务统一）

| 状态 | 含义 |
|---|---|
| CONFIRMED | 拟值/生成规则直接取自负责人已确认的设计输入（v0.24 各确认节或 C2.1 获批技术初值）；可直接用于 CP1 实验包生成，但仍非数值冻结，需 CP2 校验与后续模拟。 |
| PROPOSED | CP0（执行者）拟定的命名、结构、派生占位或设计已给方向但字面未定的项；需主控裁决后方可进入 CP1 正式实验包。不构成产品规则变更。 |
| MISSING | 设计中无对应值且无确定的生成规则。当前 22 集合没有整体性 MISSING；个别内容字段缺失见 GAP_REGISTER。 |
| CONFLICT | 设计输入与冻结 schema/semantics/契约矛盾，或设计内部数值矛盾。本轮未发现硬性 CONFLICT；需运行期/模拟核实项在 GAP_REGISTER 登记。 |
| BLOCKED | 依赖外部证据或需修改冻结实现，当前无法确定。 |

### 0.2 通用 Schema 约束（对所有集合生效，不逐字段重复）

- 所有对象 `additionalProperties=false`；`Dict<T>` 集合的键必须匹配 `^[A-Za-z0-9_.-]+$` 且禁止 `__proto__`/`constructor`/`prototype`（KEY_SOURCE）；每个条目 `id` 必须等于字典键（CFG01_ID_KEY_MISMATCH）。
- `Id`/`Nat`/`Signed` 均为 JSON 字符串；`Nat` 禁止前导零（`^(0|[1-9][0-9]*)$`）；`Grаm`/`Ms`/整数为安全整数；`Ratio` ∈ [0,1]；金额毫秒上限 `Number.MAX_SAFE_INTEGER`。
- 版本三元组 `schemaVersion/configVersion/engineVersion`：manifest 与 config 逐字段相等（MANIFEST_VERSION_MISMATCH）；`schemaVersion=1` 为唯一受支持值（SUPPORTED_SCHEMA_VERSIONS=[1]）；同一三元组不同 contentHash 拒绝注册。
- `experiment`：manifest 与 config 必须相等；RELEASE 用途遇 `experiment=true` 报 CFG_RELEASE_EXPERIMENT 拒绝；非 RELEASE 仅 WARNING（CFG_WARN_EXPERIMENT_PACK）。
- `enabledFeatures`：P0 白名单为空（P0_ENABLED_FEATURES=[]），任何特性 ID 报 FEATURE_UNSUPPORTED。
- `legacyRulesetVersion`：新包不填（C2.1）；正式映射表为空，填写未映射 ID 报 LEGACY_RULESET_UNMAPPED。
- 校验流水线唯一：strict JSON → JSON Schema 结构 → manifest/摘要/contentHash → CFG01–10 语义 → usage；有 ERROR 不发布快照。

### 0.3 22 集合与拟计数（供 CP1 manifest 摘要核对；count 规则见 manifest.ts collectionSlice）

| # | 集合 | 切片来源 | 拟 count | 说明 |
|---|---|---|---|---|
| 1 | rules | attributes, admission, timing, probability, capture, growth, economy, offline, ads, persistence, inventory | 1 | 规则切片固定 11 子对象 |
| 2 | rods | config.rods | 8 | 6 普通 + 2 特殊 |
| 3 | lines | config.lines | 4 | |
| 4 | baits | config.baits | 7 | 1 FREE + 5 CONSUMABLE + 1 REUSABLE |
| 5 | regions | config.regions | 2 | 池塘、水库 |
| 6 | positions | config.positions | 9 | 池塘 4 + 水库 5 |
| 7 | populations | config.populations | 65 | 非零权重位置×鱼种组合（A2.7 表逐格计数） |
| 8 | species | config.species | 12 | |
| 9 | weather | config.weather | 1 | 单一共享天气档案（PROPOSED，可拆 2） |
| 10 | environment | config.environment | 4 | 按鱼种活动分组 A–D |
| 11 | events | config.events | 3 | 1 ENVIRONMENT + 1 REPLACEMENT + 1 EXTRA |
| 12 | pity | config.pity | 1 | 沉湖之竿软保底 |
| 13 | discoveries | config.discoveries | 0 | 首批不启用（C2.1） |
| 14 | achievements | config.achievements | 10 | |
| 15 | rewards | config.rewards | 13 | 10 成就奖励 + 2 事件奖励 + 1 重复转换 |
| 16 | offers | config.offers | 14 | 5 竿 + 3 线 + 5 消耗饵 + 1 拟饵（启用；不含免费饵/特殊竿/鱼护/缸位） |
| 17 | warehouse | config.warehouse | 4 | 30/60/120/240 |
| 18 | slots | config.slots | 4 | 缸位 1–4 |
| 19 | tanks | config.tanks | 4 | 淡水 小型/中型/大型/超大型 |
| 20 | cosmetics | config.cosmetics | 0 | 首批空集合 |
| 21 | world | config.world | 1 | speed 恒 12、5 日相 |
| 22 | initial | config.initial | 1 | |

manifest.collections 必须按集合键 UTF-16 升序排列（COLLECTION_ORDER）：achievements, baits, cosmetics, discoveries, environment, events, initial, lines, offers, pity, populations, positions, regions, rewards, rods, rules, slots, species, tanks, warehouse, weather, world；本轮一次生成 22 项摘要 + contentHash（排除两个 contentHash 字段后规范 JSON SHA-256）。

---

## 1. rules（集合 #1 = attributes + admission + timing + probability + capture + growth + economy + offline + ads + persistence + inventory）

### 1.1 attributes（AttributeRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值/生成规则 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| attributes.initial.{strength,skill,agility,perception,luck} | Nat ×5 | ≥0 | M01 逐项 BigInt 加法 | v0.24 §B1（五项初始各 10，负责人确认）；02/05 沿革 | '10' ×5 | CONFIRMED | 否 |
| attributes.pointsPerLevel | Nat | ≥0 | grantXp 每级发放 | v0.24 §B1（每级 5 自由点） | '5' | CONFIRMED | 否 |
| attributes.castAgility | {k:>0, maxEffect:[0,1]} | — | 时间缩减 1-maxEffect·F | v0.24 §B2.3（(50,.5)） | {k:50, maxEffect:0.5} | CONFIRMED | 否 |
| attributes.reelAgility | 同上 | — | 同上 | v0.24 §B2.3（(50,.5)） | {k:50, maxEffect:0.5} | CONFIRMED | 否 |
| attributes.prepareAgility | 同上 | — | 同上 | v0.24 §B2.3（(50,.5)） | {k:50, maxEffect:0.5} | CONFIRMED | 否 |
| attributes.bitePerception | 同上 | — | 等待速率感知因子 | v0.24 §B2.3（(50,.55)） | {k:50, maxEffect:0.55} | CONFIRMED | 否 |
| attributes.fightStrength | 同上 | — | 额外对抗时间缩减 | v0.24 §B2.3（(30,.55)） | {k:30, maxEffect:0.55} | CONFIRMED | 否 |

### 1.2 admission

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| admission.lineReserve | Ratio | [0,1) | CFG02_LINE_RESERVE：≥0 且 <1 | v0.24 §A1 示例/§B2.3（预留 10%，负责人确认口径） | 0.1 | CONFIRMED | 否 |

### 1.3 timing（TimingRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值/生成规则 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| timing.cast.{minRealMs,maxActiveMs,minWorkMs,maxWorkMs} | Ms 整数 → 全部整数毫秒 | 各 ≥0 | CFG04_DURATION_ORDER（minReal≤maxActive、minWork≤maxWork）；CFG04_ZERO_DURATION（cast minReal>0、maxActive>0）；CFG04_STAGE_WORK：全竿全位置最大抛竿工作 5650ms ≤ maxActiveMs | v0.24 §B2.3（1000/15000/1000/10000） | 1000/15000/1000/10000 | CONFIRMED | 否 |
| timing.wait.{...} | 同上 | wait 工作边界必须为 0 | CFG04_WAIT_WORK（minWorkMs=maxWorkMs=0）；CFG04_EMPTY_TIMEOUT（emptyTimeoutMs≤wait.maxActiveMs）；waitRate 认证 | v0.24 §B2.3（3000/240000/0/0） | 3000/240000/0/0 | CONFIRMED | 否 |
| timing.fight.{...} | 同上 | fight minReal 可 0 | CFG04_DURATION_ORDER；CFG04_STAGE_WORK：最坏 basic≈29.4s+曲线 max150s ≈179.4s ≤ maxActiveMs（R5 远投+编织/碳素各线） | v0.24 §B2.3（2000/300000/2000/240000） | 2000/300000/2000/240000 | CONFIRMED | 否 |
| timing.prepare.{...} | 同上 | prepare minReal>0 | CFG04_DURATION_ORDER/ZERO_DURATION；STAGE_WORK：max prepareMs=3000 ≤ maxActiveMs | v0.24 §B2.3（1000/10000/1000/6000） | 1000/10000/1000/6000 | CONFIRMED | 否 |
| timing.prepareMs.{SUCCESS,FAILURE,EMPTY,REPLACEMENT,CANCELLED,STRENGTH,HOOK,LINE_PHYSICAL,ROD_PHYSICAL,LINE_OPERATION,ROD_OPERATION} | Ms ×11（record，全键必填） | >0 | CFG04_ZERO_DURATION（逐键>0） | v0.24 §B2.3（各 outcome/failure 初值 3000ms） | 3000 ×11 | CONFIRMED | 否 |
| timing.reelOperationMs | Ms | >0 | CFG04_ZERO_DURATION | v0.24 §B2.3 | 1500 | CONFIRMED | 否 |
| timing.reelBaseMps | number | >0 | CFG04_PHYSICAL | v0.24 §B2.3 | 1.5 | CONFIRMED | 否 |
| timing.signalRodWeight | Ratio | [0,1] | waitRate 认证（比例） | v0.24 §B2.3 | 0.6 | CONFIRMED | 否 |
| timing.signalMaxReduction | Ratio | [0,1] | waitRate 认证 | v0.24 §B2.3 | 0.2 | CONFIRMED | 否 |
| timing.triangle.{a,mode,b} | number ×3 | 0<a≤mode≤b，均值=1（±1e-9） | CFG04_TRIANGLE / CFG04_TRIANGLE_MEAN | v0.24 §B2.3（.45/.90/1.65） | a=0.45,mode=0.90,b=1.65 | CONFIRMED | 否 |
| timing.activity.{min,max} | Bounds | min≥0,max>0 | CFG04_DURATION_ORDER（code 复用） | v0.24 §B2.3（[.5,1.5]） | {min:0.5,max:1.5} | CONFIRMED | 否 |
| timing.emptyTimeoutMs | Ms | >0 且 ≤ wait.maxActiveMs | CFG04_EMPTY_TIMEOUT | v0.24 §B2.3（30000） | 30000 | CONFIRMED | 否 |
| timing.maxRateMicro | Nat 字符串 | ≥'1000000' | CFG04_RATE；waitRate 认证（rate 量化安全整数） | v0.24 §B2.3（'2000000'） | '2000000' | CONFIRMED | 否 |

### 1.4 probability（ProbabilityRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值/生成规则 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| probability.stealthMaxLoss | Ratio | <1 | CFG03_STEALTH_MAX_LOSS | v0.24 §B2.3（.5） | 0.5 | CONFIRMED | 否 |
| probability.speciesLuck.{COMMON,UNCOMMON,RARE,EPIC,LEGENDARY} | LuckCurve {k>0,maxMultiplier>0} ×5（record 全键） | — | Schema 必填全键 | v0.24 §B2.3（K=80；倍率 1/1.3/2/3/4） | 各 {k:80, maxMultiplier:1|1.3|2|3|4} | CONFIRMED | 否 |
| probability.gradeLuck.{TINY,SMALL,NORMAL,LARGE,GIANT,RECORD} | LuckCurve ×6 | — | Schema 全键 | v0.24 §B2.3（K=80；倍率 1/1/1/1.4/2.5/4） | 各 {k:80, maxMultiplier:…} | CONFIRMED | 否 |
| probability.colorLuck | dict<LuckCurve> | 键为颜色 ID | 无静态 REF 检查（GAP 备注） | v0.24 §B2.3/§B3.1（普通色恒 1；四特殊色 k80/倍率 3） | {normal:{k:80,1}} + 四特殊色 {k:80,3} | CONFIRMED | 否 |
| probability.activityBounds.{min,max} | Bounds | min≥0,max>0 | CFG03_BOUNDS + waitRate | v0.24 §B2.3（[.5,1.5]） | {0.5,1.5} | CONFIRMED | 否 |
| probability.speciesBounds.{min,max} | Bounds | 同上 | CFG03_BOUNDS | v0.24 §B2.3（[.25,4]） | {0.25,4} | CONFIRMED | 否 |
| probability.gradeBounds.{min,max} | Bounds | 同上 | CFG03_BOUNDS | v0.24 §B2.3 | {0.25,4} | CONFIRMED | 否 |
| probability.colorBounds.{min,max} | Bounds | 同上 | CFG03_BOUNDS | v0.24 §B2.3 | {0.25,4} | CONFIRMED | 否 |
| probability.specialColorCap | Ratio | [0,1] | 特殊色总概率上限（运行时） | v0.24 §B2.3/§B3.1（.05） | 0.05 | CONFIRMED | 否 |
| probability.replacementCap | Ratio | [0,1] | 替代事件总概率缩放上限（运行时） | v0.24 §B3.3（.03） | 0.03 | CONFIRMED | 否 |
| probability.extraCap | Ratio | [0,1] | 额外/发现事件缩放上限（运行时） | v0.24 §B3.3（.05） | 0.05 | CONFIRMED | 否 |

### 1.5 capture（CaptureRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| capture.forceReferenceN | number | >0 | CFG04_PHYSICAL；sustain 认证输入 | v0.24 §B2.3（30） | 30 | CONFIRMED | 否 |
| capture.strengthK | number | >0 | CFG04_PHYSICAL | v0.24 §B2.3（20） | 20 | CONFIRMED | 否 |
| capture.strengthMaxRisk | Ratio | [0,1] | Schema | v0.24 §B2.3（.18） | 0.18 | CONFIRMED | 否 |
| capture.strengthGamma | number | >0 | CFG04_PHYSICAL | v0.24 §B2.3（1） | 1 | CONFIRMED | 否 |
| capture.hookSkill | Curve | k>0,maxEffect∈[0,1] | Schema | v0.24 §B2.3（(35,.65)） | {35,0.65} | CONFIRMED | 否 |
| capture.errorSkill | Curve | 同上 | Schema | v0.24 §B2.3（(35,.7)） | {35,0.7} | CONFIRMED | 否 |
| capture.hookControlExponent | number | 任意有限 | 运行时指数 | v0.24 §B2.3（.5） | 0.5 | CONFIRMED | 否 |
| capture.sustainProgress | Ratio | ≤ burstProgress | CFG04_NODE_ORDER | v0.24 §B2.3（.45） | 0.45 | CONFIRMED | 否 |
| capture.burstProgress | Ratio | [0,1] | 同上 | v0.24 §B2.3（.75） | 0.75 | CONFIRMED | 否 |
| capture.strengthNodeRange | [Ratio,Ratio] | 有序 | CFG04_NODE_ORDER | v0.24 §B2.3（[.2,.6]） | [0.2,0.6] | CONFIRMED | 否 |
| capture.hookNodeRange | [Ratio,Ratio] | 有序 | CFG04_NODE_ORDER | v0.24 §B2.3（[.3,.7]） | [0.3,0.7] | CONFIRMED | 否 |

### 1.6 growth（GrowthRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| growth.nextLevelA | number | >0 | CFG04_PHYSICAL | v0.24 §B1（ceil(48·L^1.35)） | 48 | CONFIRMED | 否 |
| growth.nextLevelB | number | >0 | CFG04_PHYSICAL | v0.24 §B1（1.35） | 1.35 | CONFIRMED | 否 |
| growth.failRatio | Ratio | [0,1] | 失败 XP 比例 | v0.24 §B3.1（.05） | 0.05 | CONFIRMED | 否 |
| growth.failXpCap | Nat | ≥0 | 失败 XP 上限 | v0.24 §B3.1（3） | '3' | CONFIRMED | 否 |
| growth.capabilityExponent | number | ≥0 | CFG04_PHYSICAL | v0.24 §B3.1（1） | 1 | CONFIRMED | 否 |
| growth.recordRelativeThreshold | Ratio | [0,1] | 纪录刷新相对阈值 | v0.24 §B3.1（.10） | 0.10 | CONFIRMED | 否 |
| growth.recordAbsoluteThresholdG | Gram | ≥1 | 纪录刷新绝对阈值 | v0.24 §B3.1（1） | 1 | CONFIRMED | 否 |
| growth.recordRewardXp | Nat | ≥0 | 纪录奖励 XP | v0.24 §B3.1（5） | '5' | CONFIRMED | 否 |
| growth.maxLevelUpsPerTransaction | integer | ≥1 | 异常保护；引擎超限 NUMERIC_LIMIT | v0.24 §B3.1（100 暂定异常保护） | 100 | CONFIRMED | 否（CP1 需按合法最大单事务复核） |

### 1.7 economy（EconomyRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| economy.minSaleGold | Nat | ≥'1' | CFG09_MIN_SALE | v0.24 §B1（最低 1 金币） | '1' | CONFIRMED | 否 |
| economy.resetInitialGold | Nat | >0 | CFG09_RESET | v0.24 §B1（1000） | '1000' | CONFIRMED | 否 |
| economy.resetMultiplier | integer | 安全整数 ≥2 | CFG09_RESET_MULTIPLIER | v0.24 §B1（2） | 2 | CONFIRMED | 否 |
| economy.resetCapGold | Nat | ≥ initial | CFG09_RESET | v0.24 §B1（封顶 6000 暂定） | '6000' | CONFIRMED | 否 |
| economy.freeResetCount | integer | ≥0 | 免费重置次数（引擎命令） | v0.24 §B1（新手 1 次） | 1 | CONFIRMED | 否 |
| economy.freeResetMaxLevel | Nat | ≥0 | 免费重置等级上限（含） | v0.24 §B1（至 10 级含） | '10' | CONFIRMED | 否 |

### 1.8 offline（OfflineRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值/生成规则 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| offline.tiers | 数组 {minLevel:Nat, allowanceMs:Ms} | 首档 level='1' 且 allowance=28800000；等级递增；时长非减；末档=86400000 | CFG08_OFFLINE_START/ORDER/MAX | v0.24 §B1（1/10/25/50/80 级 → 8/12/16/20/24h） | [{1,28800000},{10,43200000},{25,57600000},{50,72000000},{80,86400000}] | CONFIRMED | 否 |
| offline.maxMs | Ms | 恒 86400000 | CFG08_OFFLINE_MAX | 冻结 16/18（24h 封顶） | 86400000 | CONFIRMED | 否 |

### 1.9 ads（AdsRules，休眠配置；P3 前不启用）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| ads.speedMultiplier | number | ≥1；micro 量化安全 | CFG08_AD_SPEED | v0.24 §C2.1（休眠=1） | 1 | CONFIRMED | 否 |
| ads.speedDurationMs | Ms | >0 | CFG08_AD_DURATION | §C2.1（1800000） | 1800000 | CONFIRMED | 否 |
| ads.speedDailyLimit | integer | ≥0 | Schema（允许 0） | §C2.1（0） | 0 | CONFIRMED | 否 |
| ads.extensionMs | Ms | >0 且 ≤ 86400000-28800000 | CFG08_AD_EXTENSION/CAP | §C2.1（1800000） | 1800000 | CONFIRMED | 否 |
| ads.extensionDailyLimit | integer | ≥0 | Schema | §C2.1（0） | 0 | CONFIRMED | 否 |
| ads.goldRate | Ratio | [0,1] | Schema | §C2.1（0） | 0 | CONFIRMED | 否 |
| ads.goldCap | Nat | ≥0 | Schema | §C2.1（'0'） | '0' | CONFIRMED | 否 |
| ads.goldClaimWindowMs | Ms | >0 | CFG08_AD_WINDOW | §C2.1（86400000） | 86400000 | CONFIRMED | 否 |
| ads.requestTimeoutMs | Ms | >0 | CFG08_AD_TIMEOUT | §C2.1（60000） | 60000 | CONFIRMED | 否 |
| ads.baitSupply | dict<{count:Nat,quotaGroup:Id,dailyLimit:int≥1}> | 空字典合法 | CFG08_BAIT_SUPPLY_KIND/GROUP_SPLIT（有值时的约束） | §C2.1（{}、不设 adSupplyTier） | {} | CONFIRMED | 否 |
| ads.resetDailyLimit | integer | ≥0 | Schema | §C2.1（0） | 0 | CONFIRMED | 否 |
| ads.quotaTimezoneOffsetMinutes | integer | 恒 480 | CFG08_TIMEZONE（UTC+8） | §C2.1 / 冻结 16 §10.2 | 480 | CONFIRMED | 否 |

### 1.10 persistence（PersistenceRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| persistence.autoSaveIntervalMs | Ms | >0 | CFG09_PERSISTENCE | §C2.1（30000，冻结 19 暂定） | 30000 | CONFIRMED | 否 |
| persistence.checkpointMaxNodes | integer | >0 | CFG09_PERSISTENCE | §C2.1（500，历史 fixture 参考） | 500 | CONFIRMED | 否 |
| persistence.deleteConfirmMs | Ms | ≥0 | Schema；删除挑战期限 | §C2.1（60000） | 60000 | CONFIRMED | 否 |
| persistence.clockToleranceMs | Ms | ≥0 | 时钟容差（冻结 19） | §C2.1（2000） | 2000 | CONFIRMED | 否 |

### 1.11 inventory（InventoryRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| inventory.baitStockLimit | Nat | ≥'1' | CFG09_STOCK | §C2.1（'1000'；40s×8h≈720 次留余量） | '1000' | CONFIRMED | 否 |
| inventory.maxBatch | integer | ≥0；补货 batch∈[1,maxBatch]（引擎） | Schema | §C2.1 / 冻结 18（20） | 20 | CONFIRMED | 否 |
| inventory.maxPageSize | integer | ≥1 | 查询分页上限（冻结 17） | §C2.1（50） | 50 | CONFIRMED | 否 |
| inventory.maxEventSteps | integer | ≥1 | 单次连锁事件预算超限拒绝事务（冻结 16/18） | §C2.1（1000） | 1000 | CONFIRMED | 否 |
| inventory.maxLedgerEntries | integer | ≥1 | 流水裁剪上限（冻结 19 §7） | §C2.1（1000） | 1000 | CONFIRMED | 否 |
| inventory.maxRecentSettlements | integer | ≥0 | 结算记录裁剪上限 | §C2.1（50） | 50 | CONFIRMED | 否 |
| inventory.maxClosedReports | integer | ≥0 | 已关闭报告裁剪上限 | §C2.1（20） | 20 | CONFIRMED | 否 |

---

## 21. world（WorldRules）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值/生成规则 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| world.anchorRealMs | Ms（UTC 现实毫秒） | 安全整数 ≥0 | 世界时 worldGameMs=anchorGameMs+(realMs-anchorRealMs)×12；锚点跨版本不变（冻结 18 §9.1） | §C2.1（"世界锚点由 CP0 精确提案"）；§B3.3（正式 anchor 及迁移需 C 确认） | 拟 0（Unix 纪元，确定性、永久有效、无未来时钟负时间风险） | PROPOSED | 是（主控确认或另定值；一经发布不得变） |
| world.anchorGameMs | Ms（游戏毫秒） | 安全整数 ≥0 | 同上 | 同上 | 拟 0（游戏日 00:00） | PROPOSED | 是（同上） |
| world.speed | const 12 | 恒 12 | Schema const；现实 2h=游戏 24h | 冻结 16/18、§B3.3（负责人确认 12） | 12 | CONFIRMED | 否 |
| world.dayPhases | 数组 {id:Id,startMinute:int,endMinute:int} | 无缝 0→1440；首 0、末 1440；start<end；ID 唯一 | CFG06_DAY_PHASES / DAY_PHASE_RANGE / DAY_PHASE_GAP；ID 重复报 CFG01_DUPLICATE_ID | §B3.3 五段日相表（负责人认可） | [{night.late,0,300},{dawn,300,480},{day,480,1020},{dusk,1020,1200},{night.early,1200,1440}]；ID 字面 PROPOSED | CONFIRMED（结构/数值）；ID PROPOSED | 否（ID 若主控另有命名偏好） |

---

## 22. initial（初始选择）

| 字段 | 类型/单位 | 枚举/值域 | 实际语义校验 | 设计来源 | 拟值 | 状态 | 裁决 |
|---|---|---|---|---|---|---|---|
| initial.regionId | Id | 必须存在且为常规免费初始区域 | CFG01 REF；CFG02_INITIAL_UNREACHABLE/COST/CONDITION（非隐藏、费用 0、条件新玩家成立） | §C2.1（初始池塘）；§A1（池塘默认开放） | region.pond | CONFIRMED（引用）/PROPOSED（ID 字面） | 否 |
| initial.positionId | Id | 属于初始区域、非隐藏、enabled | CFG02_INITIAL_REGION/UNREACHABLE/DISABLED | §C2.1 初始 P1；§A1（池塘近岸浅水 5m/1m） | pos.p1 | 同上 | 否 |
| initial.rodId | Id | 竿存在、为初始免费竿 | CFG01；CFG02_INITIAL_CONDITION；CFG02_ROD_DISTANCE/DEPTH（8≥5、2.5≥1） | §A3.1/§C2.1（初始竹竿免费永久） | rod.bamboo | 同上 | 否 |
| initial.lineId | Id | 线存在、初始免费线 | CFG01；CFG02_LINE_LENGTH（hypot(5,1)=5.099≤15×0.9=13.5） | §A3.1/§C2.1（基础尼龙线） | line.nylon | 同上 | 否 |
| initial.freeBaitId | Id | kind=FREE、referenceGold='0'、attraction>0、全配置唯一 FREE | CFG02_FREE_BAIT_COUNT/KIND/PRICE/ATTRACTION；CFG02_NO_CATCHABLE_FISH | §A3.1/§C2.1（免费基础饵） | bait.free | 同上 | 否 |
| initial.warehouseTierId | Id | 鱼护链唯一根 | CFG07_CHAIN_INITIAL；CFG01 REF | §B1/§C2.1（初始 30 格） | wh.30 | 同上 | 否 |
| initial.slotTierId | Id | 缸位链唯一根 | CFG07_CHAIN_INITIAL；CFG01 REF | §B3.1/§C2.1（1 缸位） | slot.1 | 同上 | 否 |
| initial.gold | Nat | ≥0 | Schema；初始化资金 | §B1/§C2.1（初始 0 金币） | '0' | CONFIRMED | 否 |

---

## 2. rods（RodDef ×8 = 6 普通 + 2 特殊）

通用语义：CFG01_ID_KEY_MISMATCH；ID 跨 rods/lines/REUSABLE 饵不得重复（CFG01_EQUIPMENT_ID_AMBIGUOUS）；非特殊竿 luck 必须 '0'（CFG01_NORMAL_ROD_LUCK）；CFG04_PHYSICAL 各物理字段（maxCastM/maxDepthM/capacityN/control/reelEfficiency/castBaseMs>0，castMsPerM≥0）；useCondition 属 EQUIPMENT_USE 作用域（白名单 A+B，CFG05_CONDITION_SCOPE）；CFG04_STAGE_WORK 抛竿/战斗工作量认证；waitRate 认证（sensitivity∈[0,1]）；sustain 认证（control 端点）。
ID/nameKey/type/quality 为命名提案（PROPOSED），数值全部 CONFIRMED（v0.24 §A3.1/§B2.3/§B3.3）。

| id（拟） | 字段 | 类型/单位 | 值（A3.1+B2.3+B3.3） | 约束 | 状态 |
|---|---|---|---|---|---|
| rod.bamboo 初始竹竿 | nameKey/type/quality/isSpecial | Id/Id/Id/bool | name.rod.bamboo / type.basic / quality.normal / false | nameKey 字面 PROPOSED | 数值 CONFIRMED；命名 PROPOSED |
| | maxCastM/maxDepthM | number m | 8 / 2.5 | >0 | CONFIRMED |
| | capacityN | number N | 18 | >0；物理对抗上限 | CONFIRMED |
| | control/sensitivity/reelEfficiency | number/Ratio/number | 1 / 0.35 / 1 | >0；sensitivity∈[0,1] | CONFIRMED |
| | castBaseMs/castMsPerM | Ms/number | 2500 / 90 | >0 / ≥0 | CONFIRMED |
| | statBonus | Nat ×5（力/技/敏/感/幸） | 0/0/0/0/0 | luck='0'（CFG01） | CONFIRMED |
| | useCondition | Condition | ALL[] | EQUIPMENT_USE 白名单 | CONFIRMED |
| rod.stream 轻型溪流竿 | 同上全字段 | — | 15/3/25；0.95/0.75/1.35；1700/75；0/2/5/3/0 | 同上；luck 0 | 数值 CONFIRMED；命名 PROPOSED |
| rod.leisure 综合休闲竿 | 同上全字段 | — | 28/8/80；1.2/0.55/1.15；2200/85；3/3/2/2/0 | 同上；luck 0 | 同上 |
| rod.heavy 重型巨物竿 | 同上全字段 | — | 30/13/300；1.55/0.35/0.85；3300/100；8/3/0/0/0 | 同上；luck 0 | 同上 |
| rod.surf 远投竿 | 同上全字段 | — | 50/18/150；1.15/0.5/1.15；2500/70；2/2/4/2/0 | 同上；唯一达到 R5 的竿（静态几何复核通过） | 同上 |
| rod.deep 深水竿 | 同上全字段 | — | 30/20/200；1.4/0.8/1.05；2800/90；4/4/0/4/0 | 同上；luck 0 | 同上 |
| rod.heritage 传承竹竿（特殊） | isSpecial 等全字段 | — | true；15/3/24；1.08/0.50/1.10；2600/90；0/2/0/0/5；useCondition ALL[] | 无普通商店/广告入口（CFG01_SPECIAL_ROD_OFFER）；由成就奖励发放；luck 可非 0 | 数值 CONFIRMED；命名 PROPOSED |
| rod.sunk 沉湖之竿（特殊） | 同上全字段 | — | true；28/12/100；1.20/0.55/0.95；3000/90；3/2/0/0/8；useCondition ALL[] | 软保底目标（CFG10_PITY_TARGET 要求特殊竿）；事件奖励发放 | 数值 CONFIRMED；命名 PROPOSED |

引用：initial.rodId→rod.bamboo；成就（竹竿挑战）奖励 equipmentId→rod.heritage；事件（沉湖旧竿）奖励 equipmentId→rod.sunk；pity.targetEquipmentId→rod.sunk；条件 CURRENT_ROD/EQUIPMENT_OWNED 引用。资源：竿无 assetKey/图标字段；美术资源由 Gemini 后续另行授权（资源缺口登记）。

## 3. lines（LineDef ×4）

通用语义：CFG04_PHYSICAL（lengthM/capacityN>0）；stealth/burstBuffer/signal∈[0,1]；useCondition EQUIPMENT_USE 白名单；waitRate 认证（signal 比例）；CFG02_LINE_LENGTH 使用初始组合核验；装备池唯一性。

| id（拟） | 字段 | 类型/单位 | 值（A3.1） | 约束 | 状态 |
|---|---|---|---|---|---|
| line.nylon 基础尼龙线 | nameKey/material/quality | Id | name.line.nylon / material.nylon / quality.normal | 字面 PROPOSED | 数值 CONFIRMED；命名 PROPOSED |
| | lengthM / capacityN | number m / N | 15 / 18 | >0；有效长度 13.5m（reserve 0.1） | CONFIRMED |
| | stealth/burstBuffer/signal | Ratio ×3 | 0.55 / 0.35 / 0.45 | [0,1] 且 waitRate 认证 | CONFIRMED |
| | useCondition | Condition | ALL[] | 白名单 | CONFIRMED |
| line.stretch 高延展尼龙线 | 全字段 | — | 40/90；0.60/0.65/0.40 | 有效 36m，覆盖中距 | CONFIRMED（命名 PROPOSED） |
| line.braid 高强度编织线 | 全字段 | — | 70/330；0.35/0.10/0.85 | 有效 63m，远投深水 | CONFIRMED（命名 PROPOSED） |
| line.carbon 高隐蔽碳素线 | 全字段 | — | 70/160；0.90/0.20/0.65 | 同上 | CONFIRMED（命名 PROPOSED） |

引用：initial.lineId→line.nylon；offers；几何准入：P3/P4 需 ≥40m 线（15m 不可达）；R5 需 70m 线 + 远投竿。资源：无 assetKey 字段（同竿）。

## 4. baits（BaitDef ×7）

通用语义：CFG02_FREE_BAIT_COUNT（全局恰 1 FREE）；FREE 参考价 0、attraction>0；CFG07（CONSUMABLE referenceGold>0 且与启用 offer 价相等；FREE 不得售卖）；CFG03_NEGATIVE_WEIGHT（各偏好非负）；CFG04_PHYSICAL（attraction>0）；CFG08（adSupplyTier 约束；本批不声明该字段）；useCondition EQUIPMENT_USE 白名单；REUSABLE 饵计入装备池唯一性；REUSABLE 不进 CFG07 价格相等约束。

| id（拟） | kind | attraction | referenceGold | useCondition | 状态 |
|---|---|---|---|---|---|
| bait.free 免费基础饵 | FREE | 1 | '0' | ALL[] | 数值 CONFIRMED；命名 PROPOSED |
| bait.worm 蚯蚓 | CONSUMABLE | 1.15 | '2'（购买 1 级） | ALL[] | 同上 |
| bait.corn 玉米 | CONSUMABLE | 1.15 | '4'（购买 1 级） | ALL[] | 同上 |
| bait.shrimp 鱼虾饵 | CONSUMABLE | 1.1 | '8'（购买 2 级） | ALL[] | 同上 |
| bait.snail 螺肉饵 | CONSUMABLE | 1.05 | '6'（购买 2 级） | ALL[] | 同上 |
| bait.cloud 雾化饵 | CONSUMABLE | 1.2 | '5'（购买 2 级） | ALL[] | 同上 |
| bait.spinner 亮片拟饵 | REUSABLE | 1.05 | '0'（拟饵非消耗计价；商店价 900 由 offer.priceGold 表达） | ALL[] | 同上 |

### 4.1 speciesPreference.bySpecies（12 鱼逐种覆盖；default=0；byDiet/byRegionSpecies 初值空；v0.24 §B2.3 矩阵，CONFIRMED）

顺序按物种：麦穗/鲫/鲤/草/黄颡/鳑鲏/乌鳢/鲢/翘嘴/青/鳜/鳡

| 饵 | 麦穗 | 鲫 | 鲤 | 草 | 黄颡 | 鳑鲏 | 乌鳢 | 鲢 | 翘嘴 | 青 | 鳜 | 鳡 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| free | 1 | 1 | 0.7 | 0.3 | 0.25 | 0.1 | 0 | 0 | 0 | 0.1 | 0 | 0 |
| worm | 0.65 | 1.5 | 0.8 | 0.05 | 2.2 | 2 | 0.1 | 0 | 0.15 | 0.2 | 0.05 | 0 |
| corn | 0.1 | 0.3 | 1.8 | 2.2 | 0 | 0.05 | 0 | 0 | 0 | 0.3 | 0 | 0 |
| shrimp | 0 | 0.1 | 0.15 | 0 | 0.8 | 0 | 2.4 | 0 | 1.8 | 0.1 | 2.5 | 2.2 |
| snail | 0.05 | 0.1 | 0.6 | 0 | 0.7 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| cloud | 0.5 | 0.3 | 0.3 | 0.2 | 0 | 0.1 | 0 | 3 | 0 | 0 | 0 | 0 |
| spinner | 0 | 0 | 0 | 0 | 0.05 | 0 | 1.8 | 0 | 2.4 | 0 | 1 | 2.5 |

0 为结构禁止（不是低概率）；不得由幸运/环境/事件复活。基础饵在 P1 对麦穗/鲫正权 → CFG02_NO_CATCHABLE_FISH 满足（另见 §6）。

### 4.2 weightPreference

| 字段 | 类型 | 拟值 | 约束 | 状态 |
|---|---|---|---|---|
| weightPreference.defaultByGrade | record<6 grade,number> | 全 1 | 全键必填；非负 | CONFIRMED（§B2.3） |
| weightPreference.bySpeciesGrade | dict<partialRecord> | {} | 非负 | CONFIRMED |

资源：饵名称/图标依赖 nameKey 文本与 UI 素材（后续 Gemini 独占）；本集合无 assetKey 字段。

## 5. regions（RegionDef ×2）

通用语义：CFG01（ID=键；weatherProfileId/eventIds 引用存在；eventIds 只能挂同 region 的 ENVIRONMENT 事件且事件必须被挂载——CFG01_EVENT_SCOPE）；CFG02_INITIAL_*（初始地区非隐藏、免费、条件新玩家成立）；unlockCondition REGION_UNLOCK 白名单 A+B；CFG05_UNLOCK_CYCLE（地区解锁图无环）；hidden 地区只能由发现奖励解锁（本批无隐藏地区）。

| id（拟） | 字段 | 类型/单位 | 拟值 | 语义 | 状态 |
|---|---|---|---|---|---|
| region.pond 乡间池塘 | nameKey | Id | name.region.pond | 字面 PROPOSED | 命名 PROPOSED；数值/规则 CONFIRMED |
| | waterType | 枚举 FRESH/SALT/SPECIAL | FRESH | 全部鱼种 FRESH；CFG02_WATER_MISMATCH | CONFIRMED |
| | hidden | bool | false | 初始地区不得隐藏 | CONFIRMED |
| | unlockCondition | Condition | ALL[{LEVEL,min:'1'}] | 新玩家成立（evalInitialCondition） | CONFIRMED（形式可简化为 ALL[]，建议 LEVEL 1 显式） |
| | unlockCostGold | Nat | '0' | CFG02_INITIAL_COST | CONFIRMED |
| | weatherProfileId | Id | weather.main | CFG01 REF | PROPOSED（共享档案；或按区拆分 2 份同值） |
| | eventIds | Id[] | [event.pond.school] | ENVIRONMENT 事件挂载 | 引用 CONFIRMED；ID 字面 PROPOSED |
| region.reservoir 大型水库 | nameKey | Id | name.region.reservoir | — | 命名 PROPOSED |
| | waterType | — | FRESH | — | CONFIRMED |
| | hidden | bool | false | — | CONFIRMED |
| | unlockCondition | Condition | ALL[{LEVEL,min:'8'}] | §B1 负责人确认（8 级 + 一次性 600 金币） | CONFIRMED |
| | unlockCostGold | Nat | '600' | 一次性解锁；切换免费（CMD11） | CONFIRMED |
| | weatherProfileId | Id | weather.main | 独立环境状态按地区推进（冻结 18 §9.1） | PROPOSED（同上） |
| | eventIds | Id[] | [] | 首批无水库环境事件 | CONFIRMED |

## 6. positions（PositionDef ×9）

通用语义：CFG01（regionId 引用；discoveryId 可选且必须存在）；CFG04_PHYSICAL（distanceM/depthM≥0、biteBaseMs>0）；CFG02_EMPTY_POOL（每个 enabled 位置必须有正权活跃种群）；几何准入：distanceM≤rod.maxCastM、depthM≤rod.maxDepthM、hypot(distanceM,depthM)≤line.lengthM×(1−reserve)（M02，初始组合见 §22）。
distanceBand/depthBand 为分类标签 ID（自由 Id，仅供展示/分组），字面 PROPOSED。

| id（拟） | regionId | distanceBand/depthBand（拟） | distanceM | depthM | biteBaseMs | 状态 |
|---|---|---|---|---|---|---|
| pos.p1 池塘近岸浅水 | region.pond | near/shallow | 5 | 1 | 33000 | 数值 CONFIRMED（§A1/§B2.3）；ID PROPOSED |
| pos.p2 池塘近岸中层 | region.pond | near/middle | 5 | 2.5 | 35000 | 同上 |
| pos.p3 池塘中距浅水 | region.pond | mid/shallow | 15 | 1.5 | 30000 | 同上；需 ≥40m 线（15m 基础线不可达） |
| pos.p4 池塘中距中层 | region.pond | mid/middle | 15 | 3 | 38000 | 同上 |
| pos.r1 水库近岸浅水 | region.reservoir | near/shallow | 8 | 2 | 36000 | 同上；初始竹竿几何可达 |
| pos.r2 水库近岸中层 | region.reservoir | near/middle | 8 | 5 | 40000 | 同上 |
| pos.r3 水库中距中层 | region.reservoir | mid/middle | 25 | 6 | 43000 | 同上 |
| pos.r4 水库中距深水 | region.reservoir | mid/deep | 25 | 12 | 50000 | 同上 |
| pos.r5 水库远距深水 | region.reservoir | far/deep | 45 | 18 | 58000 | 同上；仅远投竿(50/18)+70m 线可达 |

hidden=true 不设；discoveryId 不设；enabled=true（C2.1：9 普通位置全部启用）。引用：region、populations.positionId、events modifiers。

## 7. populations（PopulationDef ×65）

通用语义：CFG01（positionId/speciesId/environmentProfileId 引用；colorMultipliers 键必须是该鱼种已定义颜色——REF_MISSING）；CFG02_WATER_MISMATCH（鱼种与地区水体一致）；CFG02_EMPTY_POOL（正权+活跃）；CFG03_NEGATIVE_WEIGHT（baseWeight/activityMultiplier/gradeMultipliers/colorMultipliers ≥0；'normal' 颜色乘数必须有限正数）；0=显式禁止档（不复活）；CFG04_STAGE_WORK（fight 工作量按位置种群可达鱼种认证）；CFG02 静态可满足性（eligibility 不得恒假）。
ID 生成规则（PROPOSED）：`pop.<位置短码>.<物种短码>`——位置短码 p1–p4/r1–r5 与 pos.<短码> 一一对应；物种短码见 ID 登记册。仅对 baseWeight>0 的组合创建（65 条，等于 A2.7 非零格数）。
eligibility = ALL[]（C2.1：种群 ALL 空，CONFIRMED）。activityMultiplier = 1（§B2.3 初值，CONFIRMED）。colorMultipliers：normal=1 + 该鱼种已定义特殊色=1（§B3.1 初始均中性 1，CONFIRMED）。environmentProfileId：按鱼种活动分组（A/B/C/D，见 §10，PROPOSED 引用字面）。

### 7.1 baseWeight（v0.24 §A2.7 九位置基础权重，负责人确认，CONFIRMED；单位=无量纲权重）

| 物种\位置 | p1 | p2 | p3 | p4 | r1 | r2 | r3 | r4 | r5 |
|---|---|---|---|---|---|---|---|---|---|
| 麦穗 | 60 | 15 | 35 | 5 | 45 | 10 | 5 | — | — |
| 鲫 | 70 | 70 | 45 | 30 | 65 | 45 | 20 | 10 | — |
| 鲤 | 15 | 45 | 25 | 60 | 20 | 45 | 55 | 45 | 45 |
| 草 | 10 | 10 | 35 | 35 | 15 | 10 | 35 | 10 | — |
| 黄颡 | 5 | 18 | — | 20 | 5 | 18 | — | 20 | 10 |
| 鳑鲏 | 3 | 1 | 2 | — | — | — | — | — | — |
| 乌鳢 | 1 | 0.5 | 0.5 | — | 0.5 | 0.2 | — | — | — |
| 鲢 | — | — | — | — | 35 | 10 | 45 | — | — |
| 翘嘴 | — | — | — | — | 10 | 8 | 30 | — | — |
| 青 | — | 2 | — | 5 | — | 3 | 5 | 30 | 40 |
| 鳜 | — | — | — | — | 2 | 5 | 1 | 8 | 5 |
| 鳡 | — | — | — | — | — | — | 1 | — | — |

"—"表示不创建种群（权重 0 不落地，C2.1 "不创建权重 0 种群"）。

### 7.2 gradeMultipliers（§A2.7 地图模板；显式 0 即禁档；负责人确认，CONFIRMED）

模板（微/小/普通/大/巨/纪录 = TINY/SMALL/NORMAL/LARGE/GIANT/RECORD）：
- P3=[1.5,1.2,0.7,0,0,0]；P4=[1.5,1.2,0.7,0.4,0,0]；P5=[1.5,1.2,0.7,0.4,0.15,0]；P6=[1.5,1.2,0.7,0.4,0.15,0.05]；R6=[0.8,1,1.1,0.8,0.35,0.1]。

| 物种 | 池塘模板 | 水库模板 | 特例 |
|---|---|---|---|
| 麦穗 | P6 | R6 | — |
| 鲫 | P5 | R6 | — |
| 鲤 | P4 | R6 | — |
| 草 | P4 | R6 | — |
| 黄颡 | P5 | R6 | — |
| 鳑鲏 | P6 | — | 仅池塘 |
| 乌鳢 | P5 | R6 | — |
| 鲢 | — | R6 | — |
| 翘嘴 | — | R6 | — |
| 青 | P4 | R6 | r5 青鱼 RECORD=0（§B2.3 负责人确认：该位置最高 30000g，R4 仍保留纪录档） |
| 鳜 | — | R6 | — |
| 鳡 | — | R6 | — |

体现：池塘生态上限=完整档边界（如鲫 P5 最高 900g、鲤 P4 最高 5000g、青 P4 最高 10000g）；R5 青鱼禁 RECORD 档但 GIANT(10001–30000g) 正权保留；任何位置不得恢复其模板禁止的档。

### 7.3 colorMultipliers（§B3.1，CONFIRMED）

- 所有种群 normal=1；特殊色仅在该鱼种具有特殊色时出现，值=1（鲫→gold.crucian；黄颡→pale.catfish；乌鳢→albino.snakehead、gold.snakehead）。

引用：population.id 供引擎 PlannedFish.populationId；species.colors 供颜色键约束；environmentProfileId 见 §10；事件 TEMP_POPULATION 未使用。

## 8. species（SpeciesDef ×12）

通用语义（逐字段嵌套）：
- CFG01：ID=键；publicRegionIds 引用地区；colors 内颜色 ID 唯一（CFG01_DUPLICATE_ID）。
- CFG03：bands 必须恰 6 档、顺序 TINY→RECORD（CFG03_BAND_COUNT/ORDER）；首档 minG=species.minWeightG、逐档连续（前档 maxG+1）、末档 maxG=species.maxWeightG（CFG03_BAND_RANGE/GAP）；每档 shapeAlpha>0（CFG03_SHAPE_ALPHA）、baseWeight≥0；档总权>0（CFG03_ZERO_WEIGHT）；每档 [minG,maxG] 须通过离散逆 CDF 跨度认证 ≥2^-53（CFG03_RESOLUTION，span.ts；本设计 α=1，全部档通过条件为区间至少 1 个整数值）；referenceG/combat.referenceG/price.referenceG>0（CFG03_REFERENCE_WEIGHT）；恰一个 'normal' 颜色且其 baseWeight>0、priceMultiplier=1、xpBonusRate=0（CFG03_NORMAL_COLOR*）；所有颜色 baseWeight/priceMultiplier≥0。
- CFG04：sustainN>0；burstExtraN/sustainExponent/burstExponent≥0（CFG04_PHYSICAL）；四曲线 hookDifficulty/errorDifficulty（y>0）、errorExtraForceN/fightBaseMs（y≥0）必须整数 x 且严格递增（CFG04_CURVE_*）；sustain 难度端点认证（sustain-difficulty-certification）；fightBaseMs 参与位置×种群 fight 工作量认证（CFG04_STAGE_WORK）。
- CFG09：xp.weightMultiplier min≥0 且 min≤max（CFG09_XP_BOUNDS）。
- CFG10：aquariumSpace 整数 x、y>0、随重量非减（CFG10_AQUARIUM_SPACE）。

### 8.1 基础字段（12 鱼；数值 CONFIRMED 来自 §A2.4/§A2.7/§B1/§B2.3；ID/nameKey/diet/habitHintKeys 字面 PROPOSED）

| id（拟） | rarity | waterType | visibility | minWeightG | maxWeightG | referenceG | wariness | baseActivity | publicRegionIds |
|---|---|---|---|---|---|---|---|---|---|
| sp.maisui 麦穗鱼 | COMMON | FRESH | NORMAL | 1 | 14 | 4 | 0.2 | 1.2 | [pond,reservoir] |
| sp.jiyu 鲫鱼 | COMMON | FRESH | NORMAL | 10 | 1600 | 120 | 0.25 | 1 | [pond,reservoir] |
| sp.liyu 鲤鱼 | COMMON | FRESH | NORMAL | 50 | 40100 | 1000 | 0.5 | 0.9 | [pond,reservoir] |
| sp.caoyu 草鱼 | UNCOMMON | FRESH | NORMAL | 100 | 45000 | 1500 | 0.45 | 0.9 | [pond,reservoir] |
| sp.huangsang 黄颡鱼 | RARE | FRESH | NORMAL | 5 | 300 | 50 | 0.35 | 0.85 | [pond,reservoir] |
| sp.pangpi 高体鳑鲏 | EPIC | FRESH | NORMAL | 1 | 8 | 3 | 0.7 | 0.8 | [pond] |
| sp.wulie 乌鳢 | LEGENDARY | FRESH | NORMAL | 50 | 9500 | 1000 | 0.6 | 0.8 | [pond,reservoir] |
| sp.lianyu 鲢鱼 | COMMON | FRESH | NORMAL | 100 | 50000 | 2000 | 0.35 | 1 | [reservoir] |
| sp.qiaozui 翘嘴鲌 | UNCOMMON | FRESH | NORMAL | 20 | 3800 | 350 | 0.55 | 1.1 | [reservoir] |
| sp.qingyu 青鱼 | RARE | FRESH | NORMAL | 100 | 73500 | 3000 | 0.5 | 0.8 | [pond,reservoir] |
| sp.guiyu 鳜鱼 | EPIC | FRESH | NORMAL | 30 | 8000 | 500 | 0.65 | 0.85 | [reservoir] |
| sp.ganyu 鳡 | LEGENDARY | FRESH | NORMAL | 200 | 40000 | 3000 | 0.65 | 0.9 | [reservoir] |

补充字段：diet（PROPOSED 标签，初拟 OMNIVORE/HERBIVORE/CARNIVORE/PLANKTIVORE/MOLLUSCIVORE/PISCIVORE，见 ID 登记册）；compatibilityTags=[]（C2.1）；habitHintKeys（PROPOSED，按 A2.4 栖息/食性摘要生成提示键）。

### 8.2 bands（六档连续整数克闭区间；§A2.7 表；CONFIRMED）

| 物种 | TINY | SMALL | NORMAL | LARGE | GIANT | RECORD |
|---|---|---|---|---|---|---|
| 麦穗 | 1–1 | 2–3 | 4–5 | 6–8 | 9–11 | 12–14 |
| 鲫 | 10–30 | 31–80 | 81–200 | 201–450 | 451–900 | 901–1600 |
| 鲤 | 50–200 | 201–500 | 501–2000 | 2001–5000 | 5001–15000 | 15001–40100 |
| 草 | 100–300 | 301–1000 | 1001–3000 | 3001–6000 | 6001–18000 | 18001–45000 |
| 黄颡 | 5–10 | 11–30 | 31–80 | 81–150 | 151–220 | 221–300 |
| 鳑鲏 | 1–1 | 2–2 | 3–3 | 4–4 | 5–6 | 7–8 |
| 乌鳢 | 50–150 | 151–500 | 501–1500 | 1501–3000 | 3001–6000 | 6001–9500 |
| 鲢 | 100–300 | 301–1000 | 1001–3000 | 3001–6000 | 6001–20000 | 20001–50000 |
| 翘嘴 | 20–50 | 51–150 | 151–500 | 501–1200 | 1201–2500 | 2501–3800 |
| 青 | 100–500 | 501–1500 | 1501–4000 | 4001–10000 | 10001–30000 | 30001–73500 |
| 鳜 | 30–80 | 81–250 | 251–800 | 801–2000 | 2001–4000 | 4001–8000 |
| 鳡 | 200–500 | 501–1500 | 1501–5000 | 5001–12000 | 12001–25000 | 25001–40000 |

每档 baseWeight=200/350/350/80/18/2（统一初值，§A2.7）；shapeAlpha=1（均匀）；档序/连续性静态可验证（§7.2 对照禁档表）。单值档（如 麦穗 TINY、鳑鲏 TINY–LARGE）合法：minG≤maxG 且 α=1 时跨度=1≥2^-53。三种暂定重量上限（麦穗 14、鳑鲏 8、翘嘴 3800）资料补证缺口见 GAP-04。

### 8.3 colors（每鱼恰一 'normal'；特殊四组；§B3.1；CONFIRMED 数值 / PROPOSED assetKey）

| 物种 | 颜色 id（拟） | baseWeight | priceMultiplier | xpBonusRate | assetKey（拟） | 备注 |
|---|---|---|---|---|---|---|
| 全部 12 鱼 | normal | 1000 | 1 | 0 | asset.color.normal（拟） | CFG03 强制 |
| 鲫 | gold.crucian 金色 | 5 | 1.5 | 0.1 | asset.color.crucian.gold | |
| 黄颡 | pale.catfish 浅色 | 4 | 1.5 | 0.1 | asset.color.catfish.pale | |
| 乌鳢 | albino.snakehead 白化 | 3 | 1.8 | 0.1 | asset.color.snakehead.albino | |
| 乌鳢 | gold.snakehead 金黄色 | 2 | 2 | 0.1 | asset.color.snakehead.gold | 与白化共用同鱼种 normal 权重（运行时） |

assetKey 全部为占位提案：美术资产未制作（Gemini 唯一 UI/美术角色，另行授权），资源缺口登记。

### 8.4 combat（CombatProfile；数值 CONFIRMED / 曲线点为确定性派生规则）

| 物种 | sustainN(ref) | burstExtraN(ref) | sustainExponent | burstExponent | baseHookRisk | D（hook/error 中点） | baseErrorRisk |
|---|---|---|---|---|---|---|---|
| 麦穗 | 0.3 | 0.2 | 0.70 | 0.75 | 0.025 | 0.5 | 0.08 |
| 鲫 | 1.4 | 1 | 0.70 | 0.75 | 0.035 | 0.8 | 0.08 |
| 鲤 | 5 | 4 | 0.70 | 0.75 | 0.045 | 1 | 0.08 |
| 草 | 7 | 5 | 0.70 | 0.75 | 0.045 | 1 | 0.08 |
| 黄颡 | 1.2 | 1.5 | 0.70 | 0.75 | 0.065 | 1.2 | 0.08 |
| 鳑鲏 | 0.25 | 0.25 | 0.70 | 0.75 | 0.07 | 1.4 | 0.08 |
| 乌鳢 | 6 | 10 | 0.70 | 0.75 | 0.065 | 1.3 | 0.08 |
| 鲢 | 9 | 8 | 0.70 | 0.75 | 0.05 | 1 | 0.08 |
| 翘嘴 | 2.5 | 4 | 0.70 | 0.75 | 0.075 | 1.4 | 0.08 |
| 青 | 12 | 10 | 0.70 | 0.75 | 0.05 | 1 | 0.08 |
| 鳜 | 4 | 6 | 0.70 | 0.75 | 0.07 | 1.3 | 0.08 |
| 鳡 | 15 | 16 | 0.70 | 0.75 | 0.07 | 1.4 | 0.08 |

曲线点确定性派生规则（x 均为整数克 = minG/refG/maxG，严格递增已逐一核对）：
- combat.referenceG = 物种 referenceG（同 §8.1）。
- hookDifficulty.points.y = [0.7D, D, 2D]；errorDifficulty.points.y 同值（§B2.3 "errorDifficulty 同初值"）。
- errorExtraForceN.points.y = 0.3·Fs(w)+0.2·Fb(w)，其中 Fs(w)=sustainN·(w/refG)^sustainExponent、Fb(w)=burstExtraN·(w/refG)^burstExponent（三点设计时计算值；运行时线性插值，非新增公式）。
- fightBaseMs.points.y(ms) = [1000, 参考秒×1000, 最大秒×1000]，参考/最大秒取自 §B2.3 表（麦穗 1/4；鲫 2/15；鲤 5/90；草 7/110；黄颡 2/12；鳑鲏 1/3；乌鳢 6/65；鲢 8/110；翘嘴 3/30；青 10/150；鳜 4/55；鳡 12/150）。
- 精确小数点在 CP1 由确定性生成脚本按上述规则计算并留痕（本轮不手算填充全部 12×12 点值）。

### 8.5 xp / price / aquariumSpace（§B1/§B3.1；CONFIRMED）

| 物种 | xp.baseXp | xp.firstSpeciesXp | xp.firstRegionXp=ceil(base/2) | milestoneXp LARGE/GIANT/RECORD | price.baseGold | price.weightExponent | xp.weightExponent / xp.weightMultiplier |
|---|---|---|---|---|---|---|---|
| 麦穗 | '3' | '3' | '2' | 2/3/6 | '2' | 0.70 | 0.35 / [0.5,3] |
| 鲫 | '6' | '6' | '3' | 3/6/12 | '7' | 0.70 | 同上 |
| 鲤 | '12' | '12' | '6' | 6/12/24 | '22' | 0.70 | 同上 |
| 草 | '14' | '14' | '7' | 7/14/28 | '28' | 0.70 | 同上 |
| 黄颡 | '9' | '9' | '5' | 5/9/18 | '12' | 0.70 | 同上 |
| 鳑鲏 | '12' | '12' | '6' | 6/12/24 | '18' | 0.70 | 同上 |
| 乌鳢 | '35' | '35' | '18' | 18/35/70 | '70' | 0.70 | 同上 |
| 鲢 | '15' | '15' | '8' | 8/15/30 | '30' | 0.70 | 同上 |
| 翘嘴 | '15' | '15' | '8' | 8/15/30 | '25' | 0.70 | 同上 |
| 青 | '25' | '25' | '13' | 13/25/50 | '55' | 0.70 | 同上 |
| 鳜 | '25' | '25' | '13' | 13/25/50 | '55' | 0.70 | 同上 |
| 鳡 | '55' | '55' | '28' | 28/55/110 | '130' | 0.70 | 同上 |

- xp.referenceG=price.referenceG=物种 referenceG；firstColorXp：鲫→{gold.crucian:'12'}；黄颡→{pale.catfish:'18'}；乌鳢→{albino.snakehead:'35', gold.snakehead:'35'}；其余 {}。（§B3.1）
- aquariumSpace：公共锚点 (1,1),(10,1),(100,2),(500,5),(1000,8),(3000,15),(10000,35),(15000,50),(30000,80),(50000,120),(100000,200)；按物种 [minG,maxG] 截取，内部锚点保留、两端插值补点、端点不重复（§B3.1 规则，确定性派生；如 5g=1 单位、120g=3 单位、73.5kg 青鱼≈158 单位可进 240 单位超大型缸）。派生结果 CONFIRMED（规则），数值由 CP1 生成留痕。

## 9. weather（WeatherProfile）

通用语义：CFG01（initial/transitions/durationGameMs 的 state 键必须已被声明；未声明报 REF_MISSING）；CFG06（initial 非空且权重>0；每个 state 必须有 transition 行且行非空、权重>0；每个 state 必须有 duration 且 min>0、max≥min；duration 不得指向未知 state）。状态推进与锚点见冻结 18 §9.1（地区独立状态机）。
**结构提案（PROPOSED）：单一共享档案 weather.main 供两地区引用；如主控要求"地区独立档案"，拆为 weather.pond/weather.reservoir 两份同值（不影响行为）。**

| 字段 | 类型/单位 | 拟值（§B3.3，负责人认可） | 状态 |
|---|---|---|---|
| id | Id | weather.main（拟） | PROPOSED |
| initial | dict<number> | {sunny:65, overcast:25, lightrain:10} | 数值 CONFIRMED；state ID 字面 PROPOSED |
| transitions.sunny | dict<number> | {sunny:70, overcast:25, lightrain:5} | 同上 |
| transitions.overcast | dict<number> | {sunny:35, overcast:45, lightrain:20} | 同上 |
| transitions.lightrain | dict<number> | {sunny:25, overcast:50, lightrain:25} | 同上 |
| durationGameMs.sunny | {min,max} 游戏毫秒 | {min:3600000, max:10800000}（游戏 60–180min） | CONFIRMED（换算确定性） |
| durationGameMs.overcast | 同上 | {min:3600000, max:9000000}（60–150min） | 同上 |
| durationGameMs.lightrain | 同上 | {min:1800000, max:5400000}（30–90min） | 同上 |

## 10. environment（EnvironmentProfile ×4）

通用语义：CFG01（byDay 键必须存在于 world.dayPhases；byWeather 键必须存在于任一天气档案的 state 集合——REF_MISSING）；CFG03_NEGATIVE_WEIGHT（activity/speciesWeight/grade/color 非负；'normal' 颜色乘数必须有限正）；每个种群必须引用存在的 environmentProfileId。
**分组与档案 ID（PROPOSED）：env.groupA 麦穗/鲫/鲤/草；env.groupB 黄颡；env.groupC 乌鳢/鳜；env.groupD 其他（鲢/翘嘴/青/鳡/鳑鲏）。数值 CONFIRMED（§B3.3 昼夜活动表 + 天气中性规则：speciesWeight 全 1、grade={}、color={}、prohibited=false）。**

| 档案 | night.late | night.early | dawn | day | dusk | byWeather（三态） |
|---|---|---|---|---|---|---|
| env.groupA | 0.8 | 0.8 | 1.15 | 1 | 1.1 | 晴 1 / 阴 1.05 / 小雨 0.9（仅 activity 通道；其余通道中性） |
| env.groupB | 1.2 | 1.2 | 1 | 0.85 | 1.15 | 同上 |
| env.groupC | 1.05 | 1.05 | 1.1 | 0.9 | 1.1 | 同上 |
| env.groupD | 0.9 | 0.9 | 1.1 | 1 | 1.1 | 同上 |

每个 EnvFactors = {activity, speciesWeight:1, grade:{}, color:{}, prohibited:false}；昼夜只影响等待聚合活动，不直接提升抽鱼权重（§B3.3）。byWeather 三键 = sunny/overcast/lightrain。

## 11. events（EventDef ×3，discriminated union）

通用语义（schema EventDefBranch oneOf）：ENVIRONMENT 必填 regionId/eligibility/stackGroup/checkEveryGameMs/durationGameMs/chance/modifiers；REPLACEMENT 固定 trigger='BEFORE_DRAW'、必填 rewardId、可选 luck/pityId/claimKey、必填 recoveryMs；EXTRA/DISCOVERY 固定 trigger='AFTER_SETTLEMENT'、必填 rewardId、可选 luck/pityId/claimKey；ENCOUNTER 必填 presentationKey。
CFG01：ENVIRONMENT 事件必须被其 region.eventIds 挂载且 region 一致；modifier 的 region/position/species 引用与作用域一致（CFG01_EVENT_SCOPE）；REPLACEMENT/EXTRA 的 rewardId/pityId 引用存在。CFG05：各 category 的条件白名单（ENVIRONMENT=A+C_ENV；REPLACEMENT=A+B+C+D；EXTRA=A+B+C+D+E）。CFG06：ENVIRONMENT checkEveryGameMs/durationGameMs>0。CFG04：REPLACEMENT recoveryMs>0 且 ∈ fight [minWorkMs,maxWorkMs]、≤ fight.maxActiveMs（4000 合法）。

| 字段 | 类型/单位 | 拟值（§B3.3 负责人认可） | 状态 |
|---|---|---|---|
| event.pond.school（ENVIRONMENT 池塘鱼群聚集） | id | event.pond.school（拟） | 数值 CONFIRMED；ID PROPOSED |
| category / regionId | 'ENVIRONMENT' / Id | ENVIRONMENT / region.pond | CONFIRMED（region 引用字面随 ID 提案） |
| eligibility | Condition | ALL[{CURRENT_REGION,id:region.pond}] | CONFIRMED（ENVIRONMENT_EVENT 白名单内） |
| stackGroup | Id | pond.school | CONFIRMED（字面随 ID 提案） |
| checkEveryGameMs / durationGameMs / chance | Ms/Ms/Ratio | 1800000 / 2700000 / 0.12 | CONFIRMED |
| modifiers | Modifier[] ×4 | ACTIVITY×1.2 与 SPECIES_WEIGHT×1.4，各作用于 p1 的 麦穗/鲫（regionId=pond, positionId=pos.p1, speciesId 相应） | 数值 CONFIRMED；ID 字面 PROPOSED |
| event.loot.bag（REPLACEMENT 水底旧钱袋） | 全字段 | trigger BEFORE_DRAW；eligibility ALL[]；chance 0.005；luck {k:80,maxMultiplier:2}；rewardId→reward.event.moneybag（GOLD '20'）；recoveryMs 4000；claimKey 不设（可重复触发、无永久一次性）；两图均可（不设 region 条件） | CONFIRMED（claimKey 省略 PROPOSED 语义说明） |
| event.loot.rod（EXTRA 沉湖旧竿） | 全字段 | trigger AFTER_SETTLEMENT；eligibility ALL[{CURRENT_REGION,region.reservoir},{OUTCOME,SUCCESS},{NOT,EQUIPMENT_OWNED,rod.sunk}]；chance 0.001；luck {k:80,maxMultiplier:2}；pityId→pity.sunk.rod；claimKey 固定（一次性）；rewardId→reward.event.sunkrod（EQUIPMENT rod.sunk + duplicateRewardId→reward.dup.sunkrod GOLD '50'） | CONFIRMED（ID/claimKey 字面 PROPOSED） |

## 12. pity（PityDef ×1）

通用语义：CFG10_PITY_TARGET（恰一个目标：discovery 或 equipment；二者都填报错；equipment 目标必须是特殊竿）；CFG04 曲线点 y≥0 且 x 严格递增；CFG10_PITY_CURVE（y 非减）；CFG05 PITY 条件白名单 A+B+C+D，pityOutcomeAllowed 时追加 E（本保底被 EXTRA 事件引用且无 REPLACEMENT 引用 → 允许 OUTCOME ✓）；CFG01 targetEquipmentId 引用 rods。

| 字段 | 类型/单位 | 拟值（§B3.3） | 状态 |
|---|---|---|---|
| id | Id | pity.sunk.rod（拟） | PROPOSED |
| eligible | Condition | ALL[{OUTCOME,SUCCESS},{NOT,{EQUIPMENT_OWNED,rod.sunk}}]（"同成功及未拥有条件"；是否叠加 CURRENT_REGION reservoir 待主控确认，二者皆合法） | CONFIRMED（语义）/微差 PROPOSED |
| targetEquipmentId | Id | rod.sunk | CONFIRMED（引用） |
| targetDiscoveryId | — | 省略 | CONFIRMED |
| curve.points | Piecewise | [(0,1),(300,1),(800,3),(1600,8)] | CONFIRMED |
| maxMultiplier | number>0 | 8 | CONFIRMED |

## 13. discoveries（DiscoveryDef）

通用语义：CFG01（condition 树 DISCOVERY 白名单 A+B+C+E；unlockRegionIds/unlockPositionIds 引用存在）；CFG05 深度/节点预算。**首批不启用：discoveries={}（C2.1 "cosmetics/discoveries 空集合待实校"，CONFIRMED）。**9 位置不设 discoveryId；隐藏内容未来另案。count=0 合法（manifest 摘要为对空字典的规范哈希）。

## 14. achievements（AchievementDef ×10）

通用语义：CFG01（rewardId 引用存在；ID=键）；CFG10_ACHIEVEMENT_STAGE（stageGroup/stageOrder 必须成对；同组 stageOrder 必须连续 0..n-1）；CFG05 ACHIEVEMENT 条件白名单 A+B+C+E（禁用 D；FISH_*/OUTCOME 合法但仅捕获上下文求值，collectConditionContextRequirements 标记）；一次性键 ['achievement',id]；奖励自动结算不可重复领。

| id（拟） | nameKey（拟） | condition | rewardId（拟） | stageGroup/Order（0-based） | 状态 |
|---|---|---|---|---|---|
| ach.first.catch 初次收获 | name.ach.first.catch | STAT{key:'successes',cmp:'GTE',value:'1'} | reward.ach.gold5（GOLD '5'） | ach.stage.successes / 0 | 条件/奖励数值 CONFIRMED；ID PROPOSED |
| ach.catches.100 百次收获 | name.ach.catches.100 | STAT successes GTE '100' | reward.ach.gold60（GOLD '60'） | 同组 / 1 | 同上 |
| ach.catches.1000 千次收获 | name.ach.catches.1000 | STAT successes GTE '1000' | reward.ach.gold300（GOLD '300'） | 同组 / 2 | 同上 |
| ach.species.6 初识鱼群 | name.ach.species.6 | SPECIES_COUNT{min:6} | reward.ach.gold60b（GOLD '60'） | ach.stage.species / 0 | 同上 |
| ach.species.12 淡水图鉴·首批 | name.ach.species.12 | SPECIES_COUNT{min:12} | reward.ach.gold200（GOLD '200'） | 同组 / 1 | 同上 |
| ach.pond.8 池塘探访 | name.ach.pond.8 | SPECIES_COUNT{min:8,regionId:region.pond} | reward.ach.gold100（GOLD '100'） | 不设 stage | 同上 |
| ach.reservoir.11 水库探访 | name.ach.reservoir.11 | SPECIES_COUNT{min:11,regionId:region.reservoir} | reward.ach.gold150（GOLD '150'） | 不设 stage | 同上 |
| ach.qing.10kg 十公斤青鱼 | name.ach.qing.10kg | RECORD{speciesId:sp.qingyu,minG:10000} | reward.ach.gold150b（GOLD '150'） | 不设 stage | 同上 |
| ach.special.color 异色惊喜 | name.ach.special.color | ALL[{OUTCOME,SUCCESS}, ANY[{FISH_COLOR×4 特殊色}]] | reward.ach.gold60c（GOLD '60'） | 不设 stage | 同上 |
| ach.bamboo.challenge 竹竿挑战 | name.ach.bamboo.challenge | ALL[{OUTCOME,SUCCESS},{CURRENT_ROD,rod.bamboo},{FISH_SPECIES,sp.liyu},{FISH_WEIGHT,cmp:'GTE',weightG:1000}] | reward.ach.heritage（EQUIPMENT rod.heritage；duplicateRewardId 暂缺省待主控，可仿沉湖给防御性转换） | 不设 stage | 同上 |

visibility=NORMAL ×10（CONFIRMED）。"首批图鉴"语义绑定本 2 图 12 鱼内容包（§B3.3 已披露，未来扩展需另案）。

## 15. rewards（RewardDef ×13）

通用语义：CFG01（items 内 EQUIPMENT/DISCOVERY/COSMETIC/BAIT 引用存在；duplicateRewardId 引用 rewards）；CFG05_REWARD_CYCLE（装备重复转换图无环：reward.event.sunkrod→reward.dup.sunkrod 单向）；items 按数组顺序发放；GOLD/XP 非负；BAIT 溢出通知逻辑在引擎。

| id（拟） | items | 状态 |
|---|---|---|
| reward.ach.gold5 | [{GOLD,amount:'5'}] | CONFIRMED |
| reward.ach.gold60 / gold60b / gold60c | [{GOLD,amount:'60'}] | CONFIRMED |
| reward.ach.gold300 | [{GOLD,'300'}] | CONFIRMED |
| reward.ach.gold200 / gold100 / gold150 / gold150b | [{GOLD,…}] | CONFIRMED |
| reward.ach.heritage | [{EQUIPMENT,equipmentId:rod.heritage}]（无 duplicateRewardId，一次性成就正常不重复） | CONFIRMED / 防御转换 PROPOSED |
| reward.event.moneybag | [{GOLD,'20'}] | CONFIRMED |
| reward.event.sunkrod | [{EQUIPMENT,equipmentId:rod.sunk,duplicateRewardId:reward.dup.sunkrod}] | CONFIRMED |
| reward.dup.sunkrod | [{GOLD,'50'}] | CONFIRMED |

（11 项奖励 id 的黄金数额独立编号以避免共享引用歧义；如需合并复用由 CP1 决定，不影响语义。）

## 16. offers（ShopOffer）

通用语义：CFG01（scopeRegionId/item 引用；特殊竿启用销售报 CFG01_SPECIAL_ROD_OFFER）；CFG07（enabled 商品以 (kind,id) 全局唯一（CFG07_DUPLICATE_OFFER，地区不参与唯一性）；启用价>0（CFG07_PRICE）；FREE 饵不得售卖（CFG07_FREE_BAIT_OFFER）；CONSUMABLE 售价必须等于 referenceGold（CFG07_REFERENCE_PRICE））；CFG05 SHOP 条件白名单 A+B。

| id（拟） | item | priceGold | condition | scopeRegionId | 状态 |
|---|---|---|---|---|---|
| offer.rod.stream 轻型溪流竿 | {ROD,rod.stream} | '160' | LEVEL min '2' | 省略（全局） | 数值/条件 CONFIRMED（§B1）；scope/ID PROPOSED |
| offer.rod.leisure 综合休闲竿 | {ROD,rod.leisure} | '650' | LEVEL '5' | 省略 | 同上 |
| offer.rod.heavy 重型巨物竿 | {ROD,rod.heavy} | '3200' | LEVEL '10' | 省略 | 同上 |
| offer.rod.surf 远投竿 | {ROD,rod.surf} | '2600' | LEVEL '8' | 省略 | 同上 |
| offer.rod.deep 深水竿 | {ROD,rod.deep} | '2200' | LEVEL '8' | 省略 | 同上 |
| offer.line.stretch 高延展尼龙线 | {LINE,line.stretch} | '180' | LEVEL '2' | 省略 | 同上 |
| offer.line.braid 高强度编织线 | {LINE,line.braid} | '1800' | LEVEL '8' | 省略 | 同上 |
| offer.line.carbon 高隐蔽碳素线 | {LINE,line.carbon} | '1400' | LEVEL '6' | 省略 | 同上 |
| offer.bait.worm 蚯蚓 | {BAIT,bait.worm} | '2'（=referenceGold） | LEVEL '1' | 省略 | 同上（§C2.1 购买 1 级） |
| offer.bait.corn 玉米 | {BAIT,bait.corn} | '4'（=referenceGold） | LEVEL '1' | 省略 | 同上 |
| offer.bait.shrimp 鱼虾饵 | {BAIT,bait.shrimp} | '8'（=referenceGold） | LEVEL '2' | 省略 | 同上 |
| offer.bait.snail 螺肉饵 | {BAIT,bait.snail} | '6'（=referenceGold） | LEVEL '2' | 省略 | 同上 |
| offer.bait.cloud 雾化饵 | {BAIT,bait.cloud} | '5'（=referenceGold） | LEVEL '2' | 省略 | 同上 |
| offer.bait.spinner 亮片拟饵（永久） | {BAIT,bait.spinner} | '900' | LEVEL '6' | 省略 | 同上（§B1 900 金币/§C2.1 6 级） |

enabled=true ×14。特殊竿（rod.heritage/rod.sunk）不得有商品（CONFIRMED）。鱼护/缸位扩容不经 offer（由 warehouse/slots 集合与专用命令表达）；水库解锁经 CMD11（unlockCostGold，非 offer）。

## 17. warehouse（WarehouseTier ×4）

通用语义：CFG01（previousId 引用）；CFG07_CHAIN_ROOT/INITIAL（唯一根；初始 tier 必须是根）；CFG07_CHAIN_FORK（不得分叉）；CFG07_CHAIN_CAPACITY（容量严格递增）；CFG07_CHAIN_UNREACHABLE（全部可达）。

| id（拟） | previousId | capacity | costGold | 状态 |
|---|---|---|---|---|
| wh.30 | —（根） | 30 | '0' | 容量/费用 CONFIRMED（§B1 初始 30 条）；ID PROPOSED |
| wh.60 | wh.30 | 60 | '250' | CONFIRMED（§B1） |
| wh.120 | wh.60 | 120 | '1000' | CONFIRMED |
| wh.240 | wh.120 | 240 | '4000' | CONFIRMED |

initial.warehouseTierId=wh.30（CFG07_CHAIN_INITIAL 满足）。鱼护按条数计容，重量仅统计（§A2.5/A2.6 负责人确认）。

## 18. slots（SlotTier ×4）

通用语义：同 §17 链式约束（唯一根/初始=根/无分叉/容量递增/全部可达）。

| id（拟） | previousId | capacity | costGold | 状态 |
|---|---|---|---|---|
| slot.1 | —（根） | 1 | '0' | CONFIRMED（§B3.1 缸位 1–4，费用 0/500/1800/6000）；ID PROPOSED |
| slot.2 | slot.1 | 2 | '500' | CONFIRMED |
| slot.3 | slot.2 | 3 | '1800' | CONFIRMED |
| slot.4 | slot.3 | 4 | '6000' | CONFIRMED |

initial.slotTierId=slot.1；开放 1 个免费缸位、不赠送鱼缸（§B3.1）。

## 19. tanks（TankType ×4，仅淡水）

通用语义：CFG10_TANK_SPACE（spaceUnits>0）；CFG10_TANK_CYCLE（升级图无环）；CFG10_TANK_DOWNGRADE（升级不得缩空间/单体上限）；CFG10_TANK_WATER（升级保持水体）；CFG01（upgradeFromIds 引用）；condition TANK 白名单 A+B。

| id（拟） | waterType | allowedTags | maxWeightG | spaceUnits | priceGold | upgradeFromIds | 状态 |
|---|---|---|---|---|---|---|---|
| tank.small 小型 | FRESH | [] | 500 | 30 | '120' | [] | 数值 CONFIRMED（§B3.1）；ID PROPOSED |
| tank.medium 中型 | FRESH | [] | 3000 | 60 | '450' | [tank.small] | CONFIRMED |
| tank.large 大型 | FRESH | [] | 15000 | 120 | '1600' | [tank.medium] | CONFIRMED |
| tank.xl 超大型 | FRESH | [] | 100000 | 240 | '6000' | [tank.large] | CONFIRMED |

condition=ALL[]（购买无额外等级条件；升级仅允上表链）。最大个体收藏可行性（静态算术）：青鱼 73500g 空间≈158≤240 且 ≤100000g 单体上限 ✓；鳡 40000g≈100 ✓；"不承诺单缸容纳全部纪录鱼"（§B3.1）。升级目标价全额扣款不抵旧价（冻结 17）。

## 20. cosmetics（Cosmetic）

通用语义：CFG01（ID=键）；奖励 COSMETIC 引用存在。**首批空集合：cosmetics={}（C2.1，CONFIRMED）**；如后续需要称谓/头像框另案。

---

## 23. manifest（非集合，跨集合强制项）

| 字段 | 类型 | 拟值/规则 | 约束 | 状态 |
|---|---|---|---|---|
| manifest.version.{schemaVersion,configVersion,engineVersion} | number/Id/Id | schemaVersion=1；configVersion 拟 'ifp1.config.0.1.0'；engineVersion 拟 'engine.v0.3'（须主控确认正式支持；与开发夹具同名但不同包身份，见 ID 登记册） | 必须与 config.version 逐字段相等 | schemaVersion CONFIRMED；configVersion PROPOSED；engineVersion PROPOSED（裁决） |
| manifest.legacyRulesetVersion | 可选 Id | 省略 | 正式映射表空；填写即 LEGACY_RULESET_UNMAPPED | CONFIRMED（省略） |
| manifest.contentPackId | Id | 拟 'pack.ifp1.core' | 非空 Id | PROPOSED |
| manifest.contentHash / config.contentHash | SHA-256 十六进制 64 位 | CP1 生成时计算：sha256(canonical({manifest 去 contentHash, config 去 contentHash}))，两处必须等于计算值 | CONTENT_HASH_MISMATCH | 规则 CONFIRMED；值由 CP1 生成 |
| manifest.experiment / config.experiment | bool | 实验包=true（SIMULATOR/DEVELOPMENT 用）；正式候选=false（另行授权后） | 两处必须相等；RELEASE 拒绝 experiment=true | CONFIRMED（C2.1 隔离策略） |
| manifest.enabledFeatures | Id[] | [] | P0 白名单为空 | CONFIRMED |
| manifest.collections | 22 项摘要（collection,count,sha256） | CP1 由 computeCollectionDigests 生成并按 UTF-16 升序排列 | COLLECTION_ORDER/COUNT/HASH_MISMATCH | 规则 CONFIRMED；值由 CP1 生成 |

版本隔离：实验包（experiment=true）仅允许 AUTOMATED_TEST/SIMULATOR/DEVELOPMENT；正式候选（experiment=false）须新版本三元组并通过 RELEASE 全量校验；同三元组不同 contentHash 拒绝注册；禁止相同版本改内容或隐式回落。

---

## 24. 专项覆盖核对（对应任务书 §6.1–6.5）

### 24.1 地图与鱼类（§6.1）

| 核对项 | 结论 | 依据 |
|---|---|---|
| 2 张地图、9 个位置 | ✓ 覆盖；池塘 4 + 水库 5 | §5/§6 表 |
| 12 种独立鱼种 | ✓ | §8 |
| 池塘 8 种、水库 11 种、共享 7 种 | ✓（8+11−7=12；池塘独有鳑鲏；水库独有鲢/翘嘴/鳜/鳡） | §7.1/§8.1 |
| 19 个地区鱼种组合 vs 实际位置种群 | ✓ 区分：19 = 地区×鱼种组合（A2.7 确认）；65 = 位置×鱼种种群条目 | §0.3/§7 |
| 六档整数克重量区间 | ✓ 六档连续互斥、首末档对齐 min/max、单值档合法、α=1 通过 span 认证条件 | §8.2 |
| 各位置鱼种及重量档零权重限制 | ✓ 池塘 P3–P5 显式 0 禁高档；R5 青鱼 RECORD=0；0 不落地种群（无 0 权重种群） | §7.1/§7.2 |
| R5 水库远距深水青鱼禁止纪录档 | ✓ gradeMultipliers RECORD=0，GIANT 正权（≤30000g） | §7.2 |
| 各图稀有度覆盖 | ✓ 两图均五档齐备（池塘：普 4/少 1/稀 2/珍 1/传 1；水库：普 4/少 2/稀 2/珍 1/传 2） | §8.1 |
| 免费基础饵的合法作钓路径 | ✓ P1 麦穗（1g 档）用竹竿+基础线物理学可捕获；eligibility/颜色/偏好/禁档全部静态满足 | §4.1/§6/§22 |
| 初始竿线的距离、深度及联合线长约束 | ✓ 5≤8、1≤2.5、5.099≤13.5；边界等号合法规则保留 | §22 |
| 初始竿几何可达 R1（8/2，hypot=8.246≤13.5） | ✓ 静态；实际捕获可行性转 SIM | §6 |
| 物理极端个体可达（R5 青鱼 GIANT 30000g ≤ 远投150N/线330N 峰值） | 静态几何+负载初核通过（B2.3 手算对照）；逐位置逐鱼完整可捕获性属 ISS-006/SIM | GAP-07 |

### 24.2 装备、成长与经济（§6.2）

| 核对项 | 结论 |
|---|---|
| 6 普通竿 + 2 特殊竿、4 线、7 饵 | ✓ §2–§4；特殊竿无商店入口、仅事件/成就 |
| 对抗/属性/概率/耗时参数 | ✓ §1.1–1.5、§8.4–8.5（曲线点派生规则已定义） |
| 初期平均 40 秒作钓节奏目标 | 设计校准目标（§B2.2），非静态字段；由 biteBaseMs/triangle/attraction 等组合表达，须 SIM 验证（NOT_RUN） |
| 初始 0 金币、30 格鱼护 | ✓ initial.gold='0'、wh.30 |
| 装备购买、地图解锁及鱼饵资格 | ✓ §16（等级条件）；水库 LEVEL 8 + 600 金币；饵购买 1/2/6 级 |
| 经验、升级、重置及售价 | ✓ §1.6–1.7、§8.5 |
| 8–24 小时永久离线额度 | ✓ §1.8（1/10/25/50/80→8/12/16/20/24h） |
| 默认 STOP、默认不自动出售及补货 | 属运行期默认 Policies（冻结 18 §1：retain/sell 空、overflow=STOP、replenish.enabled=false、batch=1、reserveGold='0'、onInsufficient=STOP）——非配置字段，CP0 确认无配置集合承载、无需配置项 |

### 24.3 收藏及环境（§6.3）

| 核对项 | 结论 |
|---|---|
| 4 组特殊体色 | ✓ §8.3（鲫金/黄颡浅/乌鳢白/乌鳢金） |
| 4 种淡水鱼缸、4 级缸位 | ✓ §19/§18 |
| 10 项成就 | ✓ §14 |
| 3 类随机事件 | ✓ §11（ENVIRONMENT/REPLACEMENT/EXTRA 各 1） |
| 成就阶段编号从 0 连续 | ✓ 两组 0/1/2 与 0/1（CFG10_ACHIEVEMENT_STAGE） |
| 特殊竿软保底合法条件及关闭语义 | 静态：目标=特殊竿、条件白名单、曲线非减、被 EXTRA 引用允许 OUTCOME ✓；运行时"先判再增/取得关闭"须 CP2 引擎验证（GAP-08） |
| 昼夜、天气、环境独立权重 | ✓ world.dayPhases / weather / environment 三集合；环境通道独立乘区、bounds 夹取 |
| 鱼类空间曲线及最大个体收藏可行性 | ✓ aquariumSpace 规则 + 超大型缸 240 单位覆盖 73.5kg 青鱼（≈158） |

### 24.4 技术与版本（§6.4）

| 核对项 | 结论 |
|---|---|
| 1000 鱼饵库存上限 | ✓ inventory.baitStockLimit='1000'（Nat 字符串） |
| 30 秒自动保存 | ✓ persistence.autoSaveIntervalMs=30000 |
| 库存/持久化/查询/裁剪参数 | ✓ §1.10–1.11 全部映射，全部通过相应 CFG 静态约束（checkpointMaxNodes 500>0、maxPageSize 50、maxEventSteps 1000、maxLedger 1000、maxSettlements 50、maxClosedReports 20） |
| 广告休眠配置及零配额 | ✓ §1.9 全部休眠值；CFG08 静态约束全部满足（含 extensionMs 上限、UTC+8）；"真实不可用与拒绝"转 CP2/P3 运行时验证 |
| schemaVersion | ✓ 1（唯一受支持） |
| engineVersion | 拟 'engine.v0.3'——代码仅校验其为合法 Id 并对齐 manifest/legacy 映射；无独立"支持列表"实现，须主控确认（GAP-02） |
| configVersion / contentPackId | 提案新值，与开发夹具（cfg.fe002.dev.1 / pack.fe002.dev.isolated）隔离（GAP-02） |
| 22 个集合摘要 / contentHash | 生成规则已明确（§23）；值均 CP1 生成 |
| enabledFeatures | ✓ []（P0 白名单空，任何启用报 FEATURE_UNSUPPORTED） |
| 实验包与非实验包版本隔离 | ✓ experiment 双字段一致 + RELEASE 拒绝 + 三元组唯一（§23） |
| 正式配置与旧开发测试配置隔离 | ✓ DevConfigFixture 仅存 testing/、不被生产装配导入（ProductionRuntimeAssembly 失败关闭 PRODUCTION_UNBOUND）；正式包独立新三元组与新 contentPackId |
| 冻结实现不支持参数 | 未发现；C2.1 全部技术参数均在现有 schema/semantics 可表达（NOT_RUN 实测校验，静态核对） |

### 24.5 资料与资源依赖（§6.5）

- 真实鱼种学名与资料出处：§A2.4/§A2.7 已记录 FishBase/FAO/调查文献链接与证据限度；三种暂定重量上界（麦穗 14g、鳑鲏 8g、翘嘴 3800g）保留补证缺口（GAP-04）；生态/保护名录/垂钓适配核查未完成（GAP-05），不得编造或宣布关闭。
- 特殊体色现实依据：养殖/体色遗传研究为原型，野生出现率无证据，保留（GAP-06）。
- 稳定 ID/nameKey/assetKey/diet/habitHintKeys/publicRegionIds/天气/事件引用/世界锚点建议：全部见本文件与 ID_AND_RESOURCE_REGISTER.md。
- 资源依赖仅登记：名称文本、颜色 assetKey（仅 ColorDef 有该字段）、后续 UI/美术素材由 Gemini 另行授权制作；本任务不制作或修改任何资源（GAP-11）。

## 25. 本轮无法静态确认的事项（统一定位）

| 事项 | 原因 | 去向 |
|---|---|---|
| 数值平衡、40s 节奏、首捕/首购达成、经济回本 | 需真实引擎模拟 | SIM/CP2+（NOT_RUN） |
| 逐位置逐鱼极端个体可捕获性（ISS-006） | 静态不校验全组合物理可捕获 | GAP-07 |
| 软保底“先判再增/取得关闭”、成就现场条件求值、事件原子结算 | 运行时语义 | CP2 引擎测试（GAP-08） |
| 广告真实不可用与拒绝、RELEASE 装配 | 平台/运行时 | CP2/P3（GAP-09） |
| 存档迁移/历史版本 | 尚无已发布历史版本 | 发布前另案（GAP-10） |
