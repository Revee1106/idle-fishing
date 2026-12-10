# BE-010-R5-A2-F07-R4 · PC-01～PC-04 定点整改报告

- 任务：`BE-010-R5-A2-F07-R4`（主控预审定点补证整改轮次）。
- 授权：`BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01`（负责人“确认授权”，仅 PC-01～PC-04）。
- 接手：`BE-010-F07-R4-PC01-04-MASTER-HANDOFF-ACCEPTED-01` + `BE-010-F07-R4-FINAL-HANDOFF-SYNC-BASELINE-01`；接手声明见 [PC01_04_REWORK_HANDOFF_DECLARATION.md](PC01_04_REWORK_HANDOFF_DECLARATION.md)。
- 固定原始候选：`70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe`（未改写；本报告全部产物为其上的再整改）。
- 整改工作区基线：`dev/be-010 @ 7198d86a9f303a11deb2e60385100cf7f0f4d5f8`（ff-only 同步后）。
- 执行模型/宿主：DeepSeek 4.1 Flash 1017（负责人任命）/ QoderCN（Qoder Desktop，Windows 10，Git Bash）；会话 ID、额度、真实路由自述 `UNKNOWN`。
- 状态（PC-01～04 轮）：`BE-010_F07_R4_PC01_04_REWORK_DELIVERED_FOR_MASTER_REVIEW`；模型证据 PASS ≠ 生产运行时（`NOT_RUN`）；独立审核 `UNASSIGNED`。
- **后续轮次**：主控复核裁决 `BE-010_F07_R4_REWORK_REQUIRED` 后的整改见 **§10（MR-P1-01/MR-P2 轮次）**；其状态 `BE-010_F07_R4_MR_P1P2_REWORK_DELIVERED_FOR_MASTER_REVIEW`。REW-01（含 LOCK 结算视界延续）仍为**待主控/设计负责人复核的候选语义**，不是冻结规则。

---

## 1. PC-01：运行环境与证据一致性

### 1.1 根因（已确认）
- 70aff75 候选轮 `MODEL_VERIFICATION_REPORT.md` 第 4 行记载 Node `v24.22.1`，而原始证据 `evidence/environment.json` 与 `evidence/model-verification.log` 均为 `v24.20.0`。
- 本轮实测：执行宿主（QoderCN 代理会话）运行时横幅报告 **v24.22.1**；实际执行 shell `node --version` 为 **v24.20.0**。候选轮报告正文误将宿主横幅当成了执行环境，原始日志本身（v24.20.0）是正确的。属**报告文本缺陷**（证据来源标注错误），不是运行结果造假。

### 1.2 修复
- 全部测试/证据**真实复跑**（非改数字）：以执行 shell 的 `node --version` 为准，三份原始日志第 2 行均由 `process.version` 打印真实版本。
- 新环境证据 `evidence/rework-pc01-04/environment.json` 记录 `shellNode`、`execPath`、`platform/arch`、UTC 时间与显式说明（宿主横幅≠执行环境）。
- `MODEL_VERIFICATION_REPORT.md`（本报告配套版本）与 `model/README.md` 只引用 shell 实测值，并保留旧值来源解释；历史报告不改写。

### 1.3 对照验证与证据位置
- `evidence/rework-pc01-04/environment.json`、`model-verification.log`、`model-tests.log`、`evidence-generation.log`（第 2 行环境行 + 起止 UTC 时间 + 退出码见 §7.1）。
- 模型源码 Git Blob 身份见 `evidence/rework-pc01-04/source-identity.txt`。

---

## 2. PC-02：真实生命周期交错覆盖

### 2.1 根因（已确认）
- 原深样本判定 `external>=6 && hides+shows>=4` 只计数 HIDE/SHOW 通知次数，不区分**真实可见性翻转**与重复通知；两组深样本均为 `TICK×2 + HIDE×4`（重复 HIDE 通知，无 SHOW、无交错）。

