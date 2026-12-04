# FE-002-R1 损坏标记漂移重确认报告（RECOVERY_RECONFIRMATION_REPORT）

## 1. 原问题与实际根因

- **原问题**：BE-008 `ApplicationApi.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation })` 在发生并发证据漂移时返回 `{ outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED', corruptMarkerPreview: B }`，并将权威 `PersistenceView` 更新为 `status: 'FROZEN', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED', corruptMarkerPreview: B`。但前端错误禁用 `BtnSaveConfirmCorrupt` 并启用 `BtnSaveRecoverStd`，迫使玩家先触发一次必定失败的 `STANDARD` 恢复后才能重新确认新预览。
- **实际根因**：`FormalAppController.ts` 中 `extractActiveCorruptPreview`、`isStandardRecoveryEligible`、`resolveActiveReconfirmationKey`、`confirmCorruptMarkerRecovery` 与 `publishProjectionFromSnapshot` 均错误假设损坏标记冻结时 `persistence.reason` 恒为 `'TX_STATE_CORRUPT'`，未按 `reason + corruptMarkerPreview` 联合判断；`SaveAndReportsPanel.ts` 也未在预览变化时自动废止已打开的旧确认弹窗。

## 2. 整改方案

1. **统一冻结原因与预览联合语义（`FormalAppController.ts`）**：
   - `extractActiveCorruptPreview(persistence)`：当 `persistence.status === 'FROZEN'` 且 `reason` 为 `'TX_STATE_CORRUPT'` 或 `'CONCURRENT_RECOVERY_STATE_CHANGED'` 时，提取当前权威 `corruptMarkerPreview`。
   - `isValidConfirmableCorruptPreview(preview)`：校验 `canConfirmRecovery === true` 且 `domain`、`identity`、`corruptMarkerSha256`、`verifiedRevision`、`slotsSnapshotSha256`、`confirmation.token` 与 `confirmation.binding` 7 字段完整且内部一致。
   - `isStandardRecoveryEligible(persistence)`：对 `TX_STATE_CORRUPT`、`CORRUPT_MARKER_NO_VALID_SAVE` 以及携带 `corruptMarkerPreview`（无论是否可确认）的 `CONCURRENT_RECOVERY_STATE_CHANGED` 一律返回 `false`，严禁以 `STANDARD` 绕过损坏标记核验；保留真正非损坏标记冻结的标准恢复能力，不将所有 `FROZEN` 一概开放受控确认。
   - `resolveActiveReconfirmationKey`、`confirmCorruptMarkerRecovery` 与 `publishProjectionFromSnapshot` 统一使用上述判断，始终以权威 `ReadApi.persistence()` 为准，拒绝使用未经权威读取验证的 `RecoveryResult.corruptMarkerPreview` 直接确认。
2. **界面重新展示与过期确认废止（`SaveAndReportsPanel.ts`）**：
   - 追踪 `activeCorruptDialogPreviewKey`；一旦 `corruptMarkerPreview` 漂移或失效立即 `hide()` 过期确认弹窗。
   - 漂移后直接在 `PersistenceCard` 与确认弹窗中展示新预览的 `domain`、`identity`、`rev`、`marker`、`slots` 摘要及重新核验提示，要求玩家再次手动点击确认，绝不自动确认。

## 3. 红绿对比证据

- **红证据**（`evidence/red/red-corrupt-drift-ui.json` + `evidence/red/red-drift-disables-reconfirm.png`）：
  - 在真实 Cocos Web Chrome 鼠标点击下，确认 A 时漂移至 B，后端返回 `CONCURRENT_RECOVERY_STATE_CHANGED` 与 B 预览后，`BtnSaveConfirmCorrupt.enabled === false`，`BtnSaveRecoverStd.enabled === true`（`reproducedFailure: true`）。
- **绿证据**：
  - **Chrome 真实按钮交互**（`evidence/green/ui-corrupt-drift/green-corrupt-drift-ui.json` + 3 张截图）：
    - 初始 `TX_STATE_CORRUPT` 展示预览 A → 鼠标点击 `BtnSaveConfirmCorrupt` → 注入漂移 B → 点击 `BtnDialogConfirm`（原 7 字段透传）→ 后端拒绝 A 并发布 `FROZEN/CONCURRENT_RECOVERY_STATE_CHANGED` + 预览 B → UI 直接启用 `BtnSaveConfirmCorrupt`（`enabled=true`）、保持 `BtnSaveRecoverStd` 禁用（`enabled=false`）、展示漂移重确认状态 → 再次点击 `BtnSaveConfirmCorrupt` 时注入第二次漂移 C → 点击确认后直接更新至预览 C 且 `BtnSaveConfirmCorrupt` 仍启用 → 玩家查看 C 摘要并手动确认后调用真实受控恢复接口进入 `RUNNING/READY`（`0` console error）。
  - **真实 BE-008 应用层测试**（`evidence/logs/06-fe002-r1-11.log`）：
    - `R1-03-01..05`（`A->B->C` 漂移、旧 A 被本地拒绝 0 recover 调用、`STANDARD` 被阻断 0 recover 调用、手动 C 成功）。
    - `R1-03-06 & 07`（不可确认预览安全阻断；非损坏 `SAVE_UNCERTAIN` 冻结保持 `canConfirmCorruptMarker=false`、`canRecoverStandard=true`）。
    - `R1-03-08`（`RecoveryResult` 预览与权威 `ReadApi.persistence()` 不一致时不误开重确认且拒绝未验证预览；`destroy()` 后确认失效）。
