# 从允许路径到实际阶段结束

同一条鱼有两个时间问题。配置校验要保证可达配置的完整工作在正常速度预算内；运行时要找这次已锁定计划最先发生的业务事件。R2-N07 的超载鱼说明两者为什么必须分开。

## 配置阶段 · D02 → D04 → D06

1. 对普通种群和环境 TEMP_POPULATION 建立位置与物种的候选关系，保留正 baseWeight、activityMultiplier、species.baseActivity 等现有结构筛选。按竿、线、启用位置核对距离、深度、线长及 reserve。对 eligibility 仅在现有三值静态求值明确为 false 时排除；unknown 仍可能满足。NOT(ALL 空子项) 是永久 false 的对照。特定天气、当前角色能力或预计失败均不能替代永久性证明。
2. 对每个可达几何组合取 L=hypot(distanceM,depthM)，静态 basic=max(1,(reelOperationMs+1000·L/reelBaseMps)/rod.reelEfficiency)。取零敏捷缩减和零力量缩减形成保守上界；对可达物种覆盖完整整数重量范围。以 D04 冻结曲线的两端和内部控制点取最大 extra。无曲线贡献取 0，但该组合仍具有 basic。禁止使用 physicsOk 过滤可进入 FIGHTING 的鱼。现有其它物理判定的职责不在这处变更内。
3. 每个组合产生 WorkBound。若曲线无法认证、基础项或和非有限，传播未认证。先聚合再夹取，任一失败触发 CFG04_STAGE_WORK/uncertified。认证的有限大值按 fight.minWorkMs/maxWorkMs 夹取，D06 量化出安全的初始整数 W；量化失败报 unquantizable；若 W>BigInt(maxActiveMs)×1000000n 报 over-time。等号合法。四阶段的 minRealMs≤maxActiveMs 单独以 CFG04_DURATION_ORDER 验证。
4. 所有节点的工作位置≤W，在正常速度 R=10⁶ 下，ceilDiv(W,R)≤maxActiveMs 与 W≤maxActiveMs×R 等价。正常成功所需最小有效现实时间为 max(minRealMs,ceilDiv(W,R))。对首失败可以提前终止的配置，静态采用完整 W 可能保守拒绝。负责人已选择此成本以避免让配置放行依赖未来 FSM 的提前失败路径。

**R2-N07。** L=5、基础 6000 ms、重鱼曲线 500000，完整上界 506000 经夹取得 200000 ms，最大实际时间 60000 ms。物理必败但可达的重鱼应报 CFG04_STAGE_WORK；若同一重鱼条件永久不可能，剩余上界 26000 ms 可通过。只有在条件与装备允许且配置整体通过校验时，实际抽样才会发生。研究中的失败节点位置不能用来缩短生产静态上界。[D02 历史输入](company/B-D02/evidence/fight-vectors-in.json) · [D06 组合样本](company/B-D06/evidence/config-out.json)

## 运行阶段 · 工作计划与时间候选

| 阶段 / 责任方 | 读取和生成 | 结束条件 |
|---|---|---|
| 抛竿、等待 / M03、M04、FSM | 抛竿开始锁定版本和所需动作工作。进入 WAITING 仅抽一次三角需求 Q，required=max(1,round(Q×10⁹))。等待使用无量纲纳工作，wait 的两个动作工作边界均为 0 | 有效现实时间累计、工作达阈且鱼池当刻有效才咬钩。空池/零活动速率为 0，达到需求后变空仍保留 done。emptyTimeout 或 maxActive 时依 doc 16 判 EMPTY，有效咬钩同刻优先 |
| 正常鱼 / M05、M06 | 先处理替代候选，未替代才抽 species、individual（档/克重/色）、capture（固定五抽），生成并锁定鱼和完整对抗计划。物理失败决定未来节点的结果，仍有 FIGHTING、基础收线和必经节点 | 到首个失败节点即终止；仅在所有必经节点已执行、工作完成且 fight.minRealMs 满足时成功 |
| 替代事件 / FSM | 保存 eventId。已验证 recoveryMs 为正安全整数，位于 fight 合法区间并能在正常预算内完成。直接令 W=BigInt(recoveryMs)×1000000n。无真实鱼、无 capture 计划 | 走回收阶段及适用的最低现实时间，成功回收后结算 REPLACEMENT；提前取消不发该奖励 |
| 准备 / M03、FSM | 按失败原因或 outcome 选 prepareMs，应用敏捷缩减、夹取并量化；继续使用已锁定版本。速率仅在有效条件变化时更新 | 工作与相应最低现实时间满足后才可进入下一次尝试 |

等待速率完整表达式为 `max(1,round(1e9/meanMs * min(speedMultiplier,maxRateMicro/1e6)))`，适用于非空且活动度正的有效分布。meanMs 由基础咬钩时长、活动度、饵吸引、感知和信号按 doc 16 得到，必须有限正。该公式保留自己的倍率 cap，不经过动作 actionRateMicro；广告不能加快现实硬超时。[doc 16 §§4、6、7](../../../docs/interfaces/16-核心计算与配置接口.md) · [doc 18 状态与事务](../../../docs/interfaces/18-状态机与结算事务接口.md)

**完整工作及拆分。** 实际 basic 在收线公式中应用敏捷缩减且至少 1 ms；extra=fightBaseMs(w)×(1−fightStrength.maxEffect×Fstr)。先将 basic+extra 整体合法夹取，再一次量化得到 totalWork。按冻结比例拆分，以整数保存，必须满足 baseWork+extraWork=totalWork。额外工作为零仍执行必经节点。不得在每一片或每一分量重新量化以改变总量。progress 先量化为百万分数，节点工作位置取 floor(totalWork×q/10⁶) 的 BigInt 值；progress 精确舍入及整数拆分尾差的未决细节留给 M06 确认。

**同刻与失败。** Fs 或 Fpeak 严格大于竿线限才算物理超载，等于限值合法；同时超过时按较低限，同限取 LINE。一个现实毫秒跨过多个节点，先按工作位置，再按 SUSTAIN → BURST → OPERATION → STRENGTH → HOOK → COMPLETE。同位置先失败，结束后不再执行余下节点；工作位置 0 的节点进入时即处理。首失败无需等待成功的 minRealMs，是否实际失败、经验与结算由锁定计划和事务决定。

**推进与恢复。** 对合法 [start,until) 和已量化 Nat，integrateWork 精确累加 done+dt×rate，达到阈值夹至 required，余量不带到下一阶段。未达且 dt=0 或 rate=0 不虚报完成；若 required=0 或 done≥required，即使 dt=0 也返回 startMs 并夹取。穿越时 ceilDiv(needed,rate)≤dt，完成落在本段。completionTimeMs 对已完成返回 startMs；未完成且零速或预计时间超出安全整数，返回 null。选择器仍考虑速率变化、外部事件、期限和片尾，条件变化重新计算。每段只积有效现实时间，暂停或额度外不累计。

连续与切片应以相同自然事件、相同 RNG 与速率变化点，比较最终状态、工作、首次完成及结算回执。已完成后重复调用的 startMs 不能覆盖历史首次完成时间。阶段事件、状态/RNG 副本及发奖由 FSM/事务层原子提交，失败回滚、恢复不重抽。正式 M03、M06、FSM、离线与存档的联合路径均待 G2/G3；当前 12 个分片原语重放仅覆盖数值不变量。[D06 时间证据](company/B-D06/evidence/numeric-out.json)
