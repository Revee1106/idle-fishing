# FE-UI-002-B5-A 交付报告（脱敏版）

- **状态**：`FE_UI_002_B5_A_READY_FOR_OWNER_PREVIEW`（交付即停，等待主控预审及项目负责人真机试玩裁决）
- **规范分支**：`dev/fe-ui-002`
- **固定源码及测试候选**：`b0c2113af2bf3e2b98bad3f39fecf6b252dc7bcc`
- **固定游戏源码候选**：`27b64318e8b81334cc765ee3cf86f17f5e20d645`
- **前序对比基线（B4-R2）**：`dc171782c2bd8671d3c11e39568cfbb5cfb85471`
- **最近核验 `origin/main` HEAD**：`3845f911eab7eb7ee9e1163aa9ce63c12786900e`（`PROJECT_CONTEXT.md` blob `f95ab2efccab49e5ac241b18861012387b353ed5`，`23,462 B`）
- **PM-004 调试手册基线**：分支 `docs/pm-004` 提交 `9f6163c34efd85cb15b7c2715b9fc0207d90de56`，`reports/project-governance/PM-004/DEVELOPMENT_AND_ACCEPTANCE_DEBUGGING.md`（Git blob `68976a78f4947e7de793b4c8edc69597128e2d71`，`8,100 B`，SHA-256 `0fdaa19e1f3406f11b77317df7f525503b727ad6e0bf0f6f2cdd515d19795287`）
- **最新正式授权**：`OWNER-B5-A-PRECHECK-18 / B5-A-AUTH-20`（提交 `e4d8e112b30e1b4f050da5f4b487780ee773e4d1`，唯一父提交 `443ccbcd3d40c21fda45491a4ee8dd31fdcff42e`）
- **综合独立审核**：`UNASSIGNED`（双阶段内部复核不具独立审核效力）
- **交付边界声明**：无需离线包；未启动 B5-B、世界地图改造、R3、综合独审、冻结、合并、tag、真机调试、上传、分发或发布；`BE-010` 继续暂停。

---

## 1. 模型分工与工具链基线

- **宿主与锁定工具链**：Windows 11 Pro x64（新电脑环境），Node.js `v24.20.0`（SHA-256 `5c976096e04e5c2c1f091938926234cc9fbebfe9787ddd149351b3b0ecc707b5`）、npm `11.4.2`、TypeScript `5.9.3`、Cocos Creator `3.8.8`（`180,338,408 B`，SHA-256 `801334988540fa826a3016f21f8b7b039c855238e8f48bfa59b8bae393c11cb5`）、微信开发者工具 `2.02.2612242`（基础库 `3.18.2`）、Python `3.13` / Pillow `12.2.0`。
- **锁定进程包装**：`<RUNS_ROOT>/wrapper/Invoke-ReliableProcess.ps1`（`4,469 B`，SHA-256 `1c594b245e4eef23e526651114e511e3704012d2c993905d472e64cba6af17c6`），调用末尾统一追加 `; exit $LASTEXITCODE`。
- **双阶段模型分工（`ROLE-B5-A-01`）**：
  - `gemini-4-neon-high`：仅负责规划、设计判断、风险分析及静态复核，不操作终端或直接读写文件。
  - `gemini-helium-high`：独占全部实际操作、文件读写、测试/构建/平台验收执行、证据整理及 Git 交付。
- **额度状态**：双阶段选型已核对，额度可用，精确余额 `UNKNOWN`。

---

## 2. 验收矩阵总览（`B5-A-01`～`B5-A-06`）

