# BE-010-R5-A2-F07-R4 · 模型验证矩阵（MR2/MR3 整改轮，2026-12-11）

- 状态：`BE-010_F07_R4_MR2_MR3_MODEL_EVIDENCE`（参考模型证据；不是生产运行时 PASS、不是独审 PASS、不是冻结）。
- 生效范围：本文件取代 `rework-pc01-04` 与 `rework-mr-p1p2` 轮的覆盖/负控制/去重叙述；历史文件保留其历史身份。
- 原始证据：`F07-R4/evidence/rework-mr2-mr3/`（本轮）；其余 `evidence/` 子目录为历史，均未改写。
- 执行环境：shell `node v24.20.0`（宿主横幅 v24.22.1 ≠ 执行环境）。

## 1. REV-01～REV-12 回归矩阵

| REV | 定向场景（R4 正向 / R3 缺陷复现） | 模型证据 | 状态 |
|---|---|---|---|
| REV-01 | CE-01；IL-01（中断接管） | scenario-traces.json | `MODEL_PASS` |
| REV-02 | CE-02A/02B；BND-06a/b | scenario-traces + boundary-matrix | `MODEL_PASS` |
| REV-03 | CE-03；DP-03a | scenario-traces / dedup-proof | `MODEL_PASS` |
| REV-04 | CE-04（有界 AD_ABANDONED） | scenario-traces | `MODEL_PASS` |
| REV-05 | CE-05；COLD-01（CURSOR 无奖励） | scenario-traces | `MODEL_PASS` |
| REV-06 | CE-06；BND-02a/b/c | boundary-matrix | `MODEL_PASS` |
| REV-07 | CE-07（重采样） | scenario-traces | `MODEL_PASS` |
| REV-08 | CE-08；BND-03/04 | boundary-matrix | `MODEL_PASS` |
| REV-09 | CE-09；DP-05 | dedup-proof | `MODEL_PASS` |
| REV-10 | CE-10（配对/TAIL 接管）；IL-01（冻结 target + WORLD_ONLY 尾）；REW-01（隐藏 FINAL 保留会话）；MR2-TARGET；MUT-09/MUT-10 | scenario-traces + negative-controls | `MODEL_PASS`（冻结 target 语义） |
| REV-11 | CE-11；MUT-07；PRB-T14b/c | negative-controls | `MODEL_PASS` |
| REV-12 | COLD-01；INV-T10 独立判据；21 消费者矩阵（CONTRACT_TRACEABILITY） | scenario-traces | `MODEL_PASS` |

## 2. INV-T01～T16 独立判定矩阵

| INV | 判定器实现（invariants.ts，独立重实现） | 违例探针 | 正向触发 | 状态 |
|---|---|---|---|---|
| T01 | 窗口恒等；completedAt∈[createdAt,expiresAt] 且 ≤cursor；前台直线严格等式；away 墙轴等式；完成必须消费 PROVEN + 前态 pendingReceipt | PRB-T01a/b/c | CE-05 + 合法终态 2/2 | `MODEL_PASS` |
| T02 | cursor/highWater 单调（同 epoch）；tail 世界推进不重复 | PRB-T02 | CE-01 | `MODEL_PASS` |
| T03 | active 与最后锚点同代（gen+L/m/w） | PRB-T03a/b | CE-05 | `MODEL_PASS` |
| T04 | AHEAD_UNEXPLAINED ⇒ FROZEN | PRB-T04 | CE-01 | `MODEL_PASS` |
| T05 | claim 版本唯一/样本安全 | PRB-T05 | CE-01 | `MODEL_PASS` |
| T06 | 隐藏责任：offline / claim / tail / FROZEN；tail 只推进世界 | PRB-T06 + MUT-09 | CE-01/IL-01/REW-01 | `MODEL_PASS` |
| T07 | SHOWING 需活跃所有权或冷启动例外 | PRB-T07 | CE-04 | `MODEL_PASS` |
| T08 | 登记时刻独立重算映射；不可改写；CURSOR 永不映射 | PRB-T08a/b + MUT-08 | CE-05/LC-04 | `MODEL_PASS` |
| T09 | 窗口恒等；report claimExpiresAt-endedAt=goldClaimWindowMs | PRB-T09 | CE-05 | `MODEL_PASS` |
| T10 | **冻结 target**：write-once、不越 target、`settledUntil<=min(target,deadline)`、`acc` 等式、`lostMs` 口径；报告创建时源会话字段/acc 校验；留存账本 OFFLINE 前缀 + WORLD 尾分段平铺 | PRB-T10（target 变更 / 累计器不符 / 报告前缀不足）+ MUT-10 | CE-01/IL-01/REW-01/MR2-TARGET | `MODEL_PASS` |
| T11 | 出生标记与创建直线绑定 | PRB-T11 | CE-05 | `MODEL_PASS` |
| T12 | claim outcome 白名单（OWNED/ZERO/COVERED/TAIL） | PRB-T12 | CE-10 | `MODEL_PASS` |
| T13 | per-transition 单次发奖；GOLD 恰好翻转一个报告；SPEED 发起日归属；水位不回退；epoch 重置豁免 | PRB-T13a–e | LC-04/CE-05/LC-07 | `MODEL_PASS` |
| T14 | 迁移前态责任门控；冻结门控未改（OBS-03 保留） | PRB-T14a/b/c + MUT-07 | MRG-01 | `MODEL_PASS` |
| **T15（新增）** | report/session id 唯一且派生一致；`nextObjectSeq` 单调；同档世代变化不清配额/报告；新 epoch 不继承报告/配额/序列/奖励/广告状态 | PRB-T15a/b/c + MUT-13/14/15 | GEN-01/MR2-IDENTITY/MR2-SAMEGEN | `MODEL_PASS` |
| **T16（新增）** | tail 不与 offline 共存；hidden RUNNING 禁止；只以 WORLD_ONLY 推进；只在合法可见 RUNNING 边界清除（冷启动/DELETE/NEWGEN 例外）；绑定报告存在 | PRB-T16a/b/c + MUT-11/MUT-12 | MR3-UNCERTAIN/MR3-COMMITTED | `MODEL_PASS` |

