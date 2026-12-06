# BE-010-R1 · 历史测试迁移报告

## 1. 已批准迁移（沿用）

- BE-008 M-01～M-12：`FakeAdCoordinator`→`FakeAdProvider`；成功断言使用应用请求 ID；R2-01G 每个目标先终态再发起；消费者 `AdCoordinator`→`AdBoundary`。
- BE-006 `boundary.test.ts`：核心广告超时迁移至应用；`processedNodes 3→2`、`mustCommit true→false`、请求保持 SHOWING；SPEED/RNG/fishing/输入不可变保留。
- BE-006 `start.test.ts`：**本轮正式批准**，仅 D-18 活动请求持续预留导致的购买空间断言（3→1）；购买资格、库存空间及其他断言保留。

## 2. 本轮新增测试适配

- `FakeTimers` 注入 `appHarness`；成功 BEGIN_AD 后 `runDelay(0)` 触发队列外启动；不改变原断言意图。
- `phase0-feasibility` 更新为新区间/highWater 签名。
- 未修改其他历史业务断言；原冻结日志/报告不变。

## 3. 历史结果

原 BE-010 21 项测试保留（新增至 36 项）；原 19 项历史探针 18/19 差异说明不变。BE-009 246/246、BE-008 137/137、BE-006 45/45。
