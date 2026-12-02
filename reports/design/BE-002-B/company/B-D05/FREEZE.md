# B-D05 冻结归档：U53 实际抽样与格点可达性

**最终裁决：B-D05_APPROVED_FOR_FREEZE**

- 批准基线：`f00cd24772de50af464e07f1ed306927df5b2b1d`（R1 提交；独立审核通过）
- 采纳方案：**方案 C**；不安排 R2 算法研究
- 关联问题：`ISS-008` 保持 **OPEN**（设计冻结 ≠ 生产问题关闭）
- 本文件是 B-D05 的唯一权威冻结摘要；论证与实验细节见 [REPORT.md](REPORT.md)、[ANALYSIS.md](ANALYSIS.md)、[VECTORS.md](VECTORS.md)

---

## 1. 冻结的最终算法（方案 C）

```ts
// alpha === 1
const j = BigInt(u * 2 ** 53);
const index = Number((BigInt(n) * j) >> 53n);

// alpha !== 1（保持冻结浮点表达式 + 最终夹取）
const index = Math.min(n - 1, Math.max(0, Math.floor(n * Math.pow(u, alpha))));
```

约束与前提：

1. `alpha === 1` 精确路径适用于**全部合法 `n`**（`1 ≤ n ≤ 2^53 − 1`），**不设人为启用阈值**。
2. 前提是输入满足**合法安全整数与 U53 契约**：`n` 为安全整数、`u = j / 2^53` 且 `0 ≤ j ≤ 2^53 − 1`。`BigInt(u * 2^53)` 在这一前提下精确恢复 `j`（黄金向量 12/12 校验）。
3. 最终重量仍为 `w = a + index`，并保持在 `[a, b]` 内、为安全整数。
4. RNG 算法、种子派生、逻辑抽样顺序与消费次数**完全不变**。

## 2. 冻结的保留项

| 项 | 状态 |
|---|---|
| B-D01 理论跨度认证、`2^-53` 阈值、等号接受、`UNRESOLVED` 拒绝配置 | 保留 |
| 冻结重量抽样数学公式 `w = a + floor((b−a+1)·U^α)` | 保留 |
| 最终 `[a, b]` 夹取 | 保留 |
| RNG 算法 / 种子派生 / 消费次数 | 不变 |
| `R2-N05` 原始冲突证据 | 保留（生产阶段更新注释与补边界测试） |

## 3. 已接受的限制（冻结）

1. **非 `alpha = 1` 路径**保留原生 `Math.pow`、乘法、`floor` 及最终夹取；接受其**极端浮点边界偏移、局部跳桶**（S02/S02b 类）以及**无法保证全域实际桶可达性**。
2. 不要求全域正确舍入、任意精度 `pow`、全域 ulp 误差界或全域浮点单调性证明。
3. 不引入第三方数学库或 WASM。
4. 不再扩大 xoshiro128** 周期、种子空间及有限游戏时长可达性研究。

## 4. A / B / C / D 四种口径（冻结定义，与 [ANALYSIS.md](ANALYSIS.md) §1 一致）

| 口径 | 名称与定义 | 冻结职责 |
|---|---|---|
| **A** | **精确实数逆 CDF 概率跨度**：桶 $i$ 区间 $I_i = [(i/n)^{1/\alpha}, ((i+1)/n)^{1/\alpha})$ 的精确宽度 $s_i = ((i+1)/n)^{1/\alpha} - (i/n)^{1/\alpha}$（$\alpha$ 取解析后 binary64 的精确有理值） | **配置合法性的唯一裁决口径**（B-D01 理论跨度认证：$\forall i,\ s_i \ge 2^{-53}$） |
| **B** | **精确数学抽样器在 U53 格点上的可达性**：在 $\mathcal{L}_{53} = \{j/2^{53} \mid 0 \le j \le 2^{53}-1\}$ 上无限精度求值 $\lfloor n \cdot (j/2^{53})^\alpha \rfloor$，判断 $I_i \cap \mathcal{L}_{53} \neq \emptyset$ | 理论离散格点可达性与精确数学参考 |
| **C** | **实际运行时抽样映射行为**：最终采用**方案 C**（`alpha === 1` 走 `BigInt` 精确整数路径；`alpha !== 1` 保持冻结浮点表达式 `Math.floor(n * Math.pow(u, alpha))` + 最终 `[a, b]` 夹取） | 运行时实际抽样行为与验收对象 |
| **D** | **xoshiro128** 状态空间、正式种子派生及抽样序列的可达性**：非全零态空间 $S^*$（$|S^*| = 2^{128}-1$）、`deriveStreamWords` 初始态集与 `nextU53`（步长 2）全周期及有限游戏时长序列 | PRNG 可达性边界与有限时长未保证声明 |

