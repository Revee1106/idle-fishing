# B-D06 冻结归档：配置侧与运行时数值量化一致性

**最终裁决：B-D06_APPROVED_FOR_FREEZE**

- 批准基线：`7815f6a958645e490a6afeb570afad9df0d3a294`（B-D06 检查点，独立审核通过）
- 采纳方案：**方案 A**（配置侧独立等价量化 + 复用 B-D04 WorkBound 认证）
- 不安排 R1 算法研究；本轮不修改生产代码
- 关联专项：BE-002-B 的 A/B 数值一致性（配置侧 vs 运行时侧）。`ISS-007`、`ISS-008`、`ISS-009` 状态不变（均未关闭），不升级 `engineVersion`
- 本文件是 B-D06 的唯一权威冻结摘要；推导、实验与复现细节见 [REPORT.md](REPORT.md)、[ANALYSIS.md](ANALYSIS.md)、[VECTORS.md](VECTORS.md)、[DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md)、[evidence/](evidence/)

> 证据边界：**142/142 为专项定点向量通过（包含预期拒绝用例）**，其中 25 条为真实现行 `ConfigApi` 验证；**推荐整改后的完整生产调用链尚未运行**。本文件中的“通过”一律指影子原型与正式原语的组合验证，**不表示生产整改已经通过**。

---

## 1. 批准基线与 D06-1～D06-6 最终裁决

| 编号 | 主题 | 最终裁决（冻结） |
|---|---|---|
| D06-1 | 初次量化 | 保留运行时 `roundMicro`/`workFromMs` 现行行为；配置侧 `requiredWorkMicro` 采用**独立但等价**实现：合法 min/max 夹取 → 有限非负检查 → `Math.round(clamped*1e6)` → 安全整数检查 → 正数舍入为零提升为 1 → `BigInt`。保留 binary64 乘法后 `Math.round` 语义；不采用任意精度有理数量化；不扩大普通动作初次量化范围 |
| D06-2 | 阶段工作校验 | 与 B-D04 WorkBound 组合：先认证全部候选路径，再合法夹取、量化、`BigInt` 正常速度预算比较。任一未认证路径直接拒绝，**不得被 `maxWorkMs` 夹取掩盖**。沿用 `CFG04_STAGE_WORK` 及原有错误路径，诊断区分 `uncertified` / `unquantizable` / `over-time`。保留 `CFG04_DURATION_ORDER` 独立校验，不重复报告 `minRealMs` 错误。预算等号合法，超过 1 micro 拒绝。保持 B-D02、B-D04 已批准规则 |
| D06-3 | 广告动作速率 | 批准在 `checkCfg08` 增加 `ads.speedMultiplier` 可量化预检：保留 `multiplier >= 1`，并检查 `Math.round(multiplier*1e6)` 为安全整数；沿用 `CFG08_AD_SPEED` 与 `/config/ads/speedMultiplier`。`actionRateMicro` 保持现有前置量化安全检查、最小 1 与 cap 处理顺序；不提前应用 cap，不改变错误优先级。新旧广告倍率不得相乘；历史已生效倍率保持锁定，跨版本装载及运行安全性纳入后续兼容验收。等待速率采用独立公式，不套用本项动作微工作量化 |
| D06-4 | 时间候选 | `completionTimeMs` 保留 `number \| null`。`null` 表示在当前工作状态及速率下不存在安全整数完成时间候选，包含**未完成且零速**与**正速率预测时间不可表示**两类。不得将 `null` 解释为永久不可达、强制结束、全局停止或无限跳时；后续调度器须考虑其他时间事件，条件变化时重新计算候选 |
| D06-5 | 整数积分、恢复与节点 | `integrateWork` 现有行为保持不变，保留防御性分支；不得限制已量化的 Nat/BigInt 工作量范围。替代事件恢复按 doc 18 使用 `BigInt(recoveryMs) * 1000000n`，前提为已通过合法整数毫秒、工作范围与正常速度预算校验；不得强制走 `workFromMs`。正常对抗先确定完整量化工作量，再执行冻结比例拆分，保持 `baseWork + extraWork = totalWork`。节点同刻顺序、首失败优先、最小成功现实时间与事务原子性纳入未来正式业务验收；未裁决的节点量化实现细节留待 M06 |
| D06-6 | 版本与性能 | B-D06 不单独升级 `engineVersion`。统一生产整改前必须明确：新旧配置校验策略、已发布历史配置包兼容性、历史 Attempt/cast.version/prepare/工作及节点快照、已生效历史广告倍率、旧引擎规则及迁移义务、BE-002-B 整体 `engineVersion` 裁决。不允许用新配置静默重算历史工作量、节点或已生成结果。完整离线结算和目标运行时性能尚未验收，保持 `NOT_RUN` |

