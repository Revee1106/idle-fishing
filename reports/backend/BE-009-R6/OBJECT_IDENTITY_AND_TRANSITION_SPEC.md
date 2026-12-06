# BE-009-R6 · 对象身份与事务转换规范

- 任务：BE-009-R6
- 整改起点：`686c7da15ef7cdec9e02bf98862927c3760999d3`
- 状态：设计门禁已先行完成（本文件先于代码修改落盘）
- 上位依据：`docs/interfaces/contracts.ts`、`docs/interfaces/18/19`、22/23 号决议、
  R4/R5 已批准的 D03/D04/FR-006 规则及 R5 独立复审报告
- 结论：现有正式字段足以表达全部规则；不改持久化格式、公共契约、版本或历史兼容政策，
  因此不提交 `CONTRACT_BLOCKED`。

本规范把三项 R6 缺陷收敛为三条统一规则：

1. **对象身份规则**（R6-01）：所有由 `nextObjectSeq` 分配的现存对象必须能被水位唯一解释。
2. **兼容授权规则**（R6-02）：D04 兼容事务只允许“对确定源状态的确定变换”，
   不得以历史标记为由跳过普通事务校验。
3. **分配归属规则**（R6-03）：一次事务的水位推进必须能逐序号归属到金币 / 坦克 / 离线会话，
   无法归属的新对象一律拒绝。

---

## 1. `nextObjectSeq` 的全部实际分配路径

经源码核对（不含 `dist/`），只有四个位置推进 `nextObjectSeq`：

| 路径 | 源码位置 | 生成对象 | 身份格式 |
|---|---|---|---|
| `recordGold` | `packages/game-core/src/engine/gold.ts` | 金币流水 `GoldEntry` | `<saveEpoch>:gold:<seq>` |
| `recordPurchase`（自动/手动购饵） | `packages/game-core/src/engine/start.ts` | 金币流水 `GoldEntry` | `<saveEpoch>:gold:<seq>` |
| `cmdBuyTank` | `packages/game-core/src/engine/commands.ts` | 坦克 `TankInstance` | `<saveEpoch>:tank:<seq>` |
| `openOffline` | `packages/game-application/src/application.ts` | 离线会话 `OfflineSession` | `<saveEpoch>:offline:<seq>` |

不存在其他分配路径。以下对象**不**使用该水位：

| 对象 | 实际身份来源 |
|---|---|
| 钓鱼尝试 `attempt` / 鱼 `fish` / 档案 `archive` | `fishing.nextAttemptSeq`（`<epoch>:attempt|fish|archive:<attemptSeq>`） |
| 命令回执操作 ID | `stateRevision`（`<epoch>:command:<revision>`） |
| 版本迁移操作 ID | `configVersion` |
| 离线报告 `OfflineReport` | 派生自被关闭会话的序号（见 §5），不新分配 |
| 报告 ID | `<saveEpoch>:report:<sessionSeq>`，与报告 `sessionId` 一一对应 |
| 广告请求 / 成就 / 发现 / 装备 | 配置 ID 或独立水位 |

序号形态：`seq` 匹配 `^[1-9][0-9]*$`（十进制正整数，无前导零），且 `seq < nextObjectSeq`。

## 2. 每类对象的正式身份、创建来源与生命周期

### 2.1 金币流水

- 身份：`<saveEpoch>:gold:<seq>`，字典键为数组下标，重复 ID 即重复对象。
- 创建：`recordGold` / `recordPurchase`。先取 `nextObjectSeq`，再自增。
- 生命周期：只追加；`trimSaveHistory` / `trimLedger` 只从头部裁剪。
  → 历史流水被裁剪后允许留下**序号缺口**；不要求 1..nextObjectSeq-1 全部存在。
- 引用：`sessionId`、`attemptId` 为引用，不是新分配。

### 2.2 坦克

