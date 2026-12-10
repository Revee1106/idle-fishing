# F07-R4 可执行设计级参考模型 · README

本目录是 BE-010-R5-A2-F07-R4 的**设计级抽象参考模型**，不是生产实现，不被任何生产模块引用，不进入正式构建。

## 1. 运行环境与命令

- 环境：Node.js ≥ 22，原生 TypeScript type stripping；**零第三方依赖**。
- **执行环境身份（PC-01）**：模型运行一律以实际执行 shell 的 `node --version` 为准。本轮 PC-01～PC-04 整改的复跑实测为 **v24.20.0**（win32 x64，Git Bash；见 `evidence/rework-pc01-04/environment.json` 与各原始日志第 2 行）。此前报告正文记载的 `v24.22.1` 是执行宿主（QoderCN 代理会话）的运行时横幅，与实际执行 shell 不同；原始日志（`evidence/environment.json`、`model-verification.log`）始终记录 v24.20.0。整改后的报告只采用 shell 实测值。
- 目录：`reports/backend/BE-010-R5/F07-R4/model/`。

| 命令 | 作用 | 实测退出码 |
|---|---|---|
| `node src/run-all.ts` | 定向场景 + 负控制 + 不变量探针 + 边界矩阵 + 去重证明 + 枚举全量 | 0 |
| `node --test test/model.test.ts` | node:test 断言套件（8 tests） | 0 |
| `node src/gen-evidence.ts` | 生成 `../evidence/rework-pc01-04/*.json` 结构化证据 | 0 |

