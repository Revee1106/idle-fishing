# BE-001-R1 独立配置规则覆盖核对表（CONFIG_RULE_COVERAGE）

- **依据**：`docs/interfaces/16-核心计算与配置接口.md` §10、`docs/interfaces/20-验收用例与开发任务拆分.md` (`CFG-01`, `CFG-02`, `CFG-T01`–`CFG-T15`)、`reports/design/DESIGN-001/BE-001.md`
- **核对方法**：独立映射每条规则到 `packages/game-config/src/` 真实代码位置、开发方测试及独立对抗测试，核验正例/负例/边界覆盖是否真实闭环。

---

## 1. CFG01–CFG10 语义规则独立核对矩阵

| 规则 | 正式契约核心要求 | 实际代码位置 | 已覆盖项 | 实测缺口 / 缺陷 | 独立判定 |
|---|---|---|---|---|---|
| **CFG01** | 全部 ID 唯一、字典键等于 `id`、引用存在、水域类型一致、普通竿不加幸运、特殊竿不可售、条件引用合法 | `semantics.ts:357-513` | 字典键=`id`、大部分引用存在性、普通竿无幸运、特殊竿不可进 `offers`、条件引用检查 | `Reward(EQUIPMENT)` 与 `PityDef.targetEquipmentId` 仅查 `config.rods` 误杀合法 `LineDef` 与可复用 `BaitDef`（`BE001-R1-D06`）；静态 ID 正则允许 `:`（`BE001-R1-D14`） | **FAIL** |
| **CFG02** | 初始地区/钓位/装备/免费饵可达且可抛竿准入；常规位置不永久空池；初始免费饵至少有 1 种普通鱼在有效等级/体色下物理可捕获 | `semantics.ts:515-561` | 初始地区非隐藏且免费、初始钓位启用、免费饵 `kind=FREE` 且 `referenceGold=0`、位置有正权重种群、粗略 `minWeightG` 拉力检查 | 漏检 8 项关键规则：初始竿 `maxCastM`/`maxDepthM`、初始线 `hypot <= lengthM*(1-lineReserve)`、`lineReserve < 1`、`bait.free.weightPreference` 全 0、有效等级最小克重拉力、初始种群 `colorMultipliers=0`、`bait.free.attraction=0`、初始地区不可满足 `unlockCondition`（`BE001-R1-D07`） | **FAIL** |
| **CFG03** | 6 重量等级互斥连续覆盖 `[minWeightG, maxWeightG]`、`referenceG` 在区间内、离散抽样逆 CDF 跨度 `>= 2^-53`、正常体色合法非 0、`stealthMaxLoss < 1`、`Bounds` 有序、全部权重非负 | `semantics.ts:563-631` | 6 等级互斥连续、`referenceG` 区间、`normal` 体色正权、基本 `byDiet`/`bySpecies`/`defaultByGrade` 非负 | 缺失 `2^-53` 离散分辨率校验；漏检 `stealthMaxLoss < 1`、`probability.*Bounds` `min<=max`、`byRegionSpecies`/`bySpeciesGrade` 负权重、`species.baseActivity`/`population.baseWeight` 负值（`BE001-R1-D08`）；`byDay`/`byWeather` 同名键报错路径错误（`BE001-R1-D15`） | **FAIL** |
| **CFG04** | 时间阶段边界有序且正下限、三角分布 `0<a<=mode<=b`、双曲/幸运曲线参数有效、物理节点序 `sustainProgress < burstProgress` 与范围有序、装备/对抗物理参数有效 | `schema.ts:146-176`, `semantics.ts:633-702` | 三角分布、双曲/幸运曲线、`sustainProgress < burstProgress`、`strengthNodeRange`/`hookNodeRange`、`timing.activity` 与 `minWorkMs<=maxWorkMs`、`maxRateMicro>=1e6`、`reelBaseMps>0` | 漏检 `rod`/`line`/`combat` 负或 0 物理属性（`maxCastM=-10, capacityN=0, control=-1, reelEfficiency=0`）、`timing.cast.minRealMs=0`、`combat.fightBaseMs`/`hookDifficulty` 负 `y`、`capture.strengthGamma=0`（`BE001-R1-D09`） | **FAIL** |
| **CFG05** | 地区解锁 DAG 无环、重复奖励转换无环、条件深度 `<=8` 且总节点 `<=32`、全部条件入口覆盖且满足作用域约束 | `semantics.ts:190-204, 704-743` | 地区解锁有向图无环、重复奖励转换无环、主表条件深度 `<=8` 与节点 `<=32` | `conditionRoots()` 遗漏 `TEMP_POPULATION` 内嵌 `population.eligibility` 及负权重校验；未校验无鱼上下文禁止 `FISH_*`/`OUTCOME` 作用域（`BE001-R1-D10`；全量白名单矩阵同步列入 `DESIGN_ISSUES.md`） | **FAIL** |
| **CFG06** | 昼夜分段严格连续覆盖 `[0,1440)`、天气初始分布与所有状态转移行和为 1、环境表覆盖昼夜与天气、事件周期/时长正值 | `semantics.ts:745-828` | 昼夜 `[0,1440)` 覆盖、天气初始与已有转移行和为 1、`durationGameMs` 有序、环境表覆盖、事件周期/时长 `>0` | `WeatherProfile` 声明状态缺失 `transitions` 出边行时漏检（`BE001-R1-D11`） | **FAIL** |
| **CFG07** | 商品引用合法、不售特殊竿/免费饵、永久物品无重复矛盾定价、仓库与展示位升级链单根无环严格递增 | `semantics.ts:830-893` | 仓库/槽位单根无环严格递增、同 `scopeRegionId` 重复上架检测、禁售特殊竿 | 允许商店售卖 `FREE` 饵；同一永久竿跨全局与地区商店双价重复上架漏检（`BE001-R1-D11`；禁用 offer 策略同步列入 `DESIGN_ISSUES.md`） | **FAIL** |
| **CFG08** | 离线阶梯首档 8h 顶档 24h 单调递增、`maxMs=24h`、广告参数与高级消耗饵共享每日限额 `1`、业务日时区固定 `UTC+8 (480)` | `semantics.ts:895-933` | 离线 8h→24h 单调、扩展时长/日限检查、免费饵不进广告、`quotaTimezoneOffsetMinutes=480` | `ads.baitSupply` 允许 `REUSABLE` 饵及多独立 `quotaGroup`（违反高级消耗饵共享日限 1）；`ads.speedMultiplier=1` 放行（`BE001-R1-D11`） | **FAIL** |
| **CFG09** | 成长/经济/库存/持久化数值范围与安全整数校验（重置费用、倍率、等级、经验倍率边界等） | `semantics.ts:935-968` | 重置初始/上限/倍率/免费等级、`nextLevelA`/`B`、`maxLevelUpsPerTransaction`、安全整数检查 | 漏检 `species.xp.weightMultiplier` `min>max`、`economy.minSaleGold="0"`、`persistence.autoSaveIntervalMs=0`、`checkpointMaxNodes=0`（`BE001-R1-D16`） | **FAIL** |
| **CFG10** | 水族馆空间曲线严格递增且正值非降、鱼缸容量与升级链 DAG 无环、阶梯成就连续有序、探索软保底曲线非降且不超 `maxMultiplier` | `semantics.ts:970-1015` | 水族馆 `y>0` 非降、鱼缸升级无环、成就 `stageOrder` 连续性、保底曲线非降与上限 | `species.aquariumSpace` 未调用 `checkPiecewise` 导致 `x` 逆序漏检；`TankType.spaceUnits="0"` 放行（`BE001-R1-D12`）；`stageOrder` 0-based 约定列入 `DESIGN_ISSUES.md` | **FAIL** |

