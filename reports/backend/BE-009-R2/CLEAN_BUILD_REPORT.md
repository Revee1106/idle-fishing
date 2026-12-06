# BE-009-R2 干净检出构建与测试报告（BE009-FR-009）

## 1. 原问题

独立审核在干净 detached clone、`npm ci` 后直接执行四条通用命令，全部退出 2：

| 命令 | 冷启动失败原因 |
|---|---|
| `npm run typecheck` | `@idle-fishing/contracts` 的 `dist` 声明不存在 |
| `npm run build:cocos` | game-core 构建缺 contracts 产物；随后 Cocos 产物缺失 |
| `npm run typecheck:cocos` | `packages/game-core/dist/cocos/...mjs` 与声明不存在 |
| `npm run verify` | 以上依赖顺序缺失 |

先按 `verify:be001`～`verify:be009` 分阶段构建后才通过，说明通用入口隐含前置。

## 2. 修复

仅调整根 `package.json` 脚本（不引入新工具链、不升级依赖）：

```json
"build": "npm run build:contracts && npm run build -w @idle-fishing/game-core",
"build:workspaces": "npm run build && npm run build:cocos -w @idle-fishing/game-core",
"build:cocos": "npm run build:workspaces",
"typecheck": "npm run build && tsc -p tsconfig.test.json",
"typecheck:cocos": "npm run build:cocos && tsc -p tsconfig.cocos-consumer.json",
"test": "npm run build:cocos && node --test \"tests/backend/be-000/**/*.test.ts\"",
"verify": "npm run typecheck && npm run build:cocos && npm run typecheck:cocos && npm run test"
```

- `typecheck`/`build:cocos`/`typecheck:cocos`/`verify` 各自完成必要的工作区预构建，可在干净检出独立执行。
- `verify:be001`～`verify:be009` 的分阶段构建保持不变；新增前置不改变其语义。
- 构建顺序：contracts → game-core（node）→ game-core（Cocos）→ 消费端类型检查；application/config 的产物由既有阶段命令构建。
- 既有前端需要的 Cocos `dist/cocos` 路径与 Node `dist` 路径不变。

## 3. 干净工作区验证方法

在独立目录从最终提交克隆（不在主开发工作区删除文件），执行：

1. `git clone --branch dev/be-009 E:\idle-fishing-backend <clean-dir>`
2. `cd <clean-dir> && npm ci`
3. 依次执行 `npm run typecheck`、`npm run build:cocos`、`npm run typecheck:cocos`、`npm run verify`（不执行任何前置构建）
4. 执行 `npm run verify:be009` 验证专项、Node/Cocos 消费与 dist 产物。

结果与原始日志见 `evidence/clean-clone-*.txt` 与 `evidence/clean-clone-exit-codes.txt`。

实测（干净克隆 HEAD `fd44143b2216bbc734a760a543a622b1076b4b9f`，`npm ci` 添加 7 个包）：

| 顺序 | 命令 | 首次执行结果 |
|---|---|---|
| 0 | `npm ci` | 0 |
| 1 | `npm run typecheck`（无任何前置构建） | 0 |
| 2 | `npm run build:cocos`（无任何前置构建） | 0 |
| 3 | `npm run typecheck:cocos`（无任何前置构建） | 0 |
| 4 | `npm run verify`（无任何前置构建） | 0，82/82 |
| 5 | `npm run verify:be009` | 0，116/116；Node/Cocos ESM PASS |

## 4. 验收

- 四条通用命令在 clean clone 中首次运行即通过。
- 不依赖原开发机器残留 dist、其他分支/工作区产物或人工未记录命令。
- `verify:be009` 的 Node 与 Cocos ESM 消费输出 PASS。
- 历史专项命令兼容。
