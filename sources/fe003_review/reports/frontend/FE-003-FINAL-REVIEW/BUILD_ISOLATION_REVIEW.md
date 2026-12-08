# BUILD_ISOLATION_REVIEW（B6 / DEC-05 / DEC-06 / ISS-005 零副作用）

- 被审候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 复核对象：`apps/game-client/scripts/build-cocos.mjs`、`assets/scripts/bootstrap/FormalGameBootEntry.ts`、`testing/Fe003DevBootEntry.ts`、`build-configs/*.json`、`tests/frontend/fe-002-r1/audit-build-isolation.mjs`、`tests/frontend/fe-000/verify-wechat-build.mjs`
- 结论：**PASS**（6 目标构建成功、4 目标隔离审计 PASS、微信静态审计 10/10；3 项非阻断观察见 §6）

## 1. 构建期隔离机制（源码）

`build-cocos.mjs` 对每个目标：

1. **先删旧输出**：`fs.rmSync(outDir)` 在 try 之前执行，任何失败都不留旧产物（无"旧产物被当成本次产物"的窗口）。
2. **强制干净重建 BE-009 运行时**：`spawnSync(process.execPath, [sync-be009-runtime.mjs, '--build'])`，失败即中止。
3. **隔离 staging**：`.build-staging/<target>/` 从零创建，只复制 `TARGET_ASSET_ALLOWLISTS[target]` 中显式列出的资源（`.creator`/`settings`/`profiles`/`tsconfig.json`/`package.json` 另行复制）。
4. **正式目标预检**：`web-mobile` / `wechatgame` 在 staging 完成后按 `FORBIDDEN_STAGED_FORMAL_PATTERNS`（`scripts/testing/`、`DevConfigFixture`、`Fe00xDevBootEntry`、`MockApplicationApi`、`BootEntry.ts`、`FaultInjectingFilePort`、`ExperimentalAdProvider`、`PlatformVerificationSuite`、`BrowserFilePort`、`WeChatFilePort`、`SingleWriterSaveCoordinator`、`FormalShellView`、`OverviewPage`、`PlatformPage`、`PageRouter`、`ResponsiveCanvas`、`SharedCoreBridge`、`*.scene` 之外的非正式场景、`spike_fixture.json`、`spike_badge.png`）逐文件正则扫描，命中即抛错。
5. **Cocos 构建**：`--project <staging> --build configPath=<config>`；`Missing class:`/`Script ... is missing or invalid` 视为失败。
6. **产物后置审计**：`web-mobile`/`web-mobile-fe002-dev`/`web-mobile-fe003-dev` 检查必需文件并跑 `audit-build-isolation.mjs --targets=<t>`；`wechatgame` 额外跑 `verify-wechat-build.mjs` + 隔离审计；失败即删产物并 exit≠0。
7. **staging 清理**：`finally { fs.rmSync(stagingDir) }`。

形式化允许清单（`FORMAL_CORE_ASSETS`）只含：`resources/textures/white_pixel.png`、`scenes/MainGame.scene`、`scripts/app/*`、`scripts/bootstrap/FormalGameBootEntry.ts`、`scripts/platform/{PlatformTypes,RuntimeClockProvider,RuntimeIdentityProvider,WebIndexedDbFilePort,WeChatFsFilePort,WeChatLifecycleProvider}.ts`、`scripts/runtime-dist/`、`scripts/ui/{CodeFirstFactory,ConfirmDialog,GameTheme,MainGameShellView}.ts` + `scripts/ui/panels/`。
⇒ 正式目标**物理上**不含 `scripts/testing/`、`BootEntry.ts`、`Fe002DevBootEntry.ts`、`Fe003DevBootEntry.ts`、`DevRuntimePorts.ts`、`MockApplicationApi.ts`、`SingleWriterSaveCoordinator.ts`、`FormalShellView.ts`、其他场景。

## 2. 本轮实跑结果（6 构建 + 4 目标审计 + 微信静态审计）

| 目标 | 构建 | 产物文件数 | 字节 | launchScene | 审计 |
|---|---|---|---|---|---|
| `web-mobile` | exit 0（138s） | 25 | 2,646,626 | `db://assets/scenes/MainGame.scene` | PASS 9/9 checks |
| `wechatgame` | exit 0（134s） | 37 | 2,558,567 | `db://assets/scenes/MainGame.scene` | PASS 10/10 checks |
| `web-mobile-fe003-dev` | exit 0（82s） | 25 | 2,667,614 | `db://assets/scenes/Fe003Dev.scene` | PASS 5/5 checks |
| `web-mobile-fe002-dev` | exit 0（87s） | 25 | 2,655,775 | `db://assets/scenes/Fe002Dev.scene` | PASS 3/3 checks |
| `web-mobile-fe001-dev` | exit 0（88s） | — | — | `Boot.scene`（历史目标） | 构建内必需文件检查 PASS |
| `web-mobile-s0` | exit 0（60s） | — | — | `Boot.scene`（历史目标） | 构建内必需文件检查 PASS |

证据：`evidence/stage-e/C00..C05-build-*.log`、`evidence/stage-e/isolation-audit.json`、`evidence/stage-e/wechat-build-audit.json`。

`OVERALL: PASS`；`web-mobile` 的 provenance 检查 detail：
`verified independent frozen BE-009 fingerprint combined=3353d7f4… node=v24.20.0 ts=5.9.3`。

微信静态审计 10/10：`wechatgame_dir_exists`、`main_game_js`、`project_config_json`、`game_json_subpackages_registered`、`subpackage_root_exists`、`subpackage_entry_js`、`subpackage_bundle_config`、`subpackage_manifest_asset`、`subpackage_icon_png`、`settings_json_subpackages`（`appid=touristappid`、`compileType=game`、`deviceOrientation=portrait`）。

