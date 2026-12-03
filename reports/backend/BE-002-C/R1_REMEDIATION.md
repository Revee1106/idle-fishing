# BE-002-C 独立审核 R1 定点整改

分支为 `dev/be-002`，父候选为 `fcbe1e8a2166953285e5853c385c090ce6b6a89a`，BE-002-B 已审核基线为 `a4555729bc6dd10d3f98f7ae73b5565f0aa5b6e1`。引入本报告的提交即 R1 候选，可用 `git log --diff-filter=A -1 --format=%H -- reports/backend/BE-002-C/R1_REMEDIATION.md` 查询完整 SHA。 [本地提交、推送与远程引用核验](evidence-r1/git-delivery.log)

## 五项整改

| 审核项 | 实测复现 | 修复及验证 |
|---|---|---|
| C-R1-01 日相 ID | 把两个不同时间区间设为相同 ID，删除由此失效的旧日相引用并重新封装 manifest 和 contentHash。真实 RELEASE 接受，环境初始化返回 `CONFIG_INVALID` | RELEASE 以 `CFG01_DUPLICATE_ID` 在 `/config/world/dayPhases/1/id` 报 `ERROR`。独立 ID 正例通过，核心仍拒绝直接传入的重复 ID |
| C-R1-02 Modifier | ACTIVITY、SPECIES_WEIGHT、GRADE_WEIGHT、COLOR_WEIGHT、PROHIBIT 各自错配一个存在的地区，全部被真实 RELEASE 接受，实际触发后投影返回 `CONFIG_INVALID` | 六类共享地区引用及归属校验。五类普通 Modifier 逐项验证合法作用域、错区、缺地区、缺钓位、缺鱼种和跨区钓位，使用具体字段的 `REF_MISSING` 或 `CFG01_EVENT_SCOPE`。保留 TEMP_POPULATION 原有结构、引用及重复判定 |
| C-R1-03 挂载完整性 | 从地区清单移除唯一环境事件，真实 RELEASE 仍接受。核心以前静默忽略非法关联的个人事件 | 正确关联通过。遗漏挂载、错误地区、重复 ID 和非环境事件均拒绝。遗漏挂载用 `CFG01_EVENT_SCOPE` 指向事件 `regionId`，重复 ID 由既有 `SCHEMA_UNIQUE` 拒绝。核心对非法类别关联返回 `CONFIG_INVALID` |
| C-R1-04 投影一致性 | 游标为 0、检查到期为 1、天气下次为 10 时，旧入口读取 t=1 并返回了无 active 事件的快照 | `projectEnvironment(config,state,regionId)` 只读 `state.cursorMs` 和 `state.environment`，与推进共用候选地区验证。拒绝到期天气、到期或损坏的检查、身份不符、未来或已过期 active、持续期不符、未知事件及同组重复。整组推进完成后可立即投影，结果与配置、环境和 RNG 隔离 |
| C-R1-05 RELEASE 生命周期 | 新增由正式封包和真实 RELEASE 验证的综合 fixture，使用独立鱼种 `species.visitor`，与同钓位普通种群区分 | ConfigApi 返回的 `ConfigSnapshot` 直接进入初始化、推进和投影。锚点后 3 ms 同刻切雨天和夜相，两个不同组触发，同组第二事件阻断，临时种群实际出现。锚点后 5 ms 两个事件到期，临时种群消失。完整候选、四词随机流、快照及修正在连续、时间切片、节点预算 1 与 JSON 恢复路径一致，累计 6 次正式 U53 |

整改前的 52 个测试节点中 44 个失败、8 个通过，包含已有的正向和故障防御。整改后的 64 个节点全部通过，含原 11 项环境测试。事件到期反例保持原本合法的持续期，单独由到期条件拒绝。 [整改前复现](evidence-r1/targeted-red.txt) · [整改后定点验证](evidence-r1/targeted-green.txt)

## 证据适用范围

- 正式配置证据来自 `environment-release-r1.test.ts` 和 `environment-release-lifecycle-r1.test.ts`，输入从已有 fixture 构造并重新封包，由真实 ConfigApi RELEASE 检验。
- `environment-projection-r1.test.ts` 注入损坏保存候选检验防御及失败无副作用。原 `environment.test.ts` 保留全部 11 项，包括直接构造的纯函数边界与基础 RELEASE 校验。
- `environment-perf.ts` 复用上一轮三个地区的 24 小时合成负载，仅将投影调用迁移到新签名。此前最大单片 6.31 ms 是非阻塞观察。

## 联合回归

| 入口 | 实测 | 完整输出 |
|---|---|---|
| `npm run verify:be001` | 199/199，4602 点生产跨度认证实际执行并通过 | [BE-001](evidence-r1/verify-be001.txt) |
| `npm run verify:be002` | 149/149，含 28 个环境测试节点。Node/Cocos 消费者类型检查及 dist 冒烟通过 | [BE-002](evidence-r1/verify-be002.txt) |
| `npm run typecheck` | 退出码 0 | [类型检查](evidence-r1/typecheck.txt) |
| `npm run build:cocos` | 退出码 0，实际构建环境 ESM 和声明依赖 | [Cocos 构建](evidence-r1/build-cocos.txt) |
| `npm run typecheck:cocos` | 退出码 0 | [Cocos 类型检查](evidence-r1/typecheck-cocos.txt) |
| `npm run verify` | 82/82 | [全量入口](evidence-r1/verify.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | [双包联调](evidence-r1/curve-consistency.txt) |
| 现有 Node 跨运行时 CLI | `PASS`，退出码 0，12 条目标端黄金通过 | [CLI 输出](evidence-r1/cross-runtime.txt) · [门禁 JSON](evidence-r1/cross-runtime/cross-runtime-gates.json) |
| 实际环境 Cocos ESM 与声明消费者 | `.d.mts` Bundler 类型检查通过，Cocos ESM 在 Node 中的结果与 Node 包一致 | [产物类型](evidence-r1/environment-cocos-types.txt) · [产物冒烟](evidence-r1/environment-cocos-smoke.txt) |

## 24 小时合成环境性能复验

沿用相同 seed、三个地区、48 节点预算、266 片、两次预热与五次采样。Node v24.20.0、V8 13.6.233.17-node.53，Windows x64/i5-8250U。24 次日相边界、2,640 次天气切换、8,886 次事件检查、1,520 次开始与 1,518 次到期，均与原候选计数一致。连续推进 33.60–45.80 ms，分片总耗时 58.08–74.16 ms，最大单片 1.41 ms。每次采样完整候选、快照、投影和 RNG 均一致。测量范围为环境子模块。 [逐次原始测量](evidence-r1/environment-performance.json)

## 范围与状态

`semantics.ts` 的改动限于 CFG01 环境关联与 Modifier 引用、CFG06 日相 ID。正式公共契约、正式配置、生产依赖、锁文件、世界时间和天气抽样文件、BE-002-B 数值算法及历史证据保持原样。 [范围及数值门禁不变证据](evidence-r1/scope.txt)

ISS-006 保持 `DEFERRED_NON_BLOCKING`。ISS-007、ISS-008、ISS-009 保持 `OPEN`。完整 ENV-T01/T02、G2/G3、CONS-T01/T02、SAVE-T06 的未执行部分保留 `NOT_RUN`，Cocos ESM 产物在 Node 中验证。最终候选等待独立复核。
