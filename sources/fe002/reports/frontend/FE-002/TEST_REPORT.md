# FE-002 测试报告（TEST_REPORT）

## 1. 测试环境与工具版本

- **执行日期（UTC）**：`2026-12-04`
- **操作系统**：Windows
- **Node.js**：`v24.20.0`
- **TypeScript**：`5.9.3`
- **Cocos Creator CLI**：`3.8.8`（`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`）
- **浏览器引擎**：Google Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`，真机竖屏模拟 `390x844@2x`）
- **微信开发者工具 CLI**：本机未安装（已核查 `C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat` 与 `D:\微信web开发者工具\cli.bat`，均不存在）

---

## 2. 执行汇总表

| 测试层级 / 套件 | 命令 | 结果 | 统计 | 证据路径 |
| :--- | :--- | :---: | :---: | :--- |
| BE-008 正式产物烟测 | `npm run smoke:be008:dist` | **PASS** | Node + Cocos ESM 实装通过 | 终端回执 |
| 客户端 TypeScript 类型检查 | `cd apps/game-client && npm run typecheck` | **PASS** | 0 errors（含 `cc.d.ts`） | 终端回执 |
| FE-000 回归套件 | `node tests/frontend/fe-000/run-node-tests.mjs` | **PASS** | **36 / 36 PASS** | 终端回执 |
| FE-001 回归套件（严格 TS + 单元测试） | `node tests/frontend/fe-001/run-fe001-tests.mjs` | **PASS** | **32 / 32 PASS** | 终端回执 |
| FE-002 A 类 + B 类自动化测试 | `node tests/frontend/fe-002/run-fe002-tests.mjs` | **PASS** | **19 / 19 PASS**（A 类 7 + B 类 12） | 终端回执 |
| Cocos `web-mobile` 正式构建 | `node apps/game-client/scripts/build-cocos.mjs web-mobile` | **PASS** | 36 files, 2736.86 KB, raw exit 36 | `build/web-mobile` |
| Cocos `web-mobile-fe002-dev` 开发构建 | `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev` | **PASS** | 36 files, 2736.86 KB, raw exit 36 | `build/web-mobile-fe002-dev` |
| Cocos `wechatgame` 构建 + 内置审计 | `node apps/game-client/scripts/build-cocos.mjs wechatgame` | **PASS** | 41 files, 2648.32 KB, 内置 10/10 PASS | `build/wechatgame` |
| FE-002 C 类：Chrome 真 Cocos Web E2E | `node tests/frontend/fe-002/verify-fe002-web.mjs` | **PASS** | **14 / 14 PASS**, 14 张实拍截图, 0 console/page error | `evidence/web-e2e-report.json` + `evidence/web-*.png` |
| FE-002 C 类：微信构建静态产物审计 | `node tests/frontend/fe-002/audit-fe002-wechat.mjs` | **PASS** | **8 / 8 PASS**（仅静态审计） | `evidence/wechat-build-audit.json` |
| 微信开发者工具 / 真机 FE-002 运行验证 | — | **NOT_RUN** | 本机无微信开发者工具 CLI 与真机环境 | `ISSUE_REPORT.md` |
| BE-009 真实三槽持久化与离线补算验证 | — | **BLOCKED** | 等待 BE-009 交付 | `ISSUE_REPORT.md` |
| BE-010 真实广告发奖与微信激励视频验证 | — | **BLOCKED** | 等待 BE-010 交付（ISS-001） | `ISSUE_REPORT.md` |

---

## 3. FE-002 A 类与 B 类用例明细（19 / 19 PASS）

### Category A — 隔离、错误映射、导航与驱动（7 / 7 PASS）
- **A01**：静态扫描确认正式生产模块（`app/`、`bootstrap/`、`ui/`）对 `testing/` 或开发夹具零引用。
- **A02**：构建配置核验确认正式 `buildConfig_web-mobile.json` 与 `buildConfig_wechatgame.json` 严格以 `MainGame.scene` 为唯一入口，排除 `Boot.scene` 与 `Fe002Dev.scene`。
- **A03**：`assembleProductionApplication()` 在缺少正式内容或真实持久化时严格保持 `PRODUCTION_UNBOUND`，返回完整缺失原因。
- **A04**：`createProductionAppShell(null)` 保留 FE-001 未绑定 fail-closed 语义。
- **A05**：全部 43 个 `ErrorCode` 与 17 个 `SaveFailure` 均映射到非空可读中文提示。
- **A06**：`ShellRouter` 遍历全部 FE-002 面板路由且保持挂载/退订生命周期安全。
- **A07**：`GameForegroundTicker` 仅在前台 + `RUNNING` + `READY` 时推进，在 `onHide` 或销毁后彻底停止。

### Category B — 真实 BE-008 引擎与 ApplicationApi 端到端测试（12 / 12 PASS）
- **B01**：真实引擎装配、并发共享 `initialize()`、重复进入幂等不重建存档、组件销毁后拦截迟到回执。
- **B02**：完整真实钓鱼闭环：`START_FISHING` → 真实 `tick` 推进 → 真实结算（等级/经验/金币/鱼获增长）→ `STOP_FISHING` → `PAUSED`/`RESUME_FISHING`。
- **B03**：非法装备/钓位/地区切换被真实拒绝且 UI 不自动替用户更换目标；合法解锁 `region.river` 并切换装备与地区成功。
- **B04**：真实属性分配 `ALLOCATE_STATS`、免费与金币 `RESET_STATS`；无 `AdCoordinator` 时广告重置真实返回 `AD_UNAVAILABLE`。
- **B05**：商店 `BUY` 成功与失败路径（`ALREADY_OWNED`、`INSUFFICIENT_GOLD`、`STOCK_LIMIT`）及仓库/鱼缸槽位扩容。
- **B06**：仓库分页 + 不透明 `cursor` 原样传递 + `STALE_REVISION` 归首页、手动锁定与保护鱼出售二次确认（`FISH_PROTECTED` -> `confirmProtected: true`）、鱼获档案查询、以及满仓触发真实 `PENDING` 后转入/出售与恢复垂钓。
- **B07**：水族馆 `BUY_TANK`、`UPGRADE_TANK`、合法 `MOVE_FISH` 与非法移鱼拒绝（`TANK_INCOMPATIBLE` / `INVALID_ARGUMENT`）。
- **B08**：`SET_POLICIES` 真实生效 + 隐藏信息白名单验证（未发现 `species.hidden`、未解锁 `region.secret`、未拥有 `rod.special`、未完成 `achievement.hidden`、复合条件 `achievement.complex` 均不泄露隐藏细节）。
- **B09**：连点 `BUSY` 阻断、保留原信封的合法幂等重放、`STALE_REVISION` 不消费新 `seq`。
- **B10**：持久化 `FROZEN` 写门禁（业务 revision 不变）、标准恢复 `STANDARD`、受控损坏标记预览/漂移重确认（`CONCURRENT_RECOVERY_STATE_CHANGED`）、两步删档 → `DELETED` → 显式 `startNewGame` 新世代。
- **B11**：生命周期 `onHide` → `BACKGROUND` → `onShow` → `OFFLINE_SETTLING` 期间禁止资产命令并暂停前台 ticker。
- **B12**：5 类广告无协调器保持 `AD_UNAVAILABLE`、隔离 `FakeAdCoordinator` 交接不伪造 `REWARDED`；受控 `OfflineReport` 只读展示不二次发放金币。

---

## 4. FE-002 C 类：真实 Cocos Web Chrome 端到端验证（14 / 14 PASS）

在真实构建出的 `build/web-mobile`（正式入口）与 `build/web-mobile-fe002-dev`（隔离开发入口）上通过无头 Chrome (`390x844@2x`) 实跑，完整结果见 `evidence/web-e2e-report.json`，14 张实拍截图位于 `reports/frontend/FE-002/evidence/`：

1. `fe002_web_prod_fail_closed_no_dev_fallback` — **PASS**（`web-prod-blocked.png`：正式入口处于 `PRODUCTION_UNBOUND`，列出 4 项阻断原因，无 dev/spike 夹具）
2. `fe002_web_dev_boot_real_engine_running` — **PASS**（`web-dev-01-home-idle.png`：`RUNNING` + `READY`，真实 BE-008 引擎初始化成功）
3. `fe002_web_dev_real_fishing_loop` — **PASS**（`web-dev-02-home-caught.png`：真实抛竿结算 3 条鱼、Lv.1→Lv.3、金币 300→400、仓库 3/8）
4. `fe002_web_dev_gear_unlock_region` — **PASS**（`web-dev-03-gear.png`：解锁 `region.river`，公开目录隐藏 `region.secret` 与 `rod.special`）
5. `fe002_web_dev_stats_allocate` — **PASS**（`web-dev-04-stats.png`：真实分配力量+2、技巧+1，未分配点 10→7）
6. `fe002_web_dev_shop_buy` — **PASS**（`web-dev-05-shop.png`：商店购买真实扣费 `goldDelta=-80`，余额 270）
7. `fe002_web_dev_warehouse_lock_and_protect` — **PASS**（`web-dev-06-warehouse.png`：锁定 1 条鱼并验证保护出售返回 `FISH_PROTECTED`）
8. `fe002_web_dev_aquarium_buy_and_move` — **PASS**（`web-dev-07-aquarium.png`：购买 `tank.basic` 并将鱼移入展示）
9. `fe002_web_dev_policies_submit` — **PASS**（`web-dev-08-policies.png`：提交 `SMART_SELL` 与自动补货策略生效）
10. `fe002_web_dev_collection_hidden_whitelist` — **PASS**（`web-dev-09-collection.png`：图鉴展示已发现鱼种与公开剪影，隐藏 `species.hidden` 与 `achievement.hidden`）
11. `fe002_web_dev_ads_unavailable` — **PASS**（`web-dev-10-ads.png`：5 类广告全部展示真实 `AD_UNAVAILABLE`）
12. `fe002_web_dev_reports_readonly` — **PASS**（`web-dev-11-reports.png`：离线报告只读展示，金币零变动）
13. `fe002_web_dev_frozen_recover_delete_newgame` — **PASS**（`web-dev-12-frozen.png`、`web-dev-13-deleted.png`：`SAVE_UNCERTAIN`→`FROZEN`→`STANDARD` 恢复→两步删档 `DELETED`→`startNewGame` 重新进入 `RUNNING`）
14. `fe002_web_zero_console_and_uncaught_errors` — **PASS**（0 控制台错误、0 未捕获异常）

---

## 5. 微信小游戏构建与静态审计（8 / 8 + 10 / 10 PASS；真机 NOT_RUN）

- 构建产物目录：`apps/game-client/build/wechatgame`（41 files, `2648.32 KB`，合并包指纹 SHA-256：`173f85c4218c91f45cd7cb0cf931200b51376ddc676f56d0c4be70bd1307c4ac`）。
- 审计通过项：入口场景严格为 `db://assets/scenes/MainGame.scene`、`Fe002Dev.scene` 与 `Boot.scene` 均已排除、`game.js`/`game.json`/`project.config.json` 完整、正式引擎与入口符号存在、主包零 Node 内置依赖、分包 `spike-pack` 合规。
- **诚实声明**：本轮仅完成微信构建与静态产物审计，**未在微信开发者工具或微信真机执行 FE-002 运行态测试**（状态：`NOT_RUN`）。