---

## 2. D06-1 冻结内容：初次量化

### 2.1 运行时侧（不改变）

- `roundMicro`（`packages/game-core/src/math/numeric.ts:115–121`）保持：非有限或负数抛 `INVALID_ARGUMENT`；`Math.round(x*1e6)` 后非安全整数抛 `NUMERIC_LIMIT`；正数舍入为零提升为 1；结果以 `Nat`（`BigInt`）返回。
- `workFromMs`（`packages/game-core/src/time/work.ts:36–38`）保持为 `roundMicro` 的直接封装，不新增分支、不改变异常类型。

### 2.2 配置侧（冻结实现）

`packages/game-config/src/semantics.ts` 的私有 `requiredWorkMicro`（现行 `1169–1175`）改为以下**独立实现**（不 import `game-core`，不复制其异常语义，全部失败映射为配置诊断）：

```ts
// 配置侧：独立、等价于运行时 roundMicro 的量化通道
function quantizeCertifiedWork(
  certifiedBaseMs: number,                          // B-D04 WorkBound 认证后的完整路径上界
  bounds: { minWorkMs: number; maxWorkMs: number }
): { micro: bigint } | { reason: 'unquantizable' } {
  // 1. 合法 min/max 夹取
  const clamped = Math.min(bounds.maxWorkMs, Math.max(bounds.minWorkMs, certifiedBaseMs));
  // 2. 夹取值必须有限且非负
  if (!Number.isFinite(clamped) || clamped < 0) return { reason: 'unquantizable' };
  // 3. binary64 乘法后 Math.round（保留两步舍入）
  const rounded = Math.round(clamped * 1_000_000);
  // 4. 量化后的 number 必须是安全整数
  if (!Number.isSafeInteger(rounded)) return { reason: 'unquantizable' };
  // 5. 正数舍入为零提升为 1；±0 仍为 0
  const micro = rounded === 0 && clamped > 0 ? 1 : rounded;
  // 6. 转 BigInt（安全整数范围内精确）
  return { micro: BigInt(micro) };
}
```

输入前提：

1. `certifiedBaseMs` 必须来自已认证的候选路径聚合上界（B-D04 WorkBound），不能是未经认证的估计值、`Infinity` 或 `NaN`。
2. `minWorkMs`/`maxWorkMs` 必须已通过 schema 与语义校验，且 `minWorkMs <= maxWorkMs`；反序情形由 `CFG04_DURATION_ORDER` 报告，阶段工作校验不再重复判定。
3. 该函数只用于**普通动作**（CAST/PREPARE/FIGHT）的初次量化，不用于替代事件恢复。

### 2.3 冻结的数值语义

| 语义点 | 冻结结论 |
|---|---|
| 舍入路径 | `Math.round(binary64(clamped) * binary64(1e6))`，两步舍入（先乘法最近偶数，再 `Math.round` 平局向正无穷） |
| 有理数量化 | **不采用**。直接有理数 `round(x*10^6)` 与 JS 路径在半微邻点、安全整数边界附近会产生可观察差异（见 §9.2），不得替换 |
| 安全整数 | 量化结果必须 `Number.isSafeInteger`，否则 `unquantizable`；不得用截断或 `BigInt(number)` 掩盖 |
| 正数零化 | `rounded === 0 && clamped > 0` → 1 micro；`clamped === 0` 保持 0 |
| 符号零 | `-0` 在 `Nat` 层与 `0` 相同，序列化为 `"0"` |
| 量化定义域 | 仅限安全整数范围；**不扩大**普通动作初次量化的定义域（不引入超安全整数的 `number` 工作量） |
| 备选 B | 不采纳。备选 B（扩大初次量化范围）会放行当前 core 明确拒绝的配置，需另行定义乘法溢出与精确输入/乘积两套口径的优先级，改变故障与回放边界；现有大工作量可沿 `Nat` 通道精确积分，本专项没有扩大定义域的业务依据 |

---

## 3. D06-2 冻结内容：阶段工作校验与 WorkBound 组合

### 3.1 冻结的组合顺序

```
checkCfg04
  → CFG04_DURATION_ORDER（四组时长顺序，独立、字段归属不变；不重复报告 minRealMs）
  → checkStageWork（CAST / PREPARE / FIGHT 各一次）
       1) WorkBound 认证：聚合全部候选路径（B-D04 冻结构造器）
          任一未认证 → CFG04_STAGE_WORK / uncertified（不进入夹取）
       2) 合法 min/max 夹取
       3) 量化（D06-1），失败 → CFG04_STAGE_WORK / unquantizable
       4) BigInt 预算比较：required <= BigInt(maxActiveMs) * 1000000n
          超出 → CFG04_STAGE_WORK / over-time
```

