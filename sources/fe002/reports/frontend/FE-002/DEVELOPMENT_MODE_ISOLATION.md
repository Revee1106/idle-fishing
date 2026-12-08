# FE-002 开发模式隔离证明（DEVELOPMENT_MODE_ISOLATION）

## 1. 隔离原则与架构设计

在 BE-009（真实持久化/离线结算）、BE-010（真实广告发奖）与 ISS-005（正式内容配置）尚未交付的并行开发阶段，前端严格执行**物理与编译期双层隔离**：

1. **目录与静态依赖隔离**：
   - 正式模块：`assets/scripts/app/`、`assets/scripts/bootstrap/`、`assets/scripts/platform/`、`assets/scripts/ui/`。
   - 隔离开发模块：`assets/scripts/testing/`（含 `DevConfigFixture.ts`、`DevRuntimePorts.ts`、`Fe002DevBootEntry.ts` 及旧 FE-001 模拟模块）。
   - 正式模块禁止任何形式导入 `testing/`，且 `createIsolatedDevGameApplication()` 强制要求显式令牌 `{ explicitDevAssembly: true }`。
2. **场景与构建目标隔离**：
   - **正式 Web 构建**（`buildConfig_web-mobile.json`）：仅打包 `MainGame.scene`（挂载 `FormalGameBootEntry`），排除 `Fe002Dev.scene` 与旧 S0 `Boot.scene`。
   - **正式微信构建**（`buildConfig_wechatgame.json`）：仅打包 `MainGame.scene`，排除 `Fe002Dev.scene` 与 `Boot.scene`。
   - **隔离开发验证构建**（`buildConfig_web-mobile_fe002_dev.json`）：独立输出至 `build/web-mobile-fe002-dev/`，入口为 `Fe002Dev.scene`（挂载 `Fe002DevBootEntry`），页面标题明确标注 `[DEV 隔离装配 · 真引擎]`。
   - **历史 S0 技术验证构建**（`buildConfig_web-mobile_s0.json`）：独立保留于 `build/web-mobile-s0/`，不与正式游戏主入口混用。
3. **正式入口 Fail-Closed 门禁**：
   - `assembleProductionApplication()`（`ProductionRuntimeAssembly.ts`）显式核查：
     - `FORMAL_CONTENT_CONFIG_MISSING`（ISS-005）
     - `REAL_PERSISTENCE_UNAVAILABLE`（BE-009）
     - `IDENTITY_PROVIDER_MISSING`
     - `STORAGE_DOMAIN_MISSING`
   - 任意一项缺失时立即返回 `PRODUCTION_UNBOUND` 阻断结果，**绝不静默回退至 `DevMemorySaveRepository`、`DevFakeAdCoordinator` 或 `DevConfigFixture`**。
4. **广告与离线报告诚实边界**：
   - 隔离开发装配默认 `enableFakeAdCoordinator: false`，保持真实 `AD_UNAVAILABLE`。
   - 仅当测试显式开启 `DevFakeAdCoordinator` 时验证协议交接，绝不伪造 `REWARDED`、不实现第二套广告事务、不修改玩家金币/鱼饵/属性/离线额度。
   - `OfflineReport` 仅展示受控只读夹具，浏览与关闭均不触发任何二次发奖。

---

## 2. 自动化隔离验证证据

| 验证项 | 验证手段 | 实测结果 | 证据文件 |
| :--- | :--- | :---: | :--- |
| 正式代码零 `testing/` 导入 | FE-002 **A01**（全量静态扫描 `app/`、`bootstrap/`、`ui/`） | **PASS**（0 违规引用） | `tests/frontend/fe-002/fe002-controller-unit.test.ts` |
| 正式构建配置场景隔离 | FE-002 **A02**（检查 `buildConfig_web-mobile.json` 与 `buildConfig_wechatgame.json`） | **PASS**（唯一入口 `MainGame.scene`） | `tests/frontend/fe-002/fe002-controller-unit.test.ts` |
| 正式装配 fail-closed 单元测试 | FE-002 **A03** + **A04** + FE-001 `FE001-ISOLATION-01` | **PASS**（返回 `PRODUCTION_UNBOUND`） | `tests/frontend/fe-002/fe002-controller-unit.test.ts` |
| 正式 Web 构建 Chrome 运行态实测 | Chrome 打开 `build/web-mobile` (`MainGame.scene`) | **PASS**（`bindingMode=PRODUCTION_UNBOUND`, `hasDevHarness=false`, `hasSpikeHarness=false`, 展示全部 4 条阻断原因） | `evidence/web-prod-blocked.png`、`evidence/web-e2e-report.json` |
| 微信构建静态产物隔离审计 | `node tests/frontend/fe-002/audit-fe002-wechat.mjs` | **PASS**（`launchScene=db://assets/scenes/MainGame.scene`, `dev_and_s0_scenes_excluded_from_settings=PASS`） | `evidence/wechat-build-audit.json` |
