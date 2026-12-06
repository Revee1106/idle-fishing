# BE-010-PRE-R1 · 状态转换、奖励与级联不变量

- 取代：`BE-010-PRE/AD_STATE_TRANSITION_MATRIX.md` §1 的 `COMPLETED→FAILED`、§2 的 COMPLETED 预留描述；`AD_PERSISTENCE_INVARIANTS.md` T-AD-05 的"整笔金币增量 = 广告奖励"与 S-AD-17 的过严 EXTENSION 上限；`AD_REWARD_AND_RESERVATION_SPEC.md` §3 的"COMPLETED 过期释放预留"。
- 依据：19 §8.2/§8.3/§9、18 §10、BE-009 R5 精确保留（`save-validation.ts`、`save-retention.ts`）、冻结 `start.ts:30-48`。
- **R2 取代（BE-010-PRE-R2）**：本文 §1.5（SHOWING 过期释放预留）、§2.3（较弱组合校验）、§4.3（EXTENSION 重复扣除 E0 的错误公式）已被 `../BE-010-PRE-R2/REWARD_RESERVATION_AND_VERIFICATION_SPEC.md` 取代；D-18 不再是已批准机制。

---

## 1. 状态转换修订

### 1.1 请求状态机（唯一有效版本）

```mermaid
stateDiagram-v2
    [*] --> CREATED: BEGIN_AD 已提交(CREATED 持久化)
    CREATED --> SHOWING: show() 发起后
    CREATED --> COMPLETED: 极快回调先于 SHOWING 保存
    CREATED --> FAILED: 启动失败/跨进程/看门狗
    CREATED --> CANCELLED: 平台明确取消
    SHOWING --> COMPLETED: 时间有效的完整观看
    SHOWING --> CANCELLED: 提前关闭
    SHOWING --> FAILED: 平台错误/跨进程/看门狗
    COMPLETED --> REWARDED: 发奖事务提交成功（唯一正常业务终态）
    FAILED --> [*]
    CANCELLED --> [*]
    REWARDED --> [*]
```

**删除** `COMPLETED → FAILED`：已确认 `COMPLETED` 不得因发奖配置缺失、IO 失败或内部错误降级为 `FAILED`；这些情况保持 `COMPLETED` 并进入冻结/恢复（见 §1.4）。

### 1.2 CREATED / SHOWING 的时序规则

1. `CREATED` 必须**真实持久化确认**后才允许启动平台播放。
2. `SHOWING` 在 `show()` 发起后作为独立内部任务持久化；它是观测状态，**不是重播授权**。
3. **极快回调先于 SHOWING 保存**：若 `ad-result` 任务先于 `ad-showing` 任务执行，允许 `CREATED → COMPLETED`（或终态）直接转换；`ad-showing` 任务发现请求已非 `CREATED` 时变为 no-op，不得把 `COMPLETED` 回退为 `SHOWING`。
4. 启动 SDK 前必须核对：实例未销毁、`epoch/generation` 未变、`requestId` 仍为当前请求、运行态允许、请求仍为 `CREATED`。任一不满足则不启动，并按可归因失败收尾。
5. 每个 `requestId` **最多一次**平台播放；命令重放（同 seq+hash）返回存储回执，不再次启动 SDK。
6. 进程重启后 `CREATED/SHOWING` → `FAILED`，不重播。

### 1.3 COMPLETED 语义

- `COMPLETED` 必须**真实独立物理提交**（D-09），不得与权益变化同批。
- `COMPLETED` 之后，**唯一正常业务终态是 `REWARDED`**。
- `COMPLETED` **不再受原播放期限限制**：即使 `cursorMs > expiresAt`，只要 `completedAt ∈ [createdAt, expiresAt]` 且完成证据有效，仍可发奖。
- 权益**只从实际发奖逻辑时刻生效**，不追溯增加已结算的挂机收益（D-03）。
- `COMPLETED` 的 BAIT 预留**持续保留直至正式发奖**（见 §1.5）。
- 活动 GOLD 报告在 `CREATED/SHOWING/COMPLETED` 期间不得裁剪。

### 1.4 发奖失败/不确定

| 情况 | 处理 |
|---|---|
| 配置/不变量导致无法发奖 | **保持 `COMPLETED`**，冻结并诊断（`VERSION_UNSUPPORTED`/`INVARIANT_VIOLATION`），不降级为 `FAILED`、不静默零奖励 |
| 发奖提交 `UNCERTAIN` | 按 BE-009 三槽扫描确认；已 `REWARDED` 则采纳；未落盘则从 `COMPLETED` 重做一次 |
| 发奖提交 `FAILED` | 保持 `COMPLETED`，冻结/恢复；不得重播 SDK |
| 恢复发现 `COMPLETED` | 开放玩家命令前执行一次发奖 |

