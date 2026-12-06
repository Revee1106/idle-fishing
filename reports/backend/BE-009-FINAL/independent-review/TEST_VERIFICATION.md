# BE-009-R6 独立测试核验报告

- 固定候选：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 审核工作区：`E:\idle-fishing-review-be009-r6-opus`（detached HEAD `03c64fc`）
- R1 基线工作区：`E:\idle-fishing-review-be009-r6-opus-r1`（detached HEAD `7dbb21b`）
- 运行环境：Windows、Node `v24.20.0`、npm `11.4.2`（[environment.txt](evidence/environment.txt)）
- 退出码汇总：[exits.txt](evidence/exits.txt)

---

## 1. 正式套件、构建与类型检查

| 验证项目 | 实际执行命令 | 退出码 | 结果（通过/总计） | 证据路径 |
|---|---|---:|---:|---|
| 依赖安装（R6 克隆） | `npm ci` | 0 | 成功（7 packages） | [npm-ci.log](evidence/npm-ci.log) |
| 依赖安装与构建（R1 克隆） | `npm ci` + `build:contracts/config/core/application` | 0 | 成功 | [r1-npm-ci.log](evidence/r1-npm-ci.log)、[r1-build.log](evidence/r1-build.log) |
| BE-009 正式全套件 | `npm run verify:be009` | 0 | **246/246**（含 `tsc` source/node/cocos 与 `dist-consumer` PASS） | [verify-be009.log](evidence/verify-be009.log) |
| R6-01 专项拆分 | `node --test "tests/backend/be-009/r6-object-identity.test.ts"` | 0 | **9/9** | [r6-object-identity.log](evidence/r6-object-identity.log) |
| R6-02 专项拆分 | `node --test "tests/backend/be-009/r6-compat-authorization.test.ts"` | 0 | **13/13** | [r6-compat-authorization.log](evidence/r6-compat-authorization.log) |
| R6-03 专项拆分 | `node --test "tests/backend/be-009/r6-allocation-attribution.test.ts"` | 0 | **14/14** | [r6-allocation-attribution.log](evidence/r6-allocation-attribution.log) |
| R5 精确保留矩阵 | `node --test "tests/backend/be-009/r5-retention-matrix.test.ts"` | 0 | **29/29** | [r5-retention-matrix.log](evidence/r5-retention-matrix.log) |
| D02 正式语义 | `node --test "tests/backend/be-009/special-rod-archive.test.ts"` | 0 | **9/9** | [d02.log](evidence/d02.log) |
| SAVE-T06 / APP-T03 + CLOCK-T02 | `node --test "tests/backend/be-009/offline-consistency.test.ts"` | 0 | **2/2** | [save-t06.log](evidence/save-t06.log) |
| Node / Cocos ESM 产物消费 | `node tests/backend/be-009/dist-consumer.mjs` | 0 | **2/2 PASS** | [esm-consumer.log](evidence/esm-consumer.log) |
| 主工程验证（含 BE-000） | `npm run verify` | 0 | **82/82** | [verify.log](evidence/verify.log) |
| BE-001 回归 | `npm run verify:be001` | 0 | **199/199** | [verify-be001.log](evidence/verify-be001.log) |
| BE-002 回归 | `npm run verify:be002` | 0 | **155/155** | [verify-be002.log](evidence/verify-be002.log) |
| BE-003 回归 | `npm run verify:be003` | 0 | **40/40** | [verify-be003.log](evidence/verify-be003.log) |
| BE-004 回归 | `npm run verify:be004` | 0 | **64/64** | [verify-be004.log](evidence/verify-be004.log) |
| BE-005 回归 | `npm run verify:be005` | 0 | **25/25** | [verify-be005.log](evidence/verify-be005.log) |
| BE-006 回归 | `npm run verify:be006` | 0 | **45/45** | [verify-be006.log](evidence/verify-be006.log) |
| BE-007 回归 | `npm run verify:be007` | 0 | **60/60** | [verify-be007.log](evidence/verify-be007.log) |
| BE-008 回归 | `npm run verify:be008` | 0 | **137/137** | [verify-be008.log](evidence/verify-be008.log) |
| 曲线一致性 | `node --test "tests/integration/curve-consistency.test.ts"` | 0 | **6/6** | [curve-consistency.log](evidence/curve-consistency.log) |
| 类型检查 | `npm run typecheck`、`npm run typecheck:cocos` | 0 | PASS | [typecheck.log](evidence/typecheck.log)、[typecheck-cocos.log](evidence/typecheck-cocos.log) |

