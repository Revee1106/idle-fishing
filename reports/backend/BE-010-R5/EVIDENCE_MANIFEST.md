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
| `LIFECYCLE_TRANSITION_DESIGN.md` | `DESIGN_DOC` | 27753 | `8cbf5e61aef2f05e8388230b712254087865b88e6e6503445bb8cb8a3ea0f6c9` |
| `PROPOSED_TIME_MODEL.md` | `DESIGN_DOC` | 17722 | `beb3be20921c3205429d381e36c941e0b78a810318055baa2038e2210ef4149f` |
| `INVARIANT_VERIFICATION_MATRIX.md` | `DESIGN_DOC` | 7379 | `a253aa8dc788a5a0ba98c64fb2688bd2276fc6bbd7f2bf32fdaf61cf1d9415ec` |
| `IMPLEMENTATION_ACCEPTANCE_PLAN.md` | `DESIGN_DOC` | 20252 | `dafad7d473f30dc8dbc89353b793d21e1b14bdbd5299dd4f80d3ae8d04800cb7` |
| `DESIGN_ISSUE_REPORT.md` | `DESIGN_DOC` | 7504 | `c41cb15c7a61c97e9028931d4d33ee6a271886fa372709340ab30edbba637809` |
| `R5_A2_PENDING_ITEMS.md` | `DESIGN_DOC` | 3792 | `d765afb5ad679b6cedca6aca69e4d865ab21308c673916f0f3b790c6c619156c` |
| `PROGRESS.md` | `DESIGN_DOC` | 5897 | `f2e80d7586b00ac0241794fdb7c201ea89906a41df8f4a466e66efb4268642bc` |
| `DESIGN_REVIEW_RESPONSE.md` | `DESIGN_DOC` | 17872 | `053713d7780cbc97428b27adee80560d3fe10979bf722ec679796fc92c34e4e7` |
| `ORIGINAL_PROBE_REPRODUCTION_REPORT.md` | `DESIGN_DOC` | 5153 | `ed185b3df942706cf196ec10bb66bddf8955e8818f91528cc9cd4fb7183ad28d` |
| `TIME_COORDINATE_PROOF.md` | `DESIGN_DOC` | 15603 | `9306023a7fb3ae757c658194df993e0b958ec4519a5168a945172bdc2848089b` |
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` | `DESIGN_DOC` | 20728 | `63556f05365ae36ee477545caaedbb1a9f4d7862adcb983cd0f03bd1accd0447` |
| `TASK-A2-REVIEW-REWORK.md` | `TASK_REWORK` | 12082 | `c9cbfbf88cbf02c384e5aded944c9069ad4bb2c33bf9f858bfcf70b880e89a0a` |
| `A2_REVIEW_REWORK_REPORT.md` | `DESIGN_DOC` | 8128 | `0ca8443d7db25c763db8a40a3a336ea37947804b374ec61e2410bb2dc92b7d1b` |
| `R5_B_DESIGN_BASELINE.md` | `DESIGN_BASELINE` | 19885 | `e0b2407f19b1a49d618c49e9ddc8d42bcfe4ee823c1ea0081fb0b875b17a92c1` |
| `REMOTE_EVIDENCE_VERIFICATION.md` | `EVIDENCE_DOC` | 2963 | `5de7c7642493d8865fae616c3465604e2167d153dfc0c4dc09ed1f4413e57e40` |
| `F07_REWORK_REPORT.md` | `DESIGN_DOC` | 9939 | `b247c4aaf69b3c9fc605f556b93134196764b96c24dd4d78370d35c7228b9cb6` |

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
| `evidence/design-probes-a2/README.md`、`design-probes-a2.test.ts`、`design-probes-a2.log`、`design-probes-a2.summary.json`、`design-probes-a2.run2.log`、`baseline-check-a2.log`、`SHA256SUMS.txt` | `NEW_DESIGN_PROBE` | 见目录内清单（6/6 远端通过） |

> **F01 修订**：仓库 `.gitignore` 的 `*.log` 曾导致 40 个真实日志未进入 Git。现已对明确路径 `git add -f`（不改 `.gitignore`/全局配置），字节级一致；远端独立克隆核验：原 61/61、reproduction 8/8、design-probes-a2 6/6、A1 证据 4/4。详见 [REMOTE_EVIDENCE_VERIFICATION.md](REMOTE_EVIDENCE_VERIFICATION.md)。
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
