# BE-010-R5-A2-F07-R4 · 模型验证矩阵（主控复核整改版 MR-P1-01/MR-P2）

- 状态：`BE-010_F07_R4_MR_P1P2_REWORK_MODEL_EVIDENCE`（参考模型证据；不是生产运行时 PASS、不是独审 PASS、不是冻结）
- 生效范围：本文件取代 70aff75 候选轮与 `rework-pc01-04` 轮的覆盖/负控制/去重叙述；历史文件保留其历史身份。
- 原始证据：`F07-R4/evidence/rework-mr-p1p2/`（本轮）；`F07-R4/evidence/rework-pc01-04/` 与 `F07-R4/evidence/`（历史，均未改写）。
- 执行环境：shell `node v24.20.0`（PC-01，宿主横幅 v24.22.1 ≠ 执行环境）。

## 1. REV-01～REV-12 回归矩阵

| REV | 定向场景（R4 正向 / R3 缺陷复现） | 模型证据 | 状态 |
|---|---|---|---|
| REV-01 | CE-01（showTask 不得以 showDone 抢权）；IL-01（第二次 SHOW 前的中断接管） | scenario-traces.json | `MODEL_PASS` |
| REV-02 | CE-02A（explained AHEAD 链）/ CE-02B（短后台不误冻结）；BND-06a/b（e0 非零不扭曲请求直线） | 同上 + boundary-matrix.json | `MODEL_PASS` |
| REV-03 | CE-03（a==undefined 起点=C，不得 max(C,wall)）；DP-03a（deadline 参与 LOCK 起点） | scenario-traces / dedup-proof | `MODEL_PASS` |
| REV-04 | CE-04（前台 EVIDENCE_LOST 有界终态 AD_ABANDONED） | scenario-traces | `MODEL_PASS` |
| REV-05 | CE-05（精确 C==w 首建）；COLD-01（未证明端口 CURSOR 出生无奖励） | scenario-traces | `MODEL_PASS` |
| REV-06 | CE-06（恢复门禁严格 w≥H）；BND-02a/b/c（H-1/H/H+1） | boundary-matrix | `MODEL_PASS` |
| REV-07 | CE-07（出队重采样，不复用不可变 claim wall） | scenario-traces | `MODEL_PASS` |
| REV-08 | CE-08（慢漂不放宽窗口）；BND-03a/b/c、BND-04a/b（窗口与 tol 边界） | boundary-matrix | `MODEL_PASS` |
| REV-09 | CE-09（createdAt 绑定入口采样）；DP-05（anchor.m/createdMono 进入行为） | dedup-proof | `MODEL_PASS` |
| REV-10 | CE-10（配对 SHOW/中断 restore 保持区间所有权，ledger 平铺断言）；IL-01/REW-01 第二后台区间 OFFLINE 结算覆盖（MR-P1-01）；MUT-09/MUT-10 旧行为被拒 | scenario-traces + negative-controls | `MODEL_PASS`（REW-01 为候选语义，见 §4，待主控/负责人复核） |
| REV-11 | CE-11（活动广告迁移 → MIGRATION_FAILED 守卫）；MUT-07 + PRB-T14b/c（绕过门控被拒） | negative-controls.json | `MODEL_PASS` |
| REV-12 | COLD-01（冷启动滞后 → BEGIN_AD 成功 → 不可信回调终态 FAILED/AD_TIME_UNVERIFIED、无 completedAt、无配额）；INV-T10 独立判据（含 ledger 覆盖） | scenario-traces | `MODEL_PASS` |

## 2. INV-T01～INV-T14 独立判定矩阵（PC-04）

