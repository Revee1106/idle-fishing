# BE-010-PRE-R2 · 最终回调时间与超时仲裁规范

- 取代：
  - `BE-010-PRE-R1/CALLBACK_TIME_AND_ARBITRATION_SPEC.md` §1.2～§1.4（`startedWallMs + requestTimeoutMs` 墙钟窗口）、§2（D-19 夹取表示）、§3.1（D-17 仅"采纳"表述）。
  - `BE-010-PRE/AD_TRANSACTION_SPEC.md` §D03.2～§D03.3 的时间判定。
  - `BE-010-PRE/AD_RECOVERY_MATRIX.md` C-05～C-09 的时间口径。
- 对应：PRE-R2-01（D-02/D-03/D-19）、PRE-R2-02（D-17/D-15）。
- 状态：D-17/D-18/D-19 **未批准**；本文件为待审核设计。因现有 `AdProvider` 无法提供平台接收时刻，**PRE-R2-01 判定 CONTRACT_BLOCKED**，见 §7。

---

## 1. 正式时间域（不可改）

- `createdAt`、`expiresAt` 属于**正式逻辑业务时间**：`expiresAt = createdAt + requestTimeoutMs`。
- 不批准用 `startedWallMs + requestTimeoutMs` 重新开启广告有效期；SDK 延迟启动只消耗窗口，不重置窗口。
- `cursorMs` 的推进只来自 BE-009 冻结时钟规则：前台单调锚点、后台 `onShow` 墙钟锁定 + 离线补算、WORLD_ONLY。

## 2. 可信时间证据来源

| 证据 | 来源 | 可信条件 |
|---|---|---|
| 平台接收单调时刻 `receiptMono` | 平台适配器在回调交付瞬间采样，随结果返回 | 必填（最小契约调整，§7）；与 `ClockProvider.monotonicNowMs` 同一时钟域 |
| 平台接收墙钟时刻 `receiptWall` | 同上 | 可选；必须满足 BE-009 highWater/容差规则 |
| 前台锚点 `{anchorLogical, anchorMono}` | 应用 `resetAnchors`（`application.ts:211-215`） | 同一锚点世代内单调→逻辑精确映射 |
| 离线会话 `{startedAt, deadline, allowance}` + `clock.lastWallMs` | 冻结 `OfflineSession` / `GameState.clock` | 后台区间内墙钟→逻辑映射 |
| 应用观察时刻 / `.then` 执行时刻 | 应用自身 | **不得作为接收时刻** |

> 关键：必须区分 **Promise 结算**（平台调用 resolve）与 **`.then` 执行**（应用微任务）。本设计只接受平台交付时采样的 `receiptMono/receiptWall`；`.then` 时间仅用于排队，不参与合法性。

## 3. 精确映射算法（无夹取）

### 3.1 前台

应用维护锚点世代：

```
Anchor { generation, anchorLogical, anchorMono, startedAtWall, endedAtWall? }
```

回调处理时：

1. 在锚点历史中找到满足 `anchorMono <= receiptMono` 且该锚点在其有效区间内的**唯一**世代。
2. `receiptLogical = anchorLogical + (receiptMono - anchorMono)`。
3. 要求：`Number.isSafeInteger(receiptLogical)`、`receiptLogical >= anchorLogical`。
4. 若找不到唯一世代、或 `receiptMono < anchorMono`、或数值非法 → **`AD_TIME_UNVERIFIED`**（不映射、不夹取）。

### 3.2 后台/前后台交界

仅当回调到达时存在有效离线会话（`offline`）时：

1. `startWall = state.clock.lastWallMs`（会话创建时持久化）。
2. `logicalOffset = receiptWall - startWall`。
3. 要求：`receiptWall` 为安全整数、`>= startWall`、`logicalOffset <= offline.allowanceMs`（超出则无法证明在个人有效区间内）。
4. `receiptLogical = offline.startedAt + logicalOffset`。
5. 若应用同时持有 `receiptMono` 与前台/后台单调区间：要求
   `| (receiptWall - startWall) - (receiptMono - startMono) | <= clockToleranceMs`；
   否则视为墙钟大幅跳变 → **`AD_TIME_UNVERIFIED`**。
6. 若没有离线会话，或墙钟低于 highWater，或映射不唯一 → **`AD_TIME_UNVERIFIED`/`CLOCK_ERROR`**。

### 3.3 锚点重建

- 锚点重建本身不失败；只要 `receiptMono` 能落入**某个已记录锚点世代**，就使用该世代精确映射。
- 若锚点历史缺失（例如回调发生在两世代间隙且无离线会话）→ `AD_TIME_UNVERIFIED`。
- **不得**因后续锚点重建丢弃此前已建立的可信证据。

