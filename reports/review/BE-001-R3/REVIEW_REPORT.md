 BE-001-R3 最终独立复验报告

**结论：REWORK。**

工作包 A 维持 R1 PASS；工作包 B 本轮新增关闭 4 项原始缺陷（D01、D04、D10、D17）及 6 项 R2 增量发现（R2-N01、N03、N05、N08、N09、N10），原 17 项缺陷现为 **13 CLOSED / 4 OPEN**。独立源码审查与对抗复跑在本轮实际改动文件（`packages/game-config/src/semantics.ts`、`packages/game-config/src/json-schema.ts`）中检出 **3 项 P1 阻塞缺陷与 1 项 P2 缺陷**（R3-N01～R3-N04），分别影响 D07/D09（`STAT LTE` 取反误判）、D09（分段曲线端点夹取失效）、D05（`DISCOVERY` 事件被 Schema 执行器全量误拒）与 D08（概率通道 `{0,0}` 退化上限）。建议负责人退回工作包 B 进行定点小范围整改（约 15 行源码 + 回归测试），暂缓启动 BE-002。

## 1. 固定审核对象与身份核验

| 项目 | 核验值 | 一致性 |
|---|---|---|
| 固定候选分支 | `candidate/be-001-rework02` | 一致 |
| 候选完整 SHA | `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc` | 与远程分支及冻结报告一致 |
| 唯一父提交 | `0e21bdf934c0ac74e6d93934496405bbf4d9970b` | 一致（`rev-list --parents` 仅 2 段） |
| 公共契约交接 | `250f377f9df3ce8d1a4312f097268a51f61965ec` | `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` blob 均为 `9339334b866627a024ace505c0ecf560cf5c92d2` |
| 正式设计基线 | `94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26` | 零修改 |
| R1 / R2 审核归档 | `e09d3d4d...` / `66ffeacc...` | 只读对照，未改动 |
| 独立审核工作区 | `E:\idle-fishing-r3-be001`（detached HEAD） | 558 项历史跟踪文件零修改 |
| 独立执行克隆 | `E:\idle-fishing-r3-verify-be001`（同 SHA） | 复跑构建、单测、独立探针与 Oracle |
| REWORK-02 清单 | `3b3f5593eead848ce2bb4d3d213a72c29147c450ff3dca891ff14f9fd2c8be98` | 73/73 原始字节匹配 |

实际文件级变更（相对 `0e21bdf9`）共 80 项：5 个修改文件（`config-api.ts`、`json-schema.ts`、`semantics.ts`、`util.ts`、`config-fixtures.ts`）+ 75 个新增文件（`rework02-invariants.test.ts` 与 `reports/backend/BE-001-REWORK-02/` 下 74 项）。未修改公共契约、工作包 A、冻结设计、S0 实现与测试、根构建配置/锁文件及 REWORK-01 报告，未提前实现 BE-002。

## 2. R2 十项发现与本轮新增缺陷总览

### 2.1 R2-N01～N10 复验结论

| R2 编号 | 关联原缺陷 | R3 状态 | 摘要 |
|---|---|---|---|
| R2-N01 | D01 | **CLOSED** | `freezeSnapshot` 冻结完整 `{manifest,config,issues}` 包装；首次/幂等注册均不可替换，`current()`/`get()`/`getManifest()` 完全隔离。 |
| R2-N02 | D05 | **PARTIAL / OPEN（R3-N03）** | `properties[key]` 自有属性与 25 项 REWORK-02 Schema 对照全部通过；但同次修改的 `selectBranchByConst` 导致所有合法 `DISCOVERY` 事件被误拒，与 Draft 2020-12 标准执行器不一致（32/33）。 |
| R2-N03 | D07 | **CLOSED** | 初始事实逐叶符合文档 18 §1；`POSITION_DISCOVERED(initial.positionId)` 恒返回 `false`。 |
| R2-N04 | D07 | **OPEN（R3-N01）** | `NOT(ALL([]))` 等恒假已拦截；但新增 `evalPotentialAtom` 将 `STAT(cmp:'LTE')` 折叠为 `true`，导致 `NOT(STAT(..., 'LTE', N))` 被误判为永久不可满足，误拒合法常规位置并绕过 `fight` 上界校验。 |
| R2-N05 | D08 | **CLOSED** | 对数域 `exp(-ln n/alpha)` 与 `-expm1(log1p(-1/n)/alpha)` 在直接调用 `dist` `validateConfig` 的 34 组高精度对照中与 100 位 Decimal 34/34 一致。 |
| R2-N06 | D08 | **PARTIAL / OPEN（R3-N04）** | `activityBounds` 与 `timing.activity` 的负值与 `{0,0}` 均被拒，合法 `min=0` 保留；但 `speciesBounds`/`gradeBounds`/`colorBounds` 仍接受 `{min:0,max:0}` 全局零夹取。 |
| R2-N07 | D09 | **OPEN（R3-N02 / R3-N01）** | 基础 `cast`/`prepare`/`fight` 与 `recoveryMs` 正常速度校验成立；但新增 `maxPiecewiseYInRange` 在曲线节点全在 `[minWeightG,maxWeightG]` 外侧时返回 `0`（违背 `lerpCurve` 端点夹取），叠加 R3-N01 可绕过 `CFG04_STAGE_WORK`。 |
| R2-N08 | D10 | **CLOSED** | 外层 `modifier.regionId`、与事件一致、内嵌位置归属、水域、重复 ID、同位置同鱼种重叠与条件作用域均有效，共享 `stackGroup` 未误禁。 |
| R2-N09 | D17 | **CLOSED** | 原始壳（`inspect`/`validate`）、JSON_TEXT、pack 顶层、Dict、`deepCloneJson` 均按 RFC 6901 转义，`a~/b` → `/a~0~1b`，`byDay/byWeather` 同名键定位保持正常。 |
| R2-N10 | D04 | **CLOSED** | `runConfigValidation` 与 `ValidationOptions` 已从 `dist/index.js`、`dist/index.d.ts`、`dist/config-api.d.ts` 移除；`package.json exports` 仅 `["."]`；底层对 `RELEASE` 强制正式空映射。 |

