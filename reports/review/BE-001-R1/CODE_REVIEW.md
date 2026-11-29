# BE-001-R1 独立代码审查报告（CODE_REVIEW）

- **审核对象**：`candidate/be-001` (`9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`)，父提交 `250f377f9df3ce8d1a4312f097268a51f61965ec`，设计基线 `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`
- **审核方式**：全量逐文件静态审查 + 针对编译产物 `packages/contracts/dist/`、`packages/game-config/dist/index.js` 的独立对抗执行验证

---

## 1. 模块与文件级审查总览

### 1.1 工作包 A：`packages/contracts/`（结论：**PASS，0 缺陷**）

| 文件 | 审查结论 | 说明 |
|---|---|---|
| `packages/contracts/src/index.ts` | PASS | 与冻结 `docs/interfaces/contracts.ts` 逐字节一致（LF SHA-256 `443477d3b1692775c3f9f3925d403e8b0eb434978f59ed9f18846efb9f8bc43a`），172 个 `export type`/`export interface`，零业务实现、零导入 |
| `packages/contracts/package.json` | PASS | 单一 `exports["."]`（`types: ./dist/index.d.ts`, `import: ./dist/index.js`），无外部依赖、无业务模块依赖 |
| `packages/contracts/tsconfig.json` | PASS | 继承 `tsconfig.base.json`，独立编译输出 `dist/index.js`（仅 `export {};`）与 `dist/index.d.ts`（172 声明） |
| `tests/backend/be-001/contracts-*.ts/.mts` | PASS | WP-A 自身消费者仅引用约 48 个核心类型；审核方已补充独立脚本 `evidence/10-wpa-172-consumer-probe.mjs` 验证全部 172/172 声明在 `NodeNext` + `Bundler` (`types: []`) 下严格编译通过 |

### 1.2 工作包 B：`packages/game-config/`（结论：**REWORK，17 项缺陷**）

| 文件 | 行数 | 审查结论 | 关联缺陷 |
|---|---:|---|---|
| `packages/game-config/package.json` & `tsconfig.json` | 29 / 9 | PASS | 仅依赖 `@idle-fishing/contracts`，无平台/Node IO 依赖，纯 TS 编出 ESM + `.d.ts` |
| `packages/game-config/src/index.ts` | 17 | PASS | 汇总导出子模块，无副作用 |
| `packages/game-config/src/sha256.ts` | 115 | PASS | 纯 TS SHA-256 与 UTF-8 编码实现准确，经独立 `node:crypto` 与特殊字符/Emoji 验证一致 |
| `packages/game-config/src/strict-json.ts` | 150 | PASS | 递归下降严格 JSON 解析器在构对象前拦截重复键（含 Unicode 转义重复键）、RFC 6901 指针转义、尾随字符、非法数/控制字符 |
| `packages/game-config/src/util.ts` | 147 | FAIL | `BE001-R1-D05` (`isPlainObject`), `BE001-R1-D14` (`ID_PATTERN`), `BE001-R1-D17` (`FORBIDDEN_KEYS` 可变) |
| `packages/game-config/src/canonical.ts` | 100 | FAIL | `BE001-R1-D02` (稀疏数组 `.map()` 输出非法 JSON；`-0` 抛出未捕获异常向上透传) |
| `packages/game-config/src/schema.ts` | 744 | FAIL | `BE001-R1-D02` (漏检 `-0`、`.forEach` 跳过稀疏数组空槽), `BE001-R1-D05` (自定义 AST 非标准 JSON Schema), `BE001-R1-D09` (部分物理/数值域过松) |
| `packages/game-config/src/config-api.ts` | 135 | FAIL | `BE001-R1-D02` (未捕获序列化/校验异常), `BE001-R1-D05` (`parseRaw` 未禁止顶层与 `pack` 额外键) |
| `packages/game-config/src/manifest.ts` | 221 | FAIL | `BE001-R1-D04` (夹具映射在 RELEASE 放行且运行时可变), `BE001-R1-D13` (`versionKey` 用 `\|` 拼接) |
| `packages/game-config/src/version-resolver.ts` | 88 | FAIL | `BE001-R1-D01` (未校验篡改包/RELEASE 漏检 `config.experiment`/保留可变引用), `BE001-R1-D03` (历史注册与幂等重注册覆盖 `current()`) |
| `packages/game-config/src/semantics.ts` | 1016 | FAIL | `BE001-R1-D06` ~ `BE001-R1-D12`, `BE001-R1-D15`, `BE001-R1-D16`, `BE001-R1-D17` |

### 1.3 架构边界与依赖方向审查（结论：**PASS**）

- 依赖方向检查：`packages/contracts` 零依赖；`packages/game-config` 仅依赖 `@idle-fishing/contracts`；未反向依赖 `game-core`/`game-application`/`game-client`/`simulator`。
- 禁止引用静态扫描（`evidence/10-wpa-172-consumer-probe.log`）：`packages/contracts/src/` 与 `packages/game-config/src/` 中 `node:*`、`require(`、`wx.`、`cc.`、`Date`、`Math.random`、`process`/`Buffer` 命中数均为 `0`。
- 提前越界检查：未提前实现 IF-002 八模型计算、状态机、存档仓储或应用层事务。

---

