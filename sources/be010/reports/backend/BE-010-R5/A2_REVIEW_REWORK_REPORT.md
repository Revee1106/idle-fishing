# BE-010-R5-A2 复审定点修订报告（F01～F06）

> **后续修订说明**：本文件记录 A2 复审轮（F01～F06）的历史处置。F07-R2 已进一步收紧：`C>a` 不能仅凭 `δ/e0` 数值解释，必须 `explainAhead` 来源链/报告；后台零时间/复用规则以 [R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md) 与 [BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md](BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md) 为准。

- **起点**：`85acf5e5d5ac878c070ff813aeb77af6dd16c05c`
- **最终状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（待设计冻结裁决）
- **唯一设计入口**：[R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md)
- **生产源码**：零修改（见 `PROGRESS.md` 与提交范围）

---

## F01 远端证据补齐

**根因**：仓库 `.gitignore` 含全局 `*.log`。A2 首次提交只 `git add` 了未被忽略的文件，导致 40 个真实日志未进入 Git 对象（原审核 33、repro 4、A2 红测 3）。

**处置**：

- **不修改 `.gitignore`、不修改全局 Git 配置**；对 40 个明确路径执行 `git add -f`。
- 文件全部取本地既有真实原件，未重新生成、未伪造。
- 提交前逐文件比对：`git cat-file blob :path` 的 SHA-256 == 本地文件 SHA-256，`40/40` 一致（BOM/CRLF/LF 原样保留）。
- 证据提交：`b2e4c75280e0363e95f1617bd361c4d8b56f25ad`。

**远端核验**（全新 `git clone --depth 1 --branch dev/be-010`，HEAD `b2e4c75`）：

| 清单 | 结果 |
|---|---|
| Gemini 原始 `evidence/SHA256SUMS.txt` | **61/61 OK** |
| reproduction `SHA256SUMS.txt` | **8/8 OK** |
| design-probes-a2 `SHA256SUMS.txt` | **6/6 文件哈希 OK**（这是证据文件校验，不是测试通过；A2 设计探针实际为 `3 tests / 0 pass / 3 fail`，预期 RED） |
| A1 原始证据（4 个探针/日志条目） | **4/4 OK**（A1 清单中的设计文档条目为 A1 历史快照，A2 更新后的哈希见 `EVIDENCE_MANIFEST.md`；A1 清单本身未改） |
| 远端 evidence 文件数 / `.log` 数 | `83 / 42` |

详见 [REMOTE_EVIDENCE_VERIFICATION.md](REMOTE_EVIDENCE_VERIFICATION.md)。

---

## F02 时间偏差数学修订

**问题**：PF-4 原式漏掉 `e0 = L0 - w0`，错误声称 `C - L(m) ≤ 2·tol` 无条件成立。

**修订**：

```
L(m) - w = e0 + (m - m0) - (w - w0) ∈ [e0 - tol, e0 + tol]
δ = C - L(m) ≤ 2·tol - e0
```

- **不把 `2·tol` 改为 `3·tol`，不扩大 `clockToleranceMs`**；`2·tol` 仅是 `e0=0` 的特例关系。
- **不声明固定全局上界**：`e0` 随基座携带；`project` 单步 `|Δe0|≤tol`，多步可累计；正式存档每次 `SHOW` 由 `adBasis`（`|e0|≤tol`）或精确 `C==w`（`e0=0`）重锚，不跨世代累计；自定义端口累计到 PF-1 不成立即降级。
- **投影不重绑 wall**：`resume/project` 的 `wall` 始终是真实采样，不写成 `logical`。
- **AHEAD_GAP 合法条件**：PF 可采纳；`δ` 可由已提交事务解释；全部广告消费者使用 `L`；`createdAt=L≤C`；不回滚 `C`、不重写报告。
- **降级条件**：仅 PF-1/PF-2 失败、数值越界、配置缺失；**不因 `δ/e0` 数值大而降级**。
- **职责分离**：广告墙钟交叉校验失败只影响**广告证据**；BE-009 允许的普通在线推进不额外阻断。

**更新文件**：`TIME_COORDINATE_PROOF.md`、`PROPOSED_TIME_MODEL.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`、`DESIGN_REVIEW_RESPONSE.md`、`TIME_MODEL_ANALYSIS.md`。

---

## F03 UNPROVEN 保留 R4 公开契约

**冲突**：A2 曾要求 UNPROVEN 直接拒绝广告创建，与 `tests/backend/be-010/r4-time-evidence.test.ts:358-381` 冲突。

**裁决执行**：保留冻结公开行为，**不新增错误码、不改 `BEGIN_AD` 语义、不改原测试**。

| 项 | UNPROVEN 行为 |
|---|---|
| 创建 | `BEGIN_AD` 成功；`CREATED→SHOWING`；`id/seq` 正常 |
| `createdAt` | `C` |
| `expiresAt` | `createdAt + requestTimeoutMs` |
| 接收 | 登记即固定 `AD_TIME_UNVERIFIED` |
| 终态 | `FAILED/AD_TIME_UNVERIFIED`；`completedAt` 不存在；无奖励/配额/流水 |
| 超时 | `C > expiresAt`（R4） |
| 看门狗 | `total+5000ms` 兜底；冻结时不写 |
| 恢复 | 只影响新广告；旧回调不重解释 |
| 下一条 | 旧终态后可再次 `BEGIN_AD` |

