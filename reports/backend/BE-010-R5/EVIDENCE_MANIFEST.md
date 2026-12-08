# BE-010-R5-A2 · 证据与交付物清单（设计收口）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（**非 FROZEN**）
- **整体 R5-A 门禁**：原 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` **已关闭**
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **任务书提交**：`TASK-A.md`/`TASK-A1-HOME.md` 归档于 `716352a`；`TASK-A2.md` 归档于 `41f15b3`
- **校验方式**：各证据子目录内 `SHA256SUMS.txt`；原始材料自带 `original-materials/evidence/SHA256SUMS.txt`（`61/61 OK`）

---

## 1. 设计与报告文档（`reports/backend/BE-010-R5/`）

| 路径 | 证据类型 | 字节数 | SHA-256 |
|---|---|---:|---|
| `TASK-A.md` | `TASK_ORIGINAL` | 13100 | `095d8c917ec47e932dacfe4bcb9c4bf2836ccfbbc0cacd5fecccdcb656ef1903` |
| `TASK-A1-HOME.md` | `TASK_SUPPLEMENT` | 7575 | `11fd0e6b9f55687cd40ff878552f0c9ee8d1145ea54e108e61c69e23bb5448ec` |
| `TASK-A2.md` | `TASK_ORIGINAL` | 9908 | `46509a38f2aeec1405732259451ede71dc75319e73c2355af7040e9e6a542a77` |
| `ROOT_CAUSE_ANALYSIS.md` | `DESIGN_DOC` | 19579 | `64942664e96080f5ec791a294b1d2232982e4c615eebbbb3a021e4d386a91408` |
| `TIME_MODEL_ANALYSIS.md` | `DESIGN_DOC` | 44866 | `ec6f035214325fe516630fb1ad71e40bcbecaa87faf446fe57d98be77ebf272e` |
| `LIFECYCLE_TRANSITION_DESIGN.md` | `DESIGN_DOC` | 25868 | `ed74cf817ec7d567415d44a4a16a0376c10937fe9e2b46ed4d9c284b17f4b235` |
| `PROPOSED_TIME_MODEL.md` | `DESIGN_DOC` | 16952 | `050a2cf8829872a20916f7052b6777c504f9609c2e1e1e6f4e061ee8475c6232` |
| `INVARIANT_VERIFICATION_MATRIX.md` | `DESIGN_DOC` | 13887 | `78651c89e23f4df897960f055d5328a7a39825fe7c2800357a49ad24346d6f44` |
| `IMPLEMENTATION_ACCEPTANCE_PLAN.md` | `DESIGN_DOC` | 15309 | `e9739fb0c4babc8e7c4de7897729c697b92a5c0418b75b42a4786c877f4c7114` |
| `DESIGN_ISSUE_REPORT.md` | `DESIGN_DOC` | 7504 | `c41cb15c7a61c97e9028931d4d33ee6a271886fa372709340ab30edbba637809` |
| `R5_A2_PENDING_ITEMS.md` | `DESIGN_DOC` | 3776 | `522deab105b38a47aa9fc20a6c051f0ac92358e43b5a4022884294f048150bde` |
| `PROGRESS.md` | `DESIGN_DOC` | 3667 | `1e7bb832e225004f7568bfbf1a14bd8e1fbb47f7495d8d0097c318318376614d` |
| `DESIGN_REVIEW_RESPONSE.md` | `DESIGN_DOC` | 17130 | `c4239ebbe25880fbdb445fd4fecf5a2e9a3827b808ea1535d2e8910ccdcbe2a3` |
| `ORIGINAL_PROBE_REPRODUCTION_REPORT.md` | `DESIGN_DOC` | 5153 | `ed185b3df942706cf196ec10bb66bddf8955e8818f91528cc9cd4fb7183ad28d` |
| `TIME_COORDINATE_PROOF.md` | `DESIGN_DOC` | 11234 | `90d9ab1d8740255ac4248d70b626dc3b3b4647bc4c9c51c76096c1f0907e56cb` |
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` | `DESIGN_DOC` | 11324 | `73953c30438d35dc16e8165f5d7460bd8d26ca05ad42c7a423983ae2820b843d` |

