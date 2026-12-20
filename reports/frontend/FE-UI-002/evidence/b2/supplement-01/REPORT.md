# FE-UI-002-B2-SUPPLEMENT-01 定点测试补证与报告勘误报告

> **范围与状态**：本报告仅记录 `FE-UI-002-B2-SUPPLEMENT-01` 授权范围内的四项定点补证与勘误（`B2-GAP-01`、`B2-GAP-02`、`B2-GAP-03`、`B2-OBS-01`）。未修改任何游戏源码、UI、美术资源、业务规则、公共契约、配置、依赖或既有证据；未重新构建游戏；未重跑整套微信试玩；原微信模拟器手工 `NOT_RUN` 项全部保持 `NOT_RUN`；不自行宣布 B2 正式验收通过。

---

## 1. 元信息与固定基线

| 项目 | 核验值 |
|---|---|
| 专项与任务 | `FE-UI-002-B2-SUPPLEMENT-01`（B2 定点测试补证及报告勘误） |
| 规范分支 | `dev/fe-ui-002`（未改动 `main`） |
| 远端 `origin/main` HEAD | `3845f911eab7eb7ee9e1163aa9ce63c12786900e` |
| **固定游戏源码候选（零改动）** | **`730ab2a518f823958b63da99888bd5cc35044550`** |
| 原 B2 交付基线 | `1f34f424ebc1018199f830c0b5ff70fc6434c73f` |
| 补证授权归档 HEAD | `e04f9639d552b4ff266386570a5916b9840a7c9f` |
| 补证接手登记 HEAD（`HANDOFF-B2-SUPPLEMENT-01`） | `266ca2f3ee2108803a09645ba2e50f8806dec85c` |
| **补证测试提交 HEAD（仅修改 B2 测试文件）** | **`16fded2af688f40bad4e6e63ec88967ef12fa211`** |
| 执行角色与选型 | 原 B2 实现者 `Gemini Neon High`（平台选型 `Gemini 4 Neon (High)`，宿主机 `DESKTOP-SU4QKI6`，会话 `3489611f-6faf-4811-9d0b-059ac0121f80`，额度经负责人确认可用、精确余额 `UNKNOWN`；非独审，综合独审仍 `UNASSIGNED`） |
| 锁定工具链 | Windows 10 · Node.js `v24.20.0` · TypeScript `5.9.3` · 既有 BE-009 冻结运行时 (`3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`) |
| 隔离工作区 | `<WORKTREE_ROOT>` |
| 实际执行命令 | `node tests/frontend/fe-ui-002/run-fe-ui-002-b2-tests.mjs` |
| 执行时间与结果 | `2026-12-20 23:04:28` – `23:04:32 Asia/Taipei` · **`EXIT_CODE=0`** · **`9/9 PASS`**（`0 fail`, `0 skipped`, `579.31 ms`） |
| 是否发现实际游戏缺陷 | **否（未发现游戏源码、UI 或引擎逻辑缺陷）** |

---

## 2. 逐项补证与勘误总览

| 编号 | 映射项 | 原问题 | 自动化补证结论 | 微信模拟器手工状态 | 关键断言位置（`tests/frontend/fe-ui-002/fe-ui-002-b2-gear-shop.test.ts`） |
|---|---|---|---|---|---|
| `B2-GAP-01` | `B2-04` | 原用例 6 含 `if` 条件保护，且 BE-009 默认 `onInsufficient='STOP'` 导致耗尽后暂停而跳过恢复断言 | **`PASS`**（独立真实引擎） | **`NOT_RUN`**（保持原状） | `L690–L726`（修复原用例 6，移除 `if`）、`L729–L840`（独立隔离档 `SAVE-GAP01` 强断言） |
| `B2-GAP-02` | `B2-06` | 原用例未在真实引擎逐档升至 `warehouse.2` 与 `slot.2` 最高档并覆盖全部越级/重复/到顶拒绝与三类概念区分 | **`PASS`**（独立真实引擎 + 真实 `ShopPanel`） | 鱼护 `warehouse.1` 实机 `PASS`；鱼护 `warehouse.2` 与鱼缸 `EXPAND_TANK_SLOTS` **`NOT_RUN`**（保持原状） | `L842–L983`（`SAVE-GAP02-WH` 鱼护 `0→1→2` 满档）、`L985–L1094`（`SAVE-GAP02-SLOT` 缸位 `0→1→2` 满档） |
| `B2-GAP-03` | `B2-07` | 原用例 4 仅对 `BtnBuyFive` 触发一次，随后触发 `shop.node` 根节点事件而非同一购买按钮，且为桩回执 | **`PASS`**（UI 桩派发 + 真实引擎结算严格分层） | 实机单次购买/拒绝 `PASS`；同按钮高并发连点压测由自动化覆盖 | `L421–L465`（UI 桩同按钮 3 次点击门禁）、`L1096–L1275`（`SAVE-GAP03-REAL` 真实 `ShopPanel` + 真实 BE-009 成功/拒绝/重试/内联快捷按钮） |
| `B2-OBS-01` | `B2-05` | 原报告描述为「买满 50 个后再次购买被拒」，实际原测试 `L572` 直接请求购买 `quantity: '60'` 返回 `STOCK_LIMIT` | **`PASS`**（仅报告勘误，无额外满库存实验） | **`NOT_RUN`**（保持原状） | 原测试 `L570–L575`（未改动）；勘误已追加至 `B2-REPORT.md` §9 与本报告 §6 |

