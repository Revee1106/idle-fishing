# BE-010-R5-A · 阶段推进记录（HOME A1 + 公司 A2）

- **当前阶段状态**：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`（F07 定点返工待审，**非 FROZEN**）
- **R5-A 整体证据门禁**：原 `BE-010_R5_A_EVIDENCE_BLOCKED` **已解除**（原探针复跑一致、`61/61` 哈希）
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 阶段时间线与交付核查

| 步骤 | 内容 | 状态 | 产物 / 证据 |
|---|---|---|---|
| 1 | 核验固定环境与基线（`HEAD`、`origin/dev/be-010`、`main`、参考 SHA、干净工作树、确认缺失公司电脑 Gemini R4 审核目录） | `DONE` | [baseline-check.log](evidence/design-probes-a1/baseline-check.log) |
| 2 | 原样归档任务书并独立提交推送至 `dev/be-010` | `DONE` | Commit `716352a31a8077c55466e4bf80c8cb39b8ad7dd0`（[TASK-A.md](TASK-A.md)、[TASK-A1-HOME.md](TASK-A1-HOME.md)） |
| 3 | 读取权威设计基线与核心生产源码（`application.ts`、`ad-time.ts`、`ad-reward.ts`、`ad-policy.ts`、`save-validation.ts`、`queue.ts`、`ports.ts` 等） | `DONE` | 完整行号级源码审计（见 `ROOT_CAUSE_ANALYSIS.md`、`TIME_MODEL_ANALYSIS.md`） |
| 4 | 在独立临时工作区（固定 R4 `1f45ee0`）编写并执行 `NEW_DESIGN_PROBE`（`8` 项：`1` 对照 PASS + `7` 红测 FAIL，真实退出码 `1`）后清理临时工作区 | `DONE` | [design-probes-a1.test.ts](evidence/design-probes-a1/design-probes-a1.test.ts)、[design-probes-a1.log](evidence/design-probes-a1/design-probes-a1.log)、[design-probes-a1.summary.json](evidence/design-probes-a1/design-probes-a1.summary.json) |
| 5 | 编写全套初步设计文档（§5–§11 全覆盖 + R5-A2 待办清单） | `DONE` | 10 份设计报告全部落盘（均明确标记 `PROVISIONAL`） |
| 6 | 原始 Gemini R4 审核材料读取（§2）与原 `probe-r4-independent.test.mjs` 复跑（§4） | `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` | 移交公司电脑 R5-A2（[R5_A2_PENDING_ITEMS.md](R5_A2_PENDING_ITEMS.md)） |
| 7 | 受保护范围检查、SHA-256 清单核验、提交并推送 R5-A1 交付至 `origin/dev/be-010` | `DONE` | 仅 `reports/backend/BE-010-R5/` 变更，零生产/测试/契约/配置改动 |

---

# R5-A2 · 阶段推进记录（公司电脑 Stage）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口，**非 FROZEN**）
- **原证据门禁**：`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` → **CLOSED**
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`

| 步骤 | 内容 | 状态 | 产物 / 证据 |
|---|---|---|---|
| 1 | 归档任务书 `TASK-A2.md` 并单独提交 | `DONE` | Commit `41f15b3`（仅 `TASK-A2.md`） |
| 2 | 核验原审核目录/工作区、候选 SHA、61 项证据摘要 | `DONE` | `evidence/gemini-r4-original/original-materials`（`61/61 OK`） |
| 3 | 独立固定 R4 工作树复跑原探针（仅路径适配） | `DONE` | `evidence/gemini-r4-original/reproduction/`（`11/5 pass/6 fail`） |
| 4 | A2 审计最小独立验证（AUDIT-02/03/04） | `DONE` | `evidence/design-probes-a2/`（`3/3 RED`） |
| 5 | 五项设计收口 `R5-DESIGN-01～05` | `DONE` | `TIME_COORDINATE_PROOF.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`DESIGN_REVIEW_RESPONSE.md`、`LIFECYCLE` §5–§7、`PROPOSED` §3 |
| 6 | 设计文档终校与验收方案更新 | `DONE` | 10 份原文档 + 4 份新增文档 |
| 7 | 受保护范围检查、提交并推送 | `DONE` | 任务书提交 `41f15b3`；A2 交付提交 `46dce77`；已推送 `origin/dev/be-010`（远端 `46dce77`）；仅 `reports/backend/BE-010-R5/`，零生产源码改动 |

---

# R5-A2 复审修订 · 定点推进记录

- **起点**：`85acf5e5d5ac878c070ff813aeb77af6dd16c05c`
- **状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（待冻结裁决）
- **任务书**：`TASK-A2-REVIEW-REWORK.md`

| 步骤 | 内容 | 状态 | 产物 |
|---|---|---|---|
| R1 | 归档复审任务书 | `DONE` | `TASK-A2-REVIEW-REWORK.md` |
| R2 | F01：补齐 40 个被 `*.log` 忽略的真实证据日志 | `DONE` | 提交 `b2e4c75`；远端克隆 61/61、8/8、6/6、A1 4/4（**文件哈希**；A2 探针实际 `3 tests / 0 pass / 3 fail`，预期 RED） |
| R3 | F02：`e0` 数学修订 | `DONE` | `TIME_COORDINATE_PROOF.md`、`PROPOSED_TIME_MODEL.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md` |
| R4 | F03：UNPROVEN 保留 R4 公开契约 | `DONE` | 同上 + `LIFECYCLE_TRANSITION_DESIGN.md` §6 |
| R5 | F04：责任算法细化（通知/出队采样、C<a/=a/>a、交错、报告窗口） | `DONE` | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` §5 |
| R6 | F05：清除文档冲突 | `DONE` | `LIFECYCLE` §3/§4、`INVARIANT` 重写、`PROPOSED` §3.2/3.3、`ACCEPTANCE` |
| R7 | F06：时间消费者统一矩阵 | `DONE` | `R5_B_DESIGN_BASELINE.md` §6 |
| R8 | 生成唯一设计入口与复审报告 | `DONE` | `R5_B_DESIGN_BASELINE.md`、`A2_REVIEW_REWORK_REPORT.md` |

