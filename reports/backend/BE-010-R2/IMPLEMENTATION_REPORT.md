# BE-010-R2 · 实现报告

- 整改起点：`1773b9ad3f70d0d307b724ad2e4adda63eb5af72`
- 无公共契约变更；无 `schemaVersion/engineVersion` 变更；无正式经济配置变更。

## 1. 变更文件

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/save-validation.ts` | 重写 `checkAdAdjacentTransition`：只有真实 `COMPLETED→REWARDED` 才发奖/加配额/领取 GOLD；新增 `retainedQuotaDays`/`checkQuotaTransition`；终态字段连续性；合法日切换裁剪与关闭报告裁剪；新 CREATED 请求不改配额；活动 GOLD 报告保持 |
| `packages/game-application/src/ad-time.ts` | `mapAdReceipt` 在多个锚点世代同时覆盖时返回 `AD_TIME_UNVERIFIED`，不再静默选择较新世代 |
| `packages/game-application/src/application.ts` | 接收证据在登记瞬间固定时间映射（`mapReceipt`）；`adWatchdogRequestId` 身份校验先于清理；`clearAdState()` 接入删除/新世代/跨世代收养 |

## 2. 关键行为

### 2.1 终态保持（R2-01）

- `REWARDED→REWARDED` 仅要求锁字段、`completedAt/failureCode`、配额水位与 GOLD 领取标记不变；普通购买、钓鱼推进与前后台恢复均可继续提交。
- `COMPLETED→REWARDED` 是非 GOLD 配额 +1、GOLD `adClaimed:false→true` 的唯一转换，并与仓库 `applyAdReward` 确定性重算一致。
- 配额只允许一次奖励增量；其余整日键只能按正式日切换规则裁剪；保留日删除被拒绝。
- 结束 GOLD 请求引用的报告可在终态后按正式规则裁剪；仍受保护/可领取的报告删除被拒绝。
- 新 `CREATED` 请求可替换终态请求，但不得改变成功配额；活动请求仍不可被替换。

### 2.2 证据生命周期与故障恢复（R2-02）

- 未改动 BE-009 三槽协议与恢复边界。
- 同进程恢复保留可信接收证据：`COMPLETED` 已确认必付一次；`REWARDED` 已确认绝不重复发放；未写入的候选在冷启动按正式规则终止。
- 恢复前态已是 `COMPLETED` 时不重新验证历史回调时间，直接兑现。

### 2.3 时间证据绑定（R2-03）

- 可信映射在平台交付瞬间计算并随 `pendingAdReceipt` 保存；后续锚点重建、合成离线会话、同进程恢复不会替换已取得的映射。
- 无法唯一归属（重叠锚点世代）时按正式规则 `AD_TIME_UNVERIFIED`，不猜测、不夹取。
- A（`options.lifecycle`）与 B（直接 `onHide/onShow`，FE-003 集成方向）均验证。

### 2.4 看门狗与启动（R2-07）

- 看门狗任务先校验请求身份再清理定时器：旧任务迟到不会清除新请求的看门狗；旧平台回调被 `adSession.requestId` 拒绝。
- 期限仍为 `expiresAt`，宽限固定 5000ms；不延长领奖资格、不新增配置项。
- 冻结期间不写终态；恢复后由正常仲裁收尾；SDK 延迟启动不重开窗口。

### 2.5 版本切换（R2-04）

代码层顺序沿用 R1：旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放命令。本轮以真实持久化与双版本 `VersionResolver` 实测该顺序，包括旧配置缺失冻结、旧 COMPLETED 先付旧锁值再迁移、旧 SHOWING 合法终止后迁移、已确认 REWARDED 迁移不重复发奖。

## 3. 未修改

`packages/contracts/`、`config/`、`docs/`、`apps/game-client/`、BE-009 源码/协议、其他冻结分支与报告。`packages/game-application/src/save-migration.ts` 最终无净变更（本轮调试代码已完全移除）。
