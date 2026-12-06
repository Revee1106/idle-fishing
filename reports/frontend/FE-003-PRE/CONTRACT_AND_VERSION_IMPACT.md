# FE-003 公共契约与版本影响分析（Contract & Version Impact）

本文核查 BE-008（`90fb179b`）与 BE-009（`03c64fc6`）之间的公共契约精确差异、前端编译影响，以及 FE-003 是否需要申请新的契约变更。

---

## 1. BE-008 → BE-009 公共契约实际差异（已批准冻结）

经 `git diff 66b70242 03c64fc6 -- packages/contracts/src/index.ts` 与 `docs/interfaces/contracts.ts` 逐行核对，仅有 2 处已批准增量（+8 / -2 行）：

1. **`CatchArchive` 内部持久化字段**（`packages/contracts/src/index.ts:95-99`）：
   - 新增可选字段 `importantEventIds?: Id[]` 与 `acquiredSpecialRodIds?: Id[]`；
   - **前端影响**：**无**。两者均不进入 `PublicCatchArchive` 及任何 `ReadApi` 投影，前端不读取、不推断、不展示。
2. **`RecoveryFailureReason` 与 `RecoveryResult`**（`packages/contracts/src/index.ts:219-225`）：
   - 新增 `export type RecoveryFailureReason = SaveFailure | 'CLOCK_ERROR';`
   - `RecoveryResult` 失败分支变为 `{ outcome: 'FAILED'; reason: RecoveryFailureReason; corruptMarkerPreview?: CorruptMarkerRecoveryPreview }`；
   - 其他 `SaveFailure` 使用位置（`PersistenceView`、`LoadResult`、`CommitResult`、`SaveRepository` 其他入口）**保持不变**。
   - **前端编译影响（实证发现）**：
     - `FormalAppController.ts:120` 中 `LastRecoveryFeedback.reason?: SaveFailure` 在升级到 BE-009 契约后会在 `:1551` 与 `:1743` 触发严格 TypeScript 编译错误（`RecoveryFailureReason` 不可赋值给 `SaveFailure`）；
     - 解决方案（仅前端内部类型对齐，零契约修改）：`FormalAppController.ts` 从 `@idle-fishing/contracts` `import type { RecoveryFailureReason }` 并将 `LastRecoveryFeedback.reason` 改为 `RecoveryFailureReason`；
     - `ErrorMessages.ts:150` `formatSaveFailure(reason: string)` 已内置 `if (reason in ERROR_CODE_TEXT)` 分支，自动命中 `ERROR_CODE_TEXT.CLOCK_ERROR`，无需改动函数签名。

---

## 2. 版本常量稳定性核查

根据 BE-009 冻结基线（`03c64fc6` / `f152de61`）：

| 版本常量 | BE-008 冻结值 | BE-009 冻结值 | FE-003 影响 |
| --- | --- | --- | --- |
| `schemaVersion` | `1` | `1`（不变） | 无需强制新增 Schema 迁移链（`createSaveMigration` 仅作为扩展口透传） |
| `engineVersion` | `engine.v0.3` | `engine.v0.3`（不变） | 与既有测试配置完全兼容 |
| `configVersion` | `cfg.v0.3.0` | `cfg.v0.3.0`（不变） | `DevConfigFixture` 可继续通过 BE-009 `validateConfig(..., 'RELEASE')` |

---

## 3. FE-003 是否需要新增公共契约修改？

**结论：FE-003 核心持久化接入不需要修改 `packages/contracts/src/index.ts`（0 项必需契约变更）。**

- `FilePort`（`read/write/remove/list`）、`ClockProvider`、`IdentityProvider`、`LifecycleProvider`、`RecoveryOwner`、`ApplicationApi`、`ReadApi`、`RecoverSaveRequest`、`DeleteChallenge` 全部已完备满足 FE-003 Web 持久化装配需求；
- `SaveDomainLock`、`ThreeSlotSaveOptions`、`PersistentGameApplicationOptions`、`WebSaveLockManager` 已由 BE-009 `packages/game-application/src/index.ts` 正式导出。

### 潜在非必需观察项（仅登记供 `DEC-09` 确认，本轮不改契约）
1. **`GameApplication` 生命周期解绑**：因 `GameApplication` 未提供 `dispose()`，若未来希望由 `GameApplication` 内部管理 `LifecycleProvider` 退订，需在后端增加释放入口；但 FE-003 通过“不向 `createPersistentGameApplication` 传入 `lifecycle`，统一由 `MainGameShellView.platformLifecycle` 单权威驱动并在 `dispose()` 退订”（FE-D03 §3）即可零契约修改彻底规避。
2. **微信可靠锁未来扩展**：若未来设计方决定为微信小游戏定义平台专有锁契约或受控单实例声明，需单独经设计方批准同步 `docs/interfaces/19` 与 `packages/contracts`；在批准前严格按现状维持 `BLOCKED / LOCK_UNAVAILABLE`。
