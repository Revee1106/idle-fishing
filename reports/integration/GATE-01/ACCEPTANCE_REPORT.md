# GATE-01 联合验收最终判定报告（T01～T13）

- **冻结候选**：`candidate/fe-000-rework08` @ `ff6941f013fefd385c904920d69c1b12d43742c6`
- **Astra 最终独立复验**：`PASS`（`archive/20261128-rework08-astra-final` @ `a039ade9472a9097ba24c3871f85035f5203f65c`，76/76 证据清单通过）
- **正式小游戏 AppID**：`wxe5a726b21f022962`（`compileType=game`）
- **真机实测设备**：`HUAWEI-PLA-AL10`（arm64 / Android 12 API 31 / 微信 `8.0.80` / 基础库 `3.18.1 [1681]` / 竖屏 `720×1551`）
- **历史阶段快照（完整保留未覆盖）**：
  - Phase 1（初始 BLOCKED）：`history/phase1-blocked/ACCEPTANCE_REPORT.md`
  - Phase 2（CLI 编译与预览就绪）：`history/phase2-cli-ready/ACCEPTANCE_REPORT.md`
  - Phase 3（真机 4 截图回填，待补手动确认）：`history/phase3-device-partial/ACCEPTANCE_REPORT.md`
- **GATE-01 最终正式裁决（项目负责人批准）**：**`CONDITIONAL_PASS`**（`12 PASS` / `1 批准延后的 BLOCKED` / `0 FAIL`）

> **关于 T09 真实激励广告的强制声明**：负责人批准 T09 真实激励视频广告延后验收，允许结束 S0 技术验证阶段并后续进入与真实广告无关的核心研发；**T09 真实广告严格维持 `BLOCKED`，不代表真实广告通过，不允许省略后续商业化及发布前的真实广告验证。**

## 1. 负责人真实人工验收确认记录

2026-11-28 21:58，项目负责人在真机 `HUAWEI-PLA-AL10` 上完成步骤 6～10 手动生命周期实测并正式确认如下（如实记录为**负责人真实人工验收确认**，未虚构额外截图、未虚构未采集的精确性能指标）：

1. 正常关闭退出小游戏后冷重进：结果正常，未观察到异常表现。
2. 锁屏及解锁返回：结果正常，未观察到异常表现。
3. 多任务上划强杀重启：结果正常，未观察到异常表现。
4. 系统时间回拨与恢复：结果正常，未观察到异常表现。
5. 点击 24 小时离线计算按钮期间操作体验：实际操作流畅，UI 交互正常。

## 2. T01～T13 最终六层证据追溯矩阵

> 层级定义：**L1** 代码/Node/Mock；**L2** Chrome Web；**L3** 微信静态审计；**L4-CLI** 工具 CLI 导入/真 AppID 编译打包；**L5** 微信真机实测（`HUAWEI-PLA-AL10`，严格区分真机截图/自动化套件实测与负责人人工验收确认）；**L6** 微信真实激励广告。

