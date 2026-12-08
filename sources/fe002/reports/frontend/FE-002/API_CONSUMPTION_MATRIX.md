# FE-002 接口消费矩阵（API_CONSUMPTION_MATRIX）

## 1. 逐项业务接口消费总表

| UI 页面 / 功能 | 消费的 ReadApi 查询 | 消费的正式写命令 / 生命周期接口 | 实际交互路径 | 已执行测试 | 当前限制 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **正式启动门禁** (`MainGame.scene`) | `runState`, `persistence`, `commandMetadata` | `initialize`, `assembleProductionApplication` | 启动校验缺失正式内容/真实持久化 → 安全阻断展示缺失列表 | A01～A04、Chrome `fe002_web_prod_fail_closed_no_dev_fallback` | 正式内容（ISS-005）与 BE-009 未交付前保持 `PRODUCTION_UNBOUND` |
| **垂钓主界面** (`home`) | `player`, `fishing`, `inventory`, `regions`, `policies`, `adOptions`, `adStatus`, `lifetimeStats`, `commandMetadata` | `START_FISHING`, `STOP_FISHING`, `RESUME_FISHING`, `RESTORE_PREFERRED_BAIT`, `tick`, `onShow`, `onHide` | 开始垂钓 → 前台单 ticker 驱动真实推进 → 真实结算更新等级/经验/金币/仓库 → 停止/继续垂钓 | A07、B01、B02、B11、Chrome `fe002_web_dev_real_fishing_loop` | 严禁展示 `PlannedFish`/`FightPlan`/隐藏概率；离线补算待 BE-009 |
| **装备与钓位** (`gear`) | `fishing`, `inventory`, `equipmentCatalog`, `regions`, `admission(draft)` | `SELECT_GEAR`, `SELECT_POSITION`, `SELECT_REGION`, `UNLOCK_REGION`, `RESTORE_PREFERRED_BAIT` | 编辑草稿 → 实时查询 `admission` → 解锁/应用配置；非法配置直接拒绝且不自动替换目标 | B03、B08、Chrome `fe002_web_dev_gear_unlock_region` | 隐藏地区与未拥有特殊竿遵循白名单隐藏 |
| **属性成长** (`stats`) | `player`, `adOptions` | `ALLOCATE_STATS`, `RESET_STATS` (`FREE` / `GOLD` / `AD`) | 选择属性加点提交 → 查看生效属性与免费/金币重置费 → 执行免费或金币重置 | B04、Chrome `fe002_web_dev_stats_allocate` | 广告重置（`AD`）在 BE-010 接入前受 `AD_UNAVAILABLE` 阻断 |
| **商店** (`shop`) | `offers`, `player`, `inventory` | `BUY` | 浏览 `offers` 价格/资格/拥有态/可负担态 → 选定商品点击购买 → 展示金币变动与拒绝原因 | B05、Chrome `fe002_web_dev_shop_buy` | 仅在开发隔离配置下测通，待正式商品表（ISS-005） |
| **仓库与待处理鱼** (`warehouse`) | `inventory`, `fishing.pendingFish`, `fish(filter, cursor)`, `fishArchive(fishId)` | `CLAIM_PENDING_FISH`, `SELL_PENDING_FISH`, `SET_FISH_LOCK`, `SELL_FISH`（含 `confirmProtected`）, `MOVE_FISH`, `EXPAND_WAREHOUSE` | 筛选/分页浏览（透传不透明 `cursor`，`STALE_REVISION` 归首页）→ 查看档案 → 锁定/解锁 → 受保护鱼触发二次确认出售 → 处理 `PENDING` 鱼获与扩容 | B06、Chrome `fe002_web_dev_warehouse_lock_and_protect` | 批量多选 UI 简化为当前选中项与待处理项操作 |
| **水族馆** (`aquarium`) | `aquarium`, `inventory`, `player` | `BUY_TANK`, `UPGRADE_TANK`, `EXPAND_AQUARIUM_SLOTS`, `MOVE_FISH` | 浏览可购鱼缸与已拥鱼缸/槽位/水体兼容性 → 购买/升级/扩容 → 移入/移出展示鱼 | B07、Chrome `fe002_web_dev_aquarium_buy_and_move` | 水族馆可视化暂为 Code First 列表表现 |
| **策略与自动补货** (`policies`) | `policies`, `inventory` | `SET_POLICIES` | 编辑保留/出售规则、满仓溢出策略（`STOP`/`SELL_NEW`/`SMART_SELL`）、自动补货参数 → 整体提交 | B08、Chrome `fe002_web_dev_policies_submit` | 待正式内容配置上线后补充更多规则模板预设 |
| **图鉴、纪录、成就、发现与统计** (`collection`) | `encyclopedia`, `records`, `recordHistory`, `achievements`, `discoveries`, `lifetimeStats` | 只读查询 + 分页切换 | 切换 4 个只读子页签，浏览发现状态/剪影/纪录历史/成就进度/生涯统计 | B08、Chrome `fe002_web_dev_collection_hidden_whitelist` | 严格隐藏未发现隐藏鱼与未完成隐藏成就 |
| **广告权益** (`ads`) | `adOptions`, `adStatus`, `player` | `BEGIN_AD`（仅交接校验） | 查看全部 5 类广告资格、冷却与奖励预览 → 无 `AdCoordinator` 时真实返回 `AD_UNAVAILABLE` | B12、Chrome `fe002_web_dev_ads_unavailable` | 真实发奖由 BE-010 承接，不伪造 `REWARDED` |
| **存档状态、恢复、删除与离线报告** (`reports` / `recovery` / `deleted`) | `runState`, `persistence`, `reports(cursor)` | `recover` (`STANDARD` / `CONFIRM_CORRUPT_MARKER`), `deleteAccount`（两步确认）, `startNewGame` | 冻结态展示原因与恢复按钮 → 标准恢复或带确认令牌的损坏标记恢复 → 二次确认删档进入 `DELETED` → 显式新开；只读浏览离线报告 | FE-001 32/32、B10、B12、Chrome `fe002_web_dev_reports_readonly` & `fe002_web_dev_frozen_recover_delete_newgame` | 真实三槽磁盘持久化与离线补算待 BE-009；`FROZEN` 下删档受 BE-008 H02 约束 |

