# FE-002-R1 实现报告（IMPLEMENTATION_REPORT）

## 1. 任务概要与基线

- **任务编号**：FE-002-R1（针对 Codex 独立审核 `FE-002_REWORK_REQUIRED` 3 项 P1 阻塞问题定点整改）
- **整改起点 SHA**：`1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`
- **后端冻结基线 SHA**：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`（BE-008 冻结产物，未接入任何未冻结 BE-009 代码）
- **当前分支**：`dev/fe-002`
- **所有权声明**：全部改动严格落在前端可写路径（`apps/game-client/`、`tests/frontend/`、`reports/frontend/`），对 `packages/`、`config/`、`docs/`、`tests/backend/`、`reports/backend/` 及根配置零修改；历史 `reports/frontend/FE-002/` 全部证据原样保留。

---

## 2. 三项 P1 定点整改明细

### P1-01（`FE002-R1-01`）：正式构建产物隔离

- **原问题**：正式 `web-mobile` 与 `wechatgame` 构建主包 `assets/main/index.js` 包含可执行开发测试模块（`DevConfigFixture.ts`、`DevRuntimePorts.ts`、`Fe002DevBootEntry.ts`、`MockApplicationApi.ts`、`BootEntry.ts`、`FaultInjectingFilePort.ts`、`ExperimentalAdProvider.ts`、`PlatformVerificationSuite.ts`、`BrowserFilePort.ts` 等），正式包体中同时出现内存存档、假广告、故障注入、开发调试桥 `__FE002_DEV_HARNESS__` 及隐藏测试内容标签。
- **实际根因**：
  1. Cocos Creator 3.8.8 编译项目 `assets/scripts/` 下全部 `.ts` 脚本进入主包 `chunks:///_virtual/main`，即使 `MainGame.scene` 未引用测试脚本也会被打包。
  2. `WeChatClockProvider.ts` 混含生产时钟 `RuntimeClockProvider` 与测试时钟 `VirtualClockProvider`。
  3. `GameTheme.ts` 内置了 `DEV_KEY_LABELS` 测试内容本地化表（含 `name.region.secret`、`name.species.hidden`、`name.achievement.hidden`、`name.rod.special` 等）。
  4. `build-cocos.mjs` 直接以统一源工程构建全部目标且把 `assets/spike-pack` 当作 `web-mobile` 必填产物。
- **修改位置**：
  - 新增 `apps/game-client/assets/scripts/platform/RuntimeClockProvider.ts`（及 `.meta`）：纯生产时钟与单调守卫，不含 `VirtualClockProvider`。
  - 修改 `apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts`：改从 `../platform/RuntimeClockProvider` 导入 `RuntimeClockProvider`。
  - 修改 `apps/game-client/assets/scripts/ui/GameTheme.ts`：移除 `DEV_KEY_LABELS` 测试键值表，改为运行时 `registerDisplayLabels(...)` 注入，正式产物零测试隐藏内容键。
  - 修改 `apps/game-client/assets/scripts/testing/DevConfigFixture.ts`、`Fe002DevBootEntry.ts`：将 `DEV_DISPLAY_LABELS` 迁移至 `testing/` 并仅在 `Fe002DevBootEntry` 启动时注册。
  - 修改 `apps/game-client/scripts/build-cocos.mjs`、`apps/game-client/.gitignore`：实现基于显式资产白名单的独立构建暂存工程（`.build-staging/<target>`），先暂存目标白名单资源并执行预检拦截，再调用 Cocos Creator 3.8.8 独立构建，构建后清理暂存目录，杜绝跨目标缓存或资源污染。
  - 新增 `tests/frontend/fe-002-r1/audit-build-isolation.mjs`：整包文件清单、SHA-256 指纹、场景配置、`System.register` 模块注册图及全文标记扫描，具备对旧候选的负向失败能力。
- **剩余风险**：`wechatgame` 仍保留历史 S0 `subpackages/spike-pack`（仅含 `subpack_manifest.json` 与 `subpack_icon.png`，零业务/开发 JS 模块）以保持 FE-000 10 项微信内置审计回归；微信真机运行及正式内容替换属后续门禁。

