# BE-001-REWORK-03 相邻边界自审（SELF_REVIEW）

本文件不是开发者自评结论的复述：每项整改均按下述三层独立执行物核对——(1) 生产代码路径逐行复核；(2) `evidence/self-review-probes.mjs` 在构建产物 `dist/index.js` 上实测 37 条相邻边界（`evidence/logs/16-self-review-probes.log`，37/37 PASS）；(3) 31 项回归测试与独立 Python `Draft202012Validator`/100 位 Decimal 对照（`TEST_REPORT.md` §4-§5）。任何一层 expected/actual 不一致都会以非零退出码失败。

## 1. R3-N01 相邻边界

| 边界 | 判定口径 | 结果 | 证据 |
|---|---|---|---|
| `STAT(GTE,0)` | 初态 0 ≥ 0 且计数单调非减 → 全可达状态恒真，允许折叠 `true` | PASS | 自审 `GTE 0 only population accepted`；测试 `adjacent STAT atoms...` |
| `STAT(GTE,正整数)` | 可增长但非必然 → `unknown`，不得折叠 true/false | PASS | 自审 `LTE 5 atom...`/测试组合集 |
| `STAT(LTE,0)` / `STAT(LTE,正整数)` | 初态成立、增长后可假 → `unknown` | PASS | 自审 `LTE 5 atom remains satisfiable`；初始路径测试 `initial STAT LTE 0 remains catchable` |
| `STAT(EQ,0)` | 同上 → `unknown` | PASS | 自审 `EQ 0 atom remains satisfiable` |
| `NOT(GTE 0)` / `ANY([])` / `NOT(ALL([]))` / `NOT(LEVEL 1)` | 全可达状态恒假，必须仍排除 | PASS | 自审 `NOT(GTE 0) remains permanently empty`；测试 unsatisfiable 4 组 |
| `NOT(LTE N)` 合法钓位（CFG02） | 不得误报永久空池 | PASS | 自审 2 例 + R3 审计 2 探针 |
| `NOT(LTE N)` 可达重型鱼种（CFG04） | 必须纳入 fight 上界 | PASS | 自审 `NOT(LTE 0) heavy reachable hits CFG04` |
| 天气/日相/装备成长条件 | 保持保守 `unknown`，不得证明必然成立、也不得证明不可满足 | PASS | 自审 WEATHER/`EQUIPMENT_OWNED` 重型均命中 CFG04；`NOT(LEVEL 1)` 仍排除；初始强制事实用 WEATHER 仍报 `CFG02_INITIAL_CONDITION`（unknown ≠ true） |
| `evalInitialAtom` 真实初始态 | 零改动 | PASS | 代码 diff 仅删除 `evalPotentialAtom` 中 LTE 分支；`STAT LTE 0` 初始可捕获、`NOT(STAT LTE 0)` 初始不可捕获测试 |

## 2. R3-N02 相邻边界

| 边界 | 判定口径 | 结果 | 证据 |
|---|---|---|---|
| 区间完全位于定义域左侧 | 按 `lerpCurve` 取首 y | PASS | 自审/测试：`x=1,y=500000` 报 CFG04；`x=1,y=54000` 恰等于 60000 上限合法 |
| 区间完全位于定义域右侧 | 取末 y | PASS | 自审/测试：`x=500,y=500000` 报 CFG04 |
| 单点常量曲线 | 端点夹取即常量 | PASS | 同上两组；零值单点合法 |
| 区间部分重叠 | 端点夹取值 + 内部点最大 | PASS | 测试：内部控制点 60000 报 CFG04；40000 合法 |
| 区间完全覆盖曲线 | 首/末控制点及全部内部点 | PASS | 测试：`[100,70000]-[120,70000]` 报 CFG04 |
| 区间内部峰值 | 扫描严格内部点 | PASS | 测试：`x=120,y=53000` 合法、`x=52,y=54000` 恰边界合法 |
| 单克重量区间 | `minX==maxX` 退化为单点取值 | PASS（结构化说明） | 合法内容受 CFG03 六档连续闭区间约束，最小合法跨度为 6 克；测试以退化档位夹具直接驱动 `minX==maxX` 路径：54000 无 CFG04、54001 报 CFG04（夹具同时产生的 CFG03 档位诊断与本结论无关） |
| 合法零额外对抗时间 | y≡0 → extra=0，仅基础收线 | PASS | 自审 `zero extra fight work stays legal` |
| 等于硬时限合法 / 超过拒绝 | `required ≤ maxActiveMs*1e6` 精确 BigInt 比较，夹取逻辑未动 | PASS | 自审/测试：60000 合法、60001 报 `CFG04_STAGE_WORK@/config/timing/fight`（`maxWorkMs` 提高以避免夹取掩盖） |
| 正常工作量/微单位/硬上限规则 | 零改动 | PASS | diff 不触碰 `requiredWorkMicro`/`checkStageWork`；R2 33 行门禁与既有等号/超 1ms 测试保持 |
| 曲线定义域未被扩展 | 仅改变 `[minX,maxX]` 上取最大值的评估方式 | PASS | diff 语义复核；`piecewiseYAt` 未改 |