| 编号 | 结论 | 核心实测指标与脱敏证据 |
|---|---|---|
| `B5-A-01` 收藏双排页签 | **PASS** | 隔离 Web v3 四视口 `overlaps=0`：`320×568` 最小行距 `9.32 css`（`18.64 px`）、`360×640` `10.50 css`（`21.00 px`）、`430×900` `12.54 css`（`25.08 px`）、`390×840` `11.37 css`（`22.74 px`）；全 6 次稀有度循环回到 `稀有:全部`；`430×900` 纪录历史弹窗已核验；微信四预设实机截图均无重叠。证据：`evidence/b5-a/web/web-v3-pass-report.json`、`web_*_collection.png`、`wx_*_collection.png`。 |
| `B5-A-02` 五页全面屏与底栏 | **PASS** | 隔离 Web v3 四视口 × 五页（`home`/`warehouse`/`gear`/`shop`/`collection`）：`maxDriftRenderedPx=0`、全部 `bgCoversCanvas=true`、`hasSkirt=true`；resize 往返 `900 → 568 → 900` `restoreDriftRenderedPx=0`；微信 `430×900` 全页签及 `320×568`/`360×640`/`390×844` 均已逐张人工复核通过。证据：`evidence/b5-a/wx/wx_430x900_*.png`、`wx_*_home.png`。 |
| `B5-A-03` 欢迎简报全屏遮挡与防误触 | **PASS** | 隔离 Web v3 四视口均 `canvasCoversViewport=true`、`coversFullCanvas=true`；正向欢迎明信片及零收益欢迎明信片（`3600ms` 暂停触发）均已核验；边角/`NavBtn_home`/`NavBtn_collection`/拖拽零穿透；`detailZOrderOk=true`、`ackReadOnlyZeroCmd=true`、`manualReopenViaBtnRepOpenPostcardOk=true`。证据：`web_390x840_951x2048ratio_welcome.png`、`web_430x900_confirm_above_welcome.png`、`web_430x900_welcome_zero_reward.png`。 |
| `B5-A-04` 同域存档安全与受保护鱼 | **PASS** | 隔离 Web v3：`SET_FISH_LOCK`（`1,385 ms` 落盘）；受保护鱼单卖取消 `0` 命令、确认 `1` 命令（`1,337 ms`，准确 `+18 金`）；批量全选排除锁定鱼（`7/8`）；UI 删除取消安全（`241 ms`，`READY`）；刷新持久化（`418 → 418`）；历史简报持续阅读 `11,045 ms`（`nextSeq` 保持 `8`、`welcomeVisible=false`）；策略脏态离页安全。微信 `430×900` 删除确认弹窗已实测取消并安全返回首页。证据：`web_430x900_protected_fish_confirm.png`、`wx_430x900_confirm_dialog.png`。 |
| `B5-A-05` 四尺寸/长屏覆盖 | **PASS** | 隔离 Web v3 完整覆盖 `320×568`（DPR 2）、`360×640`（DPR 2）、`430×900`（DPR 2）与 **`390×840`（DPR 2，`0.4643` 精确等比 `951:2048 = 0.4644`）**。微信开发者工具完整覆盖 `320×568`（裁图 `342×608`，`0.5625`）、`360×640`（裁图 `389×691`，`0.5630`）、`430×900`（裁图 `380×794`，`0.4786`）及内置预设 **`iPhone 12/13 (Pro) (390×844 | Dpr:3)`**（裁图 `364×786`，`0.4631`，与 `951:2048` 差异 `0.49%` 且略窄更高；未修改全局 IDE 自定义设备列表）。说明：模拟器截图不等同真机，真机由项目负责人试玩验收。 |
| `B5-A-06` 包体增量与零错性能 | **PASS** | 四目标较 `dc171782` 增量稳定在 `+12,820`～`+12,835 B`（详见第 3 节）。隔离 Web v3：`firstScreenReadyMs=4,006`、`rapid20SwitchMs=1,071`、`unloadMs=23`、`usedJSHeapSize=63,414,730 B`、`networkResponseCount=1,122`（`favicon.ico` 2× `200 image/png 5,342 B`）、**`consoleWarningCount=0`、控制台错误/运行时异常/日志错误/HTTP 错误/网络失败均为 `0`**。微信控制台：**游戏错误 `0`**；另记录 1 条基础库 HarmonyOS `3.7.0` 黄色提示及 1 条 IDE 自定义编译条件红色提示（`[app.json 或自定义编译条件错误] app.json 中未定义自定义编译中指定的启动页面`，仅影响自定义编译条件，游戏正常启动至 `WxV1DevBootEntry STATUS_READY`）。 |

---

## 3. Stage C、`P01`～`P03` 与四目标正式构建校验

