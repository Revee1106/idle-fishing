# BE-010-R3 · 实现报告

- 整改起点：`cea64a29400fddddc73cc8716ed6a1542203f274`
- 仅修改 `packages/game-application/src/application.ts` 与新增专项测试；`ad-time.ts` 未改动（R2 的歧义拒绝已满足本轮要求）。
- 无公共契约、正式配置、`schemaVersion/engineVersion`、BE-009 三槽协议变更。

## 1. NEW-01（P1）：一致的时间映射基座

### 1.1 缺陷

HIDE 监听器同时采样 mono/wall，却把已发布 `state.cursorMs` 当作同一时刻 logical。当 FIFO 中有未完成事务时，已发布 cursor 落后，导致 HIDE 窗口内映射得到偏早的 logical，可能错误接纳过期广告；R2 的接收时固定映射会把该错误永久保留。

`openOffline` 另有一处跨 await 重采样：`startMono` 在 IO 之后重新读取，而 `startWall` 来自提交态，两个基座可能来自不同瞬间。

### 1.2 修复

- 新增 `notificationLogical(mono, wall, config)`：
  - 要求 mono/wall 为安全整数；
  - highWater 容差校验；
  - 必须恰好一个锚点世代覆盖该 mono（0 或多个 → 不可信）；
  - 要求 `|(mono-anchorMono)-(wall-anchor.wall)| <= clockToleranceMs`；
  - `logical = anchorLogical + (mono-anchorMono)`，安全整数；
  - 不使用 cursor、不 clamp、不使用处理时刻。
- `pendingHideSample` 增加 `trusted`；不可信时 `offlineEvidence()` 返回 undefined，映射按冻结设计落到 `AD_TIME_UNVERIFIED`。
- 重复 HIDE（`foreground===false`）不再覆盖首个真实 HIDE 的证据。
- `sampleClock()` 同时返回采样 mono；`openOffline(current, config, {mono, wall})` 使用同一对采样值填充 `adOfflineStart`，消除跨 await 混用。
- `restoreForeground` 的合成离线会话也使用其入口采样对。

### 1.3 不影响

- 未改 `applyAdReward`、终态连续性、配额裁剪、三槽协议、看门狗与版本迁移。

## 2. NEW-02：真实 HIDE 中间窗口

新测试以 FilePort barrier 暂停在途提交，确认：
在途事务进入 IO 边界 → 发布 cursor 未推进 → 通知 HIDE → HIDE 任务未开始/未建离线会话 → 接收回调 → 注册不写业务状态、不越队 → 释放 barrier → 完成 HIDE/SHOW。

结果：完成时间精确、终态正确、提交顺序可证、配额与奖励一次。

## 3. NEW-03：真实 SHOW 恢复中间窗口

新测试在 SHOW 后暂停恢复提交（`offline.target` 仍未写入），确认 SHOW 已通知、恢复未完成、回调登记无写、FIFO 顺序正确；释放后完成补算与广告收尾。

覆盖：正常时钟、墙钟回拨导致 `AD_TIME_UNVERIFIED`、已登记可信回调跨同进程故障恢复不被重新映射。

LifecycleProvider 与直接 `ApplicationApi.onHide/onShow` 两条入口分别有独立测试。

## 4. 变更文件

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/application.ts` | HIDE 通知逻辑基座、重复 HIDE 保护、可信标记、`sampleClock` 返回 mono、`openOffline` 采样对参数 |
| `tests/backend/be-010/r3-lifecycle-windows.test.ts` | 13 项 R3 专项（barrier + 物理槽断言） |
