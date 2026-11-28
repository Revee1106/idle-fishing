# GATE-01 最终问题、风险与技术边界报告

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式裁决**：**`GATE-01: CONDITIONAL_PASS`**（`12 PASS` / `1 批准延后的 BLOCKED` / `0 FAIL`）
- **历史报告保留**：`history/phase1-blocked/`、`history/phase2-cli-ready/`、`history/phase3-device-partial/`

## 1. 全过程阻塞项收口总表

| 编号 | 事项 | Phase 1 | Phase 2 | Phase 3 | 最终状态 | 收口依据 |
| --- | --- | --- | --- | --- | --- | --- |
| **B1** | 微信开发者工具 CLI 服务端口与登录态 | BLOCKER | RESOLVED | RESOLVED | **CLOSED** | `evidence/05-wechat-cli-login-verified.log` |
| **B2** | 缺少正式微信小游戏 AppID | BLOCKER | RESOLVED | RESOLVED | **CLOSED** | `evidence/07-wechat-cli-preview.log`（`wxe5a726b21f022962`） |
| **B3** | 真机运行、存档生命周期与 24h 性能实测 | BLOCKER | OPEN | PARTIAL | **CLOSED** | 真机 `HUAWEI-PLA-AL10` 4 张实拍截图与 Node 黄金校验（`evidence/device/01..04*`）+ 负责人 2026-11-28 21:58 人工生命周期实测确认 |
| **B4** | **T09 真实微信激励视频广告（`adUnitId`）** | BLOCKER | DEFERRED | BLOCKED | **OPEN（批准延后，仍未验收）** | 负责人依据设计文档 14 批准延后至后续商业化及发布前验收；**不代表已通过，不得省略后续真机真广告验证** |

## 2. 必须长期保留的技术能力边界与剩余风险

1. **真实激励广告未验证（T09）**：当前仅完成适配器与 5 态 Stub + 回调去重在 Node / Chrome / 微信真机的验证；真实微信 `RewardedVideoAd` 的加载、完播、早退、失败、前后台切换与真实发奖尚未执行，商业化与正式发布前必须补全验收。
2. **从未成功持久化且已丢失的内存数据不保证恢复**：当首次建档写入失败且页面刷新/进程销毁导致原待保存内存状态丢失时，系统保持冻结并报错，**绝不允许使用默认初始状态冒充恢复成功**（R5-02 既有设计边界）。
3. **真机内存指标暂未取得**：微信小游戏真机 JS 运行时未暴露 `performance.memory`（实测 `Mem: unavailable_in_runtime`），暂不冻结内存预算，后续需在正式内容阶段结合微信性能监控/调试器内存剖析工具补测。
4. **性能结果与暂定预算适用范围有限**：`HUAWEI-PLA-AL10` 实测（24h 59ms / 分片 56ms / 最大单片 2ms）及暂定预算（200ms/500ms、4ms/8ms）仅基于 S0 实验负载及单台 Android 设备；正式规则与完整内容落地后必须在多档 Android/iOS 真机重新测量并确认。
5. **Android / iOS 单调时钟跨平台差异关注点**：`HUAWEI-PLA-AL10`（Android 12 / 基础库 3.18.1）实证 `wx.getPerformance().now()` 为微秒级 epoch（`us->ms` 换算正常）；后续 FE-001 阶段建议在 iOS 真机同步复核 `wx.getPerformance().now()` 单位与行为。
6. **不声称硬件级断电原子性**：真机生命周期验证覆盖正常退出、前后台、锁屏、强杀重启及受控故障注入，不声称已验证无法实际制造或观测的硬件级断电原子性。
