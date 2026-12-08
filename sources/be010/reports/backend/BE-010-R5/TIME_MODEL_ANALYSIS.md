# BE-010-R5-A2 · 完整时间模型梳理与全量锚点重建审查（设计收口）

- **阶段状态**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`（设计收口完成，**非 FROZEN / 非 FINAL**）
- **整体 R5-A 门禁**：原 `BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE` 已关闭
- **固定 R4 基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **A2 增量**：见文末 §4，修正 `target` 与广告映射的关系，并补充原始探针/审计红测对 20 项时间量的结论

---

## 1. 核心原则（§5 必答区分）

1. **业务游标滞后，不等于业务逻辑时间停止**：
   - `state.cursorMs` 是**已推进并落盘（或正在提交候选）的领域模拟游标**，只能由受控推进函数（`runAdvance`、`advanceOffline`、`initializeState`）推进。
   - 在持久化 IO 阻塞、自动保存节流（`autoSaveIntervalMs`）、或 `HIDE` 失败待恢复期间，`cursorMs` 可以暂时落后于真实逻辑时钟；此时真实逻辑时钟仍随可信单调增量持续前进。只要重新建立同步，下一次 `sampleClock()` 与 `runAdvance()` 会把 `cursorMs` 追平到当前逻辑时间。
   - **错误做法**：在异步 IO 结束后调用 `resetWorldAnchor()`，把滞后的 `state.cursorMs` 重新绑定到当前新的 `monotonicNowMs`——这相当于把 IO 耗时从逻辑时间轴中“静默抹除”。

2. **业务推进与广告证据职责独立，不等于可以拥有相互不一致的逻辑时间坐标**：
   - **业务推进的职责**：决定下一次 `advanceUntil` 目标时刻、`cursorMs` 前进与离线/世界结算窗口。在冷启动或无真实时间基座时，允许仅以“历史 `cursorMs` + 自加载起的单调增量”（未证明对应当前真实 UTC 时刻的相对坐标）安全推进世界，而不阻断玩家游戏。
   - **广告时间证据的职责**：判定 `AdPlaybackResult` 接收时刻在逻辑时间轴上是否可被唯一证明、与 `createdAt` / `expiresAt` 是否处于同一可信逻辑坐标系中；不可证明时必须诚实返回 `AD_TIME_UNVERIFIED`。
   - **一致性约束**：一旦系统处于同一有效可信前台会话中，业务推进所使用的 `(logical, mono)` 原点与广告接收所使用的 `(logical, mono)` 原点**必须完全一致**。如果存在偏差，业务游标滞后可以被追平，但**绝不允许业务锚点与广告锚点绑定到同一 `mono` 上却指向不同的 `logical`**。

---

## 2. 全部 20 项时间来源及使用方清单（R4 现行源码逐项剖析）

下表完整覆盖原任务书 §5 列明的全部 20 个时间量/函数（源码行号均取自固定 R4 基线）：

| # | 时间量 / 函数 | 语义 | 所属逻辑坐标 | 创建时机 | 更新时机 | 数据来源 | 有效区间 | 是否跨 `await` | 是否允许落后 | 是否允许重建 | 失效条件 | 恢复条件 | 身份及世代归属 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `ClockProvider.monotonicNowMs()` | 同进程单调毫秒计数 | 物理单调域（非逻辑时间） | 宿主运行时启动 | 每次采样即时递增（可发生系统休眠停滞或同进程/测试重置） | 平台单调时钟端口 | 当前进程生命周期（仅同进程连续段内可比） | 调用本身同步；相邻两次采样可跨 `await` | 硬件休眠时增长可能慢于墙钟 | 仅进程重启或平台重置 | 返回非安全整数/`< 0` 或相对前值回退（`mono < prevMono`） | 重启进程或重置前态锚点 | 进程级端口，无存档世代概念 |
| 2 | `ClockProvider.wallNowMs()` | 设备 UTC 毫秒采样 | 物理墙钟域（不可直接充当可信业务时间） | 宿主系统时钟 | 每次采样即时读取 | 平台墙钟端口 | 当前时刻瞬时采样 | 同上 | 允许落后 `highWaterMs` 不超过 `clockToleranceMs`（运行期） | 不重建（只读取） | 非安全整数/`< 0`、回拨超容差（运行期）或 `< highWaterMs`（启动/恢复期） | 设备时钟恢复 `>= highWaterMs`（或容差内） | 设备级端口，无存档世代概念 |
| 3 | `GameState.cursorMs` | 领域模型当前已模拟到的业务逻辑时刻 | 业务逻辑坐标（已模拟进度游标） | `initializeState`（取初始 `at`） | `advanceUntil` 每步推进；`commitCandidate` 持久化确认 | 核心引擎 `advanceUntil`（受 `sampleClock` / `restoreForeground` 驱动） | `[0, clock.highWaterMs]`；严格单调不减 | **允许落后真实逻辑时间**（在未提交 IO、节流或失败窗口内） | 允许暂时落后，不可超前于 `highWaterMs` | 仅在恢复/推进中追平，绝不回拨 | 存档损坏或跨世代删除 | 正常推进或恢复补算追平 | 绑定 `saveEpoch` + `physicalRevision` |
| 4 | `clock.highWaterMs` | 已接受并持久化的最高有效逻辑/现实水位 | 业务逻辑防回拨水位 | `initializeState`（=`at`） | `runAdvance` (`max(prior, cursorMs)`)；`restoreForeground` 锁 target (`max(..., wall)`)；`advanceOffline` (`max(cursorMs, prior)`) | 业务已确认推进或经严格恢复确认的墙钟 | 全局单调不减，`cursorMs <= highWaterMs` | 跨越所有 `await`（持久化字段） | 允许在节流未提交时暂落后内存值，落盘后不得倒退 | 不可回退重建 | `wall` 在恢复期 `< highWaterMs` 或运行期 `highWaterMs - wall > tolerance` | 外部墙钟重回 `>= highWaterMs` | 绑定 `saveEpoch` |
| 5 | `clock.lastWallMs` | 最近一次被接受的有效设备墙钟采样 | 已确认设备墙钟审计坐标 | `initializeState`（=`at`） | `runAdvance`（满足 `wall >= prior && (!formalSave \|\| wall <= highWaterMs)`）；`restoreForeground`（L1462, L1507） | `ClockProvider.wallNowMs()` 经防回拨校验后写入 | 单调不减，`lastWallMs <= highWaterMs` | 跨越所有 `await`（持久化字段） | 容差内轻微回拨时不更新（落后于真实墙钟正常） | 不可回退 | `wall < lastWallMs` 时跳过更新 | 新合法墙钟大于原 `lastWallMs` 且 `<= highWaterMs` | 绑定 `saveEpoch` |
| 6 | `anchorLogicalMs`（`application.ts:107`） | 现行 R4 业务推进锚点的逻辑时间基准 | 业务逻辑坐标（**R4 中与广告证据分裂**） | 首次 `sampleClock`、`adoptLoaded`、`createGameRecord`、`showTask`、`restoreForeground` | 每次调用 `resetWorldAnchor()` | `this.state?.cursorMs ?? 0`（**R4 缺陷源头**） | `[0, +∞)`（无显式上界或世代闭区间） | **在 R4 中跨越 `await` 后被旧 `cursorMs` 覆盖** | 不应落后于真实逻辑时间（R4 违例） | 单调回退/冷加载/恢复时允许重建 | `null` 或 `mono < anchorMonoMs` | 调用 `resetWorldAnchor` | 仅绑定内存实例，未显式携带 `epoch/generation`（依赖清理） |
| 7 | `anchorMonoMs`（`application.ts:108`） | 与 `anchorLogicalMs` 配对的单调基准 | 物理单调域（业务推进端） | 同 `anchorLogicalMs` | 同 `anchorLogicalMs` | `ClockProvider.monotonicNowMs()` | `[0, +∞)`；单调不减 | 与 `anchorLogicalMs` 在 R4 中不同步跨越 `await`（常为先采样逻辑、后采样 mono） | 无 | 单调回退或恢复重建 | `null` 或 `mono < anchorMonoMs` | `resetWorldAnchor(mono)` | 内存实例态 |
| 8 | `resetWorldAnchor(mono)`（`application.ts:237-240`） | 无条件将 `this.state.cursorMs` 绑定到传入或即时采样的 `mono` | 业务逻辑坐标构建器 | — | 调用点：`sampleClock:267`、`adoptLoaded:557`、`createGameRecord:630`、`showTask:1374,1392`、`restoreForeground:1451,1515` | `this.state.cursorMs` + `mono` | — | **是 QA-01 主谋**：在 L630/1374/1392/1515 将滞后 `cursorMs` 绑到新 `mono`，或在 L1451 将新 `cursorMs` 绑到旧 `mono` | — | — | 无 `state` 时退化为 `0` | — | 内存协调器方法，**未校验 `AdTimeEvidence` 同步性** |
| 9 | `sampleClock()`（`application.ts:250-272`） | 为 `dispatch`/`tick`/`hideTask` 采样当前逻辑推进目标与墙钟 | 业务逻辑推进目标采样器 | — | 每次业务推进前同步调用 | `clock.mono`、`clock.wall`、`anchorLogicalMs`、`anchorMonoMs`、`highWaterMs` | 单次同步调用有效 | **不应跨 `await` 使用其 `target` 作为后置物理基准**（但在 L787/1306 跨越 `runAdvance` `await`） | 计算 `max(target, state.cursorMs)` | 若缺锚点或 `mono < anchorMonoMs` 触发重建 | `CLOCK_ERROR` / `NOT_RUNNING` / `VERSION_UNSUPPORTED` / `NUMERIC_LIMIT` | 墙钟恢复或锚点重建后 | 校验当前 `this.state` |
| 10 | `AdTimeEvidence.active`（`ad-time.ts:105`） | 当前活动前台广告可信时间基准 `{logical, mono, wall}` | 广告可信逻辑时间坐标（**R4 中与业务坐标分裂**） | `resumeAdTime` 成功投影或确立初始基准时 | 仅在 `resume()`、`hide()`（清空）、`invalidateForeground()`（清空）、`clear()` 时变更 | 初始来自 `createGameRecord` (`at, initialMono, at`) / 自定义首广告 / 离线恢复 `adBasis` / `suspended` 投影 | 前台可见区间内（对应 `anchors` 最后一个开区间） | 在 `visible === true` 期间跨 `await` 有效 | 必须严格对应真实采样，不允许滞后 | **仅**在可证明时间关系的路径重建；冷加载不可凭空生成 | `hide()`、`invalidateForeground()`（`mono` 回退）、`clear()`、旧 `version` 过期 | 下次有效 `SHOW` 匹配 `version` 经 `project` 重建，或正式恢复提供可信 `adBasis` | 内存实例（由 `Application` 在新世代/删除/`adoptLoaded` 换代时 `clear()`） |
| 11 | `AdTimeEvidence.suspended`（`ad-time.ts:106`） | 进入后台或 `HIDE` 失败前最后一个可信前台 `active` 快照 | 广告可信逻辑时间挂起基座 | `adTime.hide()` 在 `active !== undefined` 时保存（L122） | `resume()` 失败保留或成功后清空；`invalidateForeground` / `clear` 清空 | 上一个可信 `AdTimeEvidence.active` | 仅当同进程从该 `active` 到后续 `SHOW` 期间单调与墙钟均连续一致时可投影 | 跨越 `HIDE -> SHOW` 及失败 `HIDE` 期间的 `await` | 不滞后（保持原始 `(logical, mono, wall)` 三元组） | 不可由历史 `cursorMs` 重建；`restoreForeground` 若提供新 `adBasis` 则直接切换 | 单调回退（`mono < suspended.mono`）、墙钟漂移超容差、`invalidateForeground`、`clear()` | 重新建立可信 `active` | 同上（内存归属当前身份） |
| 12 | `AdTimeEvidence.away`（`ad-time.ts:107`） | 一次真实 `HIDE` 建立的后台区间证据 `{sessionId, startedAt, allowanceMs, startWall, startMono}` | 广告可信逻辑时间（后台坐标） | `adTime.hide()` 同步映射 `HIDE` 时刻逻辑时间成功时建立（L127–129） | 仅在 `resume()`（Matching `SHOW` 完成，L146）或 `clear()`（L181）清空 | `mapAdReceipt` 对 `HIDE` 瞬间 `(mono, wall)` 在旧 `anchors` 上的精确映射 + `wall` / `mono` | `[hide通知时刻, 匹配SHOW恢复完成时刻)`；`allowanceMs` **不是**广告有效期上界（D-03/D-19） | 跨越整个后台驻留与 `SHOW` 恢复期间的 `await` | 不允许滞后（基于 `HIDE` 瞬间采样） | 进程退出丢失，不可在冷启动重建 | 匹配 `SHOW` 执行 `resume()`、重复换代 `clear()`、或 `HIDE` 时无法映射 | 下一次真实 `HIDE` 从有效 `active` 重建 | 内存归属当前身份，`sessionId = hide:${versionValue}` |
| 13 | `AdTimeEvidence.anchors`（`ad-time.ts:104`） | 不可变前台锚点世代列表 `AdAnchorSample[]`（最多 64 代） | 广告可信逻辑时间历史分段 | 每次 `resume()` 建立新 `active` 时追加（L158） | `close(mono)` 封口前一代 `endMono`（L185–194）；超 64 条弹出最旧 | 已确立的 `active` 及其封口时刻 `mono` | 精确半开区间 `[anchorMono, endMono)`（最后一条 `endMono === undefined`） | 跨越进程内异步队列（记录历史世代以支持延迟到达但采样更早的前台回调） | 不可变历史，不滞后 | 不可逆向修改，仅追加新世代；单调回退导致 `mono < anchorMono` 时弹出无效世代（L190） | `clear()` 清空全部世代 | 新的合法 `active` 重新开始计数 | 绑定当前存档身份，跨世代必须 `clear()` |
| 14 | `resumeAdTime(version, basis?)`（`application.ts:242-248`） | 应用层桥接 `ClockProvider` 与 `AdTimeEvidence.resume()` | 广告可信逻辑时间重建入口 | — | `createGameRecord:631`、`dispatch:832`、`showTask:1375,1393`、`restoreForeground:1423,1453,1516` | `clock.monotonicNowMs()`、`clock.wallNowMs()`、`state.clock.highWaterMs`、可选 `basis` | — | **R4 中本身不跨 `await`，但常在 `await` 后调用并使用了不匹配的 `basis` 或未同步的业务锚点** | — | — | `version !== adTime.versionValue` 或 `!visible` 时静默忽略（L143） | — | 内存协调器方法 |
| 15 | `createAdRequest`（`application.ts:849-925`） | 创建广告请求快照，锁定 `createdAt` 与 `expiresAt` | 业务逻辑时间坐标（取 `state.cursorMs`） | `BEGIN_AD` 命令执行期（L795） | 创建后请求结构锁字段不可变 | `state.cursorMs`（经 `runAdvance` 推进后）与 `config.ads.requestTimeoutMs` | 事务提交前锁定；请求生命周期内不可修改 | **在 R4 中 `createdAt` 取滞后的 `cursorMs` 而非统一逻辑坐标** | **INV-T01 禁止 `createdAt` 落后于统一逻辑坐标** | 禁止重建或修改 `createdAt` | 终态（`REWARDED`/`FAILED`/`CANCELLED`）结束 | 只能发起下一条新请求 | `id = ${saveEpoch}:ad:${seq}` |
| 16 | `registerAdResult`（`application.ts:975-993`） | 平台 `onResult` 同步回调登记与接收瞬间证据锁定 | 广告接收时间证据固定点 | 平台调用 `AdProvider.show` 的 `onResult` 时同步执行 | 同一 `requestId` 仅首次生效（`session.settled = true`），不可覆写 | `result`（`receivedAtMonotonicMs`/`receivedAtWallMs`）+ 当刻 `state.clock.highWaterMs` + `adTime.map()` | 直到 `adResultTask` 完成或跨代清理 | **证据已不可变固定，跨 `await`/故障恢复/锚点重建保持原判定（INV-T08）** | 不滞后（在交付瞬间采样并映射） | **禁止**在恢复或队列处理时重新映射已固定判定 | 新请求创建/跨代清理/匹配终止后释放 | 不可重算 | 绑定 `requestId`（含 `saveEpoch`） |
| 17 | `completedAt`（`application.ts:1135`） | 广告有效完成时刻（写入物理持久化） | 广告可信逻辑坐标（要求与 `createdAt`/`expiresAt` 同源，INV-T01） | `adResultTask` 写 `COMPLETED` 候选时写入 | 一旦写入 `COMPLETED` 不可修改（`save-validation.ts:693`） | `receipt.mapping.logical`（精确映射值，禁止夹取与处理时刻替代） | `[request.createdAt, request.expiresAt]`（闭区间） | 跨越 `COMPLETED -> REWARDED` 提交及故障恢复 | 禁止替代 | 禁止修改 | 若 `mapping` 失败 → `AD_TIME_UNVERIFIED`；若超窗 → `AD_EXPIRED` | 无 | 绑定 `AdRequest` |
| 18 | `rewardAt`（`ad-reward.ts:45`） | 广告权益实际兑现生效时刻（`SPEED` 计算起点） | 业务逻辑时间坐标（`candidate.cursorMs`） | `applyAdReward` 纯函数内部（`const rewardAt = candidate.cursorMs`） | 每次基于已确认 `COMPLETED` 前态重算保持确定性 | 已确认 `COMPLETED` 状态的 `before.cursorMs` | `[completedAt, +∞)`（发奖前先 `advanceConfirmedTo(mapping.logical)`，故 `cursorMs >= completedAt`） | 纯函数同步；普通提交与仓库校验重算一致 | 不得早于 `completedAt`（D-03：不追溯加速已结算区间） | — | 若缺失对应旧 `configVersion` 则冻结 `VERSION_UNSUPPORTED` | 补充配置包后恢复 | 绑定 `T_ad` 确定性变换（`save-repository.ts` 复核） |
| 19 | `expiresAt`（`application.ts:872`） | 广告请求合法完成截止逻辑时刻（含边界） | 业务逻辑时间坐标（必须与 `createdAt`/`completedAt` 一致） | `createAdRequest`（`createdAt + config.ads.requestTimeoutMs`） | 创建后永久锁死 | `createdAt` + `config.ads.requestTimeoutMs` | `[createdAt, expiresAt]` 含边界有效；`expiresAt + 1` 起过期 | 跨越整个请求寿命 | — | 禁止重开或延长有效期 | 超时由 `AdArbiter` 终止为 `AD_EXPIRED` | 无 | 绑定 `AdRequest` |
| 20 | 看门狗及超时仲裁（`armAdWatchdog:960`, `adTimeoutAfterAdvance:1163`, `adWatchdogTask:1069`） | 正常推进超时判定（`AdArbiter`：`cursorMs > expiresAt`）与平台未决兜底（`AD_WATCHDOG_GRACE_MS = 5000ms`） | 逻辑推进坐标（`AdArbiter`）+ 物理单调延迟（Watchdog） | `launchAdPlayback` 挂载看门狗（`adCreatedMono`）；`runAdvance` / `dispatch` / `tick` 后执行 `adTimeoutAfterAdvance` | 触发或清除时更新 | `adCreatedMono`（`createdAt` 处的 `mono`）、`request.expiresAt - request.createdAt`、`state.cursorMs` | 仅在 `requestId === adWatchdogRequestId` 且 `!settled` 且 `!clockFrozen` 且 `persistence === 'READY'` 时生效 | 异步定时器跨队列等待，执行时重查 `adWatchdogRequestId` | 看门狗仅作为平台不回调的兜底（`+5000ms`），不延长领奖窗口 | 仅在当前活动请求下清理/重设 | 收到有效 `registerAdResult` 时立即 `clearAdWatchdog`；`clockFrozen` 或 `persistence !== 'READY'` 时不写失败 | 恢复后正常推进由 `AdArbiter` 仲裁 | 严格绑定 `requestId`（防旧定时器误杀新请求） |

---

## 3. 全部 18 条锚点重建与时间路径逐一审查（§6）

审查目标：逐条确认各路径（a）能否建立可信时间基座、（b）逻辑时间对应的原始采样时刻、（c）中途 IO 耗时归属、（d）世界推进如何处理该时间差、（e）新广告如何同坐标、（f）已登记回调如何保不可变、（g）无可信证据时如何合法处理，以及 **BE-009 冻结语义 vs BE-010 新增机制** 的边界。

### P01. 新建存档（`createGameRecord` 空域首次）
- **现行 R4 行为（`application.ts:561-634`）**：L576–577 在 `beginEpoch` 前采样 `(initialMono, at)` 并写入 `initial`；L630 在提交后调用 `resetWorldAnchor()`（以新 `mono` 绑旧 `at`）；L631 调用 `resumeAdTime(notification, { logical: at, mono: initialMono, wall: at })`。**Bug (`IND-A4`/`DP-A4`)**：两者失步达 `commit` 耗时（65s）。
- **目标/正确语义**：
  - 可建立可信时间基座：是（全新世代，无历史游标冲突）。
  - 逻辑时间对应原始采样时刻：`logical = at` 对应 `mono = initialMono`、`wall = at`。
  - 中途 IO 耗时归属：`commit` 耗时 $\Delta t = mono_{\text{post}} - initialMono$ 属于真实物理流逝，**不得丢弃**；下一次 `dispatch`/`tick`/`hide` 应从 `initialMono` 算起追平 $\Delta t$。
  - 世界推进与新广告：`anchorLogicalMs` 与 `AdTimeEvidence.active` 共享同一基座 `{ logical: at, mono: initialMono, wall: at }`。新开局后立即 `BEGIN_AD`，`dispatch` 先 `runAdvance` 将 `cursorMs` 推进到 `at + (mono_{\text{now}} - initialMono)`，使 `createdAt` 精确等于当前真实逻辑时刻。
  - 已登记回调：新开局前已 `clearAdState()`，无历史回调。
  - 边界划分：首提交流程、原子清标与 `cursorMs = at` 为 **BE-009 冻结语义**；将 `anchor` 保持在 `initialMono` 而不是 L630 覆盖为 post-commit `mono` 属于 **BE-010 内部修复**。

### P02. 首次物理提交（含 `pendingInitial` 失败恢复）
- **现行 R4 行为**：`createGameRecord` 在 `commit` 前保存 `this.pendingInitial = { epoch, state }`（L598）。若 `commit` 返回 `FAILED`/`UNCERTAIN`，`persistenceValue` 冻结；之后 `recoverSave({ mode: 'STANDARD' })` 传入 `initialCommitState` 恢复提交并进入 `adoptLoaded` → `restoreForeground(true)`。
- **目标/正确语义**：
  - 同进程 `pendingInitial` 恢复时，`restoreForeground(true)` 会将 `state` 推进到恢复时刻墙钟，之后按恢复终点建立可信时间基座；未完成前（`FROZEN`）无任何新广告/业务写入权。
  - 若 `pendingInitial` 恢复成功，从首次确认时的 `(initialMono, at)` 到恢复完成时刻的真实间隔经过 `OFFLINE`/`WORLD_ONLY`（或冷恢复无会话走 `restoreForeground(true)` 合成/世界推进），最终基座与 `cursorMs` 对齐。
  - 边界划分：`pendingInitial` 与 D03 首提交恢复协议属于 **BE-009 冻结语义**；恢复后统一时间基座同步属于 **BE-010 内部机制**。

### P03. 删除后新建存档（`requestDelete` → `confirmDelete` → `startNewGame`）
- **现行 R4 行为**：`confirmDeleteTask`（L1812–1821）清状态、`clearAdState()`；`startNewGameTask`（L652）调用 `createGameRecord('DELETED')`（同样触发 L630/L631 缺陷）。
- **目标/正确语义**：
  - 新建新世代前彻底销毁旧世代所有内存证据与锚点世代历史（`anchors = []`, `generation = 0`）。
  - 可建立全新独立可信时间基座 `{ logical: at, mono: initialMono, wall: at }`（无 `resetWorldAnchor()` 覆盖），使删档重建后的首条广告与普通推进坐标完全一致。
  - 边界划分：挑战签名、单调删除标记、`DELETED` 门禁为 **BE-009 冻结语义**；跨代隔离 `AdTimeEvidence` 及统一初始基座为 **BE-010 内部机制**。

### P04. `adoptLoaded`（冷加载或同进程恢复采纳已加载存档）
- **现行 R4 行为（`application.ts:496-559`）**：L542–547 判断新旧 `{epoch, generation}`，跨代/跨请求清理广告状态，**同代保留 `adTime` 内存证据**；但 L557 无条件调用 `this.resetWorldAnchor()`（把 `loaded.cursorMs` 绑到当前 `mono`）。
- **目标/正确语义**：
  - `adoptLoaded` 本身**绝不**建立可信广告时间基座（冷加载的历史 `cursorMs` 与当前 `mono/wall` 无因果联系，遵循 BE10-FINAL-QA-01 整改要求）。
  - 若为**冷启动/换代**收养：内存旧锚点清空，只能进入**未证明游标状态（`UNPROVEN_CURSOR_ONLY`）**，业务世界仅可按相对单调推进（直至正式 `restoreForeground` 完成或自定义端口满足显式可信条件），广告 `active = undefined`。
  - 若为**同进程同世代**恢复收养（如 `recoverSave` 重读刚写完的存档）：应保留原可信内存基座（`active` / `suspended` / `away`）与有效 `anchors[]`，**不得在 `adoptLoaded` 中用 `resetWorldAnchor()` 抹除已有的 `PROVEN_FOREGROUND` 基座**。
  - 边界划分：`validateSaveStateWithIdentity` 二次校验属于 **BE-009 冻结语义**（OBS-05）；区分冷加载 vs 同进程保留证据属于 **BE-010 内部机制**。

### P05. `initialize()`
- **现行 R4 行为（`application.ts:382-494`）**：`EMPTY` → `createGameRecord`；`DELETED` → 清理并返回 `DELETED`；`VALID` → `adoptLoaded` +（当 `formalSave` 存在时）`restoreForeground(true)`；重复 `initialize()` 幂等返回状态。
- **目标/正确语义**：
  - 若 `VALID` + `formalSave`：冷启动经 `restoreForeground(true)` 推进至恢复完成时刻并确立新基准。
  - 若 `VALID` + 自定义 `SaveRepository`（无 `formalSave`）：`initialize()` 后处于 `UNPROVEN_CURSOR_ONLY`（不能凭历史 `cursorMs` 伪造广告可信基座），直到满足明确可信启动条件或后续显式推进对齐。
  - 边界划分：单并发 Promise、`EMPTY/DELETED/FROZEN` 行为为 **BE-009 冻结语义**；基座建立原则为 **BE-010 内部机制**。

### P06. `recoverSave()`（`STANDARD` / `CONFIRM_CORRUPT_MARKER`）
- **现行 R4 行为（`application.ts:1563-1671`）**：仅 `persistence === 'FROZEN'` 时进入仓库恢复；`RECOVERED_VALID` → `adoptLoaded` → 若 `formalSave` 则 `restoreForeground(true)`。**Bug (`IND-A1`/`DP-A1`)**：`restoreForeground` 尾部 L1515/L1516 失步；此外在自定义 `SaveRepository` 下 `adoptLoaded` L557 盲目重置业务锚点。
- **目标/正确语义**：
  - 恢复过程中，若在恢复前或恢复期收到广告回调，其接收时刻按收到瞬间的真实 `adTime` 证据映射并在 `registerAdResult` 不可变固定。
  - 恢复完成时（`formalSave`）：`restoreForeground` 完成 `OFFLINE` + `WORLD_ONLY` + `final` 提交 + `concludeAdsOnRecovery` + `upgradeSaveConfiguration` 后，统一基座**必须以真实后置采样与 `state.cursorMs` 对齐（或诚实处于 `UNPROVEN_CURSOR_ONLY`）**，不得让报告提交及后续步骤的 IO 耗时造成基座撕裂。
  - 边界划分：三槽零收益检查点、`CONFIRM_CORRUPT_MARKER` 绑定及 `CLOCK_ERROR` 诊断保留属于 **BE-009 冻结语义**；统一基座重建与 `DP-A1` 修复属于 **BE-010 内部机制**。

### P07. 同进程存档恢复（故障冻结后同一 `GameApplication` 实例恢复）
- **现行 R4 行为**：内存 `adTime`（`anchors`、`suspended`、`away`、`pendingAdReceipt`）保留。但 `adoptLoaded` L557 会重置业务锚点，且 `restoreForeground` L1515/L1516 在最终报告提交后产生偏差。
- **目标/正确语义**：
  - 保留同进程且同身份的 `anchors[]`、`away`、`suspended` 与 `pendingAdReceipt`（包括已登记的可信或 `AD_TIME_UNVERIFIED` 判定）。
  - 中途 IO 耗时全部在最终基座同步时归属为合法前景时间流逝；已登记回调绝不重算。
  - 边界划分：同进程冻结与恢复状态机属于 **BE-009**；内存证据连续性与坐标对齐属于 **BE-010**。

### P08. 冷启动恢复（新建 `GameApplication` 实例打开已有磁盘存档）
- **现行 R4 行为（`r4-time-evidence.test.ts:262-268`）**：新实例 `adTime` 为空，`anchors = []`。若存在活跃 `CREATED/SHOWING` 广告，在 `restoreForeground(true)` 期间 `concludeAdsOnRecovery()`（L1210）因无 `adSession` 终止为 `AD_ABANDONED`；若为 `COMPLETED` 则直接发奖。随后在 L1515/L1516 建立新前台基座。
- **目标/正确语义**：
  - 冷启动绝不读取“进程重启前”不存在的 `away` 内存证据；遗留 `CREATED/SHOWING` 依冻结规则终止为 `AD_ABANDONED`，遗留 `COMPLETED` 依 `applyAdReward` 发奖。
  - 合成离线会话或既有离线会话补算完成后，世界推进至恢复终点 `worldTarget`，并以最新同步采样建立新的 `PROVEN_FOREGROUND` 基座（保证之后新开广告 `createdAt` 与当前逻辑时间一致）。
  - 边界划分：冷启动 `AD_ABANDONED` / `COMPLETED` 补发、合成离线会话属于 **BE-009 / BE-010 D-09** 冻结规则；恢复收尾新基座的同步采样属于 **BE-010 R5** 修复。

### P09. 普通 `onHide` / `onShow`
- **现行 R4 行为**：`onHide` 同步调用 `adTime.hide()`，若 `formalSave` 且 `OFFLINE_SETTLING` 则入队空操作；正常 `RUNNING` 时 `hideTask` 推进至当前采样并 `openOffline` 提交；`onShow` 同步 `adTime.show()` 并入队 `showTask` → `restoreForeground`。**Bug (`IND-A2`/`DP-A2`, `IND-B1`/`DP-B1`)**：`restoreForeground` 最终报告提交后 L1515/L1516 失步；`OFFLINE_SETTLING` 期间 `onHide` 空操作导致下一次 `onShow` 跳过补算且坐标错位。
- **目标/正确语义**：
  - `onHide` 采样必须留存版本与时间样本，队列执行时重新核查状态（详见 [LIFECYCLE_TRANSITION_DESIGN.md](LIFECYCLE_TRANSITION_DESIGN.md)）。
  - `onShow` 结束恢复至 `RUNNING` 时，确保基座与物理已确认 `cursorMs`、后续推进完全同坐标；若在最终报告落盘后再次 `HIDE` 离场，由待执行的 `hideTask` 开启新 `offline` 会话并更新 `away`，不跳过结算。
  - 边界划分：`openOffline`、单会话唯一性、`target` 锁定、`report` 生成属于 **BE-009**；统一坐标及完整生命周期状态转换属于 **BE-010 R5**。

### P10. 自定义存档端口（`formalSave === null`，`createGameApplication`）
- **现行 R4 行为**：无正式 `restoreForeground` 流程；依赖 `createGameRecord`（L630–631）、`dispatch` 首广告补锚点（L830–833：`!this.formalSave && !this.adTime.hasEstablishedAnchor && next.offline === undefined && next.cursorMs === clock.wall && clock.target === clock.wall`）及 `showTask` 简易分支（L1372–1412）。**Bug (`IND-A3`/`DP-A3`)**：L1374–1375 及 L1392–1393 直接对旧 `cursorMs` 调 `resetWorldAnchor()` 而把 `adTime` 从 `suspended` 往前推 65s。
- **目标/正确语义**：
  - 保留 R4 对自定义端口的兼容性边界：冷加载历史游标落后于当前墙钟时，不能建立可信广告锚点（新广告返回 `AD_TIME_UNVERIFIED`，守住 `r4-time-evidence.test.ts:358-381`）。
  - 一旦在自定义端口上已建立可信基座（新开局、或首次对齐 `next.cursorMs === clock.wall`），随后哪怕 `HIDE` 失败再 `SHOW`、`BACKGROUND` 无 `offline` 返回 `RUNNING`，统一坐标仍应**通过 `suspended` 合法投影向前对齐**或保持不失步，而非调用 `resetWorldAnchor()` 回绑滞后 `cursorMs`。
  - 边界划分：自定义端口兼容结构属于 **BE-008/BE-009**；禁止其破坏统一逻辑坐标属于 **BE-010 R5**。

### P11. 重复 `HIDE` / 重复 `SHOW`
- **现行 R4 行为**：`adTime.hide()` 在 `!visibleValue` 时幂等返回（L117）；`adTime.show()` 在 `visibleValue === true` 时不递增 `versionValue`（L133）。`hideTask` 对重复 `HIDE` 返回 `NO_CHANGE`（因已 `BACKGROUND`）；`restoreForeground` 对 `RUNNING` 且 `!offline` 的重复 `SHOW` 在 L1422–1424 仅调 `resumeAdTime(notification)`（`basis === undefined && active !== undefined` 直接 return）。
- **目标/正确语义**：
  - 重复 `HIDE`（可见性已为不可见）：保持原 `away` 与 `suspended`，不覆盖首条 `HIDE` 证据，不重置/不延长离线额度。
  - 重复 `SHOW`（可见性已为可见且 `active` 已处于最新可信前台）：保留原 `active` 与业务坐标，**绝对不重开基座**，不重复创建离线结算或报告。
  - 若在前一次 `HIDE` 失败后紧跟重复 `SHOW`，仅当首次 `SHOW` 修复可信前台时重建；第二次 `SHOW` 见 `PROVEN_FOREGROUND` 已有效则直接幂等返回。
  - 边界划分：`NO_CHANGE` 及不重复结算属于 **BE-009**；可见性版本与幂等保护属于 **BE-010 R4/R5**。

### P12. `HIDE` 失败后的 `SHOW`
- **现行 R4 行为**：`onHide` 同步阶段已关闭 `adTime.active` 并存 `suspended`；随后 `hideTask` 因 `CLOCK_ERROR` 或存储写失败未建成 `offline`。之后时钟/存储恢复，调用 `onShow()`：
  - 若走 `formalSave` 且未被 `restoreForeground` 短路（`!synthesize` 时 L1422 会短路！注意：如果 `persistence === 'READY'` 且 `!state.offline` 且 `runStateValue === 'RUNNING'`，L1422 直接返回 `[]`，这在 `formalSave` 下调用 `resumeAdTime(notification)` 重建 `active` 且**不**调 `resetWorldAnchor()`，恰巧避免了自定义端口的 Bug；但若 `persistence === 'FROZEN'` 则经 `recoverSave` 走 `restoreForeground(true)`）。
  - 若走自定义端口（`formalSave === null`）：命中 L1372–1376，触发 L1374 `resetWorldAnchor()` 制造 65s 坐标撕裂（`DP-A3`）。
- **目标/正确语义**：
  - `HIDE` 失败期间，如果设备时钟仍连续有效，`suspended` 保存了失败前最后的真实 `(logical, mono, wall)`。
  - 下次 `SHOW` 时，无论 `formalSave` 还是自定义端口，统一基座**优先依据 `suspended` + 当前 `(mono, wall)` 通过 `project()` 计算真实逻辑时间**，使业务锚点与广告基座**同步前进到同一个 `projectedLogical`**；下一次业务推进/广告发起前会自动将滞后的 `cursorMs` 追平到该同一时间坐标。
  - 若 `suspended` 无法通过 `project()` 验证（如期间发生了墙钟跳变或单调重置），则不可建立可信广告基座，业务端仅以 `UNPROVEN_CURSOR_ONLY` 安全继续，广告回调诚实返回 `AD_TIME_UNVERIFIED`。
  - 边界划分：失败 `HIDE` 不生成虚假 `offline` 会话属于 **BE-009**；统一投影恢复与诚实降级属于 **BE-010 R5**。

### P13. 恢复中再次 `HIDE`（覆盖 `OFFLINE`/`WORLD_ONLY`/最终报告/收尾/迁移全窗口）
- **现行 R4 行为**：
  - `OFFLINE` / `WORLD_ONLY` 推进循环中检查 `!this.foreground` 后 `break`（L1471, L1487, L1556），保留原 `offline` 会话、设 `runStateValue = 'BACKGROUND'`；但 `onHide` 在 `OFFLINE_SETTLING` 期间却把入队任务变成空操作。
  - 最终报告提交（L1508）、广告收尾（L1510）、迁移提交（L1512）期间到达的 `HIDE` 无法触发 `break`，导致报告删除了 `offline` 后出现孤立 `BACKGROUND + offline===undefined`（`IND-B1`/`DP-B1`/`DP-B2`）。
- **目标/正确语义**：
  - **绝不在通知期将 `hideTask` 降级为空操作**。
  - 若 `HIDE` 到达并打断于 `commitCandidate(final)` **之前**：不生成报告，保留原 `offline` 会话；紧随其后的 `hideTask` 在 FIFO 出队时须经 `reuseOrClassify`（`offline.startedAt <= a` 或报告/`δ` 可解释）才复用，否则 `AHEAD_UNEXPLAINED`；复用不增加额度，仅维持 `BACKGROUND`（不破坏 BE-009 `LIFE-T01/T03`）。
  - 若 `HIDE` 到达于 `commitCandidate(final)` **瞬间或之后**（包括报告落盘、`concludeAdsOnRecovery`、`MIGRATING`）：`final.offline` 已物理删除、`reports[id]` 已物理确认；`restoreForeground` 必须暂停后续 `concludeAdsOnRecovery` / `upgradeSaveConfiguration` / 切 `RUNNING`，并将协调器保持在合法可交接状态；紧随其后的 `hideTask` 出队执行时看到 `state.offline === undefined`，**立即以当前已推进逻辑基座打开并提交新的 `offline` 会话**，同时将 `away` 证据绑定到最新时间基准，确保新后台区间拥有明确结算责任！
  - 边界划分：`LIFE-T01/T03` 原会话复用属于 **BE-009 冻结语义**；报告提交后由后续 `hideTask` 承接新会话属于 **BE-010 R5 状态机设计**。

### P14. 最终离线报告提交（`restoreForeground` L1476–1518）
- **现行 R4 行为**：L1476–1483 在 `WORLD_ONLY` **之前**采样 `finishedMono`/`finishedWall` 构造 `adBasis`，却把 `adBasis` 留到跨越 `WORLD_ONLY`、`commitCandidate(final)`、`concludeAdsOnRecovery()`、`upgradeSaveConfiguration()` 四个（或更多）`await` 之后的 L1516 才使用，与此同时 L1515 盲目调用 `resetWorldAnchor()` 把旧 `final.cursorMs` 绑到最新 `mono`！
- **目标/正确语义**：
  - 彻底取消在 `WORLD_ONLY` 前提前构造滞后 `adBasis` 跨多步 `await` 的做法。
  - 正确结构：在报告提交、广告收尾、配置迁移**全部完成**且确认 `this.platformVisible === true` 准备开放 `RUNNING` 的**最终边界**，先对当前 `(mono_end, wall_end)` 与 `anchor_before`（若从本轮恢复期间已采样基准推进）或当前物理推进终点做零异步差同步：
    - 此时 `state.cursorMs` 可能停留于 `final.cursorMs`（即报告生成时刻，**BE-009 要求 `report.endedAt === final.cursorMs` 不被后续广告/迁移平白提前改写，但后续前景流逝的时间属于正常在线时间流逝**）。
    - 统一基座设在 `{ logical: final.cursorMs, mono: reportCommitSampleMono, wall: reportCommitSampleWall }`（若报告提交本身耗时 $\Delta t$ 且有连续可验证时钟，则**以报告提交前采样时的 `mono` 作为基座的 `mono` 原点，或将这 $\Delta t$ 通过一次无新报告的 `WORLD`/`ONLINE` 前进或在统一样本坐标中保留 `logical = reportCursorMs, mono = sampleMonoBeforeReportIO`**！）。
    - **关键点**：`anchor` 的 `(logical, mono)` 对必须代表**同一个真实物理时刻**。报告提交前 `worldTarget` 本就是基于 `(mono_sample, wall_sample)` 算得的 `final.cursorMs`；因此 `{ logical: final.cursorMs, mono: mono_sample, wall: wall_sample }` 是天然精确配对的！如果报告提交 + 广告收尾 + 迁移花了 3s 或 65s，只要后续业务基座和广告基座**共同保持** `{ logical: final.cursorMs, mono: mono_sample, wall: wall_sample }`（并在 `concludeAdsOnRecovery` 若发生 `advanceConfirmedTo` 推进时同步前移至新确认的 `(completedAt, mono_at_completedAt)`，或者保持同一条直线 `(logical_0, mono_0)` 仅让 `cursorMs` 前移），那么：
      1. 报告落盘花掉的 3s / 65s **绝不会丢失**；
      2. 之后新发起广告时，`dispatch` 先调用 `sampleClock()`，沿着这条精确直线前进 3s / 65s，`runAdvance` 将 `state.cursorMs` 推进到真实当下，`createdAt` 精确等于 `trueLogicalAtBegin`；
      3. `AdTimeEvidence` 就在同一条直线上，误差严格为 `0ms`！
    - 详情与边界验证见 [PROPOSED_TIME_MODEL.md](PROPOSED_TIME_MODEL.md) §3。

### P15. 广告奖励收尾提交（`concludeAdsOnRecovery` / `adResultTask`）
- **现行 R4 行为**：`adResultTask` 使用 `receipt.mapping`（接收瞬间已固定），通过 `advanceConfirmedTo(mapping.logical)`（L1126）把 `state.cursorMs` 推进到 `completedAt = mapping.logical`，提交 `COMPLETED`（L1137），再执行 `applyAdReward` 提交 `REWARDED`（L1150）。当在 `restoreForeground` 中调用时，L1515 紧接着用 post-commit `mono` 绑定 `state.cursorMs`，破坏同步。
- **目标/正确语义**：
  - `COMPLETED` 和 `REWARDED` 两步提交耗时不影响已固定的 `completedAt`（`receipt.mapping` 不可变，INV-T08）。
  - 在 `adResultTask` 正常在线运行时，如果当前已有 `PROVEN_FOREGROUND` 基座直线 `(L0, M0, W0)`，它**根本不需要**因为 `COMPLETED`/`REWARDED` 提交耗时而重置锚点——直线本身自然覆盖提交前后的 `mono` 增量。
  - 在 `restoreForeground` 内部调用 `concludeAdsOnRecovery` 时，若 `advanceConfirmedTo(mapping.logical)` 把 `cursorMs` 推到了一个未来的 `mapping.logical`，只要该直线 `(L0, M0, W0)` 覆盖了 `mapping` 时刻，直线保持不变；若 `mapping` 来自 `away`（可能含允许的墙钟偏移导致 `mapping.logical > projectedLogical`），则在收尾后按实际推进终点校验是否可重建可信前沿，不可强行拉扯（INV-T09）。
  - 边界划分：两阶段物理提交及 `T_ad` 重算为 **BE-010 D-09 冻结语义**；保持基座直线不被重置破坏为 **BE-010 R5** 修复。

### P16. 版本迁移提交（`upgradeSaveConfiguration` / `MIGRATING`）
- **现行 R4 行为**：`upgradeSaveConfiguration`（L1521–1536）切换 `runStateValue = 'MIGRATING'`，执行 `migrateConfiguration` 并提交。若期间收到 `HIDE`，返回后被 L1514 覆盖为 `'BACKGROUND'` 并阻塞 `hideTask`（`DP-B2`）。
- **目标/正确语义**：
  - 若 `concludeAdsOnRecovery()` 因 `!platformVisible` 暂缓执行，**绝对禁止**提前执行 `upgradeSaveConfiguration()`（守住旧配置先收尾广告的冻结顺序）。
  - 若 `HIDE` 到达于迁移提交过程中，迁移提交完成后应检查最新可见性：若已转后台，交由已排队的 `hideTask` 建立新离线会话，**不提前阻断 `hideTask`**，也不覆盖基准直线。
  - 边界划分：旧配置补算 → 广告收尾 → 配置迁移顺序属于 **BE-010 FINAL_DESIGN_SPEC §2.6** 冻结规则；交错 `HIDE` 交接属于 **BE-010 R5** 修复。

### P17. 单调时钟重置（同进程内 `mono < prevMono`）
- **现行 R4 行为**：`sampleClock()` L265 检测到 `mono < this.anchorMonoMs` 时调用 `this.adTime.invalidateForeground(mono)` 并 `resetWorldAnchor(mono)`；`mapAdReceipt`（`ad-time.ts:49-56`）通过 `anchors` 区间不重叠与覆盖检测拒绝歧义单调映射（若前台重置后新开广告或旧回调落在重置前，返回 `AD_TIME_UNVERIFIED`）；后台期间重置（`ad-time.ts:73-77`）在 `mono < offline.startMono` 时自动退回已验证墙钟/highWater 映射。
- **目标/正确语义**：
  - 单调时钟在**前台**重置：无法靠单调差值证明经过了多久；必须立即使 `PROVEN_FOREGROUND` 失效，进入 `UNPROVEN_CURSOR_ONLY`（仅以当前 `cursorMs` + 新 `mono` 继续业务世界推进），前台广告接收判定为 `AD_TIME_UNVERIFIED`；直到经过一次合法可验证边界（如完整 `HIDE -> SHOW` 经墙钟检查重建，或合法重新建档）才可重新确立 `PROVEN_FOREGROUND`。
  - 单调时钟在**后台**重置：`away` 证据保留 `startWall` 与 `startedAt`，若墙钟连续正常且未违背 `highWaterMs`，`mapAdReceipt` 可通过墙钟差合法映射（`r4-time-evidence.test.ts` `reset` 用例已覆盖）；但随后 `SHOW` 恢复时，`project(suspended, ...)` 会因 `mono < suspended.mono` 失败，因此下一次前台只能合法重新对齐或诚实降级，不可伪造。
  - 边界划分：单调回退容错继续游戏为 **BE-009 19 §2**；前台重置禁发无证据广告为 **BE-010 D-02/D-19**。

### P18. 墙钟异常及恢复（`CLOCK_ERROR` 与恢复后重试）
- **现行 R4 行为**：
  - 运行期 `sampleClock()`：回拨超过 `clockToleranceMs` 返回 `CLOCK_ERROR`（`highWaterMs - wall > tolerance`）。
  - 启动/恢复期 `restoreForeground()`：严格禁止任何回拨（`wall < state.clock.highWaterMs`），设 `this.clockFrozen = true`、`runStateValue = 'ERROR'`（L1428–1434），返回可重试 `CLOCK_ERROR`；后续墙钟恢复后通过 `onShow()`（带 `this.clockFrozen`）或 `recoverSave()` 重入。
  - 期间若有广告回调到达且墙钟超容差回拨，在 `registerAdResult` 瞬间即被 `mapAdReceipt` 固定为 `AD_TIME_UNVERIFIED`（`r4-time-evidence.test.ts` `bad-wall` 用例）。
- **目标/正确语义**：
  - 时钟异常期间**绝对不能**建立或重建可信时间基座；Watchdog 不得在 `clockFrozen` 时写失败终态；已登记的 `AD_TIME_UNVERIFIED` 判定在墙钟恢复后**不得**被改写（INV-T08）。
  - 当墙钟恢复合法后，若之前发生过有效 `HIDE` 或冻结恢复，重新经历 `restoreForeground(true)`（由 `this.clockFrozen` 触发），补齐合成/既有离线区间并重新建立统一的 `PROVEN_FOREGROUND` 基座；若只是短暂运行期 `sampleClock()` 拒收（未曾切换后台或冻结），原 `PROVEN_FOREGROUND` 基座仍保持真实有效。
  - 边界划分：`CLOCK_ERROR` 门槛、`clockToleranceMs` 容差与冻结重入属于 **BE-009 19 §2**；不可信证据不可变性与恢复后统一基座建立属于 **BE-010 R5**。

---

## 4. A2 修正与证据补充

### 4.1 `target` 与广告映射的关系（修正 A1 表述）

| 量 | A2 定义 | 条件 |
|---|---|---|
| 业务推进 `target` | `max(L(m), state.cursorMs)` | 始终 |
| 广告映射 `mappedLogical` | `L(m)` | PF 可采纳且 `m ≥ active.mono` |
| `createdAt` | `L(m_b)` | 广告仅可在 PF 创建；`L(m_b) ≤ cursorMs` 由 `save-validation.ts:159` 保证 |
| `completedAt` | `L(m_r)` | 映射在 `[createdAt, expiresAt]` 内 |

- **恒等条件**：`cursorMs ≤ L(m)` 时 `target = mappedLogical = createdAt = cursorMs`（R4 常规路径）。
- **AHEAD_GAP**：`cursorMs > L(m)` 时业务保留 `target=cursorMs`，广告仍取 `L`；`δ=cursorMs-L(m) ≤ 2·tol - e0`（`e0=L0-w0`，关系式，不是固定上界）。详见 `TIME_COORDINATE_PROOF.md` §3.1。
- 因此 A1 §3.2 的"逐毫秒恒等"应理解为**条件恒等**；无条件恒等既不成立，也不应通过把 `createdAt` 拉到 `cursorMs` 来制造。

### 4.2 对 20 项时间量的补充结论

1. `cursorMs`（第 3 项）：允许在 IO 期间滞后；A2 明确允许在已证明的 `WORLD_ONLY`/回调映射后**超前** `L`，关系为 `δ ≤ 2·tol - e0`（`e0` 随基座追踪），不以固定上界作为降级阈值。
2. `clock.highWaterMs`（第 4 项）：不只是上限校验，还是 `AHEAD_GAP` 的证明来源（`C ≤ H ≤ w+tol`）。
3. `anchorLogicalMs/anchorMonoMs`（第 6/7 项）：由统一协调器取代；**禁止**在异步提交后用滞后 `C` 与新 `mono` 重建（`resetWorldAnchor` 缺陷）。
4. `resetWorldAnchor`（第 8 项）：A2 结论为**删除该机制**，由 `resume/project` 与正式 `adBasis` 取代；同身份收养不得重置（`DP-A2-AUDIT03`）。
5. `AdTimeEvidence.active/anchors`（第 10/13 项）：原报告确认自身状态机 PASS；A2 只调整 `GameApplication` 集成点与 `!offline` 分支。
6. `advanceConfirmedTo`（第 2/4 路径）：后台/无前台时直接返回（`application.ts:1022`），后台回调不改业务游标；前台推进后 `C ≤ L(now)`。
7. `completedAt`（第 17 项）：固定映射，不夹取、不在迁移/发奖时重算（`save-validation.ts:693` 已物理锁死）。
8. `rewardAt`（第 18 项）：`rewardAt = before.cursorMs`（`FINAL_DESIGN_SPEC.md` §6）；发奖前先 `advanceConfirmedTo(mapping.logical)`，故 `cursorMs >= completedAt`；`applyAdReward` 只消费 `COMPLETED` 前态与锁定 `reward`，不在处理时刻重算。

### 4.3 证据

- 原始探针复跑：`evidence/gemini-r4-original/reproduction/`（`IND-A1..A4`、`IND-B1` 双入口失败；`B2/C1/C2/D1/QA03` 通过）。
- A2 审计红测：`evidence/design-probes-a2/`（`AUDIT-02/03/04` 均 RED）。
- A1 设计红测：`evidence/design-probes-a1/`（`DP-A1..A4`、`DP-B1`、`DP-B2` RED；`DP-CTRL-1` PASS）。
