# IMPLEMENTATION_REPORT — FE-003-R3 最终冻结门禁定点收口

## 1. 概述与裁决上下文

- 上游裁决：`FE-003_FINAL_GATE_REWORK_REQUIRED`（项目负责人复核独立审核报告、9 项观察及 OBS-04 原始探针后下达）。
- 本轮起点：`20f2e3746c14973dadb683ce8ee088670b2f3055`（`dev/fe-003`）。
- 任务书独立提交：`b02cf486a28610a5b84b0dc4c2e57604e465a6e5`（仅包含 `reports/frontend/FE-003-R3/TASK.md`）。
- 代码与测试提交：`dbb16514b301482fa5be2f9374ca814b81d67313`。
- 独立审核只读基线：`archive/fe-003-final-review-20261207` @ `512f0f668af44583cada73cdbccfd70b05f81dfb`。
- 本轮授权范围仅限于两项定点收口：**R3-01（FE003-FINAL-QA-01 / P2）** 与 **R3-02（FE003-FINAL-OBS-06）**；其余 R1-01～06、R2-01～04 十项问题保持关闭，其余七项观察（O-2～O-5、O-7～O-9）与平台阻塞项保持延期不改。

## 2. 定点整改一：R3-01 最终构建产物可信来源闭环

### 2.1 修改与新增文件

- 新增 `apps/game-client/scripts/build-artifact-provenance.mjs`：
  - 定义 `fe003-build-artifact-provenance-v1` 可信构建记录格式及 Layer 3 校验原语。
  - 提供 `createTrustedBuildArtifactRecord()` 与 `verifyFinalBuildArtifactProvenance()`，不提供任何对任意既有包体仅重算摘要并伪造成功记录的 CLI 或开关。
- 新增 `apps/game-client/scripts/verify-build-artifacts.mjs`：
  - Layer 3 独立门禁脚本，对指定或全部 6 个 Cocos 目标执行最终产物逐文件字节/SHA-256 重算比对、前端候选 SHA 与构建输入摘要校验、BE-009 冻结 git 与运行时指纹校验、构建配置与工具链校验，以及结构隔离与微信静态审计复核。
- 更新 `apps/game-client/scripts/build-cocos.mjs`：
  - 有效目标构建前同时清理目标输出目录 `build/<outName>` 与对应记录 `build/fe003-artifact-provenance-<target>.json`。
  - 在 `sync --build`、隔离 staging、Cocos 构建、结构隔离审计及微信静态审计全部通过后，且在 `finally` 清理 `stagingDir` 之前，调用 `createTrustedBuildArtifactRecord()` 写入 `fe003-artifact-provenance-<target>.json`，并立即通过 `verifyFinalBuildArtifactProvenance()` 自检。
  - 任何阶段失败时在 `catch` 中同时删除 `outDir` 与 `artifactRecordPath`，保证不遗留可被误用的成功记录。
  - 导出 `TARGET_ASSET_ALLOWLISTS` 与 `CONFIG_MAP`，并用 `isDirectCli` 保护 CLI 主流程以支持共享目标清单。
- 更新 `apps/game-client/scripts/sync-be009-runtime.mjs`：
  - 输出显式作用域标记 `SCOPE: RUNTIME_SYNC_CACHE_ONLY`，明确区分 Layer 1 与 Layer 3。
- 更新 `tests/frontend/fe-002-r1/audit-build-isolation.mjs`：
  - 默认模式保留 Layer 2 结构隔离审计（含历史 `--build-root` 负向门禁与默认 build-root 下的 BE-009 runtime sync 校验），并在输出 JSON 与控制台显式声明 `verificationScope` 与 `finalArtifactIntegrityVerified=false` 与 `TRUST_BOUNDARY` 提示，杜绝将仅结构审计通过冒充最终产物可信。
  - 新增显式 `--verify-artifact-provenance`（及可选 `--repo-root=`）模式，对目标执行 Layer 3 最终包体与可信记录完整校验，仅当全部通过时才报告 `finalArtifactIntegrityVerified=true`。

### 2.2 可信构建记录绑定要素

每份 `apps/game-client/build/fe003-artifact-provenance-<target>.json` 记录并绑定：
1. 前端候选 Git SHA（`frontendCandidateSha`）、分支与干净状态及目标全部构建输入清单摘要（`frontendBuildInputDigestSha256`）。
2. BE-009 冻结源码 SHA（`03c64fc6e1057c9cee8c813450d1b43b447384f4`）、`be009InputDigestSha256`。
3. BE-009 冻结运行时指纹（160 文件 / 80 `.mjs` / 80 `.d.mts`、`combinedManifestSha256=3353d7f4...`、`contractsDistIndexDtsSha256=cfa162f6...`）。
4. 实际构建配置文件路径、SHA-256、平台与场景清单。
5. 目标名（`target`）、输出名（`outName`）与平台（`platform`）。
6. Node（`v24.20.0`）、TypeScript（`5.9.3`、`tsc.js` SHA-256）、`tsconfig*.json` 哈希及 Cocos Creator `3.8.8` 可执行文件 SHA-256。
7. 实际 staging 运行时来源（`CLEAN_SOURCE_BUILD`、`fe003-runtime-provenance.json` SHA-256、staging 全资产摘要与 staging 内 `runtime-dist` 校验结果）。
8. 最终构建产物逐文件路径、大小及 SHA-256（`artifactFiles`）与整体包体摘要（`bundleDigestSha256`）。
9. Cocos 原始退出码、无 `Missing class`、结构隔离审计与微信静态审计状态。

