# BE-010-R5-A2-F07-R4 · RV6 系统性整改最终交付报告（CP4 交接）

- 日期：2026-12-12（Asia/Taipei）。
- 任务：`BE-010-R5-A2-F07-R4`，RV6 系统性设计整改（WP-A～WP-F / CP0～CP4）。
- 授权事件：`BE-010-F07-R4-RV6-SYSTEMATIC-REWORK-OWNER-AUTH-01`（归档 `f3225d2`；负责人 NONE 确认）。
- 执行者身份：负责人指定 `DeepSeek 4.1 Flash 1017`；宿主 QoderCN / Qoder Desktop / Windows 10.0.19045 / Git Bash；实际底层模型路由、会话 ID、剩余额度 `UNKNOWN`。
- 最终状态（执行者自验）：`BE-010_F07_R4_DESIGN_READY_FOR_REVIEW`。**这只表示 R4-G01～G10 自验达到送审门禁，不是独立审核 PASS、不是负责人 FINAL_PASS、不是设计冻结、不是 R5-B 授权。**

## 1. 实际身份与环境

| 项 | 值 |
|---|---|
| 指定执行模型 | `DeepSeek 4.1 Flash 1017`（负责人直接重新授权；从既定 F07-R4 设计执行者延续） |
| 宿主 / 平台 | QoderCN（Qoder Desktop）/ Windows 10.0.19045 x64 / Git Bash |
| 实际底层路由 / 会话 / 额度 | `UNKNOWN`（不将宿主或指定名称冒充已证明的底层身份） |
| 执行 shell | Node `v24.20.0`、npm `11.4.2`、git `2.50.1.windows.1` |
| 独立工作区 | `E:\idle-fishing-f07r4-ds`（独立克隆；`dev/be-010` 跟踪 `origin/dev/be-010`） |

## 2. 授权、固定基线与交付身份

| 对象 | 完整 SHA / 身份 |
|---|---|
| 授权归档（接手前远端 HEAD） | `f3225d2f1134a9dd1d264624638d322c48d6e94e`（父 `3d8cbfa`） |
| 接手声明 | `7f260cd0d7170b0d8acead0169deadd7f82c654f` |
| CP0 检查点 | `1a65fc3465646e800e5681e348549df9cedcab3b` + 日志补档 `7027a53f6a6d59c6d93a9a89a58fbcefb7edf4f3` |
| CP1 检查点 | `6f28eaae6860422be47740a9e252c0b33796022c` |
| CP2 检查点 | `90a7c1834fb27f26ae35c829c1ec2535d9b74473` |
| CP3 检查点 | `dca31c3af1994f0ff7a1a75426591aeb5173ef3d` |
| CP4 交付提交（本报告所在提交） | 单父提交，直接父 `dca31c3`；实际远端 SHA 由推送后独立读回记录（不自引用） |
| 固定技术候选（不改写） | `b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f` |
| R4 生产源码 / 原审核基线 | `5d380120cdb4b39801c2265f0858feb801f1a508` / `1f45ee0294db8131a9160644ef4409f6498b8119` |
| BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| R3 设计候选 | `71fd39334a3b7da2ac527095d08a06cd82634ef2` |
| `main` / `dev/be-009` / `dev/fe-003` | `e91c378c…` / `f152de61…` / `1df727d4…`（全程未变） |
| 远端 heads | 52（每检查点重新枚举一致） |

## 3. CP0～CP4 检查点与远端核验

