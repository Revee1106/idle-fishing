# B-D02 WIP 交接（物理失败路径与静态工作时间上界，ISS-009）

**状态：B-D02_WIP_HANDOFF_READY**（按指令中途暂停，非完成交付；ISS-009 未关闭，未进入 B-D03）

- 工作区：`E:\idle-fishing-temp\be002-b-design`，分支 `design/be002-b-company`，起点 HEAD `d7552173e49c1c217b15df187efa1f98c55334a2`。
- 正式配置包：`config/` 只有 `.gitkeep`，所有计算都基于 `tests/backend/be-001/config-fixtures.ts` 的 fixture。
- 标注：**[证明]** 有论证；**[实测]** 只是实验观察；**[未证]** 尚未解决。

## 1. 已确认的公式与语义（出处）

- 承重：`ratio=w/ref`，`Fs=sustainN·ratio^sustainExp`，`Fb=burstExtraN·ratio^burstExp`，`Fpeak=Fs+Fb·(1−burstBuffer)`，`cap=min(rod,line)`。
  - 超载判定是严格 `>`，等于 cap 算合法。cap 相等时取 LINE。出处：doc16 L70，`physicsOk` semantics.ts:475–485。
- 工作量：`totalWork=clamp(basic+fightBaseMs(w)·F_str, minWorkMs, maxWorkMs)`，`F_str=1−maxEffect·ratio(STR)∈[1−maxEffect,1]`，最坏 STR=0 时 F_str=1。
  - `basic=max(1,(reelOperationMs+1000·L/reelBaseMps)/reelEfficiency)`。
  - 换算成 micro 用 `round(ms·1e6)`。出处：doc16 L68、`requiredWorkMicro`。
- 节点位置：`floor(totalWork·q/1e6)`，q 是 progress 量化到百万分之一后的值。
  - SUSTAIN 和 BURST 节点一定存在。同一位置的执行顺序是 SUSTAIN→BURST→OPERATION→STRENGTH→HOOK→COMPLETE。
  - 遇到第一个失败节点就终止。失败不受 minRealMs 约束。出处：doc16 L72、doc18 L15/L17。
- 物理失败鱼的行为：会生成计划、进入 FIGHTING，在第一个失败的必经节点终止。现行 semantics.ts:1297–1300 注释说这类鱼"从不进入 FIGHTING"，这个结论不成立。
  - 承重随体重单调这一部分成立，前提是 sustainN>0、burstExtraN≥0、指数≥0（semantics.ts:1426–1429）。
- 静态校验口径：`CFG04_STAGE_WORK` 要求最坏终止 micro ≤ `maxActiveMs·1e6`，等于合法。

## 2. 方案 A / B 当前结论

- **方案 A**：去掉 `physicsOk` 过滤，所有可达物种都按完整 totalWork 计。
- **方案 B**：按物理类别取最晚的必经终止节点。
  - 通过→COMPLETE；只有 BURST 失败→BURST 节点；SUSTAIN 失败→min(SUSTAIN, BURST) 节点。
  - 对整数体重二分求 wB、wS，每个区间用 `maxPiecewiseYInRange`，再 clamp、量化。
- 两方案都能修复 ISS-009，R2-N07 的 overloaded 都会被拒。
- 差别：B 更紧，但依赖未实现的 FSM 终止语义和浮点 pow 单调性，耗时约是现行实现的 8–10 倍。A 简单、保守，但会误拒按终止模型合法的配置，见 §5 的 V05/V07/V10/V12/V16/V17/V19/V21。
- **未定稿**。当前倾向是：A 作为最小可靠修复，B 作为可选的收紧方案，需要设计方决策。

## 3. 已证明 / 未证明 / 仅实验观察

- [证明] A 是实际终止工作的上界。
  - 终止位置 ≤ COMPLETE = totalWork(w)。
  - F_str ≤ 1。
  - clamp 单调。
  - fightBaseMs 是分段线性函数，区间最大值取在端点或内部控制点上，所以 `maxPiecewiseYInRange` 是精确最大值。
- [证明] B ≤ A。每类的节点 ≤ 该类 totalWork；该类区间 ⊆ [minW, maxW]，所以区间最大值 ≤ 全区间最大值；clamp 单调。
- [证明] 在实数意义下，B 是终止工作的上界：
  - 承重对体重单调不减，所以类别依次是 COMPLETE→BURST→SUSTAIN 的连续区间，二分查找成立。
  - OPERATION、STRENGTH、HOOK 是概率节点，只会让终止提前。
  - 前提是 FSM 严格按 doc16 L72 执行。