---

## 2. 六类能力显式分类清单（按任务书第 16 节要求）

1. **已接入正式 BE-008 业务引擎并在真实 Cocos Web 中跑通的能力**：
   - 真实 `createProductionFishingEngine()` + `createGameApplication()` 初始化、事件订阅（4 类事件）与 `commandMetadata()` 驱动的串行命令提交。
   - 钓鱼完整状态机推进与真实结算（`START_FISHING` / `STOP_FISHING` / `RESUME_FISHING` / `RESTORE_PREFERRED_BAIT`）。
   - 装备与钓位切换、地区解锁与实时 `admission` 准入校验。
   - 属性点分配与免费/金币重置（`ALLOCATE_STATS` / `RESET_STATS`）。
   - 商店购买（`BUY`）及仓库/鱼缸槽位扩容。
   - 仓库分页与不透明游标、`STALE_REVISION` 归首页、鱼获档案、手动锁定、`FISH_PROTECTED` 二次确认出售、待处理鱼 `PENDING` 处理。
   - 水族馆买缸、升级、移鱼与水体兼容校验。
   - 自动策略与自动补货设置（`SET_POLICIES`）。
   - 图鉴、纪录、纪录历史、成就、发现与生涯统计及隐藏信息白名单保护。
   - 持久化冻结门禁、`STANDARD` 恢复、受控损坏标记恢复（含漂移重确认）、两步删档、`DELETED -> startNewGame`。
   - 5 类广告的 `adOptions`/`adStatus` 展示与真实 `AD_UNAVAILABLE` 阻断。
   - 正式发行入口（`MainGame.scene`）在缺少正式内容与持久化时的 `PRODUCTION_UNBOUND` 安全阻断。

2. **仅使用隔离开发端口（MemorySave / DevConfigFixture / Controlled OfflineReport / 可选 FakeAdCoordinator）验证的能力**：
   - 上述所有在 `Fe002Dev.scene` 及 Category B 测试中运行的存档提交、故障注入（`SAVE_UNCERTAIN` / `TX_STATE_CORRUPT`）、离线报告只读展示、与 `FakeAdCoordinator` 交接测试（默认关闭，不发奖）。

3. **受 BE-009 阻塞的能力**：
   - 真实三槽 `SaveRepository`（IndexedDB / WeChatFS 落盘与跨重开恢复）。
   - 真实离线时长结算编排（`OFFLINE_SETTLING` 实际产出新的 `OfflineReport`）。
   - `FROZEN` 态下删档（H02）的真实落盘全链路复验。

4. **受 BE-010 阻塞的能力**：
   - 全部 5 类激励视频广告的真实发奖事务（`REWARDED`）。
   - 广告重置属性实际返还与微信真机激励视频广告位（ISS-001）。

5. **受正式内容 / 美术待定（ISS-005）阻塞的能力**：
   - 正式发行入口 `MainGame.scene` 解除 `PRODUCTION_UNBOUND` 阻断进入正式可玩态。
   - 最终美术插画、鱼种立绘、字体与正式数值体验平衡。

6. **当前环境未执行真机验证的能力（NOT_RUN）**：
   - 微信开发者工具运行态验证。
   - 微信小游戏 Android / iOS 真机运行态与真机安全区/前后台切换验证。