| INV | 判定器实现（invariants.ts，独立重实现） | 违例探针（含 legacy 对照） | 正向触发 | 状态 |
|---|---|---|---|---|
| T01 | 窗口恒等；completedAt∈[createdAt,expiresAt] 且 ≤cursor；FRONT_LINEAR 直线严格等式（anchor.L+(m_r-anchor.m)）；AWAY_WALL 墙轴等式；失败态无 completedAt；**MR-P2-05：completedAt 首次置位必须发生在 PROVEN 出生且消费前态 pendingReceipt（缺失/未验证/不一致均拒绝）** | PRB-T01a（窗口外 completedAt）/ PRB-T01b（首次置位无前态 pendingReceipt，legacy 不可检出）/ PRB-T01c（非 PROVEN 出生完成） | CE-05 + 合法终态对照（2/2，不误拒已消费清理终态） | `MODEL_PASS` |
| T02 | cursor/highWater 单调；状态不回退 | PRB-T02 | CE-01 | `MODEL_PASS` |
| T03 | **强化：active 行必须与最后锚点同代（gen、L、m、w 全等）** | PRB-T03a（L 不符）/ PRB-T03b（仅 gen 不符，legacy 不可检出） | CE-05 | `MODEL_PASS` |
| T04 | AHEAD_UNEXPLAINED ⇒ FROZEN | PRB-T04 | CE-01 | `MODEL_PASS` |
| T05 | claim 版本唯一/样本安全 | PRB-T05 | CE-01 | `MODEL_PASS` |
| T06 | 隐藏区间责任：offline/未消费 claim/队列/restore；REW-01 修复后 DFS 深枚举 0 违例 | PRB-T06 + MUT-09（旧 FINAL 行为被 INV-T06 拒绝） | CE-01/IL-01/REW-01 | `MODEL_PASS` |
| T07 | SHOWING 需活跃所有权或冷启动例外 | PRB-T07 | CE-04 | `MODEL_PASS` |
| T08 | **强化：登记时刻从独立坐标重算映射（前端直线/away 墙轴本实现，不调用 mapReceipt）→ 双写错必被拒；注册映射不可改写；CURSOR 出生永不映射** | PRB-T08a（映射分歧，legacy 可检）/ PRB-T08b（receipt+pendingReceipt 同值双写错，legacy 不可检出）/ MUT-08 | CE-05/LC-04 | `MODEL_PASS` |
| T09 | 窗口恒等 expiresAt-createdAt=timeout；报告 claimExpiresAt-endedAt=goldClaimWindowMs | PRB-T09 | CE-05 | `MODEL_PASS` |
| T10 | offline 物理时间线 + report endedAt≤cursor（冻结 save-validation 口径）；**MR-P1-01：推进账本连续无重叠（无重复结算）；报告区间被账本精确平铺；隐藏段（至最新 SHOW 墙钟采样、≤deadline）必须由 OFFLINE_REPORT 覆盖（WORLD_ONLY 仅恢复尾）** | PRB-T10 + MUT-10（一次性 LOCK 旧行为被 INV-T10 拒绝） | CE-01/IL-01/REW-01/CE-10（ledger 覆盖断言） | `MODEL_PASS` |
| T11 | 出生标记与直线绑定 | PRB-T11 | CE-05 | `MODEL_PASS` |
| T12 | claim outcome 白名单 | PRB-T12 | CE-10 | `MODEL_PASS` |
| T13 | **强化：per-transition 单次发奖（Δrewarded≤1、Δcompleted=Δrewarded、Δgold+Δquota≤1、终态请求不得二次发奖、计数器与 targetKind 一致）；MR-P2-03：SPEED 奖励必须计入发起日 usedByDay、GOLD 奖励必须恰好翻转一个报告 adClaimed、日高水位不回退、SPEED 日计数不超配置上限** | PRB-T13a（REWARDED>COMPLETED）/ PRB-T13b（终态二次发奖）/ PRB-T13c（GOLD 未翻转报告领取）/ PRB-T13d（SPEED 未记发起日配额）/ PRB-T13e（日高水位回退） | LC-04/CE-05/LC-07 | `MODEL_PASS` |
| T14 | **强化：MIGRATED 转换必须满足迁移前态门控（可见、无 hideQueue、无未消费 claim、无 offline、无活动广告、restore 仅允许 MIGRATE 子步骤）；同时保留 FROZEN 冲突检查；冻结迁移门控未改动（OBS-03 保留）** | PRB-T14a（FROZEN 冲突）/ PRB-T14b（活动广告迁移，legacy 不可检出）/ PRB-T14c（隐藏+未消费 claim 迁移，legacy 不可检出）/ MUT-07 | MRG-01 | `MODEL_PASS` |

