# FE-002 冻结基线记录（Frozen Baseline）

- 最终裁决：**`FE-002_FINAL_PASS`**
- 归档执行状态：**`FREEZE_ARCHIVED`**

---

## 1. Git 基线与分支状态

| 基线角色 | 完整 SHA / 标识 | 核验状态 |
| --- | --- | --- |
| 工作区 | `E:\idle-fishing-frontend` | 执行前干净 |
| 分支 | `dev/fe-002` | 已推至 `origin/dev/fe-002` |
| **正式冻结代码 SHA** | `66b702425a41a7cd64be2f7a09eac131fb845e39` | FE-002 正式验收冻结基线 |
| R5 代码与测试提交 | `86647d2b26385b28d157f30f60788d7264270f08` | 唯一 R5 源码与测试变更 |
| BE-008 冻结运行时基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | 当前实际接入并验收的后端基线 |
| BE-009 正式冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | 仅记录参考；本轮未接入 |
| BE-009 冻结归档提交 | `f152de61fd5a4adeba14991e5dc3489d92eb0105` | 仅记录参考；本轮未接入 |
| `main` 基线 | `6115f52e95866e577ac1424a8be8d8ab74c34253` | 保持原状（未合并、未打 tag） |

---

## 2. BE-008 运行时冻结指纹

以下指标来自 `apps/game-client/scripts/sync-be008-runtime.mjs` 及独立审核产物 [`evidence/07-sync.log`](evidence/07-sync.log)、[`evidence/fe002-runtime-provenance.json`](evidence/fe002-runtime-provenance.json)：

| 指标 | 冻结值 |
| --- | --- |
| 后端冻结基线 SHA | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| 同步目标目录 | `apps/game-client/assets/scripts/runtime-dist`（gitignore） |
| 同步文件总数 | `146` |
| `.mjs` 模块数量 | `73` |
| 排除历史 spike 文件数 | `18` |
| `contracts` `index.d.ts` SHA-256 | `5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5` |
| **`combinedManifestSha256`** | `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f` |
| 运行时导入审计 | `PASS`（0 裸包名导入、0 Node 专有导入、0 CJS 语法、0 不可解析 `.ts` 引用、0 断链相对导入） |

本轮只归档上述基线，未重新生成或替换 BE-008 运行时代码。

---

## 3. 工程配置与隔离基线（保持不变）

| 基线项 | 位置 / 值 | 说明 |
| --- | --- | --- |
| `script.loose` | `false`（`apps/game-client/settings/v2/packages/project.json`） | 防止 Cocos 3.8.8 Babel loose 模式将 BE-008 `Set`/`MapIterator` 展开错编译为 `[].concat(...)` |
| 正式场景入口 | `apps/game-client/assets/scenes/MainGame.scene`（挂接 `FormalGameBootEntry.ts`） | 对应构建目标 `web-mobile` 与 `wechatgame` |
| 开发场景入口 | `apps/game-client/assets/scenes/Fe002Dev.scene`（挂接 `testing/Fe002DevBootEntry.ts`） | 对应构建目标 `web-mobile-fe002-dev` |
| 正式入口阻断状态 | `PRODUCTION_UNBOUND` | 当正式内容（ISS-005）或真实持久化（BE-009）缺失时 fail-closed 阻断，绝不回退至 `testing/` 夹具 |
| 开发与正式构建隔离 | `apps/game-client/scripts/build-cocos.mjs` + `tests/frontend/fe-002-r1/audit-build-isolation.mjs` | `.build-staging/<target>/` 按目标白名单物理隔离编译，互不共享缓存 |
| 业务职责边界 | `BusinessRuntimeBridge.ts` + `@idle-fishing/contracts` | 正式业务由后端 `ApplicationApi` / `ReadApi` 与核心引擎提供，前端零复制后端业务算法 |

---

## 4. 工具链环境基线

- 操作系统：Windows 10 专业版（Build 19045）
- Node.js：`v24.20.0`（npm `11.4.2`）
- TypeScript：`5.9.3`
- Cocos Creator：`3.8.8`
- Chrome：`158.0.8127.37`
