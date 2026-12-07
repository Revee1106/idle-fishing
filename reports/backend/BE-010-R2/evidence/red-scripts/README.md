# 红测脚本归档说明

本目录保存 BE-010-R2 在固定 SHA 的独立 worktree 中实际执行过的红测脚本，仅作证据归档，不参与主仓库构建。

## 执行方式（当时）

- `original/*.ts`：在 `git worktree add --detach <path> 3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d` 的 worktree 内放到 `red/` 下执行：
  `node red/red-adjacent.ts`、`node red/red-watchdog-launch.ts`、`node red/red-time.ts`、`node red/red-evidence.ts`。
- `r1/*.ts`：在 `1773b9ad3f70d0d307b724ad2e4adda63eb5af72` 的 worktree 内执行；
  同时把本轮 `r2-lifecycle.test.ts`、`r2-watchdog.test.ts`、`r2-faults.test.ts` 与 `r2-fixtures.ts` 复制到该 worktree 的 `tests/backend/be-010-red/` 运行，得到对应的失败清单。
- worktree 内通过 `node_modules/@idle-fishing/*` 目录联接指向该 worktree 自身 `packages/*`，并使用主仓库的 TypeScript 编译器构建各包 `dist`（`packages/game-core` 等源码以裸包名导入，需要 dist）。
- 输出日志：`../red-original.log`、`../red-r1-rewarded.log`、`../red-r1-time-ambiguity.log`、`../red-r1-watchdog.log`、`../red-r1-fault-downstream.log`；worktree HEAD 见 `../red-worktrees.txt`。

## 探针路径适配

历史探针（BE-009-FINAL `evidence/probes/*.test.mjs`）仅把绝对工作区根替换为当前仓库；`r1Trim` 由本目录 `r1-trim.mjs` 逐字复刻批准过的 R1 写者比较器（`gold.ts:58 @ 7e9748052a167fb4dd39a72638a7bae38c7a10b5`）；真实 R1 应用探针使用历史树 `9497629f815998e553db7dd732c15d9e49029db0`。业务断言未改。
