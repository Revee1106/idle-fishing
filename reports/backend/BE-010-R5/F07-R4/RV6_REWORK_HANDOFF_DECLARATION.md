# BE-010-R5-A2-F07-R4 · RV6 系统性整改接手声明

- 任务：`BE-010-R5-A2-F07-R4`（RV6 系统性设计整改轮次，WP-A～WP-F / CP0～CP4）。
- 声明时间：2026-12-11（Asia/Taipei；本声明时刻执行 shell 实测时间戳由提交记录体现）。
- 声明性质：执行者接手声明与基线核验记录。不构成整改完成、设计通过、独立审核、冻结或 R5-B 授权。
- 动态授权记录：`reports/backend/BE-010-R5/TASK-A2-REVIEW-REWORK.md` 事件 `BE-010-F07-R4-RV6-SYSTEMATIC-REWORK-OWNER-AUTH-01`（归档于 `f3225d2f1134a9dd1d264624638d322c48d6e94e`）。
- 静态验收任务书：`reports/backend/BE-010-R5/TASK-F07-R4.md`（Blob `9126df6c7d1eda917505d7632b84fd78082ca33d`，本轮不改其以下验收标准）。

## 1. 执行者身份披露（据实声明）

| 项 | 值 |
|---|---|
| 指定执行模型（负责人任命） | `DeepSeek 4.1 Flash 1017`（负责人本次直接重新授权；角色见授权事件） |
| 宿主 / 执行平台 | QoderCN（Qoder Desktop），Windows 10.0.19045 x64，Git Bash |
| 实际会话代理 | 当前 QoderCN 执行会话 |
| 会话 ID | `UNKNOWN`（会话内部无可核验标识） |
| 剩余额度 | `UNKNOWN` |
| 真实底层模型身份 / 供应商路由自述证据 | `UNKNOWN`（会话内部无法独立核验；不得将宿主名称或指定模型名冒充已证明的底层运行身份） |
| 执行 shell Node / npm | `v24.20.0` / `11.4.2`（本声明时刻 `node --version`、`npm --version` 实测） |
| git | `git version 2.50.1.windows.1` |

## 2. 授权与 PM-002 §5 交接确认

- 负责人授权原文（归档事件所载）：“授权 DeepSeek 4.1 Flash 1017 按 RV6 的 WP-A～WP-F、CP0～CP4 执行系统性设计整改，接手基线为 3d8cbfaa4730b0ddddf080a463073124d28626dc，未同步变更 NONE。仅限原设计与参考模型白名单，不授权生产实施、独审、冻结或合并。”
- 负责人确认：自授权基线至本次接手**无未同步撤销、缩权、角色/授权变更及影响本任务的关键决定；未同步事项 `NONE`**。任务书明确说明无需重复要求负责人确认同一授权事实。
- 授权归档提交 `f3225d2f1134a9dd1d264624638d322c48d6e94e` 为 `3d8cbfaa4730b0ddddf080a463073124d28626dc` 的已知治理追加（单父、仅追加 `TASK-A2-REVIEW-REWORK.md` 13 行），不改变候选与技术依赖。
- 独立审核者：`UNASSIGNED`（须负责人另行直接授权；本轮执行者与主控预审均不构成独立审核）。

## 3. 接手基线（远端实测）

| 对象 | 实测 SHA |
|---|---|
| 远端 `dev/be-010` HEAD（授权归档） | `f3225d2f1134a9dd1d264624638d322c48d6e94e` |
| `main` | `e91c378c6051a9a2974a8b537e51598c281bdb0d` |
| `dev/be-009` | `f152de61fd5a4adeba14991e5dc3489d92eb0105` |
| `dev/fe-003` | `1df727d46759f5e0427a20c6e6f21c13722fa571` |
| 固定待整改技术候选（反例基线，不改） | `b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f` |
| R4 原审核基线 | `1f45ee0294db8131a9160644ef4409f6498b8119` |
| R4 原生产源码 | `5d380120cdb4b39801c2265f0858feb801f1a508` |
| BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| R3 设计候选 | `71fd39334a3b7da2ac527095d08a06cd82634ef2` |

- 远端 heads 实测枚举：52 个；`main`、`dev/be-009`、`dev/fe-003` 与上表一致，未漂移。
- RV0～RV6 归档链（本声明前实际可读）：RV0 `3b0ef341dfe8808828276b31d409ef2fff385e60`、RV1 `11f738b4c23271840c5cd33f5868c3cf60a55f79`、RV2 `e3cdae3c0b743f7e9c55d2da85dfc4a13bf87c08`、RV3 `8ea8553fa526d65738cb5a550bb559b024efc2ea`、RV4 `5ca3bc7a44d28fa6b6a2421e12257cfd70f6b98a`、RV5 `7af5d484180cb4a2a85d0c90f10c5f65c35c77c5`、RV6 `3d8cbfaa4730b0ddddf080a463073124d28626dc`。