**更新文件**：`TIME_COORDINATE_PROOF.md` §5、`PROPOSED_TIME_MODEL.md` §3.2、`LIFECYCLE_TRANSITION_DESIGN.md` §6.3、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`（`ACC-UNPROVEN-01..06`）。

---

## F04 后台区间责任算法统一

**修订**（`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5）：

1. **通知/出队采样分离**：`onHide` 固定 `(sampledMono, sampledWall, a=sampledLogical, version)`；`a` 是普通 ONLINE 推进的**上限**。出队采样只用于建档/诊断，绝不作推进目标，避免把出队延迟或 65s 后台误算为前台。
2. **`C` 与 `a`**：`C<a` → `runAdvance(a)` 结算 `[C,a)`，会话从 `a` 起；`C=a` 直接起；`C>a` 不回滚、不重写报告，按"已提交报告/会话覆盖"或 `δ/e0` 解释；解释不了记 `AHEAD_UNEXPLAINED` 并报告设计冲突，不声称从 `C` 新会话覆盖 `[a,C]`。
3. **多事件交错**：以 SHOW1 是否已提交最终报告并发布 `RUNNING` 区分 bg1/前台/新 bg2；恢复中断复用旧 `offline`（BE-009 `LIFE-T01/T03`，`IND-B2`）；报告已提交后再 HIDE 必须新会话。
4. **最终报告窗口**：`R_end=final.cursorMs`、`a`、提交完成墙钟 `w_c`、`b`；`[R_end,a]`（可证明且 `a>R_end`）前台，`[a,b]` 后台；新会话 `startedAt=max(R_end,a)`；`report2.startedAt>=report1.endedAt`；同时断言 `offline.startedAt/deadline/settledUntil`、`acc/lostMs`、额度与金额，不以首尾相接代替收益证明。
5. **不扩大额度、不强制每次 HIDE 出新报告、不用 WORLD_ONLY 替代被跳区间**。

---

## F05 文档冲突清除

| 文件 | 清除内容 | 最终口径 |
|---|---|---|
| `LIFECYCLE_TRANSITION_DESIGN.md` | §3 L2 "版本过期可跳建档"；通知期 `NOOP` 暗示；#8/#9 新 `SHOW` 直接恢复；#10 下次 `SHOW` 发奖；`hideTask` 用 `sampleClock()` 推进 | 责任证据 + 通知 `a` 上限；`COMPLETED→REWARDED` 同一任务连续完成；仅报告覆盖/0ms 可跳过 |
| `INVARIANT_VERIFICATION_MATRIX.md` | A1 旧表与 A2 追加表并存、`C>L` 直接降级 vs AHEAD_GAP、版本跳过、PENDING 由队列证明 | **重写为唯一 T01～T14 表**；AHEAD_GAP 按 PF 可采纳性；版本仅 SHOW 仲裁；PENDING = 活跃责任 |
| `PROPOSED_TIME_MODEL.md` | `project(adBasis)>=cursor` / `projected>=cursor` 才建立 PF | 建立 PF 后按 `δ` 记录，不要求 `projected>=C` |
| `IMPLEMENTATION_ACCEPTANCE_PLAN.md` | "每个场景必须一份报告"、"游标追平实时钟"、`createdAt===trueLogical` 绝对化、UNPROVEN 拒绝广告 | 报告数量按场景（0ms 可零报告、恢复中断可合并）；有界推进；`δ/e0` 条件；UNPROVEN 保留 R4 |
| `TIME_MODEL_ANALYSIS.md` / `DESIGN_REVIEW_RESPONSE.md` | `2·tol` 无条件下界、`δ>2tol` 降级、物理原子事务 | `2·tol-e0` 关系；PF 可采纳性降级；两次独立提交 |

已作废规则清单见 [R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md) §14。

---

## F06 广告时间消费者一致性

统一矩阵见 [R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md) §6，覆盖：

`BEGIN_AD` 采样、`createAdRequest`、`createdAt`、`expiresAt`、`adCreatedMono`、`registerAdResult`、`mapReceipt`、`advanceConfirmedTo`、正常超时仲裁、`armAdWatchdog`、看门狗兜底、`completedAt`、`rewardAt`、`quotaDay`、GOLD 领取资格。

关键结论：

1. **超时不提前终止合法广告**：PF 下 `expiresAt=L(m_b)+timeout`，仲裁用 `L(m)`；`C` 的超前不参与。UNPROVEN 无合法广告，仍按 `C > expiresAt`。
2. **跨日/GOLD**：`quotaDay`、`usedByDay`、`report.claimExpiresAt` 用业务 `C`；广告窗口用 `L`；分别断言，不混用。
3. **SDK 延迟/异步提交**：`createdAt` 固定，延迟只消耗窗口（D-02）。
4. **两次独立物理提交**：`COMPLETED`、`REWARDED` 同一 FIFO 任务连续完成，不是单一原子事务；失败由冻结恢复协议裁决。

---

## 结论与剩余风险

- F01～F06 设计处置完成；未修改生产源码/契约/配置/原测试/BE-009。
- 余留实现风险：`e0/δ` 记录与累计、AHEAD_GAP 超时边界、UNPROVEN 兼容、`C>a` 的 `AHEAD_UNEXPLAINED` 分支、迁移门控，需 R5-B 以 `ACC-E0/EXP/UNPROVEN/CELL/INTERVAL/CROSSDAY/MIGRATE` 实测。
- 待设计冻结裁决；本阶段不实施 R5-B。
