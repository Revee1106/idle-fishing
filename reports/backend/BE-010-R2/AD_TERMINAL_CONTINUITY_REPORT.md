# BE-010-R2 · 广告终态连续性与相邻事务报告（R2-01）

## 1. 问题复现（固定 R1 候选 `1773b9a`）

在独立 worktree 上以真实 `ApplicationApi + ThreeSlotSaveRepository + Node FilePort` 复现：

- 证据：`evidence/red-r1-rewarded.log`
- 结果：SPEED 广告 `COMPLETED→REWARDED` 成功后，下一条合法普通命令失败：
  `{"ok":false,"error":{"code":"SAVE_IO","detail":"ads.quota"}}`，持久化冻结 `IO_UNAVAILABLE`，`confirmedFloor` 不变。
- 原因：`checkAdAdjacentTransition` 只按 `after.status==='REWARDED'` 判断，未区分 `COMPLETED→REWARDED` 与 `REWARDED→REWARDED`；GOLD 同理要求再次 `adClaimed:false→true`。终态 `REWARDED` 会随每次普通提交持续存在，导致首次广告后存档不可继续。

原候选 `3f3a2b1` 对照（`evidence/red-original.log`）：

- 原候选没有相邻广告不变量：普通提交被接受、`COMPLETED→FAILED` 被接受、锁字段改写被接受。R1 的“过严”与“原候选缺失”是两类不同缺陷，本轮同时收口。

## 2. 正式规则实现

`save-validation.ts`：

- `rewardedNow = before.status !== 'REWARDED' && after.status === 'REWARDED'`。
- 配额：
  - `rewardedNow && target.kind !== 'GOLD'`：该日该组 +1；
  - 其他所有情形：不得增加；整日键只有在 `after.ads.quotaDay`、其前一日、活动请求 `quotaDay` 之外才允许被正式裁剪；保留日删除拒绝；组内减少拒绝。
- GOLD：
  - `rewardedNow`：报告存在、`adClaimed false→true`；
  - 终态后：报告可保留（标记不变），关闭报告（已领取或 `claimExpiresAt<=cursor`）可裁剪；活动请求引用报告必须存在。
- 终态字段：`completedAt`/`failureCode` 已确认后不可改写；`FAILED/CANCELLED` 不得携带 `completedAt`。
- 新 `CREATED` 请求：只允许替换终态请求、seq/nextSeq/id/lastTerminalSeq 精确，成功配额不变。
- 同请求所有合法状态（CREATED/SHOWING/COMPLETED/FAILED/CANCELLED/REWARDED）在普通提交下均可保持。
- `applyAdReward` 仍是唯一确定性重算；仓库 `adRewardVerifier` 保留。

## 3. 实际验证

### 3.1 仓库级矩阵（`tests/backend/be-010/r2-terminal.test.ts`）

- `REWARDED` 后普通提交（SPEED/GOLD）成功；连续两次普通提交成功。
- 改写 `completedAt`、伪造配额 +1、其它组 +1、锁字段改写、GOLD 反领取均被拒绝（`ads.completedAt`/`ads.quota`/`ads.lock`/`ads.goldClaim`）。
- 日切换：保留日配额删除拒绝（`ads.quota.trim`）；跨两日后旧日键合法裁剪并可提交；新业务日重新发起。
- 新 CREATED 替换终态成功；伪造配额增量拒绝；活动请求替换拒绝（`ads.activeReplacement|request`）。
- 六种同请求状态在普通提交下逐一通过。

### 3.2 端到端五类广告（同文件）

环境：真实 `ApplicationApi` + 三槽仓库 + 临时物理文件 + 可控时钟/定时器；记录物理版本、资产、配额、广告状态、平台调用次数。

每种广告（SPEED/EXTENSION/GOLD/BAIT/RESET）均验证：

1. 合法普通购买成功；2. 实际钓鱼推进并落盘（`attempts>0`）；3. HIDE/SHOW 恢复；4. 冷启动重开存档；5. 发起下一条合法广告；6. 奖励不重复（gold、AD 流水、配额完全一致）；7. 终态与配额正确；8. `persistence=READY`，普通命令继续成功。

证据：`evidence/verify-be010.log` 中 `R2-01 E2E *` 与 `R2-01 * reward/closed` 行。
