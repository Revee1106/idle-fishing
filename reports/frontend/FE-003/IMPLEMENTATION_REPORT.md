# FE-003 实施报告（Implementation Report）

- **任务**：`FE-003`（BE-009 正式持久化运行时集成）
- **分支**：`dev/fe-003`
- **阶段覆盖**：`FE-003-A` ～ `FE-003-F`

---

## 1. 各阶段实施摘要

### FE-003-A：双分支合入与 BE-009 运行时来源体系
1. 新增 [`DESIGN_DISPOSITION.md`](DESIGN_DISPOSITION.md) 与 [`TASK.md`](TASK.md)，落地 `DEC-01`～`DEC-09` 及 §2.1～2.5（提交 `7e974805`）。
2. 执行 `git merge --no-ff f152de61fd5a4adeba14991e5dc3489d92eb0105` 产生独立合并提交 `1089e008`，零冲突保留 BE-009 完整代码与归档证据。
3. 新增 [`apps/game-client/scripts/sync-be009-runtime.mjs`](../../../apps/game-client/scripts/sync-be009-runtime.mjs)，强制核验 BE-009 Git 祖先关系、受保护路径零改动、目标目录全清空重拷、`packages/*/dist/cocos` 逐文件 SHA-256 一致性及 ESM 导入卫生，产出 `apps/game-client/build/fe003-runtime-provenance.json`。
4. 更新 [`apps/game-client/scripts/prepare-cc-declarations.mjs`](../../../apps/game-client/scripts/prepare-cc-declarations.mjs) 为调用 `sync-be009-runtime.mjs` 并校验 BE-009 `save-repository.d.mts` 声明存在。

