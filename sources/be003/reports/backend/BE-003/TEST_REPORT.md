# BE-003 测试报告

环境为 Node v24.20.0、Windows x64。真实 RELEASE 测试均由已有 BE-001 夹具构造并重新封包，由正式 ConfigApi 返回 `ConfigSnapshot`。纯函数负向故障注入、固定 U53 以及受控 Distribution 分别在用例中标出。

| 命令 | 实际结果 | 证据 |
|---|---|---|
| 专项 RED | 三个文件因新模型入口尚不存在而失败，退出码 1 | [原始 RED](evidence/targeted-red.txt) |
| `npm run test:be003` | 24/24，零跳过 | [源码专项](evidence/targeted-green.txt) |
| Node 模型覆盖率 | 行 95.05%，分支 85.95%，函数 100% | [覆盖率](evidence/model-coverage.txt) |
| `npm run verify:be001` | 199/199，实际执行 4602 点生产跨度认证并通过 | [BE-001](evidence/verify-be001.txt) |
| `npm run verify:be002` | 155/155；原消费者及 dist 冒烟通过 | [BE-002](evidence/verify-be002.txt) |
| `npm run verify:be003` | 24/24；源码类型、NodeNext 包声明、Bundler Cocos 声明、正式 Node 包及 Cocos ESM 在 Node 中运行均通过 | [BE-003](evidence/verify-be003.txt) |
| `npm run verify` | 82/82；原 spike 入口含义保留 | [根回归](evidence/verify.txt) |
| `npm run typecheck` | 退出码 0 | [类型](evidence/typecheck.txt) |
| `npm run build:cocos` | 退出码 0；正式 models 发出 6 个 `.mjs` 与 6 个 `.d.mts` | [构建](evidence/build-cocos.txt) |
| `npm run typecheck:cocos` | 退出码 0 | [Cocos 类型](evidence/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | [双包联调](evidence/curve-consistency.txt) |
| 原 BE-002 完整 Node CLI | `PASS`、退出码 0；58 条冻结向量、12 条精确黄金、228 条数学及时间检查 | [原 CLI](evidence/legacy-node.txt) · [独立输出](evidence/legacy-node/) |
| BE-002 统一便携入口 | `PASS`、退出码 0；两个环境综合用例及冻结资产；实际加载正式 Cocos ESM | [便携运行](evidence/portable-node.txt) · [独立输出](evidence/portable-node/) |
| 真实 RELEASE 等待速率反例 | 配置接受、正式 `waitRate` 抛 `NUMERIC_LIMIT`。探针退出码 0 表示成功复现 | [最小反例与位模式](evidence/wait-rate-release.txt) |
| `npm audit` | 官方仓库，退出码 0 | [审计](evidence/npm-audit.txt) |

固定输出、错误组合、快照隔离及业务范围见 [验收矩阵](ACCEPTANCE_MATRIX.md)。M03-05 完整 EMPTY 仍待 FSM。Cocos 构建、声明和 Node 冒烟是本轮工程证据，保留既有跨运行时裁决。RELEASE 未认证等待速率的阻塞需负责人确认。 [问题与裁决](ISSUE_REPORT.md)