| CP | 内容 | 远端核验 |
|---|---|---|
| 接手 | 独立工作区、52 heads、固定 SHA、Opus 材料搜索、接手声明 | `7f260cd` 推送后读回一致 |
| CP0 | 19 项追踪矩阵；RV5-P1-01 冻结兼容 A–H 分类；3 项 RC RED 动态复现（候选 oracle 0 检出） | `7027a53` 读回一致 |
| CP1 | FIFO 单执行者、tail 释放门禁、A–H 恢复分类、统一事务四结果、广告两次提交；模型/文档/场景 | `6f28eaa` 读回一致 |
| CP2 | 入口样本绑定、建档冻结门禁、证据降级、away 窗口、异步身份、NEWGEN 隔离、孤儿 CREATED | `90a7c18` 读回一致 |
| CP3 | 业务日滚动、冻结关系、契约追踪修正、唯一权威/历史优先序、验收映射 | `dca31c3` 读回一致 |
| CP4 | 全量回归、T17/T18 探针、扩展枚举与深度样本、最终交付 | 本提交推送后读回（见 §12） |

## 4. WP-A～WP-F 整改结果

- **WP-A 生命周期/FIFO/恢复责任**：全局 `taskOrder/exec` 单执行者；`DEQUEUE` 乱序 `FIFO_ORDER`、执行中 `BUSY`；陈旧 restore 不得清 tail/发布 RUNNING（`TAIL_RELEASE_DEFERRED`）；重复 SHOW 入队重试；A–H 恢复分类（C/D tail；E claim 接管；F 冻结同进程合成；A/B 原会话；H 冷启动限制）。证据：`RV1-FIFO-01`、`RV1-FIFO-MUT-STALE`、`FRZ-C/E/F-01`、`POS-RETRY-CLOCK-01`、`FIFO-ORDER-01`。
- **WP-B 物理事务**：`pendingTx/txLog` + `TX_IO` 四结果覆盖 `OFFLINE_CREATE/LOCK/OFFLINE_ADVANCE/WORLD_TAIL/AD_COMPLETED/AD_REWARDED/MIGRATE`（`FINAL` 保持 `FINAL_IO`）；`completed-only`、`rewarded-after-completed` 合法中间态；tail 未确认不发布 RUNNING；迁移在飞行中 HIDE 不丢失。证据：`TX-AD-01/02`、`TX-TAIL-01`、`TX-MIG-01`、`FRZ-E/F-01`。
- **WP-C 时间/门禁/广告证据**：恢复入口样本 = 首次 target 锁定样本；所有建档路径保留冻结在线门禁（首次失败零写入、纠正重试完成）；观察到交叉偏差只降级广告证据（在途 `broken` + 有界终态）；`away` 存活至匹配 resume，可见 restore 窗口内回调仍可映射。证据：`CP2-TARGET-*`、`CP2-HIDEGATE-01`、`CP2-EVID-DEGRADE/LEGAL-01`、`CP2-AWAY-*`。
- **WP-D 异步身份/活性/隔离**：`LAUNCH/RECEIPT/WATCHDOG` 可携带来源 `requestId`；旧档延迟回调拒绝；冷启动孤儿 `CREATED` 有界终态；NEWGEN 清理全部旧 epoch 运行历史；同档时钟世代变化不清配额/报告。证据：`CP2-ASYNC-ID-01`、`CP2-ORPHAN-01`、`CP2-NEWGEN-01`、`MR2-SAMEGEN`。
- **WP-E 冻结业务/文档**：所有确认推进滚动业务日（`quota.day` 不落后 cursor）；`CP3-DAYROLL-*`、`CP3-FROZEN-INEQ`；`CONTRACT_TRACEABILITY` 错误不等式修正；唯一入口与六份规范/矩阵/验收/限制一致；历史报告保留并明确优先序（不新增第二权威）。
- **WP-F oracle/枚举/组合**：INV-T17/T18 新增；T13/T16 强化；8 项 CP4 定向探针 + 主套件 16 正向/15 mutation/34 探针保持；扩展枚举 10 seeds / 500,000 执行 / 0 违例，FINAL/AD_REWARDED/OFFLINE_CREATE/MIGRATE 四结果均有计数，RECOVER VALID/NONE 均覆盖；formal/custom 深度 6 的 `HSHS` + 2 其他外部事件样本各 3 条。

## 5. 19 项发现逐项关闭建议矩阵

