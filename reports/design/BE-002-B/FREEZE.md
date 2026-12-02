# BE-002-B 综合设计冻结归档

**最终裁决：BE-002-B_APPROVED_FOR_FREEZE**

- 综合技术方案批准基线：`5cf2ef7baae38e3c7e35973c5948ede31b797163`（六份综合报告检查点，技术方案评审通过）
- 评审意见落实基线：`a88a2b7836f8e068aa2d9fa8fab8cb91f6ee6976`（D01 诊断、跨运行时门禁、证据台账整改完成并通过复核）
- 最终冻结提交：本提交，父提交为上述评审意见落实基线
- 分支：`design/be002-b-company`；工作区 `E:\idle-fishing-temp\be002-b-design`
- 参照基线：`main` = `6115f52e95866e577ac1424a8be8d8ab74c34253`；`dev/be-002` = `01c2951f259b54b0ee0fa1e2794adf059932f9a2`
- 关联问题：`ISS-007`、`ISS-008`、`ISS-009` 均保持 **OPEN**；设计冻结不等于生产问题关闭
- 本文件是 BE-002-B 综合设计的唯一权威冻结摘要；六份综合报告、`DESIGN_HANDOFF.md` 与 `EVIDENCE/07-synthesis-verification.md` 共同构成冻结基线

> 冻结对象是**设计与验收依据**。生产整改尚未启动，本轮生产修改为零；本文件不构成生产整改、发行或 ISS 关闭的放行。

---

## 1. 冻结范围与效力

| 项 | 内容 |
|---|---|
| 冻结内容 | B-D01～B-D06 的算法与工程裁决、六份综合报告、统一生产算法规范、验收向量与门禁矩阵、实施范围、版本裁决 |
| 不冻结内容 | 生产源码、正式测试、公共契约、配置、依赖、`engineVersion`；生产整改仍需单独授权 |
| 变更控制 | 冻结后任何算法、门禁、版本规则或验收预期的改动，须经正式设计评审并另行授权；不得以实现便利绕过 |
| 效力边界 | 本冻结仅针对首次正式发行前的 BE-002-B 纠正与收口；正式发行后的版本兼容门禁不因本冻结而取消 |

## 2. 六个专项最终裁决

| 专项 | 最终裁决 | 权威来源 |
|---|---|---|
| B-D01 理论逆 CDF 跨度 | 保留 `2^-53` 阈值；binary64 位模式精确解码 + BigInt 定点 `atanh` 区间认证首/末桶；等号接受；`UNRESOLVED` fail-closed；无 epsilon；不得以实际 `Math.pow` 替代理论合法性 | 负责人裁决（综合任务书 §4）+ 2026-12-02 评审（诊断标识）；[报告](company/B-D01/REPORT.md)、[原型](company/B-D01/evidence/proto-span.ts) |
| B-D02 物理失败完整上界 | 方案 A：`maxFightBaseMs` 计全部结构可达路径的完整工作；不以 `physicsOk` 排除可进入 FIGHTING 的物理必败鱼；仅排除已证明永久不可满足；保留结构性筛选、`TEMP_POPULATION` 与 R2-N07 证据 | 负责人裁决；[WIP 与依据](company/B-D02/HANDOFF.md)、[原型](company/B-D02/evidence/proto-fight.ts) |
| B-D03 `ratio` 稳定性 | 候选 A：普通路径按 `K·D` 乘积与商求值；乘积溢出用三个 binary64 有理值合成一次最近偶数舍入回退；保留 `Nat` 校验与非法参数优先级；不可有限表示抛 `NUMERIC_LIMIT`；取消统一 `max` 缩放；不把实测最大误差写成全域界 | 负责人裁决；[报告](company/B-D03/REPORT.md)、[原型](company/B-D03/evidence/proto-ratio.ts) |
| B-D04 曲线与 WorkBound | 候选 A/R2：端点/域外精确命中（含 `−0`），段内闭段单调；静态最大值取端点与内部控制点；WorkBound 判别联合 fail-closed；core 与 config 独立实现、共用黄金；CAST/PREPARE/FIGHT 先认证后夹取 | [FREEZE.md](company/B-D04/FREEZE.md)（`c10341664dafc9c774ba401a436b2a630651689d`） |
| B-D05 U53 抽样 | 方案 C：`alpha===1` 走 BigInt 精确整数路径；`alpha!==1` 保留冻结浮点表达式与最终夹取；A/B/C/D 四口径；诊断层与最终层分离；RNG 算法/种子/顺序/消费次数不变；BigInt 为硬门禁 | [FREEZE.md](company/B-D05/FREEZE.md)（`4e04d4e2784733bbb438e46aeac41f4d5171d8f1`） |
| B-D06 量化与时间 | 方案 A：配置侧独立等价量化（夹取→有限非负→`Math.round(x*1e6)`→安全整数→正数零化提升→`BigInt`）；与 WorkBound 组合；`CFG04_STAGE_WORK` 区分 `uncertified`/`unquantizable`/`over-time`；新增 `CFG08_AD_SPEED` 预检；时间原语与大 Nat 范围不变 | [FREEZE.md](company/B-D06/FREEZE.md)（`1a193797abc3aee01935b29b90d8d662f2c89868`，含两处授权勘误） |