- **Stage C（同候选 `b0c2113a`，后续未重跑）**：Cocos 真实类型检查 `274` 文件零错误；前端八组自动化测试 **`90/90 PASS`**。
- **`P01`～`P03` 包装自检（`Invoke-ReliableProcess.ps1`）**：`P01`（stdout，`REAL_EXIT_CODE=0` / PS `0`）、`P02`（stderr，`REAL_EXIT_CODE=0` / PS `0`）、`P03`（预期负向，`REAL_EXIT_CODE=7` / 外层 PS `1`，因未加 `; exit $LASTEXITCODE`，流程偏差已保留）。
- **四目标连续性复核**：`evidence/b5-a/wx/four-targets-continuity.json`（`overall=PASS`，原件 SHA-256 `d7c73832f885ece878d2e47c8a7562f4455bdf6e299c724ed3b622be3b63a774`）。

| 目标 | 文件数 | 总字节 | 较 `dc171782` 增量 | 主包 / 分包(资源) | `bundleDigestSha256` | 正式校验 | 状态说明 |
|---|---:|---:|---:|---|---|---|---|
| `wx-v1-dev`（Run 3） | `592` | `6,755,613 B` | `+12,825 B` | `24 / 2,876,096 B`；分包 `568 / 3,879,517 B` | `3b3d6f0dc10e19c1d24f20ddca814934d83bdc7b823724e2fe2731570b87ac6c` | `17/17 PASS`（`verify-report-r3.json` `645c8344...14c7`） | `ARTIFACT_VERIFIED_WITH_PROCESS_EVIDENCE_GAP`（`B5-A-EG-01`） |
| `web-mobile-fe003-dev` | `587` | `6,834,682 B` | `+12,820 B` | 主包 `587 / 6,834,682 B`（含 `resources 568 / 3,879,517 B`） | `2913f6a91416b8f1b8c6e1a32e5ff67a5d9e71447108977e257314cdcd34a679` | `12/12 PASS`（`5819bd50...62bf`） | 隔离 Web 验收源包 |
| `web-mobile` | `587` | `6,812,905 B` | `+12,821 B` | 主包 `587 / 6,812,905 B`（含 `resources 568 / 3,879,517 B`） | `06baaa97f8d03ef5cf33c547bf80e4998594dd2bcfd32fe1839e87127cd09460` | `12/12 PASS`（`3179cc6c...3f59`） | `PRODUCTION_UNBOUND` |
| `wechatgame` | `599` | `6,744,495 B` | `+12,835 B` | `24 / 2,862,381 B`；分包 `575 / 3,882,114 B` | `5a7589b9d4fb3ce216b7afb7107260fae46c495088892be6eb94c809b1066633` | `13/13 PASS`（`ce417b61...0257`） | `PRODUCTION_UNBOUND` |

---

## 4. 隔离 Web 验收演进与微信 `T1`～`T3-POST` 审计

### 4.1 隔离 Web（`127.0.0.1` + 精确 `GET /favicon.ico` 返回项目源图 `5,342 B`）

| 轮次 | 脚本与报告指纹 | 结论 | 说明 |
|---|---|---|---|
| Web v1（`task-5506`） | `web-v1-fail-report.json`（`38e19410...b35a`） | `FAIL`（保留） | `[320x568] Missing NavBtn_home`（`STDERR 336 B`）。 |
| `diag-v1`（`task-5680`） | `diag-v1-summary.json`（原报告 `b5f27e12...f04f`） | `DIAGNOSTIC_COMPLETED` | 证实纯 A 类外部脚本缺陷：Cocos `3.8.8` SystemJS 构建中 `window.cc.UITransform === undefined`，`getComponent('cc.UITransform')` 正常命中。 |
| Web v2（`task-5725`） | `web-v2-fail-summary.json`（原报告 `9a4ffe96...f987`） | `FAIL`（保留） | 于 L851 断言 `Locking selected fish must dispatch 1 command` 失败（`STDERR 377 B`）。 |
| `debug-r1`（`task-5843`） | `debug-r1-summary.json`（原报告 `0cb6712f...dc07`） | `PASS`（二级预算 `1/3` 已关闭） | 证实纯二级异步时序缺陷：IndexedDB 锁期间 `commandInFlight=true` 持续 `156`–`1,388 ms`，`SET_FISH_LOCK` 于 `1,492 ms` 落盘，`SELL_FISH` 于 `1,402 ms` 落盘，3 项负向对照 `PASS`。 |
| **Web v3（`task-5870`）** | `web-v3-pass-report.json`（`0928b48e...85b8`） | **`PASS`**（唯一 `1/1`） | `PID=30884`、`ELAPSED_MS=110,879`、`REAL_EXIT_CODE=0`、`STDERR=0 B`；四视口 × `B5-A-01`～`06` 全通过。 |