| WP | 发现 | 当前状态 |
|---|---|---|
| A | RV1-P1-01 / RV1-P2-02 / RV3-P2-02 / RV4-P2-01 / RV5-P1-01 | `CP1_MODEL_FIXED` / `CP1_FROZEN_COMPAT_SCENARIOS_PASS` / `CP4_MODEL_FIXED`（RV4-P2-01） |
| B | RV1-P2-01 / RV3-P2-03 | `CP1_MODEL_FIXED` |
| C | RV2-P1-01 / RV4-P1-01 / RV4-P1-02 / RV5-P1-02 | `CP2_MODEL_FIXED` |
| D | RV2-P1-02 / RV2-P2-01 / RV4-P1-03 | `CP2_MODEL_FIXED` |
| E | RV4-P2-02 / RV5-P2-01 | `CP3_MODEL_FIXED` / `CP3_DOCS_UNIFIED` |
| F | RV2-P2-02 / RV3-P2-01 / RV3-P2-04 | `CP4_ORACLE_EXTENDED` / `CP4_ENUM_EXTENDED` / `CP4_NONVACUOUS` |

逐项根因、证据路径与关闭条件见 `RV6_DEFECT_TRACKING_MATRIX.md`；最终关闭由主控复核裁决，不以执行者自评代替。

## 6. 原 MR2/MR3、12 REV、INV-T01～T18 回归

- 原 MR2-P1-01（target 不可变）、MR2-P1-02（NEWGEN 隔离）、MR2-P1-03（身份序列）、MR2-P2-01（oracle 覆盖）均在模型中保持并通过 `MR2-TARGET/MR2-IDENTITY/MR2-SAMEGEN`、`GEN-01` 与强化 oracle。
- MR3-P1-01（BACKGROUND 合成）与 MR3-P2-01（WORLD_ONLY 尾）由 `FRZ-C-01`、`MR3-UNCERTAIN`、`MR3-COMMITTED`、`TX-TAIL-01` 覆盖；RV5-P1-01 的 E/F 冻结兼容由 `FRZ-E/F-01` 覆盖。
- 原 12 REV：逐条锚点保留于 `STATE_TRANSITION_SPEC.md` §5 与 `DEFECT_CLOSURE_MATRIX.md`；REV-01/02/03/04/06/07/08/09/10/11 由场景矩阵复核；REV-05 首建对齐保持（CE-05/LC-04）；REV-12 消费者/文档追踪在 CP3 修正并保留 NOT_RUN 项。
- INV-T01～T16 原证据保持；T13/T16 按 RV6 语义强化；INV-T17/T18 新增并有正/负控制；R4-G01～G10 自验见 §9。
- 历史 `GATE-ORIGINAL 11 / A1 8 / A2 3 / REG140 / verify:be009 246` 要求不降低；本轮未修改生产源码/原测试，**生产测试与冻结回归未在本轮复跑（NOT_RUN）**；历史 Codex 归档的 246/246、140/140 仅作为历史执行者证据引用，不冒充本轮复跑。

## 7. 原反例、修正轨迹与合法对照（代表项）