- 身份：字典键 === `tank.id` === `<saveEpoch>:tank:<seq>`。
- 创建：仅 `cmdBuyTank`（含零价坦克，零价不产生金币流水但同样占用序号）。
- 生命周期：只创建不删除；`cmdUpgradeTank` 原地改 `typeId`，`id` 与 `slot` 不变。
  不存在“重新标识 / 改槽 / 删除”的正式路径。

### 2.3 离线会话与报告

- 当前会话：`state.offline.id === <saveEpoch>:offline:<seq>`，`openOffline` 分配。
- 会话可在多个检查点提交间存续；同一对相邻状态同时存在时必须同一 `id`（既有 offline lock）。
- 关闭时（`delete final.offline`）同时创建报告：
  - `report.sessionId === 被关闭会话 id`；
  - `report.id === <saveEpoch>:report:<sessionSeq>`；
  - 报告是对同一会话对象的引用/投影，**不再分配**新序号。
- 因此同一序号在“会话对象”与“引用它的报告”之间复用是合法的；但金币、坦克、离线会话
  三类真实对象之间不得复用同一序号。

## 3. 初始预置对象

依据 18 号文档与 `initializeState` 源码：初始 `gold = cfg.initial.gold` 但没有初始流水条目；
初始拥有竿/线、解锁地区，但 `tanks = {}`、无 `offline`、无 `reports`；`nextObjectSeq = 1`。

结论：**初始预置对象不使用该水位，也不写入金币流水**。因此对象身份规则仅作用于
`ledger` / `tanks` / `offline` / `reports` 中真实存在的对象，不会误拒初始档。
若未来新增预置对象，必须在该对象的创建来源处声明其身份规则，不得套用水位格式。

## 4. 共享序号唯一性

对 `<saveEpoch>` 内的共享分配序列：

- 金币流水：每个 ID 的唯一性沿用 `validateAssets` 的 `unique(ledgerIds)`，并以序号再次登记。
- 坦克：字典键唯一；键必须等于 `id`。
- 离线会话：当前会话登记一次；已关闭会话由报告 `sessionId` 登记一次。
- 冲突定义：两个**不同真实对象**占用同一序号（金币↔坦克、金币↔会话、坦克↔会话），
  或同一金币对象出现两次。
- 非冲突：
  - 报告引用其被关闭的会话（同一对象）；
  - 金币/报告以 `sessionId`/`attemptId` 引用其他对象；
  - 历史裁剪造成的缺口。

## 5. 报告与离线会话的引用/复用关系

- 会话对象在关闭后不再出现在 `offline` 字段中，只通过 `report.sessionId` 保留其序号占用。
- `report.id` 由会话序号派生，不能脱离会话独立分配；`checkTimeline` 已强制
  `report.id === <epoch>:report:<sessionSeq(report.sessionId)>` 且一份会话最多一份报告。
- 身份规则因此把 `report.sessionId` 视为“该离线会话序号的占用证明”，而不是新的分配。
- 提交事务的分配计数（§8）中，报告生成 `O = 0`；只有 `openOffline` 计 `O = 1`。

## 6. 状态合法性与相邻事务合法性

| 判定 | 函数 | 关注对象 |
|---|---|---|
| 状态合法性 | `validateSaveState`（结构/业务）+ `validateObjectIdentity`（对象身份） | 单个持久化状态：Schema、金币链、身份/水位、共享序号、引用 |
| 相邻事务合法性 | `validateSaveTransition` | 两个相邻确认状态：水位单调、流水后缀不可变、精确保留、分配归属、档案/命令不变量 |

两者不可互相替代：

- 一个状态可以自身合法（身份、余额链正确），但相邻变换非法（例如删除本应保留的旧流水）。
- 一个相邻变换可以“看起来像”正式事务，但候选状态身份非法（例如新坦克使用未分配 ID）。
- 因此四类实际采纳入口必须分别执行“状态合法性”和/或“相邻事务合法性”。

## 7. 三类事务各自允许的状态变换

### 7.1 普通提交（`commit`）

