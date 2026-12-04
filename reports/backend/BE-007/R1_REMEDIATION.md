# BE-007 R1 定点整改

整改基线 `eb1cecce4e78e2501cb215ee4f0a914d8525955a`，前置 BE-006 `1571892d37e4845dfbebd576165891b594e7b771`。本报告、更新的验收矩阵和应用交接共同记录整改候选。历史源码提交及原始验收证据保留。

## 红绿对照

| 问题 | 检查点最小复现 | 整改后正式证据 |
|---|---|---|
| R1-01 | 计划失败鱼进入成功捕获条件；直接求值能接受传入的失败鱼 | 真实 RELEASE 的成功/物理可行失败对照覆盖 EXTRA、发现、成就、保底；直接调用在 NOT/ALL/ANY 下拒绝失败鱼。成功捕获与失败次数、合法 OUTCOME 分别通过；ENCOUNTER 维持 PlannedFish |
| R1-02 | 默认 `ALL([])` 对物理可行失败累计 1 | 默认仅成功；同一保底双事件引用仍只加 1。有效 FAILURE / REPLACEMENT 需白名单及成功分支的正向 OUTCOME 证据；缺省、失效分支、负向 OUTCOME、物理必败、EMPTY、CANCELLED 均无增长。已取得目标归零，连锁失败整笔回滚 |
| R1-03 | 已有下一尝试后历史序号返回 NOT_FOUND；伪造鱼 ID 可生成候选 | 合法旧序号优先返回 STALE_COMMAND。SUCCESS 验证必经节点、负载、顺序、完成工作和时间；FAILURE 仅消费至首失败；REPLACEMENT 验证回收、类别、时限与一次性键；EMPTY 验证等待终止。故障测试断言无候选且输入深等 |
| R1-04 | 两笔金币 100/50 合计后评估，遗漏 `STAT goldIn EQ 100` | 领域 FIFO 保存每一步资格用的业务事实。先发个人事件直接奖励，归属/自动卖鱼后统一处理 XP、逐级升级和连锁。轨迹有 `goldIn=100/150/175` 和 `LEVEL_UP=2/3/4`，达成 A→XP→升级→B→金币 |
| R1-05 | 发现未关联真实档案，prepare 与输入共享 cast，非法资产可产生候选 | 事件奖励、自动发现关联实际 `CatchArchive.id`，无捕获无档案引用。双向变更验证 prepare/archive 独立；检查必要 Nat、等级和点数、仓储、鱼/档案、纪录、永久身份、版本、终止/准备、流水、广告预留 |
| R1-06 | 遗漏中间成就导致下一轮无法补货 | 正式引擎的 TX-T10 实际由 Gold EQ 触发 XP、升 2、发 38 金币，合计 40 用于补货 4 份，随后扣 1 份并启动下一轮。其余真实联合向量见下节 |

在指定检查点写入首组 9 项测试，9 项均红，退出码 1。新增定点条件、终止、FIFO 与资产测试 16 项全绿。合法旧测试夹具补齐了必经 BURST、历史档案和历史时间，原重复领取路径继续验证不重复支付。 [红测](evidence-r1/red.txt) · [绿测与事件轨迹](evidence-r1/targeted-green.txt)

## 领域事件处理

结算先读取统一的前置事实，再写成功档案、捕获统计及纪录。直接奖励按配置数组处理，XP进入待处理队列，待鱼获归属与自动出售完成后发放。FIFO 节点带尝试、逻辑时间、真实档案（如有）及事件级资格快照。金币节点保留自身的 `goldIn`，多个等级按实际升序逐个观察。成就、发现和后续奖励只追加队列；一次性键先写，阶段依赖按顺序检查。奖定义、空奖励、转换、各实发项和域事件均受同一事务预算约束。测试覆盖恰好耗尽预算可完成和余量不足整笔失败。内部的轨迹入口仅用于证据采集，公共 EngineApi 与配置契约保持冻结。

非成功保底条件的正向 OUTCOME 判定沿已验证的条件树寻找实际成立的分支。否定其他结果、通用谓词以及不成立分支中的 OUTCOME 均不提供授权。保底目标在直接奖励或连锁中实际获得时归零，全部变化随结算一起成功或回滚。

## 正式交易联合验收

