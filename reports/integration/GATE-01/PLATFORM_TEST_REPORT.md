# GATE-01 微信构建、CLI 编译预览及真机平台验证报告（最终收口版）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式小游戏 AppID**：`wxe5a726b21f022962`（隔离运行目录 `E:\idle-fishing-gate01-wx-runtime`，冻结候选源码零修改）
- **历史报告保留**：`history/phase1-blocked/`、`history/phase2-cli-ready/`、`history/phase3-device-partial/`

## 1. 独立构建与 CLI 编译预览汇总（PASS）

- 独立构建：41 文件 / `2,084,105 B`，与 REWORK-08 **41/41 逐文件 SHA-256 零差异**，10/10 静态审计 PASS。
- CLI 实测：`islogin=true`（`http://127.0.0.1:38346`）、`open` PASS、`preview` PASS（微信服务端实测打包 `TOTAL 2,106,801 B (2.0 MB)` = 主包 `2,104,449 B` + 分包 `/subpackages/spike-pack/ 2,352 B`）。

## 2. 真机环境与自动化套件实测（`HUAWEI-PLA-AL10`，PASS）

- **实测设备**：`HUAWEI-PLA-AL10`（arm64 / Android 12 API 31 / 微信 `8.0.80` / 基础库 `3.18.1 [1681]` / 竖屏 `720×1551`），真机调试 Wi-Fi 连接正常，业务脚本 Console 报错数 `0`（3 条红字均为微信基础库 `WAGame.js:1` 内部 `reportUserBehavior:ok` 遥测日志）。
- **Page 1 共享核心**（`evidence/device/01-device-page1-shared-core-7of7.jpg`）：`Shared Core (WECHAT_DEVICE): 7/7 PASS`，`BigInt(>2^53)` 正常，`1h` SHA-256 与 Node 黄金完全一致。
- **Page 2 平台、真实 `WECHAT_FS` 与分包**（`evidence/device/03-device-page2-platform-fs-subpack.jpg`）：
  - 四胶囊全绿：**`FS/Save: 6/6 OK`**、**`Life/Clock: PASS`**、**`Ad Stub: STUB OK`**、**`Subpack: LOADED`**（64×64 分包图标实拍渲染）。
  - 真实 `WECHAT_FS` 验证项全部 PASS：`FS-CRUD`（4ms）、`T04-ROTATE`（49ms，3 槽 5 次提交 `rev=5, gold=217`）、`T04-CORRUPT`（9ms）、`T05-FAULTS`（53ms，受控故障注入叠加真实 `WECHAT_FS`）、`FS-SIZE-PROBE`（6ms，64KB/256KB）、`FS-BG-RECOVERY`（21ms）。
  - 时钟与生命周期验证：`T08-MONO-PROBE`（1ms，`wx.getPerformance` 微秒级 epoch `us->ms` 实证正常）、`T08-LIFECYCLE-CLOCK`（2ms）PASS；Remote Debug Console（`04-devtools-remote-debug-console-huawei-pla-al10.png`）观测到真实 `onAppEnterBackground` / `onAppEnterForeground` 回调。
  - 广告项：`T09-AD-STUB-5`（0ms）PASS；`T09-REAL-AD` 维持 `BLOCKED`。

## 3. 真机存档与生命周期 13 项最终核验表（区分套件实测与负责人人工确认）

| # | 验证项 | 实测方式与证据来源 | 最终状态 | 说明 |
| --- | --- | --- | --- | --- |
| 1 | 首次初始化及正常首次保存 | 真实 `WECHAT_FS` 套件 + 真机前后台生命周期 | **PASS** | `FS-BG-RECOVERY` 通过 + 负责人人工确认正常 |
| 2 | 连续保存及 `revision` 单调递增 | 真实 `WECHAT_FS` 套件 | **PASS** | `T04-ROTATE` 5 次提交轮转 `rev=5, gold=217`（49ms） |
| 3 | 实际微信文件读写、回读与三槽恢复 | 真实 `WECHAT_FS` 套件 | **PASS** | `FS-CRUD`、`FS-SIZE-PROBE`、`T04-ROTATE`、`T04-CORRUPT` 全 PASS |
| 4 | 正常退出小游戏后冷重启恢复 | **负责人真机人工验收确认**（2026-11-28 21:58） | **PASS（人工确认）** | 负责人实测正常退出冷重进正常，未观察到异常表现（无额外虚构截图） |
| 5 | 切换前后台（`wx.onHide` / `wx.onShow`） | Remote Debug Console 实测 + 负责人人工确认 | **PASS** | Console 观测 `onAppEnterBackground/Foreground` 零业务错误 |
| 6 | 锁屏及解锁返回 | **负责人真机人工验收确认** | **PASS（人工确认）** | 负责人实测锁屏解锁正常，未观察到异常表现 |
| 7 | 强制退出（上划杀进程）后重启 | **负责人真机人工验收确认**（严格区分真实强退与硬件断电） | **PASS（人工确认）** | 负责人实测强杀重启正常，未观察到异常表现；不声称验证硬件级断电原子性 |
| 8 | 正常离线推进 | **负责人真机人工验收确认** + 核心 1h/24h 黄金实测 | **PASS** | 离线推进结果正常，核心算法真机与 Node 精确一致 |
| 9 | 系统时间回退及原会话截止保护 | **负责人真机人工验收确认** + `T08-LIFECYCLE-CLOCK` 套件 | **PASS** | 负责人实测系统时间回拨操作正常，未观察到异常表现 |
| 10 | 不重复产生金币或其他测试收益 | 套件验证 + **负责人真机人工验收确认** | **PASS** | 未观察到重复收益或异常状态 |
| 11 | 损坏槽及写入故障恢复 | 受控故障注入（`FaultInjectingFilePort` 叠加于真实 `WeChatFilePort`） | **PASS** | `T04-CORRUPT`（9ms）与 `T05-FAULTS`（53ms）真机全 PASS |
| 12 | 已确认版本不静默回退（R5-01） | Astra FINAL 独立验证关闭 + 真机强退/套件无异常 | **PASS** | 单调保护闭环无回退 |
| 13 | 无法取得原待保存状态时不伪造默认恢复（R5-02） | Astra FINAL 双 Profile 独立验证关闭 + 真机兼容 | **PASS** | 严格保留技术边界：从未成功持久化且已丢失的内存数据不保证恢复，且绝不用默认状态冒充成功恢复 |