| 反例 | CP0 RED | 修正后轨迹 | 相邻合法对照 |
|---|---|---|---|
| RV1-P1-01 陈旧 restore 清 tail + 非法新 offline | 动态复现（`1:offline:2`@4900、claim v5、queue v6） | `RV1-FIFO-01`：MIGRATE 中止、tail 保留、claim→TAIL、新 SHOW 合法 RUNNING、无第二会话 | 正常 SHOW→RUNNING→HIDE 建档 |
| RV3-P2-03 单转换两次广告提交 | 动态复现（同一 TICK `completed+rewarded`） | `TX-AD-01/02`：COMPLETED-only 合法中间态、REWARDED 恰一次、重复恢复不重复发奖 | 合法连续广告 `CE-05/LC-04` |
| RV4-P1-01 HIDE 无证仍建档 | 动态复现（claim OWNED、offline 建档） | `CP2-HIDEGATE-01`：首次 CLOCK_ERROR 零写入、SHOW 接管纠正后完成 | 合法门禁内 HIDE |
| RV4-P1-02 已观察失证仍发奖 | 静态反例 | `CP2-EVID-DEGRADE-01`：broken + AD_ABANDONED + 迟到回调拒绝 | `CP2-EVID-LEGAL-01` 正常奖励 |
| RV5-P1-02 可见 restore 期间 away 回调误拒 | 静态反例 | `CP2-AWAY--1/0/+1`：AWAY_WALL、窗口端点正确 | `expiresAt+1` 过期 |
| RV2-P1-01 LOCK 另采样改 target | 静态反例 | `CP2-TARGET-ROLLBACK/JUMP-01`：target=入口样本、不可变 | 正常恢复 |
| RV2-P1-02 旧档回调影响新档 | 静态反例 | `CP2-ASYNC-ID-01`：`STALE_ASYNC_EVENT`、B 正常结算 | B 自己的回调 |
| RV4-P1-03 孤儿 CREATED 永久阻塞 | 静态反例 | `CP2-ORPHAN-01`：`AD_ABANDONED` + `ORPHAN_CREATED_CLOSED`、新广告可用 | 同进程合法 CREATED |
| RV4-P2-02 业务日不滚动 | 静态反例 | `CP3-DAYROLL-TICK/OFFLINE/AD` | 同日内推进 |
| RV1-P2-02 oracle 盲区 | 探针 0 检出 | `RV1-FIFO-MUT-STALE` 检出 + INV-T16/T17 强化 | 合法 RUNNING |

## 8. 负控制、正向与边界

- 主套件保持 9/9：directed 场景、15 mutation、34 探针、16 正向、2 合法对照、30+ 边界矩阵、去重证明、formal/custom/lifecycle 枚举全部通过。
- CP4 新增 8 探针：`NEG-T17-EXEC-VERSION`、`NEG-T17-QUEUE-ORDER`、`NEG-T17-TAIL-RELEASE`、`NEG-T18-REWARDED-WITHOUT-COMPLETED`、`NEG-T18-REWARD-WITHOUT-TX`、`NEG-T13-COLLAPSED-COMMITS`、`POS-RETRY-CLOCK-01`、`POS-T17-T18-CLEAN`，全部 PASS。
- 扩展枚举（`rv6-cp4-enumeration.json`）：10 seeds、500,000 执行、0 违例、`nodeLimitHit=all-seeds`（每 seed 5 万）；FINAL 四结果各 1120 次、AD_REWARDED 四结果各约 1140 次、OFFLINE_CREATE/MIGRATE 四结果均有覆盖；RECOVER VALID/NONE 均覆盖；DELETE/NEWGEN/CRASH 均覆盖；formal/custom 深度 6 的 `HSHS` 样本各 3 条（0 违例）。定向 DFS 深度尝试 12 万步未产出样本（已披露），深度样本来自既有 BFS 域；扩展域自身受预算限制最大外部深度 4（如实披露，非完备证明）。
- 资源限制：枚举节点预算截断、模型经济摘要（`MODEL_PARTIAL`）、真实三槽/平台 `NOT_RUN` 均保留。

## 9. R4-G01～G10 自验