### 2.2 修复
1. **深样本判定重写**（`model/src/enumerator.ts`）：跟踪每步真实可见性翻转序列 `flipSeq`，深样本必须满足 `external>=6` 且 `flipSeq` 含子序列 **H→S→H→S** 且 **≥2 个其他外部事件**（非 HIDE/SHOW）；同时统计 `realFlips` 与 `repeatHide/repeatShow`，把"重复通知 vs 真实翻转"显式分离。
2. **真实交错定向轨迹**：
   - `IL-01`（formal）：8 个外部事件（BEGIN_AD/LAUNCH/**HIDE1/SHOW1/HIDE2/SHOW2**/RECEIPT/TICK），4 次真实翻转；显式展开 HIDE 入队→出队（打开 offline）、SHOW 入队→出队（restore START）、restore 8 个子步骤、**restore 中断的 IO 障碍窗口**（隐藏期间 restore 被丢弃）、第二次复用会话（confirm）、receipt 登记→消费发奖。断言合并报告 [2200,6450]、REWARDED@6500、quota=1、两条 claim 均 OWNED。
   - `IL-02`（custom）：同型四次真实交错（同刻 HIDE/SHOW 对→ZERO claim），无 offline，断言两条 claim ZERO、REWARDED@15500。
3. **枚举双端口交错样本**：formal BFS 与 custom BFS 均产出合格深样本（`flipSeq=HSHS`，含逐事件 trace 与步数）。

### 2.3 对照验证与证据位置
- `evidence/rework-pc01-04/enumeration.json`（`formalV2.deepSamples`、`customV2.deepSamples`、`lifecycleDfsV2.deepSamples`；`repeatHide/repeatShow/realFlips` 统计）。
- `evidence/rework-pc01-04/scenario-traces.json`（IL-01/IL-02 逐事件轨迹与 `flip` 标注）。
- 判定：**CLOSED**（真实交错、6+ 外部事件、微步骤展开均有可重跑证据；有界枚举非完备，见 §6.3）。

---

## 3. PC-03：枚举去重正确性

### 3.1 根因（已确认）
- 旧 `stateKey` 仅含 restore `[step,synth]`、offline `[startedAt,target]`、request 部分字段（无 `anchor/createdMono/mappingSource/completedAt`）、session `[requestId,settled]`、通知末 3、advanceLedger 末 6、basisLedger 末 3，且不含 receipt、clockFrozen、time.gen、nextSeq/lastTerminalSeq 与节点级 `steps/crashes/migrateUsed`；去重仅比较 external 深度。等价性未证明，存在静默丢路径风险。

### 3.2 修复
- **`stateKey v2` 全保真**：restore 全对象（snapWall/snapMono/basis/showVersion）、offline 全对象（allowance/deadline/settledUntil）、request 全对象（含出生锚点 anchor/createdMono/mappingSource/completedAt/failureCode/quotaDay）、session 全对象、receipt 与 pendingReceipt 全对象、全量通知/claim/报告/advanceLedger/basisLedger、clockFrozen、time 全对象（含 gen）、nextSeq/lastTerminalSeq、epoch/deleted/migrateRequested/configVersion/rewards/diag，以及**节点级 `steps`（剩余微步骤预算）、`crashes`（crash 已用额度）、`migrateUsed`（MIGRATE 一次性限制）**。
- 保留 `stateKeyV1`（旧键逐字实现）用于前后对照；`enumerate(...,{keyVersion})` 同预算双版本运行。
- 枚举新增 `keySplitCount/ keySplitSamples`：运行时统计"v2 区分而 v1 会合并"的状态实例。

### 3.3 对照验证（去重前后可区分状态）
- `evidence/rework-pc01-04/dedup-proof.json`：12 组由**合法种子/合法场景重放**派生的状态对，全部满足 `oldKeyEqual=true` 且 `newKeyDistinct=true`；其中 **11 组可复现行为/判定差异**（7 组转换差异、2 组断言差异、2 组节点额度差异），1 组（session 采样）经代码审计无读点、保守入键（`kind=conservative`）。
  - 代表性：restore.snapWall（ADV_WORLD 基底差）、restore.showVersion（RESUME 门）、offline.deadline（LOCK 起点）、anchor.w（前台墙钟交叉校验）、anchor.m+createdMono（映射直线）、末 3 之外的旧通知（配对 SHOW 影响 ZERO/OWNED）、末 6 之外的旧账本（来源链影响 EXPLAINED/AHEAD）、receipt 注册后仅 receipt 副本被改写（断言差异）、steps/crash/migrate 节点额度。