## 2. 缺陷详情台账（共 17 项：2 P0 / 10 P1 / 4 P2 / 1 P3）

---

### `BE001-R1-D01` [P0] `ConfigVersionResolver.register()` 接受未校验篡改包、在 `RELEASE` 中绕过实验隔离并保留可变引用

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.1；`reports/design/DESIGN-001/BE-001.md` §5 B2/B4/B5；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T11/T12/T15
- **源码位置**：`packages/game-config/src/version-resolver.ts:34-58`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-VER-02`)：构造普通可变对象 `{ manifest: { ..., experiment: false, contentHash: 'a'.repeat(64) }, config: { ..., experiment: true, initial: { rodId: 'rod.does.not.exist' } }, issues: [] }` 传入 `new ConfigVersionResolver('RELEASE').register(forgedPack)`，随后修改 `forgedPack.config.economy.minSaleGold = '999999'`。
- **预期结果**：`register()` 必须拒绝任何未经 `ConfigApi.validate` 签发/校验（或 `manifest.experiment`/`config.experiment` 为 `true`、或未冻结）的配置包，不得激活或污染 `RELEASE` 运行时快照。
- **实际结果**：`register()` 返回 `{ ok: true }`；`resolver.current().experiment` 为 `true`（`RELEASE` 实验隔离被直接绕过）；外部修改原对象后 `resolver.current().economy.minSaleGold` 变为 `'999999'`（不可变快照约束被破坏）。
- **影响**：应用层若经由未受控来源或序列化对象调用 `register()`，可将伪造/损坏/实验配置直接激活到 `RELEASE` 生产运行态，破坏配置不可变与哈希完整性安全边界。
- **最小修复建议**：
  1. 在 `config-api.ts` 内维护模块级私有 `WeakSet<ValidatedConfigPack>`（记录已由 `validateConfig` 在特定 `ConfigUsage` 下签发的不可变包，并记录其签发 `usage` 或要求 `Object.isFrozen`）；`register()` 检查签发凭证（或在未持凭证时内部重新执行 `validateConfig({ format: 'PARSED_PACK', pack }, this.usage)`）。
  2. `RELEASE` 校验同时检查 `pack.manifest.experiment || pack.config.experiment`，且检查 `manifest.version`/`contentHash` 与 `config` 一致性。
- **建议回归测试**：向 `RELEASE` `ConfigVersionResolver` 传入伪造对象、`manifest.experiment=false & config.experiment=true` 及可变未冻结对象，断言全部返回 `{ ok: false, error: { code: 'CONFIG_INVALID', ... } }` 且 `size() === 0`。

---

### `BE001-R1-D02` [P0] `-0` 输入导致 `validateConfig`/`inspectConfig` 抛出未捕获异常崩溃；稀疏数组绕过 Schema 并导致 `canonicalStringify` 输出非法 JSON

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.2、§10.3；`docs/interfaces/15-接口总则与开发交接.md` §2/§3
- **源码位置**：`packages/game-config/src/schema.ts:599-620, 635`；`packages/game-config/src/canonical.ts:36, 56`；`packages/game-config/src/config-api.ts:86-88`
- **最小复现**：
  1. `AUD-BUG-01`：`JSON_TEXT` 将 `"minWorkMs":0` 改为 `"minWorkMs":-0`，或 `PARSED_PACK` 设置 `config.timing.wait.minWorkMs = -0`，调用 `validateConfig` / `inspectConfig`。
  2. `AUD-BUG-02`：构造 `const sparse = []; sparse[1] = 'tag.x'` 赋给 `species['species.carp'].compatibilityTags`，调用 `canonicalStringify(sparse)` 与 `validateConfig(..., 'RELEASE')`。
- **预期结果**：
  1. `validateConfig`/`inspectConfig` 对任何畸形输入都应返回结构化 `ConfigValidation` / `ConfigIssue[]`，绝不抛出未捕获异常；`-0` 应在 Schema 或严格解析阶段产生明确 `ERROR` 诊断。
  2. 稀疏数组应被 `schema.ts` 拒绝（空槽视为非法元素）且 `canonicalStringify` 应检测空槽并抛出 `CanonicalJsonError`（或永不输出非法 JSON）。
- **实际结果**：
  1. `-0` 绕过 `schema.ts` 后在 `validateManifestConsistency` → `canonicalStringify` 中直接抛出未捕获 `CanonicalJsonError: negative zero is not allowed`，导致 `validateConfig` 和 `inspectConfig` 崩溃。
  2. `canonicalStringify(sparse)` 输出非法 JSON `[,"tag.x"]`（`JSON.parse` 失败）；`schema.ts:635` 的 `.forEach()` 跳过空槽，使含空洞数组的配置包在 `RELEASE` 校验中返回 `ok: true`，交付的快照 `!(0 in snapshotTags)` 为 `true`。
- **影响**：外部/历史配置或测试输入含 `-0` 直接令应用配置加载进程崩溃；稀疏数组导致规范哈希基于非法 JSON 文本计算并向核心引擎泄露 `undefined` 数组空洞。
- **最小修复建议**：
  1. `schema.ts:600` 增加 `if (Object.is(value, -0))` 检查并报 `SCHEMA_NUMBER` ERROR；`config-api.ts` 在 `validateManifestConsistency` 外增加防御性 `try/catch` 将任何 `CanonicalJsonError` 转为结构化 `ERROR` 诊断。
  2. `schema.ts:635` 与 `canonical.ts:56`、`util.ts:109` 改用 `for (let i = 0; i < value.length; i += 1)` 显式检查 `!(i in value)`，在 `schema.ts` 报 `SCHEMA_TYPE` 错误、在 `canonical.ts` 抛出 `CanonicalJsonError('sparse array is not allowed')`。
- **建议回归测试**：分别以 `JSON_TEXT` `-0`、`PARSED_PACK` `-0`、`PARSED_PACK` 稀疏数组调用 `inspectConfig` 与 `validateConfig`，断言不抛异常且返回 `ok: false` 携带明确 JSON Pointer 错误；断言 `canonicalStringify` 拒绝稀疏数组。

---

### `BE001-R1-D03` [P1] `ConfigVersionResolver.register()` 在注册历史包或幂等重注册旧包时无条件覆盖/回滚 `current()`

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.1（"`current()` 只指完成校验和受控切换的当前包"）；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T12
- **源码位置**：`packages/game-config/src/version-resolver.ts:44-57`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-VER-01`)：
  1. 先 `register(v2)` 再注册历史包 `register(v1)`；
  2. 先 `register(v1)`、再 `register(v2)`、再幂等重注册 `register(v1)`（同三元组同哈希）。
