# BE-009-R6 独立审核裁决摘要

- **最终状态**：`BE-009_R6_REVIEW_PASS`
- **冻结建议**：**建议正式冻结 BE-009**（不再安排额外的完整架构审核）。
- **固定候选完整 SHA**：`03c64fc6e1057c9cee8c813450d1b43b447384f4`（代码/测试基准 `32fcd63630f8dd2f83aa9e1ca1daa255c0b5c916`，远端 `origin/dev/be-009` 完全一致）。

## 1. 三项整改关闭情况

- **R6-01（R5-QA-01）· CLOSED**：实现 `validateObjectIdentity` 与 `validateSaveStateWithIdentity`，覆盖 D04 前置/后置、解码、提交、迁移与加载采纳。原 `D04_UNALLOCATED_GOLD_ID` 冻结为 `CORRUPT` 且文件不变；真实 R1 兼容 `rev13→14` 后正常购饵 `gold:13`（`rev15` / 金币 `9870`）及钓鱼报告（`rev22`）；`r6-object-identity.test.ts` **9/9** 通过。
- **R6-02（R5-QA-02）· CLOSED**：移除 `ledgerCompat` 开关，普通 pending 恢复回归完整 `validateSaveTransition`；兼容检查点由 `authorizedCompatCheckpoint` 基于前槽原始物理 payload 重算唯一允许结果并要求逐字段相等，且冻结不可验证目标槽。原 `D04_PENDING_EXACT` / `D04_PENDING_EXTRA_DROP` 等全部按预期通过；`r6-compat-authorization.test.ts` **13/13** 通过。
- **R6-03（R5-QA-03）· CLOSED**：核实 `nextObjectSeq` 全仓仅 4 处分配；`checkLedgerTransition` 实现 `S = N + T + O` 逐序号归属、既有对象连续性及不可归属拒绝。原 `MALFORMED_NEW_TANK` 以 `tanks.identity` 拒绝且文件不变；`r6-allocation-attribution.test.ts` **14/14** 通过。

## 2. 统一规范评审结论

`OBJECT_IDENTITY_AND_TRANSITION_SPEC.md` 内部规则一致，与源码实现相符，实际采纳入口校验完整，足以覆盖当前正式业务路径（仅存 `OBS-01` 规范文档入口表漏列目标槽保护一条 P3 观察，不影响冻结）。

## 3. 独立实测汇总

- `verify:be009`：**246/246**（原 210 + R6 36）
- R5 原六项定点探针：**6/6**（`d04-watermark` 1/1 + `pending-and-allocations` 5/5）
- R5 流水保留矩阵：**29/29**
- 历史业务 `verify` + `verify:be001–be008`：**807/807**；曲线一致性：**6/6**（合计 **813/813**）
- 独立探针：R4 **9/9**、R3 **3/3**、R2 **16/16**、容量 2 **2/2**、真实 R1 **1/1**、自动出售/奖励级联 **2/2**
- 原 19 项历史探针：**18/19**（仅 R-A10 因已批准 D02 新语义失败）；D02 正式语义 **9/9**
- 真实 R1 五文件 SHA-256：**5/5** 与 R5 基线逐字节一致
- SAVE-T06 / APP-T03 + CLOCK-T02：**2/2**；Node / Cocos ESM 产物消费 **2/2 PASS**（不等于微信开发者工具或真机验收）

## 4. 问题与边界

- **无新增实际 P0 / P1 / P2 缺陷**；登记 5 项非阻塞观察（见 [问题清单](ISSUE_LIST.md)）。
- 既有 `C04 ACCEPTED_BOUNDARY`、`H04/H05`（留 BE-010）、`H06`、`ISS-006/007/008/009` 及平台门禁（`NOT_RUN`）保持不变。
- Codex 在 `BE-009-R6-REVIEW` 的历史材料保持未改动且未计入本轮独立实测结果。

[总报告](REVIEW_REPORT.md) · [关闭矩阵](ISSUE_CLOSURE_MATRIX.md) · [问题清单](ISSUE_LIST.md) · [对象身份与分配](OBJECT_IDENTITY_AND_ALLOCATION_REVIEW.md) · [兼容授权](COMPATIBILITY_AUTHORIZATION_REVIEW.md) · [测试核验](TEST_VERIFICATION.md)
