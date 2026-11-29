# BE-001-R1 独立验收检查清单（ACCEPTANCE_CHECKLIST）

- **固定候选**：`candidate/be-001` (`9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`)
- **唯一父提交（工作包 A 交接）**：`handoff/be-001-contracts` (`250f377f9df3ce8d1a4312f097268a51f61965ec`)
- **正式设计基线**：`main` / `baseline/v0.3-contract` (`94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`)
- **总体裁决**：**`REWORK`**（工作包 A 独立核验 `PASS`；工作包 B 存在 2 项 P0、10 项 P1、4 项 P2、1 项 P3 缺陷，不予通过）

---

## 1. 前置完整性与范围边界核验

| # | 验收项 | 状态 | 证据 |
|---:|---|---|---|
| P-01 | 远程 `candidate/be-001` 完整 SHA 与 `9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3` 一致 | **PASS** | `evidence/00-candidate-identity.txt` |
| P-02 | 唯一父提交为 `250f377f9df3ce8d1a4312f097268a51f61965ec`，且 `handoff/be-001-contracts` 指向一致 | **PASS** | `evidence/00-candidate-identity.txt` |
| P-03 | `main` 与 `baseline/v0.3-contract` 仍指向 `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26` | **PASS** | `evidence/00-candidate-identity.txt` |
| P-04 | 相对工作包 A 实际变更恰好 39 项；WP-B 交付清单 39/39 字节一致 | **PASS** | `evidence/00-candidate-identity.txt` |
| P-05 | `docs/`、`config/`、S0 已验收实现（`game-core`/`be-000`）与前端目录零变更 | **PASS** | `evidence/00-candidate-identity.txt` |
| P-06 | `packages/contracts/` 相对工作包 A 零变更 | **PASS** | `evidence/00-candidate-identity.txt` |
| P-07 | 无提前实现 IF-002+ 业务逻辑，无无关依赖/平台 SDK/服务器/数据库 | **PASS** | `evidence/10-wpa-172-consumer-probe.log` |
| P-08 | 独立审核工作区从零 `npm ci --ignore-scripts` 成功且锁文件零变更 | **PASS** | `evidence/01-npm-ci.log`, `12-zero-modification-proof.txt` |

---

## 2. 工作包 A：公共契约工程化验收（`@idle-fishing/contracts`）

| # | 验收项 | 状态 | 证据 |
|---:|---|---|---|
| A-01 | `packages/contracts/src/index.ts` 与冻结 `docs/interfaces/contracts.ts` 逐字节一致 | **PASS** | `evidence/00-candidate-identity.txt`, `10-wpa-172-consumer-probe.log` |
| A-02 | 全部 172 个 `export type`/`export interface` 完整映射到 `dist/index.d.ts` | **PASS** | `evidence/10-wpa-172-consumer-probe.log` |
| A-03 | 纯类型包（`dist/index.js` 零运行时导出）、零业务依赖、零平台依赖 | **PASS** | `evidence/10-wpa-172-consumer-probe.log` |
| A-04 | 独立严格消费编译覆盖全部 172 声明（`NodeNext` + `Bundler`、`types: []` + `@ts-expect-error`） | **PASS** | `evidence/10-wpa-172-consumer-probe.log` |
| A-05 | 根共享配置改动仅限必要范围且 S0 回归 82/82 全通过 | **PASS** | `evidence/09-verify-s0.log` |

> **工作包 A 独立结论**：**`PASS`**（`handoff/be-001-contracts` `250f377f` 可安全供 `FE-001` 消费）。

---

## 3. 工作包 B：正式配置校验器验收（`@idle-fishing/game-config`）

| # | 审查域 | 验收要求 | 状态 | 关联缺陷 |
|---:|---|---|---|---|
| B-01 | JSON Schema | 符合正式契约的运行时 JSON Schema（`oneOf+const`、`additionalProperties: false`），顶层与嵌套严格拒绝额外键/非纯对象/非法数值 | **FAIL** | `BE001-R1-D02` (P0), `BE001-R1-D05` (P1) |
| B-02 | 严格 JSON 与异常安全 | `JSON_TEXT` 构对象前拒绝重复键；`PARSED_PACK` 边界如实；任何畸形输入不崩溃（含 `-0`、稀疏数组） | **FAIL** | `BE001-R1-D02` (P0), `BE001-R1-D05` (P1) |
| B-03 | 规范 JSON、SHA-256 与 22 集合摘要 | UTF-16 键排序、数组保序、UTF-8 SHA-256 与 `node:crypto` 一致、22 集合摘要与 `contentHash` 准确 | **FAIL（部分）** | 核心哈希正确（`AUD-CANON-01` PASS），但稀疏数组导致 `canonicalStringify` 输出非法 JSON（`BE001-R1-D02`） |
| B-04 | `VersionResolver` | 精确三元组匹配、不回退、`current()` 受控切换、仅接收已校验不可变包、防 `versionKey` 分隔符碰撞 | **FAIL** | `BE001-R1-D01` (P0), `BE001-R1-D03` (P1), `BE001-R1-D13` (P2) |
| B-05 | 四使用场景与 `RELEASE` 隔离 | `AUTOMATED_TEST`/`SIMULATOR`/`DEVELOPMENT` 允许实验包告警、`RELEASE` 严禁实验包（含历史包与 resolver 入口） | **FAIL** | `BE001-R1-D01` (P0) |
| B-06 | 旧 `rulesetVersion` 映射隔离 | 明确映射表且运行时不可变；夹具占位映射绝不在 `RELEASE` 中被当作正式兼容关系 | **FAIL** | `BE001-R1-D04` (P1) |
| B-07 | `CFG01`–`CFG10` 语义规则 | 10 大类语义规则全覆盖、无误杀、无关键漏检 | **FAIL** | `BE001-R1-D06` ~ `D12` (P1), `D14` ~ `D16` (P2) |
| B-08 | `ConfigApi` 快照不可变与诊断排序 | `inspect`/`validate` 单一流水线一致、深冻结、失败不暴露局部快照、稳定排序与准确 JSON Pointer | **PARTIAL / FAIL** | 冻结与排序 PASS（`AUD-SNAP-01`），但 `-0` 崩溃（`D02`）且 `byWeather` 路径指错（`D15`） |
| B-09 | 架构边界与回归 | 仅依赖 `@idle-fishing/contracts`，无平台/Node IO 依赖，开发测试 54/54 & S0 82/82 通过 | **PASS** | `evidence/07-test-be001.log`, `09-verify-s0.log`, `10-wpa-172-consumer-probe.log` |

---

## 4. 最终门禁裁决

- **BE-001 整体审核结论**：**`REWORK`**
- **禁止动作**：
  - 禁止将 `candidate/be-001` (`9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`) 合并至 `main`；
  - 禁止启动 `BE-002`；
  - 禁止由审核方直接修改候选代码。
- **放行前提**：原开发 AI 修复全部 P0（2 项）、P1（10 项）及建议修复的 P2（4 项）缺陷并补齐独立回归测试，由公司 LLM 冻结 `BE-001-R2` 候选后重新提交独立技术复审直至给出 `PASS`。
