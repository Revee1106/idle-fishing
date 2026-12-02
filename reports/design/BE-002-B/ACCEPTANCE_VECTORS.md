# 生产验收向量索引与门禁矩阵

本索引中的 X 编号标识可重复执行的一类验收；原数据文件内的 ID、顺序和输入位模式保持原样。每行末列的 G 编号关联下表门禁。**所有整改后生产结果当前均为 NOT_RUN**。表中“基线”来自固定生产代码、归档 probe、或注明的旧算法诊断；“预期”来自独立参考或已裁决算法。G2/G3 要实际接入业务或设备才能签署。

## 判据代码与证据分层

- 判据：**BIT** 逐位一致（含 `Object.is` 的 `±0`）、**INT** 整数精确、**CFG** 配置入口拒绝且 code/path/reason 匹配、**FAULT** `CoreFault`（`NUMERIC_LIMIT`/`INVALID_ARGUMENT`）、**LIMIT** 已接受限制（按锚点或位模式验收）、**DECIDE** 需负责人裁决且禁止自动通过。下表「基线现象 → 批准预期及判据」使用这些类别。
- 证据分层：**理论 oracle**（独立参考的数学期望）≠ **候选原型**（冻结算法的影子输出）≠ **生产整改后结果**（当前一律 `NOT_RUN`）≠ **跨运行时诊断**（`powBits`/`rawIndex` 等仅作诊断，不构成最终通过）。X10–X11 的硬门禁只用最终层 `selectedAlgorithm/selectedIndex/selectedWeight`。
- 执行阶段：G1 为统一生产整改后可执行，G2 需对应业务模块，G3 为发行前验收；X 编号是向量类，测试文件与入口见[实施范围](IMPLEMENTATION_SCOPE.md)。
- 跨运行时硬门禁（不可豁免）：B-D05 的 6 条 RNG 逐位一致、**全部 `alpha=1` 抽样向量与 12 条独立黄金**、结构完整性、BigInt 编译/解析/加载/运行可用；D03/D04/D06 的黄金向量与异常语义在目标运行环境一致，D01 认证器在配置部署环境一致。配置认证器只在其**实际部署环境**（配置构建/加载链）验证，不要求在每个客户端运行环境重复执行。非线性 `alpha!=1` 最终差异保留分层诊断并逐项裁决，禁止自动放行。

