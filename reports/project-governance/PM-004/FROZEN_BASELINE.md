# PM-004 正式冻结记录

> 本文件为 PM-004 机械冻结升格的正式冻结记录，依据固定 R1 审核候选的独立复审通过结论、负责人最终裁决与冻结授权及批准的机械升格白名单（TASK.md §13）建立。制度全仓生效以 `main` 实际包含本冻结提交并完成远端核验为准（PM-002 §4.5）。

## 1. 最终裁决与执行授权

- 项目负责人于 2026-12-14（Asia/Taipei，具体时分 UNKNOWN）作出 **`PM-004_FINAL_PASS`**：接受 `PM-004-R1_INDEPENDENT_REVIEW_PASS` 及主控预审结论；关闭 `PM-004-IR-01` 与 `PM-004-IR-OBS-01`～`03`；保留原审核历史、接手 SHA 勘误、全部 `NOT_RUN` 及已披露非阻断观察；不安排 R2。授权依据记录：[TASK.md §17](TASK.md) 事件 `PM-004-OWNER-FINAL-PASS-01`（单父提交 `af59cf7f12af35984d4c4ba53f288b29c46d6c9c`）。
- 同一裁决分别授权：①按已通过独审的机械升格白名单完成 PM-004 正式冻结及必要工程核验；②冻结核验通过后将 PM-004 合规冻结成果正常合并至 `main`，保留 `main` 已有新增任务指针及双方提交历史；③完成 GitHub 同步、独立远端读回及制度生效核验。并授权 GPT-6.2 主控完成最终裁决归档、冻结及合并任务书制定。
- 执行者：`DeepSeek 4.1 Flash 1017`（实际宿主登记 `DeepSeek-Flash`／内部键 dfmodel；Qoder CN Desktop 0.6.8；会话 `bbe44eec-f9fe-4e30-a7a2-6d73c2e25241`；「4.1/1017」子版本宿主未暴露 `UNKNOWN`；额度 `UNKNOWN`）。执行时远端 `docs/pm-004` HEAD 为 `32a7da6f529f58c3fcda6dcd1d7844b13d8ab67e`，未存在独立的主控冻结/合并任务书文件；执行者依据负责人明确授权（PM-002 §3 权限来源）与 TASK.md §13 已批准白名单执行，并在 [TASK.md §18](TASK.md) 如实记录该执行口径。负责人确认未同步关键治理变更 `NONE`。

## 2. 固定 Git 对象与冻结身份

| 对象 | Git 身份 |
| --- | --- |
| 唯一 R1 固定审核候选 | `8490c0fc482d15e302a58ea4a11422e6e6d05ebc`（`POLICY.md` blob `d6efad33c2a79241e9a4820d9ecfc0c1e2275fad`；候选 `TASK.md` blob `a2c6e0af8ff86ceef9de1fdfae7f1030138c4958`） |
| R1 独立复审原文 | [R1_INDEPENDENT_REVIEW_REPORT.md](R1_INDEPENDENT_REVIEW_REPORT.md)，blob `e5b018b16785cb0f7580b1c7288e99a17a20b9be`，裁决 `PM-004-R1_INDEPENDENT_REVIEW_PASS` |
| 固定复审交付及接手基线 | `32a7da6f529f58c3fcda6dcd1d7844b13d8ab67e` |
| 裁决归档提交 | `af59cf7f12af35984d4c4ba53f288b29c46d6c9c`（单父 `32a7da6f...`） |
| 规范正文（冻结态） | `POLICY.md`，状态行升格为 `状态展示：FROZEN`；逆转换（`FROZEN`→`CANDIDATE`）后与候选 blob `d6efad33...` 全文件逐字节一致（sha256 `adaebafeae50f11aabb60a67d00b718e2a767b7c638565327a0e9a03f06e8757`） |
| 冻结提交 | 通过 Git 历史定位（父 `af59cf7f...`）；本文件不自引用自身 SHA |
| 固定合并前 main | `cffdf148d2693914326aba8696452d2f55058572` |
| BE-010 暂停基线 | `3337c9303d2f4107d13264f8287f83fd6443ceda`（继续暂停，未恢复） |
| 原首轮独审报告（历史原件） | [INDEPENDENT_REVIEW_REPORT.md](INDEPENDENT_REVIEW_REPORT.md)，blob `ae6170eaee5414efa568a646096ac8ffa33a7b82`（保持原样） |

## 3. 机械升格差异白名单（实际执行）

仅以下差异获 §13 白名单授权并实际执行：

1. `POLICY.md` 唯一独立状态行 `状态展示：CANDIDATE` → `状态展示：FROZEN`；除此一处枚举值外正文逐字节一致（已逆转换核验）。
2. `TASK.md` 追加 §17（负责人裁决与授权）与 §18（冻结执行记录）；既有前缀零修改。
3. 新增本 `FROZEN_BASELINE.md`。

未修改：`main` 根导航/`PROJECT_CONTEXT.md`、`AGENTS.md`、PM-002 冻结协议、业务、测试、配置、契约、历史审核原件及其他任务材料；`docs/pm-004` 分支既有历史前缀不变；未创建 tag、未强推。

## 4. 必要工程核验（静态）

- 固定候选至冻结提交全量 diff 仅包含上述白名单项；`INDEPENDENT_REVIEW_REPORT.md`（blob `ae6170ea...`）与 `R1_INDEPENDENT_REVIEW_REPORT.md`（blob `e5b018b1...`）零修改。
- 逆转换字节一致性：通过（见 §2）。
- 合并前 `main`（`cffdf148...`）与 `docs/pm-004` 合并基为 `e91c378c6051a9a2974a8b537e51598c281bdb0d`；分支侧对合并基的全部差异仅位于 `reports/project-governance/PM-004/**`，不触及 `main` 较新的根导航、状态/计划/决策台账或其他任务指针；预期无冲突，实际合并结果以独立远端读回为准。
- 未执行游戏构建、业务回归或真机验证（`NOT_RUN`，与授权一致）。

## 5. 保留事项

- 原首轮独立审核 `PM-004_POLICY_INDEPENDENT_REVIEW_REWORK_REQUIRED` 历史裁决与原报告原件完整保留。
- 接手 SHA 勘误记录（真实 `d16a0ee72cec4411405792c83bb0e4b60f8c94b5`）保留；原报告未改写。
- `PM-004-R1_INDEPENDENT_REVIEW_REPORT.md §8` 所列全部 `NOT_RUN` 保留（未执行构建、业务回归、真机、全仓历史重审；模型额度 `UNKNOWN`）。
- `POLICY.md` 第 5 行良性文字冗余为非阻断观察，不返工。
- `ISS-005`、`O-2`～`O-9` 等其他历史未关闭事项不因本冻结核销。

## 6. 生效条件与后续门禁

- 依 `POLICY.md` 文首与 PM-002 §4.5：制度正式生效由独立审核、负责人裁决、本正式冻结记录及实际 `main` 包含冻结提交并完成远端核验共同决定；`main` 合并经负责人同一裁决另行明确授权（本记录 §1）。
- 合并须先复核当时分支祖先关系与拟合并全差异，保留 `main` 已有新增任务指针及双方提交历史；禁止未授权 tag、强推或覆盖较新 `main` 导航。合并与生效核验结果记录于 [TASK.md §19](TASK.md) 事件（`PM-004-MERGE-VERIFIED-01`）。
- 失败或无法证明零漂移时按 PM-002 §4.4 标记 `GITHUB_SYNC_PENDING` 并停止受影响操作。
