# BE-009-R6 实现报告

- 起点：`686c7da15ef7cdec9e02bf98862927c3760999d3`
- 生产改动：7 个 `packages/game-application` 文件，+190 / −58
- 新增测试：`tests/backend/be-009/r6-object-identity.test.ts`（9）、
  `r6-compat-authorization.test.ts`（13）、`r6-allocation-attribution.test.ts`（14）

## 1. `save-validation.ts`

### 1.1 对象身份（R6-01）

新增：

- `validateObjectIdentity(state)`：以 `nextObjectSeq` 为唯一水位，校验
  - 每条金币流水 `id === <epoch>:gold:<seq>`、`seq` 为正整数且 `< next`；
  - 每个坦克 `key === id === <epoch>:tank:<seq>`、`seq < next`；
  - 当前会话与每份报告的 `sessionId` 为 `<epoch>:offline:<seq>`、`seq < next`；
  - 上述真实对象之间共享序号不得重复；报告引用会话不计第二次分配。
- `validateSaveStateWithIdentity(raw, versions, usage, options)`：`validateSaveState` 后追加身份校验，
  失败映射为 `SAVE_CORRUPT`（detail 为 `ledger.identity` / `tanks.identity` / `offline.identity`
  及 `.conflict` 路径）。

`validateSaveStateCompat` 现在：

1. 用 `validateSaveStateWithIdentity` 做严格快路径；
2. 严格失败（`SAVE_CORRUPT`）后用 `ledgerTail:false` 做结构校验，**再执行对象身份前置校验**；
3. 原 R5 因果识别与 REORDER / CLEAR_PREFIX 逻辑不变；
4. `finishLegacyLedger` 用 `validateSaveStateWithIdentity` 做后置严格+身份校验。

### 1.2 兼容授权（R6-02）

- 删除 `TransitionValidationOptions.ledgerCompat` 与对应跳过分支；
- `validateSaveTransition` 始终执行 `checkLedgerTransition`；
- 为保持既有“单次引用快照”不变量（FR-008/SAVE-T08），`after.reports` 在转换校验中只读取一次，
  并以可选参数传入 `checkArchiveTransition` 与 `checkLedgerTransition`；
  `archiveReferences(state, reports)` 增加可选快照参数（默认行为不变）。

### 1.3 分配归属（R6-03）

`checkLedgerTransition` 新增：

- 新坦克：身份格式、`seq ∈ [beforeNext, afterNext)`、冲突检测；
- 既有坦克连续性：不得删除、不得改 `id`/`slot`（`typeId` 可升级）；
- 新离线会话：身份格式与区间；既有会话 id 连续；
- 新报告必须引用本事务关闭的 `before.offline.id`；
- 可见新金币序号不得被非金币对象占用；
- 排除上述归属后的区间序号才是被裁剪金币，`allocated` 与可见后缀校验保持 R5 语义；
- `MAX_SEQUENCE_SCAN` 与容量保留公式不变。

## 2. `save-repository.ts`

- `commit` 候选校验改用 `validateSaveStateWithIdentity`；
- 新增 `authorizedCompatCheckpoint(previous, candidate)`：
  - 从前一确认槽的原始 envelope payload 重算 `validateSaveStateCompat`；
  - 仅在识别到 legacy 调整且 `allowed.data` 与 `candidate.state` 逐字段相等时授权；
- `recoverScan`：
  - 移除 `ledgerCompat` 参数；
  - 普通 pending 继续使用完整 `validateSaveTransition(..., { ledgerCapacity })`；
  - legacy 相关 pending 只接受上述精确检查点，否则冻结；
  - legacy 相关事务的标记目标槽若存在但既不是“未动过的旧槽/空槽”，也不是被标记的候选，
    冻结而不推进历史。

## 3. 其他直接关联路径

| 文件 | 改动 |
|---|---|
| `save-format.ts` | `decodeSlot` 的严格路径与 Schema 迁移路径使用 strict+身份 |
| `save-migration.ts` | `createSaveMigration` 与 `migrateConfiguration` 使用 strict+身份 |
| `application.ts` | `adoptLoaded` 的二次校验使用 strict+身份 |
| `save-retention.ts` | `archiveReferences` 支持传入同一报告快照 |
| `index.ts` | 导出 `validateObjectIdentity` / `validateSaveStateWithIdentity` |

## 4. 统一采纳入口审计

| 入口 | 验证类型 | 实际规则 |
|---|---|---|
| 正常 load（`decodeSlot`） | 存量状态 | strict + 对象身份 |
| D04 兼容 load | 兼容变换 | 结构 + 身份前置 → 确定调整 → strict + 身份后置 → 锁内零收益检查点 |
| 初始 commit | 新候选 | strict + 身份（无相邻事务） |
| 普通 commit | 新候选 + 相邻事务 | strict + 身份 + 完整 transition（容量、`S=N+T+O`） |
| pending 普通恢复 | 相邻事务 | 规范化前态 + 同一 transition |
| pending 兼容检查点 / 已确认但标记未清 | 兼容变换 | 原始物理 payload 重算唯一结果 + 逐字段相等 |
| corrupt marker 确认恢复 | 存量状态 | 仅采纳已 strict+身份通过的 VALID 槽，零收益检查点 |
| 配置迁移 | 状态 + 相邻事务 | strict + 身份 + transition（无容量参数） |
| Schema 迁移 | 新候选 | strict + 身份 |
| D03 首提交恢复 | 存量状态 | 既有物理证据绑定 + 零收益检查点 |

审计结论：除“兼容检查点”按确定变换授权外，没有应验证的规则被 legacy 标记跳过；
三槽事务协议、删除授权、Worker 锁未被改动。

## 5. 代码依据（行号以本次提交为准）

- `save-validation.ts`：`validateObjectIdentity`、`validateSaveStateWithIdentity`、
  `validateSaveStateCompat` 前置身份、`checkLedgerTransition` 归属检查、移除 `ledgerCompat`。
- `save-repository.ts`：`authorizedCompatCheckpoint`、`recoverScan` 兼容分支与目标槽验证。
- 分配源码未变：`gold.ts` / `start.ts` / `commands.ts` / `application.ts` 的四处 `nextObjectSeq`。
