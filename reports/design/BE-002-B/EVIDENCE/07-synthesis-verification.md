# 综合设计核验记录（只读复用，未重跑实验）

- 时间：2026-12-02，工作区 `E:\idle-fishing-temp\be002-b-design`
- 用途：为六份综合报告与 [DESIGN_HANDOFF.md](../DESIGN_HANDOFF.md) 提供身份、来源、数量、勘误与零修改的可复核记录
- 结论：**只做只读核验与文档整合**；未重新执行 4602 点 oracle、72 条 probe、B-D01～B-D06 专项实验、BE-001/BE-002 测试套件或性能微基准

## 1. 身份核验

| 项 | 实测值 |
|---|---|
| 工作区 | `E:\idle-fishing-temp\be002-b-design`（独立 worktree，git-common-dir `E:/idle-fishing/.git`） |
| 分支 | `design/be002-b-company` |
| HEAD | `1a193797abc3aee01935b29b90d8d662f2c89868`（B-D06 冻结提交，本轮开始前） |
| 上游 | `origin/design/be002-b-company`，开工时 ahead/behind = 0/0 |
| 开工 HEAD 的父提交 | `7815f6a958645e490a6afeb570afad9df0d3a294`（B-D06 检查点） |

`git ls-remote --heads origin`（核验时点）：

| 远程引用 | SHA |
|---|---|
| `refs/heads/design/be002-b-company` | `1a193797abc3aee01935b29b90d8d662f2c89868` |
| `refs/heads/dev/be-002` | `01c2951f259b54b0ee0fa1e2794adf059932f9a2` |
| `refs/heads/main` | `6115f52e95866e577ac1424a8be8d8ab74c34253` |

权威冻结提交均为当前 HEAD 的祖先（`git merge-base --is-ancestor` 退出码 0）：

| 冻结 | 提交 | 与 HEAD 的关系 |
|---|---|---|
| B-D04 | `c10341664dafc9c774ba401a436b2a630651689d` | 祖先 |
| B-D05 | `4e04d4e2784733bbb438e46aeac41f4d5171d8f1` | 祖先 |
| B-D06 | `1a193797abc3aee01935b29b90d8d662f2c89868` | 本人（本轮基线） |
| `dev/be-002` | `01c2951f259b54b0ee0fa1e2794adf059932f9a2` | 祖先 |
| `main` | `6115f52e95866e577ac1424a8be8d8ab74c34253` | 祖先 |

## 2. 本轮文件清单（7 新增 + 1 修改）

路径相对 `reports/design/BE-002-B/`；SHA-256 为落盘时值。

| 文件 | 状态 | 字节 | SHA-256（前 16 位） |
|---|---|---:|---|
| `NUMERICAL_ANALYSIS.md` | 新增 | 8,842 | `5796960d4e43408e` |
| `ALGORITHM_PROPOSAL.md` | 新增 | 7,710 | `a01b9177479d747e` |
| `FIGHT_TIME_MODEL.md` | 新增 | 6,956 | `2ef14ba2a15b1115` |
| `ACCEPTANCE_VECTORS.md` | 新增 | 13,388 | `beec482c11218eb1` |
| `DESIGN_DECISIONS_REQUIRED.md` | 新增 | 7,629 | `fb9de3a7c9a88257` |
| `IMPLEMENTATION_SCOPE.md` | 新增 | 8,139 | `76d8a2df4420f3c2` |
| `DESIGN_HANDOFF.md` | 新增 | 6,954 | `2ed525beb59dbb05` |
| `company/B-D06/FREEZE.md` | 修改（仅 §2 授权勘误，2 处） | 31,485 | `d367474410dc1424` |

## 3. 证据复用台账（只读）