---

## 3. `B2-GAP-01`（`B2-04`）首选鱼饵恢复补证详情

- **根因查明（真实引擎行为核实）**：只读核查 `packages/game-core/src/engine/state.ts` 与 `start.ts` 确认，BE-009 初始默认补给策略为 `replenish.onInsufficient = 'STOP'`（耗尽消耗饵时触发 `pauseReason = 'NO_BAIT'` 而非自动切换免费饵）。因此原用例 6 的 `if` 条件在未配置 `onInsufficient = 'FREE'` 时实际跳过，属于**测试前置与断言写法缺口，非游戏源码缺陷**。
- **补证实现（独立隔离档 `SAVE-GAP01`，`L729–L840`；并同步修复原用例 6 `L690–L726` 移除 `if`）**：
  - 全程运行于真实未改 BE-009 引擎（`createIsolatedDevGameApplication({ explicitDevAssembly: true })`），零改档、零改配置。
  - 若前置耗尽/回落条件未达到，硬断言（`L789–L794`）直接令测试失败，杜绝条件跳过。

| 步序 | 命令 / 推进 | 操作前金币 | 操作后金币 | `bait.consumable` 库存 | 实际生效 `selection.baitId` | `preferredBaitId` | 回执 / 错误码 |
|---:|---|---:|---:|---:|---|---|---|
| 0 | 初始化 `SAVE-GAP01` | — | `300` | `0` | `bait.free` | `bait.free` | READY |
| 1 | `SET_POLICIES` (`onInsufficient: 'FREE'`) | `300` | `300` | `0` | `bait.free` | `bait.free` | `ok: true` |
| 2 | `BUY offer.bait ×1` | `300` | `290` (`-10`) | `0 → 1` | `bait.free` | `bait.free` | `ok: true, goldDelta: '-10'` |
| 3 | `CHANGE_SELECTION` (`bait.consumable`) + `START_FISHING` | `290` | `290` | `1`（开钓消耗） | `bait.consumable` | `bait.consumable` | `ok: true` |
| 4 | 合法推进 `2` ticks（`3000 ms`）自然捕获 1 鱼并触及新抛竿回落 | `290` | `340`（`+50` 合法成就 `achievement.catch1`） | **`0`**（强断言） | **`bait.free`**（强断言自动回落） | **`bait.consumable`**（强断言保留） | 合法自然结算 |
| 5 | `RESTORE_PREFERRED_BAIT`（0 库存恢复） | `340` | `340`（`0` 扣款） | `0`（不变） | `bait.free` | `bait.consumable` | **`ok: false, NO_BAIT`** |
| 6 | `BUY offer.bait ×2`（合法补货） | `340` | `320` (`-20`) | `0 → 2` | `bait.free` | `bait.consumable` | `ok: true, goldDelta: '-20'` |
| 7 | `RESTORE_PREFERRED_BAIT`（补货后恢复） | `320` | `320`（`0` 额外扣款） | `2 → 1`（活跃垂钓立即重抛消耗 1 个） | **`bait.consumable`**（强断言） | `bait.consumable` | **`ok: true`** |

- **结论**：`B2-GAP-01` 自动化真实验证 **`PASS`**；原微信模拟器手工实测状态继续保持 **`NOT_RUN`**。

---

## 4. `B2-GAP-02`（`B2-06`）鱼护与鱼缸槽位逐档扩容补证详情