## 4. 工作区核验与保护

- 本轮独立设计工作区：`E:\idle-fishing-f07r4-ds`。本机此前不存在该目录（原独立设计工作区已不可用），本次以本地独立克隆新建（独立 `.git`，不共享原工作区 refs）；仅检出授权归档 HEAD，未覆盖任何未知成果。
- 新工作区状态：HEAD = `f3225d2f1134a9dd1d264624638d322c48d6e94e`，分支 `dev/be-010` 跟踪 `origin/dev/be-010`，clean、ahead 0、behind 0、stash 0、无未完成 Git 操作。
- 其他既有工作区（只读核验，未写入）：
  - `E:\idle-fishing`：`main @ e91c378`，clean，无 stash、无未推送提交。
  - `E:\idle-fishing-backend`：`dev/be-010 @ e0a4b3f`（behind 55），clean，无 stash；本轮不使用、不修改。
  - `E:\idle-fishing-frontend`：`dev/fe-003 @ ed67659`（behind 9），clean，无 stash；本轮不使用、不修改。
  - `E:\idle-fishing-review`：detached HEAD，存在历史未跟踪审核材料（`reports/review/`、`review-recovery/`）；保留不动。
- Opus 材料：远端提案文件 `F07-R4/OPUS_MR3_P1_01_RECOVERY_TAIL_DESIGN_PROPOSAL.md` 仍 `NOT_FOUND`；对四个既有工作区及 Codex 验证输出目录做深度文件搜索（至 12 层）未发现该文件或同主题草稿；家庭电脑其他路径 `NOT_RUN / UNKNOWN`。未发现、未虚构 Opus 检查点。
- 受保护路径：生产源码（`packages/game-*`、`apps/`）、`packages/contracts/`、`docs/`、`config/`、原测试（`tests/`）、根构建/锁文件、前端及其他任务文件零改动承诺；本轮全部写入严格限于 `TASK-F07-R4.md` §7/§8 白名单。

## 5. 本轮授权范围与剩余任务

- 授权范围：RV6 WP-A～WP-F；CP0～CP4 连续执行；19 项 OPEN 发现（8 建议 P1、11 阻塞 P2）及其 MR2/MR3、原 12 REV/16 INV 关联回归。
- 剩余任务（全部为设计级文档/模型/证据，不含生产实施）：
  1. CP0：接手归档后读取全部 19 项审核记录，建立追踪矩阵；优先解决 RV5-P1-01 冻结兼容性冲突（对照 `tests/backend/be-010/r4-time-evidence.test.ts:213–232`、`:298–329` 与 R4 `restoreForeground`/`recoverSave`/`hideTask` 冻结源码），形成恢复责任分类表与冲突裁决建议；检查原反例可达性并保存可复现 RED 基线。
  2. CP1：WP-A（生命周期、FIFO、恢复责任）与 WP-B（物理事务与持久化确认）联合整改。
  3. CP2：WP-C（时间坐标、门禁、广告证据）与 WP-D（异步身份、活性、NEWGEN 隔离）整改。
  4. CP3：WP-E（业务日与冻结规则表达、文档一致性）。
  5. CP4：WP-F 独立 oracle、非空正向验证、枚举与组合覆盖、全量回归与交付。
- 每个 CP 具备可恢复 Git 检查点、状态报告与真实证据；每 CP 正常单父提交、非 force 推送 `dev/be-010` 并独立远端读回。
- 明确禁止：生产实施、R5-B、BE-011、FE-004、独立审核任命或代写、设计/代码冻结、main 合并、创建 tag、修改动态/静态任务书、修改历史报告/原始证据、未经授权新增依赖。
- 已知未同步事项（本次接手范围）：`NONE`。本声明归档提交后如远端出现任何非预期漂移，将按停止条件处理。

## 6. 状态

- 父任务状态：`BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`（不变）。
- 本轮状态：`SYSTEMATIC_REWORK_AUTHORIZED_HANDOFF_ARCHIVED`；CP0 于本声明远端读回核验后开始。
- 本声明不修改任何历史材料；推送后由独立远端读回确认，实际远端 HEAD 由外部核验记录。
