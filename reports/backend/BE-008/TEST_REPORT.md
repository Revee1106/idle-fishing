# BE-008 测试报告

Windows x64，Node v24.20.0，npm 11.4.2，TypeScript 5.9.3。接管时完整命令退出 0，93/93；接管新增 15 项后 108/108；R1 定点整改新增 17 项后 125/125；**R2 定点整改新增 12 项后 BE-008 合计 137/137**。 [接管基线](evidence/takeover/verify-be008.txt) · [接管新增用例](evidence/final/targeted-final.txt) · [R1 红测](evidence-r1/red-before-fix.txt) · [R1 绿测](evidence-r1/green-after-fix.txt) · [R2 红测](evidence-r2/red-before-fix.txt) · [R2 绿测](evidence-r2/green-after-fix.txt)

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
| npm run verify:be008 | 137/137，完整 EngineApi、ApplicationApi、ReadApi 源码、消费者声明和正式运行链通过。 [日志](evidence/final/verify-be008.txt) · [R1 verify](evidence-r1/verify-be008.txt) · [R2 verify](evidence-r2/verify-be008.txt) |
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

## R1 定点整改测试（2026-12-04）

| 项 | 结果 | 证据 |
|---|---|---|
| 红测（整改前，真实生产引擎 + 准确 load/commit 语义的可控仓库） | 10 项按预期失败：R1-01A/B/C/E/F、R1-02A、R1-03A/B/D/F | [red-before-fix.txt](evidence-r1/red-before-fix.txt) |
| 绿测（整改后） | 17/17 通过（R1-01A—G、R1-02A—C、R1-03A—H） | [green-after-fix.txt](evidence-r1/green-after-fix.txt) |
| BE-008 全套 | 125/125（原 108 项业务断言全部保留） | [be008-suite.txt](evidence-r1/be008-suite.txt) |
| verify:be008 | 退出 0：源码类型检查、NodeNext/Cocos 声明消费、Node dist + Cocos ESM 运行链通过 | [verify-be008.txt](evidence-r1/verify-be008.txt) |
| 完整历史回归 | be001—be007、verify、typecheck、build:cocos、typecheck:cocos、曲线联调全部退出 0（见 [full-regression.txt](evidence-r1/full-regression.txt)） | — |

R1 用例说明：
- R1-01 使用真实 `createProductionFishingEngine`；可控仓库的 `load()` 精确返回最近一次 `COMMIT` 的物理快照，`commit()` 只在成功时更新快照，`recover()` 返回当前确认快照或注入结果；未使用“load 永远 EMPTY”的简化替身。
- R1-02 使用真实 `ConfigApi` RELEASE 校验的隐藏地区/隐藏位置夹具；同类型命令对未知 ID 与真实未披露 ID 的完整 `Result` 深比较一致。
- R1-03 的能力输入为明确的测试端口（`isAvailable` + `beginAd`），只验证协议与投影一致性，不冒充真实 SDK；真实广告事务仍为 IF-010。

## R2 最终定点整改测试（2026-12-04）

| 项 | 结果 | 证据 |
|---|---|---|
| 红测（整改前） | 8 项按预期失败：R2-01A—E/H（命令越过业务资格进入 beginAd）、R2-02A/B/C（无状态 FROZEN 被旧 VALID 复活/新建世代） | [red-before-fix.txt](evidence-r2/red-before-fix.txt) |
| 绿测（整改后） | 12/12 通过（R2-01A—I、R2-02A—E） | [green-after-fix.txt](evidence-r2/green-after-fix.txt) |
| BE-008 全套 | 137/137（原 125 项业务断言全部保留） | [be008-suite.txt](evidence-r2/be008-suite.txt) |
| verify:be008 | 退出 0：源码类型检查、NodeNext/Cocos 声明消费、Node dist + Cocos ESM 运行链 | [verify-be008.txt](evidence-r2/verify-be008.txt) |
| 完整历史回归 | be001—be008、verify、typecheck、build:cocos、typecheck:cocos、曲线联调全部退出 0 | [full-regression.txt](evidence-r2/full-regression.txt) |

R2 用例说明：广告业务状态通过合法 `LoadResult.VALID`（真实 `initializeState` 快照）注入；`FakeAdCoordinator.isAvailable` 返回 true，确保测试协调器不替代应用的业务资格检查；FROZEN 场景为可控仓库端口故障注入，不声明正式物理仓库允许非法扫描结果。
