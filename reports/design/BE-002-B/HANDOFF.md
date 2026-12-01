# BE-002-B-DESIGN 断点交接（WIP）

- 暂停时间：2026-12-02 约 06:30（Asia/Taipei）
- 原始任务要求：[TASK.md](TASK.md)（重建版，§15 自检原文和 §9.7 B3 向量原文缺失，见该文件说明）
- 本文件是实际进度依据。本检查点**不代表**数学论证已通过验收，ISS-007/008/009 均未关闭。
- 当前状态：未达到 `READY_FOR_DESIGN_REVIEW`。六份正式报告一份都还没写。

---

## 1. 工程身份

| 项 | 值 |
|---|---|
| 工作区（worktree） | `E:\idle-fishing-backend`（git-dir `E:/idle-fishing/.git/worktrees/idle-fishing-backend`） |
| 会话 cwd（不是工作区） | `E:\idle-fishing` |
| 分支 | `dev/be-002` |
| 暂停前 HEAD | `e5428f56fb9eba027f1c1f918d2ec75a4436086c`（= origin/dev/be-002） |
| HEAD^ | `88a6df99de9d4252b487eca6acc02ebbc2145e76` |
| main = baseline/s1-gate01 | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| 已跟踪文件数 | 933 |
| 实验目录 | `E:\idle-fishing-temp\be002-b-design`（关键文件已复制到 EVIDENCE，见 §5） |

工具链（未升级任何组件）：Node 24.20.0、npm 11.4.2、TypeScript 5.9.3、Python 3.12.6、mpmath 1.3.0、sympy 1.14.0、Cocos 3.8.8。

运行 .ts 的注意事项：Node 24 直接运行 .ts（ESM）。绝对路径 import 必须写成 `file:///E:/...`，`readFileSync` 用 `E:/...`。game-core 没有 `src/index.ts`，要从子索引导入：`math/index.ts`、`time/work.ts`、`random/xoshiro.ts`。

### 1.1 已读取的主要文件

**设计文档**
- `docs/interfaces/16-核心计算与配置接口.md`：§1 ratio；第 29、33、37、45、62、64、68、70、72 行（逐字要点见 §3.6）。
- doc 05:180、doc 10:103、doc 18:16/66/113、doc 19（算法变更需新 engineVersion；跨平台数学实现由设计负责人裁决）、doc 20:156（CFG-T04）、doc 21:182（ISS-009 挂 IF-002）。
- `ISSUES.md`、`DECISIONS.md`、`AGENTS.md`。

**源码**（哈希见 [EVIDENCE/02-source-identity.txt](EVIDENCE/02-source-identity.txt)）
- `packages/game-core/src/math/numeric.ts`：ratio 27–46、lerpCurve 53–99（第 93 行插值）、clamp 102–108、roundMicro 115–121。
- `packages/game-core/src/math/draw.ts`：weightDraw 严格 `cumulative>target` 且末项兜底；`probabilityDraw(p,u)=u<p`。
- `packages/game-core/src/time/work.ts`：safeAddMs 27、workFromMs 36、actionRateMicro 46–59、integrateWork 78–109、completionTimeMs 116–128。
- `packages/game-core/src/random/xoshiro.ts`：next32 64–78、u53FromTwoNext32 84–88、nextU53 91–95、deriveStreamWords 42。
- `packages/game-config/src/semantics.ts`：physicsOk 475–485、CFG02 可捕获检查 928–954、inverseCdfMinMass 985–995、CFG03 档位循环 1052–1062、checkPiecewise 1142–1164、requiredWorkMicro 1169–1175、checkStageWork 1181–1194、piecewiseYAt 1196–1210、maxPiecewiseYInRange 1212–1229、maxCastBaseMs 1232–1247、maxFightBaseMs 1250–1316（**第 1300 行 = ISS-009 缺陷**）、checkCfg04 1337–1442、validateSemantics 1776–1790。
- `tests/backend/be-001/config-fixtures.ts`、`tests/backend/be-001/rework02-invariants.test.ts`（R2-N05 425–458、R2-N07 591–623）、`tests/backend/be-002/time-work.test.ts:103`。