- `minWorkMs > maxWorkMs` 时沿用现行守卫（`semantics.ts:1188`）直接返回，由 `CFG04_DURATION_ORDER` 承担字段级错误，避免重复报告。
- 三阶段的 base work 分别取自：`maxCastBaseMs`、`prepareMs` 的最大值、`maxFightBaseMs`（B-D02 方案 A 的完整工作保守上界）。
- 物理必败与永久不可满足路径：保持 B-D02 已批准结论——物理失败鱼仍进入 FIGHTING，其完整工作量必须计入上界；仅"永久不可满足（无任何可达路径）"排除。

### 3.2 冻结的判定与诊断

| 情形 | 结果 | 冻结诊断 |
|---|---|---|
| 全部路径认证且 required ≤ limit | 接受 | — |
| required == limit（等号） | 接受 | — |
| required == limit + 1 micro | 拒绝 | `CFG04_STAGE_WORK` / `over-time` |
| 任一候选路径未认证（含非有限上界、聚合溢出、路径反序） | 拒绝，**即使 `maxWorkMs` 很小** | `CFG04_STAGE_WORK` / `uncertified` |
| 认证值夹取后仍不可量化（如 1e18 micro） | 拒绝 | `CFG04_STAGE_WORK` / `unquantizable` |
| `minRealMs > maxActiveMs` / `minWorkMs > maxWorkMs` | 由时长顺序校验报告 | `CFG04_DURATION_ORDER`（字段归属不变） |

- 错误码、JSON pointer、`ERROR` 严重性、`ConfigApi` → `CONFIG_INVALID` 汇总路径**均不变**；`uncertified` / `unquantizable` / `over-time` 以 `makeIssue` 消息中的稳定英文标识区分，**不新增错误码**，不得改换为不同 code 或路径。
- 预算比较全部使用 `BigInt`（`required` 与 `BigInt(maxActiveMs) * 1000000n`），过程中不产生 `number` 工作量；`maxActiveMs` 已由 schema 保证为安全整数。
- 等号合法性证明：`R = 10^6`、`W` 为非负整数、`M = maxActiveMs`，则 `ceil(W/R) <= M ⇔ W <= M*R`；`W = M*R` 合法，`W = M*R + 1` 的最早完成时刻为 `M + 1`。
- 保留 B-D02、B-D04 已批准规则：B-D02 的物理失败完整工作上界（方案 A）与 B-D04 的 WorkBound 认证/控制点精确性均不因本专项改变。

---

## 4. D06-3 冻结内容：广告动作速率

### 4.1 配置预检（新增，冻结）

`checkCfg08`（`semantics.ts:1605`）在既有 `ads` 校验中增加：

```ts
// 保留既有范围检查
if (!(ads.speedMultiplier >= 1)) {
  issues.push(makeIssue('/config/ads/speedMultiplier', 'CFG08_AD_SPEED', 'speedMultiplier must be >= 1'));
} else if (!Number.isSafeInteger(Math.round(ads.speedMultiplier * 1_000_000))) {
  issues.push(makeIssue('/config/ads/speedMultiplier', 'CFG08_AD_SPEED',
    'speedMultiplier exceeds the micro quantization range'));
}
```

- 错误码沿用 `CFG08_AD_SPEED`，路径沿用 `/config/ads/speedMultiplier`，severity 仍为 `ERROR`，不新增错误码。
- 判定与运行时 `actionRateMicro` 的量化门禁同口径：`multiplier >= 1` 先行，量化安全整数检查其后；`1e10`（乘积 `1e16 > 2^53−1`）将在此被拒绝。

### 4.2 运行时原语（不改变）

`actionRateMicro`（`work.ts:46–59`）保持现有顺序：

```
有限且严格正 → Math.round(multiplier * 1e6) → 安全整数门禁（NUMERIC_LIMIT）
→ 最小 1（正数亚 micro 提升） → 可选正 Nat cap（cap 先校验为正）
```

- **不提前应用 cap**：`1e10` 与 `cap=1` 若先夹取会被饱和为 1，掩盖原输入不可量化，并改变复合非法输入的错误优先级；把任意大 `Nat` cap 先换算为 `number` 还会丢失位数。
- 错误优先级不变：`0`/负数/`NaN`/`Infinity` 先于 cap；缩放结果不安全时优先 `NUMERIC_LIMIT`，即使 cap 缺省或非法。
- 该原语允许任意正 `Nat` cap；配置侧另行保证正常速度 `1e6` 可取得（cap 域校验 `CFG04_RATE` 不变）。

