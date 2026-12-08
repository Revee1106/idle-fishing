# BE-001 工作包 B 测试报告（TEST_REPORT）

- 分支：`dev/be-001`；起始提交 `250f377f9df3ce8d1a4312f097268a51f61965ec`
- 环境：Windows 10.0.19045 x64 / Git Bash / Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3`
- 范围：工作包 B（配置校验器）+ 工作包 A 回归；工作包 A 报告与证据未修改
- 原则：未删除、禁用或弱化任何既有测试；B 新增测试均为正向/反向/边界断言

## 1. 命令、退出码与结果

| # | 命令 | 退出码 | 实际结果 | 证据 |
|---:|---|---:|---|---|
| 1 | `npm install --ignore-scripts --no-audit --no-fund` | 0 | 新增 game-config workspace 链接；依赖无升级 | `evidence/01-install.txt` |
| 2 | `npm run typecheck:contracts` | 0 | 契约包独立类型检查通过 | `evidence/02-typecheck-contracts.txt` |
| 3 | `npm run typecheck:config` | 0 | game-config 独立严格类型检查通过 | `evidence/03-typecheck-config.txt` |
| 4 | `npm run build:config` | 0 | 生成 `dist/*.js` + `*.d.ts` | `evidence/04-build-config.txt` |
| 5 | `npm run typecheck:contracts:consumers` | 0 | NodeNext 与 Bundler（Cocos 兼容）消费编译通过 | `evidence/05-typecheck-consumers.txt` |
| 6 | `npm run test:be001` | 0 | **54/54 通过**（A 3 + B 51），0 失败 / 0 跳过 / 0 todo | `evidence/06-test-be001.txt` |
| 7 | `npm run verify:be001` | 0 | 契约类型 → 契约构建 → 配置类型 → 配置构建 → 消费者 → 54/54 | `evidence/07-verify-be001.txt` |
| 8 | `npm run verify`（S0 回归） | 0 | typecheck + build:cocos + typecheck:cocos + be-000 **82/82** | `evidence/08-verify-s0.txt` |
| 9 | 契约身份 | 0 | 冻结源与工程源 SHA-256 相同；172 声明 | `evidence/09-contract-identity.txt` |

## 2. 测试文件与数量

| 文件 | 数量 | 覆盖 |
|---|---:|---|
| `contracts-mapping.test.ts`（工作包 A，未修改） | 3 | 契约逐字节映射、无平台依赖、包元数据 |
| `config-tools.test.ts` | 6 | SHA-256 向量与 node:crypto 对照、规范 JSON、UTF-8、重复键解析、ID/Nat/Signed、排序与深冻结 |
| `config-schema.test.ts` | 9 | 未知字段、缺必填、混合联合、非法 Nat/负数/非安全整数、危险键、原始输入错误、重复键、PARSED_PACK 边界、合法实验包 |
| `config-manifest.test.ts` | 7 | 22 集合完整/排序、摘要与 contentHash、计数/缺失/重复、版本/实验一致性、特性白名单、键序与数组序、JSON_TEXT/PARSED_PACK 一致 |
| `config-usage-version.test.ts` | 8 | 四场景矩阵、VersionResolver 精确匹配与无回落、同三元组冲突、RELEASE 实验历史拒绝、遗留映射、时区、未知 schemaVersion |
| `config-semantics.test.ts` | 17 | CFG-01/02、CFG-T01～T10、Nat 数值排序 |
| `config-api.test.ts` | 4 | inspect/validate 同流程、WARNING 快照、深层冻结与输入隔离、稳定多错排序、失败无部分快照 |
| **合计** | **54** | |

统计：A 3 项保持通过；B 新增 51 项全部通过；S0 be-000 82 项保持通过。

## 3. CFG 验收映射（摘要，详见 `CONFIG_RULE_MAPPING.md`）

| 验收 | 覆盖测试 | 结果 |
|---|---|---|
| CFG-01 + CFG-T01 | `CFG-01 baseline`、`CFG-T01a～d`、`CFG-T05b` | PASS |
| CFG-02 + CFG-T02 | `CFG-T02` | PASS |
| CFG-T03 | `CFG-T03` | PASS |
| CFG-T04 | `CFG-T04` | PASS |
| CFG-T05 | `CFG-T05a～c`、`CFG-T01c` | PASS |
| CFG-T06 | `CFG-T06` | PASS |
| CFG-T07 | `CFG-T07` | PASS |
| CFG-T08 | `CFG-T08`、`CFG-T15c` | PASS |
| CFG-T09 | `CFG-T09` | PASS |
| CFG-T10 | `CFG-T10` | PASS |
| CFG-T11 | `CFG-T11a～n` | PASS |
| CFG-T12 | `CFG-T12a～c`；旧三元组精确命中/无回落 | PASS |
| CFG-T13 | `CFG-T13a～e` | PASS |
| CFG-T14 | `CFG-T14a～d` | PASS |
| CFG-T15 | `CFG-T15a～c`、`CFG-T12b` | PASS |
| Node / Cocos 类型消费 | `typecheck:contracts:consumers` | PASS |
| S0 回归 | `npm run verify` 82/82 | PASS |

## 4. 明确不声称的验证

以下属于 S3 数值/体验门禁，本模块只做静态硬约束，不声称通过：

- 初始捕获率、稳定正收益、流派平衡、长期经济、回本周期、稀有发现周期、广告差距、失败经验防刷。
- 完整游戏运行时行为（IF-002 及以后）。
- 任何真机/Cocos 运行时验证。

## 5. 复跑方式

```bash
npm install --ignore-scripts --no-audit --no-fund
npm run verify:be001   # 契约 + 配置类型/构建/消费者 + 54 项 BE-001 测试
npm run verify         # S0 回归（82 项）
```
