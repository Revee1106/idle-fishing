# BE-010-PRE-R1 · 回调时间证据与确定性仲裁规范

- 取代：`BE-010-PRE/AD_TRANSACTION_SPEC.md` §D03.2（"后台/离线一律保守失败"）、`AD_RECOVERY_MATRIX.md` C-07、`ACCEPTANCE_MATRIX.md` M5-04 的旧口径。
- **R2 取代（BE-010-PRE-R2）**：本文 §1.2～§3.1（`startedWallMs + requestTimeoutMs` 墙钟窗口）、§2（D-19 夹取表示）、§3.1（D-17 的采纳状态）已被 `../BE-010-PRE-R2/FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` 取代；D-17/D-19 不再是已批准机制。
- 目标：兑现 D-03（后台不是失败条件）与 D-15（有效结果优先于超时），同时**不破坏**已冻结 FIFO 应用队列、BE-009 时钟规则与三槽恢复。

---

## 1. 时间证据模型

### 1.1 三类时间

| 时间 | 来源 | 用途 |
|---|---|---|
| 逻辑业务时间 `cursorMs` | 已接受业务时间（19 §2） | 存档、权益生效、`createdAt/expiresAt/completedAt` |
| 墙钟 `wallNowMs` | `ClockProvider.wallNowMs()` | **广告有效期的可信证据**（平台截止） |
| 单调时钟 `monotonicNowMs` | `ClockProvider.monotonicNowMs()` | 前台锚点重建、逻辑时间换算 |

### 1.2 内存播放会话（不持久化）

`AdPlaybackSession`（应用内存，进程退出即丢失；丢失后按恢复规则处理，不重播）：

```
requestId, target, epoch, generation, instanceToken,
createdAtLogical, expiresAtLogical,
startedWallMs, deadlineWallMs = startedWallMs + requestTimeoutMs,
promiseState: 'PENDING' | 'SETTLED',
receipt?: { result:'COMPLETED'|'CANCELLED'|'FAILED'; wallMs; monoMs; errorCode? }
```

> `deadlineWallMs` 只在同一进程会话内有效；跨进程/重启不重播（`CREATED/SHOWING → FAILED`）。

### 1.3 接收证据的采样点

- 在 `AdProvider.show()` 的 promise `.then`（**回调到达点，队列外**）同步采样：
  - `wallMs = clock.wallNowMs()`
  - `monoMs = clock.monotonicNowMs()`
- 记录 `receipt` 并把内部任务入队；**队列处理时刻不参与有效性判定**。

### 1.4 可信接收证据判定（仅对 `COMPLETED`）

一个 `COMPLETED` 结果**时间有效**，当且仅当：

1. `wallMs` 为非负安全整数；
2. `wallMs >= startedWallMs`（未在会话开始前）；
3. `wallMs <= deadlineWallMs`（**包含 deadline**）；
4. 采样时未处于全局时钟冻结（`wall < highWater` 回拨）；否则按 `CLOCK_ERROR` 处理，不伪造完成。

`CANCELLED/FAILED` 不依赖时间有效性，直接作为终态结果。

> 判定只使用**接收时刻的墙钟证据**，与队列处理时刻、后台/前台状态、锚点是否重建无关。

---

## 2. `completedAt` 的合法表示

### 2.1 合法范围

`completedAt ∈ [createdAtLogical, expiresAtLogical]`（与 `save-validation.ts:159` 一致）。

### 2.2 表示规则（D-19）

| 场景 | 规则 |
|---|---|
| 前台且同一单调锚点 | `receiptLogical = clamp(anchorLogical + (monoMs - anchorMono), createdAt, expiresAt)` |
| 后台/锚点已重建/无法还原 | `completedAt = min(expiresAt, max(createdAt, cursorAtProcessing))`，诊断 `AD_COMPLETION_TIME_INFERRED` |
| 计算结果越界 | 夹到 `[createdAt, expiresAt]` |

**关键区分**：

- **合法性**由 §1.4 的墙钟截止证据决定；
- 夹取/推断仅用于把**已证明合法**的回调映射到持久化逻辑区间；
- **绝不**用夹取把 `wallMs > deadlineWallMs` 的非法回调变成合法；非法回调一律 `FAILED/AD_EXPIRED`。
- 若 `cursorAtProcessing < createdAt` 或逻辑时间异常，按 `AD_TIME_UNVERIFIED` 失败，不伪造。

---

## 3. 确定性仲裁

### 3.1 超时归属（D-17）

- 将广告超时终态从 `game-core.world.expireRights` 移出，由应用 `AdArbiter` 负责；核心仍负责 SPEED 到期（`speedUntil`）与业务日/配额推进。
- 核心**不再**把 `CREATED/SHOWING` 自动置 `FAILED`。
- 该调整不改变三槽协议、存档格式或公开契约；**D-17 作为 D-15 的内部实现机制已采纳**（见 `DECISION_DISPOSITION.md`）。

### 3.2 仲裁任务（保持 FIFO）

```mermaid
sequenceDiagram
    participant P as AdProvider
    participant A as AdArbiter(队列外采样)
    participant Q as FIFO 队列
    P-->>A: show() resolve(result) at wallMs/monoMs
    A->>A: 记录 receipt（wall 证据）
    A->>Q: enqueue('ad-result', {requestId,result,wallMs,monoMs})
    Note over Q: FIFO 顺序不变；不插队玩家命令/生命周期/删除/恢复
    Q->>Q: 处理 ad-result：有效性判定 → COMPLETED/终态
    Q->>Q: 若 valid：先 commit COMPLETED，再 commit REWARDED
```

