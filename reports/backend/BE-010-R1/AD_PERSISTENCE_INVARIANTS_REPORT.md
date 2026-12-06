# BE-010-R1 · 广告持久化不变量报告

## 1. 新增 `checkAdAdjacentTransition`

在 `validateSaveTransition` 末尾执行：

| 规则 | 内容 |
|---|---|
| 水位 | `ads.nextSeq/lastTerminalSeq` 单调 |
| 新请求 | 必须 `CREATED`、`seq=before.nextSeq`、`nextSeq+1`、ID 格式、终止水位不变 |
| 活动替换 | 旧请求非终态时禁止换 ID |
| 锁字段 | `id/seq/expiresAt/target/createdAt/quotaDay/quotaGroup/configVersion/reward/durationMs` 不可变（缺省归一为 null） |
| 状态转换 | CREATED→SHOWING/COMPLETED/FAILED/CANCELLED；SHOWING→COMPLETED/FAILED/CANCELLED；COMPLETED→REWARDED；终态不变 |
| 终态 | `lastTerminalSeq` 仅在转入终态时 +1 到 `seq` |
| 配额 | 仅 REWARDED（非 GOLD）在发起日 +1；其他转换不变 |
| GOLD | `adClaimed` 仅 REWARDED false→true；报告保留 |
| 终态字段 | COMPLETED/REWARDED 必须有 `completedAt`；FAILED 必须有 `failureCode` |
| BAIT | 活动请求 reward>0（预留边界由库存路径保证） |
| 精确重算 | REWARDED 由仓库 `adRewardVerifier` 以 `applyAdReward` 精确比较 |

## 2. 应用路径修复

- `finishAdFailure` 对 `COMPLETED/FAILED/CANCELLED/REWARDED` 一律不降级。
- `concludeAdsOnRecovery` 只对 COMPLETED 发奖；SHOWING 仅在超期时失败；冷启动才 AD_ABANDONED。
- 普通提交与 pending 恢复都经 `validateSaveTransition`；仓库 REWARDED 重算保留。

## 3. 自动化证据

`R1-05`：锁变更、活动替换、COMPLETED→FAILED、REWARDED 缺配额均被拒绝；精确 REWARDED 被接受。BE-009 246/246 保持。

## 4. 缺口

成就/鱼饵/XP 级联与 AD 流水裁剪已有专项（`BE-010 CASCADE`、`LEDGER`）；更复杂的级联链与真实三槽不确定提交故障注入仍为 PARTIAL。