| ID · 专项 / 关联 | 输入与原始证据 | 基线现象 → 批准预期及判据 | 对应生产入口 / 测试 | 门禁 |
|---|---|---|---|---|
| X01 D01 / ISS-007 | n=2，α=6243314768165358/359/360（后两项分别为 6243314768165359、6243314768165360）；[必测点](company/B-D01/evidence/required-vectors-out.json)、[理论 oracle](EVIDENCE/03-oracle/oracle-points.json) | 旧判中点通过。独立末桶区间给出低于阈值；左右及中点按顺序应为接受/拒绝/拒绝。必须在真实配置入口检查拒绝位置 | checkCfg03 → validateConfig，BE-001 rework02 的 R2-N05 新例 | G1-01、G3-04 |
| X02 D01 / ISS-007、008 | n=11，α=858477780502744、744.9 尾数的真实 double、858477780502745；n=100，α=0.12535577716556084；[4602 对照](company/B-D01/evidence/compare-4602.csv)、[补充向量](company/B-D01/evidence/supp-vectors-out.json) | n=11 精确结果依次接受/拒绝/拒绝，其中 858477780502744.9 旧误收。n=100 旧误拒→接受；首/末侧与 oracle 匹配，αHex 相同。单克合法；低预算隔离用例 UNRESOLVED 必拒，生产预算固定 128…4096 | 私有认证器 + ConfigApi/R2-N05；真实入口验证字段，测试注入低预算仅验证失败映射 | G1-01 |
| X03 D03 / FIX01 | P001–P007、C1–C4、溢出 O、下溢 U 及非法 Nat/K/D；[输入](company/B-D03/evidence/vectors-in.json)、[Fraction](company/B-D03/evidence/ref-out.json)、[候选输出](company/B-D03/evidence/run-out.json) | C4 旧伪造 1→0.5，P007 合法 1；溢出回退逐位对独立参考，真值舍入 0 抛 NUMERIC_LIMIT。普通路径按候选 A 冻结步骤回归并单列与参考 ulp；16 项非法/门禁保留既有优先级 | core ratio / BE-002 math.test.ts；检查 A、K、D 单调扫描 | G1-02、G3-01 |
| X04 D04 / FIX01、AB3 | P008/P009/P012、R01/R03/R04、R09/R10、±0、非法/区间向量；[输入](company/B-D04/evidence/vectors-in.json)、[参考](company/B-D04/evidence/ref-out.json)、[R2 结果](company/B-D04/evidence/run-out.json) | 旧控制点可从 1 变为 0；新精确命中/域外保留原始 y，段内零及最大值为 +0。R01/03/04 逐位等于锚点；R09/10 闭段单调，staticMax 覆盖实际 runtime；R09r 允许低于实数参考。非法输入用相应 CoreFault 或配置诊断 | core lerpCurve、配置 curve 与 checkPiecewise；两个生产包独立执行黄金数据，用 Object.is | G1-02、G1-03、G3-01 |
| X05 D02 / ISS-009 | V01–V27、R2-N07 dead/live/overloaded，含 TEMP_POPULATION；[输入](company/B-D02/evidence/fight-vectors-in.json)、[生产和原型对照](company/B-D02/evidence/fight-vectors-out.json) | 旧三例通过/拒绝/通过 → 通过/拒绝/拒绝。物理必败按完整工作夹到 200000 ms>60000。永久 false 排除，unknown 保留。只读 A 列作为静态判据 | maxFightBaseMs → checkStageWork → ConfigApi；rework02-invariants.test.ts | G1-03、G2-02 |
| X06 D04+D06 / AB3 | F01–F11、G01–G08、P01–P05；[WorkBound 基线/原型](company/B-D04/evidence/fail-closed-out.json)、[D06 接线数据](company/B-D06/evidence/numeric-out.json) | 旧 0/Infinity 可被夹取放行→三入口任一不可认证报 CFG04_STAGE_WORK/uncertified；混合路径正反序同判；空曲线保留 basic=6000，空 PREPARE 辅助上界 0。有限大值仍可合法夹取 | 配置 CAST/PREPARE/FIGHT 私有上界及真实 validateConfig；整包与不可序列化函数用例分层 | G1-03 |
| X07 D06 / AB1–AB3 | 0、−0、4e−7、半微及 2⁵³ 邻点；三个 10¹² ms RELEASE 包、有限中间值 5e304、等号/+1 micro、四阶段时长反序；[参考输入](company/B-D06/evidence/reference.json)、[整包](company/B-D06/evidence/config-out.json) | 4e−7 现行配置 0→1；正式原语的乘后 Math.round、非法参数/不安全结果错误码保持。大包旧收→unquantizable；5e304 合法夹到 60000；超 1 micro→over-time；字段错误 CFG04_DURATION_ORDER 各一次 | requiredWorkMicro、checkStageWork、roundMicro/workFromMs；BE-001 配置、BE-002 数学和时间 | G1-03、G1-04、G3-01 |
| X08 D06 / AB1、AB2 | speed=10¹⁰、小 cap/非法 cap、广告配置及替代 recoveryMs=10¹²；[输入配方](company/B-D06/evidence/config.mjs)、[速率原语](company/B-D06/evidence/numeric-out.json) | 广告旧收→CFG08_AD_SPEED；原语 cap 前 NUMERIC_LIMIT；合法整数恢复校验继续通过，业务生成精确 W=10¹⁸，超出 fight 预算报 CFG04_RECOVERY_WORK | checkCfg08、actionRateMicro、checkReplacementRecovery；BE-001 配置、BE-002 time-work、未来 FSM | G1-03、G1-04、G2-02 |
| X09 D06 / AB1、AB2 | 安全时间末端、零速/零长、required=0、done≥required、非法 Nat、2⁵³/2⁶³/2²⁰⁰ 邻域、12 种切片；[整数参考](company/B-D06/evidence/reference.py)、[现行实际输出](company/B-D06/evidence/numeric-out.json) | 现行正式时间原语与参考相符。已达阈值本段返回 startMs，未完成零速或不可表示预测返回 null；比较最终 done 及首次完成，非法输入按既有码 | integrateWork/completionTimeMs，BE-002 time-work；业务推进接入后比对快照及回执 | G1-04、G2-02、G3-01、G3-03 |
| X10 D05 / ISS-008 | 58 条=6 RNG+52 抽样，大端位模式、固定 ID；[输入包](company/B-D05/evidence/cross-runtime-vectors.json)、[Node 基线](company/B-D05/evidence/cross-runtime-v8-out.json)、[v2 比较器](company/B-D05/evidence/cross-runtime-runner.ts) | 当前有正式 RNG，正式重量入口尚缺。每端校验 ID/顺序/缺失/重复/多余；6/6 的 initialWords、finalWords、firstUBits、lastUBits、checksumXor32 逐位相同。诊断保存 powBits/powIsOne/scaledBits/rawIndex/clampedIndex/clampTriggered/weight；最终比 selectedAlgorithm/selectedIndex/selectedWeight | 正式 random API 与 random-golden；G1 备资产，G2 接 M05，G3 在每个目标端导出原始 JSON | G1-04、G2-01、G3-01/02 |
| X11 D05 / ISS-008 | 全部 G01–G12（含 n=1、MAX_SAFE、U=0/u_max、重量贴上界）、S01/S02/S02b 的 CR_SMP_047–052；[12 条输入](company/B-D05/evidence/golden-vectors-in.json)、[Python 整数参考](company/B-D05/evidence/golden-exact-out.json)、[逐例对照](company/B-D05/VECTORS.md) | G02/G03/G12 旧浮点诊断偏移；α=1 的 U53、索引、重量、范围和安全整数全部精确。G03 应为索引 9（旧 10）。S01 诊断跳桶仍可出现；S02/S02b 非线性允许原生浮点的局部偏移，跨端最终重量不同必须逐例裁决 | M05 真实 individual 重量步骤；G1 只校验黄金与运行器，G3 最终算法直接对独立期望 | G1-04、G2-01、G3-01/02 |
| X12 D02/D05/D06 / ISS-009、时间模型 | doc 20 M03-01…05、M05-01…04、M06-01…07、FSM/CONS/TX/VER；[正式用例](../../../docs/interfaces/20-验收用例与开发任务拆分.md) | 完整业务待实现。验证阶段事件只量化一次、拆分精确守恒、零节点/同刻失败、等待自身 cap、替代整数恢复、旧广告锁定、切片/恢复一致 | M03/M05/M06、IF-006/007/009；真实推进及事务入口 | G2-01/02、G3-03/04 |

