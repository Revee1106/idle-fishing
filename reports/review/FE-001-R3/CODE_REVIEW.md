# 生产差异与可执行反例

复现均使用正式工厂和 R1 ControlledApi，调用记录器不模拟后端门禁。证据脚本位于 evidence，复跑位置见 TEST_VERIFICATION。源码路径以 apps/game-client/assets/scripts 为根。

## R3-01 · P1 · 发布门禁状态后旧写意图仍发送

依据：文档17 §1 的最新命令元数据、双 DELETED 建档条件，文档19 §4 的确认身份，及任务书 §6 明确要求的同步发布窗口。位置：app/FormalAppController.ts:614、729、869、964。各路径先检查实时状态，再调用 publishOperationStarted 同步通知订阅者；通知返回后只复核销毁与 token 所有权。

|证据|通知内发生的状态变化|期望 API 调用数|实际|
|---|---|---:|---|
|Z01|普通冻结变为 TX_STATE_CORRUPT|0|调用 recoverSave(STANDARD) 一次|
|Z02|RUNNING 变为 BACKGROUND|0|发出 seq=4 的 START_FISHING|
|Z07|双 DELETED 变为 RECOVERING/FROZEN|0|调用 startNewGame 一次|
|Z08|可确认预览 A 更换为相同物理 revision 的 B|0|发出绑定 A 的损坏确认|

影响为接口收到已过期的前端意图。本测试没有后端落盘，无法推断数据损坏。最小整改是在同步通知之后复核实时状态、元数据或完整确认身份；不符即释放本操作并刷新投影，不自动重放。

## R3-02 · P2 · 读取异常后内部已解锁，按钮仍显示忙

依据：任务书 §4 的异常后合法重试及 SELF_REVIEW 的 SR-01 明确承诺处理读异常。位置：app/FormalAppController.ts:633、635、670、746、748、759。Z03 在成功命令完成后的 commandMetadata 读取中注入一次异常。Z09 在普通恢复回执后的第二次 persistence 读取中注入一次异常，精确命中 syncFromReadApi 内的第二次取数。

预期为对应 inFlight=false，当前合法动作可重试。实测 Z03 得到 busy=true/can=false，Z09 得到 recoveryInFlight=true/canRecoverStandard=false。再次正常发布后两者均恢复，因此没有证据证明永久锁死。未发生新通知时界面持续禁用；旧 catch 已不持有 token，跳过状态修复。建议把可失败读取与状态发布分开，读异常时只清理本操作的忙投影，保留对后继 token 的保护，并通过重新读取决定下一次可用性。

## R3-03 · P2 · 初始化共享结果存在同步窗口

依据：任务书 §4 的初始化 Promise 所有权，文档19 关于并发初始化共享待决结果的约定。位置：app/FormalAppController.ts:480、483、502、552。Z06 从 initInFlight 首次发布的同步订阅回调再次调用公开 initialize()。底层仅初始化一次；第一个调用成功，第二个立即返回 BUSY，没有共享同次初始化的结果。对照 C02 的普通并发调用能够共享销毁后的结果。建议在发布 INIT 开始状态之前登记本次可共享的待决结果，并按 token 清理。该差异影响壳的调用者，未观察到重复建档。

## R3-04 · P2 · 手势取消或下一次点击

依据为 R3 §5：取消后的手势不得授权，下一次独立手势仍可用。位置为 FormalShellView.ts:590、596、766、830、921。真实 CDP 复现见 focused-web.mjs 和 focused-web-results.json。

- G05 next independent mouse after drift without compat click：{"n": 1, "after": 1}。

G01 的一次独立点击应恰好增加 1 次请求；G02 到 G04 的旧手势都应增加 0 次；G05 应增加 1 次。建议使兼容事件过滤仅消费同次触摸派生的鼠标序列，取消授权与后续独立输入分别测试。

**独立点击对照。** 触摸漂移取消后，按钮仍为 interactable=true。G05 和追加的 G06 两次新点击，请求总数都从 1 保持在 1。DOM 顺序为 touchstart → touchmove → touchend → mousedown → mouseup，鼠标事件的 sourceCapabilities.firesTouchEvents=false。实测支持合法鼠标输入被抑制，未证明失效持续时间或永久失效。