> `EVIDENCE_MANIFEST.md` 自身哈希随本文件更新变化，故不在此表内自引用。

---

## 2. 原始 Gemini R4 证据（`evidence/gemini-r4-original/`）

| 路径 | 证据类型 | 说明 |
|---|---|---|
| `original-materials/` | `GEMINI_ORIGINAL_REVIEW` | 原审核输出目录原样副本（含 9 份主体报告、`probes/`、`evidence/`、`SHA256SUMS.txt`） |
| `original-materials/evidence/SHA256SUMS.txt` | `ORIGINAL_HASH_MANIFEST` | 复核结果 `61/61 OK` |
| `reproduction/REPRODUCTION_REPORT.md` | `RERUN` | 环境、路径适配、结果对照 |
| `reproduction/probe-r4-independent.path-adapted.test.mjs` | `RERUN_PROBE` | 仅 6 处导入路径适配，断言不变 |
| `reproduction/path-adaptation.diff` | `RERUN_DIFF` | 逐行差异（仅路径） |
| `reproduction/probe-r4-independent.repro.log` | `RERUN_LOG` | `11 tests / 5 pass / 6 fail`，退出码 `1` |
| `reproduction/probe-r4-independent.failed-first-attempt.log` | `RERUN_ENV_FAILURE` | 缺 `game-config/dist` 的环境失败，不计入业务结果 |
| `reproduction/environment.log`、`reproduction-summary.json`、`reproduction/SHA256SUMS.txt` | `RERUN_ENV`/`RERUN_SUMMARY`/`HASH` | 固定工作树 SHA、Node 版本、构建命令、结构化结果 |

原始审核目录与工作区**零修改**；原始材料与复跑结果来源身份独立。

---

## 3. 设计级红测证据

| 路径 | 证据类型 | 结果 |
|---|---|---|
| `evidence/design-probes-a1/` | `NEW_DESIGN_PROBE` | 8 项：`1 pass / 7 fail`（`DP-CTRL-1` PASS；`A1..A4`、`B1` 双入口、`B2` RED） |
| `evidence/design-probes-a2/` | `NEW_DESIGN_PROBE` | 3 项：`0 pass / 3 fail`（`AUDIT-02/03/04` 全部 RED） |
| `evidence/design-probes-a2/README.md`、`design-probes-a2.test.ts`、`design-probes-a2.log`、`design-probes-a2.summary.json`、`SHA256SUMS.txt` | `NEW_DESIGN_PROBE` | 见目录内清单 |
| `evidence/design-probes-a1/SHA256SUMS.txt` | `A1_HASH` | A1 交付时的历史哈希清单；其中 4 个 A1 探针/日志条目复核仍为 `OK`（字节未变）。A1 设计文档已在 A2 更新，其当前哈希以本清单 §1 为准，**不修改 A1 清单**。 |

---

## 4. 证据来源身份声明

1. `GEMINI_ORIGINAL_REVIEW`：原审核方材料，未改一字。
2. `RERUN`：本轮在固定 R4 工作树对原探针的复跑，仅路径适配。
3. `NEW_DESIGN_PROBE`：本项目在固定 R4 源码上自行新增的设计级红测（A1、A2），**不冒充**原始独立探针。
4. 本轮未修改任何生产源码、公共契约、正式配置、BE-009 三槽协议、现有测试断言或前端。

---

## 5. 受保护范围核对

- `git status` 仅显示 `reports/backend/BE-010-R5/`（含 `evidence/`）变更。
- `packages/`、`config/`、`docs/`、`apps/`、`tests/`、`package.json` 无变更。
- A1 原始证据及日志（`evidence/design-probes-a1/`）字节未变。
