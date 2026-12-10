# BE-010-R5-A2-F07-R4 · PC-01～PC-04 定点整改接手声明

- 任务：`BE-010-R5-A2-F07-R4`（PC-01～PC-04 定点补证整改轮次）。
- 声明时间：2026-12-10T14:21:33+08:00（UTC 2026-12-10T06:21:33Z）。
- 声明性质：执行者接手声明；不构成整改完成、独立审核或设计冻结。

## 1. 执行者身份披露

| 项 | 值 |
|---|---|
| 指定执行模型（负责人任命） | `DeepSeek 4.1 Flash 1017`（唯一设计整改执行者，角色自 `BE-010-F07-R4-START-AUTH-AND-ROLE-01` 延续并经 `BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01` 确认） |
| 宿主 / 执行平台 | QoderCN（Qoder Desktop），Windows 10.0.19045，Git Bash（win32 x64） |
| 实际会话代理 | 当前 QoderCN 执行会话 |
| 会话 ID | `UNKNOWN`（会话内部无可核验标识） |
| 额度 / 剩余额度 | `UNKNOWN` |
| 真实模型路由自述证据 | `UNKNOWN`（会话内部无法独立核验后端路由；不得将宿主名称等同模型身份） |
| 执行 shell Node | `v24.20.0`（本声明时刻 `node --version` 实测；模型运行一律以该 shell 为准，见 PC-01） |

## 2. 接手基线（实际实测）

- 本地仓库：`E:\idle-fishing-backend`（linked worktree，规范分支 `dev/be-010`）。
- 同步前本地 HEAD：`16ee500776452fc7082ac6d8c2d458736746f7df`（工作区 clean、stash 0）。
- 同步操作：`git fetch origin --prune` → 按最终同步基线事件要求，用 `git merge --ff-only origin/dev/be-010` 严格快进；未使用 reset/rebase/force。
- 待快进提交（全部为本任务治理记录追加，仅 `TASK-A2-REVIEW-REWORK.md`，合计 +53 行无删除）：
  - `14c1a3d`（定点整改授权 `BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01`）
  - `46e76e7`（主控接手确认 `BE-010-F07-R4-PC01-04-MASTER-HANDOFF-ACCEPTED-01`）
  - `dda3fcd`（本地快进目标补充 `...-HANDOFF-SYNC-TARGET-CORRECTION-01`）
  - `7198d86`（最终接手同步基线 `BE-010-F07-R4-FINAL-HANDOFF-SYNC-BASELINE-01`）
- 同步后本地 HEAD = 远端 HEAD = **`7198d86a9f303a11deb2e60385100cf7f0f4d5f8`**。
- 同步后核验：ahead=0、behind=0、staged=0、unstaged=0、untracked=0、stash=0、无未完成 Git 操作（无 merge/rebase/cherry-pick/bisect/am）。
- 固定原始设计候选：`70aff75ba9e3b9db8bec4b63e8944c9ca7a4f8fe`（存在且为当前 HEAD 祖先，不得改写或冒充）。
- 静态任务书 `TASK-F07-R4.md` Blob：`9126df6c7d1eda917505d7632b84fd78082ca33d`（未变）。

## 3. 授权与交接依据

- 定点整改授权：`BE-010-F07-R4-PC01-04-TARGETED-REWORK-AUTH-01`（负责人“确认授权”，范围仅 PC-01～PC-04）。
- 主控接手确认：`BE-010-F07-R4-PC01-04-MASTER-HANDOFF-ACCEPTED-01`（状态 `BE-010_F07_R4_PC01_04_MASTER_HANDOFF_ACCEPTED_LOCAL_FAST_FORWARD_PENDING`，随后本声明完成剩余本地门禁）。
- 最终同步基线：`BE-010-F07-R4-FINAL-HANDOFF-SYNC-BASELINE-01`（以实时实测远端 HEAD 为唯一同步目标）。
- 负责人 PM-002 §5 当次确认：已由主控事件归档——项目负责人对“从最新 SHA 至本次 DeepSeek 接手，没有未同步撤销、缩权、角色或授权变更及影响任务的关键决定，未同步事项为 NONE”直接回复“**确认**”（绑定 `dev/be-010 @ 14c1a3d`）。
- 本声明前最后核验远端：`dev/be-010 @ 7198d86a9f303a11deb2e60385100cf7f0f4d5f8`；main `e91c378c6051a9a2974a8b537e51598c281bdb0d`。
- 未同步事项（已知范围）：`NONE`。

