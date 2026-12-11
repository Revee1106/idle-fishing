# BE-010-R5-A2-F07-R4 · 最终交接报告（CP4，2026-12-11）

- **任务**：`BE-010-R5-A2-F07-R4`（规范分支 `dev/be-010`；不新建任务分支）。
- **报告性质**：设计执行者（DeepSeek 4.1 Flash 1017）的最终自验与交接材料；**不是独立审核报告、不是负责人 FINAL_PASS、不是设计/代码冻结、不是 R5-B 实施授权**。
- **最终候选状态**：`BE-010_F07_R4_DESIGN_READY_FOR_REVIEW`（候选，仅表示设计自验达到送审门禁；独立审核者 `UNASSIGNED`）。
- **权威入口**：[R5_B_DESIGN_BASELINE.md](../R5_B_DESIGN_BASELINE.md)。

---

## 1. 实际模型身份与额度

| 项 | 据实记录 |
|---|---|
| 指定模型 | DeepSeek 4.1 Flash 1017 |
| 执行宿主 | QoderCN / Qoder Desktop（Windows 10，Git Bash） |
| 底层实际模型身份 / 供应商路由 / 会话 ID | `UNKNOWN`（不可自证；由主控/负责人据平台记录核验） |
| 剩余额度 | `UNKNOWN`（不可获取） |
| 运行环境 | shell Node `v24.20.0`（win32 x64）；宿主横幅 `v24.22.1` **不是**执行环境 |
| 角色边界 | 设计及设计级参考模型执行者；不是独立审核者；Opus 5.5 因额度耗尽暂停，历史参与记录保留 |

## 2. 接手基线及 Git 提交历史

| 事件 | 提交 | 父提交 | 说明 |
|---|---|---|---|
| 主控交接确认归档 | `7eca5c0` | `0c224e8` | 负责人 `NONE` 确认（`BE-010-F07-R4-DEEPSEEK-HANDOFF-NONE-CONFIRMATION-01`） |
| CP0 | `ccc680e` | `7eca5c0` | 接手/证据恢复；独立工作区 `E:/idle-fishing-f07r4-ds` |
| CP1 | `0bd84c6` | `ccc680e` | MR2/MR3 根因与冻结约束分析 |
| CP2 | `9147b74` | `0bd84c6` | 冻结 target、RECOVERY_TAIL、身份/世代设计写入七份文档与矩阵 |
| CP3 | `ccf42de` | `9147b74` | 模型/oracle/场景/负控制/枚举 + 原始证据 |
| CP4 | 本文件所在提交 | `ccf42de` | 最终收口；实际远端 SHA 由推送后外部读回记录（文件不自引用） |

- 固定依赖（实际拉取核验）：设计候选 `0ddc4fa`；R4 源码 `5d380120`；BE-009 冻结 `03c64fc`；R3 候选 `71fd393`；Codex 归档 `6aac6a7`；主控复核 `990afa7`；接手基线 `7eca5c0`。
- 远端主分支 `main` 保持 `e91c378c`；未合并 main、未创建 tag。

## 3. Opus 已完成及未完成工作核验

- 远端 `OPUS_MR3_P1_01_RECOVERY_TAIL_DESIGN_PROPOSAL.md`：`NOT_FOUND`（`0c224e8`/`7eca5c0` 树均无）→ 无可确认的已推送检查点。
- 可访问的 5 个本地工作区（`E:/idle-fishing`、`-backend`、`-frontend`、`-r5a2-r4`、`-archive-fe003`）：全部 clean；无未跟踪、无 stash、无未推送提交、无悬空提交；悬空 blob 扫描无 `OPUS/MR3-P1-01/RECOVERY_TAIL` 内容。
- 家庭电脑其他位置：`NOT_RUN / UNKNOWN`；不推断 Opus 无本地成果；未覆盖/移动/删除任何既有材料。
- 结论：本轮无 Opus 材料可吸收；MR3-P1-01 由本轮独立完成。

## 4. MR2/MR3 问题矩阵

