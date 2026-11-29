# BE-001 工作包 B 验收清单（ACCEPTANCE_CHECKLIST）

- 起始提交：`250f377f9df3ce8d1a4312f097268a51f61965ec`
- 分支：`dev/be-001`
- 结论：**工作包 B 实现完成、全部测试与门禁通过**；最终验收由独立审核确认。本清单不宣称 BE-001 整体通过。

## 1. 工作包 B 功能验收

| # | 要求 | 证据 | 状态 |
|---:|---|---|---|
| B1-1 | `ConfigManifest` / `ConfigPackInput` / `ConfigRawInput` 结构 | `src/schema.ts`、`src/config-api.ts`；CFG-T11a/b/f | PASS |
| B1-2 | 可执行 JSON Schema：必填、未知字段拒绝、判别联合、字典键、单位/范围、无隐式默认 | `src/schema.ts`；CFG-T11a～e | PASS |
| B1-3 | `JSON_TEXT` 解析前重复键检测 | `src/strict-json.ts`；CFG-T14a | PASS |
| B1-4 | `PARSED_PACK` 校验可观测结构与摘要且不虚称检测已丢失重复键 | CFG-T14b、T14d | PASS |
| B2-1 | 22 个配置集合摘要、完整性与 UTF-16 排序 | `src/manifest.ts`；CFG-T13a/c | PASS |
| B2-2 | 规范 JSON、UTF-8、SHA-256 | `src/canonical.ts`、`src/sha256.ts`；TOOL-01～03、CFG-T14c | PASS |
| B2-3 | `contentHash` 排除自引用字段并双侧一致 | CFG-T13b/d | PASS |
| B2-4 | 版本三元组精确匹配、同键异内容拒绝 | CFG-T12a/b | PASS |
| B2-5 | 旧 `rulesetVersion` 显式静态映射 | CFG-T15b（映射表内容见 ISS-02） | PASS |
| B2-6 | 缺少版本禁止回退 `current` | CFG-T12a | PASS |
| B3 | CFG01～CFG10 完整语义校验 | `src/semantics.ts`；CFG-T01～T10、CFG-01/02 | PASS |
| B4-1 | 四场景 `AUTOMATED_TEST` / `SIMULATOR` / `DEVELOPMENT` / `RELEASE` | CFG-T11h/i | PASS |
| B4-2 | RELEASE 拒绝当前及历史实验包 | CFG-T11h、T15a | PASS |
| B4-3 | 业务日 UTC+8（480） | CFG-T15c、T08 | PASS |
| B5-1 | `ConfigApi.inspect` / `validate` 共用流程 | CFG-T11k | PASS |
| B5-2 | 深层不可变快照、与原始输入脱离、无部分快照泄漏 | CFG-T11l/n | PASS |
| B5-3 | ERROR/WARNING、JSON Pointer、稳定 code、path/code 排序 | CFG-T11m、TOOL-06 | PASS |
| B5-4 | 精确版本解析 | CFG-T12a | PASS |
| B6-1 | ID/Nat/Signed/安全数值/稳定排序/规范工具 | `src/util.ts`；TOOL-05 | PASS |
| B6-2 | 最小合法实验配置与反向夹具（显式 experiment=true，位于测试目录） | `tests/backend/be-001/config-fixtures.ts` | PASS |
| R-1 | 公共契约类型与映射测试（工作包 A） | `contracts-mapping.test.ts` 3/3 | PASS |
| R-2 | Node/Cocos 类型消费验证 | `typecheck:contracts:consumers` | PASS |
| R-3 | 受影响的 S0 回归 | `npm run verify`：be-000 82/82 | PASS |
| R-4 | S0 测试未删除/禁用/弱化 | 82 项全保留通过 | PASS |

## 2. 非目标（明确不声称）

| 项 | 状态 | 说明 |
|---|---|---|
| 数值平衡、成功率、回本、稀有周期、广告差距 | NOT_CLAIMED | S3 数值门禁 |
| IF-002 及以后的随机/时间/模型/状态机/结算/存档/广告/模拟器 | NOT_IMPLEMENTED | 任务书范围外 |
| Cocos 运行时/真机验证 | NOT_RUN | 本包无平台运行时依赖；仅类型消费编译 |
| 正式 `config/rules`、`config/content` 数值与内容 | NOT_MODIFIED | 由设计方维护 |

## 3. 判定

- 工作包 B：`READY_FOR_INDEPENDENT_REVIEW`。
- BE-001 整体：`READY_FOR_INDEPENDENT_REVIEW`（A 已交接；B 待冻结提交）。
- 不宣称正式验收通过；提交与推送由公司 LLM 执行。