### FE-003-B：正式平台持久化与身份端口实现
1. [`PlatformTypes.ts`](../../../apps/game-client/assets/scripts/platform/PlatformTypes.ts)：新增 `PlatformFileIoError`、严格相对路径消毒工具 `sanitizeRelativeStoragePath` 与 `sanitizeRelativeListDir`（阻断路径穿越、绝对路径、`\`、`..`）。
2. [`WebIndexedDbFilePort.ts`](../../../apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts)（含 `.meta`）：实现基于 Web IndexedDB 的 BE-009 `FilePort`，强制库名与 `storageDomain` 键前缀隔离；构造零写零探测；缺失文件返回 `null`；I/O 或配额异常抛出明确错误，绝不误判为 `EMPTY` 或回退 `localStorage`。
3. [`WeChatFsFilePort.ts`](../../../apps/game-client/assets/scripts/platform/WeChatFsFilePort.ts)（含 `.meta`）：基于 `wx.env.USER_DATA_PATH + namespaceDir + wx.getFileSystemManager()` 实现正式 `FilePort`；构造期零 `mkdirSync` / 零写入探针；缺失文件精确映射为 `null`，权限/读取/配额异常显式抛出。
4. [`RuntimeIdentityProvider.ts`](../../../apps/game-client/assets/scripts/platform/RuntimeIdentityProvider.ts)（含 `.meta`）：仅依赖可靠加密随机源（`crypto.randomUUID()` / `crypto.getRandomValues()`），彻底废除时间戳+计数器伪随机回退；支持 `RuntimeIdentityProvider.isSupported()` 门控。

### FE-003-C：正式应用装配与控制器/UI 限定适配
1. [`BusinessRuntimeBridge.ts`](../../../apps/game-client/assets/scripts/app/BusinessRuntimeBridge.ts)：桥接 BE-009 导出的 `createPersistentGameApplication`、`createWebSaveDomainLock`、`loadPersistentVersions`、`createSaveMigration`、`ThreeSlotSaveRepository` 及相关类型（同时保留历史 `createGameApplication` 供明确隔离测试对照使用）。
2. [`ProductionRuntimeAssembly.ts`](../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts)：
   - 仅消费 BE-009 `createPersistentGameApplication` + `createProductionFishingEngine()` + `usage: 'RELEASE'`；
   - 强制校验 `clock.monotonicSupported !== false`（拒绝 `Date.now` 回退）、`RuntimeIdentityProvider` 加密能力、`FilePort`、`SaveDomainLock` 与非实验 `VersionResolver`；
   - 严格禁止传入 `options.lifecycle`，保证 [`MainGameShellView.ts`](../../../apps/game-client/assets/scripts/ui/MainGameShellView.ts) 为唯一权威生命周期订阅/反注册驱动者。
3. [`FormalAppEntry.ts`](../../../apps/game-client/assets/scripts/app/FormalAppEntry.ts) 与 [`FormalGameBootEntry.ts`](../../../apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts)：
   - 正式 `MainGame.scene` 按运行宿主真实装配 Web（`WebIndexedDbFilePort` + `createWebSaveDomainLock`）或 WeChat（`WeChatFsFilePort` + `lock: null`）端口；
   - `ISS-005`（`versions: null`）或任一平台必需能力缺失时 fail-closed 停留在 `PRODUCTION_UNBOUND`，绝不调用 `initialize()`、绝不创建正式数据库/目录/世代/事务标记/写探针。
4. [`FormalAppController.ts`](../../../apps/game-client/assets/scripts/app/FormalAppController.ts) 严格执行 3 处最小适配（**未触动 FE-002-R5 重试核心逻辑与 WeakMap/句柄校验体系**）：
   - `LastRecoveryFeedback.reason` 扩展为 `RecoveryFailureReason`（覆盖 `CLOCK_ERROR`、`IO_UNAVAILABLE`、`CONFIRM_REQUIRED`、`CONCURRENT_RECOVERY_STATE_CHANGED` 等）；
   - `handlePlatformShow()` 在 BE-009 `onShow()` 完成后同步重新投影 `ReadApi`（即时刷新离线结算报告、金币、溢出摘要等）；
   - `canRequestDelete` 与 `nextDeleteChallenge` 在 `persistence.status === 'FROZEN'` 下合法放行，关闭遗留问题 `FE002-H02`。
5. [`ErrorMessages.ts`](../../../apps/game-client/assets/scripts/app/ErrorMessages.ts) 与 [`SaveAndReportsPanel.ts`](../../../apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts)：补齐 `OFFLINE_SETTLING` 映射文案，移除 BE-008“暂未接入”过时提示，补充删除确认超时（`CONFIRM_REQUIRED`）提示。

### FE-003-D：Fe003Dev 构建目标与 6 目标隔离构建
1. 新增隔离测试场景与入口：[`Fe003DevBootEntry.ts`](../../../apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts)、[`Fe003Dev.scene`](../../../apps/game-client/assets/scenes/Fe003Dev.scene)（含 `.meta`）及 [`buildConfig_web-mobile_fe003_dev.json`](../../../apps/game-client/build-configs/buildConfig_web-mobile_fe003_dev.json)。
   - 物理排除 `DevMemorySaveRepository` 与 `MockApplicationApi`，装配真实 `createPersistentGameApplication` + `WebIndexedDbFilePort('idle_fishing_fe003_dev_v1')` + `createWebSaveDomainLock(navigator.locks)` + 隔离 `DevConfigFixture`。
2. 更新 [`build-cocos.mjs`](../../../apps/game-client/scripts/build-cocos.mjs) 与 [`audit-build-isolation.mjs`](../../../apps/game-client/tests/frontend/fe-002-r1/audit-build-isolation.mjs)：
   - `web-mobile` 与 `wechatgame` 严格包含正式端口模块并物理排除 `Fe003Dev*` 与全部 `testing/` 模块；
   - 全部 6 目标（`web-mobile`、`wechatgame`、`web-mobile-fe003-dev`、`web-mobile-fe002-dev`、`web-mobile-fe001-dev`、`web-mobile-s0`）构建与隔离审计均 `PASS`。

### FE-003-E & FE-003-F：持久化验收与全量回归
- 新建 Node 持久化测试套（`tests/frontend/fe-003/fe003-node-persistence.test.ts`）与 Chrome 真 IndexedDB + 真 Web Locks + 真鼠标双标签 E2E 套件（`tests/frontend/fe-003/verify-fe003-chrome-persistence.mjs`）。
- 按 `DEC-02`/`DEC-07` 完成前端测试脚手架调用路径适配，保留全部故障与 `OFFLINE_SETTLING` 覆盖，并完成全部 9 套 Node（123/123）、全部 Chrome E2E 与微信包构建验收。

---

## 2. 变更文件范围自查

本轮所有新增与修改仅位于 `apps/game-client/`、`tests/frontend/`、`reports/frontend/`；受保护目录（`packages/`、`docs/`、`config/`、根 manifest/tsconfig、`tests/backend/`、`reports/backend/`、`reports/integration/`、历史 `FE-000`/`FE-001*`/`FE-002*` 报告目录）保持零修改。
