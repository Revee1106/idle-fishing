# BE-010 · 历史测试迁移报告

## 1. BE-008（D-07 批准 M-01～M-12）

| 项 | 迁移 |
|---|---|
| M-01 | `FakeAdCoordinator` → `FakeAdProvider`（`isAvailable/show`，记录 `targets/requestIds/receivers`） |
| M-02 | 成功回执改用应用分配 `epoch:ad:N`；断言真实提交/一次 `show` |
| M-03 | R1-03C 成功改用 `ad.requestIds[0]` |
| M-04/05/07/08/09/10 | `ad.targets.length===0` 语义保留（拒绝路径不调用 `show`） |
| M-06 | `beginAd` 辅助保留 |
| M-11 | R2-01G 每个目标先取消并 `tick` 后再发起下一个；5 个应用 ID、5 次 `show` |
| M-12 | 夹具实例化更名 |
| 消费者 | `AdCoordinator` → `AdBoundary` |

- 原资格、目标、拒绝、幂等验证保留；历史冻结日志/报告不改写。

## 2. BE-006（授权迁移）

| 文件 | 原断言 | 新断言 | 依据 |
|---|---|---|---|
| `boundary.test.ts:112-145` | 核心同时终止广告：`processedNodes=3`、`mustCommit=true`、请求 `FAILED/AD_EXPIRED`、`lastTerminalSeq=1` | 核心只处理 SPEED+UTC+8：`processedNodes=2`、`mustCommit=false`、请求保持 `SHOWING`、`lastTerminalSeq=0`；SPEED/RNG/fishing/输入不可变保留 | D-17：广告超时迁至应用 |
| `start.test.ts:235-256` | 过期 SHOWING 释放预留，购买空间 3 | 活动三态持续预留，购买空间 1 | D-18；**超出原列明 boundary.test 范围的必要迁移，供负责人知悉** |

- 新增应用层超时验证：`BE-010 TIMEOUT-REPO`（真实 ApplicationApi + 三槽仓库）。
- `processedNodes` 调整依据：核心不再处理广告终态，仅剩同刻 SPEED 到期与业务日切换两项。

## 3. 未迁移

其余 BE-008/BE-009 历史断言未改；原 19 项历史探针 18/19 的真实差异保留。未改写任何历史证据。
