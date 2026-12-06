# FE-D01：双分支集成与 BE-009 运行时来源策略（Integration Strategy）

本文响应 `FE-003-PRE` §5（FE-D01），基于 [`BASELINE_AND_DEPENDENCY_REPORT.md`](BASELINE_AND_DEPENDENCY_REPORT.md) 的 Git 拓扑实证，评估 FE-002 与 BE-009 的集成策略。**本轮不执行实际代码合并或运行时同步。**

---

## 1. 候选集成方案对比

| 维度 | 方案 A（推荐）：获批后将固定 BE-009 提交 `--no-ff` 合入 `dev/fe-003` | 方案 B：不合并分支，仅从外部只读 BE-009 worktree 构建并同步 `dist/cocos` |
| --- | --- | --- |
| Git 冲突风险 | **0 冲突**（实证共同祖先 `90fb179b`，693 FE 与 453 BE 文件重叠数为 `0`） | 0 冲突，但引入跨目录外部路径耦合 |
| 公共契约唯一权威性 | **完全满足**：当前 checkout 内的 `packages/contracts/src/index.ts` 与 `docs/interfaces/contracts.ts` 即为 BE-009 正式版本，`apps/game-client/tsconfig.typecheck.json` 直接解析唯一类型源 | **破坏类型一致性**：`dev/fe-003` 的 `packages/contracts/` 仍停留在 BE-008（缺 `RecoveryFailureReason`），而 `runtime-dist/` 为 BE-009，导致类型与实现撕裂 |
| 后端源码与 ESM 构建可复现性 | **单仓库可复现**：clean checkout `dev/fe-003` 后执行根 `package.json` 的 `verify:be009` / 同步脚本即可构建并验证 BE-009 产物，零外挂路径 | 无法单仓库 clean checkout 复现，CI/独立审核方必须手动准备双 worktree 与环境变量 |
| 所有权与防篡改核验 | 合并后前端仅修改 `apps/game-client/`、`tests/frontend/`、`reports/frontend/`；通过 `git diff 03c64fc6 HEAD -- packages/ docs/ package.json` 即可机械证明后端与契约零改动 | 同样可核验外部 worktree，但审计链路复杂 |
| 对 `dev/fe-002`、`dev/be-009`、`dev/be-010`、`main` 的影响 | 仅作用于独立分支 `dev/fe-003`；原冻结分支与 `main` 零改动；严格锁定 `03c64fc6`（或 `f152de61`），**完全隔离未冻结的 `dev/be-010`** | 同左 |

---

## 2. 推荐方案与执行规程（待 `DEC-01` 批准后于 FE-003 实施阶段执行）

**推荐采用方案 A**：经项目负责人批准 `DEC-01` 并下发 FE-003 正式开发授权后，在 `dev/fe-003` 上执行：

```bash
git merge --no-ff f152de61fd5a4adeba14991e5dc3489d92eb0105 -m "chore(fe-003): integrate frozen BE-009 baseline (03c64fc6 / f152de61)"
```
（注：若负责人偏好仅合入代码提交不含 BE-009 归档大体积证据，可改合 `03c64fc6e1057c9cee8c813450d1b43b447384f4`，详见 `DEC-01` 选项 A1/A2。）

### 2.1 公共契约唯一权威保障
- `packages/contracts/src/index.ts` 与 `docs/interfaces/contracts.ts` 保持 BE-009 冻结原样，前端仅通过 `import type { ... } from '@idle-fishing/contracts'` 消费。
- 严禁前端复制后端 TypeScript 源码，严禁修改 `packages/`、`docs/`、`config/`、`package.json`。

### 2.2 BE-009 Cocos ESM 生成与前端同步机制
1. **后端产物生成**：直接调用仓库根目录 BE-009 已验证脚本：
   `npm run build:contracts && npm run build:config && npm run build:cocos && npm run build:application && npm run build:cocos:application`（并可运行 `npm run verify:be009` 验证后端自身 246/246 全绿）。
2. **新增同步脚本（不破坏旧脚本）**：
   - 新增 `apps/game-client/scripts/sync-be009-runtime.mjs`，锁定 `EXPECTED_BE009_SHA = '03c64fc6e1057c9cee8c813450d1b43b447384f4'`；
   - 将未修改的 `packages/{game-config,game-core,game-application}/dist/cocos/`（排除 `game-core/dist/cocos/{spike,acceptance}/`）同步至 gitignored 目录 `apps/game-client/assets/scripts/runtime-dist/`，并生成确定性目录 `.meta`；
   - 输出全新来源清单 `apps/game-client/build/fe003-runtime-provenance.json`，记录：
     - `backendFrozenSha`: `03c64fc6e1057c9cee8c813450d1b43b447384f4`
     - `contractsDistIndexDtsSha256`
     - `syncedFileCount` / `mjsModuleCount`（BE-009 含新增 8 模块，预计约 162 文件 / 81 `.mjs`，以实测为准）
     - 新的 `combinedManifestSha256`（**严禁复用 BE-008 的 `18e45170…0a0f`**）
     - 完整 ESM 静态审计：0 裸包名导入、0 `node:` 导入、0 CJS 语法、0 `.ts`/`.js` 残留引用、0 断链相对路径（重点覆盖 BE-009 新增的 `game-core/dist/cocos/environment/index.mjs` 导入链）。
   - 保留原 `sync-be008-runtime.mjs` 的处理策略见 [`REGRESSION_STRATEGY.md`](REGRESSION_STRATEGY.md) 与 `DEC-02`。

### 2.3 后端与生成模块未篡改验证
在每次 FE-003 构建与验收中强制执行两层校验：
1. **Git 树哈希一致性校验**：`git diff 03c64fc6e1057c9cee8c813450d1b43b447384f4 HEAD -- packages/ docs/ package.json package-lock.json` 输出必须为空（0 字节差异）。
2. **逐文件 SHA-256 拷贝核验**：`sync-be009-runtime.mjs` 对 `packages/*/dist/cocos/` 源文件与 `assets/scripts/runtime-dist/` 副本逐文件计算并断言 SHA-256 完全一致，杜绝手工改写生成模块。

---

## 3. BE-008 历史回归隔离、BE-010 并行防污染与最终合主路径

- **BE-008 历史回归隔离**：已冻结分支 `dev/fe-002`（代码 `66b70242` / 归档 `3a3d2a5b`）保持只读永不回改，可随时在独立 worktree 中重跑原 BE-008 117/117 套件及 `18e45170…0a0f` 指纹核验；FE-003 报告与 BE-008 历史结果严格分列，不混表。
- **BE-010 并行防污染**：后端 AI 在独立 `dev/be-010` 分支开发，前端 `dev/fe-003` 仅锁定固定提交 `03c64fc6` / `f152de61`，不拉取 `dev/be-010`，不修改根目录 `package.json` 或 `packages/contracts/`。
- **未来合入 `main` 路径**：由于 `dev/fe-003` 以 `--no-ff` 保留清晰的 `FE-002-FINAL` 与 `BE-009-FINAL` 双父提交且零文件重叠，待未来项目负责人统一批准阶段集成门禁时，可平滑通过快进或无冲突 `--no-ff` 合并至 `main`（或作为 BE-010 联调分支 `dev/fe-004` 的统一基线）。
