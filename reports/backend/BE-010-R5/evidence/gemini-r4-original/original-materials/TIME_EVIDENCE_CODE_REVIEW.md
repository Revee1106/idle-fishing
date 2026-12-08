# BE-010-R4 · 广告时间证据内部重构代码审查

- **审查对象**：
  - [ad-time.ts](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/ad-time.ts)
  - [application.ts](file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/application.ts)
  - R3→R4 完整 diff：[r3-to-r4-application.diff](evidence/r3-to-r4-application.diff)

---

## 1. `AdTimeEvidence` 内部状态机逐项核查

| 成员 / 方法 | 实现核查结果 | 评价 |
|---|---|---|
| `active` / `suspended` / `away` | `active` 持当前开放前台基座；`hide` 保留 `suspended` 并基于 `anchors` 映射建立 `away`（失败/异常时置 `undefined`）；`resume` 先清空 `away`，仅在 `project(source, ...)` 合法时重开 `active` 并清除 `suspended`，否则保留 `suspended` 并关闭当前区间。 | **PASS（自身状态机自洽）** |
| `anchors` 有效区间 | 每个有效世代以 `[anchorMono, endMono)` 记录，最多保留 64 项；`close(mono)` 若遇 `mono < anchor.anchorMono`（单调回跳）弹出无效半开区间，否则闭区间封口；`mapAdReceipt` 仍要求唯一命中世代（重叠即拒为 `AD_TIME_UNVERIFIED`）。 | **PASS** |
| `visible` / `version` 事件归属 | `hide()` 仅在 `visibleValue === true` 时切换为 `false` 并递增 `versionValue`；`show()` 仅在 `visibleValue === false` 时切换为 `true` 并递增 `versionValue`；`resume(version, ...)` 校验 `!this.visibleValue || version !== this.versionValue` 即直接返回，成功阻止陈旧 `SHOW` 覆盖较新 `HIDE`（及 `away`）。 | **PASS** |
| `invalidateForeground(mono)` | `sampleClock()` 发现 `mono < this.anchorMonoMs` 时清掉 `suspended` 并调用 `close(mono)`，防止单调重置后误沿用旧前台锚点。 | **PASS** |
| `map` / `project` | 前台开放态（`active !== undefined`）拒绝 `mono < active.mono` 及非法采样并交由 `mapAdReceipt` 校验唯一世代与墙钟容差；无开放前台态时仅允许 `away` 配合合法墙钟映射（后台纯单调返回 `AD_TIME_UNVERIFIED`）。`project` 同步检查 `mono >= basis.mono`、`highWater - wall <= tolerance` 与 `|(mono - basis.mono) - (wall - basis.wall)| <= tolerance`。 | **PASS** |

---

## 2. `GameApplication` 集成点逐项核查

| 方法 / 集成点 | 核查结论 | 说明 |
|---|---|---|
| `resetWorldAnchor` / `resumeAdTime` | **PARTIAL（引入 `BE10-R4-QA-01`）** | 二者解耦思路正确，但 `createGameRecord:630`、`restoreForeground:1515`、`showTask:1374/1392` 在调用 `resetWorldAnchor()` 时未与 `resumeAdTime()` 保持同刻逻辑/单调基座对齐（详见 `ISSUE_LIST.md`）。 |
| `onHide` / `onShow` 同步通知统一 | **PASS（入口对称性闭环）** | `lifecycle.subscribe` 统一转调 `this.onHide()` / `this.onShow()`；`onHide()` 在入队前同步调用 `adTime.hide(...)`，彻底消除 R3 的两入口不对称。 |
| `onHide` 与 `OFFLINE_SETTLING` 尾段交错 | **FAIL（引入 `BE10-R4-QA-02`）** | `final` 删除 `offline` 后至 `restoreForeground` 结束期间 `runStateValue` 仍为 `'OFFLINE_SETTLING'`，`onHide()` 入队空操作使系统以 `BACKGROUND` + `offline=undefined` 退出，下次 `SHOW` 跳过世界追赶导致基座失步与新广告秒过期。 |
| `adoptLoaded` | **PASS** | 仅调用 `this.resetWorldAnchor()`，不再重建广告时间锚点；同身份（`epoch` + `generation`）保留 `AdTimeEvidence`，同身份换请求仅调 `clearAdRequestTracking()`，跨身份调用 `clearAdState()`。 |
| `registerAdResult` / `concludeAdsOnRecovery` | **PASS** | 收到平台回调时即时同步调用 `mapReceipt` 并固定 `pendingAdReceipt.mapping`（成功与不可验证失败均固定不变）；`concludeAdsOnRecovery` 在 `!this.foreground` 时延后结算活体请求不误杀 `AD_ABANDONED`。 |
| `clearAdState` / `clearAdRequestTracking` | **PASS** | 删除确认、新世代、冷启动及跨身份收养均清理旧证据与旧回调跟踪。 |
| 经济/奖励/存档协议/BE-009 世界语义 | **PASS（未破坏既有规则）** | 未修改 `ad-reward.ts`、`save-repository.ts`、`game-core`、`game-config` 与 `contracts`；广告发奖仍遵循 `COMPLETED -> REWARDED` 物理前态与既有恢复顺序。 |

---

## 3. 8 项必须证明条款的核查对照

1. **时间基座来自同一可验证时刻**：`AdTimeEvidence` 内部成立（**PASS**），但 `GameApplication` 层在 `BE10-R4-QA-01` / `BE10-R4-QA-02` 路径下与 `worldAnchor` 失步（**FAIL**）。
2. **存档恢复不会制造可信接收时间**：**PASS**（`adoptLoaded` 与合成离线不产生广告证据）。
3. **事件版本能够防止陈旧 `SHOW` 覆盖较新 `HIDE`**：**PASS**（`adTime.version` 校验有效）。
4. **已登记映射保持不变**：**PASS**（`registerAdResult` 同步固定 `mapping`，`IND-D1` 与 `IND-C2` 实测通过）。
5. **不可信证据不能在之后被重新解释为可信**：**PASS**（`IND-C2` 验证通过）。
6. **存档身份变化时旧证据不会被沿用**：**PASS**（`adoptLoaded` 与 `createGameRecord` 校验通过）。
7. **游戏世界推进规则保持 BE-009 既有语义**：`BE-009` 246/246 全绿，但 `BE10-R4-QA-02` 场景下交错 `HIDE` 会遗漏后台世界时间推进（**FAIL**）。
8. **广告发奖与业务恢复继续遵循原冻结顺序**：**PASS**（`r2-version` 5/5、`P4A/B/C` 3/3、三槽校验均通过）。
