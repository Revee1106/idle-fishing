# BE-001-REWORK-02 实现报告（IMPLEMENTATION_REPORT）

- 任务：BE-001-REWORK-02，配置校验器不变量整改。
- 工作区：`E:\idle-fishing-be001-rework02`（独立克隆，未触碰 `E:\idle-fishing` 及历史 worktree）。
- 分支：`dev/be-001`；基线 HEAD `0e21bdf934c0ac74e6d93934496405bbf4d9970b`，未提交、未推送、未合并。
- 基线建立方式：`git clone --no-checkout` → 仓库级 `core.autocrlf=false`、`core.longpaths=true` → 从固定 SHA 建本地分支；`git rev-parse HEAD` 与任务书一致，检出后工作区干净。
- 日期：2026-11-30。
- R2 审核归档只读引用：`origin/archive/be-001-r2-review`（`66ffeacc84c1c5073a19697443d3649356723a6f`），只做 `git show`/只读比对，未合并。

## 1. 本轮范围

工作包 A 维持 R1 PASS，不重新打开。本轮修 R2 十项实现缺陷 N01–N10，覆盖 8 项仍开放原缺陷 D01、D04、D05、D07、D08、D09、D10、D17，并保持已关闭 9 项 D02、D03、D06、D11、D12、D13、D14、D15、D16 的语义。

不改公共契约、冻结文档、`config/` 正式内容、`packages/contracts/`、`packages/game-core/`、`packages/game-application/`、`apps/game-client/`、`tests/frontend/`、`tests/backend/be-000/`、工作包 A 原有测试、BE-001/REWORK-01 原始报告、R1/R2 审核归档。未新增运行时依赖，未引入平台 IO；生产代码保持纯 TS。

## 2. 变更文件（最终）

| 文件 | 类型 | 目的 |
|---|---|---|
| `packages/game-config/src/config-api.ts` | 修改 | N01 冻结完整 `ValidatedConfigPack` 包装；N09 原始输入未知字段改用 pointer；N10 收回低层注入执行器并对 RELEASE 强制正式映射 |
| `packages/game-config/src/json-schema.ts` | 修改 | N02 声明字段、`$defs` 解析、`const` 判别与判别联合查找只认 Schema 自有属性 |
| `packages/game-config/src/semantics.ts` | 修改 | N03 初始事实、N04 静态 eligibility、N05 稳定分辨率、N06 逐字段 Bounds 定义域、N07 阶段可完成性、N08 临时种群完整引用、N09 动态键 pointer |
| `packages/game-config/src/util.ts` | 修改 | N09 `deepCloneJson` 诊断路径改用 pointer |
| `tests/backend/be-001/config-fixtures.ts` | 修改 | E2 共同夹具时间单位修正（毫秒） |
| `tests/backend/be-001/rework02-invariants.test.ts` | 新增 | N01–N10 不变量自动化回归（正向、反向、边界） |
| `reports/backend/BE-001-REWORK-02/` | 新增 | 本轮报告与证据 |

`git diff --stat`：5 个受跟踪文件，+339/−41；另有 2 项新增（测试与报告目录）。未改动根构建配置、锁文件、依赖。

## 3. 逐包实现

### 3.1 工作包 A / R2-N01 / D01 · 快照与注册不变量

- `config-api.ts` 新增 `freezeSnapshot(pack, issues)`：先 `deepCloneJson` 复制，再 `deepFreeze` 整个 `{manifest, config, issues}` 包装。`validateConfig` 与 `validateConfigForTesting` 共用它。
- `ConfigVersionResolver.register` 保存并返回该冻结包装；首次与幂等重注册返回同一冻结对象，`deepFreeze` 覆盖数组与嵌套对象，`issues` 数组本身由 `freezeIssues` 冻结。
- 结果：外部无法通过返回值替换 `config`、`manifest`、`issues`，也无法改写嵌套内容；原始输入不被保留（注册时重新克隆校验）；失败注册不写表；`get`/`getManifest`/`current`/`activate` 语义保持 D03/D13 已关闭行为。
- 未把外层包装改为只读 TS 类型，运行时断言由测试证明。

### 3.2 工作包 B1 / R2-N02 / D05 · Schema 自有属性语义