---

## 2. CFG-01 / CFG-02 / CFG-T01–CFG-T15 验收项独立核对

| 验收项 | 正式要求 | 开发方测试状态 | 独立审查结果 | 关键原因 |
|---|---|---|---|---|
| **CFG-01** | 合法配置包通过校验并返回不可变快照 | 1 项实验夹具 PASS | **PARTIAL（受限）** | 仅覆盖测试用最小实验夹具，尚无正式内容包（见 `BE001-DI-02`）；且存在 `BE001-R1-D06` 误杀合法鱼线/拟饵奖励 |
| **CFG-02** | 坏配置拒绝且不暴露局部快照 | 多项 PASS | **FAIL** | 44 项独立坏配置/边界反例未拦截或抛出未捕获异常（`BE001-R1-D01` ~ `D16`） |
| **CFG-T01** | ID/引用/装备/幸运/特殊竿 | 4 项 PASS | **FAIL** | 误杀合法 `LineDef` 与 `REUSABLE BaitDef`（`BE001-R1-D06`）；静态 ID 允许 `:`（`BE001-R1-D14`） |
| **CFG-T02** | 初始可达性与基础饵闭环 | 1 项 PASS | **FAIL** | 8 项初始可达性核心检查缺失（`BE001-R1-D07`） |
| **CFG-T03** | 概率/重量等级/体色/分辨率 | 1 项 PASS | **FAIL** | 缺失 `2^-53` 分辨率、`stealthMaxLoss<1`、Bounds、嵌套负权重、路径错指（`BE001-R1-D08`, `D15`） |
| **CFG-T04** | 时间/曲线/对抗/物理参数 | 1 项 PASS | **FAIL** | 负/0 物理参数、负曲线 `y`、`minRealMs=0`、`strengthGamma=0` 漏检（`BE001-R1-D09`） |
| **CFG-T05** | 条件 DAG/预算/作用域 | 3 项 PASS | **FAIL** | `TEMP_POPULATION` 漏检、条件作用域未校验（`BE001-R1-D10`） |
| **CFG-T06** | 昼夜/天气/环境/事件 | 1 项 PASS | **FAIL** | 天气缺失转移行漏检（`BE001-R1-D11`） |
| **CFG-T07** | 商店/仓库/展示位 | 1 项 PASS | **FAIL** | 允许售卖免费饵、跨区重复永久竿漏检（`BE001-R1-D11`） |
| **CFG-T08** | 离线/广告/业务日时区 | 1 项 PASS | **FAIL** | 广告饵允许拟饵与多组、`speedMultiplier=1` 放行（`BE001-R1-D11`） |
| **CFG-T09** | 成长/经济/安全整数 | 1 项 PASS | **FAIL** | `xp.weightMultiplier` 倒置与 `minSaleGold=0`/持久化 0 周期漏检（`BE001-R1-D16`） |
| **CFG-T10** | 水族馆/鱼缸/成就/保底 | 1 项 PASS | **FAIL** | `aquariumSpace` `x` 逆序与 `spaceUnits=0` 漏检（`BE001-R1-D12`） |
| **CFG-T11** | Schema 严格拒绝、`ConfigApi` 四场景与诊断排序 | 14 项 PASS | **FAIL** | `-0` 抛未捕获异常、稀疏数组绕过、非标准 JSON Schema、顶层/pack 额外键与 `Date` 未拒绝（`BE001-R1-D02`, `D05`） |
| **CFG-T12** | 版本三元组精确匹配、防同版本异内容、`Nat` 数值比较 | 3 项 PASS | **FAIL** | `register()` 覆盖/回滚 `current()`、接受未校验/可变对象、`versionKey` 用 `\|` 碰撞（`BE001-R1-D01`, `D03`, `D13`） |
| **CFG-T13** | 22 集合摘要、`contentHash`、Manifest 一致性、P0 特性开关 | 5 项 PASS | **PASS** | 经独立 `node:crypto` 22 集合与 `contentHash` 交叉验证通过（注：受 `D02` 稀疏数组影响需同步修 `canonicalStringify`） |
| **CFG-T14** | 严格 JSON 重复键、规范 JSON 键序无关/数组序敏感、双格式一致 | 4 项 PASS | **PARTIAL / FAIL** | `JSON_TEXT` 严格解析与键序/数组序通过，但 `-0` 在两种格式均触发未捕获异常、`PARSED_PACK` 顶层额外键未拒（`BE001-R1-D02`, `D05`） |
| **CFG-T15** | `RELEASE` 禁实验包、旧 `rulesetVersion` 显式映射、UTC+8 业务日 | 3 项 PASS | **FAIL** | `RELEASE` resolver 可被未校验包绕过（`D01`）；夹具 `legacy.ruleset.v0.2` 在 `RELEASE` 放行且映射表可变（`D04`） |
