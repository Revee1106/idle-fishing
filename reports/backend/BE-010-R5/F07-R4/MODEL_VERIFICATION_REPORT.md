# BE-010-R5-A2-F07-R4 · 模型验证报告（MR2/MR3 整改轮，2026-12-11）

- **状态**：`BE-010_F07_R4_MR2_MR3_MODEL_EVIDENCE`（参考模型证据；**不是**生产运行时测试、独审 PASS 或冻结）。
- **环境（PC-01）**：执行 shell Node `v24.20.0`（win32 x64，Git Bash）；零第三方依赖；确定性（无系统时钟/随机/IO）。执行宿主（QoderCN 代理会话）运行时横幅 `v24.22.1` **不是**执行环境。
- **本轮原始证据**：`evidence/rework-mr2-mr3/`（`model-verification.log`、`model-tests.log`、`evidence-generation.log`、`enumeration.json`、`scenario-traces.json`、`negative-controls.json`、`boundary-matrix.json`、`dedup-proof.json`、`environment.json`、`source-identity.txt`、`run-commands.txt`、`SHA256SUMS.txt`）。
- **历史证据**：`evidence/`、`evidence/rework-pc01-04/`、`evidence/rework-mr-p1p2/`、`evidence/frozen-compat-codex-validation/` 原样保留，未被覆盖。
- 覆盖/负控制/去重的细化矩阵见 [MODEL_VERIFICATION_MATRIX.md](MODEL_VERIFICATION_MATRIX.md)；根因分析见 [MR2_MR3_ROOT_CAUSE_ANALYSIS.md](MR2_MR3_ROOT_CAUSE_ANALYSIS.md)。

## 1. 执行与结果（实际命令、实测退出码）

| 命令 | 结果 | 退出码 |
|---|---|---|
| `node src/run-all.ts` | 28 场景 ×2 模型、15 mutation、34 探针、16 正向、2 合法对照、30 边界、15 去重对照、5 组枚举全部通过 | 0 |
| `node --test test/model.test.ts` | `tests 9 / pass 9 / fail 0` | 0 |
| `node src/gen-evidence.ts` | 结构化证据生成（`evidence/rework-mr2-mr3/`） | 0 |

精确命令、生成 UTC 与退出码：`evidence/rework-mr2-mr3/run-commands.txt`；环境：`environment.json`。

## 2. 定向场景（含 MR2/MR3）

- `CE-01..11`：R3 缺陷复现 / R4 修正（未回归；REV-10 语义按冻结 target 更新）。
- 合法对照 `LC-01/04/07/10B`：R3/R4 均通过；`LC-10B` 两个相邻会话身份不同。
- 交错/契约场景：
  - `IL-01`（formal）：HIDE1→SHOW1→HIDE2→SHOW2（8 外部事件、4 真实翻转、restore 子步骤逐事件、FINAL_IO 提交窗口、receipt 消费）；报告 `[2200,6450]`，`OFFLINE[2200,4230]+WORLD[4230,6450]`，`REWARDED@6510`，quota=1。
  - `IL-02`（custom）：同型交错（ZERO 配对），`REWARDED@15500`。
  - `COLD-01`（custom）：冷启动滞后 → `BEGIN_AD` 成功（CURSOR 出生）→ `FAILED/AD_TIME_UNVERIFIED`、无 `completedAt`、无配额（冻结契约）。
  - `MRG-01` 合法迁移；`GEN-01` 已确认 `DELETE` 后新 epoch 全量隔离，且旧 `reportId` GOLD 领取（`AD_UNAVAILABLE`）与旧回调（`NO_SESSION`）均被拒；`DEL-01` DELETE 隔离。
  - `REW-01`：隐藏态 FINAL 保留会话；可见恢复只结算到冻结 `target=2700`，其后 `WORLD_ONLY` 至 6400；一份报告。
  - `MR2-TARGET`：结算中 HIDE，第二次 SHOW 不修改 `target=8100`；`WORLD_ONLY` 尾至 17500；一份报告。
  - `MR3-UNCERTAIN`：FINAL 候选 `UNCERTAIN_APPLIED` + 后台 `RECOVER` → **无新 offline/额度/收益/第二报告**；下一次 SHOW 先 `WORLD_ONLY` 持久化恢复尾 `[13500,27200]`，再 RUNNING。
  - `MR3-COMMITTED`：正常 `FINAL_IO OK` 遇写盘窗口 HIDE → tail；SHOW 后 `WORLD_ONLY` 尾 `[1600,4900]` 持久化；无补偿会话。
  - `MR2-IDENTITY`：两次无广告相邻会话 → `session/report` id 唯一且派生一致，`nextObjectSeq=3`。
  - `MR2-SAMEGEN`：同档 `CRASH` 不清配额/报告，epoch 不变。
