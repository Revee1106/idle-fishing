# BE-010-R4 · 独立复审问题清单

- **候选 SHA**：`1f45ee0294db8131a9160644ef4409f6498b8119`（分支 `dev/be-010`）
- **裁决**：`BE-010_R4_INDEPENDENT_REVIEW_REWORK_REQUIRED`

---

## 1. 阻塞缺陷（Blocking）

### `BE10-R4-QA-01`（P1）· `resetWorldAnchor()` 与 `AdTimeEvidence.active` 在异步写盘及自定义端口恢复路径失步，导致世界游标滞后并错杀新广告

- **严重级别**：P1（阻塞冻结）
- **设计依据**：
  - `reports/backend/BE-010/FINAL_DESIGN_SPEC.md` §2.1（统一有效期：`expiresAt = createdAt + requestTimeoutMs`，逻辑业务时间；SDK 延迟启动只消耗窗口）；
  - `reports/backend/BE-010-R4/TASK.md` §4.2（`logical`、`mono`、`wall` 必须对应一致且可验证的时间基座）；
  - `reports/backend/BE-010-R4/TIME_EVIDENCE_DESIGN.md`（完整世界恢复使用已推进到的同刻采样；广告前台锚点保存同一时刻的逻辑、单调和墙钟时间）。
- **实际源码位置**：
  1. [application.ts#L630-L631](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L630-L631)（`createGameRecord`）：第 576 行采样 `initialMono`，经过 `await beginEpoch()` 与 `await save.commit(...)` 后，第 630 行调用无参 `this.resetWorldAnchor()` 将初始 `cursorMs = at` 绑定至写盘后的 `mono_now`，而第 631 行却将 `{ logical: at, mono: initialMono, wall: at }` 投影到 `mono_now`。
  2. [application.ts#L1515-L1516](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L1515-L1516)（`restoreForeground`）：第 1476-1483 行以 `finishedMono` 计算 `worldTarget` 与 `adBasis`，随后经过 `await advanceOffline('WORLD_ONLY')`、`await commitCandidate(final)`、`await concludeAdsOnRecovery()`、`await upgradeSaveConfiguration()`；第 1515 行调用无参 `this.resetWorldAnchor()` 将滞后的 `state.cursorMs` 绑定至 `mono_now`，而第 1516 行将 `adBasis` 从 `finishedMono` 投影到 `mono_now`。
  3. [application.ts#L1374-L1375](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L1374-L1375) 与 [application.ts#L1392-L1393](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L1392-L1393)（自定义存档端口 `showTask`）：未推进 `state.cursorMs` 即调用无参 `this.resetWorldAnchor()`，同时 `this.resumeAdTime(notification)` 从 `suspended` 投影至当前 `mono`/`wall`。
- **最小复现与实测结果**（[probe-r4-independent.test.mjs](probes/probe-r4-independent.test.mjs)、[probe-r4-independent.test.log](evidence/probe-r4-independent.test.log)）：
  - **`IND-A1`**：`recoverSave` 期间在最终报告写盘处推进时钟 `3,000ms`；恢复后立即发起 `BEGIN_AD`，`createdAt` 仍为 `1700000021500` 而真实时间与 `AdTimeEvidence.active` 为 `1700000024500`（永久差值 `3,000ms`）。
  - **`IND-A2`**：普通 `onShow()` 在最终报告写盘期间推进 `65,000ms`（如慢速存储或 OS 挂起）；恢复后发起新广告（`createdAt = 1700000002000, expiresAt = 1700000062000`），仅 `100ms` 后完成于 `1700000067100`，直接判 `FAILED / AD_EXPIRED`。
  - **`IND-A4`**：新开局 `initialize()` 在首次 `save.commit` 写盘期间推进 `65,000ms`；首条新广告 `100ms` 后即判 `FAILED / AD_EXPIRED`。
  - **`IND-A3`**：自定义 `SaveRepository` 在 `HIDE` 遇 `CLOCK_ERROR` 失败后时钟推进 `65,000ms` 再 `onShow()`，随后新广告 `100ms` 后即判 `FAILED / AD_EXPIRED`（`createdAt = 1700000000000`, `nowWall = 1700000065100`）。
  - **额外业务后果**：即使延迟仅为数百毫秒（`Δ < 60s`），新广告的有效窗口也会被暗中扣减 `Δ`，`completedAt` 偏大 `Δ`，且 `advanceConfirmedTo` 会使世界游标在广告完成时瞬间跳跃 `+Δ`。
- **建议整改范围**：
  - 仅限 `packages/game-application/src/application.ts` 内部：
    1. `createGameRecord` 与 `restoreForeground` 在设置 `worldAnchor` 时必须保证 `anchorLogicalMs` 与其对应的 `anchorMonoMs` 同刻对齐（例如使用与 `AdTimeEvidence` 同步的基座样本，或在恢复尾部确保世界锚点与已建立的 `AdTimeEvidence` 前台基座同刻一致）。
    2. `showTask` 在自定义存档端口恢复前台时不得将未追赶的旧 `cursorMs` 绑定到新 `mono` 并同时把 `AdTimeEvidence` 推进到新 `wall`。

---

### `BE10-R4-QA-02`（P1）· 最终报告/收尾写盘期间触发 `HIDE` 后进入无 `offline` 的 `BACKGROUND`，下次 `SHOW` 导致新广告立即 `AD_EXPIRED`

- **严重级别**：P1（阻塞冻结）
- **设计依据**：
  - `reports/backend/BE-010/FINAL_DESIGN_SPEC.md` §2.1 & §3；
  - `reports/backend/BE-010-R4/TASK.md` §4.2 & §7（交错生命周期：`HIDE → SHOW → HIDE` 及最终报告写盘期间再次 `HIDE` 后的业务连续性）。
- **实际源码位置**：
  - [application.ts#L1287-L1292](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L1287-L1292)（`onHide` 在 `runStateValue === 'OFFLINE_SETTLING'` 时直接入队空操作）；
  - [application.ts#L1504-L1516](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L1504-L1516)（`restoreForeground` 在 `final` 删除 `offline` 并提交后，若 `!this.foreground` 则直接以 `runStateValue = 'BACKGROUND'`、`state.offline = undefined` 返回）；
  - [application.ts#L1445-L1455](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts#L1445-L1455)（下次 `SHOW` 命中 `!this.state!.offline`，跳过离线/世界追赶，直接用滞后 `state.cursorMs` 调用 `resetWorldAnchor(mono)`，同时用 `resumeAdTime(notification, undefined)` 将 `AdTimeEvidence.active` 投影至当前 `wall`）。
- **最小复现与实测结果**（`IND-B1 direct` 与 `IND-B1 provider`）：
  1. `HIDE`（`T+1000`）后 `SHOW`（`T+2000`），暂停在 `final` 报告写盘；
  2. 写盘期间再次触发 `HIDE`（`T+2500`）；写盘释放后实例进入 `runState = 'BACKGROUND'` 且 `state.offline = undefined`、`cursorMs = T+2000`；
  3. 后台驻留 `65,000ms` 后 `SHOW`（`T+67500`）；
  4. 立即发起新广告 `BEGIN_AD`（`createdAt = 1700000002000, expiresAt = 1700000062000`），`100ms` 后完成于 `1700000067600`；
  5. **`direct` 与 `provider` 双入口均立即失败为 `FAILED / AD_EXPIRED`**（且 65s 后台时间从世界游标中永久丢失）。
- **建议整改范围**：
  - 仅限 `packages/game-application/src/application.ts` 内部：当 `HIDE` 到达时若 `restoreForeground` 已推进至删去 `offline` 之后阶段（`commitCandidate(final)` / `concludeAdsOnRecovery` / `upgradeSaveConfiguration`），应由 `hideTask` 在 `final` 之后正常建档新的 `offline` 会话，或在 `restoreForeground` 对 `runStateValue === 'BACKGROUND' && !state.offline` 路径正确补算并同步世界游标与 `AdTimeEvidence`。

---

## 2. 非阻塞观察（Non-Blocking）

| 编号 | 类别 | 说明 |
|---|---|---|
| `BE10-OBS-A` | 原 `P3` 防御守卫 | 详见 [P3_MIGRATION_DISPOSITION.md](P3_MIGRATION_DISPOSITION.md) |
| `BE10-OBS-B` | 历史 `R-A10` | 详见 [TEST_VERIFICATION.md](TEST_VERIFICATION.md) |
