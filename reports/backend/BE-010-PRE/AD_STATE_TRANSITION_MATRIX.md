# BE-010-PRE · 广告状态转换矩阵

- 依据：`AdRequest.status` 六值（`packages/contracts/src/index.ts:118`）、`AdState`（`:119`）、19 §8.2/§8.3。
- 标注：**【已批准】** 来自冻结文档；**【建议】** 待裁决（见 `DESIGN_DECISIONS_REQUIRED.md`）。
- **R1 修订（BE-010-PRE-R1）**：已删除 `COMPLETED→FAILED`，新增 `CREATED→COMPLETED`，并更正 COMPLETED 预留。权威：`../BE-010-PRE-R1/AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1。
- **R2 取代（BE-010-PRE-R2）**：本文中 `completedAt` 的夹取/表示（D-19）已被 `../BE-010-PRE-R2/FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` 的精确映射取代；预留规则以 R2 为准。

## 1. 请求状态机

```mermaid
stateDiagram-v2
    [*] --> CREATED: BEGIN_AD 提交成功
    CREATED --> SHOWING: show() 发起后持久化
    CREATED --> COMPLETED: 极快回调先于 SHOWING 保存
    CREATED --> FAILED: show 启动失败 / 跨进程 / 看门狗
    CREATED --> CANCELLED: 平台明确取消(早于SHOWING)
    SHOWING --> COMPLETED: 完整观看回调(墙钟有效)
    SHOWING --> CANCELLED: 提前关闭回调
    SHOWING --> FAILED: 平台错误 / 跨进程 / 看门狗
    COMPLETED --> REWARDED: 发奖事务提交成功（唯一正常业务终态）
    FAILED --> [*]
    CANCELLED --> [*]
    REWARDED --> [*]
