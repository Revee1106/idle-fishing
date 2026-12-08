# BE-010-R5-A2 · 原始 Gemini R4 独立审核证据恢复与探针复跑报告

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`
- **原始候选 SHA**：`1f45ee0294db8131a9160644ef4409f6498b8119`
- **复跑固定 SHA**：`1f45ee0294db8131a9160644ef4409f6498b8119`
- **原审核目录**：`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`（只读，未覆盖）
- **原审核工作区**：`E:\idle-fishing-review-be010-gemini-r4`（`HEAD=1f45ee0`，工作树干净，只读）
- **复跑独立工作树**：`E:\idle-fishing-r5a2-r4`（`git worktree add --detach 1f45ee0`，干净）
- **归档位置**：`evidence/gemini-r4-original/{original-materials,reproduction}/`

---

## 1. 原始材料完整性

| 项目 | 结果 |
|---|---|
| 原 `evidence/SHA256SUMS.txt` 条目数 | `61` |
| 归档副本复核 | `61/61 OK`（`sha256sum -c`，去 BOM 后） |
| 主体文件 | `REVIEW_REPORT.md`、`ISSUE_LIST.md`、`ISSUE_CLOSURE_MATRIX.md`、`TIME_EVIDENCE_CODE_REVIEW.md`、`INDEPENDENT_PROBE_REPORT.md`、`TEST_VERIFICATION.md`、`P3_MIGRATION_DISPOSITION.md`、`ACCEPTANCE_CHECKLIST.md`、`EVIDENCE_MANIFEST.md` 全部存在且哈希一致 |
| 探针与日志 | `probes/probe-r4-independent.test.mjs`、`probes/adapted-*`、`evidence/probe-r4-independent.test.log` 全部存在 |
| 原始候选 SHA | 审核工作区 `HEAD` 与报告候选一致（`1f45ee0`） |

原始材料整体复制到 `evidence/gemini-r4-original/original-materials/`，保留原目录结构与 `evidence/SHA256SUMS.txt`；**未修改**任何原始文件。

---

## 2. 原探针复跑

- 复跑脚本：`evidence/gemini-r4-original/reproduction/probe-r4-independent.path-adapted.test.mjs`
- 唯一适配：6 处 `file:///E:/idle-fishing-review-be010-gemini-r4/` → `file:///E:/idle-fishing-r5a2-r4/`；逐行差异见 `path-adaptation.diff`。**业务断言、场景、时钟推进、barrier 条件零修改**。
- 构建：固定工作树内用本机 `tsc` 构建 `contracts`、`game-core`、`game-config`；未改源码（`git status --porcelain` = 0）。
- 命令：`node --test probe-r4-independent.test.mjs`（Node `v24.20.0`），退出码 `1`。
- 首次环境准备失败日志（缺 `game-config/dist`）单独保留为 `probe-r4-independent.failed-first-attempt.log`，不计入业务结论。

### 2.1 结果对照

| 用例 | 原始 | 复跑 | 关键数字 |
|---|---|---|---|
| `IND-QA03`（7 场景双入口） | PASS | PASS | direct/provider 逐字段一致 |
| `IND-A1` | FAIL | FAIL | `actual=1700000021500` vs `expected=1700000024500`（3000ms） |
| `IND-A2` | FAIL | FAIL | `createdAt=1700000002000`、`now=1700000067100` → `AD_EXPIRED` |
| `IND-A3` | FAIL | FAIL | `createdAt=1700000000000`、`now=1700000065100` → `AD_EXPIRED` |
| `IND-A4` | FAIL | FAIL | `FAILED/AD_EXPIRED`、`now=1700000065100` |
| `IND-B1 direct` | FAIL | FAIL | `createdAt=1700000002000`、`cursor=1700000002000`、`now=1700000067600` |
| `IND-B1 provider` | FAIL | FAIL | 与 direct 一致 |
| `IND-B2` / `IND-C1` / `IND-C2` / `IND-D1` | PASS | PASS | 旧回调不可变、不可信不重解释、身份隔离均成立 |

汇总：`11 tests / 5 pass / 6 fail`，失败集合与关键数字与原始 `probe-r4-independent.test.log` 逐项一致。结构化结果见 `reproduction-summary.json`。

---

## 3. 原始材料中未在 A1 摘要出现的审视点

逐份比对后，A2 将以下点纳入设计：

1. `TIME_EVIDENCE_CODE_REVIEW.md` §3.1：`AdTimeEvidence` 自身（`active/suspended/away/anchors/version`）判定 `PASS`；失败集中在 `GameApplication` 集成点（`resetWorldAnchor`/`resumeAdTime` 未同刻、`OFFLINE_SETTLING` 尾段、自定义端口）。A2 的 `AUDIT-03` 修正了该报告"`adoptLoaded` PASS"的结论——同身份自定义端口路径仍会破坏业务坐标。
2. `ISSUE_LIST.md` QA-01 "额外业务后果"：即使延迟 `<60s`，窗口被暗中扣减、`completedAt` 偏大、`advanceConfirmedTo` 使游标跳跃。A2 的 `TIME_COORDINATE_PROOF.md` 将此归入 `INV-T04` 的 `δ` 偏移，并明确广告坐标严格取 `L`。
3. `INDEPENDENT_PROBE_REPORT.md`：`IND-B2`/`IND-C1`/`IND-C2`/`IND-D1` 证明事件版本、映射不可变、mono 重置清理成立；A2 的 `DESIGN-02` 直接以这些为"旧回调不可变、新广告可恢复"的验证。
4. `P3_MIGRATION_DISPOSITION.md`：运行中热切非正式路径；`MIGRATION_FAILED` 为正确定义守卫。A2 因此将 `AUDIT-02` 的验证放在**正式冷启动/恢复升级窗口**（`DP-A2-AUDIT02`），避免与 `BE10-OBS-A` 混淆。

---

## 4. 来源身份声明

- `original-materials/` = `GEMINI_ORIGINAL_REVIEW` 原样副本（含原哈希）。
- `reproduction/` = 本轮 `RERUN` 证据（适配副本、差异、日志、环境、摘要）。
- `evidence/design-probes-a1/` 与 `evidence/design-probes-a2/` = `NEW_DESIGN_PROBE`，**不是**原始独立探针，未冒充 `GEMINI_ORIGINAL_PROBE`。

---

## 5. 结论

原始独立证据门禁关闭；两项 P1 根因在原始探针与本轮复跑中一致复现；A1 新增审计项经 A2 独立红测完成处置。该结论进入 `DESIGN_REVIEW_RESPONSE.md` 与不变量矩阵。