> B-D01～B-D03 没有 `FREEZE.md`；其最终依据是负责人裁决与评审记录，报告与原型只作为方案及证据载体，未虚构冻结文件。

### 2.1 D01 外部诊断（已裁决）

- 对外统一 `CFG03_RESOLUTION`、现有 `shapeAlpha` 字段指针、`ERROR` 严重性。
- 稳定标识：`FIRST_BELOW`、`LAST_BELOW`、`BUDGET_EXHAUSTED`。
- 内部保留 `ACCEPT` / `REJECT` / `UNRESOLVED`；`UNRESOLVED` 一律 fail-closed 拒绝。
- 不新增专用公共错误码。

### 2.2 统一算法规范

完整伪代码、输入前提、失败语义、包边界见 [ALGORITHM_PROPOSAL.md](ALGORITHM_PROPOSAL.md)；`semantics.ts` 的 D01/D02/D04/D06 必须形成**一套统一接线**，不得分四次相互覆盖；`numeric.ts` 的 `ratio` 与 `lerpCurve` 分别替换，`roundMicro` 保持不变；B-D05 正式重量抽样器尚未实现，归属 IF-004/M05，本轮不扩大范围。

## 3. 发行事实与统一版本裁决

**负责人书面确认（2026-12-02）**：游戏尚未正式发行，没有必须兼容的历史配置包、旧引擎和用户存档，开发测试存档可以重建。

**批准方案 A**：

| 项 | 裁决 |
|---|---|
| `engineVersion` | BE-002-B 整体保留当前开发用标识，不单独升级 |
| `schemaVersion` | 保持不变 |
| `configVersion` | 继续遵循现有配置包身份及 `contentHash` 规则 |
| 多引擎运行体系 | 不建设 |
| 版本化旧配置校验器 | 不建设 |
| 旧引擎迁移 | 不实施（无实际兼容对象） |
| doc 19 契约 | 保留；正式发行后的版本兼容义务不变 |
| 历史资产 | 历史实验、测试 fixture、配置反例及原始证据完整保留；不删除开发测试存档 |
| 效力范围 | 仅适用于首次正式发行前的 BE-002-B 实现纠正及算法收口；不构成未来算法变更免除版本升级的通用规则 |

完整版本事实、方案 A 边界与未来条件 B（正式发行后）见 [DESIGN_DECISIONS_REQUIRED.md](DESIGN_DECISIONS_REQUIRED.md)。

## 4. 生产实施顺序（四组，尚未启动）

