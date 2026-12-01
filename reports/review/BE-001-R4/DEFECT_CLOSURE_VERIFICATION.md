# BE-001-R4 缺陷关闭复验矩阵

复验对象：`candidate/be-001-rework03`（`14d2f40fba53b5bd1607586a255c42c678a6355a`）。

## 1. R3-N01～N04 定点关闭核验

| R3 编号 | 级别 | 关联原缺陷 | 源码修改 | R4 独立验证结果 | 状态 |
|---|---|---|---|---|---|
| **R3-N01** | P1 | D07 / D09 | `packages/game-config/src/semantics.ts:843-850`（`evalPotentialAtom` 移除 `LTE -> true`，仅 `GTE 0 -> true`） | R3 3 项反例 `R3-STAT-LTE-NOT-EMPTY-POOL`、`R3-STAT-LTE-NOT-ZERO-EMPTY-POOL`、`R3-STAT-LTE-FIGHT-BYPASS` 全部 MATCH；R4 6 项相邻边界（`NOT(GTE 0)`、`GTE 0`、`NOT(LTE 5)`、`NOT(EQ 0)` 及初始态 `evalInitialAtom` 双边界）6/6 PASS。 | **CLOSED** |
| **R3-N02** | P1 | D09 | `packages/game-config/src/semantics.ts:1214-1229`（`maxPiecewiseYInRange` 评估两端夹取值 `piecewiseYAt(minX/maxX)` 与严格内部控制点） | R3 2 项反例 `R3-FIGHT-CURVE-BELOW-MINX`、`R3-FIGHT-CURVE-ABOVE-MAXX` 均命中 `CFG04_STAGE_WORK@/config/timing/fight`；R4 6 项边界（恰等于 60000ms、超 1ms 60001ms、内部峰值非法/合法、`maxWorkMs` 限幅、零额外时间）6/6 PASS。 | **CLOSED** |
| **R3-N03** | P1 | D05 | `packages/game-config/src/json-schema.ts:299-375`（`selectBranchByConst` 全自有 `const` 匹配 + 唯一命中快速路径 + `isKnownTagValue` 守卫） | 静态证明当前 `schema.ts` 全部 6 组 `oneOf`（`Condition`、`Reward`、`Modifier`、`EventDef`、`ItemRef`、`ConfigRawInput`）中每分支 `const` 均为必填字段，快速路径与标准 Draft 2020-12 严格等价、与分支顺序无关且保留自有属性保护及 32 层/1024 节点预算。R3 33 例 + R4 12 例（覆盖五类 `EventDef`、错误/缺失 `trigger`/`category`、交叉字段、继承名、null prototype、`depth=32`）与 Python `Draft202012Validator` 全部一致（33/33 + 12/12）。 | **CLOSED** |
| **R3-N04** | P2 | D08 | `packages/game-config/src/semantics.ts:1029-1031`（`speciesBounds`/`gradeBounds`/`colorBounds` 追加 `maxPositive: true`） | R3 3 项 `{0,0}` 探针均命中 `CFG03_BOUNDS` 及对应字段路径；R4 10 项边界（三通道 `{0,0}`/`{0,2}`/`{1.5,1.5}` + 种群/重量档/事件显式零权）10/10 PASS。 | **CLOSED** |

## 2. 原 17 项缺陷最终关闭矩阵

| R1 原编号 | R2 状态 | R3 状态 | R4 最终状态 | 关闭依据 |
|---|---|---|---|---|
| BE001-R1-D01 | OPEN | CLOSED | **CLOSED**（保持） | R2-N01 完整包装冻结；本轮 R3 审计 N01 冻结核验继续通过。 |
| BE001-R1-D02 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D03 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D04 | OPEN | CLOSED | **CLOSED**（保持） | R2-N10 导出面隔离；本轮 R3 审计 N10 核验继续通过。 |
| BE001-R1-D05 | OPEN | OPEN | **CLOSED** | **R3-N03 关闭**：`validateOneOf` 快速路径与标准 Draft 2020-12 等价，33/33 + 12/12 全一致。 |
| BE001-R1-D06 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D07 | OPEN | OPEN | **CLOSED** | **R3-N01 关闭**：`evalPotentialAtom` 不再误折 `STAT LTE`，初始事实与可达性语义一致。 |
| BE001-R1-D08 | OPEN | OPEN | **CLOSED** | **R3-N04 关闭**（R2-N05 已于 R3 关闭）：三通道全局概率 Bounds 拒绝 `{0,0}` 并保留合法显式零；`ISS-R02-01` 已按 `DEFERRED_TO_IF002` 登记。 |
| BE001-R1-D09 | OPEN | OPEN | **CLOSED** | **R3-N02 与 R3-N01 关闭**：`maxPiecewiseYInRange` 端点夹取正确，可达重型鱼种纳入 fight 上界。 |
| BE001-R1-D10 | OPEN | CLOSED | **CLOSED**（保持） | R2-N08 临时种群引用；复用公司 LLM 回归保持通过。 |
| BE001-R1-D11 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48、R2 33/33）。 |
| BE001-R1-D12 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D13 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D14 | CLOSED | CLOSED | **CLOSED**（保持） | 公共契约双份 blob 零变更，复用公司 LLM 回归保持通过。 |
| BE001-R1-D15 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D16 | CLOSED | CLOSED | **CLOSED**（保持） | 复用公司 LLM 回归（BE-001 137/137、R1 48/48）。 |
| BE001-R1-D17 | OPEN | CLOSED | **CLOSED**（保持） | R2-N09 JSON Pointer；复用公司 LLM 回归保持通过。 |

**合计**：原 17 项缺陷 **CLOSED 17 / OPEN 0 / BLOCKED 0**；R3 四项缺陷 **CLOSED 4 / OPEN 0**；工作包 A 维持 R1 PASS。
