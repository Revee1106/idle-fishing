# GATE-01 联合验收判定报告（T01～T13，Phase 2 更新）

- **冻结候选**：`candidate/fe-000-rework08` @ `ff6941f013fefd385c904920d69c1b12d43742c6`
- **Astra 最终独立复验**：`PASS`（已归档至 `archive/20261128-rework08-astra-final` @ `a039ade9472a9097ba24c3871f85035f5203f65c`，76/76 证据匹配）
- **正式小游戏 AppID**：`wxe5a726b21f022962`（CLI 权限校验与预览打包通过）
- **Phase 1 历史报告保留**：`history/phase1-blocked/ACCEPTANCE_REPORT.md`
- **GATE-01 本次总判定**：**`BLOCKED`（微信 CLI 导入、真 AppID 权限核验、编译与预览二维码已打通；尚待负责人完成开发者工具界面确认与手机真机实测，未宣布 GATE-01 正式通过）**

## 1. T01～T13 六层证据追溯矩阵

> 层级定义：**L1** 代码/Node/Mock；**L2** Chrome Web 真实运行；**L3** 微信静态审计与独立构建；**L4-CLI** 微信开发者工具 CLI 导入/真 AppID 权限/编译打包；**L4-Sim** 开发者工具模拟器实视与 Console 核验；**L5** 微信真机实测；**L6** 微信真实激励广告。

