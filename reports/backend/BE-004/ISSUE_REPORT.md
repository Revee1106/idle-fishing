# BE-004 问题报告

本轮状态 `BE-004_BLOCKED`。以下两项均以 BE-003 正常夹具为基线，每次只改一个字段，重新封存 manifest 和 contentHash，并调用真实 ConfigApi `RELEASE`。ConfigApi 均返回 `ok: true`、`issues: []`。正式模型的负向断言与探针均已执行。 [探针源码](../../../tests/backend/be-004/probe-release-conflicts.ts) · [原始输出](evidence/release-conflicts.txt)

## BE-004-BLOCK-01 正常体色可被有效日相置零

- 单字段改动 `/config/environment/env.pond/byDay/phase.day/color/normal = 0`。封包 hash 为 `c94fce5a0daf549225b9a67e9ceb99b10e611d1a31a7e9057accafff3152a16e`。
- 以正式环境调度初始化 `region.pond`，在 `gameMs=0` 得到 `phase.day`、`clear`、无有效事件。调用 `distribution` 失败，错误为 `CONFIG_INVALID`，消息 `normal color must remain positive: population.pond.carp`。
- 冻结依据为 doc 16 §5 和 BE-004 §5.5。正常体色必须保持正权，环境显式零优先，正下限不能将它复活。
- 需要裁决是否批准在配置入口认证正常体色的种群及环境通道，并明确需要覆盖的挂载范围。模型暂以既有 typed fault 拒绝。

## BE-004-BLOCK-02 正持续拉力可下溢为零

- 单字段改动 `/config/species/species.carp/combat/sustainExponent = 2000`。封包 hash 为 `79303552131d3b58f86816dd57fbef8670f980bbeaa4883ddf6b46f0718e1568`。
- 用正式 M04 → M05 安全抽中 TINY 首桶 `50 g`，参考重量 `100 g`，持续拉力系数 `20 N`。Node 实测 `Math.pow(50 / 100, 2000) = 0`，正式 `combat` 返回 `Fs=0`。按 doc 16 §7 得 `Ds=0`。正式 `capture` 抛出 `NUMERIC_LIMIT`，消息 `strength difficulty underflows binary64`。同一鱼和抛竿夹具在未改指数时可以生成计划。
- 冻结依据为 doc 16 §1、§6、§7。持续力公式不夹取，已审核 `ratio(STR,K,Ds)` 要求正 `Ds`。D02/D06 的现有配置侧工作上界及量化通过，无法由此证明拉力派生的难度为正。
- 需要裁决是否在配置入口认证 `Fs`、`Ds` 的有效下界，或另行批准该数值极限的产品语义。当前保留数值防御。

## 既有问题与未执行门禁

| 项目 | 状态 |
|---|---|
| ISS-006 | `DEFERRED_NON_BLOCKING` |
| ISS-007、ISS-008、ISS-009 | `OPEN` |
| G2-01 | 正式 M05 Node 子项通过，目标端实测及完整门禁待验收 |
| G2-02 | 正式 M06 计划生成和 D02/D06 对照通过，完整 FSM、首个失败终止、XP、结算及恢复仍 `NOT_RUN` |
| G3-01/02 | 既有 BE-002 条件裁决保持，本轮新增正式路径的 Cocos Web、微信工具及目标设备复验 `NOT_RUN`；原生 Android/iOS `NOT_RUN` |
| G3-03 / G3-04 | 完整 24h 捕鱼、正式发行和版本兼容整包均 `NOT_RUN` |
| SAVE-T06 | 已生成 PlannedFish 的 JSON 整数和环境副本通过，完整存档事务 `NOT_RUN` |
| M07/M08、BE-005、FE-002 | 未启动 |

`engineVersion = engine.v0.3`、`schemaVersion = 1`。 [既有条件裁决](../BE-002-FINAL/FINAL_DISPOSITION.md)