- [实测] 二分结果与逐克枚举在 27 个向量、100 条路径上全部一致（`run-fight-out.txt`）。
- [实测] Python Fractions 独立参考对比：98/100 一致，另 2 条见 §6-1，都属于 V25。参考计算中 floatPowUses=0，即所有向量的指数都是整数。
- [实测] 生产 `validateConfig` 与影子 `maxFightBaseMs` 的 STAGE_WORK 判定在 27 个向量上全部一致。
- [未证] JS `Math.pow` 不保证正确舍入，浮点下的单调性和跨平台一致性没有证明。非整数指数只在 perf 的合成配置里出现，没有和精确参考对比过。
- [未证] FSM 尚未实现。"首个失败即终止、失败忽略 minRealMs、progress=0 的节点同刻终止"都还只是文档语义，没有业务验证。

## 4. R2-N07 三个历史 fixture（已算完）

公共参数：L=hypot(3,4)=5（≤ 9）。rod.basic 的 basic=6000 ms，rod.special 的 basic≈5454.545 ms。cap 两条竿都是 100：rod.basic 竿线同为 100，按规则取 LINE；rod.special 由线限决定。maxWorkMs=200000，maxActiveMs=60000。heavy 物种的 fightBaseMs 恒为 500000。

| fixture | 物理 | totalWork（clamp 后） | 终止节点 | 终止 ms | 现行 | A | B | 历史断言 |
|---|---|---|---|---|---|---|---|---|
| dead NOT(ALL) | 被排除 | — | — | — | ok | ok | ok | ok，一致 |
| live ALL | 通过（w=199 时 Fs=39.8，Fpeak=44.775） | 506000→200000 | COMPLETE | 200000 | STAGE_WORK | STAGE_WORK | STAGE_WORK | STAGE_WORK，一致 |
| overloaded sustainN 10000 | Fs(50)=5000>100，所有体重都在 SUSTAIN 失败 | 200000 | SUSTAIN floor(2e11·0.5) | 100000 | **ok（基线 26000）** | STAGE_WORK | STAGE_WORK | **ok，冲突** |

- 冲突：rework02-invariants.test.ts:615–622 断言 overloaded 返回 ok:true，按终止模型应为 STAGE_WORK。
- 建议（未修改测试）：二选一。
  - 改断言为 `CFG04_STAGE_WORK@/config/timing/fight`；
  - 或降低 heavy 的 fightBaseMs，使 clamp 后 total ≤ 120000（B 下合法）。A 下需 total ≤ 60000。
- 测试修订需要审批。

## 5. 原型与实验（路径与结果）

全部在 `reports/design/BE-002-B/company/B-D02/evidence/` 下：

- [shadow/semantics.ts](<evidence/shadow/semantics.ts>)、[shadow/util.ts](<evidence/shadow/util.ts>)：生产代码副本。semantics.ts 仅在 L1792 加了一行 export。
- [proto-fight.ts](<evidence/proto-fight.ts>)：方案 A `maxFightBaseMsA`，方案 B `pathBound`/`fightBoundB`，逐克枚举 `pathBoundBrute`，可达性与路径枚举逻辑和影子代码一致。
- [run-fight.ts](<evidence/run-fight.ts>)：27 个向量，每个都跑真实 `validateConfig`、影子实现、A、B 和逐克枚举，并与 Python 参考对比。
  - 输出：[run-fight-out.txt](<evidence/run-fight-out.txt>)、[fight-vectors-out.json](<evidence/fight-vectors-out.json>)、[fight-vectors-in.json](<evidence/fight-vectors-in.json>)。
  - 结果 failures=0。手算预期与实测在所有向量上一致。findings=1，即参考对比的 V25 差异。
- [ref_fight.py](<evidence/ref_fight.py>)：独立精确参考，逐克枚举，Fractions 计算。输出 [ref-fight-out.json](<evidence/ref-fight-out.json>)。
- [run-perf-fight.ts](<evidence/run-perf-fight.ts>)：耗时测试。输出 [perf-fight-out.txt](<evidence/perf-fight-out.txt>)、[perf-fight-out.json](<evidence/perf-fight-out.json>)。环境：i5-8250U，Node v24.20.0。
  - fixture：现行 9.9 µs，A 17.5 µs，B 39.4 µs。
  - 合成配置，26532 条路径，体重 50..199：现行 27.5 ms，A 15.4 ms，B 219.9 ms。
  - 同上，体重 50..1e6：B 274.3 ms，每条路径最多 56 次承重计算。

