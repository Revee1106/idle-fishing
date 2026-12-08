# FE-001-REWORK-03 缺陷关闭矩阵（DEFECT_CLOSURE_MATRIX）

> 说明：本矩阵为开发侧针对 FE-001 原始 13 项缺陷（`R1-01`–`R1-13`）及 R3 新增 4 项定点整改（`R3-01`–`R3-04`）的自验关闭记录。所有原已关闭项均保持回归绿灯；最终正式关闭结论由独立审核方裁定。

## 1. 本轮定点整改 4 项缺陷（R3-01 ～ R3-04）基线复现与修复后对照

| 缺陷编号 | 严重度 | 关联原缺陷 | 基线 `5ff399fc` 实测复现 | 修复根因与代码位置 | 修复后实测结果 | 证据文件 |
| --- | --- | --- | --- | --- | --- | --- |
| **R3-01** | P1 | `R1-04`（重开）、`R1-02`、`R1-05` | `baseline-focused-node.log`（exit 1）：`Z01`、`Z02`、`Z07`、`Z08` **4/4 FAIL**（同步开始通知后状态变更仍发送过期请求） | `FormalAppController.ts` Phase 3：在 `publishOperationStarted()` 返回后、`app.<method>()` 调用前（零中间同步通知）重新读取实时 `ReadApi` 并全量复核业务前提，任何漂移或读异常直接安全取消（0 API 调用、0 seq 消耗、仅释放自身 `opToken`） | `19-r3-focused-node.log`：`Z01`、`Z02`、`Z07`、`Z08` **4/4 PASS**；新增开发测试 `R3-01` 覆盖 4 入口 + seq/rev/identity/destroy/post-publish read fault **PASS** | `evidence/baseline-repro/baseline-focused-node.log`<br>`evidence/logs/19-r3-focused-node.log`<br>`evidence/logs/05-fe001-node-tests.log` |
| **R3-02** | P2 | `R1-01` | `baseline-focused-node.log`（exit 1）：`Z03`、`Z09` **2/2 FAIL**（完成期单次瞬态 `ReadApi` 异常导致内部解锁但 UI 卡死 `inFlight=true`） | `FormalAppController.ts` Phase 4：`app.<method>()` 独立 `try/catch` 保留真实回执；`settleOperationAndPublish()` 有界重读（`MAX_LIVE_READ_ATTEMPTS=2`）自愈单次瞬态异常；持续故障时先按 owner 释放锁并发布 `publishDegradedProjection`（`inFlight=false`、4 写闸门全 `false`、`READ_PROJECTION_UNAVAILABLE`、保留真实回执、读恢复即自愈） | `19-r3-focused-node.log`：`Z03`、`Z09` **2/2 PASS**；新增开发测试 `R3-02`（瞬态 + 持续故障与恢复）**PASS** | `evidence/baseline-repro/baseline-focused-node.log`<br>`evidence/logs/19-r3-focused-node.log`<br>`evidence/logs/05-fe001-node-tests.log` |
| **R3-03** | P2 | `R1-01` | `baseline-focused-node.log`（exit 1）：`Z06` **FAIL**（同步重入 `initialize()` 返回 `BUSY` 而非共享待决初始化结果） | `FormalAppController.ts` `initialize()`：在 `publishOperationStarted('INIT')` 之前创建并挂载 `activeInitPromise = { token, promise }`，使同步重入（`Z06`）与异步并发重入（`C02`）共享唯一初始化与最终结果，并在成功/失败/异常/销毁下统一收口 | `19-r3-focused-node.log`：`Z06` **PASS**；`20-r3-controls.log`：`C02` **PASS**；新增开发测试 `R3-03`（覆盖成功/失败/抛错/销毁/跨操作互斥）**PASS** | `evidence/baseline-repro/baseline-focused-node.log`<br>`evidence/logs/19-r3-focused-node.log`<br>`evidence/logs/20-r3-controls.log`<br>`evidence/logs/05-fe001-node-tests.log` |
| **R3-04** | P2 | `R1-02` | `baseline-focused-web.log`（exit 1）：`G05` **FAIL**（`n=1, after=1`）；`baseline-gesture-trace.log`（exit 1）：`G05` & `G06` **FAIL**（DOM 追踪 `mousedown(false), mouseup(false)` 连续被吞） | `FormalShellView.ts`：替换为 `PendingDomTouchCompatState` 结构化手势状态机 + DOM 捕获期 `pointerdown`/`mousedown`/`mouseup`/`touchstart`/`touchend`/`touchcancel` 监听 + 按钮级 `Node.EventType.MOUSE_UP`；以 `pointerType !== 'touch'` 及 `sourceCapabilities?.firesTouchEvents === false` 确定性区分独立鼠标与触摸派生 compat mouse，并保证捕获期释放清标 | `22-r3-focused-web.log`：**7/7 PASS**（`G05: n=1->2`）；`23-r3-gesture-trace.log`：**8/8 PASS**（`G05: 1->2`, `G06: 2->3`）；`08-fe001-web-e2e.log` 新增 2 项真实 Chrome CDP 断言 **PASS** | `evidence/baseline-repro/baseline-gesture-trace.log`<br>`evidence/logs/22-r3-focused-web.log`<br>`evidence/logs/23-r3-gesture-trace.log`<br>`evidence/gesture-trace.json`<br>`evidence/logs/08-fe001-web-e2e.log` |

