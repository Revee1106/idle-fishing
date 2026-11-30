 BE-001-R3 源码差异与缺陷审查

本轮仅审查候选 `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc` 相对唯一父提交 `0e21bdf934c0ac74e6d93934496405bbf4d9970b` 的实际源码变更及其直接关联不变量：

- `packages/game-config/src/config-api.ts`
- `packages/game-config/src/json-schema.ts`
- `packages/game-config/src/semantics.ts`
- `packages/game-config/src/util.ts`
- `tests/backend/be-001/config-fixtures.ts`
- `tests/backend/be-001/rework02-invariants.test.ts`

所有可复现反例均通过 `evidence/r3-audit.mjs` 与 `evidence/r3-oracle.py` 在正式编译产物 `packages/game-config/dist/index.js` 上实测验证，原始输出见 `evidence/r3-audit.log`、`evidence/r3-audit-results.json`、`evidence/r3-oracle.log`、`evidence/r3-oracle-results.json`。

---

## 1. 本轮检出缺陷（3 项 P1 阻塞 + 1 项 P2）

### R3-N01 · P1（阻塞） · 关联 D07 / D09（R2-N04 / R2-N07）

- **正式规则依据**：
  - `docs/interfaces/contracts.ts:24-29`：`Cmp = 'EQ'|'GTE'|'LTE'`，`Condition` 包含 `{type:'NOT';child:Condition}` 与 `{type:'STAT';key:StatKey;cmp:Cmp;value:Nat}`；`Cmp` 不含 `GT`，表达 `stat > N` 必须使用 `NOT(STAT(key, 'LTE', N))`。
  - `docs/interfaces/18-状态机与结算事务接口.md` §1、§9.2：全部统计计数从 0 起步并随游玩单调递增；`NOT` 对子条件取反。
  - `docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG02（常规位置无永久空池，合法进度门控位置有效）、§4 与 §10.3 CFG04（非等待阶段全部允许基础工作须在正常速度 `maxActiveMs` 内完成）。
- **具体源码位置**：`packages/game-config/src/semantics.ts:843-849`（`evalPotentialAtom`）。
  ```ts
  case 'STAT': {
    const stat = node as { cmp: string; value: string };
    if (stat.cmp === 'LTE') return true;
    return stat.cmp === 'GTE' && stat.value === '0' ? true : 'unknown';
  }
  ```
  `evalPotentialAtom` 仅服务于 `isPermanentlyUnsatisfiable`（`evalPotentialCondition(...) === false`）。在三值逻辑下，原子仅在“**所有可达状态都恒真**”时才允许折叠为 `true`；作者将“初态 `0 <= v` 成立”误当成“全域恒真”，把所有 `STAT(..., 'LTE', v)` 折叠为 `true`。一旦计数增长超过 `v`，`STAT(..., 'LTE', v)` 即变为 `false`，其否定 `NOT(STAT(..., 'LTE', v))` 为真实可达条件，却被三值求值折叠为 `NOT(true) === false`（永久不可满足）。
- **可运行最小反例**：
  1. `R3-STAT-LTE-NOT-EMPTY-POOL` / `R3-STAT-LTE-NOT-ZERO-EMPTY-POOL`：在非初始启用位置 `position.lake.dock` 配置唯一种群，其 `eligibility` 为 `{ type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '5' } }`（或 `'0'`，表示作钓超过 5 次 / 至少 1 次）。
  2. `R3-STAT-LTE-FIGHT-BYPASS`：将 `timing.fight.maxWorkMs = 500000`（`maxActiveMs = 60000`），在初始位置增加鱼种 `species.heavy`（`fightBaseMs = 500000ms`），其种群 `eligibility` 为 `{ type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '0' } }`（第 2 次作钓即生效）。
- **实际结果**：
  1. 反例 1 返回 `ok: false`，报错 `CFG02_EMPTY_POOL@/config/positions/position.lake.dock`。
  2. 反例 2 返回 `ok: true`（`issues: []`），500 秒对抗工作量在 `RELEASE` 场景下顺利通过校验。
- **预期结果**：
  1. 反例 1 为合法配置，应返回 `ok: true`。
  2. 反例 2 为不可完成对抗配置，应返回 `ok: false` 并报 `CFG04_STAGE_WORK@/config/timing/fight`。
- **实际影响**：一方面错误拒绝所有使用 `NOT(STAT(..., 'LTE', N))` 表达 `stat > N` 进度门控的合法钓位；另一方面允许可达重型鱼种（含常规种群与临时种群）在 `maxFightBaseMs` 中被误剔除，绕过 CFG04 阶段可完成性硬约束。
- **建议整改范围**：修改 `packages/game-config/src/semantics.ts:843-849`，移除 `if (stat.cmp === 'LTE') return true;`（仅保留 `stat.cmp === 'GTE' && stat.value === '0' ? true : 'unknown'`）；补充 `NOT(STAT LTE)` 在 CFG02 与 CFG04 两条路径上的正向/负向单元测试。

---

### R3-N02 · P1（阻塞） · 关联 D09（R2-N07）

- **正式规则依据**：
  - `docs/interfaces/contracts.ts:39`：`Piecewise { points: { x: number; y: number }[] } // linear interpolation, clamp endpoints`。
  - `docs/interfaces/16-核心计算与配置接口.md` §1（`lerpCurve`：`x小于首点取首y，大于末点取末y；中间两点线性插值；x严格递增且非空`）、§6（`fightBaseMs` 使用整数克 `Piecewise` 线性插值）、§4 与 §10.3 CFG04（非等待阶段全部允许基础工作须在正常速度 `maxActiveMs` 内完成）。
