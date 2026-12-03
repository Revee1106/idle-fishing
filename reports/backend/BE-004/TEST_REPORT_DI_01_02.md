# BE004-DI-01/02 整改联合回归

环境 Node v24.20.0，Windows x64。专项红测在 `2790820` 得到 7/28，退出码 1；候选绿测 28/28，退出码 0。新增端点认证文件行覆盖 96.49%，分支 94.44%。

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `npm run verify:be001` | 199/199，实际执行 4602 点生产跨度认证并通过 | [BE-001](evidence-di-01-02/verify-be001.txt) |
| `npm run verify:be002` | 155/155 | [BE-002](evidence-di-01-02/verify-be002.txt) |
| `npm run verify:be003` | 40/40 | [BE-003](evidence-di-01-02/verify-be003.txt) |
| `npm run verify:be004` | 56/56，含 N01～N12、F01～F16；NodeNext 与 Bundler 声明、Node dist 和 Node 加载 Cocos ESM 的正式模型链通过 | [BE-004](evidence-di-01-02/verify-be004.txt) |
| `npm run verify` | BE-000 82/82 | [根回归](evidence-di-01-02/verify.txt) |
| `npm run typecheck` | PASS | [类型](evidence-di-01-02/typecheck.txt) |
| `npm run build:cocos` | PASS | [构建](evidence-di-01-02/build-cocos.txt) |
| `npm run typecheck:cocos` | PASS | [Cocos 消费类型](evidence-di-01-02/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | [双包联调](evidence-di-01-02/curve-consistency.txt) |
| BE-002 Node CLI | PASS，58 条冻结向量、12 条黄金、228 项核心数学和时间检查 | [原始输出](evidence-di-01-02/legacy-node.txt) · [报告](evidence-di-01-02/legacy-node/) |
| BE-002 便携入口 | PASS，2 个环境综合用例及环境专项负载 | [构建](evidence-di-01-02/portable-build.txt) · [输出](evidence-di-01-02/portable-node.txt) · [报告](evidence-di-01-02/portable-node/) |
| 正式 M05 生产 sidecar | PASS，52 条抽样及 12 条独立精确黄金 | [原始输出](evidence-di-01-02/production-m05.txt) · [报告](evidence-di-01-02/production-m05/) |
| Node dist 和 Cocos ESM 模型链 | PASS，wait/species/individual/capture 的 1/1/3/5 随机消费、模型结果及空池一致 | [完整轨迹](evidence-di-01-02/dist-model-chain.txt) |
| `npm audit` | 0 漏洞 | [输出](evidence-di-01-02/npm-audit.txt) |

表中各项退出码为 0，历史回归零跳过。生产 M05 的 Cocos ESM 产物在 Node 加载。正式目标运行时及真机仍按原状态登记。 [整改验收矩阵](ACCEPTANCE_MATRIX_DI_01_02.md)

生产变更为两项配置门禁及 M04、M06 的必要防御。未触及 BE003-DI-01、冻结数学、时间、随机原语、公共契约、正式设计与配置、依赖锁和前端工程。旧 RELEASE 探针证据仍在历史目录，整改后使用独立证据目录。 [Git 范围](evidence-di-01-02/scope.txt)