**冻结关系**：

- **配置合法性只由口径 A 的 B-D01 理论跨度认证裁决，不是口径 B**；不得以口径 C 的实际浮点可达性替代口径 A 的配置判定（B-D01 已批准）。
- **A 通过保证 B 下的全桶格点存在性，但不保证 C 全域精确或全桶可达，也不保证 D 在有限游戏时长内命中指定格点**。
- **跨运行时实测（V8、MSVC libm、未来 Cocos / 微信真机 / JSC）属于验证证据，不重新定义为口径 D**。

## 5. RNG 已证结论与有限时长未保证事项

**已证 / 已机检**：

- `outputScrambler` 与 `mix32` 是 `Z/2^32` 上的双射；
- 生产 `next32` 转移矩阵在 `GF(2)` 上为 `2^128 − 1` 全周期单环（含 $m(x)$ 无重因子的无幂零补证）；
- 流初始化后**第 1 次逻辑抽样（draw #1）**：对 `U = 0`、`2^-53`、`u_max` 穷举全部 `rootSeed` 候选，命中数为 **0**；
- 8/8 目标 U53 状态构造经生产 `next32`/`nextU53` 验证。

**明确未保证**：

- **有限游戏时长内的命中无保证**：全周期成立不代表任意时长内可达任何目标 U53；
- 结论严格限于 **draw #1**；业务 `individual` 流中首次重量抽样是 **draw #2**（`grade` 之后），本轮未对其穷举；
- 不扩大周期/种子空间研究（已冻结）。

## 6. 跨运行时证据口径（冻结）

1. **向量包**：`cross-runtime-vectors.json`，6 条 RNG + 52 条抽样（含 S01/S02/S02b），输入以**大端 IEEE 754 十六进制位模式**给出，消除各端 JSON 十进制解析干扰。
2. **报告分层**（schema `b-d05-cross-runtime-report-v2`）：
   - **诊断层**：`powBits`、`powIsOne`、`scaledBits`、`rawIndex`、`clampedIndex`、`clampTriggered`、`weight` —— 反映该运行时的原生浮点表达式，**允许**跨 libm 差异；
   - **最终层**：`selectedAlgorithm`、`selectedIndex`、`selectedWeight` —— 冻结方案 C 的结果，**验收判据**。
3. **判定规则与门禁关系**（`compareCrossRuntimeReports`）：
   - **硬门禁（任一失败直接不通过，不得放行）**：
     - `structureValid === true`（数量 / ID / 重复 / 缺失 / 多余 / 顺序）；
     - `rngExactMatch === true`（6/6 RNG 逐位一致）；
     - `alpha = 1` 最终结果与独立精确参考完全一致（含 12 条黄金向量）；
     - `bigIntAvailableOnBothSides === true`（目标环境支持 `BigInt`；**若目标环境因不支持 `BigInt` 导致编译、解析或加载失败，同样属于环境门禁失败，不得判为通过**）。
   - **自动一致性通过与非 `alpha = 1` 差异收口**：
     - `sampleSelectedExactMatch === true`（叠加上述全部硬门禁满足）表示**自动一致性通过**；
     - **非 `alpha = 1` 最终重量存在跨运行时差异时（`sampleSelectedExactMatch === false`），不得自动放行**，须逐项登记诊断层与最终层差异并提交设计负责人裁决完成收口，收口前不得判为通过。
   - **诊断层语义**：`samplePowBitDiffs` / `sampleRawIndexDiffs` / `sampleClampedIndexDiffs` 仅作诊断观测——**S01 的浮点跳桶不得被判为方案 C 失败**；反过来，**也不得用旧浮点表达式一致来冒充方案 C 通过**。
