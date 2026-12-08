# BE-009-R6 问题清单

- 固定候选：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 审核结论：**无新增实际 P0 / P1 / P2 缺陷**。三项 R5 遗留问题（R5-QA-01 / R5-QA-02 / R5-QA-03）均已完成整改并经独立实测关闭。

---

## 非阻塞观察与分类说明

以下事项经源码核查与测试验证确认，均**不构成**阻止 BE-009 冻结的实际业务或持久化缺陷，按指定分类记录如下：

### OBS-01 · 规范归档不完整（P3 · 归档规范自身文字遗漏）

- **位置**：`reports/backend/BE-009-R6/OBJECT_IDENTITY_AND_TRANSITION_SPEC.md` §9 与 `packages/game-application/src/save-repository.ts:575-589`
- **现象**：`recoverScan` 在 `575-589` 行新增了“当存在 legacy 槽位且非首提交事务的标记目标槽非空、非未动过旧槽且不能验证为标记候选时，直接返回 `FROZEN (CONCURRENT_RECOVERY_STATE_CHANGED)`”的防御检查。该规则已在 `DESIGN_DISPOSITION.md` §3、`COMPATIBILITY_AUTHORIZATION_REPORT.md` §3 与 `ISSUE_REPORT.md` B2 中明确记录，且有 `r6-compat-authorization.test.ts` 的 `R6-CP-08` / `R6-CP-09` 实测覆盖，但未单列写入 `OBJECT_IDENTITY_AND_TRANSITION_SPEC.md` §9 的入口表中。
- **影响**：无实际行为偏差，不影响现有持久化一致性或故障恢复能力。
- **处置建议**：一般文档补齐（非阻塞）。

### OBS-02 · 未来 Schema 升级时 `authorizedCompatCheckpoint` 的理论扩展边界（未来事项 / 理论风险）

- **位置**：`packages/game-application/src/save-repository.ts:543-557`
- **现象**：`authorizedCompatCheckpoint` 直接解析 `previous.raw` 中的原始 JSON `payload` 并调用 `validateSaveStateCompat`，未经过 `Schema` 迁移管线；若未来提升 `schemaVersion > 1` 且旧世代槽同时触发 Schema 迁移与 D04 兼容，则会因结构校验差异无法授权并进入保守冻结。
- **影响**：当前全仓唯一正式版本为 `schemaVersion = 1`（已在冻结基线确认），该路径在当前版本不可达。
- **处置建议**：保留记录，待未来实际新增 `schemaVersion >= 2` 迁移链时再一并纳入迁移与兼容交互评审。

### OBS-03 · 既有 `PENDING_VERSION_OVERTRIM` 失败码映射语义偏差（P3 · 既有非本轮引入的诊断语义）

- **位置**：`packages/game-application/src/save-repository.ts:435-439` 与 `packages/game-application/src/save-repository.ts:630-633`
- **现象**：在独立探针 `PENDING_VERSION_OVERTRIM` 中，`recoverScan` 内部 `validateSaveTransition` 抛出不变量错误（`ledger retention count`），但发生于 `mutate()` 之前，`recover()` 的 `catch` 分支对非 `OwnerDestroyed` 异常统一返回 `FAILED` + `reason: 'IO_UNAVAILABLE'`（见 [probe-pending-and-allocations.log](evidence/probe-pending-and-allocations.log) 第 7 行）。经比对 R5 历史证据 `BE-009-R5-REVIEW/evidence/pending-and-allocations.log` 第 7 行，R5 阶段亦为 `reason: "IO_UNAVAILABLE"`，并非 R6 引入。
- **影响**：事务被安全拒绝、`sameFiles = true`、确认历史保持 `revision = '1'`，无持久化破坏或资产越权风险；仅错误原因枚举偏向通用 I/O 语义。
- **处置建议**：一般维护性改进（非阻塞，待后续整理异常分类时可细分）。

### OBS-04 · 冗余局部变量引用（一般维护性建议）

- **位置**：`packages/game-application/src/save-validation.ts:538-543`
- **现象**：`const reports = after.reports;` 后将其分别传给 `checkArchiveTransition` 与 `checkLedgerTransition`，在当前纯同步无副作用函数内与直接访问等价，略显多余。
- **影响**：无功能或性能问题，按开发方说明系为保持“单次引用快照”可读性。
- **处置建议**：无需立即修改。

### OBS-05 · 导出 `validateSaveState` 保留原有无身份签名（已批准的设计边界）

- **位置**：`packages/game-application/src/save-validation.ts:186-212, 251-262`
- **现象**：公共导出的 `validateSaveState` 仍只执行结构与领域不变量校验，对象身份校验位于 `validateObjectIdentity` / `validateSaveStateWithIdentity`。经核查，全部实际持久化采纳入口（`decodeSlot`、D04 兼容前后置、`commit`、迁移预检/后检、`adoptLoaded`）均已强制使用 `validateSaveStateWithIdentity`。保留 `validateSaveState` 原语义使审核方既有的 `r5` 探针前置断言得以原样复验，且仓库在写入边拒绝一切身份非法候选。
- **影响**：安全边界闭环，无持久化绕过路径。
- **处置建议**：维持现状，仅需外部调用方知悉业务采纳应使用 `validateSaveStateWithIdentity`。