- **预期结果**：注册历史配置包或幂等重注册已存在旧版本包时，仅保证 `get(v1)` 可查，**不得**把当前激活版本 `current()` 静默切换/回滚到 `v1`；切换 `current()` 必须通过显式受控激活参数或独立激活方法（如 `register(pack, { activate?: boolean })` 或 `setCurrent(version)`）。
- **实际结果**：`version-resolver.ts:47` 和 `:56` 均无条件执行 `this.currentKey = key`，两种场景下 `current()` 均静默退回 `cfg.v0.3.1`。
- **影响**：离线跨版本恢复加载历史配置包供旧尝试结算时，会意外把新抛竿的当前激活版本回滚到历史旧版，直接破坏 11 号文档 §6 的版本切换边界。
- **最小修复建议**：区分“注册历史/可用包”与“受控切换当前激活包”（例如默认仅首次注册置为 `current`，或显式提供 `activate` 选项/受控切换方法 `activate(version)`，且幂等重注册绝不修改 `currentKey`）。
- **建议回归测试**：验证注册 `v2` 后加载历史 `v1`、`v1 -> v2 -> 幂等重注册 v1` 两种场景下 `current()` 均保持 `v2`，而 `get(v1)` 与 `get(v2)` 均可精确命中。

---

### `BE001-R1-D04` [P1] 夹具占位映射 `legacy.ruleset.v0.2` 在 `RELEASE` 场景被正式接受，且 `LEGACY_RULESET_TO_ENGINE` 运行时可变

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.1；`reports/design/DESIGN-001/BE-001.md` §5 B2/B4；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T15
- **源码位置**：`packages/game-config/src/manifest.ts:49-51, 153-168`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-LEG-01`, `AUD-LEG-02`)：
  1. 将 `experiment: false, legacyRulesetVersion: 'legacy.ruleset.v0.2'` 的配置包传入 `validateConfig(raw, 'RELEASE')`；
  2. 在运行时执行 `LEGACY_RULESET_TO_ENGINE.set('legacy.injected.attack', 'engine.v0.3')` 后校验含该 `legacyRulesetVersion` 的 `RELEASE` 包。
- **预期结果**：
  1. 尚未经设计方正式批准的夹具占位映射不得在 `RELEASE` 场景中被当作正式兼容关系接受；
  2. 映射表在运行时必须不可变（`Object.freeze` 纯只读查找或每次返回副本），绝不允许外部代码篡改全局校验逻辑。
- **实际结果**：`legacy.ruleset.v0.2` 在 `RELEASE` 中返回 `ok: true`；对导出的 `LEGACY_RULESET_TO_ENGINE` 调用 `.set()` 立即篡改全局 `RELEASE` 校验结果。
- **影响**：未获设计批准的测试占位版本标识可能泄漏进正式发布包；第三方或错误代码在运行时修改共享 Map 可全局绕过旧版兼容校验。
- **最小修复建议**：
  1. 将正式映射表与测试夹具映射隔离：正式默认表采用 `Object.freeze(Object.create(null))`（在设计方正式公布历史映射前为空表），测试场景通过显式注入参数（仅限非 `RELEASE` 或独立 `resolveLegacyRuleset` 选项）验证映射行为；
  2. 彻底移除导出可变 `Map` 实例的做法（改为冻结纯记录对象或只读查询函数）。
- **建议回归测试**：验证 `RELEASE` 下 `legacy.ruleset.v0.2` 被拒绝（`LEGACY_RULESET_UNMAPPED`），验证映射表导出对象在严格模式下任何写入操作均抛出 `TypeError`。

---

### `BE001-R1-D05` [P1] 缺少符合契约要求的标准运行时 JSON Schema 声明；`ConfigRawInput`/`ConfigPackInput` 顶层未禁止额外字段；非普通对象被误判为合法 `Dict`

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.3（"必须编写运行时 JSON Schema：每种 discriminated union 使用 `oneOf+const`；所有 object `additionalProperties=false`"）；`reports/design/DESIGN-001/BE-001.md` §5 B1
- **源码位置**：`packages/game-config/src/schema.ts:1-744`；`packages/game-config/src/config-api.ts:29-65`；`packages/game-config/src/util.ts:14-16`
- **最小复现**：
  1. 静态审查 `packages/game-config/src/schema.ts`：定义的是私有 TS AST `{ k: 'object', fields, optional }` / `{ k: 'union', field, variants }`，不存在任何标准 JSON Schema 关键字（`type`, `properties`, `required`, `additionalProperties: false`, `oneOf`, `const`, `$defs`）或可导出供工具/模拟器复用的 JSON Schema 文档；
  2. `AUD-BUG-03`：`{ format: 'PARSED_PACK', extraTopLevel: 'injected', pack: { manifest, config, extraPackField: 123 } }` 与 `{ format: 'JSON_TEXT', manifestJson, configJson, extraTopLevel: 'injected' }` 传入 `validateConfig(..., 'RELEASE')`；
  3. `AUD-BUG-04`：`pack.config.cosmetics = new Date()` 传入 `validateConfig(..., 'RELEASE')`。
- **预期结果**：
  1. 应提供符合 JSON Schema 规范（含 `type`、`properties`、`required`、`additionalProperties: false`、判别联合 `oneOf` + `const`）的正式 Schema 声明并由内置轻量化 JSON Schema 校验器驱动执行（不强制引入第三方库，但 Schema 本体必须是标准 JSON Schema 结构而非私有手写 DSL）；
  2. `ConfigRawInput` 与 `ConfigPackInput` 顶层均须严格执行 `additionalProperties: false`，拒绝任何额外字段；
  3. `isPlainObject` 仅接受原型为 `Object.prototype` 或 `null` 的纯对象，拒绝 `Date`/`Map`/`Set`/`RegExp`/类实例。
- **实际结果**：`extraTopLevel`、`extraPackField` 与 `new Date()` 在 `RELEASE` 场景下全部 `ok: true` 通过。
- **影响**：缺少标准 JSON Schema 导致无法满足正式契约的可移植/可审计校验基线要求；输入壳体与非纯对象缺口允许未预期字段和宿主对象进入校验流水线。
- **最小修复建议**：
  1. 将 `schema.ts` 中的 Schema 定义重构为标准 JSON Schema（Draft 2020-12 子集：`type`/`properties`/`required`/`additionalProperties: false`/`oneOf`/`const`/`items`/`$defs`/`$ref`）并导出 `CONFIG_MANIFEST_SCHEMA`、`GAME_CONFIG_SCHEMA`、`CONFIG_PACK_INPUT_SCHEMA`、`CONFIG_RAW_INPUT_SCHEMA`，由当前零依赖校验解释器直接解释执行；
  2. 在 `parseRaw` 中通过 `CONFIG_RAW_INPUT_SCHEMA` / `CONFIG_PACK_INPUT_SCHEMA` 严格拒绝顶层及 `pack` 未知键；
  3. 修复 `isPlainObject`：`const proto = Object.getPrototypeOf(value); return proto === Object.prototype || proto === null;`。
- **建议回归测试**：验证导出 Schema 中每个 `object` 均显式声明 `additionalProperties: false`、每个判别联合均使用 `oneOf` + `const`；验证 `ConfigRawInput`/`ConfigPackInput` 额外键及 `new Date()`/`new Map()` 均被拒绝。

---

### `BE001-R1-D06` [P1] CFG01 误杀合法的鱼线/拟饵装备奖励与保底目标

- **正式依据**：`docs/baseline-v0.2/10-数据配置结构与模型契约.md` §5/§15；`docs/interfaces/contracts.ts` L33, L61；`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG01
- **源码位置**：`packages/game-config/src/semantics.ts:419-421, 441-443`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG01-01`, `AUD-CFG01-02`, `AUD-CFG01-03`)：配置合法的 `Reward{ type: 'EQUIPMENT', equipmentId: 'line.basic' }`、`equipmentId: 'bait.reusable'` 或 `PityDef.targetEquipmentId = 'line.basic'`。
- **预期结果**：`equipmentId` / `targetEquipmentId` 指向已定义的鱼竿（`rods`）、鱼线（`lines`）或可复用拟饵（`baits` 中 `kind === 'REUSABLE'`）时应合法通过。
- **实际结果**：`semantics.ts` 硬编码仅查询 `config.rods`（`requireRef(issues, config.rods, ...)`），将合法的鱼线和可复用拟饵全部误判为 `REF_MISSING: rod "line.basic" does not exist`。
- **影响**：任何通过事件/成就/探索发放鱼线或拟饵装备奖励、或为鱼线/拟饵配置探索保底的正式配置包都将被错误阻断。
- **最小修复建议**：封装 `hasEquipmentId(config, id)` 检查 `hasOwn(config.rods, id) || hasOwn(config.lines, id) || (hasOwn(config.baits, id) && config.baits[id].kind === 'REUSABLE')`，并同步检查 `rods`/`lines`/`baits` 之间跨装备池 ID 无冲突（避免 `EQUIPMENT_OWNED` 条件与 `EQUIPMENT` 奖励歧义）。
- **建议回归测试**：补充 `Reward(EQUIPMENT)` 与 `PityDef.targetEquipmentId` 分别指向 `rod`、`line`、`REUSABLE bait` 通过、指向 `CONSUMABLE`/`FREE` 饵或不存在 ID 被拒的用例。

---

### `BE001-R1-D07` [P1] CFG02 初始可达性与基础饵闭环存在 8 项关键漏检

- **正式依据**：`docs/baseline-v0.2/05-核心计算模型.md` §2/§4.2；`docs/interfaces/16-核心计算与配置接口.md` §2/§10.3 CFG02；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T02
- **源码位置**：`packages/game-config/src/semantics.ts:515-561`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG02-01` ~ `AUD-CFG02-08`)，全部经独立封印后在 `RELEASE` 中返回 `ok: true`：
  1. `rods['rod.basic'].maxCastM = 1`（`< position.distanceM = 3`）；
  2. `lines['line.basic'].lengthM = 4`（`< hypot(3,4) / (1 - 0.1) = 5.556`）；
  3. `admission.lineReserve = 1`（有效线长恒为 0）；
  4. `baits['bait.free'].weightPreference.defaultByGrade` 全 `0`；
  5. 初始种群仅启用 `RECORD`（161–199g），`sustainN=60, burstExtraN=20`，在 `RECORD.minG=161g` 处峰值拉力 `112.7N > 100N`，但代码错误地用 `species.minWeightG=50g` 计算拉力误判为可捕；
  6. 初始种群 `colorMultipliers.normal = 0`；
  7. `baits['bait.free'].attraction = 0`；
  8. 初始地区 `unlockCondition = { type: 'LEVEL', min: '99' }`。
