# BE-008 测试报告

Windows x64，Node v24.20.0，npm 11.4.2，TypeScript 5.9.3。接管时完整命令退出 0，93/93。最终新增 15 项定点回归，BE-008 合计 108/108。 [接管基线](evidence/takeover/verify-be008.txt) · [新增用例](evidence/final/targeted-final.txt)

## 联合测试

| 验证 | 结果 |
|---|---|
| npm run verify:be001 | 199/199，4602 点生产跨度认证实际执行并通过。 [日志](evidence/final/verify-be001.txt) |
| npm run verify:be002 | 155/155。 [日志](evidence/final/verify-be002.txt) |
| npm run verify:be003 | 40/40。 [日志](evidence/final/verify-be003.txt) |
| npm run verify:be004 | 64/64。 [日志](evidence/final/verify-be004.txt) |
| npm run verify:be005 | 25/25。 [日志](evidence/final/verify-be005.txt) |
| npm run verify:be006 | 45/45。 [日志](evidence/final/verify-be006.txt) |
| npm run verify:be007 | 60/60。原 432 次捕获与综合 119 次捕获的八小时 CONS、R2 六项均通过。 [日志](evidence/final/verify-be007.txt) |
| npm run verify:be008 | 108/108，完整 EngineApi、ApplicationApi、ReadApi 源码、消费者声明和正式运行链通过。 [日志](evidence/final/verify-be008.txt) |
| npm run verify | BE-000 82/82。 [日志](evidence/final/verify.txt) |
| npm run typecheck / build:cocos / typecheck:cocos | 全部通过。 [类型](evidence/final/typecheck.txt) · [构建](evidence/final/build-cocos.txt) · [Cocos 类型](evidence/final/typecheck-cocos.txt) |
| 双包曲线联调 | 6/6。 [日志](evidence/final/curve-consistency.txt) |
| BE-002 Node CLI 与便携验收 | 58 条冻结向量、12 条独立黄金、228 项数学和时间检查、2 项便携环境用例通过。 [Node CLI](evidence/final/legacy-node.txt) · [便携](evidence/final/portable-node.txt) |
| BE-004 正式 M05 sidecar | 52 条生产抽样、12 条独立精确黄金通过。 [日志](evidence/final/production-m05.txt) |
| BE-004～008 双产物 | Node 中运行两套正式产物，五组均通过。 [BE-004](evidence/final/be004-dist-model-chain.txt) · [BE-005](evidence/final/be005-dist-model-chain.txt) · [BE-006](evidence/final/be006-dist-model-chain.txt) · [BE-007](evidence/final/be007-dist-model-chain.txt) · [BE-008](evidence/final/be008-dist-model-chain.txt) |
| npm audit | 使用 npm 官方 registry，0 漏洞。 [日志](evidence/final/npm-audit.txt) |

上述命令均退出 0，正式套件零跳过。BE-008 双产物正式引擎从初始可读档买饵扣 20 金、手动开钓、捕获并成功结算 1 次，资产、回执与 revision 对照一致。

## 接管证据和门禁

新增故障用例验证未确认候选不可见、正常拒绝回执幂等、技术失败不消费序号、真实同刻捕获和下一竿顺序、真实钱包节点、隐藏对象和游标，以及删除与恢复边界。 [验收矩阵](ACCEPTANCE_MATRIX.md) · [范围核验](evidence/final/scope.txt)

首次建档/删除/恢复的协调测试使用可控端口。物理存档、真实广告、SAVE-T06、完整 24 小时捕鱼性能、真实 Cocos/微信目标端和发行门禁待后续工作包。 [未执行边界](ISSUE_REPORT.md)
