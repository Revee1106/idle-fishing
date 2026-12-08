# FE-003-R1 整改实现报告（Implementation Report）

## 1. 修改范围与受保护边界

本轮仅修改前端与前端测试目录下 9 个既有文件，并新增 `tests/frontend/fe-003-r1/` 及本报告目录 `reports/frontend/FE-003-R1/`：

| 文件 | 对应整改 | 变更摘要 |
| --- | --- | --- |
| [`apps/game-client/scripts/sync-be009-runtime.mjs`](../../../apps/game-client/scripts/sync-be009-runtime.mjs) | R1-01 | 增加 110 份输入与配置文件完整性摘要 `inputDigestSha256`；生成与验证 `fe003-trusted-build-cache.json`；`--build` 先清空 `packages/*/dist` 再干净编译；`--strict-cache` 拒绝无缓存或篡改；校验 1:1 `.mjs`/`.d.mts` 与 `.js`/`.d.ts` 配对及零残留模块；任何失败均清理 `runtime-dist` 与清单（fail-closed） |
| [`apps/game-client/scripts/build-cocos.mjs`](../../../apps/game-client/scripts/build-cocos.mjs) | R1-01 | 正式/开发 Cocos 构建调用 `sync-be009-runtime.mjs` 时强制传入 `--build` 并捕获失败清理既有输出 |
| [`apps/game-client/scripts/prepare-cc-declarations.mjs`](../../../apps/game-client/scripts/prepare-cc-declarations.mjs) | R1-01 | 移除原基于文件存在性的早退分支，每次均强制执行 `sync-be009-runtime.mjs` 核验来源与声明，再校验关键 `.d.ts`/`.d.mts` 存在 |
| [`tests/frontend/fe-002-r1/audit-build-isolation.mjs`](../../../tests/frontend/fe-002-r1/audit-build-isolation.mjs) | R1-01 | 审计默认仓库构建目录的 `web-mobile`、`wechatgame`、`web-mobile-fe003-dev` 时，新增 `fe003_be009_runtime_provenance_verified` 检查项，实测比对 `fe003-runtime-provenance.json`、`fe003-trusted-build-cache.json`、`runtime-dist` 全文件清单位移摘要及 `contracts/dist/index.d.ts` SHA-256 |
| [`apps/game-client/assets/scripts/platform/PlatformTypes.ts`](../../../apps/game-client/assets/scripts/platform/PlatformTypes.ts) | R1-03 | 新增 `sanitizeStorageDomain()`；收紧 `sanitizeRelativeStoragePath()` 与 `sanitizeRelativeListDir()`，彻底移除 `.trim()`、斜杠分割折叠及隐式改写，严格限制为匹配 `^[A-Za-z0-9._-]+$` 且无 `..`/空白/斜杠的平坦文件与单段域 |
| [`apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts`](../../../apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts) | R1-02 / R1-03 | `read()` 在同一 `readonly` 事务中并发执行 `store.count(key)` 与 `store.get(key)`：仅 `keyCount === 0` 返回 `null`，`typeof value === 'string'` 返回字符串，其余存在键（含 `null`/`undefined`/number/object/boolean/Uint8Array）一律抛 `PlatformFileIoError('READ_TYPE_ERROR', ...)`；`openIdb()` 处理 `onerror`/`onblocked`/`createIfMissing=false` 并立即关闭迟到 `onsuccess` 连接；`probeAvailability()` 默认 `'NO_CREATE'` 零建库零写入，新增可选 `'VERIFY_READ_WRITE'` 隔离探针库模式；构造校验 `storageDomain` 与 `databaseName` 且 `list()` 过滤单段键防子路径穿透 |
| [`apps/game-client/assets/scripts/platform/WeChatFsFilePort.ts`](../../../apps/game-client/assets/scripts/platform/WeChatFsFilePort.ts) | R1-03 | `namespaceDir` 接入 `sanitizeStorageDomain()`；`isTrustedTargetMissingError()` 收紧为仅匹配 `err.code === 'ENOENT'` 或前缀可信的 `no such file or directory`，拒绝吞掉广义 `not found` / `not exist` 错误 |
| [`apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts`](../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts) | R1-03 | 校验 `ports.storageDomain` 非空及合法格式，非法格式写入 `STORAGE_DOMAIN_INVALID` 阻断原因而不隐式 `trim()` |
| [`apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts`](../../../apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts) | R1-03 / R1-04 | `?domain=` 取消 `.trim()` 以便入口实测非法域阻断；在隔离测试 `Fe003DevFilePortProxy` 新增 `PAUSE_BEFORE`/`PAUSE_AFTER` 故障模式及 `waitForPausedFileOp`、`resumePausedFileOp`、`getPausedFileOp` 测试探针，支撑 `R1-04` 真实持锁关页 |

## 2. 受保护基线零差异证明

经 `git diff --stat 03c64fc6` 与 `git diff --stat 5c82bab6` 核实（见 [`evidence/10-protected-diffs.log`](evidence/10-protected-diffs.log)）：
- `packages/`、`docs/`、`config/`、`package.json`、`package-lock.json`、`tsconfig.base.json`、`tsconfig.test.json`、`tsconfig.cocos-consumer.json`、`tests/backend/`：**0 改动**。
- `reports/frontend/FE-003/`、`reports/frontend/FE-003-PRE/`、`reports/frontend/FE-002-FINAL/`、`reports/frontend/FE-002-R1/`、`reports/frontend/FE-002/`、`reports/frontend/FE-001-REWORK-03/`、`reports/frontend/FE-000/`、`reports/backend/`、`reports/integration/`：**0 改动**。
- 未接入任何 `BE-010` 内容。