---

## 2. 任务进度

| # | 任务 | 状态 | 说明 |
|---|---|---|---|
| T0 | 身份核验、构建与基线测试 | COMPLETED | EVIDENCE/00、01、02。be002 60/60、be001 137/137，构建退出码 0 |
| T1 | 源码与设计文档审查 | COMPLETED | 见 §1.1 |
| T2 | 精确 oracle（Python/mpmath） | COMPLETED | 4602 点，EVIDENCE/03-oracle |
| T3 | 当前生产实现探针（72 条记录） | COMPLETED | EVIDENCE/04-probe |
| T4 | 将实验产物复制到 EVIDENCE | COMPLETED | 哈希一致，见 EVIDENCE/03-copy-log.txt |
| T5 | 影子原型（精确 ratio、lerp 命中、无 epsilon 跨度判定、maxFightBaseMs 方案 A/B） | PENDING | 一行原型代码都还没写 |
| T6 | 在影子 game-config 上跑当前/A/B 三方案 + B3 向量 | PENDING | |
| T7 | B2 补充：pow(uMax,α)=1 的夹取依赖扫描 | PENDING | 现有只有 5 个 α 的点测 |
| T8 | 性能脚本与输出（24h、切片、连续=切片） | PENDING | |
| T9 | 六份正式报告（中文） | PENDING | |
| T10 | 结束态零修改证明、22 条自检、12 项最终回复 | PENDING | |

按专项：

| 专项 | 状态 | 已完成 | 未完成 |
|---|---|---|---|
| B0-01 ratio | IN_PROGRESS | 缺陷已用生产代码复现（P001–P007） | 精确 ratio 原型、验收向量、报告 |
| B0-02 lerpCurve | IN_PROGRESS | 缺陷已复现（P008–P017） | 命中控制点 + 防溢出凸组合原型、报告 |
| B1 逆 CDF 理论跨度 | IN_PROGRESS | 精确阈值公式已证明，oracle 完成，当前规则 13/4602 判错 | 无 epsilon 认证判定原型，需在 4602 点上 0 分歧 |
| B2 U53 实际抽样 | IN_PROGRESS | 格点结构、V8/libm 越界、α<0.5 时 pow(uMax)=1 已观测 | 夹取依赖扫描；跨平台 pow 与 xoshiro 是否产出 j=2^53−1 仍未验证 |
| B3 物理失败时间模型 | IN_PROGRESS | 缺陷定位在 semantics.ts:1300，R2-N07 冲突已复现 | 方案 A/B 原型、约 26 条 B3 向量、FIGHT_TIME_MODEL.md |
| A/B 数值一致性 | IN_PROGRESS | 三组均已探针（P040–P066） | 写入报告与验收向量 |
| 最终报告整理 | PENDING | 无 | 六份报告、自检、最终回复 |

---

## 3. 已经形成的结论

标记：**[证明]** 已严格证明；**[实测]** 生产代码或 V8/libm 观测，可复现；**[假设]** 暂定，未验证；**[待定]** 需设计负责人裁决。

### 3.1 B0-01 ratio

- [实测] `ratio(a,k,d)` 在 `tScaled=(k/m)*d` 下溢为 0 时得到 `value=aScaled/aScaled=1`，伪造出 1。复现：
  - `ratio('1',1e-100,1e308)` 精确值约 1e-208 的补，返回 1（P001）
  - `ratio('1',1e-308,1e308)` 返回 1（P002）
  - `ratio('1',1e-300,1e300)` 精确值 **0.5**（K·D=1），返回 1（P003）。这是最清楚的反例
  - `ratio('1',5e-324,1)` 返回 1（P007）