## 3. 定点整改二：R3-02 开发入口 RecoveryOwner 语义

### 3.1 缺陷复现（RED）

- 修改前 `apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts:220` 仅绑定 `recoveryOwner: { isDestroyed: () => this.destroyedFlag }`，未绑定各自对应的 `FormalAppController` 实例。
- 在真实 `web-mobile-fe003-dev` Chrome 环境下复现：当场景组件存活（`destroyedFlag=false`）且调用 `sec.destroy()` 销毁控制器时（无论是在等待 `navigator.locks` 期间还是在 `scan()` 完成、首次持久化 mutation 前），BE-009 `ThreeSlotSaveRepository.recover()` 读取 `isDestroyed()` 仍得到 `false`，导致未能返回 `CANCELLED_DESTROYED`，反而执行磁盘写入并清除 `save_tx_state.json`，返回 `RECOVERED_VALID`。

### 3.2 最小修复（GREEN）

- `Fe003DevBootEntry.ts` 新增 `private componentDestroyed = false;`（仅在组件 `onDestroy()` 置 `true`），保留 `destroyedFlag` 标记组件销毁或 `destroyPrimaryEntry()`。
- `createBoundController(isPrimary = false)` 为每个控制器实例绑定独立 `recoveryOwner`：
  ```ts
  recoveryOwner: {
    isDestroyed: () =>
      this.componentDestroyed || (isPrimary && this.destroyedFlag) || ctrl.isDestroyed(),
  }
  ```
- 效果：
  - 组件 `onDestroy()`：primary 与所有 secondary 均视为已销毁。
  - `destroyPrimaryEntry()`：仅销毁 primary，不误伤仍在运行的 secondary。
  - `primary.ctrl.destroy()` 或 `sec.destroy()`（组件仍存活时）：各自 `ctrl.isDestroyed()` 为 `true`，立即触发 BE-009 写前取消（`CANCELLED_DESTROYED, mutationStarted: false`），零文件写入/删除，且不影响其他存活控制器。
- 同步在 `__FE003_DEV_HARNESS__` 补充了仅用于测试观测的 `getFileIoCounts`、`isComponentAlive`、`isPrimaryControllerDestroyed`、`destroyPrimaryControllerOnly`、`subscribePrimary` 以及 secondary 的 `subscribe`/`confirmCorruptMarkerRecovery` 暴露（隔离在 `scripts/testing/`，正式包物理排除）。
- 未修改 BE-009 `RecoveryOwner` 契约，未将取消语义扩展到 `initialize`、普通 `commit`、`delete` 或 `startNewGame`，正式入口 `FormalGameBootEntry.ts` 行为保持不变。

## 4. 新增验证脚本（`tests/frontend/fe-003-r3/`）

- `r3-01-artifact-provenance.test.mjs`：独立临时克隆 + 独立 `npm ci` + 真实 Cocos 构建，覆盖 TASK §3.4 全部 10 项红/绿场景（9 个测试用例全部通过）。
- `verify-formal-artifact-gate-control.mjs`：对真实构建目录执行 Layer 3 正向门禁，并在隔离临时复制件上执行 OBS-04 B2 与缺记录负向对照。
- `verify-fe003-r3-dev-recovery-owner.mjs`：真实 Chrome 下基于 `Fe003DevBootEntry` 实际装配路径验证 R3-02 全部 8 项验收断言。
- `run-obs05-probe.mjs`：只读提取归档 `512f0f66...` 中的原 `obs05-lifecycle.mjs` 并复跑 18/18 通过。
- `redirect-legacy-reports.cjs` + `run-r3-regression.ps1`：在不改写历史报告的前提下统一执行全量门禁并归档日志。

## 5. 受保护范围核查

- `git diff --name-only f152de61fd5a4adeba14991e5dc3489d92eb0105..HEAD -- packages docs config tests/backend apps/simulator reports/backend package.json package-lock.json tsconfig.base.json tsconfig.test.json tsconfig.cocos-consumer.json`：空（零差异）。
- `git diff --diff-filter=MDR --name-only 20f2e3746c14973dadb683ce8ee088670b2f3055..HEAD -- reports`：空（零历史报告被改写）。
- BE-010 未接入；7 项延期观察与 ISS-005/微信锁/L5/L6/广告/IF-012 均保持原状。