## 3. 正式包与 dev 包的内容对照

| 检查 | `web-mobile` / `wechatgame` | `web-mobile-fe003-dev` |
|---|---|---|
| 禁止 dev 模块注册（System.register / `chunks:///_virtual/*`） | 0 命中 | 允许（需含 `Fe003DevBootEntry`） |
| 禁止 dev/mock/fixture 标记（37 个 marker） | 0 命中 | 仅禁 `DevMemorySaveRepository`/`MockApplicationApi`/`DevFakeAdCoordinator` |
| 必需正式符号（12 个） | 全部存在 | — |
| 真实 BE-009 持久化符号 | `createPersistentGameApplication`、`ThreeSlotSaveRepository`、`WebIndexedDbFilePort`、`createWebSaveDomainLock` 均存在 | 同左 + `__FE003_DEV_HARNESS__` |
| `node:*` 内建导入 | 0 | 0 |
| S0 spike 资产 | `web-mobile` 0；`wechatgame` 仅 `subpackages/spike-pack`（见 §6 O-2） | 无 |

## 4. ISS-005 缺失时的零副作用（DEC-05）

`FormalGameBootEntry.bootstrap()` 的行为链：

1. `detectRuntimeEnv()` 分派 Web / WeChat；
2. Web：`WebIndexedDbFilePort.isSupported()` 为真则**仅构造** FilePort 实例（构造函数只做域/库名校验，无 IO）；`navigator.locks` 存在则构造锁；
3. WeChat：`lock = null` 且追加 `WECHAT_RELIABLE_LOCK_UNSUPPORTED` / `WECHAT_CLOCK_UNIT_UNVERIFIED`（不伪造内存锁）；
4. `assembleProductionApplication({ versions: null, ... })` → 因 ISS-005 缺失进入 `PRODUCTION_UNBOUND`，**不调用** `createPersistentGameApplication`；
5. `createProductionAppShell(null, blockedReasons)` → 控制器 `app=null`，任何 `initialize()` 都返回 `REAL_APPLICATION_API_NOT_YET_BOUND`；
6. `MainGameShellView` 以 `enableAutoTicker:false` 挂载，正式入口不自动 tick。

独立证据（真实 Chrome，本轮复跑）：

```
R1_02_formal_maingame_zero_prod_db: PASS
bindingMode: PRODUCTION_UNBOUND
blockedReasons: ["FORMAL_CONTENT_CONFIG_MISSING (ISS-005: config/rules & config/content not yet delivered)"]
hasProdDb: false
```

⇒ 正式入口：**零建库、零写入、零世代/标记**，且阻断原因只有 ISS-005（其余端口就绪时才成立的断言）。

`verify-fe003-chrome-persistence.mjs` 的 25 项（本轮 25/25 PASS，`zero_console_or_page_errors` 通过）进一步覆盖：P01 首启、P03 鼠标购买、P05 离线报告持久化、P11 冻结/删除/新游戏，以及 `P13_8_missing_web_locks_fail_closed`（缺 Web Locks 时 fail-closed，而非回退内存锁）。

## 5. DEC-06 开发目标

`Fe003DevBootEntry`（仅进 `web-mobile-fe003-dev`）：

- 真实 `WebIndexedDbFilePort({ databaseName: 'idle_fishing_fe003_dev_v1' })` + 真实 `createWebSaveDomainLock(navigator.locks)` + 真实 `createPersistentGameApplication`；
- 使用 `DevConfigFixture.buildValidatedDevConfigPack()` 提供正式引擎配置（非 mock ApplicationApi）；
- `createPassThroughFaultFilePort()` 包裹真实端口以支持暂停/异常注入，**不替换**存储实现；
- 审计断言 `fe003_dev_bundle_has_real_be009_persistence` 与 `fe003_dev_bundle_zero_ram_save_or_fake_ad` 均 PASS；
- 正式包对该入口的实现文件、harness 标记、库名 `idle_fishing_fe003_dev_v1`、域 `dev.fe003.web.persistent` 全部 0 命中（`FORBIDDEN_FORMAL_MARKERS` 覆盖）。

## 6. 观察项（非阻断）

- **O-1（产物内嵌运行时字节未哈希绑定）**：详见 `RUNTIME_PROVENANCE_REVIEW.md` §7 O-1 与 OBS-04（`B2`/`B3`）。缓解：每次构建前强制 `sync --build` + 先删旧产物。
- **O-2（正式微信包携带 `spike-pack` 子包）**：`wechatgame` 允许清单包含 `subpackages/spike-pack`，产物实际为 7 个文件（`config.json`、`game.js`、2 个 import json、3 个 icon/texture 资源），**不含任何 dev/mock/harness 代码或 fixture**；`web-mobile` 不含该子包。该差异继承自 FE-002 冻结基线（非 FE-003 引入），但发布打包时应决定是否保留。
- **O-3（staging 复制 `settings/`、`profiles/`）**：`stageIsolatedProject()` 复制整目录的 `settings` 与 `profiles`。审计只校验产物 `src/settings.json` 的 launchScene 与 scene 清单，未校验 staging 期 `profiles/` 是否引用了未打包场景。属可接受的编辑器元数据，建议后续在 CI 中对 `profiles/` 做同样 allowlist。

## 7. 结论

正式构建在"物理资源隔离 + 构建前预检 + 构建后双审计（隔离 + 微信静态）"三层约束下成立；`MainGame.scene` 在 ISS-005 缺失时 `PRODUCTION_UNBOUND` 且**零建库零写入**；dev 目标使用真实 BE-009 持久化而非内存 mock；正式包无 dev/mock/fixture/内存锁痕迹。**判定：PASS / CLOSED**，附 3 项非阻断观察。