- **具体源码位置**：`packages/game-config/src/semantics.ts:1210-1224`（`maxPiecewiseYInRange`）。
  ```ts
  const lo = Math.max(minX, points[0]!.x);
  const hi = Math.min(maxX, points[points.length - 1]!.x);
  if (!(lo <= hi)) return 0;
  ```
  当曲线全部控制点都在 `minX` 左侧（例如合法单点常量曲线 `[{ x: 1, y: 500000 }]`）或全部在 `maxX` 右侧（例如 `[{ x: 500, y: 500000 }]`）时，`lo > hi`，函数直接返回 `0`，而不是按 `lerpCurve` 端点夹取规则返回 `500000`。
- **可运行最小反例**：
  1. `R3-FIGHT-CURVE-BELOW-MINX`：设 `timing.fight.maxWorkMs = 500000`（`maxActiveMs = 60000`），将 `species.carp`（`minWeightG=50, maxWeightG=199`）的 `combat.fightBaseMs.points` 改为合法单点常量曲线 `[{ x: 1, y: 500000 }]`。
  2. `R3-FIGHT-CURVE-ABOVE-MAXX`：同上，改为 `[{ x: 500, y: 500000 }]`。
- **实际结果**：两例均返回 `ok: true`（`issues: []`）。`species.carp` 每一个合法重量（50g～199g）按冻结 `lerpCurve` 实际 `fightBaseMs` 均为 `500000ms`（远超 `60000ms`），却在 `RELEASE` 校验中放行。
- **预期结果**：两例均应返回 `ok: false`，报 `CFG04_STAGE_WORK@/config/timing/fight`。
- **实际影响**：任何使用单点常量 `fightBaseMs` 曲线，或曲线定义域与物种克重区间不重叠的物种，都会完全绕过 fight 阶段正常速度可完成性检查。
- **建议整改范围**：修改 `packages/game-config/src/semantics.ts:1210-1224`，直接在 `[minX, maxX]` 上评估 `Math.max(piecewiseYAt(points, minX), piecewiseYAt(points, maxX))`，再遍历满足 `point.x >= minX && point.x <= maxX` 的内部控制点取最大值；补充单点曲线低于 `minWeightG` 与高于 `maxWeightG` 两组负向用例。

---

### R3-N03 · P1（阻塞） · 关联 D05（R2-N02）

- **正式规则依据**：
  - `docs/interfaces/contracts.ts:64`：`EventDef` 联合包含 `{ id: Id; category: 'EXTRA' | 'DISCOVERY'; trigger: 'AFTER_SETTLEMENT'; ... }`。
  - `docs/interfaces/16-核心计算与配置接口.md` §10.3：`必须编写运行时 JSON Schema：每种 discriminated union 使用 oneOf+const`，运行时执行器须与已发布 Draft 2020-12 Schema 一致。
  - `packages/game-config/src/schema.ts:324-327`：`EventDefBranch` 的 `EXTRA` 与 `DISCOVERY` 两个分支均声明了第二个常量字段 `trigger: { const: 'AFTER_SETTLEMENT' }`，且 `EXTRA` 排在 `DISCOVERY` 之前。
