# BE-009-R6 独立质量验收与冻结评审报告

- **最终裁决**：`BE-009_R6_REVIEW_PASS`
- **冻结建议**：**建议正式冻结 BE-009**（不再安排额外的完整架构审核）。
- **独立审核者**：Claude Opus 5.5
- **开发整改者**：DeepSeek（交付状态 `BE-009_R6_READY_FOR_REVIEW`）
- **审核日期**：2026-12-06
- **实际输出目录**：`E:\idle-fishing-review-output\BE-009-R6-OPUS-REVIEW`（保留既有的 `E:\idle-fishing-review-output\BE-009-R6-REVIEW` 中 Codex 历史材料未动，亦不将 Codex 理论分析或开发自测计入本轮独立实测结果）

---

## 1. 固定候选与 Git / 所有权核验

| 基线 / 候选 | 完整 SHA | 说明 |
|---|---|---|
| 最终正式审核候选 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | `origin/dev/be-009` 当前 HEAD |
| 代码、测试及原始报告候选 | `32fcd63630f8dd2f83aa9e1ca1daa255c0b5c916` | 相对 `03c64fc` 无任何生产代码或测试差异 |
| R5 整改起点 | `686c7da15ef7cdec9e02bf98862927c3760999d3` | 领先 4 提交、落后 0 提交 |
| R4 对照 | `22105606cc9fa717fa3cbd1b62b5e7db31d5a21a` | — |
| 真实 R1 历史写入基线 | `7dbb21b13ec333242cce7400554e3ebe568b568b` | 独立克隆 `E:\idle-fishing-review-be009-r6-opus-r1` |
| BE-008 冻结基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | R6 相对 R5 未修改 `game-core` |
| `main` 已知基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` | — |

经核验（[remote-head.txt](evidence/remote-head.txt)、[git-scope.txt](evidence/git-scope.txt)、[git-before.txt](evidence/git-before.txt)、[git-after.txt](evidence/git-after.txt)、[review-clone-status.txt](evidence/review-clone-status.txt)）：

1. 远端 `https://github.com/Revee1106/idle-fishing.git` `refs/heads/dev/be-009` 完整 SHA 与固定候选 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 完全一致，`refs/heads/main` 为 `6115f52e95866e577ac1424a8be8d8ab74c34253`。
2. `32fcd63..03c64fc` 仅变更 `reports/backend/BE-009-R6/` 下 3 个报告与远端记录文件，无任何生产代码或测试差异。
3. `686c7da..03c64fc` 生产代码仅改动 `packages/game-application/src/` 下 7 个文件（+190 / −58）：`application.ts`、`index.ts`、`save-format.ts`、`save-migration.ts`、`save-repository.ts`、`save-retention.ts`、`save-validation.ts`；新增 3 个专项测试：`tests/backend/be-009/r6-object-identity.test.ts`（9）、`r6-compat-authorization.test.ts`（13）、`r6-allocation-attribution.test.ts`（14）。
4. `packages/contracts`、`docs`、`config`、`apps`、`package.json`、`package-lock.json`、`tsconfig*.json`、`packages/game-core`、`packages/game-config` 均无任何 R6 差异；`tests/` 下除 3 个 `r6-*.test.ts` 外无任何历史测试改动；`schemaVersion=1`、`engineVersion=engine.v0.3`、`configVersion=cfg.v0.3.0` 保持不变；BE-008 核心业务未被改变。
5. 审核全程在独立 detached HEAD 克隆 `E:\idle-fishing-review-be009-r6-opus`（`03c64fc`）与 `E:\idle-fishing-review-be009-r6-opus-r1`（`7dbb21b`）运行。结束时 `E:\idle-fishing`、`E:\idle-fishing-backend`、`E:\idle-fishing-frontend` 状态与审核前完全一致，审核克隆无任何已跟踪文件修改。

---

## 2. 审核环境

- 操作系统：Windows
- Node.js：`v24.20.0`
- npm：`11.4.2`（`npm ci` 正常安装 7 个根开发依赖；见 [environment.txt](evidence/environment.txt)、[npm-ci.log](evidence/npm-ci.log)）

---

## 3. 三项授权整改裁决