向量覆盖范围（V01–V27，详见 run-fight.ts）：
- 基线、R2-N07 三例；
- SUSTAIN 和 BURST 节点等于、超过 maxActiveMs 各一；
- load==cap 判通过、刚超 cap；
- ROD 绑定和 ROD 相等、M06-03、M06-04（LINE 优先）、M06-07（extra=0 但 BURST 失败）；
- 三类区间各自压在上限、BURST 区间端点超限；
- 内部峰值、maxWorkMs clamp、progress 为 0 和 1、progress=1/3 的量化；
- TEMP_POPULATION 存活与被排除；
- 承重非有限、NODE_ORDER 非法、位置不可达。

按向量分，A 拒而 B 接受的有 V05、V07、V10、V12、V16、V17、V19、V21。现行实现漏拒的有 V04、V06、V08、V16–V19、V21、V23、V26，其中 V16、V17、V19、V21 在 B 下本来合法。

## 6. 未解决的数学问题

1. **承重非有限（V25）**：原型把 NONFINITE 类按 totalWork 保守处理，结果是 66000 ms。
   - 精确参考里没有 Infinity，把这些体重算作 SUSTAIN 失败，结果是 33000 ms。
   - 浮点下 `Infinity>cap` 也成立，FSM 很可能把它当 SUSTAIN 失败处理，但 NaN 的情况不确定。
   - 需要决定：非有限承重是归为 SUSTAIN 失败，还是由校验直接拒绝。
2. **progress 量化的舍入方式**：doc16 L72 只写了"先量化百万分数"，没说用 round 还是 floor。原型和参考都假设 round。
   - V19 显示结果取决于这一点：精确 1/3 得 60000.059999 ms，超限；量化后得 59999.999999 ms，合法。
3. **浮点 pow**：浮点下的单调性，以及二分边界 wB、wS 与 FSM 实际所用浮点值是否一致，都没有证明。可选做法是二分结果在边界 ±1 克处复核，或改成 A 来回避这个问题。
4. **totalWork 的舍入链**：FSM 计算单条鱼 totalWork 的浮点顺序（含 F_str）与 `requiredWorkMicro(basic+extra)` 的顺序是否相同，没有确认，可能有 1 micro 级的差异。
5. SUSTAIN 失败时取 min(SUSTAIN, BURST) 节点，只在 NODE_ORDER 非法时才起作用（V26）；配置合法时就是 SUSTAIN 节点。是否需要保留这条分支，待定。

## 7. 未完成的实现与测试任务

- 原任务书要求的 ANALYSIS.md、PROPOSAL.md、VECTORS.md、DECISIONS_REQUIRED.md、REPORT.md、COMMANDS.md 都没有写。按本次指令不再补。
- 依赖 FSM 的向量只有公式和预期值，没有业务验证。
- 待决策事项：
  - 选 A 还是 B；
  - 是否批准修订 R2-N07 的 overloaded 断言；
  - engineVersion 是否受影响：校验变严后，旧配置可能被拒；
  - progress 的舍入方式；
  - NONFINITE 的处理。
  - 另：R2-N05 L455–458 的注释只作提示，本轮没有处理。
- 生产修改没有做：semantics.ts:1297–1305 的过滤逻辑和注释、`checkStageWork` 的接入方式（B 方案需要按 micro 比较）。

## 8. 研究断点

断点位置如下：
- 已完成：run-fight 的两轮运行（含与参考对比）、perf 测试。
- 正在查：doc16 L72 对 progress 舍入的原文，没有找到明确规定，对应 §6-2。
- 下一步原计划：写 ANALYSIS.md 和 VECTORS.md。

## 9. 本轮命令与退出码（均在工作区根目录执行，未重跑）

| 命令 | 退出码 |
|---|---|
| `node node_modules/typescript/bin/tsc --noEmit --strict ... proto-fight.ts run-fight.ts` | 1（file:// 导入无法解析，已改成相对路径） |
| 同上（改相对路径后） | 0 |
| `node reports/design/BE-002-B/company/B-D02/evidence/run-fight.ts`（第一轮） | 0 |
| `python reports/design/BE-002-B/company/B-D02/evidence/ref_fight.py` | 0 |
| `node .../run-fight.ts`（第二轮，含参考对比） | 0（failures=0，findings=1） |
| `node node_modules/typescript/bin/tsc ... proto-fight.ts run-fight.ts run-perf-fight.ts` | 0 |
| `node reports/design/BE-002-B/company/B-D02/evidence/run-perf-fight.ts` | 0 |

零修改核验：提交前 `git diff --name-only HEAD` 输出为空，`git status` 只有 B-D02 目录下的未跟踪文件。生产源码、正式测试、冻结设计文档、公共契约、config 均未改动。
