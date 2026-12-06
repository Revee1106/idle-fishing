# FE-003 平台能力与验证边界矩阵（Platform Capability Matrix）

本文客观区分不同宿主环境的真实平台能力、可在 FE-003 实施阶段实际执行的验证层级，以及必须如实标记为 `NOT_RUN` 或 `BLOCKED` 的平台门禁。**严禁以 Node、Chrome 或微信静态审计结果冒充真实微信运行态与真机验收。**

---

## 1. 六类验证环境分层定义

| 层级 | 运行环境 | 实际可执行能力 | 不能替代的验证 |
| --- | --- | --- | --- |
| **L1 · Node 自动化** | Node.js `v24.20.0` + BE-009 `dist/cocos/*.mjs` + 临时文件目录/受控故障 `FilePort` + 已验证同进程锁 | 协议契约、控制器串行与重试生命周期、BE-009 三槽与故障注入、时钟回拨、历史 117 项回归 | 不能证明浏览器 IndexedDB、Web Locks 或微信 FS 真实行为 |
| **L2 · Chrome 真实 IndexedDB** | Headless Chrome CDP + Cocos 3.8.8 真实构建产物（`web-mobile-fe003-dev` / `web-mobile`） | 真实 IndexedDB 建档/刷新持久化、离线补算与 `OfflineReport`、`visibilitychange`、真实鼠标操作、隔离审计、正式入口 `PRODUCTION_UNBOUND` | 不能证明跨标签页并发（需 L3）或微信平台 |
| **L3 · Chrome 多标签页真实互斥** | Headless Chrome CDP 同源双 Target（Tab A + Tab B）共享真实 `navigator.locks` 与同一 IndexedDB | 真实跨标签页独占写互斥、同时写入无损坏/无静默回退、标签页强关后锁自动释放与另一标签页恢复 | 不能替代微信小游戏跨实例/杀进程模型 |
| **L4 · 微信模拟适配单测** | Node + 受控 `wx.getFileSystemManager` / `wx.onShow` / `wx.getPerformance` 模拟桩 | 校验 `WeChatFsFilePort` 路径沙箱、ENOENT→`null`、I/O 错抛错、缺少 API 时 fail-closed、`RuntimeLifecycleProvider` 去重与释放 | **绝不冒充**微信开发者工具或真机运行态 |
| **L5 · 微信开发者工具真实运行** | 微信开发者工具 CLI/IDE + 真实测试 AppID + `build/wechatgame` | `wechatgame` 真运行、微信 IDE 模拟 `wx.getFileSystemManager`、分包加载、基础库行为 | 当前本机无开启服务端口的已登录测试环境（参见 FE-000 `PLATFORM_HANDOFF.md`），需人工/外部环境配合；**默认 `NOT_RUN`** |
| **L6 · Android / iOS 真机** | 实体 Android（多档机型）+ iOS 真机微信客户端 | 真实 `USER_DATA_PATH` 配额/权限、强杀进程恢复、真机 `wx.getPerformance().now()` 单位（`ISS-003`）、内存剖析（`ISS-002`）、长时性能 | 当前无真机自动化集群，**维持 `NOT_RUN` / `IF-012` 发行门禁** |

---

## 2. 核心平台能力支持边界矩阵

| 平台能力 | Web（Modern Chrome / HTTPS & localhost） | Web（非安全 HTTP / 旧 WebView） | 微信小游戏（开发者工具 / 真机） | FE-003 结论 |
| --- | --- | --- | --- | --- |
| **持久化文件端口（`FilePort`）** | `WebIndexedDbFilePort`（W3C IndexedDB，`tx.oncomplete` 线性化）— **SUPPORTED** | 无 `indexedDB` 或隐私禁用 → **FAIL-CLOSED (`STORAGE_UNAVAILABLE`)**，禁止回落 `localStorage` | `WeChatFsFilePort`（`wx.getFileSystemManager` + `USER_DATA_PATH`）— **协议已适配，真机行为 `NOT_RUN`** | Web 可完整实测；微信仅 L4 适配单测，L5/L6 待实机 |
| **存储域可靠独占锁（`SaveDomainLock`）** | `createWebSaveDomainLock(navigator.locks)` — **SUPPORTED**（FE-003 经 L3 双标签页实测） | 无 `navigator.locks` → 返回 `undefined` → **FAIL-CLOSED (`LOCK_UNAVAILABLE`)** | 无 W3C Web Locks，无 OS `flock` — **`BLOCKED / UNSUPPORTED`** | **禁止内存锁冒充**；提请 `DEC-03` 裁决微信锁支持边界 |
| **前后台生命周期（`LifecycleProvider`）** | `document.visibilitychange`（单权威驱动）— **SUPPORTED** | 同左 | `wx.onShow` / `wx.onHide`（已按 S0 规避 Set 展开）— **适配就绪，真机复验 `NOT_RUN`** | 统一单权威路由至 `controller.handlePlatformHide/Show` |
| **单调与墙钟时钟（`ClockProvider`）** | `Date.now()` + `performance.now()` — **SUPPORTED** | 若缺 `performance.now` 则 `monotonicSupported=false` 冻结 | `Date.now()` + `wx.getPerformance().now()` — **Android 曾验，iOS 单位待真机复核（`ISS-003`）** | 复用 `RuntimeClockProvider.ts` |
| **本地身份与种子（`IdentityProvider`）** | `crypto.randomUUID` / `crypto.getRandomValues` — **SUPPORTED** | 安全回退生成唯一 ID 与 uint32 种子 | 同左（适配微信全局 `crypto` 或确定性兜底） | 新建 `RuntimeIdentityProvider.ts` |
| **正式内容配置（`VersionResolver`）** | 依赖 `ISS-005`（`config/rules` & `config/content`）— **`OPEN / BLOCKED`** | 同左 | 同左 | 正式入口 `MainGame.scene` 保持 `PRODUCTION_UNBOUND` |
| **真实广告 SDK（`AdProvider` / `AdCoordinator`）** | 依赖 `BE-010` & `ISS-001` — **`BLOCKED`** | 同左 | 依赖真实 `adUnitId` + `BE-010` — **`BLOCKED`** | 保持 `ad: undefined` 与真实 `AD_UNAVAILABLE` |
| **物理彻底清除与用户指引** | 依赖浏览器站点数据清除能力 — **平台限制边界** | 同左 | 依赖微信宿主清理 — **平台限制边界** | 按 `docs/interfaces/19` §7 如实披露，不宣称可防外部全清 |
