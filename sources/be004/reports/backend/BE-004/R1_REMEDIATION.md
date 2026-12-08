# BE-004 R1 整改报告

## 实现范围

开发基线为 `dev/be-004 @ 7d29b9c89d39d8f1c1ca5a7a91f79b1c671dfdc9`，包含 BE-003 冻结提交 `143b4ea4494454e4be462fb05b0335f639189a43`。原有 BE-004 测试在整改前为 56/56。BE003-DI-01、BE004-DI-01/02 继续沿用既有裁决。 [基线测试](evidence-r1/baseline-be004.txt)

`maxFightBaseBound` 将存在定义、基础权重大于零、资格条件并非永久不成立的种群计入候选，覆盖普通种群与环境事件的 `TEMP_POPULATION`。M04 用活动度控制等待速率，鱼种抽样仍由抽样权重决定。因此正总体活动度可以让同池零活动度种群被抽中。认证保留零基础权重及永久不成立条件排除、停用钓位和设备几何过滤、空候选时基础收线工作、物理必败鱼种的完整工作，以及 D02/D06 的夹取、量化与安全整数规则。整改允许保守计入尚未证明动态可达的种群。 [生产变更](../../../packages/game-config/src/semantics.ts) · [冻结模型契约 §3–7](../../../docs/interfaces/16-核心计算与配置接口.md)

业务差异仅位于该函数的候选收集与注释。测试新增一个 BE-004 文件，沿用原 BE-001 回归夹具。CFG02、`hasStructuralCandidate`、M04–M06、公共契约、正式配置、数学及随机原语、冻结黄金、依赖及前端均按基线验证。 [定点测试](../../../tests/backend/be-004/fight-bound-r1.test.ts) · [范围核对](evidence-r1/scope.txt)

## 真实反例与红绿结果

从 `twoSpeciesConfig` 生成输入，使用项目正式封存帮助函数重算 manifest、集合摘要及 contentHash，通过 `configApi.validate(..., 'RELEASE')` 取得快照。carp 保持正基础权重和正活动度，tench 保持正基础权重和合法饵偏好、重量档。A、B、C 的 `fightBaseMs` 均为常量 60001 ms，`fight.maxActiveMs=60000`，`fight.maxWorkMs=60001`。抛竿快照力量、敏捷均为零。 [红测原始输出](evidence-r1/targeted-red.txt)

整改前 A、B、C 的 RELEASE 均为 `ok:true`、`issues:[]`。正式准入通过，`requiredLineM=5`，结构候选存在。正式 M04 输出总体活动度 `0.25`、tench 权重 `3`、概率 `0.75`、等待速率 `250000`。固定种子 89 的 species 抽样为 `0.4306690234745719`，正式 `weightDraw` 选中 tench，`individual` 生成 169 g、RECORD 等级个体。正式 `capture` 返回 `FightPlan.totalWork=60001000000` 微工作量，高于正常速度预算 `60000000000`。用生产 `actionRateMicro` 和 `integrateWork` 积分至 60000 ms，返回 `reachedRequired:false`、`completedAtMs:null`。请求的原反例直接成立。 [逐封包对照](evidence-r1/red-green-comparison.json)

C 沿正式 `initializeEnvironment → advanceEnvironment → projectEnvironment` 路径运行。初始无事件，池中无 tench。推进至锚点后 1 ms（游戏时间 12 ms），调度执行一次事件检查、启动一次 `event.env`，投影产生零活动度倍率的 `TEMP_POPULATION`，正式抽样随后选中该种群。三个反例均记录了 wait/species/individual/capture 的 1/1/3/5 次生产随机读取及流状态。定点链由测试驱动正式模型边界，完整 FSM 门禁按既有状态登记。 [C 调度、投影与抽样轨迹](evidence-r1/targeted-red.txt)

| 定点测试 | 原实现 | 整改候选 |
| --- | --- | --- |
| A · 普通种群的鱼种基础活动度为 0 | RELEASE 通过，正式计划超预算 | RELEASE 拒绝 |
| B · 普通种群活动度倍率为 0 | RELEASE 通过，正式计划超预算 | RELEASE 拒绝 |
| C · 调度启动的临时种群活动度倍率为 0 | RELEASE 通过，正式计划超预算 | RELEASE 拒绝 |
| D · 三类零活动度种群的工作量合法 | RELEASE 通过，tench 正式抽样及 7000000000 微工作量计划可用 | RELEASE 通过，封包、模型输出与随机轨迹逐项相同 |
| E · 普通与临时种群的零基础权重或永久假条件 | 四个配置通过，正式池只含 carp | 四个配置通过，E 和历史 R2-N07 dead fixture 通过 |
| F · 非空池总体活动度为 0 | 正式调度后等待速率为 0，等待积分无法完成，只有 wait 流消费一次 | 结果与随机状态一致 |
| G · 未触发上限夹取的预算边界 | 工作量恰等预算通过，超过 1 ms 仍被接受 | 恰等预算通过并在 60000 ms 完成，超过 1 ms 拒绝 |
| H · 物理必败与有限夹取 | 超预算仍被接受。预算内的有限夹取通过 | 超预算拒绝。合法有限夹取通过，计划保留 `LINE_PHYSICAL` 节点和预算上界处的 `COMPLETE` 节点 |

