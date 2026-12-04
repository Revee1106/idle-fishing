# FE-002 界面结构与交互流说明（UI_FLOW）

## 1. 竖屏外壳与安全区布局

- **设计基准**：`720 x 1280` 竖屏，由既有 `ViewportSafeArea.ts`（`computeCanvasSafeTransform`）基于真实屏幕可见区域与刘海安全区计算等比适配，保证全部操作按钮高度 ≥ 48px 且始终处于可点击安全区内。
- **三段式外壳结构**（`MainGameShellView.ts`）：
  1. **顶部状态栏**：应用标题与模式标识（正式模式展示 `[正式模式 · 已阻断]`；开发隔离入口展示 `[DEV 隔离装配 · 真引擎]`）、等级/金币/运行态/存储状态、逻辑版本 `rev` / 下一序号 `seq` / 当前路由 / 订阅更新计数。
  2. **中部内容容器**：受 `ShellRouter` 驱动，仅挂载当前激活页签的面板，切页不停止、不重置应用级钓鱼状态机与 `GameForegroundTicker`。
  3. **底部双排导航栏（10 个入口）**：
     - 上排：`垂钓 (home)`、`装备/地区 (gear)`、`属性 (stats)`、`商店 (shop)`、`仓库 (warehouse)`
     - 下排：`水族馆 (aquarium)`、`策略 (policies)`、`图鉴/纪录 (collection)`、`广告 (ads)`、`存档/报告 (reports / recovery / deleted)`
  4. **全局模态确认弹层**（`ConfirmDialog.ts`）：统一承接不可逆/高风险操作（受保护鱼出售二次确认、删档二次确认、受控损坏标记恢复确认与状态漂移重确认）。

---

## 2. 应用运行态路由与门禁流转

```mermaid
flowchart TD
    Boot["应用启动 (FormalGameBootEntry / Fe002DevBootEntry)"] --> CheckProd{"是否正式入口且缺少正式内容/BE-009?"}
    CheckProd -- 是 --> ProdBlocked["PRODUCTION_UNBOUND 安全阻断页\n(不回退 MemorySave/FakeAd/Fixture)"]
    CheckProd -- 否 --> Init["共享 app.initialize()"]
    Init --> RunState{"RunState + Persistence"}
    RunState -- "RUNNING + READY" --> Home["垂钓主界面 (home) 及 10 模块导航"]
    RunState -- "FROZEN (任意冻结原因)" --> Recovery["存档恢复页 (recovery)\n禁用全部业务资产命令"]
    RunState -- "DELETED" --> Deleted["已删除页 (deleted)\n仅允许显式点击「开始新游戏」"]
    RunState -- "OFFLINE_SETTLING / MIGRATING / RECOVERING" --> Settling["状态提示横幅\n暂停前台 ticker 与业务命令"]
    RunState -- "ERROR" --> ErrorView["错误阻断页\n展示真实 ErrorCode，不伪造 RUNNING"]
    Recovery -- "标准恢复 / 受控损坏标记恢复成功" --> Home
    Deleted -- "startNewGame() 成功" --> Home
```

---

## 3. 核心业务交互流

### 3.1 钓鱼主闭环（`home`）
1. 进入 `home` 读取 `player` / `fishing` / `inventory` / `regions` / `policies` / `adOptions` / `lifetimeStats`。
2. 点击 **开始垂钓** → `dispatch({ seq, expectedRevision, command: { type: 'START_FISHING' } })`。
3. 成功后由唯一应用级 `GameForegroundTicker` 在前台 + `RUNNING` + `READY` 状态下定期调用 `app.tick(deltaMs)`。
4. 收到 `STATE_CHANGED` / `NOTICE_PUBLISHED` 订阅后，通过 `ReadApi` 刷新公开阶段（`IDLE` / `WAITING` / `FIGHTING` / `PAUSED` 等）、公开进度与 `encounterKey`，严禁展示 `PlannedFish`、`FightPlan`、计划鱼重、隐藏体色、捕获概率或保底计数。
5. 切页至装备/商店/仓库等其他页签时，前台 ticker 持续驱动垂钓不中断；切入后台（`onHide`）立即暂停前台 ticker 并转发 `app.onHide()`；切回前台转发 `app.onShow()`。
6. 发生暂停（如 `WAREHOUSE_FULL`、`BAIT_DEPLETED`、`PENDING_FISH`）时，主界面展示后端权威 `pauseReason` 与对应快捷入口（仓库/恢复首选鱼饵/继续垂钓）。