- [实测] `ratio('1',1e308,1e308)` 抛 NUMERIC_LIMIT（P005），A 为 10^309 位时抛 NUMERIC_LIMIT（P006）。这两条符合 doc 16 §1"当前先 NUMERIC_LIMIT，不隐式返回 1"。
- [证明] numeric.ts:20–21 的注释"(K/M)*D 中间下溢无害"是错的：问题在于 K·D 的乘积本身可以正常表示，但缩放顺序 (K/M)·D 让它下溢。
- 推荐方向（未做原型）：先算 K·D 的精确有理数（binary64 → 整数比，BigInt），再计算 A/(A+K·D) 并舍入一次；K·D 超出范围时按 doc 16 §1 抛 NUMERIC_LIMIT。[待定] 具体精确化方法需设计负责人批准。

### 3.2 B0-02 lerpCurve / piecewiseYAt

- [实测] x 恰好等于中间控制点时，现有插值 `a.y+dy*t` 在 t=1 时抵消：`[0,1e308]→[1,1]` 在 x=1 处返回 **0**（精确 1）（P008）。3 点曲线（P009）和 semantics 侧 piecewiseYAt（P012）同样失败。
- [实测] `maxPiecewiseYInRange([0,-1.7e308],[2,1.7e308],1,2)` 返回 0，精确值 1.7e308（P015）。原因是 `Number.isFinite(best)?max(0,best):0` 把非有限值静默改成 0。
- [实测] piecewiseYAt 在 dy 溢出时返回 NaN 或 Infinity（P016 记为 "NUM:Infinity"，预测是 NaN；两种都不是合法曲线值）。
- [实测] lerpCurve 在 dy 溢出时走 `a.y*(1-t)+b.y*t` 分支，结果正确（P010）。
- [实测] 曲线的 y 在 schema 中没有上界。
- 推荐方向（未做原型）：命中控制点时直接返回该点 y（覆盖 t=0 和 t=1）；内部插值用不会溢出的凸组合；maxPiecewiseYInRange 遇到非有限值抛错或拒绝配置，不能映射为 0。[待定] 是否给 y 加 schema 上界。

### 3.3 B1 逆 CDF 理论跨度（ISS-007）

记 n=b−a+1，桶 i 的跨度 = ((i+1)/n)^(1/α) − (i/n)^(1/α)。

- [证明] 末桶：跨度 ≥ 2^-53 ⇔ α ≤ A*(n)，其中
  `A*(n) = log1p(-1/n)/log1p(-2^-53) = atanh(1/(2n-1))/atanh(1/(2^54-1))`。
- [证明] 首桶：跨度 ≥ 2^-53 ⇔ α ≥ B*(n)，其中 `B*(n) = log(n)/(53·log 2)`。
- [证明] 幂函数单调，最窄桶在端点：α>1 时是末桶，α<1 时是首桶，α=1 时所有桶等宽。因此只检查两端就足够（与 doc 16:62 一致）。
- [实测，mpmath dps=100 + 区间算术] 阈值：

  | n | A*(n) | B*(n) | 精确判定下最大可接受的 binary64 α |
  |---|---|---|---|
  | 2 | 6243314768165358.86… | 0.018867924528… | 6243314768165358.0 |
  | 11 | 858477780502744.778… | 0.0652722946912697595509313782401 | 858477780502744.8 |
  | 100 | 90525377609554.8477… | 0.125355777165560843… | 90525377609554.84 |
  | 1000 | 9011705859021.7163… | 0.188033665748341265… | 9011705859021.715 |

- [实测] 当前 `inverseCdfMinMass` + `mass >= 2^-53` 在 4602 个 oracle 点上 **13 处与精确判定不符**：12 处误收、1 处误拒（P018–P020）。

  | n | α | 类型 | 当前 | 精确 | mass−2^-53 |
  |---|---|---|---|---|---|
  | 2 | 6243314768165359 | 6 条记录 | 收 | 拒 | 0 |
  | 2 | 0.018867924528301886 | B 侧 ulp | 收 | 拒 | +7.4e-32 |
  | 11 | 858477780502744.9 | A 侧 ulp | 收 | 拒 | 0 |
  | 11 | 0.06527229469126976 | B 侧 ulp | 收 | 拒 | +7.4e-32 |
  | 100 | 90525377609554.86 | A 侧 ulp | 收 | 拒 | 0 |
  | 100 | 0.12535577716556084 | B 侧 ulp | **拒** | 收 | −7.1e-31 |
  | 1000 | 9011705859021.717 | 2 条记录 | 收 | 拒 | 0 |

