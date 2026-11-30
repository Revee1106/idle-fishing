 BE-001-R3 缺陷关闭复验矩阵

复验对象：`candidate/be-001-rework02`（`4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`）。
关闭口径：只有同时满足（1）源码实现符合冻结规格且无新引入反例、（2）R1/R2 原始反例与 R3 独立扩展反例均通过、（3）回归无退化，才记为 **CLOSED**。

## 1. R2-N01～N10 逐项复验

| R2 编号 | 优先级 | 原缺陷 | REWORK-02 声称 | R3 复验结果 | 实证依据与说明 |
|---|---|---|---|---|---|
| R2-N01 | P1 | BE001-R1-D01 | CLOSED | **CLOSED** | `config-api.ts:155` `freezeSnapshot` 对完整 `{manifest,config,issues}` 深度克隆并冻结；`r3-audit.mjs` 实测首次/幂等注册替换 `config`/`manifest`/`issues`/嵌套对象/数组均抛 `TypeError`，`current()`、`get()`、`getManifest()` 不受影响；失败注册无副作用。 |
| R2-N02 | P1 | BE001-R1-D05 | CLOSED | **OPEN（R3-N03）** | 固定对象 `properties[key]` 自有属性与 25 项 REWORK-02 Schema 对照（继承名/危险键/Dict/null prototype）全部修复通过；但同次编辑的 `json-schema.ts:328-341` `selectBranchByConst` 只要分支匹配任一单个 `const` 即返回，导致所有合法 `DISCOVERY` 事件被误派发至 `EXTRA` 并报 `SCHEMA_CONST`，与 Python `Draft202012Validator` 不一致（`r3-oracle-results.json` 32/33）。 |
| R2-N03 | P1 | BE001-R1-D07 | CLOSED | **CLOSED** | `semantics.ts:774-817` `evalInitialAtom` 逐叶符合文档 18 §1；`POSITION_DISCOVERED` 恒 `false`（初始选中≠已发现）；`ELIGIBLE_ATTEMPTS`、`STAT` 零起点边界正确；`discovery-initial` 与 `R2-N03` 3 项用例通过。 |
| R2-N04 | P1 | BE001-R1-D07 | CLOSED | **OPEN（R3-N01）** | `NOT(ALL([]))` 与初始恒假已排除，动态 `WEATHER`/`DAY_PHASE` 可恢复性已保留；但本轮新增 `semantics.ts:847` `evalPotentialAtom` 对 `STAT(cmp:'LTE')` 错误返回 `true`，导致合法进度条件 `NOT(STAT(..., 'LTE', N))`（即 `stat > N`）被判永久不可满足，触发 `R3-STAT-LTE-NOT-EMPTY-POOL` 误拒与 `R3-STAT-LTE-FIGHT-BYPASS` 漏检。 |
| R2-N05 | P1 | BE001-R1-D08 | CLOSED | **CLOSED** | `semantics.ts:983-993` 对数域公式在直接调用 `dist/index.js` `validateConfig` 的 34 组测试中与 100 位 Decimal **34/34 一致**，覆盖 `858477780502743`（接受）、`858477780502745`（拒绝）、`1073097225628430`（拒绝）、单克、极小/极大 alpha、安全整数上限 `n` 及 U=0 / U=1-2^-53。 |
| R2-N06 | P1 | BE001-R1-D08 | CLOSED | **OPEN（R3-N04）** | `activityBounds` 与 `timing.activity` 已同时拦截负值与 `{min:0,max:0}`，合法 `min=0` 下限得以保留；但 `semantics.ts:1027-1029` 对 `speciesBounds`/`gradeBounds`/`colorBounds` 仅校验 `minNonNegative: true`，仍接受 `{min:0,max:0}` 全局零夹取（`R3-PROBE-SPECIES/GRADE/COLOR-BOUNDS-ZERO`）。 |
| R2-N07 | P1 | BE001-R1-D09 | CLOSED | **OPEN（R3-N02 / R3-N01）** | 等号、超 1ms、`minWorkMs` 超限、合法限幅、广告不可救、`prepare`/`fight` 与 `recoveryMs` 基本边界通过，E2 夹具修正有效；但新增 `semantics.ts:1216-1218` `maxPiecewiseYInRange` 在曲线节点全在 `[minWeightG,maxWeightG]` 外侧时返回 `0`（`R3-FIGHT-CURVE-BELOW-MINX`、`R3-FIGHT-CURVE-ABOVE-MAXX` 均误放行 500000ms），且 R3-N01 允许 `NOT(STAT LTE)` 种群绕过 `maxFightBaseMs`。 |
| R2-N08 | P1 | BE001-R1-D10 | CLOSED | **CLOSED** | `semantics.ts:635-678` 校验外层 `modifier.regionId` 存在且等于 `event.regionId`、内嵌 `positionId` 属于该地区、物种/环境/水域/ID 唯一/同位置同鱼种不重叠及内嵌条件作用域；`stack-shared` 合法共享组保持通过。 |
| R2-N09 | P2 | BE001-R1-D17 | CLOSED | **CLOSED** | `config-api.ts:57,83` 与 `util.ts:132-142` 全部动态路径使用 `pointer()`，`a~/b` 在 `inspect`/`validate`、JSON_TEXT、pack 顶层与 Dict 中均转义为 `/a~0~1b`；`byDay`/`byWeather` 同名键定位无回归。 |
| R2-N10 | P2 | BE001-R1-D04 | CLOSED | **CLOSED** | `runConfigValidation` 与 `ValidationOptions` 从 `dist/index.js`、`dist/index.d.ts`、`dist/config-api.d.ts` 移除，`package.json exports` 仅 `["."]`；内部执行层对 `RELEASE` 强制 `resolveFormalLegacyRuleset`；`validateConfigForTesting` 拒绝 `RELEASE`；正式 API 无回归。 |

