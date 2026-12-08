# FE-002-R5 独立测试验证

## 0. 环境
- Windows 10 专业版 19045，Node v24.20.0，npm 11.4.2，TypeScript 5.9.3。
- Cocos Creator 3.8.8（`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`），Chrome 158.0.8127.37。
- 宿主环境原本带有 `ELECTRON_RUN_AS_NODE=1`，链路开始时已清除。`NODE_OPTIONS` 为空。另有 `NODE_USE_ENV_PROXY=1`。
- 证据：[00a-env.txt](<evidence/00a-env.txt>)、[00a-env.log](<evidence/00a-env.log>)。`00a-env` 步骤 exit 1 的原因是审核脚本里获取 tsc 版本的语句写错，已经补录为 `tsc=Version 5.9.3`。
- 执行脚本：[run-chain.ps1](<evidence/run-chain.ps1>)。各步骤退出码：[chain-summary.txt](<evidence/chain-summary.txt>)。补跑记录：[chain-summary-rerun.txt](<evidence/chain-summary-rerun.txt>)。
- 运行位置：worktree `E:\idle-fishing-review-fe002-r5`，HEAD `66b70242`，运行后 git 干净。
- 红色对照：worktree `E:\idle-fishing-review-fe002-r4`，HEAD `93f2ed5e`。

## 1. 构建链
`npm ci` → contracts → config → cocos → application → cocos:application → `smoke:be008:dist` → sync → typecheck，全部 exit 0。
- sync 结果：146 个文件，其中 73 个 mjs，`combinedManifestSha256=18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`。证据：[07-sync.log](<evidence/07-sync.log>)、[fe002-runtime-provenance.json](<evidence/fe002-runtime-provenance.json>)。
- typecheck exit 0，使用真实 Cocos 3.8.8 声明。证据：[08-typecheck.log](<evidence/08-typecheck.log>)。

## 2. 探针 32 / 33（只做了路径和环境变量适配）
原始脚本：[probes-original/](<evidence/probes-original/>)。

| 运行 | 结果 | 证据 |
| --- | --- | --- |
| 32 @R4 | exit 1。A/B/C 失败（H2 返回 `RETRY_ENVELOPE_MODIFIED`），D/E 通过 | [30-red-r4-probe32.log](<evidence/30-red-r4-probe32.log>)、[red-r4-retry-equivalent-handle-review.json](<evidence/red-r4-retry-equivalent-handle-review.json>) |
| 33 @R4 | exit 1。20 轮：`{OK:1, RETRY_ENVELOPE_MODIFIED:19}`；100 轮：`{OK:1, …:99}`；lastHandle 两行失败 | [31-red-r4-probe33.log](<evidence/31-red-r4-probe33.log>)、[retry-rounds-review-red-r4.json](<evidence/retry-rounds-review-red-r4.json>) |
| 32 @R5 | **5/5 通过** | [32-retry-equivalent-handle.log](<evidence/32-retry-equivalent-handle.log>)、[retry-equivalent-handle-review.json](<evidence/retry-equivalent-handle-review.json>) |
| 33 @R5 | **7/7 通过** | [33-retry-rounds.log](<evidence/33-retry-rounds.log>)、[retry-rounds-review.json](<evidence/retry-rounds-review.json>) |

### 2.1 场景 A/B（真实 BE-008，初始 300 金币）
| 场景 | 准备阶段 | 首次提交 | 后续重放 | 最终状态 |
| --- | --- | --- | --- | --- |
| A：H2 先提交 | H1≠H2，E1≠E2，canonical 相同，pending=H1，seq=1，retained=1，dispatch 2 次 | H2 OK，dispatchDelta=1，pending=null | H1 OK，E2/E1 OK（dispatchDelta=2，属于幂等重放）；之后 retryPending 返回 `NO_PENDING_RETRY_COMMAND` | 290/1/rev1/nextSeq2，retained=1 |
| B：H1 先提交 | 同上 | H1 OK，dispatchDelta=1，pending=null | H2 OK，E2/E1 OK | 290/1/rev1/nextSeq2，retained=1 |

两个场景都只有一次扣费：金币只减少 10，revision 只增加 1。

