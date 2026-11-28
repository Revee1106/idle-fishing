# GATE-01 联合验收判定报告（T01～T13，Phase 3 真机实测更新）

- **冻结候选**：`candidate/fe-000-rework08` @ `ff6941f013fefd385c904920d69c1b12d43742c6`
- **Astra 最终独立复验**：`PASS`（归档 `archive/20261128-rework08-astra-final` @ `a039ade9472a9097ba24c3871f85035f5203f65c`，76/76 证据匹配）
- **正式小游戏 AppID**：`wxe5a726b21f022962`（`compileType=game`）
- **真机实测设备**：`HUAWEI-PLA-AL10`（arm64 / Android 12 API 31 / 微信 `8.0.80` / 基础库 `3.18.1 [1681]` / 竖屏 `720×1551`，真机调试 Wi-Fi 已连接）
- **历史报告完整保留**：`history/phase1-blocked/`（9 文件）与 `history/phase2-cli-ready/`（9 文件）均原样未改。
- **GATE-01 本次总判定**：**`BLOCKED`（9/13 项已实证 PASS，零 FAIL；仅剩 T04/T05/T08 的人工冷重启/强退/系统时间回拨 5 项观察待负责人文字/日志确认，以及按范围延后的 T09 真实广告保持 BLOCKED；未宣布正式通过，交由负责人裁决）**

## 1. T01～T13 六层证据追溯矩阵

> 层级定义：**L1** 代码/Node/Mock；**L2** Chrome Web；**L3** 微信静态审计；**L4-CLI** 工具 CLI 编译/真 AppID 预览；**L5** 真机实测（`HUAWEI-PLA-AL10` `WECHAT_DEVICE`）；**L6** 微信真实广告。

