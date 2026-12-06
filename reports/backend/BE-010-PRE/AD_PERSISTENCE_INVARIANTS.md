# BE-010-PRE · 广告状态与事务不变量

- 依据：15 §5（I01-I12）、19 §4、BE-009 冻结校验（`save-validation.ts`、`save-schema.ts`）。
- 目标：定义**增量**不变量；不重定义 BE-009 已冻结的普通业务、流水保留、对象身份、恢复与兼容规则。
- **R1 修订（BE-010-PRE-R1）**：S-AD-15/S-AD-17/T-AD-05/T-AD-10 已按级联、裁剪与 EXTENSION 收口；权威：`../BE-010-PRE-R1/AD_TRANSITION_AND_REWARD_INVARIANTS.md` §2/§4/§5。
- **R2 取代（BE-010-PRE-R2）**：T-AD-05/T-AD-10 的较弱组合校验已被 `../BE-010-PRE-R2/REWARD_RESERVATION_AND_VERIFICATION_SPEC.md` §2 的唯一 `T_ad` 确定性重算取代；不接受退化验证。

## 1. 水位归属（必须先明确）

| 水位 | 覆盖对象 | 规则 |
|---|---|---|
| `nextObjectSeq` | 金币流水、坦克、离线会话（报告引用会话） | BE-009 对象身份规则，已冻结 |
| `ads.nextSeq` / `ads.lastTerminalSeq` | **广告请求** | 广告专属序号；**不参与 `nextObjectSeq` 对象身份** |
| `lastClientCommandSeq` | 客户端命令 | 命令回执/幂等 |
| `lastTerminalAttemptSeq` | 钓鱼尝试 | 尝试终止水位 |

广告请求 `id = `${saveEpoch}:ad:${seq}``，其中 `seq` 来自 `ads.nextSeq`；`validateObjectIdentity` 不应把广告 ID 纳入金币/坦克/会话共享序号冲突判定。

## 2. 单状态不变量（S）

在现有 `checkTimeline`（`save-validation.ts:109-166`）基础上追加/确认：

| 编号 | 不变量 | 现状 | 级别 |
|---|---|---|---|
| S-AD-01 | `ads.nextSeq > ads.lastTerminalSeq` | 已校验（`:151`） | 保持 |
| S-AD-02 | `request.seq + 1 == ads.nextSeq` | 已校验（`:156`） | 保持 |
| S-AD-03 | 终态 `request.seq == lastTerminalSeq`；非终态 `request.seq == lastTerminalSeq + 1` | 已校验（`:157`） | 保持 |
| S-AD-04 | `request.id == `${saveEpoch}:ad:${request.seq}`` | **未校验** | **新增** |
| S-AD-05 | `createdAt <= expiresAt`；`createdAt <= cursorMs` | 已校验（`:158`） | 保持 |
| S-AD-06 | `completedAt ∈ [createdAt, expiresAt]` | 已校验（`:159`） | 保持 |
| S-AD-07 | `COMPLETED ⇒ completedAt != undefined` | 已校验（`:160`） | 保持 |
| S-AD-08 | `REWARDED ⇒ completedAt != undefined` | **未校验** | **新增（建议）** |
| S-AD-09 | `FAILED ⇒ failureCode != undefined` | **未校验** | **新增（建议）** |
| S-AD-10 | 非终态 GOLD ⇒ 报告存在 | 已校验（`:161`） | 保持 |
| S-AD-11 | 非终态 ⇒ `request.configVersion` 可解析 | 已校验（`:162`） | 保持 |
| S-AD-12 | 无 request ⇒ `nextSeq == lastTerminalSeq + 1` | 已校验（`:164`） | 保持 |
| S-AD-13 | `quotaDay == businessDay(cursorMs)` | 已校验（`:112`） | 保持 |
| S-AD-14 | `nextOfflineExtensionMs <= 24h` | 已校验（`:152`） | 保持 |
| S-AD-15 | `usedByDay` 键为合法业务日、值为非负安全整数；**允许仅保留当前日/前一日/活动请求发起日**，不要求完整历史 | schema 基本校验 | **新增语义校验（R1 澄清）** |
| S-AD-16 | `SPEED`: `speedUntil >= 0`；`speedUntil > cursor ⇒ speedMultiplier >= 1` | schema 部分 | **新增** |
| S-AD-17 | `EXTENSION`: 仅要求 `0 <= nextOfflineExtensionMs <= maxOfflineMs`（S-AD-14）；**不得**要求 `<= maxOfflineMs - permanentNow`（升级后会误判合法存档） | S-AD-14 已校验上限 | **R1 修订** |
| S-AD-18 | `GOLD`: 若 `REWARDED` 且目标报告仍存在，则 `report.adClaimed == true` | 未校验 | **新增** |
| S-AD-19 | BAIT 活动请求：`stock + reservation <= limit` | 部分（入库路径） | **状态级校验** |
| S-AD-20 | 请求锁字段在状态内自洽（`reward/durationMs` 与 `configVersion`/目标匹配） | 未校验 | **新增（建议）** |

## 3. 相邻事务不变量（T）

在 `validateSaveTransition`（`save-validation.ts:492-...`）基础上追加：

