# BE-010-R5-A2-F07-R4 · 模型验证报告

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（参考模型自验；**不是**生产运行时测试、独审 PASS 或冻结）
- **环境**：Node `v24.22.1`（win32 x64，Git Bash）；零第三方依赖；确定性（无系统时钟/随机/IO）
- **原始证据**：`evidence/model-verification.log`、`model-tests.log`、`evidence-generation.log`、`enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`environment.json`

---

## 1. 执行与结果（实际命令、实测退出码）

| 命令 | 结果 | 退出码 |
|---|---|---|
| `node src/run-all.ts` | 16 场景 ×2 模型、6 mutation、14 探针、14 正向、2 组枚举全部通过 | 0 |
| `node --test test/model.test.ts` | `tests 5 / pass 5 / fail 0`（含 25.8s 枚举用例） | 0 |
| `node src/gen-evidence.ts` | 结构化证据生成 | 0 |

## 2. 定向场景（REV 闭环）

- `CE-01..11`：R3 解释器复现缺陷（冻结/死锁/误发奖/违例），R4 候选给出修正结果；全部断言见 `scenario-traces.json` 的 `r3`/`r4` 逐事件轨迹。
- `LC-01/LC-04/LC-07/LC-10B`：相邻合法对照在 R3 与 R4 均通过（证明修复不是"全面拒绝/丢弃输入"）。
- R4 合法场景在逐步转换上执行独立不变量检查：**0 违例**。

## 3. 独立 oracle 与违例探针（INV-T01..T14）

- oracle 来源：冻结 `save-validation.ts`/`save-repository.ts` 约束、BE-010 D-02/03/09/11/15/17/18/19、F07-R4 设计文本；`model/src/invariants.ts` 独立实现，**不调用**转换函数求期望。
- 违例探针：14/14 检出（每个 INV 一条手工构造的违规状态）。
- 正向触发：14/14 成立（每个 INV 至少一个合法场景同时满足场景断言与零违例）。
- 明细：`negative-controls.json` 的 `probes` / `positives`。

## 4. 负控制（mutation）

| ID | 注入缺陷 | 结果 |
|---|---|---|
| MUT-01 | `showTask(showDone=true)` | CE-01 断言拒绝（检出） |
| MUT-02 | `a==undefined → start=max(C,wall)` | CE-03 断言拒绝 |
| MUT-03 | 跨轴 `start>b` + `realCovered(a,start)` | CE-02B 断言拒绝 |
| MUT-04 | 前台 EVIDENCE_LOST 不终结 | CE-04 断言拒绝 |
| MUT-05 | 出生标记无精确 `C==w` | CE-05 断言拒绝 |
| MUT-06 | 恢复门禁 `H-w≤tol` | CE-06 断言拒绝 |

检出率 6/6；每个 mutation 均来自 R3 已知缺陷语义，不污染合法轨迹统计（枚举以默认选项运行）。

## 5. 有界枚举（任务书 §5.4 下限）

| 指标 | formal 端口 | custom 端口 |
|---|---|---|
| 种子 | 4（PF×2/UN/AHEAD-GAP） | 2（UN/PF） |
| 生成候选 | 218,784 | 85,126 |
| 实际执行（新状态） | 150,002 | 60,005 |
| 去重（同状态更短路径） | 44,366 | 16,423 |
| 剪枝（深度/步数） | 0（预算先耗尽） | 0 |
| 拒绝（模型约束） | 24,416 | 8,698 |
| 唯一状态 | 150,006 | 60,007 |
| **最大外部事件深度** | **6** | **6** |
| 深样本（≥6 外部事件且 ≥4 次 HIDE/SHOW） | 有 | 有 |
| 不变量违例 | **0** | **0** |
| 节点上限 | 150,000（`nodeLimitHit=true`） | 60,000（`nodeLimitHit=true`） |
| 耗时 | ≈14.7s | ≈4.9s |

- 覆盖标记（状态级）：`PF/BA/UNPROVEN`、`OWNED/ZERO_SKIP/OFFLINE_OPEN/REPORT`、`AD_EXPIRED/AD_ABANDONED/AD_TIME_UNVERIFIED/REWARDED`、`MIGRATED/MIGRATION_DEFERRED/MIGRATION_FAILED`、`COLD_START/EXACT_ALIGN_BIRTH/HIDE_SAMPLE_UNPROVEN/CLOCK_ERROR/AHEAD_UNEXPLAINED` 等 17/16 类。
- **覆盖缺口（如实披露）**：节点预算先于状态空间耗尽（`nodeLimitHit=true`），枚举为**有界**而非完备证明；深度 6 达成但未对全笛卡尔组合穷尽；`advanceLedger/basisLedger` 有界截断（极早来源链不可解释→冻结方向安全）；微步骤（restore 8 子步骤）在关键反例中显式展开，但未对每一条深度 6 轨迹展开全部内部子步骤。

## 6. 失败轨迹与最小化

- 场景级：CE 反例均在 ≤8 个外部事件/≤16 总步骤内复现（`scenario-traces.json`）；R3 冻结/死锁均为最简事件序。
- 枚举级：`invariantFailureSample = null`（无违例可最小化）；`deepSample` 保存了第一条满足深度的轨迹（`enumeration.json`）。

## 7. 模型 vs 生产（边界声明）

| 层 | 本报告 | 身份 |
|---|---|---|
| R3 基线行为 | 设计文档算法转录执行 | `STATIC_DERIVATION` + 可执行解释器（非历史测试复跑） |
| R4 候选参考模型 | 设计级抽象转换执行 | `MODEL_PASS`（仅设计一致性） |
| 历史 R4/A1/A2 测试 | 未在本轮重跑（无生产源码修改） | `ARCHIVED_HISTORICAL_EVIDENCE` |
| R5-B 生产运行时 | 未实现、未授权 | `NOT_RUN` |
| 平台/微信 SDK/真机/24h 性能 | 未执行 | `NOT_RUN` |

参考模型 PASS **不得**作为生产运行时 PASS、设计冻结、独审通过或合并依据。
