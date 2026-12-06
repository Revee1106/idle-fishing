# BE-010-PRE · 待负责人裁决清单

- 本清单中的**所有条目均未获批准**，本轮不实施、不写入正式契约。
- 每条给出：问题、选项、建议、正式依据、影响范围。
- 最终状态因此判定为 `BE-010_PRE_DESIGN_DECISION_REQUIRED`（见 `DESIGN_SUMMARY.md`）。

---

## D-01 · 内部广告端口演进（H04 前置）

**问题**：现有 `AdCoordinator.beginAd(target)->{adRequestId}`（`ports.ts:22-25`）让平台分配请求 ID，与 19 §8.1"应用分配 `epoch:ad:nextSeq` 并先持久化 CREATED"冲突。

**选项**：
- A（推荐）：以公共 `AdProvider`（`contracts.ts:242`）作为正式播放端口；`GameApplicationOptions` 装配 `adProvider`；退役 `beginAd`。
- B：保留 `AdCoordinator` 名称，形状改为 `{isAvailable?, show}`。
- C：同时保留 `beginAd` 与新增 `show`（不推荐，双路径）。

**建议**：A。**依据**：19 §8.1/§8.2；BE8-ISS-07 已登记"`BEGIN_AD` 成功只代表协调器交接，真实事务留 IF-010"。
**影响**：`game-application` 装配、前端装配、BE-008 测试夹具/断言（见 D-07）。**不修改** `packages/contracts`。

---

## D-02 · `AdProvider.show` 是否携带接收时刻/错误码

**问题**：`show(): Promise<'COMPLETED'|'CANCELLED'|'FAILED'>` 不含接收时间与错误码；AD-D03 需要"回调接收有效时刻"。

**选项**：
- A（推荐）：**不改公共契约**；应用在 promise `.then` 采样墙钟/单调钟并映射稳定 `failureCode`。
- B：扩展公共契约为 `show(): Promise<{result, receivedAtWallMs?, errorCode?}>`（需设计方批准并同步 FE/适配器/测试）。

**建议**：A。**依据**：19 §8.2 允许应用记录接收时刻；避免公共契约变更。
**影响**：若选 B，属公共契约变更，`schemaVersion` 不变但 FE/平台适配需同步。

---

## D-03 · 后台/离线期间到达回调的有效性

**问题**：回调在后台/离线到达，处理时无法可信还原"接收逻辑时刻"。

**选项**：
- A（推荐）：**保守失败**（`FAILED`，`failureCode=AD_TIME_UNVERIFIED`），不重播、不发奖。
- B：恢复后若请求仍逻辑未过期，则以恢复处理时刻作为 `completedAt` 推断完成（用户可能受益，但可能"凭空延长"）。
- C：以平台上报的原始 wall 时间直接比较（违反"不得用未验证系统时间"，不推荐）。

**建议**：A。**依据**：19 §8.2/§10"用户可能看完却丢回调，此为纯客户端限制""不伪造完整回调"。
**影响**：影响用户可见奖励，需产品确认。

---

## D-04 · 活动窗口是否包含 `COMPLETED`

**问题**：`COMPLETED` 已结束播放但奖励未收尾；当前 `adOptions`/`BEGIN_AD` 的 active 判定仅 `CREATED/SHOWING`（`views.ts:772-773`；`application.ts:782-785`）。

**选项**：
- A（推荐）：活动窗口 = `{CREATED, SHOWING, COMPLETED}`；`COMPLETED` 期间阻止新请求与新资产命令，直到终态。
- B：仅 `{CREATED, SHOWING}`；`COMPLETED` 允许新请求（会覆盖最近请求，风险高）。

**建议**：A。**依据**：`activeAdPending` 已把 `COMPLETED` 视为未完成（`save-migration.ts:97-100`）；19 §8.2 要求恢复后先发奖；`AdState` 仅一条请求。
**影响**：`adOptions`/`BEGIN_AD` 判定与准入矩阵；BE-008 R2-01I 已手工构造 SHOWING，兼容。

---

## D-05 · 活动期间的"钓鱼控制/策略"命令准入