- **真实配置依据**（`DevConfigFixture.ts` 经 `validateConfig(..., 'RELEASE')` 核验）：
  - 鱼护：`warehouse.0`（初始 8 格，0 金）→ `warehouse.1`（25 格，100 金）→ `warehouse.2`（最高档 60 格，250 金）。
  - 鱼缸槽位：`slot.0`（初始 1 槽，0 金）→ `slot.1`（2 槽，100 金）→ `slot.2`（最高档 3 槽，220 金）。
- **合法资金来源**：在两个完全隔离的新档（`SAVE-GAP02-WH`、`SAVE-GAP02-SLOT`）内，通过合法 `START_FISHING` → 有限推进时钟 → `SELL_FISH`（售出 6 条合法鱼获 + 合法成就奖励）使余额自然达到 `671 金`，后调用 `STOP_FISHING` 静止余额；零改档、零篡改金币、零猜测未公开档位（绝不虚构 `warehouse.3` / `slot.3`）。

### 4.1 鱼护扩容逐档账目（`SAVE-GAP02-WH`，`L890–L983`）

| 步序 | 命令 | 目标 `tierId` | 操作前金币 | 操作后金币 | 容量变化 | 回执 / 错误码 |
|---:|---|---|---:|---:|---|---|
| 0 | 合法垂钓售鱼备资（售出 6 鱼）后停钓 | `warehouse.0` | `300` | `671` | `8` | 初始档位确认 |
| 1 | 越级请求 `EXPAND_WAREHOUSE` | `warehouse.2` | `671` | `671` (`0`) | `8`（不变） | `ok: false, NOT_NEXT_TIER` |
| 2 | 重复初始档 `EXPAND_WAREHOUSE` | `warehouse.0` | `671` | `671` (`0`) | `8`（不变） | `ok: false, NOT_NEXT_TIER` |
| 3 | 第 1 档扩容 `EXPAND_WAREHOUSE` | `warehouse.1` | `671` | `571` (`-100`) | **`8 → 25`** | `ok: true, goldDelta: '-100', objectIds: ['warehouse.1']` |
| 4 | 重复已达档 `EXPAND_WAREHOUSE` | `warehouse.1` | `571` | `571` (`0`) | `25`（不变） | `ok: false, NOT_NEXT_TIER` |
| 5 | 第 2 档扩容（最高档）`EXPAND_WAREHOUSE` | `warehouse.2` | `571` | `321` (`-250`) | **`25 → 60`** | `ok: true, goldDelta: '-250', objectIds: ['warehouse.2']` |
| 6 | 到顶再请求 `warehouse.2` 及回退 `warehouse.1` | `warehouse.2` / `warehouse.1` | `321` | `321` (`0`) | `60`（不变） | 均 `ok: false, NOT_NEXT_TIER`；真实 `ShopPanel` 之 `BtnExpandWh.interactable === false`（`resolveNextWarehouseTier('warehouse.2') === null`） |

### 4.2 鱼缸槽位扩容逐档账目与三类状态区分（`SAVE-GAP02-SLOT`，`L985–L1094`）

本用例将真实 `ShopPanel` 挂载至真实 `bundle.controller`，严格区分：
- **UI 推导下一档位**：`resolveNextSlotTier(tanks.length, confirmedSlotTierId)` 及由回执 `reply.objectIds` 确认的 `confirmedSlotTierId`；
- **实际已建鱼缸数**：`state.tanks.length`（仅在执行 `BUY_TANK` 实际购买鱼缸后增加）；
- **引擎实际解锁槽位数**：`slot.0 = 1`、`slot.1 = 2`、`slot.2 = 3`（通过真实 `BUY_TANK` 槽位边界探测验证越界必返 `NO_TANK_SLOT`、零扣款）。

