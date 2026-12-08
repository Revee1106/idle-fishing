# BE-007 测试报告

- 环境：Windows x64，Node v24.20.0，npm 11.4.2，TypeScript 5.9.3。
- 工作区：`E:\idle-fishing-backend`（`dev/be-007`）。
- 所有命令退出码均为 0；无跳过、无 todo。原始输出见 `evidence/`。

## 1. BE-007 定点测试（33/33）

`npm run verify:be007`：

| 文件 | 用例数 | 覆盖 |
|---|---|---|
| `settle-core.test.ts` | 5 | 成功档案/五 scope/统计/XP、失败 XP、空竿、幂等、终止事实 |
| `ownership.test.ts` | 8 | TX-T01/02/03/04/16/17/18、当前版本售价 |
| `events.test.ts` | 9 | 替代奖励、EVENT-T01/02、全奖励类型、TX-T19、装备转换、发现、成就阶段、maxEventSteps |
| `records.test.ts` | 4 | TX-T12、里程碑、纪录历史、TX-T09 |
| `boundary.test.ts` | 3 | 非法 outcome/计划、ID 不匹配、普通结算 mustCommit |
| `engine-chain.test.ts` | 4 | 真实引擎闭环、TX-T13、CONS-T01、CONS-T02 |

结果：`tests 33 / pass 33 / fail 0`。证据：[verify-be007.txt](evidence/verify-be007.txt)。

- CONS-T01：8 小时、432 次捕获；一次推进 / 480 分钟分片 / 随机分片 / 预算 1 分片全部状态一致（547/1325/8913 切片）。
- CONS-T02：8 小时在线与离线结算状态一致；会话归因单独断言；432 次会话成功、45094 自动售金币。
- 双产物：`nodeDist: PASS`、`cocosEsmLoadedByNode: PASS`、`productionSettlement: REAL`。

## 2. 历史联合回归

| 命令 | 结果 | 原始证据 |
|---|---|---|
| `npm run verify:be001` | 199/199 | [verify-be001.txt](evidence/verify-be001.txt) |
| `npm run verify:be002` | 155/155 | [verify-be002.txt](evidence/verify-be002.txt) |
| `npm run verify:be003` | 40/40 | [verify-be003.txt](evidence/verify-be003.txt) |
| `npm run verify:be004` | 64/64 | [verify-be004.txt](evidence/verify-be004.txt) |
| `npm run verify:be005` | 25/25 | [verify-be005.txt](evidence/verify-be005.txt) |
| `npm run verify:be006` | 45/45 | [verify-be006.txt](evidence/verify-be006.txt) |
| `npm run verify:be007` | 33/33 + 消费 + dist | [verify-be007.txt](evidence/verify-be007.txt) |
| `npm run verify` | BE-000 82/82 | [verify.txt](evidence/verify.txt) |
| `npm run typecheck` | PASS | [typecheck.txt](evidence/typecheck.txt) |
| `npm run build:cocos` | PASS | [build-cocos.txt](evidence/build-cocos.txt) |
| `npm run typecheck:cocos` | PASS | [typecheck-cocos.txt](evidence/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 双包 6/6 | [curve-consistency.txt](evidence/curve-consistency.txt) |

以上 node:test 用例合计 649 条，全部通过。

## 3. 既有专项验收

| 命令 | 结果 | 证据 |
|---|---|---|
| `node tests/backend/be-002/cross-runtime/run-node.mjs <out>` | overall PASS；58 条旧冻结向量、12 条精确黄金、228 项数学/时间检查 | [legacy-node.txt](evidence/legacy-node.txt) · [原始报告](evidence/legacy-node/) |
| `node tests/backend/be-002/portable/build.mjs` + `run-node.mjs run <out>` | PASS；2 个环境综合用例与专项负载 | [portable-build.txt](evidence/portable-build.txt) · [portable-node.txt](evidence/portable-node.txt) · [原始数据](evidence/portable-node/) |
| `node tests/backend/be-004/run-production-m05.mjs run <out>` | PASS；52 条生产抽样 + 12 条独立精确黄金 | [production-m05.txt](evidence/production-m05.txt) · [原始数据](evidence/production-m05/) |
| `node tests/backend/be-004/dist-consumer.mjs` | PASS；Node dist 与 Cocos ESM 模型链一致 | [be004-dist-model-chain.txt](evidence/be004-dist-model-chain.txt) |
| `node tests/backend/be-005/dist-consumer.mjs` | PASS；17 方法完整模型链 | [be005-dist-model-chain.txt](evidence/be005-dist-model-chain.txt) |

## 4. 断言质量说明

- 失败路径均断言无资产变化或输入深等不变。
- 成功路径断言档案、统计、纪录、claims、金币流水、会话归因与 RNG 消耗。
- CONS 分片比较排除 stateRevision 与离线会话/会话流水元数据，其余业务字段、RNG、时间、鱼获、余额、纪录全部比较。
- RNG 断言使用正式 xoshiro128**；EXTRA 事件的 U 按 personal-event 流精确推进。
- 真实微信平台、真机性能、真实存档 IO 与广告 SDK 不在本轮范围。