- **预期结果**：以上 8 种导致新手首竿无法抛竿、无法抽鱼、除零或永远无法捕获的坏配置必须在 CFG02 中全部拦截。
- **实际结果**：全部漏检，`validateConfig(..., 'RELEASE')` 返回 `ok: true`。
- **影响**：损坏的初始经济/新手引导配置可直接通过发布校验，导致新玩家开局即卡死（无法抛竿、永久空竿或必断线）。
- **最小修复建议**：
  1. 强制校验 `admission.lineReserve < 1`；
  2. 按 doc 16 §2 公式校验初始 `(rod, line, position)` 满足 `distanceM <= rod.maxCastM`、`depthM <= rod.maxDepthM`、`Math.hypot(distanceM, depthM) <= line.lengthM * (1 - lineReserve)`；
  3. 校验初始 `bait.free.attraction > 0`，且初始地区/竿/线/免费饵的 `unlockCondition`/`useCondition` 在初始玩家状态下可静态满足（如空 `ALL` 或不高于初始等级/资源）；
  4. 计算初始位置初始免费饵可捕获鱼种时，遍历所有实际有效权重 `> 0` 的重量等级（综合 `band.baseWeight`、`population.gradeMultipliers`、`bait.weightPreference`）与有效正权体色（综合 `color.baseWeight`、`population.colorMultipliers`），并在**实际有效等级的最小克重 `band.minG`** 处校验物理拉力 `<= min(rod.capacityN, line.capacityN)`。
