# FE-D02：真实平台持久化端口规格（Platform Persistence Spec）

本文响应 `FE-003-PRE` §6（FE-D02），逐项核查 FE-000/S0 既有平台模块，定义 Web 与微信小游戏平台下符合 BE-009 正式契约的 `FilePort`、`SaveDomainLock` 及 `IdentityProvider` 设计边界。

---

## 1. FE-000 / S0 现有平台模块复用审计

| 现有模块（`apps/game-client/assets/scripts/platform/`） | 处置结论 | 源码核实依据 |
| --- | --- | --- |
| `RuntimeClockProvider.ts` | **直接复用** | 已在 `FORMAL_CORE_ASSETS`；实现 `wallNowMs()`/`monotonicNowMs()`；无测试桩依赖。注意 `ISS-003`：iOS `wx.getPerformance().now()` 单位待真机复核 |
| `WeChatLifecycleProvider.ts`（`RuntimeLifecycleProvider`） | **直接复用** | 已在 `FORMAL_CORE_ASSETS`；使用安全 `Set.forEach` 快照避免 Babel loose 问题；支持 `wx.onShow`/`wx.onHide` 与 `visibilitychange`，提供 `dispose()` |
| `PlatformTypes.ts` | **直接复用（仅环境识别）** | `detectRuntimeEnv()` 严格区分 `WECHAT_DEVICE`、`WECHAT_DEVTOOLS`、`WECHAT_MOCK`、`WEB`、`NODE`，且将宿主探测与 FS 能力解耦 |
| `BrowserFilePort.ts` | **不直接复用，仅借鉴 IndexedDB 模式新建正式端口** | 1. 导入旧 `@idle-fishing/game-core` 的 `SLOT_PATHS`；2. 位于 `FORBIDDEN_FORMAL_MODULES`；3. 混含 S0 `__tx_state__`/`__save_history__`/Node `localStorage` 模拟逻辑；4. 接口为 S0 扩展版而非精确 `@idle-fishing/contracts` `FilePort` |
| `WeChatFilePort.ts` | **不直接复用原文件，新建正式契约适配** | 1. 位于 `FORBIDDEN_FORMAL_MODULES`；2. 含 S0 专有 `__tx_state__.json`/`__save_history__.json` 助手；3. 构造函数同步调用 `probeStorage()` 可能在获锁前触发 `mkdirSync` |
| `SingleWriterSaveCoordinator.ts` | **废弃于正式链路（仅留给 S0 回归）** | 实现的是 S0 `SpikeFileSaveRepository` 三槽协议；BE-009 `ThreeSlotSaveRepository` 已成为唯一正式物理协议，禁止双协议并存 |
| `FaultInjectingFilePort.ts` / `ExperimentalAdProvider.ts` / `PlatformVerificationSuite.ts` | **严格隔离于测试/S0** | 永不进入正式包白名单 |

---

## 2. 正式 `FilePort` 契约与双平台设计

BE-009 正式契约（`packages/contracts/src/index.ts`）：
```ts
export interface FilePort {
  read(path: Id): Promise<string | null>;
  write(path: Id, text: string): Promise<void>;
  remove(path: Id): Promise<void>;
  list(path: Id): Promise<Id[]>;
}
```
BE-009 `save-format.ts` 仅在受控存储域内访问 6 个平铺相对文件名：
`save_slot_0.json`、`save_slot_1.json`、`save_slot_2.json`、`save_generation.json`、`save_history_meta.json`、`save_tx_state.json`。