| 编号 | 对应问题 | 裁决 | 核心核查与实测依据 |
|---|---|---|---|
| R6-01 | R5-QA-01（P1）对象身份与分配水位 | **CLOSED** | 新增 `validateObjectIdentity` 与 `validateSaveStateWithIdentity`（`save-validation.ts:222-262`），并在 `validateSaveStateCompat`（335-350）前置与 `finishLegacyLedger`（471-479）后置严格执行。原探针 `D04_UNALLOCATED_GOLD_ID` 现返回 `CORRUPT`（文件/历史不变，rev 1）；真实 R1 五文件正常兼容（rev 13→14、金币 9880、命令水位 12、nextObjectSeq 13）并续跑购饵（rev 15、`gold:13`、9870）与钓鱼离线报告（rev 22）；`r6-object-identity.test.ts` 9/9 通过。详见 [对象身份与分配复审](OBJECT_IDENTITY_AND_ALLOCATION_REVIEW.md)。 |
| R6-02 | R5-QA-02（P1）D04 兼容事务精确授权 | **CLOSED** | 已彻底移除 `TransitionValidationOptions.ledgerCompat` 开关；普通提交与普通 pending 恢复统一走完整 `validateSaveTransition`（含 R5 精确保留公式）。兼容检查点改为 `authorizedCompatCheckpoint`（`save-repository.ts:543-557`），从前一次确认槽 `previous.raw` 重算 `validateSaveStateCompat`，要求 `highest.state` 与唯一确定结果逐字段相等，并对 legacy 相关 pending 的未验证目标槽先期冻结（575-589）。原探针 `D04_PENDING_EXACT`（RECOVERED_VALID rev 3）、`D04_PENDING_EXTRA_DROP`（FAILED `CONCURRENT_RECOVERY_STATE_CHANGED`，文件不变 rev 1）、`PENDING_VERSION_LEGAL_SHRINK` / `OVERTRIM` 全部符合预期；`r6-compat-authorization.test.ts` 13/13 通过。详见 [兼容授权复审](COMPATIBILITY_AUTHORIZATION_REVIEW.md)。 |
| R6-03 | R5-QA-03（P2）事务对象分配归属 | **CLOSED** | 源码核实 `nextObjectSeq` 全仓仅四处分配（`gold.ts:45,58`、`start.ts:85,91`、`commands.ts:886-887`、`application.ts:912-913`），无第 5 处。`checkLedgerTransition`（`save-validation.ts:573-684`）对新坦克与新离线会话强制身份、事务区间 `[beforeNext, afterNext)`、无冲突及既有对象连续性校验（既有坦克 `id`/`slot` 不得消失或更改，升级仅改 `typeId`；新报告仅引用 `before.offline.id` 不新增分配；可见新流水序号不得被非金币对象认领），排除后剩余序号才归属为合法裁剪金币（`S = N + T + O`）。原探针 `MALFORMED_NEW_TANK` 现以 `tanks.identity` 拒绝且 `sameFiles=true`；`r6-allocation-attribution.test.ts` 14/14 通过。详见 [对象身份与分配复审](OBJECT_IDENTITY_AND_ALLOCATION_REVIEW.md)。 |

---

## 4. 统一验证规范评审（`OBJECT_IDENTITY_AND_TRANSITION_SPEC.md`）

经逐条核对规范文档与源码实现：

1. **内部一致性与水位定义**：`nextObjectSeq` 四处分配路径完整且与 `game-core` / `game-application` 源码一致；报告派生态度明确（不消耗新序号，仅以 `report.sessionId` 占据会话序号）；初始预置档（`state.ts:89` `nextObjectSeq='1'`, `tanks={}`）处理一致，无误拒风险。
2. **状态合法性与相邻事务合法性边界清晰**：单个状态的格式/业务/身份规则（`validateSaveStateWithIdentity`）与相邻状态变换规则（`validateSaveTransition`）分工明确，互不替代。
3. **正常事务与兼容事务边界清晰**：`ledgerCompat` 移除后，只有经前一次确认槽物理原始 payload 重算并逐字段匹配的确定性 D04 检查点获准放行，普通业务提交与普通 pending 恢复完全一致。
4. **覆盖当前真实业务路径**：现有正式业务（购饵、钓鱼结算、自动出售、奖励级联、购买/升级坦克、开启/关闭离线会话与报告、配置与 Schema 迁移、崩溃与故障恢复）均已纳入规范与测试覆盖。
5. **非阻塞文档观察**：`save-repository.ts:575-589` 对 legacy 相关 pending 目标槽不可验证时的冻结保护已在 `DESIGN_DISPOSITION.md §3`、`COMPATIBILITY_AUTHORIZATION_REPORT.md §3` 与 `ISSUE_REPORT.md B2` 阐明且经 CP-08/CP-09 验证，但在 `OBJECT_IDENTITY_AND_TRANSITION_SPEC.md §9` 入口表中未单列为条目（计入非阻塞 P3 文档观察）。

