# BE-007 自审报告

## 1. 范围自审

- 只实现 IF-007：正式结算、收藏/纪录/统计、事件与奖励、保底、鱼获归属、经济流水、离线归因、mustCommit 与 PREPARING。
- 未实现 IF-008 `applyCommand`/`ApplicationApi`/`ReadApi`，未实现 IF-009 存档、报告落盘与恢复，未实现 IF-010 广告 SDK，未启动 BE-008/FE-002。
- 未修改公共契约、正式配置、冻结公式、随机/数学/时间/环境原语、历史黄金与证据。
- 未合并 main，未修改其他远程分支。

## 2. 冻结语义自审

| 约束 | 结论 |
|---|---|
| 事务原子性 | `settle` 在深拷贝上执行；任何错误抛出后输入不变；`maxEventSteps` 失败有测试 |
| 幂等 | 终止水位 + 永久 claimKey；重复结算 STALE_COMMAND |
| 不得半完成 SETTLING | 只返回完整 PREPARING 或 PAUSED+PREPARING |
| 经验/金币 BigInt | 全部通过 Nat/BigInt 助手；无 number 直接累加 |
| 失败经验 | 复用冻结 xpSettlement，首失败节点与物理必败 0 XP |
| 首次/纪录基准/实际纪录 | 快照 flags、`rewardBaselineG`、record scope 分离 |
| 事件资格快照 | EXTRA/DISCOVERY 与 pity 倍率使用结算前快照；奖励间不互相影响同批候选 |
| FIFO | 奖励/XP/成就按队列推进；等待队列清空后再评估成就与发现直至稳定 |
| SMART_SELL | 新鱼与合法未保护旧鱼统一排序；价格当前版本 |
| 离线口径 | 仅 NEW_CATCH 自动售计入 newFishAutoSaleGold；旧鱼清仓不计 |
| 故障回滚证据 | `maxEventSteps`、非法终止事实、非法 outcome 三类输入深等不变 |

## 3. 实现解释与取舍（供独立审核复核）

1. **stateRevision 归属**：`settleAttempt` 作为 IF-006 推进器内部端口，不自行递增 `stateRevision`；一次 `advanceUntil` 事务统一递增一次。直接调用端口得到的候选保持调用方 revision，沿用 BE-006 的既有边界。
2. **发现条件求值**：按 18 §9.2 白名单，DiscoveryDef.condition 在结算事务中按当前事实求值；奖励中的 DISCOVERY 项同样走 `['discovery',id]` 一次性键与日志。无鱼上下文时含 FISH_* 的树被跳过而非默认为 false。
3. **成就 LEVEL 上下文**：事件/保底使用锁定 cast.level；成就与发现使用当前玩家等级（18 §9.2“成就使用当前 level”）。
4. **maxEventSteps 计数**：捕获/失败 XP 作为结算奖励队列动作计一步，事件奖励项与 XP 发放同样计数；超限整笔 EVENT_LIMIT。默认 1000，测试用 1 证明原子失败。
5. **pity 累计范围**：所有配置 pity 在有效尝试且 eligible 为真时累计；目标发现/装备已拥有时归零。未被任何事件引用的 pity 仅作为 ELIGIBLE_ATTEMPTS 事实来源，不产生额外效果。
6. **里程碑记录**：仅当对应 `['milestone',speciesId,grade]` 一次性键存在（配置了里程碑奖励）时写入 species record.milestones；未配置奖励的档位不写里程碑。
7. **fishValueGold**：离线会话内每次成功捕获按当前售价累加鱼价值，不区分最终归属；`newFishAutoSaleGold` 仅新鱼即时自动售。
8. **旧鱼自动售**：SMART 售旧鱼写 `WAREHOUSE_CLEANUP` 流水并从持有集合删除；档案与纪录历史保留。
9. **TX-T04 命令侧**：PENDING 入缸与 RESUME 的完整命令路径属 IF-008；本轮验证“归属变更后恢复不二次发奖、准备仍保留”的结算事实。
10. **真实平台**：未执行微信真机、真实存档 IO、广告 SDK；不得将 Node/Cocos ESM 通过解释为真机通过。

## 4. 不变量抽查

- I01：金币/XP/点数非负；流水 balanceAfter 连续。
- I02：唯一 owner；仓库容量；PENDING 唯一。
- I03：单次尝试单次结算；终止序号 < nextAttemptSeq。
- I04：一次性键唯一；重复装备转换不复制。
- I05：时间游标不被结算修改；离线截止语义沿用 BE-006。
- I06：RNG 候选事务失败不污染原状态；成功路径按契约消耗。
- I07：保护鱼不被自动出售；硬上限未改动。
- I08：失败/空竿/替代不创建成功鱼或图鉴。
- I09：历史档案只读；售价按当前定义；旧 cast 规则锁定。
- I10：结算为纯候选计算，不执行 IO。
- I11：未引入服务端、IAP、云依赖。
- I12：缺配置引用抛 CONFIG_INVALID，不隐式填充。

## 5. 剩余门禁

ISS-005/006/007/008/009 及 SAVE-T06、真机性能、广告、发行隔离保持原状，本报告不关闭任何既有问题。完整 24 小时性能、真实存档与微信真机仍待后续任务。