- **建议回归测试**：将 `AUD-CFG02-01` ~ `AUD-CFG02-08` 全部纳入正式负例测试，且均验证正确 JSON Pointer 与错误码。

---

### `BE001-R1-D08` [P1] CFG03 缺失 `2^-53` 离散分辨率校验及 `stealthMaxLoss < 1` / `Bounds` / 嵌套负权重 / 负基值漏检

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §5（`stealthMaxLoss < 1`）、§6（离散抽样每个整数区间逆 CDF 跨度至少 `2^-53`）、§10.3 CFG03；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T03
- **源码位置**：`packages/game-config/src/semantics.ts:563-631`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG03-01` ~ `AUD-CFG03-07`)：
  1. `probability.stealthMaxLoss = 1`；
  2. `probability.speciesBounds = { min: 2, max: 0.5 }`；
  3. `bait.consumable.speciesPreference.byRegionSpecies = { 'region.pond': { 'species.carp': -5 } }`；
  4. `bait.consumable.weightPreference.bySpeciesGrade = { 'species.carp': { TINY: -2 } }`；
  5. `bands[0].shapeAlpha = 1000`（`minG=50, maxG=60` 时首区间逆 CDF 跨度远小于 `2^-53`）；
  6. `species.baseActivity = -1`；
  7. 次种群 `population.baseWeight = -5`。
- **预期结果**：全部应报 CFG03 错误并拒绝配置包。
- **实际结果**：全部在 `RELEASE` 中返回 `ok: true`。
- **影响**：`stealthMaxLoss=1` 会使高警觉鱼在 0 隐蔽线上隐蔽系数归零；`Bounds` 倒置破坏 clamp 不变量；负权重污染概率归一化；极端 `shapeAlpha` 在 IEEE-754 53 位精度下使最小/最大整数克不可达，破坏 D04/doc 16 §6 契约。
- **最小修复建议**：
  1. 校验 `probability.stealthMaxLoss < 1`；
  2. 统一校验 `activityBounds`、`speciesBounds`、`gradeBounds`、`colorBounds` 满足 `min > 0 && min <= max`；
  3. 补全 `byRegionSpecies`、`bySpeciesGrade`、`species.baseActivity > 0`、`population.baseWeight >= 0`、`population.activityMultiplier >= 0` 及 `population.gradeMultipliers`/`colorMultipliers >= 0` 检查；
  4. 按 doc 16 §6 实现离散抽样端点与边界分辨率检查：对于 `n = maxG - minG + 1 > 1`，校验相邻整数映射点逆 CDF 跨度（尤其是首段 `(1/n)^(1/alpha)` 与尾段 `1 - ((n-1)/n)^(1/alpha)`）不小于 `2^-53`（`Number.EPSILON / 2`）。
- **建议回归测试**：覆盖上述 7 个负例及合法极端边界（如 `shapeAlpha = 0.25`、`shapeAlpha = 4`、`minG === maxG` 单克区间）。

---

### `BE001-R1-D09` [P1] CFG04 装备物理参数、时间阶段下限与对抗曲线漏检

- **正式依据**：`docs/baseline-v0.2/05-核心计算模型.md` §3/§6；`docs/interfaces/16-核心计算与配置接口.md` §3/§7/§10.3 CFG04；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T04
- **源码位置**：`packages/game-config/src/schema.ts:146-176, 236-248`；`packages/game-config/src/semantics.ts:633-702`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG04-01`, `AUD-CFG04-03`, `AUD-CFG04-04`, `AUD-CFG04-05`)：
  1. `rod.special` 的 `maxCastM=-10, capacityN=0, control=-1, reelEfficiency=0`；
  2. `timing.cast.minRealMs = 0`；
  3. `combat.fightBaseMs` 与 `combat.hookDifficulty` 的 `y` 为负值；
  4. `capture.strengthGamma = 0`。
