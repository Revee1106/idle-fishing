# BE-001-REWORK-02 缺陷关闭矩阵（DEFECT_CLOSURE_MATRIX）

判定口径：每条只有在本轮源码修复、独立反例复跑、以及新增可失败断言三者同时对得上时才记 CLOSED。行号以最终工作区文件为准。

## 1. R2 十项发现 → 原缺陷映射与关闭状态

| R2 编号 | 优先级 | 原缺陷 | 位置（修复前） | 修复方式（最终位置） | 原独立反例 | 实际测试结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|---|
| R2-N01 | P1 | D01 | `version-resolver.ts:69` 注册保存/返回的包装与调用方返回对象同一引用 | `config-api.ts:155` `freezeSnapshot` 克隆并 `deepFreeze` 完整 `{manifest,config,issues}` 包装，`validateConfig`/`validateConfigForTesting` 共用（`:171`、`:203`）；`register` 首存/幂等均返回该冻结包装 | `registration-return-alias`（替换返回包装的 `config` 后 `current()` 变成 B） | `R2-N01` 3 个用例全通过：替换 `config`/`manifest`/`issues`/嵌套值均抛 `TypeError`，`current`、`get`、`getManifest` 保持一致 | `logs/test-be001.log` | CLOSED |
| R2-N02 | P1 | D05 | `json-schema.ts:207` `properties[key]` 读到 `Object.prototype` 继承属性 | `json-schema.ts:209` 仅认 Schema 自有键，另 `$defs`/`const`/判别联合查找统一 `hasOwn` | `schema-comparison.json / branch-field`（`initial.toLocaleString` 被 Python 拒绝、候选接受） | 6 个继承名 + 3 个危险键 + required + Dict + null prototype 用例通过；Python 与执行器 25/25 一致 | `logs/schema-compare.log`、`schema-cases.json` | CLOSED |
| R2-N03 | P1 | D07 | `semantics.ts:743` `POSITION_DISCOVERED` 把初始选中位置当已发现 | `semantics.ts:819` 初始事实三值求值；`POSITION_DISCOVERED` 恒 false，其余叶子按文档 18 初始化 | `discovery-initial`（初始竿要求 `POSITION_DISCOVERED(initial.positionId)` 仍通过） | `R2-N03` 3 个用例：初始竿要求发现时被拒；11 项叶子合法组合通过；零起点计数边界通过 | `logs/test-be001.log` | CLOSED |
| R2-N04 | P1 | D07 | `semantics.ts:838` 可捕获性只看数值/物理，不看 eligibility | `semantics.ts:861` `isPermanentlyUnsatisfiable` 结构性三值求值；初始可捕获性排除确定为假种群，`CFG02_EMPTY_POOL` 同样排除 | `never-eligible`（唯一种群 `NOT(ALL([]))` 获准） | `R2-N04` 3 个用例：恒假/嵌套恒假/矛盾合取被拒；天气日相空池合法；死种群不掩盖另一合法鱼；非初始位置全恒假报 `CFG02_EMPTY_POOL` | `logs/test-be001.log` | CLOSED |
| R2-N05 | P1 | D08 | `semantics.ts:893` 用 `1-pow((n-1)/n,1/alpha)` 判断尾跨度 | `semantics.ts:983` 对数域 `exp(-ln n/alpha)` 与 `-expm1(log1p(-1/n)/alpha)` | `mass-tail-075`（n=11、alpha=1073097225628430 精确尾跨度 8.88e-17 < 2⁻⁵³ 仍被接受） | `R2-N05` 3 个用例：743 合法、745/1073097225628430 拒绝且仅报 `CFG03_RESOLUTION`；n=1、9e15、安全整数上限、U 端点通过 | `logs/test-be001.log`、`logs/r2-decimal-oracle.log`、`threshold-neighborhood.json` | CLOSED |
| R2-N06 | P1 | D08 | `semantics.ts:905` 仅检查 `min<=max` | `semantics.ts:1000` 逐字段 `BoundsRule`：activity min≥0 且 max>0，其余非负；有限性由 Schema 保证 | `negative-bounds`（`activityBounds={min:-2,max:-1}` 获准） | `R2-N06` 1 个用例 7 组断言：全负、`timing.activity` 负、倒序、三个通道负均拒；显式 0 下限合法 | `logs/test-be001.log` | CLOSED |
| R2-N07 | P1 | D09 | `semantics.ts:1078` 只查 `minWorkMs<=maxWorkMs`、`minRealMs<=maxActiveMs` | `semantics.ts:1176` `checkStageWork` + `semantics.ts:1242` `maxFightBaseMs` + `:1307` `checkReplacementRecovery` | `cast-work`（`minWorkMs=maxWorkMs=5001`、`maxActiveMs=5000` 获准） | `R2-N07` 4 个用例：等号通过、超 1ms 拒绝、实际基础工作超限拒绝（即使 `maxWorkMs` 更大）、广告加速不能救、合法限幅通过、`maxWorkMs>maxActiveMs` 合法、prepare/fight/替代回收、死种群不计入 | `logs/test-be001.log` | CLOSED |
| R2-N08 | P1 | D10 | `semantics.ts:628` 只校验内嵌 `PopulationDef`，跳过 `modifier.regionId` | `semantics.ts:642`、`:647` 外层地区存在且与事件一致、内嵌位置归属一致；另补 ID 唯一、同位置同鱼种重叠、水域 | `temp-region`（`modifier.regionId=region.absent` 获准） | `R2-N08` 2 个用例：外层地区缺失/不一致、内嵌位置跨地区、水域不一致、重叠、重复 ID、条件作用域均报对应诊断；合法临时种群通过 | `logs/test-be001.log` | CLOSED |
| R2-N09 | P2 | D17 | `config-api.ts:57` 原始键直接拼接路径 | `config-api.ts:45` 起全部动态路径走 `pointer`（`util.ts:71`）；`deepCloneJson` 同步 | `raw-pointer`（`a~/b` 期望 `/a~0~1b`，实际 `/a~/b`） | `R2-N09` 1 个用例：raw 壳、JSON_TEXT 壳、pack 顶层、Dict 非法键、`environment.byDay` 动态键、inspect 与 validate 双路径 | `logs/test-be001.log` | CLOSED |
| R2-N10 | P2 | D04 | `config-api.ts:119` 公开 `runConfigValidation(…, options)`，允许 RELEASE 并接受注入映射 | `config-api.ts:92` 改为模块私有；`:122` RELEASE 强制正式映射；`ValidationOptions` 不再导出；`validateConfigForTesting` 拒绝 RELEASE | `mapping-surface.json`（公开入口存在且正式接口拒绝） | `R2-N10` 3 个用例：运行时不导出、声明文件不含注入类型、RELEASE 恒用正式空映射且测试入口拒 RELEASE、正式校验与注册一致 | `logs/api-surface.log`、`mapping-surface.json` | CLOSED |

