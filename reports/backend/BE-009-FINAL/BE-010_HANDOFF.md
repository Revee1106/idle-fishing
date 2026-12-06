# BE-009 → BE-010 交接

- BE-009 正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 分支：`dev/be-009`；BE-008 冻结基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- 本交接依据实际冻结代码与正式契约整理，**不实现 BE-010**，**不擅自确定新的广告产品规则**。BE-010 具体开发任务由项目负责人另行下发。

---

## 1. 正式存档与恢复协议

- 存档信封 `SaveEnvelope`（`packages/contracts/src/index.ts:159`）：
  `{ magic:'IDLE_FISHING'; format:1; revision; epoch; payload; sha256 }`。
- 物理存储：三个槽位（slot 0/1/2）、历史确认元数据（`save_history_meta`）、事务标记、世代文件（`save_generation`）；实现见 `packages/game-application/src/save-repository.ts`、`save-format.ts`。
- 物理 revision 是"指定世代内的物理提交序号"，与业务 `stateRevision` 严格区分（`SaveIdentity`：`{generation, epoch}`）。
- 三槽协议要点（冻结代码保持不变）：同一 `expectedRevision` 不重放；旧世代写入拒绝；候选写入后回读校验、历史确认、事务清标；单槽非法隔离并可备份恢复；不确定提交零写并重扫。
- 恢复结果 `RecoveryResult`：`RECOVERED_VALID` / `FAILED`（含 `CLOCK_ERROR`）/ `CANCELLED_DESTROYED` / `COMPLETED_AFTER_DESTROY`。
- `LoadResult` 可为 `EMPTY|DELETED|VALID|FROZEN|CORRUPT|UNSUPPORTED`；`FROZEN` 携带 `confirmedFloor`、可选 `backup` 与 `corruptMarkerPreview`。
- 受控损坏恢复：`CONFIRM_CORRUPT_MARKER` 绑定核验（`CorruptMarkerRecoveryBinding`：domain/identity/corruptMarkerSha256/validRevision/slotsSnapshotSha256），应用不做"绕过冻结"解释。
- 删除：`DeleteBinding` 绑定 `{domain, identity, revision, evidenceHash}`，挑战一次性、有期限、锁内权威重扫。

## 2. 当前事务提交与恢复边界

| 场景 | 入口 | 边界 |
|---|---|---|
| 初始提交 | `commit(state, null)` | 仅 `expectedRevision === null`；身份 + 版本容量校验；成功后 `physicalRevision="1"` |
| 普通提交 | `commit(state, expectedRevision)` | 锁内复核 epoch/expectedRevision；身份 + 完整 `validateSaveTransition`；仅 `COMMITTED` 后发布 |
| 普通 pending 恢复 | `recover({mode:'STANDARD'})` | 完整 `validateSaveTransition(previous.state, highest.state, {ledgerCapacity})` |
| D04 兼容检查点 | `recover`（legacy 相关） | `authorizedCompatCheckpoint`：由前一确认槽 `previous.raw` 重算，要求 `highest.state` 与唯一结果逐字段相等；不可验证目标槽冻结 |
| D03 首提交恢复 | `trustedFirstCandidate` + 零收益检查点 | 仅采纳 tx/slot/history 唯一 rev1 绑定的候选 |
| 损坏标记恢复 | `recover({mode:'CONFIRM_CORRUPT_MARKER'})` | 仅 `FROZEN` 且 confirmation token 一致时进入；只采纳已 strict+身份通过的 `VALID` 最高槽 |
| 失败映射 | — | `FAILED→FROZEN(SAVE_IO)`；`UNCERTAIN/CONFLICT→FROZEN(SAVE_UNCERTAIN)`；`FROZEN` 按 reason 映射 |

- 不确定提交**绝不**当作失败重放；必须经 `recoverSave` 由仓库恢复后重新开放写权。
- `recoverSave(STANDARD)` 仅在 `persistence.status === 'FROZEN'` 才进入仓库恢复；健康实例返回 `CONCURRENT_RECOVERY_STATE_CHANGED` 且不覆盖已发布状态。

## 3. 对象身份与分配规则

共享水位 `nextObjectSeq` 全仓仅 **4 处**分配：

| 分配函数 | 位置 | 对象 | 格式 |
|---|---|---|---|
| `recordGold` | `packages/game-core/src/engine/gold.ts:45,58` | 金币流水 | `<epoch>:gold:<seq>` |
| `recordPurchase` | `packages/game-core/src/engine/start.ts:85,91` | 金币流水 | `<epoch>:gold:<seq>` |
| `cmdBuyTank` | `packages/game-core/src/engine/commands.ts:886-887` | 坦克实例 | `<epoch>:tank:<seq>` |
| `openOffline` | `packages/game-application/src/application.ts:912-913` | 离线会话 | `<epoch>:offline:<seq>` |

- 规则：`seq` 为无前导零十进制正整数且严格 `< nextObjectSeq`；三类对象序号互不重复；报告不消耗新序号，仅以 `report.sessionId` 引用会话；合法裁剪缺口允许。
- 校验函数：`validateObjectIdentity`、`validateSaveStateWithIdentity`（`save-validation.ts`）；所有实际采纳入口必须使用带身份版本。
- 相邻事务归属：`checkLedgerTransition` 强制新对象身份/区间 `[beforeNext, afterNext)`/无冲突/既有对象连续性；`S = N + T + O` 恒成立。

## 4. 已批准的流水保留与历史兼容规则

- R5 精确保留公式（普通提交与普通 pending 恢复统一执行）：
  - `retained === min(B, max(0, C - N))`
  - `newEntries.length === min(N, C)`
  - `A = retained + newEntries.length = min(B + N, C)`
  - 可见新流水与被裁剪净额通过 `goldIn - goldOut` 闭环。
