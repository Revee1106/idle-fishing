# BE-002-B R1 整改报告

审核状态：`BE-002-B_REVIEW_R1_REQUIRED` → 本轮定点整改。
基线：`b8a6b0789364c6ae8ffb43a00ff7371021a058db`；权威设计 `94a79fbf…`；分支 `fix/be-002-b`。
范围：仅验收资产、测试覆盖、认证器纵深防御与配置量化模块化；未重开任何冻结算法。

## 1. R1-01 目标端独立黄金证据

- `CrossRuntimeReport` 升级为 **v3**：新增 `goldenOutcomes[12]`，字段 `id/a/b/n/alphaBits/uBits/j/selectedAlgorithm/selectedIndex/selectedWeight`。
- 目标端 `runCrossRuntimeSuite(pack, goldens, runtimeLabel)` 实际执行 12 条冻结黄金并写入报告；黄金输入来自 `golden-vectors-in.json`（ID/顺序/位模式/U53 j 固定）。
- 比较器 `evaluateD05Gates` 不再在本环境重跑候选算法：`checkGoldenVectors` 只消费 `candidate.goldenOutcomes`，与 `golden-exact-out.json`（Python 整数参考）逐条比对，并校验输入身份、算法、索引、重量、范围与 `weight = a + index`。
- 旧 v2 报告（缺 `goldenOutcomes`）作为 candidate 时结构核验失败、硬门禁 `FAIL`（测试 `an old v2 report without target golden evidence fails the complete hard gates`）。
- 58 条向量与诊断/最终分层保留；`summaryDigestHex` 仍只覆盖 rng+sample（与冻结基线 `907e22c4` 可比）。

**目标端黄金报告数据契约**（`b-d05-cross-runtime-report-v3`）：

```json
{
  "schema": "b-d05-cross-runtime-report-v3",
  "runtimeLabel": "<target label>",
  "rngOutcomes": [ { "id", "initialWords", "finalWords", "firstU", "firstUBits", "lastU", "lastUBits", "checksumXor32" } ],
  "sampleOutcomes": [ { "id", "category", "powBits", "powIsOne", "scaledBits", "rawIndex", "clampedIndex", "clampTriggered", "weight", "selectedAlgorithm", "selectedIndex", "selectedWeight" } ],
  "goldenOutcomes": [ { "id", "a", "b", "n", "alphaBits", "uBits", "j", "selectedAlgorithm", "selectedIndex", "selectedWeight" } ],
  "summaryDigestHex": "8 hex chars over rng+sample"
}
```

基线报告 `node-baseline-report.json` 保持冻结 v2，作为对照参考（RNG 逐位、最终层比较）；它不充当目标端黄金证据。

## 2. R1-02 黄金集合完整性

`checkGoldenVectors(goldenInputs, goldenExpectations, targetOutcomes)` 现强制：

- 输入与期望均为 **12** 条；ID 固定且顺序一致；输入/期望/目标结果各自无重复、缺失、多余。
- 输入位模式身份（`alphaBits/uBits/j/n/a/b`）必须与目标结果一致；U53 契约 `BigInt(u*2^53) === j`。
- 目标算法必须为 `alpha1-bigint-exact`；索引/重量必须安全整数、在 `[0,n-1]`/`[a,b]` 内且 `weight = a + index`。
- 与冻结 Python 期望 `exactIndex/exactWeight` 完全一致；不再以 `failures.length===0` 单独放行（数量/结构问题也计入 failures）。

负向测试（全部阻断）：空集合、11 条、重复 ID、替换 ID、输入位模式被修改、目标结果索引/重量被篡改、期望集合重复/顺序错误。

## 3. R1-03 综合放行状态

- 新增 `overallStatus`：`PASS`（硬门禁 + 最终层一致）/ `REVIEW_REQUIRED`（硬门禁通过但存在非 alpha=1 最终差异）/ `FAIL`（任一硬门禁失败）。
- 保留 `hardGatesPassed` 与 `sampleSelectedExactMatch` 的独立字段；诊断层差异（powBits/scaledBits/rawIndex/clampedIndex/weight）不导致失败或复核。
- CLI 退出码：`PASS=0`、`REVIEW_REQUIRED=2`、`FAIL=1`（`exitCodeFor` 有测试）；`REVIEW_REQUIRED` 明确不是普通成功。
- baseline 与 candidate 均结构核验：处理 `null`、数组、空对象、缺失数组/字段、错误类型、非法安全整数、越界索引/重量、`weight≠a+idx`、非 alpha=1 错误算法标识、BigInt 不可用、alpha=1 基线结果被篡改；两份相同但非法的报告不能通过。
- 非线性最终差异测试：篡改基线某非 alpha=1 结果的最终层 → `REVIEW_REQUIRED`；纯诊断差异 → `PASS`；非法非线性结果 → `FAIL`。

## 4. R1-04 便携数学验收资产

`buildCoreMathReport` v2（`be002-core-math-report-v2`）覆盖并由 `compareCoreMathReport` 核验：

