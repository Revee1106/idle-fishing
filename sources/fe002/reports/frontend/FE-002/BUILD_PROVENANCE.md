# FE-002 构建来源与模块导入追踪（BUILD_PROVENANCE）

> 机器可读完整清单与 146 文件逐文件 SHA-256 摘要见：`reports/frontend/FE-002/evidence/runtime-provenance.json`。

## 1. 工程与工具链版本

| 项目 | 实测值 |
| :--- | :--- |
| **后端冻结基线完整 SHA** | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` |
| **前端历史集成基线 SHA** | `dd0342da5ef850a6d4bcd0ba225b495fe7b03d03` |
| **共同祖先 SHA** | `b820d85c1b1b7d800cb8d0534ae088555aaba9c5` |
| **合并基线提交 SHA（`dev/fe-002`）** | `f259ba9fede5f31fb6e3e88faa1280bedfd9b615` |
| **Node.js 版本** | `v24.20.0` |
| **TypeScript 版本** | `5.9.3` |
| **Cocos Creator 版本** | `3.8.8` |
| **Cocos 脚本编译配置** | `apps/game-client/settings/v2/packages/project.json` -> `"script": { "loose": false, "preserveSymlinks": false }` |

---

## 2. 后端正式产物构建与同步命令

1. **构建后端正式产物（基于 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`）**：
   ```bash
   npm run build:contracts
   npm run build:config
   npm run build:cocos
   npm run build:application
   npm run build:cocos:application
   ```
2. **验证 BE-008 正式产物可消费性**：
   ```bash
   npm run smoke:be008:dist
   ```
3. **同步未修改 `dist/cocos` 产物至客户端 gitignored 运行时目录并生成来源校验**：
   ```bash
   node apps/game-client/scripts/sync-be008-runtime.mjs --write-provenance reports/frontend/FE-002/evidence/runtime-provenance.json
   ```
4. **Cocos 三目标构建命令**（均自动触发同步与产物核验）：
   ```bash
   node apps/game-client/scripts/build-cocos.mjs web-mobile
   node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev
   node apps/game-client/scripts/build-cocos.mjs wechatgame
   ```

---

## 3. 正式业务产物路径与摘要

| 产物项 | 路径 | 摘要 / 统计 |
| :--- | :--- | :--- |
| Contracts 类型定义 | `packages/contracts/dist/index.d.ts` | SHA-256: `5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5` |
| 同步目标目录（gitignored） | `apps/game-client/assets/scripts/runtime-dist/` | **146 个未修改文件**（含 **73 个 `.mjs` 模块**，已排除 **29 个历史 `spike/` 与 `acceptance/` 文件**） |
| 合并清单摘要 | `evidence/runtime-provenance.json` | `combinedManifestSha256`: `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f` |
| 产物合规审计 | `sync-be008-runtime.mjs` | 裸模块名 `0`、Node 内置依赖 `0`、CJS 语法 `0`、不可解析 `.ts` 引用 `0`、断链相对导入 `0` |
| Web 正式包产物 | `apps/game-client/build/web-mobile` | 36 files, `2736.86 KB` (`2802544` bytes), 入口 `MainGame.scene` |
| Web 开发隔离包产物 | `apps/game-client/build/web-mobile-fe002-dev` | 36 files, `2736.86 KB` (`2802545` bytes), 入口 `Fe002Dev.scene` |
| 微信小游戏包产物 | `apps/game-client/build/wechatgame` | 41 files, `2648.32 KB` (`2711881` bytes), 入口 `MainGame.scene`, `bundleIdentitySha256`: `173f85c4218c91f45cd7cb0cf931200b51376ddc676f56d0c4be70bd1307c4ac` |

---

## 4. 正式业务模块导入图（顶层依赖关系）

```mermaid
flowchart LR
    subgraph ClientApp["apps/game-client 正式代码（零 testing/ 引用）"]
        Boot["bootstrap/FormalGameBootEntry.ts\n(MainGame.scene)"]
        Shell["ui/MainGameShellView.ts\n+ ui/panels/* (10 面板)"]
        ProdAsm["app/ProductionRuntimeAssembly.ts"]
        Ctrl["app/FormalAppController.ts"]
        Bridge["app/BusinessRuntimeBridge.ts"]
    end

    subgraph Contracts["packages/contracts (仅 import type)"]
        Types["@idle-fishing/contracts\n(dist/index.d.ts)"]
    end

    subgraph RuntimeDist["runtime-dist/ (BE-008 未修改 dist/cocos)"]
        AppPkg["game-application/dist/cocos/index.mjs\n(createGameApplication)"]
        CorePkg["game-core/dist/cocos/index.mjs\n(createProductionFishingEngine)"]
        CfgPkg["game-config/dist/cocos/index.mjs\n(configApi, validateConfig, inspectConfig)"]
    end

    Boot --> ProdAsm
    Boot --> Shell
    Shell --> Ctrl
    ProdAsm --> Ctrl
    ProdAsm --> Bridge
    Bridge --> AppPkg
    Bridge --> CorePkg
    Bridge --> CfgPkg
    AppPkg --> CorePkg
    AppPkg --> CfgPkg
    CorePkg --> CfgPkg
    Ctrl -. "import type" .-> Types
    Bridge -. "import type" .-> Types
    Shell -. "import type" .-> Types
```

完整 73 个 `.mjs` 模块的逐文件导入边表已自动序列化至 `reports/frontend/FE-002/evidence/runtime-provenance.json` 的 `importGraph` 字段中。