- 违例探针 26/26 检出；legacy 对照：T01b/T03b/T08b/T13b–e/T14b/T14c 为整改前判定器不可检出的新增能力（`negative-controls.json.probes[].legacyDetected`）。
- 正向触发 14/14 成立；合法对照 2/2 成立（`negative-controls.json.positives/legalControls`）。
- 跨业务日/GOLD：最小设计级资格模型已可执行（同日/跨日/边界时刻/单次与重复奖励/NEWGEN 隔离，`BND-09..13`）；真实经济公式与 BAIT/RESET/EXTENSION 组配额仍为 `MODEL_PARTIAL` → R5-B `ACC-CROSSDAY-*`。

## 3. §5.4 必验覆盖映射

| §5.4 要求 | 实际覆盖 | 证据 |
|---|---|---|
| ≥6 外部事件、≥4 次 HIDE/SHOW、≥2 其他外部事件、真实四次交错 | formal BFS 交错深样本（TICK×2+HIDE→SHOW→HIDE→SHOW，flipSeq=HSHS）；custom BFS 同型样本；DFS 生命周期样本 | enumeration.json（deepSamples，含逐事件 trace/flipSeq/nonFlipExternal） |
| 内部 enqueue/dequeue/restore 子步骤/IO 障碍/confirm/receipt 显式展开、restore 不原子化 | IL-01（formal，8 外部事件：BEGIN_AD/LAUNCH/HIDE×2/SHOW×2/RECEIPT/TICK；4 次真实翻转；restore 8 子步骤逐事件+中断窗口）；IL-02（custom 同型） | scenario-traces.json（IL-01/IL-02 逐事件 flip 标注） |
| 0/1/100/300/3000/59999/60000/60001/65000ms 关键点 | 0（CE-10/IL-02 同刻对）、100/150（LAUNCH/CE-04/CE-07）、1000（IL-01）、3000（CE-01 回滚）、59999/60000/60001（BND-03）、65000（TICK 增量/枚举） | boundary-matrix + scenario-traces |
| tol−1/=/tol+1 | BND-04a/b（前台轴 2000/2001）、BND-07a/b（away 轴 2000/2001）、BND-01a/b（在线门禁） | boundary-matrix |
| H−1/=/H+1 | BND-02a/b/c（恢复门禁严格 w≥H） | boundary-matrix |
| 正负初始偏差 e0 | BND-06a（e0=−500）、BND-06b（e0=−2500，业务 AHEAD 仍可解释且广告行保持纯净） | boundary-matrix |
| 单调重置 | CE-04（重置→broken→AD_ABANDONED）；枚举 CRASH/COLD_START 覆盖 | scenario-traces + enumeration |
| 看门狗 | BND-05a（due−1 NOT_DUE）/ BND-05b（due→AD_ABANDONED）；枚举 WATCHDOG 可达 | boundary-matrix |
| 成功/失败/不确定恢复与冷启动 | COLD-01（冷启动不可信回调终态）；枚举 RECOVER(VALID) 可达；BND-03c/04b/07b（拒绝路径） | scenario-traces + enumeration |
| 新世代/删除隔离 | GEN-01（NEWGEN 复位但不重发奖、已领报告保持）、DEL-01（DELETE 清空请求/claim，时间降 UN）；BND-13（NEWGEN 不重置日配额、回退业务日不能重开配额） | scenario-traces + boundary-matrix |
| 双入口 direct/provider | 模型层 formal/custom 两端口分别检验（IL-01/IL-02、COLD-01、BND-03/04）；真实入口仍 `R5-B NOT_RUN` | enumeration（双端口）+ scenario-traces |
| 跨业务日/GOLD 资格 | **已建模（最小设计级）**：业务日 UTC+8 边界（BND-09a）、同日 SPEED 日限（BND-09b/c）、跨日重开（BND-09d）、跨午夜完成归属发起日（BND-10）、GOLD 单次/重复/过期（BND-11a..c）、播放期领取窗口失效仍按锁值发放（BND-12）、NEWGEN 隔离（BND-13a/b）；真实经济公式与其余配额组仍 `MODEL_PARTIAL` | boundary-matrix + `RUNTIME_NOT_RUN`（R5-B ACC-CROSSDAY 映射） |
| 结算覆盖（MR-P1-01） | IL-01/REW-01/CE-10 报告区间被 ledger 精确平铺；第二后台区间由 OFFLINE_REPORT 覆盖、WORLD_ONLY 仅为 SHOW 后恢复尾；MUT-10 旧行为被 INV-T10 拒绝 | scenario-traces + negative-controls |
| 去重覆盖资格（MR-P2-01） | stateKey v2 含 flipSeq/nonFlipExt/external；DP-12..14 用枚举器 `isDeepEligible` 证明 v2 区分节点的覆盖资格不同 | dedup-proof.json |

