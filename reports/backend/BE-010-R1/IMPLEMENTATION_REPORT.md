# BE-010-R1 · 实现报告

- 整改起点：`3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d`
- 本轮无公共契约变更（Phase 0 已批准的 `AdProvider/AdPlaybackResult/AdResultReceiver` 保持不变）。

## 1. 变更文件

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/ports.ts` | 新增内部 `AdTimers` 端口；`GameApplicationOptions.timers?` |
| `packages/game-application/src/index.ts` | 导出 `AdTimers` |
| `packages/game-application/src/ad-time.ts` | 锚点 `endMono` 区间；移除离线 allowance 上限；接收时 highWater；单调重置规则 |
| `packages/game-application/src/application.ts` | 队列外启动调度；看门狗按原期限+宽限；锚点区间/HIDE 关闭；离线证据捕获；后台 defer；证据生命周期；同进程恢复；COMPLETED 不降级 |
| `packages/game-application/src/save-validation.ts` | `checkAdAdjacentTransition`（S-AD/T-AD） |
| `tests/backend/be-008/fixtures.ts` | `FakeTimers`；harness 注入 timers；返回 `timers` |
| `tests/backend/be-008/{app-protocol,r1-remediation,r2-remediation}.test.ts` | 运行零延迟启动定时器 |
| `tests/backend/be-006/start.test.ts` | D-18 授权迁移（已有） |
| `tests/backend/be-010/phase0-feasibility.test.ts` | 新映射签名、区间/allowance/highWater |
| `tests/backend/be-010/r1-lifecycle.test.ts` | R1-01/02/03/04/06 专项 |
| `tests/backend/be-010/r1-invariants.test.ts` | R1-05 相邻事务专项 |
| `tests/backend/be-010/ad-flow.test.ts` | 跨日、容量 1、成就金币/XP/鱼饵级联 + AD 流水裁剪 |
| `tests/backend/be-010/tsconfig.source.json`、`dist-consumer.mjs` | 正式验收入口 |
| `package.json` | 新增 `verify:be010`（后端根构建工具） |
| `reports/backend/BE-010-R1/` | 报告与证据 |

## 2. 关键行为

- `BEGIN_AD` 提交后仅调度；`AdTimers.setTimeout(0)` 在队列任务释放后调用 `show`；启动前复核 epoch/instance/request/status。
- 看门狗延迟 = 原始窗口剩余 + 5000ms；终态/结果清理；冻结/存储不可用不写终态。
- 前台锚点区间精确映射；后台离线区间精确映射；接收时 highWater；无夹取。
- 后台结果 defer 至 BE-009 补算完成；同进程 HIDE/SHOW 不关闭仍有效播放。
- 成功证据保留至终态可靠确认；COMPLETED 不降级；仓库精确重算保留。
- 相邻事务校验：锁字段、状态转换、终态水位、配额、GOLD 标记、终态字段、BAIT 预留。

## 3. 未修改

前端、其他正式业务契约、经济配置、`schemaVersion/engineVersion`、三槽协议、BE-009 冻结报告、其他冻结分支。