---

## 2. 原始 13 项缺陷（R1-01 ～ R1-13）全景状态矩阵

| 原缺陷 | R3 审核前状态 | 本轮处置 | 独立审核脚本回归证据 | 开发者测试覆盖 | 当前自验状态 |
| --- | --- | --- | --- | --- | --- |
| **R1-01** | OPEN（因 `R3-02`、`R3-03`） | 本轮核心修复（`FormalAppController.ts`） | `node-review` (20/20)、`delta-node` (4/4)、`focused-node` (`Z03`, `Z05`, `Z06`, `Z09` PASS)、`controls` (`C02` PASS)、`failure-reentry` (`C04` PASS) | `fe001-shell.test.ts` 原 28 + 新增 `R3-02`(2项) + `R3-03`(1项) | 自验关闭（待 R4 独立复审） |
| **R1-02** | OPEN（因 `R3-01`、`R3-04`） | 本轮核心修复（`FormalAppController.ts` + `FormalShellView.ts`） | `chrome-review` (21/21)、`delta-chrome` (14/14)、`delta-platform` (`Y02` PASS)、`focused-node` (`Z08` PASS)、`focused-web` (`G01`–`G05` PASS)、`gesture-trace` (`G01`–`G06` PASS) | `verify-fe001-web.mjs` 原 9 + 新增 2 项 `R3-04` 断言（11/11） | 自验关闭（待 R4 独立复审） |
| **R1-03** | CLOSED | 保持零回归 | `node-review` (20/20)、`chrome-review` (21/21) | `fe001-shell.test.ts` + `verify-fe001-web.mjs` | 保持关闭 |
| **R1-04** | OPEN（因 `R3-01` 重开） | 本轮核心修复（`FormalAppController.ts`） | `focused-node` (`Z01`, `Z02`, `Z07`, `Z08` PASS)、`delta-platform` (`Y01` PASS) | `fe001-shell.test.ts` 新增 `R3-01` 综合回归 | 自验关闭（待 R4 独立复审） |
| **R1-05** | OPEN（因 `R3-01`） | 本轮核心修复（`FormalAppController.ts`） | `focused-node` (`Z01`, `Z04-READY`, `Z04-DELETED`, `Z08` PASS)、`controls` (`C03` PASS)、`delta-node` (`X04` PASS)、`delta-platform` (`Y01` PASS) | `fe001-shell.test.ts` + `verify-fe001-web.mjs` | 自验关闭（待 R4 独立复审） |
| **R1-06** | CLOSED | 保持零回归 | `node-review` (20/20)、`chrome-review` (`W02` PASS) | `verify-fe001-web.mjs` (`fe001_web_production_entry_unbound_no_mock_fallback`) | 保持关闭 |
| **R1-07** | CLOSED | 保持零回归 | `node-review` (20/20)、`chrome-review` (21/21) | `fe001-shell.test.ts` + `verify-fe001-web.mjs` | 保持关闭 |
| **R1-08** | CLOSED | 保持零回归 | `chrome-review` (21/21)、`delta-chrome` (`XW07` PASS) | `verify-fe001-web.mjs` (`fe001_web_deleted_start_new_game_and_landscape_reports`) | 保持关闭 |
| **R1-09** | CLOSED | 保持零回归 | `chrome-review` (21/21)、`delta-chrome` (`XW08-narrow`, `XW09`, `XW10-landscape` PASS) | `verify-fe001-web.mjs`（竖屏/横屏安全区布局断言） | 保持关闭 |
| **R1-10** | CLOSED | 保持零回归 | `delta-chrome` (`XW11` PASS)、`delta-platform` (`Y03` PASS) | `fe001-shell.test.ts` + `verify-fe001-web.mjs` | 保持关闭 |
| **R1-11** | CLOSED | 保持零回归 | `chrome-review` (21/21)、`delta-chrome` (`XW12` PASS) | `verify-fe001-web.mjs` (`fe001_web_destroy_teardown_zero_subscribers`) | 保持关闭 |
| **R1-12** | CLOSED | 保持零回归 | `node-review` (20/20) | `03-verify-contracts.log` (3/3) + `07-typecheck.log` (0 errors) | 保持关闭 |
| **R1-13** | CLOSED（R3 独立关闭 `R2-04`） | 保持零回归（未触碰 `FormalAppEntry.ts` 与 `FormalShellView.ts` 之外任何入口） | `delta-chrome` (`XW11`, `XW12` PASS)、`delta-platform` (`Y01`–`Y03` PASS)、`08-fe001-web-e2e.log` (11/11) | `verify-fe001-web.mjs` + `12-verify-wechat.log` (10/10 静态审计) | 保持关闭 |

