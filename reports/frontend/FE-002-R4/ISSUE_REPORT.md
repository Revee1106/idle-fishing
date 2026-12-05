# FE-002-R4 问题与红绿证据报告

## 1. 整改前 RED 独立复现证据（基于起点 `0b473ac`）

| 问题编号 | 对应授权项 | RED 复现脚本与现象 | RED 证据文件 |
| --- | --- | --- | --- |
| `NEW-03` / `FE002-R3-F01` | `R4-01` | 复用 `FE-002-R3-REVIEW` `retry-boundaries-review.mjs` 对 `0b473ac` 执行 20 轮 `SAVE_UNCERTAIN -> recoverStandard`：`cycle 0..19` 保留记录 `1, 2, ..., 20` 线性增长，脚本失败（`EXIT_RETRY=1`）。 | `evidence/red-01-retry-boundaries.log`<br>`evidence/red-01-retry-boundaries.json` |
| `NEW-06` / `FE002-R3-F02` | `R4-02` | 复用 `FE-002-R3-REVIEW` `failure-boundaries-review.mjs` 对 `0b473ac` 预置真实正式 `web-mobile` 包并删除 `buildConfig_web-mobile.json`：构建 `exit 2`，但 `previousOutputExists=true`、`unchangedBundle=true`、独立 `audit-build-isolation.mjs` 返回 `exit 0`。 | `evidence/red-02-failure-boundaries.log`<br>`evidence/red-02-config-missing-result.json`<br>`evidence/red-02-stale-config-missing-audit.log`<br>`evidence/red-02-fault-config-missing.log` |

## 2. 整改后 GREEN 验证证据（基于代码提交 `4d07b23`）

| 问题编号 | GREEN 验证结果 | 状态 | GREEN 证据文件 |
| --- | --- | --- | --- |
| `NEW-03` / `FE002-R3-F01` | 1. 原审核脚本 `retry-boundaries-review.mjs` **6/6 PASS（`EXIT_RETRY=0`）**：`cycle 0..19` 全程 `retained=1, pending=1`、`afterResolveRetained=1, afterResolvePending=null`。<br>2. R4 专项 `fe002-r4-tests.mjs` 扩展覆盖 **100 轮**等价命令重复不确定（`maxRetained=1` + WeakRef GC 回收）、**25 轮**同 `seq` 不同规范信封不确定（不合并、旧句柄 `STALE_COMMAND` 0 dispatch、`retained=1`、权威重试扣款/库存精确）、历史幂等重放保留未决、跨世代全面撤销。 | **CLOSED (CANDIDATE)** | `evidence/green-01-retry-boundaries.log`<br>`evidence/green-01-retry-boundaries.json`<br>`evidence/node-fe002-r4.log` |
| `NEW-06` / `FE002-R3-F02` | 1. 原审核脚本 `failure-boundaries-review.mjs` **12/12 故障场景 PASS**：`config-missing` 返回 `exit 2`，`previousOutputExists=false`、`stageExists=false`、`siblingIntact=true`、独立 `auditOfResidualOutput=1`；原 11 项故障继续全绿；`invalid-target` 在破坏前 `exit 2` 且保留有效产物与兄弟目标。<br>2. 恢复配置后实际构建 `web-mobile` 通过正式隔离审计（25 文件、`MainGame.scene`）。 | **CLOSED (CANDIDATE)** | `evidence/green-02-failure-boundaries.log`<br>`evidence/green-02-failure-boundaries.json`<br>`evidence/green-02-config-missing-result.json`<br>`evidence/green-02-stale-config-missing-audit.log`<br>`evidence/green-02-fault-config-missing.log`<br>`evidence/build-web-formal.log` |

## 3. 遗留与门禁说明

- 本轮无新增 P0/P1/P2 问题。
- 原已批准延期项（`NEW-05`、`ORIG-03～07`）及外部后续门禁（微信开发者工具运行态、Android/iOS 真机、BE-009/BE-010 接入、`ISS-005`、`IF-012`）保持原状态不变。
