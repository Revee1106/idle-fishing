# FE-D05：三类环境构建、运行时与存储命名空间隔离规格（Build & Runtime Isolation Spec）

本文响应 `FE-003-PRE` §9（FE-D05），在 `ISS-005` 正式内容尚未交付的现实前提下，严格界定三类环境的入口、场景、产物目录、资源白名单、审计规则与持久化命名空间隔离。

---

## 1. 三类环境严格定义

| 维度 | 环境 1：BE-008 历史回归环境 | 环境 2：BE-009 真实持久化集成验收环境（FE-003 新增） | 环境 3：正式发行环境 |
| --- | --- | --- | --- |
| **定位** | 保留历史冻结验收基线与内存夹具行为比对 | 验证真实 BE-009 `createPersistentGameApplication` + 真实平台 `FilePort` / `SaveDomainLock` 端到端行为 | 面向玩家的正式 Web / 微信小游戏发行包 |
| **Git / 运行时来源** | 冻结分支 `dev/fe-002`（`66b70242` / `3a3d2a5b`），BE-008 `90fb179b`（`146` 文件 / `73` `.mjs` / `18e45170…0a0f`） | `dev/fe-003`，固定 BE-009 `03c64fc6`（经 `sync-be009-runtime.mjs` 同步并生成全新 `fe003-runtime-provenance.json`） | 同环境 2（固定 BE-009 `03c64fc6`，**绝不回退至 BE-008**） |
| **Cocos 场景与入口组件** | `Fe002Dev.scene` → `testing/Fe002DevBootEntry.ts`（内存存档） | 新增 `Fe003Dev.scene` → `testing/Fe003DevBootEntry.ts`（真实持久化） | `MainGame.scene` → `bootstrap/FormalGameBootEntry.ts` |
| **构建目标与配置** | `web-mobile-fe002-dev`（`buildConfig_web-mobile_fe002_dev.json`） | 新增 `web-mobile-fe003-dev`（`buildConfig_web-mobile_fe003_dev.json`，待 `DEC-06` 批准） | `web-mobile`、`wechatgame` |
| **构建产物目录** | `apps/game-client/build/web-mobile-fe002-dev/` | `apps/game-client/build/web-mobile-fe003-dev/` | `apps/game-client/build/web-mobile/`、`build/wechatgame/` |
| **配置来源** | `DevConfigFixture`（`RELEASE` 校验） | 显式标记的隔离测试配置 `DevConfigFixture`（`RELEASE` 校验，非 `experiment`） | 仅接受 `ISS-005` 正式内容包（`usage: 'RELEASE'`，拒绝 `experiment: true`） |
| **持久化实现** | 内存 `DevMemorySaveRepository`（仅验证 UI/控制器） | **强制真实** BE-009 `ThreeSlotSaveRepository` + `WebIndexedDbFilePort` + `createWebSaveDomainLock(navigator.locks)`（**禁止用内存假存档代替持久化验收**） | 真实 BE-009 `ThreeSlotSaveRepository` + 平台正式 `FilePort` + `SaveDomainLock` |
| **广告实现** | 默认 `undefined`（可选 `DevFakeAdCoordinator`） | 固定 `undefined`（真实 `AD_UNAVAILABLE`，不伪造广告） | 固定 `undefined`（预留 BE-010 端口，零模拟广告代码） |
| **缺配置/缺锁时行为** | 运行开发内存模式 | Web 下若缺 `indexedDB` 或 `navigator.locks` 真实 fail-closed（不回落内存） | **强制保持 `PRODUCTION_UNBOUND`**，绝不回退至内存存档、测试夹具或旧 BE-008 运行时 |

---

## 2. 资源白名单（`build-cocos.mjs` `TARGET_ASSET_ALLOWLISTS`）变更规范

保持 `.build-staging/<target>/` 物理隔离编译机制、`script.loose=false` 与 `NEW-06` 故障失败关闭清理语义不变。

### 2.1 `FORMAL_CORE_ASSETS`（`web-mobile` / `wechatgame`）允许新增项
仅允许加入**零 `testing/`、零 `game-core` 依赖**的 3 个正式平台端口文件（及其 `.meta`）：
- `scripts/platform/WebIndexedDbFilePort.ts`
- `scripts/platform/WeChatFsFilePort.ts`
- `scripts/platform/RuntimeIdentityProvider.ts`

