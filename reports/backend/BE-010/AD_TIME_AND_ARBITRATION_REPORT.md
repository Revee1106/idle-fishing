# BE-010 · 时间与超时仲裁报告

## 1. 实现

| 组件 | 位置 | 行为 |
|---|---|---|
| 锚点历史 | `application.ts` `resetAnchors` | 记录 `{generation, anchorLogical, anchorMono, wall}`，保留最近 64 代 |
| 时间映射 | `ad-time.ts` `mapAdReceipt` | 前台精确锚点映射；后台离线区间映射；无证据 → `AD_TIME_UNVERIFIED`；无夹取 |
| 结果登记 | `application.ts` `registerAdResult` | 同步保存不可变证据、`session.settled`、入队 `adCallback`；不改 GameState |
| 仲裁 | `application.ts` `AdArbiter`（`adResultTask`/`adTimeoutAfterAdvance`） | `expiresAt+1` 正常超时；有效证据优先；COMPLETED→REWARDED |
| 看门狗 | `application.ts` `scheduleWatchdog` | 内部 5000ms；仅平台未决兜底；不延长领奖；宿主挂起不保证准时 |
| 核心 | `world.ts` | `expireRights` 不再终止广告；`nextRightsAt` 移除广告边界；保留 SPEED/业务日 |

## 2. 调用路径覆盖

在线推进、tick、普通命令前置推进、OFFLINE、WORLD_ONLY、初始化/恢复、前后台生命周期均由应用仲裁；核心直接调用（模拟器/测试）不再负责广告终态；无孤儿超时路径。

## 3. 入口

- `runAdvance`/`advanceOffline` 开始处理已登记结果；`advanceOffline` 结束执行 `adTimeoutAfterAdvance`。
- `dispatchTask`/`tickTask` 提交后执行超时检查。
- `restoreForeground` 调用 `concludeAdsOnRecovery`；`openOffline` 记录离线证据。
- 活动窗口 gate 在序号/推进校验之后、业务命令之前；幂等重放先返回存储回执。

## 4. 测试

- `phase0-feasibility.test.ts` 5 项：前台/后台映射、无证据、过期不夹取、锚点重建。
- `ad-flow.test.ts`：TIME（无证据失败）、TIMEOUT、DUPLICATE、CREATE/播放一次。
- `repo-and-recovery.test.ts`：真实三槽 `TIMEOUT-REPO`、`COLD`。
- BE-006 `boundary.test.ts` 迁移为核心不再终止广告。

## 5. 限制

- 后台应用端到端（真实前后台切换）未单独跑；映射单测覆盖。
- 看门狗真实定时器/宿主挂起未专测。
- 真实微信 SDK 回调时间戳/单调时钟跨前后台连续性 `NOT_RUN`。
