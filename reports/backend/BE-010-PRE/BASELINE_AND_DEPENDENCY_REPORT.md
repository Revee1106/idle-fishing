# BE-010-PRE · 基线与依赖报告

- 代码基线：`03c64fc6e1057c9cee8c813450d1b43b447384f4`（BE-009_FINAL_PASS）
- 归档基线：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- 分析分支：`dev/be-010`（基于归档提交）
- 本文仅记录只读分析结论，不代表任何实现已存在。

---

## 1. 基线与版本常量（实测）

| 项目 | 实测值 | 依据 |
|---|---|---|
| `schemaVersion` | `1` | `packages/game-application/src/save-validation.ts:191` |
| `save format` | `1` | `SaveEnvelope.format`（`packages/contracts/src/index.ts:159`） |
| `engineVersion` | `engine.v0.3` | BE-009 冻结审核固定（`FROZEN_BASELINE.md` §2） |
| `configVersion` | `cfg.v0.3.0` | 同上 |
| `stateRevision` | 逻辑业务版本 | `contracts.ts:122` |
| 物理 revision | `SaveEnvelope.revision` | `contracts.ts:159` |

冻结工作区 `git status` 干净；`origin/dev/be-009` = `f152de61…`，`origin/main` = `6115f52…`（未合并）。

---

## 2. 广告相关公共契约现状

| 类型/接口 | 位置 | 现状 | 对 BE-010 的含义 |
|---|---|---|---|
| `AdsRules` | `packages/contracts/src/index.ts:79` | 含 `speedMultiplier/speedDurationMs/speedDailyLimit/extensionMs/extensionDailyLimit/goldRate/goldCap/goldClaimWindowMs/requestTimeoutMs/baitSupply/resetDailyLimit/quotaTimezoneOffsetMinutes` | 五类权益的全部数值与配额来源，**不得新增/调整数值** |
| `AdTarget` | `:117` | `SPEED｜EXTENSION｜RESET｜GOLD(reportId)｜BAIT(baitId)` | 五种既有权益，无新类型 |
| `AdRequest` | `:118` | `id,seq,expiresAt,completedAt?,target,status(6),createdAt,quotaDay,quotaGroup,configVersion,reward?,durationMs?,failureCode?` | **已足以**承载请求、锁定权益、完成与终态；见 `CONTRACT_AND_VERSION_IMPACT.md` |
| `AdState` | `:119` | `speedUntil,speedMultiplier,nextOfflineExtensionMs,quotaDay,usedByDay,request?,lastTerminalSeq,nextSeq` | 单活动请求 + 终止水位；`request` 保留最近一条（含终态） |
| `AdProvider` | `:242` | `isAvailable(target); show(requestId,target)=>Promise<'COMPLETED'|'CANCELLED'|'FAILED'>` | **公共播放端口已定义但当前未被应用装配使用** |
| `GoldEntry.reason` | `:106-110` | 含 `'AD'` | GOLD 奖励写正式 AD 流水已有类型支持 |
| `OfflineReport` | `:116` | 含 `adEligibleGold/adRewardGold/claimExpiresAt/adClaimed/configVersion` | 报告广告金锁定字段已存在 |
| `CommandReply.adRequestId?` | `:134` | 可选 | 成功回执可携带请求身份 |
| `ReadApi.adOptions/adStatus` | `:148` | 预览/当前请求状态 | 前端消费面已存在 |
| `ApplicationApi` | `:277-289` | 生命周期/命令/恢复/删除 | 无广告专用公开方法，回调经内部任务 |
| `ErrorCode` | `:123` | 含 `AD_UNAVAILABLE/AD_LIMIT/AD_EXPIRED/AD_IN_PROGRESS/ALREADY_CLAIMED` | 现有广告错误码 |

### 2.1 内部端口 `AdCoordinator`

`packages/game-application/src/ports.ts:22-25`：

```ts
export interface AdCoordinator {
  isAvailable?(target: AdTarget): boolean;
  beginAd(target: AdTarget): Promise<Result<{ adRequestId: Id }>>;
}
```