| 节 | 内容 | 检查数 |
|---|---|---|
| ratio | 44 冻结黄金（含溢出回退/下溢） | 44 |
| ratioInvalid | K/D/Nat/非有限 A/下溢优先级 | 6 |
| curve | 62 黄金 + 4 独立 signed zero（Z01/Z02/Z04/Z05，位模式） | 66 |
| curveInvalid | 非有限点/查询 | 4 |
| quant | roundMicro（28 位模式） | 28 |
| work | workFromMs（0/亚微/常规/非法） | 4 |
| actionRate | 倍率、cap、正数最小 1、cap 前安全门禁、错误优先级 | 10 |
| completion | 两种 null、MAX_SAFE 边界、错误 | 29 |
| integrations | 大 Nat（2^53/2^63/2^200）、零长度、速率变化 | 29 |
| schedules | 冻结 4 调度原始重放 | 4 |
| scheduleSlices | 4 调度等分切片重放（期望与原始一致） | 4 |

- `compareCoreMathReport` 校验 schema、各节数量/ID/顺序/重复、字段类型（位模式、Nat 文本、安全整数、null 语义）与实际结果；结构或结果篡改 12 类负向全部阻断。
- `runAcceptance`（`harness.ts`）为 CLI 实际执行的同一判定路径；测试以篡改数据驱动它，`overall=FAIL`/`REVIEW_REQUIRED`，CLI 退出码由 `exitCodeFor` 决定。
- 期望来源：冻结黄金（D03/D04/D06 独立参考）与 `core-math-cases.json` 中对冻结错误语义/契约的复述；无新数值研究。

## 5. R1-05 配置与运行时量化真实一致性

- 新增包内私有 `packages/game-config/src/work-quantization.ts`：`quantizeCertifiedWork(baseMs, bounds)` 为**实际生产函数**，`semantics.ts` 的 `checkStageWork` 直接调用；不从 `index.ts` 导出，不依赖 game-core。
- `work-quantization.test.ts`（5 个用例）用冻结位模式同时驱动配置函数与 core `roundMicro`：
  - 17 条合法位模式（0、-0、极小正数、半微邻点、2.5e-6 前邻点、安全整数下邻点等）逐项精确一致；
  - 6 条不可量化位模式双方一致失败（配置 `null` / core `NUMERIC_LIMIT`）；
  - 负数/NaN/±Inf 保留各自原语错误语义，配置认证输入不含负数；
  - 合法夹取（5e304→60000ms、minWorkMs 夹取）与超界量化一致；
  - **删除敏感证明**：`quantizeCertifiedWork(4e-7,{0,1}) === 1n` 直接断言，删除正数最小 1 提升即失败；
  - 两步 binary64 乘法 + `Math.round` 语义（2.5e-6 前邻点 → 3）保留。
- WorkBound 先认证后夹取顺序未变（`checkStageWork` 仍先拒绝 `certified:false`）。

## 6. R1-06 span 定义域纵深防御

- `certifySpan` 现在要求 `minG/maxG` 为正安全整数；0、负数、分数、NaN、∞、≥2^53 均返回 `REJECT/OUT_OF_DOMAIN`，不进入认证流程。
- 合法单克（n=1）仍退化接受；字段反序（minG>maxG≥1）仍为 `DEGENERATE_N`，由 `CFG03_BAND_RANGE` 报告；生产预算 128→4096、atanh/首末桶/有理快判均未改。
- `span-certification.test.ts` 增加 11 组非法端点防御用例；4602 点 oracle 回归保持通过。

## 7. 真实配置回归新增边界

| 用例 | 结果 |
|---|---|
| FIGHT 曲线 54000 + basic 6000（maxWorkMs 100000） | 等号通过 `ACCEPT` |
| FIGHT 曲线 54001 | `CFG04_STAGE_WORK`/`over-time` |
| FIGHT 曲线 500000（maxWorkMs=maxActive 500000） | 合法夹取通过 |
| TEMP_POPULATION 可达物理必败鱼 | 计入完整上界 → `over-time` |
| CAST 非有限派生上界 | canonical JSON 域内不可构造（>2^53 整数无法编码；可配置数值乘积 ≤ ~8.1e31 ≪ DBL_MAX），按审核要求记录限制；真实入口 fail-closed 证据由 FIGHT 除法路径（reelBaseMps=5e-324 + 小 cap）承担 |

真实 RELEASE ConfigApi 双基线对照：`EVIDENCE/release-configapi-before-after.json`（13 例，`inputIdentityMatches=true`）：三阶段 1e12、广告 1e10、未认证、物理必败、TEMP_POPULATION 必败由 `ACCEPT` 变为 `REJECT`；54000/54001、500000 夹取、永久排除、恢复 1e12 与 control 保持预期。

## 8. 证据与统计勘误

- `configapi-before-after.json` 更名为 `semantics-layer-before-after.json`，明确其为 `validateSemantics` 语义层对照；真实完整入口对照见 `release-configapi-before-after.json`；完整业务运行仍 `NOT_RUN`。
- 测试数量口径已修正（`TEST_REPORT.md` §1）：用例数、内部向量数、扫描数与采样点分别记录，不重复累计。

## 9. 联合回归（R1）

- `verify:be001` 163/163、`verify:be002` 101/101、`typecheck`、`build:cocos`、`typecheck:cocos`、联调 6/6、认证/量化 10/10、BE-002 资产 41/41、CLI `overall=PASS` 退出 0。
- G1-01…G1-05 PASS；G2/G3 未执行项保持 `NOT_RUN`。

## 10. 生产差异与未改动范围

- 相对 P4 的生产差异：新增私有 `work-quantization.ts`；`semantics.ts` 改为调用该函数；`span.ts` 端点防御。
- 未修改 `numeric.ts`、`curve.ts`、时间原语、RNG、公共契约、`package.json`/锁文件、正式配置内容、前端代码、设计分支。
