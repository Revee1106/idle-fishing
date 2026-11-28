# GATE-01 问题与阻塞项报告（Phase 3 真机实测更新）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式小游戏 AppID**：`wxe5a726b21f022962`
- **真机实测设备**：`HUAWEI-PLA-AL10`（Android 12 API 31 / 微信 `8.0.80` / 基础库 `3.18.1 [1681]`）
- **历史报告保留**：`history/phase1-blocked/ISSUE_REPORT.md`、`history/phase2-cli-ready/ISSUE_REPORT.md`
- **代码 / 构建 / 真机运行缺陷数**：**`0`**（`HUAWEI-PLA-AL10` 实测零业务脚本报错、7/7 共享核心 PASS、24h 59ms 与 Node 逐位一致、Page 2 10/10 非广告检查全 PASS）

## 1. 阻塞项演进总表

| 编号 | 问题描述 | Phase 1 | Phase 2 | Phase 3 当前状态 | 实测证据 |
| --- | --- | --- | --- | --- | --- |
| **B1** | 微信开发者工具 CLI 服务端口关闭且未登录 | BLOCKER | RESOLVED | **RESOLVED** | `evidence/05-wechat-cli-login-verified.log` |
| **B2** | 缺少正式微信小游戏 AppID（仅 `touristappid`） | BLOCKER | RESOLVED | **RESOLVED** | `evidence/07-wechat-cli-preview.log`（`wxe5a726b21f022962`） |
| **B3** | 真实手机端真机运行、存档生命周期与 24h 性能验证 | BLOCKER | OPEN | **PARTIALLY RESOLVED（核心实测已 PASS，仅剩步骤 6–10 手动冷重启/强退/时间回拨确认）** | `evidence/device/01..04*` 已完成 T01/T02/T03/T06/T07/T10/T11 及 Page 2 真机 `WECHAT_FS` 6/6 全 PASS；仅待负责人确认手动关闭冷重启、锁屏 15s、强杀重启与系统时间回拨 1h 的观察结果即可关闭 T04/T05/T08 |
| **B4** | T09 真实激励视频广告（`adUnitId`） | BLOCKER | DEFERRED | **BLOCKED（按负责人指示暂不要求真实广告验收，不标 PASS）** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`（Stub PASS，Real Ad BLOCKED） |

## 2. 真机实测技术观察记录（非阻塞，值得在后续正式研发阶段关注）

### O1 — Android 微信 `wx.getPerformance().now()` 单位与 Epoch 特性实证

- **真机实测值**（`HUAWEI-PLA-AL10`，Android 12 / 微信 `8.0.80` / 基础库 `3.18.1`）：
  `source=wx.getPerformance(heuristic:us->ms,unverified_on_device), wall=1795873298807, mono=1795873298808 (1ms)`
- **工程意义**：
  1. 首次在真实 Android 手机上证实：`wx.getPerformance().now()` 确实返回微秒级数值，现有 `detectWxPerfMicrosecondUnit`（`sample > 1e12` 时 `/1000`）换算完全准确；
  2. 由于该值在 Android 上与 epoch 毫秒值对齐（仅差 1ms），在正式研发（FE-001）阶段建议在 iOS 真机也补测单位差异，并在本次手动系统时间回拨 -1h 测试中直接观察 `MonotonicTimelineGuard` 拦截效果。

### O2 — 微信基础库 `3.18.1` 遥测日志与 `performance.memory` 平台限制

- **Console 红字说明**：真机调试 Console 截图（`04-devtools-remote-debug-console-huawei-pla-al10.png`）中的 3 条红色输出均来自微信基础库 `WAGame.js:1` 内部 `[wxapplib] [common reportUserBehavior] handleAction {"errMsg":"reportUserBehavior:ok",...}`，非项目代码报错。
- **内存采样说明**：微信小游戏运行时不暴露浏览器 `performance.memory`，界面如实输出 `Mem: unavailable_in_runtime`，无异常抛出。