### 2.2 本轮检出阻塞与残留缺陷

| R3 编号 | 优先级 | 关联 | 源码位置 | 简要说明 |
|---|---|---|---|---|
| **R3-N01** | **P1** | D07 / D09（R2-N04 / N07） | `packages/game-config/src/semantics.ts:847` | `evalPotentialAtom` 对 `STAT` 的 `cmp === 'LTE'` 返回 `true`，把“初态成立”误作“全域恒真”，导致 `NOT(STAT(..., 'LTE', N))` 被判永久不可满足：误拒合法常规位置（`CFG02_EMPTY_POOL`）且在 `maxFightBaseMs` 中跳过可达重型鱼种导致不可完成对抗通过 RELEASE 校验。 |
| **R3-N02** | **P1** | D09（R2-N07） | `packages/game-config/src/semantics.ts:1216-1218` | `maxPiecewiseYInRange` 在 `!(lo <= hi)` 时返回 `0`，忽略文档 16 §1 `lerpCurve` 的端点夹取语义；单点常量曲线 `[{x:1,y:500000}]` 或 `[{x:500,y:500000}]` 覆盖 `[50,199]g` 全区间返回 500000ms，却被算作 `extra=0` 并绕过 `CFG04_STAGE_WORK`。 |
| **R3-N03** | **P1** | D05（R2-N02） | `packages/game-config/src/json-schema.ts:328-341` | `selectBranchByConst` 只要分支上任意单个 `const` 字段匹配即提前返回该分支；`EventDefBranch.oneOf` 中 `EXTRA` 位于 `DISCOVERY` 之前且共享 `trigger: {const:'AFTER_SETTLEMENT'}`，导致 **全部合法 `DISCOVERY` 事件** 被误分发到 `EXTRA` 分支并报 `SCHEMA_CONST`（Python `Draft202012Validator` 判定有效）。 |
| **R3-N04** | **P2** | D08（R2-N06） | `packages/game-config/src/semantics.ts:1027-1029` | `probability.speciesBounds`/`gradeBounds`/`colorBounds` 未要求 `max > 0`，允许 `{min:0,max:0}` 把全游戏所有鱼种权、档位权或 `normal` 体色权夹取为 0，违背 CFG02 与 CFG03 `normal` 正权要求（保持 `min=0, max>0` 合法即可）。 |

## 3. 工程回归、独立验证与未决事项摘要

- **公司 LLM 机械复跑 + Gemini 独立复跑**：9 条工程命令全部退出 0；BE-001 **106/106**，S0 **82/82**，WP-A 契约消费 **172/172**；R1 48 场景 **48/48 PASS** 且 32 项精确语义诊断全部匹配；R2 33 行增量 **0 mismatches**；本轮 E2 时间夹具毫秒修正及 `delta.mjs` 导出读取守卫均予 **ACCEPTED**。
- **Gemini 独立扩展验证**：
  - Draft 2020-12 标准 Schema 对照扩展至 33 例：**32/33 一致，1 例差异**（`r3-event-discovery-valid`，即 R3-N03）。
  - 100 位 Decimal 独立高精度数值对照（直接调用 `dist/index.js` `validateConfig`）：**34/34 一致**。
  - R3 定向对抗探针 16 项：精准复现 R3-N01（3 组）、R3-N02（2 组）、R3-N03（1 组）、R3-N04（3 组），其余控制项与 N01/N10 核验全部符合预期。
- **三项未决事项裁决**（详见 [ISSUE_DISPOSITION.md](ISSUE_DISPOSITION.md)）：
  - `ISS-R02-01`：**已有充分证据支持的残余数值风险（非阻塞，保留留证）**。
  - `ISS-R02-02`：**符合冻结设计，不列为缺陷（保留留证供 IF-002 参考）**。
  - `ISS-R02-05`：**不阻塞本轮，明确区分新手初始装备/常规位置/后期装备/临时空池后登记为后续增强项**。

## 4. 分卷索引

- [原 17 项缺陷与 R2 十项关闭复验](DEFECT_CLOSURE_VERIFICATION.md)
- [源码差异与新增缺陷审查](CODE_REVIEW.md)
- [独立测试与数值/Schema 复验](TEST_VERIFICATION.md)
- [探针与夹具适配审查](PROBE_ADAPTATION_REVIEW.md)
- [三项未决事项裁决](ISSUE_DISPOSITION.md)
- [逐项验收清单](ACCEPTANCE_CHECKLIST.md)
- [证据清单](EVIDENCE_MANIFEST.sha256)
