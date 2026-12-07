# BE-010-R5-A1 · 证据与交付物清单（PROVISIONAL）

- **阶段状态**：`BE-010_R5_A1_PROVISIONAL_DESIGN_READY`（初步设计，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED`
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **任务书归档提交 SHA**：`716352a31a8077c55466e4bf80c8cb39b8ad7dd0`
- **完整校验文件**：[SHA256SUMS.txt](evidence/design-probes-a1/SHA256SUMS.txt)

---

## 1. 已归档任务书与初步设计文档清单

| 路径 | 证据类型 (`EVIDENCE_TYPE`) | 字节数 | SHA-256 | 说明 |
|---|---|---:|---|---|
| `TASK-A.md` | `TASK_ORIGINAL` | 13100 | `095d8c917ec47e932dacfe4bcb9c4bf2836ccfbbc0cacd5fecccdcb656ef1903` | 原始 BE-010-R5-A 任务书原文（Commit `716352a`） |
| `TASK-A1-HOME.md` | `TASK_SUPPLEMENT` | 7575 | `11fd0e6b9f55687cd40ff878552f0c9ee8d1145ea54e108e61c69e23bb5448ec` | HOME 环境阶段性执行补充授权原文（Commit `716352a`） |
| `ROOT_CAUSE_ANALYSIS.md` | `PROVISIONAL_DESIGN_DOC` | 17491 | `34781fce070bac5e47e6db5694deded6067a7a4df1b0f95b7d2a0e7952413e03` | BE10-R4-QA-01 / QA-02 及 `R5-AUDIT-01..04` 根因分析（初步） |
| `TIME_MODEL_ANALYSIS.md` | `PROVISIONAL_DESIGN_DOC` | 41999 | `92f1b1e3b0e615ff91978994903c7fb490fd747a081c6c124b7966397bf702f9` | §5 全量 20 项时间量与 §6 全量 18 条路径审查（初步） |
| `LIFECYCLE_TRANSITION_DESIGN.md` | `PROVISIONAL_DESIGN_DOC` | 21662 | `fd646b061decd2fbbab5eb827d681eb6e4fcd703a917142e125d985ef5adcea7` | §7 8 维正交模型与 14 阶段 `HIDE` 转换矩阵（初步） |
| `PROPOSED_TIME_MODEL.md` | `PROVISIONAL_DESIGN_DOC` | 16342 | `1e0701795b8ab5fefecd2f96ed11614a9add996f8d87fff15831977f5414687c` | §8 方案 A/B/C 对比与推荐方案 B 规范（初步） |
| `INVARIANT_VERIFICATION_MATRIX.md` | `PROVISIONAL_DESIGN_DOC` | 11179 | `62948d8265fde73132fcaa6a705f3148cac78d20629d20957095261bebb7da29` | §9 `INV-T01～T10` 不变量设计证明矩阵（初步） |
| `IMPLEMENTATION_ACCEPTANCE_PLAN.md` | `PROVISIONAL_DESIGN_DOC` | 10526 | `664dbf57b14b9d1f5fa44f563799bc2487aa227ce3c628fb1db479e4e9bcc740` | §10/§11 R5-B 实施验收边界与回归/保护清单（初步） |
| `DESIGN_ISSUE_REPORT.md` | `PROVISIONAL_DESIGN_DOC` | 6289 | `740a941441480177fd1cff67a7f793750d814f8aa07fb61437be473679310dc6` | 阻断门禁 `R5-BLK-01`、P1 缺陷及审计衍生缺陷清单 |
| `R5_A2_PENDING_ITEMS.md` | `PROVISIONAL_DESIGN_DOC` | 9916 | `126333648b044d202d1551d4e9c8f7d3a35e8f261fa6365b65ad4d9ce06ee7b8` | 公司电脑 R5-A2 恢复清单与收口条件（8 项全覆盖） |
| `PROGRESS.md` | `PROVISIONAL_DESIGN_DOC` | 2227 | `ddcbdac2cc04371b9d912cf59de41a5ded74fca8e351d6753fde65dd2f8abcdc` | R5-A1 推进日志与双层门禁状态 |

---

## 2. 新增设计级红测证据清单（`NEW_DESIGN_PROBE`）

> 声明：下列探针与日志均为本阶段依据固定 R4 源码独立编写并在临时克隆上执行，证据类型严格标注为 `NEW_DESIGN_PROBE`，**绝不冒充 `GEMINI_ORIGINAL_PROBE`**。

| 路径 | 证据类型 (`EVIDENCE_TYPE`) | 字节数 | SHA-256 | 说明 |
|---|---|---:|---|---|
| `evidence/design-probes-a1/baseline-check.log` | `BASELINE_CHECK` | 613 | `a61df47dd75b9e7244a383b6b2cd48d46e9ae1b7cd2495b7ef728abcd4ec414a` | 固定基线 SHA、参考提交、干净状态及缺失审核目录核验日志 |
| `evidence/design-probes-a1/design-probes-a1.test.ts` | `NEW_DESIGN_PROBE` | 14024 | `78a08c2e99b6d83a9c50ee1f8fb36403c3455294a943e2126163312a2305b53d` | 8 项设计级红测脚本（`DP-CTRL-1`, `DP-A1..A4`, `DP-B1-direct/provider`, `DP-B2`） |
| `evidence/design-probes-a1/design-probes-a1.log` | `NEW_DESIGN_PROBE` | 14560 | `60166b2a5bc0cd137ecced278e859b8ab4afb7b47b34e084ad4098454a456ab6` | 独立临时工作区真实运行原始输出（`EXIT_CODE=1`, `1 pass / 7 fail`） |
| `evidence/design-probes-a1/design-probes-a1.summary.json` | `NEW_DESIGN_PROBE` | 12400 | `a10280e73485daec43d5f1071f3d8749b6f495c133b665ccb2add825a5921884` | 从真实日志提取的结构化测量结果汇总 |

---

## 3. 暂缓及缺失的原始独立审核证据（`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`）

以下材料位于公司电脑，家庭开发电脑不可访问，对应原任务书 `§2` 与 `§4` 门禁在 R5-A1 保持 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`：

- 缺失源目录：`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI\` 及 `E:\idle-fishing-review-be010-gemini-r4\`
- 缺失文件：`REVIEW_REPORT.md`、`ISSUE_LIST.md`、`ISSUE_CLOSURE_MATRIX.md`、`TIME_EVIDENCE_CODE_REVIEW.md`、`INDEPENDENT_PROBE_REPORT.md`、`TEST_VERIFICATION.md`、`P3_MIGRATION_DISPOSITION.md`、`ACCEPTANCE_CHECKLIST.md`、`EVIDENCE_MANIFEST.md`、`SHA256SUMS.txt`、`probes/probe-r4-independent.test.mjs`、`evidence/probe-r4-independent.test.log`
- 未复跑原探针：`IND-A1`、`IND-A2`、`IND-A3`、`IND-A4`、`IND-B1`（`direct`/`provider`）及原包内全部其他探针。
