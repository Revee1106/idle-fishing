# BE-010-R5-A2-F07-R4 · PC-01～PC-04 主控复核整改接手声明

- 任务：`BE-010-R5-A2-F07-R4`（事件 `BE-010-F07-R4-PC01-04-MASTER-REVIEW-REWORK-01` 之后的整改轮次）。
- 声明时间：2026-12-10T16:16:26+08:00（UTC 2026-12-10T08:16:26Z）。
- 声明性质：执行者接手声明；不构成整改完成、独立审核或设计冻结。

## 1. 执行者身份披露

| 项 | 值 |
|---|---|
| 指定执行模型（负责人任命） | `DeepSeek 4.1 Flash 1017`（唯一设计整改执行者，角色自 `BE-010-F07-R4-START-AUTH-AND-ROLE-01` 延续） |
| 宿主 / 执行平台 | QoderCN（Qoder Desktop），Windows 10.0.19045，Git Bash（win32 x64） |
| 实际会话代理 | 当前 QoderCN 执行会话 |
| 会话 ID | `UNKNOWN`（会话内部无可核验标识） |
| 额度 / 剩余额度 | `UNKNOWN` |
| 真实模型路由自述证据 | `UNKNOWN`（会话内部无法独立核验后端路由；不得将宿主名称等同模型身份） |
| 执行 shell Node | `v24.20.0`（本声明时刻 `node --version` 实测；模型运行一律以该 shell 为准） |
| git | `git version 2.50.1.windows.1` |

## 2. 接手基线（实际实测）

- 本地仓库：`E:\idle-fishing-backend`（linked worktree，规范分支 `dev/be-010`）。
- 同步前本地 HEAD：`f61fcd72823d2a1fc83dc2a9cd5b954a7e74be4e`（工作区 clean、stash 0、ahead 0）。
- 同步操作：`git fetch origin --prune` → `git merge --ff-only origin/dev/be-010`；未使用 reset/rebase/force。
- 待快进提交仅 1 个：`a8b9f7e247c1df460677dc495709ac2d7467ac7d`（主控复核报告归档 + 动态任务书追加，仅 2 个 F07-R4/BE-010-R5 报告目录文件，+151 行）。
- 同步后本地 HEAD = 远端 HEAD = **`a8b9f7e247c1df460677dc495709ac2d7467ac7d`**（即主控归档 SHA）。
- 同步后核验：ahead=0、behind=0、staged=0、unstaged=0、untracked=0、stash=0、无未完成 Git 操作。
- 固定原始设计候选：`70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe`（存在且为当前 HEAD 祖先，未改写）。
- 上一轮整改交付候选：`f61fcd72823d2a1fc83dc2a9cd5b954a7e74be4e`（直接父 `7198d86a9f303a11deb2e60385100cf7f0f4d5f8`）。
- main 参考：`e91c378c6051a9a2974a8b537e51598c281bdb0d`（未改动、未合并）。

## 3. 授权与交接依据

- 主控复核裁决：`reports/backend/BE-010-R5/F07-R4/PC01_04_MASTER_REVIEW_REPORT.md`（归档于 `a8b9f7e`），状态 `BE-010_F07_R4_REWORK_REQUIRED`，整改项 MR-P1-01、MR-P2-01～05。
- 动态任务书：`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md` 2026-12-10 事件章节（归档于 `a8b9f7e`），授权边界：在原 PC-01～PC-04 定点整改授权及白名单内修复模型、验证器、报告/矩阵/状态规范/未决清单与新证据。
- 负责人 PM-002 §5 当次交接确认：本次任务由负责人侧按最新归档 SHA `a8b9f7e` 直接下达给本执行会话（任务文本含固定候选、主控、执行者与禁止范围）；已知未同步事项为 `NONE`（未收到任何撤销、缩权、角色或授权变更通知）。
- 独立审核者：`UNASSIGNED`（须负责人另行直接任命）。
- 未同步事项（已知范围）：`NONE`。

## 4. 文件所有权与写入范围