- **预期结果**：装备物理量（`maxCastM > 0`, `maxDepthM > 0`, `capacityN > 0`, `control > 0`, `reelEfficiency > 0`, `castMsPerM >= 0`, `line.lengthM > 0`, `line.capacityN > 0`, `position.distanceM >= 0`, `position.depthM >= 0`, `position.biteBaseMs > 0`, `bait.attraction > 0`, `combat.sustainN > 0`, `combat.burstExtraN >= 0`）、非对抗阶段 `minRealMs > 0`、对抗曲线 `y >= 0`（难度曲线 `y > 0`）及 `strengthGamma > 0` 均应强制校验。
- **实际结果**：以上均在 `RELEASE` 中返回 `ok: true`。
- **影响**：零/负物理参数与负对抗时长会导致后续核心引擎计算除零、`NaN`、负耗时或 0ms 死循环。
- **最小修复建议**：在 Schema 与 CFG04 中补齐上述正数/非负数及曲线 `y` 值域约束，特别校验 `cast`/`wait`/`prepare` 的 `minRealMs > 0` 且 `maxActiveMs >= minRealMs`、`position.biteBaseMs > 0`、`combat` 各曲线 `y >= 0`。
- **建议回归测试**：对 `rod`/`line`/`position`/`bait`/`combat`/`timing`/`capture` 关键正值边界补充 0 值与负值负例。

---

### `BE001-R1-D10` [P1] CFG05 `TEMP_POPULATION` 内嵌种群条件与权重完全漏检，且未校验条件作用域

- **正式依据**：`docs/baseline-v0.2/10-数据配置结构与模型契约.md` §15；`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG05；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T05
- **源码位置**：`packages/game-config/src/semantics.ts:190-204, 704-743`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG05-01`, `AUD-CFG05-02`)：
  1. 在 `event.modifiers` 中添加 `channel: 'TEMP_POPULATION'`，其内嵌 `population` 的 `baseWeight = -99`、`activityMultiplier = -1`、`eligibility = { type: 'REGION_UNLOCKED', id: 'region.does.not.exist' }`；
  2. 在 `region.lake.unlockCondition` 中写入 `{ type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 100 }`。
- **预期结果**：
  1. `TEMP_POPULATION` 内嵌 `population` 应与 `config.populations` 接受同等完整校验（ID 规范、权重非负、水域一致性、`eligibility` 条件引用/深度/节点预算）；
  2. 静态解锁/准入/商店/鱼缸等无鱼个体上下文的条件节点，不得允许 `FISH_SPECIES`、`FISH_COLOR`、`FISH_WEIGHT`、`OUTCOME` 等结算态谓词。
- **实际结果**：两项均在 `RELEASE` 中返回 `ok: true`。
- **影响**：临时洄游事件配置中的悬空引用、深度炸弹和负权重可绕过全部条件预算与语义检查；非法作用域条件会导致核心引擎求值语义未定义。
- **最小修复建议**：
  1. 在 `conditionRoots()` 中遍历所有 `events[*].modifiers[*]` 的 `TEMP_POPULATION.population.eligibility`，并复用 `PopulationDef` 校验函数检查其数值与水域一致性；
  2. 为 `conditionRoots()` 标注上下文作用域（如 `GLOBAL_STATE` vs `FISHING_CONTEXT` vs `SETTLEMENT_CONTEXT`），在非结算上下文拒绝 `FISH_*`/`OUTCOME` 谓词（精确全矩阵见 `DESIGN_ISSUES.md` `BE001-DI-03`）。
- **建议回归测试**：补充 `TEMP_POPULATION` 悬空条件引用、超预算条件、负权重用例，及 `region.unlockCondition` 使用 `FISH_WEIGHT`/`OUTCOME` 负例。

