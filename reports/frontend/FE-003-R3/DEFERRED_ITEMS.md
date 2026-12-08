# DEFERRED_ITEMS — 保留延期事项与未变更边界

按 TASK §5 与 §8 要求，以下项目明确**不纳入 FE-003-R3**，本轮未做任何顺手修改，继续保持原开放、阻塞或延期状态：

## 1. 保留延期的 7 项非阻断观察（沿用独立审核 `ISSUE_LIST.md`）

| 观察编号 | 主题 | 原位置 | R3 处置 |
|---|---|---|---|
| O-2 | 历史测试依赖宿主绝对路径与执行顺序（`fe002-r2` 硬编码归档路径等） | `tests/frontend/fe-002-r2/fe002-r2-tests.mjs:205` 等 | **保持延期**，未修改 |
| O-3 | `read()` 首次访问创建空库容器口径 | `WebIndexedDbFilePort.ts` | **保持延期**，未修改 |
| O-4 | `deleteOwnedProbeDatabase()` 超时文案混用两个时间量 | `WebIndexedDbFilePort.ts` | **保持延期**，未修改 |
| O-5 | `probeAvailability()` 默认清理超时 250ms | `WebIndexedDbFilePort.ts` | **保持延期**，未修改 |
| O-7 | 正式微信包携带历史 `subpackages/spike-pack`（无 dev 代码） | `build-cocos.mjs` `wechatgame` 允许清单 | **保持延期**，未修改 |
| O-8 | `FormalAppController.ts` 体积偏大（2571 行） | `app/FormalAppController.ts` | **保持延期**，未修改 |
| O-9 | 未知异常命令结果使用 `BUSY` + `DISPATCH_EXCEPTION:` 前缀 | `FormalAppController.ts` | **保持延期**，未修改 |

## 2. 外部依赖与平台阻塞项（保持开放 / 未运行）

| 项目 | 状态 | 边界说明 |
|---|---|---|
| ISS-005（`config/rules`、`config/content`） | **OPEN** | 正式入口 `MainGame.scene` 保持 `PRODUCTION_UNBOUND`，零建库、零写入 |
| 微信可靠跨实例存储锁 | **BLOCKED** | `FormalGameBootEntry` 固定 `lock: null`，不伪造内存锁或自动过期租约 |
| 微信真机 L5 / 微信开发者工具 L6 | **NOT_RUN** | 未具备真机/开发者工具运行条件；Node 模拟不替代真机 |
| 微信 `wx.getPerformance` 时间单位 | **UNVERIFIED** | 保持 `WECHAT_CLOCK_UNIT_UNVERIFIED (ISS-003)` |
| 真实广告 SDK | **NOT_RUN** | 未接入 |
| `FE-003-WX-SPIKE` / `IF-012` / `FE-004` / `BE-010` | **OPEN / 未授权** | 未启动、未接入 |
