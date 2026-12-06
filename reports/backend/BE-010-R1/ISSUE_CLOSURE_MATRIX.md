# BE-010-R1 · 六项关闭矩阵

- 红测说明：本轮未保留原候选的独立红测日志；原候选行为以源码行号与修复前实现为证据。绿测为实际运行结果。未将设计分析标记为测试通过。

## R1-01 看门狗触发期限

| 项 | 内容 |
|---|---|
| 原候选表现 | `application.ts` 启动后固定 5000ms 触发看门狗；过 5 秒仍有效的广告会被 `AD_ABANDONED` |
| 精确源码 | `startAdPlayback` 的 `this.adWatchdog = setTimeout(..., AD_WATCHDOG_MS)`；`adWatchdogTask` 直接 `finishAdFailure` |
| 已批准规则 | 有效期仍为 `createdAt..expiresAt`；看门狗 = 原期限 + 有限异常宽限；不延长领奖；不因 5 秒终止 |
| 最小修复 | `armAdWatchdog` 用 `total - elapsed + 5000` 计算；新增内部 `AdTimers`，可受控驱动；终态/结算清理定时器 |
| 绿测 | `R1-01`：5 秒仍 SHOWING；超期+宽限后 FAILED/AD_ABANDONED；有效结果优先且终态不可撤销 |
| 正向/回归 | BE-010 36/36、BE-009 246/246 |
| 状态 | **CLOSED** |

## R1-02 可信时间映射

| 项 | 内容 |
|---|---|
| 原候选表现 | `offset > offline.allowanceMs → UNVERIFIED`；只选最近 `anchorMono`，未表达锚点区间；使用处理时 highWater |
| 精确源码 | `ad-time.ts` 离线分支、锚点选择；`application.ts` `mapAdReceipt` 调用 |
| 已批准规则 | 离线钓鱼额度不是广告有效期；锚点必须覆盖接收时刻；用接收时 highWater；禁止 clamp/处理时刻 |
| 最小修复 | 锚点增加 `endMono` 区间；HIDE 关闭当前锚点；移除 allowance 上限；`pendingHideSample` 在 HIDE 通知时捕获 logical/allowance；highWater 随接收证据登记 |
| 绿测 | Phase 0 7 项（含 allowance 不设限、区间外、重建）；`R1-02` expiresAt 成功/下一毫秒失败、墙钟回拨 |
| 正向/回归 | BE-010 36/36 |
| 状态 | **CLOSED**（应用级 HIDE 未处理/SHOW 未恢复的中间窗口未单独专测，见 `ISSUE_REPORT.md`） |

## R1-03 后台回调与恢复顺序

| 项 | 内容 |
|---|---|
| 原候选表现 | `adResultTask → advanceConfirmedTo → runAdvance` 以 ONLINE 推进后台区间 |
| 精确源码 | `advanceConfirmedTo`/`runAdvance`；`advanceOffline` 开头处理 pending |
| 已批准规则 | 后台不按 ONLINE 钓鱼推进；先 BE-009 离线/WORLD_ONLY 补算，再收尾；同进程 HIDE/SHOW 不关闭仍有效播放 |
| 最小修复 | `adResultTask` 在 offline/background 时 defer；`advanceOffline` 不再处理广告；`concludeAdsOnRecovery` 在补算后处理；同进程存活 session 不失败 |
| 绿测 | `R1-03/R1-04`：前台发起、后台成功、onShow 补算后一次发奖；SPEED 在补算后生效 |
| 正向/回归 | BE-010 36/36、BE-009 246/246 |
| 状态 | **CLOSED**（配置变化 E2E 专项未单独跑，见 `ISSUE_REPORT.md`） |

## R1-04 成功证据事务生命周期

| 项 | 内容 |
|---|---|
| 原候选表现 | `adResultTask` 开始即清 `pendingAdReceipt`；提交失败/不确定后证据丢失 |
| 精确源码 | `adResultTask` 首行 `this.pendingAdReceipt = null` |
| 已批准规则 | 已收到证据在终态可靠确认前不得丢失；同进程恢复不得等同冷启动；冷启动边界不变 |
| 最小修复 | 增加 `adProcessing`；pending 仅在 REWARDED/终态成功后清除；COMPLETED/REWARDED 失败保留证据；`finishAdFailure` 不降级 COMPLETED；恢复经 `concludeAdsOnRecovery` |
| 绿测 | 后台证据跨补算存活；COMPLETED 持久化恢复一次发奖；重复通知一次生效 |
| 正向/回归 | BE-010 36/36 |
| 状态 | **PARTIAL**：真实三槽写槽/不确定故障注入未完成专项测试（见 `ISSUE_REPORT.md`） |

## R1-05 广告相邻事务不变量

| 项 | 内容 |
|---|---|
| 原候选表现 | 仅单状态广告校验；无锁字段、状态转换、配额、COMPLETED 不降级、活动替换等相邻校验 |
| 精确源码 | `validateSaveTransition` 无 `checkAdAdjacentTransition`；`finishAdFailure` 未保护 COMPLETED |
| 已批准规则 | FINAL_DESIGN_SPEC 的 S-AD/T-AD；REWARDED 必须经唯一重算验证 |
| 最小修复 | 新增 `checkAdAdjacentTransition`（ID/水位/锁/状态/终态/配额/GOLD/终态字段/BAIT）；`finishAdFailure` 保护 COMPLETED；仓库 verifier 保留 |
| 绿测 | `R1-05`：锁变更、活动替换、COMPLETED→FAILED、REWARDED 缺配额均拒绝；精确 REWARDED 接受 |
| 正向/回归 | BE-010 36/36、BE-009 246/246 |
| 状态 | **CLOSED** |

## R1-06 队列外 SDK 启动

| 项 | 内容 |
|---|---|
| 原候选表现 | `dispatchTask` 在队列任务内同步调用 `startAdPlayback → provider.show` |
| 精确源码 | `dispatchTask` 的 `if (adStart !== null) this.startAdPlayback(adStart)` |
| 已批准规则 | CREATED 确认→回执→队列释放→队列外平台调用→同步登记→FIFO 处理 |
| 最小修复 | `scheduleAdLaunch` 通过 `AdTimers.setTimeout(0)` 在任务返回后调用；`launchAdPlayback` 复核 epoch/instance/request/status；重放不重复；定时器可注入 |
| 绿测 | `R1-06`：dispatch 返回时 `show` 未调用，定时器后调用一次；同步结果不丢；同步抛错终态；重放不再播放；dist Node/Cocos consumer |
| 正向/回归 | BE-010 36/36、BE-008 137/137 |
| 状态 | **CLOSED** |
