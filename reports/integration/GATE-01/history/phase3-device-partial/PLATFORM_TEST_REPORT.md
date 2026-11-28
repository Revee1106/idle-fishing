# GATE-01 微信构建、CLI 编译预览及真机平台验证报告（Phase 3 真机实测更新）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式小游戏 AppID**：`wxe5a726b21f022962`（隔离运行目录 `E:\idle-fishing-gate01-wx-runtime`，冻结候选工作区零修改）
- **历史报告保留**：`history/phase1-blocked/PLATFORM_TEST_REPORT.md`、`history/phase2-cli-ready/PLATFORM_TEST_REPORT.md`

## 1. 独立构建与 CLI 编译预览汇总（均 PASS）

- Phase 1 独立构建：41 文件 / `2,084,105 B`，与 REWORK-08 **41/41 逐文件 SHA-256 零差异**，10/10 静态审计 PASS。
- Phase 2 CLI 实测：`islogin=true`、`open` PASS、`preview` PASS（微信服务端打包 `TOTAL 2,106,801 B (2.0 MB)` = 主包 `2,104,449 B` + 分包 `/subpackages/spike-pack/ 2,352 B`）。

## 2. 真机运行环境实测记录（来自真机调试面板截图 `evidence/device/04-devtools-remote-debug-console-huawei-pla-al10.png`）

| 字段 | 真机实测值 |
| --- | --- |
| 设备型号 | `HUAWEI-PLA-AL10`（`PLA-AL10 arm64`） |
| 操作系统 | Android API `31`（Android 12） |
| 微信客户端版本 | `8.0.80` |
| 微信基础库版本 | `3.18.1 [1681]` |
| 真机分辨率 / 方向 | `720×1551`（`PORTRAIT, scale=1`） |
| 调试连接方式 | 真机调试（Wi-Fi，RTT `513ms`，服务状态正常，流量 `2 MB`） |
| 正式小游戏 AppID | `wxe5a726b21f022962` |
| 业务脚本 Console 报错数 | **0**（注：Console 中 3 条红色日志均为微信基础库 `WAGame.js:1` 内部 `[wxapplib] [common reportUserBehavior] handleAction {"errMsg":"reportUserBehavior:ok",...}` 遥测输出，非项目脚本异常） |

## 3. 真机应用内全套验证实测结果（截图 `evidence/device/01..03*.jpg`）

### A. Page 1 共享核心（`01-device-page1-shared-core-7of7.jpg`）
- `Shared Core (WECHAT_DEVICE): 7/7 PASS`（`1h Cycles: 110 | Attempts: 111 | Gold(Nat): 3116`，`BigInt(>2^53): 13580246791358024679135802467900`，`1h State SHA-256: 8a882ec894b37d2b8eeb0f3941f79a53...`，与 Node 黄金完全一致）。
- 逐项：`T02-SHA256` (0ms)、`T03-RNG01` (0ms)、`T03-RNG02/03` (2ms)、`T02-BIGINT` (0ms)、`T02-MATH` (0ms)、`T03-ADVANCE` (22ms)、`T07-MIGRATE` (1ms) 全部 **PASS**。

### B. Page 2 真机文件系统、三槽故障注入、生命周期/时钟、Stub 广告与分包（`03-device-page2-platform-fs-subpack.jpg`）
- 四胶囊全绿：**`FS/Save: 6/6 OK`**、**`Life/Clock: PASS`**、**`Ad Stub: STUB OK`**、**`Subpack: LOADED`**（64×64 绿黄菱形图标成功渲染，共执行 `11` 项平台检查）：
  1. `FS-CRUD [WECHAT_DEVICE]` — **PASS**（`4ms`，真实 `WECHAT_FS` CRUD + 幂等删除 + 路径穿越防护）
  2. `T04-ROTATE [WECHAT_DEVICE]` — **PASS**（`49ms`，3 槽轮转 5 次提交，加载 `rev=5, gold=217`）
  3. `T04-CORRUPT [WECHAT_DEVICE]` — **PASS**（`9ms`，单槽损坏恢复 `rev=5`；全损返回 `CORRUPT` 失败关闭）
  4. `T05-FAULTS [WECHAT_DEVICE]` — **PASS**（`53ms`，受控故障注入叠加于真实 `WECHAT_FS`：Pre-write=FAILED、Partial=recovered rev 1、Unknown-slot=UNCERTAIN(0 writes)、Post-write throw=claimed rev 2 once）
  5. `FS-SIZE-PROBE [WECHAT_DEVICE]` — **PASS**（`6ms`，64KB & 256KB 写入回读并清理，真实 `WECHAT_FS`）
  6. `FS-BG-RECOVERY [WECHAT_DEVICE]` — **PASS**（`21ms`，HIDE 回调写入 `rev=2` 到 `WECHAT_FS` 并同进程恢复 `deadlineMs=1700028800000`）
  7. `T08-MONO-PROBE [WECHAT_DEVICE]` — **PASS**（`1ms`，`source=wx.getPerformance(heuristic:us->ms,unverified_on_device), wall=1795873298807, mono=1795873298808` — **真机实证关键发现**：华为 Android 微信 8.0.80 / 基础库 3.18.1 上 `wx.getPerformance().now()` 确为微秒级 epoch 时间戳，`/1000` 启发式换算准确落到与 `wall` 仅差 1ms 的毫秒值；因其与 epoch 对齐，需在手动系统时间回拨测试中重点确认回退防护表现）
  8. `T08-LIFECYCLE-CLOCK [WECHAT_DEVICE]` — **PASS**（`2ms`，事件派发/去重/退订/隔离、无单调时钟冻结、回退与恢复、+48h 钳制到 8h 均通过）
  9. `T09-AD-STUB-5 [WECHAT_DEVICE]` — **PASS**（`0ms`，5/5 Stub 用例通过，acks=2, ignoredDuplicates=2, 0 业务态篡改）
  10. `T09-REAL-AD [WECHAT_DEVICE]` — **BLOCKED**（按范围不标 PASS）
  11. `T10-SUBPACK [WECHAT_DEVICE]` — **PASS**（`Subpack: LOADED` + 图标实拍可见）