### 4.3 倍率兼容（冻结要求）

1. **新旧广告倍率不得相乘**：新配置倍率与历史已生效倍率不得复合叠加。
2. **历史已生效倍率保持锁定**：已消费的广告加速时段以其生效时的倍率继续结算。
3. 跨版本装载（旧存档/旧配置包）与运行期安全性纳入后续兼容验收；本专项不新增运行时兼容代码。
4. 等待阶段按 doc 16 使用独立的无量纲纳工作需求与速率公式，不经过普通动作的 `actionRateMicro` 量化通道。`waitRate` 保留倍率上限项 `min(speedMultiplier, maxRateMicro / 1e6)`。

---

## 5. D06-4 冻结内容：时间候选

`completionTimeMs`（`work.ts:116–128`）保持 `number | null` 与现有实现：

| 输入状态 | 返回 |
|---|---|
| `required <= 0` 或 `done >= required` | `startMs`（本次起始即满足） |
| 未完成且 `rate === 0n` | `null`（零速无候选） |
| 正速率，`ceil((required−done)/rate)` 不能表示为安全整数 | `null`（预测时间不可表示） |
| 正速率，`startMs + elapsed` 超出安全整数 | `null`（同上） |
| 其余 | 安全整数毫秒 |

冻结语义：

- `null` 只表示**当前工作状态与速率下没有可用于排序的安全完成时间候选**，不是永久不可达、强制结束、全局停止或无限跳时。
- 后续调度器必须同时考虑其他时间事件（速率变化、外部节点、期限、切片末端）；条件变化时重新计算候选，并在首次完成时锁存首次完成时刻。
- 不得把 `null` 映射为结算、停机或错误码；`ConfigApi`/`CoreApi` 的 `Result` 业务失败仍按错误码传播。
- 现有类型消费者与测试（`time-work.test.ts`）对该语义的约束保持不变；本轮不改函数签名、不改错误传播。

---

## 6. D06-5 冻结内容：整数积分、恢复与节点

### 6.1 `integrateWork`（不改变）

`work.ts:78–109` 保持现行行为：

- 精确计算 `done + dt*rate`；达到阈值时夹至 `required`，余量丢弃；
- 零速不除零。工作尚未达到阈值时，`dt = 0` 不增加工作量，完成时刻为 `null`。若 `required = 0` 或 `done >= required`，即使 `dt = 0`，完成时刻仍为 `startMs`，且 `done` 夹至 `required`。
- 保留内部 `NUMERIC_LIMIT` 防御分支（`elapsedNumber` 非安全或 `> dt`），不删除、不弱化；
- **不得限制已量化 Nat/BigInt 工作量范围**：不新增 `2^53`/`2^63` 上限，不在 core 侧增加工作量上限检查。已实测 `2^53`、`2^63`、`2^200` 邻域、零速、已完成、逆序等场景。

### 6.2 替代事件恢复（冻结换算）

按 doc 18，替代事件恢复的工作量为**精确整数单位换算**：

```ts
const recoveryWork = BigInt(recoveryMs) * 1_000_000n;   // recoveryMs：schema 保证的整数毫秒
```

- 前提：`recoveryMs` 已通过合法整数毫秒、`fight` 工作范围与正常速度预算校验（`checkReplacementRecovery` 现有 `CFG04_RECOVERY_WORK` 路径不变）。
- **不得强制走 `workFromMs`**：`workFromMs(1e12)` 会抛 `NUMERIC_LIMIT`，而 `1e12 ms × 10^6 = 10^18 micro` 是合法的 `BigInt` 工作量。
- 该换算不经过 binary64 乘法与 `Math.round`，与普通动作初次量化是两条不同通道（见 §8）。

### 6.3 正常对抗的工作拆分与节点

- 正常对抗必须**先确定完整量化工作量** `totalWork`（经 D06-1 通道），再按冻结比例拆分，保持 `baseWork + extraWork = totalWork` 精确守恒。
- 不得对 `baseWork`、`extraWork` 两个微小分量分别向上提升（否则破坏守恒）；`4e-7 ms` 量级的曲线贡献只能在完整工作量确定后按比例分配。
- `progress` 的百万分数量化与 `floor(totalWork × q / 10^6)` 的同刻节点细节**留待 M06**，本专项不裁决、不扩大研究。
- 节点同刻顺序（SUSTAIN → BURST → OPERATION → STRENGTH → HOOK → COMPLETE）、首失败优先、最小成功现实时间、事务原子性纳入未来正式业务验收。
- 本项不改变节点公式、不改变 doc 16/18 的语义。