## 3. R3-N03 相邻边界

| 边界 | 判定口径 | 结果 | 证据 |
|---|---|---|---|
| 合法 EXTRA / DISCOVERY（共享 `AFTER_SETTLEMENT`） | 均走各自分支 | PASS | R3 审计 2 探针 + 测试 + Python 33/33 |
| 错误 category（如 `NOPE`） | 未知标签诊断 | PASS | 测试/自审：`SCHEMA_UNION_TAG@.../category` |
| 正确 category 错误 trigger | 标签已知 → 完整 oneOf → `SCHEMA_ONEOF`，不得假报未知标签 | PASS | 测试断言 `SCHEMA_ONEOF` 且无 `SCHEMA_UNION_TAG` |
| 缺少必需判别字段（trigger/category） | 完整 oneOf 拒绝 | PASS | 测试各 1 例，`SCHEMA_ONEOF@事件路径` |
| 各 EventDef 分支合法样例 | ENVIRONMENT/REPLACEMENT/EXTRA/DISCOVERY/ENCOUNTER | PASS | 测试（前四者 RELEASE 全链路，ENCOUNTER 形状级 + Python 对照） |
| 交叉非法字段 | 选中分支后 `additionalProperties:false` 拒绝 | PASS | EXTRA+recoveryMs、DISCOVERY+regionId、ENCOUNTER+trigger 各报 `SCHEMA_UNKNOWN_FIELD` |
| 其他判别联合 | Reward/ItemRef/Modifier/Condition/RAW 输入保持正确 | PASS | 测试合法样例 + 未知标签；原 CFG-T11c 测试保持通过 |
| 递归 Condition 效率与预算 | 合法值仍走 type const 快速路径；32 层/1024 节点通过，33/1025 精确报错 | PASS | 测试预算双边界；全量 137 项测试运行时间正常 |
| 分支排列顺序 | 未调整 | PASS | `schema.ts` 零改动（diff 仅 json-schema.ts） |

## 4. R3-N04 相邻边界

| 边界 | 判定口径 | 结果 | 证据 |
|---|---|---|---|
| `{min:0,max:0}` 三通道 | 拒绝，`CFG03_BOUNDS` + 精确路径 | PASS | 自审 3 例；R3 审计 3 探针；测试含互不串扰断言 |
| `{min:0,max>0}` | 合法 | PASS | 自审/测试 3 通道 |
| `{min=max>0}` | 合法 | PASS | 自审/测试 3 通道 |
| 负下限 / min>max | 仍拒绝 | PASS | 测试 3 通道 ×2 |
| `activityBounds`、`timing.activity` 已关闭规则 | 状态维持 | PASS | 自审/测试沿用原 code/path |
| 显式零语义（种群/档位/事件权重） | 不改为严格正 | PASS | 自审/测试：baseWeight=0、档位 0、chance=0 合法 |

## 5. 残余风险与不声明事项

1. `ISS-R02-01` 约 1 ulp 分辨率刀锋风险继续登记，本轮不声称解决全部数学精度边界。
2. 单克重量区间在合法内容中不可构造（CFG03 六档连续约束），退化路径由专项夹具驱动；若后续内容规则放宽档位约束，需复核该路径（函数本身对 `minX==maxX` 正确）。
3. 正确 category 但错误/缺失 trigger 的诊断粒度为 `SCHEMA_ONEOF`（标准 oneOf 语义的合法值判定与 Draft 2020-12 一致），未输出分支级细节；与 Python 对照仅比较布尔有效性。
4. 本自审结论等待独立复验；不构成正式验收。
