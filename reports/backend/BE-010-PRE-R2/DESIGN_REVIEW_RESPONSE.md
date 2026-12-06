# BE-010-PRE-R2 · 定点设计回应

- 整改起点：`be9123b35a7fe23174e1231b00cf9927a4ffc19e`
- 分支：`dev/be-010`
- 本轮仅处理六项定点问题；不重开已认可的 PRE 设计，不改生产代码/契约/配置/测试。
- D-03、D-05 产品规则保持不变；**D-17/D-18/D-19 不再标记为已批准**，本文件给出待审核设计。

---

## PRE-R2-01 · 统一广告有效期及可信时间

**问题**：R1 用 `startedWallMs + requestTimeoutMs` 重开窗口，并以墙钟合法性/未 frozen 认定可信，不符合正式语义。

**R2 设计**（`FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` §1～§5）：

- `expiresAt = createdAt + requestTimeoutMs` 始终为逻辑业务时间；SDK 延迟启动只消耗窗口，不重置。
- 可信接收时刻来自**平台回调交付瞬间的采样**（`receivedAtMonotonicMs/receivedAtWallMs`），而非 `.then` 执行时刻。
- 前台用锚点世代精确映射 `receiptLogical = anchorLogical + (receiptMono - anchorMono)`。
- 后台用离线会话 `{startedAt, startWall, allowance}` 精确映射，并要求墙钟/单调差在容差内。
- 无法建立唯一精确映射 → `AD_TIME_UNVERIFIED`；**禁止 min/max/clamp 合法化**；**禁止 cursorAtProcessing 代替完成时间**。
- 给出八类时间轴对照（T1～T8），覆盖延迟启动、expiresAt 边界、单调/墙钟不一致、前台延迟处理、后台成功、锚点重建、墙钟异常、离线跨期。

**结论**：现有 `AdProvider.show` 只返回状态字符串，无法提供平台接收时刻并区分结算与 `.then`，**PRE-R2-01 判 CONTRACT_BLOCKED**；最小契约调整见该文 §7。

---

## PRE-R2-02 · 超时终态与应用仲裁

**R2 设计**（同文 §6）：

- 正式有效期结束且无有效证据 → `FAILED/AD_EXPIRED`；有效结果但队列延迟 → 先处理证据，不超时。
- 正常超时与看门狗分离：看门狗仅处理平台 Promise 未决，`requestTimeoutMs + watchdogGraceMs` 有限上限；不延长领奖期限；时钟异常 → `AD_WATCHDOG_CLOCK_ERROR`，不无限阻塞。
- 不撤销已确认终态；不破坏 FIFO（仲裁在既有推进任务内，回调/看门狗追加队尾）。
- 全部真实引擎路径逐一列出：在线推进、命令前置推进、OFFLINE、WORLD_ONLY、恢复、tick、核心直接调用（不再负责广告终态）、看门狗。
- 核心职责迁移：`expireRights` 移除广告终态、`nextRightsAt` 移除广告边界；旧断言迁移（BE-006 `boundary.test.ts:132-145`）单独列明，**待批准，本轮不改**。

---

## PRE-R2-03 · 活动请求与 BAIT 预留统一

**R2 设计**（`REWARD_RESERVATION_AND_VERIFICATION_SPEC.md` §1）：

- `CREATED/SHOWING/COMPLETED` 均持续预留，只要仍具备合法获奖励可能性；`FAILED/CANCELLED` 终态后释放；`REWARDED` 同事务兑现并释放。
- 移除冻结 `baitReservation` 中 `pending && expiresAt < cursorMs` 的释放分支（BE-010 实现阶段）。
- 同步调整 `nextRightsAt/expireRights` 的旧超时依赖。
- 逐项复核购买、自动补货、普通鱼饵奖励、事件/成就奖励、结算校验、BAIT 兑现、GOLD 报告保留、发起日配额保留。
- 覆盖示例：上限 10、已有 7、预留 2，普通奖励 3/5 只实发 1，广告成功兑现 2，最终 10；不制造人为冻结冲突。