| 组 | 内容 | 依赖与检查点 |
|---|---|---|
| 1 核心数学原语 | B-D03 `ratio`、B-D04 `lerpCurve`；独立黄金输入/期望 | 先固定黄金，再替换；BE-002 math 测试、错误优先级、端点/±0、accepted-limit |
| 2 配置认证与静态工作门禁 | B-D01 认证、B-D02 完整上界、B-D04 配置曲线/WorkBound、B-D06 量化与广告预检；`semantics.ts` 一次合并接线 | 依赖组 1 的黄金；R2-N05/N07、三阶段合法/拒绝、`CFG08`、双包曲线 |
| 3 抽样、时间及跨运行时验收资产 | B-D05 方案 C 资产、D06 时间回归、D01/D03/D04/D06 黄金与异常语义的目标端回归工具 | 正式 RNG/时间可随组 1；组合验证等组 2；M05 正式入口登记 G2 |
| 4 联合回归与工程验收 | 历史冲突修订、BE-001/BE-002 回归、类型/构建/依赖、配置包与版本清单 | 组 1–3 完成；G1 及当时具备条件的 G2/G3 |

不采用“一专项一次孤立生产提交”。文件级范围、回滚边界与责任见 [IMPLEMENTATION_SCOPE.md](IMPLEMENTATION_SCOPE.md)。

## 5. 验收门禁矩阵

| 门禁 | 覆盖 | 阶段 | 当前状态 |
|---|---|---|---|
| G1-01 | D01 证书与真实配置拒绝（X01–X02） | 整改后 | `NOT_RUN` |
| G1-02 | D03/D04 原语与双包一致性（X03–X04） | 整改后 | `NOT_RUN` |
| G1-03 | 阶段工作、广告预检、WorkBound 组合（X04–X08） | 整改后 | `NOT_RUN` |
| G1-04 | D05/D06 原语、黄金资产与 v2 比较器（X07–X11） | 整改后 | `NOT_RUN` |
| G1-05 | 全量回归、类型、构建、依赖、配置与版本清单 | 整改后 | `NOT_RUN` |
| G2-01 | M05 正式重量抽样（方案 C） | 业务模块后 | `NOT_RUN` |
| G2-02 | M03/M06/FSM、节点、事务、恢复 | 业务模块后 | `NOT_RUN` |
| G3-01 | 跨运行时数学与抽样硬门禁：D01（部署环境）、D03/D04/D05/D06（目标端）；B-D05 6 RNG、全部 `alpha=1` 向量、12 条独立黄金、58 条结构、BigInt 可用 | 发行前 | `NOT_RUN`（目标端） |
| G3-02 | 非 `alpha=1` 最终差异逐项裁决；禁止自动放行 | 发行前 | `NOT_RUN` |
| G3-03 | 24h ≤200 ms（上限 500）、单切片 ≤4 ms（上限 8）、连续=切片 | 发行前 | `NOT_RUN` |
| G3-04 | 开发包整包、旧规则续算路径、未来正式发行版本门禁 | 发行前 | 发行回归 `NOT_RUN` |

硬门禁不可豁免：RNG 逐位、`alpha=1` 全量与 12 黄金精确、结构完整、BigInt 编译/解析/加载/运行可用、性能硬上限与连续/切片一致性。完整矩阵与 X 编号见 [ACCEPTANCE_VECTORS.md](ACCEPTANCE_VECTORS.md)。

### 5.1 NOT_RUN 清单

整改后完整生产调用链；M03/M05/M06/FSM 与事务；历史包与存档装载（首次发行前无对象，仍保留路径验收）；各目标端数学/抽样黄金与异常语义；24h 离线结算与正式单切片；G2/G3 全部门禁。

## 6. 历史测试预期修改（已批准）

| 测试 | 修改 |
|---|---|
| R2-N05 | 保留原始冲突证据；按真实 binary64 与理论认证更新浮点合法性预期；补 X01–X02 漏测输入；旧浮点命中末桶仅作诊断 |
| R2-N07 | `overloaded` 的 `ok:true` → `CFG04_STAGE_WORK@/config/timing/fight`；`dead` 通过、`live` 超界拒绝不变 |
| 其它 | 原 ratio、曲线控制点、量化、时间原语测试保留；所有变更须有已批准设计依据 |

## 7. 后续待裁决与开放事项

