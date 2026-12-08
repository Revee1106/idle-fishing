# BE-002 FINAL-01 能力与验收矩阵

冻结生产源码 `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`。BE-002-A/B/C 已通过独立代码审核。下表的目标端输入已经备好，目标端实测见底表。

| 工作包 | 能力 | 实现性质 | Node 正式证据 | 跨端验收入口 |
|---|---|---|---|---|
| A | RNG-01 xoshiro128** 序列、状态及种子派生 | 正式核心 | `random-golden.test.ts`、`random-validation.test.ts` | `foundation.rng01` 与 `d05.rngOutcomes` |
| A | RNG-02 1000 抽样后序列化，后 1000 抽样一致 | 正式核心 | `random-golden.test.ts` | `foundation.rng02` 的完整尾序列和四词 |
| A | RNG-03 环境流额外 100 抽不改变 wait 流 | 正式核心 | `random-golden.test.ts` | `foundation.rng03` 的 wait 四词和继续抽样 |
| A | UTF-8、环境流名、U53 位级行为与端点 | 正式核心 | BE-002-A 独立 Python 黄金、BE-002-B RNG 向量 | `foundation.utf8/u53`、`d05.rngOutcomes` |
| A/B | Nat、ratio、lerpCurve | 正式核心 | `math.test.ts`、`math-golden.test.ts`、双包曲线联调 | `foundation.nat`、core-math v2 的 ratio 和 curve |
| A/B | roundMicro、workFromMs、actionRateMicro | 正式核心 | `time-golden.test.ts`、`core-math-report.test.ts` | core-math v2 的 quant、work、actionRate |
| A/B | completionTimeMs、integrateWork、分片时间原语 | 正式核心 | `time-work.test.ts`、`time-golden.test.ts` | core-math v2 的 completion、integrations、schedules、scheduleSlices |
| B | 生产跨度认证、配置侧阶段工作与 WorkBound | 正式核心/配置校验 | `verify:be001` 真实 RELEASE 与 4602 点认证 | 配置部署侧 Node 证据 |
| B | 冻结 58 向量中的 6 RNG | 正式 RNG | 旧 CLI 与 `cross-runtime.test.ts` | v3 报告 `d05.rngOutcomes` |
| B | 58 向量中的 52 抽样，以及实际执行的 12 条独立精确黄金 | **测试侧候选抽样资产** | 原 v3 比较器、完整正负向测试 | v3 报告 `d05.sampleOutcomes/goldenOutcomes`，生产 M05 待实施 |
| C | 锚点和日相边界；定长、整数持续期和多次天气切换 | 正式环境核心 | BE-002-C/R1 正式环境与真实 RELEASE 用例 | `ENV-RELEASE-LIFECYCLE`、`ENV-MULTI-VERSION-TIES` |
| C | 条件、同刻到期→天气→日相→事件、互斥和不同组共存 | 正式环境核心 | `environment.test.ts`、`environment-release-lifecycle-r1.test.ts` | 两个环境用例的边界快照及完整候选 |
| C | 临时种群和原始 modifier 投影 | 正式环境核心 | R1 RELEASE 生命周期及损坏投影反例 | `ENV-RELEASE-LIFECYCLE` 的出现和到期 |
| C | 连续、固定时间、节点预算、交替预算、JSON 恢复；地区及配置版本流隔离 | 正式环境核心 | BE-002-C 正式环境、R1、便携回归 | 环境两个用例的全部模式、完整随机词与非环境流 |
| C | 24 小时环境专项负载 | 合成环境测量资产 | 相同 fixture 与计数的 Node 测量 | `runEnvironmentPerformance`，完整捕鱼性能由后续业务验收 |

## 运行时状态

| 执行环境 | 状态 |
|---|---|
| Node 正式源码与 Node 包产物 | 本轮通过 |
| Node 加载正式 Cocos ESM 与声明类型检查 | 本轮通过 |
| Cocos Web | `NOT_RUN` |
| 微信开发者工具 | `NOT_RUN` |
| 微信 Android 真机 | `NOT_RUN` |
| 微信 iOS 真机 | `NOT_RUN` |

M04 概率合成、正式 M05/M06、FSM、结算与存档事务及发行包由后续工作承接。 [测试及门禁](TEST_REPORT.md) · [目标端交接](CROSS_RUNTIME_HANDOFF.md)
