# FE-003-R2 运行时可信来源闭环报告 (`RUNTIME_PROVENANCE_REPORT.md`)

- **对应要求**：R2-02 / NEW-02（P2）
- **实现文件**：
  - [be009-frozen-fingerprint.mjs](file:///E:/idle-fishing-frontend/apps/game-client/scripts/be009-frozen-fingerprint.mjs)（新增独立冻结指纹与共享校验模块）
  - [sync-be009-runtime.mjs](file:///E:/idle-fishing-frontend/apps/game-client/scripts/sync-be009-runtime.mjs)
  - [audit-build-isolation.mjs](file:///E:/idle-fishing-frontend/tests/frontend/fe-002-r1/audit-build-isolation.mjs)
- **专项测试文件**：[r2-02-provenance.test.mjs](file:///E:/idle-fishing-frontend/tests/frontend/fe-003-r2/r2-02-provenance.test.mjs)

## 1. 原始问题复现（红测）

在 R1 候选 `6126fa4e5e46d48151bc882d400a826d678f4a7c` 的独立干净临时克隆（独立 `npm ci`）上执行 6 场景验证（[r2-02-red-provenance.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-02-red-provenance.log)），结果为 `2/6` PASS、`4/6` FAIL：

- **Scenario 1（篡改合法 `.mjs` 并同步重算 cache 摘要）**：R1 `sync-be009-runtime.mjs --strict-cache` **退出码 0 放行**（因仅核对了 `cache.allDistManifestSha256` 自报值）。
- **Scenario 2（联合伪造 cache + provenance + `runtime-dist` 摘要一致）**：R1 `audit-build-isolation.mjs --targets=web-mobile` **退出码 0 放行**。
- **Scenario 3（篡改 `packages/contracts/dist/index.d.ts` 并联合重算 cache + provenance）**：R1 `audit-build-isolation.mjs` **退出码 0 放行**。
- **Scenario 4（变更构建输入 `tsconfig.base.json`，保留旧 cache + provenance 自报旧 `inputDigestSha256`）**：R1 `audit-build-isolation.mjs` **退出码 0 放行**（未重算磁盘实际输入）。

## 2. 独立指纹闭环加固方案

1. **独立可信 BE-009 冻结基准模块**（[be009-frozen-fingerprint.mjs](file:///E:/idle-fishing-frontend/apps/game-client/scripts/be009-frozen-fingerprint.mjs)）：
   - 显式固化已验证冻结 BE-009（`03c64fc6e1057c9cee8c813450d1b43b447384f4`）运行时基线常量 `FROZEN_BE009_RUNTIME_FINGERPRINT`：
     - `expectedSyncedFileCount = 160`
     - `expectedMjsModuleCount = 80`
     - `expectedDmtsDeclarationCount = 80`
     - `expectedCombinedManifestSha256 = 3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`
     - `expectedContractsDistIndexDtsSha256 = cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`
     - `expectedTypeScriptVersion = 5.9.3`、`cocosCreatorVersion = 3.8.8`
   - 提供供 `sync-be009-runtime.mjs` 与 `audit-build-isolation.mjs` 共用的磁盘实算函数：`verifyBe009GitProvenance`、`getActualToolchainMetadata`、`computeBe009InputDigest`、`collectAllPackageDistInventory`、`auditFilteredCocosRuntimeAndDeclarations`、`verifyAgainstFrozenBe009Fingerprint` 与 `verifyRuntimeDistDirectoryParity`。
2. **工具链与构建输入完整指纹化**：
   - `computeBe009InputDigest` 将 `node=${toolchain.node}`、`ts=${toolchain.typescript}`、`tscSha256=${toolchain.typescriptCompilerSha256}`、`cocos=${toolchain.cocosCreator}` 及 111 个输入文件（`packages/*` 源码与配置、根清单与三个 `tsconfig*.json`、`sync-be009-runtime.mjs`、`be009-frozen-fingerprint.mjs`）全部纳入 SHA-256。
   - 在 `fe003-trusted-build-cache.json` 与 `fe003-runtime-provenance.json` 中显式记录 `toolchain`：`node=v24.20.0`、`v8=13.6.233.17-node.53`、`platform=win32`、`arch=x64`、`typescript=5.9.3`、`typescriptLockResolved=5.9.3`、`typescriptCompilerSha256=2cffde0b8c6760dfb0b5b0382bbb7e00ba6a8b2d981b9205b256a700a481d983` 及 3 个根 tsconfig SHA-256。
3. **同步脚本与隔离审计双重闭环校验**：
   - `sync-be009-runtime.mjs`：在 `validateTrustedCache()`、干净重建后、`runtime-dist/` 复制后均直接基于磁盘实际文件计算并强制比对 `FROZEN_BE009_RUNTIME_FINGERPRINT`；任一项不符立即 fail-closed 并清理 `runtime-dist/`、provenance 与 cache。保留 `--build` 在正式 `build-cocos.mjs` 中的强制干净重编。
   - `audit-build-isolation.mjs`：对默认仓构建根中的 `web-mobile`、`wechatgame`、`web-mobile-fe003-dev` 独立执行 `verifyBe009GitProvenance`、重算磁盘 `inputDigestSha256`、重算 `packages/*/dist` 清单、`verifyRuntimeDistDirectoryParity`（确认 `runtime-dist/` 与 `packages/*/dist/cocos` 逐字节一致且 1:1 配对）及 `verifyAgainstFrozenBe009Fingerprint`，不再仅比对自报 JSON 字段。

## 3. 实测摘要与工具链观测值（`FE-003-R2` 最新运行）

| 指标 | 本轮观测值 | 证据来源 |
|---|---|---|
| BE-009 Verified SHA | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | [fe003-runtime-provenance.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/fe003-runtime-provenance.json) |
| Node.js / V8 | `v24.20.0` / `13.6.233.17-node.53` (`win32/x64`) | 同上 |
| TypeScript / `tsc.js` SHA-256 | `5.9.3` / `2cffde0b8c6760dfb0b5b0382bbb7e00ba6a8b2d981b9205b256a700a481d983` | 同上 |
| 输入文件数 / `inputDigestSha256` | `111` / `e691c70e780f465daf53258036097d4ac3f4f3210389212bcb9b4183ce876230` | 同上 |
| 同步文件 / `.mjs` / `.d.mts` | `160` / `80` / `80`（排除 legacy `spike/` 与 `acceptance/` 18 文件） | 同上 |
| `combinedManifestSha256` | `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9` | 同上 |
| `contractsDistIndexDtsSha256` | `cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781` | 同上 |
| `allDistManifestSha256` | `2e3a6e260c0b0920d7445bbb1b27c20fa140eeb4fb075eabb77640f8a04c7984` | [fe003-trusted-build-cache.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/fe003-trusted-build-cache.json) |

## 4. 绿测结果与剩余约束

- `r2-02-provenance.test.mjs`：**`6/6` PASS**（Scenario 1..6 全部通过，见 [r2-02-green-provenance.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-02-green-provenance.log)）。
- `r1-01-provenance.test.mjs`（含 `node-fe-003-r1.log`）：**`7/7` cases PASS**。
- `sync-be009-runtime.mjs --strict-cache` & `audit-build-isolation.mjs`（4 目标）：均为 **`PASS`**。
- **剩余边界**：若其它受支持平台/Node/TypeScript 环境后续编出非逐字节一致的产物，本校验机制将明确报错拒绝而不会自动接受或改写冻结指纹，需按规定上报设计方裁决。
