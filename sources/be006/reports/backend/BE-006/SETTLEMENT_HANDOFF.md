# IF-007 结算接入边界

## 端口和调用时机

`createFishingEngine(settleAttempt)` 要求调用方注入完整 `EngineApi['settleAttempt']`，负责处理候选 `GameState`、`attemptId`、`VersionResolver`。BE-006 提供引擎的启动与时间推进。在时间边界先推进全部同刻环境和现实权益，再执行阶段与对抗节点。产生合法 EMPTY、REPLACEMENT、SUCCESS 或 FAILURE 时，在私有候选中设置 SETTLING，并同步调用端口。一次推进可跨越多个合法结算边界，任一个端口失败会丢弃该次推进的全部候选状态。控制取消单独清除尝试、更新终止水位和取消统计，无准备或个人事件结算。 [正式端口](../../../packages/game-core/src/engine/index.ts) · [候选检查](../../../packages/game-core/src/engine/settlement.ts)

## 终止事实

| 字段 | 输入约束 |
| --- | --- |
| `attempt.id`、`seq`、`baitDebitKey` | 来源为唯一启动尝试。当前 seq 是上次终止水位的下一序号 |
| `phase`、`settled` | 引擎候选和尝试均为 SETTLING，`settled=false` |
| `cast`、`activeElapsedMs` | 选择、引用、配置版本与属性在抛竿锁定。活动时间来自实际阶段积分 |
| `fish`、`fight` | 普通鱼在咬钩锁定。已消费节点由 cursor 记录，分别保留原始物理通过标志及理论成功概率 |
| `outcome=FAILURE` | `failure` 对应首个实际失败节点，`work.done` 精确截定为该工作位置，后续节点保持未执行 |
| `outcome=SUCCESS` | 完成全部节点及最低现实时间，工作已达需求 |
| `outcome=REPLACEMENT` | 只保留 `replacementEventId`、回收工作和锁定 cast |
| `outcome=EMPTY` | 等待有效池及超时规则给出终止，鱼和对抗计划缺省 |

`stats.counts.fishingMs` 已由推进器按真实活动区间累计，离线 `fishingMs` 包含准备并另算暂停与损失。端口使用 `activeElapsedMs` 生成单尝试终止事实及其维度记录，避免重复累加推进器已计入的全局时长。

## 结果与原子性

端口返回完整结算候选、正式 `AttemptSettlement`、`mustCommit` 及可选 `baitOverflow`。候选保持逻辑时间和当前版本，清除 active attempt，推进唯一终止水位，保留禁用／启用标记。按旧 cast、outcome、failure 和正式 `prepareWork` 创建全新准备工作。PENDING 候选返回 PAUSED／PREPARING 与 `PENDING_FISH`，并要求 `mustCommit=true`。准备只由结算端口创建，推进器验证其工作及锁定字段，并处理积分至 IDLE。奖励通知汇总到当前推进结果。

`mustCommit` 在完整同刻组后返回，离线截止冻结仍在该组内落实。调用方需先提交再续跑。引擎在工作副本调用依赖，失败结果保留原错误；含半结算、推进时钟、篡改锁定 cast 或准备不合法的结果拒绝为 `INVARIANT_VIOLATION`。依赖同样必须为纯候选计算，不能自行写文件、提交或触发外部副作用。 [原子错误与 PENDING 测试](evidence/fsm-targeted.txt)

## 后续职责

IF-007 实现结算前事实快照、鱼获及历史、实际经验授予、一次性奖励、保底、金币流水、连锁、离线完成归属、提交条件和完整不变量。BE-006 测试适配器位于 `tests/backend/be-006/fixtures.ts`，只记录终止事实并用生产模型建立准备。专门的 PENDING 边界用例注入受控暂停和通知。生产代码不存在默认结算器。完整命令处理及真实保存和恢复分别由 IF-008／009 完成。 [显式测试适配器](../../../tests/backend/be-006/fixtures.ts)
