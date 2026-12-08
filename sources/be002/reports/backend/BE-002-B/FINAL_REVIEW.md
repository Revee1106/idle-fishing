# BE-002-B 最终审核

## 定点修正

- 非线性样本在 baseline 和 candidate 上各自校验。算法须为 `float-pow-clamped`，`clampedIndex` 须为 `[0, n-1]` 内的安全整数，`weight = a + clampedIndex`，最终索引和重量须分别等于夹取索引和诊断重量。仅诊断不同仍可通过，两份自洽报告的非线性最终差异进入人工复核。线性向量 `CR_SMP_048` 仍允许 BigInt 精确索引 4503599627370496 与旧浮点诊断索引 4503599627370497 同时存在。
- 任一侧报告结构非法时，黄金检查返回 `valid:false`、`checked:0` 和带侧别的结构错误，综合状态为 `FAIL`。结构合法时，比较器核对冻结输入与独立 Python 期望的 `id`、`a`、`b`、`n`、`alphaBits`、`uBits`、`j`，并使用目标运行时实际执行的 12 条 v3 黄金结果。

## 正式定点测试

两份测试文件合计 **43/43 通过**，零跳过。新增 20 个正式用例，旧 v2 candidate 用例补充零检查计数及失败原因断言。

| 验证项 | 实际结果 |
|---|---|
| 非线性索引或重量分层分离、夹取索引不安全或越界、重量计算不符，共 7 例 | 每例分别验证 candidate、baseline 及两侧同错，均为 `FAIL`，命中相应结构诊断 |
| 黄金块为 null 或非数组对象、含 null 或非对象记录、黄金字段类型非法，共 5 例 | 在 v3 candidate 与 v3 baseline 上均为 `FAIL`，黄金检查 `valid:false`、`checked:0`，无异常 |
| 旧 v2 candidate 缺少黄金块 | `FAIL`，黄金检查 `valid:false`、`checked:0`，提供候选报告结构问题 |
| 篡改 Python 期望的七个身份字段 | 每次单独篡改，报告结构仍合法，黄金检查及综合结果均为 `FAIL` |
| 正常完整报告、诊断不同但最终夹取一致、线性精确值与浮点诊断不同 | `PASS` |
| 非线性报告各自自洽且最终结果不同 | `REVIEW_REQUIRED`，已覆盖比较器与 CLI 的共用入口 |
| 退出码映射 | `PASS=0`、`REVIEW_REQUIRED=2`、`FAIL=1` |

[修正前复现](EVIDENCE/final-targeted-before-fix.txt) · [正式定点测试完整输出](EVIDENCE/final-targeted.txt)

## 联合回归

| 命令 | 退出码 | 结果与完整输出 |
|---|---:|---|
| `npm run verify:be001` | 0 | 163/163，4602 点生产跨度认证逐点通过。[输出](EVIDENCE/final-verify-be001.txt) |
| `npm run verify:be002` | 0 | 121/121，消费者类型检查及 dist 冒烟通过。[输出](EVIDENCE/final-verify-be002.txt) |
| `npm run typecheck` | 0 | 通过。[输出](EVIDENCE/final-typecheck.txt) |
| `npm run build:cocos` | 0 | 生成 9 个 `.mjs` 和 9 个 `.d.mts`。[输出](EVIDENCE/final-build-cocos.txt) |
| `npm run typecheck:cocos` | 0 | 通过。[输出](EVIDENCE/final-typecheck-cocos.txt) |
| `node --test tests/integration/curve-consistency.test.ts` | 0 | 6/6。[输出](EVIDENCE/final-curve-consistency.txt) |
| `node tests/backend/be-002/cross-runtime/run-node.mjs` | 0 | `PASS`，6 RNG、52 抽样、7 条线性精确检查、12 条目标端黄金。[输出](EVIDENCE/final-cross-runtime-cli.txt) · [报告](EVIDENCE/final-node/cross-runtime-node-report.json) · [门禁 JSON](EVIDENCE/final-node/cross-runtime-gates.json) |

Node CLI 使用其现有输出目录参数把本轮结果写到 `EVIDENCE/final-node/`，保留 R1 历史证据。例行 npm 审计由默认镜像返回 404，改用 npm 官方仓库执行后退出码为 0。[审计输出](EVIDENCE/final-npm-audit-official.txt)

## 最终门禁矩阵

| 门禁 | 状态 | 本轮依据 |
|---|---|---|
| G1-01 | PASS | 13 条边界向量、4602 点生产跨度认证、非法端点防御及真实配置拒绝 |
| G1-02 | PASS | D03/D04 黄金回归及双包一致性 6/6 |
| G1-03 | PASS | 真实 RELEASE 阶段工作与广告预检、WorkBound 与双侧量化验证 |
| G1-04 | PASS | D05/D06 定点 43/43、时间黄金回归及 Node v3 完整报告 |
| G1-05 | PASS | 联合回归全部退出码 0，生产源码、契约、配置及依赖相对整改基线零修改 |
| G2-01、G2-02 | NOT_RUN | 正式重量抽样与业务事务路径 |
| G3-01、G3-02、G3-03、G3-04 | NOT_RUN | 发行目标端、差异裁决、整段性能与整包版本场景 |

`engineVersion = engine.v0.3`，`schemaVersion = 1`。ISS-007、ISS-008、ISS-009 保持 **OPEN**，详见[问题台账](ISS_STATUS.md)。门禁结论适用 BE-002-B 本轮生产整改。

## Git 证据

| 引用 | 复核基线 |
|---|---|
| `fix/be-002-b` 原 HEAD | `142f0813b17e276e8eaf87536d43a14bae10ee53` |
| `dev/be-002` 合并前 | `01c2951f259b54b0ee0fa1e2794adf059932f9a2` |
| `main` | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| `design/be002-b-company` | `94a79fbf80fa9f37c2e3d367033bf06a04996e05` |

最终候选是引入本报告的提交，完整对象 ID 可用 `git log --all --diff-filter=A -1 --format=%H -- reports/backend/BE-002-B/FINAL_REVIEW.md` 查询。生产范围和冻结数据的零差异证据见 [候选范围核验](EVIDENCE/final-scope.txt)。提交和快进后的完整 SHA、推送回执与实时引用核验记录在本工作区的 `EVIDENCE/final-merge.log`，该日志适用仓库已有的 `*.log` 忽略规则。