| Gate | 结论 | 依据 |
|---|---|---|
| G01 基线权限 | PASS（历史治理偏差保留） | 授权/接手/检查点链、固定 SHA、52 heads、白名单与受保护零差异；历史 G01 时序偏差/Codex 写入授权缺口不追溯治愈 |
| G02 缺陷追踪 | PASS | 19 项矩阵、原反例/修正/合法对照/oracle 证据；OBS 不关闭 |
| G03 契约 | PASS | `packages/apps/tests/config/docs` 对 R4 源码零差异；冻结测试未改；E/F 兼容映射与冻结断言一致；原 246/140 历史证据引用、本轮 NOT_RUN |
| G04 状态/坐标 | PASS | FIFO/tail/事务/身份/业务日规范与模型一致 |
| G05 模型 | PASS | 全部模型命令 exit 0；CP1 10/10、CP2 11/11、CP3 4/4、CP4 8/8、主套件 9/9 |
| G06 不变量/负控制 | PASS | T01–T18 映射；正/负控制与合法中间态；8 探针 |
| G07 组合覆盖 | PASS（有界披露） | 扩展 seeds/事件/四结果/恢复/世代；深度 6 `HSHS` 样本；预算截断与 DFS 空样本披露；无未处理合法失败 |
| G08 历史/回归 | PASS（运行时 NOT_RUN） | 历史证据/延期/NOT_RUN 保留；R5-B 运行时计划映射 |
| G09 文档/风险 | PASS | 唯一入口 + 详细规范/矩阵/契约/验收/限制一致；历史优先序 |
| G10 远端交付 | PASS（推送后读回） | 单父候选、白名单 diff、证据 SHA256、受保护零差异；实际远端 SHA 由外部读回记录 |

## 10. 真实命令、退出码与环境

环境：Node `v24.20.0`、npm `11.4.2`、git `2.50.1.windows.1`、win32 x64。完整命令日志：`evidence/rv6-rework/cp4/cp4-run-commands.txt`。

| 命令 | 退出码 |
|---|---|
| `node --test F07-R4/model/test/model.test.ts` | 0（9/9） |
| `node F07-R4/model/src/run-all.ts` | 0 |
| `node F07-R4/model/src/rv6-verify.ts` | 0（10/10） |
| `node F07-R4/model/src/rv6-cp2-verify.ts` | 0（11/11） |
| `node F07-R4/model/src/rv6-cp3-verify.ts` | 0（4/4） |
| `node F07-R4/model/src/rv6-cp4-verify.ts` | 0（8/8） |
| `node F07-R4/model/src/rv6-enumerate.ts` | 0（500,000 执行 / 0 违例） |

原始日志：`cp4/model-tests.log`、`run-all.log`、`cp1-regression.log`、`cp2-regression.log`、`cp3-regression.log`、`rv6-cp4-probes.log`、`rv6-cp4-enumeration.log`。

## 11. 新证据 SHA-256 与模型源码身份

| 文件 | SHA-256 |
|---|---|
| `cp4/cp4-run-commands.txt` | `ecf05c8c7229da468b303c656d7102f008a65190afbfccb065d1cd33716cdf36` |
| `cp4/model-tests.log` | `872ed14cf3ad17d6410397be4f60b2972d69eb549f4f2389c18e2cd80adcc670` |
| `cp4/run-all.log` | `16817f40712d3a0eb78abcef0d6d7695a319220195aca8bbf8918f2a9de58f43` |
| `cp4/cp1-regression.log` | `714248acc45eefaf55d041c74d609046a4191f4c74aa4e873b730fd0d4efaf5b` |
| `cp4/cp2-regression.log` | `e41132c3180b6f020eebfb66b771e0eb9168ed3a1170c0ccfbd5e38a89f367af` |
| `cp4/cp3-regression.log` | `51e5ac9808d63a26b2073c764f36beae510f2e9c56036a3bc050d5521fa8aad4` |
| `cp4/rv6-cp4-probes.json` | `95671b13bbf2686b9fdd3d0c75e56a00b47486a5dca250c212d34a171b799ac1` |
| `cp4/rv6-cp4-probes.log` | `40cf8d586b3186d0bfafe5805c9044bc256d72cbe9782defe6ee26c7124b354e` |
| `cp4/rv6-cp4-enumeration.json` | `8dac1b4dfa9a3916e49d703a74c0cb50a1f58a4a6effcaa178433f9d945dce38` |
| `cp4/rv6-cp4-enumeration.log` | `c53c42eb2207b8ebd80a3de09be160c2cf3520bc43bdf0f845d066d20f62ef98` |
| `cp4/source-identity.txt` | `8694f948c6c28f25defdddb5a6cd5be07b238871a214610c3f960919942e64eb` |