- 违例探针 34/34 检出；正向触发 16/16；合法对照 2/2（`negative-controls.json`）。
- 跨业务日/GOLD：最小设计级资格模型可执行（BND-09..13）；真实经济公式/其余配额组仍 `MODEL_PARTIAL` → R5-B `ACC-CROSSDAY-*`。

## 3. §5.4 必验覆盖映射（MR2/MR3 增补）

| §5.4 要求 | 实际覆盖 | 证据 |
|---|---|---|
| ≥6 外部事件、H→S→H→S、≥2 其他外部事件 | formal/custom/lifecycle 各 3 个深样本（flipSeq=HSHS） | enumeration.json |
| restore 子步骤/提交窗口显式展开 | IL-01/REW-01/MR2-TARGET/MR3-UNCERTAIN/MR3-COMMITTED 逐事件含 FINAL_IO；lifecycle DFS 微步骤 | scenario-traces.json |
| 时间关键点 0/1/100/300/3000/59999/60000/60001/65000 | CE-10/IL-02（0）、IL-01（1000）、BND-03（59999/60000/60001）、TICK 65000 | boundary + scenarios |
| tol−1/=/+1；H−1/=/+1 | BND-01/02/04/07 | boundary-matrix |
| 正负 e0 | BND-06a/b | boundary-matrix |
| 单调重置/冷启动/成功失败不确定恢复 | CE-04/CE-08/COLD-01/MR2-SAMEGEN；枚举 CRASH/RECOVER/FINAL_IO 可达 | scenario + enumeration |
| 新世代/删除隔离 | GEN-01（DELETE→NEWGEN）、DEL-01、BND-13a/b/c | scenario + boundary |
| **target 不可变 + WORLD_ONLY 尾** | MR2-TARGET、LIFE-T01/T03 对照（REW-01）、IL-01 | scenario-traces |
| **RECOVERY_TAIL（UNCERTAIN/COMMITTED）** | MR3-UNCERTAIN、MR3-COMMITTED；MUT-11/MUT-12 | scenario + negative-controls |
| **身份唯一/GOLD 一次性键** | MR2-IDENTITY、GEN-01、BND-11；MUT-14 | scenario + boundary |
| 双入口 direct/provider | formal/custom 双端口；真实入口 `R5-B NOT_RUN` | enumeration + scenarios |
| 去重覆盖资格 | stateKey v2 含 flipSeq/nonFlipExt/external + tail/pendingFinal/nextObjectSeq；DP-12..14 | dedup-proof.json |

- 有界枚举不是完备证明：三组枚举均 `nodeLimitHit=true`；交错样本为存在性证明。
- v1 对照（同预算 formal）：executed=400,003、dedup=133,286、unique=399,998；v2 dedup=97,312、unique=400,006、`keySplitCount=12`。

## 4. MR2/MR3 专项矩阵

| 项 | 模型证据 | 负控制 | 状态 |
|---|---|---|---|
| MR2-P1-01 target 不可变 | MR2-TARGET（target=8100 不变；OFFLINE 至 8100；WORLD 至 17500）；REW-01（target=2700）；IL-01（target=4230） | MUT-10 | `MODEL_PASS`（冻结语义） |
| MR2-P1-02 NEWGEN 隔离 | GEN-01（新 epoch 清空 reports/quota/rewards/序列；旧 `reportId` GOLD 领取与旧回调均被拒）；MR2-SAMEGEN（CRASH 不清）；BND-13a/b/c | MUT-13/MUT-15 | `MODEL_PASS` |
| MR2-P1-03 身份唯一 | MR2-IDENTITY（`1:offline:1→1:report:1`、`1:offline:2→1:report:2`、nextObjectSeq=3）；LC-10B | MUT-14 | `MODEL_PASS` |
| MR2-P2-01 oracle 覆盖 | INV-T10/T15/T16 重写/新增；34 探针；报告创建时源会话校验 | PRB-T10/T15/T16 | `MODEL_PASS` |
| MR3-P1-01 UNCERTAIN 后台恢复 | MR3-UNCERTAIN（1 报告、无 offline/奖励、nextObjectSeq=2、WORLD[13500,27200]） | MUT-11 | `MODEL_PASS` |
| MR3-P2-01 正常 COMMITTED 尾 | MR3-COMMITTED（WORLD[1600,4900]、无第二报告/会话） | MUT-12 | `MODEL_PASS` |

## 5. 状态口径

- 模型层：`MODEL_PASS`（设计级抽象参考模型；有界枚举非完备）。
- 历史证据：70aff75 / PC-01～04 / MR-P1P2 / Codex 轮原始日志与摘要保留，未改写。
- 生产运行时/平台/SDK/真机/24h 性能：`NOT_RUN`。
