# F07-R4 可执行设计级参考模型 · README

本目录是 BE-010-R5-A2-F07-R4 的**设计级抽象参考模型**，不是生产实现，不被任何生产模块引用，不进入正式构建。

## 1. 运行环境与命令

- 环境：Node.js ≥ 22，原生 TypeScript type stripping；**零第三方依赖**。
- **执行环境身份（PC-01）**：模型运行一律以实际执行 shell 的 `node --version` 为准。本轮 MR2/MR3 整改的复跑实测为 **v24.20.0**（win32 x64，Git Bash；见 `evidence/rework-mr2-mr3/environment.json` 与各原始日志）。执行宿主（QoderCN 代理会话）运行时横幅 `v24.22.1` 不是执行环境。
- 目录：`reports/backend/BE-010-R5/F07-R4/model/`。

| 命令 | 作用 | 实测退出码 |
|---|---|---|
| `node src/run-all.ts` | 28 定向场景 + 15 负控制 + 34 不变量探针 + 16 正向触发 + 2 合法对照 + 30 边界矩阵 + 去重证明 + 枚举全量 | 0 |
| `node --test test/model.test.ts` | node:test 断言套件（9 tests / 9 pass） | 0 |
| `node src/gen-evidence.ts` | 生成 `../evidence/rework-mr2-mr3/*.json` 结构化证据 | 0 |
| `node src/rv6-verify.ts` | RV6 CP1 场景（10） | 0 |
| `node src/rv6-cp2-verify.ts` | RV6 CP2 场景（11） | 0 |
| `node src/rv6-cp3-verify.ts` | RV6 CP3 场景（4） | 0 |
| `node src/rv6-cp4-verify.ts` | RV6 CP4 探针（8） | 0 |
| `node src/rv6-enumerate.ts` | RV6 CP4 扩展枚举与深度样本 | 0 |