- **具体源码位置**：`packages/game-config/src/json-schema.ts:328-341`（`selectBranchByConst`，本轮修改了第 335 行）。
  ```ts
  for (const branch of branches) {
    const resolved = this.resolve(branch);
    const properties = (resolved.properties ?? {}) as Record<string, JsonSchema>;
    for (const [key, propertySchema] of Object.entries(properties)) {
      const property = this.resolve(propertySchema);
      if (hasOwn(property, 'const') && Object.prototype.hasOwnProperty.call(value, key)) {
        if (deepEqual(property.const, value[key])) return branch;
      }
    }
  }
  ```
  当一个分支声明了多个 `const` 字段时，循环在内层只要遇到**任意一个** `const` 字段匹配就立即 `return branch`。对任何合法 `DISCOVERY` 事件，`EXTRA` 分支先检查 `category`（`'EXTRA' !== 'DISCOVERY'`），随后继续检查 `trigger`（`'AFTER_SETTLEMENT' === 'AFTER_SETTLEMENT'`）即命中并返回 `EXTRA` 分支，导致后续 `walk(EXTRA, value)` 必报 `SCHEMA_CONST: must equal EXTRA`。
- **可运行最小反例**：
  - `r3-event-discovery-valid` / `R3-EVENT-DISCOVERY-VALID`：在合法基础配置中新增合法奖励 `reward.disc` 与合法 `DISCOVERY` 事件 `{ id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: { type: 'ALL', children: [] }, chance: 0.1, rewardId: 'reward.disc' }`。
- **实际结果**：
  - Python `jsonschema.Draft202012Validator` 判定 **`True`（合法）**。
  - 候选 `validateGameConfigShape` 与 `validateConfig(..., 'RELEASE')` 均返回 **`False`（非法）**，报错 `SCHEMA_CONST@/config/events/event.disc/category: must equal EXTRA`。
- **预期结果**：`validateGameConfigShape` 与 `validateConfig` 均应判定合法（`ok: true`），与标准 Draft 2020-12 Schema 一致。
- **实际影响**：游戏核心事件类型之一的 `DISCOVERY` 事件 **100% 无法通过配置校验**，直接破坏 Schema 执行一致性与后续探索事件配置能力。
- **建议整改范围**：修改 `packages/game-config/src/json-schema.ts:328-341`，`selectBranchByConst` 须要求候选分支至少含有一个自有 `const` 属性且**该分支所有自有 `const` 属性全部存在于 `value` 且逐一 `deepEqual`**；仅当恰好唯一命中一个分支时走快速路径，否则回退标准 `oneOf` 逐分支评估。将全部 5 类 `EventDef`（含 `DISCOVERY`）加入标准 Schema 对照与回归单测。

---

### R3-N04 · P2 · 关联 D08（R2-N06）