## 统一门禁

G1 为统一生产整改后可执行，G2 需对应业务模块，G3 为发行前验收。表中“否”表示不能以设计意见代替该项通过。性能目标与硬上限分别记录。

| 门禁 / 专项、关联 | 前置及测试入口 | 期望与当前证据 | 失败处置 / 可否豁免 |
|---|---|---|---|
| G1-01 D01 / ISS-007、008 | 新 checkCfg03，X01–02；独立参考与真实 RELEASE 包 | 证书与 oracle 同符、未认证拒绝；现有仅旧基线/原型 | 修正认证或接线，保留逐点差异 / 否 |
| G1-02 D03/D04 / FIX01 | core 原语、配置独立曲线可用，X03–04 | 保留错误优先级、冻结分支；双包 Object.is。现有共享曲线原型仅供迁入对照 | 隔离算术差异，禁止放宽容差 / 否 |
| G1-03 D02/D04/D06 / ISS-009、AB3 | 三入口与广告接线，X04–08；ConfigApi 输出码、路径、原因及 severity | 旧基线和影子已存；整改后应拒三类阶段错误，允许合法夹取与精确恢复 | 回到配置组合检查点 / 否 |
| G1-04 D05/D06 / ISS-008、AB1/2 | Node 正式 RNG/时间、黄金资产及 v2 比较器，X07–11 | 对已有函数逐位/整数回归；报告结构与独立黄金完备。仅原语及原型历史记录 | 修正资产或入口，M05 未到位只签资产 / 否 |
| G1-05 全项 / 三 ISS、FIX01 | G1-01…04，完整 BE-001/002、类型、构建、依赖、配置和版本清单 | 归档新提交的命令、返回码、包摘要；全部历史冲突变更可追溯。当前仅历史基线 | 退回责任组，禁止弱化旧测试；配置包清单按开发 fixture 登记，发行事实以负责人 2026-12-02 确认为准 / 否 |
| G2-01 D01/D05 / ISS-008 | M05 首次实现，X10–12 | 正式重量满足方案 C，grade/weight/color 消费次序和状态一致。正式模块 NOT_RUN | 回到 M05，保留旧诊断 / 否 |
| G2-02 D02/D04/D06 / ISS-009、AB | M03/M06、FSM 与结算，X05、08、09、12 | 实际节点、工作守恒、首失败、最小时长、等待和恢复一致；原子事务重试无重复。NOT_RUN | 修正计划、推进或事务，登记真实用例 / 否 |
| G3-01 数学与抽样跨运行时 / D01、D03、D04、D05、D06；ISS-007/008、FIX01 | 正式目标构建（Node 24.20.0、Cocos Web、微信 Android、微信 iOS JSC）；X03–X11 的黄金与异常用例；X01–X02 仅在配置部署环境（配置构建/加载链）执行 | **硬门禁**：各端数学原语（ratio/lerpCurve/量化/时间）黄金逐位一致，异常语义（`NUMERIC_LIMIT`/`INVALID_ARGUMENT`/配置拒绝码与原因）一致；B-D05 6 条 RNG 逐位、全部 `alpha=1` 抽样向量与 12 条独立黄金精确、58 条结构完整；BigInt 编译/解析/加载/运行可用。非线性 `alpha!=1` 走诊断层，最终差异见 G3-02。目标端 NOT_RUN | 任一硬项失败即阻断 / 否（硬门禁无豁免） |
| G3-02 D05 / ISS-008 | G3-01 硬门禁通过，比较 v2 最终层 | `sampleSelectedExactMatch=true` 可自动一致；非线性最终差异须附诊断和最终值。既有 S02 跨引擎分歧，目标端 NOT_RUN | 禁止自动放行 / 仅非线性差异可由负责人逐项裁决；硬门禁无豁免 |
| G3-03 D02–06 / 正式性能与确定性 | 正式内容、完整推进、离线/恢复、目标设备；相同状态、时钟、配置和种子作连续/切片对照 | 24h 核心目标≤200 ms、上限500 ms；单片目标≤4 ms、上限8 ms。记录设备、负载、切分和分布，状态、首次事件、RNG、回执一致，UI 保持响应。NOT_RUN，既有微基准只作诊断 | 超目标记录并分析，超过上限或不一致阻断 / 硬上限与一致性否 |
| G3-04 全项 / ISS-007、008、009、兼容 | 负责人版本裁决、实际发行包和适用历史样本，复验 X01–12 与 VER-T | 首次发行前无历史包/旧引擎/存档兼容义务（负责人 2026-12-02 书面确认，方案 A 已批准）；仍须验证开发包整包、旧规则续算路径及未来正式发行版本门禁。发行回归 NOT_RUN | 缺证保留 OPEN，失败保旧档；正式发行后按 doc 19 版本门禁执行 / 否 |

