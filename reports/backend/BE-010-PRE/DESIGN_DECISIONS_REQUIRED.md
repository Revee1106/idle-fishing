# BE-010-PRE · 设计裁决登记（最终）

> **最终状态（BE-010-PRE-R1）**：D-01～D-16 已批准/确认；D-17～D-19 作为内部设计机制采纳；无剩余产品裁决。权威记录：`../BE-010-PRE-R1/DECISION_DISPOSITION.md`、`FINAL_APPROVAL_RECORD.md`。

## 1. 已批准/确认

| 编号 | 方向 | 状态 |
|---|---|---|
| D-01 | 公共 `AdProvider` 正式播放端口；应用分配请求 ID；退役 `beginAd` | APPROVED |
| D-02 | 应用记录可信接收时间；公共契约不变为优先方案（非绝对） | APPROVED（带约束） |
| D-03 | 后台不失败；可信证据正常发奖；禁止夹取合法化；COMPLETED 不受原播放期限 | APPROVED（正式产品裁决） |
| D-04 | 活动窗口含 `CREATED/SHOWING/COMPLETED` | APPROVED |
| D-05 | 方案 C：阻断全部 19 类玩家新写；不暂停挂机；重放不算新写 | APPROVED（正式产品裁决） |
| D-06 | 终态字段规则；不得拒绝合法旧档 | APPROVED（条件满足） |
| D-07 | 仅迁移列明的旧阶段广告断言；本轮不改测试 | APPROVED（方向） |
| D-08 | 稳定内部 `failureCode` Id | APPROVED |
| D-09 | COMPLETED/REWARDED 分别真实物理提交 | APPROVED |
| D-10 | 只保留最近一条请求 | APPROVED |
| D-11 | GOLD 领取资格以发起时为准 | CONFIRMED |
| D-12 | 阻断主动属性分配与普通重置 | APPROVED |
| D-13 | 已有加速保留原倍率，只追加时长 | CONFIRMED |
| D-14 | 旧配置缺失冻结，不重算 | APPROVED |
| D-15 | 有效回调优先于超时；不破坏 FIFO、不撤销已确认终态 | APPROVED（带约束） |
| D-16 | 不新增公共通知类型 | APPROVED |

## 2. 内部设计机制（非产品决议）

| 编号 | 机制 | 状态 |
|---|---|---|
| D-17 | 广告超时终态由应用 `AdArbiter` 负责 | DESIGN_ADOPTED |
| D-18 | SHOWING 跨过期但 promise 未决的 BAIT 边界 | DESIGN_ADOPTED |
| D-19 | 后台可信完成时间的 `completedAt` 表示 | DESIGN_ADOPTED |

这三项不修改公共契约、持久化格式或版本；若实现阶段发现必须变更，按流程提交最小调整。

## 3. 结论

- **无待裁决产品事项**。
- 最终状态：`BE-010_PRE_R1_DESIGN_READY_FOR_REVIEW`；无 `CONTRACT_BLOCKED`。
- 未获正式设计冻结及实现授权前，不得进入 BE-010 编码。