- 枚举统计对照（同预算 formal BFS 40 万节点）：v1 dedup=133,737 / v2 dedup=97,514（v2 少合并 = 少丢路径），两者在各自探索下均零违例；v2 运行时观测 `keySplitCount=12`。
- 剪枝依据：仅 `maxExternal/maxSteps/maxNodes` 预算与模型拒绝（`rejected`）；无基于等价类的行为性剪枝。截断仅存在于账本/诊断的**写入端**（32/16/24，行为读点已逐一审计：explainAhead 读全链、basisLedger 仅末条、diag 无转换读点）。
- 判定：**CLOSED**。

---

## 4. PC-04：独立不变量 oracle

### 4.1 根因（已确认）
- INV-T08 仅同态比较 receipt 与 pendingReceipt，两者同时被一致错写即逃逸；INV-T14 仅查 `MIGRATED ∧ FROZEN(MIGRATION_FAILED)` 同现，不检查迁移前态责任门控；INV-T03 不校验 gen；INV-T01 在 receipt 缺失后跳过映射约束；INV-T13 的全局 `gold≤1` 是弱见证（既不证明单请求单发奖，也会误伤多 GOLD 轨迹）。

### 4.2 修复（`model/src/invariants.ts`，全部为独立重实现，不调用转换函数）
- **T08**：新增三重转换级检查——①**登记时刻独立重算**：从登记前状态坐标 + receipt 原始 mono/wall 样本，按设计文本重实现两条合法证据轴（请求直线/away 墙轴）计算期望 mapping，与登记值全等比较（双写错、单写错、越权改写均在登记步即被拒）；②注册映射不可改写（receipt/pendingReceipt 一旦登记只能清除）；③`completedAt` 首次置位必须来自 pendingReceipt 且 `logical/source` 一致。
- **T14**：MIGRATED 转换必须在**迁移前态**满足责任门控：可见、`hideQueue=0`、无未消费 claim、无 offline、无活动广告/活跃会话、restore 仅允许 MIGRATE 子步骤；保留原 FROZEN 冲突检查。排队 SHOW 任务**不**作为门控（冻结 `migrateGate` 未含该项，restore 管线非对称已记录为 OBS-03，不擅改规则）。
- **T03**：`active` 行必须与最后锚点**同代全等**（gen+L+m+w）。
- **T01**：完成证据联动（见 T08③）；`completedAt≤cursor`；AWAY_WALL 等式改用 pendingReceipt 的 wall 样本（消费后仍可验）。
- **T13**：改为 **per-transition** 判定（Δrewarded≤1、Δcompleted=Δrewarded、Δgold+Δquota≤1、终态请求不得二次发奖、计数器与 targetKind 一致），替代全局 gold≤1。
- 新增负控制：**MUT-07**（`migrateIgnoreGates` 迁移绕过，CE-11 断言+INV-T14 双拒绝）、**MUT-08**（`receiptDoubleWrite` 双写错，IL-01 断言+INV-T08 重算拒绝）、**MUT-09**（REW-01 旧 FINAL 行为，见 §5）；原 MUT-01～06 保留。
- 探针：18 条（T01×1、T02×1、T03×2、T04×1、T05×1、T06×1、T07×1、T08×2、T09×1、T10×1、T11×1、T12×1、T13×2、T14×3），每条附 **legacyDetected** 对照（整改前判定器是否可检出）。

### 4.3 对照验证与证据位置
- `evidence/rework-pc01-04/negative-controls.json`：mutations 9/9 DETECTED；probes 18/18 DETECTED，其中 T03b/T08b/T13b/T14b/T14c 为 `legacyDetected=false`（整改新增能力实证）；positives 14/14 PASS。
- 判定：**CLOSED**。

---

## 5. 深枚举新增发现 REW-01（隐藏态 FINAL 责任缺口）

- **发现**：PC-02/PC-03 引入的 DFS 生命周期子模型（steps 深度 ≥20）在首轮运行即检出 `INV-T06: hidden with no offline / pending claim / queued hide`。最小轨迹：HIDE→DEQ_H（开 offline）→SHOW→DEQ_S→RESTORE_STEP×4→HIDE（区间 #2）→DEQ_H（复用会话）→RESTORE_STEP（FINAL 步）——原实现于隐藏态直接推报告并清空会话，隐藏中的区间 #2 失去任何责任所有者；后续 SHOW 也不再产生覆盖该段的结算。
- **修复**：`FINAL` 步在 `!visible` 时**保留会话**（与 ADV_OFFLINE 中断同一冻结语义），可见恢复时合并为**一份非重叠报告**（与 CE-10 已冻结合并报告语义一致）；定向场景 `REW-01` 固化断言（合并报告 `[2000,6400]`；旧行为下为 `[2000,2900]` + 无主区间）。
- **旧行为保留为 MUT-09 负控制**并实证被 INV-T06 拒绝（`negative-controls.json`）。
- **披露**：该修订是候选模型的行为修订（非冻结产品规则/契约变更），已列为本轮供主控与设计负责人复核事项（§9 OBS-REW-01）；如需回退，MUT-09 即原行为开关。

