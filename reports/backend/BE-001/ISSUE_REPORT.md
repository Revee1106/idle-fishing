# BE-001 问题报告（ISSUE_REPORT，工作包 A）

- 日期：2026-11-29
- 范围：BE-001 工作包 A（公共契约工程化）
- 状态定义：`OPEN` 待外部动作/决定；`BLOCKED` 缺少必要输入；`INFO` 已记录事实，不阻塞工作包 A

## 汇总

| 编号 | 摘要 | 影响 | 状态 |
|---|---|---|---|
| BE001-A-ISS-01 | 契约包为纯类型包，运行时无导出 | 消费方式必须使用 `import type` | INFO |
| BE001-A-ISS-02 | Cocos 兼容仅做编译期验证，未运行编辑器/真机 | 不宣称平台运行时验证 | INFO |
| BE001-A-ISS-03 | 工作包 B 未开始 | BE-001 整体未完成 | PLANNED（等待 A 交接确认） |
| BE001-A-ISS-04 | 根共享文件（package.json/package-lock.json/tsconfig.test.json）被修改 | 需在交接/审核中确认所有权与必要性 | INFO |
| BE001-A-ISS-05 | 交接固定提交与远程推送尚未生成 | FE-001 需等待固定提交 | OPEN（公司 LLM 执行） |

## BE001-A-ISS-01 纯类型包无运行时导出

- 描述：`docs/interfaces/contracts.ts` 仅含 172 个 `export type` / `export interface`，无运行时值。构建产物 `dist/index.js` 为 `export {};`。
- 影响：Node/Cocos 消费方只能使用 `import type`；任何期望运行时符号的导入都会失败。这是冻结契约的属性，不是缺陷。
- 处理：`packages/contracts/README.md` 明确消费方式；消费者样例全部使用 `import type`。
- 状态：INFO。

## BE001-A-ISS-02 Cocos 兼容验证边界

- 描述：本轮以 `moduleResolution: Bundler` + `module: ESNext` + `types: []` + `lib ES2020` 严格编译消费端，证明冻结声明可被 Cocos 风格 TypeScript 解析且无平台依赖；未运行 Cocos Creator 3.8.8 工程。
- 影响：不构成 Cocos 运行时或真机证据；契约包无运行时，因此不需要 Cocos 打包实验，但后续 FE-001 接入时仍须在真实工程中验证编译。
- 状态：INFO（不得据此宣称平台运行通过）。

## BE001-A-ISS-03 工作包 B 未开始

- 描述：任务书 §5 A3 要求工作包 A 完成后停止在交接点；B（ConfigManifest、JSON Schema、集合摘要/内容哈希、版本解析、CFG01～10、四场景、不可变快照、工具与夹具）全部未开始。
- 影响：BE-001 整体验收、CFG-01/02、CFG-T01～T15 仍为 `NOT_RUN`。
- 处理：本报告集明确标记；等待负责人确认 A 交接后，从交接固定提交继续。
- 状态：PLANNED（非阻塞 A）。

## BE001-A-ISS-04 根共享构建配置变更

- 描述：本轮修改 `package.json`（workspace 与契约脚本）、`package-lock.json`（仅 workspace 链接）与 `tsconfig.test.json`（纳入 contracts 与 be-001 测试）。
- 依据：任务书 §4 指定 BE-001 为根共享构建配置的唯一修改责任方；变更仅为契约包工程化所必需。
- 影响：交接提交必须包含这些文件，否则消费端无法解析 `@idle-fishing/contracts`。
- 状态：INFO（供独立审核确认）。

## BE001-A-ISS-05 交接提交与推送待执行

- 描述：任务书要求由公司 LLM 生成独立交接提交、推送并远程核验；开发方禁止自行推送或合并 main。
- 影响：FE-001 消费前需要该固定提交 SHA。
- 处理：本工作区保持未提交状态，等待交接。
- 状态：OPEN。

## 未决设计/平台事项（沿用，不属本轮）

- T09 真实广告、真机内存与正式性能预算（ISS-001/002/003）、首次建档恢复边界（ISS-004）均不受本轮影响，状态不变。