---

### `BE001-R1-D11` [P1] CFG06 天气缺失转移行、CFG07 免费饵上架与跨区重复永久装备、CFG08 广告饵补给允许拟饵/分拆限额组与无加速倍率漏检

- **正式依据**：`docs/interfaces/15-接口总则与开发交接.md` E10；`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG06/CFG07/CFG08；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T06/T07/T08
- **源码位置**：`packages/game-config/src/semantics.ts:745-772, 830-846, 895-933`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG06-01`, `AUD-CFG07-01`, `AUD-CFG07-02`, `AUD-CFG08-01`, `AUD-CFG08-02`)：
  1. **CFG06**：`weather.pond` 的 `initial` 与 `durationGameMs` 含 `clear` 与 `rain`，但 `transitions` 仅含 `clear` 行，缺失 `rain` 行；
  2. **CFG07**：`offers` 上架 `item: { kind: 'BAIT', id: 'bait.free' }`；同一 `rod.mid` 同时在全局（无 `scopeRegionId`）与 `scopeRegionId: 'region.pond'` 以不同价格上架；
  3. **CFG08**：`ads.baitSupply` 配置 `bait.reusable`（`kind: 'REUSABLE'`）以及两个不同 `quotaGroup`（`'grp.a'` 与 `'grp.b'`）；`ads.speedMultiplier = 1`。
- **预期结果**：
  1. `WeatherProfile` 中每个在 `initial`/`durationGameMs` 声明的状态都必须在 `transitions` 中有合法的出边概率行（和为 1）；
  2. `FREE` 饵不可作为商品出售；永久唯一装备（`ROD`/`LINE`/`REUSABLE BAIT`）不得通过不同 `scopeRegionId` 重复上架不同价格（相关禁用 offer 策略同步提交 `DESIGN_ISSUES.md`）；
  3. `ads.baitSupply` 仅允许高级 `CONSUMABLE` 饵且所有补给饵共享同一 `quotaGroup` 且 `dailyLimit <= 1`；`ads.speedMultiplier > 1`。
- **实际结果**：以上 5 项均在 `RELEASE` 中返回 `ok: true`。
- **影响**：天气状态机进入缺行状态后崩溃；商业/经济规则出现免费饵标价出售、永久装备双价重复售卖、广告绕过每日共享上限 1 次或 1x 无效广告权益。
- **最小修复建议**：
  1. CFG06：检查 `states` 集合中每个 `state` 均满足 `hasOwn(profile.transitions, state)`；
  2. CFG07：禁止 `offer.item.kind === 'BAIT'` 指向 `kind === 'FREE'` 饵；对永久物品（`ROD`/`LINE` 及 `REUSABLE BAIT`）以 `item.kind + item.id` 全局去重（忽略 `scopeRegionId` 差异）；
  3. CFG08：限制 `ads.baitSupply` 仅接受 `kind === 'CONSUMABLE'` 饵，检查所有条目共用同一个 `quotaGroup` 且 `dailyLimit === 1`（或 `<= 1` 且 `> 0`），并校验 `ads.speedMultiplier > 1`。
- **建议回归测试**：分别针对上述 5 项补充独立负例回归测试。

---

### `BE001-R1-D12` [P1] CFG10 `species.aquariumSpace` 漏检折线 `x` 严格递增且 `TankType.spaceUnits = "0"` 放行

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG10；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T10
- **源码位置**：`packages/game-config/src/semantics.ts:970-985`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG10-01`, `AUD-CFG10-02`)：设置 `aquariumSpace.points = [{ x: 199, y: 1 }, { x: 50, y: 5 }]`；添加 `tanks['tank.zero']` 且 `spaceUnits = '0'`。
- **预期结果**：`aquariumSpace` 必须通过 `checkPiecewise` 校验 `x` 严格递增，且 `TankType.spaceUnits` 必须 `> 0n`。
- **实际结果**：两项均在 `RELEASE` 中返回 `ok: true`。
- **影响**：无序 `x` 坐标会破坏分段线性插值；容量为 0 的鱼缸无法容纳任何鱼获。
- **最小修复建议**：在 `checkCfg10` 中对 `species.aquariumSpace` 调用 `checkPiecewise`，并校验 `BigInt(tank.spaceUnits) > 0n`。
- **建议回归测试**：补充 `aquariumSpace` `x` 逆序/重复负例及 `tank.spaceUnits = '0'` 负例。

---

### `BE001-R1-D13` [P2] `versionKey()` 使用 `|` 分隔符拼接而非 `JSON.stringify([...])`

- **正式依据**：`docs/interfaces/15-接口总则与开发交接.md` §3（"组合键使用 `JSON.stringify` 字符串数组，不允许用可能冲突的分隔符拼接"）
- **源码位置**：`packages/game-config/src/manifest.ts:107-109`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-VER-03`)：`{ schemaVersion: 1, configVersion: 'a|b', engineVersion: 'c' }` 与 `{ schemaVersion: 1, configVersion: 'a', engineVersion: 'b|c' }` 产生相同键 `'1|a|b|c'`，导致 `get()` 返回错误版本包。
- **预期结果**：使用 `JSON.stringify([String(version.schemaVersion), version.configVersion, version.engineVersion])` 彻底消除分隔符碰撞。
- **实际结果**：使用模板字符串 `` `${version.schemaVersion}|${version.configVersion}|${version.engineVersion}` ``，发生跨字段碰撞。
- **最小修复建议**：改用 `JSON.stringify([String(version.schemaVersion), version.configVersion, version.engineVersion])`。
- **建议回归测试**：单元测试断言 `versionKey({ schemaVersion: 1, configVersion: 'a|b', engineVersion: 'c' }) !== versionKey({ schemaVersion: 1, configVersion: 'a', engineVersion: 'b|c' })`。

