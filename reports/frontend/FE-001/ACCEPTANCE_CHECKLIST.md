# FE-001 验收清单（ACCEPTANCE_CHECKLIST）

- **任务编号**：`FE-001`
- **基线提交**：`250f377f9df3ce8d1a4312f097268a51f61965ec`（`handoff/be-001-contracts`）
- **日期**：2026-11-29

| 验收项 | 要求来源 | 实际状态 | 证据索引 |
|---|---|---|---|
| 确认 `250f377f` 已进入 `dev/fe-001` 历史且契约包可构建校验 | 本轮交接要求 | **PASS** | `evidence/05-verify-contracts.log`（3/3 PASS） |
| 严格通过 `import type` 消费 `@idle-fishing/contracts`，不复制/不修改契约 | FE-001 任务书 | **PASS** | `evidence/01-fe001-node-tests.log`（`FE001-CONTRACT-01`） |
| 工作包 A：页面容器、导航栈（进入/返回/替换/重复进入/销毁清理） | FE-001 工作包 A | **PASS** | `FE001-NAV-01`、`evidence/04-fe001-web-e2e.log` |
| 工作包 A：双视口（竖屏/横屏/窄屏）与安全区适配截图 | FE-001 工作包 A | **PASS** | `FE001-VP-01`、`evidence/fe001-web-portrait-*.png`、`fe001-web-landscape-*.png` |
| `ApplicationApi` & `ReadApi` 接入与 `ApplicationUpdate` 订阅 | FE-001 工作包 B | **PASS（Mock + Web）** | `APP-T01`、`evidence/04-fe001-web-e2e.log` |
| 业务 `revision` 不变而 `runState`/`persistence` 变化时正确刷新且不虚增 `revision` | `APP-T01` | **PASS（Mock + Web）** | `evidence/01-fe001-node-tests.log` |
| 正式命令（`seq`/`expectedRevision`）与 `CommandReply` 消费、错误路径无乐观加资产 | FE-001 / `CMD-T20` | **PASS（Mock + Web）** | `CMD-T20`、`FE001-CMD-FEEDBACK-01` |
| 在线 `BAIT_REWARD_OVERFLOW` 通知（提交后发布、消费不二次发奖）与离线溢出汇总 | `APP-T02` / `APP-T03` | **PASS（Mock + Web）** | `APP-T02`、`APP-T03`、Web 截图 |
| 受控损坏标记确认凭证消费与 `CONCURRENT_RECOVERY_STATE_CHANGED` 重预览交互 | `SAVE-T13` / `SAVE-T14` | **PASS（Mock + Web）** | `SAVE-T13`、`SAVE-T14`、`fe001-web-portrait-corrupt-drift.png` |
| `DELETED` 状态 `startNewGame` 门禁、重复调用防多世代、禁绕过冻结、中断恢复 | `CMD-T22～T24` / `SAVE-T15` | **PASS（Mock + Web）** | `CMD-T22～T24`、`SAVE-T15`、`04-fe001-web-e2e.log` |
| 初始存档确认前操作门禁 | `CMD-T20` | **PASS（Mock + Web）** | `CMD-T20` |
| 页面销毁、退订幂等、异常隔离及在途异步迟到回调保护 | `APP-T04` | **PASS（Mock + Web）** | `APP-T04`、`fe001_web_destroy_teardown_zero_subscribers` |
| 显式开发 Mock 与正式入口严格隔离（正式入口无静默回退 Mock） | FE-001 隔离要求 | **PASS（Node + Web）** | `FE001-CONTRACT-01`、`FE001-ISOLATION-01`、`fe001_web_production_entry_unbound_no_mock_fallback` |
| 受影响 S0 回归（前端 Node 36/36、Chrome Web 40/40、微信构建 10/10、后端 82/82） | 回归红线 | **PASS** | `evidence/06..09*.log` |
| 真实后端 `ApplicationApi` 联调 / 微信真机 FE-001 运行 | 后续联调项 | **NOT_RUN（外部前置）** | 见 `ISSUE_REPORT.md` `EXT-01`、`EXT-03` |
| 未 commit、未 push、未 merge、未启动 FE-002、未改契约及历史证据 | 交接红线 | **PASS** | 工作区 `git status` 仅含 FE 所有权内新增文件 |
