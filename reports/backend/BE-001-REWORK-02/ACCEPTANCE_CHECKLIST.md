# BE-001-REWORK-02 验收清单（ACCEPTANCE_CHECKLIST）

判定以本轮真实运行日志为准（`evidence/logs/`）。逐条给出判据、结果与证据位置。

## A. 工作区与基线

- [x] 独立工作区 `E:\idle-fishing-be001-rework02`，未覆盖 `E:\idle-fishing` 或历史 worktree。
- [x] `git clone --no-checkout` 建立；仓库级 `core.autocrlf=false`、`core.longpaths=true`（未改全局配置）。
- [x] HEAD = `0e21bdf934c0ac74e6d93934496405bbf4d9970b`；分支 `dev/be-001`；检出时工作区干净。
- [x] R1/R2 审核证据只读引用（`origin/archive/be-001-r2-review`），未合并归档分支。
- [x] 未 commit / push / merge；固定候选未移动。

## B. 文件所有权

- [x] 修改仅限 `packages/game-config/src/`、`tests/backend/be-001/`（工作包 B 测试与共同夹具）、`reports/backend/BE-001-REWORK-02/`。
- [x] 未改 `packages/contracts/`、`docs/interfaces/`、`docs/baseline-v0.2/`、`config/`、`packages/game-core/`、`packages/game-application/`、`apps/game-client/`、`tests/frontend/`、`tests/backend/be-000/`、工作包 A 原有测试、BE-001/REWORK-01 原始报告、R1/R2 归档。
- [x] 未改根构建配置、锁文件、依赖；未提交构建产物。
- [x] 纯 TS、零新增运行时依赖；未引入平台 IO 或通用框架。

## C. 工作包 A（N01 / D01）

- [x] 完整 `ValidatedConfigPack` 包装冻结（非只冻结 config）。
- [x] 首次与幂等 `register` 返回值均不可替换 `config`/`manifest`/`issues`，嵌套值不可改。
- [x] 原始输入不被保留；失败注册无副作用；历史包可查；未激活 B 不返回 B；显式激活才切换。
- [x] `validateConfig`、`validateConfigForTesting`、`activate`、`current`、`get`、`getManifest` 全部覆盖。
- [x] D03/D13 已关闭语义未回归。

## D. 工作包 B（N02/N09/N10 → D05/D17/D04）

- [x] 固定对象只认 Schema 自有键；6 个继承名 + 3 个危险键被拒；普通未知键被拒。
- [x] `required` 只查自有属性；`additionalProperties:false` 真实生效；`$defs/$ref`、判别联合、递归查找不受原型污染。
- [x] Dict 合法键（含合法继承名 ID）通过与非法键拒绝分开处理；null prototype 等价。
- [x] Python `jsonschema` Draft202012Validator 独立对照 25/25 一致（含 R2 原 4 例）。
- [x] 原始壳、pack 顶层、Dict、动态嵌套键统一 pointer；`a~/b` → `/a~0~1b`，inspect 与 validate 双验证；根路径 `''`、稳定排序保持；`byDay/byWeather` 未回归。
- [x] 低层注入执行器退出公开 API（运行时/`.d.ts`/`package.json exports` 三处核验）。
- [x] RELEASE 在底层强制正式映射；测试映射仅经 `validateConfigForTesting` 且拒绝 RELEASE；正式校验与注册一致拒绝未批准 `legacyRulesetVersion`。

## E. 工作包 C（N03/N04 → D07）

- [x] 初始事实逐叶核对（等级、地区、装备、当前上下文、计数、`POSITION_DISCOVERED`=false、发现/成就/档案为空）。
- [x] 初始选中位置不再被当已发现；初始位置至少一种可正常捕获的合法普通鱼。
- [x] `ALL([])=true`、`ANY([])=false`、`NOT` 正确。
- [x] 初始无法满足的等级/发现/成就被排除；合法天气/日相可恢复空池保持合法；未知字段不默认 true。
- [x] 其他常规位置静态恒假种群被排除，死种群不掩盖合法鱼。

## F. 工作包 D（N05/N06 → D08）

- [x] n=1、alpha=1/0.5/2/1000 合法；alpha=0.01 非法；858477780502743 合法；858477780502745、1073097225628430 非法；极大/极小 alpha 与安全整数上限区间覆盖。
- [x] U=0 得最小值；U=1−2⁻⁵³ 端点按精确判据判定。
- [x] 非法分辨率仅报 `CFG03_RESOLUTION`（断言诊断集合）。
- [x] 高精度参考：R2 oracle 复算一致；边界 ±7 共 15 个 alpha 的 double 与精确决策一致。
- [x] 精确判据与 double 采样端点冲突已独立留证，未改抽样公式、未加 epsilon。
- [x] `activityBounds`/`speciesBounds`/`gradeBounds`/`colorBounds`/`timing.activity`/`species.xp.weightMultiplier` 逐一核过定义域；负值、倒序、合法零、正常正值对照齐全；未机械改全正。

