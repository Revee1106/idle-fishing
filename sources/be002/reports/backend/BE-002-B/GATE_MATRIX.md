# BE-002-B G1/G2/G3 门禁矩阵（R1 复核）

生产候选：`fix/be-002-b`（P1 `c93e350` → P2 `22a1faa` → P3 `fc8e608` → P4 `92be2d8` → R1 见 `EVIDENCE/checkpoints.txt`）。环境：Node v24.20.0 / V8 13.6.233.17-node.53 / Windows 10.0.19045 x64。

## G1（本轮必须全部通过）

| 门禁 | 入口 | 数量与结果 | 证据 | 状态 |
|---|---|---|---|---|
| G1-01 D01 认证与真实配置拒绝（X01–X02） | `span-certification.test.ts`（13 必需向量 + 4602 oracle + 11 组 OUT_OF_DOMAIN 防御）；`rework02-invariants` X01/X02 | 5/5 PASS；X01 n=2、X02 n=11/n=100 真实入口拒绝/接受 | `r1-span-quantization.txt`、`r1-verify-be001.txt` | **PASS** |
| G1-02 D03/D04 原语与双包一致性（X03–X04） | `math-golden.test.ts`；`curve-consistency.test.ts` | 10/10 + 6/6；ratio 44、curve 62+4±0+8 非有限+10 扫描、静态最大、`Object.is` | `r1-be002-assets.txt`、`r1-joint-curve.txt` | **PASS** |
| G1-03 阶段工作、广告预检、WorkBound 组合（X04–X08） | `stage-work-quantization.test.ts` 15/15（含 54000/54001/500000、TEMP_POPULATION 物理必败、CAST canonical 限制说明）；`work-quantization.test.ts` 5/5 | 真实 RELEASE 入口与配置/核心量化一致性 | `r1-verify-be001.txt`、`r1-span-quantization.txt`、`release-configapi-before-after.json` | **PASS** |
| G1-04 D05/D06 原语、黄金资产与 v2 比较器（X07–X11） | `cross-runtime.test.ts` 13/13；`core-math-report.test.ts` 10/10；`time-golden.test.ts` 8/8；`run-node.mjs` | 目标端 v3 报告执行 12 黄金；6 RNG、7 alpha=1、52 抽样、硬门禁 PASS、`REVIEW_REQUIRED`/`FAIL` 负向全阻断；core-math 131 项检查 | `r1-cross-runtime-cli.txt`、`cross-runtime-gates.json`、`r1-be002-assets.txt` | **PASS** |
| G1-05 全量回归、类型、构建、依赖与配置版本 | `verify:be001`、`verify:be002`、`typecheck`、`build:cocos`、`typecheck:cocos`、联调测试 | BE-001 163/163、BE-002 101/101、联调 6/6；全部退出码 0；无依赖/契约/版本漂移 | `r1-*.txt`、`SCOPE.md` | **PASS** |

G1 结论：五项全部通过（R1 后复核）。

## G2（需要业务模块，尚未具备）

| 门禁 | 状态 | 说明 |
|---|---|---|
| G2-01 M05 正式重量抽样（方案 C） | `NOT_RUN` | 生产 M05 尚未实现；本轮交付目标端黄金证据与测试侧候选资产。 |
| G2-02 M03/M06/FSM、节点、事务、恢复 | `NOT_RUN` | 首失败、节点同刻、拆分守恒、替代恢复实际路径待业务模块。 |

## G3（发行前验收）

| 门禁 | 状态 | 说明 |
|---|---|---|
| G3-01 跨运行时数学与抽样硬门禁 | `NOT_RUN`（目标端） | Node 侧通过（目标端黄金证据已纳入 v3 报告）；Cocos Web、微信 Android/iOS 未运行。D01 认证器只在配置部署环境（当前 Node）验收。 |
| G3-02 非 alpha=1 最终差异逐项裁决 | `NOT_RUN` | 无目标端报告；比较器现以 `REVIEW_REQUIRED`（退出码 2）强制逐项裁决，诊断差异不误判。 |
| G3-03 24h/单切片性能与连续=切片 | `NOT_RUN` | 完整业务未实现；仅专项微基准（`perf-be002b.*`）。 |
| G3-04 开发包整包、版本与旧档路径 | `NOT_RUN` | 首次发行前方案 A，无历史包/存档对象；仓库无正式内容包，已按缺件登记。 |

## 专项性能（非门禁，仅供参考）

`EVIDENCE/perf-be002b.json`：ratio 普通 92 ns、溢出回退 2.4 µs；lerpCurve 39/42 ns；certifySpan 1.2–14.5 µs；完整 RELEASE 校验 1.96 ms；24h 连续积分 222 ns、32 切片 11.2 µs；completionTimeMs 216 ns。微基准不构成业务性能结论。

## 状态汇总

- G1-01…G1-05：**PASS**（R1 复核）
- G2-01、G2-02：`NOT_RUN`
- G3-01…G3-04：`NOT_RUN`
- 综合验收状态：`PASS`（硬门禁通过且最终层一致）；`REVIEW_REQUIRED`/`FAIL` 路径已由测试覆盖。
- 结论：`BE-002-B_R1_READY_FOR_REVIEW`（不宣布 BE-002 / IF-002 整体通过）。
