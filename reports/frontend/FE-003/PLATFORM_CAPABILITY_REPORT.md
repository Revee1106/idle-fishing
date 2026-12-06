# FE-003 平台能力、隔离边界与 fail-closed 报告（Platform Capability Report）

---

## 1. 运行平台与物理存储域隔离矩阵（DEC-04）

| 运行域类型 | 场景 / 宿主 | 存储域名（`storageDomain`） | 物理存储介质与库/目录名 | 互斥锁机制 | S0 遗产策略 |
| --- | --- | --- | --- | --- | --- |
| **S0 遗留实验存档** | `Boot.scene`（`web-mobile-s0`） | `idle_fishing_spike_fs` | Web IndexedDB `idle_fishing_fs_v1` | `SingleWriterSaveCoordinator` | 物理隔离，**绝不读取、迁移或删除** |
| **FE-003 开发持久化** | `Fe003Dev.scene`（`web-mobile-fe003-dev`） | `dev.fe003.web.persistent`（及测试子域） | Web IndexedDB `idle_fishing_fe003_dev_v1` | Web Locks API `idle-fishing:save:<domain>` | 隔离测试；验证 S0 哨兵零污染（`P-17`） |
| **正式生产（Web）** | `MainGame.scene`（`web-mobile`） | `prod.web.main` | Web IndexedDB `idle_fishing_prod_v1` | Web Locks API `idle-fishing:save:prod.web.main` | `ISS-005` 缺失期间停留在 `PRODUCTION_UNBOUND`，**零写入/零建库** |
| **正式生产（微信）** | `MainGame.scene`（`wechatgame`） | `prod.wechat.main` | 微信 `wx.env.USER_DATA_PATH/idle_fishing_prod_v1` | `null`（**缺失经验证互斥锁**） | 受平台阻断与 `ISS-005` 保护，维持 `PRODUCTION_UNBOUND` |

---

## 2. 四项正式平台端口实测门禁结果（DEC-03 / DEC-05 / §2.1 / §2.4）

### 2.1 Web 正式宿主能力
- **文件系统**：`WebIndexedDbFilePort`（真实 Chrome IndexedDB 存储读写、删除与目录枚举；构造不写库；`missing` 返 `null`；I/O 或配额失败抛错；`indexedDB === undefined` 时 `isSupported() === false`，绝不降级 `localStorage`）。
- **互斥锁**：BE-009 `createWebSaveDomainLock(navigator.locks)`（真实 Chrome 同源多标签互斥排队、异常关闭释放锁由邻标签接管恢复；`navigator.locks` 缺失时返回 `undefined`）。
- **单调时钟**：`RuntimeClockProvider` 在具有 `performance.now()` 的 Web 宿主下返回 `monotonicSupported = true`；在缺失高精度单调源并回退 `Date.now()` 时设 `monotonicSupported = false`，`ProductionRuntimeAssembly` 显式拒绝并报 `MONOTONIC_CLOCK_UNSUPPORTED`（实测验证：`FE003-NODE-02`）。
- **加密身份**：`RuntimeIdentityProvider` 严格要求 `crypto.randomUUID` / `crypto.getRandomValues`；当 `window.crypto` 缺失时 `isSupported() === false`，正式入口 fail-closed 报 `IDENTITY_PROVIDER_MISSING`（实测 Chrome 探测通过）。

### 2.2 独立缺能力 fail-closed 实测记录
| 验证项 | 注入/构造条件 | 观测绑定状态与阻断原因 | 证据出处 |
| --- | --- | --- | --- |
| 具备全部 Web 端口、仅缺 `ISS-005` | Chrome 正常 Web 宿主，`versions: null` | `PRODUCTION_UNBOUND`，仅剩 1 条 `FORMAL_CONTENT_CONFIG_MISSING`；IndexedDB 无 `idle_fishing_prod_v1` | [`09-fe003-chrome-persistence.log`](evidence/09-fe003-chrome-persistence.log) |
| 缺 `navigator.locks`（正式入口） | `Navigator.prototype.locks = undefined` | `PRODUCTION_UNBOUND`，含 `SAVE_DOMAIN_LOCK_UNAVAILABLE` | 同上 |
| 缺 `indexedDB`（正式入口） | `window.indexedDB = undefined` | `PRODUCTION_UNBOUND`，含 `REAL_PERSISTENCE_UNAVAILABLE` | 同上 |
| 缺 `crypto`（正式入口） | `window.crypto = undefined` | `PRODUCTION_UNBOUND`，含 `IDENTITY_PROVIDER_MISSING` | 同上 |
| 缺 `indexedDB`（开发持久化入口） | `Fe003Dev` 禁用 `indexedDB`（`P-10`） | `runState: ERROR`，`persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE' }`，不误判 `EMPTY` | 同上 |
| 缺 `navigator.locks`（开发持久化入口） | `Fe003Dev` 禁用 `navigator.locks`（`P13-8`） | `persistence: { status: 'FROZEN', reason: 'LOCK_UNAVAILABLE' }`，写入文件数 `0` | 同上 |
| 缺单调时钟与弱身份（正式装配） | `monotonicSupported: false` / `supported: false` | `MONOTONIC_CLOCK_UNSUPPORTED` / `IDENTITY_PROVIDER_UNAVAILABLE` | [`08-fe003-node.log`](evidence/08-fe003-node.log) |

---

## 3. 验证分级矩阵（L1～L6，严格遵循 DEC-08）

| 验证层级 | 验证内容与环境 | 当前状态 | 真实结论 |
| --- | --- | --- | --- |
| **L1** | TypeScript 严格类型检查与 `contracts` 纯类型消费 | **`PASS`** | `npm --prefix apps/game-client run typecheck` exit 0 |
| **L2** | Node 正式 BE-009 运行时与适配器/门禁单测（含故障注入与并发模拟锁） | **`PASS`** | `6/6`（`FE-003`）+ `117/117`（历史 FE 套件）全部基于真实 `dist/cocos/*.mjs` |
| **L3** | Cocos 3.8.8 真实打包 + 隔离审计 + 无头 Chrome 真实鼠标、IndexedDB 与双标签 Web Locks | **`PASS`** | 6 目标打包 PASS，正式包隔离审计 PASS；Chrome FE-003 `25/25 PASS` |
| **L4** | 微信 `WeChatFsFilePort` 协议合规测试（受控模拟 `wx.getFileSystemManager()` + `wechatgame` 分包静态审计） | **`PASS（受限 L4）`** | 已测 CRUD/目录/缺文/`ENOENT`/`IO`/`QUOTA`/路径防护与微信包结构；**不代表微信运行时通过** |
| **L5** | 微信开发者工具真实运行、生命周期与文件系统 | **`NOT_RUN`** | 明确阻断；详见 [`WECHAT_PLATFORM_BLOCKERS.md`](WECHAT_PLATFORM_BLOCKERS.md) |
| **L6** | Android / iOS 微信小游戏真机、真机存储域互斥锁与真机时钟单位（`ISS-003`） | **`NOT_RUN`** | 明确阻断；正式微信可靠互斥锁研究已单列 `FE-003-WX-SPIKE` |