### 2.1 通用不变量（Web 与微信均强制满足）
1. **严格路径白名单与防穿越**：拒绝空路径、`.`/`..`、绝对路径、反斜杠或非 `^[A-Za-z0-9._-]+$` 段；非法路径直接抛错，不静默返回 `null`。
2. **`read(path)` 精确语义**：仅当底层存储健康且目标文件明确不存在（IndexedDB `result === undefined` / 微信 ENOENT）时返回 `null`；任何打开失败、权限拒绝、类型非字符串、存储不可用、事务中止均**必须抛错**，严禁把存储不可用伪装为 `null`（进而被误判为 `EMPTY` 新玩家）。
3. **`write(path, text)` 完整替换**：UTF-8 文本全量覆写，仅在真实落盘/事务 `tx.oncomplete` 后 resolve；空间不足（`QuotaExceededError`）或写入失败直接抛错。
4. **`remove(path)` 缺失幂等**：目标文件不存在时正常返回 `void`；存储不可用或删除 I/O 失败抛错。
5. **`list(path)` 受控目录枚举**：仅枚举当前存储域沙箱内文件（`path === ''` 或 `'.'` 表示域根），返回确定性字典序相对文件名列表；不泄露其他域或 S0 旧目录文件。
6. **不迁移 S0 实验存档**：全新正式命名空间与 S0 彻底分离，绝不自动读取、迁移或删除旧 S0 实验存档（`idle_fishing_spike_fs` / `USER_DATA_PATH/idle_fishing`）。

### 2.2 Web 正式适配器：`WebIndexedDbFilePort`（计划位置：`assets/scripts/platform/WebIndexedDbFilePort.ts`）
- **零 `game-core`、零 `testing/`、零 `localStorage` 降级依赖**。
- **持久化存储**：使用 W3C IndexedDB（按环境使用独立数据库名，见 [`BUILD_AND_RUNTIME_ISOLATION_SPEC.md`](BUILD_AND_RUNTIME_ISOLATION_SPEC.md) §4，ObjectStore 名称 `files`），零内存缓存；每次 `read`/`write`/`remove`/`list` 在全新 IDB 事务中执行并严格等待 `tx.oncomplete` 后 resolve，以在同源多标签页 Web Lock 下保证线性化可见性。
- **键值布局**：`${storageDomain}/${cleanPath}`（严格绑定传入的 `storageDomain`，保证同一逻辑存档域下全部 6 个文件使用一致域前缀）。
- **不可用 Fail-Closed**：当 `globalThis.indexedDB` 缺失、隐私模式拒绝打开、`onblocked` 或 `onerror` 发生时，所有 4 个方法均 reject 结构化 `PlatformFileIoError('STORAGE_UNAVAILABLE', ...)`，绝不回落 `localStorage` 或内存 `Map`。

### 2.3 微信小游戏正式适配器：`WeChatFsFilePort`（计划位置：`assets/scripts/platform/WeChatFsFilePort.ts`）
- **零 `game-core`、零 `testing/`、零构造期磁盘写副作用**（不在 constructor 内调用 `mkdirSync` 或写探针，确保组件销毁或未获锁前零持久化副作用）。
- **目录沙箱**：固定映射至 `${wx.env.USER_DATA_PATH}/${namespaceDir}/${cleanPath}`（其中 `namespaceDir` 与 S0 `idle_fishing` 隔离，推荐 `idle_fishing_prod_v1`，见 `DEC-04`）。
- **只读与写入行为**：
  - `read`：若 `wx.getFileSystemManager()` 或 `USER_DATA_PATH` 缺失直接抛 `STORAGE_UNAVAILABLE`；根目录尚未创建时 `readFileSync` 返回 ENOENT → 仅当确认 FS 健康时返回 `null`，不创建目录；其他错误（权限/损坏/非 UTF-8 字符串）抛 `READ_IO_ERROR`。
  - `write`：确认 FS 健康后按需 `mkdirSync(rootDir, true)`，再 `writeFileSync(full, text, 'utf8')` 全量替换；失败抛 `WRITE_IO_ERROR`（区分空间配额错误）。
  - `remove`：ENOENT 视为幂等成功；FS 不可用或其他错误抛 `REMOVE_IO_ERROR`。
  - `list`：仅在 `rootDir` 上 `readdirSync`，根目录不存在且 FS 健康时返回 `[]`，其他异常抛错。
- **平台验证状态**：Node 下仅可通过受控 `wx` 桩做适配器单测；真实 `wx.getFileSystemManager` 行为、配额错误码与强杀恢复**必须标记 `NOT_RUN`**，留待微信开发者工具与真机验证。

---

## 3. `SaveDomainLock` 能力分析与平台支持边界

