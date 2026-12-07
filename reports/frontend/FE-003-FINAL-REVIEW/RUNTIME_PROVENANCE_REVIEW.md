# RUNTIME_PROVENANCE_REVIEW（R1-01 / R2-02 独立复核）

- 被审候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`（`dev/fe-003`，detached HEAD 独立克隆）
- 冻结基线：BE-009 `03c64fc6e1057c9cee8c813450d1b43b447384f4`（归档 `f152de61fd5a4adeba14991e5dc3489d92eb0105`）
- 复核环境：Node `v24.20.0` / TypeScript `5.9.3` / Cocos Creator `3.8.8`（`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`，FileVersion 3.8.8）
- 结论：**PASS**（未发现阻断缺陷；有 2 项非阻断观察，见 §7）

## 1. 复核对象与主张

开发者主张（`reports/frontend/FE-003-R2/RUNTIME_PROVENANCE_REPORT.md`、`ISSUE_CLOSURE_MATRIX.md` R2-02 行）：

1. `sync-be009-runtime.mjs` 的信任链不再依赖自报摘要，而是与独立冻结指纹 `be009-frozen-fingerprint.mjs` 双向校验；
2. `--strict-cache` 与 `audit-build-isolation.mjs` 会从磁盘重算输入摘要、`packages/*/dist` 清单与 `runtime-dist` 1:1 校验；
3. 冻结指纹为 160 文件 / 80 `.mjs` / 80 `.d.mts` / `combinedManifestSha256=3353d7f4…` / `contractsDistIndexDtsSha256=cfa162f6…`；
4. 6 项独立克隆用例 6/6 通过。

上述主张不作为结论，以下为独立复核。

## 2. 源码级复核（未修改候选源码）

### 2.1 `apps/game-client/scripts/be009-frozen-fingerprint.mjs`

- `EXPECTED_BE009_SHA`、`COCOS_VERSION`、`FROZEN_BE009_RUNTIME_FINGERPRINT`（160/80/80 + 两个 SHA-256 + `expectedTypeScriptVersion=5.9.3`）为模块常量，`Object.freeze`。
- `verifyBe009GitProvenance()` 实施 4 项硬门禁：
  1. `git merge-base --is-ancestor <BE-009> HEAD`；
  2. `git diff --name-only <BE-009> HEAD -- <9 个受保护路径>` 必须为空；
  3. `git status --porcelain -uall -- <受保护路径>` 必须为空（含未跟踪文件）；
  4. 非 git 仓库直接失败。
- `computeBe009InputDigest()` 的输入集合 = 根 `package.json`/`package-lock.json`/3 个 `tsconfig*.json` + **两个 sync 脚本自身** + 4 个 `packages/*` 全部源码（排除 `dist`/`node_modules`/`.git`），行格式 `sha256  rel`，并混入 `node`/`ts`/`tsc.js`/`cocos` 版本 → 输入被篡改时摘要必然变化。
- `auditFilteredCocosRuntimeAndDeclarations()` 从磁盘遍历 `packages/*/dist/cocos`，统计 `.mjs`/`.d.mts` 并做 1:1 配对，排除 `game-core` 的 `spike/`、`acceptance/`；`combinedManifestSha256` 由真实文件哈希拼行再取 SHA-256。
- `verifyAgainstFrozenBe009Fingerprint()` 校验 pairing、文件数、`.mjs` 数、`.d.mts` 数、`contracts/dist/index.d.ts` 哈希、combined 哈希，任一不符即返回错误（调用方 fail-closed）。
- `verifyRuntimeDistDirectoryParity()` 额外做 `runtime-dist` ↔ `packages/*/dist` 的逐文件 `sha256`/`bytes`/相对路径 1:1 比对。

**判定**：指纹是独立常量而非从产物自报；篡改产物无法通过（除非同时改脚本，而脚本自身也在输入摘要内 —— 见 §7 观察 O-2 的边界）。

### 2.2 `apps/game-client/scripts/sync-be009-runtime.mjs`

- `--build`：先 `rmSync(packages/<pkg>/dist)` 全清，再依次执行 5 条构建命令（`build:contracts`、`build:config`、`build:cocos`、`build:application`、`build:cocos:application`），随后校验配对，`provenanceSource=CLEAN_SOURCE_BUILD`。
- 默认模式：先 `validateTrustedCache()`；不合法则打印原因并**重新干净构建**；`--strict-cache`/`--no-build` 时不合法直接 fail-closed 并 `cleanOutputsOnFailure()`（删除 `runtime-dist`、provenance、cache）。
- `validateTrustedCache()` 校验项：schema、`backendVerifiedSha`、Node/TS 版本、`inputDigestSha256`、`packages/*/dist` 清单（逐条 `relativePath`/`bytes`/`sha256`，含缺/多文件）、**独立冻结指纹**（`auditFiltered…` + `verifyAgainst…`，注释明确"never trust self-reported cache alone"）、与冻结常量一致的 `contractsDistIndexDtsSha256`/`combinedManifestSha256`；strict 模式额外校验 `build/fe003-runtime-provenance.json` 与磁盘/cache/指纹一致。
- 同步阶段：先 `rmSync(destRoot)` 再拷贝，逐文件校验 copy 前后 SHA-256 相等；对每个 `.mjs` 做 ESM 卫生审计（禁止 `@idle-fishing/*` bare specifier、`node:` 内建、`.ts`/`.js` 相对导入、CommonJS、`process.env`/`Buffer`），并校验所有相对导入目标存在。
- 失败路径 `cleanOutputsOnFailure()` 同时清 `runtime-dist`、默认与自定义 provenance、cache。

**判定**：与主张一致。信任链为"git 冻结基线 → 源码输入摘要 → 干净重建 → 独立指纹 → 逐文件拷贝校验 → 目标目录二次独立指纹"。

### 2.3 `tests/frontend/fe-002-r1/audit-build-isolation.mjs`（R2 新增段）

- 仅在 `--build-root` 为默认 `apps/game-client/build` 且目标含 `web-mobile`/`wechatgame`/`web-mobile-fe003-dev` 时，执行 `fe003_be009_runtime_provenance_verified`：
  - 独立重算 git 溯源、`inputDigestSha256`、`packages/*/dist` 清单、`runtime-dist` 配对与冻结指纹；
  - 与 `fe003-runtime-provenance.json` / `fe003-trusted-build-cache.json` 的 `inputDigestSha256`、`trustedCacheManifestSha256`、`combinedManifestSha256`、`contractsDistIndexDtsSha256`、`syncedFileCount`/`mjsModuleCount`、Node/TS 版本逐项比对。
- 前端产物侧另有：`formal_zero_dev_modules_registered`、`formal_zero_dev_markers_in_artifacts`、`formal_required_production_symbols_present`、`formal_zero_node_builtins`、`formal_web_zero_spike_assets`、`wechat_zero_dev_subpackages`。

**判定**：主张成立。**边界**：该段不校验产物内嵌运行时字节（见 OBS-04 与 §7 观察 O-1）。

### 2.4 `apps/game-client/scripts/build-cocos.mjs` / `prepare-cc-declarations.mjs`

- `build-cocos.mjs` 在 Cocos 构建**之前**以 `spawnSync(process.execPath, [sync-be009-runtime.mjs, '--build'])` 强制干净重建运行时，失败即中止；构建结束后调用 `audit-build-isolation.mjs --targets=<target>`，任一失败即删除输出并 exit≠0（`fs.rmSync(outDir)` 在 try 起始处即执行，保证失败不留旧产物）。
- `prepare-cc-declarations.mjs` 每次 typecheck 都调用 `sync-be009-runtime.mjs`（不带 `--build`，走 cache 校验），因此 `r1-01` 红测中"存在 `.d.mts` 就跳过同步"的旧缺陷在代码层已消除；声明确实由真实 Cocos CLI 在隔离 staging 目录生成，`hasValidDeclarations()` 校验 4 个必需文件非空。

## 3. 独立运行证据（本次审核复现）

| 验证 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 干净重建 + 严格缓存 | `node apps/game-client/scripts/sync-be009-runtime.mjs --build`（6 次 Cocos 构建各自内嵌执行） | exit 0，`provenanceSource=CLEAN_SOURCE_BUILD` | `evidence/stage-e/C00-build-web-mobile.log` … `C05-build-s0.log` |
| 严格缓存（最终） | `sync-be009-runtime.mjs --strict-cache` | exit 0 | `evidence/stage-e/C10-sync-strict-cache.log` |
| 产物/输入一致性 | `audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev` | `OVERALL: PASS`，detail `combined=3353d7f4…` `node=v24.20.0` `ts=5.9.3` | `evidence/stage-e/isolation-audit.json` |
| 自报摘要闭环 | `node --test tests/frontend/fe-003-r2/r2-02-provenance.test.mjs` | 6/6 PASS（含伪造 cache、联合伪造 provenance+runtime-dist、篡改 `index.d.ts`、输入变更、损坏 cache、干净重建） | `evidence/stage-e/N10-r2-02-provenance.log` |
| 实际 provenance 数值 | 读取 `apps/game-client/build/fe003-runtime-provenance.json` | `syncedFileCount=160`、`mjsModuleCount=80`、`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`、`contractsDistIndexDtsSha256=cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`、`node=v24.20.0`、`typescript=5.9.3` | `evidence/obs04/obs04-artifact-provenance.json` |
| 保护基线零差异 | `git diff f152de61…HEAD -- packages docs config tests/backend apps/simulator reports/backend package.json package-lock.json tsconfig*` | 输出为空 | `evidence/A-git-identity.log` |
| 冻结 commit 祖先性 | `git merge-base --is-ancestor 03c64fc6…HEAD` | YES | `evidence/A-git-identity.log` |

## 4. 红/绿对照（R2-02 6 项）

独立运行结果（本次审核）与开发者自述一致：6/6 通过，且红测语义可核：

- Scenario 1（篡改 `packages/game-application/dist/cocos/save-repository.mjs` 并重算 cache 清单）→ `--strict-cache` 非 0，且 `runtime-dist`、provenance、cache 均被清理（fail-closed 生效）。
- Scenario 2（联合伪造 cache + provenance + `runtime-dist`）→ `sync --strict-cache` 与 `audit-build-isolation` 双双非 0，说明独立冻结指纹确实在自报之外起作用。
- Scenario 3（篡改 `packages/contracts/dist/index.d.ts` 并同步更新 cache/prov）→ 两者均失败。
- Scenario 4（改 `tsconfig.base.json` 保留旧 cache/prov）→ 审计由磁盘重算 `inputDigestSha256` 后拒绝。
- Scenario 5（干净构建 + 合法 cache 复用）→ 通过且数值精确等于冻结常量。
- Scenario 6（损坏 cache 默认模式干净重建；构建失败时清理 `runtime-dist`/provenance/cache/输出）。

证据：`evidence/stage-e/N10-r2-02-provenance.log`（`ℹ tests 6 / pass 6 / fail 0`）。

## 5. 工具链一致性

- provenance 记录 `node=v24.20.0`、`typescript=5.9.3`、`cocosCreator=3.8.8`，并含 `typescriptCompilerSha256`（`node_modules/typescript/lib/tsc.js` 实际哈希）与 3 个 tsconfig 的哈希；本次实测值与环境一致。
- `tsc.js` 哈希与 `package-lock.json` 解析版本一并进入 `inputDigestSha256`，因此"换编译器即换输入摘要"，不会静默复用旧缓存。

## 6. 与 DESIGN_DISPOSITION 的对照（§2.5）

| §2.5 要求 | 源码实现 | 复核结果 |
|---|---|---|
| 1. `03c64fc6` 是 HEAD 祖先 | `verifyBe009GitProvenance()` | 满足 |
| 2. 受保护路径零差异 | `git diff` + `git status -uall` | 满足（本审核独立复跑亦为空） |
| 3. 无未提交改动 | 同上 | 满足（复核结束时 `git status --porcelain` 为空） |
| 4. 拷前清空 `runtime-dist` | `fs.rmSync(destRoot)` | 满足 |
| 5. `packages/*/dist/cocos` ↔ `runtime-dist` 逐文件 SHA | `verifyRuntimeDistDirectoryParity()` | 满足 |
| 6. `contracts/index.d.ts` 与 `*.d.mts` 同源 | 同一次干净构建 + 独立指纹 | 满足 |
| 7. 文件数与 combined 由真实文件计算 | `auditFiltered…` / `walkRelativeFiles` | 满足（160/80/80 实测一致） |

## 7. 观察项（非阻断）

- **O-1（构建产物内嵌运行时字节未被哈希绑定）**：`audit-build-isolation.mjs` 对正式包只做"符号存在 / 禁止模块 / 禁止标记 / node 内建 / spike 资产"检查，不校验打包进 bundle 的 BE-009 运行时模块字节。因此"当前 provenance/指纹正确"并不证明"历史构建产物正确"。缓解：`build-cocos.mjs` 在每次构建前 `rmSync(outDir)` 并强制 `sync --build`，本次 6 个目标均为本轮重建，随后审计 PASS；OBS-04 对该边界做了独立实测（见 `INDEPENDENT_PROBE_REPORT.md` OBS-04）。
- **O-2（脚本自证边界）**：`sync-be009-runtime.mjs` 与 `be009-frozen-fingerprint.mjs` 互为依据，指纹常量硬编码在后者；若二者被同时篡改，链路仍会自洽。缓解：两者均在 `computeBe009InputDigest()` 输入集合内，且独立克隆用例（R2-02 场景 1–3）验证了"仅改产物"不通过；但"同时改脚本+产物"只能靠人工源码审查（本报告 §2）发现，属可接受的可信计算基。
- **O-3（非默认 build-root 跳过 provenance）**：审计的 provenance 段仅在默认 build root 生效，`--build-root=` 时只做内容检查。这是有意设计（历史候选审计需要），已在 `BUILD_ISOLATION_REVIEW.md` 记录。

## 8. 结论

R1-01 与 R2-02 的主张在源码层与运行层均成立：信任链不依赖自报摘要，冻结指纹独立且逐字节校验，失败路径 fail-closed 并清理产物。**判定：CLOSED（独立复核通过）**，附 O-1/O-2/O-3 三项非阻断观察。
