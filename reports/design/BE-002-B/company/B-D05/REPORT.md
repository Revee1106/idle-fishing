# BE-002-B / B-D05 专项报告：U53 实际抽样与格点可达性

- **任务编号**：B-D05（关联问题：`ISS-008`）
- **任务性质**：设计论证、影子原型、定点实验及跨运行时验收方案设计（**非生产整改，不关闭 ISS-008，不宣布 BE-002 / IF-002 通过**）
- **工作区与基线**：`E:\idle-fishing-temp\be002-b-design` · 分支 `design/be002-b-company` · 起点父提交 `c10341664dafc9c774ba401a436b2a630651689d`（B-D04 冻结归档，`origin/design/be002-b-company` 一致）
- **基线参照**：`main = 6115f52e95866e577ac1424a8be8d8ab74c34253`；`origin/dev/be-002 = 01c2951f259b54b0ee0fa1e2794adf059932f9a2`（本地无 `dev/be-002` 分支，未触碰）
- **实测环境**：Node.js `v24.20.0`（V8 `13.6.233.17-node.41`）、Python `3.14.3`（`mpmath 1.3.0`，`dps=100` + `iv` 区间算术 + MSVC CRT libm）、Windows x64。Cocos Web / 微信 Android / 微信 iOS JSC 均为 **`NOT_RUN`**。
- **前置裁决遵守**：完整继承 B-D01（逆 CDF 理论跨度 $\ge 2^{-53}$、等号接受、`UNRESOLVED` 阻断）、B-D02（方案 A）、B-D03（已批准 `ratio` 方案）、B-D04（`FREEZE.md`）；**未以浮点格点可达性替代 B-D01 理论跨度认证**。

证据等级标记：`[证明]` 严格数学证明；`[机检证明]` 基于生产代码抽取对象并经 Node/Python 双机检；`[生产实测]` 直接调用正式生产函数；`[原型实测]` 影子原型与独立 Python/mpmath 复核；`[引用]` 复用既有 `EVIDENCE/03-oracle` 与 `04-probe`（未重跑）；`[NOT_RUN]` 无实测环境。

---

## 1. 核心结论总览

1. **四种口径严格分离**（详见 [ANALYSIS.md §1](ANALYSIS.md)）：
   - **口径 A（精确实数逆 CDF 跨度）**：配置合法性的唯一权威判据（B-D01）；
   - **口径 B（精确数学抽样器在 U53 格点上的可达性）**：在合法定义域内，末桶精确可达 $\iff s_{n-1} \ge 2^{-53}$；通过 B-D01 $\implies$ **每个桶（含全部中间桶）在口径 B 均至少含 1 个 U53 格点** `[证明]`；
   - **口径 C（binary64 实际抽样表达式）**：受 `Math.pow` 实现近似及 binary64 乘法舍入影响，会与口径 B 在边界处产生少量格点偏移，甚至在 B-D01 拒绝区域仍能到达末桶（ISS-008）；
   - **口径 D（xoshiro128** 状态空间与正式种子序列）**：全合法状态空间 $S^*$ 中任意目标 U53 均精确构造可达，且全周期 $2^{128}-1$（含步长 2 的 `nextU53`）构成单环遍历全部 $S^*$；但正式 `deriveStreamWords` 首抽穷举 0 命中 $U=0/2^{-53}/u_{\max}$，且有限游戏时长内无单格点必中保证。
