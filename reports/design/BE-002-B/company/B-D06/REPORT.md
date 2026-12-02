# B-D06 配置侧与运行时数值量化一致性

**提交评审，推荐方案 A。** 在设计分支的父基线 `4e04d4e2784733bbb438e46aeac41f4d5171d8f1`，三个非等待阶段各有一组通过 RELEASE 配置校验的输入，其动作工作量无法由正式运行时原语量化。应修正配置入口，保留已经量化的任意合法 Nat 和 BigInt 积分能力。裁决权归设计负责人。

## 实际配置影响

25 组 JSON 输入经过正式 `configApi.validate(raw, 'RELEASE')`。合法样本以 `experiment:false` 的既有 BE-001 fixture 为基础，重新计算集合摘要及 contentHash。下表的“运行时”指对该配置的夹取值调用正式原语；阶段公式使用定点计算，完整 M03/FSM 待后续验收。

| 入口 | 构造与实际校验 | 定点结果 |
|---|---|---|
| CAST | 两竿的 castBaseMs 均为 10¹²、每米项与敏捷缩减为 0；工作和实际时长上限均为 10¹²。通过 | 现行配置函数得到 10¹⁸ micro，workFromMs 抛 NUMERIC_LIMIT |
| PREPARE | SUCCESS 的 prepareMs 为 10¹²，关闭准备敏捷缩减，同上限。通过 | 同一夹取值产生同一分歧 |
| FIGHT | 基础收线 6000，常数曲线 10¹²−6000，关闭收线及力量缩减，同上限。通过 | 完整工作量在正常、可达的竿线路径复现同一分歧 |
| 极小正数 | castBaseMs、prepareMs 直填 4e-7 均被 SCHEMA_TYPE 拒绝；合法 1 ms 结合敏捷缩减、minWorkMs=0，两组配置均通过 | 按 doc 16 计算得到 1.00001000036265e-7 ms。现行配置函数在这个派生值上得 0，core 得 1。静态 CAST/PREPARE 上界仍为 1 ms。FIGHT 允许极小曲线贡献，但基础收线至少 1 ms |
| 合法大值夹取 | FIGHT reelBaseMps=1e-301，派生有限基础上界 5e304 ms。通过 | 直接乘百万会溢出，按合法上限夹至 60000 ms 后，两端均得 60000000000 micro |
| 最小现实时间 | 对四个阶段分别令 minRealMs=maxActiveMs+1，均拒绝 | 各有一个 CFG04_DURATION_ORDER，定位至该阶段 minRealMs。工作恰好等于上限通过，多 1 micro 由 CFG04_STAGE_WORK 拒绝 |
| 替代事件 | recoveryMs=10¹²，合法范围内通过；将最大实际时间减 1 ms 后报 CFG04_RECOVERY_WORK | doc 18 定义安全整数毫秒乘百万，精确 BigInt 得 10¹⁸。未来恢复阶段应直接使用整数乘法，误走 workFromMs 会抛错 |
| 广告动作速率 | ads.speedMultiplier=10¹⁰、cap=2000000，实际配置通过 | 正式 actionRateMicro 在夹取前抛 NUMERIC_LIMIT。建议负责人批准加入配置预检 |

## 初次量化与组合

保留 JS 的两步舍入。把 binary64 乘以 10⁶，将乘积舍入到 binary64，随后 Math.round 取整。正输入取整为零时升为 1，±0 序列化为 Nat “0”。量化后的 number 必须是安全整数。

- **独立参考**以输入位模式为起点。4e-7 在现行配置端为 0、core 为 1。十进制字面量 9007199254.740991 实际编码为 `4200c6f7a0b5ed8d`，乘积为 2⁵³，运行时拒绝。其下邻点可量化为 9007199254740990。对 `4200c6f7a0b5ed8e`，JS 路径得 9007199254740994，有理数直接舍入得 9007199254740993；BigInt(number) 只能保留已经舍入的整数。在安全域内也有可观察差异，2.5e-6 的前邻点分别得到 3 和 2。
- **推荐顺序**沿用 B-D04 WorkBound。先认证每条路径，任一未认证即拒绝。对有限认证值按合法 min/max 夹取，再执行上述量化，最后用 BigInt 比较最大正常速度预算。不能量化与超时分别保留诊断原因。空曲线贡献保留基础收线，PREPARE 空集合的辅助上界为零。
- **组合实测**在 B-D02 完整工作方案下，物理必败样本完整上界 506000 ms，夹至 200000 后仍超出 60000，推荐拒绝；永久不可满足样本被排除，剩余上界 26000 通过。B-D04 多路径正反序、未认证但 cap 极小、有限大值夹取后安全或超界皆有定点断言。B-D01 跨度认证、B-D03 ratio 候选、B-D05 抽样 C 各按既定成果接入，不改变各自判据。
- **备选 B**若引入超安全范围的初次量化，需定义乘法溢出以及精确输入和 binary64 乘积两套口径的优先级；会放行当前 core 明确拒绝的配置，改变故障及回放边界。现有大工作量可沿 Nat 通道精确积分。本专项没有扩大初次量化定义域的业务依据。

