# BE-001-REWORK-03 实现报告

## 1. 任务与身份

- 触发依据：`reports/review/BE-001-R3/`（远程归档分支 `archive/be-001-r3-review`，归档提交 `f6a24e5b351c197fa0e61d65f5ce7f0cef354747`）结论 REWORK，四项定点缺陷 R3-N01～R3-N04。
- 固定开发基线：`4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`（唯一父提交 `0e21bdf934c0ac74e6d93934496405bbf4d9970b`）。
- 固定候选：`candidate/be-001-rework02`（远端解析值同 `4ea4b1c...`，与基线一致）。
- 独立开发工作区：`E:\idle-fishing-be001-rework03`，本地分支 `dev/be-001`，HEAD = `4ea4b1c...`；克隆前设置仓库级 `core.autocrlf=false`、`core.longpaths=true`。
- 归档完整性：开始修改前已实际阅读 `CODE_REVIEW.md`、`DEFECT_CLOSURE_VERIFICATION.md`、`TEST_VERIFICATION.md`、`ISSUE_DISPOSITION.md`、`evidence/r3-audit.mjs`、`evidence/r3-oracle.py` 及 `r3-audit-results.json`、`r3-oracle-results.json`、`r3-schema-cases.json`、`r3-numeric-results.json`、`company-llm-verify-summary.txt`、`identity.txt`、`scope.txt` 全部存在且可读。

## 2. 范围与所有权合规

实际改动（`git status`）：

| 类型 | 路径 | 说明 |
|---|---|---|
| M | `packages/game-config/src/semantics.ts` | R3-N01、R3-N02、R3-N04 |
| M | `packages/game-config/src/json-schema.ts` | R3-N03 |
| A | `tests/backend/be-001/rework03-regressions.test.ts` | 本轮新增回归（31 项） |
| A | `reports/backend/BE-001-REWORK-03/` | 本报告与证据 |

`git diff --stat`：2 文件 `+54 / -15`。未修改公共契约、冻结设计、工作包 A、S0 实现与测试、根构建配置、锁文件、前端、历史夹具及 R1/R2/R3 历史审核证据；未提前实现 BE-002。

## 3. 逐项修复实现

### 3.1 R3-N01 · 潜在条件可达性（`semantics.ts:829-855`）

- 缺陷：`evalPotentialAtom` 将 `STAT(cmp:'LTE')` 折叠为 `true`，把"初态成立"误当"全域恒真"，使 `NOT(STAT(...,'LTE',N))`（即 `stat > N`）被判永久不可满足。
- 改动：移除 `if (stat.cmp === 'LTE') return true;`，`STAT` 原子仅在 `GTE 0`（计数从 0 起步、单调非减，见文档 18 §1）时返回 `true`；`LTE`/`GTE 正数`/`EQ` 一律 `unknown`。`evalInitialAtom` 零改动。
- 冻结核对：三值语义只允许两种折叠——`false` = 所有可达状态均不成立（可证明不可满足）；`true` = 所有可达状态均成立。没有全域上界证明的 `LTE` 不得折叠为 `true`；`unknown` 在任何"必须成立"的强制检查中都不视为已证明（初始事实检查仍要求严格 `true`）。
- 效果：CFG02 不再误拒 `attempts > N` 门控的合法常规钓位；CFG04 `maxFightBaseMs` 重新纳入可达重型鱼种；真正恒假种群（`NOT(GTE 0)`、`ANY([])`、`NOT(ALL([]))`、`NOT(LEVEL 1)`）仍被正确排除。

### 3.2 R3-N02 · 曲线端点夹取（`semantics.ts:1212-1228`）

- 缺陷：`maxPiecewiseYInRange` 先把评估区间截断到控制点定义域，区间整体位于定义域左侧/右侧时 `lo > hi` 直接返回 `0`，违背文档 16 §1 `lerpCurve` 端点夹取语义。
- 改动：直接以实际重量闭区间 `[minWeightG, maxWeightG]` 两端点调用 `piecewiseYAt`（其内部按 `x <= 首点 → 首 y`、`x >= 末点 → 末 y` 夹取），再扫描严格位于区间内部的各控制点取最大。分段线性曲线的最大值必然出现在区间端点或控制点，故该组合即区间上精确最大值。
- 未改动：`piecewiseYAt`、`requiredWorkMicro`、`checkStageWork`、工作量微单位、`maxWorkMs` 夹取与 `maxActiveMs` 硬时限规则；未扩展任何曲线定义域，未修改 Schema。
- 效果：`[{x:1,y:500000}]` 与 `[{x:500,y:500000}]` 两个 R3 原始反例均命中 `CFG04_STAGE_WORK@/config/timing/fight`；零额外对抗时间、单点常量、部分重叠、全区间覆盖、内部峰值、最小 6 克合法区间与退化单克区间均按实际曲线取值判定。

