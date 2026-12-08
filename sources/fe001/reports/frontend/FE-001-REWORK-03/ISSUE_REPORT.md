# FE-001-REWORK-03 问题与边界报告（ISSUE_REPORT）

## 1. 本轮范围内遗留未关闭缺陷

- **数量**：**0**（`R3-01`、`R3-02`、`R3-03`、`R3-04` 均已完成代码修复、新增回归测试覆盖及 R1/R2/R3 原独立审核脚本全绿验证）。

---

## 2. 开发过程中发现并已当场解决的工程问题

| 编号 | 现象 | 根因 | 处置方式 | 验证结果 |
| --- | --- | --- | --- | --- |
| `DEV-R3-01` | Cocos `typecheck` 报 `TS2339: Property 'errorMessage' does not exist on type 'LiveCoreSnapshot'` | Node 测试使用 `strict: true`，而 `apps/game-client/tsconfig.typecheck.json` 处于 `strictNullChecks: false`，区分联合类型的窄化要求显式可选互斥属性 | 在 `LiveCoreSnapshot` 的 `ok: true` 分支补充 `readonly errorMessage?: undefined`，在 `ok: false` 分支补充 `readonly meta?: undefined; readonly persistence?: undefined` | `07-typecheck.log`（0 errors）与 `05-fe001-node-tests.log`（32/32 PASS）双环境均零错误 |
| `DEV-R3-02` | 自审 Q5 复核 `onWebCanvasTouchCancel` 时发现异常中断触摸后未进入 `awaitingDerivedCompatMouse` 保护 | 初版 `onWebCanvasTouchCancel` 直接将 `pendingDomTouchCompat` 置 `null` | 在最终构建前加固为：活跃触摸被取消时进入 `cancelled=true, active=false, awaitingDerivedCompatMouse=true`，与 `touchend` 保持同一保护级别，且不影响独立鼠标与新触摸 | 最终重建 Web/WeChat 产物后 `08-fe001-web-e2e`（11/11）、`22-r3-focused-web`（7/7）、`23-r3-gesture-trace`（8/8）全绿 |
| `DEV-R3-03` | Cocos Creator 3.8.8 CLI 执行 `build:web` / `build:wechat` 后自动刷新 `apps/game-client/settings/v2/packages/information.json` 中的临时启动屏表单 `sid` | Cocos 编辑器构建任务默认回写该跟踪配置文件 | 核验 `git diff` 确认仅 `sid` 字段变化后，执行 `git checkout -- apps/game-client/settings/v2/packages/information.json` 还原，保持工作区仅含 4 个允许修改文件 | `git status --short` 与 `git diff --check` 严格干净 |

---

## 3. 未改变的外部与阶段性未验证边界（诚实声明）

本轮严格限定为 FE-001 独立前端收口整改，以下既定范围外边界**保持原状，未宣称通过**：

| 边界项 | 当前状态 | 诚实说明 |
| --- | --- | --- |
| `ApplicationApi` 真实后端联调（对接 BE-001 FINAL PASS `14d2f40fba53b5bd1607586a255c42c678a6355a`） | `NOT_RUN` | 本轮严格禁止合入或修改 BE-001；所有 FE-001 测试与 Chrome E2E 均基于契约级受控 `ApplicationApi` 替身验证。生产入口未绑定时保持 fail-closed（`PRODUCTION_UNBOUND`）。 |
| 微信小游戏真机 / 微信开发者工具运行验证 | `NOT_RUN` | `11-build-wechat` 与 `12-verify-wechat`（10/10）仅证明 Cocos 微信小游戏构建产物与静态分包结构合规，**不等价于真机运行通过**。 |
| 微信分包远程真机下载 / 平台能力 `T09` 真实网络端验证 | `BLOCKED` | 同 S0 与 FE-001 既有边界，本地无头环境 `T09` 仅验证 stub 通过与真实路径安全阻塞（`web_platform_t09_stub_pass_real_blocked` PASS）。 |
| 独立 R4 复审裁定 | `PENDING_INDEPENDENT_REVIEW` | 本次交付状态仅为 `READY_FOR_INDEPENDENT_REVIEW`，正式通过结论须由独立审核方复核后给出。 |
