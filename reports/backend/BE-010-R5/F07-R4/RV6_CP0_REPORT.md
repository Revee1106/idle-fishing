# BE-010-R5-A2-F07-R4 · RV6 CP0 检查点报告（接手与冻结兼容性收口）

- 日期：2026-12-11（Asia/Taipei）。
- 状态：CP0 `COMPLETE_WITH_RED_BASELINE`；父任务 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED` 不变。
- 执行者：负责人指定 `DeepSeek 4.1 Flash 1017`；宿主 QoderCN / Qoder Desktop / Windows 10.0.19045 / Git Bash；实际底层路由、会话 ID、额度 `UNKNOWN`。
- 授权事件：`BE-010-F07-R4-RV6-SYSTEMATIC-REWORK-OWNER-AUTH-01`；负责人确认未同步事项 `NONE`。

## 1. 接手与基线（已远端核验）

| 项 | 值 |
|---|---|
| 接手声明 | `F07-R4/RV6_REWORK_HANDOFF_DECLARATION.md`，提交 `7f260cd0d7170b0d8acead0169deadd7f82c654f`（直接父 `f3225d2`，单父，仅新增 1 文件） |
| 远端 `dev/be-010` | `7f260cd0d7170b0d8acead0169deadd7f82c654f`（推送后独立读回一致） |
| `main` | `e91c378c6051a9a2974a8b537e51598c281bdb0d` |
| 远端 heads | 52（完整枚举） |
| 固定候选 | `b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f` |
| R4 源码 / BE-009 冻结 | `5d380120...` / `03c64fc6...`（工作树与 R4 源码在 `packages/apps/tests/config/docs` 零差异） |
| 独立工作区 | `E:\idle-fishing-f07r4-ds`（本机原目录不存在，本次新建独立克隆；`dev/be-010` 跟踪 `origin/dev/be-010`，clean、stash 0） |
| 其他工作区 | `E:\idle-fishing`（main，clean）、`E:\idle-fishing-backend`（behind 55，clean，未触碰）、`E:\idle-fishing-frontend`（behind 9，clean，未触碰）、`E:\idle-fishing-review`（有历史未跟踪材料，未触碰） |
| Opus 材料 | 远端 `NOT_FOUND`；四个既有工作区与 Codex 输出目录深度搜索（≤12 层）未发现草稿；其他路径 `NOT_RUN/UNKNOWN` |

## 2. CP0 工作内容

1. 完整读取 RV0～RV6 动态审核事件与本次授权；建立 19 项发现追踪矩阵：`F07-R4/RV6_DEFECT_TRACKING_MATRIX.md`（8 P1 / 11 P2，逐项保留原编号、原证据引用、CP0 状态与关闭条件）。
2. 优先处理 RV5-P1-01：实际对照 `tests/backend/be-010/r4-time-evidence.test.ts:213–232`、`:298–329`、`:333–` 及固定 R4 `hideTask`/`restoreForeground`/`recoverTask`；形成恢复责任分类 A–H、判别器与冻结测试映射：`F07-R4/RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`。
3. 反例可达性：新增独立探针（`model/src/rv6-cp0-probes.ts`，新文件，不改既有模型/测试），动态复现 3 项决定性 RED；其余 16 项以固定源码/模型静态追踪登记可达性与证据缺口。
4. 保存可复现 RED 基线：`evidence/rv6-rework/cp0/`（原始日志、逐事件 JSON、命令/环境、源码身份）。

## 3. 冻结兼容性结论（RV5-P1-01）

- 原发现成立：候选的“同进程 RECOVER 一律不合成 offline”会使 `:213–232`（真实 HIDE 建档失败 → 恢复产生 offline 候选）与 `:298–329 realHide=false`（普通在线失败恢复）无法到达冻结断言。
- 兼容路径成立：按 A–H 分类（A/B 原会话；C/D final 已确认 → RECOVERY_TAIL；E 未建档 HIDE claim → claim 接管；F 普通在线失败 → 冻结合成；G 合法 RUNNING 后新 HIDE；H 冷启动仅已接受限制），方案 A 与冻结行为可同时满足，无需修改冻结规则、原测试或协议。
- 判别器写为设计级规则（final 报告已确认且无未建档 claim → tail；无 final 且有未消费 HIDE claim → 接管建档；无 final 无 claim → 冻结合成；已有 offline → 继续原会话），全部使用既有语义，不需要新存档字段。
- 结论：`COMPATIBILITY_PATH_IDENTIFIED`，不触发 `OWNER_DECISION_REQUIRED`；CP1 必须以 `FRZ-A/E/F/C` 场景逐条证明，CP4 与冻结测试逐字对照。

## 4. RED 基线（实际执行）

环境与命令（原始记录：`evidence/rv6-rework/cp0/cp0-run-commands.txt`）：

- `node --version` = `v24.20.0`；`npm --version` = `11.4.2`；`git version 2.50.1.windows.1`；win32 x64。
- `node --test reports/backend/BE-010-R5/F07-R4/model/test/model.test.ts` → exit 0（9 tests / 9 pass）；日志 `model-tests.log`。
- `node reports/backend/BE-010-R5/F07-R4/model/src/rv6-cp0-probes.ts` → exit 0；日志 `probe-run.log`，逐事件 JSON `rv6-cp0-probes.json`。

| 探针 | 复现 | 关键观测 | 候选不变量 |
|---|---|---|---|
| RV1-P1-01 | YES | version=6、restore.showVersion=4、未消费 claim v5、showTasks=[6]；MIGRATE 后 tail 清除并 RUNNING；DEQUEUE_HIDE 建 `1:offline:2`（startedAt=4900） | 0 违例 |
| RV3-P2-03 | YES | RECEIPT 后首个 TICK 同时 completed+1、rewarded+1，无合法中间态 | 0 违例 |
| RV4-P1-01 | YES | HIDE 时 H−w=3000>tol；首次 DEQUEUE_HIDE 仍消费 claim（OWNED）并建档 | 0 违例 |

三项 RED 同时证明候选 oracle（INV-T14/T16/T13 等）不能独立检出，对应 RV1-P2-02 / RV3-P2-04 的验证缺口。

## 5. 新证据身份（SHA-256，原始字节）

| 文件 | SHA-256 |
|---|---|
| `evidence/rv6-rework/cp0/cp0-run-commands.txt` | `2504c8565931369253741e8931b148736b0721203a06969958f60b40a4890322` |
| `evidence/rv6-rework/cp0/model-tests.log` | `db87a404f260f16473d108c50ffac61782aaf75f6c0a31dd13bd93e65a95756e` |
| `evidence/rv6-rework/cp0/probe-run.log` | `4cffedaab370d7dda5c3cd166f914276e6922d7c7869b15dfdf804e6f8ed2956` |
| `evidence/rv6-rework/cp0/rv6-cp0-probes.json` | `4fb0480fcf68a94c7ce2fcb3d3f5d634e15678946f997db4a24aef6deaf23077` |
| `evidence/rv6-rework/cp0/source-identity.txt` | `a09d3036fd4c554e3855f03291f61e815968319709271fc59b756d322a04aae3` |

源码身份（Git Blob）：`types.ts` `617850b1…`、`engine-common.ts` `e2a8ed19…`、`r4-model.ts` `90c659fd…`、`invariants.ts` `03d85fe9…`、`scenarios.ts` `0fe15245…`、`rv6-cp0-probes.ts` `ee8a065d…`、`r4-time-evidence.test.ts` `6dc2e59b…`、`application.ts` `79d7ecab…`（完整列表见 `source-identity.txt`）。

## 6. 文件范围与保护

- 本 CP 新增/修改（全部在白名单内）：
  - `F07-R4/RV6_REWORK_HANDOFF_DECLARATION.md`（接手声明，已推送 `7f260cd`）
  - `F07-R4/RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`
  - `F07-R4/RV6_DEFECT_TRACKING_MATRIX.md`
  - `F07-R4/RV6_CP0_REPORT.md`
  - `F07-R4/model/src/rv6-cp0-probes.ts`（新增探针；既有模型/测试零修改）
  - `F07-R4/evidence/rv6-rework/cp0/`（本轮新证据目录，不覆盖历史证据）
- 受保护路径（`packages/`、`apps/`、`tests/`、`docs/`、`config/`、根构建/锁文件、动态/静态任务书、历史报告与证据）零改动。

## 7. 未完成事项与下一门禁

- CP1（WP-A + WP-B）：统一生命周期/FIFO/恢复责任与物理事务模型；先固定失败轨迹（含 `FRZ-A/E/F/C` 冻结兼容场景与 RV1-P1-01 交错），再修订模型与 oracle；tail 候选/确认、四种 IO、RECOVER VALID/NONE、广告两次提交、迁移交错全部显式化。
- CP2（WP-C + WP-D）；CP3（WP-E）；CP4（WP-F 全量枚举/回归/交付）。
- 生产运行时、微信 SDK/真机/24h 性能、真实三槽与可靠存储锁：`NOT_RUN`（沿用原任务书）。
- 独立审核者 `UNASSIGNED`；本轮不启动独审、R5-B、冻结、main 合并或 tag。

## 8. 状态

- CP0：`COMPLETE_WITH_RED_BASELINE`。
- 本轮：`RV6_SYSTEMATIC_REWORK_CP0_DONE / CP1_PENDING`。
- 父任务：`BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`（不变）。
- `GITHUB_SYNC_PENDING`：本检查点推送并远端读回后 `NONE`（仅本检查点范围）。
