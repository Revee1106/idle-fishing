# BE-010-R4 · 独立测试与机械回归核验报告

- **固定复审候选 SHA**：`1f45ee0294db8131a9160644ef4409f6498b8119`（测试源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **独立克隆**：`E:\idle-fishing-review-be010-gemini-r4`（清理 `packages/*/dist` 后独立执行 `npm ci` 与构建）
- **R1 对照克隆**：`E:\idle-fishing-review-be010-gemini-r1`（`9497629f815998e553db7dd732c15d9e49029db0`）
- **环境**：Windows、Node `v24.20.0`、npm `11.4.2`（[environment.log](evidence/environment.log)）

---

## 1. 全量官方门禁与历史回归（Gemini 独立运行）

| 门禁项目 | 实际执行命令 | 退出码 | 实测结果 | 证据日志 |
|---|---|---:|---|---|
| 清理构建 + BE-010 全套 + ESM | `Remove-Item packages\*\dist; npm run verify:be010` | 0 | **140/140 PASS** + Node / Cocos ESM PASS | [verify-be010.log](evidence/verify-be010.log) |
| R4 时间证据专项（独立运行） | `node --test tests/backend/be-010/r4-time-evidence.test.ts` | 0 | **35/35 PASS** | [r4-time-evidence.log](evidence/r4-time-evidence.log) |
| BE-009 正式回归 | `npm run verify:be009` | 0 | **246/246 PASS** + Node / Cocos ESM PASS | [verify-be009.log](evidence/verify-be009.log) |
| 主工程校验（含 BE-000） | `npm run verify` | 0 | **82/82 PASS** | [verify.log](evidence/verify.log) |
| BE-001 回归 | `npm run verify:be001` | 0 | **199/199 PASS** | [verify-be001.log](evidence/verify-be001.log) |
| BE-002 回归 | `npm run verify:be002` | 0 | **155/155 PASS** | [verify-be002.log](evidence/verify-be002.log) |
| BE-003 回归 | `npm run verify:be003` | 0 | **40/40 PASS** + Cocos ESM OK | [verify-be003.log](evidence/verify-be003.log) |
| BE-004 回归 | `npm run verify:be004` | 0 | **64/64 PASS** | [verify-be004.log](evidence/verify-be004.log) |
| BE-005 回归 | `npm run verify:be005` | 0 | **25/25 PASS** | [verify-be005.log](evidence/verify-be005.log) |
| BE-006 回归 | `npm run verify:be006` | 0 | **45/45 PASS** | [verify-be006.log](evidence/verify-be006.log) |
| BE-007 回归 | `npm run verify:be007` | 0 | **60/60 PASS** | [verify-be007.log](evidence/verify-be007.log) |
| BE-008 回归 | `npm run verify:be008` | 0 | **137/137 PASS** | [verify-be008.log](evidence/verify-be008.log) |
| 曲线一致性 | `node --test tests/integration/curve-consistency.test.ts` | 0 | **6/6 PASS** | [curve-consistency.log](evidence/curve-consistency.log) |
| R5 精确保留矩阵 | `node --test tests/backend/be-009/r5-retention-matrix.test.ts` | 0 | **29/29 PASS** | [r5-retention-matrix.log](evidence/r5-retention-matrix.log) |
| D02 正式语义 | `node --test tests/backend/be-009/special-rod-archive.test.ts` | 0 | **9/9 PASS** | [d02.log](evidence/d02.log) |
| SAVE-T06 / APP-T03 + CLOCK-T02 | `node --test tests/backend/be-009/offline-consistency.test.ts` | 0 | **2/2 PASS** | [save-t06.log](evidence/save-t06.log) |
| TypeScript 检查（主工程） | `npm run typecheck` | 0 | **PASS** | [typecheck.log](evidence/typecheck.log) |
| TypeScript 检查（Cocos） | `npm run typecheck:cocos` | 0 | **PASS** | [typecheck-cocos.log](evidence/typecheck-cocos.log) |

- 历史业务回归合计：`82 + 199 + 155 + 40 + 64 + 25 + 45 + 60 + 137 = 807/807`；退出码汇总见 [gate-exits.txt](evidence/gate-exits.txt)。

