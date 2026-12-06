# BE-010-PRE · 广告请求与普通命令准入矩阵（R1 修订）

> **R1 修订（BE-010-PRE-R1）**：本文件已按 D-04（活动窗口含 COMPLETED）与 D-05 **已批准 C** 全面更新，取代原 PRE 版本。

- 命令全集：`packages/contracts/src/index.ts:125-131`（19 条）。
- 活动窗口（**已批准 D-04**）：`ads.request.status ∈ {CREATED, SHOWING, COMPLETED}`；终态 `REWARDED/FAILED/CANCELLED` 不阻断普通命令。
- 准入语义：业务拒绝发生在正常参数/序号/推进校验之后，**消费 seq 并持久化拒绝回执**（17 §1）；参数/运行态等入队前拒绝不消费 seq。
- 标注：**【已批准】** 来自 19/17/18 与 R1 正式决议；**D-05 C 已批准**。

## 1. 总体规则（D-05 已批准 C）

- **允许**：
  - 只读查询（无 seq、无副作用）；
  - 正常时间推进 `tick()`；
  - **已有**自动钓鱼与自动结算（不新增玩家命令）；
  - 内部奖励/成就/补货（必须遵守 `baitReservation`）；
  - 平台生命周期 `onHide/onShow`；
  - 内部广告回调/看门狗任务。
- **阻断**：活动窗口内**全部玩家新写命令**（含钓鱼控制、选择、策略、属性、经济、归属、新广告请求），返回 `AD_IN_PROGRESS`。
- **幂等重放**：同 seq+hash 的历史命令重放**优先于**活动窗口 gate，返回原存储回执，不视为新的活动期间写命令。
- 自动补货、事件奖励及成就奖励继续遵守库存预留（见 `AD_REWARD_AND_RESERVATION_SPEC.md` §3/§5）。
- **阻断仅是命令准入结果**：不得因此改变 `fishing.enabled`/`phase`，不得暂停挂机；已有自动钓鱼继续按时间推进（D-05 明确禁止将阻断实现为暂停挂机）。
- 广告请求进入已确认终态（`REWARDED/FAILED/CANCELLED`）后，恢复普通玩家操作准入。

## 2. 逐条命令准入（活动窗口内）

| # | Command | 类别 | 处理 | 返回 | 消费 seq | 说明 |
|---|---|---|---|---|---|---|
| 1 | `START_FISHING` | 钓鱼控制 | **阻断** | `AD_IN_PROGRESS` | 是（新命令） | D-05 C：全部玩家新写命令阻断；已有钓鱼继续自动推进 |
| 2 | `STOP_FISHING` | 钓鱼控制 | **阻断** | `AD_IN_PROGRESS` | 是 | 同上 |
| 3 | `RESUME_FISHING` | 钓鱼控制 | **阻断** | `AD_IN_PROGRESS` | 是 | 同上 |
| 4 | `RESTORE_PREFERRED_BAIT` | 选择/补货 | **阻断** | `AD_IN_PROGRESS` | 是 | 选择/补货 |
| 5 | `CHANGE_SELECTION` | 选择 | **阻断** | `AD_IN_PROGRESS` | 是 | 选择/资产相关 |
| 6 | `CHANGE_REGION` | 选择 | **阻断** | `AD_IN_PROGRESS` | 是 | 同上 |
| 7 | `SET_POLICIES` | 策略 | **阻断** | `AD_IN_PROGRESS` | 是 | D-05 C 冻结玩家写操作 |
| 8 | `ALLOCATE` | 属性 | **阻断** | `AD_IN_PROGRESS` | 是 | D-12 / D-05 C |
| 9 | `RESET`（FREE/GOLD） | 属性/资产 | **阻断** | `AD_IN_PROGRESS` | 是 | 广告重置只经 `BEGIN_AD{RESET}` |
| 10 | `BUY` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 11 | `UNLOCK_REGION` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 12 | `EXPAND_WAREHOUSE` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 13 | `SET_FISH_LOCK` | 归属保护 | **阻断** | `AD_IN_PROGRESS` | 是 | D-05 C 冻结经济结果 |
| 14 | `SELL_FISH` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 15 | `BUY_TANK` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 16 | `EXPAND_TANK_SLOTS` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 17 | `UPGRADE_TANK` | 经济 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 18 | `MOVE_FISH` | 归属 | **阻断** | `AD_IN_PROGRESS` | 是 | — |
| 19 | `BEGIN_AD` | 广告 | **阻断** | `AD_IN_PROGRESS` | 是 | 单活动请求（D-04） |

> 终态（`REWARDED/FAILED/CANCELLED`）后，上述命令恢复正常准入。

## 3. 幂等重放与序号

- 同 `seq + requestHash` 的重放返回 `state.lastCommandReceipt`，**不推进时间、不重放、不返回 `AD_IN_PROGRESS`**；该检查先于活动窗口 gate（`application.ts:705-729`）。
- 旧 `seq` 返回 `STALE_COMMAND`；同 `seq` 不同 hash 返回 `COMMAND_CONFLICT`；跳号 `INVALID_ARGUMENT`。
- 新命令被活动窗口拒绝时：保留已合法推进状态、命令自身无资产变化、消费 seq、写拒绝回执。
- 拒绝不得清除活动请求、不得释放预留、不得改变配额。

## 4. 只读查询（不消费 seq、不阻断）

`read.*`（`commandMetadata/player/fishing/policies/inventory/fish/fishArchive/regions/offers/encyclopedia/records/recordHistory/achievements/discoveries/tanks/tankCatalog/reports/statistics/adOptions/adStatus/admission/equipmentCatalog`）全部允许；不得读取时钟、推进随机或触发奖励（17 §5）。

## 5. 生命周期间接入口

| 入口 | 活动窗口内 | 说明 |
|---|---|---|
| `tick()` | 允许 | 正常推进；广告超时由应用 `AdArbiter` 仲裁（D-17） |
| `onHide()` | 允许 | 创建离线会话；活动请求保留预留/状态 |
| `onShow()` | 允许 | 先完成离线补算/恢复，再处理广告回调/发奖（19 §8.2） |
| `recoverSave()` | 允许 | 按 BE-009 协议；恢复后先处理 COMPLETED 发奖 |
| `requestDelete()/confirmDelete()` | 允许 | 删除后旧请求随旧世代隔离；迟到回调忽略 |
| `startNewGame()` | 允许（DELETED 时） | 新世代无旧请求；旧回调按 epoch/requestId 拒绝 |

## 6. 内部自动路径（允许但必须遵守预留）

| 路径 | 活动窗口内 | 约束 |
|---|---|---|
| 自动钓鱼/自动结算 | 允许（已有钓鱼） | 不改玩家选择/策略 |
| 自动补货 | 允许 | `limit - stock - reservation` |
| 自动出售 | 允许 | 按当前策略；不新增玩家命令 |
| 事件/成就/鱼饵奖励 | 允许 | 尊重 `baitReservation` |
| 离线检查点/恢复 | 允许 | 按 BE-009 |
