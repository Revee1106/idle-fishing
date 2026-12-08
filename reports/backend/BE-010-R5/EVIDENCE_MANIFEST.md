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
| `TIME_MODEL_ANALYSIS.md` | `DESIGN_DOC` | 44955 | `7a722630219e958400986d740b6413c5afbc09bcea25022cdb445b27455ab7ab` |
| `LIFECYCLE_TRANSITION_DESIGN.md` | `DESIGN_DOC` | 26322 | `c450272523c9b45d0a95d48c8f18523ef9da99a51d9d7f41d6c6a288393ca1b8` |
| `PROPOSED_TIME_MODEL.md` | `DESIGN_DOC` | 17412 | `872421cd8cb31ced2517b905e947b23acb07b3b6c1212a2640575fc744a5b42d` |
| `INVARIANT_VERIFICATION_MATRIX.md` | `DESIGN_DOC` | 6114 | `c3b058e7f0b70be7774a63c209adc2127a9e5ed86686fec142da10882cd641a8` |
| `IMPLEMENTATION_ACCEPTANCE_PLAN.md` | `DESIGN_DOC` | 18387 | `f5fe05b195598f277f74f438a301891d378c26dace9e9e32039db0f0def0b7a2` |
| `DESIGN_ISSUE_REPORT.md` | `DESIGN_DOC` | 7504 | `c41cb15c7a61c97e9028931d4d33ee6a271886fa372709340ab30edbba637809` |
| `R5_A2_PENDING_ITEMS.md` | `DESIGN_DOC` | 3780 | `17289aee4399f8b426f29e0b51823d20c869787205f9a486e5bdd0b1f531de14` |
| `PROGRESS.md` | `DESIGN_DOC` | 4952 | `ed6aed89602b5f13840ccffae85481d8a83140d97910720b287596b0ae1f41be` |
| `DESIGN_REVIEW_RESPONSE.md` | `DESIGN_DOC` | 17824 | `d42b865c09824b9fe4a0f13d79f7ff1b6f420815922fe32716bcf23af462220a` |
| `ORIGINAL_PROBE_REPRODUCTION_REPORT.md` | `DESIGN_DOC` | 5153 | `ed185b3df942706cf196ec10bb66bddf8955e8818f91528cc9cd4fb7183ad28d` |
| `TIME_COORDINATE_PROOF.md` | `DESIGN_DOC` | 14018 | `ed098e44119907ae881623f79cb4e164c4b747638c005d4d262ec262f0a84857` |
| `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md` | `DESIGN_DOC` | 15227 | `05874e90b2bb2215b75a6a79febf34a66baaac5db3c88ef5ac6c49a0214ba4e6` |
| `TASK-A2-REVIEW-REWORK.md` | `TASK_REWORK` | 12082 | `c9cbfbf88cbf02c384e5aded944c9069ad4bb2c33bf9f858bfcf70b880e89a0a` |
| `A2_REVIEW_REWORK_REPORT.md` | `DESIGN_DOC` | 8128 | `0ca8443d7db25c763db8a40a3a336ea37947804b374ec61e2410bb2dc92b7d1b` |
| `R5_B_DESIGN_BASELINE.md` | `DESIGN_BASELINE` | 13766 | `5b2368fab8d8a0697728b221f8c58a2bff901e0eddc8c3539aae74a51024f587` |
| `REMOTE_EVIDENCE_VERIFICATION.md` | `EVIDENCE_DOC` | 2963 | `5de7c7642493d8865fae616c3465604e2167d153dfc0c4dc09ed1f4413e57e40` |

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
