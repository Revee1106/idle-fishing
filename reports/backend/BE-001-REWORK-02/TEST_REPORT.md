# BE-001-REWORK-02 测试报告（TEST_REPORT）

运行环境：Windows，Node.js v24.20.0，npm 11.4.2，TypeScript 5.9.3，Python 3.14.3，`jsonschema` Draft202012Validator（隔离验证环境，未进入项目正式依赖）。工作区 `E:\idle-fishing-be001-rework02`，HEAD `0e21bdf934c0ac74e6d93934496405bbf4d9970b`（未提交）。

## 1. 九条工程命令（`evidence/run-engineering.ps1`）

| 命令 | 退出码 | 关键结果 | 日志 |
|---|---|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund` | 0 | 安装成功 | `logs/npm-ci.log` |
| `npm run build:contracts` | 0 | 成功 | `logs/build-contracts.log` |
| `npm run typecheck:contracts` | 0 | 成功 | `logs/typecheck-contracts.log` |
| `npm run typecheck:config` | 0 | 成功 | `logs/typecheck-config.log` |
| `npm run build:config` | 0 | 成功 | `logs/build-config.log` |
| `npm run typecheck:contracts:consumers` | 0 | Node/Cocos 两个 consumer 均通过 | `logs/typecheck-contracts-consumers.log` |
| `npm run test:be001` | 0 | **106 tests / 106 pass / 0 fail** | `logs/test-be001.log` |
| `npm run verify:be001` | 0 | **106 / 106 pass** | `logs/verify-be001.log` |
| `npm run verify` | 0 | **S0 后端 82 / 82 pass** | `logs/verify.log` |

退出码汇总：`logs/command-results.txt`，九条全为 0。

测试数量构成：BE-001 原 78 项语义全部保留 → 新增 `rework02-invariants.test.ts` 28 项（N01–N10 全覆盖，其中 2 项为本轮补强：零起点计数边界、死种群与物理超载鱼种不计入 fight 上界）= 106。S0 后端 82 项不变。

## 2. 独立验证（`evidence/run-independent.ps1`）

| 项目 | 退出码 | 结果 | 日志 |
|---|---|---|---|
| WP-A 172 声明独立消费 | 0 | 172 个导出，NodeNext/Bundler 严格编译通过，4/4 `@ts-expect-error` 负例，契约源与文档 `contracts.ts` 字节一致 | `logs/wp-a-172-consumer.log` |
| R1 48 场景 | 0 | 48/48 PASS，0 DEFECT | `logs/r1-48-probes.log` |
| R1 48 场景门禁 + 32 项精确诊断 | 0 | `48 distinct scenarios PASS; 32 targeted semantic diagnostics match` | `logs/r1-48-probe-gate.log` |
| R2 增量反例（33 行） | 0 | 采集完成 | `logs/r2-delta.log` |
| R2 增量门禁 | 0 | `33 rows, 0 expected/actual mismatches` + 分辨率诊断逐一核对 | `logs/r2-delta-gate.log` |
| 标准 Schema 用例生成 | 0 | 25 例 | `logs/schema-cases.log` |
| 标准 JSON Schema 对照 | 0 | Python Draft202012 与执行器 25/25 一致 | `logs/schema-compare.log` |
| 高精度数值参考（R2 oracle） | 0 | 100 位 Decimal 复算一致 | `logs/r2-decimal-oracle.log` |
| 数值冲突留证 | 0 | 精确跨度判据 vs double 采样端点，冲突已记录 | `logs/resolution-conflict.log` |
| 阈值邻域（double） | 0 | 边界 ±7 共 15 个 alpha，接受至 858477780502744，拒绝自 …745 | `logs/threshold-neighborhood-double.log` |
| 阈值邻域（精确） | 0 | double 决策与精确决策 15/15 一致；旧 `1-pow()` 在 8 个 alpha 上错误接受 | `logs/threshold-neighborhood-exact.log` |
| 映射入口与公开面 | 0 | 运行时/声明/`package.exports` 均无注入执行器 | `logs/api-surface.log` |

退出码汇总：`logs/independent-results.txt`，十二项全为 0。

## 3. 新增自动化回归覆盖（`tests/backend/be-001/rework02-invariants.test.ts`）

| 编号 | 用例数 | 覆盖 |
|---|---|---|
| R2-N01 | 3 | 首次/幂等注册包装冻结、输入隔离、失败无副作用、显式激活、历史包查询、`validateConfig` 包装 |
| R2-N02 | 5 | 6 个继承名、危险键、required 自有属性、Dict 合法/非法键、null prototype |
| R2-N03 | 3 | 初始选中≠已发现、全部初始叶子、零起点计数边界 |
| R2-N04 | 3 | 结构恒假（含嵌套/矛盾）、初始事实与动态条件区分、死种群不掩盖合法鱼、非初始位置空池 |
| R2-N05 | 3 | 阈值两侧与极端 alpha、n=1/安全整数区间、U=0 与 U=1−2⁻⁵³ 端点 |
| R2-N06 | 1（5 组断言） | 负活动区间、负通道、合法零下限、正常正值 |
| R2-N07 | 4 | cast 等号/超 1ms、实际基础超限、广告不可救、合法限幅、`maxWorkMs` 放大合法、prepare/fight、替代回收、死种群不计入 fight 上界 |
| R2-N08 | 2 | 外层地区缺失/不一致、内嵌位置跨区、水域、重叠、重复 ID、条件作用域、合法临时种群 |
| R2-N09 | 1 | raw 壳 / JSON_TEXT 壳 / pack 顶层 / Dict / 动态嵌套键，inspect 与 validate 双路径 |
| R2-N10 | 3 | 导出面、RELEASE 强制正式映射、测试入口拒 RELEASE、正式校验与注册一致 |

断言风格：每条反例同时断言 `ok === false`、目标 `code`、目标 `path`（必要时断言 `errorCodes` 恰为目标集合），不存在“捕获异常记成功”“只查日志含 PASS”“删失败输入”的做法。

## 4. 负向与边界证据

- 分辨率：非法 alpha 仅报 `CFG03_RESOLUTION`（`assert.deepEqual(errorCodes, ['CFG03_RESOLUTION'])`）。
- 时间：`5001/5000` 与 `60001/60000` 均真实失败；广告 `speedMultiplier=2` 不能救。
- Schema：`extra`、`branch-field`、`missing` 在 Python 与执行器两侧同时为无效。
- 注册：替换包装与嵌套字段抛 `TypeError`，`current()` 不发生未授权切换。
- 映射：`validateConfigForTesting` 的 RELEASE 调用返回 `USAGE_INVALID`，RELEASE 解析器注册同一夹具返回失败且 `size()` 为 0。

## 5. 未运行项（不纳入本轮，保持原状态）

- Cocos / 微信真机运行验证：NOT_RUN（DI-07）。
- S3 长期数值模拟与数值平衡：NOT_RUN（留 IF-002+/S3）。
- 正式内容配置 `config/rules`、`config/content`：仍为 Demo/S3 待办（DI-02）。
- T09 真实广告：BLOCKED，维持批准延后。
- 真机内存与多设备性能：未冻结。

## 6. 结论

九条工程命令、十二项独立验证全部以真实退出码 0 结束；BE-001 106/106、S0 82/82；R2 十项发现与 8 项开放原缺陷均有可失败断言覆盖。本轮不宣称正式验收通过，也不宣称平台运行通过。
