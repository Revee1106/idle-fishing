# BE-002-B 综合设计交接 · READY_FOR_DESIGN_REVIEW

B-D01～B-D06 已完成负责人算法及工程方案裁决。本检查点提交六份综合设计供负责人审查，统一生产整改尚未启动，生产修改为零。最新专项冻结是 B-D06 的 `1a193797abc3aee01935b29b90d8d662f2c89868`。设计分支为 design/be002-b-company，参照 main 为 `6115f52e95866e577ac1424a8be8d8ab74c34253`，dev/be-002 为 `01c2951f259b54b0ee0fa1e2794adf059932f9a2`。

## 决定来自哪里

依据本次负责人任务书 §3–4，各专项结论按下表使用。前三项保留原有 READY_FOR_REVIEW 或 WIP 文稿作为方案及证据载体，算法批准依据来自后续负责人裁决，本次任务书明确复述。后三项以实际 FREEZE.md 全文为准；本次仅按 §2 在 D06 冻结稿改正两行。

| 专项 | 实际 Git 提交 | 报告／原型与覆盖早期意见的结论 |
|---|---|---|
| B-D01 | d7552173e49c1c217b15df187efa1f98c55334a2 | [报告](company/B-D01/REPORT.md)、[方案](company/B-D01/PROPOSAL.md)、[原型](company/B-D01/evidence/proto-span.ts)。采用有界精度认证，等号接受、UNRESOLVED 拒绝配置。D05 冻结再次确认理论合法性唯一口径 |
| B-D02 | a693b3641e94683f8da263db4638f7c368d9f854 | [WIP 与 R2-N07](company/B-D02/HANDOFF.md)、[方案 A 函数](company/B-D02/evidence/proto-fight.ts)。采完整工作上界 A；旧文“尚未定稿”和比较方案 B 的二分终止算法无实施效力。D06 §3 确认该组合 |
| B-D03 | dab33a83a779386f3641a0deeb60531136cb03c3 | [报告](company/B-D03/REPORT.md)、[ratioStable](company/B-D03/evidence/proto-ratio.ts)。采用候选 A，保留 Number(Nat) 有限门禁，乘积溢出精确回退。旧 HANDOFF 对 P007 的禁 1 提议由合法舍入结论取代 |
| B-D04 | c10341664dafc9c774ba401a436b2a630651689d | [完整冻结](company/B-D04/FREEZE.md)，候选 A/R2、独立双包曲线和 WorkBound；R1 下溢守卫撤回 |
| B-D05 | 4e04d4e2784733bbb438e46aeac41f4d5171d8f1 | [完整冻结，含最终勘误](company/B-D05/FREEZE.md)，方案 C。A/B/C/D 定义及 v2 分层门禁采用此版本，早期纯浮点诊断不再充当最终验收 |
| B-D06 | 1a193797abc3aee01935b29b90d8d662f2c89868 | [完整冻结](company/B-D06/FREEZE.md)，方案 A，广告预检已批准；§4.3 保留 waitRate 自身 cap，§6.1 按是否已达阈值解释 dt=0 |

原[重建任务书](TASK.md)与[历史交接](HANDOFF.md)仍用于查原五项、AB1–3、历史反例和未留存条目。原 §15 的 22 项和 §9.7 的 26 项仅有重建要点，未假定已还原逐字原文。专项冻结与既有接口共同约束实现。[doc 15](../../../docs/interfaces/15-接口总则与开发交接.md) · [doc 16](../../../docs/interfaces/16-核心计算与配置接口.md) · [doc 18](../../../docs/interfaces/18-状态机与结算事务接口.md) · [doc 19](../../../docs/interfaces/19-平台适配存档广告与版本接口.md) · [doc 20](../../../docs/interfaces/20-验收用例与开发任务拆分.md) · [doc 21](../../../docs/interfaces/21-S1第一批设计补充与技术债务.md)

## 六份报告阅读顺序

