# BE-010 · 确定性奖励验证报告

## 1. 唯一变换

`packages/game-application/src/ad-reward.ts` `applyAdReward(before, versions, usage)`：

- 输入必须是已确认 `COMPLETED`；`rewardAt = before.cursorMs`。
- 直接权益：SPEED/EXTENSION/GOLD/BAIT/RESET。
- 配额（发起日）、终态、`lastTerminalSeq`。
- GOLD：`recordGold(reason='AD')`、`nextObjectSeq`、`stats`、`report.adClaimed`。
- 合法成就/事件级联：`RewardProcessor`（persistentOnly）。
- `trimSaveHistory`（R5 精确保留）与 `stateRevision`。

## 2. 仓库验证

`save-repository.ts`：

- `commit` 在 `validateSaveTransition` 后对 `COMPLETED→REWARDED` 调用 `verifyAdReward`。
- 前态为 `scan.complete[0].state`（已确认物理槽），不是内存候选。
- `recoverScan` 对 pending REWARDED 候选同样重算。
- `adRewardVerifier` 由 `createPersistentGameApplication` 注入，应用与仓库共用 `applyAdReward`。
- 精确 `canonicalStringify` 比较；不接受较弱组合校验。

## 3. 验证

| 项 | 结果 |
|---|---|
| 五类直接权益 | PASS（SPEED/GOLD/BAIT/RESET/EXTENSION 测试） |
| 伪造 REWARDED（speedUntil+1ms） | PASS（仓库拒绝） |
| 精确 REWARDED | PASS（仓库接受） |
| COMPLETED 恢复一次发奖 | PASS |
| 重复通知 | PASS（一次 AD 流水） |
| 成就金币/鱼饵级联 | **未专测**（实现复用正式 RewardProcessor） |
| 流水容量 1/2/3、AD 流水裁剪 | **未专测**（实现调用 R5 保留） |

未专测项登记于 `ISSUE_REPORT.md`，不得视为已通过。
