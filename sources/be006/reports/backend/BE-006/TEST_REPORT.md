# BE-006 测试报告

Windows x64，Node v24.20.0，npm 11.4.2。BE-006 源码定点回归 **45/45**，包含 12 项启动控制、10 项咬钩事件、16 项 FSM／CONS、7 项额外边界。历史与新增测试零跳过。 [定点 TAP](evidence/fsm-targeted.txt)

| 命令或验收 | 结果 | 原始证据 |
| --- | --- | --- |
| `npm run verify:be001` | 199/199，4602 点生产跨度认证通过 | [输出](evidence/verify-be001.txt) |
| `npm run verify:be002` | 155/155 | [输出](evidence/verify-be002.txt) |
| `npm run verify:be003` | 40/40 | [输出](evidence/verify-be003.txt) |
| `npm run verify:be004` | 64/64 | [输出](evidence/verify-be004.txt) |
| `npm run verify:be005` | 25/25 | [输出](evidence/verify-be005.txt) |
| `npm run verify:be006` | 45/45，源码类型、NodeNext、Cocos Bundler、Node dist 和 Cocos ESM 产物运行链通过 | [输出](evidence/verify-be006.txt) |
| `npm run verify` | BE-000 82/82 | [输出](evidence/verify.txt) |
| `npm run typecheck` | PASS | [输出](evidence/typecheck.txt) |
| `npm run build:cocos` | PASS | [输出](evidence/build-cocos.txt) |
| `npm run typecheck:cocos` | PASS | [输出](evidence/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 双包 6/6 | [输出](evidence/curve-consistency.txt) |
| BE-002 Node CLI | PASS，58 条旧冻结向量、12 条精确黄金、228 项数学及时间检查 | [输出](evidence/legacy-node.txt) · [原始数据](evidence/legacy-node/) |
| BE-002 便携验收 | PASS，2 个环境综合用例及专项负载 | [构建](evidence/portable-build.txt) · [输出](evidence/portable-node.txt) · [原始数据](evidence/portable-node/) |
| BE-004 正式 M05 sidecar | PASS，52 条生产抽样和 12 条独立精确黄金 | [输出](evidence/production-m05.txt) · [原始数据](evidence/production-m05/) |
| BE-004 正式模型链 | PASS，含冻结 1/1/3/5 轨迹 | [输出](evidence/be004-dist-model-chain.txt) |
| BE-005 完整 CoreApi 模型链 | PASS，17 方法及三类终止事实 | [输出](evidence/be005-dist-model-chain.txt) |
| BE-006 正式状态机双产物链 | PASS，预算 1 分片内实际推进并传递结算事实，显式测试适配器 | [输出](evidence/be006-dist-chain.txt) |
| 官方 registry 审计 | 0 漏洞 | [输出](evidence/npm-audit.txt) |

全部联合命令退出 0。八小时测试内容仅覆盖已实现的状态机、世界、账务及测试适配器终止事实。Node 加载 Cocos ESM 属于产物消费验证，目标平台、完整事务和 24 小时性能以问题报告为准。 [验收矩阵](ACCEPTANCE_MATRIX.md) · [问题与剩余门禁](ISSUE_REPORT.md)