| 步序 | 操作路径与命令 | 目标 | 操作前金币 | 操作后金币 | 实际已建缸数 (`tanks.length`) | 引擎解锁槽位 | UI 推导/确认档位 | 回执 / 错误码 |
|---:|---|---|---:|---:|---:|---:|---|---|
| 0 | 合法垂钓售鱼备资（售出 6 鱼）后停钓 | 初始 `slot.0` | `300` | `671` | `0` | `1` | `next='slot.1'`, `confirmed=null` | 初始确认 |
| 1 | 引擎槽位探针 `BUY_TANK` (`slot: 2`) | 槽位 2 | `671` | `671` (`0`) | `0` | `1` | `confirmed=null` | `ok: false, NO_TANK_SLOT`（证实现仅 1 槽） |
| 2 | 越级 `slot.2` / 重复 `slot.0` `EXPAND_TANK_SLOTS` | `slot.2` / `slot.0` | `671` | `671` (`0`) | `0` | `1` | `confirmed=null` | 均 `ok: false, NOT_NEXT_TIER` |
| 3 | **真实 `ShopPanel` 点击 `BtnExpandSlot`** → `EXPAND_TANK_SLOTS` | `slot.1` | `671` | `571` (`-100`) | **`0`**（未建缸！） | **`2`** | `confirmed='slot.1'`, `next='slot.2'` | `ok: true, goldDelta: '-100', objectIds: ['slot.1']` |
| 4 | 重复已达档 `EXPAND_TANK_SLOTS` | `slot.1` | `571` | `571` (`0`) | `0` | `2` | `confirmed='slot.1'` | `ok: false, NOT_NEXT_TIER` |
| 5 | 探针 `BUY_TANK` (`slot: 2` 成功；`slot: 3` 拒绝) | 槽位 2 / 3 | `571` | `541` (`-30` / `0`) | `0 → 1` | `2` | `confirmed='slot.1'` | `slot:2` `ok: true`；`slot:3` `NO_TANK_SLOT`（证实现严格为 2 槽） |
| 6 | **真实 `ShopPanel` 点击 `BtnExpandSlot`** → `EXPAND_TANK_SLOTS` | `slot.2`（最高档） | `541` | `321` (`-220`) | `1` | **`3`** | `confirmed='slot.2'`, `BtnExpandSlot.interactable=false` | `ok: true, goldDelta: '-220', objectIds: ['slot.2']` |
| 7 | 探针 `BUY_TANK` (`slot: 3` 成功；`slot: 4` 拒绝) | 槽位 3 / 4 | `321` | `291` (`-30` / `0`) | `1 → 2` | `3` | `confirmed='slot.2'` | `slot:3` `ok: true`；`slot:4` `NO_TANK_SLOT`（证实现严格为 3 槽且已建 2 缸 != 3 槽） |
| 8 | 到顶再请求 `slot.2` 及回退 `slot.1` `EXPAND_TANK_SLOTS` | `slot.2` / `slot.1` | `291` | `291` (`0`) | `2` | `3` | `confirmed='slot.2'`, 按钮禁用 | 均 `ok: false, NOT_NEXT_TIER` |

- **结论**：`B2-GAP-02` 自动化真实验证 **`PASS`**；原微信模拟器手工 `EXPAND_WAREHOUSE (warehouse.1)` 保持实机 `PASS`，`warehouse.2` 与 `EXPAND_TANK_SLOTS` 微信模拟器手工实测保持 **`NOT_RUN`**。

---

## 5. `B2-GAP-03`（`B2-07`）真实 `ShopPanel` 购买按钮连续点击补证详情

严格区分两层证据（桩回执仅证 UI 派发门禁，不冒充真实引擎资产结算）：

### 5.1 第一层：UI 桩派发门禁（`L421–L465`，不证明引擎结算）
- **实测路径**：真实 `ShopPanel` 挂接可控延迟桩，在首笔 `BUY` 回执未返回前，向**同一个 `BtnBuyFive` 节点**连续触发 **3 次** `Button.EventType.CLICK`（计数器 `stubBuyButtonInputs = 3`），并中途切换分类至 `BtnShopCatGear` 及点击 `BtnBuyOne`。
- **断言结果**：首次点击后 `BtnBuyFive.interactable` 立即置 `false`；总计 3 次同按钮输入 + 1 次跨分类点击仅派发 **1 次** `BUY`（`{ type: 'BUY', offerId: 'offer.bait', quantity: '5' }`）；桩回执返回后按钮解锁，切回 `ALL` 再次点击正常派发第 2 笔 `BUY`。

### 5.2 第二层：真实未改 BE-009 引擎资产结算（独立隔离档 `SAVE-GAP03-REAL`，`L1096–L1275`）
- **架构**：真实 `ShopPanel` 通过透明异步门闸代理连接真实未改 `bundle.controller`——每笔派发均由真实 BE-009 引擎执行结算，仅允许测试在回执返回前向同一个购买按钮发送真实第 2 次点击。