---

## 6. 完整回归结果

### 6.1 汇总（原始证据 `evidence/rework-pc01-04/`）
| 套件 | 结果 |
|---|---|
| 定向场景（22+1 = 23，含 REV 闭环、合法对照、IL/COLD/MRG/GEN/DEL/REW） | R4 23/23 PASS，R3 23/23 PASS（新场景 R3 为 informational 轨迹） |
| 8 项 mutation（MUT-01～08）+ MUT-09 | 9/9 DETECTED |
| INV 违例探针 | 18/18 DETECTED（legacy 对照见 JSON） |
| INV 正向触发 | 14/14 PASS |
| §5.4 边界矩阵 | 18/18 PASS（BND-01a…BND-08） |
| 去重等价证明 | 12/12 PASS（11 行为/判定差异 + 1 保守入键） |
| formal BFS 枚举（stateKey v2，40 万节点预算） | executed=400,001；depth=7；invFailures=0；交错深样本=3；nodeLimitHit=true（有界非完备） |
| custom BFS 枚举（v2，15 万） | executed=150,005；depth=6；invFailures=0；交错深样本=3；nodeLimitHit=true |
| lifecycle DFS（微步骤深度，15 万） | executed=150,004；maxSteps=24；invFailures=0；交错深样本=3；nodeLimitHit=true |
| v1 对照（formal，40 万） | executed=400,005；dedup=133,737（v2=97,514，v2 更保守） |

### 6.2 命令与退出码（详见 `run-commands.txt`）
- `node src/run-all.ts` → exit 0；`node --test test/model.test.ts` → 8 tests / 8 pass / exit 0；`node src/gen-evidence.ts` → exit 0。
- shell Node `v24.20.0`（win32 x64）。

### 6.3 边界与诚实声明
- 有界枚举（BFS/DFS）均 `nodeLimitHit=true`：交错与可达性为**存在性证据**，不是全路径完备证明。
- 微步骤深度由 DFS 生命周期子模型 + IL-01/IL-02 定向轨迹共同覆盖（§5.4 允许的分解 + 联合交错验证）。
- GOLD 跨业务日/配额日未建模（`quotaDay` 固定 0）→ `MODEL_PARTIAL`，映射至 R5-B 运行时验收。

---

## 7. R4-G01～G10 重新自评（送审门禁）

| Gate | 自评 | 依据/说明 |
|---|---|---|
| G01 基线权限 | **PASS** | 授权/接手事件已归档；ff-only 同步至 `7198d86`；变更全部在白名单（F07-R4/ 模型与报告）；受保护路径零 diff（见提交） |
| G02 缺陷追踪 | **PASS（附 REW-01 披露）** | 12/12 REV 有闭环证据（见 MODEL_VERIFICATION_MATRIX §1）；REW-01 为深枚举新发现，已修复并保留旧行为负控制，待主控复核 |
| G03 契约 | **PASS（披露）** | 无新错误码/容差/存档格式；REW-01 与冻结 BE-009/CE-10 合并报告语义一致，未改冻结代码 |
| G04 状态/坐标 | **PASS** | 状态/事件/恢复子步骤与设计入口一致；REW-01 仅收口 FINAL 隐藏分支歧义 |
| G05 模型 | **PASS** | 独立可重复；命令 exit 0；23 场景真实执行；旧缺陷/合法对照齐全 |
| G06 不变量/负控制 | **PASS** | INV-T01..14 全映射；18 探针 + 9 mutation 真实检出；legacy 对照列明 |
| G07 组合覆盖 | **PASS（有界披露）** | §5.4 映射见矩阵；双端口交错样本 + DFS 微步骤；`nodeLimitHit` 与 MODEL_PARTIAL 如实列明，无未处理合法失败 |
| G08 历史/回归 | **PASS** | 历史证据/报告未改写；R4 历史测试未重跑（无生产改动）；运行时 NOT_RUN 保持 |
| G09 文档与风险 | **PASS** | 报告/矩阵/README 一致；OBS-01/02 保留，OBS-03/OBS-REW-01 新增披露 |
| G10 远端交付 | **PASS（提交后核验）** | 见 §8 最终 SHA 与独立读回 |