---

## 7. 冻结的保留项与不变项

| 项 | 状态 |
|---|---|
| B-D01 理论跨度认证、`2^-53` 阈值、`UNRESOLVED` 拒绝 | 保留，不因 D06-2 改变 |
| B-D02 物理失败完整工作上界（方案 A）与历史 `R2-N07` 冲突证据 | 保留；历史测试预期在生产阶段联合修订 |
| B-D03 `ratio` 精确化方向与验收向量 | 保留 |
| B-D04 WorkBound 认证构造、控制点精确命中、非有限值拒绝 | 保留；D06-2 仅消费其认证状态 |
| B-D05 抽样方案 C（`alpha === 1` BigInt 精确路径 + 冻结浮点表达式 + 最终夹取） | 保留 |
| `roundMicro` / `workFromMs` / `actionRateMicro` / `completionTimeMs` / `integrateWork` / Nat 与 BigInt 除法 | 不改变 |
| RNG 算法、种子派生、消费次数、`U53` 契约 | 不改变 |
| 等待阶段速率与工作量公式 | 独立，不套用本项量化 |
| 错误码、JSON pointer、`ERROR` 严重性、`CONFIG_INVALID` 汇总 | 不改变（D06-2/D06-3 只在既有 code 内增加诊断标识） |
| 公共契约、包间依赖、新数值类型 | 不新增、不改变 |

---

## 8. 普通动作初次量化与替代事件精确整数换算的区别

| 维度 | 普通动作初次量化（D06-1） | 替代事件恢复（D06-5） |
|---|---|---|
| 输入 | 已认证的 binary64 毫秒（可能含小数） | schema 保证的整数毫秒 `recoveryMs` |
| 运算 | 合法夹取 → `binary64 × 1e6` → `Math.round` → 安全整数检查 → 正数零化提升 | `BigInt(recoveryMs) * 1000000n`，无舍入 |
| 精度 | 两步 binary64 舍入；结果限安全整数 | 精确整数，结果可超 `2^53`（`1e12 ms → 1e18 micro`） |
| 失败 | `unquantizable` → `CFG04_STAGE_WORK` | 超范围/超预算 → `CFG04_RECOVERY_WORK` |
| 运行时入口 | `workFromMs` / `roundMicro` | 恢复模块直接使用整数乘法；**禁止**改用 `workFromMs` |
| 典型差异 | `4e-7 ms` → `1 micro`（正数零化） | `1e12 ms` → `1e18 micro`（合法、精确） |

两条通道不可互换：普通动作走 `number` 量化是因为输入来自浮点公式；替代恢复走整数换算是因为输入已是整数毫秒，且值域可超安全整数。

---

## 9. 真实配置反例、函数级反例与未实现边界

### 9.1 真实配置（25 条，正式 `ConfigApi.validate(raw, 'RELEASE')`）

| 证据 id | 构造 | 现行实际结果 | 冻结判定 |
|---|---|---|---|
| `control` | BE-001 fixture 重建摘要/contentHash | 通过 | 通过 |
| `cast-unsafe` / `prepare-unsafe` / `fight-unsafe` | 三阶段基础值 `1e12 ms`、关闭对应折减、上界 `1e12` | **通过（误收）**：配置函数得 `1e18 micro`，`workFromMs` 抛 `NUMERIC_LIMIT` | 拒绝（`unquantizable`） |
| `cast-tiny-raw` / `prepare-tiny-raw` | 直接填 `4e-7` | `SCHEMA_TYPE` | 不变（schema 仍拒绝） |
| `cast-tiny-derived` / `prepare-tiny-derived` | 合法 `1 ms` + 敏捷折减 + `minWorkMs=0`，派生 `1.00001000036265e-7 ms` | 通过；配置端量化 0，core 得 1 | 通过，量化 1 micro（与 core 一致）；静态上界仍 1 ms |
| `fight-tiny-curve` | 基础收线 ≥1 ms + `4e-7` 曲线贡献 | 通过 | 通过；完整工作量确定后按比例拆分 |
| `finite-clamp` | `reelBaseMps=1e-301` 派生 `5e304 ms` | 通过；直接乘百万溢出，按合法上限夹至 `60000 ms` 后两端均为 `6e10` | 通过（夹取后量化） |
| `cast/prepare/fight/wait-duration-order` | `minRealMs = maxActiveMs + 1` | 各一条 `CFG04_DURATION_ORDER` | 不变；阶段工作校验不重复报告 |
| `limit-equal` | required 恰等于 `maxActiveMs × 1e6` | 通过 | 通过（等号合法） |
| `limit-plus-micro` | required = limit + 1 | `CFG04_STAGE_WORK` | 拒绝（`over-time`） |
| `fractional-bound` / `unsafe-bound` | 非整数/不安全整数输入 | `SCHEMA_TYPE` / `SCHEMA_NUMBER` | 不变 |
| `large-active-budget` | 大 `maxActiveMs` | 通过 | 通过（BigInt 预算） |
| `cap-domain` | cap 域非法 | `CFG04_RATE` | 不变 |
| `ad-speed-unsafe` | `ads.speedMultiplier=1e10`、`cap=2000000` | **通过（误收）**：正式 `actionRateMicro` 抛 `NUMERIC_LIMIT` | 拒绝（`CFG08_AD_SPEED`） |
| `recovery-exact-integer` | `recoveryMs=1e12` | 通过 | 通过；精确 `1e18 micro` |
| `recovery-over-time` | 最大实际时间 −1 ms | `CFG04_RECOVERY_WORK` | 不变 |
| `physical-failure` | B-D02 物理必败样本 | 通过（现行 `maxFightBaseMs` 漏算物理必败路径，即 ISS-009 缺陷） | 拒绝（`over-time`）：完整上界 506000 ms，夹至 200000 仍超 60000 |
| `permanently-ineligible` | 无任何可达路径 | 通过 | 通过（排除；剩余上界 26000 ≤ 60000） |