- `json-schema.ts` 在 `properties[key]`、`$defs[name]`、`const` 判别、`oneOf` 判别键查找处统一 `hasOwn`。
- 固定对象里 `toLocaleString`、`toString`、`valueOf`、`hasOwnProperty`、`isPrototypeOf`、`propertyIsEnumerable` 归为未知字段并报 `SCHEMA_UNKNOWN_FIELD`；`additionalProperties:false` 真实拒绝。Dict 仍按 `propertyNames` 正则与对应值 Schema 校验，合法继承名 ID 照常通过，危险键 `__proto__`/`constructor`/`prototype` 拒绝。`required` 只查输入自有属性；null prototype 输入等价。
- 标准对照：Python `jsonschema` Draft202012Validator 与执行器在 25 个用例上一致（含 R2 原 4 项）。

### 3.3 工作包 B2 / R2-N09 / D17 · JSON Pointer

- 原始输入壳体未知字段（`pointer('', key)`）、`pack` 顶层额外字段、Dict 非法键、动态嵌套键、`deepCloneJson` 报错路径统一走 `pointer()`。
- `a~/b` 在 inspect 与 validate 均得到 `/a~0~1b`；`x/y~z` → `/x~1y~0z`；Dict 键分别验证 `ID_INVALID` 与 `SCHEMA_UNKNOWN_FIELD` 路径。根路径仍为 `''`，`sortIssues` 的稳定 path/code 排序未变。未对该字符串做硬编码。

### 3.4 工作包 C / R2-N03、N04 / D07 · 冷启动生态

- `evalInitialCondition` 拆为结构性三值求值 + 初始事实原子：`LEVEL`（≥1）、`REGION_UNLOCKED`/`CURRENT_*`（初始地区/位置/竿/线/免费饵）、`EQUIPMENT_OWNED`（初始三件）、`SPECIES_COUNT`、`STAT`（计数从 0 起）、`POSITION_DISCOVERED` 恒 false（初始选中不等于已发现）、`DISCOVERY`/`ACHIEVEMENT`/`RECORD` 恒 false、`ELIGIBLE_ATTEMPTS` 仅下界 0 成立；天气/日相/鱼体/结果保持 unknown。
- 初始可捕获性在原有重量、鱼饵偏好、普通色、活动度与物理负载检查前增加 `eligibility` 三值判断：确定为假则排除。
- 其他常规位置：`evalPotentialAtom` 只折叠对所有玩家恒真的事实（等级≥1、初始地区/装备、计数下界），其余保持 unknown；仅当结构求值确定为假（如 `NOT(ALL([]))`、`ANY([])`、矛盾合取）才判定永久不可用，`CFG02_EMPTY_POOL` 才报错。可恢复天气/日相空池保持合法。
- `ALL([])=true`、`ANY([])=false`、`NOT` 取反语义由单元用例锁定。

### 3.5 工作包 D1 / R2-N05 / D08 · 离散抽样分辨率

- `inverseCdfMinMass` 改为对数域稳定形式：`first=exp(-ln(n)/alpha)`、`last=-expm1(log1p(-1/n)/alpha)`，仍取 `min(first,last)` 与 `2^-53` 比较，未改冻结抽样公式、未加 epsilon。
- 阈值两侧：alpha=858477780502743（n=11）合法、858477780502745 非法、1073097225628430 非法；n=1、alpha=1/0.5/2/1000、极小正 alpha、9e15、接近安全整数上限区间、U=0、U=1−2⁻⁵³ 端点均有用例。
- 独立高精度：Python Decimal（100 位）复算 R2 `decimal-oracle.json`；另对边界 ±7 的 15 个 alpha 逐项比对 double 决策与精确决策，全部一致；旧的 `1-pow()` 写法在其中 8 个 alpha 上给出错误接受。

### 3.6 工作包 D2 / R2-N06 / D08 · Bounds 定义域

- `checkBounds` 改为按字段规则：`probability.activityBounds` 与 `timing.activity` 要求 min≥0 且 max>0；`speciesBounds`/`gradeBounds`/`colorBounds` 要求 min≥0；全部保留 min≤max。有限性由 Schema 数值类型（`Number.isFinite`）保证。
- `species.xp.weightMultiplier` 保持 CFG09 既有非负+有序检查。显式 0（下限或非活动通道）仍合法，未机械改为严格正。负值、倒序、合法零、正常正值均有对照用例。

### 3.7 工作包 E / R2-N07 / D09 · 时间阶段可完成性