| 项 | 状态 | 去向 |
|---|---|---|
| M06 `progress` 百万分数量化与拆分整数尾差 | 未裁决 | 后续 M06 |
| 目标端非线性最终重量差异 | 未实测 | G3-01/02，真机后逐项裁决，禁止自动通过 |
| 正式发行后的版本兼容 | 未发生 | 按 doc 19；方案 A 不构成永久豁免 |
| ISS-007 / ISS-008 / ISS-009 | OPEN | 关闭条件见 §8 |

## 8. ISS 关闭条件（当前均 OPEN）

- **ISS-007**：真实配置对精确反例实际拒绝；独立参考全符；发行前复验完成。
- **ISS-008**：理论判据保留；M05 方案 C 与各端 58+12 门禁；非线性差异逐项收口；完整回归与性能证据。
- **ISS-009**：`maxFightBaseMs` 上界修正及错误注释更正；R2-N07 对照；正式节点模型与首失败提前结束证据。

设计冻结不等于 ISS 关闭；三项均由独立审查与负责人按台账处理。

## 9. 文档与证据清单

| 文件 | 作用 |
|---|---|
| `FREEZE.md` | 本文件：最终权威冻结摘要 |
| `NUMERICAL_ANALYSIS.md` | 原五项 + AB1–AB3 的根因、证据与等级 |
| `ALGORITHM_PROPOSAL.md` | 统一生产算法规范与包边界 |
| `FIGHT_TIME_MODEL.md` | 收线、工作量、节点、时间门禁与职责边界 |
| `ACCEPTANCE_VECTORS.md` | X01–X12 向量索引与 G1/G2/G3 门禁 |
| `DESIGN_DECISIONS_REQUIRED.md` | 版本事实、方案 A/B、剩余事项 |
| `IMPLEMENTATION_SCOPE.md` | 文件/函数范围、顺序、回归与回滚 |
| `DESIGN_HANDOFF.md` | 阶段交接与来源映射 |
| `EVIDENCE/07-synthesis-verification.md` | 身份、证据台账、勘误与零修改核验 |
| `company/B-D01`～`B-D06` | 各专项报告、向量与冻结文件（D04/D05/D06 有 `FREEZE.md`） |
| `TASK.md`、`HANDOFF.md` | 历史任务书与 WIP 记录，保留原状，不代表当前完成状态 |

## 10. 零生产修改与冻结提交范围

本冻结提交相对 `a88a2b7` 仅新增本文件并同步 5 份受版本裁决影响的综合文档，全部位于 `reports/design/BE-002-B/`：

```
git diff --name-status a88a2b7..HEAD
  A  reports/design/BE-002-B/FREEZE.md
  M  reports/design/BE-002-B/ACCEPTANCE_VECTORS.md
  M  reports/design/BE-002-B/DESIGN_DECISIONS_REQUIRED.md
  M  reports/design/BE-002-B/DESIGN_HANDOFF.md
  M  reports/design/BE-002-B/EVIDENCE/07-synthesis-verification.md
  M  reports/design/BE-002-B/IMPLEMENTATION_SCOPE.md

git diff --name-only a88a2b7..HEAD -- . ':(exclude)reports/design/BE-002-B/**'
  （无输出）
```

生产源码、正式测试、公共契约、配置、依赖、B-D01～B-D06 既有冻结结论、原 `TASK.md`、`HANDOFF.md` 与历史证据均未改动。`main` 与 `dev/be-002` 引用未变；未合并分支、未升级 `engineVersion`、未关闭 ISS、未启动 B-D07/BE-002-C/FE-002。

## 11. 解除条件与后续授权

- 本冻结在统一生产整改启动后继续有效，作为整改的唯一执行与验收依据；整改中的实现偏差须回到本文件与六份报告裁定。
- 若出现新的正式发行事实、算法语义变更或门禁调整，须由负责人重新裁决并新开评审，不得直接修改冻结文件。
- 生产整改任务须另行指定工作区、起点、唯一写入责任人后启动；本冻结不授予生产实施权限。
