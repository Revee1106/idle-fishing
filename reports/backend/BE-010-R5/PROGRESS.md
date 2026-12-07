# BE-010-R5-A1 · 阶段推进记录（HOME Stage）

- **A1 阶段性交付状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`
- **R5-A 整体证据门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`（§2、§4 处于 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`）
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