---

### `BE001-R1-D14` [P2] 静态配置 ID 正则允许冒号 `:`，与 doc 15 §3 静态 ID 字符集规范不一致

- **正式依据**：`docs/interfaces/15-接口总则与开发交接.md` §3（静态配置 ID `[a-zA-Z0-9_.-]+`，运行时实体 ID 才使用稳定前缀加冒号）
- **源码位置**：`packages/game-config/src/util.ts:7`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-ID-01`)：静态鱼竿 ID `'rod:colon:bad'` 在 `RELEASE` 校验中通过。
- **预期结果**：静态配置 ID 正则应为 `/^[A-Za-z0-9_.-]+$/`，不包含 `:`。
- **实际结果**：`ID_PATTERN = /^[A-Za-z0-9_.:-]+$/` 允许冒号。
- **最小修复建议**：收紧 `ID_PATTERN` 为 `/^[A-Za-z0-9_.-]+$/`（若有运行时 ID 辅助函数则独立定义 `RUNTIME_ID_PATTERN`）。
- **建议回归测试**：断言 `isValidId('rod:colon:bad') === false`，并在配置校验测试中验证含 `:` 的静态 ID 被拒绝。

---

### `BE001-R1-D15` [P2] CFG03 环境因子校验在 `byDay` 与 `byWeather` 同名键时报告错误的 JSON Pointer 路径

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.3（准确 JSON Pointer 路径）
- **源码位置**：`packages/game-config/src/semantics.ts:620-622`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG03-08`)：`dayPhases` 含 `id: 'clear'` 且 `weather` 含 `'clear'`，将 `byWeather.clear.activity` 设为 `-1`（`byDay.clear.activity` 为合法 `1`）。
- **预期结果**：报错路径应为 `/config/environment/env.pond/byWeather/clear/activity`。
- **实际结果**：因 `semantics.ts:621` 写为 `hasOwn(profile.byDay, field) ? 'byDay' : 'byWeather'`，实际报错路径为 `/config/environment/env.pond/byDay/clear/activity`（指错分支）。
- **最小修复建议**：分别遍历 `Object.entries(profile.byDay)`（固定路径段 `'byDay'`）与 `Object.entries(profile.byWeather)`（固定路径段 `'byWeather'`），不要合并后再反查归属。
- **建议回归测试**：复用 `AUD-CFG03-08` 断言精确错误路径为 `/config/environment/env.pond/byWeather/clear/activity`。

---

### `BE001-R1-D16` [P2] CFG09 经济/成长/持久化数值域漏检

- **正式依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG09；`docs/interfaces/20-验收用例与开发任务拆分.md` CFG-T09
- **源码位置**：`packages/game-config/src/semantics.ts:935-968`
- **最小复现**：见 `evidence/11-wpb-adversarial-audit.mjs` (`AUD-CFG09-01`, `AUD-CFG09-02`)：`species.xp.weightMultiplier = { min: 2, max: 0.5 }`；`economy.minSaleGold = '0'`、`persistence.autoSaveIntervalMs = 0`、`persistence.checkpointMaxNodes = 0`。
- **预期结果**：`xp.weightMultiplier` 必须满足 `min > 0 && min <= max`；`economy.minSaleGold >= 1`（或明确正整数，防 0 金币售价与正收益模型冲突）、`persistence.autoSaveIntervalMs > 0`、`persistence.checkpointMaxNodes > 0`、`inventory.baitStockLimit >= 1`。
- **实际结果**：均在 `RELEASE` 中返回 `ok: true`。
- **最小修复建议**：在 `checkCfg09` 中补充 `xp.weightMultiplier` 序与正性检查、持久化正周期/正节点数检查与 `minSaleGold`/`baitStockLimit` 正性检查。
- **建议回归测试**：覆盖上述 4 项负例回归。

---

### `BE001-R1-D17` [P3] 工具层导出可变 `FORBIDDEN_KEYS` Set 且 `semantics.ts` 部分路径未统一经 `pointer()` 构造

- **正式依据**：`docs/interfaces/15-接口总则与开发交接.md` §3（RFC 6901 JSON Pointer 一致性）与模块防御性封装
- **源码位置**：`packages/game-config/src/util.ts:12`；`packages/game-config/src/semantics.ts:505, 621, 751, 804` 等
- **影响**：外部 JS 代码可调用 `FORBIDDEN_KEYS.clear()` 关闭禁用键防护；直接模板插值拼接路径不利于长期维护统一转义。
- **最小修复建议**：将 `FORBIDDEN_KEYS` 改为内部常量并仅导出纯函数 `isForbiddenKey(key: string): boolean`（或冻结数组）；`semantics.ts` 全部 JSON Pointer 统一经 `pointer(...)` 构造。