---

## 5. 统一存档采纳入口审计

| 入口 | 源码位置 | 实际执行规则 | 核查结论 |
|---|---|---|---|
| 正常 `load` | `save-format.ts:124-125`（`decodeSlot`） | `validateSaveStateWithIdentity`（strict + 对象身份） | 符合 |
| D04 兼容 `load` | `save-format.ts:132-137` → `save-validation.ts:335-479` → `save-repository.ts:261-269` | `validateSaveState({ledgerTail:false})` + `validateObjectIdentity` 前置 → 确定调整 → `validateSaveStateWithIdentity` 后置 → 锁内零收益检查点 | 符合 |
| 初始 `commit` | `save-repository.ts:389-403`（`expectedRevision === null`） | `validateSaveStateWithIdentity` + 版本容量上限 | 符合 |
| 普通 `commit` | `save-repository.ts:389-403` | `validateSaveStateWithIdentity` + `validateSaveTransition(..., { ledgerCapacity })` | 符合 |
| 普通 pending 恢复 | `save-repository.ts:625-634`（`recoverScan`） | `validateSaveTransition(previous.state, highest.state, { ledgerCapacity })` | 符合 |
| 兼容检查点 / 已确认未清标恢复 | `save-repository.ts:543-557, 575-589, 618-624` | `authorizedCompatCheckpoint`（`previous.raw` 重算并逐字段相等）+ 未验证目标槽冻结 | 符合 |
| `corrupt marker` 确认恢复 | `save-repository.ts:562-571` | 绑定核验 + 已通过 strict+身份的 `VALID` 最高槽零收益检查点 | 符合 |
| 配置迁移 | `save-migration.ts:130-136`（`migrateConfiguration`） | `validateSaveStateWithIdentity`（兼容预检与升级后）+ `validateSaveTransition` | 符合 |
| Schema 迁移 | `save-migration.ts:78` / `save-format.ts:115-122` | `validateSaveStateWithIdentity` + 不可变字段检查 | 符合 |
| D03 首提交恢复 | `save-repository.ts:521-534, 594-595` | `trustedFirstCandidate`（tx/slot/history 唯一 rev1 绑定）+ 零收益检查点 | 符合 |
| 应用层状态采纳 | `application.ts:482-489`（`adoptLoaded`） | `validateSaveStateWithIdentity` 二次验证 | 符合 |

---

## 6. 独立测试与回归摘要

详细命令、退出码及完整日志索引见 [测试核验报告](TEST_VERIFICATION.md)。