| 证据 | 路径 | 实测数量 / 身份 | 在综合报告中的用途 |
|---|---|---|---|
| 精确 oracle | `EVIDENCE/03-oracle/oracle-points.json` | 4602 点；`oracle.py` 为 mpmath 参考 | D01 认证对照、X02 |
| 历史 probe | `EVIDENCE/04-probe/probe-out.json` | 72 条记录（UTF-16LE，`total:72`） | AB1–AB3 反例、X07–X09 |
| 源码身份 | `EVIDENCE/02-source-identity.txt` | 11 个生产文件哈希 | 追溯基线 |
| 基线构建/测试 | `EVIDENCE/01-build-and-baseline-tests.txt` | 构建与 60/60、137/137 | 历史基线说明 |
| 历史零修改 | `EVIDENCE/06-zero-mod-wip.txt` | 11 个源码哈希一致 | 历史 WIP 证明（非本轮） |
| D01 必测/补充 | `company/B-D01/evidence/required-vectors-out.json`、`supp-vectors-out.json` | 13 + 129 条 | X01–X02 |
| D01 逐点比较 | `company/B-D01/evidence/compare-4602.csv` | 4603 行（表头 + 4602） | 旧 double 误收 12、误拒 1 |
| D02 配置/路径 | `company/B-D02/evidence/fight-vectors-in.json` | 100 行覆盖 27 个向量（V01–V27） | X05、R2-N07 |
| D03 向量 | `company/B-D03/evidence/vectors-in.json` | 368 条（338 可表示：281/56/1 ulp；30 NUMERIC_LIMIT） | X03 |
| D04 向量 | `company/B-D04/evidence/vectors-in.json` | 94 条有限向量（91 条 ulp 统计；R01/R03/R04 accepted-limit） | X04、X06 |
| D05 跨运行时 | `company/B-D05/evidence/cross-runtime-vectors.json` | 58 条（6 RNG + 52 抽样，含 S01/S02/S02b） | X10 |
| D05 黄金 | `company/B-D05/evidence/golden-vectors-in.json` | 12 条独立整数黄金 | X11 |
| D06 定点 | `company/B-D06/evidence/numeric-out.json` | 142 条（quant 28、rates 29、times 29、schedules 12、wb 14、historical 5） | X06–X09 |
| D06 真实配置 | `company/B-D06/evidence/config-out.json` | 25 条 `ConfigApi.validate(RELEASE)` | X07–X08 |

各专题交叉复用了同一批反例与输入，**142、94、368、58 等数字不能相加为独立样本总数**；报告中已按专项分别引用，未合并宣称。

## 4. 证据分级

统一分级见 [NUMERICAL_ANALYSIS.md](../NUMERICAL_ANALYSIS.md) §证据分级与 binary64 输入语义：数学证明、机检证明、正式原语实测、影子原型实测、有限样本观察、未验证事项。本索引只登记来源，不改变任何等级标签；影子原型结果与整改后生产结果（当前全部 `NOT_RUN`）严格分开。

## 5. 两处授权勘误（B-D06/FREEZE.md）

| 位置 | 修改前 | 修改后 | 依据 |
|---|---|---|---|
| §4.3 第 4 项 | 「等待阶段……不套用本项的 1e6 动作微工作量化，**也不受本项 cap 规则约束**」 | 「等待阶段按 doc 16 使用独立的无量纲纳工作需求与速率公式，不经过普通动作的 `actionRateMicro` 量化通道。`waitRate` 保留倍率上限项 `min(speedMultiplier, maxRateMicro / 1e6)`」 | 任务书 §2.1：删去错误表述，保留 doc 16 冻结的 waitRate cap |
| §6.1 | 「`dt = 0` 为空操作」 | 「零速不除零。工作尚未达到阈值时，`dt = 0` 不增加工作量，完成时刻为 `null`。若 `required = 0` 或 `done >= required`，即使 `dt = 0`，完成时刻仍为 `startMs`，且 `done` 夹至 `required`」 | 任务书 §2.2：按是否已达阈值区分零长度积分 |

`git diff` 实测：仅 2 处、2 增 2 删；未改代码、原型、测试或实验输出。

## 6. 零生产修改证明

本轮工作区变更（提交前实测）：

```
git status --porcelain=v1
 M reports/design/BE-002-B/company/B-D06/FREEZE.md
?? reports/design/BE-002-B/ACCEPTANCE_VECTORS.md
?? reports/design/BE-002-B/ALGORITHM_PROPOSAL.md
?? reports/design/BE-002-B/DESIGN_DECISIONS_REQUIRED.md
?? reports/design/BE-002-B/DESIGN_HANDOFF.md
?? reports/design/BE-002-B/FIGHT_TIME_MODEL.md
?? reports/design/BE-002-B/IMPLEMENTATION_SCOPE.md
?? reports/design/BE-002-B/NUMERICAL_ANALYSIS.md

git diff --stat
 reports/design/BE-002-B/company/B-D06/FREEZE.md | 4 ++--
 1 file changed, 2 insertions(+), 2 deletions(-)
```

提交后评审者可执行：

```powershell
git diff --name-status HEAD^ HEAD
git diff --name-only HEAD^ HEAD | Select-String -NotMatch `
  '^reports/design/BE-002-B/(ACCEPTANCE_VECTORS|ALGORITHM_PROPOSAL|DESIGN_DECISIONS_REQUIRED|DESIGN_HANDOFF|FIGHT_TIME_MODEL|IMPLEMENTATION_SCOPE|NUMERICAL_ANALYSIS)\.md$|^reports/design/BE-002-B/company/B-D06/FREEZE\.md$'
