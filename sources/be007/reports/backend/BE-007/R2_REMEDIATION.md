# BE-007 R2 定点整改

本轮只处理 R2-01。整改基线为 R1 候选 9a087ad66aead02d615b32915329dadb2ed44067，前置 BE-006 为 1571892d37e4845dfbebd576165891b594e7b771。doc 16 §8 规定升级次数保护及整笔失败，doc 18 §10 规定结算内的统一原子奖励事务。

## 真实 RELEASE 红测

使用 focusedEventConfig 与真实 ConfigApi RELEASE 校验。R2-01A 从等级 1、经验 0 开始，nextLevelA=10、nextLevelB=1，升级上限 1，maxEventSteps=100。合法 REPLACEMENT 只发 XP 10、XP 20，测试夹具为合法回收终止事实，进入正式结算。重建的封包 contentHash 为 5891099ae6f7a336e0df542b08f104e69796966a9e8939a0eff300aa1e12023b。校验通过，issues 为空。 [封包](evidence-r2/red/release-pack.json) · [校验](evidence-r2/red/release-validation.json)

R1 候选错误返回成功，依次记录 XP_GRANTED(10)、LEVEL_UP(2)、XP_GRANTED(20)、LEVEL_UP(3)。最终等级 3、经验余量 0、totalXp 30、自由点及累计发放点各 10。两次 grantXp 分别只升级一次。A、D、E 对整笔拒绝的断言按预期失败，B、C、F 通过。红测退出码 1。 [实际结算输出](evidence-r2/red/settlement.json) · [完整红测](evidence-r2/red/tests.txt)

## 修复及定点结果

每个 RewardProcessor 实例以 0n 开始累计。每次正式 grantXp 返回后，先精确相加 transactionLevels + natToBigInt(granted.levels)，再与锁定配置的 maxLevelUpsPerTransaction 比较。只有候选仍在预算内，才更新累计值、写入经验与点数、发布 XP_GRANTED 和逐级 LEVEL_UP。超过上限返回 NUMERIC_LIMIT。单次 grantXp 保护、FIFO、maxEventSteps 和随机消费路径沿用 R1。

| 用例 | 结果 |
|---|---|
| R2-01A | 原两项奖励在同一封包下返回 NUMERIC_LIMIT，响应没有候选。 |
| R2-01B | 上限为 2 时恰好两次升级，等级 3、余量 0、totalXp 30、两类点数均为 10。按序发布两个 XP_GRANTED、两个 LEVEL_UP，随机状态深等。 |
| R2-01C | 上限为 1，XP 10 先升一级，随后 XP 9 正常入账。最终等级 2、余量 9、totalXp 19，只有一次 LEVEL_UP。 |
| R2-01D | 正式捕获发 10 XP，等级 2 触发成就再发 20 XP。上限 2 的对照确认两笔来源各升一级，上限 1 整笔返回 NUMERIC_LIMIT。 |
| R2-01E | 从 CASTING 进入正式 advanceUntil。上限 2 的对照实际推进 2100ms，消耗随机数，候选获得 7 金币、2 份饵、1 份档案、5 条纪录、1 次保底增长和一次性事件及成就键。上限 1 返回 NUMERIC_LIMIT 且无部分候选，整个输入深等。 |
| R2-01F | 使用替代概率上限为 1、无一次性键的 RELEASE 夹具，经正式状态机连续两次替代结算。每笔发放 20 XP、各升一级，第二笔后等级 3、余量 10、totalXp 40。 |

定点绿测 6/6，退出码 0。 [相同封包验证](evidence-r2/green/release-validation.json) · [修复后结算](evidence-r2/green/settlement.json) · [绿测及回滚](evidence-r2/green/tests.txt)

## 完整联合回归

Windows x64，Node v24.20.0，npm 11.4.2，TypeScript 5.9.3。下表命令均退出 0，各正式回归零跳过。

| 验证 | 实际结果及证据 |
|---|---|
| npm run verify:be001 | 199/199，4602 点生产跨度认证实际执行并通过。 [日志](evidence-r2/verify-be001.txt) |
| npm run verify:be002 | 155/155。 [日志](evidence-r2/verify-be002.txt) |
| npm run verify:be003 | 40/40。 [日志](evidence-r2/verify-be003.txt) |
| npm run verify:be004 | 64/64。 [日志](evidence-r2/verify-be004.txt) |
| npm run verify:be005 | 25/25。 [日志](evidence-r2/verify-be005.txt) |
| npm run verify:be006 | 45/45。 [日志](evidence-r2/verify-be006.txt) |
| npm run verify:be007 | 60/60，包含原 54 项及新增 6 项。原 CONS-T01/02 和 R1 综合 CONS 均通过，综合场景仍有 119 次成功捕获。 [日志](evidence-r2/verify-be007.txt) |
| npm run verify | 82/82。 [日志](evidence-r2/verify.txt) |
| npm run typecheck、build:cocos、typecheck:cocos | 全部通过。 [类型](evidence-r2/typecheck.txt) · [构建](evidence-r2/build-cocos.txt) · [Cocos 类型](evidence-r2/typecheck-cocos.txt) |
| 双包曲线联调 | 6/6。 [日志](evidence-r2/curve-consistency.txt) |
| BE-002 Node CLI 及便携验收 | 原 v3 共 58 条向量、12 条独立黄金，core-math 228 项通过，便携环境两项通过。 [Node CLI](evidence-r2/legacy-node.txt) · [便携入口](evidence-r2/portable-node.txt) |
| BE-004 正式 M05 sidecar | 52 条生产抽样、12 条独立黄金全部通过。 [日志](evidence-r2/production-m05.txt) |
| BE-004～007 正式双产物运行链 | 四组 Node 产物和 Node 加载 Cocos ESM 均通过。 [BE-004](evidence-r2/be004-dist-model-chain.txt) · [BE-005](evidence-r2/be005-dist-model-chain.txt) · [BE-006](evidence-r2/be006-dist-model-chain.txt) · [BE-007](evidence-r2/be007-dist-model-chain.txt) |
| npm audit | 配置的镜像没有审计接口，命令级改用 npm 官方 registry 后退出 0，报告 0 漏洞。 [镜像返回](evidence-r2/npm-audit-mirror.txt) · [官方 registry 日志](evidence-r2/npm-audit.txt) |

## 修改范围与门禁

生产差异只涉及 rewards.ts。新增 R2 定点测试、报告和证据，更新验收矩阵。R1 原始证据、M01～M08 公式、公共契约、配置校验器、正式配置、随机/时间/数学/环境原语、BE-006 状态机、前端和锁文件保持冻结。 [范围核验](evidence-r2/scope.txt)

engineVersion=engine.v0.3，schemaVersion=1。ISS-006 保持 DEFERRED_NON_BLOCKING，ISS-007/008/009 保持 OPEN。SAVE-T06、真实目标端、完整 24 小时捕鱼性能及发行门禁保持原状态。 [既有问题与门禁](ISSUE_REPORT.md)