- R4 逐步骤独立不变量检查：**0 违例**（28/28 场景对中 R4 侧）。

## 3. 独立 oracle 与违例探针（INV-T01..T16）

- oracle 来源：冻结 `save-validation.ts`/`save-repository.ts`/`engine/advance.ts`/`state.ts`、LIFE-T01/T03、BE-010 D-02/03/09/11/15/17/18/19、F07-R4 设计文本；`invariants.ts` 独立实现，**不调用**转换函数求期望。
- **MR2/MR3 强化**：
  - **INV-T10 重写**：`target` 一经写入不可变；`OFFLINE` 不越 `target`；`settledUntil<=min(target,deadline)`；`acc.fishing+paused=settledUntil-startedAt`；`lostMs=max(0,cursor-deadline)`；报告创建时从源会话独立校验 `startedAt/deadline/settledUntil/target/acc`；留存账本内 OFFLINE 前缀 + WORLD_ONLY 尾分段的平铺。
  - **INV-T15（新增）**：report/session id 唯一且派生一致、`nextObjectSeq` 单调、同档世代变化不清配额/报告、新 epoch 不继承旧报告/配额/序列/奖励。
  - **INV-T16（新增）**：tail 不与 offline 共存；hidden RUNNING 禁止；tail 只能以 `WORLD_ONLY` 推进；只能在校验通过的可见 RUNNING 边界清除；冷启动/DELETE/NEWGEN 例外显式。
- 违例探针 34/34 检出；T01b、T03b、T08b、T10（target 变更/累计器不符/报告前缀不足）、T13b–e、T14b/c、T15（重复 id/新 epoch 继承/同档清配额）、T16（tail+offline/非法清除/非世界推进）为旧判定器不可检出的新增能力。
- 正向触发 16/16；合法对照 2/2（已消费 receipt 清理后的合法终态不被误拒）。

## 4. 负控制（mutation，15/15 DETECTED）

| ID | 注入缺陷 | 结果 |
|---|---|---|
| MUT-01..06 | 原六项 R3 缺陷语义（未改动） | 6/6 DETECTED |
| MUT-07 | `migrateIgnoreGates` 迁移绕过 | DETECTED（CE-11 + INV-T14） |
| MUT-08 | `receiptDoubleWrite` 双写错 | DETECTED（IL-01 + INV-T08 重算） |
| MUT-09 | `finalClearsSession` 隐藏 FINAL 旧行为 | DETECTED（REW-01 + INV-T06） |
| MUT-10 | `lockExtendsTarget` 已撤回的 LOCK 单调扩展 | DETECTED（MR2-TARGET + INV-T10 target 变更） |
| MUT-11 | `recoverSynthesizesOffline` 同进程后台恢复合成新 offline | DETECTED（MR3-UNCERTAIN + INV-T16） |
| MUT-12 | `skipWorldTail` 跳过正常 COMMITTED 后的 WORLD_ONLY 尾 | DETECTED（MR3-COMMITTED） |
| MUT-13 | `newgenInheritsOld` NEWGEN 继承旧档报告/配额 | DETECTED（GEN-01 + INV-T15） |
| MUT-14 | `reuseObjectSeq` 会话/报告复用广告序列 | DETECTED（MR2-IDENTITY + INV-T15） |
| MUT-15 | `genChangeClearsQuota` 同档世代变化清配额 | DETECTED（MR2-SAMEGEN + INV-T15） |

mutation 不进入枚举统计（枚举始终默认选项）。