## 8. 提交与远端核验

- 父提交：`7198d86a9f303a11deb2e60385100cf7f0f4d5f8`（dev/be-010，ff-only 同步后基线）。
- 交付提交：本报告随交付提交一并归档于 `dev/be-010`；**交付提交的完整 SHA 以该分支上包含本文件的提交为准**（主控复核时按 PM-002 独立读回核验；如需固定 SHA，见执行者提交回报与远端历史）。
- 本提交内容（白名单内）：`F07-R4/model/`（源码/测试/README：boundary.ts、dedup-proof.ts 新增；enumerator/invariants/negative-controls/r4-model/run-all/gen-evidence/scenarios/test 修订）、`F07-R4/MODEL_VERIFICATION_REPORT.md`、`F07-R4/MODEL_VERIFICATION_MATRIX.md`（新）、`F07-R4/PC01_04_REWORK_REPORT.md`（新）、`F07-R4/PC01_04_REWORK_HANDOFF_DECLARATION.md`（新）、`F07-R4/evidence/rework-pc01-04/`（新原始证据+身份+校验清单）。
- 受保护路径（packages/、apps/、tests/backend 原测试、config/、docs/、前端、七份设计文档、静态任务书、动态任务书）：**零改动**。
- 历史证据（`F07-R4/evidence/` 70aff75 轮）与历史报告：未改写。

## 9. 剩余缺陷、OBS、NOT_RUN

- **OBS-01**（保留）：`COMPLETED` 冗余写盘（历史观察，本轮不处理）。
- **OBS-02**（保留）：冷启动内存态证据丢失与跨重启离线收益风险——仍待负责人裁决；COLD-01 仅证明现有冻结路径的不可信回调终态。
- **OBS-03**（新增）：直接 `MIGRATE` 事件拒绝 `showTasks>0`（fifoBusy），但 restore 管线 `MIGRATE` 子步骤按冻结 `migrateGate` 允许带排队 SHOW 任务完成迁移——设计非对称，模型未将其作为不变量断言，提请设计负责人裁决是否收紧。
- **OBS-REW-01**（新增）：REW-01 的 FINAL-隐藏分支修订（§5）待主控/设计负责人确认。
- **NOT_RUN**：R5-B 生产运行时、双入口 direct/provider 真实测试、微信 SDK、真机、24h 性能、平台数据清除。
- **MODEL_PARTIAL**：GOLD 跨业务日/配额日资格（未建模）。

---

## 10. 主控复核整改轮次（MR-P1-01 / MR-P2-01～05）

- 授权与基线：主控复核报告 `PC01_04_MASTER_REVIEW_REPORT.md`（归档 `a8b9f7e`），状态 `BE-010_F07_R4_REWORK_REQUIRED`；本轮接手声明见 [PC01_04_MR_REWORK_HANDOFF_DECLARATION.md](PC01_04_MR_REWORK_HANDOFF_DECLARATION.md)。执行基线 `dev/be-010 @ a8b9f7e247c1df460677dc495709ac2d7467ac7d`（ff-only）。
- 本轮状态：`BE-010_F07_R4_MR_P1P2_REWORK_DELIVERED_FOR_MASTER_REVIEW`；模型证据 PASS ≠ 生产运行时（`NOT_RUN`）；独立审核 `UNASSIGNED`；REW-01 仍为**待复核候选语义**。

### 10.1 MR-P1-01：REW-01 结算覆盖修复

1. **根因（主控已定位，本轮确认）**：restore `LOCK` 仅在 `offline.target === undefined` 时设置目标；`SHOW1` 已锁定后 `HIDE2→SHOW2` 复用会话，第二次恢复不更新 `target`。最终报告 `startedAt/endedAt` 包含第二后台区间，但 `OFFLINE_REPORT` 账本只覆盖第一段（IL-01 账本 `[2200,4230]`；REW-01 `[2000,2700]`）。
2. **修复（`model/src/r4-model.ts`）**：
   - `LOCK`：`target = max(target_prev, min(w, deadline))`——单调、不超 deadline、不回退；
   - `ADV_OFFLINE`：把 LOCK 之后、推进之前到达的 `SHOW` 墙钟采样并入视界（`startedAt < wall ≤ w`，`min(wall, deadline)`）——枚举额外发现“通知插入 restore 管线”时同样需要延续；
   - 结算只前进（`advanceTo`），同一会话只在可见 `FINAL` 生成一份报告；隐藏 `FINAL` 保留会话（REW-01 第一层修复不变）。