- 这是 **BE-008 内部端口**，不属于 `packages/contracts` 公共契约。
- `GameApplicationOptions.ad?: AdCoordinator`（`ports.ts:47`）。
- 当前 `beginAd` 的语义是"把目标交给平台，由平台分配 requestId"，与 19 §8.1"应用层生成 `id=epoch:ad:nextSeq` 并先持久化 CREATED"**冲突**；正式化必须演进该端口（见 `CONTRACT_AND_VERSION_IMPACT.md`）。

---

## 3. 应用层现状（关键代码事实）

| 关注点 | 位置 | 现状 | 缺口 |
|---|---|---|---|
| 能力投影 | `application.ts:163-169`；`views.ts:764-771` | 同步只读 `isAvailable`，缺失/抛错=false | 保持 |
| 业务资格 | `ad-policy.ts:100-149` | 五类唯一资格来源；与 `adOptions`/`BEGIN_AD` 共用 | 保持（BE8-ISS-18 冻结） |
| `BEGIN_AD` 命令 | `application.ts:741-742, 772-807` | 校验运行态/能力/无活动请求/业务资格 → `coordinator.beginAd` → 返回平台 `adRequestId`；**不写 `state.ads.request`、不写配额** | **H04 核心缺口** |
| 活动请求判定 | `application.ts:782-785`；`views.ts:772-773` | 仅 `CREATED/SHOWING` | 正式化需纳入 `COMPLETED`（奖励待执行） |
| 命令回执持久化 | `application.ts:759-763` | 命令成功/拒绝都写 `lastClientCommandSeq` + receipt 并提交 | 保持 |
| 配置切换门禁 | `application.ts:996-1000`；`save-migration.ts:97-100` | `activeAdPending` = `CREATED/SHOWING/COMPLETED`，阻断版本迁移 | 保持，需与奖励收尾一致 |
| 离线报告 | `application.ts:1044-1067` | 生成报告并写入 `adEligibleGold/adRewardGold/claimExpiresAt/adClaimed=false` | 保持；GOLD 奖励消费此锁值 |
| 报告保留 | `save-retention.ts:51-57` | 活动 GOLD 请求（含 COMPLETED）引用的报告不裁剪 | 保持 |
| 广告状态投影 | `views.ts:812-824` | 返回最近 `request` 的 status/reward/failureCode | 保持；终态可观测 |

---

## 4. 核心层现状（关键代码事实）

| 关注点 | 位置 | 现状 | 对正式化的作用 |
|---|---|---|---|
| 新档广告状态 | `state.ts:87` | `speedUntil=0,speedMultiplier=1,nextOfflineExtensionMs=0,quotaDay=当前业务日,usedByDay={},lastTerminalSeq=0,nextSeq=1` | 初始/新建档基线 |
| 速度生效 | `world.ts:28-30` | `speedUntil > cursor ? speedMultiplier : 1` | SPEED 生效点 |
| 超时事件边界 | `world.ts:37-50, 53-73` | `expiresAt+1` 为到期边界；`expiresAt < cursor` 时置 `FAILED/AD_EXPIRED`、`lastTerminalSeq=seq`、`mustCommit` | 超时拒绝，不扣配额 |
| 业务日裁剪 | `world.ts:75-85` | 保留当前日、前一日、活动请求发起日 | 跨日配额保留 |
| BAIT 预留 | `start.ts:30-48` | `CREATED/SHOWING/COMPLETED` 且未过期均预留 `request.reward`；校验 `completedAt` | 预留窗口已覆盖奖励前状态 |
| 购买/补货尊重预留 | `start.ts:71`；`commands.ts:735-757`；`settlement-assets.ts:78`；`rewards.ts:232-245` | 所有入库路径 `limit - stock - reservation` | 保持 |
| `BEGIN_AD` 核心分支 | `commands.ts:333-336, 955-959` | 核心恒 `AD_UNAVAILABLE`，由应用拦截 | 正式化仍由应用层处理，核心不伪造 |
| 离线报告金 | `economy.ts:59-65` | `eligible=max(0,newFishAutoSaleGold-consumedBaitReferenceGold)`；`reward=min(cap,eligible*rate)` | GOLD 锁值来源 |
| 统计/成就级联 | `rewards.ts` / `settlement.ts` | 统一候选事务内 FIFO 级联 | 广告奖励需复用同一事务与统计 |

> 注：当前代码中 **没有任何代码路径写入 `speedUntil` / `nextOfflineExtensionMs` / `usedByDay` / `REWARDED` / `adClaimed=true` / `GoldEntry.reason='AD'`**。这些全部是 BE-010 的待实现语义，仅在契约与校验层预留。

