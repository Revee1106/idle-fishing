# 后续生产整改执行范围 · 待负责人批准

**启动条件。** 负责人已批准 BE-002-B 综合设计冻结（见 [FREEZE.md](FREEZE.md)）、发行事实确认与方案 A 版本裁决；D01 外部诊断已裁决。尚需另行指定生产工作区、起点、后端及共享文件唯一写入人后方可启动。当前分支是设计证据分支。本文件对获准后的后端开发 AI 规定函数边界；现阶段没有生产实施授权。

## 文件与责任

下表路径相对仓库根。新增的私有文件及测试文件名是本次计划的工程落点，已有路径可直接核对。各项期望及回归依据见[验收编号](ACCEPTANCE_VECTORS.md)。

| 文件 / 归属 | 生产或测试改动 | 已批准来源、验收与问题 |
|---|---|---|
| packages/game-core/src/math/numeric.ts · 后端 | 分别替换 ratio 与 lerpCurve。ratio 的 binary64 拆解、正有理数舍入及溢出回退做文件私有 helper；曲线含独立分数、锚定插值及零规范化。保留原签名、roundMicro、clamp、Nat 与 typed faults | D03 候选 A、D04 完整冻结；X03–04 / FIX01 |
| packages/game-config/src/span.ts · 建议新增私有 | 从 proto-span.ts 迁入 certifySpan、二进制解码、整数快速比较、atanh 定点包围、常量缓存、预算及证书结果。仅模块内或包内提供给语义校验，移除研究 runner/测试统计；不导出到包的公共 index。该认证器只在其实际部署环境（配置构建/加载链）验证，不要求客户端重复执行 | D01 / X01–02 / ISS-007、008 |
| packages/game-config/src/curve.ts · 新增私有 | 独立实现区间求值与区间最大值，失败可区分，不能回退为零。单独处理端点/域外原始 −0 与计算零 +0 | D04 §7 / X04、06 / FIX01、AB3 |
| packages/game-config/src/semantics.ts · 后端单一责任人 | checkCfg03 的 inverseCdfMinMass/double 比较换证书；保留其它档位校验。checkPiecewise 增加 x/y 有限检查，沿用 CFG04_CURVE_X/Y。piecewiseYAt、maxPiecewiseYInRange 改接配置私有曲线；在 maxFightBaseMs 只删除 **工作上界路径** 的 physicsOk 过滤及错误注释，保留结构筛选、永久 false 排除、TEMP_POPULATION。不要全局删除其它调用所需的 physicsOk | D01、D02 A、D04 R2 / X01–06 / 三 ISS、FIX01 |
| 同文件 · 阶段与广告 | 令 CAST、PREPARE、FIGHT 入口产生 WorkBound 并按组合传播，包括 prepareUpper 的替换；checkStageWork 在夹取前拒未认证，requiredWorkMicro 在合法夹取后独立对齐 core，使用 BigInt 预算、既有指针/错误码/三种消息。保留 CFG04_DURATION_ORDER 独立校验。checkCfg08 加广告可量化预检。checkReplacementRecovery 现有整数范围及预算检查沿用 | D02/D04/D06 / X05–08 / ISS-009、AB |
| tests/backend/be-002/math.test.ts、time-work.test.ts、random-golden.test.ts · 后端 | 保留历史断言；增加 ratio 故障优先级与溢出、R2 曲线、binary64 真邻点、null 双义、已达阈值的零长度、大 Nat、首个完成时刻及固定 RNG 输出/状态 | D03–06 / X03、04、07、09、10 / FIX01、ISS-008、AB |
| tests/backend/be-001/rework02-invariants.test.ts · 后端 | 按 X01–02 改 R2-N05 注释和浮点/理论断言职责，按 X05 改 R2-N07 的 overloaded 预期；dead/live 对照和其它合法配置不变。用既有 config-fixtures.ts 重新封包、调用 validateConfig；可新增同目录 stage-work-quantization.test.ts 覆盖三入口与 CFG08 | D01/D02/D04/D06 / X01–02、05–08 / 三 ISS、AB |
| tests/fixtures/curve-golden.json、tests/integration/curve-consistency.test.ts · 联调共享，开工指定一名写入人 | 新增与研究实现无依赖的数据，±0 用位模式编码，区分命中/计算零。分别驱动 core 和配置内部真实实现及 ConfigApi，比较 Object.is、区间上界与诊断。测试访问包内模块不改变公共导出 | D04 §6–9 / X04、06 / FIX01、AB3 |
| tests/backend/be-002/ 下独立黄金数据、跨端报告比较器 · 后端 | 迁入 D05 的 58 条输入、12 条独立整数期望、v2 结构与分层比较逻辑。保留源 ID/大端位模式/来源摘要，使用正式 RNG。同一工具集承载 D01、D03、D04、D06 的黄金与异常语义目标端回归（配置认证器不纳入设备端矩阵）。D01、D03、D06 选定回归数据可置相应 BE-001/002 测试目录，期望来自独立参考，禁止调用被测函数生成期望 | D01/03/04/05/06 / X01–03、07、09–11 / ISS-007、008、FIX01 |
| 后端/联调报告目录 · 对应所有者 | 每个检查点记录提交、包三元组、schema/构建目标、命令、退出码、fixture 身份、实测输出及 NOT_RUN；发行端保留原始报告，签署结论关联具体包 hash | G1–G3 / 三 ISS |