### 2.2 20 / 100 轮（R5）
| 行 | 首次提交 | replayHandles | replayEnvelopes | rejectedHandleRounds | 最终状态 | retainedMax |
| --- | --- | --- | --- | --- | --- | --- |
| 20 轮 retryPending | OK | OK:20 | OK:20 | [] | 290/1/1/2 | 1 |
| 20 轮 lastHandle H20 | OK | OK:20 | OK:20 | [] | 290/1/1/2 | 1 |
| 20 轮 lastEnvelope E20 | OK | OK:20 | OK:20 | [] | 290/1/1/2 | 1 |
| 100 轮 retryPending | OK | OK:100 | OK:100 | [] | 290/1/1/2 | 1 |
| 100 轮 lastHandle H100 | OK | OK:100 | OK:100 | [] | 290/1/1/2 | 1 |
| 100 轮 lastEnvelope E100 | OK | OK:100 | OK:100 | [] | 290/1/1/2 | 1 |
| 同 seq、25 个不同信封 | 不合并，旧句柄返回 STALE | — | — | — | — | 1 |

每一轮中 pending 最多 1 条，canonical envelope 保持不变。这两项都由探针 33 内部断言检查。

## 3. 生命周期与边界
审核方补充探针：[r5-extra-review.mjs](<evidence/r5-extra-review.mjs>)，用 `node --expose-gc` 运行，9/9 通过。结果：[38b-r5-extra-probe.log](<evidence/38b-r5-extra-probe.log>)、[r5-extra-review.json](<evidence/r5-extra-review.json>)。

| 行 | 结果 |
| --- | --- |
| L1：H2/E2 的克隆、展开对象、裸 envelope、null、字符串 | 全部返回 `UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`，dispatch 0，pending 仍为 '1'。之后用 H3 提交得到 290 |
| L2：同一 app 的第二个控制器，或另一个 app 的控制器 | 返回 UNTRUSTED，dispatch 0。原控制器用 H2 提交 OK |
| L3：delete + newGame 切换 generation | 所有 H/E 返回 STALE_COMMAND，dispatch 0，金币 300 |
| L4：destroy | 8 个 H/E 返回 `NOT_RUNNING/SHELL_DESTROYED`。retryPending 返回 `NO_PENDING_RETRY_COMMAND`。dispatch 0。首次运行时探针的断言假设有误，已修正，见 [run1 日志](<evidence/38-r5-extra-probe-run1-strict-assert.log>) |
| L5：同 seq 换成 qty2 的新信封后，旧 qty1 的别名 | 返回 `RETRY_CONTEXT_REVOKED`。retained=1。retryPending 后为 280/2/rev1/nextSeq2 |
| L6：seq1 已提交、seq2 pending | 重放 seq1 的句柄和信封 OK，pending 仍为 '2'。retryPending 后为 280/2/rev2/nextSeq3。8 个别名重放 OK，最后 pending=null |
| L7：BUSY / NOT_RUNNING | 并发调用别名返回 `BUSY/COMMAND_IN_FLIGHT`。FROZEN 状态下返回 `NOT_RUNNING/COMMAND_GATE_BLOCKED`，dispatch 0，pending 不变。recover 后提交得到 290 |

其他边界探针：
- [34-retry-boundaries.log](<evidence/34-retry-boundaries.log>)：BUSY、stale、untrusted 不清除 pending；generation 切换和 destroy 使句柄失效。全部 completed。
- [35-retry-replace-gate.log](<evidence/35-retry-replace-gate.log>)：未 recover 时提交不同命令被门禁阻止，dispatch 0，H1 仍然有效。
- [37-replay-probe.log](<evidence/37-replay-probe.log>)：9 项真实 BE-008 重放探针全部通过。

## 4. 内存 / GC
| 场景 | 结果 | 证据 |
| --- | --- | --- |
| 20 轮别名键（H2..H20、E2..E20） | 回收 18/19 个句柄、18/19 个信封。retainedMax=1。heapDelta 约 25 KB | [r5-extra-review.json](<evidence/r5-extra-review.json>) |
| 100 轮别名键 | 回收 98/99、98/99。retainedMax=1。heapDelta 约 378 KB | 同上 |
| 1200 次普通命令 | WeakRef 回收 48/48，max=1 | [36-retry-extra-gc.log](<evidence/36-retry-extra-gc.log>)、[retry-extra.json](<evidence/retry-extra.json>) |
| 3000 次普通命令 | WeakRef 回收 118/118，max=1 | 同上 |
| R5-03 和 NEW-03-01 套件内的 200/1200/3000 次命令 | 通过 | [17-fe002-r5-node.log](<evidence/17-fe002-r5-node.log>)、[14b](<evidence/14b-fe002-r2-node-after-build.log>) |

