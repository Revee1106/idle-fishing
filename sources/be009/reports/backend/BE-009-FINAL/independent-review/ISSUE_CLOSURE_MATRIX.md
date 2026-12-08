# BE-009-R6 问题关闭矩阵

- 固定候选：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 审核状态：`BE-009_R6_REVIEW_PASS`

| 审核项 | 问题摘要 | R6 处置与实测验证 | 状态 |
|---|---|---|---|
| **R5-QA-01 / R6-01（P1）** | D04 兼容接受尚未分配的流水身份（`gold:id == nextObjectSeq`），后续购饵发生 ID 重复失败 | 新增 `validateObjectIdentity` 与 `validateSaveStateWithIdentity`，并接入 D04 前置/后置校验及全部采纳入口。`D04_UNALLOCATED_GOLD_ID` 冻结为 `CORRUPT`（rev1、文件不变）；真实 R1 五文件重生成 SHA-256 逐字节一致，兼容 rev13→14 后购饵 `rev15`（`gold:13`、金币 9870、水位 13）及钓鱼报告（rev22）正常；`r6-object-identity.test.ts` 9/9 通过。 | **CLOSED** |
| **R5-QA-02 / R6-02（P1）** | D04 兼容恢复使用宽泛 `ledgerCompat` 开关跳过流水校验，导致无损重排的旧流水在 pending 中被额外删除并推进历史 | 移除 `TransitionValidationOptions.ledgerCompat`；普通 pending 恢复回归完整 `validateSaveTransition`；兼容检查点由 `authorizedCompatCheckpoint` 基于前槽原始物理 payload 重算唯一允许结果并要求逐字段相等，且 legacy 相关 pending 的不可验证目标槽直接冻结。`D04_PENDING_EXACT` 恢复 rev3（`[9,11]`），`D04_PENDING_EXTRA_DROP` 拒绝为 `CONCURRENT_RECOVERY_STATE_CHANGED`（rev1、`sameFiles=true`）；`PENDING_VERSION_LEGAL_SHRINK/OVERTRIM` 通过；`r6-compat-authorization.test.ts` 13/13 通过。 | **CLOSED** |
| **R5-QA-03 / R6-03（P2）** | 普通提交忽略无法归属的新坦克身份并将该序号折算为已裁剪金币 | 源码确认 `nextObjectSeq` 仅 4 处分配；`checkLedgerTransition` 强制新坦克/新离线会话格式、事务区间 `[beforeNext, afterNext)`、无冲突及既有对象连续性（报告仅引用 `before.offline.id`），实现 `S = N + T + O`。`MALFORMED_NEW_TANK` 以 `tanks.identity` 拒绝（rev1、`sameFiles=true`）；`r6-allocation-attribution.test.ts` 14/14 通过。 | **CLOSED** |
| **必要直接关联回归** | BE-009 专项、历史业务、曲线、独立边界、真实 R1、D02、SAVE-T06、ESM | BE-009 246/246、R5 六项探针 6/6、R5 保留矩阵 29/29、历史业务 807/807、曲线 6/6、R4 9/9、R3 3/3、R2 16/16、容量 2 2/2、真实 R1 1/1、自动出售与级联 2/2、SAVE-T06 2/2、D02 9/9（原 19 项 18/19 仅 R-A10 按既定 D02 差异失败）、Node/Cocos ESM 与类型检查全部通过。 | **CLOSED** |

## 既有边界与延期事项（保持原状态）

| 事项 | 当前状态 | 说明 |
|---|---|---|
| C04（无权威身份的极端损坏） | `ACCEPTED_BOUNDARY` | 本轮未重开 |
| H04、H05 | 延期至 `BE-010` | 本轮未重开 |
| H06、ISS-006 / 007 / 008 / 009 | 保持原有状态 | 本轮未重开 |
| 真实微信运行时 / 真机 / 广告 SDK / 跨进程平台锁 / 多标签页 | `NOT_RUN`（平台门禁） | Cocos ESM 仅在 Node 中完成消费验证 |
