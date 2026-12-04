# BE-009-R2 实现报告

- 任务：BE-009-R2（完整独立审核集中整改）
- 分支：`dev/be-009`
- 整改起点：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 代码提交：`fd44143b2216bbc734a760a543a622b1076b4b9f`
- 正式裁决：[BE-009-D02 / D03 及 R2 条款](../../../docs/interfaces/23-BE-009-R2补充设计决议.md)

## 1. 修改文件

### 正式契约与设计

| 文件 | 变更 |
|---|---|
| `docs/interfaces/23-BE-009-R2补充设计决议.md` | 新增 D02/D03、删除授权、档案不变量、Schema 兼容与 R2 条款 |
| `docs/interfaces/contracts.ts` / `packages/contracts/src/index.ts` | 仅新增 `CatchArchive.acquiredSpecialRodIds?: Id[]`；两份逐字节一致 |

### 引擎（game-core）

| 文件 | 变更 |
|---|---|
| `settle.ts` | 结算事务内同时写入 `importantEventIds` 与 `acquiredSpecialRodIds`（成功捕获，含空数组） |
| `rewards.ts` | 记录任何来源真实首次授予的特殊竿；事件来源仍记录重要事件 |
| `settlement-assets.ts` | 校验特殊竿关联去重；留存流水相邻余额连续且末笔等于当前金币 |
| `gold.ts` | 同毫秒流水按追加顺序稳定裁剪，保证余额连续后缀 |

### 应用与持久化（game-application）

| 文件 | 变更 |
|---|---|
| `application.ts` | 删除挑战签发墙钟；确认时传入锁内授权；恢复诊断使用同扫描结果；失效凭证区分 CONCURRENT/NO_VALID_SAVE |
| `save-repository.ts` | `clearAuthorized` 锁内有效期门禁；恢复诊断 WeakMap；FR-004 先选路径后时钟门禁；D03 `trustedFirstCandidate` + rev2 检查点 |
| `save-retention.ts` | `archiveReferences`/`archiveProtected` 共用谓词，覆盖两个关联字段 |
| `save-validation.ts` | `checkArchiveTransition`：既有档案不可变、删除资格、永久引用单调、新档案双关联 |
| `save-schema.ts` | `acquiredSpecialRodIds` 可选结构校验 |

### 测试与构建

| 文件 | 变更 |
|---|---|
| 新增 R2 六套专项 + 两个子进程夹具 | 47 项新测试 |
| `tests/backend/be-009/retention.test.ts`、`important-archive.test.ts`、`application.test.ts`、`offline-report-contract.test.ts` | D02/D03/真实文件/子进程语义更新 |
| `tests/backend/be-008/fixtures.ts`、`r2-remediation.test.ts` | 合成余额与失效凭证原因更新 |
| `package.json` | 通用构建/类型检查/verify 入口自举必要工作区产物 |

## 2. 关键行为

- **删除授权**：应用保留 token/一次性/身份/revision 预检；正式仓库在锁内扫描与绑定核对后采样可信时钟，`issuedAt ≤ now ≤ expiresAt` 才写墓碑；检查与首次写入之间无未保护异步操作。
- **档案不变量**：既有档案规范 JSON 完全相等；删除仅当 `archiveProtected` 为假；`recordHistory` 追加式、`discoveryLog`/`records`/统计首次引用单调；新档案必须有双关联；覆盖 commit/pending 恢复/迁移。
- **D02**：事件、成就、级联的真实首次特殊竿均记录；重复转换、普通竿、无捕获不记录；旧档缺失=UNKNOWN。
- **D03**：事务/槽/历史/hash/世代全部一致时以 rev2 零收益检查点恢复；其余保持 `INITIAL_COMMIT_STATE_UNAVAILABLE`。
- **恢复诊断**：失败结果携带同扫描 floor/backup；应用按可核实值更新 PersistenceView。
- **时钟**：仅 VALID/FROZEN 恢复路径做 strict highWater；冲突/损坏身份返回自身诊断。
- **流水**：连续性与末笔余额在 `validateAssets` 中强制。
- **构建**：四条通用命令在干净检出首次执行即通过。

## 3. 验证摘要

- BE-009 专项 116/116；历史回归 813/813；曲线 6/6。
- 19 项独立探针 18/19，通过项包括全部原失败缺陷；唯一反转是 D02 旧断言。
- 红绿：FR-001 5/8→8/8，FR-002 2/13→13/13，D03 5/9→9/9。
- 干净克隆 npm ci 后四条通用命令与 verify:be009 通过；Node/Cocos ESM 消费 PASS。

详细证据见 [TEST_REPORT.md](TEST_REPORT.md)、[ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md) 与 `evidence/`。

## 4. 未修改项

未修改正式数值/内容配置；未改 `ApplicationApi`/`ReadApi`/`SaveRepository`/`RecoveryResult` 公开结构；`schemaVersion=1`、`engineVersion` 未提升；未改前端/审核工作区；未启动 BE-010；未合并 main。