### 4.2 微信开发者工具 `T1` → `T1-work` → `T2` → `T3` → `T3-POST`

- 详见脱敏汇总 `evidence/b5-a/wx/t1-t2-t3-t3post-summary.json`（已核对原件 `t1-and-t1-work.json` `ab941315...1a3`、`t2-audit.json` `9016aaaf...ac71`、`t3-audit.json` `0bec2a29...727e`、`t3-post-audit.json` `b935682b...d746`）。
- **`T1` / `T1-work`**：`592` 文件 / `6,755,613 B` / `diffs=0` / `touristappid`。
- **`T2`**：仅 `project.config.json`（`463 → 469 B`）进程内脱敏代填 `appid`（`appidSha256=911da505789a601eeb85a1ce672c6df1f59ab0587c37216c64ce2d6a78313bcc`，`<REDACTED>`），其余 `591/591` 全同且 IDE 未打开。
- **`T3` / `T3-POST`**：`T3`（`PID=9604`，`REAL_EXIT_CODE=0`）与 **`T3-POST`**（`PID=3872`，`ELAPSED_MS=775`，`REAL_EXIT_CODE=0`，`STDERR=0 B`，`FAILURES=[]`）均 **`PASS`**：
  - `CODE_ASSET_DIFFS_VS_T1=0/0/0`、`CODE_ASSET_DIFFS_VS_T2=0/0/0`、`CODE_ASSET_DIFFS_VS_T3=0/0/0`（`debugChanged=false`、`cfgChanged=false`、`privChanged=false`）。
  - `debug.log` 归类 `IDE_RUNTIME_LOG_VERIFIED`（`6,073,232 B`，SHA-256 `2aeb98895d3a81aeeac85cf902aa3db9300e91cfd8eb3ef5b3e1899ca4e7f938`，`strictUtf8=true`，`nonEmpty=34,507`，`gameErrs=0`，`unrec=0`，`wxIdHits=0`）；未将原始 `debug.log` 或 `project.private.config.json` 纳入仓库。
  - 已清理全部临时 `wx_00_*.png`，仅保留 14 张最终脱敏模拟器截图。

---

## 5. 全部历史停机、例外及 PM-004 一级偏差完整留档

### 5.1 `B5-A-BLOCK-01`～`14` 与专项例外

