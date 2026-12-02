# BE-002-B / B-D05 专项报告（R1 整改版）：U53 实际抽样与格点可达性

- **任务编号**：B-D05 · **R1 审核整改**（关联问题：`ISS-008`）
- **审核基线**：初版提交 `4db4009d0345e2f805c771b7df2e1d75205e7bbe`（审核结论：`B-D05_REVISION_REQUIRED`；本轮针对阻塞项 S01/S02 与全部 7 项非阻塞意见完成定点修订）
- **任务性质**：设计论证、影子原型、定点实验及跨运行时验收方案设计（**非生产整改，不关闭 ISS-008，不宣布冻结，不进入 B-D06**）
- **工作区与分支**：`E:\idle-fishing-temp\be002-b-design` · 分支 `design/be002-b-company` · `main = 6115f52e95866e577ac1424a8be8d8ab74c34253` · `origin/dev/be-002 = 01c2951f259b54b0ee0fa1e2794adf059932f9a2`
- **实测环境**：Node.js `v24.20.0`（V8 `13.6.233.17-node.53`）、Python `3.14.3`（`mpmath 1.3.0`，`dps=100` + `iv` + `Fraction` + MSVC CRT libm）、Windows x64；独立审核参照环境 Node.js `v22.16.0`。Cocos Web / 微信 Android / 微信 iOS JSC 均为 **`NOT_RUN`**。

证据等级标记：`[证明]` 严格数学证明；`[条件证明]` 依赖显式前提的数学证明；`[机检证明]` 基于生产代码抽取对象并经 Node/Python 双机检；`[生产实测]` 直接调用正式生产函数；`[原型实测]` 影子原型与独立 Python/mpmath 复核；`[引用]` 复用既有 `EVIDENCE/03-oracle`/`04-probe`（未重跑）；`[NOT_RUN]` 无实测环境。

---

## 1. R1 整改要点与核心结论总览

### 1.1 已批准事项（保持不动）
遵循独立审核结论，以下 9 项已批准事项原样保留：B-D01 理论跨度认证与 $2^{-53}$ 阈值（无 epsilon）、冻结重量抽样数学公式、最终 `[a, b]` 夹取规则、RNG 算法/种子派生/消费次数、不再扩大 xoshiro128** 周期与种子空间研究、暂不引入第三方 `pow`/WASM 库、保留 `R2-N05` 冲突反例、不自行升级 `engineVersion`、`ISS-008` 保持 `OPEN`。

### 1.2 阻塞项 S01 / S02 复现与原结论撤回
1. **撤回错误证明**：正式撤回初版 `ANALYSIS.md` §3.3、§4.3 及 `REPORT.md` 中“$\alpha = 1$ 在全部 $1 \le n \le 2^{53}-1$ 上 binary64 永不跳桶”的结论。
2. **精确修正定理（$\alpha = 1$）** `[证明]`：在 $m = 2^k$ 指数边界处，下侧间距 $2^{k-53}$ 与上侧间距 $2^{k-52}$ 不相等，跳桶条件为 $n/2^{53} \ge 1 - 2^{k-54}$（最小值 $3/4$ 在 $k=52$）。故 binary64 表达式 $\lfloor \text{fl}(n \cdot (j/2^{53})) \rfloor$ **仅在 $1 \le n \le 3\cdot 2^{51} = 6755399441055744$ 时保证永不跳桶**；当 $n > 3\cdot 2^{51}$ 时发生确定性跳桶。
3. **S01 在 Node v24.20.0 + Python Fraction 精确复现** `[原型实测]`：
   - $a = 1, b = 9007199187631986$（$n = 9007199187631986 > 3\cdot 2^{51}$，B-D01 合法，$1/n > 2^{-53}$），$\alpha = 1$；
   - $j_1 = 4503599660924999$：精确乘积 `4503599627370495.74999894…`（精确索引 `4503599627370495`），binary64 乘积 `4503599627370495.5`（索引 `4503599627370495`）；
   - $j_2 = 4503599660925000$：精确乘积 `4503599627370496.74999893…`（精确索引 `4503599627370496`），binary64 乘积 `4503599627370497`（索引 **`4503599627370497`**）；
   - 因 $\alpha = 1$ 乘法与 `floor` 严格单调，桶 **`4503599627370496` ($= 2^{52}$) 在全部 $2^{53}$ 个格点上全域不可达**。
