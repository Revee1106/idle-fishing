# FE-001 测试报告（TEST_REPORT）

- **任务编号**：`FE-001`
- **工作区 / 分支**：`E:\idle-fishing-fe001` / `dev/fe-001`（基线 `250f377f9df3ce8d1a4312f097268a51f61965ec`）
- **日期**：2026-11-29

> **测试环境严格区分声明**：真实后端 `ApplicationApi` 尚未实现，本轮 FE-001 业务交互验证基于严格隔离的 `MockApplicationApi` 调用轨迹及真实 Cocos 3.8.8 Web 构建产物内的 Chrome 运行验证；**不以 Mock 通过冒充真实后端联调或微信真机联调通过**。

## 1. 实际执行命令与结果总览

| # | 验证项 | 环境层级 | 实际命令 | 退出码 | 结果摘要 | 证据日志 |
|---|---|---|---|---:|---|---|
| 1 | 公共契约构建与一致性 | Node / Contracts | `npm run verify:contracts` | `0` | `CONTRACT-A1/A2/A3` **3/3 PASS**，Node + Cocos 消费者零错 | `evidence/05-verify-contracts.log` |
| 2 | FE-001 严格 TS 编译与自动化测试 | Node + Isolated Mock (`strict: true`) | `node tests/frontend/fe-001/run-fe001-tests.mjs` | `0` | **16/16 PASS**（0 fail / 0 skip） | `evidence/01-fe001-node-tests.log` |
| 3 | Cocos 前端全量类型检查 | Cocos Client TypeScript | `npm --prefix apps/game-client run typecheck` | `0` | **0 errors**（含全部 FE-001 新文件与 S0 文件） | `evidence/02-game-client-typecheck.log` |
| 4 | Cocos 3.8.8 Web 构建 | Cocos Creator 3.8.8 CLI | `npm --prefix apps/game-client run build:web` | `0` | 构建成功（Cocos raw exit `36`，产物校验 PASS） | `evidence/03-cocos-build-web.log` |
| 5 | FE-001 真实 Chrome Web 双视口 E2E | Real Chrome Web (`build/web-mobile`) + Isolated Mock | `node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir=reports/frontend/FE-001/evidence` | `0` | **6/6 PASS**，`consoleErr=0`、`pageErr=0`，产出 3 张竖/横屏实拍截图 | `evidence/04-fe001-web-e2e.log`、`evidence/fe001-web-e2e-results.json` |
| 6 | S0 FE-000 前端 Node 回归 | Node + Mock-WX | `npm --prefix apps/game-client run test:frontend` | `0` | **36/36 PASS**（0 回归） | `evidence/06-s0-fe000-node-regression.log` |
| 7 | S0 FE-000 真实 Chrome Web 回归 | Real Chrome Web (`build/web-mobile`) | `node tests/frontend/fe-000/verify-web-build.mjs --out-dir=reports/frontend/FE-001/evidence/s0-web-regression` | `0` | **40/40 PASS**（0 回归，`consoleErr=0`、`pageErr=0`） | `evidence/07-s0-fe000-web-regression.log` |
| 8 | S0 微信小游戏构建与静态审计 | Cocos Creator 3.8.8 + WeChat Audit | `npm --prefix apps/game-client run build:wechat` | `0` | **10/10 PASS**（含 `spike-pack` 分包注册与全部资产校验） | `evidence/08-s0-wechat-build-audit.log` |
| 9 | S0 后端共享核心回归 | Node + Cocos Core | `npm run verify` | `0` | **82/82 PASS**（0 回归） | `evidence/09-s0-backend-verify.log` |
| 10 | 真实后端 `ApplicationApi` 联调 | 真实后端 + 前端 | 未执行（后端 `game-application` 尚未实现） | N/A | **NOT_RUN / BLOCKED（待后续联调）** | 见 `ISSUE_REPORT.md` |
| 11 | 微信真机 FE-001 正式壳运行 | 微信小游戏真机 | 未执行（本轮仅 Web 与微信构建静态审计） | N/A | **NOT_RUN（待正式后端联调阶段一并实测）** | 见 `ISSUE_REPORT.md` |

## 2. FE-001 逐项用例核验矩阵