## 2. 原 17 项缺陷最终状态矩阵

| R1 原编号 | R2 状态 | R3 状态 | 关联 R2 / R3 编号 | 复验依据 |
|---|---|---|---|---|
| BE001-R1-D01 | OPEN | **CLOSED** | R2-N01 | 完整包装冻结，首次/幂等注册、查询与失败无副作用全部实证通过。 |
| BE001-R1-D02 | CLOSED | **CLOSED**（回归保持） | — | 106/106 + R1 48/48 回归保持通过，严格 JSON / -0 / 空槽 / 循环未改动。 |
| BE001-R1-D03 | CLOSED | **CLOSED**（回归保持） | — | 显式激活与历史注册回归保持通过。 |
| BE001-R1-D04 | OPEN | **CLOSED** | R2-N10 | 低层注入执行器退出公开面，RELEASE 在底层强制正式空映射，测试入口隔离完整。 |
| BE001-R1-D05 | OPEN | **OPEN** | R2-N02 → **R3-N03 (P1)** | 继承属性误认已修，但 `selectBranchByConst` 多 `const` 分支误分发导致全部合法 `DISCOVERY` 事件被拒。 |
| BE001-R1-D06 | CLOSED | **CLOSED**（回归保持） | — | 装备池与特殊竿保底回归通过。 |
| BE001-R1-D07 | OPEN | **OPEN** | R2-N03 (CLOSED), R2-N04 → **R3-N01 (P1)** | 初始发现事实已修；`evalPotentialAtom` 对 `STAT LTE` 折叠为 `true` 导致合法 `NOT(STAT LTE)` 位置误报 `CFG02_EMPTY_POOL`。 |
| BE001-R1-D08 | OPEN | **OPEN** | R2-N05 (CLOSED), R2-N06 → **R3-N04 (P2)** | 离散分辨率已关闭（34/34 精确一致）；`speciesBounds`/`gradeBounds`/`colorBounds` 仍接受 `{min:0,max:0}`。 |
| BE001-R1-D09 | OPEN | **OPEN** | R2-N07 → **R3-N02 (P1)**, **R3-N01 (P1)** | `maxPiecewiseYInRange` 端点外曲线返回 `0` 绕过 `CFG04_STAGE_WORK`；`NOT(STAT LTE)` 种群同样绕过 `maxFightBaseMs`。 |
| BE001-R1-D10 | OPEN | **CLOSED** | R2-N08 | `TEMP_POPULATION` 外层与内嵌引用链、作用域、重叠与唯一性完整验证通过。 |
| BE001-R1-D11 | CLOSED | **CLOSED**（回归保持） | — | CFG06/07/08、`weights-not-normalized`、`stack-shared` 回归通过。 |
| BE001-R1-D12 | CLOSED | **CLOSED**（回归保持） | — | CFG10 鱼缸与成就阶段回归通过。 |
| BE001-R1-D13 | CLOSED | **CLOSED**（回归保持） | — | 结构化版本三元组与精确查询回归通过。 |
| BE001-R1-D14 | CLOSED | **CLOSED**（回归保持） | — | 静态 ID 冒号拒绝与公共契约双份 blob 一致性保持。 |
| BE001-R1-D15 | CLOSED | **CLOSED**（回归保持） | — | `byWeather/clear` 精确诊断路径回归通过。 |
| BE001-R1-D16 | CLOSED | **CLOSED**（回归保持） | — | CFG09 经济/成长/持久化回归通过。 |
| BE001-R1-D17 | OPEN | **CLOSED** | R2-N09 | 原始壳与动态路径统一 `pointer()` 转义，禁用键私有冻结保持。 |

**汇总**：原 17 项缺陷 **CLOSED 13 / OPEN 4**（工作包 A 维持 R1 PASS）。R2 十项发现 **CLOSED 6 / OPEN 4**（其中 R2-N02、N06 为原反例关闭但存在同模块直接关联缺口 R3-N03/N04，R2-N04、N07 因新引入实现缺陷 R3-N01/N02 未达关闭条件）。