> 上述“通过（误收）”与“通过”均指**现行基线**的实测结果；冻结判定是整改后的目标行为，两者不可混同。

### 9.2 函数级反例

| 输入 / 位模式 | 观测 | 说明 |
|---|---|---|
| `4e-7` | 配置端现行得 0，core `roundMicro` 得 1 | 正数零化提升缺失 |
| `0.5e-6`（`3ea0c6f7a0b5ed8d`） | 乘积 0.5 → `Math.round` = 1；两端一致 | 半微邻点 |
| `2.5e-6` 前邻点（`3ec4f8b588e368f0`） | JS 路径得 3；直接有理数舍入得 2 | **判据**：必须保留 JS 两步舍入，不得替换为有理数量化 |
| `9007199254.740991`（`4200c6f7a0b5ed8d`） | 乘积 `2^53` → 非安全；core 抛 `NUMERIC_LIMIT` | 配置必须同样拒绝（`unquantizable`） |
| `9007199254.740991` 上邻点（`4200c6f7a0b5ed8e`） | JS 路径 9007199254740994；有理数参考 9007199254740993；均非安全整数 | `BigInt(number)` 只能保留已舍入整数，不能修复 |
| `-0` / `0` | 乘积符号保留；`Nat` 层同为 0 | 序列化为 `"0"` |
| `NaN` / `±Infinity` | core：`INVALID_ARGUMENT`；个别 `number` 乘积：`Infinity` → 安全门禁 | 真实 JSON 配置无法写入这些值；WorkBound 认证先拒绝非有限上界 |
| `Infinity` 经旧配置函数夹取 | 旧实现夹成有限上限后判通过（历史 P062/P066） | 冻结后未认证路径必须拒绝，不得夹取掩盖 |

### 9.3 尚未实现的业务行为边界（不在本专项验收）

- 生产 M03 调度、FSM 首失败终止、同刻节点顺序与事务原子性。
- `progress` 百万分数量化与节点位置公式（留待 M06）。
- 24 小时完整离线结算与正式单切片。
- 历史配置包/存档装载、`cast.version`、旧 Attempt 快照续算。
- Cocos Web、微信 Android、微信 iOS 真机行为与跨运行时一致性。
- 广告倍率运行期叠加与历史锁定倍率的兼容实现。

---

## 10. 最小生产整改清单（本轮未开始，仅冻结范围）

1. `packages/game-config/src/semantics.ts`
   - 以 §2.2 六步实现替换私有 `requiredWorkMicro` 的量化体，保持私有、独立于 `game-core`；
   - `checkStageWork` 改为消费 B-D04 WorkBound 认证结果：先认证、后夹取/量化/预算比较；
   - 复用 `CFG04_STAGE_WORK`、阶段 JSON pointer 与 `ERROR` 严重性，以 `uncertified`/`unquantizable`/`over-time` 标识区分诊断；
   - 保留 `CFG04_DURATION_ORDER` 的独立校验与字段归属，不重复报告 `minRealMs`。
