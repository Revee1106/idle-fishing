# BE-002-B 证据索引

所有结果来自 `fix/be-002-b` 的实际生产提交；`baseline-*` 为生产基线 `01c2951` 的实测归档。

| 文件 | 内容 |
|---|---|
| `checkpoints.txt` | P1–P4 检查点 SHA 与最终 HEAD（P4 提交后记录） |
| `baseline-be001.txt` / `baseline-be002.txt` | 整改前基线套件：BE-001 137/137、BE-002 60/60（临时 worktree 实测） |
| `pre-fix-golden-failures.json` | 基线实现跑本轮黄金数据的失败清单（ratio 5 条、curve 11 条） |
| `configapi-before-after.json` | 同一 RELEASE fixture 的语义层整改前后对照（三阶段 1e12、广告 1e10、未认证、物理必败等） |
| `p1-be002-full.txt` / `p1-golden-post-fix.txt` | P1 检查点 BE-002 70/70 与黄金测试 10/10 |
| `p2-verify-be001.txt` / `p2-verify-be002.txt` / `p2-joint-curve.txt` | P2 检查点 verify 与联调 6/6 |
| `p3-be002-full.txt` / `p3-verify-be002.txt` / `p3-cross-runtime-cli.txt` | P3 检查点 BE-002 85/85、verify、跨运行时 CLI |
| `cross-runtime-node-report.json` | 当前 Node 运行时 `b-d05-cross-runtime-report-v2` 原始报告（摘要 `907e22c4`） |
| `cross-runtime-gates.json` | 硬门禁摘要（结构、6 RNG、7 条 alpha=1、12 黄金、BigInt、最终层差异记录） |
| `core-math-node-report.json` | 便携核心数学黄金报告（D03/D04/D06，纯 JSON I/O 契约） |
| `p4-verify-be001.txt` / `p4-verify-be002.txt` | P4 正式命令：BE-001 154/154、BE-002 85/85 |
| `p4-typecheck.txt` / `p4-build-cocos.txt` / `p4-typecheck-cocos.txt` | 类型检查与 Cocos 双构建（退出码 0） |
| `p4-joint-curve.txt` / `p4-span-oracle.txt` / `p4-math-golden.txt` | 联调 6/6、D01 oracle 4/4、数学黄金 10/10 |
| `p4-cross-runtime.txt` | 跨运行时 CLI 最终输出（`hardGatesPassed:true`） |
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
node --test tests/backend/be-001/span-certification.test.ts
node --test tests/backend/be-002/math-golden.test.ts
node tests/backend/be-002/cross-runtime/run-node.mjs
node tests/backend/be-002/tools/perf-be002b.mjs
```

## 跨运行时 I/O 契约（供后续 Cocos Web / 微信接入）

- `tests/backend/be-002/cross-runtime/runner.ts`：纯 TypeScript，无 Node/Cocos/微信 API；输入为向量包/黄金输入 JSON，输出为 `b-d05-cross-runtime-report-v2` 与 `be002-core-math-report-v1` JSON。
- `compare.ts`：结构校验、v2 分层比较与硬门禁；可用于任意两端报告对照。
- `run-node.mjs`：仅 Node 文件读写封装；其它目标端只需提供等价的“读 JSON → 调 runner → 导出 JSON”外壳。

## NOT_RUN

G2-01（M05）、G2-02（M03/M06/FSM/事务）、G3-01…G3-04（目标端、非线性差异、24h/单切片业务性能、发行包/版本回归）均未运行；本目录不包含其伪造结论。
