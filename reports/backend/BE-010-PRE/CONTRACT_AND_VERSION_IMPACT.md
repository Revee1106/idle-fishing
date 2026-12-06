# BE-010-PRE · 契约与版本影响评估

- 依据：`packages/contracts/src/index.ts`、`packages/game-application/src/ports.ts`、`docs/interfaces/19`、BE-008 冻结报告。
- 结论先行：**核心持久化契约足够表达完整设计**；需要演进的是**应用内部广告端口**与**BE-008 旧阶段测试**；本轮**不建议**修改公共 `packages/contracts`，**不建议**提升 `schemaVersion` / `engineVersion`。
- **R1 修订（BE-010-PRE-R1）**：D-01（端口演进）、D-02、D-03、D-05、D-07 等已批准；D-17（广告超时归属）作为 D-15 的内部机制已采纳。权威：`../BE-010-PRE-R1/CONTRACT_FEASIBILITY_REPORT.md`、`DECISION_DISPOSITION.md`。
- **R2 取代（BE-010-PRE-R2）**：R2 复核认定现有 `AdProvider.show` 无法提供平台接收时刻，**PRE-R2-01 判 CONTRACT_BLOCKED**；需最小公共契约调整 `AdPlaybackResult`。D-17 采纳状态已撤销。权威：`../BE-010-PRE-R2/FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` §7、`FINAL_DESIGN_DISPOSITION.md` §3。
- 本轮仍不实施任何契约/代码变更。

## 1. 现有类型是否足够

| 类型 | 是否足够 | 说明 |
|---|---|---|
| `AdTarget` | ✅ | 五类权益已覆盖 |
| `AdRequest` | ✅（基本） | `status/completedAt/reward/durationMs/failureCode/configVersion/quotaDay/quotaGroup` 足以表达锁定、完成、终态 |
| `AdState` | ✅（基本） | 单活动请求 + `lastTerminalSeq/nextSeq` + 权益字段 + 配额 |
| `AdProvider` | ✅（播放） | `isAvailable + show(requestId,target)` 已可承载正式播放端口 |
| `CommandReply.adRequestId` | ✅ | 成功回执携带请求身份 |
| `GoldEntry.reason='AD'` | ✅ | GOLD 奖励流水 |
| `OfflineReport` | ✅ | 报告广告金锁值与领取标记 |
| `ReadApi.adOptions/adStatus` | ✅ | 预览与状态投影 |
| `ApplicationApi` | ✅ | 无需新增公开方法；回调经内部队列 |
| 内部 `AdCoordinator` | ❌ | `beginAd(target)->{adRequestId}` 与"应用分配并先持久化 CREATED"冲突 |

## 2. 内部端口演进（H04 关键）

### 现状

```ts
// packages/game-application/src/ports.ts:22-25
export interface AdCoordinator {
  isAvailable?(target: AdTarget): boolean;
  beginAd(target: AdTarget): Promise<Result<{ adRequestId: Id }>>;
}
```

问题：
- `beginAd` 让平台分配 `adRequestId`，与 19 §8.1 的应用侧身份分配冲突。
- 无法表达"先持久化 CREATED、再在队列外启动 SDK"。
- 无法表达"请求重放不得重复启动播放"（平台侧无持久化知识）。

### 已批准方案（D-01 · A）

**方案 A（推荐）**：以公共 `AdProvider`（`contracts.ts:242`）作为正式播放端口：

```ts
// 建议：GameApplicationOptions 增加/替换
readonly adProvider?: AdProvider;   // { isAvailable(target); show(requestId,target) }
// 退役内部 AdCoordinator.beginAd（不再由平台分配 id）
```

- `isAvailable` 保持同步只读能力投影（BE8-ISS-15）。
- `show(requestId,target)` 仅在 CREATED 持久化确认后、队列外调用一次。
- 请求身份由应用分配，平台只按传入 `requestId` 播放。

**方案 B**：保留名称 `AdCoordinator`，把形状改为 `{isAvailable?, show}`（与 `AdProvider` 结构兼容）。

**方案 C（不推荐）**：同时保留 `beginAd` 与新增 `show`，形成两套端口；会产生半成品/双路径。

> 方案 A/B 不修改 `packages/contracts`（`AdProvider` 已存在），属于 `game-application` 内部端口演进；但会改变 `GameApplicationOptions` 的装配类型，需要同步前端装配代码与测试夹具（FE-001 适配 / BE-008 fixtures）。

## 3. `AdProvider.show` 返回值是否足够

现状：`show(): Promise<'COMPLETED'|'CANCELLED'|'FAILED'>`（无时间戳、无错误码）。

- **已批准采用 A（R1）**：应用在 promise `.then`（回调到达点）自行采样 `wallNowMs/monotonicNowMs`，并映射失败为稳定 `failureCode`（`AD_TIME_UNVERIFIED` 等内部 Id）。
- 兑现正式回调规则需要应用层拥有广告超时仲裁（**D-17，已采纳**）；在 D-17 下**不改公共契约**。若实现阶段发现必须依赖被禁止的核心行为，则按 R1 `CONTRACT_FEASIBILITY_REPORT.md` §2.4 提交最小调整并另行裁决。
- 若负责人认为"接收时刻必须由平台提供"（更精确），则需最小扩展，例如：
  ```ts
  show(requestId, target): Promise<{result:'COMPLETED'|'CANCELLED'|'FAILED'; receivedAtWallMs?: Ms; errorCode?: Id}>
  ```
  这属于**公共契约变更**，需设计方批准并同步 FE/适配器/测试。**本轮不实施**。