- 新增 `requiredWorkMicro` = `BigInt(round(clamp(baseMs,minWorkMs,maxWorkMs)*1e6))`，与文档 16 §4 的 `required = round(clamp(...)*1e6)` 一致；正常速度 `rate=1e6`，完成条件 `required ≤ maxActiveMs*1e6`（等价于 `ceilDiv(required,1e6) ≤ maxActiveMs`）。
- 三类非等待阶段按可静态证明的上界检查：cast 取各竿 × 可达位置（零敏捷缩减）的最大基础；prepare 取 `prepareMs` 最大值；fight 取各竿×线×合法位置×可达种群组合的基础收线（零敏捷）+ `fightBaseMs` 曲线在鱼种重量区间上的最大值。
- 已被静态证明永久不可满足的种群不计入 fight 上界（死种群不可能产生工作），有正反用例。
- 替代事件 `recoveryMs` 必须为正、落在 `fight` 工作区间内、且在 `fight.maxActiveMs` 内可完成（文档 18 §5）。
- 不把 `maxWorkMs > maxActiveMs` 一律判非法；只有实际基础工作经限幅后仍超硬时限才报 `CFG04_STAGE_WORK`。等待阶段无量纲规则（`minWorkMs=maxWorkMs=0`）未改。

### 3.8 工作包 E2 · 历史夹具时间单位

共同夹具 `tests/backend/be-001/config-fixtures.ts` 修正为毫秒语义，原始 R1/R2 脚本与证据保持原样：

| 字段 | 修正前 | 修正后 | 依据 |
|---|---|---|---|
| `timing.cast.minWorkMs` | 100000 | 100 | 毫秒；上限 5000 |
| `timing.cast.maxWorkMs` | 5000000 | 5000 | 同上 |
| `timing.fight.minWorkMs` | 100000 | 1 | 毫秒；上限 60000 |
| `timing.fight.maxWorkMs` | 100000000 | 60000 | 同上 |
| `timing.prepare.minWorkMs` | 100000 | 100 | 毫秒；上限 5000 |
| `timing.prepare.maxWorkMs` | 5000000 | 5000 | 同上 |

`minRealMs`/`maxActiveMs` 未变。修正只作用于测试样本与隔离执行副本，生产校验未放宽；针对时间约束的负例仍真实失败。

### 3.9 工作包 F / R2-N08 / D10 · 临时种群完整引用

- TEMP_POPULATION 现在校验：`modifier.regionId` 存在、与所属环境事件 `event.regionId` 一致；内嵌种群 `positionId` 存在且所属地区等于 `modifier.regionId`；`speciesId`、`environmentProfileId` 存在；水域类型一致；`id` 全局唯一（含与普通种群冲突）；同一位置同一鱼种不得与普通种群或另一临时种群重复定义（文档 16 §5 步骤 1）；权重、`gradeMultipliers`、`colorMultipliers` 非负；`eligibility` 走既有条件作用域/预算检查。
- 未重新设计 `stackGroup` 运行时互斥，未新增运行时条件引擎。

### 3.10 工作包 B3 / R2-N10 / D04 · 实验映射入口隔离

- `runConfigValidation` 与 `ValidationOptions`/`ValidationRun` 从导出面收回（现为模块私有）。
- 执行层对 `usage === 'RELEASE'` 强制 `resolveFormalLegacyRuleset`，忽略任何注入映射（即使未来内部调用方误传）。
- `validateConfigForTesting` 保留为明确的非 RELEASE 测试入口，RELEASE 直接返回 `USAGE_INVALID`；夹具映射经自有属性表查表。
- 交付物核验：`dist/index.js`、`dist/index.d.ts`、`dist/config-api.d.ts` 均不含 `runConfigValidation`/`ValidationOptions`；`package.json` 仅暴露 `"."`；运行时导出为 `undefined`。`validateManifestConsistency` 仍公开，但它只产出诊断、不签发快照，无注册路径可绕过（`register` 始终以自身 usage 重新 `validateConfig`）。

## 4. 关键判断与未扩大规则

- 未改变冻结抽样公式：即使 `alpha=858477780502745` 时 double 采样在 U=1−2⁻⁵³ 仍落入末档（精确跨度已低于 2⁻⁵³），仍按精确判据拒绝，并单独留证（`resolution-conflict.json`）。
- 未把未知条件默认当 true：`evalPotentialAtom` 对状态相关叶子一律 unknown，只有结构恒假才排除。
- 未新增与冻结规则无关的限制：活动度 Bounds 的正性是等待速率的前提（文档 16 §5 步骤 6）；`recoveryMs` 区间来自文档 18 §5；临时种群重叠来自文档 16 §5 步骤 1。
- 未实现运行时条件引擎、随机引擎、IF-002 或 BE-002 内容。

## 5. 交付状态

- 未 commit / push / merge；固定候选未移动；远程 `dev` 未改。
- 全部成果保留在工作区 `E:\idle-fishing-be001-rework02`。
- 测试与证据见 `TEST_REPORT.md`、`INVARIANT_VERIFICATION.md`、`EVIDENCE_MANIFEST.sha256`。