| 场景 | 目标购买按钮 | 实际按钮输入次数 | 实际派发 `BUY` 次数 | 派发载荷 | 引擎前状态 | 引擎后状态 | 结论 |
|---|---|---:|---:|---|---|---|---|
| 成功连点 + 切分类防串单 | `BtnBuyFive`（+ 中途切 `BtnShopCatGear` 点 `BtnBuyOne`） | **`2`**（同按钮） | **`1`** | `{ offerId: 'offer.bait', quantity: '5' }` | `300 金`, 红虫 `0` | **`250 金` (`-50`), 红虫 `5`** | 单次扣款发货；无串单；结束后解锁重试 `BtnBuyOne` (`250→240`, 库存 `5→6`) |
| 拒绝连点（余额不足） | `BtnBuyOne`（余额经合法扩容 `warehouse.1 -100`、`slot.1 -100` 降至 `40 金`，购 `offer.reusable` 45 金） | **`2`**（同按钮） | **`1`** | `{ offerId: 'offer.reusable', quantity: '1' }` | `40 金`, `reusableOwned=false` | **`40 金` (`0`), `reusableOwned=false`** | 真实返回 `INSUFFICIENT_GOLD`，零扣款、零发货；结束后解锁可重试 |
| 卡片内联快捷按钮连点 | `ShopQuickBuyOne_0`（拒绝解锁后的重试） | **`2`**（同按钮） | **`1`** | `{ offerId: 'offer.bait', quantity: '1' }` | `40 金`, 红虫 `6` | **`30 金` (`-10`), 红虫 `7`** | 单次扣款发货，真实结算闭合 |

- **结论**：`B2-GAP-03` 自动化真实验证（UI 桩派发 + 真实 BE-009 结算双层）**`PASS`**。

---

## 6. `B2-OBS-01`（`B2-05`）库存上限报告勘误

- **勘误定位**：原 `B2-REPORT.md` §5 边界说明表与 §6 `B2-05` 中关于自动化测试验证「买满 50 个后的 `STOCK_LIMIT` 拒绝」的表述存在偏差。
- **实际历史测试事实**（`tests/frontend/fe-ui-002/fe-ui-002-b2-gear-shop.test.ts` 原 `L537` / 现 `L572–L574`）：
  - 该用例未先买满 50 个鱼饵，而是直接派发单笔超上限请求 `{ type: 'BUY', offerId: 'offer.bait', quantity: '60' }`（配置上限 `baitStockLimit = '50'`），引擎返回 `{ ok: false, error: { code: 'STOCK_LIMIT' } }`，操作前后金币余额完全不变。
- **处理方式**：按 `FE-UI-002-B2-SUPPLEMENT-01` 仅作如实勘误追加至 `B2-REPORT.md` §9，保留原文及历史可追溯性，不额外增加满库存实验；微信模拟器手工 `STOCK_LIMIT` 验证继续保持 **`NOT_RUN`**。

---

## 7. 原始脱敏日志与证据指纹清单

- **脱敏原始日志**：[b2-supplement-01-test-run.txt](b2-supplement-01-test-run.txt)（仅将本机工作区绝对路径替换为 `<WORKTREE_ROOT>`，无 AppID、无凭证、无个人路径、无真实存档；因仓库 `.gitignore` 忽略 `*.log`，故采用 `.txt` 扩展名入库以确保远端可直接读回）。

| 文件路径（相对仓库根） | 大小 (B) | SHA-256 |
|---|---:|---|
| `tests/frontend/fe-ui-002/fe-ui-002-b2-gear-shop.test.ts`（`16fded2a`） | 50,021 | `55A80BCA7C79C1E807FC23495C474E868B7792CBF5BC9223A7B39AABC6F6ECB0` |
| `reports/frontend/FE-UI-002/evidence/b2/supplement-01/b2-supplement-01-test-run.txt` | 3,741 | `F5975311867696C5CFFA1C238BABEC8D40E4BCF2F7388C72C0E3E56DCC36222E` |

### 零越界与停止声明

- 相对原 B2 交付基线 `1f34f424ebc1018199f830c0b5ff70fc6434c73f`，本轮所有改动严格限于封闭白名单（`tests/frontend/fe-ui-002/fe-ui-002-b2-gear-shop.test.ts`、`reports/frontend/FE-UI-002/TASK.md`、`reports/frontend/FE-UI-002/B2-REPORT.md`、`reports/frontend/FE-UI-002/evidence/b2/supplement-01/`），游戏源码（固定候选 `730ab2a518f823958b63da99888bd5cc35044550`）、UI、美术、业务规则、公共契约、配置、构建脚本与旧证据均为 **0 修改**。
- 交付后立即停止，等待主控预审复核及项目负责人裁决。