## 2. 原 17 项缺陷状态

| R1 原编号 | R2 复验 | 本轮 | 关闭依据 |
|---|---|---|---|
| BE001-R1-D01 | OPEN | **CLOSED** | N01；完整包装冻结，首存与幂等返回均不可替换，历史包与 `current()` 一致 |
| BE001-R1-D02 | CLOSED | CLOSED（保持） | 未改严格 JSON/空槽/非法数值路径；`R01-STRICT` 仍通过 |
| BE001-R1-D03 | CLOSED | CLOSED（保持） | 显式激活语义未变；`R01-VER` 仍通过 |
| BE001-R1-D04 | OPEN | **CLOSED** | N10；低层注入执行器退出公开面，RELEASE 在底层强制正式映射 |
| BE001-R1-D05 | OPEN | **CLOSED** | N02；固定对象自有键语义与 Draft202012 一致（25 用例） |
| BE001-R1-D06 | CLOSED | CLOSED（保持） | `R01-EQUIP` 仍通过 |
| BE001-R1-D07 | OPEN | **CLOSED** | N03+N04；初始发现事实与静态恒假种群 |
| BE001-R1-D08 | OPEN | **CLOSED** | N05+N06；分辨率阈值与字段定义域 |
| BE001-R1-D09 | OPEN | **CLOSED** | N07；非等待阶段正常速度可完成性 + 替代回收 |
| BE001-R1-D10 | OPEN | **CLOSED** | N08；临时种群外层与内嵌完整引用 |
| BE001-R1-D11 | CLOSED | CLOSED（保持） | CFG06/07/08 工程回归与 `R01-*` 仍通过 |
| BE001-R1-D12 | CLOSED | CLOSED（保持） | CFG10 与成就阶段用例仍通过 |
| BE001-R1-D13 | CLOSED | CLOSED（保持） | 结构化版本键与精确查询未变 |
| BE001-R1-D14 | CLOSED | CLOSED（保持） | 静态 ID 冒号拒绝仍通过 |
| BE001-R1-D15 | CLOSED | CLOSED（保持） | `R01-PATH` 的 `byWeather/clear` 精确路径仍通过 |
| BE001-R1-D16 | CLOSED | CLOSED（保持） | CFG09 与 `R01-ECO` 仍通过 |
| BE001-R1-D17 | OPEN | **CLOSED** | N09；原始壳与动态键统一 pointer |

合计：CLOSED 17 / OPEN 0 / BLOCKED 0。工作包 A 维持 R1 PASS，未重新打开。

## 3. 已关闭缺陷的回归保护

- D02（严格 JSON、−0、空槽、循环、非纯对象）：`rework01-regressions.test.ts` 与 `R01-STRICT` 原断言未改动。
- D03/D13（注册不自动激活、结构化版本键）：`R01-VER` 与 `CFG-T15b` 未改动；本轮新增断言只增加，不替代。
- D06/D11/D12/D14/D15/D16：对应 `R01-*` 与 CFG06–CFG10 用例保持原样，本轮均通过（见 `logs/test-be001.log`）。

## 4. 未关闭与不纳入本轮的事项

- 无新增 OPEN、无新增 BLOCKED。
- 冻结内容配置、S3 长期数值模拟、Cocos/微信真机、T09 真实广告、真机内存与多设备性能：保持原状态，未纳入本轮（见 `ISSUE_REPORT.md`）。
- 数值可表示性冲突（精确跨度 < 2⁻⁵³ 但 double 采样仍落到末档）已按“保留冻结公式并留证”处理，不擅自改公式，不计为缺陷。
