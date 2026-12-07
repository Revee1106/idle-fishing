# BE-010-R4 · 生命周期入口等价

| 相同输入 | 直接 ApplicationApi | LifecycleProvider |
|---|---|---|
| 后台墙钟 +120s、单调 +200ms、仅 monotonic | AD_TIME_UNVERIFIED | AD_TIME_UNVERIFIED |
| 双时钟正常、后台到期前 | 精确 completedAt，一次奖励 | 精确 completedAt，一次奖励 |
| 超容差墙钟回拨 | AD_TIME_UNVERIFIED | AD_TIME_UNVERIFIED |
| 后台单调重置至 HIDE 起点之前，可信墙钟仍在 | 由墙钟精确映射 | 由墙钟精确映射 |
| expiresAt−1、expiresAt、expiresAt+1 | 奖励、奖励、AD_EXPIRED | 奖励、奖励、AD_EXPIRED |
| HIDE 失败，墙钟持续异常 | AD_TIME_UNVERIFIED | AD_TIME_UNVERIFIED |
| HIDE 失败，墙钟恢复，重复 SHOW | 新回调兑现 | 新回调兑现 |
| HIDE 写盘失败后 SHOW 与 recoverSave | 保留真实收件依据 | 保留真实收件依据 |
| SHOW 中途与最终报告提交时再次 HIDE | 保留当期证据并延后结算 | 保留当期证据并延后结算 |

R3 对两条入口的已登记回调、HIDE 通知后排队窗口和 SHOW 恢复窗口继续覆盖。原 P5A 的两条日志和新增终态断言一起验证后台没有沿用开放前台区间。见 [组合绿测](evidence/green/r4-time-evidence.log) 与 [P5A](evidence/green/probe-direct-hide-asymmetry.test.log)。
