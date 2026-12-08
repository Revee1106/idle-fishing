# BE-002-B 范围、依赖与版本核对

## 1. Git 身份

| 项 | 值 |
|---|---|
| 生产工作区 | `E:\idle-fishing-backend` |
| 分支 | `fix/be-002-b` |
| 生产基线（父） | `01c2951f259b54b0ee0fa1e2794adf059932f9a2`（`dev/be-002`，未改动） |
| `main` 参照 | `6115f52e95866e577ac1424a8be8d8ab74c34253`（未改动） |
| 设计冻结 | `94a79fbf80fa9f37c2e3d367033bf06a04996e05`（`design/be002-b-company`，工作区干净、只读） |
| 检查点 | P1 `c93e3507c840202d054400413b340e933c059ca5`；P2 `22a1faa560579b2e509b94bde83a5056db83f6d6`；P3 `fc8e608204a78084f95e387eeb21f208bc48ce76`；P4 `92be2d8ccfb34c2e0f00a5f5938c5c5b49a2fe56`；R1 见 `EVIDENCE/checkpoints.txt` |
| 远程 | `origin` = `https://github.com/Revee1106/idle-fishing.git`；本轮仅推送独立分支 `fix/be-002-b` |

## 2. 修改范围（相对生产基线）

生产源码（唯一写入人：后端开发 AI）：

```
M packages/game-core/src/math/numeric.ts
M packages/game-config/src/semantics.ts
A packages/game-config/src/span.ts              (私有，不从 index 导出；R1 增加正安全整数端点防御)
A packages/game-config/src/curve.ts             (私有，不从 index 导出)
A packages/game-config/src/work-quantization.ts (R1 新增，包内私有，semantics.ts 实际调用)
```

测试与共享文件（已批准范围）：

```
A tests/fixtures/curve-golden.json
A tests/integration/curve-consistency.test.ts
M tests/backend/be-001/rework02-invariants.test.ts
A tests/backend/be-001/span-certification.test.ts
A tests/backend/be-001/stage-work-quantization.test.ts
A tests/backend/be-001/work-quantization.test.ts            (R1)
A tests/backend/be-001/tools/release-configapi-compare.mjs  (R1 证据工具)
A tests/backend/be-001/golden/span-oracle-4602.csv
A tests/backend/be-002/math-golden.test.ts
A tests/backend/be-002/time-golden.test.ts
A tests/backend/be-002/cross-runtime.test.ts                (R1 升级 v3/完整性/状态)
A tests/backend/be-002/core-math-report.test.ts             (R1)
A tests/backend/be-002/cross-runtime/*                      (数据、runner/compare/assemble/harness、CLI、来源)
A tests/backend/be-002/golden/*                             (ratio、D06 参考、R1 core-math 用例)
A tests/backend/be-002/tools/*                              (黄金提取与专项性能工具)
A reports/backend/BE-002-B/*
```

未修改：`packages/contracts/**`、`packages/game-application/**`、`apps/game-client/**`、`config/rules|content|scenarios`、`docs/**`、根 `package.json`、`package-lock.json`、`tsconfig*.json`、任何包的 `src/index.ts`（`git diff` 为空，见 `EVIDENCE/p4-git-scope.txt` 的 R1 更新版）。

## 3. 模块依赖方向

| 包 | 依赖 | 检查结果 |
|---|---|---|
| `contracts` | 无 | `dependencies = {}` |
| `game-core` | 仅 `@idle-fishing/contracts`（workspace/类型） | `dependencies = {}`（通过 workspace 类型引用） |
| `game-config` | 仅 `@idle-fishing/contracts` | `dependencies = {"@idle-fishing/contracts":"0.0.0-contract"}` |
| 新私有模块 `span.ts`/`curve.ts` | 无 import，不依赖 core/Node/Cocos/微信 | `grep` 无违规导入 |

- 无循环依赖（config 不引用 game-core 代码；注释中出现 `game-core` 仅说明独立实现）。
- 纯业务模块无 `node:`、`cc`、`wx` 导入；Node 专用文件读写仅存在于测试侧 `tests/**`（`run-node.mjs`、`extract-frozen-golden.mjs`、`perf-be002b.mjs`）与既有构建工具。
- 无新增生产依赖；`package.json`、锁文件零变更。

## 4. 版本与配置包

| 项 | 状态 |
|---|---|
| `engineVersion` | 保持开发用标识 `engine.v0.3`（fixture 默认），未升级 |
| `schemaVersion` | `1`；`SUPPORTED_SCHEMA_VERSIONS=[1]` 未变 |
| `configVersion` / `contentHash` | 仍按现有包身份与 contentHash 规则；manifest/version-resolver/config-api 零改动 |
| 多引擎/版本化旧校验器/迁移 | 未建设（方案 A，首次发行前无兼容对象） |
| 正式内容包 | 仓库 `config/rules|content|scenarios` 仅 `.gitkeep`，无正式内容包；按缺件登记，未生成伪造发行包 |
| 历史资产 | 设计证据、fixture、反例与原始输出完整保留；未删除开发测试存档 |

## 5. 工作树与其它分支

- 整改期间只在 `E:\idle-fishing-backend` 与临时 worktree（基线测试归档、R1 双基线 RELEASE 对照）执行写操作；临时 worktree 已删除。
- 设计工作区 `E:\idle-fishing-temp\be002-b-design`：`git status` 干净，HEAD `94a79fb` 未变。
- `main`=`6115f52`、`dev/be-002`=`01c2951`、`design/be002-b-company`=`94a79fb` 引用未变；未合并、未 rebase、未 force push。
- 构建产物/缓存（`dist` 等）未进入 Git 状态（`git status --short` 仅列预期文件）。

## 6. 待负责人/审核确认事项

- G1 五项已通过；G2/G3 全部 `NOT_RUN`（业务模块、目标端、正式包）。
- ISS-007/008/009 保持 OPEN（见 `ISS_STATUS.md`）。