2. **U53 格点构造零误差** `[证明 + 生产实测 + Fraction 复核]`：生产 `u53FromTwoNext32` 精确输出 $j/2^{53}$，$j \in [0, 2^{53}-1]$；$U=0$ 合法，$U=1$ 数学上不可能产生，$u_{\max} = 1 - 2^{-53}$；每次 `nextU53` 恰好消费 2 次 `next32`；17 组边界向量与精确有理数 17/17 零偏差。
3. **ISS-008 反例已复现并完整定性** `[原型实测 + 引用 P026/P030]`：$n=11, \alpha=858477780502745, U=u_{\max}$ 下，B-D01 判 `REJECT (LAST_BELOW)`，mpmath 精确数学值为 `9.999999999999999754…`（精确索引 `9`），而 V8 与 MSVC libm 均因 `pow` 舍入到 `10/11` 附近最近 double（`0.9090909090909091`）使 `11 * pow === 10`、未夹取即得索引 `10`。这证明**浮点末桶可达仅是半 ulp 舍入假象，绝不构成配置合法性依据**。
4. **小 $\alpha$ 夹取扫描与重要纠偏** `[证明 + 原型实测]`：
   - V8 上 `Math.pow(uMax, alpha) === 1` 的精确最大 binary64 为 `nextDown(0.5)`（`0x3fdfffffffffffff`），$\alpha = 0.5$ 时 V8 返回 `0x3fefffffffffffff < 1`（不触发夹取）；
   - **实测跨 libm 差异**：CPython/MSVC libm 在 $\alpha = 0.5$ 时即返回 `1.0`（触发夹取），但夹取后两者均得精确索引 `n - 1`；
   - **纠偏 `HANDOFF.md` §3.4**：对 $\alpha < 0.5$，末桶极宽（占区间 $> 1/n$），仅顶部约 $\lfloor 1/(2\alpha) \rfloor$ 个格点触发 `pow === 1`（如 $\alpha = 0.3$ 仅 $u_{\max}$ 1 点、$\alpha = 0.1$ 仅 4 点、$\alpha = 0.01$ 仅 49 点），其下方海量格点无需夹取即落入末桶；且凡触发 `pow === 1` 处，口径 B 精确索引必然已是 $n - 1$，夹取**只修复 IEEE 754 在 $1^-$ 的表示越界（并防止高 $b$ 时突破 `MAX_SAFE_INTEGER`），不掩盖任何错误**。
5. **中间桶边界与单调性** `[证明 + 原型实测]`：12 组代表性配置共 321 个边界窗口点中，V8 全部单调、0 桶跳过，与精确参考有 25 处 1~4 格点微移（包括 $\alpha = 1$ 纯乘法舍入造成的 1 格点微移）；证明了 $\alpha = 1$ 时任意 $n \le 2^{53}-1$ 永不跳过桶；同时明确 ECMA-262 对 `Math.pow` 无规范级单调性或全域误差界保证。
6. **xoshiro128** 可达性五层结论完整落盘** `[证明 + 机检证明 + 生产实测]`：
   - 输出混淆 $F$ 与 `mix32` 均为双射；给出任意 $(r_1, r_2)$ 及任意 $j \in [0, 2^{53}-1]$ 的闭式状态构造并在生产 `next32`/`nextU53` 上 8/8 验证（含 $U=0$ 与 $u_{\max}$）；
   - 全合法状态空间 $S^*$ 中每个 $j \ge 1$ 有 $2^{75}$ 个合法态，$j = 0$ 有 $2^{75}-1$ 个合法态；
   - 穷举验证全部 $2^{32}$ 正式 `rootSeed` × 全部流名在首次 `nextU53` 上命中 $U=0$、$2^{-53}$、$u_{\max}$ 的次数均为 **0**；
   - 从生产 `next32` 抽取 $128 \times 128$ $\mathbb{F}_2$ 矩阵并经 Node/Python 双机检证明 $T$ 与 $T^2$（`nextU53` 步长 2）均具有唯一全周期 $2^{128}-1$ 单环，故任意正式初始态在完整周期内必达全部 $S^*$；
   - 明确**有限游戏时长内无保证**，具体种子到目标态的步距（$\mathbb{F}_{2^{128}}^\times$ 离散对数）列为未证/不追求项。
7. **跨运行时结论与可复用方案**：已实测 Node/V8 与 CPython/MSVC libm（46 条抽样向量中 3 处 `pow` 位差、2 处原始索引差）；Cocos Web / 微信 Android / 微信 iOS JSC 标记 `NOT_RUN`；已交付零 Node 依赖的 `cross-runtime-vectors.json`（52 条）与 `cross-runtime-runner.ts` 供 BE-002 最终跨运行时验收直接复用。

---

## 2. 专项一至专项五实测摘要

### 2.1 专项一：U53 格点构造（`packages/game-core/src/random/xoshiro.ts`）