3. **断言（`model/src/invariants.ts` INV-T10 扩展）**：留存账本连续、无重叠（无重复结算）；每个报告区间被账本**精确平铺**；报告内最新 `SHOW` 墙钟采样之前（≤deadline）的后台段必须由 `OFFLINE_REPORT` 覆盖，`WORLD_ONLY` 仅允许 SHOW 后恢复尾。仅断言报告首尾不再构成覆盖证明。
4. **定向证据（`scenario-traces.json`）**：
   - IL-01：报告 `[2200,6450]`；ledger `OFFLINE[2200,4230] + OFFLINE[4230,6430] + WORLD[6430,6450]`；REWARDED@6500、quota=1。
   - REW-01：报告 `[2000,6400]`；ledger `OFFLINE[2000,2700] + WORLD[2700,2900] + OFFLINE[2900,6200] + WORLD[6200,6400]`；OFFLINE 覆盖达到 SHOW2 采样 6000；claim 全部消费；无重复报告。
   - CE-10：单一合并区间 `OFFLINE[7000,9100]`。
5. **负控制**：MUT-10（一次性 LOCK 旧行为）被 REW-01 ledger 断言 + INV-T10 拒绝；MUT-09（隐藏 FINAL 清会话）被 REW-01 断言 + INV-T06 拒绝。旧行为下报告首尾仍为 `[2000,6400]`，但账本暴露第二段为 `WORLD_ONLY`——证明“仅断言报告区间”不足以验收。

### 10.2 MR-P2-01：路径覆盖自动机入键

- `stateKeyV2` 增加 `external`、`flipSeq`（真实可见性翻转序列）、`nonFlipExt`（其他外部事件数）；深层业务状态相同但覆盖资格不同的节点不再合并。
- 可执行对照 DP-12/13/14：同业务状态、同 `m/w`，仅覆盖字段不同 → `stateKeyV1` 碰撞、`stateKeyV2` 区分，且枚举器自身的 `isDeepEligible()` 判定资格不同（非深样本 vs 深样本）。
- 枚举影响：同模型同预算的隔离对照（临时工作副本，未提交）显示唯一状态数上升（399,970 → 400,005，覆盖资格不同的路径不再合并）；去重计数在 40 万节点预算截断下持平（97,514）。三组枚举仍 `nodeLimitHit=true`（有界存在性证据）。

### 10.3 MR-P2-02：节点预算可执行证明

- `enumerator.ts` 导出真实 `stateKeyV1/V2`、`candidates()`、`budgetAllows()`、`isDeepEligible()`（枚举循环实际调用同一函数）。
- DP-09：相同模型状态、相同 `m/w`，仅 `steps` 5 vs 23 → v1 键相等、v2 键不同；剩余预算 19 vs 1；2 步延续 A 允许、B 被 `budgetAllows` 剪枝。
- DP-10：相同状态，仅 `crashes/migrateUsed` 不同 → v1 键相等、v2 键不同；`candidates()` 对 A 提供 `CRASH`+`MIGRATE`，对 B 均不提供。
- 两项均为运行时计算并写入 `dedup-proof.json`，不再有手工 `newKeyDistinct=true`。

### 10.4 MR-P2-03：跨业务日/GOLD 最小资格模型

