# BE-002-B 测试报告（R1 整改后）

环境：Node `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / V8 `13.6.233.17-node.53` / Windows `10.0.19045` x64。

## 1. 历史测试保护与数量口径

| 套件 | 整改前（基线 `01c2951` 实测） | R1 后（当前候选） | 变化说明 |
|---|---|---|---|
| BE-001 | 137/137 PASS（`EVIDENCE/baseline-be001.txt`） | **163/163 PASS**（`EVIDENCE/r1-verify-be001.txt`） | P1–P4 新增 16 项（span 4、stage-work 12、R2-N05 X01/X02 1）；R1 新增 work-quantization 5、span 防御 1、真实配置边界 3；无删除/跳过/弱化 |
| BE-002 | 60/60 PASS（`EVIDENCE/baseline-be002.txt`） | **101/101 PASS**（`EVIDENCE/r1-verify-be002.txt`） | P1–P4 新增 25 项；R1 新增跨运行时黄金/结构/状态 6 项、core-math 报告 10 项（含退出码映射 1 项） |

数量口径（不重复累计）：

- 测试用例数 = `node --test` 报告的 `tests` 数；内部向量、扫描与采样点只作为用例内部的断言数据，不计入用例数。
- `math-golden.test.ts`：**10 个测试用例**（ratio 与 curve 合计），内部覆盖 ratio 44 向量、curve 62 查询 + 5 ±0 + 8 非有限 + 10 条单调/伪零扫描（各扫描含 2–129 个采样点，不重复计用例）。
- `cross-runtime.test.ts`：**13 个测试用例**，内部覆盖 6 RNG、52 抽样、7 条 alpha=1 抽样向量、12 条目标端黄金及 10 类负向/对照场景。
- `core-math-report.test.ts`：**10 个测试用例**，内部报告计数：ratio 44、ratioInvalid 6、curve 66（62+4 ±0）、curveInvalid 4、quant 28、work 4、actionRate 10、completion 29、integrations 29、schedules 4、scheduleSlices 4。
- `time-golden.test.ts`：8 个用例，内部 28 量化参考 + 29 时间参考 + 4 调度。
- `work-quantization.test.ts`：5 个用例，17 条合法位模式、6 条不可量化位模式 + 5 条非法原语输入。
- `stage-work-quantization.test.ts`：15 个用例（R1 增加 3 个真实边界用例）。

历史冲突只按已批准设计依据修订：R2-N05（保留原冲突证据、X01/X02 补充、旧浮点末桶仅作诊断）与 R2-N07（`overloaded` → `CFG04_STAGE_WORK@/config/timing/fight`，`dead` 通过、`live` 拒绝不变）。

## 2. 假通过路径的修复前后对照（R1）

| 假通过路径 | 修复前 | 修复后 | 阻断证据 |
|---|---|---|---|
| 比较器自行重跑 12 黄金代替目标端证据 | `evaluateD05Gates` 用所在环境 `selectIndex` 计算黄金 | 目标报告 v3 `goldenOutcomes` 由目标端执行；比较器只消费并核对身份 | `cross-runtime.test.ts`：目标端黄金块、v2 旧报告 FAIL |
| 黄金集合为空/11 条/重复/替换 | `failures.length===0` 即通过 | 固定 12 条、ID/顺序/重复/缺失/多余/位模式身份/范围全检 | 同文件负向用例 6 类 |
| 报告非法也能比较 | 无完整结构核验 | baseline 与 candidate 均核验；null/数组/缺字段/错类型/非法安全整数/范围/`weight≠a+idx` 全阻断 | 同文件 malformed/tampered 用例 |
| 非线性最终差异被当成功 | 只有 `sampleSelectedExactMatch` | `PASS`/`REVIEW_REQUIRED`/`FAIL` 三态；CLI 退出码 0/2/1；诊断层差异不算失败 | 同文件 REVIEW_REQUIRED、诊断差异、非法非线性结果用例；`exitCodeFor` 测试 |
| 配置量化无真实一致性验证 | 仅在 `semantics.ts` 内联、只间接验证 | 抽为包内私有 `work-quantization.ts`；配置/核心同位模式逐项一致；正数最小 1 直接断言 | `work-quantization.test.ts`（删除提升逻辑即失败） |
| 认证器接收非法克重端点 | 仅检查安全整数（0/负数进入流程） | 正安全整数端点检查 → `REJECT/OUT_OF_DOMAIN` | `span-certification.test.ts` 防御用例 11 组 |
| 便携数学资产只生成 JSON | 无比较入口与负向验证 | v2 报告 + `compareCoreMathReport` + `runAcceptance` 骨架；CLI 实际核验并退出 | `core-math-report.test.ts` 12 类篡改/空集合/类型错误 |

## 3. 正式测试入口与结果

| 命令 | 退出码 | 结果 | 证据 |
|---|---|---|---|
| `npm run verify:be001` | 0 | 163/163 PASS（含 contracts/config 类型、构建、消费者、RELEASE fixture） | `EVIDENCE/r1-verify-be001.txt` |
| `npm run verify:be002` | 0 | 101/101 PASS + `BE-002 dist consumer OK` | `EVIDENCE/r1-verify-be002.txt` |
| `npm run typecheck` | 0 | 全仓类型检查通过 | `EVIDENCE/r1-typecheck.txt` |
| `npm run build:cocos` | 0 | game-core 双构建通过 | `EVIDENCE/r1-build-cocos.txt` |
| `npm run typecheck:cocos` | 0 | Cocos 消费者类型通过 | `EVIDENCE/r1-typecheck-cocos.txt` |
| `node --test tests/integration/curve-consistency.test.ts` | 0 | 6/6 PASS | `EVIDENCE/r1-joint-curve.txt` |
| `node --test tests/backend/be-001/span-certification.test.ts tests/backend/be-001/work-quantization.test.ts` | 0 | 10/10 PASS（含 4602 点认证回归） | `EVIDENCE/r1-span-quantization.txt` |
| `node --test tests/backend/be-002/math-golden.test.ts tests/backend/be-002/time-golden.test.ts tests/backend/be-002/cross-runtime.test.ts tests/backend/be-002/core-math-report.test.ts` | 0 | 41/41 PASS | `EVIDENCE/r1-be002-assets.txt` |
| `node tests/backend/be-002/cross-runtime/run-node.mjs` | 0 | `hardGatesPassed:true`、`overallStatus:PASS`、`overall:PASS`、digest `907e22c4` | `EVIDENCE/r1-cross-runtime-cli.txt`、`cross-runtime-gates.json` |

## 4. 独立黄金与期望来源

- D03 ratio（44 + 6 非法优先级）：`ratio-golden.json`（Python Fraction + 冻结候选 A 输出）与 `core-math-cases.json`（冻结错误语义）。
- D04 曲线（62 查询 + 4 ±0 查询 + 8 非有限 + 10 扫描 + 32 区间）：`tests/fixtures/curve-golden.json`，位模式与 `Object.is`。
- D01 认证（13 必需向量 + 4602 oracle）：`tests/backend/be-001/golden/span-oracle-4602.csv`。
- D05（58 向量 + 12 黄金 + 目标端 v3 报告）：`tests/backend/be-002/cross-runtime/`，`provenance.json` 记录来源 commit 与 SHA-256。
- D06（时间/量化/调度）：`d06-reference.json`（Python 整数参考）；`core-math-cases.json` 补充 work/actionRate 与等分切片重放期望。
- 真实 RELEASE ConfigApi 双基线对照：`EVIDENCE/release-configapi-before-after.json`（13 例，`inputIdentityMatches=true`）；语义层对照保留在 `semantics-layer-before-after.json`。

## 5. `NOT_RUN` 与未覆盖项

- M05 正式克重抽样（G2-01）、M03/M06/FSM/事务/离线恢复（G2-02）：`NOT_RUN`。
- Cocos Web、微信 Android/iOS 目标端数学/抽样门禁：`NOT_RUN`。
- 24h ≤200 ms、单切片 ≤4 ms、连续=切片业务级性能：`NOT_RUN`（仅专项微基准）。
- 历史配置包/存档装载、正式发行版本回归：`NOT_RUN`（首次发行前方案 A）。
- 非线性 `alpha!=1` 跨运行时最终差异：无目标端报告，未发生，禁止自动放行。