4. **已有实测**：Node v24.20.0 基线（摘要 `907e22c4`，仅快速指纹）；Node v24.20.0 vs CPython/MSVC libm 在 52 条抽样上 **4 处 `powBits` 差、3 处 `rawIndex` 差、2 处 `clampedIndex` 差**（`CR_SMP_013` 非法配置、`CR_SMP_050` 即 S02 合法配置）；Node v22.16.0 与 Node v24.20.0 在 S02 上已出现 `clampedIndex` 分歧。
5. **未实测**：Cocos Creator Web、微信 Android、微信 iOS JSC 均为 `NOT_RUN`。

## 7. 精确路径黄金向量（冻结证据）

12 条，期望值由 `ref_golden.py`（Python 整数运算）独立生成，**不依赖被测 BigInt 原型**：

| 覆盖项 | 向量 |
|---|---|
| S01 两个相邻格点 | G01（精确索引 `2^52−1`）、G02（精确索引 `2^52`，旧浮点给 `2^52+1`） |
| `n=11, j=8188362958855447` 历史边界偏移 | G03（精确 `9`，旧浮点 `10`） |
| `U=0` | G04、G06、G08 |
| `U=u_max` | G05、G07、G10、G11 |
| `n=1` | G06、G07 |
| `n=MAX_SAFE_INTEGER` | G08、G09、G10 |
| `a,b` 贴近安全整数上限 | G11、G12 |

**验收结果**：U53 契约 12/12、索引 12/12、重量 12/12、范围 12/12、安全整数 12/12。旧浮点索引与精确值不一致的 3 条（G02/G03/G12）是方案 C 的收益点，也是“不得用旧浮点表达式验收”的回归锚点。

## 8. 后续生产验收门禁（设计阶段不执行）

统一生产整改必须完成，未完成前**不得关闭 `ISS-008`**：

1. **【硬门禁】RNG 输出及状态逐位一致**：6 条 RNG 向量 `initialWords`、`finalWords`、`firstUBits`、`lastUBits`、`checksumXor32` 全等（`rngExactMatch === true`）。
2. **【硬门禁】`alpha = 1` 最终重量映射与独立精确参考完全一致**：全部合法 `n` 走精确 `BigInt` 路径；12 条黄金向量在目标运行时全通过。
3. **【硬门禁】BigInt 运行环境支持与性能**：验证目标运行环境对 `BigInt` 路径的支持（运行期不可用时报 `alpha1-bigint-unavailable` 属环境门禁失败；**目标环境不支持 `BigInt` 导致编译、解析或加载失败时，同样属于环境门禁失败，不得判为通过**）及性能（Node 实测 128–176 ns/op，5 万次 6.4–8.8 ms）。
4. **自动一致性通过与非 `alpha = 1` 差异裁决**：
   - `sampleSelectedExactMatch === true`（且上述硬门禁及结构校验全通过）表示**自动一致性通过**；
   - 非 `alpha = 1` 的 `powBits`、原始索引、夹取后索引、最终重量差异必须**逐项**登记（不得合并成单一“通过/失败”）；
   - **非 `alpha = 1` 最终重量存在跨运行时差异时，不得自动放行**，须提交设计负责人逐项裁决并完成收口；**已接受的非线性浮点限制不等于提前批准所有正式配置的跨平台结果差异**。
5. **真机验证**：Cocos Web、微信 Android、微信 iOS JSC 三端真机运行 58 条向量并归档原始 JSON。
6. **`R2-N05` 与 B-D01 边界**：保留原始冲突证据，生产阶段更新注释并补充 B-D01 边界测试。
7. **完整回归与性能验收**：按既有计划执行完整生产回归及规定的性能验收。

## 9. `engineVersion` 兼容性要求

- **B-D05 不单独升级 `engineVersion`**。
- 理由：冻结公式、夹取规则、RNG 算法/种子派生/消费次数均未改变；方案 C 仅把 `alpha = 1` 的边界格点从浮点舍入值改为精确数学值（当前生产 `game-core` 尚无正式权重抽样器，无存量回放）。
- **统一生产整改前**必须由设计负责人确认：冻结版本规则、历史 Attempt 与计算快照的兼容性义务；若跨专项统一升级，则按该裁决执行。

