# BE-004 测试报告

环境为 Node v24.20.0、Windows x64。Cocos ESM 在 Node 中加载验证。专项 RED 在冻结基线上缺少新 API，5 项均失败、退出码 1。最终专项 28/28、零跳过；正式 models 文件合计行覆盖 86.26%。两项真实 RELEASE 缺口探针成功复现，退出码 0 表示已获得预期错误证据。

| 命令 | 结果 | 证据 |
|---|---|---|
| `npm run verify:be001` | 199/199，实际执行 4602 点生产跨度认证通过，退出码 0 | [输出](evidence/verify-be001.txt) |
| `npm run verify:be002` | 155/155，退出码 0 | [输出](evidence/verify-be002.txt) |
| `npm run verify:be003` | 40/40，退出码 0 | [输出](evidence/verify-be003.txt) |
| `npm run verify:be004` | 28/28，NodeNext 与 Bundler 类型消费、两种 dist ESM 冒烟、生产 M05 便携构建均通过，退出码 0 | [输出](evidence/verify-be004.txt) |
| `npm run verify` | BE-000 82/82，退出码 0 | [输出](evidence/verify.txt) |
| `npm run typecheck` | 退出码 0 | [输出](evidence/typecheck.txt) |
| `npm run build:cocos` | 退出码 0，正式 models 11 个 .mjs 与 11 个 .d.mts | [输出](evidence/build-cocos.txt) |
| `npm run typecheck:cocos` | 退出码 0 | [输出](evidence/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6，退出码 0 | [输出](evidence/curve-consistency.txt) |
| 既有 BE-002 Node 跨运行时 CLI | PASS，58 条冻结向量、12 条黄金、228 项核心数学及时间检查，退出码 0 | [输出](evidence/legacy-node.txt) · [原始报告](evidence/legacy-node/) |
| 既有 BE-002 便携入口 | PASS，2 个环境综合用例及环境专项负载，退出码 0 | [构建](evidence/portable-build.txt) · [输出](evidence/portable-node.txt) · [原始报告](evidence/portable-node/) |
| 正式 M05 Node 加载 Cocos ESM sidecar | PASS，52 条正式生产抽样及 12 条独立精确黄金，退出码 0 | [输出](evidence/production-m05.txt) · [原始报告](evidence/production-m05/m05-production-raw.json) |
| RELEASE 模型链 dist 对照 | 两份 dist 的模型计划、RNG 轨迹和空池结果一致，退出码 0 | [完整轨迹](evidence/dist-model-chain.txt) |
| `npm audit` | 0 漏洞，退出码 0 | [输出](evidence/npm-audit.txt) |

固定种子 89 的 RELEASE 组合逐步锁定 10 项 U53 的位模式及对应 4 词状态。消费顺序为 wait 1 次、species 1 次、individual 3 次、capture 5 次。正式个体为 RECORD 169 g，计划全量为 `20781879195` 微工作；基础 `5500000000`，额外 `15281879195`。空池组合仅推进 wait 流。 [专项 RED](evidence/targeted-red.txt) · [专项 GREEN](evidence/targeted-green.txt) · [最小 RELEASE 反例](evidence/release-conflicts.txt)
