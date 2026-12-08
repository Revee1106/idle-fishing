# BE-010-R5-A2-F07 · 证据与交付物清单（设计返工，待审）

- **阶段状态**：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`（**非 FROZEN**）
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
| `TIME_MODEL_ANALYSIS.md` | `DESIGN_DOC` | 45002 | `2e732b69836dd252bf49d119e9135ce79c2d2a571799ebe97466bacc06c62034` |
| `LIFECYCLE_TRANSITION_DESIGN.md` | `DESIGN_DOC` | 28019 | `70cfea4fa29e90b294c4cb4afa4a66fe1c07c83da7a8d9fca917071aaf98a372` |
| `PROPOSED_TIME_MODEL.md` | `DESIGN_DOC` | 17722 | `beb3be20921c3205429d381e36c941e0b78a810318055baa2038e2210ef4149f` |
| `INVARIANT_VERIFICATION_MATRIX.md` | `DESIGN_DOC` | 9028 | `a58bcfadceb84d3a91d907957d760c57a83b3e9e6fe50bca5cd1538534bb0657` |
| `IMPLEMENTATION_ACCEPTANCE_PLAN.md` | `DESIGN_DOC` | 22328 | `d0bb05d45a5daa261b5e3ea87c77fc761f546fe093c5bb8548281cf4140d5030` |
| `DESIGN_ISSUE_REPORT.md` | `DESIGN_DOC` | 7504 | `c41cb15c7a61c97e9028931d4d33ee6a271886fa372709340ab30edbba637809` |
| `R5_A2_PENDING_ITEMS.md` | `DESIGN_DOC` | 3792 | `d765afb5ad679b6cedca6aca69e4d865ab21308c673916f0f3b790c6c619156c` |
| `PROGRESS.md` | `DESIGN_DOC` | 7447 | `19daaf294a352bdcd56a3b74e88864f1080ff30171397424747dc00572cd79fb` |
| `DESIGN_REVIEW_RESPONSE.md` | `DESIGN_DOC` | 17927 | `d81e00a34656b9e50de8970cb9de77c56d1657ee856d487ce38a5fc62027d74c` |
| `ORIGINAL_PROBE_REPRODUCTION_REPORT.md` | `DESIGN_DOC` | 5153 | `ed185b3df942706cf196ec10bb66bddf8955e8818f91528cc9cd4fb7183ad28d` |
| `TIME_COORDINATE_PROOF.md` | `DESIGN_DOC` | 16099 | `6de77ef507c90dded440fead3f5567b24afb6f2c618830a995d1f2e7378eadbf` |
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` | `DESIGN_DOC` | 30143 | `67a6465cf8d7a412ff4b45268a6240a0595df02d319236bf115bdfcd59d867e1` |
| `TASK-A2-REVIEW-REWORK.md` | `TASK_REWORK` | 12082 | `c9cbfbf88cbf02c384e5aded944c9069ad4bb2c33bf9f858bfcf70b880e89a0a` |
| `A2_REVIEW_REWORK_REPORT.md` | `DESIGN_DOC` | 8640 | `d7eb3863c4bb4f40daf3d34380022c76b2997dc8b66d064a55ff39608773011a` |
| `R5_B_DESIGN_BASELINE.md` | `DESIGN_BASELINE` | 24087 | `d7521b871843f569ca5dd43cf4d85e655ac1708bab3b75c8cff515a76643376f` |
| `REMOTE_EVIDENCE_VERIFICATION.md` | `EVIDENCE_DOC` | 3279 | `9f3f2e4f4d1ac23eba7f4421a7652a11b6099f38a414816d321f3d9ae944511d` |
| `F07_REWORK_REPORT.md` | `DESIGN_DOC` | 18039 | `02b0faa5b18f5d30e467169d336e2e077679b150db503f39cd412aac8dcd3acd` |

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
| `evidence/design-probes-a2/README.md`、`design-probes-a2.test.ts`、`design-probes-a2.log`、`design-probes-a2.summary.json`、`design-probes-a2.run2.log`、`baseline-check-a2.log`、`SHA256SUMS.txt` | `NEW_DESIGN_PROBE` | 见目录内清单（6 个**文件哈希**通过；测试实际为 `3 tests / 0 pass / 3 fail`，预期 RED） |

> **F01 修订**：仓库 `.gitignore` 的 `*.log` 曾导致 40 个真实日志未进入 Git。现已对明确路径 `git add -f`（不改 `.gitignore`/全局配置），字节级一致；远端独立克隆核验：原 61/61、reproduction 8/8、design-probes-a2 6/6、A1 证据 4/4（**均为文件哈希数量，不代表测试通过**）。A2 设计探针为 `3 tests / 0 pass / 3 fail`（预期 RED）；F07 当前为设计推演，尚无 F07 专项运行时绿测。详见 [REMOTE_EVIDENCE_VERIFICATION.md](REMOTE_EVIDENCE_VERIFICATION.md)。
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
