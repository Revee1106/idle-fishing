# FE-003-PRE 设计总结（Design Summary）

- **最终交付状态**：**`FE-003_PRE_DESIGN_DECISION_REQUIRED`**
- **任务**：`FE-003-PRE`（BE-009 正式存档接入实施前设计）
- **分支与工作区**：`E:\idle-fishing-frontend` / `dev/fe-003`（切自 FE-002 冻结归档 `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6`）
- **核心结论**：FE-002 与 BE-009 在 Git 层具备**零文件重叠**的平滑集成基础，且无需新增任何公共契约修改；但存在 9 项关键架构、平台锁与回归口径问题须由项目负责人正式裁决（[`DESIGN_DECISIONS_REQUIRED.md`](DESIGN_DECISIONS_REQUIRED.md)），裁决前不启动 FE-003 编码实现。

---

## 1. 源码与基线关键发现

1. **双分支零重叠（FE-D01）**：`FE-002-FINAL`（`3a3d2a5b`）与 `BE-009-FINAL`（`f152de61` / 代码 `03c64fc6`）的共同祖先均为 BE-008 `90fb179b`，693 个前端改动文件与 453 个后端改动文件**交集为 `0`**。获批后以 `--no-ff` 合入固定 BE-009 基线是唯一能同时保障公共契约权威唯一、clean checkout 单仓可复现及完全隔离 `dev/be-010` 的推荐方案。
2. **S0 平台端口不可直接塞入正式包（FE-D02）**：旧 `BrowserFilePort.ts` 导入遗留 `@idle-fishing/game-core`、`WeChatFilePort.ts` 含构造期同步 `mkdirSync` 与 S0 元数据助手、`SingleWriterSaveCoordinator.ts` 实现的是旧 S0 三槽协议，三者均在正式隔离禁用列表内。FE-003 须直接复用 `RuntimeClockProvider.ts`、`WeChatLifecycleProvider.ts`、`PlatformTypes.ts`，新建零 `game-core` 依赖的 `WebIndexedDbFilePort.ts`、`WeChatFsFilePort.ts` 与 `RuntimeIdentityProvider.ts`。
3. **微信可靠锁为硬阻塞边界（FE-D02 / `DEC-03`）**：Web 端可直接接入 BE-009 `createWebSaveDomainLock(navigator.locks)` 并在 FE-003 补齐 Chrome 真实双标签页验证；微信小游戏缺乏 Web Locks 与 OS `flock`，严禁以单实例内存锁冒充，须保持 `BLOCKED` / fail-closed 并提请负责人裁决平台支持边界。
4. **单权威生命周期与控制器 3 处最小适配（FE-D03）**：
   - `BE-009 GameApplication` 若接收 `options.lifecycle` 无退订释放口，且 `MainGameShellView` 已管理 `RuntimeLifecycleProvider`，因此**严禁**重复传入 `options.lifecycle`，统一以 `MainGameShellView.platformLifecycle` 作为唯一权威生命周期驱动；
   - `FormalAppController.ts` 需 3 处最小适配：① `LastRecoveryFeedback.reason` 由 `SaveFailure` 扩宽至 BE-009 的 `RecoveryFailureReason`（避免 TS 编译失败并完整支持 D01 C02 `CLOCK_ERROR`）；② `canRequestDelete` 放开 `FROZEN` 态以闭合 `FE002-H02`；③ `handlePlatformShow()` 强化刷新 `read.reports()`（D01 C01）。FE-002-R5 重试 WeakMap 身份与有界体系 **100% 原样保留**。
5. **精确识别 2 处受 BE-008 绑定的历史断言（FE-D07 / `DEC-07`）**：`fe002-real-engine-e2e.test.ts:616`（`B11` 断言 `onShow` 停在 `OFFLINE_SETTLING`）与 `verify-fe002-web.mjs:269`（断言正式入口 `blockedReasons.length >= 2`），以及旧测试对 `sync-be008-runtime.mjs` 的硬引用，均已精确记录原断言、依据与建议新预期，等待负责人审批，绝不私自删改或混计结果。

---

## 2. 交付文档核对（14 / 14 齐全）

- [`TASK.md`](TASK.md)
- [`BASELINE_AND_DEPENDENCY_REPORT.md`](BASELINE_AND_DEPENDENCY_REPORT.md)
- [`INTEGRATION_STRATEGY.md`](INTEGRATION_STRATEGY.md)
- [`PLATFORM_PERSISTENCE_SPEC.md`](PLATFORM_PERSISTENCE_SPEC.md)
- [`APPLICATION_ASSEMBLY_SPEC.md`](APPLICATION_ASSEMBLY_SPEC.md)
- [`SAVE_RECOVERY_UI_MATRIX.md`](SAVE_RECOVERY_UI_MATRIX.md)
- [`PLATFORM_CAPABILITY_MATRIX.md`](PLATFORM_CAPABILITY_MATRIX.md)
- [`BUILD_AND_RUNTIME_ISOLATION_SPEC.md`](BUILD_AND_RUNTIME_ISOLATION_SPEC.md)
- [`REGRESSION_STRATEGY.md`](REGRESSION_STRATEGY.md)
- [`CONTRACT_AND_VERSION_IMPACT.md`](CONTRACT_AND_VERSION_IMPACT.md)
- [`ACCEPTANCE_MATRIX.md`](ACCEPTANCE_MATRIX.md)
- [`DESIGN_DECISIONS_REQUIRED.md`](DESIGN_DECISIONS_REQUIRED.md)
- [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md)
- [`DESIGN_SUMMARY.md`](DESIGN_SUMMARY.md)（本文件）

---

## 3. 下一步行动

停止执行，等待项目负责人评审 `FE-003-PRE` 全部 14 份设计文档并对 `DEC-01`～`DEC-09` 下达正式书面裁决与 FE-003 实现授权。