```

说明：

- `CREATED/SHOWING` 为**活动播放窗口**；`COMPLETED` 为**奖励待收尾窗口**；`REWARDED/FAILED/CANCELLED` 为终态。
- **【已批准 D-04】** 活动窗口（阻止新请求与新玩家写命令）包含 `COMPLETED`，直到终态。
- 终态请求保留为 `ads.request` 的"最近一条"，直到下一次 `BEGIN_AD` 覆盖；`nextSeq` 单调递增。

## 2. 请求状态字段矩阵

| 状态 | `completedAt` | `failureCode` | `reward` | `durationMs` | 配额 | 预留 | 允许新 BEGIN_AD |
|---|---|---|---|---|---|---|---|
| `CREATED` | 禁 | 禁 | 按类型必填/可空 | 按类型必填/可空 | 未消耗 | 生效 | 否（AD_IN_PROGRESS） |
| `SHOWING` | 禁 | 禁 | 同上 | 同上 | 未消耗 | 生效 | 否 |
| `COMPLETED` | **必填** | 禁 | 同上 | 同上 | 未消耗 | **持续（不因过期释放）** | 否（D-04） |
| `REWARDED` | **必填（D-06）** | 禁 | 同上 | 同上 | **已按发起日消耗**（GOLD 除外） | 释放 | 是 |
| `FAILED` | 可空 | **必填（D-06）** | 保留锁定值 | 保留锁定值 | 未消耗 | 释放 | 是 |
| `CANCELLED` | 可空 | 可空（建议填 `AD_CANCELLED`） | 保留锁定值 | 保留锁定值 | 未消耗 | 释放 | 是 |

> 当前 `save-validation.ts:158-161` 仅强制 `COMPLETED ⇒ completedAt`；`REWARDED ⇒ completedAt`、`FAILED ⇒ failureCode` 为 **D-06 已批准（条件满足）** 的新增约束。真实历史存档无 `ads.request`，不受影响。

## 3. 转换规则与副作用

| # | 从 | 事件 | 到 | 原子副作用 | 持久化 |
|---|---|---|---|---|---|
| S1 | — | `BEGIN_AD` 校验通过 | CREATED | 分配 `id/seq`、`nextSeq+1`、锁字段、命令回执 | 必须 |
| S2 | CREATED | `show()` 调用发起 | SHOWING | 仅状态位 | 必须 |
| S3 | CREATED/SHOWING | 墙钟有效成功回调（`receivedWallMs<=deadlineWallMs`） | COMPLETED | `completedAt` | 必须 |
| S3a | CREATED | 极快回调先于 SHOWING 保存 | COMPLETED | `completedAt`；SHOWING 任务 no-op | 必须 |
| S4 | CREATED/SHOWING | 取消回调 | CANCELLED | `lastTerminalSeq=seq`、释放预留、回执 | 必须 |
| S5 | CREATED/SHOWING | 失败/启动失败/超时 | FAILED | `failureCode`、`lastTerminalSeq`、释放预留 | 必须 |
| S6 | COMPLETED | 发奖事务 | REWARDED | 权益 + 配额 + 流水 + `lastTerminalSeq` + 报告标记 | 原子 |
| S7 | COMPLETED | 发奖不可执行（配置缺失/IO 等） | **保持 COMPLETED** + 冻结 | **不是状态转换**；不得静默零奖励、不得降级 FAILED | 冻结/恢复 |
| S8 | 任意终态 | 重复/迟到回调 | 不变 | 忽略 | 无 |
| S9 | 任意终态 | 新 `BEGIN_AD` | — | 新请求覆盖最近记录（**旧终态审计仅靠 AD 流水/报告/lastTerminalSeq**） | 必须 |

## 4. 权益状态

| 权益 | 状态字段 | 生效 | 有效期/边界 | 重复请求 |
|---|---|---|---|---|
| SPEED | `speedUntil`, `speedMultiplier` | 发奖时 `speedUntil=max(cursor,speedUntil)+duration` | 到期（`speedUntil<=cursor`）恢复倍率 1 | 追加时长，不叠乘（19 §8.3/§9） |
| EXTENSION | `nextOfflineExtensionMs` | 发奖时累加，下一次真实离线会话消耗 | `<=24h`；永久额度 + 临时额度上限 | 累加并封顶 |
| GOLD | `reports[id].adClaimed` | 发奖时置 true 并加金币 | 报告存在 + 请求发起时未领未过期 | 已领拒绝（ALREADY_CLAIMED） |
| BAIT | `baitStock[baitId]` + `request.reward` 预留 | 发奖时兑现预留 | `stock+reward<=limit` | 同饵共享日组 limit 1 |
| RESET | `allocated`/`unspent` | 发奖时 `unspent+=sum(allocated)`，`allocated=0` | `paidResets/freeResetsUsed` 不变 | 日配额 |

## 5. 配额状态

| 类型 | 配额键 | 消耗时机 | 跨日 |
|---|---|---|---|
| SPEED | `usedByDay[quotaDay]['SPEED']` | REWARDED | 计入发起日 |
| EXTENSION | `usedByDay[quotaDay]['EXTENSION']` | REWARDED | 计入发起日 |
| RESET | `usedByDay[quotaDay]['RESET']` | REWARDED | 计入发起日 |
| BAIT | `usedByDay[quotaDay][supply.quotaGroup]` | REWARDED | 计入发起日；共享组 limit 1 |
| GOLD | 无日配额（报告一次性键） | REWARDED 标记 `adClaimed` | 不涉及 |

- `quotaDay` 单调不回退（`save-validation.ts:510`）。
- 日裁剪保留：当前日、前一日、活动请求发起日（`world.ts:75-85`）。
- 失败/取消/超时：不增加任何 `usedByDay`。

## 6. 关键不变量（单状态）

1. `ads.nextSeq > ads.lastTerminalSeq`。
2. `request.seq + 1 == ads.nextSeq`（最近一条请求）。
3. 终态：`request.seq == lastTerminalSeq`；非终态：`request.seq == lastTerminalSeq + 1`。
4. `request.id == `${saveEpoch}:ad:${request.seq}``。
5. `createdAt <= expiresAt`；`createdAt <= cursorMs`（允许 `COMPLETED/终态` 的 `expiresAt < cursorMs`）。
6. `completedAt ∈ [createdAt, expiresAt]`；`COMPLETED/REWARDED` 必须有 `completedAt`（D-06 已批准）。
7. 非终态 GOLD ⇒ 报告存在；非终态 ⇒ `request.configVersion` 可解析。
8. `REWARDED` 与权益/配额/流水严格对应（见 `AD_PERSISTENCE_INVARIANTS.md`）。
9. `usedByDay` 只含合法业务日键（允许仅保留当前日/前一日/活动发起日）；数值为非负安全整数。

## 7. 相邻事务不变量（摘要）

- 请求锁定字段在 `CREATED→SHOWING→COMPLETED→REWARDED` 全程不可变。
- 终态单调：`lastTerminalSeq` 只增；已终态请求不得回到非终态。
- `REWARDED` 事务中：权益增量、配额增量、AD 流水、报告标记必须在**同一候选事务**内原子提交，不得分拆到不同物理提交；直接奖励可伴随合法级联，AD 流水可被 R5 合法裁剪（见 R1 不变量 §2）。
- 活动 GOLD 报告不得在 `CREATED/SHOWING/COMPLETED` 期间被裁剪。
- 预留边界在活动期间始终成立：`stock + reservation <= stockLimit`。
- 失败/取消只释放预留与写终态，不得改变金币/库存/属性/配额。