| 向量 | 正式引擎结果 |
|---|---|
| TX-T05 | 新鱼出售 100；买 4 份扣 80；抛竿扣一份；余额 20、库存 3 |
| TX-T06 | 同一结算恰好在 deadline，余额 100，无购入和下一扣饵，无下一尝试 |
| TX-T10 | 成就 XP 实际升级，金币足额买入 4 份，实际开始下一尝试 |
| TX-T13 | 会话前扣饵；会话内 NEW_CATCH 390、WAREHOUSE_CLEANUP 75。两条真实流水记 465，离线广告仅计 390，离线饵成本仅含会话内 2 份 |
| TX-T14 | 第 6 小时升至等级 3，永久额度可达 12h；当前会话仍 8h，原 deadline 保持 |
| TX-T15 | 第 3 小时正式满仓结算产生唯一 PENDING；14h 向量为 3h 有效、5h 暂停、6h 额度外 |
| EVENT-T02 | 默认、明确 OUTCOME、取消/空竿/物理必败、多引用、目标已取得及奖励回滚均覆盖 |

TX-T04 命令端待 IF-008，TX-T19 真实广告成功/取消待 IF-010。 [正式交易原始输出](evidence-r1/transactions.txt) · [全部 TX/EVENT 对照](ACCEPTANCE_MATRIX.md)

## CONS 八小时联合验收

保留原有八小时基线，新增通过真实 RELEASE 的综合场景。一次目标、分钟、固定随机、预算 1 与 mustCommit 切片的完整业务状态一致。在线与离线对照仅剔除 stateRevision、已独立验证的报告会话对象与流水 sessionId，并用正式恢复入口处理离线暂停标志。

新增场景记录 119 次成功、57 次特殊色、即时新鱼售出 111 次、同会话旧鱼清仓 6 次、补货 30 次共 120 份、鱼饵奖励 2 份、两项一次性事件、两项成就连锁和保底 `1→2→0`。五种运行分别记录 64 次必须提交边界。未删除具业务意义的字段。 [综合原始输出](evidence-r1/combined-cons.txt)

## 联合回归与边界

| 验证 | 实测结果 | 原始记录 |
|---|---|---|
| `npm run verify:be001` / `verify:be002` | 199/199、155/155；BE-001 实际执行并通过 4602 点生产跨度认证 | [BE-001](evidence-r1/verify-be001.txt) · [BE-002](evidence-r1/verify-be002.txt) |
| `npm run verify:be003` / `verify:be004` / `verify:be005` / `verify:be006` | 40/40、64/64、25/25、45/45 | [BE-003](evidence-r1/verify-be003.txt) · [BE-004](evidence-r1/verify-be004.txt) · [BE-005](evidence-r1/verify-be005.txt) · [BE-006](evidence-r1/verify-be006.txt) |
| `npm run verify:be007` | 54/54，包括新增 21 项，NodeNext/Cocos Bundler 与正式双产物消费通过 | [BE-007](evidence-r1/verify-be007.txt) |
| `npm run verify` / 双包联调 | 82/82、6/6 | [根回归](evidence-r1/verify.txt) · [双包联调](evidence-r1/curve-consistency.txt) |
| `typecheck` / `build:cocos` / `typecheck:cocos` | 通过 | [类型](evidence-r1/typecheck.txt) · [构建](evidence-r1/build-cocos.txt) · [Cocos 类型](evidence-r1/typecheck-cocos.txt) |
| BE-002 Node CLI、便携验收 | 均 PASS；58 条历史向量、12 条黄金、228 项数学与时间检查、2 项环境综合用例 | [Node CLI](evidence-r1/legacy-node.txt) · [便携](evidence-r1/portable-node.txt) |
| BE-004 M05 生产 sidecar | PASS，52 条生产抽样、12 条独立黄金 | [正式 sidecar](evidence-r1/production-m05.txt) |
| BE-004～007 Node/Cocos ESM 双产物 | 四组闭环在 Node 中实际运行通过 | [BE-004](evidence-r1/be004-dist-model-chain.txt) · [BE-005](evidence-r1/be005-dist-model-chain.txt) · [BE-006](evidence-r1/be006-dist-model-chain.txt) · [BE-007](evidence-r1/be007-dist-model-chain.txt) |
| `npm audit` | 0 漏洞 | [审计](evidence-r1/npm-audit.txt) |

表中命令退出码为 0，历史套件零跳过。

生产差异限于结算引擎、必要的共享计划验证入口和结算条件执行器。正式设计、公共契约、配置校验器、正式配置、数值与随机/环境公式、前端、依赖锁文件及历史证据保持原样。 `engineVersion=engine.v0.3`，`schemaVersion=1`。ISS-006 保持 DEFERRED_NON_BLOCKING；ISS-007/008/009 继续 OPEN。SAVE-T06、正式目标端、完整 24h 性能和发行等门禁保持原状。 [Git 范围](evidence-r1/scope.txt)