| 用例 | 验收内容 | L1 代码/Node/Mock | L2 Chrome Web | L3 微信静态审计 | L4-CLI 工具编译/真 AppID | L4-Sim 模拟器实视 | L5 微信真机 | L6 真实广告 | **当前最终判定** | 关键证据 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **T01** | Cocos 3.8.8 最小微信小游戏工程可在开发者工具与真机正常启动 | N/A | PASS | **PASS**（41/41 零漂移，10/10 审计） | **PASS**（真 AppID `wxe5a726b21f022962` CLI `open` + `preview` 编译成功，总包 2.0 MB） | **NOT_RUN**（项目已打开，待负责人目视确认 Boot 与 Console 无报错） | **NOT_RUN**（预览码已生成，待手机扫码） | N/A | **BLOCKED**（待 L4-Sim 与 L5 真机启动确认） | `06-wechat-cli-open.log`、`07-wechat-cli-preview.log`、`wechat-preview-qr.png` |
| **T02** | 共享 TS 规则在 Node 与 Cocos 两端执行结果一致（含 `BigInt`） | **PASS**（82/82、`typecheck:cocos` 0 错） | **PASS**（7/7 × 2 Profile） | **PASS** | **PASS**（共享核心编入真 AppID 预览包） | **NOT_RUN**（待点 `1. Verify Shared Core`） | **NOT_RUN**（待真机核对 7/7 与黄金哈希） | N/A | **BLOCKED**（Node+Web 已 PASS；待微信运行时复核） | `01-build-cocos-core.log`、`07-wechat-cli-preview.log` |
| **T03** | 确定性 PRNG 与固定种子黄金快照完全一致 | **PASS**（82/82、`test:perf` 5/5，黄金 SHA-256 `0be078f1...ac0ae69f`） | **PASS**（单次===分片===黄金哈希） | **PASS** | **PASS** | **NOT_RUN** | **NOT_RUN**（随 T06 真机二次核对同一哈希） | N/A | **PASS**（跨端确定性闭环已成；真机将随 T06 顺带复验） | Astra FINAL `ACCEPTANCE_CHECKLIST.md` |
| **T04** | 微信本地文件读写与三槽存档正常读写与恢复 | **PASS**（36/36 含 8 `[MOCK-WX]`） | **PASS**（40/40 × 2 + 双标签竞争 × 2） | **PASS** | **PASS** | **NOT_RUN**（待点 `1. FS & 3-Slot Faults`） | **NOT_RUN**（待真机真实 `wx.getFileSystemManager()` 实测） | N/A | **BLOCKED** | `PLATFORM_TEST_REPORT.md` |
| **T05** | 存档故障注入（写入中断/损坏槽/强退/首次建档跨刷新）恢复验证 | **PASS**（R5-01/02/03 全部关闭） | **PASS**（40/40 × 2） | **PASS**（生产 14 键只读契约） | **PASS** | **NOT_RUN** | **NOT_RUN**（待真机跑故障注入套与真实强退重启） | N/A | **BLOCKED** | Astra FINAL `REVIEW_REPORT.md`、`PLATFORM_TEST_REPORT.md` |
| **T06** | 24 小时离线推进性能测试（含分片耗时、帧阻塞、内存与黄金一致性） | **PASS**（Node ~40–55ms） | **PASS**（Chrome ~42–54ms，单片最大 ~1.7–1.8ms，`rafMax` 16.8ms） | **PASS** | **PASS** | **NOT_RUN** | **NOT_RUN**（待手机点 `2. Run 24h Offline Perf` 采集真机实测值） | N/A | **BLOCKED** | `DEVICE_PERFORMANCE_REPORT.md` |
| **T07** | 存档版本号校验与旧版本迁移（v1→v2 及 `358b111` 真实旧档夹具） | **PASS**（`legacy-358b111-saves.json` 169,730 B，36/36 PASS） | **PASS**（Chrome E2E） | **PASS** | **PASS** | **NOT_RUN**（随 Page 2 FS 套复跑） | **NOT_RUN**（随真机 FS 套复跑） | N/A | **PASS**（迁移契约与历史夹具已独立闭环） | REWORK-08 / Astra FINAL 证据 |
| **T08** | 生命周期与时间防作弊（`onShow`/`onHide`/锁屏/强退重启/时间回退/不重复收益） | **PASS**（Node + `[MOCK-WX]`） | **PASS**（Chrome 40/40 × 2） | **PASS** | **PASS** | **NOT_RUN** | **NOT_RUN**（待真机实测切前后台/锁屏/退出60s/强杀/系统时间回拨1h） | N/A | **BLOCKED** | `PLATFORM_TEST_REPORT.md`、`MANUAL_OPERATIONS.md` |
| **T09** | 激励视频广告适配器及真实广告闭环 | **PASS**（适配器 + 5 态 Stub + 去重） | **PASS**（5 态 Stub + 去重） | **PASS** | **PASS** | **NOT_RUN**（Stub 部分） | **NOT_RUN**（Stub 部分） | **BLOCKED**（负责人确认本轮暂不要求真实广告验收，严禁标 PASS） | **BLOCKED**（适配器与 Stub 已 PASS；真实广告依负责人范围保持 BLOCKED） | `ISSUE_REPORT.md` B4 |
| **T10** | 资源加载与微信分包（`spike-pack` manifest + icon）加载验证 | **PASS** | **PASS**（Chrome bundle 加载） | **PASS**（10/10 审计，7 文件 2,597 B） | **PASS**（微信服务端实测打包 `/subpackages/spike-pack/` = `2,352 B`） | **NOT_RUN**（待点 `3. Load Subpackage (T10)`） | **NOT_RUN**（待真机加载并显示 64×64 图标） | N/A | **BLOCKED**（微信分包打包已实证通过，待真机动态加载确认） | `wechat-preview-info.json`、`wechat-runtime-appid-audit.json` |
| **T11** | Code First UI 最小页面闭环（双页/按钮/列表/弹窗/Tween/竖屏适配） | **PASS** | **PASS**（40/40 × 2，0 console/pageErr） | **PASS** | **PASS** | **NOT_RUN**（待目视模拟器界面与弹窗） | **NOT_RUN**（待手机竖屏适配与交互截屏） | N/A | **BLOCKED** | `MANUAL_OPERATIONS.md` |
| **T12** | 可重复构建与版本固化流程（Web + 微信构建与 CLI 预览链路） | **PASS** | **PASS**（Web 36 文件复现） | **PASS**（WeChat 41/41 SHA-256 零漂移） | **PASS**（CLI 登录、`open`、真 AppID `preview` 全链路实测 RC=0） | N/A | N/A | N/A | **PASS**（构建与微信 CLI 打包预览链路已 100% 闭环） | `02-build-wechat.log`、`wechat-build-parity.json`、`05..07-wechat-cli-*.log` |
| **T13** | AI 缺陷修复与回归验证闭环 | **PASS** | **PASS** | **PASS** | N/A | N/A | N/A | N/A | **PASS** | `archive/20261128-rework08-astra-final` @ `a039ade9` |

## 2. 汇总统计

| 状态 | 数量 | 用例 | 较 Phase 1 变化 |
| --- | ---: | --- | --- |
| **PASS** | 4 | `T03`、`T07`、`T12`、`T13` | `T12` 补齐微信 CLI 导入与真 AppID 预览打包全链路实证 |
| **BLOCKED** | 9 | `T01`、`T02`、`T04`、`T05`、`T06`、`T08`、`T09`、`T10`、`T11` | B1/B2 阻塞已全部清除，`T01`/`T10` 等 **L4-CLI** 已升级为 `PASS`；仅剩开发者工具界面目视确认（L4-Sim）与手机真机实测（L5）即可推进 8 项收口（`T09` 真实广告按指示保持 `BLOCKED`） |
| **FAIL** | 0 | 无 | 微信真实编译打包链路零错误、零平台缺陷 |

## 3. 门禁结论

- **当前不可宣布 GATE-01 正式通过**：仍需负责人扫码完成真机实测并回传结果（约 5–8 分钟，预览二维码与已打开的开发者工具均已就绪）。
- 手机实测全部回传并核验无真实平台缺陷后，若仅剩 `T09` 真实激励广告为 `BLOCKED`，即可由负责人依据设计文档 14 作出**有条件批准核心研发（BE-001/FE-001）**或完整放行的正式门禁裁决。
