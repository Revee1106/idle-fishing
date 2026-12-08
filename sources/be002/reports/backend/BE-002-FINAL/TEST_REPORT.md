# BE-002 FINAL-01 测试报告

## 正式回归

| 检查 | 实际结果 | 输出 |
|---|---|---|
| `node --test tests/backend/be-002/portable-acceptance.test.ts` | 6/6，退出码 0 | [便携正式测试](evidence/targeted.txt) |
| `npm run verify:be001` | 199/199，退出码 0，4602 点生产跨度认证实际执行并通过 | [BE-001](evidence/verify-be001.txt) |
| `npm run verify:be002` | 155/155，退出码 0，类型消费者及 dist 冒烟通过 | [BE-002](evidence/verify-be002.txt) |
| `npm run verify` | 82/82，退出码 0 | [BE-000 及根验收](evidence/verify.txt) |
| `npm run typecheck` | 退出码 0 | [类型](evidence/typecheck.txt) |
| `npm run build:cocos` | 退出码 0，正式环境、随机、数学、时间及 faults、原有 spike 产物 | [构建](evidence/build-cocos.txt) · [实际文件及 SHA-256](evidence/cocos-artifacts.sha256) |
| `npm run typecheck:cocos` | 退出码 0 | [Cocos 类型](evidence/typecheck-cocos.txt) |
| 双包曲线联调 | 6/6，退出码 0 | [双包联调](evidence/curve-consistency.txt) |
| 原 Node 跨运行时 CLI | `PASS`、退出码 0，58 向量、12 黄金、228 条 core-math 检查 | [旧 CLI](evidence/legacy-node.txt) · [原报告与门禁](evidence/legacy-node/) |
| 实际正式 Cocos ESM 与声明 | Bundler 类型及 Node 冒烟通过 | [声明检查](evidence/formal-cocos-types.txt) · [Node 冒烟](evidence/formal-cocos-smoke.txt) |
| 便携构建与 Node 运行 | `PASS`、退出码 0，实际加载 Cocos ESM 并执行基础、旧黄金和便携环境；2 个环境用例，各检查 5 个时间点 | [构建](evidence/build-portable.txt) · [运行](evidence/portable-node.txt) · [原始报告](evidence/portable-node/target-raw.json) |
| 原始报告离线比较 | `PASS/REVIEW_REQUIRED/FAIL` 分别为 0/2/1，模拟非线性有效差异与缺目标黄金各自命中 | [正常](evidence/portable-compare.txt) · [两类反例](evidence/portable-negative-cli.txt) |
| `npm audit` | 官方仓库，退出码 0 | [审计](evidence/npm-audit.txt) |

## 环境正确性

`ENV-RELEASE-LIFECYCLE` 复用已审核 R1 RELEASE 种群生命周期，锚点后 3 ms 天气切换和日相转段，同刻检查启动两个不同组，检查时同组第二事件被挡。5 ms 到期清除临时种群。`ENV-MULTI-VERSION-TIES` 使用两个同锚点 RELEASE 版本及每版两个地区，手工核对第一次随机天气持续期导致的边界差异、同刻到期和天气/日相/条件检查、各地区与版本各自的四词。连续、固定时间、节点预算 1、交替及 JSON 恢复的完整状态与投影均核验。

便携比较器验证配置版本及 contentHash、输入 seed 与时点、切片计划、结构与顺序，以及独立时间线和全部 RNG 四词。除连续和分片互比外，所有轨迹都使用固定 oracle。负向测试包括破坏一条或所有轨迹、错误配置身份、重复/调换用例 ID、异常结构、缺目标黄金、混合运行标签和破坏恢复 RNG。 [门禁原始数据](evidence/portable-node/target-gates.json)

## 24 小时环境专项

复用三地区、六事件、rootSeed 1314159 的历史 fixture，目标为 86,400,000 ms，48 节点预算、266 片。Node v24.20.0、V8 13.6.233.17-node.53、Windows x64、i5-8250U，`performance.now` 单调毫秒计时，预热两次、采样五次。24 次日相边界、2,640 次天气切换、8,886 次周期检查、1,520 次触发与 1,518 次到期，与原 R1 负载计数一致。五次采样的完整环境状态、RNG、投影及操作计数一致。 [每次采样和完整候选](evidence/portable-node/environment-performance.json) · [环境元数据](evidence/portable-node/runtime-metadata.json)

连续推进 **70.52–149.29 ms**，分片总耗时 **97.48–143.31 ms**，最大单片 **5.54 ms**。该测量仅覆盖环境模块，完整捕鱼业务 G3-03 保持 `NOT_RUN`。Cocos Web、微信开发者工具及手机真机待 FINAL-02。

## 候选与范围

本报告所在提交为 FINAL-01 候选，父提交为冻结生产 SHA `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`。正式生产源码、配置算法、公共契约、冻结资产、版本与锁文件的 Git 差异均为空。 [范围核验](evidence/scope.txt) · [本地推送与远程复核](evidence/git-delivery.log)