**问题**：19 只规定"允许正常钓鱼、只读查询、生命周期；不接受新的玩家资产命令"，未逐条列出 `START/STOP/RESUME/SET_POLICIES/SET_FISH_LOCK`。

**选项**：
- A（推荐）：`START/STOP/RESUME` 允许（钓鱼控制；自动补货沿用预留边界）；`SET_POLICIES` 允许（无即时资产）；`SET_FISH_LOCK` 阻断（改变保护结果）。
- B：仅允许 `STOP/RESUME`；`START` 若会补货则阻断；`SET_POLICIES/SET_FISH_LOCK` 阻断。
- C：活动期间阻断全部玩家命令（含钓鱼控制），仅允许 tick/查询/生命周期。

**建议**：A，但对"START 触发自动补货是否算资产命令"需明确。**依据**：19 §8.1；17 CMD01。
**影响**：`AD_COMMAND_ADMISSION_MATRIX.md` 第 1/2/3/7/13 行。

---

## D-06 · 终态字段严格性（REWARDED/FAILED/CANCELLED）

**问题**：当前仅强制 `COMPLETED⇒completedAt`（`save-validation.ts:160`）。

**选项**：
- A（推荐）：新增 `REWARDED⇒completedAt`、`FAILED⇒failureCode`；`CANCELLED` 建议写 `failureCode='AD_CANCELLED'`。
- B：维持现状（宽松）。

**建议**：A。**依据**：审计与幂等；19 §8.2 终态需可区分原因。
**影响**：BE-009/历史合成样本可能因缺少字段被拒；需测试夹具更新（非历史断言语义变更，但需批准）。

---

## D-07 · BE-008 旧阶段广告测试迁移（必须批准）

**问题**：BE-008 测试编码了 IF-008 阶段"协调器分配 id、无持久化"的行为，正式化后必然失效。

**旧断言（不得直接修改）**：

| 文件:行 | 旧断言 | 正式语义 |
|---|---|---|
| `tests/backend/be-008/app-protocol.test.ts:437-446` | 交给 coordinator，返回 `'test.ad.1'` | 应用分配 `epoch:ad:seq`，持久化 CREATED |
| `tests/backend/be-008/r1-remediation.test.ts:394-396` | 成功返回 `'test.ad.1'` | 同上 |
| `tests/backend/be-008/r2-remediation.test.ts:155-183`（R2-01G） | 连续 5 次 BEGIN_AD 全成功 | 第二个起 `AD_IN_PROGRESS`，除非前一个终态 |
| `tests/backend/be-008/fixtures.ts:464-481` | `FakeAdCoordinator.beginAd` | `FakeAdProvider.show` |
| 多处 `ad.targets.length === 0` | "never reached beginAd" | "never called show" |

**选项**：
- A（推荐）：批准迁移：保留拒绝路径语义，改写成功路径为"持久化 CREATED + 分配应用 id + show 调用次数"；R2-01G 改为"每次先终态再发起"。
- B：保留旧测试并标记为 `SUPERSEDED`，新增 BE-010 测试。
- C：不迁移（会阻塞实现）。

**建议**：A。**依据**：BE8-ISS-07 明确旧行为是阶段限制。**影响**：测试文件与夹具；需负责人明确授权修改历史断言。

---

## D-08 · 失败诊断码的命名空间

**问题**：`AdRequest.failureCode: Id` 可承载任意稳定字符串；`ErrorCode` 是公共错误码。

**选项**：
- A（推荐）：广告失败原因使用内部稳定 Id（如 `AD_EXPIRED/AD_UNAVAILABLE/AD_CANCELLED/AD_TIME_UNVERIFIED/AD_ABANDONED`），不新增公共 `ErrorCode`。
- B：把新失败原因加入公共 `ErrorCode`（扩大公共契约）。

**建议**：A。**依据**：`failureCode` 为 `Id`；19 §8.2 已有 `AD_EXPIRED` 语义。**影响**：公开错误码面不变。

---

## D-09 · COMPLETED 与 REWARDED 是否可在同一逻辑批次提交

**问题**：19 说"可选择先持久化完整成功记录，再在同一队列执行发奖候选"。