- **数学证明**：`hi = first >>> 5 ∈ [0, 2^27-1]`，`lo = second >>> 6 ∈ [0, 2^26-1]`，$j = hi\cdot 2^{26} + lo \in [0, 2^{53}-1]$ 精确落在 binary64 整数区间，除以 $2^{53}$ 仅指数减 53，0 舍入误差；$U=0$ 合法，$U=1$ 不可达，$u_{\max}=1-2^{-53}$；`nextU53` 严格调用两次 `next32`。
- **生产函数定点实测**：17 条边界用例（0、最小非零 $2^{-53}$、`first`/`second` 最低保留位与丢弃位、`hi/lo` 进位点、$u_{\max}$ 及相邻 $1-2\cdot 2^{-53}$/$1-3\cdot 2^{-53}$）全部 17/17 与 Python `Fraction` 零偏差；3 组正式流验证 `nextU53` 与手调两次 `next32` 状态及输出逐位一致；`assertValidWords`/`deriveStreamWords` 异常入参拒绝正常。详见 [ANALYSIS.md §2](ANALYSIS.md) 与 [VECTORS.md §1](VECTORS.md)。

### 2.2 专项二：理论格点与重量档位映射

- $U = 0 \implies w = a$（精确与 binary64 一致）。
- 末桶非空（口径 B）$\iff ((n-1)/n)^{1/\alpha} \le 1 - 2^{-53} \iff s_{n-1} \ge 2^{-53}$（与口径 A 末桶判据严格等价）。
- 首桶 $I_0 = [0, s_0)$ 恒含 $U=0$，与 $s_0 \ge 2^{-53}$（等价于至少含 $j=0, 1$ 两格点）是两个独立问题。
- 区间宽度 $\ge 2^{-53} \implies$ 至少含 1 格点（充分不必要）；故通过 B-D01 后，口径 B 下全部中间桶与两端桶均保证非空。
- 覆盖 $n = 1, 2, 11, 100, 1000, 9007199254740736, 2^{53}-1$（20 条向量 B-D01 与 mpmath 20/20 一致）；当 $n = 2^{53}-1$ 时仅有 $\alpha = 1.0$ 通过 B-D01。
- 最终 `a + clampedIndex` 恒满足 $a \le a + k_{\text{clamp}} \le b \le 2^{53}-1$（精确安全整数）；反例 `T2_high_a_b_maxsafe_small_alpha` 证明不夹取时 `a + rawIndex = 2^53` 同时越出档位与安全整数范围。详见 [ANALYSIS.md §3](ANALYSIS.md)。

### 2.3 专项三：Math.pow 舍入、夹取与中间桶

- **ISS-008 反例（$n=11, \alpha=858477780502745, U=u_{\max}$）**：

  | 指标 | 值 |
  |---|---|
  | B-D01 理论跨度认证（口径 A） | `REJECT`（`LAST_BELOW`，精确 $s_{10} - 2^{-53} \approx -2.86 \times 10^{-32}$） |
  | mpmath 精确 $n \cdot u_{\max}^\alpha$（口径 B） | `9.99999999999999975404120928…` $\implies$ **精确索引 = `9`** |
  | Node/V8 `Math.pow(uMax, alpha)` | `0.9090909090909091`（`0x3fed1745d1745d17`） |
  | Node/V8 `11 * pow` | `10`（`0x4024000000000000`） |
  | Node/V8 `floor` 未夹取索引 / 夹取后索引 | **`10`** / **`10`**（未触发夹取） |
  | CPython/MSVC libm `floor` / 夹取后索引 | **`10`** / **`10`** |
  | 保留的历史冲突测试 | `rework02-invariants.test.ts:455-459` 未修改，冲突事实保留 |

- **小 $\alpha$ 夹取依赖扫描**：覆盖 $\alpha \in \{0.01, 0.1, 0.3, 0.49, \text{step}(-2), \text{nextDown}(0.5), 0.5, \text{nextUp}(0.5), \text{step}(+2)\} \times n \in \{2, 11, 100, 1000\} \times 4$ 个顶部格点共 144 个网格点，加上 $u_{\max} - k\cdot 2^{-53}$（$k=0..3$）的 4 组全 binary64 二分扫描。
  - V8 `pow(uMax, alpha) === 1` 的最大 binary64 为 `0.49999999999999994`（`nextDown(0.5)`，`0x3fdfffffffffffff`）；`0.5` 返回 `0x3fefffffffffffff < 1`。
  - CPython/MSVC libm 在 `0.5` 即返回 `1.0`（导致 4 个 $n$ 在 `uMax` 上出现 `powIsOne` 差异，但夹取后索引全部与 V8 及精确参考一致）。
  - 全部 144 点中凡触发夹取处，精确数学索引 100% 原本即为 $n-1$。
