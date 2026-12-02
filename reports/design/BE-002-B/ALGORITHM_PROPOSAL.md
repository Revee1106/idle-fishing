# 统一生产算法规范 · 待综合评审

实施者使用下表选定的代码路径和完整冻结文本。影子代码中的测试导出、旧候选、文件读写和跨包导入只服务于研究。实现范围由[文件清单](IMPLEMENTATION_SCOPE.md)限定。

| 专项 | 已裁决的生产行为 | 实现参考 |
|---|---|---|
| D01 | 配置侧 BigInt 定点 atanh 区间认证 | [certifySpan、firstSide、lastSide](company/B-D01/evidence/proto-span.ts) |
| D02 | 全部结构可达路径的完整工作上界 A | [reachableSpecies、fightPaths、maxFightBaseMsA](company/B-D02/evidence/proto-fight.ts) |
| D03 | 核心 ratio 候选 A | [ratioStable、ratioExactOverflowProduct](company/B-D03/evidence/proto-ratio.ts) |
| D04 | 核心及配置独立实现曲线候选 A/R2；配置持有 WorkBound | [完整冻结文本](company/B-D04/FREEZE.md) · [曲线](company/B-D04/evidence/proto-lerp.ts) · [认证](company/B-D04/evidence/fail-closed.ts) |
| D05 | M05 首次生产实现采用 C；现阶段交付验证资产 | [完整冻结文本](company/B-D05/FREEZE.md) · [方案 C 选中路径](company/B-D05/evidence/proto-sampler.ts) |
| D06 | 配置量化 A，广告源预检；时间原语沿用 | [完整冻结文本及两处勘误](company/B-D06/FREEZE.md) · [配置影子函数](company/B-D06/evidence/shadow.mjs) |

## 配置入口一：认证每个重量档

schema 先约束 minG、maxG 为正安全整数。保留 checkCfg03 对档范围、shapeAlpha 的既有字段错误、顺序及指针。防御性拒绝域外输入，用 `BigInt(maxG)−BigInt(minG)+1n` 精确算 n；n≤1 的跨度检查走退化分支，反序和非法 α 仍由各自字段校验负责。n≥2 时 α 必须有限且严格为正。由 DataView 精确得到 α=m·2ᵉ，含次正规数。

1. 首桶取整数 k=⌊log₂n⌋、z=(n−2ᵏ)/(n+2ᵏ)、t=53α−k。以精确有理比较快速判 α≥(k+1)/53 为通过，α<k/53 为失败；剩余情形中 n 为二次幂直接通过。否则判 G=t·atanh(1/3)−atanh(z) 的符号。
2. 末桶令 u=1/(2n−1)、v=1/(2⁵⁴−1)。α≤u(1−v²)/v 通过，α>u/((1−u²)v) 拒绝；余者判 H=atanh(u)−α·atanh(v)。先比较整数交叉乘积，保留边界的开闭性。
3. 需要区间时迁入原型的 atanhBounds、定向移位和分母处理。按 128、256、512、1024、2048、4096 位逐级计算；逐项下取整/上取整，补上 9·xᴷ/(8K) 尾界，常量区间按精度缓存。差的下界用左下减右上，上界反之。lo≥0 通过，hi<0 拒绝，其余升级。任一端证明低于阈值则 REJECT，两端均证明通过才 ACCEPT，剩余为 UNRESOLVED。
4. 将 checkCfg03 的 double 质量比较替换为证书判定。内部保留 `ACCEPT`/`REJECT`/`UNRESOLVED` 三种状态；对外统一使用 `CFG03_RESOLUTION`、现有 `shapeAlpha` 字段指针与 `ERROR` 严重性，以稳定标识 `FIRST_BELOW`、`LAST_BELOW`、`BUDGET_EXHAUSTED` 区分原因。`UNRESOLVED` 一律 fail-closed 拒绝，不新增专用公共错误码。生产禁用 epsilon、libm 快判和无限精度重试。

## 核心 numeric.ts：两个独立函数

**ratio(a,k,d=1)。** 依次校验 k、d 有限正，再验证规范 Nat a，非法抛 INVALID_ARGUMENT。a 为零返回 0；an=Number(a) 非有限抛 NUMERIC_LIMIT。保留 an 的既有 binary64 解释。设 p=k*d：

- p=0 时返回 1。p 有限正时返回 `1/(1+p/an)`，按所写顺序计算。
- p=+∞ 时对 an、k、d 分别精确分解尾数与指数。用 BigInt 乘 k、d 尾数，将精确乘积与 an 对齐公共同底指数，构造 N/(N+P)。以商、余数、双倍余数与分母的比较作一次最近偶数舍入；正规数取 53 位有效位，次正规使用 2⁻¹⁰⁷⁴ 格点。正值舍入为零报 NUMERIC_LIMIT。复用候选 A 的私有回退，不使用统一 max 缩放、宽松饱和或精确 Nat 重释。