## 10. 冻结文件清单

`reports/design/BE-002-B/company/B-D05/`：

| 文件 | 作用 |
|---|---|
| `FREEZE.md` | 本文件：裁决、算法、限制、四口径、RNG 结论、跨运行时口径、门禁、版本要求 |
| `REPORT.md` | 专项报告（R1 冻结归档版，含 §5 冻结要点） |
| `ANALYSIS.md` | 理论分析（R2 措辞校正：充分条件、单调非降） |
| `VECTORS.md` | 向量清单（含 §7 黄金向量表） |
| `DECISIONS_REQUIRED.md` | 裁决记录（D1 关闭，D2–D5 转门禁） |
| `evidence/proto-sampler.ts` | 影子原型（含方案 C） |
| `evidence/cross-runtime-runner.ts` | v2 运行器：诊断层 + 最终层、分层比较器 |
| `evidence/run-cross-runtime.ts` | 从既有向量包重建 v2 报告（不重跑基准） |
| `evidence/cross-runtime-vectors.json` | 6 RNG + 52 抽样向量包 |
| `evidence/cross-runtime-v8-out.json` | Node/V8 v2 基线报告（摘要 `907e22c4`） |
| `evidence/gen-golden-vectors.py` | 黄金向量生成器（U53 位模式自校验） |
| `evidence/golden-vectors-in.json` | 12 条黄金输入 |
| `evidence/ref_golden.py` | **独立精确参考**（Python 整数，不依赖 BigInt） |
| `evidence/golden-exact-out.json` | 12 条精确期望值 |
| `evidence/run-goldens.ts` | 方案 C 对精确参考的逐条验收 |
| `evidence/golden-out.json` / `golden-out.txt` | 黄金验收原始输出（12/12） |
| `evidence/cross-runtime-out.txt` | v2 报告重建输出 |
| `evidence/xoshiro-construct.ts` | 状态构造与周期证明辅助 |
| `evidence/run-experiments.ts` | R1 主实验脚本（本轮未重跑） |
| `evidence/ref_exact.py` / `ref-exact-out.json` | R1 高精度参考（本轮未重跑） |
| `evidence/v8-experiments-out.json` | R1 实验汇总（本轮仅同步摘要指针） |
| `evidence/b-d05.test.ts` / `test-out.txt` | 24/24 自动化测试 |
| `evidence/COMMANDS.md` | 命令、退出码、未执行项 |
| `evidence/zero-mod-out.txt` | 零生产修改证明 |

## 11. 冻结时的验证状态

| 项 | 结果 |
|---|---|
| B-D05 自动化测试 | **24/24 PASS**（R1 19 项 + 冻结新增 T6-01～T6-05） |
| 黄金向量对独立精确参考 | **12/12**（U53 契约/索引/重量/范围/安全整数） |
| 跨运行时 v2 报告重建 | exit `0`；`selected exact match: true`、`diagnostic exact match: true`、`bigInt available: true` |
| 真机（Cocos / 微信 Android / 微信 iOS JSC） | **`NOT_RUN`** |
| `ISS-008` | **OPEN** |

## 12. 归档阶段完成的三项定点收尾与四项表述修正

**定点收尾**（不改变算法）：

1. 跨运行时验证器覆盖方案 C：新增 `selectedAlgorithm` / `selectedIndex` / `selectedWeight`，比较器区分诊断层与最终层；S01 诊断跳桶不再误判方案 C，也不能用旧浮点表达式冒充通过。
2. 精确路径黄金向量：12 条，期望值来自独立 Python 整数参考。
3. 生产验收门禁登记：见 §8。

**表述修正**：

1. `n ≤ 3·2^51` 是 `alpha = 1` 原浮点抽样**无跳桶的充分保证条件**；不声称超过阈值的每个 `n` 必然跳桶。
2. S01 的浮点映射是**单调非降**，不是严格单调；桶 `2^52` 不可达依赖“相邻格点 + 整数输出 + 单调非降”三者，且只对该 `n` 成立。
3. S02/S02b 的跨运行时风险**保留**；未证明对应桶全域不可达。
4. 已接受的非线性浮点限制**不等于**提前批准所有正式配置的跨平台结果差异（§8 第 4 条）。