- **中间桶边界**：12 组代表性配置（321 个窗口点）+ 3 组极端尾扫描（各 25/500 点）+ 3 组极端头扫描（各 25 点），V8 全部单调非降、0 桶跳过；与精确参考存在 25 处 1~4 格点边界微移（含 $\alpha=1$ 纯乘法舍入移位 1 格点，及 $B^*(n)$ 边界 `j=1` 由 0 移至 1）。详见 [ANALYSIS.md §4](ANALYSIS.md) 与 [VECTORS.md §2–§4](VECTORS.md)。

### 2.4 专项四：xoshiro128** 输出可达性

- 输出函数 $F(s_1) = \text{rotl}_{32}(s_1 \cdot 5, 7) \cdot 9 \bmod 2^{32}$ 与 `mix32` 均为 $\mathbb{Z}/2^{32}\mathbb{Z}$ 双射（$5^{-1} = \text{0xcccccccd}$，$9^{-1} = \text{0x38e38e39}$）。
- 第 2 次输出仅依赖 $n_1 = s_0 \oplus s_1 \oplus s_2$，因此任意 $(r_1, r_2)$ 可由 $s_1 = F^{-1}(r_1), n_1 = F^{-1}(r_2), s_2 = s_0 \oplus s_1 \oplus n_1$（取 $s_0 = 0, s_3 = 1$ 恒非零）直接构造；8 组目标状态（含 $U=0$、$2^{-53}$、$0.5$、$u_{\max}$ 两端字及任意内部点）在生产 `next32`/`nextU53`/`assertValidWords` 上 8/8 通过。
- 五层区分（详见 [ANALYSIS.md §5.3](ANALYSIS.md)）：
  1. 任意非全零态 $S^*$：全可达（每 $j \ge 1$ 有 $2^{75}$ 态，$j=0$ 有 $2^{75}-1$ 态）；
  2. `deriveStreamWords` 初始态首抽：至多覆盖 $2^{32}/2^{53} = 2^{-21}$ 格点，穷举证明 $U=0, 2^{-53}, u_{\max}$ 命中数为 **0**；
  3. 连续 `next32` 转移：Node/Python 双机检证明 $M_T$ 周期 $2^{128}-1$ 单环，所有正式初始态经足够多步必达任意目标态；
  4. `nextU53` 步长 2 转移：因 $\gcd(2, 2^{128}-1) = 1$ 且双机检 $(M_T^2)^{2^{128}-1}=I$、全部 9 素因子真除数非 $I$，步长 2 仍为唯一 $2^{128}-1$ 单环；
  5. 有限游戏时长：无必中保证，具体步距求解属 $\mathbb{F}_{2^{128}}^\times$ 离散对数，列为未证/不追求项。

### 2.5 专项五：跨运行时行为

- **规范级确定操作**：`uint32` 位运算（`^ | & << >>>`）、`Math.imul`、binary64 基本四则与 `Math.floor`/`min`/`max`、`BigInt` —— 因此 `xoshiro.ts` 与 B-D01 认证判定在所有合规 ES 引擎上具有确定语言语义。
- **实现近似操作**：`Math.pow`（ECMA-262 §21.3.2.26）。已在 Node/V8 与 CPython/MSVC libm 之间实测出 3 处 `pow` 位差与 2 处原始索引差（`CR_SMP_009`, `CR_SMP_013`, `CR_SMP_025`）。
- **真机与浏览器环境**：Cocos Creator Web、微信小游戏 Android、微信小游戏 iOS JSC、Android 多机型全部标记 **`NOT_RUN`**，不做逐位一致推测。
- **后续可复用交付**：`evidence/cross-runtime-vectors.json`（6 RNG + 46 抽样）与 `evidence/cross-runtime-runner.ts`（无 Node 专属 API），协议见 [VECTORS.md §6](VECTORS.md)。

---

## 3. 设计建议（回应任务书 §11 全部 7 项）

