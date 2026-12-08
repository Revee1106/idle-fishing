# FE-003-R2 IndexedDB 探针数据库隔离报告 (`PROBE_DATABASE_ISOLATION_REPORT.md`)

- **对应要求**：R2-01 / NEW-01（P1）
- **实现文件**：[WebIndexedDbFilePort.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts)
- **Chrome 专项验证脚本**：[verify-fe003-r2-chrome.mjs](file:///E:/idle-fishing-frontend/tests/frontend/fe-003-r2/verify-fe003-r2-chrome.mjs)

## 1. 原始缺陷复现（红测）

在 R1 候选 `6126fa4e5e46d48151bc882d400a826d678f4a7c` 上运行隔离 Chrome Profile 实测（证据：[r2-01-red-chrome.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-01-red-chrome.json)），仅 `3/10` 断言通过：

1. **任意已有库可被读写后删除**：对预设哨兵数据的 S0 遗留库 `idle_fishing_fs_v1`、经由另一 `FilePort` 指向的 FE-003 开发库 `idle_fishing_fe003_dev_v1`、以及预创建的探针前缀库 `__idle_fishing_idb_probe__existing_foreign`，R1 均返回 `available: true, writable: true, createdDatabase: false, wroteData: true`，并执行 `idb.deleteDatabase()`，导致上述 3 个数据库随后从 `indexedDB.databases()` 中永久消失。
2. **未等待删除完成**：正常 `VERIFY_READ_WRITE` 返回时，`idle_fishing_absent_formal_check__probe` 仍残留在 `indexedDB.databases()` 中。
3. **副作用与清理失败字段失真**：新建临时库后仍报告 `createdDatabase: false`；拦截 `deleteDatabase` 触发 `onblocked` 或 `onerror` 时，仍返回 `available: true, writable: true, reason: null`。

## 2. 定点整改措施

在 [WebIndexedDbFilePort.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts#L26-L650) 实施以下封闭整改：

1. **内部唯一临时探针命名与严格前缀白名单**：
   - 新增常量 `ISOLATED_PROBE_DB_PREFIX = '__idle_fishing_idb_probe__'` 与正则 `ISOLATED_PROBE_DB_PATTERN = /^__idle_fishing_idb_probe__[A-Za-z0-9._-]+$/`。
   - 未显式传 `probeDatabaseName` 时，由 `generateUniqueProbeDatabaseName()` 结合时间戳、递增序列 `probeSequence` 与 `crypto.randomUUID()` 生成每次调用唯一的隔离临时库名。
   - 显式传入 `probeDatabaseName` 时，除拒绝 `DEFAULT_FORMAL_WEB_IDB_NAME` 与 `this.databaseName` 外，强制要求匹配 `ISOLATED_PROBE_DB_PATTERN`，从白名单根源阻断任何业务库/开发库/第三方库（如 `idle_fishing_fs_v1`、`idle_fishing_fe003_dev_v1`），拒绝时直接零建库、零写入、零删除返回。
2. **预存在库双重拒绝机制**：
   - 在打开前通过 `idb.databases()` 校验：若目标名已存在，直接返回 `cleanupStatus: 'SKIPPED_NOT_OWNED'`, `createdDatabase: false`, `wroteData: false`。
   - 在 `openOwnedNewProbeDb()` 中监控 `onupgradeneeded(ev)`：仅当 `ev.oldVersion === 0` 时标记 `createdByThisProbe = true`。若竞态下库已存在导致 `onsuccess` 时 `!createdByThisProbe`，立即关闭连接，既不写入也不调用 `deleteDatabase`。
3. **严格异步删除等待与真实副作用汇报**：
   - 读写探针事务关闭连接后，由 `deleteOwnedProbeDatabase()` 真正等待 `idb.deleteDatabase(probeDbName)` 完成：
     - `onsuccess` -> `{ deleted: true, status: 'DELETED' }`
     - `onerror` -> `{ deleted: false, status: 'ERROR' }`
     - `onblocked` -> 在有限宽限窗（`cleanupTimeoutMs` 默认 `250ms`）内等待释放；未释放则结算 `{ deleted: false, status: 'BLOCKED' }`，其后迟到的 `onsuccess`/`onerror` 安全忽略且不覆写失败结论。
   - `WebIdbAvailabilityReport` 新增并如实输出 `probeDatabaseName`、`createdDatabase`、`wroteData`、`cleanupSucceeded` 与 `cleanupStatus`；只要删除未成功，即使写入测试成功，也必须报告 `available: false` 与明确的清理失败原因。
4. **`NO_CREATE` 零副作用与正式入口约束**：
   - 默认 `'NO_CREATE'` 保持零建库、零对象仓库创建、零写入（`createdDatabase: false`, `wroteData: false`, `cleanupStatus: 'NOT_APPLICABLE'`）。
   - `MainGame.scene`（[FormalGameBootEntry.ts](file:///E:/idle-fishing-frontend/apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts)）当前未调用 `probeAvailability()`，正式入口在缺失 ISS-005 时零建立 `idle_fishing_prod_v1` 数据库，亦已继续实测确认。

## 3. Chrome 10 项红绿对比实测（`r2-01-red-chrome.json` vs `r2-01-green-chrome.json`）

| 场景 | 内容 | R1 红测 (`6126fa4`) | R2 绿测 (`FINAL_GREEN_R2`) | 证据关键字段 |
|---|---|---|---|---|
| 1 | 预置 S0 遗留库 `idle_fishing_fs_v1` 并指定为探针目标 | **FAIL**（写入并删除 S0 库） | **PASS** | `available=false, createdDatabase=false, wroteData=false, reason=PROBE_DATABASE_REJECTED_NON_ISOLATED_TARGET: idle_fishing_fs_v1`；哨兵完整保留 |
| 2 | 预置 FE-003 Dev 库 `idle_fishing_fe003_dev_v1`，从另一 FilePort 指向 | **FAIL**（写入并删除 Dev 库） | **PASS** | `available=false, reason=PROBE_DATABASE_REJECTED_NON_ISOLATED_TARGET: idle_fishing_fe003_dev_v1`；哨兵完整保留 |
| 3 | 指向正式生产库 `idle_fishing_prod_v1` | PASS | **PASS** | 拒绝且 `PROD_SENTINEL` 完整 |
| 4 | 指向当前 FilePort 自身 `this.databaseName` | PASS | **PASS** | 拒绝且 `OTHER_PORT_SENTINEL` 完整 |
| 5 | 已存在同名隔离前缀库 `__idle_fishing_idb_probe__existing_foreign` | **FAIL**（打开写入并删除已有前缀库） | **PASS** | `available=false, createdDatabase=false, wroteData=false, cleanupSucceeded=false, cleanupStatus=SKIPPED_NOT_OWNED`；`FOREIGN_PROBE_SENTINEL` 保留 |
| 6 | 两个并发 `VERIFY_READ_WRITE` 探针 | **FAIL**（同固定 `__probe` 相互干扰且未清理完） | **PASS** | 各自生成唯一 `probeDatabaseName` 且互不相等，两者均 `cleanupSucceeded=true`，调用结束后无残留 |
| 7 | 正常探针创建、写入、关闭与等待删除完成 | **FAIL**（`createdDatabase=false` 且返回时尚未删完） | **PASS** | `available=true, writable=true, createdDatabase=true, wroteData=true, cleanupSucceeded=true, cleanupStatus=DELETED`；返回瞬间库表即已清除 |
| 8 | 删除被 `onblocked`（含超时后迟到 `onsuccess`）或 `onerror` | **FAIL**（伪报 `available=true`） | **PASS** | `c8Blocked`：`available=false, createdDatabase=true, wroteData=true, cleanupSucceeded=false, cleanupStatus=BLOCKED`；`c8Error`：`cleanupStatus=ERROR, available=false` |
| 9 | 默认 `NO_CREATE` 对不存在与已存在库副作用核查 | PASS | **PASS** | 对不存在库 zero create；对已存在库只读 count，均 `createdDatabase=false, wroteData=false` |
| 10 | 最终全库表与哨兵核查 | **FAIL**（仅余 2 库） | **PASS** | 精确保留 5 个预设库及全部 ObjectStore 与哨兵数据，零临时探针残留 |

## 4. 剩余边界

- `MainGame.scene` 当前未调用 `probeAvailability()`，若未来正式入口接入可用性预检，仍需使用默认的 `'NO_CREATE'` 或严格隔离探针策略并结合实际业务入口验证。
