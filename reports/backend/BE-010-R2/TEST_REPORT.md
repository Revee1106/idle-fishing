# BE-010-R2 · 测试报告

- 环境：Windows 10，Node.js v24.22.1（运行时报告 v24.20.0 内部版本不影响结果）
- 所有命令在 `E:\idle-fishing-backend` 从工作区构建产物执行；`verify:be010` 包含重新构建 contracts/config/core/application 与 Cocos 产物。

## 1. 本轮命令

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run verify:be010` | 92/92 + Node/Cocos ESM PASS | `evidence/verify-be010.log` |
| `npm run verify:be009` | 246/246 + Node/Cocos ESM PASS | `evidence/verify-be009.log` |
| `npm run verify` | 82/82 | `evidence/verify.log` |
| `npm run verify:be001` | 199/199 | `evidence/verify-be001.log` |
| `npm run verify:be002` | 155/155 | `evidence/verify-be002.log` |
| `npm run verify:be003` | 40/40 | `evidence/verify-be003.log` |
| `npm run verify:be004` | 64/64 | `evidence/verify-be004.log` |
| `npm run verify:be005` | 25/25 | `evidence/verify-be005.log` |
| `npm run verify:be006` | 45/45 | `evidence/verify-be006.log` |
| `npm run verify:be007` | 60/60 | `evidence/verify-be007.log` |
| `npm run verify:be008` | 137/137 | `evidence/verify-be008.log` |
| `npm run typecheck` | PASS | `evidence/typecheck.log` |
| `npm run typecheck:cocos` | PASS | `evidence/typecheck-cocos.log` |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | `evidence/curve-consistency.log` |
| `node --test tests/backend/be-009/r5-retention-matrix.test.ts` | 29/29 | `evidence/r5-retention-matrix.log` |
| `node --test tests/backend/be-009/special-rod-archive.test.ts` | 9/9 | `evidence/d02.log` |
| `node --test tests/backend/be-009/offline-consistency.test.ts` | 2/2 | `evidence/save-t06.log` |

历史探针（路径适配后）：

| 探针 | 结果 | 日志 |
|---|---|---|
| d04-watermark | 1/1 | `evidence/probe-d04-watermark.log` |
| pending-and-allocations | 5/5 | `evidence/probe-pending-and-allocations.log` |
| retention-and-d04（R4） | 9/9 | `evidence/probe-retention-and-d04.log` |
| independent-boundaries（R3） | 3/3 | `evidence/probe-independent-boundaries.log` |
| independent-r2-boundaries（R2） | 16/16 | `evidence/probe-independent-r2-boundaries.log` |
| capacity2-independent | 2/2 | `evidence/probe-capacity2-independent.log` |
| business-ledger | 2/2 | `evidence/probe-business-ledger.log` |
| real-r1-save | 1/1 | `evidence/probe-real-r1-save.log` |
| independent-original-on-r2（19 项） | 18/19（R-A10 D02 旧断言） | `evidence/probe-independent-original-on-r2.log` |

## 2. 红测（固定旧 SHA，独立 worktree）

| 证据 | 对象 | 结论 |
|---|---|---|
| `evidence/red-original.log` | `3f3a2b1` | RED-01…08：无相邻不变量、5s 看门狗、队列内启动、额度上界、静默取新锚点、证据丢失 |
| `evidence/red-r1-rewarded.log` | `1773b9a` | `REWARDED→REWARDED` 普通命令 `SAVE_IO ads.quota` + 冻结 |
| `evidence/red-r1-time-ambiguity.log` | `1773b9a` | 重叠世代静默映射/直接发奖 2 项失败，其余 6 项在 R1 也通过（如实记录） |
| `evidence/red-r1-watchdog.log` | `1773b9a` | 旧看门狗任务清除新定时器 1 项失败，其余 7 项通过 |
| `evidence/red-r1-fault-downstream.log` | `1773b9a` | 9 项故障恢复后普通命令被 `ads.quota` 拒绝（R2-01 下游表现） |

`red-worktrees.txt` 记录 worktree HEAD 与探针 R1 参考树。

## 3. 未执行

真实微信 SDK、真机时间/文件系统、Android/iOS、24h 性能、平台数据清除、发行专项：NOT_RUN（平台，§14 允许）。