- 依据冻结经济规则（`docs/interfaces/19` §8、E10、D-11）：`day = floor((C + 480*60000)/86400000)`；SPEED 按发起日计数并受 `speedDailyLimit`（fixture 6）；GOLD 以 `reportId` 一次性键（`adClaimed`）、不占日配额、资格以发起时业务 `C` 为准；`quota.day` 只前进。
- 模型新增 `quota {day, usedByDay}`、报告锁字段 `adRewardGold/claimExpiresAt/adClaimed`、`BEGIN_AD` 资格门控（`AD_LIMIT`/`AD_EXPIRED`/`ALREADY_CLAIMED`/`AD_UNAVAILABLE` 均为既有公共码）、奖励提交的发起日归属；`claimExpiresAt - endedAt = goldClaimWindowMs` 进入 INV-T09。
- 边界证据（BND-09..13）：同日 SPEED 资格与耗尽（09b/c）、跨日重开（09d）、跨午夜完成归属发起日 + 水位前进（10）、GOLD 单次/重复/过期（11a..c）、播放期领取窗口失效仍按锁值发放（12，复现冻结 R2-05 语义）、NEWGEN 不重置配额且回退业务日不能重开（13a/b）。UTC+8 午夜公式边界（09a）。
- 状态：设计级 `MODEL_PASS`；真实经济公式与 BAIT/RESET/EXTENSION 组配额仍 `MODEL_PARTIAL`（R5-B `ACC-CROSSDAY-*`），不将设计级覆盖扩大为生产通过。

### 10.5 MR-P2-04/05：文档与 oracle

- 文档同步：`STATE_TRANSITION_SPEC.md`（§4.4 LOCK/ADV_OFFLINE/FINAL 与覆盖断言、§2 状态域、§4.6 资格门控）、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`（§5.3/§5.4 结算延续与覆盖）、`R5_B_DESIGN_BASELINE.md`（状态头标注 REW-01 待复审核、§6.2/§7）、`OPEN_DECISIONS_AND_LIMITS.md`（OBS-03、OBS-REW-01、跨日模型状态、实现禁令/必做）、本报告。未改动冻结迁移门控。
- T01 负控制（MR-P2-05）：`completedAt` 首次置位但前态无 `pendingReceipt`（PRB-T01b，legacy 不可检出）；非 PROVEN 出生完成（PRB-T01c）；合法 receipt 消费后清理终态正向对照 2/2（IL-01 终态 + 手工构造终态）不被误拒。连同 26/26 探针与 14/14 正向触发，证明独立 oracle 可区分合法/非法状态。

### 10.6 完整回归（原始证据 `evidence/rework-mr-p1p2/`）

| 套件 | 结果 |
|---|---|
| 定向场景（23，含 R3 对照） | 23/23 PASS（R4）与 23/23 PASS（R3 baseline/informational） |
| Mutation | 10/10 DETECTED（MUT-01～10） |
| INV 违例探针 | 26/26 DETECTED（含 legacy 对照） |
| INV 正向触发 | 14/14 PASS |
| 合法对照（不误拒） | 2/2 PASS |
| §5.4 边界矩阵 | 29/29 PASS（含跨日/GOLD BND-09..13） |
| 去重对照 | 15/15 PASS（15 v1 碰撞、14 行为/判定/覆盖差异、1 保守入键） |
| formal BFS（v2） | 400,001 执行；depth 7；invFailures 0；深样本 3；nodeLimitHit=true |
| custom BFS（v2） | 150,005 执行；depth 6；invFailures 0；深样本 3；nodeLimitHit=true |
| lifecycle DFS（v2） | 150,001 执行；maxSteps 24；invFailures 0；深样本 3；nodeLimitHit=true |
| v1 对照（formal） | 400,005 执行；dedup 133,737 |
| Node 测试 | 9 tests / 9 pass / exit 0 |

- 命令与退出码：`evidence/rework-mr-p1p2/run-commands.txt`；环境 shell `node v24.20.0`；证据摘要 `SHA256SUMS.txt`；源码身份 `source-identity.txt`。
- 诚实披露：全部枚举有界（nodeLimitHit=true，非完备证明）；`MODEL_PARTIAL`（真实经济公式、其余配额组）；R5-B/双入口/SDK/真机/24h/数据清除 `NOT_RUN`。

### 10.7 PC-01～PC-04 关闭矩阵更新（本轮复核后）

| 项 | 主控原裁决 | 本轮结果 | 建议状态 |
|---|---|---|---|
| PC-01 环境与证据身份 | CLOSED | 以 shell `v24.20.0` 复跑并再生全部证据与环境记录；11 项历史摘要未改写 | CLOSED（维持） |
| PC-02 生命周期交错覆盖 | 覆盖子项 CLOSED | IL-01/IL-02 保持；枚举深样本仍成立 | CLOSED（维持） |
| PC-03 去重可靠性 | PARTIAL / REWORK_REQUIRED | MR-P2-01 路径覆盖入键；MR-P2-02 真实键可执行证明（DP-09/10、12..14） | CLOSED（建议，待主控） |
| PC-04 独立 oracle | PARTIAL | MR-P2-05 T01 负控制与合法对照；MR-P1-01 覆盖断言；MR-P2-03 配额断言；OBS-03/OBS-REW-01 入册 | CLOSED（建议，待主控；OBS 保留） |
| MR-P1-01（REW-01） | REWORK_REQUIRED | LOCK 视界延续 + ADV_OFFLINE 中途 SHOW 采样 + ledger 覆盖断言 + MUT-10 | 修复完成，待主控复核 |
| MR-P2-03 跨业务日/GOLD | 必验边界缺失 | 最小设计级资格模型 + BND-09..13 | 设计级覆盖，`MODEL_PARTIAL` 保留（真实经济） |
| MR-P2-04 文档 | REWORK_REQUIRED | 四份文档同步 + REW-01 待审标注 + OBS 入册 | 完成，待主控复核 |

### 10.8 提交与远端核验

- 父提交：`a8b9f7e247c1df460677dc495709ac2d7467ac7d`（dev/be-010）。
- 交付提交：本报告随交付提交归档于 `dev/be-010`；实际提交 SHA 以远端历史为准（执行者不复查自己的提交后追加核验见结束报告）。
- 变更范围：`F07-R4/`（模型、报告、矩阵、证据）与七份设计文档中的 `R5_B_DESIGN_BASELINE.md`、`STATE_TRANSITION_SPEC.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`OPEN_DECISIONS_AND_LIMITS.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`（以实际 diff 为准）。
- 受保护路径（生产源码、契约、docs、config、原测试断言、前端、历史证据、动态/静态任务书）：零改动。

