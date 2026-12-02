# BE-002-B 生产整改实现报告

- 分支：`fix/be-002-b`
- 生产基线：`01c2951f259b54b0ee0fa1e2794adf059932f9a2`（`dev/be-002`，父基线）
- 权威设计冻结：`94a79fbf80fa9f37c2e3d367033bf06a04996e05`（`design/be002-b-company`）
- `main` 参照：`6115f52e95866e577ac1424a8be8d8ab74c34253`（未变）
- 检查点：P1 `c93e3507c840202d054400413b340e933c059ca5`、P2 `22a1faa560579b2e509b94bde83a5056db83f6d6`、P3 `fc8e608204a78084f95e387eeb21f208bc48ce76`、P4 见 `EVIDENCE/checkpoints.txt`（本报告随 P4 提交）

## 1. 冻结规则到生产实现的映射

### B-D03 `ratio`（候选 A）——`packages/game-core/src/math/numeric.ts`

- 依次校验 K、D 有限正（`INVALID_ARGUMENT`），再校验 Nat；`A=0` 返回 `0`；`Number(A)` 不可有限表示抛 `NUMERIC_LIMIT`。
- 普通路径：`p = K*D`；`p=0` 返回 `1`（已证明的正确舍入）；有限正乘积返回 `1/(1+p/A)`，按所写顺序计算。
- 乘积 `+∞`：`decomposeBinary64` 精确分解 an/K/D，BigInt 构造精确有理比值 N/(N+P)，`roundPositiveRational` 以最近偶数一次舍入（正规数 53 位有效位、次正规 2^-1074 格点）；正值舍入为零抛 `NUMERIC_LIMIT`。
- 删除旧统一 `max` 缩放；未引入 epsilon；未把精确 Nat 重释为普通路径语义。

### B-D04 `lerpCurve`（候选 A/R2）——`packages/game-core/src/math/numeric.ts`

- 域外与端点精确命中返回存储的 `y`（含 `−0`）；内部控制点 `x === b.x` 精确命中返回原始 `y`。
- 段内直接计算 `t=(x−a.x)/span`、`s=(b.x−x)/span`，不以 `1−t` 重建；`span` 溢出按 `max(|a.x|,|b.x|,|x|)` 缩放后同法计算；两分数各自夹取到 `[0,1]`。
- 同号端点锚定较小绝对值端点；异号端点凸组合；结果夹至端点范围；NaN → `NUMERIC_LIMIT`；计算零规范为 `+0`。
- 未加入已否决的 R1 动态下溢守卫；`roundMicro`、`clamp`、Nat 与 typed faults 未改。

### B-D01 理论跨度认证——`packages/game-config/src/span.ts`（新增私有）

- 从冻结原型迁入：`decodeBinary64`、有理快速判定、`atanhBounds` 定向移位/尾界、128/256/512/1024/2048/4096 位预算与常量缓存、`ACCEPT/REJECT/UNRESOLVED` 三态。
- `certifySpan(minG,maxG,alpha,budget=SPAN_BUDGET)`：schema 域内 `n = maxG−minG+1` 精确计算；`n≤1` 退化接受；alpha 非有限正由字段校验负责；预算耗尽 `UNRESOLVED`，由 `spanRejectionReason` 映射为 `BUDGET_EXHAUSTED`，一律 fail-closed。
- `checkCfg03` 原 double 理论跨度判据替换为认证器，外部沿用 `CFG03_RESOLUTION`、`/bands/<i>/shapeAlpha`、`ERROR`；稳定标识 `FIRST_BELOW`、`LAST_BELOW`、`BUDGET_EXHAUSTED`（`BOTH_BELOW` 映射为 `FIRST_BELOW+LAST_BELOW`）；不新增公共错误码。
- 该模块不从包 `index.ts` 导出；认证器仅在配置构建/加载环境（当前 Node）验收。

### B-D04 配置曲线独立实现——`packages/game-config/src/curve.ts`（新增私有）

