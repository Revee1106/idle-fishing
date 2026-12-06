# BE-010-PRE · 广告请求与存档故障恢复矩阵

- 依据：19 §4/§5/§8.2/§9、18 §11、23（D03/FR-003/FR-004）、BE-009 三槽协议。
- 原则：**不自动重播未完成请求**；不改变 BE-009 已冻结的三槽、D03 首提交、D04 兼容检查点与 C04 边界。
- **R1 修订（BE-010-PRE-R1）**：C-07 与 R-05 已按 D-03 修订/D-17 收口；权威：`../BE-010-PRE-R1/CALLBACK_TIME_AND_ARBITRATION_SPEC.md`、`AD_TRANSITION_AND_REWARD_INVARIANTS.md`。
- **R2 取代（BE-010-PRE-R2）**：本文 V-01/V-03/V-05 的版本迁移顺序已被 `../BE-010-PRE-R2/RECOVERY_AND_VERSION_ORDER.md` 取代（旧配置恢复→广告收尾→新配置迁移）。R2 最终为 `BE-010_PRE_R2_CONTRACT_BLOCKED`。

## 1. 崩溃/退出恢复矩阵

| # | 崩溃点 / 场景 | 持久化状态 | 恢复动作 | 预期结果 | 资产/配额 |
|---|---|---|---|---|---|
| R-01 | BEGIN_AD 校验后、CREATED 提交前 | 无请求 | 无 | 命令未确认；重试需新 seq（或同 seq 重放） | 无变化 |
| R-02 | CREATED 已提交、SDK 启动前退出 | `request=CREATED` | 启动加载后无可验证完成 | `FAILED`（`AD_ABANDONED` 或等价），释放预留 | 无奖励、无配额 |
| R-03 | SHOWING 已提交、播放中退出 | `request=SHOWING` | 无可验证完成 | `FAILED`，不重播 | 无奖励、无配额 |
| R-04 | 回调到达、COMPLETED 提交前退出 | `CREATED/SHOWING` | 完成记录未落盘 | `FAILED`，不重播（19 §8.2 纯客户端限制） | 无奖励 |
| R-05 | COMPLETED 已提交、发奖前退出 | `request=COMPLETED` | 恢复后执行**一次**发奖 | `REWARDED`；发奖失败保持 `COMPLETED` 并冻结（**不降级 FAILED**） | 一次奖励、配额按发起日 |
| R-06 | 发奖事务部分写/未返回 | 物理不确定 | 三槽扫描确认 | 已落盘→采纳；未落盘→重做一次（幂等） | 不得重复 |
| R-07 | REWARDED 已提交后崩溃 | `REWARDED` | 直接采纳 | 不重发 | 一次 |
| R-08 | FAILED/CANCELLED 已提交后崩溃 | 终态 | 直接采纳 | 不重播 | 无 |
| R-09 | 首次提交（新档）中断 | 事务 pending | 按 BE-009 D03/SAVE-T15 | 恢复或冻结 | 不变 |
| R-10 | 广告事务 pending 时进程重启 | 三槽+事务标记 | BE-009 `recoverScan` | 按 pending 规则恢复；广告状态以恢复后候选为准 | 不重复 |

> R-05/R-06 必须发生在**开放玩家命令之前**；恢复后若 `COMPLETED` 未收尾，不得进入可写业务态。

## 2. 回调异常矩阵

| # | 场景 | 处理 | 结果 |
|---|---|---|---|
| C-01 | 重复 COMPLETED 回调（同 requestId） | 已 `COMPLETED/REWARDED` → 忽略 | 不发第二次 |
| C-02 | 重复 CANCELLED/FAILED | 已终态 → 忽略 | 无变化 |
| C-03 | 非当前 requestId 的回调 | `requestId != ads.request.id` → 忽略 | 无变化 |
| C-04 | `seq <= lastTerminalSeq` | 忽略 | 无变化 |
| C-05 | 成功回调但 `receiptLogical > expiresAt` | `FAILED/AD_EXPIRED` | 不发奖 |
| C-06 | 回调在有效期内到达、队列稍后处理（前台同锚点） | 用 `receiptLogical` 判有效 | 正常发奖（D03.2） |
| C-07 | 回调到达时已后台/离线 | **R1 修订**：后台不是失败条件；按墙钟截止证据（`wallMs <= deadlineWallMs`）判定，生命周期补算后正常发奖；仅证据非法/回拨/无法验证时 `AD_TIME_UNVERIFIED`/`CLOCK_ERROR` | 见 R1 仲裁 spec §1.4/§4 |
| C-08 | 回调到达期间墙钟回拨 | `CLOCK_ERROR` 冻结 | 不发奖；恢复后按超时/有效规则 |
| C-09 | 成功回调与超时同存 | 有效回调优先（D03.3） | 发奖，不判超时 |
| C-10 | SDK 抛错/拒绝 | 失败终态 | 释放预留、不扣配额 |
| C-11 | 应用实例已销毁后回调 | 检查 owner，丢弃 | 不写状态；重启按 R-02/R-03 |
| C-12 | 极快回调先于 SHOWING 保存 | 允许 `CREATED→COMPLETED`；SHOWING 任务 no-op | 不回退状态；正常发奖 |

