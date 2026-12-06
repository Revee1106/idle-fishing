# FE-003-PRE 基线与实际源码依赖分析报告

本文基于对 `E:\idle-fishing-frontend`（`dev/fe-003` 起点 `3a3d2a5b`）及只读 `git show` 核查固定 BE-009 提交（`03c64fc6` / `f152de61`）的实际源码与 Git 对象得出。

---

## 1. Git 拓扑与双分支文件重叠实证

经 `git merge-base` 与 `git diff --name-only` 实测：

| 对比对 | 实测结果 |
| --- | --- |
| `merge-base(FE-002-FINAL 3a3d2a5b, BE-009 03c64fc6)` | `90fb179b029bbe3a894118bfe2fd93d53eacec3d`（BE-008 冻结基线） |
| `merge-base(FE-002-FINAL 3a3d2a5b, BE-009-FINAL f152de61)` | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| `merge-base(FE-002-FINAL 3a3d2a5b, main 6115f52e)` | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| `merge-base(BE-009 03c64fc6, main 6115f52e)` | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| FE-002 改动文件数（`90fb179b..3a3d2a5b`） | **693** 个文件（100% 位于 `apps/game-client/`、`tests/frontend/`、`reports/frontend/`） |
| BE-009 改动文件数（`90fb179b..f152de61`） | **453** 个文件（位于 `docs/interfaces/`、`packages/`、`package.json`、`tests/backend/`、`reports/backend/`） |
| **两分支交集（重叠文件数）** | **`0`（零重叠、零潜在合并冲突）** |

---

## 2. BE-008 → BE-009 实际代码与构建变化盘点

对比 `90fb179b` → `03c64fc6` 非报告文件变更：

### 2.1 设计文档与公共契约（设计方所有权，BE-009 已获批同步）
- 新增：`docs/interfaces/22-BE-009补充设计决议.md`（BE-009-D01：C01～C04）、`docs/interfaces/23-BE-009-R2补充设计决议.md`（D02/D03/FR-001～FR-006）。
- 修改：`docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts`（完全对称，+8/-2 行；详见 [`CONTRACT_AND_VERSION_IMPACT.md`](CONTRACT_AND_VERSION_IMPACT.md)）：
  - `CatchArchive` 新增可选内部持久化字段 `importantEventIds?: Id[]` 与 `acquiredSpecialRodIds?: Id[]`（不进入 `PublicCatchArchive`）；
  - 新增 `RecoveryFailureReason = SaveFailure | 'CLOCK_ERROR'`，并用于 `RecoveryResult` 的 `FAILED.reason`。

### 2.2 根构建脚本与工作区 ESM 发射器
- `package.json`：
  - `build`、`build:workspaces`、`build:cocos`、`typecheck`、`typecheck:cocos`、`test` 补齐前置工作区预构建，支持 clean checkout 直接执行；
  - 新增 `test:be009` 与 `verify:be009`。
- `packages/game-application/scripts/emit-cocos-mjs.mjs`：
  - `BARE_REWRITES` 新增 `['@idle-fishing/game-core/environment', '../../../game-core/dist/cocos/environment/index.mjs']`（供 `save-migration.ts` 引用 `initializeEnvironment`）。

### 2.3 后端核心与应用层新增/变更模块
- `packages/game-core/src/engine/`：新增 1 个源码文件 `settlement-assets.ts`，修改 `gold.ts`、`index.ts`、`rewards.ts`、`settle.ts`、`start.ts`（实现对象身份分配水位与捕获档案特殊竿/重要事件事实记录）。
- `packages/game-application/src/`：新增 **7 个源码文件**：
  - `save-domain-lock.ts`（导出 `createWebSaveDomainLock`、`WebSaveLockManager`）
  - `save-format.ts`（导出三槽及 3 份元数据固定相对路径：`save_slot_0/1/2.json`、`save_generation.json`、`save_history_meta.json`、`save_tx_state.json`）
  - `save-migration.ts`（导出 `loadPersistentVersions`、`createSaveMigration`、`SchemaMigrationStep`）
  - `save-repository.ts`（导出 `ThreeSlotSaveRepository`、`SaveDomainLock`、`ThreeSlotSaveOptions`）
  - `save-retention.ts`（档案与流水安全裁剪）
  - `save-schema.ts`（存档结构校验）
  - `save-validation.ts`（`validateObjectIdentity`、`validateSaveState`、`validateSaveStateWithIdentity`）
- 修改 `application.ts`、`index.ts`、`ports.ts`：
  - 新增 `createPersistentGameApplication(options: PersistentGameApplicationOptions)`；
  - `GameApplication` 在接入真实 `formalSave` 后开放 `FROZEN` 态下的两步合法删除（关闭 `FE002-H02` 限制）及完整离线补算与 `onShow()` 报告落盘（按 D01 C01 通过 `subscribe` + `read.reports()` 消费）；
  - `GameApplicationOptions` 新增可选 `recoveryOwner?: RecoveryOwner`、`migration?: MigrationApi`。