## 运行时与阶段语义

| 函数或门禁 | 结论 |
|---|---|
| actionRateMicro | 严格正有限 → binary64 乘法及 Math.round → 安全整数门禁 → 最小 1 → 可选正 Nat cap。原语允许 cap=7，配置要求至少 1000000。小 cap 无法修复不可量化输入。建议保留技术门禁，配置边界补查广告源 |
| completionTimeMs | 推荐保持 `number \| null`。已达阈值返回 startMs；未完成且零速、或预计时间超出安全毫秒范围均返回 null，表示当前没有可用于排序的安全时间候选。正式业务调度调用尚未出现，正式测试及类型消费者已约束这个语义 |
| integrateWork | 对合法区间精确计算 done+dt×rate，达到阈值时夹至 required，余量丢弃。若本段能完成，0<needed≤dt×rate，故 ceilDiv(needed,rate)≤dt，且 start+elapsed≤until≤MAX_SAFE_INTEGER。内部 NUMERIC_LIMIT 防御保留。2⁵³、2⁶³、2²⁰⁰ 邻域及零速、已完成、逆序已验证 |
| 切片 | 4 个推进场景各以 3 种切法重放，12/12 的最终工作量与首次完成时刻均匹配 Python 整数参考。速率变化处切段，已完成后再调用会返回本段 startMs，由调用方锁存首次完成时刻 |
| 正常阶段门禁 | R=10⁶ 且时长为整数时，required≤maxActiveMs×R 等价于 ceilDiv(required,R)≤maxActiveMs。既有独立时长顺序校验与它合成正常阶段的 max(minRealMs,ceilDiv(...)) 门槛。物理失败可以提前终止；等待使用无量纲纳工作、有效鱼池、现实时间等独立条件。达到工作阈值只产生工作候选 |

## 建议的最小生产整改

1. 在 game-config 的 semantics.ts 修改私有 requiredWorkMicro，并在 checkStageWork 消费 B-D04 认证状态。复用 CFG04_STAGE_WORK 和阶段 JSON pointer，使用 makeIssue 的 ERROR 严重性，由 ConfigApi 汇总成 CONFIG_INVALID。保留 CFG04_DURATION_ORDER 的字段归属。对广告速度的 CFG08_AD_SPEED 预检单列待裁决。
2. 配置端独立实现等价量化；正式测试用相同位模式分别驱动两个生产包，参考单独生成。game-core 的 roundMicro、workFromMs、actionRateMicro、completionTimeMs、integrateWork、Nat 解析和 BigInt 除法均可沿用。无需公共契约变更、包间新依赖或新数值类型。
3. 在正式 BE-001 配置测试增加三阶段误收、合法夹取、广告与恢复边界；在 BE-002 数学/时间测试增加位模式、安全时间和切片黄金向量。与 B-D02 联合修订 overloaded 历史预期。后续 FSM 验收阶段仅量化一次，整数拆分保持 baseWork+extraWork=totalWork，节点与实际结束按 doc 16/18。
4. 新校验可能拒绝旧包。旧 Attempt、PREPARE 使用 cast.version，已存 required/done、节点及首次事件不得以新配置重算。建议本项单独不升级 engineVersion，但须负责人核查历史包能否装载、统一版本策略与目标运行时后裁决。

## 验证范围与性能

**142/142 个定点向量通过**（28 量化、29 速率、29 时间输入、12 切片重放、14 WorkBound、5 历史配置函数、25 真实配置）。期望拒绝也计入通过。Node 24.20.0、Windows x64、i5-8600K；8 批预热，41 批计时。现行/建议配置函数在同一组等价输入下均值分别为 35.1/36.3 ns。大 Nat 单次连续 548.3 ns，同等工作经过 32 个切片为 24.12 µs。全部均值及 p50/p95 见向量索引。

完整 24 小时离线结算及正式单切片 **NOT_RUN**。验收需正式阶段实现、调度、事务和真实目标运行时，在相同输入上比对最终状态、首个完成事件与连续/切片结果，并测 24h ≤200 ms（上限 500）、单切片 ≤4 ms（上限 8）。Cocos Web、微信端跨运行时亦待正式验收。

[推导与调用契约](ANALYSIS.md) · [向量、性能与复现](VECTORS.md) · [负责人裁决项](DECISIONS_REQUIRED.md) · [原始证据](evidence/) · [范围核验](evidence/SCOPE.md)
