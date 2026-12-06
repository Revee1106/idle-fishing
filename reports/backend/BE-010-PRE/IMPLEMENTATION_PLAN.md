# BE-010-PRE · 后续实现计划（本轮不执行）

- 本文件仅描述 BE-010 正式实现阶段的计划；**本轮不创建/修改任何生产代码、契约、配置、测试**。
- **R2 最终（BE-010-PRE-R2）**：D-01～D-16 保持；D-17/D-18/D-19 的 R1 采纳已撤销；PRE-R2-01 判 CONTRACT_BLOCKED（需最小公共契约调整）。
- 进入实现的前置条件：最小契约调整获批、六项设计冻结及负责人实现授权。权威：`../BE-010-PRE-R2/DESIGN_SUMMARY.md`。

## 1. 阶段划分

### Phase 0 · 决议与基线锁定

- D-05/D-17 已批准/采纳；D-18/D-19 已采纳；D-01/D-03/D-04/D-06/D-07/D-09/D-15 已批准。
- 锁定实现分支（建议从 `dev/be-010` 或其后继分支）与 BE-009 冻结 SHA `03c64fc…`。
- 确认不修改 `packages/contracts`、`schemaVersion=1`、`engineVersion=engine.v0.3`（除非 D-02 选 B）。

### Phase 1 · 端口与请求创建（H04）

- 演进内部端口：`AdCoordinator.beginAd` → `AdProvider.show`（按 D-01 批准方案）。
- `GameApplicationOptions` 装配播放端口；保留 `isAvailable` 同步只读投影。
- 实现 `BEGIN_AD`：
  - 校验链：运行态 → 能力 → 活动窗口（D-04）→ `adBusinessQualification`（保持唯一来源）。
  - 应用分配 `id=epoch:ad:nextSeq`、锁字段、`nextSeq+1`。
  - 持久化 `CREATED`，回执携带 `adRequestId`。
  - 提交成功后在**队列外**启动 `show()`；回调以内部任务入队；持久化 `SHOWING`。
- 活动窗口准入 gate（D-05）。

**关键文件（预计）**：`packages/game-application/src/ports.ts`、`application.ts`、`index.ts`、`views.ts`（active 判定）、测试夹具。

### Phase 2 · 回调、完成与失败（AD-D01/D03）

- 内存 `AdPlaybackSession`：回调到达点采样墙钟/单调钟；`deadlineWallMs = startedWallMs + requestTimeoutMs`。
- **应用 `AdArbiter`**（D-17）：核心退出广告自动超时；推进前检查已到证据；`PENDING` 不写超时；看门狗兜底。
- `COMPLETED` 持久化（`completedAt` 合法表示）；`CANCELLED/FAILED` 终态与预留释放。
- 有效结果优先于超时（D-15），FIFO 不重排。
- 重复/迟到/非当前/跨 epoch 回调忽略；已确认终态不回退。

### Phase 3 · 发奖事务（H05 / AD-D02）

- 五类权益发奖：SPEED/EXTENSION/GOLD/BAIT/RESET。
- 配额（发起日）、AD 流水、报告 `adClaimed`、`lastTerminalSeq`、`REWARDED`。
- BAIT：兑现预留专用分支（**不得**复用"扣预留"的通用奖励路径）。
- 成就/统计级联复用引擎 FIFO；无广告专属成就。

### Phase 4 · 恢复与生命周期（AD-D05）

- `CREATED/SHOWING` → FAILED（不重播）。
- `COMPLETED` → 恢复后发奖一次（开放命令前）。
- 不确定提交三槽确认；幂等。
- 配置迁移门禁、旧配置缺失、删除/新世代/实例销毁。

### Phase 5 · 校验扩展（AD-D06）

- 在 `save-schema.ts`（如需）与 `save-validation.ts` 追加 S-AD / T-AD 不变量。
- 保持 BE-009 对象身份/流水/兼容/恢复规则不变；广告 `ads.nextSeq` 独立水位。
- 所有采纳入口统一执行。

### Phase 6 · 测试与回归

- 新增 `tests/backend/be-010/`（或等价）覆盖 `ACCEPTANCE_MATRIX.md` M1～M8、M5-11～M5-16、M6-09、M7-09～M7-10、M8-11、RC-01～RC-06。
- 按 `../BE-010-PRE-R1/LEGACY_TEST_MIGRATION_PLAN.md` 迁移 BE-008 旧阶段断言（D-07 已批准；本轮不改）。
- 执行完整回归门禁（见 §4）。
- 真实平台项标记 `NOT_RUN/BLOCKED`，不得以 fake 冒充。

### Phase 7 · 报告与独立审核

- 输出实现报告、测试报告、问题报告、证据。
- 不得自行宣布验收通过；等待独立审核与负责人裁决。

## 2. 测试映射（设计规格 → 预期测试）

| 矩阵 | 覆盖目标 | 关联既有用例 |
|---|---|---|
| M1 状态转换 | 6 状态 + 终态 | AD-T01、AD-T08 |
| M2 命令准入 | 19 命令 | CMD-T 系列 |
| M3 五类权益 | 成功/失败/取消/超时 | AD-T02～AD-T07 |
| M4 故障恢复 | 崩溃点/不确定 | SAVE-T04、SAVE-T 系列 |
| M5 时间/业务日 | 回调/配额/边界 | AD-T06、CLOCK-T |
| M6 BAIT 预留 | 入库/兑现/释放 | TX-T19、AD-T07 |
| M7 前后台/迁移 | 生命周期/版本 | LIFE-T、VER-T |
| M8 不变量 | 单状态/相邻事务 | 新增 |
| M9 回归 | 全量冻结门禁 | 见 §4 |

## 3. 风险与缓解

| 风险 | 缓解 |
|---|---|
| 端口演进破坏 BE-008 测试 | D-07 批准后一次性迁移夹具；保留拒绝路径断言 |
| BAIT 预留自扣导致发 0 | 兑现预留专用分支 + M6-04/M6-06 |
| 回调时间不可信 | D-03/A 保守失败 + 诊断 |
| 超时抢占有效回调 | D-15 回调优先 drain |
| 旧配置缺失导致奖励丢失 | 冻结而非降级（D-14） |
| 迁移期间 ad pending | 复用 `activeAdPending`（含 COMPLETED） |
| 历史断言被误改 | 严禁修改；D-07 批准后再迁移 |

## 4. 必须继承的回归门禁

- BE-009 **246/246**；历史业务 **807/807**；曲线 **6/6**；R5 保留矩阵 **29/29**；R5 定点 **6/6**。
- R4/R3/R2 **9/9、3/3、16/16**；容量 2 **2/2**；D02 **9/9**；原 19 项 **18/19**（不得篡改）。
- 真实 R1 **5/5、1/1**；SAVE-T06 通过；Node/Cocos ESM **2/2**；`typecheck`/`typecheck:cocos` 通过。
- 平台门禁保持 `NOT_RUN`：真实微信广告 SDK、文件系统、真机、24h 性能、数据清除、多标签页、跨进程锁。

## 5. 明确不在本轮范围

- 不实现任何广告代码；不改契约/存档格式/配置；不改前端；不合并 main；不创建 tag；不启动正式实现。
- 不新增广告类型、不调整收益数值、不引入强制广告/IAP/服务端。
