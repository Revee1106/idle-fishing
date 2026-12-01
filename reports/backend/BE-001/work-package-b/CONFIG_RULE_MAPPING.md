# BE-001 配置规则与测试映射（CONFIG_RULE_MAPPING）

- 实现：`packages/game-config/src/semantics.ts`（CFG01～10）、`manifest.ts`（清单/摘要/版本）、`schema.ts`（结构）、`config-api.ts`（流程）
- 测试：`tests/backend/be-001/config-*.test.ts`

## 1. CFG01～CFG10 语义规则映射

| 规则（doc 16 §10.3） | 实现位置 | 主要错误码 | 覆盖测试 |
|---|---|---|---|
| CFG01 ID/外键/普通竿 luck/特殊竿商店 | `checkIdsAndRefs` | `CFG01_ID_KEY_MISMATCH`、`REF_MISSING`、`CFG01_NORMAL_ROD_LUCK`、`CFG01_SPECIAL_ROD_OFFER`、`CFG01_EVENT_SCOPE`、`CFG01_DUPLICATE_ID` | CFG-01、CFG-T01a～d |
| CFG02 初始生态/唯一 FREE/可捕普通鱼/非永久空池 | `checkCfg02` | `CFG02_FREE_BAIT_COUNT`、`CFG02_FREE_BAIT_KIND`、`CFG02_FREE_BAIT_PRICE`、`CFG02_INITIAL_UNREACHABLE`、`CFG02_INITIAL_REGION`、`CFG02_INITIAL_DISABLED`、`CFG02_INITIAL_COST`、`CFG02_NO_CATCHABLE_FISH`、`CFG02_EMPTY_POOL`、`CFG02_WATER_MISMATCH` | CFG-T02 |
| CFG03 六档/参考重/普通色/非负通道 | `checkCfg03` | `CFG03_BAND_COUNT`、`CFG03_BAND_ORDER`、`CFG03_BAND_GAP`、`CFG03_BAND_RANGE`、`CFG03_SHAPE_ALPHA`、`CFG03_ZERO_WEIGHT`、`CFG03_REFERENCE_WEIGHT`、`CFG03_NORMAL_COLOR*`、`CFG03_NEGATIVE_WEIGHT` | CFG-T03 |
| CFG04 时间/物理/曲线/节点/三角 | `checkCfg04`、`checkPiecewise` | `CFG04_DURATION_ORDER`、`CFG04_ZERO_DURATION`、`CFG04_WAIT_WORK`、`CFG04_TRIANGLE*`、`CFG04_RATE`、`CFG04_PHYSICAL`、`CFG04_NODE_ORDER`、`CFG04_CURVE_*`、`CFG04_EMPTY_TIMEOUT` | CFG-T04 |
| CFG05 条件预算/引用/地区环/奖励转换环 | `checkCfg05`、`checkConditionRefs`、`findCycle` | `CFG05_CONDITION_DEPTH`、`CFG05_CONDITION_NODES`、`CFG05_UNLOCK_CYCLE`、`CFG05_REWARD_CYCLE`、`REF_MISSING` | CFG-T05a～c、CFG-T01d |
| CFG06 日相/天气/环境事件 | `checkCfg06` | `CFG06_DAY_PHASE_*`、`CFG06_WEATHER_*`、`CFG06_EVENT_PERIOD`、`CFG06_EVENT_DURATION`、`CFG01_EVENT_SCOPE` | CFG-T06 |
| CFG07 商品/参考价/扩容链 | `checkCfg07`、`checkChain` | `CFG07_PRICE`、`CFG07_DUPLICATE_OFFER`、`CFG07_REFERENCE_PRICE`、`CFG07_CHAIN_ROOT`、`CFG07_CHAIN_INITIAL`、`CFG07_CHAIN_FORK`、`CFG07_CHAIN_CAPACITY`、`CFG07_CHAIN_UNREACHABLE` | CFG-T07 |
| CFG08 离线额度/广告/饵供给/时区 | `checkCfg08` | `CFG08_OFFLINE_*`、`CFG08_AD_*`、`CFG08_BAIT_DAILY_LIMIT`、`CFG08_FREE_BAIT_AD`、`CFG08_TIMEZONE` | CFG-T08、CFG-T15c |
| CFG09 经济/成长/重置/安全整数 | `checkCfg09` | `CFG09_RESET`、`CFG09_RESET_MULTIPLIER`、`CFG09_GROWTH` | CFG-T09 |
| CFG10 鱼缸/升级/成就阶段/保底目标 | `checkCfg10` | `CFG10_AQUARIUM_SPACE`、`CFG10_TANK_CYCLE`、`CFG10_TANK_DOWNGRADE`、`CFG10_TANK_WATER`、`CFG10_ACHIEVEMENT_STAGE`、`CFG10_PITY_TARGET` | CFG-T10 |