- 本轮原始日志：`../evidence/rework-pc01-04/model-verification.log`、`model-tests.log`、`evidence-generation.log`。
- 结构化产物：`../evidence/rework-pc01-04/` 下 `enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`boundary-matrix.json`、`dedup-proof.json`、`environment.json`、`source-identity.txt`、`SHA256SUMS.txt`。
- 历史原始证据 `../evidence/`（70aff75 候选轮）为历史材料，未被覆盖/改写。

## 2. 文件

| 文件 | 职责 |
|---|---|
| `src/types.ts` | 坐标/状态/事件域；`Config`（tol=2000、timeout=60000、allowance、maxOffline，取自 fixture，参数化） |
| `src/engine-common.ts` | 中立容器操作（offline 会话、ledger、投影、冻结） |
| `src/r4-model.ts` | **R4 候选参考模型**（F07-R4 规则）；含负控制专用 `R4Options`（默认全关） |
| `src/r3-interpreter.ts` | **R3 基线行为解释器**：逐条复现 F07-R3 候选算法及其缺陷 |
| `src/invariants.ts` | **独立不变量判定器**（oracle 直接来自冻结规则/设计文本，不调用转换函数；PC-04 增加登记时刻映射独立重算、注册映射不可改写、completedAt 与 pendingReceipt 联动、迁移前态责任门控、per-transition 单次发奖、锚点同代校验） |
| `src/scenarios.ts` | 定向反例与合法对照（CE-01..11、LC-01/04/07/10B、IL-01/02 真实交错、COLD-01、MRG-01、GEN-01、DEL-01、REW-01） |
| `src/negative-controls.ts` | 9 个 mutation（含 MUT-07 迁移绕过、MUT-08 双写错改写、MUT-09 REW-01 旧行为）+ 18 个 INV 违例探针（含 legacy 对照）+ 14 个正向触发 |
| `src/enumerator.ts` | 有界探索（BFS/DFS 确定性顺序、stateKey v1/v2、剪枝/统计、真实翻转跟踪、交错深样本） |
| `src/boundary.ts` | §5.4 时间/行为边界矩阵（在线门禁、恢复门禁、窗口 ±1、tol ±1、看门狗、e0、away 轴漂移、安全整数） |
| `src/dedup-proof.ts` | PC-03 去重等价性证明（12 组由合法种子/轨迹派生的可区分状态对照） |
| `src/run-all.ts` / `src/gen-evidence.ts` | 全量执行与证据生成 |

## 3. 状态域与事件域（摘要）

- 坐标：`MonoMs/WallMs/LogicalMs/BusinessMs` 语义分离（运行时安全整数守卫）；`e0=L0-w0` 显式。
- 状态：生命周期八维（可见性/通知版本/restore 子步骤/确认状态/offline 阶段/持久化/责任 claim/时间模式）、广告请求（出生证据/登记映射/看门狗/终态）、内存来源账本（有界）。
- 事件：外部（TICK/CMD/BEGIN_AD/HIDE/SHOW/RECEIPT/LAUNCH/MIGRATE/RECOVER/CRASH/NEWGEN/DELETE）+ 微步骤（DEQUEUE_HIDE/DEQUEUE_SHOW/RESTORE_STEP/WATCHDOG）；restore 拆 8 个子步骤，通知可插入。
- FIFO：队列非空时命令拒绝 `BUSY`（等价事件序）；活动广告期间玩家写命令 `AD_IN_PROGRESS`（D-05）。

## 4. 确定性

- 纯函数 `step(state, event, cfg, port, opts?)`；无系统时钟、无随机、无 IO。
- 枚举：固定种子/事件域/时间增量集合；`stateKey v2` 全字段去重（保留最短外部深度路径），另保留 v1 旧键用于前后对照；同一输入的输出逐字节可复现。
- 探索顺序：`BFS` 用于广度/可达性证据；`DFS`（同一状态键、同一预算与剪枝）用于微步骤深度子模型。联合交错由 IL-01/IL-02 定向轨迹另行验证（TASK-F07-R4 §5.4 允许的可证明分解）。

## 5. 抽象限制（不得冒充生产）

1. 经济/离线结算以 `advanceTo(OFFLINE_REPORT)` 摘要；奖励以计数（`gold/quota/completed/rewarded`）表达——**没有**执行真实 `applyAdReward`/离线公式；跨业务日/GOLD 资格边界未建模（`quotaDay` 固定 0）→ `MODEL_PARTIAL`，映射到 R5-B 运行时验收。
2. `COMPLETED→REWARDED` 两次物理提交以顺序计数表达；真实三槽提交/故障注入不在模型内。
3. 异步 `await` 内竞态以"通知到达序 + restore 子步骤"等价建模；真实 Node 事件循环时序、SDK 行为仍须 R5-B 实测。
4. `advanceLedger/basisLedger` 有界（32/16）截断；超界仅使更早来源不可解释（保守冻结方向）。stateKey v2 纳入全量账本与全量通知历史。
5. 未覆盖：真实微信 SDK、文件系统锁、真机、24h 性能、平台数据清除——全部 `NOT_RUN`。

## 6. 负控制口径

`R4Options` 的每个开关注入一个已知错误（`showDoneOnShowTask`/`wallFallbackStart`/`crossAxisCheck`/`evidenceLostBlocking`/`birthCursorOnly`/`recoveryTolGate`/`migrateIgnoreGates`/`receiptDoubleWrite`/`finalClearsSession`），只由 `negative-controls.ts` 使用；**不进入**合法轨迹/枚举统计（枚举始终以默认选项运行）。

## 7. PC-02～PC-04 整改要点

- **PC-02**：深样本判定由 `hides+shows>=4` 改为"真实可见性翻转序列包含 H→S→H→S 且 ≥2 个其他外部事件（≥6 外部深度）"；统计区分真实翻转与重复通知；formal/custom 端口各自产出合格样本；IL-01/IL-02 定向轨迹显式展开 enqueue/dequeue/restore 子步骤/IO 中断窗口/receipt。
- **PC-03**：`stateKey v2` 全字段（restore 快照、offline deadline/settledUntil/allowance、请求出生锚点、receipt/pendingReceipt、session 采样、全量通知/claim/报告/账本、clockFrozen、time.gen、nextSeq 以及节点级 steps/crash/MIGRATE 一次性额度）；`dedup-proof.ts` 以 12 组对照证明 v1 冲突键在新键下可区分，其中 11 组可复现行为/判定差异。
- **PC-04**：INV-T08 登记时刻独立重算映射（双写错负控制 MUT-08 / PRB 实证 legacy 检查无法检出）；INV-T14 迁移前态责任门控（MUT-07 / PRB 实证）；INV-T01 完成证据与 pendingReceipt 联动；INV-T03 锚点同代（gen+全基座）；INV-T13 改为 per-transition 单次发奖（替代全局 gold≤1 的弱见证）；保留 6 项原 mutation。
- **REW-01（深枚举发现）**：恢复管线 FINAL 步在隐藏态不得终结区间（原实现会清空会话导致隐藏区间无责任所有者，违反 INV-T06；且随后 SHOW 时该段无结算报告）。修复与冻结 BE-009/CE-10 合并报告语义一致：隐藏时保留会话、可见恢复时合并成一份非重叠报告；旧行为保留为 MUT-09 负控制。该修订已在我方报告中显式披露，供主控与设计负责人复核。