模型源身份（Git Blob）：完整列表见 `cp4/source-identity.txt`（types/engine-common/r4-model/invariants/scenarios/boundary/enumerator + RV6 五个验证脚本）。CP0–CP3 证据摘要见各自 `RV6_CP0/CP1/CP2/CP3_REPORT.md`。

## 12. 文件范围、冻结保护与远端读回

- 变更范围：仅 `reports/backend/BE-010-R5/`（七份待审批设计文档 + `F07-R4/` 设计/模型/证据/报告）。自固定候选 `b1531e9` 以来共 53 个文件变更，非白名单路径 0。
- 受保护路径：`packages/`、`apps/`、`tests/`、`config/`、`docs/`、根构建/锁文件对 R4 源码 `5d38012` **零差异**；动态/静态任务书、历史报告和原始证据未改写。
- 远端同步：每个 CP 均为单父正常提交、非 force 推送 `dev/be-010` 并独立读回；最终 CP4 提交推送后重新读取远端 HEAD 与文件（本报告发布后由外部读回记录）。
- `GITHUB_SYNC_PENDING`：CP4 推送与读回成功前不宣称同步；成功后仅本任务范围为 `NONE`。

## 13. OBS、MODEL_PARTIAL、NOT_RUN 与待裁决

- 保留 OBS-01/02/03/OBS-REW-01；保留原历史证据缺口、历史归档时序偏差与 G01 历史治理偏差（不追溯治愈）。
- `MODEL_PARTIAL`：真实经济公式与 BAIT/RESET/EXTENSION 配额组、真实三槽事务时序、Node `await` 的真实事件循环竞态。
- `NOT_RUN`：生产运行时、真实微信 SDK/存储锁、真机、多机型性能、24h、平台数据清除、`ISS-005`、`IF-012`、原 R5-B 运行时验收；原 `verify:be009` 246 与 REG140 本轮未复跑（依赖零改源码，历史证据引用）。
- 待负责人/主控裁决：负责人已接受的特殊跨重启限制仅按原范围保留；其他 OBS 不自动关闭。

## 14. 已完成、未完成与同步状态

- 已完成：接手/CP0/CP1/CP2/CP3/CP4 设计与参考模型整改；19 项逐项证据；全量模型回归；文档统一；每个检查点提交/推送/读回。
- 未完成：独立审核（`UNASSIGNED`，须负责人另行直接任命）；负责人最终裁决与设计冻结；R5-B 生产实施；真实运行时/平台验证。
- `GITHUB_SYNC_PENDING`：CP4 推送读回后 `NONE`（本任务范围）。

## 15. 主控复核所需固定材料

1. 本报告与 `RV6_CP0/CP1/CP2/CP3_REPORT.md`、`RV6_DEFECT_TRACKING_MATRIX.md`、`RV6_CP0_FROZEN_COMPAT_ANALYSIS.md`。
2. 最终候选完整 SHA（推送后读回）、父链、白名单 diff、受保护路径零差异证明。
3. `evidence/rv6-rework/cp0..cp4/` 原始日志、逐事件 JSON、枚举统计与 SHA-256 清单。
4. 七份设计文档 + `CONTRACT_TRACEABILITY` + `IMPLEMENTATION_ACCEPTANCE_PLAN` + `INVARIANT_VERIFICATION_MATRIX` + `OPEN_DECISIONS_AND_LIMITS` 的 RV6 修订。
5. 模型源码/测试（`F07-R4/model/src`、`test`）与五个 RV6 验证脚本。

**声明**：本报告是执行者自验，不构成独立审核 PASS、负责人 FINAL_PASS、设计冻结或 R5-B 授权。完成推送与远端读回后停止，等待 GPT-6.2 主控复核与负责人裁决。
