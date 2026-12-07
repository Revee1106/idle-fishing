# BE-010-R2 · 版本切换与奖励回归报告（R2-04 / R2-05 / R2-06）

## 1. 真实版本切换（R2-04）

`tests/backend/be-010/r2-version.test.ts`：两个合法的第二版本身份（`cfg.v0.3.0` 与 `cfg.r2.next`），真实 `VersionResolver`、三槽物理文件；通过 FilePort 槽写入顺序反推提交次序。

| 场景 | 结果 |
|---|---|
| 旧版本 COMPLETED，冷启动发现新版本 | 先按旧配置锁定值发奖（gold 101、报告已领取、1 条 AD 流水），再迁移；物理顺序 `cfg.v0.3.0:REWARDED → cfg.r2.next:REWARDED`，随后命令在新版本提交 |
| 旧版本 SHOWING，冷启动 | 合法 `FAILED/AD_ABANDONED`（不发放），随后迁移；顺序含旧/新版本 FAILED |
| 已确认 REWARDED 后迁移 | 不重复发奖，迁移成功 |
| 旧配置缺失 | `FROZEN/VERSION_UNSUPPORTED`，物理保持旧版本 COMPLETED，无平台调用 |
| 同进程活动广告 + 有效证据 + 奖励写槽失败 | 冻结保留旧版本 COMPLETED；切换当前版本后 `recoverSave` 在旧版本完成发奖并迁移；顺序 `old:REWARDED → new:REWARDED`；普通命令继续 |

结论：提交顺序（旧配置恢复/补算 → 广告收尾 → 新配置迁移 → 开放普通命令）由物理写入验证，而非仅源码顺序。

## 2. GOLD / 跨日 / SPEED / EXTENSION（R2-05）

`tests/backend/be-010/r2-gold-speed-extension.test.ts`（真实业务产生离线报告）：

- **GOLD 窗口**：领取资格仍有效时发起；播放期间 `claimExpiresAt` 到期而请求仍有效；完整观看后按锁定值发放一次、`adClaimed=true`、不占普通广告日配额；`completedAt=createdAt+2000`；终态后关闭报告可裁剪且终态不变。
- **广告超时 vs 报告过期**：请求窗口到期后到达的有效证据 → `FAILED/AD_EXPIRED`，报告不领取、金币不变；报告先过期再发起 → 业务入口拒绝 `AD_EXPIRED`，不创建请求。
- **跨业务日**：UTC+8 日界发起、完成后配额归发起日（`usedByDay[day]=1`，次日无）；两日后旧日键合法裁剪且普通提交通过；新业务日重新发起并归新日。
- **高级 BAIT 共享配额**：两种 premium 消耗饵共享 `ad.premium`；同日第二条 `AD_LIMIT`，次日恢复。
- **SPEED 不追溯**：同种子对照运行，离线已结算区间的 attempts/caughtWeightG 完全一致；奖励后 `speedUntil = 已确认 reward cursor + speedDurationMs`；随后同一时长内测试组 attempts 严格大于对照组。
- **rewardAt**：后台接收时间 `completedAt` 早于结算 cursor 时，`speedUntil` 仍以已确认前态 cursor 计算，不追溯。
- **EXTENSION**：当前已锁定会话额度不变（8h）；奖励写入 `nextOfflineExtensionMs`；下一次会话额度 = 8h + extension 且一次性消耗清零；遵循正式上限。

## 3. 复杂级联与容量（R2-06）

`tests/backend/be-010/r2-cascade.test.ts`（测试配置，不改正式经济）：

- 级联：广告 GOLD(1) → 成就 r2.1（XP/GOLD 2/BAIT 1）→ LEVEL 成就 r2.2（EQUIPMENT）→ 装备成就 r2.3（GOLD 3/XP）→ 成就 r2.4（BAIT 2），共 4 个法定成就。
- 容量 1/2/3：
  - 金币增量恒为 6（AD 1 + 成就 2 + 成就 3），`stats.goldIn` 同步；`nextObjectSeq` +3；
  - 流水长度 `min(3,C)`；容量 1/2 时 AD 流水被同事务合法裁剪，容量 3 时保留 `AD/ACHIEVEMENT/ACHIEVEMENT` 且 AD delta 精确为锁值 1；
  - 物理状态与 `applyAdReward` 对已确认 COMPLETED 槽的确定性重算逐字节一致（canonical）。
- 恢复等价：REWARDED 写槽后注入不确定，`recoverSave` 采纳后仍与同一确定性重算一致。
- 伪造候选：结构上合法的额外金币/流水被仓库拒绝（`advertising reward`）。