### 3.2 装备、属性与商店（`gear` / `stats` / `shop`）
- **装备/地区**：玩家调整草稿（竿/线/饵/地区/钓位）→ 前端实时调用 `read.admission(draft)` 展示真实阻断原因（如 `CAST_TOO_FAR`、`DEPTH_TOO_DEEP`、`LINE_TOO_SHORT`）→ 点击应用配置后通过 `SELECT_GEAR` / `SELECT_POSITION` / `SELECT_REGION` / `UNLOCK_REGION` 提交；若后端拒绝则展示原因且**不自动替换为其他合法目标**。
- **属性**：展示未分配点与生效属性，通过 `ALLOCATE_STATS` 提交；重置页展示后端返回的免费/金币/广告可用性与费用，广告重置在无真实 `AdCoordinator` 时真实受阻。
- **商店**：直接基于 `read.offers()` 渲染价格、资格、拥有态与可负担态，点击购买发送 `BUY`，所有失败码（`ALREADY_OWNED`、`INSUFFICIENT_GOLD`、`STOCK_LIMIT`）直接映射中文反馈且绝不乐观扣减金币。

### 3.3 仓库、待处理鱼、水族馆与策略（`warehouse` / `aquarium` / `policies`）
- **仓库**：`read.fish(filter, cursor)` 原样传递后端不透明 `cursor`；若翻页期间收到 `STALE_REVISION`，自动重置回首页并提示刷新。选中鱼获可查看 `fishArchive(fishId)`、切换 `SET_FISH_LOCK`、移入鱼缸或发起 `SELL_FISH`；若返回 `FISH_PROTECTED`，通过 `ConfirmDialog` 由玩家显式二次确认后携带 `confirmProtected: true` 重提。存在 `pendingFish` 时优先提供「移入仓库 (`CLAIM_PENDING_FISH`)」与「出售待处理鱼 (`SELL_PENDING_FISH`)」。
- **水族馆**：展示已拥鱼缸、水体类型、容量占用与目录，支持 `BUY_TANK`、`UPGRADE_TANK`、`EXPAND_AQUARIUM_SLOTS`、`MOVE_FISH`。
- **策略**：草稿区与生效策略对照展示，支持保留/出售规则、溢出策略、自动补货开关与预留金币，通过 `SET_POLICIES` 原子提交。

### 3.4 收藏、广告与存档/报告（`collection` / `ads` / `reports`）
- **图鉴/纪录/成就/发现/统计**：4 子页签纯只读展示，严格尊重后端白名单（隐藏鱼种、隐藏地区、未拥特殊竿、未完成隐藏成就及复杂成就细项不泄露）。
- **广告**：展示全部 5 类广告的 `adOptions` 资格与奖励预览（兼容可选字段缺失），在 BE-010 接入前全量真实显示 `AD_UNAVAILABLE`；若处于开发隔离 `FakeAdCoordinator` 模式，仅演示协议交接且明确声明不发奖。
- **存档/报告**：展示持久化状态、冻结原因、已确认 revision 下限；支持标准恢复、带确认令牌与状态漂移重确认的受控损坏标记恢复、两步确认删档（`requestDelete -> confirmDelete`）、仅 `DELETED` 可点的 `startNewGame`，以及分页只读离线报告（查看与关闭均不修改金币或资产）。
