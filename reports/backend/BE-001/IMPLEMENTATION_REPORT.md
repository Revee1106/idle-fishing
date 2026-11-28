# BE-001 实施报告（IMPLEMENTATION_REPORT）

- 任务：BE-001 / IF-001，正式公共类型契约与配置校验
- 本轮执行范围：**仅工作包 A（公共契约工程化）**。依据任务书 §5 A3，工作包 A 完成后停在交接点，**未开始工作包 B（配置校验器）**；待负责人确认 A 已交接后，从交接固定提交继续。
- 工作区：`E:/idle-fishing-be001`（独立克隆，未改动其他工作区）
- 分支：`dev/be-001`
- 正式基线：`94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`（tag `baseline/v0.3-contract`）
- 公共契约交接提交 SHA：**尚未生成**。按任务书要求，由公司 LLM 生成独立交接提交、推送并远程核验；本工作区**未 commit、未 push、未合并 main**。
- 工具链：Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3`（Cocos Creator `3.8.8` 未参与本轮类型包构建）
- 日期：2026-11-29

## 1. 范围与边界

本轮实际修改（均在授权范围）：

| 路径 | 变更类型 | 说明 |
|---|---|---|
| `packages/contracts/src/index.ts` | 新增 | 冻结契约逐字节机械映射（172 个导出声明） |
| `packages/contracts/package.json` | 新增 | 正式 workspace 包与单一 sealed 导出入口 |
| `packages/contracts/tsconfig.json` | 新增 | 独立严格构建/类型检查配置 |
| `packages/contracts/README.md` | 新增 | 来源、同步校验与消费方式说明 |
| `packages/contracts/.gitkeep` | 删除 | 目录已由正式包文件取代 |
| `tests/backend/be-001/contracts-mapping.test.ts` | 新增 | 逐字节映射、无平台依赖、包元数据测试 |
| `tests/backend/be-001/contracts-consumer.mts` | 新增 | 类型消费者（NodeNext 与 Bundler 双配置编译） |
| `tests/backend/be-001/tsconfig.node-consumer.json` | 新增 | Node 消费类型检查 |
| `tests/backend/be-001/tsconfig.cocos-consumer.json` | 新增 | Cocos 兼容（Bundler/ESNext）消费类型检查 |
| `package.json` | 修改 | 增加 `packages/contracts` workspace 与契约验证脚本 |
| `package-lock.json` | 修改 | 仅新增 workspace 链接条目，依赖版本无变化 |
| `tsconfig.test.json` | 修改 | 纳入 contracts 源与 be-001 测试（排除 .mts 消费者） |
| `reports/backend/BE-001/**` | 新增 | 本报告集与证据 |

未修改：`apps/game-client/`、`tests/frontend/`、`docs/`（冻结契约）、`config/rules/`、`config/content/`、`packages/game-core/`、`packages/game-config/`、`packages/game-application/`、项目管理状态文档。

未实现（按任务书 §5 A3 与 §8）：配置校验器、22 集合摘要与版本解析、CFG01～CFG10 语义校验、四场景矩阵、不可变快照 API、随机/时间/模型/状态机/结算/存档/广告/模拟器、正式数值与内容。

## 2. 公共契约工程化

### 2.1 机械映射（零语义差异）

- 冻结源：`docs/interfaces/contracts.ts`（v0.3 正式冻结，共 172 个 `export type` / `export interface` 声明）。
- 包内源：`packages/contracts/src/index.ts`，与冻结源**逐字节完全一致**：
  - 两者 SHA-256 均为 `e6f634040262743e8c758efd60a37723a98b7fb1c331c4ffe9159eec622f93b2`（工作区实际字节）。
  - `CONTRACT-A1` 测试在每次测试运行时重新逐字节比较，任何漂移立即失败。
- 未拆分、未重命名、未增删字段、未调整判别联合、未放宽类型、未改接口签名、未添加业务实现。
- 契约包为纯类型包：构建产物 `dist/index.js` 仅为 `export {};`（无运行时导出），`dist/index.d.ts` 保留全部 172 个声明（SHA-256 `5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5`）。

### 2.2 包与统一导出

- 包名：`@idle-fishing/contracts`，`"type": "module"`，`private: true`。
- 单一入口 `.`：`types → ./dist/index.d.ts`，`import → ./dist/index.js`。
- 独立 `tsconfig.json` 继承根 `tsconfig.base.json`（strict、`types: []`、lib ES2020），输出 `dist/`。
- 根 `workspaces` 增加 `packages/contracts`；`npm install` 后 `node_modules/@idle-fishing/contracts` 为 workspace 链接。

### 2.3 依赖方向

- contracts 不 import 任何模块；不依赖 `game-core`、`game-config`、`game-application` 或其他业务模块。
- 无 `node:`、`wx.`、`cc.`、`Date.now`、`Math.random` 引用；`CONTRACT-A2` 测试强制校验。
- 符合 AGENTS.md 依赖方向：`game-core → contracts`、`game-config → contracts`，contracts 位于最底层。

## 3. 根共享构建配置变更与原因

| 文件 | 变更 | 必要性 |
|---|---|---|
| `package.json` | workspaces 增加 `packages/contracts`；新增 `typecheck:contracts`、`build:contracts`、`typecheck:contracts:consumers`、`test:be001`、`verify:contracts` 脚本 | 公共包需要独立 workspace、独立构建与消费验证入口；原 `build`/`test`/`verify` 语义保持不变 |
| `package-lock.json` | 仅新增 workspace 链接与本包条目（11 行） | workspace 安装所需；未增删依赖、未变更版本 |
| `tsconfig.test.json` | include 增加 contracts 源与 `tests/backend/be-001`；exclude 增加 `.mts` 消费者 | 使根类型检查覆盖新包与测试；消费者使用专用 NodeNext/Bundler 配置 |

上述共享文件修改由本轮 BE-001 作为任务书指定的唯一责任方执行，且仅为契约包工程化所必需。

## 4. 验证方式

- 公共包独立类型检查：`npm run typecheck:contracts`（`tsc -p packages/contracts/tsconfig.json --noEmit`）。
- 构建：`npm run build:contracts`（`dist/index.js` + `dist/index.d.ts`）。
- Node 消费：`tsc -p tests/backend/be-001/tsconfig.node-consumer.json`（`module/moduleResolution: NodeNext`）。
- Cocos 兼容消费：`tsc -p tests/backend/be-001/tsconfig.cocos-consumer.json`（`ESNext` + `Bundler`，`types: []`）。
- 契约一致性：`npm run test:be001`（逐字节映射、无平台依赖、包元数据）。
- 受影响的 S0 回归：`npm run verify`（typecheck + build:cocos + typecheck:cocos + 82 项 be-000 测试），全部通过。

消费者不使用 `any`、双重断言或跳过检查；仅 `import type`，由编译器按冻结声明验证。

## 5. 工作包 A 交接说明

- 交接内容：`packages/contracts/`（源码、包元数据、构建配置、README）、根 `package.json` / `package-lock.json` / `tsconfig.test.json` 的必要接入、`tests/backend/be-001/` 的契约验证消费者与测试。**不包含**任何未完成的配置校验器。
- 前端消费方法（FE-001）：
  1. 从公司 LLM 生成的固定交接提交获取 `packages/contracts`（或经 npm workspace 链接）。
  2. `import type { ApplicationApi, ReadApi, GameState, ... } from '@idle-fishing/contracts';` 仅使用类型导入。
  3. 禁止复制、改写或在 `apps/game-client` 另存第二份契约类型；契约语义修改须由设计方批准。
  4. Cocos 侧在编译期通过 Bundler/ESNext 解析 `dist/index.d.ts`；包本身无平台运行时。
  5. `dist/` 属构建产物（根 `.gitignore` 已忽略），消费方先执行 `npm run build:contracts` 或使用交接提交中约定的构建流程。
- 交接后停在本工作区，等待负责人确认后再从交接固定提交继续工作包 B。

## 6. 尚未实现 / 无法验证

| 项 | 状态 | 说明 |
|---|---|---|
| 工作包 B（ConfigManifest、JSON Schema、22 集合摘要、版本解析、CFG01～10、四场景、快照） | `NOT_RUN` | 任务书 §5 A3 规定 A 完成后停止；未获准开始 |
| CFG-01 / CFG-02 / CFG-T01～CFG-T15 | `NOT_RUN` | 属于工作包 B |
| Cocos Creator 编辑器/真机运行 | `NOT_RUN（不适用）` | 本包无运行时；本轮仅做 TypeScript 编译期消费验证，不宣称任何平台运行验证 |
| 公共契约交接提交推送、远程核验 | `OPEN` | 由公司 LLM 执行（任务书要求，禁止开发方推送） |

## 7. 独立审核条件

- 工作包 A 已具备独立复核与交接条件：可复现的类型检查、构建、Node/Cocos 消费编译、逐字节契约一致性测试与 S0 回归结果均在 `reports/backend/BE-001/evidence/`。
- 本报告不宣称 BE-001 整体验收通过，也不替代独立审核；工作包 B 尚未开始。
