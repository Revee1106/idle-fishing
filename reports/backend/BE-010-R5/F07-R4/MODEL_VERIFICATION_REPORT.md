# BE-010-R5-A2-F07-R4 · 模型验证报告（PC-01～PC-04 整改版）

- **状态**：`BE-010_F07_R4_PC01_04_REWORK_DELIVERED_FOR_MASTER_REVIEW`（参考模型证据；**不是**生产运行时测试、独审 PASS 或冻结）
- **环境（PC-01 修复）**：执行 shell Node `v24.20.0`（win32 x64，Git Bash）；零第三方依赖；确定性（无系统时钟/随机/IO）。执行宿主（QoderCN 代理会话）运行时横幅为 `v24.22.1`，**不是**执行环境；历史报告正文误用宿主版本，本轮已按 shell 实测更正并保留原始日志（`environment.json`/`model-verification.log` 始终记录 v24.20.0）。
- **本轮原始证据**：`evidence/rework-pc01-04/`（`model-verification.log`、`model-tests.log`、`evidence-generation.log`、`enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`boundary-matrix.json`、`dedup-proof.json`、`environment.json`、`source-identity.txt`、`run-commands.txt`、`SHA256SUMS.txt`）。
- **历史证据**：`evidence/`（70aff75 候选轮）原样保留，未被覆盖。
- 覆盖/负控制/去重的细化矩阵见 [MODEL_VERIFICATION_MATRIX.md](MODEL_VERIFICATION_MATRIX.md)；整改过程见 [PC01_04_REWORK_REPORT.md](PC01_04_REWORK_REPORT.md)。

## 1. 执行与结果（实际命令、实测退出码）

| 命令 | 结果 | 退出码 |
|---|---|---|
| `node src/run-all.ts` | 23 场景 ×2 模型、9 mutation、18 探针、14 正向、18 边界、12 去重对照、4 组枚举全部通过 | 0 |
| `node --test test/model.test.ts` | `tests 8 / pass 8 / fail 0` | 0 |
| `node src/gen-evidence.ts` | 结构化证据生成（新目录） | 0 |

精确命令、起止 UTC 与退出码：`evidence/rework-pc01-04/run-commands.txt`；环境：`environment.json`。

## 2. 定向场景（REV 闭环 + PC-02/REW 契约）

- `CE-01..11`：R3 缺陷复现 / R4 修正（与 70aff75 轮一致，未回归）。
- 合法对照 `LC-01/04/07/10B`：R3/R4 均通过。
- **新增 PC-02/契约场景**：
  - `IL-01`（formal）真实 HIDE1→SHOW1→HIDE2→SHOW2（8 外部事件、4 真实翻转、restore 子步骤逐事件、中断 IO 窗口、receipt 消费）；断言合并报告 `[2200,6450]`、`REWARDED@6500`、quota=1、claims OWNED×2。
  - `IL-02`（custom）同型交错（ZERO 配对），`REWARDED@15500`、claims ZERO×2。
  - `COLD-01`：冷启动滞后 → `BEGIN_AD` 成功（CURSOR 出生）→ 不可信回调终态 `FAILED/AD_TIME_UNVERIFIED`、无 `completedAt`、无配额（原 `r4-time-evidence:358-381` 冻结契约）。
  - `MRG-01` 合法迁移（INV-T14 正向）；`GEN-01` NEWGEN 隔离（不重发奖）；`DEL-01` DELETE 隔离。
  - `REW-01`：隐藏态 FINAL 责任修复（见 §6）。
- R4 逐步骤独立不变量检查：**0 违例**（23/23）。

## 3. 独立 oracle 与违例探针（INV-T01..T14）

- oracle 来源：冻结 `save-validation.ts`/`save-repository.ts` 约束、BE-010 D-02/03/09/11/15/17/18/19、F07-R4 设计文本；`invariants.ts` 独立实现，**不调用**转换函数求期望。
- **PC-04 强化**：T08 登记时刻独立重算映射（双写错必拒）+ 注册不可改写 + completedAt 联动；T14 迁移前态责任门控；T03 锚点同代（gen+L+m+w）；T01 完成证据联动与 cursor 约束；T13 per-transition 单次发奖。
- 违例探针 18/18 检出；每条附 `legacyDetected` 对照——T03b、T08b（双写错）、T13b、T14b、T14c 为整改前判定器**不可检出**的新增能力实证。
- 正向触发 14/14 成立。

## 4. 负控制（mutation）

| ID | 注入缺陷 | 结果 |
|---|---|---|
| MUT-01..06 | 原六项 R3 缺陷语义（未改动） | 6/6 DETECTED |
| MUT-07 | `migrateIgnoreGates`：活动广告/责任未清时错误迁移 | DETECTED（CE-11 断言 + INV-T14） |
| MUT-08 | `receiptDoubleWrite`：receipt 与 pendingReceipt 一致双写错 | DETECTED（IL-01 断言 + INV-T08 登记重算） |
| MUT-09 | `finalClearsSession`：REW-01 旧 FINAL 行为 | DETECTED（REW-01 断言 + INV-T06） |

检出率 9/9；mutation 不进入枚举统计（枚举始终默认选项）。

## 5. 有界枚举（任务书 §5.4 下限；stateKey v2）

| 指标 | formal BFS | custom BFS | lifecycle DFS（微步骤子模型） |
|---|---|---|---|
| 预算 | 40 万节点 / ext≤7 / steps≤24 | 15 万 / ext≤7 / steps≤24 | 15 万 / ext≤8 / steps≤30 |
| 实际执行 | 400,001 | 150,005 | 150,004 |
| 去重 | 97,514 | 35,397 | 11,985 |
| 最大外部深度 | 7 | 6 | 8 |
| 实际达到的最大总步数 | 7 | 6 | **24**（微步骤深度子模型） |
| 真实交错深样本（H→S→H→S + ≥2 其他外部事件，≥6 外部） | **3**（如 TICK,TICK,H,S,H,S） | **3** | **3** |
| 不变量违例 | **0** | **0** | **0** |
| 节点上限耗尽 | 是（有界非完备） | 是 | 是 |

- 去重前后对照（同预算 formal）：v1 dedup=133,737 vs v2 dedup=97,514；v2 运行期 `keySplitCount=12`（v2 区分而 v1 会合并的可达状态样例，见 `enumeration.json.keySplitSamples`）。
- **覆盖缺口（如实披露）**：全部枚举为有界；节点预算先于状态空间耗尽；GOLD 跨业务日未建模（`MODEL_PARTIAL`）。
- 微步骤障碍窗口：由 lifecycle DFS（steps≥20）+ IL-01/IL-02 定向轨迹显式覆盖（§5.4 允许的分解 + 联合交错验证）。

## 6. 深枚举新增发现 REW-01

- DFS 生命周期子模型首轮检出 `INV-T06` 可达违例（隐藏态 FINAL 清空会话 → 隐藏区间无责任所有者）。
- 修复：FINAL 在 `!visible` 时保留会话（同 ADV_OFFLINE 中断），可见恢复合并为一份非重叠报告（CE-10 冻结语义）；`REW-01` 场景固化，旧行为保留为 MUT-09。
- 该修订为候选模型行为修订（非冻结规则变更），列为主控/设计负责人复核事项（OBS-REW-01）。

## 7. 模型 vs 生产（边界声明）

| 层 | 本报告 | 身份 |
|---|---|---|
| R3 基线行为 | 设计文档算法转录执行 | `STATIC_DERIVATION` + 可执行解释器 |
| R4 候选参考模型 | 设计级抽象转换执行 | `MODEL_PASS`（仅设计一致性；有界枚举） |
| 历史 R4/A1/A2 测试 | 未在本轮重跑（无生产源码修改） | `ARCHIVED_HISTORICAL_EVIDENCE` |
| R5-B 生产运行时 | 未实现、未授权 | `NOT_RUN` |
| 平台/微信 SDK/真机/24h 性能 | 未执行 | `NOT_RUN` |

参考模型 PASS **不得**作为生产运行时 PASS、设计冻结、独审通过或合并依据。