### 1.5 BAIT 预留的冻结行为（必须按源码）

冻结 `packages/game-core/src/engine/start.ts:30-48` 的实际行为：

```ts
const pending = status === 'CREATED' || status === 'SHOWING';
if (!pending && status !== 'COMPLETED') return 0n;      // 终态释放
if (pending && expiresAt < cursorMs) return 0n;          // 仅 pending 过期释放
... // COMPLETED 不受 expiresAt 限制，持续预留
```

因此：

- `CREATED/SHOWING` 且 `cursorMs > expiresAt` → 预留释放；
- **`COMPLETED` 无论是否超过 `expiresAt` → 预留持续**，直到变为 `REWARDED/FAILED/CANCELLED`；
- 原 `AD_REWARD_AND_RESERVATION_SPEC.md` §3"COMPLETED 或已过期 → 0"的描述**错误，已废止**。

> 对"SHOWING 跨过期但平台 promise 未决"的残留边界见 D-18（`CALLBACK_TIME_AND_ARBITRATION_SPEC.md` §6 / `DECISION_DISPOSITION.md`）。

---

## 2. 广告奖励事务的确定性分解

### 2.1 三类变化必须区分

| 类别 | 例子 | 是否属于广告直接奖励 |
|---|---|---|
| 广告直接奖励 | GOLD 锁值、BAIT 锁量、SPEED/EXTENSION 时长、RESET 返还 | 是 |
| 广告触发的合法级联 | 成就完成 → 金币/XP/鱼饵奖励 | 否（合法级联） |
| 普通时间推进产生的业务变化 | 钓鱼结算、自动出售、补货、离线报告 | 否（应在独立提交） |
| 合法流水/报告/配额裁剪 | R5 精确保留、过期报告清理、日配额裁剪 | 否（保留规则） |

### 2.2 发奖事务定义（输入 → 变换 → 输出）

**输入前态**：已确认 `COMPLETED` 的状态（含请求锁字段）、`config(request.configVersion)`、当前 `versions`。

**确定性变换** `T_ad(state)`：

1. 直接权益（按类型，见 §3）。
2. 配额：`usedByDay[request.quotaDay][quotaGroup] += 1`（GOLD 除外）。
3. 终态：`status=REWARDED`、`lastTerminalSeq=seq`。
4. GOLD：写 `GoldEntry{reason:'AD', delta=request.reward}`、`report.adClaimed=true`、`stats.goldIn`。
5. 级联：调用正式引擎的成就/奖励级联（FIFO，18 §10），只追加合法事件。
6. 保留：按 R5 公式裁剪 ledger/settlements/reports（`trimSaveHistory`）。
7. `stateRevision += 1`。

**输出候选**：上述变换后的完整状态。

### 2.3 可验证性（最小内部事务验证）

由于 R5 精确保留可能合法裁剪新产生的 AD 流水，**不能要求所有正式候选都保留该条 AD 流水**，也不能用"整笔金币增量 = 广告奖励"来验证。

建议最小内部方案：**`AdRewardRecomputeVerifier`**（应用内部，仅用于 `COMPLETED→REWARDED` 候选）：

- 以 `before(COMPLETED)` + `request` 锁字段 + 对应 `config` 确定性地重算 `T_ad`；
- 用 `canonicalStringify` 逐字段比较重算结果与候选；
- 与 BE-009 `authorizedCompatCheckpoint` 同类思路（确定性重算 + 精确比较），**不新增持久化字段**；
- 不要求永久全量账本，不扩大为本地防作弊。

若重算成本或依赖不可接受，退化为以下组合校验（较弱但可接受）：

1. `after.gold - before.gold == Δstats.goldIn - Δstats.goldOut`（BE-009 已有）；
2. 若 AD 流水仍在保留窗口内 → 必须恰好一条，`delta=request.reward`；
3. 若 AD 流水被裁剪 → 满足 R5 精确保留：`retained=min(B,max(0,C-N))`、新可见流水为连续后缀、`balanceAfter` 连续、末笔等于当前余额；
4. 其余直接权益/配额/终态按 §3 精确对应；级联只允许由正式引擎产生。

> 推荐实现 `AdRewardRecomputeVerifier`；退化方案仅作为成本妥协。两者都不改变公共契约。

### 2.4 GOLD 的精确规则

- 直接广告奖励 = `request.reward`（锁值）。
- 合法生成**一条** AD 流水（`reason='AD'`）。
- 金币统计与完整奖励事务一致（`goldIn` 增量含直接奖励与合法级联）。
- 成就级联使用正式引擎规则。
- 最终留存流水符合 BE-009 精确保留数量与连续后缀。
- AD 流水可能因同事务后续级联而被合法裁剪；验证按 §2.3。
- 不得把"整笔金币增量"误判为广告重复发奖。

