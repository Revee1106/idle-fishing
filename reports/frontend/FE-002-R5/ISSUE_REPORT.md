# FE-002-R5 问题与红绿证据报告

## 1. 整改前 RED 独立复现证据（起点 `93f2ed5`）

| 探针 / 问题 | RED 现象 | RED 证据文件 |
| --- | --- | --- |
| `FE002-R4-F01` · 独立探针 32<br>（`retry-equivalent-handle-review.mjs`） | `RED_32_EXIT=1`：场景 A（H2 先提交）、B（H1 后 H2 重放）、C（`retryPendingCommand` 后 H2 重放）均在合法 `H2` 上返回 `INVALID_ARGUMENT / RETRY_ENVELOPE_MODIFIED`（`dispatchDelta=0`）。场景 D/E 通过。 | `evidence/red-32-retry-equivalent-handle.log`<br>`evidence/red-32-retry-equivalent-handle.json` |
| `FE002-R4-F01` · 独立探针 33<br>（`retry-rounds-review.mjs`） | `RED_33_EXIT=1`：20 轮与 100 轮中 `same-logical-20-rounds-last-handle-H20` 与 `same-logical-100-rounds-last-handle-H100` 失败；全部句柄重放 `OK=1`，`19/20`、`99/100` 个合法句柄被拒为 `RETRY_ENVELOPE_MODIFIED`。 | `evidence/red-33-retry-rounds.log`<br>`evidence/red-33-retry-rounds.json` |

## 2. 整改后 GREEN 验证证据（代码提交 `86647d2`）

| 探针 / 测试 | GREEN 验证结果 | 状态 | GREEN 证据文件 |
| --- | --- | --- | --- |
| 独立探针 32<br>（`retry-equivalent-handle-review.mjs`） | **`GREEN_32_EXIT=0`（5/5 PASS）**：场景 A（H2 先提交一次扣费 `290/1/1/2`，H1 幂等重放无二次扣费）、B（H1 先提交，H2 幂等重放无二次扣费）、C（`retryPendingCommand` 后 H1/H2/E1/E2 全通过）、D（E2 后 H1 通过）、E（代切换全部失效 `0` dispatch）。 | **CLOSED (CANDIDATE)** | `evidence/green-32-retry-equivalent-handle.log`<br>`evidence/green-32-retry-equivalent-handle.json` |
| 独立探针 33<br>（`retry-rounds-review.mjs`） | **`GREEN_33_EXIT=0`（7/7 PASS）**：20 轮 `replayHandles: { OK: 20 }`, `replayEnvelopes: { OK: 20 }`, `rejectedHandleRounds: []`, `retainedMax: 1`；100 轮 `replayHandles: { OK: 100 }`, `replayEnvelopes: { OK: 100 }`, `rejectedHandleRounds: []`, `retainedMax: 1`；同序号 25 个不同信封 `retainedMax: 1`、不合并、旧句柄 `STALE_COMMAND`。 | **CLOSED (CANDIDATE)** | `evidence/green-33-retry-rounds.log`<br>`evidence/green-33-retry-rounds.json` |
| R5 专项自动化套件<br>（`fe002-r5-tests.mjs`） | **3/3 PASS**：覆盖 H2/H1 双向提交顺序、20/20 与 100/100 全部句柄与信封重放 + 释放后 WeakRef GC 回收、外部克隆/伪造句柄 0 dispatch 拒绝、跨实例/跨代/销毁后全部等价句柄失效、同 seq 异信封撤销、历史回执不清除 pending、1200/3000 有界性。 | **PASS** | `evidence/node-fe002-r5.log` |

## 3. 遗留与门禁说明

- 本轮无新增 P0/P1/P2 问题。
- `NEW-06` 已于 FE-002-R4 正式关闭，保持不变。
- 已批准延期项（`NEW-05`、`ORIG-03～07`）与后续门禁（微信 DevTools 运行态、Android/iOS 真机、BE-009/010、ISS-005、IF-012）保持不变。
- 环境说明：如审核环境继承 `ELECTRON_RUN_AS_NODE=1` 会干扰 Cocos CLI `--project` 参数（exit 9），非候选缺陷；本轮验证已显式清理该变量执行真实 `typecheck` 与 Cocos 构建。
