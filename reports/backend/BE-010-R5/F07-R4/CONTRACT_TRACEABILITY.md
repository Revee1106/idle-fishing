# BE-010-R5-A2-F07-R4 · 契约与消费者追踪矩阵

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（RV6 CP3 修订）；R5-B 运行时全部 `NOT_RUN`
- **固定源码**：R4 `5d380120cdb4b39801c2265f0858feb801f1a508`；BE-009 冻结 `03c64fc6e1057c9cee8c813450d1b43b447384f4`
- **行号口径**：本文件行号为上述 R4 源码实际定位（对原独审报告中偏差行号的修正以本表为准）

---

## 1. 冻结设计决议（FINAL_DESIGN_SPEC）落地对照

| 决议 | 冻结要求 | R4 源码锚点 | 设计保持方式 | 模型断言 |
|---|---|---|---|---|
| D-01 | `AdProvider` 正式端口；`epoch:ad:nextSeq` | `application.ts:952`、`:870` | 不改端口/ID 规则 | CE-05/LC-04 |
| D-02 | 应用记录可信接收时间；同步 `onResult` | `:975-990` | 登记瞬间固定映射 | LC-04/CE-08 |
| D-03 | 后台不是失败；可信证据正常发奖；禁止夹取/追溯 | `ad-time.ts:39-83`、`:1123` | `away` 墙钟映射 + 端点严格 | LC-07 |
| D-04/D-05 | 活动窗口阻断 19 类写 | `:792-793`、`:745` | `AD_IN_PROGRESS` 保留 | CE-04（R3 死锁/ R4 恢复） |
| D-09 | COMPLETED/REWARDED 分别物理提交 | `:1128-1151` | 同任务连续两次提交 | LC-04 |
| D-11 | GOLD 资格以发起时 `C` 为准 | `ad-policy.ts:128` | 业务 `C` 不变 | ACC-CROSSDAY |
| D-15 | 有效结果优先于超时；终态不撤销 | `:1115-1125`、`:1050` | 回调优先、终态守卫 | LC-04/CE-08 |
| D-17 | 应用 `AdArbiter` 负责超时；看门狗兜底 | `:1163-1172`、`:1069-1084` | 严格 `>`；`+5000ms` | CE-08 |
| D-18 | 活动三态持续预留；REWARDED 同事务兑现 | `ad-reward.ts`、`save-validation:163` | 不动 | LC-04 |
| D-19 | 后台完成时间精确映射；禁止夹取 | `:1135`、`ad-time.ts` | 映射固定、无 clamp | CE-08/LC-07 |

## 2. 冻结物理校验（不可修改）与设计响应

| 冻结约束 | 位置 | 设计响应 |
|---|---|---|
| `cursorMs <= highWaterMs`；`quotaDay===businessDay(cursorMs)` | `save-validation.ts:111-112` | 业务 `C` 轴；恢复 `w>=H` |
| `offline.startedAt<=settledUntil<=min(target,deadline)`；`settledUntil<=cursorMs`；**`cursorMs` 可合法超过 `deadline`**；`lostMs=max(0,cursor-deadline)` | `:123-134` | `start=C` 恒成立（REV-03）；target 一次性锁定（MR2-P1-01）；RV5-P2-01 已修正原表误写的 `cursorMs<=deadline` |
| `request.createdAt<=cursorMs`；`completedAt∈[createdAt,expiresAt]` | `:159-161` | 入口样本；严格窗口 |
| `ads.completedAt` 不可变；终态字段规则 | `:693-699` | 登记固定、单向终态 |
| 恢复零回拨 `wall>=highWater` | `save-repository.ts:516`、`application.ts:1428`、`recovery-clock.test.ts` CLOCK-R01 | 两档门禁（REV-06） |
| `offline.target` 一经写入不可变；OFFLINE 不越 target | `save-validation.ts:518-526`、`engine/advance.ts:25-30` | 一次性锁定；第二段 WORLD_ONLY（MR2-P1-01） |
| `session.id=epoch:offline:nextObjectSeq`；报告 id 由会话派生 | `application.ts:1349/1492-1508`、`save-validation.ts:136-149` | 独立身份序列；一份会话一份报告（MR2-P1-03） |
| 新档仅由已确认 `DELETED` 初始化；清空 reports/usedByDay/序列 | `application.ts:645-671`、`engine/state.ts:43-90` | NEWGEN 隔离（MR2-P1-02） |
| final 已确认的同进程恢复不得合成新 offline；已接受冷启动合成为例外 | `application.ts:1439-1454`（根因） | C/D→`RECOVERY_TAIL`；E/F 保留冻结接管/合成；H=`synth='COLD'`（MR3-P1-01/P2-01 / RV5-P1-01） |
| 迁移前 `!offline && !activeAdPending` | `save-migration.ts:111` | 门控拆分支（REV-11） |

## 3. 广告时间消费者（21 处，REV-12 补全）