### 3.3 R3-N03 · 标准 oneOf 语义（`json-schema.ts:284-382`）

- 缺陷：`selectBranchByConst` 只要分支任一 `const` 字段匹配即提前返回；`EventDef` 的 `EXTRA`/`DISCOVERY` 共享 `trigger: 'AFTER_SETTLEMENT'`，导致全部合法 `DISCOVERY` 事件被误派发到 `EXTRA` 并报 `SCHEMA_CONST`。
- 改动：
  1. 分支快速选择要求该分支**全部** schema 自有 `const` 属性在值中存在且逐一 `deepEqual`；
  2. 仅当恰好唯一分支完全命中时采用快速路径；否则回退完整分支评估；
  3. 任一分支不含自有 `const` 时无法证明快速路径与标准 `oneOf` 等价，直接禁用快速路径；
  4. `SCHEMA_UNION_TAG` 只在判别值不属于任何分支该字段的 `const` 集合时报告；判别值已知但其余 `const`/字段不匹配时进入完整 `oneOf` 评估（报 `SCHEMA_ONEOF`），不再产生误导性"未知标签"。
- 保留：递归 `Condition` 联合的合理执行效率（全部 `Condition` 分支均有唯一 `type` const，合法树走快速路径）；`SCHEMA_DEPTH`(256) 与 CFG05 的 32 层/1024 节点预算不变；未调整任何分支排列顺序。
- 效果：合法 `EXTRA`、`DISCOVERY`（共享 `AFTER_SETTLEMENT`）、`REPLACEMENT`、`ENVIRONMENT`、`ENCOUNTER` 全部通过；错误 category 报 `SCHEMA_UNION_TAG`；正确 category 但错误/缺失 trigger 报 `SCHEMA_ONEOF`；交叉非法字段报 `SCHEMA_UNKNOWN_FIELD`；与 Python `Draft202012Validator` 33/33 一致。

### 3.4 R3-N04 · 全局概率 Bounds（`semantics.ts:1029-1031`）

- 缺陷：`speciesBounds`/`gradeBounds`/`colorBounds` 仅校验非负下限，`{min:0,max:0}` 会把对应通道全部权重夹为 0（全局永久空池 / `normal` 正权不变量破裂）。
- 改动：三个通道追加 `maxPositive: true`，保留 `minNonNegative: true`；诊断继续使用 `CFG03_BOUNDS` 与准确字段路径。
- 保留：`{min:0, max>0}` 合法、`{min=max>0}` 合法；`activityBounds`（CFG03）与 `timing.activity`（CFG04）既有规则不变；种群、重量档、事件及其他业务权重的显式 0 语义不变；未把所有倍率改为严格正数。

## 4. 保留事项

- 分辨率离散抽样公式与 `inverseCdfMinMass` 稳定实现零改动；`ISS-R02-01` 的约 1 ulp 残余数值风险继续登记（本轮 34/34 Decimal 对照一致，但不声称已解决全部数学精度边界）。
- `ISS-R02-02` 理论跨度 `2^-53` 判据维持不变。
- `ISS-R02-05` 非初始钓位"全配置物理可捕获性"继续留后续阶段（IF-002+/S3）。
- 其他已核销问题与平台门禁（DI-07 真机、T09 真实广告、正式内容数值、S3 长期模拟）维持原状态。

## 5. 构建与门禁摘要

9 条工程命令全部 EXIT=0（`evidence/logs/01..09`）；BE-001 `137/137`（原 106 + 新增 31）；S0 `82/82`；公共契约消费 172 导出 PASS；R1 48 场景 + 32 精确诊断 PASS；R2 33 行增量 0 mismatch；R3 审计 16/16 MATCH（基线为 9 处 MISMATCH）；R3 标准 Schema 对照 33/33（基线 32/33）；100 位 Decimal 34/34；dist 级相邻边界自审 37/37。详见 [TEST_REPORT.md](TEST_REPORT.md) 与 [DEFECT_CLOSURE_MATRIX.md](DEFECT_CLOSURE_MATRIX.md)。

## 6. 硬停声明

本工作区未 commit、未 push、未 merge、未移动任何远程分支；未启动 BE-002；未宣称正式验收通过。全部结论等待公司 LLM 冻结候选后复验。