- [证明/实测] 误差来源：A 侧是 `-expm1(log1p(-1/n)/α)` 恰好舍入到 2^-53（差值为 0，判成相等后接受）；B 侧是 libm exp/log 的舍入。
- [实测] 历史测试冲突：R2-N05 断言 α=858477780502743 接受、858477780502745 拒绝，与精确判定一致；但精确边界在 858477780502744.8，**858477780502744.9 被当前代码误收**，现有测试没有覆盖这个点。rework02 第 458 行断言 `sampleIndex(11,858477780502745,uMax)===10`，同时该配置被拒（测试内注明"Documented floating-point conflict"），见 §3.4。
- 推荐方向：不加 epsilon 的认证判定。先用浮点求值并给出严格误差界，落在界内的点改用精确/有理或区间方法裁决。必须在全部 4602 个 oracle 点上 0 分歧。原型尚未写。

### 3.4 B2 实际 U53 抽样（ISS-008）

- [证明] U53 = j/2^53，j ∈ [0, 2^53−1]，最大值 uMax=1−2^-53。j=2^53−1 要求连续两次 next32 输出 first ≥ 0xffffffe0 且 second ≥ 0xffffffc0（u53FromTwoNext32，xoshiro.ts:84–88）。
- [证明] 精确抽样器下：末桶在格点上非空 ⇔ ((n−1)/n)^(1/α) ≤ 1−2^-53 ⇔ 末桶跨度 ≥ 2^-53。理论判定和精确格点可达性在末桶上等价。
- [实测] V8 `Math.pow` 与 MSVC libm pow 在超出精确阈值后仍能到达顶部索引 n−1。V8 二分得到的最后一个可达 α：n=2→6243314768165359，n=11→858477780502745.6，n=100→90525377609555.42，n=1000→9011705859022.223。libm 分别多出 +1/+7/+38/+260 ulp（P030；oracle-out §7）。
- [实测] U=2^-53 映射到索引 0 的最小 α（V8）：n=2→0.01886792452830189，n=11→0.06527229469126977，n=100→0.12535577716556087，n=1000→0.1880336657483413（P031）。
- [实测] **α<0.5 时 V8 `Math.pow(uMax,α)===1`**（α ∈ {0.01,0.1,0.3,0.49,0.4999999}）；α ≥ 0.5 时为 0.9999999999999999。于是 `floor(n·pow)=n` 越界，顶部索引只能靠 `min(n−1,…)` 的夹取得到。doc 16:62 允许这种夹取（"极端浮点舍入只夹到[a,b]"）。结论：小 α 时 b 的可达性依赖夹取，不依赖格点。
- [实测] 格点检查：u53FromTwoNext32(0xffffffff,0xffffffff) 和 (0xffffffe0,0xffffffc0) 都等于 uMax；(0xffffffdf,…) 小于 uMax。
- [实测，仅经验] seed 12345、stream 'capture' 抽 2M 次，maxU=0.9999998889121899。不构成可达性证明。
- [假设] xoshiro128** 序列是否实际产出 j=2^53−1：**未证明**。
- [待定] 跨平台 pow（微信 JSC / V8 / 各平台 libm）：**未验证**。按 doc 19 由设计负责人裁决。
- [实测] 生产 game-core **没有**权重抽样器；只有 semantics 的 `inverseCdfMinMass` 和 rework02 测试第 421 行的复制品 `sampleIndex(n,α,u)=Math.min(n-1,Math.floor(n*Math.pow(u,α)))`。`spike/*` 不属于生产。
- [待定] 设计负责人需在两种口径中选择：①精确跨度（理论）；②实际格点可达（依赖平台 pow）。

