# BE-010-PRE-R1 · 契约可行性报告

- 范围：`AdProvider`、`ClockProvider`、内部任务模型是否足以兑现 D-01/D-02/D-03/D-15。
- 结论：**无需修改公共契约**。D-17 曾作为 D-15 的内部实现机制采纳；若实现阶段发现核心不得退出广告自动超时，再按 §2.4 提交最小契约调整并标记 `CONTRACT_BLOCKED`。
- **R2 取代（BE-010-PRE-R2）**：R2 复核认定现有 `AdProvider.show` 无法提供平台接收时刻，**PRE-R2-01 判 CONTRACT_BLOCKED**。权威：`../BE-010-PRE-R2/FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` §7、`FINAL_DESIGN_DISPOSITION.md` §3。D-17 的 `DESIGN_ADOPTED` 已撤销。

---

## 1. 现有接口

| 接口 | 位置 | 能力 | 局限 |
|---|---|---|---|
| `AdProvider.show(requestId,target)` | `packages/contracts/src/index.ts:242` | 播放并返回 `COMPLETED/CANCELLED/FAILED` promise | 不携带接收时间/错误码；应用自行采样；无同步查询 |
| `AdProvider.isAvailable(target)` | 同上 | 同步只读能力投影 | 满足 |
| `ClockProvider.wallNowMs/monotonicNowMs` | `contracts.ts` | 墙钟 + 单调钟 | 满足（需按 BE-009 规则使用） |
| `ApplicationApi` | `contracts.ts:277-289` | 生命周期/命令/恢复/删除 | 无广告专用方法；回调走内部任务 |
| 内部 `AdCoordinator.beginAd` | `ports.ts:22-25` | 平台分配 id | 与正式语义冲突（D-01 退役） |

## 2. 逐项可行性

### 2.1 请求身份与播放（D-01）

- 应用分配 `id=epoch:ad:nextSeq` 并持久化 `CREATED`，不依赖平台分配 id。
- `show(requestId, target)` 可携带应用 id；平台只需按 id 播放。
- **足够**。退役 `beginAd` 是内部端口演进，不修改公共契约。

### 2.2 可信接收时间（D-02）

- `show()` 的 promise 在平台回调时结算；应用在 `.then` 同步采样 `wallNowMs/monotonicNowMs`。
- 该采样点即"回调到达时刻"，早于队列处理；满足"记录实际接收时刻而非处理时刻"。
- **足够**，前提是应用不依赖队列处理时刻判定有效性。

### 2.3 有效结果优先于超时（D-15）

难点：冻结核心 `world.expireRights` 会在 `expiresAt < cursor` 时自动把 pending 请求置 `FAILED`。若时间推进任务先提交，有效但稍晚处理的回调会被误判超时。

**方案（推荐）**：

- 广告超时终态由应用 `AdArbiter` 负责（**D-17**）；核心不再自动失败广告，但仍处理 SPEED 到期与业务日。
- 应用在推进越过 `expiresAt` 前检查内存 `receipt`；`promiseState=PENDING` 时不写超时终态。
- 看门狗兜底平台无响应。
- FIFO 不变（仲裁在既有推进任务内 + 追加内部任务）。

**结论**：`AdProvider + ClockProvider + 内部任务模型（AdPlaybackSession/AdArbiter/看门狗）` **足够**，无需公共契约调整。

### 2.4 若 D-17 被否

若核心必须保留自动广告超时，则：

- 时间推进任务可能先行提交 `FAILED`；
- 现有 `show()` 无同步查询，无法在超时边界确认"是否已收到有效结果"；
- 应用只能接受"窄窗口丢失"，违反"不得降低正常领取成功率"。

此时应判定 **`CONTRACT_BLOCKED`**，最小调整建议：

```ts
// 需设计方批准；本轮不实施
export interface AdPlaybackResult {
  result: 'COMPLETED' | 'CANCELLED' | 'FAILED';
  /** 平台回调到达时的墙钟样本 */
  receivedAtWallMs: Ms;
  errorCode?: Id;
}
export interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget): Promise<AdPlaybackResult>;
  /** 同步只读：超时边界查询是否已收到结果 */
  peekResult?(requestId: Id): AdPlaybackResult | undefined;
}
```

- `peekResult` 让超时边界同步确认结果，避免队列竞态。
- 该调整属**公共契约变更**，需同步 FE/平台适配/测试；`schemaVersion` 不必提升。

## 3. 与 D-02 的关系

- D-02 要求"原则采用 A，应用记录可信接收时间；若现有接口不足以兑现正式回调规则，提出最小契约调整方案"。
- 本报告结论：在 D-17 下**足够**；D-02 的最小调整方案（`peekResult`/`AdPlaybackResult`）仅在 D-17 被否时启用，登记为备选，不实施。

## 4. 对公共契约/版本的影响

| 项 | 结论 |
|---|---|
| `packages/contracts` 修改 | 推荐路径**不需要** |
| `schemaVersion` | 保持 `1` |
| `engineVersion` | 保持 `engine.v0.3` |
| 新持久化字段 | 不需要 |
| 内部端口 | `AdCoordinator.beginAd` → `AdProvider.show`（D-01） |
| 内部核心行为 | 广告超时归属迁移到应用（D-17，已采纳） |
| 前端 | 通过 `subscribe` + `read.adStatus/reports` 消费，无新方法 |

## 5. 结论

- **不需要 CONTRACT_BLOCKED**：D-15 已批准，D-17 作为其内部实现机制采纳；`AdProvider + ClockProvider + AdArbiter` 足以兑现已批准规则。
- 公共契约不变是**优先方案**（D-02 附加约束），不是绝对限制；若实现阶段确需调整，按 §2.4 提交最小契约方案并单独裁决。
- 若实现阶段发现必须依赖被禁止的核心超时行为，则在那一阶段重新评估并提交 `CONTRACT_BLOCKED`，而不是放宽规则。
- 无论哪条路径，均不得以降低正常广告领取成功率来回避契约问题。
