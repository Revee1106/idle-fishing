# BE-010-R5-A2-F07-R4 · RV6 CP1 检查点报告（WP-A + WP-B）

- 日期：2026-12-11（Asia/Taipei）。
- 状态：CP1 `COMPLETE_WITH_MODEL_AND_DESIGN_UPDATES`；父任务 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED` 不变。
- 执行者：负责人指定 `DeepSeek 4.1 Flash 1017`；宿主 QoderCN / Qoder Desktop / Windows 10.0.19045 / Git Bash；实际底层路由、会话 ID、额度 `UNKNOWN`。
- 输入基线：CP0 归档 `7027a53`（其父 `1a65fc3`、接手 `7f260cd`）；固定候选 `b1531e9`；R4 源码 `5d38012`；BE-009 冻结 `03c64fc6`。

## 1. 本检查点范围

WP-A（生命周期、FIFO、恢复责任）与 WP-B（物理事务与持久化确认）联合整改。先固定 CP0 的 RED 轨迹（RV1-P1-01 / RV3-P2-03 / RV4-P1-01 已复现），再修改模型与设计：

1. **单一 FIFO 执行者**：全局 `taskOrder`（通知到达序）+ `exec`（唯一执行任务）；`DEQUEUE_*` 乱序返回 `FIFO_ORDER`、执行中返回 `BUSY`；每条 SHOW 通知都入队一次尝试（重复 SHOW 可重试，通知去重 ≠ 任务去重）。
2. **合法 RUNNING/tail 释放门禁**：`MIGRATE` 仅在 `restore.showVersion === version`、队列为空、无执行任务、claim 全部处置且 `tail.persistedThrough >= cursor`（或本转换内 WORLD_ONLY 已持久化）时清 tail 并发布 `RUNNING`；否则停在 `BACKGROUND` 保留责任（`TAIL_RELEASE_DEFERRED`）。
3. **恢复责任分类（RV5-P1-01）**：同进程 `RECOVER` 按 A–H 分类：A/B 继续原 offline；C/D（final 已确认、tail 存活）仅 WORLD_ONLY；E（未落盘 HIDE claim）claim 接管按原冻结公式重建；F（无 claim 普通在线失败、`wall>cursor`）保留冻结合成；H 冷启动保留已接受限制。禁止一律合成或一律 tail。
4. **统一物理事务**：`pendingTx/txLog` + `TX_IO(kind, outcome)` 覆盖 `OFFLINE_CREATE / LOCK / OFFLINE_ADVANCE / WORLD_TAIL / AD_COMPLETED / AD_REWARDED / MIGRATE`（`FINAL` 保持既有 `FINAL_IO` 实例）；四结果 `OK / IO_FAIL / UNCERTAIN_APPLIED / UNCERTAIN_NOT_APPLIED`；未确认不得推进账本、发奖、发布终态。
5. **两次广告提交分离**：`AD_COMPLETED` 与 `AD_REWARDED` 为两个事务；`completed+1, rewarded=0` 为合法中间态；`AUTO` 模式也记录两条 `txLog` 确认；重复恢复不重复发奖。
6. **oracle 强化**：INV-T13 接受合法中间态并要求两次提交日志；INV-T16 强化 tail 释放条件（版本/队列/claim/persistedThrough）；新增 INV-T17（FIFO/合法 RUNNING）与 INV-T18（事务确认分离）。

## 2. 模型与文档变更

模型（`F07-R4/model/`）：

- `src/types.ts`：`TaskRec/TxKind/TxOutcome/PendingTx/TxLogEntry`；状态新增 `taskSeq/taskOrder/exec/pendingTx/txLog`；事件新增 `TX_IO`。
- `src/r4-model.ts`：FIFO 出队与执行者；`MIGRATE` 门禁；A–H 恢复分类；事务暂存/应用/恢复；广告两次提交拆分；HIDE 任务完成后进入 `BACKGROUND`；CRASH/RECOVER/DELETE/NEWGEN 清理任务与事务内存态。
- `src/invariants.ts`：INV-T06/T13/T14/T16 修订；新增 INV-T17/T18；`TRANSITION_READ_FIELDS` 纳入新状态。
- `src/enumerator.ts`：`stateKeyV2` 纳入 `taskOrder/exec/pendingTx/txLog`；候选事件新增 `TX_IO` 四结果、`FINAL_IO` 四结果、`RECOVER NONE`、`DELETE/NEWGEN`；FIFO 出队仅提供队首类型。
- `src/scenarios.ts`：`REW-01` 与 `MR3-COMMITTED` 按单一 FIFO 调整微步骤（断言、报告区间、ledger 期望不变；`REW-01` 的 HIDE 任务在 restore 的 FINAL 退出后执行，`MR3-COMMITTED` 增加 `DEQUEUE_HIDE` 消费 TAIL claim）。
- `src/rv6-verify.ts`（新增）：CP1 场景与独立断言。

设计文档（RV6 CP1 修订）：

- `R5_B_DESIGN_BASELINE.md` §7/§8/§10/§14：FIFO、A–H 分类、事务四结果、两次提交、作废“一律合成/一律 tail”。
- `LIFECYCLE_TRANSITION_DESIGN.md`：新增维度 11/12；L4 单一 FIFO 与合法 RUNNING 边界；L3/E/F 分类；§4 行 13/14；§7 恢复表新增 E/F/重试行。
- `BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`：FIFO 约束、§5.5 A–H 分类、防重复与结论更新。
- `F07-R4/STATE_TRANSITION_SPEC.md`：§2/§3 状态与事件、§4.3/§4.4/§4.4.1/§4.8/§4.10 更新、§4.12 统一事务模型表。
- `INVARIANT_VERIFICATION_MATRIX.md`：T13/T16 更新，新增 T17/T18 与 CP0/CP1 证据。
- `F07-R4/OPEN_DECISIONS_AND_LIMITS.md`：禁止项更新；AUTO/STAGED 分域说明。
- `F07-R4/RV6_DEFECT_TRACKING_MATRIX.md`：WP-A/B 状态更新。

## 3. 验证结果（实际执行）

环境：Node `v24.20.0`，npm `11.4.2`，git `2.50.1.windows.1`，win32 x64（详见 `cp1-run-commands.txt`）。

| 命令 | 退出码 | 结果 |
|---|---|---|
| `node --test F07-R4/model/test/model.test.ts` | 0 | 9 tests / 9 pass（既有 directed 场景、负控制、探针、正向、边界、去重、枚举全部保持） |
| `node F07-R4/model/src/rv6-verify.ts` | 0 | 10/10 CP1 场景通过 |
| `node F07-R4/model/src/run-all.ts` | 0 | 既有全量 runner 通过（directed 场景/负控制/INV/边界/去重/枚举） |

CP1 场景（`evidence/rv6-rework/cp1/rv6-cp1-verify.json`）：

| 场景 | 覆盖 | 结果 |
|---|---|---|
| RV1-FIFO-01 | 陈旧 restore 不清 tail/不发布 RUNNING；HIDE claim→TAIL；新 SHOW 合法 RUNNING；无第二会话/报告 | PASS |
| RV1-FIFO-MUT-STALE | 负控制：撤回的陈旧行为被 INV-T16 检出并出现非法 offline | PASS |
| FRZ-E-01 | 冻结测试 `:213–232` 类比：HIDE 建档 IO_FAIL → claim 接管同一 `1:offline:1` → 一份报告 | PASS |
| FRZ-F-01 | 冻结测试 `:298–329 realHide=false` 类比：普通在线失败 → 同进程合成 → 一份报告 | PASS |
| FRZ-C-01 | MR3-UNCERTAIN：final 采纳 → tail，不建 offline/额度/收益/第二报告 | PASS |
| TX-AD-01 | COMPLETED 已确认、REWARDED 失败 → 合法中间态 → 恢复补发恰一次 | PASS |
| TX-AD-02 | COMPLETED UNCERTAIN_APPLIED → 采纳后补发一次；重复 TICK 不重复 | PASS |
| TX-TAIL-01 | tail WORLD_ONLY 提交未落盘 → 不发布 RUNNING/不推进 persistedThrough；恢复重试恰一次 | PASS |
| TX-MIG-01 | 迁移提交在飞行中收到 HIDE → 提交生效、HIDE 任务随后建档 | PASS |
| FIFO-ORDER-01 | 乱序出队 `FIFO_ORDER`；同刻 HIDE/SHOW 为真实零 | PASS |

## 4. 缺陷状态（WP-A/WP-B 部分）

- RV1-P1-01 / RV1-P2-02 / RV3-P2-02 / RV1-P2-01 / RV3-P2-03：`CP1_MODEL_FIXED`（模型 + 场景证据）；最终关闭仍由主控复核。
- RV5-P1-01：`CP1_FROZEN_COMPAT_SCENARIOS_PASS`（E/F/C 场景与冻结断言映射），不需要负责人裁决冻结冲突。
- RV4-P2-01：`CP1_PARTIAL`（重复 SHOW 已入队；时钟纠正后的专项重试在 CP2 验证）。
- RV3-P2-01：`CP1_PARTIAL`（事件域已补四结果/RECOVER NONE/DELETE/NEWGEN；§5.4 必验域与覆盖统计在 CP4）。
- 其余 11 项按 WP-C/D/E/F 在 CP2–CP4 处理；全部 OBS/MODEL_PARTIAL/NOT_RUN 保留。

## 5. 证据身份（SHA-256，原始字节）

| 文件 | SHA-256 |
|---|---|
| `evidence/rv6-rework/cp1/cp1-run-commands.txt` | `92d5c8ea7443201f257bda51268bc00e561dcc3513035f67a8f590b66bde658a` |
| `evidence/rv6-rework/cp1/model-tests.log` | `cf392d81f3eb3bf2c41b53c021b75d5998645af72fe24061675281147fbd5e5e` |
| `evidence/rv6-rework/cp1/run-all.log` | `d05b6ce11469a87caa611c38929587c9c323ac607cdb727a9dfb84ec60cb54b8` |
| `evidence/rv6-rework/cp1/rv6-cp1-verify.json` | `7485d2a24e526430a1a3da4423dba63389181d9cffec7860b3ff3ecb41563c4b` |
| `evidence/rv6-rework/cp1/rv6-cp1-verify.log` | `714248acc45eefaf55d041c74d609046a4191f4c74aa4e873b730fd0d4efaf5b` |
| `evidence/rv6-rework/cp1/source-identity.txt` | `cd905dd97db667e215edfd536a59ffd8bbd16b177c09879105732f10d69cf3e4` |

## 6. 限制与下一门禁

- 真实三槽/文件锁、真实经济、微信 SDK/真机/24h：`NOT_RUN`；模型 PASS 不等于生产运行时。
- `AUTO` 模式为原子等价抽象，事务四结果与并发交错由 `STAGED` 定向场景覆盖；完整联合枚举与覆盖统计在 CP4（WP-F）。
- 下一检查点 CP2（WP-C + WP-D）：首次 target 采样绑定、所有建档路径冻结门禁（RV4-P1-01）、广告证据降级（RV4-P1-02）、恢复窗口 away 证据（RV5-P1-02）、异步身份/NEWGEN 隔离/孤儿 CREATED（RV2-P1-02、RV2-P2-01、RV4-P1-03）。
- 状态：`RV6_SYSTEMATIC_REWORK_CP0_CP1_DONE / CP2_PENDING`；父任务 `BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED`。
- `GITHUB_SYNC_PENDING`：本检查点推送并远端读回后 `NONE`（仅本检查点范围）。