- 唯一写入范围（按 `TASK-F07-R4.md` §7/§8）：
  - `reports/backend/BE-010-R5/F07-R4/`：模型、报告、矩阵与本轮新证据（含本声明）；
  - 七份待审批设计文档（仅本轮必须时）：`R5_B_DESIGN_BASELINE.md`、`PROPOSED_TIME_MODEL.md`、`TIME_COORDINATE_PROOF.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`LIFECYCLE_TRANSITION_DESIGN.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`。
- 动态任务书 `TASK-A2-REVIEW-REWORK.md` 由 GPT-6.2 唯一维护，执行者不写入；静态任务书 `TASK-F07-R4.md` 不改写。
- 历史原始证据（`F07-R4/evidence/`、`F07-R4/evidence/rework-pc01-04/`）不覆盖、不改写；本轮新证据写入新目录。
- 受保护路径（生产源码、`packages/contracts/`、docs、config、根构建/锁文件、原测试断言、前端、其他任务文件）零改动。

## 5. 本轮整改范围（MR-P1-01 / MR-P2-01～05）

1. **MR-P1-01**：修复未完成 restore 被 HIDE 中断后、第二次 SHOW 恢复时 `offline.target` 未更新的 P1；target 单调且不超 deadline、不重复结算；保留冻结协议与 CE-10 合并语义；增加 ledger/报告覆盖范围断言；IL-01/REW-01 以结算覆盖证据验收，旧行为保留为负控制。
2. **MR-P2-01**：将深样本资格相关的路径覆盖状态（flipSeq/nonFlipExt/external）纳入去重键或等价的覆盖保留机制，并附可执行对照。
3. **MR-P2-02**：DP-09/10 改为使用枚举器实际 Node key 函数的可执行证明（v1 碰撞、v2 区分、steps/crashes/migrateUsed 对可选事件与剩余预算的影响）。
4. **MR-P2-03**：按冻结经济规则（业务日 UTC+8、quotaDay、GOLD reportId 一次性键）补充最小设计级资格模型，验证同日/跨日/边界时刻/单次与重复奖励/新世代隔离。
5. **MR-P2-04**：同步 `STATE_TRANSITION_SPEC.md`、`OPEN_DECISIONS_AND_LIMITS.md`、`MODEL_VERIFICATION_MATRIX.md`、`PC01_04_REWORK_REPORT.md`；REW-01 标注待审核；补入 OBS-03、OBS-REW-01；不改变冻结迁移门控。
6. **MR-P2-05**：新增 T01 负控制（completedAt 首次置位无前态 pendingReceipt、非 PROVEN 出生错误完成、合法 receipt 消费后终态不得误拒），证明独立 oracle 可区分合法/非法状态。
7. **完整回归**：REV-01～12、INV-T01～14 正向与违例、MUT-01～06、MUT-07～09（+新增负控制）、§5.4 必验边界、formal/custom BFS、lifecycle DFS、全部 Node 测试；重新生成原始证据与 SHA256SUMS；如实披露预算限制与 MODEL_PARTIAL。

## 6. 禁止事项（本轮不变）

- 禁止修改生产源码、公共契约、冻结规则、原测试断言、正式配置、前端、历史证据、动态/静态任务书验收标准。
- 禁止 R5-B 实施、设计/代码冻结、main 合并、创建 tag、BE-011/FE-004。
- 禁止将有界枚举表述为完备证明，禁止将模型 PASS 表述为生产运行时 PASS。
- 禁止由被测转换函数反向生成 oracle 预期。

## 7. 尚未完成事项

- MR-P1-01、MR-P2-01～05 实际整改：`NOT_STARTED`（本声明后开始）。
- 参考模型复跑、新证据、完整回归与 G01～G10 重新自评：`PENDING`。
- 独立审核者：`UNASSIGNED`。
- 生产运行时、平台/微信 SDK/真机/24h 性能：`NOT_RUN`。

## 8. 结束报告要素

- 当前状态：`BE-010_F07_R4_MR_P1P2_REWORK_IN_PROGRESS`（声明时点）。
- 实际远端 SHA：`dev/be-010 @ a8b9f7e247c1df460677dc495709ac2d7467ac7d`。
- 记录路径：本文件 + `PC01_04_REWORK_REPORT.md`（整改完成后追加）。
- 下一步门禁：完成整改 → 完整回归 → 提交 `dev/be-010` 并读回 → 停止并交 GPT-6.2 主控复核。
