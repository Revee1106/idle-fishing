# GATE-01 联合验收判定报告（T01～T13）

- **冻结候选**：`candidate/fe-000-rework08` @ `ff6941f013fefd385c904920d69c1b12d43742c6`
- **父提交**：`8458cb34362cf3a207eed963355cdfcd6ba36ea7`（REWORK-07）
- **Astra 最终独立复验**：`PASS`（已归档至 `archive/20261128-rework08-astra-final` @ `a039ade9472a9097ba24c3871f85035f5203f65c`，76/76 证据清单匹配）
- **GATE-01 本次总判定**：**`BLOCKED`（尚未满足正式通过条件，未宣布通过）**

> **判定说明**：代码级自动化、Chrome 真实 Web 运行与并发竞争、以及独立微信构建与 10/10 静态审计已全部取得可信独立证据且零失败；但微信开发者工具运行、真实微信小游戏 AppID 环境下的真机运行/存档生命周期/真机 24h 性能以及真实激励广告尚未完成，故核心真实平台项（T01、T04、T05、T06、T08、T09、T10、T11）保持 `BLOCKED`。本报告严格区分六个证据层级，不以代码/Web/静态审计或游客号结果替代真实微信小游戏与真机验收。

## 1. T01～T13 分层证据与验收状态总表

> 列定义：**L1** 代码级自动化（Node/Mock-WX/Vitest）；**L2** Chrome Web 真实运行；**L3** 微信静态审计与构建一致性；**L4** 微信开发者工具运行；**L5** 微信真机运行；**L6** 微信真实广告。