2. `checkCfg08` 增加 `ads.speedMultiplier` 可量化预检（§4.1），沿用 `CFG08_AD_SPEED` 与既有 pointer。
3. `game-core` 不改动：`roundMicro`、`workFromMs`、`actionRateMicro`、`completionTimeMs`、`integrateWork`、`Nat` 解析与 `BigInt` 除法保持现状；无公共契约变更、无包间新依赖、无新数值类型。
4. 正式测试补充（生产阶段执行）：
   - BE-001 配置测试：三阶段误收、合法夹取、等号/+1 micro、广告倍率、恢复边界；
   - BE-002 数学/时间测试：位模式量化、安全时间边界、切片黄金向量；
   - 与 B-D02 联合修订 `R2-N07` overloaded 历史预期。
5. 版本兼容裁决完成前不得合并；旧包/存档装载验证与统一 `engineVersion` 策略由设计负责人在统一生产整改前裁决。

---

## 11. 生产验收门禁与 `NOT_RUN` 项

### 11.1 门禁（生产整改后必须全部满足，缺一不可）

1. **配置-运行时量化一致性**：同一组输入（半微邻点、安全整数边界邻点、正数零化、非法/非有限）分别驱动 `game-config` 与 `game-core`，结果逐项一致；配置侧的“拒绝”与原语的“抛错”在语义上等价。
2. **三阶段误收修复**：`1e12 ms` 配置必须被拒（`CFG04_STAGE_WORK` / `unquantizable`），合法有限大值夹取后仍接受；等号接受，`+1 micro` 拒绝（`over-time`）。
3. **未认证不可掩盖**：未认证路径在 `maxWorkMs` 很小的配置下仍必须拒绝（`uncertified`）。
4. **广告速率**：`1e10` 配置被 `CFG08_AD_SPEED` 拒绝；`multiplier >= 1`、正常速度 `1e6` 与合法倍率通过；`actionRateMicro` 错误优先级不变。
5. **替代恢复**：`1e12 ms` 精确换算为 `1e18 micro` 并通过预算；超预算拒绝；运行路径不经过 `workFromMs`。
6. **积分与切片**：合法区间积分、首次完成时刻、连续与切片结果一致；大 `Nat`（`2^53/2^63/2^200` 邻域）不被限制。
7. **历史兼容**：旧 `cast.version`、`prepare`、工作与节点快照按旧规则续算；已发布配置包可装载或具备版本化校验/迁移方案；已生效广告倍率锁定。
8. **版本策略**：统一 `engineVersion` 裁决完成；不允许以新配置静默重算历史工作量、节点或已生成结果。
9. **性能**（目标，尚待正式测量）：24 小时离线结算 ≤200 ms（上限 500 ms）；单切片 ≤4 ms（上限 8 ms）；连续计算与切片计算结果一致。
10. **跨运行时**：Node 24.20.0 黄金向量逐位一致；Cocos Web、微信 Android、微信 iOS 真机运行同一向量包并归档原始 JSON。

### 11.2 `NOT_RUN` 项（冻结时状态）

| 项 | 状态 |
|---|---|
| 推荐整改后的完整生产调用链 | `NOT_RUN` |
| 完整 24 小时离线结算 | `NOT_RUN` |
| 正式单切片性能 | `NOT_RUN` |
| FSM / 调度器 / 事务原子性 / 节点同刻实现 | `NOT_RUN` |
| 历史配置包与旧存档装载 | `NOT_RUN` |
| Cocos Web、微信 Android、微信 iOS 真机 | `NOT_RUN` |
| `progress` 百万分数量化（M06） | `NOT_RUN`（未裁决） |
| 统一 `engineVersion` 裁决 | `NOT_RUN` |

---

## 12. 已量化 Nat 范围、`engineVersion` 与版本兼容义务

### 12.1 已量化 Nat 范围（冻结）

- 普通动作初次量化的输出上限为 `Number.MAX_SAFE_INTEGER`（`2^53 − 1`），下限 0；正数最小为 1 micro。
- 量化后转 `BigInt`；转换在安全整数范围内精确。
- 转成 `Nat`/`BigInt` 之后，**不得再施加 `2^53`/`2^63` 上限**：例如替代恢复 `1e12 ms → 1e18 micro` 合法；`integrateWork` 在 `2^200` 量级工作量上已验证。
- 阶段预算比较使用 `BigInt(maxActiveMs) * 1000000n`，不引入 `number` 中间量。

### 12.2 `engineVersion`

- **B-D06 不单独升级 `engineVersion`**。
- 理由：冻结的公式、夹取规则、RNG 算法/种子派生/消费次数均未改变；本项只是把配置侧量化收紧到与运行时一致，并补齐广告倍率预检。
- BE-002-B 整体的 `engineVersion` 裁决（含 B-D01～B-D05）必须在统一生产整改前完成。

### 12.3 版本兼容义务（统一整改前必须明确）