- `ad-result` 是**内部任务**，追加到队尾；不重排既有任务。
- 时间推进任务在构造"将越过 `expiresAt`"的候选前，先检查内存 `receipt`：
  - 若已结算且时间有效 → 先处理完成（同一任务内的确定性步骤），再继续推进；
  - 若已结算且无效 → 先写 `FAILED`；
  - 若 `promiseState='PENDING'` → **不得写超时终态**，继续推进；请求保持 `SHOWING`，由后续 `ad-result`/看门狗收尾。
- 时间推进任务**不需要暂停游戏**；核心不再自动失败广告，因此推进安全。

### 3.3 看门狗（平台无响应兜底）

- `show()` 启动时设置墙钟看门狗：`requestTimeoutMs + platformGraceMs`。
- 看门狗到期时入队 `ad-watchdog`：
  - `promiseState='SETTLED'` 且有有效 `receipt` → 处理成功，不超时；
  - `PENDING` 且无有效 `receipt` → 提交 `FAILED`（`AD_ABANDONED`）；
  - 已终态 → 忽略。
- 看门狗是**平台异常兜底**，不是正常广告路径；正常有效回调在 promise 结算时已记录，不会输给看门狗。

### 3.4 重启

- 进程重启后内存会话丢失：
  - `CREATED/SHOWING` → `FAILED`（不重播，19 §8.2）；
  - `COMPLETED` → 恢复后发奖一次；
  - `REWARDED/FAILED/CANCELLED` → 保持。
- 重启后迟到回调（旧 requestId/epoch）→ 忽略。

---

## 4. 九类场景的确定性裁决

| # | 场景 | 规则 | 结果 |
|---|---|---|---|
| 1 | 回调先到，超时任务后执行 | `receipt` 已结算且有效；超时/看门狗看到 `SETTLED` | 正常发奖；超时任务不生效 |
| 2 | 超时推进任务先入队，有效回调随后到达 | 核心不再自动失败（D-17）；推进任务见 `PENDING` 不写终态；回调任务随后处理 | 正常发奖 |
| 3 | 时间推进等待存档提交时收到回调 | 该提交是普通推进（不含广告终态）；核心不自动失败；回调任务后处理 | 正常发奖；提交不受影响 |
| 4 | 前台收到回调后切入后台 | 接收证据已在回调到达点记录，后台不改变证据 | 正常发奖（补算后） |
| 5 | 后台收到明确完整观看结果 | §1.4 墙钟证据有效；onShow 补算后处理；`completedAt` 按 D-19 | 正常发奖；**不再一律失败** |
| 6 | onShow 与回调同时发生 | FIFO 决定处理顺序；请求在收尾前保持 `SHOWING/COMPLETED`（活动窗口）阻止玩家写命令 | 不出现资产乱序；回调最终发奖 |
| 7 | 离线补算经过广告期限 | 补算按原规则推进世界；有效回调证据不变；D-17 防止核心自动失败；补算后发奖 | 发奖；权益自实际发奖时刻生效，不追溯 |
| 8 | 时钟锚点重建 | 有效性用墙钟截止证据，不用锚点；`completedAt` 按 D-19 表示 | 不因锚点变化失败 |
| 9 | 应用销毁 / 删除 / 新世代 | 会话失效；回调丢弃；旧回调按 requestId/epoch 拒绝；重启按 §3.4 | 不写旧世代；不回退已确认终态 |

### 4.1 非法接收

- `wallMs > deadlineWallMs` → `FAILED/AD_EXPIRED`（不得夹取为合法）。
- `wallMs` 非法或回拨 → `AD_TIME_UNVERIFIED`（或全局 `CLOCK_ERROR`），不发奖。
- 成功后重复/迟到回调 → 忽略（`seq <= lastTerminalSeq` 或非当前 id）。

---

## 5. 与 FIFO / BE-009 的边界

- 保持单一 FIFO：玩家命令、生命周期、删除、恢复、tick 的相对顺序不变；`ad-result`/`ad-watchdog` 只追加。
- 不在回调到达时同步改业务状态；仅在队列任务中改。
- 保存/恢复严格时钟规则（19 §2、23 C02）不变；前台容差不用于广告合法性。
- 不改变三槽协议、D03/D04/C04、对象身份与流水保留。
- 已可靠确认的终态不回退：看门狗提交的 `FAILED` 是终态；其后到达的"平台超期"结果不翻案，只记录诊断。

---

## 6. 契约可行性结论

| 依赖 | 是否足够 | 说明 |
|---|---|---|
| `AdProvider.show()` | ✅ | promise 结算即回调到达；应用在 `.then` 采样墙钟/单调钟 |
| `ClockProvider.wallNowMs/monotonicNowMs` | ✅ | 墙钟证据 + 单调锚点换算 |
| 内部任务模型 | ✅（D-17 已采纳） | 应用 `AdPlaybackSession` + `AdArbiter` + 看门狗；核心退出广告超时 |
| 公共契约 | ✅ 不需修改 | 不新增字段/方法 |

**备选（仅在实现阶段发现核心不得退出广告自动超时时启用）**：现有接口无法确定性兑现"有效结果优先"，需提交 **`CONTRACT_BLOCKED`** 并采用以下最小调整（当前不启用）：

```ts
// 方案（需设计方批准，本轮不实施）
interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget): Promise<AdPlaybackResult>;
  /** 同步只读：在超时边界查询是否已收到有效结果 */
  peekResult?(requestId: Id): AdPlaybackResult | undefined;
}
type AdPlaybackResult = { result:'COMPLETED'|'CANCELLED'|'FAILED'; receivedAtWallMs: Ms; errorCode?: Id };
```

详见 `CONTRACT_FEASIBILITY_REPORT.md`。