| 用例 | 验收内容 | L1 代码/Node/Mock | L2 Chrome Web | L3 微信静态审计 | L4-CLI 真 AppID 编译 | L5 真机实测（`HUAWEI-PLA-AL10`） | L6 真实广告 | **当前最终判定** | 关键证据 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **T01** | Cocos 3.8.8 最小微信小游戏工程可在开发者工具与真机正常启动 | N/A | PASS | **PASS**（41/41 零漂移，10/10） | **PASS**（`open` + `preview` 2.0 MB） | **PASS**（`HUAWEI-PLA-AL10` 真机调试启动 Boot、竖屏 `720×1551` 正常渲染，业务脚本 0 报错） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg`、`04-devtools-remote-debug-console-huawei-pla-al10.png`、`07-wechat-cli-preview.log` |
| **T02** | 共享 TS 规则在 Node 与 Cocos 两端执行结果一致（含 `BigInt`） | **PASS**（82/82、`typecheck:cocos` 0 错） | **PASS**（7/7 × 2） | **PASS** | **PASS** | **PASS**（`Shared Core (WECHAT_DEVICE): 7/7 PASS`，`T02-BIGINT` 0ms、`T02-MATH` 0ms、`T02-SHA256` 0ms，`1h` 哈希 `8a882ec894b37d2b8eeb0f3941f79a53...` 与 Node 黄金完全一致） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg`、`device-run-summary.json` |
| **T03** | 确定性 PRNG 与固定种子黄金快照完全一致 | **PASS**（82/82、`test:perf` 5/5） | **PASS** | **PASS** | **PASS** | **PASS**（`T03-RNG01` 0ms、`T03-RNG02/03` 2ms、`T03-ADVANCE` 22ms，且 24h 哈希 `2df326180ed98c4282fcfd921d328fc0...` 与 Node 逐位一致） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg`、`02-device-page1-24h-perf-59ms.jpg` |
| **T04** | 微信本地文件读写与三槽存档正常读写与恢复 | **PASS**（36/36 含 8 `[MOCK-WX]`） | **PASS**（40/40 × 2 + 双标签竞争） | **PASS** | **PASS** | **PARTIAL-PASS（应用内 6/6 全 PASS，待补人工冷重启确认）**：`FS-CRUD` 4ms、`T04-ROTATE` 49ms（3槽5次提交 `rev=5, gold=217`）、`T04-CORRUPT` 9ms、`FS-SIZE-PROBE` 6ms（64KB/256KB）、`FS-BG-RECOVERY` 21ms 全在真实 `WECHAT_FS` 通过；尚待负责人确认手动关闭重进后跨进程恢复结果 | N/A | **BLOCKED**（真机 `WECHAT_FS` 套件已 PASS；待负责人回传冷重启 1 句确认即可转 PASS） | `evidence/device/03-device-page2-platform-fs-subpack.jpg` |
| **T05** | 存档故障注入与恢复验证 | **PASS**（R5-01/02/03 关闭） | **PASS**（40/40 × 2） | **PASS** | **PASS** | **PARTIAL-PASS（受控故障注入 PASS，待补真实强退重启确认）**：`T05-FAULTS [WECHAT_DEVICE]` PASS（53ms：Pre-write/Partial/Unknown-slot/Post-write throw 在真实 `WECHAT_FS` 全通过）；尚待负责人确认手动上划强杀重启结果 | N/A | **BLOCKED**（受控故障注入已真机 PASS；待负责人回传真实强退重启确认即可转 PASS） | `evidence/device/03-device-page2-platform-fs-subpack.jpg` |
| **T06** | 24 小时离线推进性能测试 | **PASS**（Node ~40–55ms） | **PASS**（Chrome ~42–54ms，单片 max ~1.8ms） | **PASS** | **PASS** | **PASS**：`HUAWEI-PLA-AL10` 实测单次 **`59ms`**、分片 **`56ms`**（`60` 片，单片最大 **`2ms`**，平均 **`0.933ms`**，`Nodes=14935, Cycles=2929, Gold=85366`，`Single === Sliced: true`，SHA-256 `2df326180ed98c4282fcfd921d328fc0...` 与 Node 精确一致；`Mem: unavailable_in_runtime` 已如实记录） | N/A | **PASS**（真机性能远优于单帧 16.6ms；正式阈值由负责人拍板） | `evidence/device/02-device-page1-24h-perf-59ms.jpg`、`DEVICE_PERFORMANCE_REPORT.md` |
| **T07** | 存档版本号校验与旧版本迁移 | **PASS**（`legacy-358b111-saves.json` 36/36） | **PASS** | **PASS** | **PASS** | **PASS**（`T07-MIGRATE [WECHAT_DEVICE]` PASS 1ms，`v1->v2 IDLE & PREPARING ok; bad v1 rejected`） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg` |
| **T08** | 生命周期与时间防作弊 | **PASS** | **PASS**（40/40 × 2） | **PASS** | **PASS** | **PARTIAL-PASS（应用内套 PASS + 控制台观测真实前后台事件，待补锁屏/60s离线/时间回拨确认）**：`T08-MONO-PROBE` PASS（1ms，实证 Android `wx.getPerformance` 为微秒级 epoch 且 `us->ms` 换算正常）、`T08-LIFECYCLE-CLOCK` PASS（2ms）；Remote Debug Console 已记录真实 `onAppEnterBackground` / `onAppEnterForeground`；尚待负责人确认手动锁屏/退60s/强退/系统时间回拨1h 观察结果 | N/A | **BLOCKED**（待负责人回传步骤 6–10 实测确认即可转 PASS） | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、`04-devtools-remote-debug-console-huawei-pla-al10.png` |
| **T09** | 激励视频广告适配器及真实广告闭环 | **PASS**（Stub 5 态 + 去重） | **PASS** | **PASS** | **PASS** | **PASS（仅 Stub）**：`T09-AD-STUB-5 [WECHAT_DEVICE]` PASS（0ms，5/5 用例通过，0 业务态篡改）；`T09-REAL-AD` 显示 `BLOCKED` | **BLOCKED**（按负责人指示暂不要求真实广告，严禁标 PASS） | **BLOCKED**（适配器与 Stub 已真机 PASS；真实广告依范围保持 BLOCKED） | `evidence/device/03-device-page2-platform-fs-subpack.jpg` |
| **T10** | 资源加载与微信分包（`spike-pack`）加载验证 | **PASS** | **PASS** | **PASS**（10/10） | **PASS**（微信打包 `2,352 B`） | **PASS**（真机 `Subpack: LOADED` 绿胶囊 + Page 2 左上角 64×64 绿黄菱形分包图标实际渲染，`Executed 11 platform checks`） | N/A | **PASS** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、`wechat-preview-info.json` |
| **T11** | Code First UI 最小页面闭环 | **PASS** | **PASS**（40/40 × 2） | **PASS** | **PASS** | **PASS**（真机 `720×1551` 竖屏适配完整，Page 1/Page 2 双页切换、动态按钮、ScrollView 列表、徽章/分包图片、绿点 Tween 均实拍可见无错位） | N/A | **PASS** | `evidence/device/01..03*.jpg` |
| **T12** | 可重复构建与版本固化流程 | **PASS** | **PASS** | **PASS**（41/41 零漂移） | **PASS**（CLI 登录/`open`/`preview` 全通） | N/A | N/A | **PASS** | `02-build-wechat.log`、`wechat-build-parity.json`、`05..07-wechat-cli-*.log` |
| **T13** | AI 缺陷修复与回归验证闭环 | **PASS** | **PASS** | **PASS** | N/A | N/A | N/A | **PASS** | `archive/20261128-rework08-astra-final` @ `a039ade9` |

## 2. 汇总统计

| 状态 | 数量 | 用例清单 |
| --- | ---: | --- |
| **PASS** | **9** | `T01`、`T02`、`T03`、`T06`、`T07`、`T10`、`T11`、`T12`、`T13` |
| **BLOCKED（待补人工确认）** | **3** | `T04`、`T05`、`T08`（真机应用内实测套件均已全绿 PASS，仅待负责人回传手动步骤 6–10 冷重启/强退/时间回拨确认） |
| **BLOCKED（按范围延后）** | **1** | `T09`（真机 Stub 已 PASS；真实激励广告按指示保持 `BLOCKED`，不标 `PASS`） |
| **FAIL** | **0** | **无**（零代码、零构建、零真机平台缺陷） |
