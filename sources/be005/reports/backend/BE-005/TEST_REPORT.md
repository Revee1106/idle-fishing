# BE-005 测试报告

运行环境 Windows x64，Node v24.20.0，npm 11.4.2。定点测试在对应正式方法尚未导出时分别执行红测，再使用正式入口运行绿测。测试命令退出码记录在日志末尾。

| 定点检查 | 红测 | 绿测 |
| --- | --- | --- |
| M07 · `node --test --test-reporter=tap tests/backend/be-005/experience.test.ts` | 0/14，退出 1，[原始日志](evidence/m07-red.txt) | 14/14，退出 0，[原始日志](evidence/m07-green.txt) |
| M08 · `node --test --test-reporter=tap tests/backend/be-005/economy.test.ts` | 0/10，退出 1，[原始日志](evidence/m08-red.txt) | 10/10，退出 0，[原始日志](evidence/m08-green.txt) |

## 完整联合回归

| 命令或验收 | 结果 | 原始证据 |
| --- | --- | --- |
| `npm run verify:be001` | 199/199；4602 点生产跨度认证与 R2-N07 通过 | [日志](evidence/verify-be001.txt) |
| `npm run verify:be002` | 155/155 | [日志](evidence/verify-be002.txt) |
| `npm run verify:be003` | 40/40 | [日志](evidence/verify-be003.txt) |
| `npm run verify:be004` | 64/64 | [日志](evidence/verify-be004.txt) |
| `npm run verify:be005` | 25/25，源码类型检查、NodeNext、Cocos Bundler 与双产物消费通过 | [日志](evidence/verify-be005.txt) |
| `npm run verify` | BE-000 82/82 | [日志](evidence/verify.txt) |
| `npm run typecheck` | PASS | [日志](evidence/typecheck.txt) |
| `npm run build:cocos` | PASS | [日志](evidence/build-cocos.txt) |
| `npm run typecheck:cocos` | PASS | [日志](evidence/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 双包联调 6/6 | [日志](evidence/curve-consistency.txt) |
| `node tests/backend/be-002/cross-runtime/run-node.mjs <out>` | 58 条旧冻结向量（6 条 RNG、52 条抽样），12 条精确黄金及 228 项数学与时间检查 PASS | [日志](evidence/legacy-node.txt) · [原始报告](evidence/legacy-node/) |
| `node tests/backend/be-002/portable/build.mjs`、`node tests/backend/be-002/portable/run-node.mjs run <out>` | Node 加载 Cocos ESM，通过 2 个环境综合用例和环境专项负载 | [构建](evidence/portable-build.txt) · [运行](evidence/portable-node.txt) · [原始报告](evidence/portable-node/) |
| `node tests/backend/be-004/run-production-m05.mjs run <out>` | 52 条生产抽样和 12 条独立精确黄金 PASS | [日志](evidence/production-m05.txt) · [原始报告](evidence/production-m05/) |
| `node tests/backend/be-004/dist-consumer.mjs` | 冻结正式链、空池分支与 1/1/3/5 随机轨迹一致 | [联合输出](evidence/be004-dist-model-chain.txt) |
| `node tests/backend/be-005/dist-consumer.mjs` | 完整 17 方法正式链，Node dist 与 Node 加载 Cocos ESM 三组输入同结果；成功、可行失败、物理必败分支均通过 | [联合输出](evidence/be005-dist-model-chain.txt) |
| `npm audit --registry=https://registry.npmjs.org` | 0 漏洞 | [日志](evidence/npm-audit.txt) |

联合回归测试零跳过。便携环境专项与正式模型链实测范围分别见原始结果，完整 24h 捕鱼、正式目标端及微信复验按冻结门禁登记。 [验收矩阵](ACCEPTANCE_MATRIX.md) · [剩余门禁](ISSUE_REPORT.md)
