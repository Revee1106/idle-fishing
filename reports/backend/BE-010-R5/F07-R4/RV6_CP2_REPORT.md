# BE-010-R5-A2-F07-R4 · RV6 CP2 检查点报告（WP-C + WP-D）

- 日期：2026-12-11（Asia/Taipei）。
- 状态：CP2 `COMPLETE_WITH_MODEL_AND_DESIGN_UPDATES`；父任务 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED` 不变。
- 执行者：负责人指定 `DeepSeek 4.1 Flash 1017`；宿主 QoderCN / Qoder Desktop / Windows 10.0.19045 / Git Bash；实际底层路由、会话 ID、额度 `UNKNOWN`。
- 输入基线：CP1 归档 `6f28eaa`；固定候选 `b1531e9`；R4 源码 `5d38012`；BE-009 冻结 `03c64fc6`。

## 1. 本检查点范围与实现

### WP-C 时间坐标、门禁与广告证据

1. **首次 target 与恢复入口同一样本（RV2-P1-01）**：`RESTORE_STEP START` 的严格门禁、合成判定、`WORLD_ONLY` 尾目标与 `LOCK` 的 `target=min(w,deadline)` 全部改用恢复入口采样 `(snapMono, snapWall)`；`LOCK` 子步骤携带的 m/w 不再参与 target 决策。模型 `CP2-TARGET-ROLLBACK-01/JUMP-01` 证明回拨（1999）与前跳（9000）均不改变入口样本决定的 target=3000，且 `target>=settledUntil`。
2. **全部建档路径的冻结门禁（RV4-P1-01）**：`ensureOwnership` 在 `a` 不可证明时保留 `HIDE_SAMPLE_UNPROVEN` 诊断，但先执行 BE-009 在线门禁 `H-wX>tol → CLOCK_ERROR`（零写入、claim 保留）。`CP2-HIDEGATE-01`：首次 `w=7500`（H-w=2500>tol）不建档/不消费/不改 C；FIFO 下由后续 SHOW 以纠正后的采样接管并完成建档，报告 `[1000,11400]`。CE-07 场景在新语义下仍通过（第一次拒绝、第二次完成）。
3. **在途广告证据降级（RV4-P1-02）**：PF 业务采样观察到 `|Δm-Δw|>tol` 时记录 `CLOCK_CROSS_DEGRADED` 并将在途 PROVEN 请求 `broken`，业务继续推进；`mapReceipt`/`adClockNow` 不再用已失证直线服务旧请求，仲裁/看门狗给出有界终态。`CP2-EVID-DEGRADE-01`（98s 偏差 → `AD_ABANDONED`，迟到回调 `NO_SESSION`）与 `CP2-EVID-LEGAL-01`（750ms 偏差 → 正常奖励）对照。
4. **SHOW 已通知、restore 未完成时的 away 证据（RV5-P1-02）**：`away` 责任由匹配的 `resume` 结束，而不是 SHOW 通知；`mapReceipt`/`adClockNow` 的墙钟分支改为“`away` 存活 + 未 `broken`”，允许可见 restore 窗口内的可信回调。`CP2-AWAY--1/0/+1` 覆盖窗口端点；`REWARDED`/`AD_EXPIRED` 与冻结 `:298–329` 语义一致。

### WP-D 异步身份、活性与 NEWGEN 隔离

5. **异步事件来源身份（RV2-P1-02）**：`LAUNCH/RECEIPT/WATCHDOG` 支持 `requestId`；携带来源时与当前请求/看门狗不匹配即 `STALE_ASYNC_EVENT`，不触碰新档 session/映射/计时/奖励。`CP2-ASYNC-ID-01`：旧档 A 的延迟回调在 B 活跃时被拒绝，B 正常结算一次。
6. **NEWGEN 全量隔离（RV2-P2-01）**：NEWGEN 清理 `advanceLedger/basisLedger/notifications/diag/txLog/reports/quota/任务队列/执行者/事务`，并重置 `lastCompletedShowVersion/migrateRequested/storageReason/clockFrozen`。`CP2-NEWGEN-01`：旧报告/配额/来源链/通知/事务全部清空，新档首个 TICK 的账本从新 cursor 连续；同档时钟世代变化（CRASH）不清配额/报告（原 `MR2-SAMEGEN` 保持）。
7. **孤儿 CREATED 有界终态（RV4-P1-03）**：CRASH 时把未能继承启动所有者的 CREATED/SHOWING 请求标记 `orphaned`；正式端口在前台仲裁中以 `AD_ABANDONED`（`ORPHAN_CREATED_CLOSED`）终结，不再永久 `AD_IN_PROGRESS`。`CP2-ORPHAN-01`：冷启动恢复后孤儿被关闭，随后新广告可创建。

### 一致性调整

- 入口样本同一性使原场景中依赖 LOCK 子步骤 wall 的目标/世界段变化；按 RV2-P1-01 修正 `IL-01`（target 4210）、`REW-01`（entry 2700、世界段 3100）、`CE-10`（世界段起点 1100）、`MR3-UNCERTAIN`（尾 27100）、`MR3-COMMITTED`（尾 4800）的期望值；断言语义（不可变 target、OFFLINE 不越 target、单报告、tail/WORLD_ONLY）保持不变。
- `CE-06`/`BND-02` 的恢复门禁样本改到 `DEQUEUE_SHOW`（showTask 执行时刻），符合冻结 `restoreForeground` 入口采样语义。
- `CP1` 的 `RV1-FIFO-01` / `TX-TAIL-01` 期望 cursor 按入口样本更新（5400 / 3400）；CP1 证据目录保持原提交内容不变。

## 2. 验证结果（实际执行）

环境：Node `v24.20.0`，npm `11.4.2`，git `2.50.1.windows.1`，win32 x64（`cp2-run-commands.txt`）。

| 命令 | 退出码 | 结果 |
|---|---|---|
| `node --test F07-R4/model/test/model.test.ts` | 0 | 9 tests / 9 pass（既有场景、负控制、探针、正向、边界、去重、枚举） |
| `node F07-R4/model/src/rv6-cp2-verify.ts` | 0 | 11/11 CP2 场景通过 |
| `node F07-R4/model/src/run-all.ts` | 0 | 既有全量 runner 通过 |

CP2 场景（`evidence/rv6-rework/cp2/rv6-cp2-verify.json`）：`CP2-TARGET-ROLLBACK/JUMP-01`、`CP2-HIDEGATE-01`、`CP2-EVID-DEGRADE/LEGAL-01`、`CP2-AWAY--1/0/+1`、`CP2-ASYNC-ID-01`、`CP2-NEWGEN-01`、`CP2-ORPHAN-01`，全部 PASS。

## 3. 缺陷状态（WP-C/WP-D 部分）

- RV2-P1-01 / RV4-P1-01 / RV4-P1-02 / RV5-P1-02 / RV2-P1-02 / RV2-P2-01 / RV4-P1-03：`CP2_MODEL_FIXED`（模型 + 场景证据）；最终关闭由主控复核。
- RV3-P2-04：`CP2_PARTIAL`（CP2 场景包含适用前提命中与合法对照；全量正向/负控制矩阵在 CP4）。
- 其余 8 项（WP-E/WP-F 及 CP1 遗留 PARTIAL）按 CP3/CP4 处理；OBS/MODEL_PARTIAL/NOT_RUN 保留。

## 4. 证据身份（SHA-256，原始字节）

| 文件 | SHA-256 |
|---|---|
| `evidence/rv6-rework/cp2/cp2-run-commands.txt` | `1704974a3bcbb00dd6916fbb47c5b946feaeb11a78d1ed4b3fc093f6a218d867` |
| `evidence/rv6-rework/cp2/model-tests.log` | `b5e61f60aa369864297a2d89fbc7b2e615a9c464e458d0dc694b90503214796b` |
| `evidence/rv6-rework/cp2/run-all.log` | `bdccbbb849a4672a10cb442818c52c08f848dff6535dca4482f9d8cdd5567cc4` |
| `evidence/rv6-rework/cp2/rv6-cp2-verify.json` | `5d1fe5d057db41fdf7581c8c18180fb985ff4cc6a51cdf36b3c217442e22586c` |
| `evidence/rv6-rework/cp2/rv6-cp2-verify.log` | `e41132c3180b6f020eebfb66b771e0eb9168ed3a1170c0ccfbd5e38a89f367af` |
| `evidence/rv6-rework/cp2/source-identity.txt` | `d0befc29affec91419e19163a2755037945093bf18e905f5a1fedbad98c268ba` |

## 5. 限制与下一门禁

- 真实三槽/文件锁、真实经济、微信 SDK/真机/24h：`NOT_RUN`。
- `stagedTx` 定向事务与 `AUTO` 主枚举为可证明分域；CP4 补齐 §5.4 必验域、联合交错与覆盖统计。
- 下一检查点 CP3（WP-E）：业务日在所有确认推进路径的滚动（RV4-P2-02）、冻结规则表达（禁止 `cursor<=deadline` 错误表述）、唯一权威设计入口与全部引用的详细规范/矩阵/验收一致化（RV5-P2-01）。
- 状态：`RV6_SYSTEMATIC_REWORK_CP0_CP1_CP2_DONE / CP3_PENDING`；父任务不变。
- `GITHUB_SYNC_PENDING`：本检查点推送并远端读回后 `NONE`（仅本检查点范围）。
