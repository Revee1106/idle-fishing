# IF-008 → IF-009 / IF-010 持久化与广告接入交接

- 范围：`@idle-fishing/game-application` 正式依赖注入边界、提交协调与后续工作包接入点。
- 前提：BE-008 只完成协议与协调；**真实三槽、扫描恢复、删除证据、离线报告、广告 SDK 均未实现**，本交接不代表这些能力已验收。

## 1. 正式依赖注入边界

`createGameApplication(options)` 的构造参数：

| 端口 | 用途 | IF-008 行为 | 后续承接 |
|---|---|---|---|
| `versions: VersionResolver` | 状态版本 → 已验证配置快照 | 必需；缺失版本返回 `VERSION_UNSUPPORTED` | IF-009 版本切换/迁移 |
| `engine: EngineApi` | 唯一业务计算与变换 | 必需；构造时校验 `applyCommand/advanceUntil` | 冻结 |
| `save: SaveRepository` | `load/commit/recover/clear/beginEpoch` | 必需；**无默认成功实现** | IF-009 真实三槽 |
| `clock: ClockProvider` | `wallNowMs/monotonicNowMs` | 必需；单调锚点 + 墙钟高水位 | IF-009 恢复/CLOCK 门禁 |
| `identity: IdentityProvider` | 新 ID / rootSeed | 必需 | 冻结 |
| `storageDomain: Id` | 删除挑战绑定域 | 必需 | IF-009 |
| `ad?: AdCoordinator` | `isAvailable?(target)` + `beginAd(target) → Result<{adRequestId}>` | 可选；缺失或能力不可用时预览与 `BEGIN_AD` 一致返回 `AD_UNAVAILABLE` | IF-010 |
| `deleteEvidence?: DeleteEvidencePort` | `observe() → {identity,revision,evidenceHash}` | 可选；缺失时 `requestDelete` 返回 `SAVE_IO/DELETE_EVIDENCE_UNAVAILABLE` | IF-009 |
| `lifecycle?` | 微信 SHOW/HIDE | 可选；转发到 `onShow/onHide` | IF-009/012 |
| `telemetry?` | 有界诊断 | 可选；仅记录监听器异常等 | 后续 |

禁止：默认永远成功的保存器、内存提交冒充物理存档、伪造广告成功、伪造删除证据。

## 2. 逻辑 revision 与物理 revision

- 业务 `state.stateRevision`：逻辑版本，成功逻辑事务/时间事件批次递增一次；每次 `commit` 的候选会把它写入存档 payload。
- `physicalRevision`（应用中跟踪）：当前世代 `SaveEnvelope.revision`；`commit(state, expectedRevision)` 只使用它。
- 应用把 `physicalRevision` 映射为 `PersistenceView.READY.revision`；`FROZEN.confirmedFloor` 取最后一次确认的物理 revision。
- 禁止用物理 revision 冒充业务 revision（反之亦然）；订阅 `update.revision` 永远是业务 revision。

## 3. 应用队列

- 单一 FIFO：`dispatch / tick / initialize / startNewGame / onHide / onShow / recoverSave / requestDelete / confirmDelete` 全部串行。
- `tick` 合并规则：仅合并“尚未开始执行”的连续 tick（保留最新目标）；命令与生命周期事件永不合并、重排或并发。
- 单个任务失败不破坏后续队列；监听器中的新命令异步入队，禁止同步重入写状态。
- 广告异步结果（IF-010）应以内部任务形式入队，不得等待依赖后续队列消息才能完成的 Promise。

## 4. 提交确认与失败处理

`commitCandidate(candidate)` 的映射：

| SaveRepository 结果 | 应用行为 |
|---|---|
| `COMMITTED` | 采纳候选，`READY`，物理 revision 更新，最后提交时间更新 |
| `FAILED` | 回滚到上次确认状态，`persistence=FROZEN(SAVE_IO)`，返回 `SAVE_IO` |
| `UNCERTAIN` | 冻结写入，`FROZEN(SAVE_UNCERTAIN)`，返回 `SAVE_UNCERTAIN`；候选不发布 |
| `CONFLICT` | 冻结，`FROZEN(SAVE_UNCERTAIN)`，返回 `SAVE_UNCERTAIN/SAVE_CONFLICT` |
| `FROZEN` | 按 reason 冻结并映射 `SAVE_IO/SAVE_CORRUPT/SAVE_UNCERTAIN/VERSION_UNSUPPORTED` |