- 本轮原始日志：`../evidence/rework-mr2-mr3/model-verification.log`、`model-tests.log`、`evidence-generation.log`。
- 结构化产物：`../evidence/rework-mr2-mr3/` 下 `enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`boundary-matrix.json`、`dedup-proof.json`、`environment.json`、`source-identity.txt`、`run-commands.txt`、`SHA256SUMS.txt`。
- 历史原始证据 `../evidence/`（70aff75 候选轮）、`../evidence/rework-pc01-04/`、`../evidence/rework-mr-p1p2/`、`../evidence/frozen-compat-codex-validation/` 为历史材料，未被覆盖/改写。

## 2. 文件

| 文件 | 职责 |
|---|---|
| `src/types.ts` | 坐标/状态/事件域；`Config`（tol=2000、timeout=60000、goldClaimWindowMs=86400000、speedDailyLimit=6、quotaTimezoneOffsetMinutes=480，取自 fixture，参数化）；`businessDay()` 冻结业务日公式；`RecoveryTail`/`PendingFinal`/offline `acc`/独立 `nextObjectSeq` |
| `src/engine-common.ts` | 中立容器操作（offline 会话、ledger、投影、冻结）；`openOffline` 使用独立 `nextObjectSeq` 并原子递增；`settleOffline` 只结算到冻结 target；`advanceWorldOnly` 只推进世界并在超 deadline 时累计 `lostMs`；奖励提交含发起日配额归属与 GOLD 报告一次性键 |
| `src/r4-model.ts` | **R4 候选参考模型**（F07-R4 规则）：冻结 target 一次性锁定、OFFLINE 不越 target、`WORLD_ONLY` 尾；同进程 `RECOVERY_TAIL`；`FINAL`/`FINAL_IO` 物理提交结果分离（OK/IO_FAIL/UNCERTAIN_APPLIED/UNCERTAIN_NOT_APPLIED）；`NEWGEN` 前置删除与全量隔离；BEGIN_AD 最小资格门控；含负控制专用 `R4Options`（默认全关） |
| `src/r3-interpreter.ts` | **R3 基线行为解释器**：逐条复现 F07-R3 候选算法及其缺陷 |
| `src/invariants.ts` | **独立不变量判定器**（oracle 直接来自冻结规则/设计文本，不调用转换函数；PC-04 增加登记时刻映射独立重算、注册映射不可改写、completedAt 与 pendingReceipt 联动、迁移前态责任门控、per-transition 单次发奖、锚点同代校验；MR2/MR3 重写 INV-T10：target 不可变、OFFLINE 不越 target、`settledUntil<=min(target,deadline)`、`acc` 等式、`lostMs` 口径、报告创建时源会话字段与分段覆盖；新增 INV-T15 身份/世代与 INV-T16 RECOVERY_TAIL） |
| `src/scenarios.ts` | 定向反例与合法对照（CE-01..11、LC-01/04/07/10B、IL-01/02 真实交错、COLD-01、MRG-01、GEN-01、DEL-01、REW-01、MR2-TARGET、MR3-UNCERTAIN、MR3-COMMITTED、MR2-IDENTITY、MR2-SAMEGEN） |
| `src/negative-controls.ts` | 15 个 mutation（含 MUT-10 target 扩展、MUT-11 同进程恢复合成 offline、MUT-12 跳过 WORLD_ONLY 尾、MUT-13 NEWGEN 继承旧档、MUT-14 复用对象序列、MUT-15 同档世代清配额）+ 34 个 INV 违例探针（含 legacy 对照）+ 16 个正向触发 + 2 个合法终态对照 |
| `src/enumerator.ts` | 有界探索（BFS/DFS 确定性顺序、stateKey v1/v2、剪枝/统计、真实翻转跟踪、交错深样本）；stateKey v2 含路径覆盖自动机（flipSeq/nonFlipExt/external）、tail/pendingFinal/nextObjectSeq 与全部业务状态；`FINAL_IO` 作为显式微步骤候选 |
| `src/boundary.ts` | §5.4 时间/行为边界矩阵（在线门禁、恢复门禁、窗口 ±1、tol ±1、看门狗、e0、away 轴漂移、安全整数）+ 跨业务日/GOLD 资格（BND-09..13，含 NEWGEN 隔离与同档世代不清配额） |
| `src/dedup-proof.ts` | 去重等价性证明（15 组由合法种子/轨迹派生的可区分状态对照；DP-09/10 为真实 Node key + candidates()/budgetAllows() 的可执行证明；DP-12..14 为路径覆盖资格对照） |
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

1. 经济/离线结算以 `advanceTo(OFFLINE_REPORT)` 摘要；奖励以计数（`gold/quota/completed/rewarded`）表达——**没有**执行真实 `applyAdReward`/离线公式。MR-P2-03 已补**最小设计级资格模型**：业务日 `day=floor((C+480*60000)/86400000)`（UTC+8）、SPEED 按发起日计数并受 `speedDailyLimit`、GOLD 以 `reportId` 一次性键（`adClaimed`）且不占日配额、`quota.day` 高水位不回退、GOLD 资格以发起时业务 `C` 为准（D-11）。真实经济公式（鱼获/离线金额/`applyAdReward`）仍不在模型内 → 跨业务日资格为设计级 `MODEL_PARTIAL`（生产运行时 `NOT_RUN`）。
2. `COMPLETED→REWARDED` 两次物理提交以顺序计数表达；真实三槽提交/故障注入不在模型内。
3. 异步 `await` 内竞态以"通知到达序 + restore 子步骤"等价建模；真实 Node 事件循环时序、SDK 行为仍须 R5-B 实测。
4. `advanceLedger/basisLedger` 有界（32/16）截断；超界仅使更早来源不可解释（保守冻结方向）。报告覆盖采用**创建时刻证明**：`FINAL_IO` 时从源会话独立校验 `startedAt/deadline/settledUntil/target/acc`，因此不依赖留存 ledger；留存窗口内的平铺检查是附加证据。截断/必要来源缺失不会被静默当作 PASS（详见 MODEL_VERIFICATION_MATRIX）。stateKey v2 纳入全量账本、通知历史与 tail/pendingFinal/nextObjectSeq。
5. 未覆盖：真实微信 SDK、文件系统锁、真机、24h 性能、平台数据清除——全部 `NOT_RUN`。
6. 模型报告金 `adRewardGold` 为占位值（100），不是正式经济数值；GOLD 资格/一次性键语义按冻结规则实现。

## 6. 负控制口径

`R4Options` 的每个开关注入一个已知错误（`showDoneOnShowTask`/`wallFallbackStart`/`crossAxisCheck`/`evidenceLostBlocking`/`birthCursorOnly`/`recoveryTolGate`/`migrateIgnoreGates`/`receiptDoubleWrite`/`finalClearsSession`/`lockExtendsTarget`/`recoverSynthesizesOffline`/`skipWorldTail`/`newgenInheritsOld`/`reuseObjectSeq`/`genChangeClearsQuota`），只由 `negative-controls.ts` 使用；**不进入**合法轨迹/枚举统计（枚举始终以默认选项运行）。

## 7. PC-02～PC-04 与主控复核整改要点

- **PC-02**：深样本判定由 `hides+shows>=4` 改为"真实可见性翻转序列包含 H→S→H→S 且 ≥2 个其他外部事件（≥6 外部深度）"；统计区分真实翻转与重复通知；formal/custom 端口各自产出合格样本；IL-01/IL-02 定向轨迹显式展开 enqueue/dequeue/restore 子步骤/IO 中断窗口/receipt。
- **PC-03 / MR-P2-01/02**：`stateKey v2` 含全部业务状态 + 节点级 steps/crash/MIGRATE 一次性额度 + **路径覆盖自动机（external/flipSeq/nonFlipExt）**，不同覆盖资格的路径不会被合并；`dedup-proof.ts` 以枚举器**实际** `stateKeyV1/V2`、`candidates()`、`budgetAllows()` 和 `isDeepEligible()` 做 15 组可执行对照（DP-09/10 为预算与一次性额度的真实键差异；DP-12..14 为覆盖资格差异）。
- **PC-04 / MR-P2-05**：INV-T08 登记时刻独立重算映射（双写错负控制 MUT-08 / PRB 实证 legacy 检查无法检出）；INV-T14 迁移前态责任门控（MUT-07 / PRB 实证）；**INV-T01** 完成证据与 pendingReceipt 联动（新增“completedAt 首次置位但前态无 pendingReceipt”“非 PROVEN 出生完成”负控制与合法消费后终态对照）；INV-T03 锚点同代（gen+全基座）；INV-T13 改为 per-transition 单次发奖并扩展配额归属/GOLD 单次领取。
- **REW-01**：恢复管线 FINAL 步在隐藏态不得终结区间（旧实现清空会话导致隐藏区间无责任所有者，违反 INV-T06）。冻结 R4 行为与之一致：隐藏时保留会话；可见恢复继续结算至**一次性锁定 target**，target 之后以 `WORLD_ONLY` 推进到本次采样（LIFE-T01/T03：一份报告、`pausedMs=6000`、`endedAt=+15000`）。旧“隐藏 FINAL 清会话”行为保留为 MUT-09。

## 8. MR2/MR3（2026-12-11）模型修订要点

- **MR2-P1-01**：撤回 R4 候选的 LOCK 单调扩展；首次 SHOW `target=min(w,deadline)` 后不可变（冻结 `save-validation.ts:518-526`、`advance.ts:25-30`）；OFFLINE 只结算到 target，其后 `WORLD_ONLY`；旧扩展行为为 MUT-10。
- **MR2-P1-02**：`NEWGEN` 必须已确认 `DELETED`；新 epoch 清空 reports/quota/rewards/`nextSeq`/`nextObjectSeq`/广告内存态；同档 `CRASH` 不清配额/报告（MUT-13/MUT-15）。
- **MR2-P1-03**：`nextObjectSeq` 独立原子递增；`session.id=epoch:offline:n`，`report.id=epoch:report:n` 派生；一份会话一份报告、GOLD per report（MUT-14）。
- **MR2-P2-01**：INV-T10 重写为冻结 target/累计器/分段覆盖；报告创建时独立校验源会话字段；新增 INV-T15（身份/世代）与 INV-T16（tail）；34 探针/16 正向/2 合法对照。
- **MR3-P1-01 / MR3-P2-01 / RV5-P1-01**：`FINAL` 物理候选与 `FINAL_IO` 结果分离；final 已确认且内存 tail 存活 → `RECOVERY_TAIL`（不建 offline/额度/收益/第二报告）；未落盘 HIDE claim → claim 接管；无 claim 的普通在线失败 → 保留冻结同进程合成；冷启动保留已接受限制（MUT-11/MUT-12）。
- **RV6 CP1–CP3**：单一 FIFO 执行者（`taskOrder/exec`）；`MIGRATE` tail 释放门禁；统一物理事务（`pendingTx/txLog` + `TX_IO` 四结果，广告两次提交分离）；恢复入口样本绑定 target；建档路径冻结门禁；PF 交叉偏差降级广告证据；`away` 存活至匹配 resume；异步事件 `requestId` 身份；NEWGEN 全量清理；孤儿 CREATED 有界终态；确认推进滚动业务日。验证：`node src/rv6-verify.ts`、`rv6-cp2-verify.ts`、`rv6-cp3-verify.ts`（证据 `../evidence/rv6-rework/cp1..cp3/`）。
