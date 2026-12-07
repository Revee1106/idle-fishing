# FE-003-R1 运行时来源与构建完整性报告（Runtime Provenance Report）

## 1. 原候选问题核查与红线复现（`5c82bab6`）

原候选 `5c82bab6` 存在两处来源证明缺口（实测证据见 [`evidence/01-red-baseline-5c82bab6.json`](evidence/01-red-baseline-5c82bab6.json)）：
1. **默认同步盲信陈旧 `dist/`**：在源码与 `BE-009` 零差异前提下，篡改 `packages/game-application/dist/cocos/save-repository.mjs` 并投递多余文件后，无参运行 `sync-be009-runtime.mjs` 返回退出码 `0`（`builtDuringSync=false`），直接将伪造文件复制到 `runtime-dist/` 并生成有效 `provenance`。
2. **声明准备跳过同步校验**：`prepare-cc-declarations.mjs` 在检测到 `runtime-dist` 关键 `.d.mts` 存在后直接早退返回 `0`，即使同步链路或声明已失效也未触发来源验证。

## 2. R1-01 可信构建与来源核验机制

[`apps/game-client/scripts/sync-be009-runtime.mjs`](../../../apps/game-client/scripts/sync-be009-runtime.mjs) 现执行严格三段防线：
1. **Git 祖先与源码零差异检查**：验证 `HEAD` 以 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 为祖先、`packages/contracts|game-core|game-config|game-application|docs/interfaces|config/` 与冻结 `BE-009` 零差异、后端受保护目录无未提交/未跟踪修改，并确认 `package.json` / `package-lock.json` / `tsconfig*.json` 完整。
2. **全量输入摘要 + 可信构建缓存校验**：
   - 计算全量 110 项构建输入摘要 `inputDigestSha256`（含 `packages/*/src|scripts|package.json|tsconfig.json`、根清单、`tsconfig.base.json` 等）。
   - 记录实际 `dist` 全量文件清单（Node `.js`/`.d.ts` 与 Cocos `.mjs`/`.d.mts`）到 `fe003-trusted-build-cache.json`，校验全文件 SHA-256、模块数量、无额外残留及 1:1 `.mjs`↔`.d.mts`、`.js`↔`.d.ts` 配对完整性。
   - **正式构建强制干净重编**：[`build-cocos.mjs`](../../../apps/game-client/scripts/build-cocos.mjs) 总是传入 `--build`，先删除 `packages/*/dist` 再从 `BE-009` 冻结源码干净全量构建。
   - **缓存复用条件**：测试 runner 等无 `--build` 调用仅当工作区存在完全匹配的 `fe003-trusted-build-cache.json` 且逐文件校验全数通过时方可直接复用（标注 `provenanceSource: "VERIFIED_TRUSTED_BUILD_CACHE"`, `builtDuringSync: false`）；否则 `--strict-cache` 立即失败清理，普通调用自动回退删除陈旧 `dist` 后全量干净重编（标注 `provenanceSource: "CLEAN_SOURCE_BUILD"`, `builtDuringSync: true`）。
3. **审计与失败关闭**：[`prepare-cc-declarations.mjs`](../../../apps/game-client/scripts/prepare-cc-declarations.mjs) 总是调用 `sync-be009-runtime.mjs`；[`audit-build-isolation.mjs`](../../../tests/frontend/fe-002-r1/audit-build-isolation.mjs) 实测核验 `fe003-runtime-provenance.json`、`fe003-trusted-build-cache.json` 与 `runtime-dist`、`contracts/dist/index.d.ts` 一致性；任何一步失败均删除 `runtime-dist`、构建输出与来源/缓存清单。

## 3. 本轮实测产出校验数值

- `inputFileCount`: **`110`**
- `inputDigestSha256`: `bdfd8a50c22c7c0865f3575c90afb1b0e205152d7de9be221ed9fad1b11ec78d`
- `syncedFileCount`: **`160`**（`80` `.mjs` + `80` `.d.mts`，排除 `18` 个遗留 spike/acceptance 文件）
- `combinedManifestSha256`: `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`
- `contractsDistIndexDtsSha256`: `cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`
- `trustedCacheManifestSha256` (`allDistManifestSha256`): `2e3a6e260c0b0920d7445bbb1b27c20fa140eeb4fb075eabb77640f8a04c7984`
- 模块卫生审计：`bareWorkspaceImports=0`, `nodeOnlyImports=0`, `cjsSyntaxCount=0`, `unresolvableTsImports=0`, `brokenRelativeImports=0`。

## 4. 8 项独立红绿用例汇总

[`r1-01-provenance.test.mjs`](../../../tests/frontend/fe-003-r1/r1-01-provenance.test.mjs) 在无共享 Junction 的独立临时 Git 克隆与独立 `npm ci` 环境中全部通过（`7/7` `it` 用例覆盖全部 8 个规定场景，见 [`evidence/node-fe-003-r1.log`](evidence/node-fe-003-r1.log)）：
1. 固定源码正常但存在陈旧 `dist/`（无缓存）：`--strict-cache` 拒绝并清空输出；默认模式丢弃陈旧 `dist` 并干净重编出精确摘要。
2. 合法名称模块 `save-repository.mjs` 内容被篡改：`--strict-cache` 拒绝并清理 `runtime-dist`；重编恢复。
3. 缺失模块与额外残留模块：新增 `extra-residual.mjs` 或删除 `save-format.mjs` 均被 `--strict-cache` 拒绝，干净重编后彻底清除残留。
4. `.d.mts` 声明不匹配且 `prepare-cc-declarations.mjs` 永不跳过：删除 `save-repository.d.mts` / `ports.d.mts` 被拒绝；当 `temp/declarations` 与 `.d.mts` 均已存在但源码受污染时，运行 `prepare-cc-declarations.mjs` 仍被阻断失败。
5. 来源清单篡改/缺失：`contractsDistIndexDtsSha256` 失配后 `--strict-cache` 失败并清理，缺失 provenance 导致 `audit-build-isolation.mjs` 拒绝报告通过。
6. 后端受保护源码改动：`packages/game-core/src/faults.ts` 追加注释后，`sync-be009-runtime.mjs` 与 `build-cocos.mjs web-mobile` 均 fail-closed 并清除陈旧 `build/web-mobile`。
7. 正常干净 checkout：从无 `dist/`、无 `runtime-dist/` 出发完整编译并输出精确 SHA-256（`provenanceSource="CLEAN_SOURCE_BUILD"`）。
8. 正常可信构建产物复用：`--strict-cache` 成功复用且 `builtDuringSync=false`（`provenanceSource="VERIFIED_TRUSTED_BUILD_CACHE"`）。
