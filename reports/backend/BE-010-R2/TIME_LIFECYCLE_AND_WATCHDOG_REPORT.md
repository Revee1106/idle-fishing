# BE-010-R2 · 时间证据、生命周期与看门狗报告（R2-03 / R2-07）

## 1. 时间证据绑定（R2-03）

实现：接收证据在 `registerAdResult` 登记瞬间计算映射（`mapReceipt`，使用当刻锚点历史 + 离线证据 + 容差 + 接收时 highWater），随 `pendingAdReceipt.mapping` 保存；处理阶段只使用该固定映射。锚点重叠时 `mapAdReceipt` 返回 `AD_TIME_UNVERIFIED`。

固定 R1 候选红测（`evidence/red-r1-time-ambiguity.log`，worktree `1773b9a`）：

- 单元：两个覆盖世代 → R1 返回 `{ok:true, logical:3000}`（静默取新世代）；本轮期望 `AD_TIME_UNVERIFIED`。
- 应用级：单调时钟回拨造成世代重叠后，R1 直接 `REWARDED`（猜测时间）；本轮为 `FAILED/AD_TIME_UNVERIFIED`。
- 同一测试文件中 A/B/IO/ALLOWANCE/INVALID 在 R1 也可通过（陈旧离线基座恰好使映射成立）；本轮改动是对“已取得可信映射不被替换”的确定性加固，并以重叠拒绝作为可复现红测。

本轮实际覆盖（`tests/backend/be-010/r2-lifecycle.test.ts`，8 项）：

- A：`options.lifecycle` 通知 HIDE、FIFO 中 HIDE 任务尚未执行时收到有效结果；经 HIDE/SHOW 重算后发放，`completedAt` 等于接收瞬时映射（非处理时刻）。
- B：直接 `ApplicationApi.onHide/onShow`（FE-003 集成方向）同样保留接收证据，`completedAt` 精确。
- 普通推进/提交等待真实存档 IO 时收到有效结果：登记不写状态，落地后正常发奖。
- 有效结果登记后发生锚点重建/新建离线会话：映射不被替换。
- 单调时钟重置且世代重叠：`AD_TIME_UNVERIFIED`，不猜测。
- 后台离线钓鱼额度结束但广告仍有效：映射仍成立（额度不是广告有效期上界），报告按额度截止。
- 非法采样（NaN）：`AD_TIME_UNVERIFIED`。
- 连续前后台切换：奖励与业务保持。

未使用夹取、未重置广告有效期、未以处理时刻冒充接收时刻。

## 2. 看门狗与队列外启动（R2-07）

实现：新增 `adWatchdogRequestId`；`adWatchdogTask` 先校验身份，再清理定时器。删除/新世代/跨世代收养调用 `clearAdState()`。

固定 R1 候选红测（`evidence/red-r1-watchdog.log`）：旧看门狗任务迟到会清除新请求的活动定时器（活动任务数 0/1 失败）；本轮 8/8 通过。

本轮实际覆盖（`tests/backend/be-010/r2-watchdog.test.ts`，8 项）：

- 旧看门狗任务迟到不影响新请求；旧平台回调被拒绝；新看门狗仍在正式期限终止（`AD_ABANDONED`）。
- 业务时钟过 5 秒不终止有效广告；`expiresAt+grace` 前 1ms 仍有效、到点终止；正常仲裁 `expiresAt+1` 为 `AD_EXPIRED`。
- 定时器延迟执行且墙钟回拨：仍按单调证据诚实终止；后续 tick 仅报告时钟异常。
- 已登记有效回调优先于已排队的看门狗任务。
- 存储冻结期间不写终态；恢复后正常仲裁。
- SDK 启动任务晚于原请求有效期：窗口不延长，正常超时为 `AD_EXPIRED`。
- 删除、新世代与旧实例隔离：旧看门狗回调不影响新世代。

原候选 `3f3a2b1` 对照（`evidence/red-original.log`）：固定 5000ms 看门狗在 60s 有效窗口第 5 秒即 `AD_ABANDONED`；SDK 在 dispatch 任务内同步调用（dispatch 返回时平台调用数=1）。本轮分别为“按原期限+宽限”和“队列外定时启动”。

不延长正式领奖资格，未增加产品配置项（`AD_WATCHDOG_GRACE_MS` 仍为内部常量 5000）。