## 历史预期与关闭证据

**R2-N05** 既有测试已经要求 n=11、α=858477780502745 配置拒绝；同一输入的旧浮点 helper 在归档环境可命中末桶 10。保留原始反例和旧环境证据，修订注释与测试分工，按真实 binary64 和理论认证写配置预期。增加 X01、X02 的漏测输入，保留原有正确拒绝、大合法跨度与单克测试。实际 pow 结果仅属诊断，不得将末桶命中升级为配置放行条件。

**R2-N07** 修改 overloaded 单例的 ok:true 为 CFG04_STAGE_WORK@/config/timing/fight。保留 dead 通过、live 超界拒绝、所有既有 ratio、曲线命中、量化及时间原语测试。不通过修改 fixture 降低这三条对照的区分能力。

**关闭单据。** ISS-007 需要真实配置对精确反例实际拒绝、独立参考及发行前复验；ISS-008 需要保持理论判据、生产 M05/各端 58+12 门禁、差异逐项收口及完整回归性能证据；ISS-009 需要修正上界与现行错误注释、R2-N07 对照，并以正式节点模型、首失败提前结束及文档/测试印证。由独立审查与负责人按台账处理。当前三项 OPEN。[ISS 台账](../../../ISSUES.md) · [doc 21](../../../docs/interfaces/21-S1第一批设计补充与技术债务.md)
