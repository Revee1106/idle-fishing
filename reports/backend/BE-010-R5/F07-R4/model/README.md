# F07-R4 可执行设计级参考模型 · README

本目录是 BE-010-R5-A2-F07-R4 的**设计级抽象参考模型**，不是生产实现，不被任何生产模块引用，不进入正式构建。

## 1. 运行环境与命令

- 环境：Node.js ≥ 22（本机实测 `v24.22.1`），原生 TypeScript type stripping；**零第三方依赖**。
- 目录：`reports/backend/BE-010-R5/F07-R4/model/`。

| 命令 | 作用 | 实测退出码 |
|---|---|---|
| `node src/run-all.ts` | 定向场景 + 负控制 + 不变量探针 + 枚举全量 | 0 |
| `node --test test/model.test.ts` | node:test 断言套件 | 0 |
| `node src/gen-evidence.ts` | 生成 `../evidence/*.json` 结构化证据 | 0 |

原始运行日志：`../evidence/model-verification.log`、`../evidence/model-tests.log`、`../evidence/evidence-generation.log`；结构化产物：`../evidence/enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`environment.json`。

## 2. 文件

| 文件 | 职责 |
|---|---|
| `src/types.ts` | 坐标/状态/事件域；`Config`（tol=2000、timeout=60000、allowance、maxOffline，取自 fixture，参数化） |
| `src/engine-common.ts` | 中立容器操作（offline 会话、ledger、投影、冻结） |
| `src/r4-model.ts` | **R4 候选参考模型**（F07-R4 规则）；含负控制专用 `R4Options`（默认全关） |
| `src/r3-interpreter.ts` | **R3 基线行为解释器**：逐条复现 F07-R3 候选算法及其缺陷（showDone=true、跨轴比较、wall fallback、EVIDENCE_LOST 不终结、无精确首建、容差恢复门禁、conclude 先于 resume、最新 SHOW 标量、合并迁移门控） |
| `src/invariants.ts` | **独立不变量判定器**（oracle 直接来自冻结规则/设计文本，不调用转换函数） |
| `src/scenarios.ts` | 定向反例与合法对照（CE-01..11、LC-01/04/07/10B），R3/R4 共用事件脚本 |
| `src/negative-controls.ts` | 6 个 mutation 负控制 + 14 个 INV 违例探针 + 14 个正向触发 |
| `src/enumerator.ts` | 有界 BFS 枚举（去重/剪枝/统计/覆盖标记/深样本） |
| `src/run-all.ts` / `src/gen-evidence.ts` | 全量执行与证据生成 |

## 3. 状态域与事件域（摘要）

- 坐标：`MonoMs/WallMs/LogicalMs/BusinessMs` 语义分离（运行时安全整数守卫）；`e0=L0-w0` 显式。
- 状态：生命周期八维（可见性/通知版本/restore 子步骤/确认状态/offline 阶段/持久化/责任 claim/时间模式）、广告请求（出生证据/登记映射/看门狗/终态）、内存来源账本（有界）。
- 事件：外部（TICK/CMD/BEGIN_AD/HIDE/SHOW/RECEIPT/LAUNCH/MIGRATE/RECOVER/CRASH）+ 微步骤（DEQUEUE_HIDE/DEQUEUE_SHOW/RESTORE_STEP/WATCHDOG）；restore 拆 8 个子步骤，通知可插入。
- FIFO：队列非空时命令拒绝 `BUSY`（等价事件序）；活动广告期间玩家写命令 `AD_IN_PROGRESS`（D-05）。

## 4. 确定性

- 纯函数 `step(state, event, cfg, port, opts?)`；无系统时钟、无随机、无 IO。
- 枚举：固定种子/事件域/时间增量集合；状态规范化键去重（保留最短外部深度路径）；同一输入的输出逐字节可复现。

## 5. 抽象限制（不得冒充生产）

1. 经济/离线结算以 `advanceTo(OFFLINE_REPORT)` 摘要；奖励以计数（`gold/quota/completed/rewarded`）表达——**没有**执行真实 `applyAdReward`/离线公式。
2. `COMPLETED→REWARDED` 两次物理提交以顺序计数表达；真实三槽提交/故障注入不在模型内。
3. 异步 `await` 内竞态以"通知到达序 + restore 子步骤"等价建模；真实 Node 事件循环时序、SDK 行为仍须 R5-B 实测。
4. `advanceLedger/basisLedger` 有界（32/16）截断；超界仅使更早来源不可解释（保守冻结方向）。
5. 未覆盖：真实微信 SDK、文件系统锁、真机、24h 性能、平台数据清除——全部 `NOT_RUN`。

## 6. 负控制口径

`R4Options` 的每个开关注入一个 R3 时代已知错误（`showDoneOnShowTask`/`wallFallbackStart`/`crossAxisCheck`/`evidenceLostBlocking`/`birthCursorOnly`/`recoveryTolGate`），只由 `negative-controls.ts` 使用；**不进入**合法轨迹/枚举统计（枚举始终以默认选项运行）。
