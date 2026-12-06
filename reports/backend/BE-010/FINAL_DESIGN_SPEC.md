# BE-010 · 最终设计规范（冻结）

- 取代：`BE-010-PRE-R2` 中与本文件冲突的段落；PRE/R1/R2 历史材料保留。
- 本文为 BE-010 实施与验收的唯一设计依据。

## 1. 决议最终处置

| 编号 | 处置 |
|---|---|
| D-01 | 公共 `AdProvider` 为正式播放端口；应用分配 `epoch:ad:nextSeq`；`beginAd` 退役 |
| D-02 | 应用记录可信接收时间；采用同步 `onResult` 交付 |
| D-03 | 后台本身不是失败；可信接收证据正常发奖；禁止夹取/追溯 |
| D-04 | `CREATED/SHOWING/COMPLETED` 均为活动窗口 |
| D-05 | 活动期间阻断全部 19 类玩家新写；不暂停挂机；重放不算新写 |
| D-06 | 终态字段规则；不拒绝真实合法旧档 |
| D-07 | 仅迁移列明的 BE-008/BE-006 断言 |
| D-08 | 稳定内部 `failureCode` Id |
| D-09 | COMPLETED/REWARDED 分别真实物理提交 |
| D-10 | 只保留最近一条请求 |
| D-11 | GOLD 资格以发起时为准 |
| D-12 | 阻断主动属性分配/普通重置 |
| D-13 | 已有加速保留原倍率，只追加时长 |
| D-14 | 旧配置缺失冻结，不重算 |
| D-15 | 有效结果优先于超时，不破坏 FIFO、不撤销终态 |
| D-16 | 不新增公共通知类型 |
| D-17 | 广告超时终态由应用 `AdArbiter` 负责（核心退出广告超时） |
| D-18 | `CREATED/SHOWING/COMPLETED` 持续 BAIT 预留；终态释放；REWARDED 同事务兑现 |
| D-19 | 后台完成时间用精确映射；禁止夹取/`cursorAtProcessing` |

## 2. PRE-R2 六项最终规则

1. **统一有效期**：`expiresAt = createdAt + requestTimeoutMs`，逻辑业务时间；SDK 延迟启动只消耗窗口。
2. **可信时间**：平台回调交付瞬间采样 `receivedAtMonotonicMs/receivedAtWallMs`；前台用锚点世代精确映射，后台用离线区间精确映射；无法唯一映射 → `AD_TIME_UNVERIFIED`；`completedAt` 必须落在 `[createdAt,expiresAt]`；无夹取。
3. **超时仲裁**：应用 `AdArbiter` 负责正常超时（`expiresAt+1`）；看门狗仅平台未决兜底（内部 5000ms），不延长领奖；核心 `expireRights/nextRightsAt` 不再终止广告。
4. **预留**：`CREATED/SHOWING/COMPLETED` 持续预留；`FAILED/CANCELLED` 终态释放；`REWARDED` 同事务兑现并释放；所有入库路径继续扣除有效预留。
5. **确定性奖励**：唯一纯函数 `applyAdReward` 由应用与仓库共用；仓库以已确认 COMPLETED 物理前态重算并 canonical 精确比较；普通提交与 pending 恢复等价。
6. **恢复/版本顺序**：旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放命令；COMPLETED 旧配置缺失冻结；不追溯收益。

## 3. 时间模型

- 前台锚点历史：`{generation, anchorLogical, anchorMono, wall}`；回调映射使用唯一覆盖世代。
- 后台证据：`{sessionId, startedAt, allowanceMs, startWall, startMono}`（内存；进程退出丢失）。
- 合法性由接收证据决定；`completedAt = receiptLogical` 精确值；`expiresAt` 包含，超时从 `expiresAt+1`。
- 禁止：队列处理时刻、`startedWallMs` 重开窗口、min/max/clamp、未验证墙钟、因锚点重建丢弃旧证据。

## 4. 超时仲裁与 FIFO

- `AdArbiter` 在既有推进任务内执行；回调/看门狗以 `adCallback` 内部任务追加队尾。
- 有效接收证据在超时终态前检查；已确认终态不回退。
- 核心 `expireRights` 保留 SPEED 到期与业务日；`nextRightsAt` 移除广告边界。
- BE-006 核心广告超时断言迁移至应用层测试（见迁移报告）。

## 5. BAIT 预留与奖励

- 冻结 `baitReservation` 的 pending 过期释放分支移除：活动三态持续预留。
- BAIT 奖励直接兑现锁量，不复用会再次扣除自身预留的普通奖励路径。
- 示例：上限 10、库存 7、预留 2；普通奖励 3/5 只实发 1；广告兑现 2 → 10。

## 6. 确定性奖励变换 `T_ad`

- 输入：已确认 COMPLETED 前态、锁定请求、配置/版本、`rewardAt = before.cursorMs`、正式引擎。
- 步骤：直接权益、配额、终态、AD 流水、对象水位、统计、合法成就级联、R5 保留、`stateRevision`。
- 仓库在 `save-repository.ts` 的 `validateSaveTransition` 插入点重算并比较；不接受较弱组合校验。
- 发奖前先独立提交未确认普通推进；不得混入；不得用内存候选替代物理前态。

## 7. 公共契约

见 `CONTRACT_CHANGE_RECORD.md`：仅 `AdProvider/AdPlaybackResult/AdResultReceiver`；`schemaVersion/engineVersion` 不变。

## 8. 不变量

- 请求 ID = `${saveEpoch}:ad:${seq}`；`ads.nextSeq/lastTerminalSeq` 独立水位。
- `REWARDED/FAILED` 终态字段规则；锁字段不可变；终态单调。
- `REWARDED` 直接权益/配额/流水/报告标记原子；AD 流水可被 R5 裁剪；级联由正式引擎产生。
- 所有仓库采纳入口执行相应校验；不拒绝真实合法旧档。

## 9. 历史取代

- R1 的墙钟窗口/D-19 夹取/D-17 采纳状态已被 R2 取代。
- R2 的 D-17/D-18/D-19 待审核状态已由本任务正式实施授权覆盖。
- PRE/R1/R2 材料保留，历史审核证据不改写。