| # | 议题 | 建议 | 核心证据依据 |
|---|---|---|---|
| 1 | 是否保持冻结重量抽样公式 | **保持不变** | 在全部 B-D01 合法配置上端点正确、小 $\alpha$ 夹取精确、中间桶 321 点单调 0 跳过；无需为极端浮点舍入扩大复杂度。 |
| 2 | 极端浮点越界是否继续通过最终夹取处理 | **继续通过最终夹取 `[a, b]` 处理** | 已证明凡触发 `pow === 1` 时精确索引必为 $n-1$；夹取纯修复 $1^-$ 浮点越界、保证 `a + index` 安全整数不变式，并抹平 $\alpha=0.5$ 处的跨 libm 原始索引差异。 |
| 3 | 理论跨度认证与运行时抽样验收的职责切分 | **严格分层** | 配置侧（B-D01，口径 A）是配置合法性的唯一零依赖权威判据；运行侧（口径 C/D）仅验证 PRNG 逐位一致、冻结公式实现合规与目标运行时 `Math.pow` 回归，绝不用浮点可达反推配置合法。 |
| 4 | 是否存在必须在生产阶段整改的浮点抽样问题 | **不存在需修改公式或替换算法的缺陷；仅需按冻结公式落地正式抽样器** | 生产 `packages/game-core` 尚无重量抽样器函数（`HANDOFF.md` §3.4）；落地时实现冻结公式并强制最终夹取 `[0, n-1]`（`[a, b]`）即可。 |
| 5 | 跨平台 `Math.pow` 不一致是否立即统一实现 | **推迟至 BE-002 最终跨运行时真机验收后由负责人裁决** | 目前 iOS JSC / 微信真机 `NOT_RUN`；不引入未经批准的第三方/WASM 数学库，先用本轮交付的 52 条向量包实测真机数据再按 doc 19 §3 裁决。 |
| 6 | ISS-008 仍有哪些未解决事项 | **4 项待闭环** | ① 负责人裁决 [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md) D1–D6；② 生产 `game-core` 落地正式重量抽样器；③ Cocos Web / 微信 Android / 微信 iOS JSC 真机运行 52 条跨运行时向量；④ 依据真机实测决定是否需要跨端统一 `pow` 及更新 `R2-N05` 注释。 |
| 7 | 是否涉及 `engineVersion` 变更及其依据 | **B-D05 自身建议不触发升级；若后续真机验收后决定替换 `Math.pow`，则届时须升级** | 本轮建议保持冻结抽样公式、夹取与 RNG 算法/消费次数完全不变（doc 19 §3）；BE-002 整体是否升级 `engineVersion` 与 B-D01/B-D03 一并由负责人裁决。 |

---

## 4. 风险与未解决边界

1. **iOS JSC 与多机型 `Math.pow` 行为未实测**（`NOT_RUN`）：存在在 B-D01 合法边界上与 V8 产生 1 ulp `pow` 差或单格点偏移的可能；已由跨运行时验收向量覆盖并待真机实测。
2. **非 $\alpha=1$ 极端边界跨未知引擎的单调性与零桶跳过无规范级证明**：ECMA-262 不约束 `Math.pow` 单调性与全域 ulp 误差界。
3. **有限游戏时长内单格点命中无保证**：PRNG 全周期单环性质不构成有限游戏时长内必抽到 $U=0$ 或 $u_{\max}$ 的保证。
4. **生产抽样器尚未落地**：当前 `packages/game-core` 无重量抽样器源码，本轮所有抽样实测均基于 B-D05 影子原型完成，正式生产落地后须执行回归验收。

---

## 5. 交付物与验证清单

全部新增文件均位于 `reports/design/BE-002-B/company/B-D05/`（零生产修改，详见 `evidence/zero-mod-out.txt`）：
- [REPORT.md](REPORT.md)（本报告）
- [ANALYSIS.md](ANALYSIS.md)（完整数学证明与五层可达性论证）
- [VECTORS.md](VECTORS.md)（定点验收向量与 BE-002 跨运行时验收协议）
- [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md)（D1–D7 待裁决事项）
- `evidence/proto-sampler.ts`、`evidence/xoshiro-construct.ts`、`evidence/cross-runtime-runner.ts`、`evidence/run-experiments.ts`、`evidence/ref_exact.py`、`evidence/b-d05.test.ts`
- `evidence/v8-experiments-out.json`、`evidence/ref-exact-out.json`、`evidence/cross-runtime-vectors.json`、`evidence/cross-runtime-v8-out.json`、`evidence/test-out.txt`、`evidence/COMMANDS.md`、`evidence/zero-mod-out.txt`

测试通过情况：`node --test reports/design/BE-002-B/company/B-D05/evidence/b-d05.test.ts` **16/16 PASS**（exit code 0）；`run-experiments.ts` exit 0；`ref_exact.py` exit 0。