### P1-02（`FE002-R1-02`）：跨存档世代命令重放安全

- **原问题**：`FormalAppController.dispatchCommandWithEnvelope` 接收裸 `CommandEnvelope`；删档并显式 `startNewGame()` 后，新档初始 `seq="1"`、`expectedRevision="0"` 恰好与旧信封一致，导致旧购买信封被真实 BE-008 执行，新档金币由 `300` 扣至 `290`；且重试入口在 `publishOperationStarted('COMMAND')` 后缺少 live `ReadApi` 复核。
- **实际根因**：
  1. 控制器未维护绑定世代身份与控制器/应用实例的内部重试上下文，把调用方传入的裸 `CommandEnvelope` 直接转发 `app.dispatch`。
  2. `confirmDelete` / `startNewGame` 成功与世代切换时未撤销旧重试上下文并清理旧 `lastCommand`。
  3. `dispatchCommandWithEnvelope` 缺少 Phase 3（同步开始通知后的实时状态与身份重校验）。
- **修改位置**：
  - 修改 `apps/game-client/assets/scripts/app/FormalAppController.ts`：
    - 新增不可伪造不透明句柄类型 `CommandRetryHandle`、`retryCommand(handle)`，并在控制器私有 `WeakMap<object, InternalRetryRecord>` + `activeRetryRecords` 中绑定 `controller` 实例、`app` 实例、`SaveIdentity (generation, epoch)`、`storageDomain`、深冻结不可变快照 `envelopeSnapshot` 与规范 JSON 摘要 `canonicalSnapshotJson`。
    - 在 `dispatchCommand` 仅当 Phase 3 验证通过并准备调用 `app.dispatch` 时签发并冻结 `envelopeSnapshot` 与 `retryHandle`。
    - 在 `dispatchCommandWithEnvelope` 严格拒绝未知来源/裸构造/被篡改/跨控制器/跨应用/跨世代/已撤销句柄或信封（`0` 次 `app.dispatch` 调用），不重包旧信封，不自动新建 `seq`；保留同世代合法幂等重放（含 `SAVE_UNCERTAIN` 恢复后）。
    - 补齐 `dispatchCommandWithEnvelope` 的 Phase 3（`publishOperationStarted` 后、零中间通知直接复核实时 `runState`、`persistence`、`generation`、`epoch` 与记录有效性）。
    - 在 `confirmDelete`、`startNewGame`、`destroy` 及 `publishProjectionFromSnapshot` 检测到 `DELETED` 或世代变更时立即撤销全部旧重试上下文并隔离迟到回执，不覆盖新世代 `lastCommand`。
  - 修改 `tests/frontend/fe-002/fe002-real-engine-e2e.test.ts`（`B09`）：原 `B09` 直接构造裸 `staleEnv` 调 `dispatchCommandWithEnvelope` 测试 `STALE_REVISION`，整改后改为同时验证控制器拒绝裸 `staleEnv`（`INVALID_ARGUMENT`）并通过 `bundle.app.dispatch(staleEnv)` 验证后端 `STALE_REVISION` 不消耗 `seq`。
- **剩余风险**：当前玩家 UI 按钮尚未直接暴露“手动重试上次不确定命令”按钮，但控制器重试入口与生命周期边界已完成加固并可安全接入。

### P1-03（`FE002-R1-03`）：损坏标记漂移后直接重新确认