---

## 5. 存档校验现状（BE-009 已冻结，需扩展而非重写）

`packages/game-application/src/save-validation.ts:109-166`（`checkTimeline`）已校验：

- `ads.quotaDay === businessDay(cursorMs)`（`:112`）
- `ads.nextSeq > lastTerminalSeq`；`nextOfflineExtensionMs <= 24h`（`:151-152`）
- `request.seq + 1 === ads.nextSeq`；终态 `seq === lastTerminalSeq`，非终态 `seq === lastTerminalSeq + 1`（`:156-157`）
- `createdAt <= cursorMs`、`createdAt <= expiresAt`、`completedAt ∈ [createdAt, expiresAt]`、`COMPLETED ⇒ completedAt`（`:158-160`）
- 非终态 GOLD ⇒ 报告存在（`:161`）
- 非终态 ⇒ `request.configVersion` 可解析（`:162`）
- 无 request ⇒ `nextSeq === lastTerminalSeq + 1`（`:164`）
- 报告：`adClaimed ⇒ adRewardGold != 0`；锁定金额与 `offlineGold` 重算一致；`claimExpiresAt - endedAt === goldClaimWindowMs`（`:137-150`）

`packages/game-application/src/save-validation.ts:492-510`（`validateSaveTransition`）已校验：水位单调（含 `ads.lastTerminalSeq/nextSeq`）、`quotaDay` 单调、金币流水平衡、离线锁连续等。

**结论**：BE-010 应在既有校验上**追加**广告专属不变量，不重定义 BE-009 已验证的普通业务/流水/恢复规则。

---

## 6. 依赖关系

```
contracts (AdTarget/AdRequest/AdState/AdProvider/GoldEntry/OfflineReport/CommandReply)
   ↑
game-core (world.expireRights, start.baitReservation, economy.offlineGold, rewards/statistics)
   ↑
game-application (ad-policy, application queue, views, save-validation/retention/migration)
   ↑
platform adapter (AdProvider.show / isAvailable)  ← BE-010 需实装或 fake
```

禁止方向：不得让 `game-core` 依赖平台 SDK；广告请求身份、持久化与回调编排在 `game-application`；SDK 播放只在平台适配层。

---

## 7. 现状缺口清单（H04/H05 对应）

| 编号 | 缺口 | 证据 |
|---|---|---|
| G1 | `BEGIN_AD` 不创建/持久化 `AdRequest`，不分配应用侧请求 ID | `application.ts:772-807` |
| G2 | 不写入 `CREATED`/`SHOWING`，不调用 `AdProvider.show` | 全仓无 `show(` 调用 |
| G3 | 无回调入队、无 `COMPLETED`/`CANCELLED`/`FAILED` 持久化 | 全仓无 `COMPLETED` 写入路径 |
| G4 | 无发奖事务（REWARDED、AD 流水、配额、adClaimed、speedUntil、extension、reset） | 契约预留、实现缺失 |
| G5 | 无活动广告期间的玩家资产命令阻断 | `commands.ts` 无相关 gate |
| G6 | 无 `COMPLETED` 重启恢复发奖 | `activeAdPending` 仅阻断迁移 |
| G7 | `adOptions`/`BEGIN_AD` 的活动请求判定未纳入 `COMPLETED` | `views.ts:772-773`；`application.ts:782-785` |

---

## 8. 风险与约束

- `AdState.request` 仅保留最近一条请求；终态会被下一请求覆盖。历史审计依赖 `GoldEntry(reason='AD')`、报告 `adClaimed` 与 `lastTerminalSeq`。
- BAIT 预留与奖励的交互存在"预留即奖励额度"的陷阱（若发奖复用"扣除预留"的通用奖励路径会发 0），必须在设计中明确（见 `AD_REWARD_AND_RESERVATION_SPEC.md` §4）。
- 回调时间与逻辑时间不同源；不得用未经校验的 wall 时间直接写 `completedAt`（见 `AD_TRANSACTION_SPEC.md` §D03）。
- BE-008 部分测试编码了旧阶段 `beginAd` 语义，正式化会使其失效；必须由负责人裁决迁移（见 `DESIGN_DECISIONS_REQUIRED.md`）。
