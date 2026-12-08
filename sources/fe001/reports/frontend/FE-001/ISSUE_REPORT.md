# FE-001 问题与未决项报告（ISSUE_REPORT）

- **任务编号**：`FE-001`
- **日期**：2026-11-29
- **未关闭代码缺陷数**：`0`

## 1. 已发现并当轮修复的问题

| 编号 | 现象与根因 | 修复方式 | 复验结果 |
|---|---|---|---|
| `FE001-FIX-01` | Cocos `tsconfig.typecheck.json`（`strict: false`）下 `Result<T>` 判别联合在 `else` 分支不自动收窄，报 `TS2339` | `FormalAppController.ts` 改为显式 `if (res.ok === true) ... else if ('error' in res)` | `npm --prefix apps/game-client run typecheck` 与 `strict: true` 测试均 0 错通过 |
| `FE001-FIX-02` | Cocos Creator 3.8.8 Web 构建 Babel loose 模式将 `[...Set]` 编译为基于 `.length` 的空遍历，导致 Web 产物中订阅者无法收到通知 | `ShellNavigation.ts`、`FormalAppController.ts`、`MockApplicationApi.ts` 全部改用 `Array.from(...)` 迭代 `Set`/`Map.values()` | 真实 Chrome Web E2E **6/6 PASS**，通知与路由联动正常 |
| `FE001-FIX-03` | `FormalShellView.applyViewport` 在横屏 `844×390` 下未按 Cocos `view.getVisibleSize()` 适配纵高且未重绘文本导致顶部裁切 | 改为基于 `view.getVisibleSize()` 计算 `fitScale` 并在 `applyViewport` 后立即重绘 | 重拍横屏截图 `fe001-web-landscape-reports-overflow.png` 完整可见 |

## 2. 明确保留的外部前置与未执行项（非 FE-001 缺陷）

| 编号 | 事项 | 状态 | 说明 |
|---|---|---|---|
| `EXT-01` | 真实后端 `ApplicationApi` 与 `ReadApi` 服务实现尚未完成 | `PENDING_INTEGRATION` | 按 FE-001 任务书口径，本轮验证隔离正式壳与显式 Mock 调用轨迹；生产入口 `createProductionAppShell(null)` 保持 `PRODUCTION_UNBOUND` 失败关闭，待后续后端 `game-application` 交付后正式联调 |
| `EXT-02` | T09 真实微信激励视频广告验收 | `BLOCKED（已批准延后）` | 沿用 GATE-01 裁决，商业化及发布前补验 |
| `EXT-03` | FE-001 正式壳在微信真机端与真实后端的联合运行 | `NOT_RUN` | 微信小游戏静态构建与 10/10 审计已在本轮通过回归；真机端业务联调待正式后端接入后一并执行 |