**选项**：
- A（推荐）：允许同一命令/恢复批次内连续两次物理提交（COMPLETED 后 REWARDED），但 COMPLETED 本身不得携带资产变化。
- B：强制 COMPLETED 与 REWARDED 之间至少一次物理提交间隔（观测点）。

**建议**：A。**依据**：19 §8.2；`save-validation` 已允许 COMPLETED 独立存在。**影响**：事务边界与崩溃恢复测试。

---

## D-10 · 单条请求保留与历史审计

**问题**：`AdState.request` 只保留最近一条；新请求覆盖终态记录。

**选项**：
- A（推荐）：接受；审计依赖 `GoldEntry(reason='AD')`、报告 `adClaimed`、`lastTerminalSeq`、`adStatus`。
- B：新增 `recentAds[]`（公共契约/存档变更）。

**建议**：A。**依据**：现有契约；避免 schema 变更。**影响**：前端只能看最近一条。

---

## D-11 · GOLD 报告在播放期间过期仍可领取

**问题**：19 §8.3 明确"报告过期发生在合法请求播放期间仍可按时完成的回调领取"。

**选项**：
- A（推荐）：确认该规则；奖励使用锁值，报告在 REWARDED 前不裁剪。
- B：过期即拒绝（与 19 冲突，不推荐）。

**建议**：A（无需新实现，但需负责人确认这是正式产品规则）。**影响**：`save-retention` 与 `adBusinessQualification` 的组合行为。

---

## D-12 · RESET 播放期间对属性命令的阻断范围

**问题**：19 §8.1 表述"播放期间不允许玩家主动改变属性/其他资产指令"。

**选项**：
- A（推荐）：阻断 `ALLOCATE` 与 `RESET`（FREE/GOLD）；钓鱼继续；`unspent` 不返还。
- B：仅阻断 `RESET`，允许 `ALLOCATE`（会改变返还的 allocated 基数，风险）。

**建议**：A。**依据**：19 §8.1/§8.3。**影响**：准入矩阵第 8/9 行。

---

## D-13 · SPEED 已有加速时的倍率处理

**问题**：已有有效加速时，新请求的倍率是保留当前还是改用新配置倍率。

**选项**：
- A（推荐）：保留当前 `speedMultiplier`，只追加时长（19 §8.3/§9）。
- B：改用新请求版本倍率（可能叠加/回退，与文档冲突）。

**建议**：A。**影响**：AD-T03 与版本切换测试。

---

## D-14 · COMPLETED 奖励遇旧配置缺失

**问题**：请求锁定的 `configVersion` 在恢复时不可解析。

**选项**：
- A（推荐）：`VERSION_UNSUPPORTED` 冻结，不丢档、不按新配置重算、不静默零奖励。
- B：按当前配置近似发放（违反 19 §9 锁定语义，不推荐）。

**建议**：A。**影响**：恢复矩阵 V-03。

---

## D-15 · 有效成功回调与超时的执行顺序

**问题**：若时间推进任务先于回调任务出队，会先判超时并丢失合法奖励。

**选项**：
- A（推荐）：在推进越过 `expiresAt` 前，优先处理已到达且可验证的成功回调（回调任务优先/提前 drain）。
- B：严格 FIFO（可能误判超时）。

**建议**：A。**依据**：19 §8.2"回调在有效期内到达…判有效"。**影响**：队列调度实现与测试（M5-03）。

---

## D-16 · 是否向 `ApplicationUpdate.notices` 增加广告奖励通知

**问题**：当前通知类型仅 `BAIT_OVERFLOW`（`contracts.ts:267`）；广告奖励通过 `STATE_CHANGED` + `read` 消费。

**选项**：
- A（推荐）：不新增通知类型；前端通过 `adStatus()/reports()` 读取。
- B：新增广告结果通知（公共契约变更）。

**建议**：A。**依据**：17 §6.2；22 §2 不新增第二套数据源。**影响**：前端交互。

---

## 汇总

以上 16 项均待负责人裁决；其中 **D-01、D-07** 属于 BE-010 实现的前置阻塞项，**D-03、D-04、D-05、D-06** 影响正式语义与测试。未获批准前不得进入 BE-010 编码。