### 3.5 B3 物理失败时间模型（ISS-009）

- [证明] semantics.ts:1300 `if (!physicsOk(species, species.minWeightG, rod, line)) continue;` 把"最小重量都过载"的鱼从战斗工作上界中排除。注释的前半句"负载随重量单调"成立：semantics 1428–1429 拒绝负指数，sustainN>0、burstExtraN≥0（doc 10:103），所以负载随重量非减。后半句"过载的鱼永远不会进入 FIGHTING"**不成立**：
  - doc 18:66：`work.required=plan.totalWork`，过载的鱼也进入 FIGHTING；
  - doc 16:72：持续和爆发必经节点始终存在，执行到首个 failure 立即终止，失败不受最小成功耗时限制；
  - doc 05:180：即使提前脱钩也必须检查正常必经路径的物理可行性；
  - doc 18:16：FIGHTING → 首个失败节点 → SETTLING；doc 18:113：物理不可行的失败不算有效尝试。
- [实测] R2-N07 overloaded 用例（sustainN 10_000）当前 `{ok:true,codes:[]}`（P068）；live 用例为 `CFG04_STAGE_WORK@/config/timing/fight`（P069）；dead 用例 ok（P070）。
- [实测] `maxFightBaseMs(overloaded)=26000`，heavy 被跳过（P071）；`physicsOk(heavy,50g,basic rod,basic line)=false`（P072）。
- 方案（均未做原型）：
  - **方案 A（推荐，保守上界）**：maxFightBaseMs 删除 physicsOk 过滤，所有可达物种都计入 fightBaseMs 上界。依据 doc 18:66、doc 05:180、doc 16:72。
  - 方案 B：按首个失败节点位置 `floor(totalWork·progress)` 求上界（更紧，需要证明节点位置上界）。
- 约束：CFG02 的 physicsOk 判定（928–954）保持不变；保留"永久不可满足"排除。
- [待定] R2-N07 overloaded 断言（ok===true）和注释"can never be fought"需改为期望 CFG04_STAGE_WORK。需设计负责人批准，**本轮不改测试**。

### 3.6 A/B 数值一致性

| 组 | 发现 | 级别 |
|---|---|---|
| AB1 | roundMicro(4e-7)='1'（正数最小 1）；roundMicro(9007199254.740991) 抛 NUMERIC_LIMIT；actionRateMicro(1e10) 抛 NUMERIC_LIMIT；actionRateMicro(1,'0') 抛 INVALID_ARGUMENT | [实测] |
| AB1 | integrateWork 第 103 行 NUMERIC_LIMIT 分支不可达（P054） | [证明+实测] |
| AB2 | completionTimeMs 不安全时返回 null（time-work.test.ts:103 断言 2^63 → null），而不是抛 NUMERIC_LIMIT | [实测][待定] |
| AB2 | requiredWorkMicro 无安全整数检查、无"正数至少 1"：9007199254.740993→9007199254740994（不安全）；1e12→1e18（core 侧抛错）；4e-7→0（core 侧得 1） | [实测] 配置侧与运行时侧不一致 |
| AB3 | checkStageWork 不检查 minRealMs，但 CFG04_DURATION_ORDER（1372）覆盖了 minRealMs>maxActiveMs | [实测] |
| AB3 | required==limit 合法，limit+1 拒绝（边界正确） | [实测] |
| AB3 | 基础工作为 Infinity 时被 maxWorkMs 夹取后按大小拒绝 | [实测] |

doc 16 相关原文要点：第 29 行 `round(clamp(baseMs,minWorkMs,maxWorkMs)*1e6)`、`R=round(speedMultiplier*1e6)`、`dt=ceilDiv(required-done,R)`；第 37 行 wait 三角 `required=max(1,round(Q*1e9))`；三角均值 1e-9 容差属于既有设计（semantics 1388），不是本轮引入。