| 事件 | 摘要（保留历史，不追溯授权） |
|---|---|
| `B5-A-BLOCK-01` | 首次接手登记前 PowerShell 参数解析失败（`exit 1`）。 |
| `B5-A-BLOCK-02` | 阶段 2 生成 UUID 嵌套引号解析错误（`exit 1`）。 |
| `B5-A-BLOCK-03` | 阶段 3 Phase A 第 5 条旧布局断言失败 → `AUTH-04` 方案 B 更新断言并固定 `b0c2113a`。 |
| `B5-A-BLOCK-04` | 第四次停机：专项测试节点名 `PanelHost` 笔误（实际 `MainPanelHost`）→ `AUTH-05` 单文件修复。 |
| `B5-A-BLOCK-05` | 第五次停机：`wx-v1-dev` 首次构建退出码 `1`（PS 5.1 `stderr` 策略中断），保留 Node/Cocos 原始退出码 `UNKNOWN`。 |
| `B5-A-BLOCK-06` | 第六次停机：`wx-v1-dev` 补建 `2/2`（`task-4399`）超 `1800s` `TIMEOUT`，无正式产物。 |
| `B5-A-BLOCK-07` / **`B5-A-EG-01`** | 第七次停机：Run 2 止损后 Run 3（`task-4569`、`run-20261229044049-4e3195`）外层 PS `EXIT=1`、`Node OS EXIT=UNKNOWN`、Cocos raw `EXIT=36`、`syncExitCode=0`、`592/592 MATCHED`；负责人批准一次性专项例外 `B5-A-EG-01` 保留。 |
| `B5-A-BLOCK-08` | 第八次停机：Run 3 首次正式 `verify.mjs` `FAIL`（`verify-report.json` `1d4c1e52...8182`，遗漏命令级 `COCOS_CREATOR_EXE`）；同时保留 `P03` 外层 `EXIT=1` 后先读日志之流程偏差。 |
| `B5-A-BLOCK-09` | 第九次停机：Run 3 第二次正式 `verify.mjs` `FAIL`（`verify-report-r2.json` `68981c44...605c`，误用 PATH 上 Node `v26.15.1` ≠ `v24.20.0`）→ `AUTH-15` 锁定工具链身份后第三次校验 `17/17 PASS`。 |
| `B5-A-BLOCK-10` | 第十次停机：Phase 4 Step 0 PowerShell 默认编码解析 `project.config.json` 异常（`exit 1`）及补录四目标正式校验成果。 |
| `B5-A-BLOCK-11` | 第十一次停机：`AUTH-16` §四路径假设缺失 `records\` 层级触发 `ENOENT`（`exit 1`）。 |
| `B5-A-BLOCK-12` | 第十二次停机：隔离 Web v1（`task-5506`）非零退出 `1`（`Missing NavBtn_home`）。 |
| `B5-A-BLOCK-13` | 第十三次停机：`AUTH-18` 只读查因定性 D 类证据不足 → `AUTH-19` 批准 `diag-v1`。 |
| `B5-A-BLOCK-14` | 第十四次停机：正式 Web v2（`task-5725`）失败于 L851，并补录 `AUTH-19` 期间瞬时 TLS/API 通信异常及 Stage 2A 偏差 → `AUTH-20` 启用 PM-004。 |

### 5.2 PM-004 一级普通技术偏差集中记录

1. Stage 2A（`AUTH-19`）：内联 `node.exe -e '...'` 因 PS 5.1 双引号剥离报 `SyntaxError`（`exit 1`），改用原生 PS `Get-Item`/`Get-FileHash` 核验通过（`exit 0`，零文件/预算影响）。
2. `T1` 证据读取：误查 `t1-audit.json` 不存在，列目录后读取实际 `t1-and-t1-work.json`。
3. Stage 4B 窗口探测：内联 `python -c` 嵌套引号报 `SyntaxError`（`exit 1`），改用无嵌套引号的脚本/单引号命令通过。
4. 仓库外 scratch 辅助脚本 `wx_ui.py`：`import win32gui` 报 `ModuleNotFoundError`（`exit 1`），改为复用已锁定纯 `ctypes` 的 `wx_b5a_capture.py`（零仓库/产物影响）。
5. 微信 `320×568` 切换 `360×640` 首次尝试沿用旧工具栏坐标 `x_win=795` 触发重载致亮区 `min()` 为空，读取截图后修正为 `(920, 52)` 与 `(680, 885)` 并等待 `4s` 成功完成。

---

## 6. 脱敏证据清单与后续边界

- 本报告及 `evidence/b5-a/`（`14` 张微信模拟器截图、`10` 张隔离 Web v3 截图、`7` 份脱敏 JSON）均采用纯 LF UTF-8（无 BOM）文本与校验合法 PNG，经全量敏感扫描确认：**零明文 AppID、零个人用户名或个人路径、零原始 `debug.log`、零 `project.private.config.json`、零原始存档、零未脱敏标题栏/头像、零负责人原图**。
- 校验清单：`reports/frontend/FE-UI-002/B5-A-SHA256SUMS.txt`（覆盖 `B5-A-REPORT.md` 及 `evidence/b5-a/` 全部文件，POSIX 相对路径自 `reports/frontend/FE-UI-002/` 起）。
- **后续**：交付即停，等待项目主控预审及项目负责人基于本地已就绪之微信隔离工作副本执行真机试玩裁决。
