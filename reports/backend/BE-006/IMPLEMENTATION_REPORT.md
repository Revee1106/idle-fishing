# BE-006 / IF-006 正式状态机实现

基线为已独立通过审核的 BE-005 冻结提交 `f92cf6b406b60c4c6fea52f334ae77725e6fc910`，开发分支 `dev/be-006`。后端独自负责本轮根构建接线。Node ESM 已解析和加载原工作区依赖，沿用现有安装。 [冻结远端引用](evidence/remote-baseline.txt) · [BE-005 实现报告](../BE-005/IMPLEMENTATION_REPORT.md)

## 正式入口与启动

`@idle-fishing/game-core/engine` 导出 `createFishingEngine(settleAttempt)`、`initializeState`、`tryStart`、`pauseFishing`、`resumeFishing`、`cancelAttempt`。工厂产出 `Pick<EngineApi, 'tryStart' | 'advanceUntil'>`，结算依赖使用冻结的 `EngineApi['settleAttempt']` 签名。NodeNext 和 Cocos Bundler 从实际声明消费，两份 ESM 产物实跑相同的初始化、扣饵、推进、成功事实及准备链。 [正式入口](../../../packages/game-core/src/engine/index.ts) · [双产物原始运行链](evidence/be006-dist-chain.txt)

初始化创建完整、禁用的 IDLE 候选，注入身份、种子和逻辑时间，按十进制 UTC+8 业务日和正式环境调度器初始化所有发布地区。启动依次使用许可、待处理鱼、STOP 容量、设备与钓位准入、结构适配和饵库存。空池天气允许起竿；合法补货依选区、持久资格、唯一报价、保留资金和广告容量，扣款、增库存、耗饵及创建尝试共同写入私有候选。库存已有饵时只扣 1 份。FREE 回退只改变 effective bait，保存 preferred bait。消费饵账务使用实际购买价格，参考价仅进入消费统计和离线累计。 [定点测试](evidence/fsm-targeted.txt)

## 时间推进与个人事件

推进器以阶段门槛、环境、现实权益、UTC+8 日界、离线截止和调用目标构成时间线。每次让正式环境调度器至多处理一个完整同刻组，以原投影和旧速率积分至该组，随后应用新环境和权益，再消费阶段及对抗节点。工作达到需求时保留原阶段完成门槛，阶段转换清除前一阶段余量。等待需求在进入 WAITING 时消费一次 wait 流；空池保留等待工作、累计空池时间，无个人抽样。新环境下有效咬钩与硬超时同刻，有效咬钩优先。

替代事件在有效咬钩时按事件 ID 筛选，运用锁定幸运、合法保底计数、永久领取键及比例封顶。候选有效时使用一次 personal-event 抽样。命中只保存替代 ID 和 BigInt 回收工作，未命中才进入普通 1/3/5 抽样。正式 M04–M06 锁定鱼种、个体、环境和对抗计划，遭遇规则按稳定 ID 读取已经锁定的鱼，保留展示键。事件判定保留既有条件白名单和预算，并拒绝短路或 NOT 隐藏的无效上下文。 [正式咬钩](../../../packages/game-core/src/engine/bite.ts) · [阶段推进](../../../packages/game-core/src/engine/stages.ts)

对抗按已锁定节点的微工作、类型优先级和 ID 执行。同毫秒跨过多个节点时保留原工作顺序；零工作量节点在咬钩当刻执行。首失败锁定实际节点工作，后续节点不消费。成功要求全部节点与最低现实时间。法定硬超时仍无合法结果时返回 typed fault，整个推进候选被丢弃。 [失败节点及等待原始测试](evidence/fsm-targeted.txt)

## 原子边界与离线

暂停保留尝试、准备、RNG 和原阶段。恢复需要调用方明确确认原因已解除，模块再验证配置版本与阶段引用；取消推进终止水位和取消计数，保留已用饵和随机结果，启停策略由命令层决定。结算端口返回后必须已清除尝试并建立合法 PREPARING，或已发生 PENDING 且暂停保留准备。结算错误、异常或不一致结果均丢弃当前推进的候选；公开推进状态始终位于完整事件组边界。 [结算接入](SETTLEMENT_HANDOFF.md)

OFFLINE 到截止时先执行已达节点，再冻结未完成阶段，停止启动和补货；截止以后只推进世界并累计损失时间。WORLD_ONLY 延续所有有效版本与已发布地区的环境，处理现实权益、UTC+8 业务日和费用预留，不推动个人阶段及 RNG。已验证的广告完成可落在请求截止时刻，未完成活动请求从下一毫秒失效。版本切换由 IF-009 预置新环境并切换状态版本，BE-006 在前后各自推进有效世界并保持已有 cast 与 prepare 锁定。 [时间推进](../../../packages/game-core/src/engine/advance.ts) · [边界原始测试](evidence/fsm-targeted.txt)

Git 范围限于 engine、条件上下文定点扩展、构建导出、BE-006 测试与报告。正式配置、公共契约、17 个模型公式、核心数学及随机、时间原语和历史黄金均沿用冻结路径。 [修改范围](evidence/scope.txt) · [验收矩阵](ACCEPTANCE_MATRIX.md) · [测试报告](TEST_REPORT.md)
