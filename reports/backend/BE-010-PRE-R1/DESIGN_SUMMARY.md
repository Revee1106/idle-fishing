# BE-010-PRE-R1 · 设计收口摘要

- 任务：BE-010-PRE-R1
- 执行者：DeepSeek
- 分支：`dev/be-010`
- 修订起点：`3b4107863206cf4bd78786c40e2e0aeb5a33138a`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- 代码基线：`03c64fc6e1057c9cee8c813450d1b43b447384f4`（未改动）

## 1. 最终状态

**`BE-010_PRE_R1_DESIGN_DECISION_REQUIRED`**

理由：D-01～D-16 已按审核方向处置（D-05 待最终产品确认），但仍有以下最小裁决未批准：

- **D-05** 活动期间命令准入最终产品选择（拟采用 C）。
- **D-17** 广告超时归属迁移至应用 `AdArbiter`（内部实现边界，D-15 前置）。
- **D-18** SHOWING 迟到有效 BAIT 的边界（确定性冻结）。
- **D-19** 后台可信完成时间的 `completedAt` 表示。

若 D-17 被否，则升级为 `BE-010_PRE_R1_CONTRACT_BLOCKED`（见 `CONTRACT_FEASIBILITY_REPORT.md` §2.4）。

## 2. 五项必修完成情况

| 必修 | 结果 | 权威文档 |
|---|---|---|
| 一 · 后台回调与时间仲裁 | 完成：墙钟截止证据 + 应用仲裁 + 九场景 | `CALLBACK_TIME_AND_ARBITRATION_SPEC.md` |
| 二 · 状态转换及预留 | 完成：删除 COMPLETED→FAILED；CREATED→COMPLETED；COMPLETED 预留持续 | `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1 |
| 三 · 不变量与奖励级联 | 完成：`T_ad` 分解 + 确定性重算验证 + 六类测试 | 同上 §2 |
| 四 · 离线扩展不变量 | 完成：废止 S-AD-17 过严上限；升级不裁剪 | 同上 §4 |
| 五 · 命令准入与测试迁移 | 完成：D-05 C 矩阵 + 幂等重放前置 + M-01～M-12 迁移表 | `BE-010-PRE/AD_COMMAND_ADMISSION_MATRIX.md`（R1 修订）、`LEGACY_TEST_MIGRATION_PLAN.md` |

## 3. 设计决议处置

- **APPROVED/CONFIRMED**：D-01、D-02、D-03（修订）、D-04、D-06（条件满足）、D-07、D-08、D-09、D-10、D-11、D-12、D-13、D-14、D-15（目标）、D-16。
- **PENDING**：D-05、D-17、D-18、D-19。

详见 `DECISION_DISPOSITION.md`。

## 4. 关键设计收敛

1. **可信时间**：回调在 `show()` promise 结算点采样墙钟/单调钟；有效性由 `wallMs <= startedWallMs + requestTimeoutMs` 决定，与前后台/队列处理无关；`completedAt` 合法且仅作表示。
2. **仲裁**：应用 `AdPlaybackSession` + `AdArbiter` + 看门狗；核心退出广告自动超时（D-17）；FIFO 不重排；有效结果优先；已确认终态不回退。
3. **状态**：`CREATED→SHOWING→COMPLETED→REWARDED`；极快回调允许 `CREATED→COMPLETED`；`COMPLETED` 唯一正常终态 `REWARDED`，发奖失败保持完成并冻结。
4. **预留**：`COMPLETED` BAIT 预留持续至发奖；仅 `CREATED/SHOWING` 过期释放（按冻结源码）。
5. **奖励验证**：直接奖励=锁值；整笔可含合法级联；AD 流水可被 R5 裁剪；用确定性重算验证，不要求永久全量账本。
6. **EXTENSION**：发奖按当前剩余空间封顶；升级不裁剪已存临时额度；不误判损坏。
7. **准入**：活动窗口阻断全部玩家新写命令；幂等重放返回原回执；自动补货/奖励遵守预留。

## 5. 交付物

`reports/backend/BE-010-PRE-R1/`：

`TASK.md`、`DESIGN_REVIEW_RESPONSE.md`、`DECISION_DISPOSITION.md`、`CALLBACK_TIME_AND_ARBITRATION_SPEC.md`、`AD_TRANSITION_AND_REWARD_INVARIANTS.md`、`LEGACY_TEST_MIGRATION_PLAN.md`、`CONTRACT_FEASIBILITY_REPORT.md`、`DESIGN_CONSISTENCY_CHECK.md`、`DESIGN_SUMMARY.md`。

原 PRE 11 份文档已就地 `R1 修订`，与新规则一致。

## 6. 边界确认

- 未修改生产代码、公共契约、持久化格式、正式配置、历史测试、前端。
- `dev/be-009` 保持 `f152de61…`；`main` 保持 `6115f52…`；未合并、未创建 tag、未启动 BE-010 编码。
- 平台门禁保持 `NOT_RUN`（微信广告 SDK、文件系统、真机、24h 性能、平台数据清除、多标签页、跨进程锁）。

## 7. 下一步

负责人裁决 D-05、D-17、D-18、D-19；批准后方可进入 BE-010 正式实现。