- 只有提交成功后才发布成功回执/成功通知/继续 `mustCommit` 边界后的推进。
- 不确定提交绝不当作失败重放；必须由 `recoverSave` 走仓库恢复后重新开放写权。
- 玩家命令（成功或失败回执）、序号、requestHash 同一候选提交；不存在“只存回执”。

## 5. 世代隔离

- 一个应用实例绑定一个存储域与一个 `saveEpoch`；`dispatch` 在入队时捕获会话 epoch，执行前复核；旧世代排队命令返回 `NOT_RUNNING/SAVE_EPOCH_CHANGED`，不得污染新世代。
- `startNewGame()` 仅在 `runState=DELETED && persistence=DELETED` 时执行：队列内复核 → `save.beginEpoch(epoch)` → 初始状态真实首提交（`commit(state, null)`）→ 回读确认后进入 `RUNNING/READY`，`physicalRevision="1"`。
- 并发重复调用：首个进入，其余同步返回 `BUSY/NEW_GAME_IN_PROGRESS`；完成后再次调用返回 `NO_CHANGE/SAVE_ALREADY_ACTIVE`。
- 冻结/损坏/不支持/初始提交不确定时，`startNewGame` 一律拒绝，且不得清标或开启资产写权。

## 6. 初始化、恢复与删除协调

- `initialize()`：
  - `EMPTY` → `beginEpoch` + 真实首提交后 `RUNNING`；
  - `VALID` → 结构/版本/epoch 基本校验后 `READY`；`state.offline` 存在时进入 `OFFLINE_SETTLING` 门禁（完整补算待 IF-009）；
  - `DELETED` → 只报告 `DELETED`，不自动建档；
  - `FROZEN/CORRUPT/UNSUPPORTED` → `runState=ERROR` + `persistence=FROZEN`（附 `confirmedFloor/backupRevision/corruptMarkerPreview`）。
- `recoverSave({mode:'STANDARD'})`（R1-01 门禁）：
  - 仅当 `persistence.status === 'FROZEN'`（含首提交不确定）才进入仓库恢复；健康 RUNNING/READY、BACKGROUND、DELETED 等一律返回 `{outcome:'FAILED', reason:'CONCURRENT_RECOVERY_STATE_CHANGED'}`，**不调用** `recover/load`、不覆盖已发布状态；
  - 若存在本世代初始提交候选（`beginEpoch` 成功但首提交未确认），以 `initialCommitState` 交给仓库恢复；否则不带候选；
  - `RECOVERED_VALID` → 采纳回读状态，恢复 `READY/RUNNING`；`FAILED` → 保留冻结并更新 reason/preview。
- `recoverSave({mode:'CONFIRM_CORRUPT_MARKER', confirmation})`：仅 `FROZEN` 且携带当前 `corruptMarkerPreview.confirmation` 同 token 时进入（否则 `CORRUPT_MARKER_NO_VALID_SAVE`）；确认凭证原样透传仓库；应用不做任何“绕过冻结”的解释。损坏标记预览来自 `load()` 的 `corruptMarkerPreview`。
- `requestDelete()`：需要 `DeleteEvidencePort`；挑战绑定 `{domain, identity(generation,epoch), revision, evidenceHash}`，`expiresAt = wallNow + deleteConfirmMs`；一次有效。
- `confirmDelete(token)`：队列内复核 token/期限/世代/物理 revision；然后 `save.clear(binding)`；成功后 `DELETED` 并清空内存状态。证据不符/过期/重放 → `CONFIRM_REQUIRED`，零删除。
- 应用内部维护的 `generation` 为实例级单调计数（新世代 +1）；真实仓库世代标记的权威比对由 `SaveRepository.clear/recover` 在锁内完成。