---

## PRE-R2-04 · 确定性广告奖励事务验证

**R2 设计**（同文 §2）：

- 唯一权威纯变换 `applyAdReward(T_ad)`，应用与仓库共用，不复制公式。
- 输入：已确认 COMPLETED 物理前态、请求锁字段、配置/版本、`rewardAt`、正式引擎。
- 步骤：直接权益、配额、终态、AD 流水、合法级联、R5 保留、`stateRevision`、对象分配水位。
- 仓库在 `save-repository.ts:400-403` 插入点，以 `scan.complete[0].state` 重算并 `canonicalStringify` 精确比较；普通提交与 `recoverScan` 等价执行。
- 前态纪律：发奖前先提交普通推进；不得混入未确认变化；不得用内存候选替代物理前态；失败/不确定时等待。
- 覆盖五类权益、金币/XP/鱼饵级联、容量 1/2/3、AD 流水裁剪、未提交推进、提交/恢复一致性、终态后普通业务。
- 不保留 R1 的较弱组合校验退化。

---

## PRE-R2-05 · EXTENSION 公式一致性

**R2 设计**（同文 §3）：

- 正式公式：`min(maxOfflineMs - permanentNow, oldExtension + lockedDuration)`。
- 修正 R1 §4.3 的错误公式 `min(24h - P1 - E0, E0 + duration)`（重复扣除 E0），已废止。
- 保留 AD-T04：永久 20h + 已存 3h + 新 2h → 临时 4h、总额 24h。
- 升级后不即时裁剪已存临时额度。

---

## PRE-R2-06 · 恢复、广告收尾与版本迁移顺序

**R2 设计**（`RECOVERY_AND_VERSION_ORDER.md`）：

- 当前 `application.ts:996-1000` 在活动广告 + 配置变化时提前 `MIGRATION_FAILED`。
- 新顺序：旧配置 load/recover → 时钟校验 → 旧配置离线补算 → 广告收尾（COMPLETED 发奖 / CREATED-SHOWING 合法终止）→ 新配置迁移 → 开放命令。
- COMPLETED 旧配置缺失 → `VERSION_UNSUPPORTED` 冻结；不重算。
- 发奖失败保持 COMPLETED 并冻结；不追溯收益。
- 不修改 BE-009 三槽协议与恢复边界。

---

## 覆盖的原段落与历史

| R2 文档 | 取代的 R1/PRE 段落 |
|---|---|
| `FINAL_CALLBACK_AND_TIMEOUT_SPEC.md` | R1 `CALLBACK_TIME_AND_ARBITRATION_SPEC.md` §1.2～§3.1；PRE `AD_TRANSACTION_SPEC.md` §D03.2/D03.3；PRE `AD_RECOVERY_MATRIX.md` C-05～C-09 |
| `REWARD_RESERVATION_AND_VERIFICATION_SPEC.md` | R1 `AD_TRANSITION_AND_REWARD_INVARIANTS.md` §1.5/§2.3/§4.3；PRE `AD_REWARD_AND_RESERVATION_SPEC.md` §3；PRE `AD_PERSISTENCE_INVARIANTS.md` T-AD-05/T-AD-10 |
| `RECOVERY_AND_VERSION_ORDER.md` | R1 `AD_RECOVERY_MATRIX.md` V-01/V-03/V-05；PRE `AD_RECOVERY_MATRIX.md` §4 |
| `FINAL_DESIGN_DISPOSITION.md` | R1 `DECISION_DISPOSITION.md` 中 D-17/D-18/D-19 的 `DESIGN_ADOPTED` |

PRE 与 R1 历史材料保留；冲突处以 R2 为准。

## 结论

- 六项均已给出设计与源码依据；PRE-R2-05 可直接关闭；其余待审核。
- **PRE-R2-01 存在公共契约缺口** → 总体 `BE-010_PRE_R2_CONTRACT_BLOCKED`。
- D-17/D-18/D-19 未获批准，不得视为已正式决议。
