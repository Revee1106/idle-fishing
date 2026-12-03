# BE-003 问题与门禁

## 阻塞，RELEASE 接受不可安全量化的等待速率

最小变更在既有 M03-03 合法夹具中，把 `/config/baits/bait.free/attraction` 从 `1` 改为 `10000000000`，重新生成 manifest 和 contentHash，调用正式 ConfigApi `RELEASE`。真实入口成功，锁定钓位 `biteBaseMs=1000`，正活动度 `1`、无感知/信号缩减、正常速度 `1`，得到 `meanMs=1e-7` 和 `round(1e9/meanMs)=10000000000000000`。该结果超过 `Number.MAX_SAFE_INTEGER`。调用新的正式 `waitRate` 入口实际抛出 `NUMERIC_LIMIT`。这是已通过 RELEASE 验证的配置，因此等待速率保护会阻断这类场景。

`timing.maxRateMicro` 按冻结公式限制速度倍率，本例的正常倍率已是 1。修改 cap 的应用范围、夹取结果或修改公式会改变已批准语义。保留正式运行时拒绝行为及配置冻结，等待负责人裁决是否增加配置侧等待速率约束，或明确允许合法配置在运行时进入此技术错误。 [可复现探针](../../../tests/backend/be-003/probe-wait-rate-release.ts) · [真实入口与 IEEE 754 证据](evidence/wait-rate-release.txt)

## 本轮边界

| 项目 | 状态 |
|---|---|
| 各固定向量及受控输入的 M01/M02/M03 纯逻辑 | 已通过专项及联合回归，详见测试报告 |
| M03-05 完整 EMPTY、暂停、无 XP 与无鱼种抽样事务 | `NOT_RUN`，后续 FSM |
| M04～M08、扣饵/补货、捕获与结算、离线、存档及广告调度 | 本轮未实施或未执行 |
| G2/G3 未执行项及 Native Android/iOS 真机 | 保持 BE-002 条件裁决中的未执行状态 |
| ISS-006 | `DEFERRED_NON_BLOCKING` |
| ISS-007/008/009 | `OPEN` |

`engineVersion = engine.v0.3`，`schemaVersion = 1`。原 BE-002 条件通过及旧跨端差异裁决原样保留。