BE-009 正式契约（`packages/game-application/src/save-repository.ts`）：
```ts
export interface SaveDomainLock {
  run<T>(domain: Id, task: () => Promise<T>): Promise<T>;
}
```
当 `lock` 为 `undefined` 时，`ThreeSlotSaveRepository.withLock()` 强制 fail-closed 返回 `LOCK_UNAVAILABLE`（进入 `FROZEN`）。

### 3.1 Web 平台（W3C Web Locks API）
- **正式实现**：直接消费 BE-009 已导出的 `createWebSaveDomainLock(globalThis.navigator?.locks)`（锁名 `idle-fishing:save:${domain}`，`mode: 'exclusive'`）。
- **真实支持边界**：
  - 仅在 **Secure Context**（`https://`、`http://localhost`、`http://127.0.0.1`）且浏览器支持 `navigator.locks` 时可用；
  - 在非安全 HTTP 域名、旧 WebView 或禁用 Web Locks 的环境中，`createWebSaveDomainLock` 返回 `undefined`，`ThreeSlotSaveRepository` 自动 fail-closed 为 `FROZEN / LOCK_UNAVAILABLE`，**绝不降级为单实例内存锁**；
  - 同源多标签页共享同一浏览器 LockManager 与 IndexedDB 存储，配合 `tx.oncomplete` 实现真实跨标签页互斥；标签页崩溃/关闭时浏览器内核自动释放持有的 Web Lock，后续标签页经 `ThreeSlotSaveRepository` 扫描 `save_tx_state.json` 恢复。
- **验证规划**：BE-009 后端阶段标注“真实浏览器双标签页 Web Locks 验收 `NOT_RUN`”，FE-003 可在 Chrome 真实双标签页（CDP 多 Target 同源页面）中补齐真实跨标签页互斥与崩溃恢复实证。

### 3.2 微信小游戏平台（**关键风险：`BLOCKED / UNSUPPORTED`**）
- **实证事实**：
  1. 微信小游戏运行时**不提供** W3C `navigator.locks`（Web Locks API）；
  2. `wx.getFileSystemManager()` **不提供**操作系统级 `flock`/原子跨进程互斥锁；
  3. BE-009 `save-domain-lock.ts` 注释与 `BE-009-R3/FRONTEND_HANDOFF.md` §3 明确标注：**“微信运行域锁为 UNSUPPORTED/NOT_RUN；严禁使用单实例内存锁冒充跨实例/跨进程可靠锁，严禁因平台能力不足放宽 BE-009 正式锁要求。”**
- **FE-003 处理策略（待 `DEC-03` 裁决）**：
  - 在微信小游戏缺少经验证的跨实例可靠互斥能力之前，FE-003 **不得伪造内存锁**；
  - 默认策略：微信平台在正式入口保持 `lock = undefined`（即 fail-closed 为 `PRODUCTION_UNBOUND` 或 `LOCK_UNAVAILABLE`），并将微信真实锁能力登记为 `BLOCKED`，提请项目负责人就微信单实例进程模型与后续平台支持边界作出正式裁决（见 [`DESIGN_DECISIONS_REQUIRED.md`](DESIGN_DECISIONS_REQUIRED.md) `DEC-03`）。

---

## 4. 正式 `IdentityProvider` 补齐设计

BE-009 `createPersistentGameApplication` 强依赖 `IdentityProvider`（`{ newId(): Id; seed32(): number }`）。目前前端仅在 `testing/DevRuntimePorts.ts` 存在测试桩，FE-003 须在 `assets/scripts/platform/RuntimeIdentityProvider.ts` 提供正式实现：
- `newId()`：优先使用 `globalThis.crypto.randomUUID()`，次选 `crypto.getRandomValues(new Uint8Array(16))` 格式化为十六进制唯一 ID，在缺失 `crypto` 的宿主回退为时间戳 + 单调计数器 + 熵混合的非空唯一字符串；
- `seed32()`：优先使用 `crypto.getRandomValues(new Uint32Array(1))[0] >>> 0`，保证结果严格为 `[0, 2^32 - 1]` 内的无符号 32 位安全整数；
- 零 `testing/` 依赖，加入 `FORMAL_CORE_ASSETS` 白名单，且永不用于核心业务随机（仅在建档/删档挑战/会话 ID 生成等应用端口边界调用）。
