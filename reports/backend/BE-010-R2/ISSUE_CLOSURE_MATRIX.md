# BE-010-R2 · 问题关闭矩阵

- P = 本轮实际运行通过；RED = 固定旧 SHA 上实际复现失败；NOT_RUN-平台 = 平台/真机项。
- 所有“本轮证据”均来自当前候选实际执行（日志见 `evidence/`）；旧 SHA 红测在独立 worktree 执行（`evidence/red-*`）。

## 1. 原六项 PRECHECK

| 编号 | 状态 | 原候选（3f3a2b1）实际表现 | 本轮证据 |
|---|---|---|---|
| PRECHECK-01 看门狗期限 | **CLOSED / P** | RED-05：60s 窗口第 5.2s 即 `AD_ABANDONED`（`red-original.log`） | `r2-watchdog` DEADLINE/LATE/NORMAL/FROZEN；R1 已改为期限+宽限 |
| PRECHECK-02 可信时间映射 | **CLOSED / P** | RED-06 离线额度被当广告上界；RED-07 重叠锚点静默取新（`red-original.log`） | `r2-lifecycle` 8 项；R1 红测 `red-r1-time-ambiguity.log`（16→重叠拒绝） |
| PRECHECK-03 后台与恢复顺序 | **CLOSED / P** | 原候选后台区间按 ONLINE 推进（R1 源码证据） | `r2-lifecycle` A/B/ALLOWANCE；`r2-version` SAME-PROCESS/ORDER |
| PRECHECK-04 证据生命周期 | **CLOSED / P** | RED-08：COMPLETED 写故障后证据丢失，恢复终止且不发放（`red-original.log`） | `r2-faults` 9 故障 + 2 冷启动 |
| PRECHECK-05 相邻事务不变量 | **CLOSED / P** | RED-01/02/03：原候选无相邻不变量，降级/锁改写/普通提交均被接受 | `r2-terminal` 仓库矩阵 5 项 + `R2-01 REPO` 全部拒绝路径 |
| PRECHECK-06 队列外启动 | **CLOSED / P** | RED-04：dispatch 返回时平台已调用（`red-original.log`） | `r2-watchdog` LAUNCH；`verify:be010` Node/Cocos ESM consumer |

## 2. R1 六项问题

| 编号 | 状态 | 说明 / 证据 |
|---|---|---|
| R1-ISS-01 写槽故障注入 | **CLOSED / P** | `r2-faults` 9/9（真实 FilePort，含不确定与清标失败） |
| R1-ISS-02 HIDE/SHOW 中间窗口 | **CLOSED / P** | `r2-lifecycle` A、B、IO 三项 |
| R1-ISS-03 版本切换 E2E | **CLOSED / P** | `r2-version` 5 项，含物理提交顺序 |
| R1-ISS-04 GOLD 播放期过期 | **CLOSED / P** | `r2-gold-speed-extension` GOLD 三场景 |
| R1-ISS-05 SPEED 精确区间 | **CLOSED / P** | 同文件 SPEED 两项（对照 + rewardAt） |
| R1-ISS-06 复杂级联/容量 | **CLOSED / P** | `r2-cascade` 容量 1/2/3 + 恢复等价 + 伪造拒绝 |

## 3. 本轮新增

| 编号 | 状态 | 证据 |
|---|---|---|
| BE10-R1-PRECHECK-01 REWARDED→REWARDED | **CLOSED / P** | R1 红测 `red-r1-rewarded.log`（`SAVE_IO ads.quota` + FROZEN）；修复后 `r2-terminal` 全绿、五类 E2E |
| 原候选相邻事务缺失 | **CLOSED / P** | `red-original.log` RED-02/03；`r2-terminal` 拒绝矩阵 |
| 锚点世代歧义 | **CLOSED / P** | `r2-lifecycle` TIME/AMBIGUITY；R1 红测同文件 |
| 看门狗身份（旧任务清理新定时器） | **CLOSED / P** | R1 红测 `red-r1-watchdog.log`；`r2-watchdog` STALE |
| 删除/新世代广告状态隔离 | **CLOSED / P** | `r2-watchdog` DELETE；`clearAdState` 接入 |

## 4. 原正式验收矩阵必验项

| 组 | 状态 | 证据 |
|---|---|---|
| AD-T01 重复/取消/失败 | P | `verify-be010.log`（BE-010 DUPLICATE/FAILED 等） |
| AD-T02 资格拒绝 | P | `ad-flow` 资格用例 + E2E BAIT/GOLD |
| AD-T03 加速追加不叠乘 | P | `ad-flow` SPEED |
| AD-T04 EXTENSION | P | `ad-flow` + `r2-gold-speed-extension` EXTENSION |
| AD-T05 GOLD | P | `ad-flow` GOLD + R2 GOLD 三场景 |
| AD-T06 共享/跨日配额 | P | `r2-gold-speed-extension` CROSS-DAY/SHARED BAIT |
| AD-T07 预留/兑现 | P | `r2-terminal` BAIT E2E + `ad-flow` BAIT |
| AD-T08 恢复/冷启动/超时 | P | `r2-faults`、`r2-version`、`r2-watchdog` |
| M1 状态转换 | P | `r2-terminal` 六状态 |
| M2 命令准入 | P | `ad-flow` GATE（19 类） |
| M3 五类权益 | P | `r2-terminal` E2E 五类 |
| M4 故障恢复 | P | `r2-faults` |
| M5 时间/业务日 | P | `r2-lifecycle`、`r2-gold-speed-extension` CROSS-DAY |
| M6 BAIT 预留 | P | `ad-flow` BAIT + E2E BAIT |
| M7 前后台/迁移 | P | `r2-lifecycle`、`r2-version` |
| M8 不变量 | P | `r2-terminal` 矩阵 |
| M9 回归 | P | `TEST_REPORT.md` |
| RC-01/02/03/04 | P | `r2-cascade` + `ad-flow` CASCADE/LEDGER |
| TC/TA/TR/TV/TE/TG | P | 同 `TEST_REPORT.md` 专项与 R2 新增 |
| S-AD/T-AD | P | `r2-terminal` 全部拒绝/接受路径 |

## 5. 平台/真机（保持延期）

真实微信广告 SDK 与接收时间、真机文件系统、Android/iOS、24 小时性能、平台数据彻底清除、发行专项平台验证：**NOT_RUN-平台**。