## 3. 生命周期矩阵

| # | 场景 | 行为 |
|---|---|---|
| L-01 | 播放中 `onHide` | 允许创建离线会话；请求保持 CREATED/SHOWING；预留保持；回调按 C-07 处理 |
| L-02 | 播放中 `onShow` | 先离线补算/恢复，再处理回调/发奖；权益自实际发奖时刻生效 |
| L-03 | 离线补算中收到广告回调 | 回调入队，待恢复 `RUNNING` 后处理；不得在 `OFFLINE_SETTLING` 写奖励 |
| L-04 | 播放中 `tick` | 正常推进；到期边界可触发超时，但有效回调优先 |
| L-05 | 播放中 `requestDelete/confirmDelete` | 删除停止该世代队列与广告回调；墓碑后旧回调隔离 |
| L-06 | 新世代 `startNewGame` | 新 `saveEpoch`，无旧请求；旧回调因 epoch/requestId 不匹配忽略 |
| L-07 | 实例销毁 | 不再发布；未完成请求由下次恢复按 R-02/R-03 处理 |
| L-08 | 播放中重复 `onHide/onShow` | 按 19 §6 幂等，不重复额度/会话 |

## 4. 版本/配置矩阵

| # | 场景 | 行为 | 依据 |
|---|---|---|---|
| V-01 | `CREATED/SHOWING/COMPLETED` 时尝试配置切换 | 阻断（`activeAdPending`），先收尾请求 | `save-migration.ts:97-100`；`application.ts:996-1000` |
| V-02 | `REWARDED/FAILED/CANCELLED` 后切换 | 允许按 19 §9 迁移 | — |
| V-03 | COMPLETED 奖励需旧配置，旧包缺失 | `VERSION_UNSUPPORTED` 冻结，不丢档、不伪造 | 19 §9 |
| V-04 | 已生效 SPEED 跨版本 | 保持锁定倍率至到期；新增同类只追加时长 | 19 §9 |
| V-05 | EXTENSION 发奖时永久额度已升级 | 以当前剩余空间封顶 | 19 §8.3 |
| V-06 | 旧请求 `configVersion` 不可解析（非终态） | 校验失败 → 冻结/`VERSION_UNSUPPORTED` | `save-validation.ts:162` |
| V-07 | 终态请求引用旧配置 | 允许保留（不要求可解析） | `save-validation.ts:162` 仅非终态要求 |

## 5. 与 BE-009 恢复协议的边界（不可改变）

- 三槽协议、`expectedRevision`、事务标记、可信历史、`beginEpoch` 语义保持不变。
- D03 首提交恢复、D04 兼容检查点、`authorizedCompatCheckpoint`、目标槽冻结、C04 `ACCEPTED_BOUNDARY` 不变。
- 广告请求作为 `GameState.ads` 的一部分随状态一起通过既有候选校验与恢复；**不新增独立文件/事务类型**。
- 广告不引入新的 `SaveFailure` 枚举；失败复用 `SaveFailure` / `RecoveryFailureReason`。

## 6. 恢复后开放顺序（建议）

```
load/recover → 校验(含广告不变量) → 若 ads.request.status == COMPLETED: 执行一次发奖
            → 若 CREATED/SHOWING: 失败终态(不重播)
            → 配置版本收尾/迁移(ad 已终态才允许)
            → RUNNING/READY → 接受玩家命令
```

- 任一步失败：保持冻结/错误，不开放资产写权。
- 恢复期间不得发布"奖励到账"通知，除非发奖提交成功。