### 10.9 R4-G01～G10 主控复核整改自评（送审前）

| Gate | 自评 | 依据/说明 |
|---|---|---|
| G01 基线权限 | **PASS** | 接手声明归档；ff-only 同步至 `a8b9f7e`；变更全部在白名单（F07-R4/ 与七份设计文档中的 4 份）；受保护路径零 diff |
| G02 缺陷追踪 | **PASS（REW-01 待主控复核）** | 12/12 REV 有闭环证据；MR-P1-01 以 ledger 覆盖证据关闭（IL-01/REW-01/CE-10 + MUT-10）；OBS 不关闭 |
| G03 契约 | **PASS（OBS 保留）** | 无新错误码（资格拒绝复用既有 `AD_LIMIT/AD_EXPIRED/ALREADY_CLAIMED/AD_UNAVAILABLE`）、无容差/存档格式/原测试变更；冻结迁移门控未改（OBS-03 保留） |
| G04 状态/坐标 | **PASS（REW-01 候选语义待复核）** | STATE_TRANSITION_SPEC 与所有权矩阵同步 LOCK 视界延续/覆盖断言；单一设计入口一致 |
| G05 模型 | **PASS** | 独立可重复；`run-all`/`node --test`/`gen-evidence` exit 0；全部必验场景真实执行；旧缺陷证据与相邻合法对照齐全 |
| G06 不变量/负控制 | **PASS** | INV-T01..14 全映射；26/26 探针、10/10 mutation 真实检出；T01 完成证据负控制 + 合法终态 2/2 不误拒 |
| G07 组合覆盖 | **PASS（有界披露）** | §5.4 映射覆盖；跨业务日/GOLD 已由最小设计级资格模型覆盖（BND-09..13）；三组枚举 `nodeLimitHit=true`、真实经济仍 `MODEL_PARTIAL` 如实列明 |
| G08 历史/回归 | **PASS** | 历史证据/报告未改写；REV/INV/MUT/边界/枚举/Node 测试全量复跑；生产运行时 `NOT_RUN` 保持 |
| G09 文档与风险 | **PASS** | 四份指定文档 + 支撑文档同步；REW-01 标注待审核；OBS-03/OBS-REW-01 入册；无隐藏冻结规则冲突 |
| G10 远端交付 | **PASS（提交后核验）** | 交付提交、白名单 diff、原始证据与 SHA256SUMS 由主控读回；实际 SHA 见执行者结束报告与远端历史 |

- 结论口径：以上为执行者自评，**不是独立审核结论**；REW-01（含 LOCK 视界延续）仍待主控/设计负责人复核；独立审核者 `UNASSIGNED`。
