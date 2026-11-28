# BE-001 验收清单（ACCEPTANCE_CHECKLIST，工作包 A）

- 基线：`94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`
- 分支：`dev/be-001`
- 本轮结论：**工作包 A 完成，具备交接条件**；工作包 B 未开始（任务书 §5 A3）。本清单不代表 BE-001 整体验收通过。

## 1. 工作包 A 验收

| # | 要求 | 证据 | 状态 |
|---:|---|---|---|
| A1-1 | 冻结 `docs/interfaces/contracts.ts` 机械映射至 `packages/contracts/` | `packages/contracts/src/index.ts`；SHA-256 与冻结源一致 `e6f63404…f93b2` | PASS |
| A1-2 | 全部公共类型/接口与冻结契约语义一致（不增删字段、不调判别联合、不放宽、不改签名） | 逐字节映射；172/172 声明；`CONTRACT-A1` | PASS |
| A1-3 | 包含 A1 列举类型（GameConfig、GameState、ConfigManifest、ConfigRawInput、ConfigApi、ConfigSnapshot、VersionResolver、ApplicationApi、ReadApi、CommandEnvelope、CommandReply、ApplicationUpdate、PersistenceView、RecoveryResult、受控恢复确认、StartNewGameReply、平台/存档接口） | 逐字节映射自动包含；消费者显式引用 | PASS |
| A1-4 | 不添加正式业务实现 | 纯类型包；`dist/index.js` 仅 `export {};` | PASS |
| A2-1 | workspace、包导出与类型检查配置 | 根 `workspaces` 增加 contracts；`exports` 单一入口；独立 tsconfig | PASS |
| A2-2 | 公共包独立类型检查 | `npm run typecheck:contracts` EXIT=0 | PASS |
| A2-3 | Node 消费类型 | NodeNext 消费者编译 EXIT=0 | PASS |
| A2-4 | Cocos TypeScript 消费兼容性 | Bundler/ESNext、`types: []` 消费者编译 EXIT=0 | PASS |
| A2-5 | 公共类型无平台依赖 | `CONTRACT-A2`；零 import；`types: []` 编译 | PASS |
| A2-6 | 不依赖 game-core / game-config / 其他业务模块 | 包内源零 import；无跨包引用 | PASS |
| A2-7 | 与冻结 contracts.ts 逐项对应 | `CONTRACT_MAPPING.md` 分组表 + 172 项附录 + 字节等价 | PASS |
| A2-8 | 不以 any / 双重断言 / 跳过检查掩盖冲突 | 消费者仅 `import type` 与显式类型引用 | PASS |
| A3-1 | 完成 A 后停止，不进入 B | 本报告集与工作区状态 | PASS |
| A3-2 | 交接材料（变更清单、根配置变更、类型检查、Git 状态、交接说明、前端消费方法） | `IMPLEMENTATION_REPORT.md` §1/§3/§5；`TEST_REPORT.md`；本清单 | PASS |
| A3-3 | 交接提交仅含契约与必要工程配置 | 无 B 代码；`git status` 仅 A 范围文件 | PASS |
| A3-4 | 不自行推送/合并 main | 未 commit / 未 push | PASS |
| R-1 | 受影响的 S0 回归 | `npm run verify` EXIT=0；be-000 82/82 | PASS |
| R-2 | S0 测试未删除/禁用/降低断言 | be-000 82 项全保留通过 | PASS |

## 2. 工作包 B 验收（本轮 NOT_RUN）

| 项 | 状态 | 说明 |
|---|---|---|
| B1 配置包结构与 JSON Schema（ConfigManifest/ConfigPackInput/ConfigRawInput/JSON_TEXT/PARSED_PACK） | `NOT_RUN` | 任务书 §5 A3 未授权；等待 A 交接确认 |
| B2 22 集合摘要、规范 JSON UTF-8 SHA-256、contentHash、版本三元组、legacyRulesetVersion 映射 | `NOT_RUN` | 同上 |
| B3 CFG01～CFG10 语义校验 | `NOT_RUN` | 同上 |
| B4 AUTOMATED_TEST / SIMULATOR / DEVELOPMENT / RELEASE 四场景 | `NOT_RUN` | 同上 |
| B5 ConfigApi.inspect/validate、DeepReadonly 快照、JSON Pointer 诊断 | `NOT_RUN` | 同上 |
| B6 实验配置与基础工具 | `NOT_RUN` | 同上 |
| CFG-01 / CFG-02 / CFG-T01～CFG-T15 | `NOT_RUN` | 同上 |
| Cocos 编辑器/真机运行 | `NOT_RUN（不适用）` | 纯类型包无运行时；不宣称平台运行 |

## 3. 交接判定

- 工作包 A：`READY_FOR_HANDOFF`。
- 整体 BE-001：`NOT_COMPLETE`（B 未开始）。
- 未声明正式验收通过；独立审核与后续任务由负责人安排。