## 4. 文件所有权与写入范围

- 唯一写入范围（按 `TASK-F07-R4.md` §7/§8）：
  - 七份待审批设计文档（仅 PC-01～PC-04 必需时）：`R5_B_DESIGN_BASELINE.md`、`PROPOSED_TIME_MODEL.md`、`TIME_COORDINATE_PROOF.md`、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`LIFECYCLE_TRANSITION_DESIGN.md`、`INVARIANT_VERIFICATION_MATRIX.md`、`IMPLEMENTATION_ACCEPTANCE_PLAN.md`；
  - `reports/backend/BE-010-R5/F07-R4/` 下模型、报告、新证据（含本声明）。
- 动态任务书 `TASK-A2-REVIEW-REWORK.md` 由 GPT-6.2 唯一维护，执行者不写入。
- 历史原始证据（`F07-R4/evidence/` 既有文件、`70aff75` 候选内容）不覆盖、不改写；本轮新证据写入新文件。
- 受保护路径（生产源码、`packages/contracts/`、docs、config、根构建/锁文件、原测试断言、前端、其他任务文件）零改动。

## 5. PC-01～PC-04 工作范围

1. **PC-01**：真实复跑参考模型，以执行 shell 实测 Node 版本为准，记录 `node --version`、完整命令、UTC 时间戳、退出码、模型源码 Git Blob 与日志 SHA-256；解释宿主版本与 shell 版本差异；不覆盖旧证据、不只改版本号。
2. **PC-02**：修复深样本筛选/覆盖判定，区分重复 HIDE/SHOW 通知与真实可见性翻转；产生并保存含 `HIDE1→SHOW1→HIDE2→SHOW2` + ≥2 个其他外部事件（≥6 外部事件深度）的真实交错；显式展开 HIDE/SHOW 入队/出队、restore 内部步骤、IO 障碍窗口、confirm、receipt；restore 不得原子化。
3. **PC-03**：审计并修正 `stateKey` 与去重判定；restore 快照/版本、offline deadline/settledUntil/allowance、请求出生锚点、receipt/pendingReceipt、session 时间、claim/通知历史、物理事务阶段、剩余微步骤预算、crash 已用额度、MIGRATE 一次性限制等入键或提供可复核等价性证明；输出去重前后可区分状态对照。
4. **PC-04**：强化独立 oracle——INV-T08 从独立坐标/receipt 样本重算映射并检出 receipt 与 pendingReceipt 同时错写；INV-T14 检查迁移前态门控（活动广告、未消费 claim、offline、队列/restore 责任）；复核 INV-T03（gen）、INV-T01（证据缺失跳过）、INV-T13（gold 上限）等；保留 MUT-01～06，新增负控制须真实运行并证明拒绝；预期不得由被测转换函数生成。
5. 重新执行全部参考模型测试、INV-T01～14 正/违例探针、六项 mutation、新增负控制、REV-01～12 与合法对照回归、§5.4 必验组合，生成新原始证据与摘要，重新自验 R4-G01～G10；区分模型 PASS、历史证据与生产运行时 `NOT_RUN`。

## 6. 禁止事项（本轮不变）

- 禁止修改生产源码、公共契约、冻结规则、原测试断言、正式配置、前端、历史证据、动态任务书、静态任务书验收标准。
- 禁止 R5-B 实施、设计/代码冻结、main 合并、创建 tag、BE-011/FE-004。
- 禁止将有界枚举表述为完备证明，禁止将模型 PASS 表述为生产运行时 PASS。
- 禁止由被测转换函数反向生成 oracle 预期。

## 7. 尚未完成事项

- PC-01～PC-04 实际整改：`NOT_STARTED`（本声明后开始）。
- 参考模型复跑、新证据、回归与 R4-G01～G10 重新自验：`PENDING`。
- 独立审核者：`UNASSIGNED`（须负责人另行直接任命）。
- 生产运行时、平台/微信 SDK/真机/24h 性能：`NOT_RUN`。

## 8. 结束报告要素

- 当前状态：`BE-010_F07_R4_PC01_04_REWORK_IN_PROGRESS`（声明时点）。
- 实际远端 SHA：`dev/be-010 @ 7198d86a9f303a11deb2e60385100cf7f0f4d5f8`。
- 记录路径：本文件 + `PC01_04_REWORK_REPORT.md`（整改完成后）。
- 下一步门禁：完成 PC-01～PC-04 → 主控 GPT-6.2 复核 → 负责人后续独立审核任命。
