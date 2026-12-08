# FE-003-R1 FilePort 契约与域隔离报告（FilePort Contract & Domain Isolation Report）

## 1. WebIndexedDbFilePort `read()` 与能力探测整改（R1-02）

### 1.1 `read()` 三态明确区分
[`WebIndexedDbFilePort.read()`](../../../apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts) 在同一只读事务中同时发起 `store.count(key)` 与 `store.get(key)`：
- `keyCount === 0`（确认数据库打开且键真实不存在）：返回 `null`。
- `keyCount > 0` 且 `typeof value === 'string'`（含 `""` 与非空 JSON 字符串）：返回该字符串。
- `keyCount > 0` 且 `value` 为 `null`、`undefined`、`number`、`object`、`boolean`、`Uint8Array` 等非字符串类型：抛出 `PlatformFileIoError('READ_TYPE_ERROR', cleanPath, ...)`，**严禁当作 `null`（EMPTY）或触发新建存档世代**。

### 1.2 `probeAvailability()` 能力探测语义修订与入口核实
- **默认 `'NO_CREATE'` 模式**：仅检测 `indexedDB` API 存在性及 `indexedDB.databases()`（若数据库已存在则以 `createIfMissing: false` 执行只读 `count()` 检查），**绝不创建 `idle_fishing_prod_v1` 或任何对象仓库，绝不写入任何数据**；返回 `{ available, apiSupported, accessible, writable: 'NOT_PROBED', databaseExists, createdDatabase: false, wroteData: false, reason }`。
- **显式 `'VERIFY_READ_WRITE'` 模式**：强制在独立探针库 `probeDatabaseName`（禁止等于 `DEFAULT_FORMAL_WEB_IDB_NAME` 或 `this.databaseName`）验证读写并随后 `deleteDatabase(probeDbName)`。
- **`openIdb()` 资源收敛**：同时注册 `onerror`、`onblocked`、`createIfMissing: false` 时 `onupgradeneeded` 中止，若已结算拒绝后原请求迟到触发 `onsuccess` 立即调用 `db.close()` 防连接泄漏。
- **正式入口核实事实**：[`FormalGameBootEntry.ts`](../../../apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts) 启动的 `MainGame.scene` **当前并未主动调用 `probeAvailability()`**；因当前 `ISS-005`（`config/rules`、`config/content`）尚未交付，正式入口在 `ProductionRuntimeAssembly` 阶段即以 `PRODUCTION_UNBOUND`（`FORMAL_CONTENT_CONFIG_MISSING`）停机。真实 Chrome 验证确认 `MainGame.scene` 启动后 `indexedDB.databases()` 中不存在 `idle_fishing_prod_v1`。

### 1.3 真实 Chrome IndexedDB 实测结果（[`evidence/chrome/fe003-r1-chrome-report.json`](evidence/chrome/fe003-r1-chrome-report.json)）
- `R1_02_idb_contracts_and_probe` **PASS**：
  - 不存在键 -> `null`；空串 `""` -> `""`；非空串 -> 原值；覆盖写入 -> 完整替换；重复删除缺失文件 -> 幂等无异常。
  - 已存在键值分别为 `null`、`undefined`、数字、对象、布尔、`Uint8Array` -> 全部抛出 `PlatformFileIoError`（`code="READ_TYPE_ERROR"`）。
  - 事务 `abort()` -> `READ_IO_ERROR`；`indexedDB.open` `onerror` -> `STORAGE_UNAVAILABLE`；`onblocked` -> `STORAGE_UNAVAILABLE` 且迟到 `onsuccess` 自动关闭连接（`lateDbClosed=true`）。
  - 真实进入 `BE-009`：当 `save_generation.json` 存为 `null` 时，`initialize()` 进入 `ERROR`、`persistence={ status: "FROZEN", reason: "IO_UNAVAILABLE" }`，磁盘仅保留原损坏键；当 `save_slot_0.json` 存为 `{ corrupt: true }` 对象时，进入 `FROZEN(PARTIAL_IO_UNAVAILABLE)`，未创建任何新存档或新世代。
  - `probeAvailability()`（`'NO_CREATE'`）前后数据库列表为空（`createdDatabase=false, wroteData=false, noCreateDidNotCreateDb=true`）；`'VERIFY_READ_WRITE'` 不创建正式库（`rwDidNotCreateFormalDb=true`）。