- **原问题**：真实 BE-008 在 `recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER' })` 遇到证据漂移时返回 `FAILED/CONCURRENT_RECOVERY_STATE_CHANGED` 并携带新 `corruptMarkerPreview`，权威 `PersistenceView` 更新为 `FROZEN` + `reason: 'CONCURRENT_RECOVERY_STATE_CHANGED'` + 新预览；但前端多处硬编码 `persistence.reason === 'TX_STATE_CORRUPT'`，导致漂移后界面禁用 `BtnSaveConfirmCorrupt`、清空重确认提示并误启用 `BtnSaveRecoverStd`。
- **实际根因**：
  1. `FormalAppController.ts` 中 `extractActiveCorruptPreview`、`isStandardRecoveryEligible`、`resolveActiveReconfirmationKey`、`confirmCorruptMarkerRecovery`（Phase 1/Phase 3）、`publishProjectionFromSnapshot` 仅识别 `TX_STATE_CORRUPT`，未联合判断 `CONCURRENT_RECOVERY_STATE_CHANGED` 与 `corruptMarkerPreview`。
  2. `SaveAndReportsPanel.ts` 未在预览漂移时关闭已打开的旧预览弹窗并清晰展示重新核验提示与 `slots` 摘要。
- **修改位置**：
  - 修改 `apps/game-client/assets/scripts/app/FormalAppController.ts`：
    - 联合判断冻结原因与权威 `corruptMarkerPreview`：`extractActiveCorruptPreview` 支持 `TX_STATE_CORRUPT` 与 `CONCURRENT_RECOVERY_STATE_CHANGED`；新增 `isValidConfirmableCorruptPreview` 校验 7 字段绑定一致性；`isStandardRecoveryEligible` 严禁在存在活跃损坏标记预览（含 `CONCURRENT_RECOVERY_STATE_CHANGED` 带预览与 `CORRUPT_MARKER_NO_VALID_SAVE`）时启用标准恢复；`resolveActiveReconfirmationKey`、`confirmCorruptMarkerRecovery` 与 `publishProjectionFromSnapshot` 统一口径，且不从未经 `ReadApi.persistence()` 权威验证的 `RecoveryResult` 打开确认。
  - 修改 `apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts`：
    - 追踪 `activeCorruptDialogPreviewKey`，若权威预览失效或变更则立即关闭过期确认框；在漂移重新确认时明确展示新预览 `domain`、`identity`、`rev`、`marker`、`slots` 摘要与漂移提示；禁止自动确认。
- **剩余风险**：本轮损坏标记漂移使用 BE-008 真实 `ApplicationApi` 配合受控内存端口 `DevMemorySaveRepository` 实证；真实物理三槽文件的损坏标记漂移将在 BE-009 冻结接入后复验。

---

## 3. 修改文件清单

| 类型 | 路径 | 用途 |
| --- | --- | --- |
| 新增 | `apps/game-client/assets/scripts/platform/RuntimeClockProvider.ts` (+ `.meta`) | 正式纯生产时钟实现（剥离 `VirtualClockProvider`） |
| 修改 | `apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts` | 改用 `RuntimeClockProvider` |
| 修改 | `apps/game-client/assets/scripts/ui/GameTheme.ts` | 剥离 `DEV_KEY_LABELS` 改由运行时注册 |
| 修改 | `apps/game-client/assets/scripts/testing/DevConfigFixture.ts` | 托管隔离开发显示标签 `DEV_DISPLAY_LABELS` |
| 修改 | `apps/game-client/assets/scripts/testing/Fe002DevBootEntry.ts` | 开发入口启动时注册 `DEV_DISPLAY_LABELS` |
| 修改 | `apps/game-client/scripts/build-cocos.mjs` | 分目标独立暂存工程构建隔离与预检/后检 |
| 修改 | `apps/game-client/.gitignore` | 忽略 `.build-staging/` |
| 修改 | `apps/game-client/assets/scripts/app/FormalAppController.ts` | 整改 P1-02 重试上下文与 P1-03 漂移重确认门禁 |
| 修改 | `apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts` | 损坏标记漂移展示、过期弹窗清理与重新确认弹窗 |
| 修改 | `tests/frontend/fe-002/fe002-real-engine-e2e.test.ts` | 调整 `B09` 区分控制器拒绝裸信封与直调后端 `STALE_REVISION` |
| 新增 | `tests/frontend/fe-002-r1/*` | 构建隔离审计（含负向校验）、控制器真引擎测试、Chrome 实点击漂移与玩家操作测试 |
| 新增 | `reports/frontend/FE-002-R1/*` | 整改交付报告与红绿原始证据 |