**lerpCurve(points,x)。** core 对空表、非有限坐标/查询、x 未严格递增保持 INVALID_ARGUMENT。配置独立实现的求值失败返回 null，由 WorkBound 传递。合法域外端点或任何控制点精确命中，直接返回存储的 y，包括 −0。段内直接求 t=(x−ax)/(bx−ax)、s=(bx−x)/(bx−ax)。跨度溢出时先将三个 x 除以最大绝对值，再分别计算两差和共同分母；无有效正分母则失败。分别限两分数到 [0,1]，不得以 1−t 重建 s。

端点符号按 `(ay<0)!=(by<0)` 分类。异号求 ay·s+by·t；同号且 |ay|≥|by| 时求 by+(ay−by)·s，其余求 ay+(by−ay)·t。NaN 在 core 抛 NUMERIC_LIMIT、在配置返回 null；值夹至端点范围，计算零规范为 +0。静态最大值取两区间端值与全部内部控制点 y 的最大，零规范为 +0。保留 R2 已接受的锚点下溢，不加动态下溢守卫。两包可共享黄金输入与期望数据，禁止共享被测算术。

## 配置入口二：阶段工作与广告

```text
WorkBound = {certified:true, baseMs:finite number} | {certified:false, reason}
checkCfg04 → 字段级 CFG04_DURATION_ORDER
  CAST    = 所有合法竿/位置的零敏捷缩减抛竿上界
  PREPARE = prepareMs 各项的认证最大，空列表的数学上界为 0
  FIGHT   = 按合法竿/线/位置组合，计算 basic + max(各可达鱼种曲线区间最大值)
  对每个阶段独立聚合 WorkBound；任一不可认证路径使该阶段不可认证
  对已合法有序的 work bounds:
    未认证 → 拒绝 uncertified
    x = min(maxWorkMs, max(minWorkMs, baseMs))
    x 非有限或负 → 拒绝 unquantizable
    q = Math.round(x * 1000000)
    q 非安全整数 → 拒绝 unquantizable
    W = BigInt(q == 0 且 x > 0 ? 1 : q)
    W > BigInt(maxActiveMs) * 1000000n → 拒绝 over-time
    其余接受（含等号）
```

CAST 中的乘加、FIGHT 中的几何和基础项、曲线返回值及求和都必须在认证时处理非有限结果。空鱼种贡献是零，保留该结构组合的 basic。多条路径的失败具有顺序无关性；认证的有限大值可合法夹取。FIGHT 使用 D02 的可达性与完整工作、D04 的曲线与认证、D06 的量化与比较，三者在同一入口接线。保留 minWorkMs>maxWorkMs 的已有字段错误守卫。三种阶段错误均用 makeIssue 写入原阶段指针，严重性 ERROR、码 CFG04_STAGE_WORK、消息含对应稳定英文原因，ConfigApi 汇总 CONFIG_INVALID。D04 中“requiredWorkMicro 不变”限定在该专项，D06 已批准在认证之后对齐该函数。

checkCfg08 先检查 ads.speedMultiplier≥1，再检查 `Number.isSafeInteger(Math.round(multiplier*1e6))`；不满足时报 CFG08_AD_SPEED 于 /config/ads/speedMultiplier。actionRateMicro 仍先验证正有限、量化安全、正数最小 1，再检查正 Nat cap 并夹取。等待走 doc 16 的独立速率公式，含既有倍率上限。[阶段、等待、恢复及时间选择](FIGHT_TIME_MODEL.md)

## M05 首次实现：U53 格点到整数克

接收已通过 D01 的合法档 [a,b] 和按契约消费的 u=j/2⁵³，0≤j<2⁵³；n=b−a+1 在合法安全整数范围内，不能另加跨度限制。α===1 对所有 n 取 `Number((BigInt(n)*BigInt(u*2**53)) >> 53n)`；α!==1 取 `min(n−1,max(0,floor(n*Math.pow(u,alpha))))`。重量为 a+index，确保为 [a,b] 内安全整数。U=0 必取 a。个体流仍按 grade、weight、color 顺序；不另取随机数，不改 nextU53、种子派生、流状态或消费次数。weightDraw 是离散权重抽取，与这里的区间内克重映射职责不同。

G1 准备独立黄金文件及按 schema v2 的诊断/最终结果比较器；G2 接 M05 正式入口再核验。不得把研究原型导入生产或以测试辅助算法冒充 M05。G3 用各目标端原始报告判断最终输出；不引入第三方数学库或任意精度 pow。
