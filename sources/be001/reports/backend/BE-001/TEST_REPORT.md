# BE-001 测试报告（TEST_REPORT，工作包 A）

- 分支：`dev/be-001`；正式基线 `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`
- 环境：Windows 10.0.19045 x64 / Git Bash / Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3`
- 范围：仅工作包 A。工作包 B（CFG）本轮未授权，全部标记 `NOT_RUN`。
- 原则：未删除或禁用 S0 测试，未降低断言；消费者不以 `any`/双重断言绕过类型检查。

## 1. 命令、退出码与结果

| # | 命令 | 退出码 | 实际结果 | 证据 |
|---:|---|---:|---|---|
| 1 | `npm install --ignore-scripts --no-audit --no-fund` | 0 | workspace 链接建立；依赖未增删 | `evidence/verify-01-install.txt` |
| 2 | `npm run typecheck:contracts` | 0 | 契约包独立严格类型检查通过 | `evidence/verify-02-typecheck-contracts.txt` |
| 3 | `npm run build:contracts` | 0 | `dist/index.js`（`export {};`）+ `dist/index.d.ts`（172 声明，SHA-256 `5eca8b90…9ba5`） | `evidence/verify-03-build-contracts.txt` |
| 4 | `npm run typecheck:contracts:consumers` | 0 | NodeNext 与 Bundler（Cocos 兼容）两种消费编译均 0 错误 | `evidence/verify-04-typecheck-consumers.txt` |
| 5 | `npm run test:be001` | 0 | 3/3 通过（0 失败 / 0 跳过） | `evidence/verify-05-test-be001.txt` |
| 6 | `npm run verify`（S0 回归全链路） | 0 | typecheck（含 contracts）→ build:cocos（9 `.mjs` + 9 `.d.mts`）→ typecheck:cocos → be-000 测试 **82/82 通过** | `evidence/verify-06-verify-s0.txt` |
| 7 | 契约哈希与声明计数 | 0 | 冻结源与包内源 SHA-256 完全一致；172/172 声明 | `evidence/verify-07-contract-hash.txt` |

统计：

| 项 | 数值 |
|---|---:|
| work package A 新测试 | 3（`CONTRACT-A1`、`CONTRACT-A2`、`CONTRACT-A3`） |
| work package A 通过 | 3 |
| S0 be-000 原有测试 | 82 |
| S0 通过 | 82 |
| S0 失败 / 跳过 | 0 / 0（未删除、未禁用、未弱化） |

## 2. 覆盖说明

| 验收点 | 验证方式 | 结果 |
|---|---|---|
| 契约逐字节机械映射（172 声明） | `CONTRACT-A1` 运行时比较 `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` | PASS |
| 无运行时/平台依赖（node/wx/cc/Date/Math.random） | `CONTRACT-A2` 对包内源做静态断言 | PASS |
| 单一 sealed 类型入口与包元数据 | `CONTRACT-A3` 校验 `name`/`type`/`types`/`exports` | PASS |
| 公共包独立类型检查 | 命令 2 | PASS |
| Node 类型消费（NodeNext） | 命令 4（`contracts-consumer.mts`） | PASS |
| Cocos TypeScript 消费兼容（Bundler/ESNext，`types: []`） | 命令 4 | PASS |
| 契约包无业务模块依赖 | 包内源零 `import`；workspace 依赖仅自身 | PASS |
| 受影响的 S0 回归 | 命令 6（82/82） | PASS |

消费者文件覆盖：基础 ID/单位、`GameConfig`、`GameState`、`ConfigManifest`、`ConfigRawInput`、`ConfigApi`、`ConfigSnapshot`、`VersionResolver`、`ApplicationApi`、`ReadApi`、`CommandEnvelope`、`CommandReply`、`ApplicationUpdate`、`PersistenceView`、`RecoveryResult`、受控恢复确认、`StartNewGameReply` 及平台/存档接口等 A1 列举类型。

## 3. 未执行项（NOT_RUN）

| 项 | 原因 |
|---|---|
| 工作包 B：`ConfigManifest`/`ConfigPackInput`/`JSON_TEXT`/`PARSED_PACK` Schema 解码 | 任务书 §5 A3 未授权开始 B，等待 A 交接确认 |
| 22 集合摘要、规范 JSON SHA-256、`contentHash`、版本三元组与旧 `rulesetVersion` 映射 | 同上 |
| CFG-01、CFG-02、CFG-T01～CFG-T15 语义/四场景/快照不可变性/诊断排序 | 同上 |
| Cocos Creator 编辑器或真机运行 | 本包为纯类型包，无运行时；本轮仅做编译期消费验证，不宣称平台运行 |

## 4. 复跑方式

```bash
npm install --ignore-scripts --no-audit --no-fund
npm run verify:contracts   # typecheck:contracts + build:contracts + consumers + test:be001
npm run verify             # S0 回归（typecheck/build:cocos/typecheck:cocos/be-000 tests）
```