## 7. 离线报告与广告接入点（IF-009/IF-010）

- `onHide` 已在应用层实现冻结规则下的离线会话创建（永久额度 + 一次性 `nextOfflineExtensionMs`，上限 `offline.maxMs`），`session.acc` 从零开始，会话创建即提交。
- `onShow` 只做目标锁定（`session.target=min(wall, deadline)`）并进入 `OFFLINE_SETTLING`。IF-009 需补齐：`OFFLINE` 分片补算 → `WORLD_ONLY` 推进至恢复墙钟 → 生成 `OfflineReport`（`offlineGold` 计算 `adEligibleGold/adRewardGold`，锁定 claim 窗口）→ 清除 `offline` → `RUNNING`，并把 `reportIds` 作为 `initialize/onShow` 结果返回。
- 广告接入点：`AdCoordinator.beginAd(target)` 由 IF-010 实现为“真实请求创建 + 奖励锁定 + 有效期 + SDK 播放”，并在应用队列中以内部任务处理回调。
  - `AdCoordinator.isAvailable(target)` 必须是同步只读能力投影（无 SDK/时钟/网络/RNG/存档/配额副作用）；缺失、抛错或返回 false 时预览与命令一致 `AD_UNAVAILABLE`，`beginAd` 不会被调用。
  - IF-008 的 `BEGIN_AD` 只做运行态/平台能力/已有活动请求/目标业务资格（GOLD 报告状态、BAIT 解锁与正常取得、库存空间）校验并把目标交给协调器；核心 `EngineApi.applyCommand` 对 `BEGIN_AD` 恒返回 `AD_UNAVAILABLE`，绝不伪造 `adRequestId`。
  - H04（IF-010）：必须重构为“候选 AdRequest 创建并确认提交 → 队列外启动 SDK”，不得先调用可能产生外部播放副作用的协调器再补写命令回执。
  - 真实请求的 `CREATED/SHOWING` 持久化、配额、预留、发奖与去重全部留在 IF-010/19 §8。
- 报告查询（`read.reports`）已按正式 `OfflineReport` 投影，不重算、不发奖；真实报告产生/过期/裁剪属 IF-009。

## 8. SaveRepository 对接注意

- `commit` 必须在锁内复核 epoch 与 expectedRevision；同一 expected 不重放；旧世代写入拒绝。
- `recover` 必须区分 `RECOVERED_VALID / FAILED / CANCELLED_DESTROYED / COMPLETED_AFTER_DESTROY`；应用按原样传递。
- 应用会向 `commit` 传入完整候选 JSON 深拷贝；仓库必须自行完成 Schema 与 I01—12 校验、回读与历史确认。
- 首提交：`beginEpoch` 成功后用 `expectedRevision=null` 调用一次 `commit`；若该提交结果不确定，应用保留 `pendingInitial` 供同页 `recoverSave(STANDARD)` 使用，跨刷新应为 `INITIAL_COMMIT_STATE_UNAVAILABLE`（由仓库实现并验证）。重复 `initialize()` 不会清除 `pendingInitial`、不会重新读取、不会授权第二世代（R1-01）。
- 重复 `initialize()` 是幂等状态读取：健康实例直接返回实时 `state/revision`，不 `load/adopt`、不重置单调锚点、不重复通知；`DELETED` 实例只报告 `DELETED`，绝不复活旧槽（R1-01）。
- 无活动存档的冻结态（`state=null`、`pendingInitial=null`、`persistence=FROZEN`、`runState=ERROR`，来自首次 load 的 FROZEN/CORRUPT/UNSUPPORTED 或 IO 失败）在重复 `initialize()` 时保持冻结（R2-02）：不重新 `load`、不采纳旧 `VALID`、不因 `EMPTY` 新建世代、不清除 `reason/confirmedFloor/backupRevision/corruptMarkerPreview/pendingInitial`、不虚增 revision、不重复通知；恢复只经 `recoverSave`。
- 删除：`clear(binding)` 的锁内证据比对与标记写入由仓库实现；应用只保证挑战的单调性与过期规则。

## 9. 遗留门禁清单（IF-008 如实保留）

