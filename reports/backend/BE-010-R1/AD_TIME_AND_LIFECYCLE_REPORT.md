# BE-010-R1 · 时间与生命周期报告

## 1. 时间映射

- 锚点 `AdAnchorSample` 增加 `endMono`；`resetAnchors` 关闭上一世代；HIDE 通知时关闭当前锚点。
- 前台仅接受 `anchorMono <= receiptMono < endMono` 的唯一世代；否则回退后台或 `AD_TIME_UNVERIFIED`。
- 后台：`offset = receiptWall - offline.startWall`，不再以 `allowanceMs` 为广告有效期上限；`logical = startedAt + offset`。
- highWater：在 `registerAdResult` 时随证据登记，映射使用接收时值，不使用处理时 state。
- `pendingHideSample` 在 HIDE 通知时捕获 `mono/wall/logical/allowance`；`openOffline` 建立 `adOfflineStart` 后清除；SHOW 不提前清除，恢复完成后清除。
- 单调重置：`mono < startMono` 时不使用单调交叉校验，墙钟/highWater 仍是离线正式依据。
- 无 clamp、无 `cursorAtProcessing`。

## 2. 自动化证据

- `phase0-feasibility.test.ts` 7 项：前台/后台、allowance 不设限、区间外、无证据/不一致/highWater、过期不夹取、锚点重建。
- `r1-lifecycle.test.ts`：`expiresAt` 成功、`expiresAt+1` 失败、墙钟回拨 `AD_TIME_UNVERIFIED`。

## 3. 后台生命周期

- `adResultTask` 在 `state.offline !== undefined || !foreground` 时 defer，保留证据。
- `advanceOffline` 不再处理广告；`restoreForeground` 完成 OFFLINE/WORLD_ONLY 补算后调用 `concludeAdsOnRecovery`。
- 同进程存活 session 且请求未过期时，SHOW 不关闭 SHOWING；超过 `expiresAt` 才 `AD_EXPIRED`；冷启动无 session 才 `AD_ABANDONED`。
- 奖励在补算后实际逻辑时刻生效；SPEED 不追溯已结算区间；EXTENSION 不改变当前已锁定会话额度。

## 4. 证据

`R1-03/R1-04: a background result survives offline catch-up and rewards once`：前台发起 → onHide → 后台同步结果 → onShow 补算 → REWARDED 一次；重复 initialize 不重复发奖。

## 5. 限制

HIDE 已通知但任务未处理、SHOW 已通知但恢复未完成的中间窗口未单独专测（代码路径已覆盖，登记于 `ISSUE_REPORT.md`）。