说明：
- 别名回收中未回收的 1 个，是 `lastCommand.retryHandle` 和 `lastCommand.envelope` 仍在强引用的最后一个别名，属于预期。
- 1200/3000 次普通命令中，前 30 次购买成功，之后因金币不足返回业务错误。这仍然能验证"每条命令都会登记再释放"的有界性。
- `--expose-gc` 可用，因此所有 GC 项都已运行，没有 NOT_RUN 项。GC 有不确定性，以上结论只依据本次观测结果。

## 5. Node 套件（117）
| 套件 | 结果 | 证据 |
| --- | --- | --- |
| FE-000 | 36/36 | [10-fe000-node.log](<evidence/10-fe000-node.log>) |
| FE-001 | 32/32 | [11-fe001-node.log](<evidence/11-fe001-node.log>) |
| FE-002 | 19/19 | [12-fe002-node.log](<evidence/12-fe002-node.log>) |
| R1 | 11/11 | [13-fe002-r1-node.log](<evidence/13-fe002-r1-node.log>) |
| R2 | 6/6（构建后补跑） | [14b-fe002-r2-node-after-build.log](<evidence/14b-fe002-r2-node-after-build.log>) |
| R3 | 5/5（构建后补跑） | [15b-fe002-r3-node-after-build.log](<evidence/15b-fe002-r3-node-after-build.log>) |
| R4 | 5/5（构建后补跑） | [16b-fe002-r4-node-after-build.log](<evidence/16b-fe002-r4-node-after-build.log>) |
| R5 | 3/3 | [17-fe002-r5-node.log](<evidence/17-fe002-r5-node.log>) |

合计 117/117。链路中 R2/R3/R4 第一次运行在构建之前，因为缺少 `build/web-mobile` 前置产物而失败（见 [14](<evidence/14-fe002-r2-node.log>)、[15](<evidence/15-fe002-r3-node.log>)、[16](<evidence/16-fe002-r4-node.log>)）。这是审核方的执行顺序问题，不是缺陷。

`git diff 93f2ed5e 66b70242 -- tests` 只包含 `tests/frontend/fe-002-r5/**`，因此 114 个历史测试没有改动。

## 6. 构建、隔离、浏览器
| 项 | 结果 | 证据 |
| --- | --- | --- |
| `web-mobile-fe002-dev` | exit 0。Fe002Dev.scene，25 个文件，2571776 B，digest `fd919954…adcffb` | [40-build-dev.log](<evidence/40-build-dev.log>) |
| `web-mobile` 正式包 | exit 0。MainGame.scene，25 个文件，2541106 B，digest `8752cb1b…ce9b07`。构建审计 PASS。`script.loose=false` 来自 [project.json:14](<E:/idle-fishing-review-fe002-r5/apps/game-client/settings/v2/packages/project.json#L14>)，R5 未改。`PRODUCTION_UNBOUND` 由 Chrome 和真实鼠标测试在正式包上实测确认 | [41-build-web.log](<evidence/41-build-web.log>) |
| 正式包隔离审计 | OVERALL PASS | [42-isolation-positive.log](<evidence/42-isolation-positive.log>)、[isolation-positive.json](<evidence/isolation-positive.json>) |
| Chrome FE-002 E2E | 14/14，14 张截图，consoleErrors=[]，uncaughtExceptions=[]。正式入口 `PRODUCTION_UNBOUND`，开发入口 `EXPLICIT_DEV_REAL_ENGINE` | [43-chrome-fe002.log](<evidence/43-chrome-fe002.log>)、[chrome14/](<evidence/chrome14/>) |
| 真实鼠标玩家操作 | 5/5：正式包安全阻断、起钓/停钓、商店购买 300→290 且 bait.consumable=1、扩槽、对话框导航 | [45-ui-player-ops.log](<evidence/45-ui-player-ops.log>)、[ui-player-ops-review/](<evidence/ui-player-ops-review/>) |
| P1-03 UI 回归 | 5/5 | [44-ui-p1-03.log](<evidence/44-ui-p1-03.log>)、[ui-p1-03-review/](<evidence/ui-p1-03-review/>) |

Chrome 运行器会写入 `reports/frontend/FE-002/evidence`。审核方已把产物复制到 [chrome14/](<evidence/chrome14/>)，然后对该目录执行 `git restore`，所以 worktree 保持干净。
