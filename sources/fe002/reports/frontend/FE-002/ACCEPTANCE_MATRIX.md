# FE-002 验收矩阵（ACCEPTANCE_MATRIX）

> 状态图例：`PASS`（已验证通过）｜`BLOCKED`（依赖外部任务/设计基线未交付，已按约束阻断）｜`NOT_RUN`（当前环境未执行，不伪造通过）

| 验收子项 | 任务要求要点 | 实现模块 / 入口 | 验证用例与证据 | 当前状态 |
| :--- | :--- | :--- | :--- | :---: |
| **FE-002-A** 真实业务产物装配 | 消费 BE-008 `90fb179...` 未修改 `dist/cocos`，使用真实 `createProductionFishingEngine()` 与 `createGameApplication()`，无手工复制/裸模块/Node 依赖 | `sync-be008-runtime.mjs`、`BusinessRuntimeBridge.ts` | `runtime-provenance.json`、`smoke:be008:dist`、B01～B12 | **PASS** |
| **FE-002-B** 开发测试端口隔离 | 正式入口缺失内容/持久化时 fail-closed（`PRODUCTION_UNBOUND`），禁止自动回退到 MemorySave/FakeAd/fixture；开发装配与场景独立隔离 | `ProductionRuntimeAssembly.ts`、`FormalGameBootEntry.ts`、`MainGame.scene`、`DevRuntimePorts.ts`、`Fe002Dev.scene` | A01～A04、`web-prod-blocked.png`、`wechat-build-audit.json` | **PASS** |
| **FE-002-C** 应用外壳与生命周期 | 继承 `FormalAppController`；支持全部 8 个 RunState；仅 `RUNNING+READY` 可提交业务命令；共享 `initialize()`；`onShow`/`onHide` 防重复；切页不中断钓鱼；销毁拦截陈旧 Promise | `FormalAppController.ts`、`GameForegroundTicker.ts`、`MainGameShellView.ts` | FE-001 32/32、A06、A07、B01、B11 | **PASS** |
| **FE-002-D** 统一命令与订阅层 | 统一 `dispatch({seq, expectedRevision, command})` 来自 `commandMetadata()`；连点 `BUSY`、幂等原信封重放、`STALE_REVISION` 不消费 seq、无乐观改资产；订阅 4 类事件即使 revision 不变也刷新 | `FormalAppController.ts`、`ErrorMessages.ts` | FE-001 32/32、A05、B09、B10 | **PASS** |
| **FE-002-E** 钓鱼主界面 | 竖屏展示等级/XP/金币、地区/钓位、装备、权威阶段与公开进度、开始/停止/继续、暂停原因、最近结果/通知、仓库/待处理提醒、补货与广告概要；不泄密 `PlannedFish`/`FightPlan`/隐藏概率 | `FishingMainPanel.ts` | B02、Chrome E2E `fe002_web_dev_real_fishing_loop`、`web-dev-01/02.png` | **PASS** |
| **FE-002-F** 装备、属性与商店 | 装备/地区/钓位切换 + 实时 `admission` + 隐藏未获特殊竿/隐藏地区；属性分配与免费/金币重置（广告重置受阻断）；商店 `offers` 与 `BUY` 及失败处理 | `GearAndRegionPanel.ts`、`StatsPanel.ts`、`ShopPanel.ts` | B03、B04、B05、Chrome E2E、`web-dev-03/04/05.png` | **PASS** |
| **FE-002-G** 仓库、待处理鱼、水族馆与策略 | `fish()` 不透明游标分页与 `STALE_REVISION` 归首页、`PENDING` 移入/出售、`fishArchive()`、锁定与 `FISH_PROTECTED` 二次确认；水族馆买缸/升级/扩容/移鱼；策略配置与提交 | `WarehousePanel.ts`、`AquariumPanel.ts`、`PoliciesPanel.ts`、`ConfirmDialog.ts` | B06、B07、B08、Chrome E2E、`web-dev-06/07/08.png` | **PASS** |
| **FE-002-H** 图鉴、纪录、成就、发现与统计 | 消费 `encyclopedia`/`records`/`recordHistory`/`achievements`/`discoveries`/`lifetimeStats`，严格遵守隐藏信息白名单 | `CollectionPanel.ts` | B08、Chrome E2E、`web-dev-09-collection.png` | **PASS** |
| **FE-002-I** 广告与离线报告边界 | 5 类广告展示资格/预览与 `AD_UNAVAILABLE`，不伪造发奖；离线报告只读展示不二次发奖 | `AdsPanel.ts`、`SaveAndReportsPanel.ts` | B12、Chrome E2E、`web-dev-10/11.png` | **PASS** |
| **FE-002-J** 存档状态、恢复、删除与新开 | `FROZEN` 写门禁、`STANDARD` 恢复、`CONFIRM_CORRUPT_MARKER` 预览/漂移重确认、两步删档、`DELETED -> startNewGame` 显式门禁 | `SaveAndReportsPanel.ts`、`FormalAppController.ts`、`ConfirmDialog.ts` | FE-001 SAVE-T13..15/CMD-T22..24、B10、Chrome E2E、`web-dev-12/13.png` | **PASS** |
| **BE-009 联动** 真实三槽持久化与离线结算 | 真实 IndexedDB / WeChatFS 三槽存档与正式离线补算 | 端口已预留（`ProductionRuntimeAssembly.ts`） | 待 BE-009 交付后联调 | **BLOCKED** |
| **BE-010 联动** 真实广告发奖与微信广告位 | 真实 `AdCoordinator` 事务发奖与真机微信激励视频 | 端口已预留（`AdsPanel.ts` + `ProductionRuntimeAssembly.ts`） | 待 BE-010 交付后联调（ISS-001） | **BLOCKED** |
| **发行内容与美术** 正式数值/内容/美术包装 | 正式 `config/rules`、`config/content` 及最终美术资源 | 正式入口安全阻断 | 待设计方交付（ISS-005） | **BLOCKED** |
| **微信真机/DevTools 运行验证** | 微信开发者工具与 iOS/Android 真机 FE-002 实跑 | `build/wechatgame` 已构建并通过 8/8 + 10/10 静态审计 | 本机无 DevTools CLI 与真机 | **NOT_RUN** |