- **正式规则依据**：
  - `docs/interfaces/16-核心计算与配置接口.md` §5（M04 步骤 2–5）：环境通道乘积在非显式 0 时按 `speciesBounds` / `gradeBounds` / `colorBounds` 夹取；步骤 5 明确要求 `normal保持正权，禁止0或被环境禁止`。
  - `docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG02（初始位置至少一种可捕获普通鱼、常规位置无永久空池）、CFG03（`normal` 色保持正权）。
- **具体源码位置**：`packages/game-config/src/semantics.ts:1027-1029`。
  ```ts
  checkBounds(probability.speciesBounds, '/config/probability/speciesBounds', issues, { minNonNegative: true });
  checkBounds(probability.gradeBounds, '/config/probability/gradeBounds', issues, { minNonNegative: true });
  checkBounds(probability.colorBounds, '/config/probability/colorBounds', issues, { minNonNegative: true });
  ```
- **可运行最小反例**：
  - `R3-PROBE-SPECIES-BOUNDS-ZERO`：`config.probability.speciesBounds = { min: 0, max: 0 }`。
  - `R3-PROBE-GRADE-BOUNDS-ZERO`：`config.probability.gradeBounds = { min: 0, max: 0 }`。
  - `R3-PROBE-COLOR-BOUNDS-ZERO`：`config.probability.colorBounds = { min: 0, max: 0 }`。
- **实际结果**：三例均返回 `ok: true`（`issues: []`）。
- **预期结果**：三例均应返回 `ok: false`（报 `CFG03_BOUNDS`）；同时保持 `{ min: 0, max: 2 }`（合法显式零下限且正上限）返回 `ok: true`。
- **实际影响**：当任一通道 bounds 为 `{ min: 0, max: 0 }` 时，即使所有基础权重与环境因子均为正，M04 `clamp(x, 0, 0)` 仍会把全游戏所有鱼种权重、所有重量档权重或 `normal` 体色权重强制清零，造成全局永久空池或违反 `normal` 正权不变量。
- **建议整改范围**：在 `packages/game-config/src/semantics.ts:1027-1029` 为三个通道追加 `maxPositive: true`（保留 `minNonNegative: true`，不把下限改为严格正数），补充 `{ min: 0, max: 0 }` 拒绝与 `{ min: 0, max: 2 }` 接受的对照用例。

---

## 2. 已确认关闭模块的源码核验结论

- **`config-api.ts`（R2-N01 / N09 / N10）**：
  - `freezeSnapshot` 对 `deepCloneJson(pack)` 结果及外层 `{ manifest, config, issues }` 均执行 `deepFreeze`；`validateConfig`、`validateConfigForTesting` 与 `ConfigVersionResolver.register`（首次及幂等）全部复用同一冻结包装，外部无法替换任何顶层或嵌套字段。
  - `checkShell` 未知字段与 `pack` 顶层未知字段均改为 `pointer()` 转义。
  - `runConfigValidation`、`ValidationOptions`、`ValidationRun` 降为模块私有；`usage === 'RELEASE'` 在内部执行层强制绑定 `resolveFormalLegacyRuleset`；`validateManifestConsistency` 仅输出诊断且无法绕过 `register` 的 `validateConfig` 重检。
- **`util.ts`（R2-N09）**：`deepCloneJson` 错误路径全部改用 `pointer()`；`hasOwn`、`isForbiddenKey`、`deepFreeze` 实现无副作用。
- **`semantics.ts` 已闭合部分（R2-N03 / N05 / N08）**：
  - `evalInitialAtom` 与文档 18 §1 初始化事实一致，`POSITION_DISCOVERED` 恒 `false`。
  - `inverseCdfMinMass` 采用对数域 `Math.exp(-Math.log(n) / alpha)` 与 `-Math.expm1(Math.log1p(-1 / n) / alpha)`，在直接调用 `dist/index.js` 的 34 项高精度样本上 100% 匹配 100 位 Decimal。
  - `TEMP_POPULATION` 完整校验外层 `modifier.regionId`、与事件一致、内嵌位置归属、物种/环境/水域、ID 唯一、同位置同鱼种不重叠与内嵌条件作用域，且不误禁合法共享 `stackGroup`。

## 3. 非阻塞观察项（不作为 REWORK 阻断）

1. **`maxFightBaseMs` 物理超载注释与过滤依据（`semantics.ts:1292-1295`）**：
   - `if (!physicsOk(species, species.minWeightG, rod, line)) continue;` 不会错误排除任何**实际上可捕获**的鱼（物理负载随重量单调非减，最轻克超载则全区间均物理不可捕获）。
   - 但源码注释称“can never enter FIGHTING and adds no work”与文档 16 §7 / 文档 18 §5 不尽一致：物理超载的鱼仍会进入 `FIGHTING` 并在 `sustainProgress * totalWork` 或 `burstProgress * totalWork` 节点触发 `LINE_PHYSICAL`/`ROD_PHYSICAL` 失败。建议后续顺手修正注释，或由设计方在 IF-002 明确物理必败路径是否需按 `sustainProgress`/`burstProgress` 检查完成时间。
2. **`INVARIANT_VERIFICATION.md` 措辞与实现细节**：第 69 行写“初始位置至少存在一种‘确定为可满足’的合法普通鱼”，实际 `semantics.ts:930` 采用 `evalInitialCondition(...) === false` 排除（从而允许 `WEATHER`/`DAY_PHASE` 为 `'unknown'` 的可恢复临时空池，符合文档 16 CFG02 及 R2 要求）。建议在报告中表述为“非初始不可满足（排除确定为假，保留动态天气/日相可恢复性）”。
3. **`threshold-neighborhood.mjs` 独立性说明**：该脚本直接复写了 2 行对数域公式而未直接导入 `dist/index.js` `validateConfig`（其配对脚本 `threshold-neighborhood.py` 使用了真正独立的 100 位 Decimal）。本轮 R3 已由 `r3-audit.mjs` + `r3-oracle.py` 补足直接调用 `dist/index.js` `validateConfig` 的 34 组端到端高精度验证，结果全部一致。
4. **`IMPLEMENTATION_REPORT.md` 行数统计偏差**：公司 LLM 冻结报告已记录其第 28 行 `+339/-41` 相对实际 `git diff --stat`（5 文件 `+355/-42`）略有滞后，且未单列 `SELF_REVIEW.md`（自审内容位于 `ACCEPTANCE_CHECKLIST.md`）；均不影响技术实质。