1. 新旧配置校验策略（是否版本化校验、是否允许旧包按旧规则装载）。
2. 已发布历史配置包的兼容性（新校验可能拒绝旧包）。
3. 历史 Attempt、`cast.version`、`prepare`、工作与节点快照的续算规则。
4. 已生效历史广告倍率的锁定与不叠加。
5. 旧引擎规则及迁移义务。
6. BE-002-B 整体 `engineVersion` 裁决。

**硬约束**：不允许用新配置静默重算历史工作量、节点或已生成结果；旧数据按旧规则续算，新数据按新规则生成，边界必须显式记录。

---

## 13. 证据状态与文件清单

### 13.1 证据状态

| 项 | 结果 |
|---|---|
| 定点向量总数 | **142/142 通过**（28 初次量化 + 29 动作速率 + 29 候选与积分 + 12 连续/切片 + 14 WorkBound + 5 历史私有函数 + 25 真实配置） |
| 预期拒绝用例 | 计入通过；期望拒绝与实际拒绝一致 |
| 真实 `ConfigApi` 验证 | **25 条**（`JSON_TEXT`/`RELEASE`，重新计算摘要与 `contentHash`） |
| 独立参考 | Python 标准库（`Fraction`、无界整数），与 JS 正式原语逐项比对 |
| 性能微基准 | Node 24.20.0 / Windows x64 10.0.19045 / i5-8600K；8 批预热、41 批计时 |
| 复现 | `./reports/design/BE-002-B/company/B-D06/evidence/run.ps1`，四步命令退出码均为 0 |
| 完整生产调用链 | `NOT_RUN`（结论不得表述为生产整改通过） |

性能摘要（均值 ns/op，仅供参考，复跑随负载变化）：`roundMicro` 77.7、`workFromMs` 79.3、`requiredWorkMicro` 现行 35.1 / 推荐 36.3、`actionRateMicro` 153.4、`completionTimeMs` 234.6、`integrateWork` 341.9、大 `Nat` 连续积分 548.3、同等工作切 32 段合计 24,119.8 ns。

### 13.2 文件清单

| 文件 | 作用 |
|---|---|
| `FREEZE.md` | 本文件：唯一权威冻结摘要（裁决、组合、诊断、兼容、门禁、证据边界） |
| `REPORT.md` | 专项报告：实际配置影响、方案 A/B、最小整改建议 |
| `ANALYSIS.md` | 推导：一次量化边界、WorkBound 组合契约、时间门禁证明 |
| `VECTORS.md` | 向量索引、复现入口与性能表 |
| `DECISIONS_REQUIRED.md` | 提交评审的六项建议（本文件已将其固化为最终裁决） |
| `evidence/SCOPE.md` | 基线、命令、变更范围与零生产修改证明 |
| `evidence/commands.json` | 四步命令与实际退出码 |
| `evidence/reference.py` / `reference.json` | Python 独立参考生成与期望值 |
| `evidence/numeric.mjs` / `numeric-out.json` | 正式原语与影子工作门禁逐行结果（位模式、乘积、取整、错误） |
| `evidence/shadow.mjs` | 从固定源码提取现行私有函数与 D04 纯构造器；D06 配置函数独立 |
| `evidence/config.mjs` / `config-out.json` | 25 条真实 `ConfigApi` 配置的构造配方与结果 |
| `evidence/perf.mjs` / `perf-out.json` | 环境、样本量、41 批原始计时与汇总 |
| `evidence/run.ps1` | 四步复现入口 |

### 13.3 零生产修改证明（冻结提交范围）

本冻结只新增 `reports/design/BE-002-B/company/B-D06/FREEZE.md`；B-D06 检查点 `7815f6a` 同样只新增 B-D06 目录内文件。评审者可独立验证：

```powershell
git diff --name-status HEAD^ HEAD
git diff --exit-code HEAD^ HEAD -- . ':(exclude)reports/design/BE-002-B/company/B-D06/**'
```

预期：第一条只列出 B-D06 文件；第二条退出码 0。生产源码、正式测试、公共契约、配置、生产依赖、B-D01～B-D05、原 TASK.md、HANDOFF.md 与历史 EVIDENCE 的变更数均为 0；`ISS-007`/`ISS-008`/`ISS-009` 未关闭；未合并任何分支。

---

## 14. 冻结边界

- 本文件锁定的是**设计结论**，不是生产整改完成态。
- 不重跑历史 4602 点 oracle、72 条 probe、142 条专项向量或完整历史测试套件；不追加大规模数学研究；不修改任何算法原型或既有实验输出。
- 不启动 B-D07、不开始综合报告、不启动生产整改、不升级 `engineVersion`。
- 下一步：等待 BE-002-B 综合设计收口任务。