## 2. 域隔离、平坦路径契约与微信模拟（R1-03）

### 2.1 无歧义域编码与严禁静默规范化
- [`PlatformTypes.ts`](../../../apps/game-client/assets/scripts/platform/PlatformTypes.ts)：
  - `sanitizeStorageDomain(domain)`：严格校验 `^[A-Za-z0-9._-]+$`，禁止空串、任何空白字符（含首尾空格）、`/`、`\`、`..`、`.`、编码别名（如 `%2F`、`:`），抛 `INVALID_STORAGE_DOMAIN`。因此域前缀 `domain + "/"` 在合法平坦文件名下天然具有前缀无关单射性，不存在 `'foo'` 与 `'foo/bar'` 互相串读或列举可能。
  - `sanitizeRelativeStoragePath(relPath)`：仅接受冻结 `BE-009` 使用的单段平坦文件名（`^[A-Za-z0-9._-]+$`），拒绝首尾空白、重复分隔符 `a//b`、尾斜杠、`./`、`../`、子目录路径等，抛 `INVALID_PATH`，绝不自动修剪。
  - `sanitizeRelativeListDir(dir)`：仅接受 `""` 或 `"."`。
- [`ProductionRuntimeAssembly.ts`](../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts)：非法格式 `storageDomain` 直接进入 `PRODUCTION_UNBOUND`（`STORAGE_DOMAIN_INVALID`）。
- 三套物理隔离继续保持：正式（`idle_fishing_prod_v1` / `prod.web.main`）、`FE-003` 开发（`idle_fishing_fe003_dev_v1` / `dev.fe003.*`）、`S0`（`idle_fishing` / `idle_fishing_lifecycle_persist_fs`）。

### 2.2 真实 Chrome 与 Node 实测结果
- **Chrome `R1_03_chrome_domain_isolation_and_locks` PASS**（[`fe003-r1-chrome-report.json`](evidence/chrome/fe003-r1-chrome-report.json)）：
  - 前缀相邻域 `alpha`、`alpha1`、`alpha.sub` 互不读取、互不列举、互不误删（`listAlpha=[]`, `listAlpha1=["save_slot_0.json"]`, `listAlphaSub=["save_slot_0.json"]`）。
  - 同域名 `'alpha'` 实际互斥（`maxOverlapSame=1`）；持有 `'alpha'` 锁期间 `'alpha1'` 立即无阻塞完成（`alpha1FinishedWhileAlphaHeld=true`）；同域同时间并发初始化由真实锁与仓库串行保护。
- **Node `FE-003-R1-03` 3/3 PASS**（[`evidence/node-fe-003-r1.log`](evidence/node-fe-003-r1.log)）：验证全部非法域、非法路径、装配拒止及 `WeChatFsFilePort` 行为。

### 2.3 微信 `WeChatFsFilePort` 处置与明确能力边界
- 构造零写入（`mkdirCalls=0, writeCalls=0`）；缺失 `SaveDomainLock` 时 `ProductionRuntimeAssembly` 报 `SAVE_DOMAIN_LOCK_UNAVAILABLE` 并零写入拒止。
- `isTrustedTargetMissingError()` 仅匹配 `err.code === 'ENOENT'` 或精确 `no such file or directory` 文案；实测 `'filesystem service not found'`、`'api not found'`、`'device does not exist'`、`'EACCES'`、`'EIO'` 均原样保留为 `READ_IO_ERROR` / `REMOVE_IO_ERROR` / `LIST_IO_ERROR`，非字符串返回值抛 `READ_TYPE_ERROR`。
- **边界声明**：本轮微信验证仅限于 Node 严格模拟测试（`L4_NODE_SIMULATED`）与微信包产物审计（`wechat-build-audit.json`），**未运行微信开发者工具（`L5 NOT_RUN`）及真机文件系统/真机错误码与真实锁验证（`L6 NOT_RUN`）**。
