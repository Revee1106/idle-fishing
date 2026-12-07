# BE-010-R3 · 测试报告

- 环境：Windows 10，Node.js v24.22.1。
- 全部命令在 `E:\idle-fishing-backend` 执行；`verify:be010` 与清理构建均重新生成 workspace 与 Cocos 产物。

## 1. R3 专项

| 命令/文件 | 结果 | 日志 |
|---|---|---|
| `node --test tests/backend/be-010/r3-lifecycle-windows.test.ts` | **13/13** | `evidence/r3-lifecycle-windows.log` |
| 同文件在 `cea64a2` 独立 worktree | **8 pass / 5 fail**（预期红） | `evidence/red-r2-lifecycle-windows.log` |

R3 红测失败清单（固定 R2 SHA）：

1. R3-01 lifecycle before expiry：completedAt `T+999`（期望 `T+59999`）
2. R3-01 lifecycle exactly expiresAt：completedAt `T+1000`（期望 `T+60000`）
3. R3-01 lifecycle expiresAt+1：错误 REWARDED（期望 FAILED `AD_EXPIRED`）
4. R3-02 lifecycle：completedAt `T+500`（期望 `T+1500`）
5. R3-01 REPEAT：completedAt `T+1000`（期望 `T+3000`）

同文件在 R2 上另有 8 项通过（direct 入口与 SHOW 窗口）；NEW-03 属旧测试未覆盖，本轮补齐，未虚构成红测。

## 2. 回退门禁

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run verify:be010` | 105/105 + Node/Cocos ESM PASS | `verify-be010.log` |
| 删除全部 `packages/*/dist` 后 `npm run verify:be010` | 105/105 + ESM PASS | `verify-be010-clean.log` |
| `npm run verify:be009` | 246/246 + ESM PASS | `verify-be009.log` |
| `npm run verify` | 82/82 | `verify.log` |
| `verify:be001–be008` | 199/155/40/64/25/45/60/137（合计 725，连同 verify 共 **807**） | `verify-be00*.log` |
| 曲线一致性 | 6/6 | `curve-consistency.log` |
| R5 保留矩阵 | 29/29 | `r5-retention-matrix.log` |
| D02 正式语义 | 9/9 | `d02.log` |
| SAVE-T06 / APP-T03 | 2/2 | `save-t06.log` |
| `typecheck` / `typecheck:cocos` | PASS（0 error） | `typecheck*.log` |

历史独立探针（路径适配，业务断言未改）：

| 探针 | 结果 | 日志 |
|---|---|---|
| d04-watermark / pending-and-allocations（R5 六项） | 1/1、5/5 | `probe-d04-watermark.log`、`probe-pending-and-allocations.log` |
| retention-and-d04（R4） | 9/9 | `probe-retention-and-d04.log` |
| independent-boundaries（R3） | 3/3 | `probe-independent-boundaries.log` |
| independent-r2-boundaries（R2） | 16/16 | `probe-independent-r2-boundaries.log` |
| capacity2 / business-ledger / real-r1-save | 2/2、2/2、1/1 | 对应 `probe-*.log` |
| independent-original-on-r2（19 项） | 18/19（R-A10 D02 旧断言） | `probe-independent-original-on-r2.log` |

适配说明：仅替换工作区根路径；`r1Trim` 由 `r1-trim` 逐字复刻批准过的 R1 比较器（`gold.ts:58 @ 7e97480`）；真实 R1 应用使用历史树 `9497629`。

## 3. 未执行

真实微信 SDK/接收时间、真机文件系统、Android/iOS、24h 性能、平台数据清除、发行专项：NOT_RUN（平台，§8 维持）。