| ID | 冻结约束/根因 | 本轮设计 | 模型证据 | 负控制 | 状态 |
|---|---|---|---|---|---|
| MR2-P1-01 | `save-validation.ts:518-526` target 不可变；`advance.ts:25-30` 不越 target | 撤回单调 LOCK；首 SHOW 锁定；第二段 WORLD_ONLY | `MR2-TARGET`（target=8100；OFFLINE→8100；WORLD→17500）；`REW-01`、`IL-01` | MUT-10 | `DESIGN_CLOSED / MODEL_PASS / RUNTIME_NOT_RUN` |
| MR2-P1-02 | 新档仅由确认 DELETED 初始化；`engine/state.ts:43-90` | NEWGEN 前置删除；新 epoch 全清；同档世代变化不清；旧报告/旧回调不得对新档发奖 | `GEN-01`（旧 reportId GOLD → `AD_UNAVAILABLE`；旧回调 → `NO_SESSION`）、`MR2-SAMEGEN`、`BND-13a/b/c` | MUT-13/15 | 同上 |
| MR2-P1-03 | `application.ts:1349/1492-1508` 独立 `nextObjectSeq` | 身份序列分离；session/report 派生与 1:1；GOLD per report | `MR2-IDENTITY`、`LC-10B` | MUT-14 | 同上 |
| MR2-P2-01 | oracle 端点/截断不足 | T10 重写 + T15/T16；创建时源会话校验；分段覆盖 | 34 探针、16 正向、2 合法对照 | PRB-T10/T15/T16 | 同上 |
| MR3-P1-01 | `application.ts:1439-1454` BG 合成新 offline | `RECOVERY_TAIL(UNCERTAIN_ADOPTED)`；同进程 RECOVER 永不合成 | `MR3-UNCERTAIN`（1 报告/无 offline/奖励 0） | MUT-11 | 同上 |
| MR3-P2-01 | `application.ts:1445-1454` 无 offline 分支不推进不落盘 | `RECOVERY_TAIL(POST_FINAL_COMMITTED)`；SHOW 先 WORLD_ONLY 持久化 | `MR3-COMMITTED`（WORLD[1600,4900]） | MUT-12 | 同上 |

## 5. 原 12 REV 闭环矩阵

| REV | 证据 | 状态 |
|---|---|---|
| REV-01 | CE-01 / IL-01 | `DESIGN_CLOSED / MODEL_PASS / RUNTIME_NOT_RUN` |
| REV-02 | CE-02A/02B / BND-06 | 同上 |
| REV-03 | CE-03 / DP-03a | 同上 |
| REV-04 | CE-04 | 同上 |
| REV-05 | CE-05 / COLD-01 | 同上 |
| REV-06 | CE-06 / BND-02 | 同上 |
| REV-07 | CE-07 | 同上 |
| REV-08 | CE-08 / BND-03/04 | 同上 |
| REV-09 | CE-09 / DP-05 | 同上 |
| REV-10 | CE-10（TAIL 接管）、IL-01（target=4230）、REW-01（target=2700）、MR2-TARGET | 同上（语义按冻结 target 修订） |
| REV-11 | CE-11 / MUT-07 / PRB-T14 | 同上 |
| REV-12 | COLD-01 / 21 消费者矩阵 / INV 矩阵 | 同上 |

原 6 P1、6 P2、2 OBS（OBS-01/02）全部保留历史身份；OBS-REW-01 更新为与冻结 R4 行为一致；未因相邻修复删除任何历史缺陷记录。

## 6. INV-T01～T16 矩阵

| INV | 机制/证据 | 状态 |
|---|---|---|
| T01 | 完成证据联动（PRB-T01a/b/c；合法终态 2/2） | `CONDITIONAL_PROVEN`（R5-B 必测） |
| T02 | cursor/highWater 单调；tail 世界推进不重复 | `PROVEN`（模型） |
| T03 | active 与锚点同代（PRB-T03a/b） | `CONDITIONAL_PROVEN` |
| T04 | AHEAD_UNEXPLAINED ⇒ FROZEN | `CONDITIONAL_PROVEN` |
| T05 | claim 版本/样本/配对 | `PROVEN`（结构） |
| T06 | 隐藏责任：offline/claim/tail/FROZEN | `CONDITIONAL_PROVEN` |
| T07 | SHOWING 所有权/冷启动例外 | `CONDITIONAL_PROVEN` |
| T08 | 登记映射不可变（登记时刻独立重算） | `PROVEN` |
| T09 | 窗口/领取窗口恒等 | `CONDITIONAL_PROVEN` |
| T10 | 冻结 target/acc/lostMs/报告创建校验/分段覆盖 | `CONDITIONAL_PROVEN` |
| T11 | 出生标记与创建直线 | `IMPLEMENTATION_PENDING` |
| T12 | claim outcome `OWNED/ZERO/COVERED/TAIL` | `IMPLEMENTATION_PENDING` |
| T13 | 两次提交/单次发奖/配额归属/epoch 豁免 | `CONDITIONAL_PROVEN` |
| T14 | 迁移前态门控 | `CONDITIONAL_PROVEN` |
| **T15** | 身份唯一/世代隔离（新增） | `CONDITIONAL_PROVEN`（R5-B `ACC-IDENTITY/NEWGEN`） |
| **T16** | RECOVERY_TAIL（新增） | `CONDITIONAL_PROVEN`（R5-B `ACC-RECOVERY-TAIL`） |