| 编号 | 不变量 | 说明 |
|---|---|---|
| T-AD-01 | **请求锁字段不可变**：`target/createdAt/expiresAt/quotaDay/quotaGroup/configVersion/reward/durationMs` 在 `CREATED→SHOWING→COMPLETED→REWARDED` 全程逐字段相等 | 防止播放中改锁 |
| T-AD-02 | **状态单调**：`CREATED→SHOWING→COMPLETED→REWARDED` 或 →`FAILED/CANCELLED`；不得回退；终态不得再变 | 终态单调 |
| T-AD-03 | **终止水位单调**：`after.ads.lastTerminalSeq >= before.ads.lastTerminalSeq`；仅当本次终态时才 +1 到 `request.seq` | 已有水位单调，需广告专属一致性 |
| T-AD-04 | **REWARDED 一次性**：`before.status != REWARDED` 才允许 `after.status == REWARDED`；已 REWARDED 不得再次进入奖励效果 | 幂等 |
| T-AD-05 | **REWARDED 与权益一一对应**：见 §4 分类型 | 防漏发/多发 |
| T-AD-06 | **配额只增**：`after.usedByDay[d][g] >= before...`；仅 `REWARDED` 且非 GOLD 时 +1；其他场景不变 | 防重复计费 |
| T-AD-07 | **GOLD 报告标记单调**：`adClaimed` 只 false→true；`true` 不得回退；`REWARDED` 时报告奖励必须等于 `request.reward` | 防重复领取 |
| T-AD-08 | **预览/保留**：活动 GOLD 报告不得消失；活动 BAIT 预留边界不得被侵占 | `save-retention` + `baitReservation` |
| T-AD-09 | **无幽灵奖励**：除 `REWARDED` 事务外，`speedUntil/nextOfflineExtensionMs/baitStock/gold/adClaimed/allocated` 不得因广告状态字段变化而改变 | 防 COMPLETED 直接发奖 |
| T-AD-10 | **AD 流水**：`REWARDED` 的 GOLD 事务必须**创建**恰好一条 `reason='AD'` 且 `delta=request.reward` 的流水；该条目可能被 R5 精确保留同事务合法裁剪；验证必须接受合法裁剪（后缀/余额连续） | R1 修订 |
| T-AD-11 | **失败/取消无资产**：`FAILED/CANCELLED` 事务不得改变金币、库存、属性、配额；只写终态/`lastTerminalSeq`/释放预留 | 19 §8.2 |
| T-AD-12 | **CLOCK/配额不回退**：`quotaDay` 单调；`usedByDay` 历史键只允许按日裁剪，不重写 | 已有 |

## 4. REWARDED 分类型对应

| 类型 | 必须同时成立（同一候选） |
|---|---|
| SPEED | `after.speedUntil == max(before.cursorMs, before.speedUntil) + request.durationMs`；无有效加速时 `after.speedMultiplier == config(request.configVersion).ads.speedMultiplier`；有有效加速时倍率不变 |
| EXTENSION | `after.nextOfflineExtensionMs == min(24h - permanentNow, before.nextOfflineExtensionMs + request.durationMs)`；`<=24h` |
| GOLD | **直接广告奖励 = `request.reward`**（创建一条 AD 流水）；整笔金币增量 = 直接奖励 + 合法级联（成就/事件），不等于单独的 `request.reward`；`stats.goldIn` 与完整事务一致；`report.adClaimed=true`；AD 流水可被 R5 合法裁剪 |
| BAIT | `after.baitStock[baitId] - before.baitStock[baitId]` 含直接 `request.reward` 兑现预留 + 合法鱼饵级联（如有）；`stock+reward<=limit`；共享配额 +1 |
| RESET | `after.unspentPoints == before.unspentPoints + sum(before.allocated)`；`after.allocated` 全 0；`paidResets/freeResetsUsed` 不变；金币不变 |
| 所有非 GOLD | `usedByDay[request.quotaDay][request.quotaGroup]` +1 |

## 5. 实际持久化采纳入口（必须全量执行）

| 入口 | 位置 | 需执行 |
|---|---|---|
| 正常 `load` | `save-format.ts` `decodeSlot` | 单状态 S + 身份 |
| `commit`（初始/普通） | `save-repository.ts` | 单状态 + 相邻事务 T |
| 普通 pending 恢复 | `recoverScan` | 单状态 + 相邻事务 T |
| D04 兼容检查点 | `authorizedCompatCheckpoint` | 兼容结果 + 单状态 + T（与 BE-009 一致） |
| 配置/Schema 迁移 | `save-migration.ts` | 单状态 + T（活动请求阻断迁移） |
| `adoptLoaded` | `application.ts` | 单状态（二次验证） |
| 零收益检查点 | `save-repository.ts` checkpoint | 单状态 + 不改变业务字段 |

## 6. 复用 BE-009 的边界

- **复用**：`validateSaveStateWithIdentity`、`validateSaveTransition` 框架、流水保留公式、金币平衡、对象身份（金币/坦克/会话/报告）、D03/D04 恢复语义、三槽协议。
- **不重定义**：普通业务不变量、历史流水保留（`retained=min(B,max(0,C-N))` 等）、兼容检查点授权、C04 边界。
- **新增**：仅广告请求序号、锁字段、状态单调、REWARDED 对应、配额/预留/报告标记等广告专属规则。

## 7. 失败处理

- 任一不变量失败 → 候选整体拒绝，原状态不变；不得写部分广告效果。
- 若发生在恢复候选上 → 保持冻结并给出诊断，不开放资产写权。
- 不得通过"清除请求/重置水位/伪造终态"修复非法候选（遵循 BE-009 的冻结原则）。
