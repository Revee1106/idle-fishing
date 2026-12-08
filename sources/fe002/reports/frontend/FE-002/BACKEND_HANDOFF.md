# FE-002 后端交接与联调说明（BACKEND_HANDOFF）

## 1. 给后端团队的跨运行时重要发现（优先关注）

### Cocos Creator 3.8.8 默认 Babel `loose: true` 与 `dist/cocos` 集合展开兼容性
在真实 Cocos Creator 3.8.8 Web 构建运行 BE-008 `dist/cocos` 产物时，发现 Cocos 默认开启 Babel loose 模式（`script.loose = true`），会将以下 ES6 可迭代对象展开错误编译为 `[].concat(...)`：
- `packages/game-application/dist/cocos/application.mjs:206`：`[...this.listeners]` → 编译为 `[].concat(this.listeners)`（得到 `[Set]` 导致 `publish()` 内部遍历调用抛出 `TypeError` 且被捕获吞掉，订阅更新归零）
- `packages/game-core/dist/cocos/engine/world.mjs:26`：`[...configs.values()]` → 编译为 `[].concat(configs.values())`（得到 `[MapIterator]` 导致 `CONFIG_INVALID: "invalid or duplicate environment config version"`）
- 同类模式亦存在于 `admission.mjs:65`、`rewards.mjs:275/318`、`settle.mjs:129`、`commands.mjs:1059..1061`。

**前端当前处理**：已在 `apps/game-client/settings/v2/packages/project.json` 中显式设置 `"script": { "loose": false }`，无需修改任何后端文件即可在 Web 与微信构建产物中正常编译为 `_toConsumableArray(...)` 并全量通过 14/14 真 Cocos Web E2E。

**对后端的建议**：
- 建议后端在 BE-009 / BE-010 或后续 BE-008 维护版本中，评估将 `packages/{game-config,game-core,game-application}` 源码中对 `Set` / `Map.values()` / `Map.keys()` / `Map.entries()` 的 `[...iterable]` 改为 `Array.from(iterable)`，以彻底消除对宿主 Cocos 项目 `loose: false` 配置的隐式依赖。

---

## 2. BE-009（真实持久化与离线结算）接入清单

前端已在 `apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts` 与 `FormalAppController.ts` 预留清晰正式装配口，BE-009 交付后前端只需注入真实端口，无需重写外壳或 UI：

1. **真实 `SaveRepository`（三槽持久化）**：
   - 接入 `ProductionAssemblyInputs.saveRepository`（WeChat Mini Game 走 WeChatFS，Web 走 IndexedDB + Web Locks）。
   - 保持现有 `PersistenceView` 状态机（`INITIALIZING` / `READY` / `FROZEN` / `DELETED` / `ERROR`）与 `SAVE_UNCERTAIN` / `TX_STATE_CORRUPT` / `CONCURRENT_RECOVERY_STATE_CHANGED` 语义一致。
   - 完成 `FROZEN` 态下 `deleteAccount`（BE-008 H02）的真实落盘全链路复验。
2. **真实离线结算编排**：
   - `FormalAppController` 与 `GameForegroundTicker` 已在 `RunState === 'OFFLINE_SETTLING'` 时自动暂停前台 tick 并阻断业务资产命令。
   - `SaveAndReportsPanel` 已按 `ReadApi.reports(cursor)` 只读渲染 `OfflineReport`（含有效/暂停/超出时长、尝试/成功/空竿、XP/升级、收入/支出/自动售/估值、广告奖励锁值、鱼饵溢出汇总），接入真实离线报告后可直接消费且不二次发奖。
3. **身份与存储域端口**：
   - 注入真实 `IdentityProvider` 与 `storageDomain`，移除 `IDENTITY_PROVIDER_MISSING` 与 `STORAGE_DOMAIN_MISSING` 阻断项。

---

## 3. BE-010（真实广告发奖与微信激励视频）接入清单

1. **真实 `AdCoordinator` 注入**：
   - 接入 `ProductionAssemblyInputs.adCoordinator`，对接 5 类广告（`SPEED`、`EXTENSION`、`RESET`、`GOLD`、`BAIT`）。
   - `AdsPanel` 与 `StatsPanel` 已完全按 `ReadApi.adOptions()` / `adStatus()` 驱动交互与状态展示，不维护前端本地广告发奖状态机。
2. **微信真机广告位（ISS-001）**：
   - 绑定已审批的微信激励视频广告位 ID，复用既有 `WeChatAdAdapter`（单实例防并发、回调幂等、异常清理）并与 BE-010 事务对齐。
3. **验证预期**：
   - 接入后移除 `AD_UNAVAILABLE` 阻断，验证 5 类广告在真机/DevTools 中完成真实发放、失败回滚与幂等防重发。

---

## 4. 正式内容与设计基线（ISS-005）接入清单

- 待设计方在 `config/rules/` 与 `config/content/` 交付通过 `validateConfig(..., 'RELEASE')` 的正式配置包后，通过 `ProductionAssemblyInputs.config` 注入 `MainGame.scene` 正式入口，解除 `FORMAL_CONTENT_CONFIG_MISSING` 阻断，进入 IF-012 全链路与真机验收。