允许：`after` 为 `before` 的正式业务后继。

必须同时满足：

1. `after` 通过结构、业务不变量与**对象身份**（§4）。
2. `validateSaveTransition(before, after, { ledgerCapacity })`：
   - 非流水不变量（身份、水位单调、统计、金币等式、RNG/时钟/命令/档案…）全部通过；
   - 旧流水逐字段不变的连续后缀；
   - 新流水身份 `<epoch>:gold:<seq>`、`seq ∈ [beforeNext, afterNext)`、升序；
   - 分配归属 `S = N + T + O`（§8）；
   - 容量 `A = min(B+N, C)` 等三项精确保留等式（R5）。
3. 候选自身版本容量、保留长度上限（既有检查）。

### 7.2 普通恢复（pending，无兼容标记）

与普通提交**完全相同**：以前一确认槽的规范化状态为 `before`，
`validateSaveTransition(previous.state, highest.state, { ledgerCapacity })`。
历史兼容标记不得免除普通业务校验。

### 7.3 D04 兼容事务（兼容检查点）

授权绑定为：

- **源状态**：前一确认槽的原始物理 payload（envelope/hash/epoch/revision/history/transaction 已由锁内扫描绑定）；
- **唯一允许变换**：`validateSaveStateCompat(raw)` 计算的确定结果 `allowed.data`（REORDER 或 CLEAR_PREFIX）；
- **候选校验**：`highest.state` 必须与 `allowed.data` **逐字段完全相等**。

允许的变换语义：

- REORDER：流水集合与各条明细不变，仅按序号恢复创建顺序；
- CLEAR_PREFIX：仅移除兼容识别算法确定的前缀，保留的后缀明细不变；
- 所有非流水状态字段保持不变。

禁止：在兼容检查点中追加收益、追加/删除其他流水、改写金币/统计/RNG/资产/命令水位。
若前后任一槽带兼容标记但无法证明“候选 === 确定变换结果”，保持冻结，不推进确认历史。

`ledgerCompat` 宽泛开关被移除；兼容检查点不再“跳过整个流水事务检查”，
而是以“等价于前态的确定变换”获得授权。

## 8. 分配归属规则（R6-03）

设：

- `S = after.nextObjectSeq - before.nextObjectSeq`
- `T` = 本事务真实新增的合法坦克数
- `O` = 本事务真实新增的合法离线会话数（`openOffline`）
- `N` = 本事务真实新增金币流水数（含最终被裁剪的）

要求：

1. 每个新坦克：键 === `id` === `<epoch>:tank:<seq>`，`seq ∈ [beforeNext, afterNext)`，
   未与其他分配冲突；既有坦克不得消失、不得改 `id`/`slot`（允许升级 `typeId`）。
2. 每个新离线会话：`id === <epoch>:offline:<seq>`，`seq ∈ [beforeNext, afterNext)`；
   既有会话不得被替换为不同 `id`。
3. 新报告只能引用本事务被关闭的 `before.offline.id`；报告不计入分配。
4. 新金币流水：格式与区间同上，升序，且其序号不得被非金币对象占用。
5. 区间内未被非金币对象占用的序号全部视为被裁剪的金币流水（`N`）。
6. `S = N + T + O` 恒成立；任何无法归属的新对象被拒绝，而不是忽略或折算成金币。
7. 已存在的合法初始对象与升级对象不计入 `T`。

## 9. 各实际持久化采纳入口的校验规则