| 用例 ID | 覆盖内容 | Node/Mock | Chrome Web (`build/web-mobile`) | 微信实机 | 当前判定 |
|---|---|---:|---:|---:|---|
| `FE001-NAV-01` | 页面注册、进入/返回/替换、幂等重复进入、成对退订清理、销毁阻断 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `FE001-VP-01` | 窄屏 `320×568`、刘海竖屏 `390×844`、横屏 `844×390` 安全区与按钮可达/横幅可见 | PASS | PASS（实拍双视口截图） | NOT_RUN | **PASS（Mock + Web）** |
| `FE001-CONTRACT-01` | 严格 `import type` 消费 `@idle-fishing/contracts`、零契约复制、生产入口零 Mock 导入 | PASS | PASS | N/A | **PASS** |
| `FE001-ISOLATION-01` | 生产入口 `createProductionAppShell(null)` 保持 `PRODUCTION_UNBOUND`，禁止静默回退 Mock | PASS | PASS（真实 Web 包实测） | NOT_RUN | **PASS（Node + Web）** |
| `CMD-T20` | 初始存档确认前（`INITIALIZING`/`FROZEN`/`DELETED`）阻断业务命令；就绪后按 `seq`/`expectedRevision` 发送 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `FE001-CMD-FEEDBACK-01` | 正式 `CommandReply`（含 `baitOverflow`/提示）、`BUSY`、`STALE_REVISION` 刷新 projection、`SAVE_UNCERTAIN` 冻结，零乐观加资产 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `APP-T01` | 业务 `revision` 不变而 `runState`/`persistence` 变更时通过 `ApplicationUpdate` 刷新状态，绝不虚增 `revision` | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `APP-T02` | 在线自动挂机 `BAIT_REWARD_OVERFLOW` 仅在 commit 成功后发布；失败/不确定不发成功提示；UI 消费不二次发奖 | PASS | PASS（截图可证） | NOT_RUN | **PASS（Mock + Web）** |
| `APP-T03` | `OfflineReport.acc.baitOverflow` 按 `baitId` 稳定顺序汇总展示；检查点重读不重复累计 | PASS | PASS（横屏截图可证） | NOT_RUN | **PASS（Mock + Web）** |
| `APP-T04` | 退订幂等、监听器异常隔离、销毁立即退订并忽略在途异步迟到回调 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `SAVE-T13` | 损坏事务标记预览→绑定凭证 `ControlledCorruptMarkerRecoveryConfirmation`→`RECOVERED_VALID`；旧凭证重放被拒 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `SAVE-T14` | 预览后并发漂移返回 `CONCURRENT_RECOVERY_STATE_CHANGED` 并刷新预览、保持冻结拒绝自动复确；不可确认预览拒绝确认 | PASS | PASS（截图可证） | NOT_RUN | **PASS（Mock + Web）** |
| `CMD-T22` | `DELETED` 态 `initialize()` 不自动建档；`startNewGame()` 创建唯一新世代并进入 `RUNNING` | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `CMD-T23` | 并发重复调用及 `RUNNING` 后再次调用 `startNewGame()` 返回 `BUSY`/`NO_CHANGE`，不创多世代 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `CMD-T24` | `FROZEN`（普通存储故障/版本回退/`INITIAL_COMMIT_STATE_UNAVAILABLE`/损坏标记）下拒绝 `startNewGame()`，禁止绕过冻结 | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |
| `SAVE-T15` | `startNewGame()` 建档中途中断进入 `FROZEN`，拒绝创建第三世代且须走 `recoverStandard()` | PASS | PASS | NOT_RUN | **PASS（Mock + Web）** |

## 3. Real Chrome Web 双视口截图证据

- `evidence/fe001-web-portrait-home-overflow.png`：竖屏 `390×844`（安全区 `T=47 B=34`），展示 `home` 路由、`RUNNING` 状态、`START_FISHING` 正式回执、在线 `BAIT_REWARD_OVERFLOW` 通知及离线溢出汇总。
- `evidence/fe001-web-portrait-corrupt-drift.png`：竖屏 `390×844`，展示损坏事务标记并发漂移后的 `recovery` 路由、`FROZEN` 状态、`CONCURRENT_RECOVERY_STATE_CHANGED` 重预览提示及业务命令锁定。
- `evidence/fe001-web-landscape-reports-overflow.png`：横屏 `844×390`（安全区 `L=44 R=44 B=21`），展示 `reports` 路由与 `OfflineReport.acc.baitOverflow` 汇总完整适配。