## G. 工作包 E（N07 → D09）

- [x] `required = round(clamp(baseMs,minWorkMs,maxWorkMs)×1e6)`，正常速度 `1e6`，`ceilDiv ≤ maxActiveMs` 且 `minRealMs ≤ maxActiveMs`。
- [x] cast/fight/prepare 与替代 `recoveryMs` 均按可静态判定的上界检查。
- [x] 等号通过、超 1ms 失败、实际基础超限失败、广告加速不可救、合法限幅通过、`maxWorkMs > maxActiveMs` 不必判非法。
- [x] 死种群与物理超载鱼种不计入 fight 上界（有正反用例）。
- [x] 等待阶段无量纲规则未变。
- [x] E2：共同夹具按毫秒修正，修正前后字段值、依据、影响的脚本逐项登记；生产校验未放宽。

## H. 工作包 F（N08 → D10）

- [x] 外层 `regionId` 存在且与事件区域一致；内嵌位置存在且归属一致；species/environment 引用存在；水域一致；ID 唯一；同位置同鱼种重叠拒绝；权重与 eligibility 合法。
- [x] 原普通种群完整校验、条件作用域与预算未变；未重设 `stackGroup` 运行时语义。

## I. 三层验收

- [x] 第一层：BE-001 原 78 项语义保持，最终 106/106 通过（新增 28 项）。
- [x] 第二层：R1 48 场景 48/48、32 项精确诊断、R2 33 行增量 0 不一致、标准 Schema 25/25、高精度数值参考、映射入口检查，全部真实退出码 0。
- [x] 第三层：`tests/backend/be-001/rework02-invariants.test.ts` 覆盖 N01–N10，断言可失败，无非真实断言手法。
- [x] `delta.mjs` 退出码不作为通过依据：`delta-gate.mjs` 逐行核对 `expected`/`actual` 且断言 0 不一致。

## J. 工程回归

- [x] 九条命令全部退出 0：`npm ci`、`build:contracts`、`typecheck:contracts`、`typecheck:config`、`build:config`、`typecheck:contracts:consumers`、`test:be001`（106/106）、`verify:be001`（106/106）、`verify`（82/82）。
- [x] WP-A 172 声明独立消费通过；R1 48 场景；R2 delta；标准 Schema 对照；高精度参考；32 项诊断；映射入口与公开声明检查。
- [x] 所有必要结果均有实际日志与退出码（`logs/command-results.txt`、`logs/independent-results.txt`）。

## K. 报告与证据

- [x] `IMPLEMENTATION_REPORT.md`、`DEFECT_CLOSURE_MATRIX.md`、`INVARIANT_VERIFICATION.md`、`PROBE_ADAPTATION_REPORT.md`、`TEST_REPORT.md`、`ISSUE_REPORT.md`、`ACCEPTANCE_CHECKLIST.md`、`EVIDENCE_MANIFEST.sha256`、`evidence/`。
- [x] 关闭矩阵覆盖原 17 项（CLOSED 17 / OPEN 0 / BLOCKED 0）、8 项开放原缺陷、R2-N01～N10、源码位置、原反例、测试结果、正反与边界证据。
- [x] `INVARIANT_VERIFICATION` 覆盖：快照与注册表、公开/实验入口隔离、Schema 与执行器一致性、初始状态与生态、数值精度与端点、阶段可完成性、完整引用与诊断路径。
- [x] `PROBE_ADAPTATION_REPORT` 保留 REWORK-01 原 7 项、本轮调用路径适配、共同时间夹具调整、脚本差异、安全断言未削弱的证据。
- [x] 新生成文本 LF；证据清单用实际文件字节 SHA-256。

## L. 硬停

- [x] 未 commit / push / merge / 移动候选 / 修改远程分支 / 启动 BE-002。
- [x] 未宣布正式验收通过；成果保留在独立工作区，待负责人或独立复验会话处理。

## M. 不纳入本轮（保持原状态）

- [x] 正式内容配置未完成、S3 长期模拟未进行、Cocos/微信未验证、T09 批准延后 BLOCKED、真机内存与多设备性能未冻结。均未扩大为本轮整改内容。
