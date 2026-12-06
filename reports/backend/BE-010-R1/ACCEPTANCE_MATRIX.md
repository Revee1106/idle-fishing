# BE-010-R1 · 验收矩阵（实际）

- P=自动化通过；PARTIAL=部分/间接；NOT_RUN。
- BE-010 专项总数 **36**（`verify-be010.log`）。

## 1. 六项 PRECHECK

| 编号 | 状态 | 实际证据 |
|---|---|---|
| PRECHECK-01 看门狗期限 | **CLOSED / P** | `R1-01` 两项 |
| PRECHECK-02 可信时间映射 | **CLOSED / P** | Phase 0 7 项；`R1-02` 两项 |
| PRECHECK-03 后台与恢复顺序 | **CLOSED / P（版本切换 PARTIAL）** | `R1-03/R1-04` 后台补算一次发奖 |
| PRECHECK-04 证据生命周期 | **PARTIAL** | 后台证据存活、COMPLETED 恢复；真实写失败注入未专测 |
| PRECHECK-05 相邻事务不变量 | **CLOSED / P** | `R1-05` |
| PRECHECK-06 队列外启动 | **CLOSED / P** | `R1-06` 四项 + dist consumer |

## 2. 原实施任务增量

| 组 | 状态 | 证据/说明 |
|---|---|---|
| AD-T01 | P | 重复/取消/失败 |
| AD-T02 | P | 资格拒绝（BE-008） |
| AD-T03 | P | 加速追加不叠乘 |
| AD-T04 | P | EXTENSION |
| AD-T05 | P | GOLD |
| AD-T06 | P/PARTIAL | 共享配额 P；跨日发起日 P（QUOTA） |
| AD-T07 | P | 预留/兑现 |
| AD-T08 | P | 恢复/冷启动/超时 |
| M1 状态转换 | P | 快速同步结果、完整生命周期 |
| M2 命令准入 | P | 19 类 |
| M3 五类权益 | P | 成功/失败/超时 |
| M4 故障恢复 | PARTIAL | 写失败/不确定注入未专测 |
| M5 时间/业务日 | P | 边界/回拨/跨日 |
| M6 BAIT 预留 | P | 应用+核心 |
| M7 前后台/迁移 | PARTIAL | 前后台 P；配置切换专项未跑 |
| M8 不变量 | P | R1-05 |
| M9 回归 | P | 见 `TEST_REPORT.md` |
| RC-01/02/03/04 | P | CASCADE（金币/XP/鱼饵 + 容量1 + AD 裁剪） |
| TC | P | Phase 0 |
| TA | P | 看门狗/超时 |
| TR | P | 预留 |
| TV | P/PARTIAL | 五类直接权益 + 仓库精确；复杂级联链 PARTIAL |
| TE | P | EXTENSION |
| TG | PARTIAL | COMPLETED 恢复 P；版本切换专项未跑 |

## 3. 未达成

M4 故障注入、M7/TG 版本切换、R1-04 写失败专项、R1-02 中间窗口、ISS-07 报告播放期过期。不得将 PARTIAL 视为通过。