---

# R5-A2-F07 · 定点设计返工记录

- **起点**：`3b006a39942c54fad2c9c9c6954625228fa15fc6`
- **状态**：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`

| 步骤 | 内容 | 状态 | 产物 |
|---|---|---|---|
| F07-01 | 清除 UNPROVEN 禁令，统一 R4 公开契约 | `DONE` | `LIFECYCLE` §6.1、`TIME_COORDINATE_PROOF` §4 |
| F07-02 | offline 复用 + AHEAD_UNEXPLAINED + 四采样点 + 12 场景 | `DONE` | `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX` §2/§3.1/§5 |
| F07-03 | 恢复期 `adClockNow` 仲裁 + 反例 + 伪代码 | `DONE` | `R5_B_DESIGN_BASELINE` §6.4 |
| F07-04 | BE-009 门禁与广告证据门禁分离 | `DONE` | `TIME_COORDINATE_PROOF` PF-1a/1b/PF-3 |
| F07-C | 全目录一致性检查 | `DONE` | `F07_REWORK_REPORT.md` §全目录 |
| F07-R | 复审报告、验收补充、清单刷新 | `DONE` | `F07_REWORK_REPORT.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN` §7、`EVIDENCE_MANIFEST` |

---

# F07-R2 · 第二轮定点修订

- **起点**：`9ee3ec57215fad7de98aab4c2a202f2a9794d7ce`

| 步骤 | 内容 | 状态 | 产物 |
|---|---|---|---|
| P1-01 | 三阶段交接、PENDING 生命周期、真实零 `b<=a`/`realCovered` | `DONE` | `BACKGROUND` §2/§5；`LIFECYCLE` §3/§5；`INV-T06` |
| P1-02 | `a` 不可证明唯一规则（wall fallback / CLOCK_ERROR） | `DONE` | `BACKGROUND` §2/§5.2 |
| P1-03 | `advanceLedger`/`basisLedger` 来源证明；数值不足 | `DONE` | `BACKGROUND` §5.2/§5.5 |
| P1-04 | 出生标记绑定 `createAdRequest` | `DONE` | `R5_B` §6.4.1 |
| P1-05 | `lineageProven` 跨世代；away 优先；EVIDENCE_LOST | `DONE` | `R5_B` §6.4.2/§6.4.3 |
| P2-01 | AHEAD 恢复不静默；保持冻结/诊断/PENDING | `DONE` | `BACKGROUND` §5.5；`R5_B` §7 |
| P2-02 | 证据表述修正（哈希 ≠ 测试） | `DONE` | `EVIDENCE_MANIFEST`/`REMOTE`/`PROGRESS`/`F07` |

---

# F07-R3 · 第三轮定点修订

- **起点**：`51d53c94cdf589cf3ca5fa58d13f7c3398c75106`

| 步骤 | 内容 | 状态 | 产物 |
|---|---|---|---|
| R3-P1-01 | 真实零 `b<=a`、`realCovered`；`start>b` 冻结；INV-T06 统一 | `DONE` | `BACKGROUND` §2/§4/§5；`LIFECYCLE`；`INVARIANT`；`DESIGN_REVIEW_RESPONSE` |
| R3-P2-01 | 冷启动确定裁决与显式限制 | `DONE` | `BACKGROUND` §5.7；`R5_B` §7 |
| R3-P2-02 | wall fallback 前跳边界 | `DONE` | `BACKGROUND` §5.8 |
| R3-ACC | 新增 ZERO/COVER/COLD/WALL 验收 | `DONE` | `IMPLEMENTATION_ACCEPTANCE_PLAN` §7 |
