# BE-010-R3 · 生命周期中间窗口验证（NEW-02 / NEW-03）

测试文件：`tests/backend/be-010/r3-lifecycle-windows.test.ts`（13 项）。
barrier 为真实 `FilePort` 包装：hold 后所有写入在 IO 边界等待，`waitParked()` 以事件方式确认“已进入 IO”，不使用 sleep 推断。

## 1. NEW-02 真实 HIDE 中间窗口（lifecycle 与 direct 各一份）

事件顺序（可断言）：

1. `gate.hold()`；推进时钟；`tick()` 进入提交并在 IO 边界 park；`waitParked()` 返回，`parked>0`。
2. 物理最新槽 `cursorMs` 仍为 `T`，无 offline —— 在途事务未发布。
3. 通知 HIDE（lifecycle `emit('HIDE')` 或直接 `onHide()`）；物理仍为 `cursor=T`、无 offline、请求 SHOWING。
4. 同窗口接收回调；物理 `stateRevision` 与 gate 写入次数均不变，状态仍 SHOWING —— 登记不越队写状态。
5. `gate.release()`；在途提交完成；HIDE 任务建立离线会话（物理 `offline.startedAt=T+1500`）。
6. SHOW 完成恢复与广告收尾：REWARDED，`completedAt=T+1500`，配额 SPEED=1，请求 id 不变。

日志 `R3-02 lifecycle/direct` 行记录 parked 数、发布 cursor、离线会话起点、completedAt、各阶段状态与最终 revision。

## 2. NEW-03 真实 SHOW 恢复中间窗口（lifecycle 与 direct 各一份）

事件顺序：

1. 广告 SHOWING；真实 HIDE 建立离线会话（`sessionStart`）。
2. 推进 5 000ms；`gate.hold()`；通知 SHOW（lifecycle 或直接 `onShow`）；`waitParked()` 返回。
3. 物理最新槽 `offline.target === undefined`、请求 SHOWING、持久化 READY —— SHOW 已通知且恢复提交仍在途。
4. 窗口内接收回调；物理 revision 与写入次数不变，状态仍 SHOWING。
5. 释放 barrier；恢复完成：报告生成、广告收尾。
6. REWARDED，`completedAt=sessionStart+5000`，配额一次；离线报告 `endedAt` 已结算，`speedUntil-duration >= report.endedAt`，不追溯离线收益。

日志 `R3-03 lifecycle/direct` 行记录 sessionStart、接收 mono、报告 endedAt、completedAt、speedUntil、cursor、revision。

## 3. 受控时间异常与恢复

- `R3-03 ANOMALY`：SHOW 恢复中墙钟回拨超过容差 → `FAILED/AD_TIME_UNVERIFIED`，不伪造完成时间。
- `R3-01 RECOVERY`：接收证据登记后，COMPLETED 写槽故障 → FROZEN/SAVE_UNCERTAIN；同进程 `recoverSave` 后 completedAt 仍为 `sessionStart+5000`，REWARDED 一次，平台调用次数保持 1。
- `R3-01 REPEAT`：重复 HIDE 不覆盖首个可信样本，completedAt 精确。
- 锚点重建场景沿用 R2 已通过的 A/B/AMBIGUITY 测试（`r2-lifecycle` 8/8 仍通过）。

## 4. 两条入口

lifecycle 订阅与直接 `ApplicationApi.onHide/onShow` 均有独立的 NEW-02、NEW-03 测试；R2 的 A（订阅）与 B（直接）测试保留。