```

预期：第一条仅列出上表 8 项；第二条无输出。生产源码、正式测试、公共契约、配置、依赖、B-D01～B-D05、原 `TASK.md`、`HANDOFF.md` 与历史 EVIDENCE 的变更数为 0。`main` 与 `dev/be-002` 引用未变。

## 7. 引用与一致性核验

- 六份报告与 `DESIGN_HANDOFF.md` 的全部相对链接均可解析（本轮新增本文件后 `EVIDENCE/07-synthesis-verification.md` 已存在）。
- `docs/interfaces/` 的 15、16、18、19、20、21 与根目录 `ISSUES.md`、`DECISIONS.md`、`AGENTS.md` 均存在。
- 引用数量与源文件一致（§3 表）；B-D01 的「误收 12、误拒 1」、B-D03 的 368/338/281/56/1/30、B-D04 的 94 与 91、B-D05 的 S01 `n=9007199187631986`、B-D06 的 142/25 均已回查原文。
- 报告未把任何专项的 `READY_FOR_REVIEW`/WIP 文稿当作新的裁决；B-D01～B-D03 的最终依据是本次任务书复述的负责人裁决，报告与原型只作为载体（见 `DESIGN_HANDOFF.md` 来源表）。
- 未虚构 B-D01～B-D03 的 `FREEZE.md`。

## 8. 跨专项一致性核对

| 检查 | 结果 |
|---|---|
| D01 阈值口径 vs D05 口径 A | 一致：配置合法性只由理论跨度认证裁决，实际抽样不替代 |
| D02 完整上界 vs D04 WorkBound | 一致：D02 的可达路径逐条产生 WorkBound，任一未认证即整阶段拒绝 |
| D04 曲线与静态最大值 | 一致：静态最大值取冻结插值的端值与内部控制点，覆盖实际算法 |
| D06 配置量化 vs core 原语 | 一致：独立实现、语义等价；配置侧把失败映射为 `unquantizable`，core 保持 `NUMERIC_LIMIT` |
| D06 广告预检 vs `actionRateMicro` | 一致：同一量化门禁；运行期顺序、cap 与错误优先级不变 |
| D05 vs 现有包结构 | 明确：正式 M05 重量抽样器尚未实现，本轮只交付验收资产，不扩大范围 |
| 禁止项 | 无 epsilon、无第三方数学库、无任意精度 `pow`、无 engineVersion 升级 |

## 9. 完成前自检（任务书 §11）

| # | 检查项 | 结果与位置 |
|---|---|---|
| 1 | 原五项及 AB1–AB3 均有最终裁决 | `NUMERICAL_ANALYSIS.md` 映射表；D06 覆盖 AB1–AB3 |
| 2 | 六专项算法/门禁无冲突 | §8 一致性核对 |
| 3 | 已批准规则与待裁决事项分离 | `DESIGN_DECISIONS_REQUIRED.md` 裁决登记 |
| 4 | 所有生产修改有已批准来源 | `IMPLEMENTATION_SCOPE.md` 每行对应专项与 X 编号 |
| 5 | 历史测试预期变更有依据 | `ACCEPTANCE_VECTORS.md` R2-N05/R2-N07 段 |
| 6 | 版本兼容建议有事实前提 | `DESIGN_DECISIONS_REQUIRED.md` 仓库事实表 + UNKNOWN |
| 7 | 未完成业务验收未标通过 | 全部整改后结果 `NOT_RUN`；G2/G3 未签署 |
| 8 | 证据与文件引用可定位 | §7；链接检查通过 |
| 9 | 零生产修改 | §6 |
| 10 | 两处勘误准确 | §5 |
| 11 | 无未经授权的算法变更 | 未新增原型；仅在文档中复述已批准算法 |

## 10. 未完成项与风险（不阻塞本轮收口）

| 项 | 状态 | 去向 |
|---|---|---|
| 发布事实（正式包、旧引擎、用户存档、可恢复 Attempt） | **UNKNOWN** | 负责人提供；决定 A/B 兼容路径 |
| D01 预算耗尽的外部 issue code 拼写 | 窄证据缺口 | 负责人确认沿用 `CFG03_RESOLUTION` + `BUDGET_EXHAUSTED` 或专用码 |
| M06 progress 百万分数量化与拆分尾差 | 未裁决 | 后续 M06 |
| 跨运行时非线性浮点差异 | 未实测 | G3-01/02，逐项裁决 |
| 24h 离线结算、单切片、正式业务全链 | `NOT_RUN` | G2/G3 |

## 11. 声明

本文件不改变任何专项冻结、不关闭 ISS-007/008/009、不构成生产整改或发行放行；只证明本轮综合设计在身份、来源、数量、勘误与零修改方面可复核。