（继续保留已有 `PlatformTypes.ts`、`RuntimeClockProvider.ts`、`WeChatLifecycleProvider.ts`；**严格继续排除**旧 S0 `BrowserFilePort.ts`、`WeChatFilePort.ts`、`SingleWriterSaveCoordinator.ts`、`FaultInjectingFilePort.ts`、`ExperimentalAdProvider.ts`、`PlatformVerificationSuite.ts` 及全部 `scripts/testing/`。）

### 2.2 新增 `web-mobile-fe003-dev` 目标白名单
- 场景：`scenes/Fe003Dev.scene`（及 `.meta`）
- 正式核心脚本：`scripts/app`、`scripts/runtime-dist`、`scripts/platform/{PlatformTypes,RuntimeClockProvider,WeChatLifecycleProvider,WebIndexedDbFilePort,WeChatFsFilePort,RuntimeIdentityProvider}.ts`、`scripts/ui/*`
- 隔离测试脚本：`scripts/testing/{DevConfigFixture,Fe003DevBootEntry}.ts`（以及可选受控 `FaultInjectingFilePort` 仅在显式故障测试模式下通过单独开关挂载；默认交互模式直接直连真实 `WebIndexedDbFilePort`）
- **不包含** `DevMemorySaveRepository` 或 `MockApplicationApi`，从编译源头杜绝 FE-003 持久化集成包误用内存假存档。

---

## 3. 正式包隔离审计规则升级（`audit-build-isolation.mjs`）

- `FORBIDDEN_FORMAL_MODULES` 新增禁止项：`Fe003DevBootEntry.ts`、`Fe003Dev.scene`、`DevPersistentPorts.ts`（若有）；
- 继续禁止全部原有 18 个禁用模块（含旧 S0 `BrowserFilePort.ts`、`WeChatFilePort.ts`、`SingleWriterSaveCoordinator.ts`、`DevConfigFixture.ts`、`DevRuntimePorts.ts`、`Fe002DevBootEntry.ts`、`MockApplicationApi.ts` 等）与测试隐藏标记；
- 校验正式包 `assets/main/index.js` 中包含真实 BE-009 正式符号（`createPersistentGameApplication`、`ThreeSlotSaveRepository`、`createWebSaveDomainLock`），确认正式包运行的是 BE-009 而非旧 BE-008；
- 保持对历史归档失败样例的负向自检能力（确保审计脚本不会“永远通过”）。

---

## 4. 存储命名空间与物理数据库隔离（防污染规则）

为彻底防止 S0 遗留实验存档、FE-003 开发测试存档与正式玩家存档互相污染，设计三套完全独立的物理存储命名空间（待 `DEC-04` 批准）：

| 环境 | Web IndexedDB 数据库名 | Web 键值前缀 / `storageDomain` | 微信 `USER_DATA_PATH` 子目录 | 微信 `storageDomain` | Web Lock 锁名 |
| --- | --- | --- | --- | --- | --- |
| **S0 遗留实验（只读忽略，永不迁移）** | `idle_fishing_fs_v1` | `idle_fishing_spike_fs:*` | `idle_fishing/` | （无正式域） | （历史） |
| **FE-003 开发持久化验收（环境 2）** | `idle_fishing_fe003_dev_v1` | `dev.fe003.web.persistent/<file>` | `idle_fishing_fe003_dev_v1/` | `dev.fe003.wechat.persistent` | `idle-fishing:save:dev.fe003.web.persistent` |
| **正式发行环境（环境 3）** | `idle_fishing_prod_v1` | `prod.web.main/<file>` | `idle_fishing_prod_v1/` | `prod.wechat.main` | `idle-fishing:save:prod.web.main` |

**安全保证**：
1. 物理上分库（IndexedDB 不同 databaseName）且分目录（微信不同 `USER_DATA_PATH` 子目录），即便同源同时打开开发集成页与正式页，测试清档/故障注入也**零可能**触及正式存档或 S0 遗留存档；
2. Web Lock 名称由 BE-009 `createWebSaveDomainLock` 自动拼接 `idle-fishing:save:${domain}`，开发域与正式域天然不互相阻塞。