原 14 项全部保留；T15/T16 为新增，不替代原口径。

## 7. RECOVERY_TAIL 统一设计

- **责任持有**：final 已物理确认但尚未建立合法 `RUNNING` 边界时，由内存态 `tail{reason,reportId?,originCursor,claimVersion?,persistedThrough}` 持有剩余区间责任。
- **reason**：`UNCERTAIN_ADOPTED`（同进程采纳 final 候选）、`POST_FINAL_COMMITTED`（正常提交后写盘窗口 HIDE）、`RECOVERY_ONLY`（恢复/过期 SHOW 任务的世界尾）。
- **建立**：`FINAL_IO` 成功/不确定落盘且 `!visible`；同进程 `RECOVER(VALID)` 且无 offline；可见无 offline 且 `wall>cursor` 的恢复/普通 SHOW。
- **推进**：下一次 SHOW 先 `WORLD_ONLY` 到 `max(cursor, worldTarget)` 并提交；HIDE 插入写盘窗口时提交成功后仍 `!visible` → 保留 tail；提交失败 → 冻结，`recoverSave` 重新裁决；重复 SHOW 取 max，不重复推进。
- **约束**：不建 offline、不分配额度、不发钓鱼/金币/XP、不出第二份报告；`tail` 不与 offline 共存。
- **终止**：仅“可见 + 世界尾已持久化 + `RUNNING` 建立”清除；其后新的 HIDE 才允许按冻结 `openOffline(C)` 建下一会话。
- **冷启动**：内存 tail 丢失；保留负责人已接受的冻结合成路径（不改三槽、不新增持久化字段、不宣称严格跨重启保证）。
- **模型证据**：`MR3-UNCERTAIN`、`MR3-COMMITTED`；MUT-11/12；INV-T16。tail 写盘窗口的真实异步时序为 `MODEL_PARTIAL` → `ACC-RECOVERY-TAIL-WINDOW-01..02`。

## 8. WORLD_ONLY 与 OFFLINE 责任设计

- 首次 SHOW 一次性锁定 `target=min(w,deadline)`；OFFLINE 只结算 `[startedAt, settledUntil]`，`settledUntil<=min(target,deadline)`。
- `target` 之后（含第二段隐藏区间）由 `WORLD_ONLY` 推进至本次 SHOW 采样：只推进世界，不产生个人收益；`lostMs=max(0,cursor-deadline)`。
- 报告 `[startedAt, endedAt]` = OFFLINE 前缀 + WORLD_ONLY 尾；一份会话一份报告；LIFE-T01/T03（`target=+6000`、第二次 SHOW `+15000`、`pausedMs=6000`、`endedAt=+15000`）原样成立。
- 旧候选“隐藏段必须 OFFLINE 覆盖”撤回；旧行为 MUT-10。

## 9. NEWGEN、报告身份与经济规则设计

- **NEWGEN**：必须以已确认 `DELETED` 为前置；新 epoch 清空 `reports/quota/usedByDay/rewards/nextSeq/nextObjectSeq/lastTerminalSeq/claims/request/session/tail`；旧 reportId/回调/watchdog 无效；同档 `CRASH` 不清配额/报告。
- **身份**：`nextObjectSeq` 独立原子递增；`session.id=epoch:offline:n`；`report.id=epoch:report:n` 由会话派生；session↔report 1:1；相邻无广告会话 id 不同；已确认报告不可覆盖/重复出具。
- **GOLD**：`reportId` 一次性键（`adClaimed`）；每份符合条件报告独立领取一次；重复领取拒绝；不占普通日配额；资格锁定发起时 `C`（D-11）。
- **SPEED**：按发起日 `usedByDay` 计数并受 `speedDailyLimit`；`quota.day` 只前进；跨午夜奖励归发起日。
- 真实经济公式与 BAIT/RESET/EXTENSION 组配额仍 `MODEL_PARTIAL`。