---

## 2. 原 Gemini 独立探针复跑（仅替换导入路径前缀）

| 探针脚本 | 退出码 | R4 实测结果 | 证据日志 |
|---|---:|---|---|
| `probe-synthetic-recovery-window.test.mjs` | 0 | **5/5 PASS**（`P1A` 3 项、`P1B`、`P1C` 全部关闭） | [probe-synthetic-recovery-window.test.log](evidence/probe-synthetic-recovery-window.test.log) |
| `probe-anchor-gaps.test.mjs` | 1 | **1/2**（`P2` **PASS**；`P3` 触发既定 `MIGRATION_FAILED` 守卫，按 [P3_MIGRATION_DISPOSITION.md](P3_MIGRATION_DISPOSITION.md) 单独记录） | [probe-anchor-gaps.test.log](evidence/probe-anchor-gaps.test.log) |
| `probe-direct-hide-asymmetry.test.mjs` | 0 | **1/1**（`lifecycle` 与 `direct` 均输出 `FAILED / AD_TIME_UNVERIFIED`） | [probe-direct-hide-asymmetry.test.log](evidence/probe-direct-hide-asymmetry.test.log) |
| `probe-additional-checks.test.mjs` | 0 | **3/3 PASS**（`P4A`、`P4B`、`P4C`） | [probe-additional-checks.test.log](evidence/probe-additional-checks.test.log) |

---

## 3. 历史独立探针重跑（仅替换工作区绝对路径）

退出码汇总见 [historical-exits.txt](evidence/historical-exits.txt)：

| 探针脚本 | 退出码 | 结果 | 证据日志 |
|---|---:|---|---|
| `d04-watermark.test.mjs` | 0 | **1/1 PASS** | [historical-d04-watermark.test.mjs.log](evidence/historical-d04-watermark.test.mjs.log) |
| `pending-and-allocations.test.mjs` | 0 | **5/5 PASS** | [historical-pending-and-allocations.test.mjs.log](evidence/historical-pending-and-allocations.test.mjs.log) |
| `retention-and-d04.test.mjs` | 0 | **9/9 PASS** | [historical-retention-and-d04.test.mjs.log](evidence/historical-retention-and-d04.test.mjs.log) |
| `independent-boundaries.test.mjs` | 0 | **3/3 PASS** | [historical-independent-boundaries.test.mjs.log](evidence/historical-independent-boundaries.test.mjs.log) |
| `independent-r2-boundaries.test.mjs` | 0 | **16/16 PASS** | [historical-independent-r2-boundaries.test.mjs.log](evidence/historical-independent-r2-boundaries.test.mjs.log) |
| `capacity2-independent.test.mjs` | 0 | **2/2 PASS** | [historical-capacity2-independent.test.mjs.log](evidence/historical-capacity2-independent.test.mjs.log) |
| `business-ledger.test.mjs` | 0 | **2/2 PASS** | [historical-business-ledger.test.mjs.log](evidence/historical-business-ledger.test.mjs.log) |
| `real-r1-save.test.mjs` | 0 | **1/1 PASS** | [historical-real-r1-save.test.mjs.log](evidence/historical-real-r1-save.test.mjs.log) |
| `independent-original-on-r2.test.mjs` | 1 | **18/19**（仅已知 `R-A10` 按批准 D02 语义失败） | [historical-independent-original-on-r2.test.mjs.log](evidence/historical-independent-original-on-r2.test.mjs.log) |

---

## 4. 本轮 R4 新增独立组合探针

| 探针脚本 | 退出码 | 结果 | 核心发现 | 证据日志 |
|---|---:|---|---|---|
| `probe-r4-independent.test.mjs` | 1 | **5/11 PASS，6/11 FAIL** | `IND-QA03`、`IND-B2`、`IND-C1`、`IND-C2`、`IND-D1` 通过；`IND-A1`/`A2`/`A3`/`A4` 暴露 `BE10-R4-QA-01`，`IND-B1 direct`/`provider` 暴露 `BE10-R4-QA-02` | [probe-r4-independent.test.log](evidence/probe-r4-independent.test.log) |