## 2. CFG-T01～T15 验收映射

| 验收 | 场景 | 覆盖测试 | 状态 |
|---|---|---|---|
| CFG-T01 | 正常通过；重复键/重复 ID/键不符/危险键/引用缺失/普通竿 luck/特殊竿商店 | `CFG-T01a`～`d`、`CFG-T11e`、`CFG-T14a` | PASS |
| CFG-T02 | 起始池可捕；双 FREE/不可达初始/永久空池拒绝；天气空池允许 | `CFG-T02` | PASS |
| CFG-T03 | 六档含端点；断档/重叠/不可采端点/零参考/普通色非法拒绝 | `CFG-T03` | PASS |
| CFG-T04 | 曲线与阶段；溢出/零时长/三角均值/节点逆序/不可完成拒绝 | `CFG-T04`、`CFG-T11d` | PASS |
| CFG-T05 | 条件图；未知条件/预算/地区环/奖励环/广告依赖拒绝 | `CFG-T05a`～`c`、`CFG-T01c` | PASS |
| CFG-T06 | 日相无缝/天气正转移/事件作用域；空隙/重叠/零时长/同组冲突/环境保底拒绝 | `CFG-T06` | PASS |
| CFG-T07 | 单一价/递增链；重复报价/耗饵零价/参考价不符/链分叉/倒退拒绝 | `CFG-T07` | PASS |
| CFG-T08 | 8h/24h/共享日限 1；边界破坏/基础饵广告/广告成就/IAP 拒绝 | `CFG-T08` | PASS |
| CFG-T09 | 倍率 2 通过，1/2.5/非安全整数拒绝；重置/负收益/毫秒/种子 | `CFG-T09` | PASS |
| CFG-T10 | 鱼缸空间非减/单向升级；负空间/下降/环/阶段乱序/保底目标拒绝 | `CFG-T10` | PASS |
| CFG-T11 | 四场景；额外字段/缺必填/混合联合/非法 Nat/未知版本；WARNING 快照；raw 隔离；稳定排序 | `CFG-T11a`～`n`、`CFG-T15a` | PASS |
| CFG-T12 | 旧三元组精确命中、无回落、同键异哈希拒绝；键序/数组序与 Nat 数值排序 | `CFG-T12a`～`c`、`CFG-T14c` | PASS |
| CFG-T13 | 22 集合摘要/contentHash/版本与实验一致/特性白名单 | `CFG-T13a`～`e` | PASS |
| CFG-T14 | JSON_TEXT 重复键、键序稳定、数组序变化、PARSED_PACK 边界 | `CFG-T14a`～`d` | PASS |
| CFG-T15 | RELEASE 历史实验拒绝、同键异内容、遗留映射、时区 480 | `CFG-T15a`～`c`、`CFG-T12b` | PASS |

## 3. 说明

- 表中 PASS 指对应测试在 `npm run test:be001` 中通过（54/54）。
- CFG-T04 的“物理可完成”与 CFG-T06 的同组运行期互斥、CFG-T12 的运行时排序执行属于运行时/模拟域，静态校验只覆盖可证明部分（见 `ISSUE_REPORT.md`）。
- 数值平衡与经济目标不在本映射内，属 S3 门禁。
