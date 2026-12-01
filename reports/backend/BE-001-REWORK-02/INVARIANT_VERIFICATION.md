# BE-001-REWORK-02 不变量验证（INVARIANT_VERIFICATION）

每一项先写不变量，再写验证方式与证据。所有数字均来自 `evidence/logs/` 的真实运行，未手工改写。

## 1. 对外快照与注册表不变量（N01 / D01）

**不变量**
1. 任何对外暴露的 `ValidatedConfigPack`（`validateConfig`、幂等 `register`、`activate` 返回值）都是深度冻结的完整包装：`manifest`、`config`、`issues` 三层都不可替换、不可改写。
2. 注册表保存的记录与调用方原始输入、返回值都不共享可写引用。
3. 注册（首次或幂等）不改变 `current()`；只有显式 `activate` 才切换。
4. 失败的注册不写表、不改变 `current()`。
5. 合法历史包注册后可被 `get`/`getManifest` 精确查到，未激活时不被 `current()` 返回。

**验证**
- 运行时断言 `Object.isFrozen` 覆盖包装、`manifest`、`config`、`issues`；替换四个位置分别期望 `TypeError`。
- 注册 A 并激活 A，验证 B 后注册 B，替换首次/幂等返回包装后检查 `current()`、`get(A)`、`getManifest(A)` 三者一致、`get(B)` 为空、`activate(B)` 前后语义正确。
- 调用方在注册后修改自己的 `config`，注册表内值不随之变化。
- 伪造包（`rod.missing`）注册失败后 `size()` 不变。

**证据**：`tests/backend/be-001/rework02-invariants.test.ts` 的 `R2-N01` 三例；`logs/test-be001.log`。
**实现**：`config-api.ts:155` `freezeSnapshot`；`version-resolver.ts` 注册/激活路径未改语义。

## 2. 公开校验与实验入口隔离（N10 / D04）

**不变量**
1. 带 `legacyLookup` 注入能力的低层执行器不是包公开 API（运行时、`.d.ts`、`package.json exports` 三处都不存在）。
2. 执行层对 `RELEASE` 永远使用正式空映射，任何注入都不生效。
3. 合法测试映射只能经 `validateConfigForTesting`（明确拒绝 RELEASE）使用。
4. 正式 RELEASE 校验与注册对同一未批准 `legacyRulesetVersion` 给出一致拒绝。
5. 纯诊断辅助函数（`validateManifestConsistency`）与“能签发正式有效快照”的入口区分开：前者只产出 `ConfigIssue`，注册路径始终以自身 usage 重新校验。

**验证**
- 静态：`dist/index.js`、`dist/index.d.ts`、`dist/config-api.d.ts` 不含 `runConfigValidation`/`ValidationOptions`；`package.json.exports` 仅 `["."]`。
- 运行时：`import(dist/index.js)` 后 `runConfigValidation === undefined`，`validateConfigForTesting`/`validateConfig`/`inspectConfig` 为函数。
- 行为：带未映射 legacy 的包在 `RELEASE` 报 `LEGACY_RULESET_UNMAPPED`；`validateConfigForTesting(..., 'RELEASE', map)` 报 `USAGE_INVALID`；`new ConfigVersionResolver('RELEASE').register(fixture.data)` 拒绝且 `size()===0`。
- 对照：正式包 `validateConfig` 与 `register` 同时成功并激活。

**证据**：`logs/api-surface.log`、`mapping-surface.json`、`R2-N10` 三例。

## 3. Schema 与执行器一致性（N02 / D05，含 N09 路径）

**不变量**
1. 固定对象只把 Schema 自有键当作已声明字段；`Object.prototype` 上的名字是普通未知字段。
2. `required` 只看输入对象自有属性。
3. `additionalProperties:false` 拒绝所有未声明的自有键。
4. Dict 按合法键约束与对应值 Schema 校验；合法继承名 ID 通过，危险键与非 ID 键拒绝。
5. `$defs/$ref`、判别联合、递归声明查找不受原型继承污染。
6. 普通对象与 null prototype 对象语义一致。

**验证**
- Python `jsonschema` Draft202012Validator 与执行器逐例比较，25/25 一致（含 R2 原 4 例：`base`、`extra`、`branch-field`、`missing`）。
- 单测覆盖 6 个继承名、3 个危险键、缺必填、Dict 合法/非法键、null prototype。

**证据**：`logs/schema-compare.log`、`schema-cases.json`、`R2-N02` 五例。

## 4. JSON Pointer 诊断路径（N09 / D17）

**不变量**：所有来自不可信输入的动态段都经 RFC 6901 转义（`~`→`~0`，`/`→`~1`）；根路径为 `''`；诊断按 path/code 稳定排序；已关闭的 `byDay/byWeather` 同名键定位不回归。

**验证**：raw 壳键 `a~/b` → `/a~0~1b`（inspect 与 validate 双路径）、`x/y~z` → `/x~1y~0z`、pack 顶层 → `/pack/a~0~1b`、Dict 键 → `ID_INVALID` 且路径转义、`environment.byDay['e~/f']` → `/config/environment/env.pond/byDay/e~0~1f`；`R01-PATH` 仍通过。

**证据**：`R2-N09` 用例、`logs/test-be001.log` 中 `R01-PATH`。

## 5. 初始状态与生态可用性（N03、N04 / D07）