## 10. 伪代码与状态转换

- 详细算法：[STATE_TRANSITION_SPEC.md](STATE_TRANSITION_SPEC.md) §2 状态域、§3 事件域、§4.1–§4.12 转换、§4.4.1 RECOVERY_TAIL、§4.12 提交结果。
- 后台责任：[BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](../BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md) §3 `ensureOwnership`、§5.3 多事件交错、§5.4 最终报告窗口、§5.5 冷启动。
- 生命周期：[LIFECYCLE_TRANSITION_DESIGN.md](../LIFECYCLE_TRANSITION_DESIGN.md) §4 14 阶段矩阵、§7 失败出口。
- 时间坐标：[TIME_COORDINATE_PROOF.md](../TIME_COORDINATE_PROOF.md) PF-1a/1a-R/1b/3/5、§4.1 AHEAD_GAP。
- 模型实现：`model/src/r4-model.ts`（与规范一一对应的可执行参考模型）。

## 11. 独立 oracle 与负控制

- oracle：`model/src/invariants.ts`（独立重实现，不调用转换函数）；报告创建时从源会话独立校验；34/34 探针、16/16 正向、2/2 合法对照。
- mutation 15/15：MUT-01..06（R3 缺陷）、MUT-07（迁移绕过）、MUT-08（双写错）、MUT-09（隐藏 FINAL 清会话）、MUT-10（target 扩展）、MUT-11（恢复合成 offline）、MUT-12（跳过 WORLD 尾）、MUT-13（NEWGEN 继承）、MUT-14（复用对象序列）、MUT-15（同档清配额）。
- 证明 oracle 与模型非同一逻辑：探针构造独立状态/期望（legacy 对照、独立重算、分段推导），不调用转换函数求期望。

## 12. 模型运行原始证据

- 目录：`F07-R4/evidence/rework-mr2-mr3/`。
- 命令与退出码：`node src/run-all.ts` → 0；`node --test test/model.test.ts` → 0（9/9）；`node src/gen-evidence.ts` → 0。
- 结果：28 场景；mutation 15/15；探针 34/34；正向 16/16；合法对照 2/2；边界 30/30；去重 15/15；formal 400,002 执行/0 违例/depth 7；custom 150,005/0/depth 6；lifecycle 150,003/0/maxSteps 22；`nodeLimitHit=true`（有界非完备）。
- 摘要：`SHA256SUMS.txt`（11 项）；源码身份：`source-identity.txt`（git blob SHA-1）。

## 13. R4-G01～G10 验收矩阵

| Gate | 结论 | 实际证据 |
|---|---|---|
| G01 基线权限 | **PASS** | 交接确认 `7eca5c0`；固定 SHA 核验；白名单路径；`git diff 5d380120..HEAD -- packages config docs tests apps` 为空 |
| G02 缺陷追踪 | **PASS（设计/模型级）** | 12 REV + 6 MR 均有反例、修订、合法对照、oracle/证据；无未解决 P1/P2；OBS 保留 |
| G03 契约 | **PASS** | 无新错误码/规则/容差/存档格式；冻结 target/acc/身份按冻结源码；246/140 要求保留（运行时 `NOT_RUN`） |
| G04 状态/坐标 | **PASS** | 单一入口 + STATE §4 转换 + tail/提交结果 + 恢复/终态/迁移；可达性由模型/枚举证据 |
| G05 模型 | **PASS** | 独立可重复，三命令 exit 0；28 场景真实执行；旧缺陷 R3 基线/合法对照齐全 |
| G06 不变量/负控制 | **PASS** | T01..T16 映射；34 探针；15 mutation（≥5）；条件/运行时未验如实列明 |
| G07 组合覆盖 | **PASS（有界披露）** | 深度 7/6/22；HSHS 深样本 ×3/端口；微步骤/边界/统计；`nodeLimitHit=true`；无未处理合法失败 |
| G08 历史/回归计划 | **PASS（计划级）** | 历史证据原样；246/140/GATE 要求保留并映射 R5-B；历史与运行时 `NOT_RUN` 区分 |
| G09 文档与风险 | **PASS** | 入口/文档/模型/验收一致；OBS/限制/待裁决不隐藏；历史报告保留历史身份 |
| G10 远端交付 | **PASS（CP4 推送后核验）** | 候选完整 SHA、白名单 diff、原始证据与逐文件摘要读回；`GITHUB_SYNC_PENDING=NONE` |