4. **S02 跨 V8 版本差异实测与 S02b（Node 24 自身合法非 $\alpha=1$ 跳桶）** `[原型实测]`：
   - **S02**（$n = 9007199254740989, \alpha = 1.0000000000000002$，B-D01 合法，$s_{n-1} - 2^{-53} \approx +1.23259516441 \times 10^{-32}$；$j_1 = 6279819320405417 \to j_2 = 6279819320405418$）：
     - 精确索引：`6279819320405414 -> 6279819320405415`（增量 `+1`）；
     - 独立审核 **Node v22.16.0** 与 **CPython 3.14.3 / MSVC CRT libm**：`6279819320405414 -> 6279819320405416`（**局部跳跃 `+2`**，`powBits = 0x3fe64f765fd8adaa`）；
     - 当前 **Node v24.20.0（V8 `13.6.233.17-node.53`）**：`6279819320405414 -> 6279819320405415`（增量 `+1`，`powBits = 0x3fe64f765fd8ada9`）。保留 Node 22 反例口径，明确记录为**同一 B-D01 合法配置上的跨 V8 版本实测分歧**；因非 $\alpha=1$ 单调性未证，仅称“局部索引跳跃”，不声称全域不可达。
   - **S02b（Node v24.20.0 自身复现）**：$n = 9007199187631986, \alpha = 1.0000000000000002$（B-D01 合法，$s_{n-1}-2^{-53} \approx +8.27 \times 10^{-25}$），$j_1 = 4503599660925000 \to j_2 = 4503599660925001$，精确 `...96 -> ...97`，而 **Node v24.20.0 与 MSVC libm 均给出 `4503599627370495 -> 4503599627370497`（局部跳跃 `+2`）**。
5. **诚实界定**：**理论格点可达性（口径 B）绝不等同于实际浮点实现可达性（口径 C）**。

### 1.3 七项非阻塞审核意见全部落盘
1. **小 $\alpha$ 夹取三层区分**（[ANALYSIS.md §4.2](ANALYSIS.md)）：区分“正确舍入前提下的条件证明（$U^\alpha \ge 1 - 2^{-54}$）”、“Node/V8 与 MSVC 144 点实测（100% 精确索引为 $n-1$）”、“未测运行时若 `pow` 向上偏 $\ge 1$ ulp 且 $n \sim 2^{53}$ 的理论偏移风险”。
2. **全周期无幂零补证**（[ANALYSIS.md §5.3](ANALYSIS.md)）：补充特征 2 域上 $f(x) = x^{2^{128}-1} - 1$ 形式导数 $f'(x) = x^{2^{128}-2}$ 与 $f$ 互素、$m(x)$ 无重因子的论证，严格排除非平凡幂零 / Jordan 块。
3. **流首抽与 `individual` 首次重量抽样区分**（[ANALYSIS.md §1, §5.3](ANALYSIS.md)）：明确 0 命中穷举严格限定于流初始化后的**第 1 次逻辑抽样（draw #1）**，而 `individual` 流中首次重量抽样位于 `grade` 抽样之后（draw #2），本轮未对其穷举。
4. **跨运行时比较器结构强化**（`evidence/cross-runtime-runner.ts`）：`compareCrossRuntimeReports` 增加向量数量、ID 匹配、重复项、缺失项、多余项与顺序检查，并在 `b-d05.test.ts` T5-03 覆盖测试。
5. **`nextU53` 末态校验**（`evidence/cross-runtime-runner.ts`）：每步同时校验 `nextU53` 返回的 `u` 与实际四词末态 `state` 均与两次 `next32` 一致。
6. **`rawIndex` 与 `clampedIndex` 分离比对**：`cross-runtime-runner.ts` 与 `ref_exact.py` 独立统计 `powBitDiffs` / `rawIndexDiffs` / `clampedIndexDiffs`。
7. **S01/S02/S02b 纳入黄金向量且不以摘要替代逐向量比对**：新增 `CR_SMP_047`～`052`（52 条抽样 + 6 条 RNG = 58 条），显式注明 `summaryDigestHex`（`36da5459`）仅为快速指纹，绝不可替代逐向量验证。

---

## 2. 最小整改方案评估（方案 A / B / C 对比与性能实测）

详表见 [ANALYSIS.md §4.4](ANALYSIS.md) 与 [DECISIONS_REQUIRED.md D1](DECISIONS_REQUIRED.md)，核心结论如下：

| 方案 | 消除 S01 ($\alpha=1$) | 消除 S02/S02b ($\alpha \neq 1$) | 对现有配置/测试影响 | 性能实测（Node v24.20.0，200 万次） |
|---|---|---|---|---|
| **A：维持纯浮点，接受极端跳桶** | 否 | 否 | 零影响 | `Math.pow(u,1)`: `33.2–38.5 ns/op` |
| **B：对跨度 $n$ 设工程上限**（本轮不改 schema） | 是（$N_{\max} \le 3\cdot 2^{51}$） | 部分（$N_{\max} \le 2^{24}$ 消除大 $n$ 内部跳桶，但**不能**保证极近 $A^*(n)$ 的末桶不被偏小 `pow` 跳过） | 若 $N_{\max} < 9007199254740736$ 会拒绝 `R2-N05` 用例 | 同方案 A |
| **C（推荐）：$\alpha=1$ 走 `BigInt` 精确路径；$\alpha \neq 1$ 保持冻结浮点 + 夹取并披露风险** | **是（全 $1 \le n \le 2^{53}-1$ 精确无跳桶、无边界偏移）** | 否（仍存在极端 $\alpha \neq 1$ 浮点风险） | 合法配置集零影响（`R2-N05` 仍合法）；对 $\alpha=1$ 少量浮点舍入边界格点改出精确值（当前生产尚无权重抽样器，无存量回放冲突） | `BigInt`: `128.1–175.8 ns/op`（5 万次仅 **`6.4–8.8 ms`**，相对 24h `200 ms` 预算可忽略） |

