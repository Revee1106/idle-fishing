# BUILD_ARTIFACT_TRUST_MODEL — 三层验证模型与信任边界声明

## 1. 三层验证模型边界

FE-003-R3 明确区分三个独立且互补的验证层，任一层的通过都不得冒充另一层的结论：

| 层级 | 脚本 / 命令 | 验证对象 | 回答的问题 | 不回答的问题 |
|---|---|---|---|---|
| **Layer 1：冻结运行时同步缓存验证** | `node apps/game-client/scripts/sync-be009-runtime.mjs --strict-cache` | `packages/*/dist`、`assets/scripts/runtime-dist/`、`fe003-trusted-build-cache.json`、`fe003-runtime-provenance.json` | BE-009 冻结源码、构建输入、`packages/*/dist` 与 `runtime-dist` 是否逐字节符合独立冻结指纹（160/80/80、`3353d7f4...`、`cfa162f6...`）？ | **不验证** `build/<target>/` 内最终 Cocos 构建产物是否由该次同步产出或是否被修改。 |
| **Layer 2：构建结构隔离验证** | `node tests/frontend/fe-002-r1/audit-build-isolation.mjs`（不带 `--verify-artifact-provenance`） | 目标构建目录（支持 `--build-root=` 自定义路径或历史候选） | 包体内场景配置、正式符号、禁用 dev/mock 模块与标记、`node:*` 内建、spike 资产是否符合隔离规则？ | **不验证**包体内嵌运行时字节是否与某次可信构建记录逐字节一致；因此输出显式标记 `finalArtifactIntegrityVerified=false` 与 `TRUST_BOUNDARY`。 |
| **Layer 3：最终产物完整性及构建来源验证** | `node apps/game-client/scripts/verify-build-artifacts.mjs` 或 `audit-build-isolation.mjs --verify-artifact-provenance` | 最终构建目录 `build/<target>/` 全部文件 + 可信构建记录 `fe003-artifact-provenance-<target>.json` + 当前仓库前端/后端输入与工具链 | 最终包体逐文件字节与 `bundleDigestSha256` 是否与一次成功执行的 `build-cocos.mjs` 可信构建记录精确一致，且该记录关联的前端构建代码 SHA（含纯前端报告归档后代提交验证）、全部前端构建输入（含 `.creator/`）、BE-009 冻结源码/指纹、配置、目标平台与工具链均与当前可信来源一致？ | 不提供基于外部私钥/PKI/远端签名服务的密码学不可伪造证明（见 §3）。 |

## 2. 可信构建记录产生与候选 SHA 约束

- **唯一产生路径（无公开记录发射 API）**：`apps/game-client/build/fe003-artifact-provenance-<target>.json` 只能由 `apps/game-client/scripts/build-cocos.mjs` 的私有 CLI 主流程（`isDirectCli && runBuildCli()`）在干净执行完以下全链路后自动生成并自检；`build-artifact-provenance.mjs` 与 `build-cocos.mjs` 均**不导出**任何创建/写出记录函数：
  1. 校验目标合法性并预先删除旧 `outDir` 与旧 `artifactRecordPath`；
  2. 执行 `sync-be009-runtime.mjs --build`（强制干净重编 BE-009 并验证 `CLEAN_SOURCE_BUILD` 与冻结指纹）；
  3. 从零构建隔离 `.build-staging/<target>/`（复制 `.creator`、`settings`、`profiles`、`tsconfig.json`、allowlist `assets`）并通过正式目标预检；
  4. 执行 Cocos Creator `3.8.8` 构建并硬性确认退出码为 `0` 或 `36`、无 `Missing class`、输出非空；
  5. 执行后置结构隔离审计（解析验证 JSON `overallStatus === 'PASS'`）及（`wechatgame` 时的）微信静态审计（解析验证 JSON `status === 'PASS'`）；
  6. 在清理 staging 前采集 staging 资产与 `runtime-dist` 来源、前端候选 SHA 与全部构建输入摘要（含 `.creator/`）、工具链哈希及输出目录全量逐文件 SHA-256 并写出记录，随即运行 `verifyFinalBuildArtifactProvenance()` 自检；
  7. 任意步骤失败时在 `catch` 删除 `outDir` 与 `artifactRecordPath`。
- **禁止自举伪造路径**：仓库不提供任何“对任意既有 `build/<target>/` 目录重算摘要并写出新 `fe003-artifact-provenance-<target>.json`”的导出函数、CLI 或参数模式。
- **构建代码 SHA vs 纯前端报告归档提交**：
  - 记录中的 `frontendCandidateSha` 锁定构建执行时的代码候选提交 SHA，且要求构建时与验证时 `cleanBuildInputs === true`。
  - 当当前 `HEAD` 与 `record.frontendCandidateSha` 不同时，Layer 3 通过 `verifyFrontendCandidateShaRelation()` 仅允许以下情况通过：`record.frontendCandidateSha` 必须是当前 `HEAD` 的祖先（`git merge-base --is-ancestor`）、两提交之间 `git diff --name-only` 非空且**全部**变更均在 `reports/frontend/` 目录下（`PURE_DOCS_DESCENDANT`），同时当前磁盘所有构建输入摘要（含 `.creator/`、`settings/`、`profiles/`、`assets/`、`scripts/`、`build-configs/`）必须仍与记录完全一致。任何非报告路径变更、空提交漂移或回退提交均拒绝。
- **历史 `--build-root` 兼容**：对历史候选（如 `1d7e7e89`）运行 Layer 2 `audit-build-isolation.mjs --build-root=...` 时，仍执行结构隔离检查并因实际禁止 dev/spike 内容泄漏而失败，不会因缺少 R3 新式记录而掩盖原缺陷。

## 3. 安全目标与能力边界（不夸大声明）

### 本轮机制防范的威胁
1. **构建错误与不完整输出**：Cocos 退出码非 `0`/`36`、`Missing class`、后置审计失败时自动删除输出与记录，不存在可误用的成功记录；伪造记录中写入非 `0`/`36` 退出码亦会被 Layer 3 拒绝。
2. **陈旧产物 / 跨目标错配 / 错误来源**：通过 `bundleDigestSha256`、逐文件 `bytes`/`sha256`、`target`/`platform`/`buildConfig.sha256`、`frontendCandidateSha`（及其 `PURE_DOCS_DESCENDANT` 祖先与 diff 约束）、`frontendBuildInputDigestSha256`（含 `.creator/`）、`be009InputDigestSha256` 与 `combinedManifestSha256` 检测旧产物配新记录、跨目标记录错配、源码或配置变更后未重建。
3. **构建完成后的产物内容变化（含 OBS-04 B2）**：即使保留全部正式符号（如仅将 `save_slot_` 改为 `save_slotX_`），或增删替换任意产物文件，Layer 3 重算逐文件 SHA-256 与 `bundleDigestSha256` 均可确定性检出。

### 本轮机制**不**防范的高阶威胁模型（如实登记边界）
- 本机制**不引入**数字签名、PKI 密钥基础设施、硬件信任根或远端签名/透明日志服务。
- 若攻击者同时拥有对构建产物目录、本地可信记录文件（`fe003-artifact-provenance-<target>.json`）以及/或仓库验证脚本的恶意写权限并**同步篡改**多方文件，本地自校验无法阻断此类协同恶意篡改；该场景依赖 Git 不可变提交审查、独立克隆重编与外部 CI/签发环境管控。
- 本机制**不能**把未打包的 TypeScript 源文件摘要直接等同于 Cocos 转换后的 JavaScript 字节摘要，而是通过"同一可信构建过程同时锁定输入清单与输出产物清单"实现可追踪闭环。
