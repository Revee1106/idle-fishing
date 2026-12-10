# BE-010-R5-A2-F07-R4 · 系统性设计收口返工报告

- **任务**：`BE-010-R5-A2-F07-R4`（授权事件 `BE-010-F07-R4-START-AUTH-AND-ROLE-01`；接手确认见 [HANDOFF_DECLARATION.md](HANDOFF_DECLARATION.md)）
- **状态**：`BE-010_F07_R4_DESIGN_READY_FOR_REVIEW` 候选（**不是**独审 PASS、设计冻结或 R5-B 授权）
- **启动基线**：`dev/be-010 @ 6887d1e270f60168162fb1aca8d5e810f5438350`（接手确认后首个提交 `e3d1f0d…` 为接手声明）
- **固定依赖**：R3 候选 `71fd3933…`；R4 参考 `1f45ee02…`/源码 `5d380120…`；BE-009 冻结 `03c64fc6…`；治理 main `e91c378…`（均未变化）

---

## 1. 摘要

本轮不是对 R3 的逐行补丁，而是在统一可执行规范中完成四模块系统性收口：

1. **时间坐标与物理约束**：两档冻结门禁（在线 `H-w≤tol` / 恢复 `w≥H`）+ 广告证据门禁（`|Δm-Δw|≤tol`）分离；`e0` 显式；两轴禁比。
2. **生命周期与后台责任**：三阶段交接（通知 claim / hideTask / showTask 同规则接管）；业务轴起点恒 `start=C`；真实零 `b<=a`（同轴）；`C>a` 仅来源链解释；claim↔SHOW 配对；restore 八子步骤可中断。
3. **广告请求与证据生命周期**：`createAdRequest` 绑定出生证据（含精确 `C==w` 首建对齐）；前台请求创建直线、后台 `away` 墙钟、跨世代不连续即 `broken→AD_ABANDONED`；前台 `EVIDENCE_LOST` 有界终态；两次独立提交不变。
4. **契约、文档与验收**：21 处消费者矩阵、冻结约束逐项对照、INV-T01..14 条件化与模型证据、七份文档统一口径与作废清单。

## 2. 12 项缺陷闭环（摘要）

REV-01..12 全部有"R3 复现 → R4 修正 → 相邻合法对照 → 模型证据"链条，明细见 [DEFECT_CLOSURE_MATRIX.md](DEFECT_CLOSURE_MATRIX.md)。关键结果：CE-01..11 中 11 个反例在 R3 解释器给出缺陷结果、R4 全部通过；CE-09 为正向一致性；`LC-01/04/07/10B` 两模型均通过（证明修复非全面拒绝）。

## 3. 变更范围（仅设计与模型）

| 路径 | 变更 | 说明 |
|---|---|---|
| `reports/backend/BE-010-R5/R5_B_DESIGN_BASELINE.md` 等七份设计文档 | 重写/修订 | 唯一入口、时间证明、后台矩阵、生命周期、不变量、验收、方案模型 |
| `reports/backend/BE-010-R5/F07-R4/` | 新增 | `HANDOFF_DECLARATION`、`DESIGN_REWORK_REPORT`、`STATE_TRANSITION_SPEC`、`CONTRACT_TRACEABILITY`、`DEFECT_CLOSURE_MATRIX`、`MODEL_VERIFICATION_REPORT`、`OPEN_DECISIONS_AND_LIMITS`、`model/`、`evidence/` |
| 生产源码/测试/契约/配置/前端/历史证据 | **零 diff** | 受保护路径校验见 §5 |

未修改 `TASK-A2-REVIEW-REWORK.md` 与 `TASK-F07-R4.md`；未修改原 F07-R3 审核报告与历史原始证据。

## 4. 模型与证据（摘要）

- 命令与退出码：`node src/run-all.ts` → 0；`node --test test/model.test.ts` → 0（5/5）；`node src/gen-evidence.ts` → 0。
- 定向场景：16 场景 × R3/R4；mutation 6/6 检出；INV 违例探针 14/14；正向触发 14/14。
- 枚举：formal 150,002 执行/150,006 唯一状态/深度 6/零违例/14.7s；custom 60,005/60,007/深度 6/零违例/4.9s；节点预算耗尽如实披露（有界非完备）。
- 证据：`model/evidence/`（原始日志、逐事件轨迹、枚举统计、负控制、环境）；SHA-256 清单见 `evidence/SHA256SUMS.txt`。

## 5. 冻结保护校验

- `git diff 6887d1e..HEAD -- packages docs config apps tests` 为空（仅 `reports/` 变更）。
- 未新增错误码/公共类型；`AdProvider/AdRequest/AdPlaybackResult/SaveEnvelope` 零变更。
- 未修改原 R4/A1/A2/BE-009 测试断言；未重制原始日志。

## 6. R4-G01～G10 自评（提交前）

| Gate | 结论 | 依据 |
|---|---|---|
| G01 基线权限 | PASS（候选内） | 接手声明 `e3d1f0d`；固定 SHA/所有权核验；受保护路径零 diff |
| G02 缺陷追踪 | PASS（设计级） | DEFECT_CLOSURE_MATRIX 12/12 + 合法对照；无未解决 P1/P2 |
| G03 契约 | PASS（设计级） | CONTRACT_TRACEABILITY；无规则/容差/存档更改；矛盾已处置 |
| G04 状态/坐标 | PASS（设计级） | STATE_TRANSITION_SPEC；可达性/恢复/终态/迁移明确 |
| G05 模型 | PASS（模型级） | 独立可执行、exit 0；必验场景真实执行；旧缺陷证据/对照齐全 |
| G06 不变量/负控制 | PASS（模型级） | T01..14 映射+断言；6/6 mutation；条件/运行时未验如实列出 |
| G07 组合覆盖 | PASS（下限达成，有界披露） | 深度 6、≥4 HIDE/SHOW、微步骤/边界、统计/样本；`nodeLimitHit` 披露 |
| G08 历史/回归计划 | PASS（计划级） | 原证据可追溯；冻结回归与 R5-B 验收保持；历史/运行时 NOT_RUN 区分 |
| G09 文档与风险 | PASS（候选内） | 入口/文档/模型/验收一致；冷启动与协议限制不隐藏 |
| G10 远端交付 | 待提交后核验 | 提交、推送与独立读回结果见提交说明与最终交付报告 |

## 7. 未关闭事项

- `OPEN_DECISIONS_AND_LIMITS.md`：冷启动/跨重启诊断丢失（协议限制，交负责人裁决）、后台墙钟容差（冻结测试锁定）、`await` 内竞态 `MODEL_PARTIAL`、ledger 截断、无 `start>b`/`realCovered(a,start)` 残留的 R5-B 实现审计要求。
- 全部 R5-B 运行时 `ACC-*`、`GATE-*`、平台/真机/SDK/24h：`NOT_RUN`。