### 定点性能明细（`evidence/v8-experiments-out.json`）

| $n$ | 迭代次数 | `Math.pow(u, 1)` 浮点 | `n * u` 浮点 | 方案 C `BigInt` ($\alpha=1$) | 折合 5 万次抽样耗时（`BigInt`） |
|---|---|---|---|---|---|
| `11` | `2,000,000` | `66.43 ms` (`33.21 ns/op`) | `11.09 ms` (`5.54 ns/op`) | `256.21 ms` (`128.10 ns/op`) | `6.41 ms` |
| `1000` | `2,000,000` | `71.56 ms` (`35.78 ns/op`) | `6.97 ms` (`3.48 ns/op`) | `307.31 ms` (`153.65 ns/op`) | `7.68 ms` |
| `9007199187631986` | `2,000,000` | `77.00 ms` (`38.50 ns/op`) | `32.09 ms` (`16.05 ns/op`) | `351.64 ms` (`175.82 ns/op`) | `8.79 ms` |

**本方推荐**：优先提交 **方案 C** 给设计负责人裁决（以 3 行纯整数分支、$< 9\text{ ms}/5\text{ 万次}$ 的极低成本彻底消除 $\alpha = 1$ 全域确定性跳桶与跨端差异，且不拒绝任何现有合法配置）；若负责人坚持全 $\alpha$ 零分支字面浮点实现且接受 $n > 3\cdot 2^{51}$ 的理论边缘行为，则采用 **方案 A**；两种方案均须如实接受“非 $\alpha = 1$ 极端合法配置存在浮点局部跳桶与跨运行时 `Math.pow` 风险”。

---

## 3. 五大专项复核摘要

- **专项一（U53 格点构造）**：17/17 边界向量生产函数实测 + Python `Fraction` 精确核对零偏差；`nextU53` 严格消费 2 次 `next32` 且末态四词一致。
- **专项二（理论格点与安全整数）**：口径 B 下末桶非空 $\iff s_{n-1} \ge 2^{-53}$；通过 B-D01 $\implies$ 口径 B 全桶非空；20 条大/小 $n$ 向量 B-D01 与 mpmath 20/20 一致；`a + clampedIndex` 恒保持在 $[a, b]$ 及安全整数范围内。
- **专项三（`Math.pow` 舍入、夹取、中间桶与 S01/S02）**：
  - ISS-008（$n=11, \alpha=858477780502745, U=u_{\max}$）：B-D01 `REJECT`、精确索引 `9`、V8/MSVC 索引 `10`；
  - 小 $\alpha$ 扫描（144 点 + 4 组二分）：V8 `pow(uMax, alpha) === 1` 精确上界 `nextDown(0.5)`，MSVC 在 `0.5` 即返回 `1.0`，夹取后一致且 144/144 均还原精确索引 $n-1$；
  - 中间桶（321 窗口点）+ 合法跳桶（S01/S02/S02b）：已完整记录边界偏移、S01 全域跳桶、S02 跨 V8 版本分歧与 S02b Node 24 局部跳桶。
- **专项四（xoshiro128** 可达性）**：$F$/`mix32` 双射；8/8 目标 U53 状态构造经生产 `next32`/`nextU53` 验证；流第 1 抽（draw #1）穷举 $U=0/2^{-53}/u_{\max}$ 命中 0 次（明确区别于 `individual` 流 draw #2 的首次重量抽样）；Node/Python 双机检证明 $T$ 与 $T^2$ 均为 $2^{128}-1$ 全周期单环（含奇数阶无幂零补证）；有限游戏时长无必中保证。
- **专项五（跨运行时验收）**：58 条确定性向量（6 RNG + 52 抽样，含 S01/S02/S02b）；Node v24.20.0 vs CPython/MSVC libm 在 52 条抽样向量上实测 **4 处 `powBits` 差、3 处 `rawIndex` 差、2 处 `clampedIndex` 差**（`CR_SMP_013` 非法、`CR_SMP_050` 即 S02 合法）；Cocos Web / 微信 Android / 微信 iOS JSC 标记 **`NOT_RUN`**。

---

## 4. 交付物与验证状态

全部文件严格位于 `reports/design/BE-002-B/company/B-D05/`（零生产修改，见 `evidence/zero-mod-out.txt`）：
- [REPORT.md](REPORT.md) · [ANALYSIS.md](ANALYSIS.md) · [VECTORS.md](VECTORS.md) · [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md)
- `evidence/`：`proto-sampler.ts`、`xoshiro-construct.ts`、`cross-runtime-runner.ts`、`run-experiments.ts`、`ref_exact.py`、`b-d05.test.ts`、`v8-experiments-out.json`、`ref-exact-out.json`、`cross-runtime-vectors.json`、`cross-runtime-v8-out.json`、`test-out.txt`、`COMMANDS.md`、`zero-mod-out.txt`
- **自动化测试**：`node --test reports/design/BE-002-B/company/B-D05/evidence/b-d05.test.ts` **19/19 PASS**（exit code `0`）；`run-experiments.ts` exit `0`；`ref_exact.py` exit `0`。