### 3.4 completedAt

```
completedAt = receiptLogical            // 精确值
require createdAt <= completedAt <= expiresAt
```

- **禁止** `min/max/clamp` 把不可证明的接收时间转换为合法 `completedAt`。
- **禁止** 使用 `cursorAtProcessing` 代替实际完成时间。
- 合法性只来自 §3.1/§3.2 的精确映射；映射失败即失败，不降级为近似值。

## 4. 时间轴对照（八类）

| # | 场景 | 证据 | 结果 |
|---|---|---|---|
| T1 | 创建后 SDK 延迟启动 | `createdAt` 逻辑；启动延迟不重置窗口 | 窗口仍 `[createdAt, expiresAt]`；延迟只减少剩余时间 |
| T2 | 正式 `expiresAt` 边界及下一毫秒 | `completedAt == expiresAt` 有效；`expiresAt+1` 超时 | 包含边界；超时从 `expiresAt+1` |
| T3 | 单调与墙钟经过时长不一致 | 两者差异 > `clockToleranceMs` | 不可信 → `AD_TIME_UNVERIFIED`（不取其一） |
| T4 | 前台收到成功结果后延迟处理 | `receiptMono` 精确映射 | `completedAt=receiptLogical`；处理延迟不影响有效性 |
| T5 | 后台有效成功结果 | 离线会话 + `receiptWall`/`receiptMono` 一致性 | 精确映射后正常发奖（D-03） |
| T6 | 锚点重建后的可信旧证据 | 旧锚点世代仍记录 | 用旧世代精确映射；`completedAt` 正确 |
| T7 | 墙钟异常但尚未执行下一个 tick | 采样 `receiptWall < highWater` | `CLOCK_ERROR`/`AD_TIME_UNVERIFIED`；不等待 tick、不伪造 |
| T8 | 离线补算经过广告截止 | 精确 `completedAt` 判定 | `completedAt<=expiresAt` 发奖；否则 `AD_EXPIRED`；不追溯收益 |

## 5. 到期与失败边界

- 有效：`createdAt <= completedAt <= expiresAt`。
- 超时：逻辑时间到 `expiresAt + 1` 仍无有效接收证据 → `FAILED/AD_EXPIRED`。
- 无法证明：`AD_TIME_UNVERIFIED`；不得用墙钟数值合法或 SDK 启动窗口替代。
- 已确认终态不回退。

## 6. 超时终态归属与应用仲裁（PRE-R2-02）

### 6.1 核心职责迁移

- `game-core.world.expireRights` 不再终止广告请求；仅保留 SPEED 到期与业务日/配额推进。
- `world.nextRightsAt` 不再把 `request.expiresAt + 1` 作为核心广告超时边界；由应用 `AdArbiter` 负责。
- 该迁移是 BE-010 实现阶段的**内部代码调整**，不改变公共契约/存档格式；但必须列明旧断言迁移（§6.5）。

### 6.2 全部真实调用路径

| 路径 | 源码 | 广告超时职责 |
|---|---|---|
| 在线时间推进 | `application.runAdvance`（`application.ts:632`） | `AdArbiter` 在推进前/后仲裁 |
| 普通命令前置推进 | `dispatchTask`（`application.ts:735-737`） | 同上 |
| 离线补算 OFFLINE | `advanceOffline('OFFLINE')`（`:1087`） | `AdArbiter` 在补算前处理已到证据，补算后仲裁 |
| WORLD_ONLY 推进 | `advanceOffline('WORLD_ONLY')`（`:1037`） | 同上 |
| 恢复/前台 | `restoreForeground`（`:978`） | 见 `RECOVERY_AND_VERSION_ORDER.md` |
| tick | `tickTask`（`:815`） | 同上 |
| 核心引擎直接调用（模拟器/测试） | `EngineApi.advanceUntil` | **不再负责广告终态**；活动广告只经 ApplicationApi；直接调用不得构造活动广告 |
| 看门狗 | 应用内部任务 | 平台 Promise 无响应兜底 |

> 不允许留下无人负责的超时终止路径：凡经 `ApplicationApi` 推进时间的路径，均由 `AdArbiter` 统一仲裁。

### 6.3 正常超时 vs 看门狗