## 4. 真机存档与生命周期 13 项逐项状态对照

| # | 验证项 | 实测方式区分 | 当前状态 | 实测证据 / 待确认说明 |
| --- | --- | --- | --- | --- |
| 1 | 首次初始化及正常首次保存 | 真实 `WECHAT_FS` + `wx.onHide` | **PASS（套件） / 待确认实时会话** | `FS-BG-RECOVERY` 在真实 `WECHAT_FS` 通过；Remote Debug Console 已见 `onAppEnterBackground` |
| 2 | 连续保存及 `revision` 单调递增 | 真实 `WECHAT_FS` | **PASS** | `T04-ROTATE` 真实 `WECHAT_FS` 5 次提交轮转 `rev=5, gold=217`（49ms） |
| 3 | 实际微信文件读写、回读与三槽恢复 | 真实 `WECHAT_FS` | **PASS** | `FS-CRUD`（4ms）、`FS-SIZE-PROBE`（64KB/256KB, 6ms）、`T04-ROTATE`（49ms）、`T04-CORRUPT`（9ms）全 PASS |
| 4 | 正常退出小游戏后冷重启恢复 | 真机手动关闭后冷重启 | **待负责人回传确认** | 截图尚未覆盖冷重启后会话恢复记录 |
| 5 | 切换前后台（`wx.onHide` / `wx.onShow`） | 真机真实前后台切换 | **PASS（Console 已观测）** | `04-devtools-remote-debug-console-huawei-pla-al10.png` 明确记录多次 `onAppEnterBackground` 与 `onAppEnterForeground`，无业务异常 |
| 6 | 锁屏及解锁返回 | 真机物理锁屏 15s 后解锁 | **待负责人回传确认** | 请确认锁屏解锁后状态延续、无重复加币 |
| 7 | 强制退出（上划杀进程）后重启 | 真机真实强退（明确区分模拟强退与硬件断电） | **待负责人回传确认** | 请确认强杀重进后已确认存档未丢/未回退 |
| 8 | 正常离线推进 | 退出等 60s 后重进 | **待负责人回传确认** | 请确认冷重启后正常推进 |
| 9 | 系统时间回退及原会话截止保护 | 真机系统时间手动回拨 1 小时 | **待负责人回传确认** | 结合 `T08-MONO-PROBE` 发现，建议回拨 1 小时后确认不倒退游标、不重复加币（测完恢复自动时间） |
| 10 | 不重复产生金币或其他测试收益 | 多次前后台切换/复进 | **待负责人回传确认** | 结合步骤 6–9 一并确认 |
| 11 | 损坏槽及写入故障恢复 | 受控故障注入（`FaultInjectingFilePort` 叠加于真实 `WeChatFilePort`） | **PASS** | `T04-CORRUPT`（9ms）与 `T05-FAULTS`（53ms）在真实 `WECHAT_FS` 全 PASS |
| 12 | 已确认版本不静默回退（R5-01） | 代码/双 Chrome 已由 Astra 关闭 + 真机 `WECHAT_FS` 套件无异常 | **PASS（套件） / 结合步骤 7 复核** | 真实强退重启可顺带二次确认 |
| 13 | 无法取得原待保存状态时不伪造默认恢复（R5-02） | Astra FINAL 独立复验 PASS + 真机无平台兼容异常 | **PASS** | 沿用 Astra FINAL 独立证据且真机 `WECHAT_FS` 协议兼容 |