定点红测 3/8（退出码 1），A/B/C/G/H 均因 RELEASE 实际通过而失败。经整改，绿测 8/8（退出码 0）。15 个输入的完整 manifest 相同，10 个保持接受且归档的完整模型输出一致，5 个改为 `CONFIG_INVALID`，唯一问题为 `/config/timing/fight` 的 `CFG04_STAGE_WORK`（`over-time`），均无快照。 [红测](evidence-r1/targeted-red.txt) · [绿测](evidence-r1/targeted-green.txt) · [封包与裁决对照](evidence-r1/red-green-comparison.json)

定点重跑命令如下。重现红测时使用上述开发基线的生产源码和本次候选新增的定点测试文件。基线 56 项使用该开发提交已跟踪的 BE-004 测试文件运行。

```sh
node --test --test-reporter=tap tests/backend/be-004/fight-bound-r1.test.ts
```

## 完整联合回归

Windows x64，Node v24.20.0，npm 11.4.2。下列回归命令均退出 0，测试零跳过。

| 命令或验收 | 结果 | 证据 |
| --- | --- | --- |
| `npm run verify:be001` | 199/199，4602 点生产跨度认证、R2-N07、物理必败临时种群回归均通过 | [完整日志](evidence-r1/verify-be001.txt) |
| `npm run verify:be002` | 155/155，消费者类型及 Node dist 验证通过 | [完整日志](evidence-r1/verify-be002.txt) |
| `npm run verify:be003` | 40/40，消费者类型及两端产物验证通过 | [完整日志](evidence-r1/verify-be003.txt) |
| `npm run verify:be004` | 64/64，包含原 56 项及 R1 新增 8 项，消费者类型及产物验证通过 | [完整日志](evidence-r1/verify-be004.txt) |
| `npm run verify` | BE-000 82/82 | [完整日志](evidence-r1/verify.txt) |
| `npm run typecheck` | 通过 | [完整日志](evidence-r1/typecheck.txt) |
| `npm run build:cocos` | 通过 | [完整日志](evidence-r1/build-cocos.txt) |
| `npm run typecheck:cocos` | 通过 | [完整日志](evidence-r1/typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 双包联调 6/6 | [完整日志](evidence-r1/curve-consistency.txt) |
| `node tests/backend/be-002/cross-runtime/run-node.mjs <out>` | BE-002 Node CLI PASS，6 条 RNG、52 条冻结抽样、12 条独立黄金及 228 项数学和时间检查 | [日志](evidence-r1/legacy-node.txt) · [原始报告](evidence-r1/legacy-node/) |
| `node tests/backend/be-002/portable/build.mjs` 和 `node tests/backend/be-002/portable/run-node.mjs run <out>` | 便携验收 PASS，Node 加载 Cocos ESM，含 2 个环境用例及环境专项负载 | [构建](evidence-r1/portable-build.txt) · [运行](evidence-r1/portable-node.txt) · [原始报告](evidence-r1/portable-node/) |
| `node tests/backend/be-004/run-production-m05.mjs run <out>` | 正式 M05 sidecar PASS，52 条生产抽样，12 条独立精确黄金，差异为空 | [日志](evidence-r1/production-m05.txt) · [原始报告](evidence-r1/production-m05/) |
| `node tests/backend/be-004/dist-consumer.mjs` | Node dist 与 Node 加载的 Cocos ESM 正式模型链一致，随机消费 1/1/3/5，空池一致 | [完整轨迹](evidence-r1/dist-model-chain.txt) |

默认 npm 镜像的审计端点返回 404。在命令级切换到 npm 官方 registry 后，审计退出 0，报告 0 漏洞。 [镜像输出](evidence-r1/npm-audit.txt) · [官方审计](evidence-r1/npm-audit-official.txt)

## 剩余门禁

| 项目 | 状态 |
| --- | --- |
| ISS-006 | `DEFERRED_NON_BLOCKING` |
| ISS-007、ISS-008、ISS-009 | `OPEN` |
| G2-01 | 正式 M05 的 Node 子项通过。正式目标运行时实测及完整门禁待验收 |
| G2-02 | 正式 M06 计划及 D02/D06 对照通过。完整 FSM、首个失败终止、XP、结算及恢复为 `NOT_RUN` |
| G3-01/02 | 既有 BE-002 条件裁决继续有效。新增正式路径的 Cocos Web、微信工具及目标设备复验、原生 Android/iOS 均为 `NOT_RUN` |
| G3-03/04 | 完整 24h 捕鱼、正式发行及版本兼容整包均为 `NOT_RUN` |
| SAVE-T06 | 既有 PlannedFish JSON 整数与环境副本检查通过。完整存档事务为 `NOT_RUN` |
| 版本 | `engineVersion=engine.v0.3`，`schemaVersion=1` |

本轮交接至 BE-004 R1 独立审核。 [既有验收矩阵](ACCEPTANCE_MATRIX_DI_01_02.md) · [跨端裁决](../BE-002-FINAL/FINAL_DISPOSITION.md)
