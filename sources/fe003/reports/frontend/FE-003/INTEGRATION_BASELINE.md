# FE-003 集成基线报告（Integration Baseline）

- **状态**：`FE-003_READY_FOR_REVIEW`
- **工作区 / 分支**：`E:\idle-fishing-frontend` / `dev/fe-003`
- **基线来源**：严格遵循 `DEC-01`、`DEC-02`、`DEC-09` 及 [`DESIGN_DISPOSITION.md`](DESIGN_DISPOSITION.md) §2.5 执行。

---

## 1. Git 提交与分支基线

| 基线角色 | 完整 SHA / 分支 | 核验结论 |
| --- | --- | --- |
| 前置 FE-002 冻结代码 | `66b702425a41a7cd64be2f7a09eac131fb845e39` | 未改动；`dev/fe-002` 与 `66b70242` 代码/测试 diff=0 |
| 前置 FE-002 冻结归档 | `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6` | 未改动 |
| 前置 BE-008 运行时历史基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | 保留历史同步脚本 `sync-be008-runtime.mjs` |
| FE-003-PRE 设计候选 | `87498b57ab7e56f27278502bd674d65a341f5ae8` | 设计主干已获认可 |
| FE-003 设计决议提交（`dev/fe-003`） | `7e9748052a167fb4dd39a72638a7bae38c7a10b5` | 记录 `DEC-01`～`DEC-09` 与 §2.1～2.5 |
| **目标 BE-009 正式冻结代码** | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | 已为 `HEAD` 祖先，受保护目录零差异 |
| **目标 BE-009 冻结归档提交** | `f152de61fd5a4adeba14991e5dc3489d92eb0105` | 已通过 `git merge --no-ff` 合入 |
| **FE-003 独立合并提交** | `1089e008012f0fadd776a48fccad1274a01faeaf` | Parent 1: `7e9748052a167fb4dd39a72638a7bae38c7a10b5`, Parent 2: `f152de61fd5a4adeba14991e5dc3489d92eb0105` |
| `main` 基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` | 未合并、未改动 |
| 尚未冻结的 `dev/be-010` | 未合入 | 本轮严格未接入 |

---

## 2. 受保护路径与边界核验

基于 [`evidence/17-final-gates-and-diffs.log`](evidence/17-final-gates-and-diffs.log)：

- `git merge-base --is-ancestor 03c64fc6e1057c9cee8c813450d1b43b447384f4 HEAD`：`true`
- `git diff --name-only 03c64fc6e1057c9cee8c813450d1b43b447384f4 HEAD -- packages/ docs/ config/ package.json package-lock.json tsconfig*.json tests/backend/`：空（`0` 改动）
- `git diff --name-only f152de61fd5a4adeba14991e5dc3489d92eb0105 HEAD -- reports/backend/`：空（`0` 改动）
- `reports/integration/` 与历史 `reports/frontend/FE-000`、`FE-001*`、`FE-002*`：零未提交或残留改动。

---

## 3. BE-009 运行时同步指纹（DEC-02 / §2.5）

同步脚本：[`apps/game-client/scripts/sync-be009-runtime.mjs`](../../../apps/game-client/scripts/sync-be009-runtime.mjs)
指纹清单：[`evidence/fe003-runtime-provenance.json`](evidence/fe003-runtime-provenance.json)（与 `apps/game-client/build/fe003-runtime-provenance.json` 一致）

| 指标 | BE-008 历史基线（仅对照） | **BE-009 FE-003 当前基线** |
| --- | --- | --- |
| 后端冻结基线 SHA | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | `03c64fc6e1057c9cee8c813450d1b43b447384f4` |
| 同步脚本与清单文件 | `sync-be008-runtime.mjs` / `fe002-runtime-provenance.json` | `sync-be009-runtime.mjs` / `fe003-runtime-provenance.json` |
| 同步文件总数 | `146` | **`160`** |
| `.mjs` 模块数 | `73` | **`80`** |
| 排除 spike / 验收文件数 | `18` | **`20`**（当测试前已完成完整工作区构建含 spike 产物） |
| `packages/contracts/dist/index.d.ts` SHA-256 | `5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5` | **`cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`** |
| **`combinedManifestSha256`** | `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f` | **`3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`** |
| 运行时导入审计 | `PASS` | `PASS`（0 裸包名、0 Node 内置、0 CJS、0 未解析 `.ts`、0 断链相对导入） |

历史 BE-008 基线仅保留脚本语义（`sync-be008-runtime.mjs` 与 `66b70242` 一致），不再生成或冒名 BE-009 产物。
