# BE-010-R2 · 验收矩阵（实际）

- 本轮候选：`dev/be-010`（提交 SHA 见 `EVIDENCE_MANIFEST.md`）
- BE-010 专项：**92/92**（原 36 + R2 新增 56），另 Node/Cocos ESM consumer PASS
- 结论：批准范围内无未解决缺陷；平台项按 §14 延期；**BE-010_R2_READY_FOR_REVIEW**

## 1. 本轮新增测试（56）

| 文件 | 项数 | 覆盖 |
|---|---|---|
| `tests/backend/be-010/r2-terminal.test.ts` | 10 | R2-01 仓库矩阵（5）+ 五类 E2E（5） |
| `tests/backend/be-010/r2-faults.test.ts` | 12 | 9 故障 + 2 冷启动 + 普通提交失败 |
| `tests/backend/be-010/r2-lifecycle.test.ts` | 8 | 歧义单元 + A/B/IO/AMBIGUITY/ALLOWANCE/INVALID/CYCLES |
| `tests/backend/be-010/r2-version.test.ts` | 5 | 旧 COMPLETED/SHOWING/REWARDED/缺失/同进程切换 |
| `tests/backend/be-010/r2-gold-speed-extension.test.ts` | 8 | GOLD×3、跨日、共享 BAIT、SPEED×2、EXTENSION |
| `tests/backend/be-010/r2-cascade.test.ts` | 5 | 容量 1/2/3 + 恢复等价 + 伪造拒绝 |
| `tests/backend/be-010/r2-watchdog.test.ts` | 8 | STALE/DEADLINE/NORMAL/LATE/RECEIPT/FROZEN/LAUNCH/DELETE |

## 2. 原 36 项 BE-010 专项

全部保留并通过（`verify-be010.log`：`tests 92 pass 92`，其中原 36 项名称未改动）。

## 3. 历史回归（实际执行）

| 套件/探针 | 结果 | 证据 |
|---|---|---|
| `npm run verify:be010` | 92/92 + ESM | `verify-be010.log` |
| `npm run verify:be009` | 246/246 + ESM | `verify-be009.log` |
| `npm run verify` + `verify:be001–be008` | 82+199+155+40+64+25+45+60+137 = **807/807** | `verify.log`、`verify-be00*.log` |
| 曲线一致性 | 6/6 | `curve-consistency.log` |
| R5 原六项探针（d04 1 + pending 5） | 6/6 | `probe-d04-watermark.log`、`probe-pending-and-allocations.log` |
| R5 精确保留矩阵 | 29/29 | `r5-retention-matrix.log` |
| R4 独立探针 | 9/9 | `probe-retention-and-d04.log` |
| R3 独立探针 | 3/3 | `probe-independent-boundaries.log` |
| R2 独立探针 | 16/16 | `probe-independent-r2-boundaries.log` |
| 容量 2 探针 | 2/2 | `probe-capacity2-independent.log` |
| 真实 R1 旧档 + 12 次合法购买 | 1/1 | `probe-real-r1-save.log` |
| 自动出售与合法奖励级联 | 2/2 | `probe-business-ledger.log` |
| 原 19 项历史探针 | 18/19（R-A10 为 D02 前旧断言，正式语义由 D02 9/9 替代） | `probe-independent-original-on-r2.log` |
| D02 正式语义 | 9/9 | `d02.log` |
| SAVE-T06 / APP-T03 | 2/2 | `save-t06.log` |
| Node/Cocos ESM 消费 | PASS | `verify-be010.log`、`verify-be009.log` |
| `typecheck` / `typecheck:cocos` | PASS（0 error） | `typecheck.log`、`typecheck-cocos.log` |

探针适配登记：仅替换工作区根路径；`r1Trim` 用独立 `r1-trim.mjs` 逐字复刻批准过的 R1 写者比较器（`gold.ts:58 @ 7e97480`）；真实 R1 应用使用历史树 `9497629`。业务断言未改。

## 4. 平台延期项

真实微信广告 SDK/接收时间、真机文件系统、Android/iOS、24h 性能、平台数据彻底清除、发行专项：NOT_RUN-平台（§14 允许）。