| 项目 | 独立实测结果 | 证据 |
|---|---|---|
| `npm run verify:be009` | **246/246**（原 210 + R6 36），`tsc` 与 `dist-consumer` PASS | [verify-be009.log](evidence/verify-be009.log) |
| R6 专项拆分（9 / 13 / 14） | **9/9**、**13/13**、**14/14**（合计 36/36） | [r6-object-identity.log](evidence/r6-object-identity.log)、[r6-compat-authorization.log](evidence/r6-compat-authorization.log)、[r6-allocation-attribution.log](evidence/r6-allocation-attribution.log) |
| R5 原六项定点探针（R5 原始脚本仅换路径） | **6/6**（`d04-watermark` 1/1 + `pending-and-allocations` 5/5） | [probe-d04-watermark.log](evidence/probe-d04-watermark.log)、[probe-pending-and-allocations.log](evidence/probe-pending-and-allocations.log) |
| R5 精确流水保留矩阵 | **29/29** | [r5-retention-matrix.log](evidence/r5-retention-matrix.log) |
| 历史业务 `verify` + `verify:be001–be008` | **807/807**（82+199+155+40+64+25+45+60+137） | [verify.log](evidence/verify.log) ～ [verify-be008.log](evidence/verify-be008.log) |
| 曲线一致性 | **6/6** | [curve-consistency.log](evidence/curve-consistency.log) |
| 历史与曲线总计 | **813/813** | — |
| R4 / R3 / R2 / 容量 2 独立探针 | **9/9**、**3/3**、**16/16**、**2/2** | [probe-retention-and-d04.log](evidence/probe-retention-and-d04.log)、[probe-independent-boundaries.log](evidence/probe-independent-boundaries.log)、[probe-independent-r2-boundaries.log](evidence/probe-independent-r2-boundaries.log)、[probe-capacity2-independent.log](evidence/probe-capacity2-independent.log) |
| 原 19 项历史探针 | **18/19**（仅 R-A10 因已批准 D02 新语义失败：期望 `undefined`，实测 `['rod.special']`） | [probe-independent-original-on-r2.log](evidence/probe-independent-original-on-r2.log) |
| D02 正式语义（`special-rod-archive.test.ts`） | **9/9** | [d02.log](evidence/d02.log) |
| 真实 R1 五文件重生成 + 应用探针 | 5/5 SHA-256 逐字节一致；应用探针 **1/1** | [r1-hashes.json](evidence/r1-hashes.json)、[r1-regenerate.log](evidence/r1-regenerate.log)、[probe-real-r1-save.log](evidence/probe-real-r1-save.log) |
| 自动出售与奖励级联 | **2/2** | [probe-business-ledger.log](evidence/probe-business-ledger.log) |
| SAVE-T06 / APP-T03 + CLOCK-T02 | **2/2** | [save-t06.log](evidence/save-t06.log) |
| Node / Cocos ESM 产物消费 + 类型检查 | 2/2 PASS；`typecheck` / `typecheck:cocos` 均 `exit=0` | [esm-consumer.log](evidence/esm-consumer.log)、[typecheck.log](evidence/typecheck.log)、[typecheck-cocos.log](evidence/typecheck-cocos.log) |

---

## 7. 问题、非阻塞观察与平台门禁

- **新增实际 P0/P1/P2 缺陷**：**无**（详见 [问题清单](ISSUE_LIST.md)）。
- **非阻塞观察**（共 5 项，不阻碍冻结）：未来 Schema 升级时 `authorizedCompatCheckpoint` 仅解析 `previous.raw` 的潜在扩展点（未来事项/理论风险，当前唯一 `schemaVersion=1` 不可达）、`const reports = after.reports` 轻微冗余（维护性）、SPEC §9 入口表未单列 `recoverScan` 目标槽冻结检查（P3 文档）、`PENDING_VERSION_OVERTRIM` 在 R5/R6 均由 `recover` 外层捕获映射为 `IO_UNAVAILABLE` 的既有诊断语义偏差（P3 既有行为，拒绝与防篡改完全成立）、导出函数 `validateSaveState` 保持无身份校验以兼容原探针（已由所有采纳入口使用 `validateSaveStateWithIdentity` 覆盖）。
- **既有边界与平台门禁（保持原状态，NOT_RUN）**：`C04` 保持 `ACCEPTED_BOUNDARY`；`H04`/`H05` 保留至 `BE-010`；`H06`、`ISS-006/007/008/009` 维持原状态；真实浏览器多标签页写入、跨独立进程平台锁、微信开发者工具与 Android/iOS 真机运行/文件系统/广告 SDK/24 小时性能/平台清除数据均为 `NOT_RUN`。Cocos ESM 在 Node 环境中的消费验证不等于微信开发者工具或真机验收。

---

## 8. 最终冻结结论

R6 三项整改全部关闭（`CLOSED`），统一验证规范内部一致且忠实实现，全部 246 项 BE-009、6 项 R5 定点探针、813 项历史业务与曲线及 R4/R3/R2/真实 R1/SAVE-T06/ESM 回归均独立实测通过，无未关闭 P0/P1 或本轮必修问题。

裁决：**`BE-009_R6_REVIEW_PASS`**。**建议正式冻结 BE-009**，等待项目负责人最终决定；本轮已停止，未执行代码修改、分支合并或冻结标签操作。