- **预计 Cocos ESM 产物增量**：相对 BE-008（146 文件 / 73 `.mjs`），BE-009 新增 8 个源码文件（预计约 162 文件 / 81 `.mjs`，精确数量与 `combinedManifestSha256` 须在 BE-009 实际构建时计算，不得沿用 BE-008 摘要 `18e45170…0a0f`）。

---

## 3. 前端现状源码依赖核查（直接代码实证）

核查 `apps/game-client/` 现存关键模块发现以下**必须纳入设计的关键事实**：

| 模块 | 实证现状 | 对 FE-003 的直接影响 |
| --- | --- | --- |
| `BusinessRuntimeBridge.ts` | 仅导出 BE-008 符号（`createGameApplication`、`createProductionFishingEngine` 等） | 须新增透传 `createPersistentGameApplication`、`createWebSaveDomainLock`、`loadPersistentVersions`、`createSaveMigration` 及对应类型 |
| `ProductionRuntimeAssembly.ts` | 仍接收 `save: SaveRepository \| null` 并调用旧 `createGameApplication` | BE-009 `application.ts` 注释明确指出普通 `createGameApplication` 属于旧兼容路径，**正式入口必须使用 `createPersistentGameApplication`** |
| `FormalGameBootEntry.ts` | 传入 `versions: null, save: null, clock: new RuntimeClockProvider(), identity: null, storageDomain: null` | 需升级为真实平台端口装配（`files`、`lock`、`clock`、`identity`、`storageDomain`、`recoveryOwner`），并在 `ISS-005` 缺失或平台锁不可用时继续 fail-closed 停留在 `PRODUCTION_UNBOUND` |
| `FormalAppController.ts` | 1. `:120` `LastRecoveryFeedback.reason?: SaveFailure`（**不含 `'CLOCK_ERROR'`**）；<br>2. `:2472` `canRequestDelete` 仅在 `RUNNING && READY` 为 `true`（未放开 `FROZEN` 态合法删档） | 1. 接入 BE-009 契约后 `:1551`/`:1743` 会因 `RecoveryFailureReason` 报 TS 编译错误，必须扩宽为 `RecoveryFailureReason`；<br>2. 需支持 `FROZEN` 态发起合法两步删档（复验 `FE002-H02`） |
| `MainGameShellView.ts` + `BE-009 application.ts` | `MainGameShellView.ts:326` 自建 `RuntimeLifecycleProvider` 驱动 `ticker` 与 `controller.handlePlatformHide/Show()`；而 `GameApplication` 构造器在收到 `options.lifecycle` 时会直接 `subscribe` 且**无 dispose 退订接口** | 若向 `createPersistentGameApplication` 重复传入 `lifecycle` 将导致双订阅/泄漏；必须确立单权威生命周期驱动（见 [`APPLICATION_ASSEMBLY_SPEC.md`](APPLICATION_ASSEMBLY_SPEC.md)） |
| `platform/BrowserFilePort.ts` | `:24` 导入旧 `@idle-fishing/game-core` 的 `SLOT_PATHS`，位于 `FORBIDDEN_FORMAL_MODULES`，且实现 S0 扩展版 `FilePort`（含 `__tx_state__`/`__save_history__`/Node `localStorage` 桩） | **禁止**直接纳入正式包；须抽取其 W3C IndexedDB 线性化读写机制为全新的零 `game-core` 依赖正式 `WebIndexedDbFilePort` |
| `platform/WeChatFilePort.ts` | 位于 `FORBIDDEN_FORMAL_MODULES`，含 S0 `__tx_state__.json`/`__save_history__.json` 助手，且构造函数同步调用 `probeStorage()` 可能触发 `mkdirSync` | **禁止**直接复用原文件；须适配为无构造副作用、严格符合 BE-009 `FilePort` 的正式 `WeChatFsFilePort` |
| `platform/SingleWriterSaveCoordinator.ts` | 实现 S0 `SpikeFileSaveRepository` 三槽协议与 S0 Web Lock 封装 | **禁止**在正式路径复用（协议已被 BE-009 `ThreeSlotSaveRepository` 取代） |
| `platform/RuntimeClockProvider.ts` & `WeChatLifecycleProvider.ts` | 已位于 `FORMAL_CORE_ASSETS`，零 `testing/` 依赖，已规避 Babel loose Set 展开问题 | 可**直接复用**（注意 `ISS-003` iOS `wx.getPerformance` 单位待真机复核） |
| 正式 `IdentityProvider` | `assets/scripts/platform/` 下**缺失**正式实现（仅有 `testing/DevRuntimePorts.ts` 中的 `DevIdentityProvider`） | FE-003 须在 `assets/scripts/platform/` 新增正式 `RuntimeIdentityProvider` |
| 历史测试耦合点 | `fe002-real-engine-e2e.test.ts:616` 断言 `onShow()` 后停留在 `OFFLINE_SETTLING`；`verify-fe002-web.mjs:269` 断言 `blockedReasons.length >= 2`；`run-fe002*-tests.mjs` 与 `fe002-r2/r3/r4-tests.mjs` 硬引用 `sync-be008-runtime.mjs` | 详见 [`REGRESSION_STRATEGY.md`](REGRESSION_STRATEGY.md)，需负责人批准基线分层策略（`DEC-07`） |