**不变量**
1. 新玩家 `level=1`、初始地区解锁、初始竿/线/免费饵拥有、发现/成就/鱼获档案为空、统计从 0 起、初始 selection 不等于发现记录。
2. `POSITION_DISCOVERED(initial.positionId)` 在初始状态为 false。
3. 初始位置至少存在一种“确定为可满足”的合法普通鱼，且通过重量、鱼饵偏好、普通色、活动度、物理负载检查。
4. 其他常规位置只有在种群可被静态证明恒假时才判定永久空池；天气/日相/装备等可恢复条件保持 unknown。
5. `ALL([])=true`、`ANY([])=false`、`NOT` 正确取反。
6. 不凭空授予发现、成就、装备或捕获历史。

**验证**
- 11 个叶子组合（等级、地区、装备、当前上下文、计数、`NOT(POSITION_DISCOVERED)`）合法通过；要求初始位置已发现时被拒。
- 恒假：`NOT(ALL([]))`、`ALL[ANY([]), ALL[]]`、`LEVEL 1 ∧ NOT(LEVEL 1)` 均判不可捕获并报 `CFG02_NO_CATCHABLE_FISH`；非初始位置同类种群报 `CFG02_EMPTY_POOL`。
- 可恢复：`WEATHER`、`DAY_PHASE` 条件不被判永久空池；`ALL[] ∧ NOT(ANY[])` 恒真配置合法。
- 死种群不掩盖同位置另一合法鱼。
- 零起点计数：`LTE` 与 `EQ 0` 成立，`GTE 1` 不成立。

**证据**：`R2-N03` 三例、`R2-N04` 三例。

## 6. 数值精度与实际端点（N05 / D08）

**不变量**
1. 判定用冻结公式的精确逆 CDF 端点跨度，最小跨度 ≥ 2⁻⁵³ 才接受。
2. 生产实现不以消减误差形式（`1-pow(...)`）作为唯一判据。
3. U=0 必得 `a`；U=1−2⁻⁵³ 应达到 `b`（若理论跨度不足则配置被拒，而非假称可达）。
4. 不改冻结抽样公式、不加 epsilon。

**验证**
- 阈值两侧：alpha=858477780502743 接受、858477780502745 拒绝、1073097225628430 拒绝（均只报 `CFG03_RESOLUTION`）。
- 极高/极低 alpha、n=1、9e15、接近安全整数上限的区间、U 端点用例。
- Python Decimal 100 位复算 R2 oracle；边界 ±7 共 15 个 alpha 的 double 决策与精确决策完全一致；旧 `1-pow()` 写法在其中 8 个 alpha 上错误接受。
- 冲突留证：alpha=858477780502745 时精确跨度 < 2⁻⁵³ 但 double 采样在 U=1−2⁻⁵³ 仍落末档；按精确判据拒绝并记录，不改公式。

**证据**：`logs/r2-decimal-oracle.log`、`decimal-oracle.json`、`logs/threshold-neighborhood-*.log`、`threshold-neighborhood.json`、`resolution-conflict.json`、`R2-N05` 三例。

## 7. 正常阶段可完成性（N07 / D09）

**不变量**
1. `required = round(clamp(baseMs,minWorkMs,maxWorkMs)×1e6)`；正常速度 `rate=1e6`；`ceilDiv(required,1e6) ≤ maxActiveMs` 且 `minRealMs ≤ maxActiveMs`。
2. cast/prepare/fight 与替代事件 `recoveryMs` 的所有可静态判定路径都满足上界。
3. `maxWorkMs > maxActiveMs` 本身不判非法；只有实际基础工作经限幅后仍不可完成才报错。
4. 等待阶段无量纲规则不变。

**验证**
- cast：`minWorkMs=maxWorkMs=5000, maxActiveMs=5000` 通过；`5001` 拒绝；`castBaseMs=5001`（`maxWorkMs` 放大）拒绝；广告倍率 2 不能救；大基础经合法限幅通过；`fight.maxWorkMs` 放大但实际工作可完成时通过。
- prepare：`maxActiveMs=2499 < prepareMs 2500` 拒绝。
- fight：`minWorkMs=maxWorkMs=60001, maxActiveMs=60000` 拒绝；放大 `maxWorkMs` 时 500000ms 鱼种被拒；永久不可满足种群不贡献上界（反向用例仍被拒）。
- 替代回收：`recoveryMs=2500` 通过、`60001` 报 `CFG04_RECOVERY_WORK`。

**证据**：`R2-N07` 四例。

## 8. 完整引用与诊断路径（N08 / D10）

**不变量**：TEMP_POPULATION 的外层 `regionId`、与事件区域一致性、内嵌 `positionId` 及其归属、`speciesId`/`environmentProfileId` 存在性、水域一致性、ID 唯一性、同位置同鱼种重叠、权重与 eligibility 全部校验；诊断路径指向实际违规字段。

**验证**：外层地区缺失 → `REF_MISSING@/config/events/event.env/modifiers/0/regionId`；地区不一致 → `CFG01_EVENT_SCOPE`；内嵌位置跨地区 → `CFG01_EVENT_SCOPE@.../population/positionId`；水域不一致 → `CFG02_WATER_MISMATCH`；重叠 → `CFG01_TEMP_OVERLAP`；重复 ID → `CFG01_DUPLICATE_ID`；条件越界 → `CFG05_CONDITION_SCOPE`；合法临时种群通过。

**证据**：`R2-N08` 两例。

## 9. 反向验证不可替代的证明

- 所有反例都断言“确实失败且只报目标诊断”，例如分辨率反例断言 `errorCodes === ['CFG03_RESOLUTION']`，避免被无关错误掩盖。
- 期望值来自独立实现：Python Draft202012 标准校验、Python Decimal 高精度、`node:crypto` 独立规范序列化与摘要（`consumer.mjs`、`delta.mjs`），不是被测函数自身产物。
- `delta-gate.mjs` 逐行核对 `expected`/`actual` 并断言 0 不一致；探针退出码单独不足以判定通过。
