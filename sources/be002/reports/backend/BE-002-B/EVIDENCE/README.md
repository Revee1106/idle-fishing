# BE-002-B 证据索引（R1 整改后）

所有结果来自 `fix/be-002-b` 的实际生产提交；`baseline-*` 为生产基线 `01c2951` 的实测归档。

| 文件 | 内容 |
|---|---|
| `checkpoints.txt` | P1–P4 与 R1 检查点 SHA 台账 |
| `baseline-be001.txt` / `baseline-be002.txt` | 整改前基线套件：BE-001 137/137、BE-002 60/60（临时 worktree 实测） |
| `pre-fix-golden-failures.json` | 基线实现跑本轮黄金数据的失败清单（ratio 5 条、curve 11 条） |
| `semantics-layer-before-after.json` | **语义层**（`validateSemantics`）整改前后对照（原 `configapi-before-after.json`，已按审核意见更名） |
| `release-configapi-before-after.json` | **真实完整 RELEASE ConfigApi** 双生产基线对照（基线 `01c2951` vs 当前候选，13 例，`inputIdentityMatches=true`） |
| `r1-verify-be001.txt` / `r1-verify-be002.txt` | R1 联合回归：BE-001 163/163、BE-002 101/101 |
| `r1-typecheck.txt` / `r1-build-cocos.txt` / `r1-typecheck-cocos.txt` | 类型检查与 Cocos 双构建（退出码 0） |
| `r1-joint-curve.txt` | 双包曲线一致性 6/6 |
| `r1-span-quantization.txt` | 认证器 5/5（含 4602 oracle 与端点防御）、配置量化一致性 5/5 |
| `r1-be002-assets.txt` | 数学黄金 10/10、时间 8/8、跨运行时 13/13、core-math 10/10 |
| `r1-cross-runtime-cli.txt` | 跨运行时 CLI 最终输出：`hardGatesPassed:true`、`overallStatus:PASS`、`overall:PASS`、退出码 0 |
| `cross-runtime-node-report.json` | 目标端 v3 报告：6 RNG + 52 抽样 + 12 条本机实际执行的黄金（摘要 `907e22c4`） |
| `cross-runtime-gates.json` | 门禁摘要（候选/基线结构、黄金完整性、综合状态、core-math 核验） |
| `core-math-node-report.json` | 便携核心数学报告 v2（ratio/curve/量化/速率/时间/积分/调度，含 checked 计数） |
| `p1-*` / `p2-*` / `p3-*` / `p4-*` | P1–P4 检查点的历史回归与命令输出 |
| `p4-git-scope.txt` / `p4-scope-versions.txt` | Git 范围、依赖方向、版本与配置包核对 |
| `perf-be002b.json` / `perf-be002b.txt` | 专项性能复测（环境、预热、样本、结果） |

## 复现命令

```bash
npm run verify:be001
npm run verify:be002
npm run typecheck
npm run build:cocos
npm run typecheck:cocos
node --test tests/integration/curve-consistency.test.ts
node --test tests/backend/be-001/span-certification.test.ts tests/backend/be-001/work-quantization.test.ts
node --test tests/backend/be-002/math-golden.test.ts tests/backend/be-002/time-golden.test.ts tests/backend/be-002/cross-runtime.test.ts tests/backend/be-002/core-math-report.test.ts
node tests/backend/be-002/cross-runtime/run-node.mjs
node tests/backend/be-002/tools/perf-be002b.mjs
```

真实 RELEASE 双基线对照复现：

```bash
git worktree add /path/to/baseline 01c2951f259b54b0ee0fa1e2794adf059932f9a2 --detach
node tests/backend/be-001/tools/release-configapi-compare.mjs /path/to/baseline before.json
node tests/backend/be-001/tools/release-configapi-compare.mjs . after.json
node tests/backend/be-001/tools/release-configapi-compare.mjs --merge before.json after.json merged.json
```

## 跨运行时 I/O 契约（供后续 Cocos Web / 微信接入）

- `runner.ts`：纯 TypeScript（无 Node/Cocos/微信 API）；输入向量包 + 12 黄金输入 JSON，输出 v3 报告（含目标端黄金结果）与 core-math v2 报告。
- `compare.ts`：结构校验、黄金完整性、v2 分层比较、PASS/REVIEW_REQUIRED/FAIL 判定与 core-math 比较；可用于任意两端报告对照。
- `assemble.ts` / `harness.ts`：纯 JSON 输入装配与 CLI 同源判定路径。
- `run-node.mjs`：仅 Node 文件读写外壳；其它目标端只需“读 JSON → 调 runAcceptance/build → 导出 JSON”。

## NOT_RUN

G2-01（M05）、G2-02（M03/M06/FSM/事务）、G3-01…G3-04（目标端、非线性差异、24h/单切片业务性能、发行包/版本回归）均未运行；本目录不包含其伪造结论。
