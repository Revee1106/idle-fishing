# BE-010-PRE · 广告奖励与资源预留规范

- 依据：19 §8.1/§8.3、18 §10、16 经济/补货、`20` AD-T03～AD-T07、TX-T19、CFG-T08。
- 所有数值来自 `config.ads`；**不新增、不调整**任何广告收益数值。
- **R1 修订（BE-010-PRE-R1）**：§3 的 COMPLETED 预留描述已按冻结 `start.ts` 更正；权威：`../BE-010-PRE-R1/AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1.5/§2。
- **R2 取代（BE-010-PRE-R2）**：本文 §3 的预留行为已被 `../BE-010-PRE-R2/REWARD_RESERVATION_AND_VERIFICATION_SPEC.md` §1 取代：活动三态（CREATED/SHOWING/COMPLETED）持续预留，终态释放，REWARDED 同事务兑现；不再按 pending 过期释放。

## 1. 五类权益总览

| 权益 | 资格来源（`adBusinessQualification`，`ad-policy.ts:100-149`） | 锁定字段 | 播放期间可变字段 | 成功效果 | 失败/取消资产影响 |
|---|---|---|---|---|---|
| SPEED | `speedMultiplier>1` 且 `usedByDay['SPEED'] < speedDailyLimit` | `durationMs=speedDurationMs`, `configVersion` | 当前 `speedUntil/speedMultiplier`（若已有加速） | `speedUntil=max(cursor,speedUntil)+duration`；无有效加速时锁定本请求版本倍率 | 无 |
| EXTENSION | `permanentAllowance+nextOfflineExtensionMs < offline.maxMs` 且配额 | `durationMs=min(extensionMs, remaining)`, `configVersion` | 永久额度（等级可能变化） | `nextOfflineExtensionMs=min(24h-permanentNow, nextOfflineExtensionMs+lockedDuration)` | 无 |
| GOLD | 报告存在/未领/未过期/`adRewardGold>0` | `target.reportId`, `reward=report.adRewardGold`, `configVersion` | 报告过期时间（不影响已合法请求） | 加 `reward` 金币、写 AD 流水、`adClaimed=true` | 无 |
| BAIT | 高级消耗饵/已解锁/正常可取得/配置供给/共享配额/`space>0` | `target.baitId`, `reward=min(supply.count, limit-stock-预留)`, `configVersion`, `quotaGroup` | 其他入库路径（必须尊重预留） | 库存 `+reward`（兑现预留）、共享组配额 +1 | 释放预留，无库存变化 |
| RESET | `sum(allocated)>0` 且 `usedByDay['RESET'] < resetDailyLimit` | `configVersion`、目标类型 | `allocated`（播放期间禁止改变） | `unspent+=sum(allocated)`；`allocated` 全 0；`paidResets/freeResetsUsed` 不变 | 无 |

## 2. 各权益详细规则

### 2.1 SPEED

- **成功公式**（19 §8.3）：`speedUntil = max(cursor, speedUntil) + lockedDuration`。
- 若 `cursor < speedUntil`（已有有效加速）：保留当前 `speedMultiplier`（不叠乘）；新请求只追加时长。
- 若当前无有效加速：`speedMultiplier = config(request.configVersion).ads.speedMultiplier`。
- 到期：`speedUntil <= cursor` → 恢复 `1`（`world.ts:56-59`）。
- **不直接改概率**；`waitRate` 仅按速率倍率生效（16 `waitRate`）。
- 跨日：加速可跨业务日；配额计入发起日。
- 超时/失败/取消：不生效、不消耗配额。
- 配置切换：已生效加速保持锁定倍率至到期；切换不得中途改倍率（19 §9）。活动请求未收尾前禁止切换（`activeAdPending`）。
- 幂等：同一 `request.seq` 只奖励一次；`REWARDED` 后不再追加。
- 测试：AD-T03、AD-T02、FSM-T04（广告到期不影响已抽风险）、配置切换专项。

### 2.2 EXTENSION

- **成功公式**：`nextOfflineExtensionMs = min(24h - permanentAllowanceNow, nextOfflineExtensionMs + lockedDuration)`；`permanentAllowanceNow` 取发奖时等级对应额度。
- 不可给"当前正在补算的离线会话"追加：活动窗口只允许 `RUNNING` 发起；发奖在 `RUNNING` 收尾；下一次真实 `onHide` 才消耗（`application.ts:905-918`）。
- 跨日/超时：配额计入发起日；超时不生效。
- 配置切换：活动期间阻断；发奖后切换按新永久额度封顶。
- 测试：AD-T04、TX-T14（当前会话不变，下次才消耗）。

### 2.3 GOLD

- **成功**：`gold += request.reward`（锁值，不重算）；写 `GoldEntry{reason:'AD'}`；`reports[reportId].adClaimed=true`。
- 报告在播放期间过期：只要请求发起时合法、完成回调有效，仍按锁值领取（19 §8.3）。
- 报告保留：`save-retention.ts:51-57` 对活动 GOLD 报告（CREATED/SHOWING/COMPLETED）不裁剪。
- 配额：GOLD 不使用日配额组，只使用报告一次性键。
- 失败/取消/超时：报告不变（仍可另发合法请求，受超时/过期约束）。
- 重启：`COMPLETED` 恢复发奖一次；`REWARDED` 不重发。
- 测试：AD-T05、SAVE-T08（已领取报告可裁剪）、报告过期边界。

### 2.4 BAIT

- **资格**：高级消耗饵、`bait.useCondition` 通过、存在启用且作用域内可取得该饵的 offer、`config.ads.baitSupply[baitId]` 存在、共享组配额未满、`space>0`（`ad-policy.ts:42-98`）。
- **锁定奖励**：`reward = min(supply.count, limit - stock - 有效预留)`（`baitAdCapacity`，`ad-policy.ts:72-88`）。
- **成功 = 兑现预留，而不是再次扣减预留**（关键）：

  ```
  发奖事务内：
    校验 stock + request.reward <= limit          // 创建时已预留空间
    校验有效预留 == request.reward                 // 其他路径未侵占
    stock += request.reward
    request.status = REWARDED                       // 同事务释放预留
  ```

  **禁止**复用通用鱼饵奖励的 `space = limit - stock - reserved; granted=min(count,space)` 逻辑直接发放广告预留（那样会因 `reserved == count` 得到 `granted=0`）。通用奖励路径（`rewards.ts:232-245`）用于**非广告**奖励，必须继续扣除广告预留；广告自身奖励走"兑现预留"专用分支。

- 其他入库路径必须尊重预留（见 §3）。
- 容量缩小：活动请求未收尾前禁止配置切换，故不会因缩容吞掉承诺量（19 §8.3）。
- 共享配额：`quotaGroup/dailyLimit`（高级饵共享日组 limit 1）在发奖时按发起日 +1。
- 溢出：广告奖励不产生溢出（锁定值保证空间）；若因不变量冲突导致无法入账，整笔失败并冻结，不得部分发放、不换金币。
- 测试：AD-T06、AD-T07、TX-T19、CFG-T08。

### 2.5 RESET

- **资格**：`sum(allocated)>0` 且日配额未满。
- **成功**：`unspent += sum(allocated)`；`allocated` 全置 0；`paidResets`、`freeResetsUsed` 不变；无金币扣款、无金币流水。
- 播放期间：禁止 `ALLOCATE/RESET` 等改变属性命令（准入矩阵），故发奖时 `allocated` 未被人为改变；钓鱼仍推进，`unspent` 不参与返还。
- 跨日/超时：配额计入发起日；超时不生效。
- 测试：CMD-T04（广告重置不增加 `paidResets`）、AD-T02。

## 3. BAIT 预留与其他库存变动

`baitReservation(state, baitId)`（`packages/game-core/src/engine/start.ts:30-48`）定义：

- 仅当 `request.target.kind === 'BAIT'` 且 `target.baitId === baitId`；
- **`CREATED/SHOWING` 且未过 `expiresAt`** 时预留 `request.reward`；`CREATED/SHOWING` 过期 → 0；
- **`COMPLETED` 无论是否过期均持续预留**，直到 `REWARDED/FAILED/CANCELLED`（**R1 更正**；原"COMPLETED 或已过期 → 0"废止）；
- 终态（REWARDED/FAILED/CANCELLED）→ 0；
- 非法请求（序号越界、`createdAt/expiresAt` 异常、`COMPLETED` 缺 `completedAt`）→ `INVARIANT_VIOLATION`。

> 该行为严格来自冻结 `start.ts:30-48`：仅 `pending`（CREATED/SHOWING）在 `expiresAt < cursorMs` 时释放；`COMPLETED` 不受 `expiresAt` 限制。

所有真实入库路径必须使用该边界：

| 路径 | 位置 | 现状 | 要求 |
|---|---|---|---|
| 手动购买消耗饵 | `commands.ts:735-757` | 已扣预留 | 保持 |
| 自动补货报价 | `start.ts:51-75` | 已扣预留 | 保持 |
| 事件/成就/鱼饵奖励 | `rewards.ts:232-245` | 已扣预留 | 保持；广告奖励另走兑现分支 |
| 结算资产校验 | `settlement-assets.ts:78` | 校验 `stock+reservation<=limit` | 保持 |
| 离线检查点恢复 | 同上路径 | 保持 | 新增测试覆盖广告预留 |

## 4. 释放与兑现时机

| 事件 | 预留 | 库存 | 配额 |
|---|---|---|---|
| CREATED/SHOWING/COMPLETED | 保持 | 不变 | 不消耗 |
| REWARDED | **同事务释放**（状态变更） | 兑现 `+reward` | 按发起日 +1 |
| CANCELLED/FAILED/超时 | 释放（状态变更） | 不变 | 不消耗 |

## 5. 奖励级联与流水

- GOLD 只在 `REWARDED` 事务内写一条 `GoldEntry{reason:'AD'}`，`delta=+reward`，`balanceAfter=新余额`；`stats.goldIn += reward`。
- 其余权益无金币流水。
- 成就级联复用引擎 FIFO（18 §10）；广告不得触发广告专属成就（CFG08 禁止）。
- 所有效果、配额、终态、流水、统计、报告标记必须**同一候选事务**提交；失败整笔回滚（18 §12 I01-I12）。
- **R1 修订**：广告直接奖励（锁值）不等于整笔事务金币增量；合法成就/事件级联可追加金币/鱼饵/XP；AD 流水可能被 R5 同事务合法裁剪。验证见 `../BE-010-PRE-R1/AD_TRANSITION_AND_REWARD_INVARIANTS.md` §2。