## 14. 冻结兼容性证明

- BE-009 三槽协议、恢复/删除语义、公共契约、产品规则/数值、原测试、前端、根构建/锁文件：**零修改**（受保护路径 diff 为空）。
- 冻结语义逐项对齐：`save-validation.ts`（offline.timeline/target 不可变/报告字段）、`advance.ts`（不越 target/acc/lostMs）、`application.ts`（`startedAt=cursor`、零回拨恢复门禁、两次独立提交）、`engine/state.ts`（新档初始化）、LIFE-T01/T03。
- 未新增错误码/公共类型/存档字段；`recoveryTail`/`commit` 为设计层内存态，R5-B 实施仍需在 `ad-time.ts`/`application.ts` 内完成且不得改 `save-*.ts`。

## 15. OBS、MODEL_PARTIAL、NOT_RUN 与未决事项

- **OBS-01**：冗余 `COMPLETED→COMPLETED` 写盘（保留观察）。
- **OBS-02**：跨重启诊断/ledger 丢失；不改三槽协议；失败关闭仅限进程生命周期；被冻结区间可能由 BE-009 `synthesize` 重新计入或跳过（负责人已接受该特殊跨重启风险）。
- **OBS-03**：迁移队列非对称（保留待裁决，未改冻结门控）。
- **OBS-REW-01**：已更新为冻结 target 语义；旧 monotonic LOCK 仅作 MUT-10。
- **MODEL_PARTIAL**：tail WORLD_ONLY 写盘窗口的真实异步交错；真实经济公式/BAIT/RESET/EXTENSION 配额；`await` 微任务时序；删除确认 token 协议抽象（R5-B 必测）。
- **NOT_RUN**：R5-B、双入口真实入口、微信 SDK/时间采样、真机、24h 性能、平台数据清除、ISS-005、IF-012；`verify:be009` 246/246 与 `verify:be010` 140/140 本轮未重跑（无生产改动，要求保留）。

## 16. Git 提交与远端核验结果

- CP0 `ccc680e`（父 `7eca5c0`）、CP1 `0bd84c6`（父 `ccc680e`）、CP2 `9147b74`（父 `0bd84c6`）、CP3 `ccf42de`（父 `9147b74`）：均为单父正常提交，已推送 `dev/be-010` 并经 `git ls-remote` 读回一致。
- CP4 提交 SHA 由推送后的外部读回记录；文件不自引用。远端 `main`、`dev/be-009`、`dev/fe-003` 未变。
- CP4 后候选内硬化提交（`GEN-01` 旧回调/旧报告隔离 + `STATE §4.4.1` tail/广告/迁移措辞）：SHA 由推送后外部读回记录；全量模型/测试/证据已重跑，不影响 G01–G10 结论。最终候选以远端 `dev/be-010` 最新读回为准。
- 未 amend、未 rebase、未 force push、未创建 tag、未合并 main。

## 17. 尚未解决的设计问题

1. 跨重启严格保证：不在本轮范围；保持负责人已接受的限制与 `OPEN_DECISIONS` 披露。
2. tail WORLD_ONLY 写盘窗口的真实异步交错：设计规则已定义，模型为 `MODEL_PARTIAL`，R5-B 必测。
3. 真实经济公式与 BAIT/RESET/EXTENSION 配额：`MODEL_PARTIAL`。
4. 删除确认 token 协议：模型以“已确认 DELETE”抽象；R5-B 必须使用冻结协议。
5. 独立审核者 `UNASSIGNED`；最终缺陷关闭与门禁裁决由 GPT-6.2 主控复核，设计 READY 不等于 FINAL_PASS。
6. 历史报告（如 `PC01_04_REWORK_REPORT.md`）保留其历史文本与身份，不被改写；当前权威以本报告、`R5_B_DESIGN_BASELINE.md` 与本轮矩阵为准。

---

**停止声明**：本轮仅完成设计文档、设计级参考模型、模型测试与证据；未修改生产源码、BE-009 冻结代码/协议、公共契约、配置、原测试、前端或 main；未启动独立审核、R5-B、FE-004、设计/代码冻结、合并或 tag。完成后停止，等待 GPT-6.2 主控复核与负责人下一步授权。
