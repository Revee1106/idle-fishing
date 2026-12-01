# FE-001-REWORK-03 UI 与真实浏览器验证报告（UI_VERIFICATION）

## 1. 验证环境

- **构建产物**：`apps/game-client/build/web-mobile`（Cocos Creator 3.8.8，`36 files, 2,248,650 bytes`，基于最终源码重新构建）
- **浏览器**：本地真实无头 Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`），通过 Node 原生 WebSocket CDP 协议驱动真实输入事件、触摸仿真与视口尺寸切换。
- **控制台与异常计数**：FE-001 E2E（`11/11`）及 S0 E2E（`40/40`）全程 `consoleErrors = 0`、`uncaughtExceptions = 0`。

---

## 2. 确认手势真实 Chrome CDP 事件序列与调用计数（R3-04 & R2-02）

### 2.1 R3 独立审核原脚本 `gesture-trace.mjs`（修复前后实测对照）

原始输出见 `evidence/gesture-trace.json`（修复后）与 `evidence/baseline-repro/baseline-gesture-trace.json`（基线复现）：

| 检查项 | 真实 CDP 事件序列 / 触摸仿真状态 | 基线 `5ff399fc` 实测 | 修复后实测 | 结果 |
| --- | --- | --- | --- | --- |
| `W01` | 默认 S0 启动场景节点检查 | `["Camera","CodeFirstRoot","SpikeModalOverlay","StorageRecoveryOverlay"]` | 一致 | PASS |
| `W02` | 编译产物工厂注入与未绑定生产入口检查 | `PRODUCTION_REAL` / `PRODUCTION_UNBOUND` | 一致 | PASS |
| `G01` | 独立鼠标点击确认按钮（`mousePressed -> mouseReleased`） | `count: 0 -> 1` | `count: 0 -> 1` | PASS |
| `G02` | 按钮内 `mousePressed` → `onHide/onShow` → `mouseReleased` | `count: 1 -> 1`（拦截） | `count: 1 -> 1`（拦截） | PASS |
| `G03` | `Emulation.setTouchEmulationEnabled(true)`，按钮内 `touchStart` → `touchMove` 移出再移回 → `touchEnd` | `count: 1 -> 1`（拦截） | `count: 1 -> 1`（拦截） | PASS |
| `G04` | 按钮内 `touchStart` → 预览凭据动态切换 `a -> b -> a` → `touchMove(1,1)` 漂移滑出 → `touchEnd`（**无派生 compat click**） | `count: 1 -> 1`（拦截） | `count: 1 -> 1`（拦截） | PASS |
| `G05` | 紧接 `G04` 之后，同一确认按钮上发起独立真实鼠标点击（`mousedown(firesTouch=false) -> mouseup(firesTouch=false)`） | **FAIL**：`count: 1 -> 1`（被误吞） | **PASS**：`count: 1 -> 2` | **FIXED** |
| `G06` | 紧接 `G05` 之后，再发起一次独立真实鼠标点击控制验证 | **FAIL**：`count: 1 -> 1`（永久吞点击） | **PASS**：`count: 2 -> 3`；`enabled=true`；DOM 追踪 `[["touchstart",true],["touchmove",true],["touchend",true],["mousedown",false],["mouseup",false]]` | **FIXED** |

### 2.2 FE-001 E2E 完整鼠标/触摸/派生兼容性鼠标与 7 字段凭据实证（`fe001-web-e2e-results.json`）

| 断言 | CDP 事件流与状态 | 计数演变 | 7 字段凭据精确核验 | DOM 事件追踪（`[type, firesTouchEvents]`） |
| --- | --- | --- | --- | --- |
| `fe001_web_rework02_r2_02_mouse_leave_reenter_and_valid_click` | 鼠标移出重入 / 离开画布 / `onHide` 中断后发起合法独立点击 | `0 -> 0 -> 0 -> 0 -> 1` | `credentialExactMatch: true` | — |
| `fe001_web_rework02_r2_02_touch_leave_reenter_cancel_hide_and_fresh_touch` | 触摸合法点击 → 移出重入 / `touchCancel` / `onHide` 中断 → 新独立触摸 | `0 -> 1 -> 1 -> 1 -> 1 -> 2` | `credentialExactMatch: true` | — |
| `fe001_web_rework03_r3_04_cancelled_touch_without_compat_allows_next_two_mouse_clicks` | 触摸漂移取消（无派生 compat mouse）→ 连续 2 次独立真实鼠标点击 | `3 -> 3 -> 4 -> 5` | `cred1Match: true`, `cred2Match: true` | `[["touchstart",true],["touchmove",true],["touchend",true],["mousedown",false],["mouseup",false],["mousedown",false],["mouseup",false]]` |
| `fe001_web_rework03_r3_04_cancelled_stationary_touch_suppresses_compat_then_allows_mouse_and_touch` | 按钮内静止触摸期间预览漂移取消并触发浏览器派生 compat mouse → 紧跟 1 次独立鼠标 + 1 次独立触摸 | `5 -> 5`（派生被吞）→ `6`（鼠标通过）→ `7`（触摸通过） | `mouseCredMatch: true`, `touchCredMatch: true` | `[["touchstart",true],["touchend",true],["mousedown",true],["mouseup",true]]` |
| `fe001_web_rework02_r2_03_stale_standard_blocked_and_valid_standard_dispatched` | 陈旧标准恢复按钮点击拦截（`stdInteractableBefore=true -> AfterRefresh=false`）+ 合法标准恢复成功 | `2 -> 2`（拦截）→ `3`（`mode=STANDARD`） | N/A | — |

每次合法确认提交的 7 字段凭据（`token`、`binding.domain`、`binding.identity.generation`、`binding.identity.epoch`、`binding.expectedCorruptMarkerSha256`、`binding.expectedValidRevision`、`binding.expectedSlotsSnapshotSha256`）均与点击时当前实时 `corruptMarkerPreview.confirmation` 逐字段精确一致。

---

## 3. 多视口安全区几何、按钮可达性与返回路由验证

来自真实 Chrome 实测输出（`evidence/fe-web/fe001-web-e2e-results.json` 与 `evidence/delta-chrome.json`）：

| 视口模式 | 物理视口 (`W×H`) | 安全区内边距 (`T/B/L/R`) | 设计基准 / 缩放 | 全部 6 按钮均落在安全区内且可达 | 实测结论 |
| --- | --- | --- | --- | --- | --- |
| 竖屏标准（`portraitHome` / `portraitRecovery`） | `390×844` | `T=47, B=34, L=0, R=0` | `720×1280`, `scale=0.542` | `buttonsReachable=true`, `minActionButtonHeight=48`, `bannerVisible=true` | PASS |
| 竖屏极窄安全区（`XW08-narrow`） | 安全框 `[70, 35, 320, 548]` | 非零四向留白 | 自适应缩放 | 6 按钮坐标全在 `x∈[79.31, 310.69]`, `y∈[189.76, 248.97]`（严格内嵌于 `[70,35,320,548]`） | PASS |
| 横屏安全区（`XW09` / `XW10-landscape`） | `844×390` | 安全框 `[44, 0, 800, 369]` | `1280×720`, `scale=0.542` | 6 按钮坐标全在 `x∈[279.04, 564.96]`, `y∈[58.77, 131.94]`（严格内嵌于 `[44,0,800,369]`） | PASS |
| 返回路由（`XW07` & `backFromReports`） | 横屏 `reports -> home` | 安全区内真实点击 `BtnFormalBack` | 自动切横屏 | 点击前 `route=reports, backEnabled=true`；点击后 `route=home, backEnabled=false` | PASS |

---

## 4. 真实 Chrome 截图证据清单

### 4.1 FE-001 截图（`evidence/fe-web/`）
- `evidence/fe-web/fe001-web-portrait-home-overflow.png`（150,832 bytes）— 竖屏主界面、运行态指标与在线/离线诱饵溢流提示
- `evidence/fe-web/fe001-web-portrait-corrupt-drift.png`（190,320 bytes）— 竖屏 `TX_STATE_CORRUPT` 冻结恢复页、7 字段校验摘要与并发漂移重预览提示
- `evidence/fe-web/fe001-web-landscape-reports-overflow.png`（85,100 bytes）— 横屏离线收益报告页、返回按钮与安全区适配
- `evidence/fe-web/fe001-web-rework02-gesture-and-gate.png`（47,602 bytes）— 手势防误触与闸门联动验证最终画面

### 4.2 S0 回归截图（`evidence/s0-web/`）
- `evidence/s0-web/r1-green-overview.png`（301,746 bytes）
- `evidence/s0-web/r1-green-modal.png`（235,739 bytes）
- `evidence/s0-web/r1-green-platform.png`（315,837 bytes）
- `evidence/s0-web/r1-green-perf24h.png`（319,205 bytes）
- `evidence/s0-web/r5-recovery-overlay.png`（225,662 bytes）