### 3.7 已排除的方向

- 在 `mass >= 2^-53` 上加/减 epsilon：任务禁止，且无法同时修正 A 侧（差值为 0）和 B 侧（±1e-31）。
- 用 V8 pow 的实际可达性代替跨度判定：依赖平台 pow，doc 19 禁止开发 AI 自选数学实现。
- 在 maxFightBaseMs 保留 physicsOk 过滤：与 doc 18:66 矛盾。

---

## 4. 当前研究断点

暂停时正在做 **T4→T5 的交界**：探针已经完成，正准备写第一个影子原型。具体位置：

1. **正在处理**：B1 认证判定原型（无 epsilon），其次是 B3 方案 A/B。暂停前刚重读了影子 semantics.ts 的 physicsOk（475–485）、inverseCdfMinMass（985–995）、requiredWorkMicro/checkStageWork/piecewiseYAt/maxPiecewiseYInRange/maxCastBaseMs/maxFightBaseMs（1165–1316）、checkCfg04（1337–1442），以及 xoshiro next32（64–78），为写原型做准备。
2. **卡在哪里**：没有卡住，只是还没开始写代码。
3. **原计划的下一步**（按顺序）：
   - a. 在 `E:\idle-fishing-temp\be002-b-design\proto\` 新建原型（标注"原型，不是生产代码"）：
     - `proto-ratio.ts`：binary64→BigInt 有理数精确计算 A/(A+K·D)，舍入一次。验收：('1',1e-300,1e300)=0.5；P001/P002/P007 不得返回 1；('1',1e308,1e308) 仍抛 NUMERIC_LIMIT。
     - `proto-lerp.ts`：命中控制点直接返回 y，内部插值用凸组合 `a.y*(1-t)+b.y*t`，配合溢出安全写法。maxPiecewiseYInRange 遇非有限值抛错。验收：P008/P009/P012/P015/P016 得到精确值或明确报错。
     - `proto-span.ts`：认证判定。先用浮点算 mass，并给 log1p/expm1/exp/log 加严格误差界（以 ulp 计）；|mass−2^-53| 落在误差界内时，改用精确比较末桶条件 `((n-1)/n)^(1/α) ≤ 1-2^-53`，即 `(n-1)^(1/α)…` 等价的整数/有理形式；首桶比较 `n^(-1/α) ≥ 2^-53` ⇔ `α·53·log2 ≥ log n`，需要精确处理 log 比较。读 `EVIDENCE/03-oracle/oracle-points.json` 全部 4602 点，要求 0 分歧。需要核验：误差界推导是否覆盖 V8 libm 实际误差（V8 用 fdlibm 移植，log1p/expm1 误差 <1 ulp），以及区间裁决路径是否终止。
     - `proto-fight.ts`：影子 maxFightBaseMs 方案 A（删 1300 行过滤）和方案 B（首个失败节点上界）。用 config-fixtures 的 mutatePack 重跑 R2-N07 三用例。预期：A 下 overloaded 得到 CFG04_STAGE_WORK，live 不变，dead 不变。
   - b. 复制一份影子 semantics 到 `shadow-A/`、`shadow-B/` 修改，**不要动** `shadow/semantics.ts`（它是生产的逐字副本，探针依赖它）。
   - c. 补 B2 夹取依赖扫描：对 n∈{2,11,100,1000}，在 α∈(0,0.5) 上二分 `Math.pow(uMax,α)===1` 的边界，并记录哪些 (n,α) 只靠 min(n−1,…) 到达 b。
4. **需要读的文件**：本文件；`EVIDENCE/04-probe/probe-current.ts`（复用 rec/tryCall、nextUp/nextDown/bitsOf/fromBits 工具，以及 R2-N07 addHeavy 的写法，在脚本 150–191 行附近）；`EVIDENCE/03-oracle/oracle.py`（a_star/b_star 定义）；`tests/backend/be-001/rework02-invariants.test.ts:591–623`（addHeavy）。
5. **需要核验的数学结论**：认证判定的误差界；方案 B 的节点位置上界 `floor(totalWork·progress)`（progress 量化到 micro，BigInt）是否确实不超过方案 A 的上界；α<0.5 夹取路径是否满足 doc 16:62"理论 b 要有非空 U 格点可达"（这是需设计裁决的口径问题，不是能自行证明的问题）。

---

## 5. 实验恢复清单

| 脚本 | 用途 | 命令（workdir） | 输入 | 输出 | 结果 | 需重跑？ | 依赖 |
|---|---|---|---|---|---|---|---|
| [oracle.py](EVIDENCE/03-oracle/oracle.py) | 精确阈值 A*/B*、4602 点精确判定、libm pow 越界扫描、U53 格点 | `python oracle.py > oracle-out.txt`（`E:\idle-fishing-temp\be002-b-design`），exit 0 | 无参数；内置 n 列表与 random 种子 | [oracle-out.txt](EVIDENCE/03-oracle/oracle-out.txt)、[oracle-points.json](EVIDENCE/03-oracle/oracle-points.json)（4602 点 + summary） | 已核验 | **不需要** | Python 3.12.6 + mpmath 1.3.0；写当前目录 |
| [probe-current.ts](EVIDENCE/04-probe/probe-current.ts) | 用生产代码（只读 import）+ 影子 semantics 跑 72 条探针 | `node probe-current.ts > probe-out.json 2> probe-err.txt`（同上目录），exit 0 | 读 `./oracle-points.json`、`./shadow/semantics.ts`、生产源码（file:/// 绝对路径）、rework02 测试源码 | [probe-out.json](EVIDENCE/04-probe/probe-out.json)（72 条，40 条预测命中）、[probe-err.txt](EVIDENCE/04-probe/probe-err.txt)（空） | 已核验；JSON 中 Infinity/NaN 已用 fix() 转字符串 | **不需要** | 需在临时目录运行（相对路径）；若从 EVIDENCE 运行，要把 oracle-points.json 和 shadow/ 放在同目录 |
| [05-shadow/semantics.ts](EVIDENCE/05-shadow/semantics.ts) | 生产 semantics.ts 逐字副本 + 第 1792 行导出内部函数 | 无（被 probe 导入） | — | — | 与生产文件只差第 1792 行 | — | import `@idle-fishing/contracts`（工作区 node_modules 可解析）和 `./util.ts` |
| [05-shadow/util.ts](EVIDENCE/05-shadow/util.ts) | 生产 util.ts 逐字副本 | — | — | — | — | — | — |
| 构建与基线测试 | 基线 | `npm run build:contracts`、`npm run build`、`npm run build:config`、`npm run test:be002`、`npm run test:be001`（`E:\idle-fishing-backend`） | — | [01-build-and-baseline-tests.txt](EVIDENCE/01-build-and-baseline-tests.txt) | 全部 exit 0 | 结束时再跑一次作为结束态证明 | — |
| 身份与源码哈希 | 前态证明 | git rev-parse / Get-FileHash | — | [00-identity-before.txt](EVIDENCE/00-identity-before.txt)、[02-source-identity.txt](EVIDENCE/02-source-identity.txt) | — | 结束时再做后态对比 | — |
| 复制日志 | 临时目录 → EVIDENCE | 本次暂停执行 | — | [03-copy-log.txt](EVIDENCE/03-copy-log.txt)（含 sha256，全部一致） | — | 不需要 | — |
| WIP 零修改核验 | 暂停时的中间态证明（不是结束态证明） | git status / diff / 源码哈希对比 | — | [06-zero-mod-wip.txt](EVIDENCE/06-zero-mod-wip.txt)：11 个源码哈希全部一致，无已跟踪文件改动 | — | 结束时另做后态证明 | — |
| 2M 次 U53 经验抽样 | 观察 maxU | 在 probe-current.ts 内（seed 12345，stream 'capture'） | — | probe-out.json 中 B2 记录 | 仅经验 | 不需要 | — |

没有中途中断的长时间运行脚本。没有性能实验数据（T8 未开始）。没有新增的配置 fixture 文件；B3 用例在 probe-current.ts 内通过 mutatePack 内联构造。

临时目录 `E:\idle-fishing-temp\be002-b-design` 保留原样未删除。EVIDENCE 中的副本已足以在临时目录丢失时恢复。

---

## 6. 尚未解决的问题

**未完成的证明/原型**
- B1 认证判定的误差界与 0 分歧验证。
- B3 方案 B 的上界证明。
- B0-01 精确 ratio、B0-02 命中控制点原型。

**未验证的假设**
- xoshiro128** 是否实际产出 j=2^53−1（以及任意给定 j）。
- 微信 JSC / 各端 pow、log1p、expm1 与 V8 是否逐位一致。

**未解决的数值边界**
- α<0.5 时 b 只靠夹取可达，是否满足 doc 16:62。
- piecewise y 无上界导致的溢出路径（schema 层面）。
- requiredWorkMicro 的安全整数与"正数至少 1"规则。

**未开始的实验**：性能（24h ≤200/500ms，切片 ≤4/8ms，连续=切片）；B2 夹取扫描；约 26 条 B3 向量。

**需设计负责人裁决（写入 DESIGN_DECISIONS_REQUIRED.md）**
1. completionTimeMs 不安全时返回 null 还是抛 NUMERIC_LIMIT。
2. checkStageWork 是否纳入 minRealMs。
3. piecewise y 是否加上界，或者拒绝非有限值。
4. requiredWorkMicro 是否加安全整数检查与"至少 1"规则。
5. ratio 的精确化方法。
6. lerp 命中控制点的行为。
7. 跨度判定口径：精确跨度 vs 实际格点可达。
8. α<0.5 时 b 靠夹取可达是否算"可达"。
9. 算法变更的 engineVersion 升级。
10. 三角均值 1e-9 容差属既有设计，确认不在本轮处理范围。
11. 跨平台 pow 的数学实现选择（doc 19）。
12. R2-N05 第 458 行注释，以及 R2-N07 overloaded 断言的修改。

**未形成的报告**：NUMERICAL_ANALYSIS.md、ALGORITHM_PROPOSAL.md、FIGHT_TIME_MODEL.md、ACCEPTANCE_VECTORS.md、DESIGN_DECISIONS_REQUIRED.md、IMPLEMENTATION_SCOPE.md 全部未写；22 条自检和 12 项最终回复未做。

---

## 7. 今晚恢复顺序

1. 核验身份：`git -C E:\idle-fishing-backend rev-parse HEAD` 应为本 WIP 检查点提交，其父提交为 e5428f56…；`git status --porcelain` 应为空。
2. 读本文件 §3、§4，以及 [TASK.md](TASK.md)。不要重读全部设计文档，§1.1 和 §3 已给出行号和要点。
3. 确认临时目录仍在；如果丢失，从 EVIDENCE/03-oracle、04-probe、05-shadow 还原（probe 需要 oracle-points.json 和 shadow/ 位于同目录）。**不要重跑 oracle 和 probe。**
4. 从 §4 步骤 3a 接续：先写 `proto-span.ts`（B1，对 4602 点要求 0 分歧），再写 `proto-fight.ts`（B3 方案 A/B + R2-N07），然后写 `proto-ratio.ts`、`proto-lerp.ts`。
5. B2 夹取依赖扫描（§4 步骤 3c）。
6. 重建约 26 条 B3 向量和各专项验收向量，在影子 A/B 上运行。
7. 性能脚本（T8）。
8. 写六份报告，把 EVIDENCE 新产物逐一复制并记录命令与退出码。
9. 结束态：重跑构建与基线测试，生成源码哈希后态对比、`git status`/`git diff --stat` 零修改证明，完成 22 条自检，给出 12 项最终回复，然后停止。
