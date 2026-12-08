# BE-002-C 测试报告

## 正式回归

| 入口 | 结果 | 完整输出 |
|---|---|---|
| `node --test tests/backend/be-002/environment.test.ts` | 11/11，零跳过 | [环境测试](evidence/environment.txt) |
| `npm run verify:be001` | 163/163，实际执行并通过 4602 点生产跨度认证 | [BE-001](evidence/verify-be001.txt) |
| `npm run verify:be002` | 132/132，含全部新增环境测试，Node/Cocos 消费者类型检查及 dist 冒烟通过 | [BE-002](evidence/verify-be002.txt) |
| `npm run typecheck` | 退出码 0 | [类型检查](evidence/typecheck.txt) |
| `npm run build:cocos` | 退出码 0，环境模块 7 对 ESM/声明，另发出所需依赖 | [Cocos 构建](evidence/build-cocos.txt) |
| `npm run typecheck:cocos` | 退出码 0 | [Cocos 类型检查](evidence/typecheck-cocos.txt) |
| `npm run verify` | 82/82，根类型检查及 Cocos 构建通过 | [全量入口](evidence/verify.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | [双包联调](evidence/curve-consistency.txt) |
| `node tests/backend/be-002/cross-runtime/run-node.mjs`（使用 BE-002-C 输出目录） | `PASS`、退出码 0，6 RNG、52 抽样、7 条线性精确检查与 12 条目标端黄金通过 | [CLI](evidence/cross-runtime.txt) · [门禁 JSON](evidence/cross-runtime/cross-runtime-gates.json) |
| 正式 Cocos ESM 产物 | Bundler 类型消费退出码 0，与 Node 正式包在 Node 上运行同一环境案例结果相同 | [产物类型](evidence/environment-cocos-types.txt) · [产物冒烟](evidence/environment-cocos-smoke.txt) |
| `npm audit`（官方仓库） | 退出码 0 | [审计输出](evidence/npm-audit.txt) |

## 边界、随机状态与恢复

- C1 使用锚点、前后 1 ms、整点与非整点相位、午夜、临近安全整数上限和负结果验证公式与取整。C2 比较首次初始化和两次切换后的实际四词状态，验证两次 U53 成本。另测正权重反序、零权、单候选、固定时长、极端安全整数时长和同天气重选。
- C3 覆盖逻辑树空集、NOT、缺失上下文、缺失引用、非法谓词及 32/33 层和 1024/1025 节点边界。C4 同刻验证到期释放同组、新天气和日相、事件稳定顺序、chance=0/1 与各路径消费。首个边界每流累计 7 次 U53，下一检查后累计 10 次，同组阻断仍递进 nextCheck。
- C5 检查临时种群出现与到期移除、同组阻断时无修正、稳定顺序、显式禁止与零权重，以及改动查询结果后配置和候选保持原值。
- C6/C7 在两个配置版本、每版两个地区上比较固定和随机时间片、单节点片、交替预算、JSON 恢复及停在边界后继续。逐值比较游标、天气、边界、全部 active 事件及 nextChecks、每条环境随机流四词、非环境流、环境快照、在有效期内的临时种群及修正。
- 失败路径验证反向时间、非法预算、缺失区域/天气/版本、非法 RNG、丢失环境流/检查项及损坏的 active 组。独立用例分别击中天气、首次事件检查、重复检查和事件到期溢出，输入深等保持。CFG06 非正周期和持续期用真实 RELEASE 入口拒绝，纯函数的防御性输入单独验证。

## 24 小时环境性能

使用 [可复现测试 fixture](../../../tests/backend/be-002/environment-perf.ts)，基于 BE-001 fixture 覆盖 3 个合成地区、6 个周期事件、一个有效配置版本，固定 rootSeed 1314159。每次推进 86,400,000 ms 真实逻辑时间，分片预算 48 个节点，266 片。预热 2 次，计量 5 次。

| 项目 | 实测 |
|---|---|
| Node / V8 / 硬件 | Node v24.20.0、V8 13.6.233.17-node.53、Windows x64、i5-8250U、8 逻辑 CPU |
| 边界处理 | 日相 24、天气切换 2640、环境事件检查 8886 |
| 有效事件变化 | 开始 1520、到期 1518 |
| 连续推进 | 31.78–90.56 ms |
| 分片总耗时 | 50.99–116.35 ms |
| 最大单片 | 6.31 ms，最高样本超过 4 ms 观察值，低于 8 ms 观察值 |
| 一致性 | 每次采样完整状态、四词 RNG、快照、投影、非环境流和实际处理次数一致 |

测量仅覆盖环境模块。Cocos Web、微信真机、完整 24 小时捕鱼和存档恢复事务维持 `NOT_RUN`。 [逐次测量和完整 fixture 参数](evidence/environment-performance.json)