| 机制 | 触发 | 行为 | 边界 |
|---|---|---|---|
| 正常超时 | 逻辑 `cursor > expiresAt` 且无有效接收证据 | 提交 `FAILED/AD_EXPIRED` | 不扣配额、释放预留、不重播 |
| 看门狗 | `receiptMono` 超过 `startedMono + requestTimeoutMs + watchdogGraceMs` 仍无结果 | 提交 `FAILED/AD_ABANDONED`（或时钟异常诊断） | **不延长领奖期限**；不授予奖励；有限上限 |

- 正常超时优先于看门狗；看门狗只处理平台 Promise 未决。
- 看门狗依据：优先 `monotonicNowMs`；无单调/非法 → 使用经过 highWater 校验的墙钟；仍非法 → 直接 `FAILED` + `AD_WATCHDOG_CLOCK_ERROR`，不无限阻塞玩家。
- `watchdogGraceMs` 为**新增内部常量**；若改为正式配置参数，必须单独列明并获批准（§8）。
- 平台未决 Promise **不得无限阻断玩家操作**：看门狗有限期内请求保持活动窗口（D-05 阻断玩家新写），到期后终止并恢复准入。

### 6.4 FIFO 与终态

- `AdArbiter` 在既有推进任务内执行；回调/看门狗作为内部任务**追加队尾**；不重排玩家命令、生命周期、恢复、删除。
- 已确认 `FAILED/CANCELLED/REWARDED` 不回退；看门狗后到达的平台结果只记录诊断，不翻案。
- 有效回调优先于超时：在提交超时前先处理已到且可精确映射的接收证据。

### 6.5 旧行为迁移（必须列明）

| 旧行为 | 位置 | 新职责 | 影响 |
|---|---|---|---|
| 核心 `expireRights` 置 `FAILED/AD_EXPIRED` | `world.ts:63-73` | 应用 `AdArbiter` | BE-006 边界测试需迁移 |
| 核心 `nextRightsAt` 加 `expiresAt+1` | `world.ts:43-48` | 应用仲裁边界 | 同上 |
| BE-006 `boundary.test.ts:132-145` 断言核心 `AD_EXPIRED` | 测试 | 核心不再失败；应用仲裁 | **历史断言迁移需批准**；本轮不改 |

> 该迁移与 D-07 类似，需负责人单独批准后方可在 BE-010 实现阶段执行。

## 7. CONTRACT_BLOCKED 判定与最小调整

现有 `AdProvider.show(): Promise<'COMPLETED'|'CANCELLED'|'FAILED'>`（`contracts.ts:242`）**只返回结果字符串**：

- 无法区分 Promise 结算与 `.then` 执行；
- 无法提供平台实际接收时刻；
- 应用只能自行采样，违反 PRE-R2-01 的正式语义。

因此 **PRE-R2-01 判 CONTRACT_BLOCKED**。最小契约调整：

```ts
export interface AdPlaybackResult {
  result: 'COMPLETED' | 'CANCELLED' | 'FAILED';
  /** 平台在回调交付瞬间采样；与 ClockProvider.monotonicNowMs 同一时钟域 */
  receivedAtMonotonicMs?: Ms;
  /** 平台在回调交付瞬间采样；需通过 BE-009 highWater/容差 */
  receivedAtWallMs?: Ms;
  errorCode?: Id;
}
export interface AdProvider {
  isAvailable(target: AdTarget): boolean;
  show(requestId: Id, target: AdTarget): Promise<AdPlaybackResult>;
}
```

- 至少提供其一；推荐两者都提供以便交叉校验。
- 若平台无法提供单调时刻，后台路径仅能用墙钟 + 离线精确映射；前台路径无单调则 `AD_TIME_UNVERIFIED`。
- 该调整不改变 `schemaVersion`/`engineVersion`，但属公共契约变更，需设计方批准。
- **公共契约不变是优先方案，但不是必须坚持**；在上述证据缺失时不得声明规则已可实现。

## 8. 新增接口/配置/迁移清单

| 项 | 必要性 | 状态 |
|---|---|---|
| `AdPlaybackResult` + `AdProvider.show` 接收时刻 | 兑现 PRE-R2-01 | **待批准（CONTRACT_BLOCKED）** |
| `watchdogGraceMs` 内部常量或配置 | 有限看门狗 | 建议内部常量；若配置化需单独批准 |
| `AdArbiter` 内部模块 | 兑现 PRE-R2-02 | 设计已给出，未实现 |
| BE-006 边界断言迁移 | 核心退出广告超时 | **待批准，本轮不改** |
| 新增失败诊断 Id | `AD_TIME_UNVERIFIED`/`AD_ABANDONED`/`AD_WATCHDOG_CLOCK_ERROR` | 内部 `Id`，不扩展公共 `ErrorCode` |