- 有界枚举不是完备证明：formal/custom BFS 与 lifecycle DFS 均 `nodeLimitHit=true`；交错样本为存在性证明，不是全路径证明。
- 去重键影响：v2 加入路径覆盖自动机与配额状态后，同模型同预算的隔离对照显示唯一状态数上升（399,970 → 400,005），即覆盖资格不同的路径不再被合并；去重计数在 40 万节点预算截断下持平（97,514）。隔离对照为临时工作副本实验（未提交），正式证据以 DP-12..14 的可执行键断言为准；枚举仍为有界存在性证据。

## 4. REW-01（隐藏态 FINAL 责任缺口 + 中断续算结算覆盖）

- 发现方式：PC-02/PC-03 引入的 DFS 生命周期子模型（steps≥20）首轮即检出 `INV-T06: hidden with no offline / pending claim / queued hide`。
- 第一层（FINAL 隐藏分支）：最小轨迹 HIDE→DEQ_H（会话开启）→SHOW→DEQ_S→RESTORE_STEP×4→HIDE（区间 #2）→DEQ_H（复用会话）→RESTORE_STEP（FINAL 步）——原实现在隐藏态直接推报告并清空会话，隐藏区间 #2 失去责任所有者。修复：FINAL 步在 `!visible` 时保留会话，可见恢复时合并为一份非重叠报告（与 CE-10 冻结合并语义一致）；旧行为保留为 MUT-09，由 INV-T06 拒绝。
- 第二层（MR-P1-01 结算覆盖）：主控复核发现即使报告合并正确，旧 `LOCK` 只在首次设置 target，`SHOW2` 恢复不更新视界，导致第二段后台区间整段落入 `WORLD_ONLY`（REW-01 ledger `[2000,2700]`，其余 `[2700,6400]` 为 WORLD）。修复：
  1. `LOCK` 视界单调扩展 `max(target, min(w, deadline))`；
  2. `ADV_OFFLINE` 将 `LOCK` 后、推进前到达的 `SHOW` 采样并入视界（枚举发现的中途通知样本）；
  3. 新增 INV-T10 账本分区/报告平铺/OFFLINE 覆盖断言；IL-01/REW-01/CE-10 以 ledger 覆盖作为验收证据（不再只断言报告首尾）。
  修复后 REW-01 ledger：`OFFLINE[2000,2700] + WORLD[2700,2900] + OFFLINE[2900,6200] + WORLD[6200,6400]`；IL-01：`OFFLINE[2200,4230] + OFFLINE[4230,6430] + WORLD[6430,6450]`。
- 负控制：MUT-10（一次性 LOCK 旧行为）由 REW-01 断言 + INV-T10 双拒绝（报告区间看似正确、账本暴露第二段未结算）。MUT-09（隐藏 FINAL 清会话）由 REW-01 断言 + INV-T06 拒绝。
- 处置披露：REW-01 语义（含 LOCK 视界延续）为**候选修订**，待主控/设计负责人复核；不是冻结规则，回退路径为 MUT-09/MUT-10。

## 5. 状态口径

- 模型层：`MODEL_PASS`（设计级抽象参考模型；有界枚举非完备）。
- 历史证据：70aff75 轮原始日志/摘要保留，未改写。
- 生产运行时/平台/SDK/真机/24h 性能：`NOT_RUN`。