- D04 兼容仅允许经"原始物理 payload 重算 + 逐字段相等"证明的确定性变换：
  - `REORDER`：规范化后明细集合/余额/统计/非流水字段不变，仅按创建序号排序；
  - `CLEAR_PREFIX`：仅 `validateSaveStateCompat` 唯一识别的合法前缀清理结果；
  - 任何额外删改、资产增减、统计/RNG/命令水位变化均拒绝。
- legacy 相关 pending 的不可验证目标槽冻结（`CONCURRENT_RECOVERY_STATE_CHANGED`），见 `FROZEN_BASELINE.md` §3。
- 原 19 项历史探针真实结果 **18/19**（R-A10 为 D02 批准前旧断言）；D02 正式语义 9/9。

## 5. 当前 ApplicationApi 使用方式

构造与消费（见 `packages/game-application/src/index.ts` 头注释与 `packages/contracts/src/index.ts:277`）：

```ts
const app = createGameApplication({
  versions,
  engine: createProductionFishingEngine(),
  save,
  clock,
  identity,
  storageDomain,
});
await app.initialize();
const meta = app.read.commandMetadata();          // { revision, nextSeq, runState }
await app.dispatch({
  seq: meta.nextSeq,
  expectedRevision: meta.revision,
  command: { type: 'START_FISHING' },
});
```

- 持久化装配使用 `createPersistentGameApplication`（`PersistentGameApplicationOptions`）。
- `ApplicationApi` 方法：`initialize`、`startNewGame`、`dispatch`、`tick`、`onHide`、`onShow`、`read`（`ReadApi`）、`subscribe`、`recoverSave`、`requestDelete`、`confirmDelete`。
- 单一 FIFO 队列：命令、生命周期、恢复、删除均串行；`tick` 仅合并尚未开始的连续 tick；命令与生命周期不合并/重排/并发。
- 应用层采纳状态前执行 `validateSaveStateWithIdentity` 二次验证（`application.ts` `adoptLoaded`）。
- `read` 投影不重算、不发奖；报告查询按正式 `OfflineReport` 投影。

## 6. H04 / H05 移交要求（BE-010）

| 编号 | 要求 |
|---|---|
| **H04** | `BEGIN_AD` 必须重构为"候选 AdRequest 创建 + 确认提交 → 队列外启动 SDK"；**不得**先调用可能产生外部播放副作用的协调器再补写命令回执；`isAvailable` 必须是同步只读平台能力投影。 |
| **H05** | 活动广告期间普通资产命令阻断；`COMPLETED` 持久化及恢复发奖；超时、库存预留释放及配额（`quotaDay/usedByDay`）幂等，并放在统一事务中。 |

- 广告异步结果须以内部任务入队，不得等待依赖后续队列消息才能完成的 Promise。
- 真实请求的 `CREATED/SHOWING` 持久化、配额、预留、发奖与去重全部留给 BE-010 实现并验收。

## 7. BE-008 广告资格与命令冻结基线

- 广告业务资格统一为 `adBusinessQualification(state, config, target)`；`ReadApi.adOptions` 与 `BEGIN_AD` 共用同一同步纯读取计算（SPEED/EXTENSION/RESET/GOLD/BAIT）。
- 门禁顺序（R1 裁决，保持）：运行态 → 平台能力（`AdCoordinator.isAvailable`，同步只读）→ 已有活动请求 → 业务资格；任一不满足都不会调用 `beginAd`，业务拒绝按协议保存回执并消费 seq。
- 核心 `EngineApi.applyCommand` 对 `BEGIN_AD` 恒返回 `AD_UNAVAILABLE`，**绝不**伪造 `adRequestId`。
- BE-008 冻结基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`。
- **本轮不新增、不改变任何广告产品规则**；奖励数值、资格判定等以已批准正式配置/契约为准，BE-010 不得擅自调整。

## 8. BE-010 必须继承的回归门禁

- `npm run verify:be009` **246/246**。
- 历史业务 `verify` + `verify:be001–be008` **807/807**；曲线一致性 **6/6**。
- R5 精确保留矩阵 **29/29**；R5 原始定点探针 **6/6**；D02 正式语义 **9/9**。
- R4/R3/R2 独立探针 **9/9、3/3、16/16**；容量 2 独立探针 **2/2**。
- 真实 R1 五文件逐字节 **5/5**；真实 R1 应用及后续业务 **1/1**；自动出售与奖励级联 **2/2**。
- SAVE-T06 / CLOCK-T02 及恢复测试通过；Node/Cocos ESM 产物消费 **2/2**；`typecheck`、`typecheck:cocos` 通过。
- 原 19 项历史探针保持 **18/19**（R-A10 为 D02 旧断言，不得篡改为 19/19）。

任何 BE-010 变更不得降低上述门禁；新增广告事务路径同样必须满足对象身份、相邻事务归属与恢复一致性规则。

## 9. 当前平台限制（维持 `NOT_RUN`）

- 真实浏览器多标签页写入、跨独立进程平台锁；
- 微信文件系统与开发者工具、Android/iOS 真机；
- 真实广告 SDK；
- 平台数据彻底清除及用户指引；
- 24 小时性能；
- 发行阶段专项验收。

Cocos ESM 仅完成 Node 环境消费验证，不代表微信运行时或真机通过。

## 10. 交接边界

- 本轮已完成 BE-009 冻结归档与远端同步；**未实现 BE-010**、**未合并 main**、**未创建 tag**。
- 后续任何契约/规则变更须先提交问题、经设计方批准后同步文档、类型、实现与测试。
- 新增实际持久化采纳入口必须执行完整对象身份校验（OBS-05）。
