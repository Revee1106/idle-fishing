# FILE_PORT_AND_STORAGE_REVIEW（R1-02 / R1-03 + OBS-01/02/03 独立复核）

- 被审候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 复核文件：
  - `apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts`（844 行）
  - `apps/game-client/assets/scripts/platform/WeChatFsFilePort.ts`（206 行）
  - `apps/game-client/assets/scripts/platform/PlatformTypes.ts`（224 行）
- 结论：**PASS**（R1-02 / R1-03 关闭成立；OBS-01/02/03 独立探针全过；3 项非阻断观察见 §7）

## 1. 域与路径契约（R1-03）

`sanitizeStorageDomain` / `sanitizeRelativeStoragePath` / `sanitizeRelativeListDir` 均为**拒绝式**校验，无静默规范化：

| 输入 | 结果 |
|---|---|
| `''`、含空白、`.`、`..`、含 `..`、含 `/`、含 `\`、非 `^[A-Za-z0-9._-]+$` | 抛 `PlatformFileIoError('INVALID_STORAGE_DOMAIN')` / `('INVALID_PATH')` |
| `list('')` / `list('.')` | 接受（域根） |
| `list('foo')`、`list('  .  ')` | 抛 `INVALID_PATH`（不接受子目录别名） |

- 键映射：`fullKey = storageDomain + '/' + cleanPath`，域名与文件名均为受限字符集 ⇒ "域/path → 存储键"是单射，`'foo'` 不可能列出 `'bar/save_slot_0.json'`（键前缀含 `'/'`）。
- `WebIndexedDbFilePort.list()` 只返回带本域前缀且不含 `/` 的键，并排序；跨域键不会泄漏。
- `WeChatFsFilePort` 的命名空间目录同样经 `sanitizeStorageDomain` 校验，物理路径固定为 `${USER_DATA_PATH}/${namespaceDir}/`，与 S0 的 `idle_fishing/` 目录无交集（DEC-04 三命名空间隔离）。

**R1-03 判定**：源码层已消除"静默 trim / 双斜杠归一 / 尾斜杠归一"的旧缺陷；独立运行证据见 `evidence/stage-e/N09-fe003-r1.log`（`r1-03` 3/3）与 `evidence/stage-e/chrome-r1` 的真实 Chrome 双域隔离用例。

## 2. `read()` 缺失与非法值的区分（R1-02）

`read()` 在同一 W3C 事务内并行发起 `store.count(key)` 与 `store.get(key)`，**以 `tx.oncomplete` 为唯一结算点**：

- `count === 0` → 返回 `null`（键确实不存在）；
- `count > 0 && typeof value === 'string'` → 返回该字符串，**包含 `''`**（空串是合法内容，不会被当成缺失）；
- `count > 0 && 非字符串`（`null`/`undefined`/数字/对象）→ 抛 `PlatformFileIoError('READ_TYPE_ERROR')`；
- 任一 `req.onerror` / `tx.onerror` / `tx.onabort` → `READ_IO_ERROR`，**不会**被误判为 `null`。

`write()` 先校验 `typeof text === 'string'`，配额错误映射 `QUOTA_EXCEEDED`，其余 `WRITE_IO_ERROR`；`remove()` 幂等（不存在的键不报错）；`list()` 失败映射 `LIST_IO_ERROR`。

**R1-02 判定**：源码层满足"缺失 ≠ 非法"，且 IO 错误不会降级为空存档。

## 3. 连接生命周期（R1-02 附带项）

`openIdb()`：

- `onupgradeneeded` + `createIfMissing === false` → `req.transaction.abort()` 并 reject `STORAGE_UNAVAILABLE`；
- `onerror` → `STORAGE_UNAVAILABLE`；
- `onblocked` → `STORAGE_UNAVAILABLE`（并置 `settled`）；
- 迟到 `onsuccess`（blocked/error/abort 之后）→ 立即 `db.close()`，不泄漏连接；
- 每个操作 `finally { db.close() }`；`db.onversionchange` 自动关闭。

## 4. `probeAvailability()` 数据库隔离（NEW-01 / R2-01）

默认 `NO_CREATE`：

| 分支 | 行为 |
|---|---|
| `indexedDB` 不可用 | `available:false, apiSupported:false`，零副作用 |
| `databases()` 抛错 | `available:false, accessible:false`，零副作用 |
| 目标库不存在 | `available:true, databaseExists:false, writable:'NOT_PROBED'`，**不建库** |
| 目标库存在 | `createIfMissing:false` 打开 + `'files'` 只读 `count()`；不建库、不写入、不建 store |
| 无 `files` store | 直接返回，不创建 store |
| `databases()` 不可用 | `databaseExists:'UNKNOWN', accessible:'UNKNOWN_WITHOUT_CREATE'`，零副作用 |

`VERIFY_READ_WRITE`：

- 传入 `probeDatabaseName` 时，必须匹配 `^__idle_fishing_idb_probe__[A-Za-z0-9._-]+$`，且不得等于 `DEFAULT_FORMAL_WEB_IDB_NAME`、也不得等于本 FilePort 的 `databaseName`，否则 `PROBE_DATABASE_REJECTED_NON_ISOLATED_TARGET`（`createdDatabase:false`、`wroteData:false`）。
- 未传入时由 `generateUniqueProbeDatabaseName()` 生成 `__idle_fishing_idb_probe__<ts>_<seq>_<entropy>`（`crypto.randomUUID()` 优先），同页并发不会撞名。
- 先 `idb.databases()` 判存在 → 存在即 `PROBE_TARGET_ALREADY_EXISTS`（`cleanupStatus:'SKIPPED_NOT_OWNED'`，不开放、不写、不删）。
- 打开时以 `onupgradeneeded(oldVersion === 0)` 判定"是否由本次探针创建"；若打开成功但 `createdByThisProbe === false`（枚举→打开之间被别的标签页抢先创建）→ **关闭连接、不写、不删**，返回 `PROBE_TARGET_ALREADY_EXISTS_NOT_CREATED_BY_PROBE`。
- 写入在 `probeDb` 的 `readwrite` 事务内 `put('1','__probe_check__')` + `delete('__probe_check__')`，以 `tx.oncomplete` 判定 `wroteData`。
- 清理 `deleteOwnedProbeDatabase()`：真实 `deleteDatabase`，监听 `success/error/blocked`；`blocked` 后 `cleanupTimeoutMs`（默认 250ms，内部下限 20ms）→ `BLOCKED`；硬超时 `max(grace,2000)`；`settled` 后迟到的 `success` 被**丢弃**，不会把 BLOCKED 篡改成成功。
- 报告字段如实：`createdDatabase`、`wroteData`、`cleanupSucceeded`、`cleanupStatus`、`probeDatabaseName`。

## 5. 独立探针（OBS-01/02/03，本轮自建、未复用候选断言）

探针位于 `probes/obs01-real-blocked-delete.mjs`、`probes/obs02-two-tab-concurrency.mjs`、`probes/obs03-no-create-conditions.mjs`，通过自建 CDP harness（`probes/chrome-harness.mjs`）在隔离临时 profile 中执行；被测模块用自己的 `tsc` 编译到 `evidence/compiled`（不写候选仓库）。

### OBS-01：真实 `deleteDatabase` 被真实第二连接阻塞

- 结果：**11/11 断言通过**（`evidence/obs01/obs01-real-blocked-delete.json`）。
- 关键测量：
  - `blockerOpenedBeforeDelete=1`：删除请求发出时阻塞连接**确实**已建立（`realOpen(name,1)` 成功后**才**调用真实 `deleteDatabase`）。
  - `realDeleteRequestInstances=1`：被观察的是真实 `IDBOpenDBRequest`（`instanceof` 判定）。
  - `realBlockedEvents>=1` 且 `event.isTrusted===true`：阻塞事件由浏览器真实派发（与"注入 synthetic Event"区分；注入计数 `injectedSyntheticEvents` 仅在对照用例中为 1）。
  - 阻塞态报告：`cleanupStatus='BLOCKED'`、`cleanupSucceeded=false`、`available=false`、`createdDatabase=true`、`wroteData=true`；此刻探针库**仍存在**（`dbsAtResolve` 含该名）。
  - 释放阻塞连接后，真实 delete 迟到完成 → 探针库最终被删除，但**报告对象逐字段不变**（`reportAUnchanged=true`）⇒ 迟到完成不改变结果。
  - 对照：注入 synthetic blocked（无真实连接）同样报 `BLOCKED`，但会留下**真实残留探针库**（`injectedResidualPresent=true`），脚本随后真实删除清理 —— 说明"注入 blocked"与"真实 blocked"在副作用上可区分。
  - 业务库 `idle_fishing_fs_v1` / `idle_fishing_fe003_dev_v1` / `idle_fishing_prod_v1` 的 store 与键值快照**逐字节不变**；结束时无残留探针库。

### OBS-02：双真实标签页同名探针并发（事件栅栏，非固定延时）

- 结果：**15/15 断言通过**（`evidence/obs02/obs02-two-tab.json`）。
- 协调方式：`BroadcastChannel` 事件栅栏（`ready`/`go`/`peer-finished`/`cleanup-announced`），并把真实 `deleteDatabase` 延迟到"对端探针已结算"再发出，使 enumerate→open 竞争与所有权判定确定化，而非依赖 sleep。
- 关键结果：
  - 阶段 1（同名 `__idle_fishing_idb_probe__obs02_shared_*` 同时开跑）：**恰好一个**标签页 `createdDatabase=true` 且 `cleanupStatus='DELETED'`；另一个 `createdDatabase=false`、`cleanupStatus='SKIPPED_NOT_OWNED'`、`wroteData=false`、`cleanupSucceeded=false`（既未写入也未代删）；共享名最终不存在。
  - 阶段 2（默认唯一名并发）：两页都 `available=true` 且都 `DELETED`，`probeDatabaseName` 不同，无残留。
  - 阶段 3（对端清理在途时同名调用）：所有者 `available=true`、`cleanupStatus='DELETED'`、其 `deleteDatabase` 被真实调用 1 次；对端调用被 `SKIPPED_NOT_OWNED` 拒绝且不触碰；最终该名不存在。
  - 两页的业务库快照（含 store 版本/数据）前后一致，哨兵值不变；结束时全库列表无任何 `__idle_fishing_idb_probe__*` 残留。

### OBS-03：`NO_CREATE` 八类敌意条件下的零副作用

- 结果：**15/15 断言通过**（`evidence/obs03/obs03-no-create.json`）。
- 快照方法：用"打开即 abort 升级事务"的 create-free 检查器，对 5 个已播种库逐一取 `version + stores + 全键值`，前后逐字节比较；缺失库用同一方法判定"确实不存在"（不会被快照本身创建）。
- 覆盖与结果：

| 条件 | 报告 | 副作用 |
|---|---|---|
| a 目标库不存在 | `databaseExists:false, writable:'NOT_PROBED'` | 无；库仍不存在 |
| b 目标库存在（含 `files`） | `databaseExists:true` | 无；快照不变 |
| c 枚举谎报"不存在"（实际存在，枚举→打开间状态变化） | 走"不存在"分支直接返回 | 无；快照不变 |
| d 枚举谎报"存在"（实际不存在） | `available:false`，`STORAGE_UNAVAILABLE`（升级被 abort） | 无；库仍不存在 |
| e 现有库版本更高（v3 vs 请求 v1） | `available:false, accessible:false` | 无；v3 数据不变 |
| f 真实连接持有 v1 时强制 v2 打开 → 真实 blocked | `available:false`，`blockedEvents≥1` | 无；释放后版本仍为 1，哨兵不变 |
| g1 `files` + 额外 store `other` | 只读 `count('files')` | 无；两 store 数据均不变 |
| g2 仅有外部 store（无 `files`） | 直接返回（不建 store） | 无；不创建 `files` |
| h `indexedDB.databases()` 不可用 | `databaseExists:'UNKNOWN', accessible:'UNKNOWN_WITHOUT_CREATE'` | 无；快照不变 |

## 6. WeChat FilePort（R1-03 边界）

- `probeCapability()`：缺 `wx` / `getFileSystemManager` / `USER_DATA_PATH` / 六个必需方法之一，或 `USER_DATA_PATH` 不可访问，或 `getFileSystemManager()` 抛错 → `available:false` 且给出具体原因；宿主判定（`detectRuntimeEnv`）与 FS 能力判定解耦，**不会**因 FS 缺失而降级为 NODE/MEMORY。
- `read()` 只在 `isTrustedTargetMissingError()` 为真（`code === 'ENOENT'`，或匹配 `(readFileSync|unlinkSync|accessSync|readdirSync|statSync):fail ... no such file or directory`）时返回 `null`；其余一律 `READ_IO_ERROR`。因此 `'filesystem service not found'`、`'device does not exist'` 这类宽泛文案不会被吞成"空存档"（R1-03 红测原缺陷已消除）。
- `list()` 对 `rootDir` 不存在返回 `[]`（ENOENT），其余错误 `LIST_IO_ERROR`；`remove()` 幂等。
- **平台边界**：以上均为 Node 模拟 + 源码审查结论；微信真机/开发者工具 L5/L6 **NOT_RUN**，可靠跨实例锁 **BLOCKED**（见 `DEFERRED_ITEMS.md`）。Node 模拟 ≠ 真机行为。

## 7. 观察项（非阻断）

- **O-1（`read()` 会在库不存在时创建空库）**：`read()` 走 `withDatabase(..., createIfMissing 默认 true)`，首次读取会创建 `idle_fishing_prod_v1` 容器与 `files` store（不写业务数据）。这与"NO_CREATE 探针零建库"的要求不冲突（探针显式 `createIfMissing:false`），且当前正式入口因 ISS-005 保持 `PRODUCTION_UNBOUND` 不触发 initialize。建议后续在正式接线时明确"首次读是否允许建库"的设计口径。
- **O-2（探针 `cleanupTimeoutMs` 语义）**：默认 250ms 在慢设备上可能把"慢但会成功"的删除报为 `BLOCKED`。实现是 fail-closed（不伪报成功），因此是保守偏差而非误报成功；建议真机阶段评估默认值。
- **O-3（`deleteOwnedProbeDatabase` 的 `sawBlocked` 分支）**：`blocked` 后若在 `blockedGrace` 内又收到 `success`，会走 `finish({deleted:true,status:'DELETED'})`（真实删除确实完成），这是正确的；但硬超时文案里同时出现 `max(blockedGrace,2000)` 与 `blockedGrace` 两个量，属可读性问题，不影响行为。

## 8. 结论

R1-02（缺失 vs 非法、连接清理、探针副作用失真）与 R1-03（域/路径防别名、宽泛 `not found` 吞噬）在源码层与独立运行层均已关闭；NEW-01（探针库隔离）在严格意义上成立：唯一内部名、拒绝既有目标、只在自建库上写入、等待真实删除完成、如实报告、失败不伪报成功。**判定：CLOSED**，附 3 项非阻断观察。
