# BE-002-B 测试报告

环境：Node `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / V8 `13.6.233.17-node.53` / Windows `10.0.19045` x64。

## 1. 历史测试保护

| 套件 | 整改前（基线 `01c2951`，临时 worktree 实测） | 整改后（`fix/be-002-b`） | 变化说明 |
|---|---|---|---|
| BE-001 | 137/137 PASS（`EVIDENCE/baseline-be001.txt`） | 154/154 PASS（`EVIDENCE/p4-verify-be001.txt`） | 新增 `span-certification` 4 项、`stage-work-quantization` 12 项、R2-N05 X01/X02 1 项；无删除、无跳过、无弱化 |
| BE-002 | 60/60 PASS（`EVIDENCE/baseline-be002.txt`） | 85/85 PASS（`EVIDENCE/p4-verify-be002.txt`） | 新增 `math-golden` 10 项、`cross-runtime` 7 项、`time-golden` 8 项；原有数学/时间断言保留 |

历史冲突只按已批准的设计依据修订：R2-N05（保留原始冲突证据、X01/X02 补充、旧浮点末桶仅作诊断）与 R2-N07（`overloaded` 的 `ok:true` → `CFG04_STAGE_WORK@/config/timing/fight`，`dead` 通过、`live` 超界拒绝不变）。其他历史预期未改。

## 2. 整改前缺陷证据（同一黄金数据）

- `EVIDENCE/pre-fix-golden-failures.json`：基线实现跑本轮黄金数据，ratio 39/44、curve 查询 51/62；失败 id：ratio `C2,C3,C4,O21,O24`，curve `P008,P009,P012,X05,X07,L03,L04,L05,R02,R05,R09b`。
- `EVIDENCE/configapi-before-after.json`：同一批重封 RELEASE fixture 的语义层前后对照——`cast/prepare/fight-1e12`、`ad-speed-1e10`、`fight-uncertified-basic`、`physical-failure` 由整改前 ACCEPT 变为整改后 REJECT；`control`、`permanently-ineligible`、`recovery-1e12` 保持 ACCEPT。

## 3. 正式测试入口与结果

| 命令 | 退出码 | 结果 | 证据 |
|---|---|---|---|
| `npm run verify:be001` | 0 | 154/154 PASS（含 contracts/config 类型、构建、消费者、RELEASE fixture、新增黄金与门禁） | `EVIDENCE/p4-verify-be001.txt` |
| `npm run verify:be002` | 0 | 85/85 PASS + `BE-002 dist consumer OK` | `EVIDENCE/p4-verify-be002.txt` |
| `npm run typecheck` | 0 | 全仓 `tsc -p tsconfig.test.json` 通过 | `EVIDENCE/p4-typecheck.txt` |
| `npm run build:cocos` | 0 | game-core 双构建通过 | `EVIDENCE/p4-build-cocos.txt` |
| `npm run typecheck:cocos` | 0 | Cocos 消费者类型通过 | `EVIDENCE/p4-typecheck-cocos.txt` |
| `node --test tests/integration/curve-consistency.test.ts` | 0 | 6/6 PASS | `EVIDENCE/p4-joint-curve.txt` |
| `node --test tests/backend/be-001/span-certification.test.ts` | 0 | 4/4 PASS（含 4602 点认证回归） | `EVIDENCE/p4-span-oracle.txt` |
| `node --test tests/backend/be-002/math-golden.test.ts` | 0 | 10/10 PASS | `EVIDENCE/p4-math-golden.txt` |
| `node tests/backend/be-002/cross-runtime/run-node.mjs` | 0 | 硬门禁全通过（`hardGatesPassed:true`，digest `907e22c4`） | `EVIDENCE/p4-cross-runtime.txt`、`cross-runtime-gates.json` |

新增测试明细：

- BE-001：`span-certification.test.ts` 4（13 必需向量、诊断/预算映射、退化与安全整数域、4602 oracle）；`stage-work-quantization.test.ts` 12（三阶段 1e12 拒绝、亚微派生、有限大值夹取、四阶段时长顺序、等号/+1 micro、schema、广告、恢复、物理必败、未认证不可掩盖、多路径正反序）。
- BE-002：`math-golden.test.ts` 10（ratio 44 向量、错误优先级、A/K/D 单调扫描、溢出边界邻点；curve 62 查询、±0、非有限、10 扫描、accepted-limit）；`cross-runtime.test.ts` 7（6 RNG、52 抽样结构、7 条 alpha=1 精确、12 黄金、v2 门禁、篡改负例、跨端数学报告）；`time-golden.test.ts` 8（28 量化参考、半微/安全整数邻点、速率优先级、两种 null、零长度阈值、大 Nat、参考候选/积分、切片与首次完成锁存）。
- 联调：`curve-consistency.test.ts` 6（62 查询逐位一致、±0、失败语义与 schema、32 区间静态最大与采样覆盖、10 扫描单调与静态覆盖、真实 ConfigApi 曲线字段错误）。

## 4. 独立黄金与期望来源

- D03 ratio（44 向量含 P004–P007）：`tests/backend/be-002/golden/ratio-golden.json`，期望来自 `company/B-D03/evidence/ref-out.json`（Python Fraction）与冻结候选 A 输出；溢出回退逐位对参考，普通路径单列 ulp；A/K/D 单调扫描来自 `vectors-in.json`。
- D04 曲线（94 有限 + 5 ±0 + 8 非有限 + 10 扫描）：`tests/fixtures/curve-golden.json`，期望来自冻结候选 A/R2 结果与 Python 精确参考；值一律用 IEEE-754 位模式，`Object.is` 比较；R01/R03/R04 锚点下溢与 R09/R10 限制按冻结口径保留。
- D01 认证（13 必需向量 + 4602 点 oracle）：`tests/backend/be-001/golden/span-oracle-4602.csv`，逐行 `certVerdict` 与 `exactAccept` 双口径一致。
- D05（58 向量 + 12 黄金）：`tests/backend/be-002/cross-runtime/`，数据逐字迁入并记录来源 commit 与 SHA-256（`provenance.json`）；RNG 使用生产实现；`alpha=1` 索引/重量用独立整数参考复核。
- D06（142 条专项数据中的时间/量化子集）：`tests/backend/be-002/golden/d06-reference.json`（Python 整数参考）。

## 5. `NOT_RUN` 与未覆盖项

- M05 正式克重抽样（G2-01）、M03/M06/FSM/事务/离线恢复（G2-02）：`NOT_RUN`；本轮仅交付验证资产与测试侧方案 C。
- Cocos Web、微信 Android、微信 iOS 真机数学/抽样门禁：`NOT_RUN`（Web/微信未构建运行环境）。
- 24h ≤200 ms、单切片 ≤4 ms、连续=切片业务级性能：`NOT_RUN`；仅完成专项微基准复测（见 `EVIDENCE/perf-be002b.*`）。
- 历史配置包/存档装载、正式发行版本回归：`NOT_RUN`（首次发行前方案 A，无兼容对象）。
- 非线性 `alpha!=1` 跨运行时最终差异：无目标端报告，未发生，禁止自动放行。
