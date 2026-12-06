# BE-010-PRE · 广告请求与普通命令准入矩阵

- 命令全集：`packages/contracts/src/index.ts:125-131`（19 条）。
- 活动窗口定义：**【建议】** `ads.request.status ∈ {CREATED, SHOWING, COMPLETED}`；终态 `REWARDED/FAILED/CANCELLED` 不阻断普通命令。
- 准入语义：业务拒绝发生在正常参数/序号/推进校验之后，**消费 seq 并持久化拒绝回执**（17 §1）；参数/运行态等入队前拒绝不消费 seq。
- 标注：**【批准】** 来自 19 §8.1/§8.3、17、18；**【建议】** 待裁决（`DESIGN_DECISIONS_REQUIRED.md` D-04/D-05）。

## 1. 总体规则

- 允许：只读查询（无 seq、无副作用）、`tick`/时间推进、自动钓鱼与结算、`onHide/onShow` 生命周期、内部广告回调。
- 阻断：**会直接改变金币/库存/归属/属性**的玩家命令；第二个 `BEGIN_AD`。
- 不阻断但需保持预留：自动补货、自动出售、离线检查点、成就/事件/鱼饵奖励等**内部**入库路径必须尊重 `baitReservation`（见 `AD_REWARD_AND_RESERVATION_SPEC.md` §5）。

## 2. 逐条命令准入

| # | Command | 类别 | CREATED/SHOWING | COMPLETED | 返回 | 消费 seq | 资产影响 | 依据/备注 |
|---|---|---|---|---|---|---|---|---|
| 1 | `START_FISHING` | 钓鱼控制 | **【建议】允许** | 允许 | 正常 | 是 | 可能内部自动补货（需尊重预留） | 19 §8.1"允许正常钓鱼"；若负责人要求严格"无资产"，需改为阻断（D-05） |
| 2 | `STOP_FISHING` | 钓鱼控制 | 允许 | 允许 | 正常 | 是 | 无直接资产；取消不退饵 | 不改变经济资产 |
| 3 | `RESUME_FISHING` | 钓鱼控制 | 允许 | 允许 | 正常 | 是 | 无直接资产 | 同上 |
| 4 | `RESTORE_PREFERRED_BAIT` | 选择/补货 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 可能补货/换饵 | 选择变化可能触发资产 |
| 5 | `CHANGE_SELECTION` | 选择 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 可能取消尝试/补货 | 选择变化，资产相关 |
| 6 | `CHANGE_REGION` | 选择 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 可能取消尝试/补货 | 同上 |
| 7 | `SET_POLICIES` | 策略 | **【建议】允许** | 允许 | 正常 | 是 | 无即时资产；影响后续自动处置 | 非资产命令；若负责人要求冻结经济行为可阻断（D-05） |
| 8 | `ALLOCATE` | 属性 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 改变属性 | 19 §8.1/§8.3（RESET 播放期间禁止改变属性） |
| 9 | `RESET`（FREE/GOLD） | 属性/资产 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 改变属性；GOLD 扣金币 | 广告重置只经 `BEGIN_AD{RESET}` |
| 10 | `BUY` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 扣金币/加库存/购装备 | 典型资产命令 |
| 11 | `UNLOCK_REGION` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 扣金币/解锁 | — |
| 12 | `EXPAND_WAREHOUSE` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 扣金币/扩容量 | — |
| 13 | `SET_FISH_LOCK` | 归属保护 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 改变保护标记（影响自动出售结果） | 建议阻断以冻结经济结果（D-05）；若批准为"非资产"可放行 |
| 14 | `SELL_FISH` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 加金币/删持有 | 典型资产命令 |
| 15 | `BUY_TANK` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 扣金币/分配坦克 | 分配对象序号，资产相关 |
| 16 | `EXPAND_TANK_SLOTS` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 扣金币/扩容 | — |
| 17 | `UPGRADE_TANK` | 经济 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 扣金币/改 typeId | — |
| 18 | `MOVE_FISH` | 归属 | **阻断** | 阻断 | `AD_IN_PROGRESS` | 是 | 改归属 | 改变持有/鱼缸占用 |
| 19 | `BEGIN_AD` | 广告 | **阻断** | **阻断** | `AD_IN_PROGRESS` | 是 | 无 | 19 §8.1"无 active request"；COMPLETED 纳入活动窗口为**【建议】** |

## 3. 只读查询（不消费 seq、不阻断）

`read.*`（`commandMetadata/player/fishing/policies/inventory/fish/fishArchive/regions/offers/encyclopedia/records/recordHistory/achievements/discoveries/tanks/tankCatalog/reports/statistics/adOptions/adStatus/admission/equipmentCatalog`）在活动窗口内全部允许；不得读取时钟、推进随机或触发奖励（17 §5）。

## 4. 生命周期间接入口

| 入口 | 活动窗口内 | 说明 |
|---|---|---|
| `tick()` | 允许 | 正常推进；可触发广告超时事件（需与成功回调仲裁，D03.3） |
| `onHide()` | 允许 | 创建离线会话；活动请求保留预留/状态 |
| `onShow()` | 允许 | 先完成离线补算/恢复，再处理广告回调/发奖（19 §8.2） |
| `recoverSave()` | 允许 | 按 BE-009 协议；恢复后先处理 COMPLETED 发奖 |
| `requestDelete()/confirmDelete()` | 允许 | 删除后旧请求随旧世代隔离；迟到回调忽略 |
| `startNewGame()` | 允许（DELETED 时） | 新世代无旧请求；旧回调按 epoch/requestId 拒绝 |

## 5. 拒绝回执与幂等

- `AD_IN_PROGRESS` 是正常业务拒绝：保留合法推进状态，命令自身无资产变化，写拒绝回执并消费 seq（17 §1）。
- 同 seq+hash 重放返回已存回执（`application.ts:708-728`），不会重复执行。
- 拒绝不得清除活动请求、不得释放预留、不得改变配额。
