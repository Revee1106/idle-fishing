# Issues

记录尚未解决的设计、技术边界与待后续验收事项。
每项问题包含：问题编号、描述、影响模块、复现条件或依据、建议方案、当前状态。
未经设计方/负责人确认的问题不得自行视为已解决。

---

## ISS-001：T09 真实微信激励视频广告尚未验收
- **描述**：GATE-01 已完成广告适配器与 5 态 Stub + 回调去重在 Node / Chrome / 微信真机（`HUAWEI-PLA-AL10`）的验证，但尚未具备真实微信激励视频广告位（`adUnitId`）及流量主实测环境。
- **影响模块**：`apps/game-client` 平台广告适配层及后续商业化激励流程。
- **依据**：`archive/20261128-gate01-final`（`reports/integration/GATE-01/ISSUE_REPORT.md` B4、`ACCEPTANCE_REPORT.md` T09）。
- **建议方案**：在具备合法真实广告位后，于商业化接入及正式发布前门禁补全加载、完播、早退、失败、前后台切换、回调去重与真实发奖闭环验收。
- **当前状态**：`BLOCKED（负责人批准延后，仍未验收）`

## ISS-002：真机内存指标暂未取得且内存预算未冻结
- **描述**：微信小游戏真机 JS 运行时未暴露浏览器标准 `performance.memory` API，真机测试界面输出 `Mem: unavailable_in_runtime`。
- **影响模块**：`apps/game-client` 性能观测与后续真机性能验收。
- **依据**：`HUAWEI-PLA-AL10` 真机实测截图 `02-device-page1-24h-perf-59ms.jpg` 与 `DEVICE_PERFORMANCE_REPORT.md`。
- **建议方案**：内存预算暂不冻结；后续 S1/正式内容阶段使用微信开发者工具真机调试 Memory 剖析面板及微信性能监控浮窗补充采样并制定内存阈值。
- **当前状态**：`OPEN（监控中，内存预算暂不冻结）`

## ISS-003：正式规则与多档机型性能重测前置项
- **描述**：S0 阶段真机性能数据（24h 连续 59ms / 分片 56ms / 最大单片 2ms）与暂定预算（200ms/500ms、4ms/8ms）仅基于实验负载与单台 Android 设备（`HUAWEI-PLA-AL10`，Android 12 / 微信 `8.0.80` / 基础库 `3.18.1`）。
- **影响模块**：`packages/game-core`、`apps/game-client` 离线结算与 UI 渲染。
- **依据**：`DEVICE_PERFORMANCE_REPORT.md`（GATE-01 最终收口版）。
- **建议方案**：正式规则与游戏内容落地后，在低中高端 Android 与 iOS 真机重新测量并冻结正式性能标准；同步在 iOS 真机核对 `wx.getPerformance().now()` 单位行为。
- **当前状态**：`OPEN（待正式内容完成后重测）`

## ISS-004：首次建档未持久化内存数据的恢复边界（既有设计约束，非缺陷）
- **描述**：若首次建档从未成功持久化且页面刷新/进程销毁导致原待保存内存状态丢失，应用保持冻结并报告恢复失败，**不保证恢复已丢失的内存数据，且严禁使用默认初始状态冒充恢复成功**。
- **影响模块**：`apps/game-client` 存档协调与恢复界面（`BootEntry.ts`、`SingleWriterSaveCoordinator.ts`）。
- **依据**：REWORK-08 Astra FINAL 独立复验关闭 R5-02。
- **建议方案**：长期保持该安全边界，后续正式 UI 需向玩家清晰呈现存储空间不足或首次建档失败引导。
- **当前状态**：`ACCEPTED_BOUNDARY（永久保留技术边界）`