### 2.5 BAIT / RESET / SPEED / EXTENSION 的同类约束

- BAIT：直接奖励 `+request.reward`（兑现预留）；合法鱼饵/XP 级联可同事务发生；库存上限与预留边界逐项校验。
- RESET：`allocated→0`、`unspent+=sum(allocated)`；合法升级/成就级联可追加 `unspent`/金币，但 `paidResets/freeResetsUsed` 不变。
- SPEED/EXTENSION：时长与倍率/额度增量精确；合法级联不影响这两个字段。
- 任何普通时间推进不得混入同一 `REWARDED` 物理提交（D-09：先处理推进，再独立提交发奖）。

### 2.6 必需新增测试（规格）

| 测试 | 场景 |
|---|---|
| RC-01 | 广告金币触发成就金币奖励（同事务级联） |
| RC-02 | 广告奖励触发合法鱼饵或经验奖励 |
| RC-03 | 流水容量 1/2/3 下 REWARDED |
| RC-04 | AD 流水被同事务合法裁剪 |
| RC-05 | 失败/取消与正常钓鱼结算处于同一推进批次（互不干扰） |
| RC-06 | 非广告原因产生的金币、库存、等级变化不被误判为广告重复发奖 |

---

## 3. 五类权益的精确增量（修订版摘要）

| 权益 | 直接增量 | 配额 | 备注 |
|---|---|---|---|
| SPEED | `speedUntil = max(cursor, speedUntil) + duration`；有有效加速保留倍率，否则锁定本请求版本倍率 | +1 | 到期倍数 1；不叠乘 |
| EXTENSION | `nextOfflineExtensionMs = min(maxOfflineMs - permanentNow, old + duration)` | +1 | **不新增升级后即时裁剪**（§4） |
| GOLD | `gold += request.reward`；一条 AD 流水；`adClaimed=true` | 无 | 锁值领取；报告过期不影响合法完成 |
| BAIT | `stock += request.reward`（兑现预留） | +1（共享组） | 容量边界；级联按 §2.5 |
| RESET | `unspent += sum(allocated)`；`allocated=0` | +1 | `paidResets/freeResetsUsed` 不变 |

---

## 4. EXTENSION 不变量（必修四）

### 4.1 保留的正式规则

- 发奖时按**当前永久额度及剩余空间**封顶：`min(maxOfflineMs - permanentNow, old + duration)`。
- 实际离线会话创建时：`allowance = min(permanentNow + nextOfflineExtensionMs, maxOfflineMs)`（`application.ts:907`），并一次性把 `nextOfflineExtensionMs` 消耗为 0（`:918`）。
- 不得把"升级后永久额度提高、已存临时额度未变"识别为损坏。

### 4.2 修订 S-AD-17

- **废止**：`nextOfflineExtensionMs <= maxOfflineMs - permanentNow`（会在升级后误判）。
- **保留**：`0 <= nextOfflineExtensionMs <= maxOfflineMs`（冻结 S-AD-14）。
- 永久额度提高后，`permanentNow + nextOfflineExtensionMs` 可暂时大于 `maxOfflineMs`；合法，下一次开会话按 §4.1 封顶。

### 4.3 生命周期对照

| 时点 | 永久额度 | 已存临时 | 允许 | 结果 |
|---|---|---|---|---|
| 请求前 | P0 | E0 | E0 <= 24h | 创建锁定 `min(extensionMs, 24h-P0-E0)` |
| 播放期间升级 | P1 > P0 | E0 | 不裁剪 E0 | 发奖按 `min(24h-P1-E0, E0+dur)` 封顶 |
| 发奖后升级 | P2 | E1 | 不裁剪 E1 | 合法；不报错 |
| 下次离线 | P2 | E1 | 总量封顶 24h | `min(P2+E1,24h)`，E1 一次性消耗为 0 |
| 配置迁移 | 新永久 | E1 | 不重算历史临时额度 | 按 19 §9；活动请求收尾后才切换 |

> 若未来要引入"持续额度归一化/升级即裁剪"，必须另行产品裁决（D-18 之外的独立事项）；本轮不采用。

---

## 5. 配额/报告/流水裁剪一致性

- `usedByDay` 只保留：当前业务日、前一业务日、活动请求发起日（`world.ts:75-85`）；**不要求完整历史连续**。
- `quotaDay` 单调不回退（`save-validation.ts:510`）。
- 活动 GOLD 报告不裁剪（`save-retention.ts:51-57`）；`adClaimed=true` 后进入正常窗口。
- 流水按 R5 精确保留公式裁剪；AD 流水可能被裁剪，验证按 §2.3；不得要求永久全量账本。