---

## 3. 历史独立审核套件全量回归汇总（零篡改原脚本复跑）

全部 12 份历史独立审核文件（2 份工具模块 + 10 份可执行套件）已按字节原样复制到 `evidence/` 并与 `archive/fe-001-r3-review` 完成 SHA-256 100% 字节一致性核验：

| 套件批次 | 脚本文件 | 总检查数 | 通过 | 失败 | 日志文件 |
| --- | --- | ---: | ---: | ---: | --- |
| R1 Node | `evidence/node-review.mjs` | 20 | 20 | 0 | `evidence/logs/14-r1-node-review.log` |
| R1 Chrome | `evidence/chrome-review.mjs` | 21 | 21 | 0 | `evidence/logs/15-r1-chrome-review.log` |
| R2 Delta Node | `evidence/delta-node.mjs` | 4 | 4 | 0 | `evidence/logs/16-r2-delta-node.log` |
| R2 Delta Chrome | `evidence/delta-chrome.mjs` | 14 | 14 | 0 | `evidence/logs/17-r2-delta-chrome.log` |
| R2 Delta Platform | `evidence/delta-platform.mjs` | 5 | 5 | 0 | `evidence/logs/18-r2-delta-platform.log` |
| R3 Focused Node | `evidence/focused-node.mjs` | 10 | 10 | 0 | `evidence/logs/19-r3-focused-node.log` |
| R3 Controls | `evidence/controls.mjs` | 3 | 3 | 0 | `evidence/logs/20-r3-controls.log` |
| R3 Failure Reentry | `evidence/failure-reentry.mjs` | 1 | 1 | 0 | `evidence/logs/21-r3-failure-reentry.log` |
| R3 Focused Web | `evidence/focused-web.mjs` | 7 | 7 | 0 | `evidence/logs/22-r3-focused-web.log` |
| R3 Gesture Trace | `evidence/gesture-trace.mjs` | 8 | 8 | 0 | `evidence/logs/23-r3-gesture-trace.log` |
| **合计** | **10 份独立审核可执行套件** | **93** | **93** | **0** | 全部退出码 `0` |