| 入口 | 源码 | 验证类型 | 规则 |
|---|---|---|---|
| 正常 load | `decodeSlot` → `validateSaveStateWithIdentity` | 存量状态 | strict + 对象身份 |
| D04 兼容 load | `decodeSlot` → `validateSaveStateCompat` | 兼容变换 | 结构（`ledgerTail:false`）+ 身份前置 → 确定调整 → strict + 身份后置 |
| 初始 commit | `save-repository.commit`（`expectedRevision === null`） | 新候选 | strict + 身份（无相邻事务） |
| 普通 commit | `save-repository.commit` | 新候选 + 相邻事务 | strict + 身份 + 完整 transition（含容量/归属） |
| pending 普通恢复 | `recoverScan` | 相邻事务 | 规范化前态 + 同一 transition（含容量/归属） |
| pending 兼容检查点 / 已确认但标记未清 | `recoverScan` | 兼容变换 | 由原始物理 payload 重算唯一结果，要求 `highest.state` 逐字段相等 |
| corrupt marker 确认恢复 | `checkpoint` | 存量状态 | 仅采纳已 strict+身份通过的 VALID 槽，零收益检查点 |
| 配置迁移 | `migrateConfiguration` | 状态 + 相邻事务 | strict + 身份 + transition（无容量参数） |
| Schema 迁移 | `createSaveMigration` / `decodeSlot` | 新候选 | strict + 身份 |
| 首提交恢复（D03） | `trustedFirstCandidate` + `checkpoint` | 存量状态 | 现有物理证据绑定 + zero-reward checkpoint |

“已验证状态”与“新写入”的边界保持：兼容检查点仍通过真实三槽写入、回读、历史确认和清标；
不新增持久化字段或标记。

## 10. 组合测试矩阵

### 10.1 对象身份矩阵（R6-01）

| # | 场景 | 期望 |
|---|---|---|
| ID-01 | 金币 `id == nextObjectSeq`（D04 原反例） | load CORRUPT，文件/历史/revision 不变 |
| ID-02 | 金币 `id > nextObjectSeq` | CORRUPT / commit FAILED |
| ID-03 | 非法类别（`:tank:` 出现在 ledger、错误世代前缀） | CORRUPT |
| ID-04 | 坦克与金币占用同一序号 | CORRUPT / commit FAILED |
| ID-05 | 离线会话与金币占用同一序号 | CORRUPT / commit FAILED |
| ID-06 | 报告引用离线会话、会话序号与金币不冲突 | VALID |
| ID-07 | 初始预置对象（无 ledger/tanks/offline） | VALID |
| ID-08 | 合法已裁剪历史缺口（如留存 9、11，next=12） | VALID |
| ID-09 | 真实 R1 五文件兼容 | rev13→14、金币 9880、命令水位 12 |
| ID-10 | 兼容后 `gold:13` 连续购饵/钓鱼 | 正常 COMMITTED |

### 10.2 兼容授权与恢复矩阵（R6-02）

| # | before 兼容 | after 兼容 | 事务性质 | 变换 | 候选 | 期望 |
|---|---|---|---|---|---|---|
| CP-01 | 是 | 否 | D04 检查点 | REORDER 精确 | 相等 | RECOVERED_VALID，流水全保留 |
| CP-02 | 是 | 否 | D04 检查点 | CLEAR_PREFIX 精确 | 相等 | RECOVERED_VALID，仅授权结果 |
| CP-03 | 是 | 否 | D04 检查点 | REORDER 精确 | 额外删一条 | FAILED，rev1，文件不变 |
| CP-04 | 是 | 否 | D04 检查点 | 精确 | 改写明细 | FAILED，rev1 |
| CP-05 | 是 | 否 | D04 检查点 | 精确 | 金币/统计/RNG/资产/命令水位任一变化 | FAILED |
| CP-06 | 否 | 否 | 普通 pending | 正式业务 | 合法 | RECOVERED_VALID |
| CP-07 | 否 | 否 | 普通 pending | 正式业务 | 过度裁剪 | FAILED，文件不变 |
| CP-08 | 是 | 否 | 检查点 | 精确 | 确认前槽写失败 | FROZEN → 恢复 VALID，资产不变 |
| CP-09 | 是 | 否 | 检查点 | 精确 | 历史/清标失败 | FROZEN → 恢复 VALID |
| CP-10 | 是 | 是 | 已确认候选 | 精确 | 相等 | RECOVERED_VALID，只做检查点 |
| CP-11 | 否 | 是 | 无法定性 | — | 任意 | 冻结 |
| CP-12 | 是 | 否 | 检查点 | 精确 | 金币扩展 + 额外流水 | FAILED |