| 用例 | 验收内容（依据文档 14 / 20） | L1 代码/Node/Mock | L2 Chrome Web 真实运行 | L3 微信构建/静态审计 | L4 微信开发者工具 | L5 微信真机 | L6 真实激励广告 | **当前最终判定** | 关键证据索引 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **T01** | Cocos 3.8.8 最小微信小游戏工程可在开发者工具与真机正常启动 | N/A | PASS（Web 36 文件可启动） | **PASS**（41 文件 2,084,105 B，41/41 SHA-256 一致，10/10 静态审计通过） | **BLOCKED**（服务端口关闭/未登录/缺真 AppID） | **BLOCKED**（待真 AppID 预览/真机调试） | N/A | **BLOCKED** | `evidence/02-build-wechat.log`、`evidence/wechat-build-parity.json`、`evidence/wechat-gate01-audit.json`、`evidence/04-wechat-cli-probe.log` |
| **T02** | 共享 TS 规则在 Node 与 Cocos 两端执行结果一致（含 `BigInt` 路径） | **PASS**（`npm run verify` 82/82、`typecheck:cocos` 0 错） | **PASS**（双 Profile `Shared Core 7/7 PASS`） | **PASS**（共享核心编入 `build/wechatgame`） | **NOT_RUN**（待真 AppID 启动后点击 `1. Verify Shared Core`） | **NOT_RUN**（待真机核对 7/7 与 Node 黄金哈希一致） | N/A | **BLOCKED**（Node+Web 已 PASS；微信运行时待实测确认 JS 引擎/BigInt 一致性） | Astra FINAL `REVIEW_REPORT.md`、REWORK-08 `EVIDENCE_MANIFEST.sha256`、`evidence/01-build-cocos-core.log` |
| **T03** | 确定性 PRNG 与固定种子黄金快照完全一致 | **PASS**（`npm run verify` 82/82、`npm run test:perf` 5/5，黄金 Envelope SHA-256 `0be078f13066528fa78973822193d3d156e0777e28c00460448af686ac0ae69f`） | **PASS**（Chrome 24h 单次与分片 SHA-256 与 Node 黄金哈希完全一致） | **PASS**（同一核心构建产物） | **NOT_RUN**（待 DevTools 核对同哈希） | **NOT_RUN**（待真机核对同哈希） | N/A | **PASS**（算法与跨端 Node/Web 黄金快照确定性已充分闭环；真机将随 T06 复核同一 SHA-256） | Astra FINAL `ACCEPTANCE_CHECKLIST.md`、`evidence/01-build-cocos-core.log` |
| **T04** | 微信本地文件读写与三槽存档正常读写与恢复 | **PASS**（Node + 8 项 `[MOCK-WX]`，36/36 `test:frontend` PASS，含 A01–A09） | **PASS**（双 Profile 40/40 × 2 + 双标签并发竞争 PASS × 2） | **PASS**（`WeChatFilePort` 编入产物） | **BLOCKED**（待 DevTools 运行 `1. FS & 3-Slot Faults`） | **BLOCKED**（待真机真实 `wx.getFileSystemManager()` 实测） | N/A | **BLOCKED** | Astra FINAL `REVIEW_REPORT.md`、REWORK-08 证据、`PLATFORM_TEST_REPORT.md` |
| **T05** | 存档故障注入（写入中断/半文件/损坏槽/强退模拟/首次建档跨刷新）恢复验证 | **PASS**（R5-01/R5-02/R5-03 全部关闭，36/36 PASS） | **PASS**（双 Profile 40/40 × 2，含首次建档失败跨刷新保持冻结 `INITIAL_COMMIT_STATE_UNAVAILABLE`） | **PASS**（生产构建无破坏性后门，14 键只读契约） | **BLOCKED** | **BLOCKED**（待真机运行故障注入套与真实强退重启） | N/A | **BLOCKED** | Astra FINAL `REVIEW_REPORT.md`（确认关闭 R5-02）、`PLATFORM_TEST_REPORT.md` |
| **T06** | 24 小时离线推进性能测试（含分片耗时、帧阻塞、内存与黄金一致性） | **PASS**（Node `test:perf` 5/5，单次 ~40–55ms） | **PASS**（Chrome 单次 ~42–54ms，60 分片单片最大 ~1.7–1.8ms，`rafMax` 16.8ms，与黄金哈希一致） | **PASS** | **NOT_RUN** | **BLOCKED**（无真机实测数据；正式性能阈值待实测后由负责人拍板） | N/A | **BLOCKED** | `DEVICE_PERFORMANCE_REPORT.md`、Astra FINAL 证据 |
| **T07** | 存档版本号校验与旧版本迁移（v1→v2 及真实历史 `358b111` 旧档夹具） | **PASS**（`legacy-358b111-saves.json` 169,730 B，SHA-256 `21c750c5c52701d29183c64fe9965798140b18cf4df4c69c32ddb2d3159e0258`，36/36 PASS） | **PASS**（Chrome E2E 验证旧档读取、迁移、高版本拒绝不覆盖） | **PASS** | **NOT_RUN**（随 `1. FS & 3-Slot Faults` 在 DevTools 复跑） | **NOT_RUN**（随真机套复跑） | N/A | **PASS**（迁移逻辑、协议与真实旧档夹具已独立验证；真机随 T04/T05 复跑） | REWORK-08 & Astra FINAL 证据（确认旧档夹具与校验通过） |
| **T08** | 生命周期与时间防作弊（`onShow`/`onHide`/锁屏/强退重启/系统时间回退/不重复收益） | **PASS**（Node + `[MOCK-WX]` 36/36 PASS） | **PASS**（Chrome 双 Profile 40/40 × 2，含时间回退、截止保护、不重复加币） | **PASS** | **BLOCKED** | **BLOCKED**（需真机实测切前后台、锁屏恢复、强退重启与改系统时间回退） | N/A | **BLOCKED** | `PLATFORM_TEST_REPORT.md`、Astra FINAL 证据 |
| **T09** | 激励视频广告适配器及真实广告闭环（加载/完播/早退/失败/去重/发奖） | **PASS**（适配器 + 5 态 Stub + 回调去重，36/36 PASS） | **PASS**（Chrome E2E 验证 5 态 Stub 与去重） | **PASS** | **NOT_RUN**（Stub 部分待跑） | **NOT_RUN**（Stub 部分待跑） | **BLOCKED**（无真实 `adUnitId` 与流量主资格） | **BLOCKED**（适配器与 Stub 已 PASS；真实广告阻塞，可依文档 14 由负责人决定是否延后） | `ISSUE_REPORT.md`（B4）、`ENVIRONMENT_REPORT.md` |
| **T10** | 资源加载与微信分包（`spike-pack` manifest + icon）加载验证 | **PASS**（构建脚本与契约校验通过） | **PASS**（Chrome Web `assetManager.loadBundle('spike-pack')` PASS） | **PASS**（`game.json` & `settings.json` 注册 + 7 文件 2,597 B 静态审计 10/10 PASS） | **BLOCKED**（待 DevTools 点击 `3. Load Subpackage (T10)`） | **BLOCKED**（待真机加载 `spike-pack` 并渲染 64×64 图标） | N/A | **BLOCKED** | `evidence/wechat-gate01-audit.json`、`evidence/03-wechat-audit.log` |
| **T11** | Code First UI 最小页面闭环（双页切换/动态按钮/列表/弹窗/Tween 动画/竖屏适配） | **PASS**（TS 编译零错） | **PASS**（Chrome 双 Profile 40/40 × 2，零 `consoleErr`/`pageErr`） | **PASS** | **BLOCKED**（待 DevTools 实视渲染与交互） | **BLOCKED**（待真机竖屏适配与交互截屏） | N/A | **BLOCKED** | `PLATFORM_TEST_REPORT.md`、Astra FINAL 证据 |
| **T12** | 可重复构建与版本固化流程（Web + 微信构建产物哈希可重现） | **PASS**（`build:cocos` 退出码 0） | **PASS**（Astra 独立复现 Web 36 文件 2,155,240 B） | **PASS**（GATE-01 独立全新构建 WeChat 41 文件 2,084,105 B，与 REWORK-08 **41/41 逐文件 SHA-256 完全一致**，工具版本全部锁定） | **BLOCKED**（CLI 自动化导入/预览链路因服务端口关闭尚未跑通） | N/A | N/A | **PASS**（可重复构建本身已跨三次独立环境 100% 字节级复现；微信 CLI 端口启用后可补跑自动化预览链） | `evidence/01-build-cocos-core.log`、`evidence/02-build-wechat.log`、`evidence/wechat-build-parity.json` |
| **T13** | AI 缺陷修复与回归验证闭环（发现→定位→最小修复→独立复审关闭） | **PASS**（REWORK-01～08 + Astra FINAL 全程独立闭环，零受保护后端文件漂移） | **PASS**（Astra 两轮独立反例→修复→两套全新 Chrome Profile 独立复验 PASS） | **PASS**（全套清单与远程归档完整可追溯） | N/A | N/A | N/A | **PASS** | `archive/20261128-rework08-astra-final` @ `a039ade9472a9097ba24c3871f85035f5203f65c` |

