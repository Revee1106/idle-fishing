# BE-010-R5-A2-F07-R4 · RV6 CP3 检查点报告（WP-E）

- 日期：2026-12-11（Asia/Taipei）。
- 状态：CP3 `COMPLETE_WITH_MODEL_AND_DOC_UNIFICATION`；父任务 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED` 不变。
- 执行者：负责人指定 `DeepSeek 4.1 Flash 1017`；宿主 QoderCN / Qoder Desktop / Windows 10.0.19045 / Git Bash；实际底层路由、会话 ID、额度 `UNKNOWN`。
- 输入基线：CP2 归档 `90a7c18`；固定候选 `b1531e9`；R4 源码 `5d38012`；BE-009 冻结 `03c64fc6`。

## 1. 业务日与冻结规则（模型）

1. **确认推进滚动业务日（RV4-P2-02）**：`r4-model` 的 `step` 统一在每次非拒绝转换后执行 `quota.day = max(quota.day, businessDay(cursor, quotaTimezoneOffsetMinutes))`；TICK/CMD/BEGIN_AD 推进、OFFLINE 结算、WORLD_ONLY 推进、广告映射推进、恢复/冷启动、NEWGEN 初始化全部覆盖。`INV-T13` 新增“`quota.day` 不得落后于已确认 cursor”的状态断言。
2. **冻结关系表达（WP-E §9.2）**：`CP3-FROZEN-INEQ` 以实际状态断言 `settledUntil <= min(target, deadline)`、`target` 不可变、`cursor` 可合法超过 `deadline`、`lostMs=max(0,cursor-deadline)`；不再存在 `cursor<=deadline` 的错误表述。
3. **发起日归属**：`CP3-DAYROLL-AD` 证明跨午夜完成（映射 logical 落在次日）时 SPEED 仍计入发起日 `usedByDay['20000']`，`quota.day` 滚动到次日且不重复计数。

## 2. 文档统一（RV5-P2-01）

- `R5_B_DESIGN_BASELINE.md`：§7/§8/§10/§11/§14 更新；§14 增加“历史材料优先序”：历史报告（`DESIGN_REWORK_REPORT`、`DESIGN_EXECUTION_CHECKPOINTS`、`FINAL_HANDOFF_REPORT`、`MODEL_VERIFICATION_REPORT` 等）保留原样，其中与 RV6 修订冲突的“一律合成/一律 tail”等表述不再具有权威效力；本基线 + 六份详细规范为当前唯一权威链，新增报告不得成为第二入口。
- `CONTRACT_TRACEABILITY.md`：修正 `offline.startedAt<=settledUntil<=cursorMs<=deadline` 的错误不等式为冻结实际断言（`settledUntil<=cursorMs`、`cursor` 可超 `deadline`、`lostMs` 公式）；恢复行更新为 A–H 分类。
- `IMPLEMENTATION_ACCEPTANCE_PLAN.md`：新增 §8 RV6 验收映射（FIFO、事务四结果、入口样本、证据门禁、away 窗口、异步身份、NEWGEN、孤儿、业务日）；原 GATE/REG/BE-009 门槛不降低。
- `INVARIANT_VERIFICATION_MATRIX.md`：T01–T18 口径；T13 增加业务日水位；新增 CP3 证据。
- `OPEN_DECISIONS_AND_LIMITS.md`：更正 lifecycle DFS `maxSteps=22`（原“24”为误记），保留 `nodeLimitHit=true` 与截断披露。
- `model/README.md`：实现摘要与 RV6 验证命令更新。
- `DEFECT_CLOSURE_MATRIX.md`：MR3 行更新为 A–H 分类（不改变历史证据）。
- 七份设计文档头注标识 RV6 CP1–CP3 修订；历史 Git 对象、独审材料与原始证据未改写。

## 3. 验证结果（实际执行）

环境：Node `v24.20.0`，npm `11.4.2`，git `2.50.1.windows.1`，win32 x64（`cp3-run-commands.txt`）。

| 命令 | 退出码 | 结果 |
|---|---|---|
| `node --test F07-R4/model/test/model.test.ts` | 0 | 9 tests / 9 pass |
| `node F07-R4/model/src/rv6-cp3-verify.ts` | 0 | 4/4 CP3 场景通过 |
| `node F07-R4/model/src/run-all.ts` | 0 | 既有全量 runner 通过 |

CP3 场景：`CP3-DAYROLL-TICK`（TICK 跨午夜）、`CP3-DAYROLL-OFFLINE`（OFFLINE 结算跨午夜）、`CP3-DAYROLL-AD`（广告映射跨午夜 + 发起日配额）、`CP3-FROZEN-INEQ`（冻结关系与 `cursor>deadline`）。全部 PASS。

## 4. 缺陷状态（WP-E 部分）

- RV4-P2-02：`CP3_MODEL_FIXED`（业务日滚动 + INV-T13 断言）。
- RV5-P2-01：`CP3_DOCS_UNIFIED`（契约追踪修正、唯一入口/历史优先序、验收映射、矩阵一致）；最终关闭由主控复核。
- 其余 WP-F 项（RV2-P2-02、RV3-P2-01、RV3-P2-04）在 CP4 完成全量 oracle/枚举/覆盖证据。

## 5. 证据身份（SHA-256，原始字节）

| 文件 | SHA-256 |
|---|---|
| `evidence/rv6-rework/cp3/cp3-run-commands.txt` | `28eae374b4ca8aa35587ff3cc4ec35d45877e05898d6d7ed9e15e2ab4408a736` |
| `evidence/rv6-rework/cp3/model-tests.log` | `936f5a06851d89bf585fcd774d3237ff4fff8a933fadcfac6aee60b306e71030` |
| `evidence/rv6-rework/cp3/run-all.log` | `9f110b610f69327cec02a3a947fe29bfc2abf709a62977ed0320423713fc331b` |
| `evidence/rv6-rework/cp3/rv6-cp3-verify.json` | `8c8273519af03f592832d228ea4d1276ef702056262dc455b8c0b19abdd22de4` |
| `evidence/rv6-rework/cp3/rv6-cp3-verify.log` | `51e5ac9808d63a26b2073c764f36beae510f2e9c56036a3bc050d5521fa8aad4` |
| `evidence/rv6-rework/cp3/source-identity.txt` | `8fc6ec01d8a1ae07909c2448ab6350deee0e982f8a6654aaa007b4077f6d2c3f` |

## 6. 下一门禁

- CP4（WP-F）：独立 oracle 的全量正向/负控制、§5.4 必验事件域与四种物理提交/恢复/世代/四次翻转/微步骤覆盖统计、12 REV × 16+2 INV × R4-G01～G10 全量回归、最终交付报告与远端核验。
- 真实三槽/文件锁、真实经济、微信 SDK/真机/24h：`NOT_RUN`。
- 状态：`RV6_SYSTEMATIC_REWORK_CP0_CP3_DONE / CP4_PENDING`；父任务不变。
- `GITHUB_SYNC_PENDING`：本检查点推送并远端读回后 `NONE`（仅本检查点范围）。