1. [NUMERICAL_ANALYSIS.md](NUMERICAL_ANALYSIS.md) 从原五项与 AB1–3 定位证据，标明证明、机检、生产、影子及有限观察。
2. [ALGORITHM_PROPOSAL.md](ALGORITHM_PROPOSAL.md) 是统一算法依据，规定输入、分支、失败行为和各包的依赖边界。
3. [FIGHT_TIME_MODEL.md](FIGHT_TIME_MODEL.md) 用同一条路径说明配置上界、节点提前失败、时间候选及事务各由谁决定。
4. [ACCEPTANCE_VECTORS.md](ACCEPTANCE_VECTORS.md) 按 X01–X12 查原始数据，按 G1、G2、G3 查前置、期望、处置与可否豁免。
5. [DESIGN_DECISIONS_REQUIRED.md](DESIGN_DECISIONS_REQUIRED.md) 列版本事实、两种兼容路径、唯一未核实的 D01 外部诊断命名、后续 M06 细节及设备差异裁决。
6. [IMPLEMENTATION_SCOPE.md](IMPLEMENTATION_SCOPE.md) 指定文件、函数、唯一写入责任、联合实施顺序、回归和回滚边界。

综合身份、证据复用、勘误与零修改核验见 [EVIDENCE/07-synthesis-verification.md](EVIDENCE/07-synthesis-verification.md)。

## 尚待裁决与 NOT_RUN

- **版本兼容**：正式发行事实（旧配置包、旧引擎、真实用户存档、可恢复 Attempt）均为 `UNKNOWN`；需负责人提供清单后按 [DESIGN_DECISIONS_REQUIRED.md](DESIGN_DECISIONS_REQUIRED.md) 的 A/B 方案签署 `engineVersion` 决定。
- **D01 诊断命名**：预算耗尽的外部 issue code（沿用 `CFG03_RESOLUTION` + `BUDGET_EXHAUSTED` 或专用码）待确认。
- **M06 细节**：`progress` 百万分数量化与拆分整数尾差，留待后续业务模块裁决。
- **目标端差异**：非线性最终重量差异须在真机实测后逐项裁决，不得自动放行。
- **NOT_RUN**：整改后完整生产链、M03/M05/M06/FSM 与事务、历史包与存档装载、各目标端 58+12 向量、24h 与单切片性能、G2/G3 全部门禁。

## 交接核对

| 重建自检条目 | 收口位置与结果 |
|---|---|
| 1–2、21 身份和证据 | 开工工作树干净，远程三引用与任务书相同；[证据与范围核验](EVIDENCE/07-synthesis-verification.md)；专项目录、旧报告和原始输出均可定位 |
| 3–4 ratio 与曲线 | X03–04 分别验合法舍入、伪造 1、精确命中、同号/异号、±0 和已接受的有限性边界 |
| 5–10 认证与实际映射 | D01 首/末桶独立认证、真实 binary64 邻点与全表证据；D05 A/B/C/D 与 U=0、u_max 分层，目标端 NOT_RUN |
| 11 RNG 可达性 | 已机检全周期、8/8 状态构造、draw #1 候选穷举与首次重量 draw #2 分开；有限游戏时长不保证命中 |
| 12–14 工作与冲突 | D02 完整上界、D04 先认证后夹取、D06 初次量化及精确预算组合；R2-N05/N07 分别有更正依据，AB1–3 全部映射 |
| 15–16 性能及切片 | 保留历史原语微基准、12 个切片重放结果；完整正式性能和端到端一致性 NOT_RUN |
| 17–20 阈值、待决及版本 | 等号合法、无 epsilon；D04 的局部限制按位模式验收。新旧版本及历史发行事实待签署，节点细节与真机差异有独立去向 |
| 22 停止条件 | 本检查点在综合设计评审处停止；ISS-007、008、009 均 OPEN |

**下一次授权的前置。** 请先批准综合报告并确认兼容责任、D01 外部诊断映射及生产工作区/共享文件所有者。后续先改核心原语，再集中接线配置门禁，随后迁入验收资产，最后联合回归。M05 的生产重量抽样属于 IF-004，M03/M06/FSM、跨版本恢复、正式 Cocos Web/微信 Android/iOS 及完整 24h/单片验收均按对应阶段执行。本检查点不构成发行或生产整改放行。

六份综合报告与本文档在负责人批准前均为审查稿，不构成已冻结的设计基线；评审通过后再按意见定稿。