见 [R5_B_DESIGN_BASELINE.md](../R5_B_DESIGN_BASELINE.md) §6 完整表。新增/修正列出：`application.ts:830-833`（首建对齐）、`:1123-1125`（回调窗口）、`:1174-1213`（conclude 全路径）、`save-validation.ts:159-161`、`save-retention.ts:52`、`game-core/src/engine/start.ts:38,42`、`world.ts:29,42,51,60`、`views.ts:239`。原独审 21 处清单全部纳入；原报告个别行号（如 `save-validation.ts:125`）以实际 `:130` 为准，语义结论不变。

## 4. 原测试与历史验收映射

| 原验收 | 内容 | R4 设计影响 | 模型证据 | R5-B 要求 |
|---|---|---|---|---|
| `r4-time-evidence.test.ts:358-381` | 自定义端口冷游标广告：`SHOWING`→`FAILED/AD_TIME_UNVERIFIED`、无 `completedAt`、无配额 | **零语义变化**（UNPROVEN 契约保持）；恢复分支不触碰该路径 | CE-05（R4 反向：精确对齐成功；R3 失败） | 原样绿测 |
| `r4-time-evidence.test.ts:332-356` | 报告提交期第二次 HIDE 保留已登记回调 | `onHide` 不再重建 `away`；`away` 由首个 HIDE 建立；`hideTask` 建档 #2 | CE-10（中断/配对）；模型不回退该断言 | 原样绿测 |
| `r4-time-evidence.test.ts` reset 用例 | 后台 `mono` 重置后 `away` 墙钟映射成功 | 保留（`away` 分支仅墙钟门禁 + 可比校验） | LC-07 变体/CE-08 对照 | 原样绿测 |
| `ad-flow.test.ts:108-168` | 自定义端口 `GOLD/BAIT/RESET/DUPLICATE` 首条广告 `REWARDED` | 精确 `C==w` 出生证明 + 同任务对齐（REV-05） | CE-05/LC-04 | 原样绿测 |
| `be-009/recovery-clock.test.ts` CLOCK-R01 | 恢复回拨 1ms → `CLOCK_ERROR` | 零回拨门禁保持（REV-06） | CE-06/MUT-06 | 原样绿测 |
| `r2-version.test.ts` 5/5 | 迁移顺序与守卫 | 门控拆分支不改变既有顺序 | CE-11 | 原样绿测 |
| `GATE-ORIGINAL` 11 项 | Gemini R4 探针转绿 | 统一协调器/责任/证据修复对应 | `DEFECT_CLOSURE_MATRIX` | R5-B 全绿 |
| `GATE-A1` 8 项 / `GATE-A2` 3 项 | 设计红测转绿 | 同上 | 同上 | R5-B 全绿 |
| `GATE-REG140` | 140 项零修改 | 公开契约零变更 | 模型不修改测试 | R5-B 全绿 |
| `verify:be009` 246 项 | BE-009 冻结回归 | `save-*` 零修改 | — | R5-B 246/246 |

## 5. 公共契约零变更声明

- 无新错误码；`AdProvider/AdRequest/AdPlaybackResult/SaveEnvelope` 不变；`BEGIN_AD` 公开语义不变。
- 内部新增仅内存：`born/anchor/broken/mappingSource`、`claim/away/ledgers`；不持久化、不进 `SaveEnvelope`。
- `AdTimeEvidence`（`ad-time.ts`）与 `application.ts` 为唯一允许修改范围；其余冻结文件零 diff（提交前校验）。

## 6. INV → 原验收 → 模型断言映射

| INV | 条款 | 模型场景 | 未来 ACC |
|---|---|---|---|
| T01 | 基线 §6.3、PF-5 | CE-05/CE-08、LC-04 | ACC-TIME/EXP/F07-LINEAGE |
| T02 | PF-4、§2.2 | CE-01/LC-01 | ACC-TIME-01..07 |
| T03 | 基线 §3 | CE-05 | ACC-COLD/CUSTOM |
| T04 | §4、4.1 | CE-02A/02B | ACC-ADV/F07-AHEAD |
| T05 | §7、5.3 | CE-10/LC-10B | ACC-INTERVAL/LIFE |
| T06 | 所有权矩阵 §3–§5 | CE-01/03/07/10 | ACC-F07-OWN/ZERO/CELL |
| T07 | 基线 §5、CE-04 | CE-04/CE-05/LC-04 | ACC-UNPROVEN/F07-RECOVERY |
| T08 | `:975-990`、`:693` | LC-04/CE-08 | ACC-AD/F07-RECOVERY-03 |
| T09 | PF-5、§6.3 | LC-04 | ACC-TIME-08/EXP |
| T10 | BE-009 冻结 | CE-03/CE-06 | ACC-F07-GATE/OWN |
| T11 | 消费者矩阵 | CE-02B/08/09 | ACC-E0/ADV/SDK |
| T12 | §7、§5.1 | CE-01/10 | ACC-INTERVAL/SAMPLE |
| T13 | §8 | LC-04 | ACC-AD-PHYS/UNCERTAIN |
| T14 | §9 | CE-11 | ACC-MIGRATE |
| T15 | 身份/世代（MR2-P1-02/03） | CE-10B、MR-ID、GEN/DEL | ACC-IDENTITY/NEWGEN |
| T16 | RECOVERY_TAIL（MR3） | MR3-P1-01/P2-01、FC-T05 对照 | ACC-RECOVERY-TAIL/COMMIT |
