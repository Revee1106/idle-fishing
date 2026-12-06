# BE-010-PRE-R2 · 活动预留与确定性奖励验证规范

- 取代：
  - `BE-010-PRE-R1/AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1.5（"SHOWING 过期释放预留"）、§2.3（较弱组合校验退化方案）、§4.3（EXTENSION 生命周期错误公式）。
  - `BE-010-PRE/AD_REWARD_AND_RESERVATION_SPEC.md` §3（预留行为）。
  - `BE-010-PRE/AD_PERSISTENCE_INVARIANTS.md` T-AD-05/T-AD-10（较弱验证）。
- 对应：PRE-R2-03（D-18）、PRE-R2-04、PRE-R2-05。
- 状态：D-18 未批准；本文件为待审核设计。PRE-R2-04 的 `AdRewardRecomputeVerifier` 已获批方向，但**唯一变换与仓库集成**须随本文件审核。

---

## 1. 统一预留规则（PRE-R2-03）

### 1.1 正式规则

- `CREATED`、`SHOWING`、`COMPLETED` **均为活动窗口**，只要请求仍具备合法获得奖励的可能性，BAIT 预留持续存在。
- `FAILED`、`CANCELLED` 在**终态确认后**释放预留。
- `REWARDED` 在**同一事务**兑现预留并释放。
- 预留窗口不再由 `expiresAt` 单独决定；由应用 `AdArbiter` 的有限终止决定。

### 1.2 与冻结 `baitReservation` 的差异（必须修改）

冻结 `packages/game-core/src/engine/start.ts:30-48` 当前行为：

```ts
if (pending && expiresAt < cursorMs) return 0n;   // CREATED/SHOWING 过期即释放
```

R1 仅更正了 COMPLETED 描述，未改变该行。R2 正式要求**移除 pending 的过期释放**，改为：

```
if (status === 'CREATED' || status === 'SHOWING' || status === 'COMPLETED') return lockedReward;
if (status === 'FAILED' || status === 'CANCELLED' || status === 'REWARDED') return 0n;
```

- 该修改是 BE-010 实现阶段的核心内部代码调整，不改变 `AdRequest/AdState` 字段或存档格式。
- 超时终止由应用 `AdArbiter` 在有限时间内提交 `FAILED`；终态后预留释放。
- `REWARDED` 事务先兑现（加库存），同一事务把状态改为 `REWARDED`，预留随之释放。

### 1.3 依赖旧核心超时机制的资源边界同步调整

| 位置 | 当前行为 | R2 调整 |
|---|---|---|
| `baitReservation`（`start.ts:30-48`） | pending 过期释放 | 活动三态持续预留；终态释放 |
| `nextRightsAt`（`world.ts:37-50`） | 加入 `expiresAt+1` 核心边界 | 移除广告边界；由应用仲裁调度 |
| `expireRights`（`world.ts:53-87`） | 置 `FAILED/AD_EXPIRED` | 移除广告终态；保留 SPEED/业务日 |
| 自动补货（`start.ts:51-75`） | `limit-stock-reservation` | 不变；预留持续使空间始终扣除 |
| 普通购买（`commands.ts:735-757`） | 同上 | 不变 |
| 普通鱼饵奖励（`rewards.ts:232-245`） | 同上 | 不变 |
| 事件/成就奖励 | 同上 | 不变 |
| 结算资产校验（`settlement-assets.ts:78`） | `stock+reservation<=limit` | 不变；预留持续 |
| BAIT 广告兑现 | 通用奖励会扣预留导致实发 0 | 专用"兑现预留"分支：直接 `+lockedReward`，同事务终态释放 |
| GOLD 报告保留（`save-retention.ts:51-57`） | 活动 GOLD 报告不裁剪 | 不变 |
| 发起日配额保留（`world.ts:75-85`） | 保留 current/previous/activeDay | 不变；活动请求跨日仍保留 |

### 1.4 示例（必须覆盖）

初始：库存上限 10、已有 7、BAIT 广告预留 2（锁定 reward=2），可用空间 = 10-7-2 = 1。

| 事件 | 库存 | 预留 | 说明 |
|---|---|---|---|
| 普通奖励 3 | 7→8（实发 1，溢出 2） | 2 | 只使用剩余 1 |
| 普通奖励 5 | 7→8（实发 1，溢出 4） | 2 | 同上 |
| 广告成功 | 8→10（兑现 2） | 释放 | 同一事务；不超过 10 |
| 广告失败/取消 | 8 | 释放 | 库存不变，可再次购买 |

> 正常时间推进、正常奖励或合法迟到处理**不得**制造库存承诺冲突；不允许通过正常业务路径进入 R1 的人为冻结冲突。

---

## 2. 确定性广告奖励变换 `T_ad`（PRE-R2-04）

### 2.1 唯一权威纯函数

新增内部纯模块（名称建议 `ad-reward-transform.ts`），应用与仓库**共用同一实现**，禁止复制公式：

```ts
export interface AdRewardInput {
  readonly before: Readonly<GameState>;   // 已确认 COMPLETED 物理前态
  readonly request: Readonly<AdRequest>;  // 锁定字段
  readonly config: ConfigSnapshot;        // request.configVersion 对应配置
  readonly versions: VersionResolver;     // 级联所需历史版本
  readonly usage: ConfigUsage;
  readonly rewardAt: Ms;                  // 本次 REWARDED 事务的逻辑时间
  readonly engine: EngineApi;             // 正式级联/奖励
}
export function applyAdReward(input: AdRewardInput): Readonly<GameState>;
```

### 2.2 变换步骤（确定性）

1. 校验 `before.ads.request.status === 'COMPLETED'`、`request` 与 `before.ads.request` 逐字段一致、`rewardAt >= before.cursorMs`、`rewardAt >= request.completedAt`。
2. 直接权益（五类，沿用 19 §8.3；EXTENSION 按 §3 公式）。
3. 配额：`usedByDay[request.quotaDay][request.quotaGroup] += 1`（GOLD 除外）。
4. 终态：`status=REWARDED`、`lastTerminalSeq=seq`。
5. GOLD：通过正式金币分配路径写一条 `GoldEntry{reason:'AD', delta:request.reward, at:rewardAt}`，推进 `nextObjectSeq`，更新 `stats.goldIn`。
6. 合法级联：调用正式引擎/成就 FIFO（18 §10），只追加合法事件。
7. 历史保留：调用与 `trimSaveHistory` 相同的 R5 精确保留逻辑。
8. `stateRevision = before.stateRevision + 1`。
9. 输出完整不可变候选；不修改输入。

### 2.3 仓库侧精确验证

在 `save-repository.ts` 的候选校验处（现有 `validateSaveTransition` 插入点 `:400-403`）：

- 识别 `before.ads.request.status === 'COMPLETED'` 且候选 `status === 'REWARDED'`、`id/seq` 相同。
- 取 `scan.complete[0].state` 作为**已确认物理前态** `before`（与 `expectedRevision` 对应）。
- 调用同一个 `applyAdReward` 重算 `expected`。
- `canonicalStringify(expected) === canonicalStringify(candidate)`，否则 `FAILED`。
- 普通提交与普通 pending 恢复（`recoverScan` 中的 previous 确认槽）都必须执行同一验证。
- 不提供 R1 的"较弱组合校验"退化；验证不通过即拒绝。

### 2.4 前态纪律（关键）

- `REWARDED` 事务的前态必须是**已确认物理状态**，不得使用内存候选。
- 若发奖前存在未提交的普通时间推进：
  1. 先以普通事务提交推进（`commitCandidate`），确认成功；
  2. 再从确认后的 `this.confirmed` / 仓库 `scan.complete[0]` 构造 `REWARDED` 候选；
  3. 普通提交失败/不确定时，发奖等待，不混入。
- `rewardAt` 取确认后的候选 `cursorMs`；`GoldEntry.at = rewardAt`；`request.completedAt` 不改写。
- `commitCandidate` 在 `formalSave` 时先 `trimSaveHistory(candidate, config)`（`application.ts:298`）；`T_ad` 内部同样执行保留，确保应用候选与仓库重算一致。

### 2.5 覆盖测试（规格）

| ID | 场景 |
|---|---|
| RV-01～05 | 五类直接权益（SPEED/EXTENSION/GOLD/BAIT/RESET） |
| RV-06 | 合法金币级联（成就触发金币） |
| RV-07 | 合法经验/鱼饵级联 |
| RV-08 | 流水容量 1 |
| RV-09 | 流水容量 2 |
| RV-10 | 流水容量 3 |
| RV-11 | AD 流水被同事务合法裁剪 |
| RV-12 | 发奖前存在未提交普通推进 → 先确认再发奖 |
| RV-13 | 普通提交与 pending 恢复执行等价验证 |
| RV-14 | 已确认终态后普通业务继续执行，不误判重复发奖 |

---

## 3. EXTENSION 公式一致性（PRE-R2-05）

### 3.1 正式公式（19 §8.3）

```
nextOfflineExtensionMs = min(maxOfflineMs - permanentNow, oldExtension + lockedDuration)
```

- **不得重复扣除 oldExtension**。
- `permanentNow` 取发奖时等级的永久额度。
- 已存临时额度不因升级而裁剪。

### 3.2 生命周期对照（修正版）

| 时点 | 永久额度 | 已存临时 | 公式/结果 |
|---|---|---|---|
| 请求前 | P0 | E0 | 锁定 `duration = min(extensionMs, maxOfflineMs - P0 - E0)` |
| 播放期间升级 | P1 > P0 | E0 | 发奖 `min(maxOfflineMs - P1, E0 + duration)`；不裁剪 E0 |
| 发奖后升级 | P2 | E1 | 合法；不裁剪 E1 |
| 下次离线 | P2 | E1 | `allowance = min(P2 + E1, maxOfflineMs)`；E1 一次性消耗为 0 |
| 配置迁移 | 新永久 | E1 | 活动请求收尾后切换；不重算历史临时额度 |

### 3.3 AD-T04 保留

- 永久 20h、已存临时 3h、新广告锁定 2h → 发奖后临时 4h，总额度 24h。
- 计算：`min(24h - 20h, 3h + 2h) = min(4h, 5h) = 4h`。
- **错误写法（R1 §4.3）**：`min(24h - P1 - E0, E0 + duration)` 会重复扣除 E0，**废止**。

## 4. 结论

- BAIT 预留统一为"活动三态持续、终态释放、REWARDED 同事务兑现"；需修改冻结 `baitReservation` 的 pending 过期分支（BE-010 实现阶段）。
- `T_ad` 为唯一权威纯变换，应用与仓库共用；仓库以确认物理前态重算并精确比较；普通提交与恢复等价验证。
- EXTENSION 使用 `min(maxOfflineMs - permanentNow, oldExtension + lockedDuration)`。
- 若仓库无法共享 `T_ad`（依赖边界不允许），则提交最小内部模块调整；不接受较弱验证退化。
