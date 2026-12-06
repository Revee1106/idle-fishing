# FE-002 → 下一阶段前端集成交接文档（Next Phase Handoff）

- **FE-002 正式冻结代码 SHA**：`66b702425a41a7cd64be2f7a09eac131fb845e39`（R5 代码与测试提交：`86647d2b26385b28d157f30f60788d7264270f08`）
- **分支**：`dev/fe-002`
- **当前冻结后端运行时基线**：BE-008 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- **已知已冻结后端存档基线（本轮未接入）**：BE-009 代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4` / 归档 `f152de61fd5a4adeba14991e5dc3489d92eb0105`

> [!NOTE]
> 本文档仅整理 FE-002 已确定冻结事实、现有正式契约及后续真实依赖边界，**不定义新的产品规则、平台契约或下一阶段开发任务**。本轮未接入 BE-009，未修改正式入口，未实现平台存档或广告适配。

---

## 1. 当前前端架构与模块职责

前端工程位于 `apps/game-client/`，遵循 Cocos Creator 3.8.8 Code First 架构，严格分层：

| 层级 / 目录 | 核心模块 | 职责边界 |
| --- | --- | --- |
| **契约类型层** | `@idle-fishing/contracts`（严格 `import type`） | 公共类型唯一权威来源；前端禁止复制定义业务类型 |
| **运行时桥接层** | `apps/game-client/assets/scripts/app/BusinessRuntimeBridge.ts` | 唯一导入 `runtime-dist/` 中未经修改的 BE-008 `dist/cocos/*.mjs`（`createGameApplication`、`createProductionFishingEngine`、`validateConfig` 等） |
| **正式装配与入口** | `ProductionRuntimeAssembly.ts`、`FormalAppEntry.ts`、`bootstrap/FormalGameBootEntry.ts`（挂接 `MainGame.scene`） | 强制 `usage: 'RELEASE'`，零静态引用 `testing/`；缺端口或正式配置时 fail-closed 停留在 `PRODUCTION_UNBOUND` |
| **应用控制器与驱动** | `FormalAppController.ts`、`GameForegroundTicker.ts`、`ShellNavigation.ts`、`ErrorMessages.ts`、`ViewportSafeArea.ts` | 串行封装 `ApplicationApi`/`ReadApi`、维护状态投影与重试上下文、单一前台 `tick` 驱动、错误码映射 |
| **平台基础端口（正式子集）** | `platform/PlatformTypes.ts`、`RuntimeClockProvider.ts`、`WeChatLifecycleProvider.ts` | 平台环境识别、`performance.now`/`wx.getPerformance` 单调时钟守卫、`wx.onShow`/`wx.onHide` 与 `visibilitychange` 生命周期适配 |
| **表现层（UI）** | `ui/MainGameShellView.ts`、`ui/GameTheme.ts`、`ui/ConfirmDialog.ts`、`ui/CodeFirstFactory.ts`、`ui/panels/*`（10 面板） | 纯表现层与交互确认弹窗，消费 `ShellViewState` 与控制器指令接口，禁止直接修改后端状态或伪造资产/发奖 |
| **隔离开发测试夹具** | `assets/scripts/testing/`（`DevConfigFixture.ts`、`DevRuntimePorts.ts`、`Fe002DevBootEntry.ts`）与 `scenes/Fe002Dev.scene` | 仅用于 `web-mobile-fe002-dev` 与自动化测试，物理禁止进入正式构建包 |

---

## 2. `FormalAppController` 与 `ApplicationApi` 的集成边界

- **单一入口与只读投影**：`FormalAppController` 通过构造参数接收 `ApplicationApi | null`。所有写操作必须经由 `app.initialize()`、`app.dispatch(...)`、`app.tick(...)`、`app.recoverSave(...)`、`app.requestDelete(...)`、`app.confirmDelete(...)`、`app.startNewGame()`、`app.onHide()`、`app.onShow()` 进入后端单队列，所有展示数据从 `app.read`（`ReadApi`）读取。
- **操作串行化与同步重入防线**：控制器通过 `activeOp`（`INIT | COMMAND | RECOVERY | NEW_GAME | DELETE`）与单调递增 `opToken` 保证同一时刻最多一个在途异步操作；状态变更采用"Phase 1 读前校验 → Phase 2 同步发布 started → Phase 3 `app.dispatch` 前再次实时核验身份/运行态/所有权 → Phase 4 沉降与发布"。
- **生命周期与销毁安全**：`destroy()` 后标记 `destroyed = true`、解绑订阅、调用 `revokeAllRetryContexts()`；后续调用一律以 `NOT_RUNNING/SHELL_DESTROYED`（或无待重试时 `retryPendingCommand()` 返回 `INVALID_ARGUMENT/NO_PENDING_RETRY_COMMAND`）安全拒绝且零 dispatch。
- **单向驱动约束**：`GameForegroundTicker` 仅在前台、`runState === 'RUNNING'`、`persistence.status === 'READY'` 且无在途命令时调用 `controller.tick(dtMs)`；`onHide` / 非 `RUNNING` / 销毁立即暂停。

---

## 3. 重试记录、句柄身份、未决命令与生命周期规则

1. **WeakMap 身份与类型绑定（R5 冻结实现）**：
   - `FormalAppController` 维护 `retryContexts = new WeakMap<object, RetryContextBinding>()`，其中 `RetryContextBinding = { record: InternalRetryRecord, kind: 'HANDLE' | 'ENVELOPE' }`。
   - 仅控制器签发的 `CommandRetryHandle`（`kind: 'HANDLE'`）与不可变 `CommandEnvelope` 快照（`kind: 'ENVELOPE'`）被登记入 `retryContexts`；外部克隆、展开对象、裸构造信封、`null` 或原始值均未命中 WeakMap，直接返回 `INVALID_ARGUMENT / UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`（0 dispatch）。
2. **篡改与等价别名校验**：
   - `dispatchCommandWithEnvelope` 命中 `binding` 后，按 `binding.kind` 选取期望基准（`'HANDLE'` 对 `record.canonicalHandleJson`，`'ENVELOPE'` 对 `record.canonicalSnapshotJson`）与 `canonicalJson(target)` 比对；不匹配则返回 `INVALID_ARGUMENT / RETRY_ENVELOPE_MODIFIED`（0 dispatch）。
   - 在 `SAVE_UNCERTAIN` → `recoverSave(STANDARD)` 期间对同一逻辑命令（`sameLogicalRetryCommand`：同作用域 + 同 `canonicalSnapshotJson`）重复提交生成的新句柄 `H2..HN` 与信封 `E2..EN`，由 `retainAndPruneRetryRecord` 合并重绑定至同一权威 `canonicalPendingReuse` 记录，确保 `H1..HN` 与 `E1..EN` 均可合法重放，且仅保留 1 条权威记录。
3. **未决记录有界性与清理规则**：
   - `activeRetryRecords` 受严格裁剪约束：普通无不确定命令完成后即移出；同一 `seq` 不同规范信封进入 `SAVE_UNCERTAIN` 时不合并，直接撤销旧记录（`revoked = true`，旧句柄返 `STALE_COMMAND / RETRY_CONTEXT_REVOKED`）；历史低序号幂等重放不清除更高序号的 `pendingUncertain` 记录；更高序号提交推进 `nextSeq` 时清理被超越的旧未决记录。权威未决记录最大数量保持为 `1`。
   - `retryPendingCommand()` 直接从 `getActivePendingRetryRecord()` 取权威记录并经 `dispatchCommandWithEnvelope(pending.handle)` 重试；无未决记录时返回 `INVALID_ARGUMENT / NO_PENDING_RETRY_COMMAND`。
4. **跨实例 / 跨世代 / 域校验**：
   - `InternalRetryRecord` 绑定 `controller`、`app`、`session`（`RetrySessionToken`）、`generation`、`epoch` 与 `storageDomain`。
   - 跨控制器、跨应用实例返回 `INVALID_ARGUMENT / UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`；`deleteAccount` / `startNewGame` / `generation` 切换或 `destroy()` 调用 `revokeAllRetryContexts()` 将当前 `session.revoked = true` 并清空 `activeRetryRecords`，旧句柄返回 `STALE_COMMAND / RETRY_CONTEXT_REVOKED`（0 dispatch）。

---

## 4. BE-008 运行时同步与指纹核验方式

- 同步脚本：`apps/game-client/scripts/sync-be008-runtime.mjs`
  - 前置构建产物来源：`npm run build:contracts`、`build:config`、`build:cocos`、`build:application`、`build:cocos:application`（加 `--build` 可联合构建并同步，默认从既有 `dist/cocos` 同步）。
  - 将 `packages/{game-config,game-core,game-application}/dist/cocos`（排除 `game-core/dist/cocos/{spike,acceptance}/`）同步到 gitignored 目录 `apps/game-client/assets/scripts/runtime-dist/`，并生成确定性目录 `.meta`。
  - 输出指纹清单：`apps/game-client/build/fe002-runtime-provenance.json`（BE-008 冻结基准：`146` 文件、`73` `.mjs` 模块、`combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`）。
- TypeScript 声明准备：`apps/game-client/scripts/prepare-cc-declarations.mjs` 在 `npm --prefix apps/game-client run typecheck` 前解析 BE-008 声明与真实 Cocos Creator 3.8.8 `cc.d.ts`。

---

## 5. 正式与开发构建隔离规则

- 构建脚本：`apps/game-client/scripts/build-cocos.mjs <target>`
  - 支持目标：`web-mobile`（正式 Web）、`wechatgame`（正式微信）、`web-mobile-fe002-dev`（FE-002 开发）、`web-mobile-fe001-dev`、`web-mobile-s0`。
  - 每次构建在独立目录 `.build-staging/<target>/` 内按 `TARGET_ASSET_ALLOWLISTS` 白名单物理拷贝资产并隔离编译，构建间不共享 `library/`、`temp/`、`assets/` 缓存。
  - 正式目标（`web-mobile`、`wechatgame`）物理排除 `assets/scripts/testing/` 与 `Fe002Dev.scene`、`Boot.scene`、`BootEntry.ts` 等非正式模块；失败时清理残余阶段目录与失效输出目录（`NEW-06` 闭环）。
- 隔离审计脚本：`tests/frontend/fe-002-r1/audit-build-isolation.mjs`
  - 校验输出文件中全部 `System.register(...)` 模块声明与资源载荷，禁止正式包出现任何 `FORBIDDEN_FORMAL_MODULES` 或测试标记。
- 编译器配置：`apps/game-client/settings/v2/packages/project.json` 必须保持 `"script": { "loose": false }`，禁止在 Cocos 3.8.8 中开启 Babel loose 展开。

---

## 6. 正式入口未绑定时的行为

- `MainGame.scene` 挂接 `FormalGameBootEntry`，调用 `assembleProductionApplication({ versions: null, save: null, clock: new RuntimeClockProvider(), identity: null, storageDomain: null })`。
- `ProductionRuntimeAssembly.ts` 检查必需端口与发布配置：
  - 当前因缺失 `versions`（`ISS-005`）、`save`（`BE-009`）、`identity`、`storageDomain`，返回 `bindingMode: 'PRODUCTION_UNBOUND'` 与结构化 `blockedReasons`，创建 `new FormalAppController(null, { bindingMode: 'PRODUCTION_UNBOUND' })`。
  - `FormalAppController` 处于 `bound: false`、`canDispatchBusinessCommands: false`、`lastError: { code: 'APP_UNBOUND', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false }`；`MainGameShellView` 展示明确阻断诊断且只读暴露 `__FORMAL_GAME_STATUS__`，**绝不回退至开发夹具或内存假存档**。

---

## 7. 后续接入实际依赖（不在此轮实现）

### 7.1 BE-009 正式存档接入涉及的实际依赖

- **基线变更依赖**：FE-002 当前消费 BE-008（`90fb179b`）；后续接入 BE-009（已冻结代码 `03c64fc6`）需经项目负责人正式授权后，升级前端消费的后端基线并重新核验运行时同步指纹与 `packages/contracts/src/index.ts` 新增类型字段（如 `RecoveryFailureReason`、`CatchArchive` 内部持久化可选字段）。
- **BE-009 导出与装配边界**（据 `03c64fc6:packages/game-application/src/index.ts` 与 `reports/backend/BE-009-FINAL/BE-010_HANDOFF.md`）：
  - 持久化正式入口为 `createPersistentGameApplication(options)`（`PersistentGameApplicationOptions`，内部装配 `ThreeSlotSaveRepository` 作为 `save` 与 `deleteEvidence`），需注入 `storage: { files, lock }`（平台 `FilePort` 与 `SaveDomainLock` / `createWebSaveDomainLock`）。
  - 正式接入还需 `VersionResolver`（由 `ISS-005` 交付 `config/rules` 与 `config/content` 正式包后提供）、`IdentityProvider`、真实平台 `storageDomain`、以及微信 `wx.getFileSystemManager` 下的 `FilePort` 与真机存储域锁验证。
  - 注意：`ProductionRuntimeAssembly.ts` 与 `BusinessRuntimeBridge.ts` 当前仅从 BE-008 桥接 `createGameApplication`，接入 BE-009 时须遵循 `BE-009-FINAL` 交接规范与新同步脚本要求。

### 7.2 BE-010 后续广告接入依赖

- **后端依赖**：等待 `BE-010` 完成 `docs/interfaces/19` §8 定义的真实广告事务（含 `BE-009-FINAL` 移交的 `H04`、`H05`：候选 `AdRequest` 创建与提交后再队列外启动 SDK、活动请求期间阻断普通资产命令、`COMPLETED` 持久化与恢复发奖、超时/库存预留释放/配额幂等）。
- **平台与内容依赖**：需微信真实激励视频 `AdProvider` 回调适配、已批准的微信广告位配置及 `ISS-005` 正式广告数值参数。
- **前端行为约束**：未接入 `AdCoordinator` 前，`ProductionRuntimeAssembly` 不得伪造 `AD_REWARDED`，保持真实 `AD_UNAVAILABLE`。

---

## 8. 已关闭、延期及未验收事项汇总

- **正式关闭**：`ORIG-01`（`FE002-R1-01`）、`ORIG-02`（`FE002-R1-02`）、`ORIG-08`（`FE002-R1-03`）、`NEW-01`、`NEW-02`、`NEW-03`、`NEW-04`、`NEW-06`、`FE002-R4-F01`。
- **保持延期**：`NEW-05`、`ORIG-03`～`ORIG-07`（详见 [`DEFERRED_ITEMS.md`](DEFERRED_ITEMS.md)）。
- **未验收 / 平台门禁**：`ISS-005`、`IF-012`、BE-009 运行时接入、BE-010 广告接入、微信文件系统与开发者工具运行态、Android/iOS 真机、真实广告 SDK、`FE002-H02`。

---

## 9. 后续任务必须继承的测试门禁

任何后续前端任务（BE-009 接入、BE-010 接入、平台适配、IF-012）均不得降低或绕过以下门禁：

1. **Node 全量回归**：`FE-000`（36/36）、`FE-001`（32/32）、`FE-002`（19/19）、`FE-002-R1`（11/11）、`FE-002-R2`（6/6，构建后）、`FE-002-R3`（5/5，构建后）、`FE-002-R4`（5/5，构建后）、`FE-002-R5`（3/3）= **117/117 PASS**。
2. **独立探针等价套件**：探针 32 等价重试句柄（`5/5`）、探针 33 多轮重试与异信封（`7/7`）、原真实应用重放探针（`9/9`）、生命周期 L1～L7 与 GC（`9/9`）。
3. **编译与构建门禁**：`npm --prefix apps/game-client run typecheck`（exit 0，注意宿主环境需清除 `ELECTRON_RUN_AS_NODE=1`）、Cocos Creator 3.8.8 真实构建 `web-mobile` 与 `web-mobile-fe002-dev`（及 `wechatgame`）、正式包隔离审计 `OVERALL: PASS`。
4. **浏览器与交互门禁**：Chrome FE-002 E2E（`14/14`，0 console/page error）、真实鼠标玩家操作（`5/5`）、P1-03 UI 回归（`5/5`）；在未获授权绑定真实端口前，`MainGame.scene` 必须维持 `PRODUCTION_UNBOUND` 阻断态。
