# BE-001-REWORK-03 缺陷关闭矩阵

基准：`4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`（= `candidate/be-001-rework02`）。
状态口径：本文件记录"整改是否完成且本地门禁证据齐备"；**缺陷关闭仍须独立复验（R4）裁断，本文件不宣布正式验收通过**。

## 1. R3-N01～N04 整改结果

| R3 编号 | 优先级 | 关联 | 整改位置 | 整改结论 | 失败→成功闭环证据 |
|---|---|---|---|---|---|
| R3-N01 | P1 | D07/D09（R2-N04/N07） | `semantics.ts:843-851` | 已整改：LTE 不再折叠恒真；GTE 0 保持恒真；其余 unknown；`evalInitialAtom` 零改动 | 基线：`R3-STAT-LTE-NOT-EMPTY-POOL`、`R3-STAT-LTE-NOT-ZERO-EMPTY-POOL`、`R3-STAT-LTE-FIGHT-BYPASS` 3 处 MISMATCH；整改后 3 项全部 MATCH（`evidence/before|after/r3-audit-results.json`） |
| R3-N02 | P1 | D09（R2-N07） | `semantics.ts:1212-1228` | 已整改：按 `lerpCurve` 端点夹取求 `[minWeightG,maxWeightG]` 精确最大值 | 基线：`R3-FIGHT-CURVE-BELOW-MINX`、`R3-FIGHT-CURVE-ABOVE-MAXX` 2 处 MISMATCH（500000ms 放行）；整改后均报 `CFG04_STAGE_WORK@/config/timing/fight` |
| R3-N03 | P1 | D05（R2-N02） | `json-schema.ts:284-382` | 已整改：全部自有 const 匹配且唯一才走快速路径，否则完整 oneOf | 基线：`R3-EVENT-DISCOVERY-VALID` 误拒（`SCHEMA_CONST`）、Schema 对照 32/33；整改后合法、33/33 一致（`r3-oracle-results.json`） |
| R3-N04 | P2 | D08（R2-N06） | `semantics.ts:1029-1031` | 已整改：三通道追加 `maxPositive`，保留非负下限 | 基线：`R3-PROBE-SPECIES/GRADE/COLOR-BOUNDS-ZERO` 3 处误放行；整改后均报 `CFG03_BOUNDS` 且路径准确 |

## 2. 原 17 项缺陷状态（逐项）

| R1 原编号 | R3 审核状态 | REWORK-03 整改状态 | 依据 |
|---|---|---|---|
| BE001-R1-D01 | CLOSED | 维持 CLOSED | R2-N01 冻结快照回归全过（R3 审计 N01 五项检查 MATCH） |
| BE001-R1-D02 | CLOSED | 维持 CLOSED | 137/137 与 R1 48/48 回归保持 |
| BE001-R1-D03 | CLOSED | 维持 CLOSED | 显式激活回归保持 |
| BE001-R1-D04 | CLOSED | 维持 CLOSED | `runConfigValidation` 导出面隔离检查 PASS（`15-api-surface.log`、R3 审计 N10） |
| BE001-R1-D05 | OPEN（R3-N03） | 整改完成，待独立复验 | 合法 DISCOVERY/EXTRA 事件通过；33/33 标准 Schema 一致 |
| BE001-R1-D06 | CLOSED | 维持 CLOSED | 装备池/特殊竿保底回归保持 |
| BE001-R1-D07 | OPEN（R3-N01） | 整改完成，待独立复验 | `NOT(STAT LTE N)` 合法钓位不再误报空池；恒假种群仍排除 |
| BE001-R1-D08 | OPEN（R3-N04；R2-N05 已关闭） | 整改完成，待独立复验 | 三通道 `{0,0}` 拒绝；34/34 Decimal 分辨率对照保持 |
| BE001-R1-D09 | OPEN（R3-N02/R3-N01） | 整改完成，待独立复验 | 端点夹取反例命中 CFG04；可达重型鱼种重新纳入 fight 上界 |
| BE001-R1-D10 | CLOSED | 维持 CLOSED | TEMP_POPULATION 引用链回归保持（R2 33 行门禁 0 mismatch） |
| BE001-R1-D11 | CLOSED | 维持 CLOSED | CFG06/07/08 与堆叠回归保持 |
| BE001-R1-D12 | CLOSED | 维持 CLOSED | CFG10 回归保持 |
| BE001-R1-D13 | CLOSED | 维持 CLOSED | 版本三元组回归保持 |
| BE001-R1-D14 | CLOSED | 维持 CLOSED | ID/契约 blob 一致性回归保持 |
| BE001-R1-D15 | CLOSED | 维持 CLOSED | byWeather 精确诊断回归保持（32 项诊断匹配） |
| BE001-R1-D16 | CLOSED | 维持 CLOSED | CFG09 回归保持 |
| BE001-R1-D17 | CLOSED | 维持 CLOSED | pointer 转义回归保持 |

汇总：原 17 项 = 13 项维持 CLOSED（未重新打开）；4 项 OPEN（D05/D07/D08/D09）已完成定点整改并通过本地门禁，按流程等待独立复验关闭。工作包 A 维持 R1 PASS，本轮零改动。

## 3. R2 十项发现状态

| R2 编号 | R3 审核状态 | REWORK-03 状态 | 本轮证据 |
|---|---|---|---|
| R2-N01 | CLOSED | 维持 CLOSED | R3 审计 N01 全项 true；R2 33 行门禁 |
| R2-N02 | OPEN（R3-N03） | 整改完成，待独立复验 | 25 项既有 Schema 对照 + R3 33 项全部一致 |
| R2-N03 | CLOSED | 维持 CLOSED | 初始事实回归保持；R3-N01 未触碰 `evalInitialAtom` |
| R2-N04 | OPEN（R3-N01） | 整改完成，待独立复验 | 见 §1 R3-N01 |
| R2-N05 | CLOSED | 维持 CLOSED | 100 位 Decimal 34/34 一致 |
| R2-N06 | OPEN（R3-N04） | 整改完成，待独立复验 | 见 §1 R3-N04；活动度关闭项保持 |
| R2-N07 | OPEN（R3-N02/R3-N01） | 整改完成，待独立复验 | 见 §1 R3-N02/R3-N01；等号/超 1ms/恢复时间边界回归保持 |
| R2-N08 | CLOSED | 维持 CLOSED | R2 33 行门禁 0 mismatch |
| R2-N09 | CLOSED | 维持 CLOSED | pointer 回归保持 |
| R2-N10 | CLOSED | 维持 CLOSED | API surface 检查 PASS |

## 4. 结论边界

- 本轮仅关闭 R3 审核确认的四项缺陷；未重新打开其他 13 项，未扩大为架构重构或条件/随机引擎开发。
- 本地全部门禁通过不代表正式验收；最终状态以公司 LLM 冻结候选与后续独立审核为准。
