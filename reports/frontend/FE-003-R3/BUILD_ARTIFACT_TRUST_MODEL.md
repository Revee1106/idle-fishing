# BUILD_ARTIFACT_TRUST_MODEL — 三层验证模型与信任边界声明

## 1. 三层验证模型边界

FE-003-R3 明确区分三个独立且互补的验证层，任一层的通过都不得冒充另一层的结论：

| 层级 | 脚本 / 命令 | 验证对象 | 回答的问题 | 不回答的问题 |
|---|---|---|---|---|
| **Layer 1：冻结运行时同步缓存验证** | `node apps/game-client/scripts/sync-be009-runtime.mjs --strict-cache` | `packages/*/dist`、`assets/scripts/runtime-dist/`、`fe003-trusted-build-cache.json`、`fe003-runtime-provenance.json` | BE-009 冻结源码、构建输入、`packages/*/dist` 与 `runtime-dist` 是否逐字节符合独立冻结指纹（160/80/80、`3353d7f4...`、`cfa162f6...`）？ | **不验证** `build/<target>/` 内最终 Cocos 构建产物是否由该次同步产出或是否被修改。 |
| **Layer 2：构建结构隔离验证** | `node tests/frontend/fe-002-r1/audit-build-isolation.mjs`（不带 `--verify-artifact-provenance`） | 目标构建目录（支持 `--build-root=` 自定义路径或历史候选） | 包体内场景配置、正式符号、禁用 dev/mock 模块与标记、`node:*` 内建、spike 资产是否符合隔离规则？ | **不验证**包体内嵌运行时字节是否与某次可信构建记录逐字节一致；因此输出显式标记 `finalArtifactIntegrityVerified=false` 与 `TRUST_BOUNDARY`。 |
| **Layer 3：最终产物完整性及构建来源验证** | `node apps/game-client/scripts/verify-build-artifacts.mjs` 或 `audit-build-isolation.mjs --verify-artifact-provenance` | 最终构建目录 `build/<target>/` 全部文件 + 可信构建记录 `fe003-artifact-provenance-<target>.json` + 当前仓库前端/后端输入与工具链 | 最终包体逐文件字节与 `bundleDigestSha256` 是否与一次成功执行的 `build-cocos.mjs` 可信构建记录精确一致，且该记录关联的前端候选 SHA、前端构建输入、BE-009 冻结源码/指纹、配置、目标平台与工具链均与当前可信来源一致？ | 不提供基于外部私钥/PKI/远端签名服务的密码学不可伪造证明（见 §3）。 |

## 2. 可信构建记录产生约束

- **唯一产生路径**：`apps/game-client/build/fe003-artifact-provenance-<target>.json` 只能由 `apps/game-client/scripts/build-cocos.mjs` 在干净执行完以下全链路后自动生成并自检：
  1. 校验目标合法性并预先删除旧 `outDir` 与旧 `artifactRecordPath`；
  2. 执行 `sync-be009-runtime.mjs --build`（强制干净重编 BE-009 并验证 `CLEAN_SOURCE_BUILD` 与冻结指纹）；
  3. 从零构建隔离 `.build-staging/<target>/` 并通过正式目标预检；
  4. 执行 Cocos Creator `3.8.8` 构建并拷贝产物；
  5. 通过后置结构隔离审计及（`wechatgame` 时的）微信静态审计；
  6. 在清理 staging 前采集 staging 资产与 `runtime-dist` 来源、前端候选 SHA 与全部构建输入摘要、工具链哈希及输出目录全量逐文件 SHA-256 并写出记录，随即运行 `verifyFinalBuildArtifactProvenance()` 自检；
  7. 任意步骤失败时在 `catch` 删除 `outDir` 与 `artifactRecordPath`。
- **禁止自举伪造路径**：仓库不提供任何“对任意既有 `build/<target>/` 目录重算摘要并写出新 `fe003-artifact-provenance-<target>.json`”的 CLI 或参数模式。
- **历史 `--build-root` 兼容**：对历史候选（如 `1d7e7e89`）运行 Layer 2 `audit-build-isolation.mjs --build-root=...` 时，仍执行结构隔离检查并因实际禁止 dev/spike 内容泄漏而失败，不会因缺少 R3 新式记录而掩盖原缺陷。

## 3. 安全目标与能力边界（不夸大声明）

### 本轮机制防范的威胁
1. **构建错误与不完整输出**：Cocos 报错、`Missing class`、后置审计失败时自动删除输出与记录，不存在可误用的成功记录。
2. **陈旧产物 / 跨目标错配 / 错误来源**：通过 `bundleDigestSha256`、逐文件 `bytes`/`sha256`、`target`/`platform`/`buildConfig.sha256`、`frontendCandidateSha`、`frontendBuildInputDigestSha256`、`be009InputDigestSha256` 与 `combinedManifestSha256` 检测旧产物配新记录、跨目标记录错配、源码或配置变更后未重建。
3. **构建完成后的产物内容变化（含 OBS-04 B2）**：即使保留全部正式符号（如仅将 `save_slot_` 改为 `save_slotX_`），或增删替换任意产物文件，Layer 3 重算逐文件 SHA-256 与 `bundleDigestSha256` 均可确定性检出。

### 本轮机制**不**防范的高阶威胁模型（如实登记边界）
- 本机制**不引入**数字签名、PKI 密钥基础设施、硬件信任根或远端签名/透明日志服务。
- 若攻击者同时拥有对构建产物目录、本地可信记录文件（`fe003-artifact-provenance-<target>.json`）以及/或仓库验证脚本（`be009-frozen-fingerprint.mjs`、`build-artifact-provenance.mjs`）的恶意写权限并**同步篡改**多方文件，本地自校验无法阻断此类协同恶意篡改；该场景依赖 Git 不可变提交审查、独立克隆重编与外部 CI/签发环境管控。
- 本机制**不能**把未打包的 TypeScript 源文件摘要直接等同于 Cocos 转换后的 JavaScript 字节摘要，而是通过"同一可信构建过程同时锁定输入清单与输出产物清单"实现可追踪闭环。