## 2. 汇总统计

| 状态 | 数量 | 用例清单 |
| --- | --- | --- |
| **PASS** | 4 | `T03`、`T07`、`T12`、`T13`（注：`T03`/`T07` 将在真机执行 `T04`/`T06` 时顺带复核微信运行时一致性） |
| **BLOCKED** | 9 | `T01`、`T02`（微信运行时待复核）、`T04`、`T05`、`T06`、`T08`、`T09`（真实广告）、`T10`、`T11` |
| **FAIL** | 0 | 无（未发现代码或构建缺陷） |
| **NOT_RUN（独立项）** | 0 | （未执行的子层均已明确归入对应 `BLOCKED` 项的 L4/L5/L6 列） |

## 3. 门禁结论与下一阶段建议

1. **当前不可宣布 GATE-01 通过**：微信开发者工具运行、真实小游戏 AppID 下的真机启动/存档/生命周期/24h 离线性能/分包/UI 验证均处于 `BLOCKED`。
2. **建议立即动作**：负责人按 [MANUAL_OPERATIONS.md](MANUAL_OPERATIONS.md) 一次性完成微信开发者工具扫码登录、开启服务端口、提供真实小游戏 AppID 及真机预览/测试；完成后由 AI 补齐 L4/L5 实测证据并更新本报告。
3. **关于 T09 真实激励广告（依据设计文档 14）**：若在完成 T01/T02/T04/T05/T06/T08/T10/T11 真实平台验证后，仍仅剩 T09 真实激励广告因暂无流量主/广告位资格而处于 `BLOCKED`，届时可向负责人申请**有条件放行与广告无关的核心研发（BE-001/FE-001）**，但 T09 真实广告状态仍保持 `BLOCKED`，不得解释为真实广告已通过。