生产依赖方向为 core→contracts、config→contracts，两者独立。双包曲线与量化可共用测试数据，不共享被测算术。契约定义、正式数值/内容、doc 15–21、RNG 派生与消费、公共导出、锁文件及构建配置不在本次常规修改清单。核心不得读取文件或依赖 Node、Cocos、微信 SDK；Node 专用工具放测试侧。版本路径 A 已批准，本次不建设版本化装载/迁移；若未来正式发行后进入路径 B，先以已签署的兼容范围另行授权相应 resolver、application、存档文件及所有者，不把多引擎实现隐含在上述清单。

## 实施顺序、检查点与回滚

| 顺序 | 交付与依赖 | 最小回归检查点 | 失败时的回滚边界 |
|---|---|---|---|
| 1 核心数学 | 先固定独立黄金输入/期望，再迁入 ratio、lerpCurve；两函数保留各自错误语义 | 运行 BE-002 math.test.ts，检查 Nat、错误优先级、端点/±0、R09/R10 与 accepted-limit。归档改前/改后差异 | 退回该函数与相应未通过的实现，保留反例，不改原契约 |
| 2 配置认证与静态工作 | 单一责任人合并 D01 认证、D02 选路径、D04 认证、D06 量化和广告预检；私有 helper 可分别测试，semantics.ts 只交付一套完整接线。使用第 1 组黄金数据比双包行为 | 在同一候选运行 R2-N05/N07、三阶段合法/拒绝、空路径、顺序传播、CFG08 与双包曲线。核对真实 issue path/code/reason | 撤回整组配置接线及联动预期；禁止保留去掉 physicsOk 却仍吞掉未认证结果的半套实现 |
| 3 抽样与时间验收资产 | 正式 RNG/时间回归可随第 1 组开展；组合验证等待第 2 组。实现测试运行器与独立比较，预留正式 M05 入口；同套工具承载 D01/D03/D04/D06 黄金与异常语义的目标端回归 | Node 生成完整 v2 报告；核验结构、6 RNG、全部 `alpha=1` 向量、12 独立黄金、D01/D03/D04/D06 黄金与大 Nat/切片原语。正式重量路径仍登记 G2 | 回滚工具或资产版本，不用影子绿色结果替代缺失业务实现 |
| 4 联合回归与工程验收 | 合并前在同一生产候选上核对两项已批准历史冲突，完成 G1 及当时具备条件的 G2/G3 | npm run verify:be001、verify:be002、typecheck、build:cocos、typecheck:cocos；另显式执行新增联调测试，检查 package/lock diff、模块依赖、候选内容包和版本装载。检查无正式包时记录缺件。结果归档后独立审查 | 失败停在相应检查点，以成组回退恢复上一通过候选。已发布版本必须按兼容计划走版本边界和保旧档流程 |

后续生产检查点以可回归的依赖组为单位，不预设每个专项单独提交。跨端及性能命令由具备实际产物的责任人执行，归档设备、版本、输入、连续/切片状态和时间结果，不能将四组工程顺序解读为所有门禁已执行。

## 延后到真实入口的工作

- IF-003/M03 实现 castWork、waitDemand/waitRate、prepareWork 等业务调用时，接阶段量化、等待自身倍率 cap 与最小现实时间。保持 work.ts 原语；不能因不可达防御分支而删减检查。
- IF-004/M05 首次创建正式克重抽样器，接 sampleIndexOptionC 的**选中算法**，从 individual 流取既定 weight 抽样。现有 math/draw.ts 提供加权抽项，random 提供流；当前基线没有可替换的正式 M05 克重实现。本次不能新增完整个体、捕获或结算模块。
- IF-004/M06 与 IF-006/007 落实完整工作拆分、首失败、恢复工作及事务；IF-009 验证离线恢复和版本兼容。正式内容与目标端齐备后执行 G3 各端数学/抽样黄金与异常语义（含 B-D05 58 条、12 条独立黄金）、24h 和单切片预算。三项 ISS 均待[关闭证据](ACCEPTANCE_VECTORS.md)。