- `piecewiseYAtConfig(points,x)` 与 `maxPiecewiseYInRangeConfig(points,minX,maxX)`：与 core 独立的代码副本、相同冻结 A/R2 算术；不 import game-core，不共享被测函数。
- 精确命中/域外保留原始 `y`（含 `−0`）；计算零与静态最大值为 `+0`；非有限或不可求值返回 `null`（不回退 0）；静态最大值取区间端点与内部控制点。

### B-D02 完整工作上界（方案 A）——`packages/game-config/src/semantics.ts`

- `maxFightBaseBound`：对所有结构可达的 rod/line/position 组合计算 basic（含无物种贡献的组合，曲线贡献 0）；可达物种取完整整数重量范围的曲线最大；**删除工作上界路径中的 `physicsOk` 排除**；物理必败但可达的鱼计入完整上界。
- 保留结构性筛选（baseWeight/activityMultiplier/baseActivity/几何/线长 reserve/永久不可满足排除/三值 unknown 保守保留）、`TEMP_POPULATION`；`physicsOk` 仍保留给 CFG02 初始可钓性等其它调用。
- 任一曲线最大值不可认证、basic 非有限或求和溢出 → 整体 `certified:false`，与路径顺序无关。

### B-D04 WorkBound 三入口——`packages/game-config/src/semantics.ts`

- `type WorkBound = {certified:true; baseMs:number} | {certified:false; reason:string}`。
- CAST：`maxCastBaseBound`；PREPARE：`prepareBound(prepareMs 列表)`（空列表合法 0）；FIGHT：`maxFightBaseBound`（B-D02 完整上界 + B-D04 曲线）。
- `checkStageWork`：先拒绝 `certified:false`（`CFG04_STAGE_WORK`/`uncertified`），再做合法夹取/量化/预算比较；未认证结果不会被小 `maxWorkMs` 掩盖。

### B-D06 阶段工作量化（方案 A）——`packages/game-config/src/semantics.ts`

- `quantizeCertifiedWork`：夹取 → 有限非负检查 → `Math.round(clamped*1e6)` → `Number.isSafeInteger` → 正数零化提升为 1（±0 保持 0）→ `BigInt`；保留 binary64 乘法后 `Math.round` 的既有语义，不采用精确有理数量化。
- `checkStageWork`：未认证 → `uncertified`；量化失败 → `unquantizable`；`required > BigInt(maxActiveMs)*1e6` → `over-time`；等号合法、+1 micro 拒绝。沿用 `CFG04_STAGE_WORK`、阶段 pointer、`ERROR`，不新增错误码；保留 `CFG04_DURATION_ORDER` 独立字段校验且不重复报告。
- `checkReplacementRecovery` 未改；替代恢复仍按 doc 18 精确整数换算（`BigInt(recoveryMs)*1e6`）。

### B-D06 广告倍率预检——`packages/game-config/src/semantics.ts` `checkCfg08`

- 保留 `speedMultiplier >= 1`；其后增加 `Number.isSafeInteger(Math.round(multiplier*1e6))`，失败报 `CFG08_AD_SPEED@/config/ads/speedMultiplier`；不提前应用 cap，不修改运行时 `actionRateMicro`，等待阶段公式独立。

### B-D05 验收资产（P3，非生产 M05）

- 迁入 58 条跨运行时向量（6 RNG + 52 抽样）、12 条独立精确黄金、v2 诊断/最终层比较器、258 条独立期望与来源摘要（`tests/backend/be-002/cross-runtime/provenance.json`）。
- RNG 测试使用正式生产 RNG（`game-core/src/random/xoshiro.ts`）；`alpha===1` 使用测试侧方案 C 候选验证资产（`selectFrozenIndex`，明确标注），未新增生产 M05、未修改 `weightDraw` 或 RNG 流。M05 正式接入登记 G2-01 `NOT_RUN`。
- 跨运行时数学资产：`buildCoreMathReport` 以纯 JSON 输入/输出覆盖 D03 ratio、D04 曲线、D06 量化与 BigInt 时间积分；Node 专用文件 IO 只在 `run-node.mjs`。

