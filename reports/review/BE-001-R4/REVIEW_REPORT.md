# BE-001-R4 最终定点独立复验报告

**最终结论：PASS。**

工作包 A 维持 R1 PASS；工作包 B 本轮针对 R3 检出的四项定点缺陷（R3-N01～R3-N04）已完成精准修复并通过独立验证。原 17 项缺陷全部达到当前阶段关闭要求（**17 CLOSED / 0 OPEN**），R3 四项缺陷全部真实关闭（**4 CLOSED / 0 OPEN**），无新增实际阻塞契约违例，已批准的后续技术债务完整保留。本阶段 BE-001 具备交付条件，待负责人最终裁决。

## 1. 固定审核对象与范围核验

| 项目 | 核验值 | 一致性 |
|---|---|---|
| 固定候选分支 | `candidate/be-001-rework03` | 与远程分支一致 |
| 候选完整 SHA | `14d2f40fba53b5bd1607586a255c42c678a6355a` | 一致 |
| 唯一父提交 | `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc` | 一致（`rev-list --parents` 仅 2 段） |
| 独立审核工作区 | `E:\idle-fishing-r4-be001`（detached HEAD） | 619 项历史跟踪文件零修改 |
| 公司 LLM 独立复跑目录 | `E:\idle-fishing-r4-verify-be001`（同 SHA） | 只读复用其已构建产物与日志，未覆盖 |
| REWORK-03 证据清单 | `7ac9f12f5f4a73acc219c2a6f68ef0666b2fd72c3d5366c568416bd9f68bd5f9` | 59/59 原始字节匹配 |
| R1 / R2 / R3 原始审核归档 | `e09d3d4d...` / `66ffeacc...` / `f6a24e5b...` | 只读对照，未修改 |

实际文件级变更（相对 `4ea4b1c0`）共 63 项：仅 2 个生产源码文件（`packages/game-config/src/json-schema.ts` +38/-4、`packages/game-config/src/semantics.ts` +16/-11）、1 个新增测试文件（`tests/backend/be-001/rework03-regressions.test.ts`，31 项测试）与 60 个整改报告/证据文件。公共契约、冻结设计、工作包 A、S0、根构建配置与锁文件、历史 REWORK-01/02 报告均零修改，未提前实现 BE-002。

## 2. R3-N01～N04 定点复验摘要

| R3 编号 | 级别 | 关联原缺陷 | 修改位置 | R4 状态 | 核验结论 |
|---|---|---|---|---|---|
| **R3-N01** | P1 | D07 / D09 | `packages/game-config/src/semantics.ts:843-850` | **CLOSED** | 移除 `evalPotentialAtom` 中 `STAT LTE` 折叠；仅 `GTE 0` 折叠为 `true`，`LTE`/`EQ`/正 `GTE` 保持 `unknown`；`evalInitialAtom` 零改动。原 3 例 R3 反例与 6 项 R4 相邻边界全部通过。 |
| **R3-N02** | P1 | D09 | `packages/game-config/src/semantics.ts:1214-1229` | **CLOSED** | `maxPiecewiseYInRange` 直接评估 `piecewiseYAt(points, minX)` 与 `piecewiseYAt(points, maxX)` 并扫描严格内部控制点，严格遵循文档 16 §1 `lerpCurve` 端点夹取语义。原 2 例 500000ms 反例命中 `CFG04_STAGE_WORK@/config/timing/fight`，6 项 R4 边界（含 60000/60001ms 边界、内部峰值、限幅、零额外时间）全部通过。 |
| **R3-N03** | P1 | D05 | `packages/game-config/src/json-schema.ts:299-375` | **CLOSED** | `selectBranchByConst` 要求所有分支均有自有 `const`、候选分支全部自有 `const` 均存在于自有属性且 `deepEqual`、且恰好唯一命中时才走快速路径，否则回退标准完整 `oneOf`；`SCHEMA_UNION_TAG` 仅在 `!isKnownTagValue` 时触发。核验全部 6 组正式 `oneOf` 联合（含全部 5 类 `EventDef`），与 Draft 2020-12 语义严格等价且不依赖分支顺序；R3 33 例 + R4 12 例标准 Schema 对照全部一致（33/33、12/12）。 |
| **R3-N04** | P2 | D08 | `packages/game-config/src/semantics.ts:1029-1031` | **CLOSED** | `speciesBounds`/`gradeBounds`/`colorBounds` 追加 `maxPositive: true`（保留 `minNonNegative: true`）。三通道 `{0,0}` 均报 `CFG03_BOUNDS` 及精确路径；`{0,2}`、`{1.5,1.5}` 及种群/档位/事件显式零权均保持合法。 |

## 3. 工程回归证据复用与 Gemini 独立复验摘要

- **复用公司 LLM 机械复跑证据**（`E:\idle-fishing-r4-verify-logs\`，已核验 SHA、命令与真实日志，不声称为 Gemini 重跑）：9 条工程命令 9/9 退出 0；BE-001 **137/137**；S0 **82/82**；公共契约 172 声明消费 PASS；R1 **48/48 + 32 项精确诊断**；R2 **33/33 零偏差**；R3 **16/16**、Schema **33/33**、Decimal **34/34**；dist 自审 **37/37**。
- **Gemini 独立执行定点复验**（只读加载 `E:\idle-fishing-r4-verify-be001\packages\game-config\dist\index.js`，结果留存 `evidence/`）：
  - R3 原 16 项探针 + 严格断言门禁：**16/16 MATCH**（N01/N10 导出面核验同时通过）。
  - R3 标准 Draft 2020-12 Schema 对照：**33/33 一致**（0 差异）。
  - R3 100 位 Decimal 参考对照：**34/34 一致**（0 差异；不含已知延后刀锋值 `n=2, alpha=6243314768165359`）。
  - R4 定向边界测试：`r4-targeted.mjs` **26/26 PASS**；扩展 12 项 R4 Schema 用例与 Python `Draft202012Validator` **12/12 一致**。

## 4. 已批准技术债务核验

REWORK-03 `ISSUE_REPORT.md` 完整保留了已裁决技术债务，未隐瞒或错误宣称已修复：
- `ISS-R02-01`（`n=2, alpha=6243314768165359` 实际极限精度误判）已明确登记为 `DEFERRED_TO_IF002`，并准确说明 34/34 样本不含该已知误判值。
- `ISS-R02-02`、`ISS-R02-05`、`maxFightBaseMs` 物理必败路径注释与节点时间模型、原始 CRLF 日志、R3 归档脚本首字节缺失适配记录，以及正式内容/S3/Cocos/微信/T09/性能门禁均维持既有状态。

## 5. 分卷索引

- [缺陷关闭矩阵（原 17 项 + R3-N01～N04）](DEFECT_CLOSURE_VERIFICATION.md)
- [测试复验与证据来源区分](TEST_VERIFICATION.md)
- [技术债务与保留事项核验](ISSUE_DISPOSITION.md)
- [证据清单](EVIDENCE_MANIFEST.sha256)
