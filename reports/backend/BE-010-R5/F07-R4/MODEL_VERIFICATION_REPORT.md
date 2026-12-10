# BE-010-R5-A2-F07-R4 · 模型验证报告（主控复核整改版 MR-P1-01/MR-P2）

- **状态**：`BE-010_F07_R4_MR_P1P2_REWORK_DELIVERED_FOR_MASTER_REVIEW`（参考模型证据；**不是**生产运行时测试、独审 PASS 或冻结）
- **环境（PC-01）**：执行 shell Node `v24.20.0`（win32 x64，Git Bash）；零第三方依赖；确定性（无系统时钟/随机/IO）。执行宿主（QoderCN 代理会话）运行时横幅为 `v24.22.1`，**不是**执行环境。
- **本轮原始证据**：`evidence/rework-mr-p1p2/`（`model-verification.log`、`model-tests.log`、`evidence-generation.log`、`enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`boundary-matrix.json`、`dedup-proof.json`、`environment.json`、`source-identity.txt`、`run-commands.txt`、`SHA256SUMS.txt`）。
- **历史证据**：`evidence/`（70aff75 候选轮）与 `evidence/rework-pc01-04/`（PC-01～04 轮）原样保留，未被覆盖。
- 覆盖/负控制/去重的细化矩阵见 [MODEL_VERIFICATION_MATRIX.md](MODEL_VERIFICATION_MATRIX.md)；整改过程见 [PC01_04_REWORK_REPORT.md](PC01_04_REWORK_REPORT.md)（§10 起为本轮）。

## 1. 执行与结果（实际命令、实测退出码）

| 命令 | 结果 | 退出码 |
|---|---|---|
| `node src/run-all.ts` | 23 场景 ×2 模型、10 mutation、26 探针、14 正向、2 合法对照、29 边界、15 去重对照、4 组枚举全部通过 | 0 |
| `node --test test/model.test.ts` | `tests 9 / pass 9 / fail 0` | 0 |
| `node src/gen-evidence.ts` | 结构化证据生成（新目录） | 0 |

精确命令、起止 UTC 与退出码：`evidence/rework-mr-p1p2/run-commands.txt`；环境：`environment.json`。

## 2. 定向场景（REV 闭环 + PC-02/REW 契约 + MR-P1-01）

- `CE-01..11`：R3 缺陷复现 / R4 修正（未回归）。
- 合法对照 `LC-01/04/07/10B`：R3/R4 均通过。
- 交错/契约场景：
  - `IL-01`（formal）HIDE1→SHOW1→HIDE2→SHOW2（8 外部事件、4 真实翻转、restore 子步骤逐事件、中断 IO 窗口、receipt 消费）；断言合并报告 `[2200,6450]`、`REWARDED@6500`、quota=1、claims OWNED×2，**并以 ledger 断言第二后台区间由 OFFLINE_REPORT 覆盖**：`OFFLINE[2200,4230]+OFFLINE[4230,6430]+WORLD[6430,6450]`。
  - `IL-02`（custom）同型交错（ZERO 配对），`REWARDED@15500`、claims ZERO×2。
  - `COLD-01`：冷启动滞后 → `BEGIN_AD` 成功（CURSOR 出生）→ 不可信回调终态 `FAILED/AD_TIME_UNVERIFIED`、无 `completedAt`、无配额（冻结契约）。
  - `MRG-01` 合法迁移（INV-T14 正向）；`GEN-01` NEWGEN 隔离（不重发奖、已领 GOLD 报告保持）；`DEL-01` DELETE 隔离。
  - `REW-01`：隐藏态 FINAL 责任修复 + LOCK 结算视界延续；ledger 断言 `OFFLINE[2000,2700]+WORLD[2700,2900]+OFFLINE[2900,6200]+WORLD[6200,6400]`（见 §6）。
- R4 逐步骤独立不变量检查：**0 违例**（23/23）。

## 3. 独立 oracle 与违例探针（INV-T01..T14）

- oracle 来源：冻结 `save-validation.ts`/`save-repository.ts` 约束、BE-010 D-02/03/09/11/15/17/18/19、F07-R4 设计文本；`invariants.ts` 独立实现，**不调用**转换函数求期望。
- **PC-04 / MR-P2 强化**：T08 登记时刻独立重算映射 + 注册不可改写；T14 迁移前态责任门控；T03 锚点同代；**T01 完成证据联动（MR-P2-05：completedAt 首次置位必须有 PROVEN 出生与前态 pendingReceipt）**；T13 per-transition 单次发奖 + **配额归属/GOLD 单次领取（MR-P2-03）**；**T10 账本分区/报告平铺/OFFLINE 覆盖（MR-P1-01）**。
- 违例探针 26/26 检出；T01b（completedAt 无前态 pendingReceipt）、T03b、T08b（双写错）、T13b–e、T14b/c 为整改前判定器**不可检出**的新增能力实证。
- 正向触发 14/14；合法对照 2/2（已消费 receipt 清理后的合法终态不被误拒）。

## 4. 负控制（mutation）

| ID | 注入缺陷 | 结果 |
|---|---|---|
| MUT-01..06 | 原六项 R3 缺陷语义（未改动） | 6/6 DETECTED |
| MUT-07 | `migrateIgnoreGates`：活动广告/责任未清时错误迁移 | DETECTED（CE-11 断言 + INV-T14） |
| MUT-08 | `receiptDoubleWrite`：receipt 与 pendingReceipt 一致双写错 | DETECTED（IL-01 断言 + INV-T08 登记重算） |
| MUT-09 | `finalClearsSession`：REW-01 隐藏 FINAL 旧行为 | DETECTED（REW-01 断言 + INV-T06） |
| MUT-10 | `lockNoTargetUpdate`：一次性 LOCK 旧行为（第二后台区间落入 WORLD_ONLY） | DETECTED（REW-01 ledger 断言 + INV-T10 覆盖） |

检出率 10/10；mutation 不进入枚举统计（枚举始终默认选项）。

## 5. 有界枚举（任务书 §5.4 下限；stateKey v2 含路径覆盖自动机）

| 指标 | formal BFS | custom BFS | lifecycle DFS（微步骤子模型） |
|---|---|---|---|
| 预算 | 40 万节点 / ext≤7 / steps≤24 | 15 万 / ext≤7 / steps≤24 | 15 万 / ext≤8 / steps≤30 |
| 实际执行 | 400,001 | 150,005 | 150,001 |
| 最大外部深度 | 7 | 6 | 8 |
| 实际达到的最大总步数 | 7 | 6 | **24**（微步骤深度子模型） |
| 真实交错深样本（H→S→H→S + ≥2 其他外部事件，≥6 外部） | **3** | **3** | **3** |
| 不变量违例 | **0** | **0** | **0** |
| 节点上限耗尽 | 是（有界非完备） | 是 | 是 |

- 去重键（MR-P2-01/02）：stateKey v2 现含 `external/flipSeq/nonFlipExt` 路径覆盖自动机与 `quota` 状态；DP-09/10 为枚举器真实 `stateKeyV1/V2` + `candidates()`/`budgetAllows()` 的可执行断言；DP-12..14 证明 v2 区分节点的深样本资格不同。v1 对照（同预算 formal）：executed=400,005、dedup=133,737。
- **覆盖缺口（如实披露）**：全部枚举为有界；节点预算先于状态空间耗尽。跨业务日/GOLD 已由最小设计级资格模型覆盖（§下）；真实经济公式仍 `MODEL_PARTIAL`。
- 微步骤障碍窗口：由 lifecycle DFS（steps≥20）+ IL-01/IL-02 定向轨迹显式覆盖。

## 6. REW-01 与 MR-P1-01 结算覆盖

- 第一层：DFS 生命周期子模型检出 `INV-T06`（隐藏态 FINAL 清空会话 → 隐藏区间无责任所有者）；修复为隐藏时保留会话、可见恢复合并一份非重叠报告（CE-10 语义）；旧行为 MUT-09。
- 第二层（主控 MR-P1-01）：旧 LOCK 一次性设置 target，第二次 SHOW 不更新视界，使第二后台区间落入 WORLD_ONLY。修复：LOCK 视界单调扩展；ADV_OFFLINE 纳入 LOCK 后到达的 SHOW 采样；INV-T10 与场景断言以 ledger 覆盖验收。旧行为 MUT-10（报告区间看似正确、账本暴露未结算）。
- 该语义为候选修订（OBS-REW-01），待主控/设计负责人复核；回退路径为 MUT-09/MUT-10。

## 7. 模型 vs 生产（边界声明）

| 层 | 本报告 | 身份 |
|---|---|---|
| R3 基线行为 | 设计文档算法转录执行 | `STATIC_DERIVATION` + 可执行解释器 |
| R4 候选参考模型 | 设计级抽象转换执行 | `MODEL_PASS`（仅设计一致性；有界枚举） |
| 历史 R4/A1/A2 测试 | 未在本轮重跑（无生产源码修改） | `ARCHIVED_HISTORICAL_EVIDENCE` |
| R5-B 生产运行时 | 未实现、未授权 | `NOT_RUN` |
| 平台/微信 SDK/真机/24h 性能 | 未执行 | `NOT_RUN` |

参考模型 PASS **不得**作为生产运行时 PASS、设计冻结、独审通过或合并依据。