- **历史业务合计**：`82 + 199 + 155 + 40 + 64 + 25 + 45 + 60 + 137 = 807/807`；加上曲线一致性 `6/6` 合计 **813/813**。
- **BE-009 拆分不重复统计说明**：上述 `9 + 13 + 14 = 36`、R5 矩阵 `29`、D02 `9`、SAVE-T06 `2` 均已包含在 `verify:be009` 的 `246` 项中。

---

## 2. 独立审核探针结果（基于 R5 原始脚本仅替换路径）

所有执行探针均直接复制自 `BE-009-R5-REVIEW/evidence/` 原始 `.mjs` 文件，仅替换工作区绝对路径（指向 `E:/idle-fishing-review-be009-r6-opus` 与 `E:/idle-fishing-review-be009-r6-opus-r1`），断言未作任何修改（见 `evidence/probes/*.path.diff` 及与 R6 归档探针的比对结果 [r6-vs-r5-probe-diff.txt](evidence/probes/r6-vs-r5-probe-diff.txt)）。

| 探针名称 | 退出码 | 结果（通过/总计） | 证据路径 |
|---|---:|---:|---|
| `d04-watermark.test.mjs`（R5 定点 #1） | 0 | **1/1** | [probe-d04-watermark.log](evidence/probe-d04-watermark.log) |
| `pending-and-allocations.test.mjs`（R5 定点 #2-#6） | 0 | **5/5** | [probe-pending-and-allocations.log](evidence/probe-pending-and-allocations.log) |
| **R5 原六项定点探针汇总** | **0** | **6/6** | — |
| `retention-and-d04.test.mjs`（R4 独立边界） | 0 | **9/9** | [probe-retention-and-d04.log](evidence/probe-retention-and-d04.log) |
| `independent-boundaries.test.mjs`（R3 独立边界） | 0 | **3/3** | [probe-independent-boundaries.log](evidence/probe-independent-boundaries.log) |
| `independent-r2-boundaries.test.mjs`（R2 独立边界） | 0 | **16/16** | [probe-independent-r2-boundaries.log](evidence/probe-independent-r2-boundaries.log) |
| `capacity2-independent.test.mjs`（容量 2 独立探针） | 0 | **2/2** | [probe-capacity2-independent.log](evidence/probe-capacity2-independent.log) |
| `real-r1-save.test.mjs`（真实 R1 应用探针） | 0 | **1/1** | [probe-real-r1-save.log](evidence/probe-real-r1-save.log) |
| `business-ledger.test.mjs`（自动出售与奖励级联） | 0 | **2/2** | [probe-business-ledger.log](evidence/probe-business-ledger.log) |
| `independent-original-on-r2.test.mjs`（原 19 项历史探针） | 1 | **18/19**（仅 R-A10 失败：期望 `undefined`，实测 `['rod.special']`，系既定 D02 语义变化） | [probe-independent-original-on-r2.log](evidence/probe-independent-original-on-r2.log) |
| `gen-r1-fixed-identities.mjs`（R1 五文件重生成） | 0 | **5/5 SHA-256 逐字节一致** | [r1-regenerate.log](evidence/r1-regenerate.log)、[r1-hashes.json](evidence/r1-hashes.json) |

---

## 3. 环境限制与未执行项（`NOT_RUN`）

- 本轮严格遵守环境及范围边界，未将 Cocos ESM 在 Node 中的通过等效为微信小游戏运行时或真机验收。
- 以下平台门禁保持 `NOT_RUN`：真实浏览器多标签页写入、跨独立进程平台锁、微信开发者工具真运行、Android/iOS 真机、微信真实文件系统、真实广告 SDK、真机内存与 24 小时性能、发行阶段平台清除数据与用户指引验证。