- 真实三槽与回读、跨实例独占锁、可信历史、版本迁移：IF-009。
- 离线补算完成、报告生成/关闭/广告领取：IF-009 + IF-010。
- 广告资格、请求、播放、回调与发奖：IF-010。
- 微信真机文件系统、BigInt/SHA 真机一致性：后续工作包。
- `ISS-006/007/008/009` 等设计技术债状态不变；SAVE-T06、CLOCK/VER/AD 门禁未关闭。

## 10. 接管补充

- SaveRepository.commit 未返回 COMMITTED 前，候选仅在当前队列任务内。成功检查点立即采纳并发布，各分片须从确认边界向前。UNCERTAIN/CONFLICT/FAILED/FROZEN 恢复最近确认可读快照，禁止从旧序号重放资产。
- requestDelete 仅使用与应用活动 epoch、generation、物理 revision 完整一致的观察签发挑战。IF-009 仍需在锁内权威重扫并负责真实代际标记和持久化身份。clear 抛出或返回 SAVE_UNCERTAIN 后，冻结后续写入。
- onShow 在会话开始或已接受高水位之前拒绝墙钟，保留原会话和 BACKGROUND。合法 target 仍须提交确认。
- 广告协调端口只交接已接受的请求身份。IF-010 接线时须把 SDK 播放与回调留给队列外协调，并将完成结果作为以后独立排队的事件。

## 11. R1 后续门禁登记（2026-12-04，仅登记不实现）

| 编号 | 承接 | 要求 |
|---|---|---|
| H01 | IF-009 | `SaveIdentity.generation` 必须由持久化世代标记提供权威身份；不得以应用实例内 `generationBig` 作为跨实例真实世代依据 |
| H02 | IF-009 | 支持 `FROZEN/CORRUPT/UNSUPPORTED` 场景下的合法受控删除；观察不完整不得签发挑战；null 身份或 revision 不作为通配符；真实删除标记、锁内重扫、代际验证及清理交由正式仓库 |
| H03 | IF-009 | 启动及恢复时严格检查 `wall/highWater`，不得以前台回拨容差替代；完整 CLOCK/LIFE/SAVE 门禁留后续工作包 |
| H04 | IF-010 | `BEGIN_AD` 必须重构为“候选 AdRequest 创建 + 确认提交 → 队列外启动 SDK”；不得先调用可能产生外部播放副作用的协调器再补写命令回执 |
| H05 | IF-010 | 活动广告期间普通资产命令阻断；`COMPLETED` 持久化及恢复发奖；超时、库存预留释放及配额幂等 |
| H06 | 后续 | BE8-ISS-02 的 TS2742 类型检查工程范围保持现状；不修改历史 BE-002 源码 |

R1-01 语义补充：只有“未确认私有候选”（`commitCandidate` 内部候选 / `pendingInitial`）允许丢弃；任何已经 `publish` 的普通内存进度不得因重复 `initialize()`/误调 `recoverSave()` 回退。

## 12. R2 补充（2026-12-04）

- 广告业务资格已统一为 `adBusinessQualification(state, config, target)`：`ReadApi.adOptions` 与 `BEGIN_AD` 共用同一同步纯读取计算（SPEED/EXTENSION/RESET/GOLD/BAIT）。
- 应用门禁顺序保持 R1 裁决：运行态 → 平台能力（`AdCoordinator.isAvailable`）→ 活动请求 → 业务资格；任何一项不满足都不会调用 `beginAd`，业务拒绝按现有协议保存回执并消费 seq。
- IF-010 接入时：`isAvailable` 必须是同步只读平台能力；真实 `BEGIN_AD` 仍需重构为“候选 AdRequest 创建并确认提交 → 队列外启动 SDK”（H04），并把 `quotaDay/usedByDay` 的真实更新、活动期间资产命令阻断、COMPLETED 持久化与恢复发奖放在统一事务中（H05）。本轮不写配额/预留、不建请求、不发奖。
- 无状态 FROZEN 的重复 `initialize()` 门禁见 §9 与 R2-02；`recoverSave` 仍是唯一恢复入口。
