# BE-005 问题与待验门禁

## 零初始重置费的配置裁决

从合法的 BE-005 双模型夹具出发，仅将 `economy.resetInitialGold` 改为 `"0"`，重封 manifest 和 contentHash，并调用正式 RELEASE。返回 `CONFIG_INVALID`，唯一问题为 `/config/economy/resetInitialGold` 的 `CFG09_RESET`。对冻结快照作单字段故障注入后，纯模型用 160 位 Nat 次数报价为 `"0"`，覆盖零费终止分支。 [最小反例、封包哈希和报价](evidence/m08-green.txt)

这项差异不阻塞本轮计算层验收。现有正式发布包的正初始费用继续适用。若将来需要允许零费发布包，所需裁决是是否放宽 CFG09 的正值限制，并单独批准配置层改动。

## 剩余门禁

| 项目 | 状态 |
| --- | --- |
| ISS-006 | `DEFERRED_NON_BLOCKING` |
| ISS-007、ISS-008、ISS-009 | `OPEN` |
| G2-01 | 既有正式 M05 Node 子项通过。目标运行时实测和完整验收待执行 |
| G2-02 | 正式 M06 计划和 BE-005 终止事实纯计算通过。完整 FSM、首失败终止、实际经验发放、结算和恢复为 `NOT_RUN` |
| SAVE-T06 | 既有 PlannedFish JSON 整数和环境副本证据适用。完整存档事务为 `NOT_RUN` |
| G3-01/02 | 既有 BE-002 条件裁决适用。本轮正式模型目标运行时、微信真机和原生 Android/iOS 复验为 `NOT_RUN` |
| G3-03/04 | 完整 24h 捕鱼性能、完整版本兼容和发行整包均为 `NOT_RUN` |
| 版本 | `engineVersion=engine.v0.3`，`schemaVersion=1` |

终止 Attempt 由联合测试提供，捕获结算事务及实际升级事件属于后续工作。 [冻结问题清单](../../../ISSUES.md) · [BE-004 R1](../BE-004/R1_REMEDIATION.md)