## 2. 文件级生产修改清单

| 文件 | 类型 | 说明 |
|---|---|---|
| `packages/game-core/src/math/numeric.ts` | 修改 | `ratio`、`lerpCurve` 按冻结规则替换；私有精确分解/有理舍入回退 |
| `packages/game-config/src/span.ts` | 新增（私有） | D01 认证器与稳定诊断映射；不从 index 导出 |
| `packages/game-config/src/curve.ts` | 新增（私有） | 配置侧独立冻结曲线与静态最大；不从 index 导出 |
| `packages/game-config/src/semantics.ts` | 修改 | CFG03 认证接线、CFG04 曲线有限性、D02 上界、WorkBound、D06 量化、CFG08 预检；R1：量化改调包内私有 `work-quantization.ts` |
| `packages/game-config/src/work-quantization.ts` | 新增（R1，私有） | B-D06 配置侧实际量化函数：夹取→有限非负→`Math.round(x*1e6)`→安全整数→正数最小 1→`BigInt`；不从 index 导出，不依赖 game-core |
| `packages/game-config/src/span.ts` | R1 修改 | 认证器增加正安全整数克重端点检查（0/负数/非安全整数 → `REJECT/OUT_OF_DOMAIN`）；预算与判据不变 |

测试与共享文件：

| 文件 | 说明 |
|---|---|
| `tests/backend/be-002/golden/ratio-golden.json`、`tests/backend/be-002/golden/d06-reference.json` | 独立黄金数据（D03 Python Fraction / D06 Python 整数参考） |
| `tests/fixtures/curve-golden.json` | 双包共享曲线黄金（94 有限 + 5 ±0 + 8 非有限 + 10 扫描，位模式编码） |
| `tests/backend/be-002/math-golden.test.ts` | 核心 ratio/curve 黄金、错误优先级、单调扫描、accepted-limit |
| `tests/integration/curve-consistency.test.ts` | core 与 config 独立实现逐位一致性、静态最大、失败语义、ConfigApi 曲线字段错误 |
| `tests/backend/be-001/span-certification.test.ts`、`tests/backend/be-001/golden/span-oracle-4602.csv` | D01 13 条必需边界向量、预算映射、4602 点 oracle 回归 |
| `tests/backend/be-001/stage-work-quantization.test.ts` | 真实 RELEASE ConfigApi 三阶段/夹取/等号/+1 micro/uncertified/顺序/广告/恢复回归 |
| `tests/backend/be-001/rework02-invariants.test.ts` | 已批准 R2-N05（X01/X02 补充）与 R2-N07（overloaded）预期修订 |
| `tests/backend/be-002/cross-runtime/*`、`cross-runtime.test.ts` | B-D05 向量/黄金/v2 运行器/比较器/硬门禁 |
| `tests/backend/be-002/time-golden.test.ts` | D06 时间/量化原语回归（半微邻点、MAX_SAFE 边界、大 Nat、切片、首次完成锁存） |
| `tests/backend/be-002/tools/extract-frozen-golden.mjs`、`perf-be002b.mjs` | 黄金数据提取（不调用被测函数）与专项性能复测 |
| `reports/backend/BE-002-B/**` | 本报告、门禁矩阵、范围、ISS 状态与全部证据 |

## 3. 明确未做与边界

- 未修改 `packages/contracts`、`apps/game-client`、`packages/game-application`、正式配置数值/内容、doc 15–21、根构建配置、`package.json`/锁文件、公共导出、RNG 实现。
- 未实现 M03/M05/M06/FSM/事务/离线恢复；未启动 BE-002-C、FE-002、B-D07；未关闭 ISS-007/008/009。
- 未建设多引擎体系、版本化旧配置校验器或旧引擎迁移（方案 A）；未生成伪造正式配置包。
- 目标端（Cocos Web、微信 Android/iOS）与完整 24h/单切片业务性能保持 `NOT_RUN`。