## 5. 有界枚举（stateKey v2；`FINAL_IO` 为显式微步骤）

| 指标 | formal BFS | custom BFS | lifecycle DFS |
|---|---|---|---|
| 预算 | 40 万节点 / ext≤7 / steps≤24 | 15 万 / ext≤7 / steps≤24 | 15 万 / ext≤8 / steps≤30 |
| 实际执行 | 400,002 | 150,005 | 150,003 |
| 唯一状态 | 400,006 | 150,007 | 150,007 |
| 最大外部深度 | 7 | 6 | 8 |
| 实际达到的最大总步数 | 7 | 6 | **22**（微步骤子模型） |
| 真实交错深样本（H→S→H→S + ≥2 其他外部事件） | **3** | **3** | **3** |
| 不变量违例 | **0** | **0** | **0** |
| 节点上限耗尽 | 是（有界非完备） | 是 | 是 |

- 去重键：stateKey v2 含 `external/flipSeq/nonFlipExt` 路径覆盖自动机、`tail/pendingFinal/nextObjectSeq`、`offline.acc`、全量通知/账本/配额；DP-09/10 为枚举器真实 `stateKeyV1/V2` + `candidates()`/`budgetAllows()` 的可执行断言；DP-12..14 证明 v2 区分节点的深样本资格不同；DP-15 会话采样为保守入键。
- v1 对照（同预算 formal）：executed=400,003、dedup=133,286、unique=399,998；v2 dedup=97,312（v2 更少合并），`keySplitCount=12`。
- **覆盖缺口（如实披露）**：全部枚举有界，`nodeLimitHit=true`；交错样本为存在性证明，不是全路径完备证明。真实经济公式与 BAIT/RESET/EXTENSION 组配额仍 `MODEL_PARTIAL`。

## 6. MR2/MR3 闭环要点

1. **MR2-P1-01**：撤回 monotonic LOCK；LIFE-T01/T03 语义原样（target 不可变、OFFLINE 不越 target、WORLD_ONLY 尾）；MUT-10 拒绝旧行为。
2. **MR2-P1-02**：`NEWGEN` 前置已确认 `DELETED`；新 epoch 清空 reports/quota/rewards/序列/广告内存态；同档 `CRASH` 不清配额（MUT-13/MUT-15）。
3. **MR2-P1-03**：独立 `nextObjectSeq`；`epoch:offline:n` / `epoch:report:n` 派生；session↔report 1:1；两次无广告相邻会话 id 不同（MUT-14）。
4. **MR2-P2-01**：T10/T15/T16 独立判定 + 报告创建时源会话校验 + 分段覆盖；34 探针/16 正向/2 合法对照。
5. **MR3-P1-01**：`FINAL` 候选与 `FINAL_IO` 结果分离；同进程 `RECOVER` 永不合成 offline；`UNCERTAIN_APPLIED` + BACKGROUND → tail，无 offline/额度/收益/第二报告（MUT-11）。
6. **MR3-P2-01**：正常 `COMMITTED` 后下一次 SHOW 先 `WORLD_ONLY` 推进并持久化恢复尾，再 RUNNING（MUT-12）；恢复尾不计 OFFLINE 收益、不新开会话补偿。
7. 冷启动仍按负责人已接受的冻结合成规则；不改三槽协议、不新增持久化字段、不宣称严格跨重启保证。

## 7. 模型 vs 生产（边界声明）

| 层 | 本报告 | 身份 |
|---|---|---|
| R3 基线行为 | 设计文档算法转录执行 | `STATIC_DERIVATION` + 可执行解释器 |
| R4 候选参考模型 | 设计级抽象转换执行 | `MODEL_PASS`（仅设计一致性；有界枚举） |
| 历史 R4/A1/A2 测试 | 未在本轮重跑（无生产源码修改） | `ARCHIVED_HISTORICAL_EVIDENCE` |
| R5-B 生产运行时 | 未实现、未授权 | `NOT_RUN` |
| 平台/微信 SDK/真机/24h 性能 | 未执行 | `NOT_RUN` |

参考模型 PASS **不得**作为生产运行时 PASS、设计冻结、独审通过或合并依据。