| 用例 | 验收内容 | L1 代码/Node/Mock | L2 Chrome Web | L3 微信静态审计 | L4-CLI 真 AppID 编译 | L5 真机实测（`HUAWEI-PLA-AL10`） | L6 真实广告 | **最终正式判定** | 关键证据 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **T01** | Cocos 3.8.8 最小微信小游戏工程可在开发者工具与真机正常启动 | N/A | PASS | **PASS**（41/41 零漂移，10/10） | **PASS**（`open` + `preview` 2.0 MB） | **PASS**（真机调试正常启动、竖屏 `720×1551` 完整渲染、业务脚本 0 报错） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg`、`04-devtools-remote-debug-console-huawei-pla-al10.png`、`07-wechat-cli-preview.log` |
| **T02** | 共享 TS 规则在 Node 与 Cocos 两端执行结果一致（含 `BigInt`） | **PASS**（82/82、`typecheck:cocos` 0 错） | **PASS**（7/7 × 2） | **PASS** | **PASS** | **PASS**（真机 `Shared Core (WECHAT_DEVICE): 7/7 PASS`，`T02-BIGINT` 0ms、`T02-MATH` 0ms，`1h` SHA-256 `8a882ec8...` 与 Node 精确一致） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg`、`device-run-summary.json` |
| **T03** | 确定性 PRNG 与固定种子黄金快照完全一致 | **PASS**（82/82、`test:perf` 5/5） | **PASS** | **PASS** | **PASS** | **PASS**（真机 `T03-RNG01` 0ms、`T03-RNG02/03` 2ms、`T03-ADVANCE` 22ms，且 24h 状态 SHA-256 `2df326180ed98c4282fcfd921d328fc0...` 与 Node 精确一致） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg`、`02-device-page1-24h-perf-59ms.jpg` |
| **T04** | 微信本地文件读写与三槽存档正常读写与恢复 | **PASS**（36/36 含 8 `[MOCK-WX]`） | **PASS**（40/40 × 2 + 双标签竞争） | **PASS** | **PASS** | **PASS**（真机实测 `WECHAT_FS` 6/6 全 PASS：`FS-CRUD` 4ms、`T04-ROTATE` 49ms `rev=5/gold=217`、`T04-CORRUPT` 9ms、`FS-SIZE-PROBE` 64KB/256KB 6ms、`FS-BG-RECOVERY` 21ms + **负责人人工确认正常退出冷重进正常**） | N/A | **PASS** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、`PLATFORM_TEST_REPORT.md` |
| **T05** | 存档故障注入与恢复验证 | **PASS**（R5-01/02/03 关闭） | **PASS**（40/40 × 2） | **PASS**（14 键只读契约） | **PASS** | **PASS**（真机 `T05-FAULTS [WECHAT_DEVICE]` 53ms 受控故障注入全 PASS + **负责人人工确认强杀重启正常**；不声称硬件断电原子性） | N/A | **PASS** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、Astra FINAL `REVIEW_REPORT.md` |
| **T06** | 24 小时离线推进性能测试 | **PASS**（Node ~40–55ms） | **PASS**（Chrome ~42–54ms，单片 max ~1.8ms） | **PASS** | **PASS** | **PASS**（真机单次 **`59ms`**、分片 **`56ms`**、`60` 片、最大单片 **`2ms`**、平均 **`0.933ms`**、`14935` 节点、`2929` 循环、`Single === Sliced: true`、与 Node 黄金哈希一致 + **负责人人工确认操作流畅、UI 响应正常**；内存指标 `unavailable_in_runtime` 暂不冻结） | N/A | **PASS** | `evidence/device/02-device-page1-24h-perf-59ms.jpg`、`DEVICE_PERFORMANCE_REPORT.md` |
| **T07** | 存档版本号校验与旧版本迁移 | **PASS**（`legacy-358b111-saves.json` 36/36） | **PASS** | **PASS** | **PASS** | **PASS**（真机 `T07-MIGRATE [WECHAT_DEVICE]` 1ms PASS） | N/A | **PASS** | `evidence/device/01-device-page1-shared-core-7of7.jpg` |
| **T08** | 生命周期与时间防作弊 | **PASS** | **PASS**（40/40 × 2） | **PASS** | **PASS** | **PASS**（真机 `T08-MONO-PROBE` 1ms、`T08-LIFECYCLE-CLOCK` 2ms PASS、Console 实测 `onAppEnterBackground/Foreground` + **负责人人工确认正常退出冷重进、锁屏解锁、强杀重启、系统时间回拨均正常无异常**） | N/A | **PASS** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、`04-devtools-remote-debug-console-huawei-pla-al10.png`、`PLATFORM_TEST_REPORT.md` |
| **T09** | 激励视频广告适配器及真实广告闭环 | **PASS**（Stub 5 态 + 去重） | **PASS** | **PASS** | **PASS** | **PASS（仅 Stub）**：真机 `T09-AD-STUB-5` 0ms PASS；`T09-REAL-AD` 显示 `BLOCKED` | **BLOCKED**（负责人批准延后验收，严禁标 PASS） | **BLOCKED（批准延后）** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、`ISSUE_REPORT.md` B4 |
| **T10** | 资源加载与微信分包（`spike-pack`）加载验证 | **PASS** | **PASS** | **PASS**（10/10） | **PASS**（微信打包 `2,352 B`） | **PASS**（真机 `Subpack: LOADED` + 64×64 分包图标实际渲染） | N/A | **PASS** | `evidence/device/03-device-page2-platform-fs-subpack.jpg`、`wechat-preview-info.json` |
| **T11** | Code First UI 最小页面闭环 | **PASS** | **PASS**（40/40 × 2） | **PASS** | **PASS** | **PASS**（真机 `720×1551` 竖屏布局、双页切换、动态按钮、列表、图片、绿点 Tween 实拍正常 + 负责人确认 UI 交互正常） | N/A | **PASS** | `evidence/device/01..03*.jpg` |
| **T12** | 可重复构建与版本固化流程 | **PASS** | **PASS** | **PASS**（41/41 零漂移） | **PASS**（CLI 登录/`open`/`preview` 全通） | N/A | N/A | **PASS** | `02-build-wechat.log`、`wechat-build-parity.json`、`05..07-wechat-cli-*.log` |
| **T13** | AI 缺陷修复与回归验证闭环 | **PASS** | **PASS** | **PASS** | N/A | N/A | N/A | **PASS** | `archive/20261128-rework08-astra-final` @ `a039ade9` |

## 3. 最终汇总

- **`PASS`**：**12 项**（`T01`、`T02`、`T03`、`T04`、`T05`、`T06`、`T07`、`T08`、`T10`、`T11`、`T12`、`T13`）
- **`BLOCKED`（批准延后）**：**1 项**（`T09` 真实激励视频广告；适配器与 5 态 Stub 已真机 PASS，真实广告仍未验收）
- **`FAIL`**：**0 项**
- **门禁正式结论**：**`GATE-01: CONDITIONAL_PASS`**（允许结束 S0 并进入 S1 核心研发准备，等待正式任务书；不省略后续真实广告验收）。