### 10.3 分配归属矩阵（R6-03）

| # | 场景 | S/N/T/O | 期望 |
|---|---|---|---|
| AL-01 | 合法购坦克（扣费） | 2/1/1/0 | COMMITTED |
| AL-02 | 零价坦克（若配置允许） | 1/0/1/0 | COMMITTED |
| AL-03 | 升级既有坦克 | 0/0/0/0 | COMMITTED，不新增分配 |
| AL-04 | 非法新增坦克 ID（R5 原反例） | 2/1/0→不可归属 | FAILED，文件不变 |
| AL-05 | 新坦克序号 < beforeNext | — | FAILED `new tank allocation range` |
| AL-06 | 新坦克序号 ≥ afterNext | — | FAILED |
| AL-07 | 坦克与金币同一序号 | — | FAILED |
| AL-08 | 离线会话与金币同一序号 | — | FAILED |
| AL-09 | 合法开启离线会话 | 1/0/0/1 | COMMITTED |
| AL-10 | 合法关闭会话并生成报告 | 0…N/…/0/0 | COMMITTED，报告不增加 O |
| AL-11 | 金币 + 坦克混合事务 | 2/1/1/0 | COMMITTED |
| AL-12 | 零收益检查点 | 0/0/0/0 | COMMITTED |
| AL-13 | 正常容量裁剪 / 配置迁移 | 按 R5 公式 | COMMITTED，保留窗口精确 |
| AL-14 | 既有坦克消失 / 改 ID | — | FAILED |
| AL-15 | 既有会话被替换为新 ID | — | FAILED |

### 10.4 回归矩阵

| 门禁 | 目标 |
|---|---|
| 原 R5 六项独立探针 | 3/6 → **6/6** |
| BE-009 原套件 | 210/210 |
| R5 流水保留矩阵 | 29/29 |
| 历史业务 `verify` + `verify:be001–be008` | 807/807 |
| 曲线一致性 | 6/6 |
| R4/R3/R2 独立探针 | 9/9、3/3、16/16 |
| D02 正式语义 | 9/9（原 19 项保持原结果，不改旧断言） |
| 真实 R1 五文件逐字节 + 兼容后业务 | 1/1 |
| 自动出售 / 奖励级联 / SAVE-T06 | 通过 |
| Node/Cocos ESM 实际消费 | 通过 |

## 11. 实现落点

- `packages/game-application/src/save-validation.ts`
  - 新增 `validateObjectIdentity`（对象身份 + 共享序号）；
  - 新增 `validateSaveStateWithIdentity`（strict + 身份）；
  - `validateSaveStateCompat` 前置身份、`finishLegacyLedger` 后置 strict+身份；
  - `checkLedgerTransition` 增加新坦克/会话/报告归属与区间、冲突、生命周期检查；
  - 移除 `ledgerCompat` 宽泛开关。
- `packages/game-application/src/save-repository.ts`
  - commit / 迁移预检改用 strict+身份；
  - pending 兼容检查点按“原始物理 payload 重算唯一结果 + 逐字段相等”授权；
  - 普通 pending 恢复保持完整 transition。
- `packages/game-application/src/save-format.ts`、`save-migration.ts`
  - 解码/迁移路径统一使用 strict+身份。
- 测试：新增 `tests/backend/be-009/r6-*.test.ts`，并复用审核方六项原始探针（只替换工作区路径）。

## 12. 不改变项

- 公共契约、`schemaVersion`、`engineVersion`、正式数值/内容、前端、根构建配置；
- D02/D03、Worker 锁、删除授权、永久档案、三槽协议、BE-008 冻结语义；
- R5 的因果识别规则与 `A = min(B+N, C)` 精确保留公式。