## 4. 是否需要新持久化字段

| 候选字段 | 结论 |
|---|---|
| `AdRequest.rewardedAt` | 不建议新增；`GoldEntry.at` / `completedAt` 已可审计。若未来需要精确到账时间，可另议 |
| `AdRequest.rewardApplied` | 不需要；`status=REWARDED` 已表达 |
| `AdState.recentRequests[]` | 不建议；会改变存档结构与契约；当前单条 + AD 流水/报告 + `lastTerminalSeq` 足够审计最近语义 |
| `AdRequest.requestedSpeedMultiplier` | 不需要；可由 `configVersion` 解析 |
| `AdRequest.completedReceiptWallMs` | 不建议持久化（非业务时间）；拒绝使用原始系统时间 |

**结论**：正式设计可在现有 `AdRequest/AdState` 上完成，**不需要 schema 迁移**。

## 5. `schemaVersion` / `engineVersion`

- **不建议**提升 `schemaVersion`（仍为 `1`）。
- **不建议**提升 `engineVersion`。
- 不新增迁移链；旧档（无 `ads.request` 或终态请求）保持可读。
- 广告状态全部在既有 `GameState.ads` 内，`save-schema.ts:183-188,230-233` 已覆盖字段形状。

## 6. 对 BE-008 / BE-009 存档影响

| 对象 | 影响 |
|---|---|
| BE-008 存档 | `ads` 形状未变；无迁移 |
| BE-009 存档 | 未变；三槽/校验/恢复不变 |
| 活动请求旧档 | 仅测试合成可能出现；正式 BE-008 不持久化请求 |
| 终态请求字段 | 新增校验（建议）可能拒绝历史合成样本（REWARDED 无 completedAt 等），需测试夹具更新 |
| 预留 | `baitReservation` 已支持 COMPLETED，无需改格式 |

## 7. 对前端 / 平台适配影响

- `ReadApi.adOptions/adStatus` 签名不变；前端将首次观察到 `COMPLETED/REWARDED/CANCELLED/FAILED`。
- 前端应通过 `subscribe(ApplicationUpdate)` + `read.adStatus()/read.reports()` 消费结果，不直接触发奖励（17 §6.2）。
- 平台适配器需实现 `AdProvider`（`isAvailable + show`），并保证：
  - 每个 `requestId` 最多一个播放实例；
  - 回调去重；
  - 只对明确完整观看返回 `COMPLETED`；
  - 未知结果不得当作成功（19 §1）。

## 8. 对 BE-008 测试的影响（D-07 已批准迁移，精确表见 R1）

以下测试编码了旧阶段 `beginAd` 语义，正式化后会失效：

| 文件:行 | 旧断言 | 正式语义 |
|---|---|---|
| `tests/backend/be-008/app-protocol.test.ts:437-446` | "hands target to coordinator and returns its request id"；`adRequestId === 'test.ad.1'` | 应用分配 `epoch:ad:seq` 并持久化 CREATED；平台不分配 id |
| `tests/backend/be-008/r1-remediation.test.ts:394-396` | 成功返回 `'test.ad.1'` | 同上 |
| `tests/backend/be-008/r2-remediation.test.ts:155-183`（R2-01G） | 连续 5 次 BEGIN_AD 均成功、得到 5 个 id | 单活动请求：第二个起 `AD_IN_PROGRESS`，除非前一个已终态 |
| `tests/backend/be-008/fixtures.ts:464-481` | `FakeAdCoordinator.beginAd` | 改为 `FakeAdProvider.show`；能力投影保留 |
| 多处 `ad.targets.length === 0` | "never reached beginAd" | 改为"never called show"（拒绝路径语义不变） |
| `tests/backend/be-008/r2-remediation.test.ts:112-118`（R2-01I） | 手工构造 `SHOWING` 请求 → AD_IN_PROGRESS | 与正式语义一致，可保留 |

**D-07 已批准仅迁移上表所列断言**；精确迁移表见 `../BE-010-PRE-R1/LEGACY_TEST_MIGRATION_PLAN.md`。**本轮不修改任何测试**；在 BE-010 实现阶段执行迁移，且不重写历史结果。

## 9. 最小设计决议清单（摘要）

| 编号 | 决议 | 影响 |
|---|---|---|
| D-01 | 内部端口演进：`AdCoordinator.beginAd` → `AdProvider.show` | 应用装配 + BE-008 夹具/测试 |
| D-02 | `AdProvider.show` 是否携带接收时间/错误码 | 公共契约（建议否） |
| D-07 | BE-008 旧阶段测试迁移方案 | 测试断言（需批准） |

完整清单见 `DESIGN_DECISIONS_REQUIRED.md`。
