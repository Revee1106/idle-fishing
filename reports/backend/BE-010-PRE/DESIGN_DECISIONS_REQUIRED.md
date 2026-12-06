# BE-010-PRE · 设计裁决登记（R1 修订）

> **R1 修订（BE-010-PRE-R1）**：本文件已按负责人决议处置 D-01～D-16。权威处置记录见 `../BE-010-PRE-R1/DECISION_DISPOSITION.md`。

## 1. 已处置（APPROVED / CONFIRMED）

| 编号 | 方向 | 状态 |
|---|---|---|
| D-01 | 采用 A：公共 `AdProvider` 作为正式播放端口；应用分配请求 ID；退役 `beginAd` | APPROVED |
| D-02 | 原则采用 A：应用记录可信接收时间；D-17 下无需公共契约调整 | APPROVED |
| D-03 | 修订：后台本身不是失败；墙钟证据有效即正常发奖；仅无法验证时 `AD_TIME_UNVERIFIED` | APPROVED |
| D-04 | 采用 A：`CREATED/SHOWING/COMPLETED` 均为活动窗口 | APPROVED |
| D-06 | 有条件采用 A：新增终态字段规则；真实历史存档无 `request`，不拒绝合法旧档 | APPROVED（条件满足） |
| D-07 | 采用 A：仅迁移列明的 BE-008 旧阶段断言；本轮不改测试 | APPROVED |
| D-08 | 采用 A：失败诊断用稳定内部 `Id`，不扩展公共 `ErrorCode` | APPROVED |
| D-09 | 采用 A：COMPLETED 与 REWARDED 必须分别真实物理提交 | APPROVED |
| D-10 | 采用 A：只保留最近一条请求 | APPROVED |
| D-11 | 确认 A：GOLD 领取资格以发起时为准 | CONFIRMED |
| D-12 | 采用 A：阻断主动属性分配与普通重置 | APPROVED |
| D-13 | 确认 A：已有加速保留原倍率，只追加时长 | CONFIRMED |
| D-14 | 采用 A：旧配置缺失冻结，不重算 | APPROVED |
| D-15 | 批准目标：有效结果优先于超时，且不破坏 FIFO；实现依赖 D-17 | APPROVED（目标） |
| D-16 | 采用 A：不新增公共通知类型 | APPROVED |

## 2. 仍待裁决（PENDING）

| 编号 | 事项 | 建议 | 不批准的后果 |
|---|---|---|---|
| **D-05** | 活动期间命令准入的最终产品选择 | 采用 **C**：阻断全部玩家新写；允许已有自动钓鱼/内部奖励/tick/只读/生命周期 | 需按其他选项调整准入矩阵 |
| **D-17** | 广告超时归属迁移至应用 `AdArbiter`（核心不再自动失败广告） | 批准；内部实现调整，不改公共契约 | `AdProvider` 现有接口无法确定性兑现 D-15，升级 `CONTRACT_BLOCKED` 并需契约调整 |
| **D-18** | SHOWING 跨过期且平台 promise 未决时的 BAIT 预留/迟到有效完成 | 正常路径在过期边界前处理；病态迟到有效且无法入账 → 确定性冻结 | 需修改冻结 `baitReservation` 或新增字段 |
| **D-19** | 后台可信完成时间的 `completedAt` 逻辑表示 | `min(expiresAt, max(createdAt, cursorAtProcessing))` + 诊断 | 需持久化 wall/logical 锚点（schema 变更） |

## 3. 结论

- 16 项原决议中 15 项已批准/确认；D-05 待最终产品确认。
- 新增 D-17/D-18/D-19 为最小必要裁决。
- 未获批准前不得进入 BE-010 编码。
