# 挂机钓鱼｜鱼护过滤与鱼市交易设计及影响评估 v1.0

2026-12-16 · IF-CONTENT-P1-SIM · 主控提交负责人评议 · 仅设计，未实施、未冻结

**建议先解决两件事。** 第一，玩家离开前只需决定想留什么鱼，最后一格装满即停。第二，回归时每条鱼都能按普通价变现，备货的额外回报来自识别行情和选对买家。首版用一套收购逻辑承载小时鱼市和四位周访鱼商。先确定每公斤报价与普通售价的关系，再定资金和重量门槛。

本文依据 [本轮授权](https://github.com/Revee1106/idle-fishing/blob/5a0b9b85278e9f1595e02e15e2e9cd65a6f5e1d4/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1128) 整合已确认方向。**第 1 节为决定摘要，后续为现状、分析和建议。** 如有歧义，以专项 EVENTS.md 的负责人原始决定为准。本文不修改冻结规范，不替代授权台账，不构成开发任务书。固定取证点为 `666172688e3a788c9c87140be1118525d864b0bc`，设计参照 `9b63bef93b4f98ebf52b9bb509753ec1779ec2c4`。配置为实验候选，[不得推定已装入正式包](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L678-L682)。

## 1. 已确认的首版玩法

下表编号对应 IF-CONTENT-P1-SIM-BD-R1-OWNER-EXPERIENCE-01～11。

| 决定 | 玩家体验与规则 |
| --- | --- |
| [01 玩家目标](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1005-L1009) | 每天早晚登录两次可正常成长。愿意主动经营的玩家有更多收益机会。收益差距未定。 |
| [02 满仓](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1011-L1019) | 鱼护按条数计容。有空位才可作钓。留鱼占用最后一格立即停止，不允许满仓后继续钓、自动卖新增鱼或腾挪旧鱼。 |
| [03 重量](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1021-L1027) | 鱼市按实际重量计价。报价单位为金/千克时，取整前金额为单价 × 克重 ÷ 1000。普通出售和自动过滤出售沿用已有售价。 |
| [04 条件](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1029-L1033) | 鱼种稀有度、个体重量、体色、具体鱼种。售价、图鉴状态不在本次过滤范围。 |
| [05 白名单](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1035-L1043) | 过滤关闭时全留。开启时仅处理新鱼，已设条件在单条内全部满足，同项多选任一命中，多条规则命中一条即留。可保存并切换多套自定义方案。 |
| [06 保底](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1045-L1050) | 常规鱼市最终实收为同鱼普通售价的 100%～180%，两端均含。 |
| [07 行情](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1052-L1075) | 非均匀分档，概率隐藏。稀有鱼商分类型报价，可与常规行情重叠。 |
| [08 资金](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1077-L1083) | 按实际成交额消耗收购资金，耗尽停止本期收购。普通与过滤出售不占用。5000 金只曾用于举例。 |
| [09 日历](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1085-L1100) | 整鱼交易。余额不足买一条时可另选，不能拆鱼。常规每小时刷新，鱼商到访当天有效，余额均不结转。 |
| [10 收购池](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1102-L1117) | 常规每小时从 12 种中抽 4～6 种。四位鱼商公开候选池，到访时揭晓当次清单。后期可扩充。 |
| [11 行情记录](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1119-L1126) | 每位玩家独立积累。常规市场与每位鱼商分开记录。只有主动查看才计入已见报价，实际成交才计入成交纪录。 |

### 1.1 玩家怎样决定留鱼

稀有度可设某档及以上，重量可设下限、上限或区间，体色可选普通、特殊或指定颜色，鱼种可多选。不限项不参与判断。**特殊体色默认保护**，玩家可主动关闭，关闭后仍按保留规则判断。启用过滤但没有保留规则，必须明确确认是否将全部可售新鱼自动出售。空规则不解除保护。切换方案不处理已有库存或解除手锁。

例：当前 29/30 格，保护已开，仅留“鲤鱼且至少 2 kg”。新钓到的 1 kg 普通鲤鱼按普通价自动售出，仍有 1 格。若下一条是金色鲫鱼，即使不是首次捕获，也应受默认保护，入护即停在 30/30。玩家改成更严格的方案也不会清仓。空出位置后方可恢复。

### 1.2 卖给谁

常规鱼市候选为麦穗鱼、鲫鱼、鲤鱼、草鱼、黄颡鱼、高体鳑鲏、乌鳢、鲢鱼、翘嘴鲌、青鱼、鳜鱼和鳡。高体鳑鲏本期未进入稀有鱼商的候选池。常规清单、价格和资金每小时一起刷新。

| 行情 | 平淡 | 普通 | 良好 | 火热 | 极佳 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 相对普通售价 | 100%～110% | 110%～130% | 130%～150% | 150%～170% | 170%～180% |
| 初始概率，未定稿 | 25% | 40% | 25% | 8% | 2% |

| 到访日与买家 | 候选池 | 抽取与条件 | 收购倍率 |
| --- | --- | --- | ---: |
| 周一 大宗批发商 | 麦穗鱼、鲫鱼、鲤鱼、草鱼、鲢鱼 | 5 选 3，不限重量，资金充足 | 150%～200% |
| 周三 酒楼采购商 | 鲫鱼、鲤鱼、草鱼、黄颡鱼、乌鳢、翘嘴鲌、鳜鱼 | 7 选 3，指定适宜重量区间 | 180%～250% |
| 周六 巨物收藏家 | 鲤鱼、草鱼、青鱼、鲢鱼、翘嘴鲌、鳡 | 6 选 2，分鱼种设最低重量，难度越高溢价越高 | 200%～300% |
| 周日 特殊体色收藏家 | 金色鲫鱼、浅色黄颡鱼、白化乌鳢、金黄色乌鳢 | 4 选 2，按鱼种与体色组合抽，不限重量 | 250%～350% |

每位鱼商当日清单、价格固定，资金随成交扣减，周二、四、五只有常规市场和普通出售。玩家可查当前收购价、本人见过的最低和最高报价、实际成交最高价。成交累计条数、重量与收入。未见行情保持未知，不补录离线报价，不公开系统上下限和概率。

## 2. 现有实现与新玩法的差距

以下来自固定版本静态阅读。表中包含新规则与旧行为的差异及将来接入时的风险，未发现可据此认定的线上资产事故。真实平台发生率均未知。

| 玩家操作 | 当前依据 | 影响及最小处理建议 |
| --- | --- | --- |
| 只留 2 kg 以上的鲤鱼 | [FishRule](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/contracts/src/index.ts#L82-L84) 只有单个谓词。[匹配器](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/ownership.ts#L12-L36) 对列表取任一。 | 拆成两条会误留所有鲤鱼和所有大鱼。沿用字段判断，增加一层规则组。稀有度按档位集合展开，重量用整数克、含两端。拒绝倒置区间，不把无效条件悄悄删成全售。 |
| 再次钓到金色鲫鱼，或切换预设 | [FIRST_COLOR](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/ownership.ts#L19-L35) 检查首次标志。[库存保护视图](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/views.ts#L83-L102) 依赖当前策略，[策略命令](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/commands.ts#L627-L654) 校验可见鱼种及体色。 | 首次标志无法保护重复体色。保护开关应看个体是否特殊色。保存预设与激活分开，旧库存不重算去留、不移除手锁。建议保留入护时的保护原因，结合手锁校验显式出售。 |
| 满仓后离开、恢复或切规则 | [开钓](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/start.ts#L126-L137) 仅 STOP 查容量。[分配](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/ownership.ts#L88-L135) 有 SELL_NEW、SMART_SELL 和旧鱼替换路径。[结算](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/settle.ts#L196-L215) 通常进入准备阶段，[终态断言](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/settle.ts#L235-L245) 将暂停与待处理绑定。 | 只改配置不能实现立即停钓。新规则统一禁止满仓开钓与自动腾位，最后一条鱼入护占满时即记满仓暂停，保留准备进度。同步调整断言及[恢复校验](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/commands.ts#L545-L574)。满仓、旧待处理、存储错误不能互相绕过。 |
| 钓鱼过程中从缸移鱼回护 | [转移](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/commands.ts#L925-L943) 检查当前容量，可以占用剩余空间。 | 建议已抛竿且本次作钓尚未结算时预留一格，拒绝会抢占最后空位的转入。无在途捕获时允许合法转入，满仓即停。已存在的在途记录和待处理鱼不可删除、重抽或自动变现。 |
| 早晚回来查看离线报告 | [准备阶段仍属活动](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/stages.ts#L96-L104)，[时间分账](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/advance.ts#L35-L52) 区分有效、暂停和额度外。[离开时锁定额度](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/application.ts#L895-L917)，[回归后结算及写报告](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/application.ts#L1014-L1060)。 | 满仓当刻结束有效计时，额度内余时计暂停，额度外单列。沿用[新鱼自动售入账](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/ownership.ts#L63-L74)，估值不再计现金。回归时先完成原会话，再处理用户命令，不回溯用新过滤、不代卖给离线鱼商、不补看行情。 |
| 查看报价、跨整点出售或重复提交 | [命令](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/contracts/src/index.ts#L125-L132) 与 [查询](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/contracts/src/index.ts#L148) 尚无鱼市交易。[普通批售](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/commands.ts#L819-L838) 只查持有、计价、保护确认。[应用分发](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/application.ts#L701-L766) 校验序列、修订与请求摘要后还会推进时间。 | 不能靠前端补差价或只校验修订号。复用队列、权属、价格、流水及持久化。推进到成交时点后再核对报价期、条件、预算与鱼 ID。旧报价整批拒绝，禁止自动套新价。 |
| 重开、回档、跨版本 | [存档拒绝多余字段](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/save-schema.ts#L27-L36)，[存档结构](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/save-schema.ts#L213-L246) 无预设、预算或行情。[校验](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/save-validation.ts#L187-L205) 与 [迁移](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/save-migration.ts#L53-L79) 当前仅接受目标版本 1。 | 不直接往旧档塞字段。先评审契约、规则版本、配置校验、存档升级及回退兼容性，再做实现。沿用[正式存储提交校验](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/save-repository.ts#L376-L395)，禁止以独立缓存作为资产真相。 |

### 推荐的一次收购流程（待批）

1. **统一时点。** 沿用[现有 UTC+8 业务日](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/engine/state.ts#L7-L10)与应用认可的真实时间，按自然小时和日期确定期次，不用游戏内加速昼夜。采用左闭右开区间，周日到次日零点结束。以渠道、周期、规则版本与稳定种子生成确定清单，刷新不消耗作钓随机流。每个存档按渠道保存当前期次、规则身份与余额，重开不重抽、不补资金。回拨沿用[时钟异常处理](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-application/src/application.ts#L978-L992)，本地机制不能证明真实网络时间。
2. **主动查看。** 用显式业务动作确认本期实际查看的报价，普通查询、后台刷新与离线恢复不能增加已见记录。同一报价重复查看幂等。建议按渠道、鱼种、适用体色和可比规格汇总单价极值，把总成交额与单价分开。无成交时最高成交价保持未知。仅保存必要汇总，避免逐小时无限增长。
3. **结算。** 玩家选定渠道、报价、鱼 ID 及必要的保护确认。仅允许当前持有且位于鱼护的整鱼，首版建议拒绝手锁鱼，需先明确解锁。特殊保护鱼可在明确确认后交割，不能静默卖给收藏家。旧待处理鱼和展示缸走原有合法处置。禁止重复 ID、跨档凭据、失效报价或客户端自报金额。建议同一渠道同一期共享一笔资金，选中批次超预算则整批拒绝并允许重选，避免擅自替玩家挑鱼。
4. **一次确认。** 合法时移除相应鱼、增加现金、减少等额预算、写入可追溯的成交与统计、保存命令回执，整批同一次持久化。普通与自动出售保持原口径，鱼市手动成交不混入离线自动售或奖励基数。失败不得出现部分交易，既有合法时间推进照常。提交结果不明时先恢复核验，禁止另起请求补发。原请求重放依已有回执处理，不能重扣额度。
5. **旧档。** 保留原档、版本、世代、资产、锁、离线会话、报告和命令水位。建议仅在确认不会违背新满仓边界和保护要求时，按旧规则处理已开始的离线结算并留证，在无未决交易的安全边界切换。旧 SELL_NEW、SMART_SELL 和无法等价表达的规则保留来源，建议停止旧溢出行为、新过滤保持关闭待玩家选择。不能安全过渡则拒绝升级并保留可恢复原档，不静默清档或自动全部出售。新行情从未知开始，历史普通交易不伪造鱼市记录。

## 3. 经济影响与待裁决事项

### 3.1 优先决定怎样报价

**同种鱼跨规格使用一个固定公斤价，无法同时满足现有普通价保底和 180% 上限。** 按[当前普通售价](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/models/economy.ts#L6-L23)、[整数取整](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/packages/game-core/src/math/nat.ts#L41-L54)、[鱼种参考克重](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L417-L428)和[基础价与重量指数](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L489-L495)，普通色鲤鱼参考 1 kg 售 22 金，普通售价随重量的 0.70 次方增长。以下是同一轮收购两条鱼的纸面验算，不是运行数据。

| 普通色鲤鱼 | 普通出售 | 常规市场允许的整金币 | 若统一 22 金/kg |
| --- | ---: | ---: | ---: |
| 1 kg | 22 | 22～39 | 22，合规 |
| 10 kg | 约 22 × 10^0.70，取整 110 | 110～198 | 220，超上限 22 |

要让 10 kg 的鱼不超过 198 金，单价需压到约 19.8 金/kg，1 kg 的鱼又会跌破 22 金。特殊体色还会改变同重同种的普通价。即使把小数取整也无法消除这里的差距。

**建议采纳 A，保留按重量计价和相对普通售价的上下限。两项选择均需负责人裁决。**

| 方案 | 怎么成交 | 取舍 |
| --- | --- | --- |
| A 同期同类给相同行情倍率，按个体重量折算公斤价 | 令 P 为该鱼实际普通售价，w 为克重，m 为当期倍率。未取整公斤价 = 1000 × P × m ÷ w。以精确值按克重结算，成交前只做一次金额取整。 | 同一条鱼随行情变动，重量和体色沿用现有价值，倍率只乘一次。不同规格的公斤价会变化，需明确接受这一点。 |
| B 坚持固定公斤价，限定收购规格 | 对每个重量及体色范围先求所有合法单价的交集。交集为空就拆分规格或收窄收购范围。 | 更贴近统一牌价，但会增加配置，尤其影响已确认的“不限重量”收购。需重审范围，不能自行缩小。 |

方案 A 实质是按同鱼普通价乘当期倍率，再折算每公斤价格。例如当期 150%，1 kg 鲤鱼卖 33 金，10 kg 鲤鱼卖 165 金，折合分别为 33 和 16.5 金/kg。若希望存在一个独立于个体的固定市场单价，应选 B，不能用四舍五入后的折算价重新结算。

**整数边界也要明确。** 普通售价 1 金的鱼在常规市场最多只能收 1 金，直接四舍五入到 2 金已超限。建议逐鱼在渠道合法整数区间内取最接近目标的金额，再汇总扣款，单卖与合卖一致。区间按下界向上取整、上界向下取整。若某个窄档或渠道找不到合法整数，不能暗改倍率或收走鱼，需在报价生成前判定可达性。建议常规五档只作为抽取目标倍率的区间，前四档左闭右开、末档含顶点，最终实收守渠道总边界。另需决定低价小鱼无溢价是否可接受。行情历史建议以同规格可比报价区分重量影响，未选定计价口径前不冻结历史字段。

### 3.2 普通玩家能否早晚各上一次

[BD-R1 预审勘误](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L971-L986)和[负责人裁决](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L993-L1003)优先于[原交付表](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/BD_R1_REPORT.md#L11-L45)。同一种子、两次各 6 分钟前台，旧 B 纯离线有效约 40 分，旧 D 约 9 小时 20 分，两组额度外均为 7 小时 48 分。D 在满仓后还能卖新鱼，不能推断新过滤能钓同样久。B 终点现金 159，另有可售 133，按普通价全卖理论上有 292 金，足以买 160 金溪流竿，终点没有实际卖出。以上仅解释历史样本，不能推导留存、登录频次效应或平衡达标。

- **有效时间决定基础产出。** 按[已有节奏假设](https://github.com/Revee1106/idle-fishing/blob/9b63bef93b4f98ebf52b9bb509753ec1779ec2c4/reports/design/IF-CONTENT-P1/PRODUCT_DESIGN.md#L293)每小时 90 条、开局 8 小时额度，若一直有空位则约 720 条。空护 30 格想撑至末段，平均留鱼比例约需压在 30/720 ≈ 4.17% 附近或更低。若带着 15 条库存离开，可留比例约降到 2.08%。保护鱼同样占格，平均数无法保证不提前满仓。建议提供可主动选择的保守预设示例，默认不代玩家开启全售。过滤过宽、角色等级、饵料和离开前剩余空格应分别记录。
- **扩容有两种收益。** [30→60→120→240 格](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L633-L640)逐级需 250、1000、4000 金。扩容可以多留待售鱼，也能延长有效作钓。若按相同的 90 条/小时且保留 10% 粗算，空 30 格约 3 小时 20 分填满，60 格约 6 小时 40 分。保留极少时不必扩容，备货玩家会更看重空间。先观察首笔扩容与买竿、解锁之间的取舍，不预调价格。
- **成长与现金分开。** [溪流竿需 2 级和 160 金](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L612)，[水库需 8 级和 600 金，10 级离线档升至 12 小时](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L715-L720)。按建议，交易不另给经验，过滤减少停钓可同时增加经验与收入。两段离线各有自己的锁定额度。要分开记“达到等级、现金够用、卖库存才够、实际购买”四个时点。对照[首购和水库节奏目标](https://github.com/Revee1106/idle-fishing/blob/9b63bef93b4f98ebf52b9bb509753ec1779ec2c4/reports/design/IF-CONTENT-P1/PRODUCT_DESIGN.md#L236)时区分有效时间、自然时间和回归次数。
- **溢价不等于总收入。** 同一批已售鱼的额外收入 = 实收 − 逐鱼普通售价之和。总金币另计其他收入、饵料、装备、解锁与扩容支出。未售鱼仅列估值。若收购资金为 B、最高倍率为 M，单期额外收入至多为 B × (1 − 1/M)。常规市场上界约为资金的 44.4%，特殊体色收藏家约为 71.4%。[体色溢价已在基础价内](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-CONFIG/MAPPING.md#L453-L459)，不能再重复加一次。
- **每小时补资金可能奖励频繁登录。** 同一自然日内主动赶 24 个时段的玩家最多接触 24 期额度，早晚各交易一次只接触 2 期。机会数相差 12 倍，不代表收入差 12 倍。实际受鱼源、资金、仓位和报价约束。建议以“常规两次登录能达成成长目标、额外经营的收益主要来自有选择地备货”为校准依据。周末高价鱼还要检查单条合格鱼是否长期高于买家整期预算，避免出现有需求却始终无法成交的情形。

### 3.3 还需负责人决定什么

| 优先次序 | 建议与影响 |
| --- | --- |
| 先定计价和可比行情 | 优先 A。对同鱼种、体色用固定参考重量记录可比公斤报价，实际成交最高价另记实际规格和单价。若参考重量不在收购范围，改用该报价的合格参考规格并分开统计。未见报价不得由后台补写。 |
| 再定安全边界 | 建议开关和预设只影响生效后的新鱼，已出竿采用出竿时的规则。不能表达的旧策略保持暂停待处理。新交易只收鱼护内未手锁的鱼，保护鱼须明确确认。到期拒绝、余额不足整批拒绝，支持重新选择。 |
| 最后定初始数字 | 逐渠道给定资金与分配方式、酒楼重量范围、巨物门槛、抽取权重、预设上限。先用 12 鱼现有可达范围核查，周日按 4 个组合抽取。各档概率及普通玩家与深度经营玩家收益差仍需验证，不引入未批准的日限额。 |

## 4. 首版范围与最小开发方案（建议，未派工）

**首版保留完整玩家路径。** 先能安全离开、回归并变现，再加入差异化买家。两类渠道共享时钟、报价、整鱼验价、预算和成交记录，四位鱼商仅在日历、池、条件和参数上不同。扩充鱼种和鱼商、预测工具、行情曲线、离线历史回放、自动择价交易、玩家间交易或新模拟框架均不列入首版。具体延期需另行确认，不删减已认可的四位鱼商、多预设或个人记录。

| 顺序 | 最小交付与依赖 | 未来验收至少需要的相邻对照 |
| --- | --- | --- |
| 0 决策与兼容设计 | 先批 3.3 的口径。列出正式契约、规则版本、配置、存档迁移及回退策略，确定实现者与独审。 | 同种轻重鱼、1 金鱼、特殊色、收购余额不足、跨整点与旧档兼容各有可复算的预期。未解决保底或旧档安全则不转实施。 |
| 1 入护前过滤 | 复用生产结算、售鱼流水和离线会话。先交付多预设、保护、最后一格、暂停与恢复。暂只用普通出售验证该段。 | 关闭过滤、同条条件全中与少一项、重量端点、空规则确认与取消、重复特殊色、切预设后旧库存不动。29/30 过滤卖出仍 29，保留则立即 30 并停，30/30 无新增消耗或产出，清位后可恢复。在线和离线同时间线一致。 |
| 2 常规市场 | 复用应用命令、存档和确认回执。实现一个小时期次，含整鱼出售、主动查看、已见与成交汇总。 | 有效报价、过期报价、重复 ID、余额恰好及差 1、保护与取消、交易前后重开。成功时金币增量等于预算减量，鱼 ID 只消失一次，统计只加一次。失败无交易副作用。 |
| 3 稀有鱼商 | 复用第 2 段，加入四份周历数据。 | 周一/三/六/日及无商日，跨日与同日重开不重抽，指定池和抽数正确，乌鳢两体色分辨，重量边界与不符样本。不同渠道余额与历史分离，离线跨多期不补收。 |
| 4 联调与体验复核 | 前三段通过后再按授权接入正式消费者，由 Gemini 独占 UI、图像和交互。用正式业务路径复核一次完整的留鱼、回归、查看、选售、恢复与重开。 | 同档重复 onShow 不改变报告/会话集合，不重复收入；重放同请求只回旧回执，换参拒绝。写入失败、未确认写入、切换世代、旧版在途与已满档均须有相邻合法对照。分别报告早晚登录与主动经营的可用现金、库存、暂停原因和可用交易机会。 |

**跨阶段风险。** 依 [PM-004 G2/G3](https://github.com/Revee1106/idle-fishing/blob/0aa69bb6def04c666a94092d2dec12091864bca7/reports/project-governance/PM-004/POLICY.md#L12-L24) 与 [分级验收](https://github.com/Revee1106/idle-fishing/blob/0aa69bb6def04c666a94092d2dec12091864bca7/reports/project-governance/PM-004/POLICY.md#L39-L45)，若进入实现，建议公共契约、经济与存档变更按 L3 受影响范围专项，包含 L2 玩法闭环、受影响历史回归、来源隔离与迁移恢复。具体范围需另批。误卖已确认资产、少付或重复入账、回退存档、同一期重置预算均应停止受影响交付，先保全证据。行情不可用时可明确关闭对应买家并保留正常售鱼选择，禁止自动改按低价成交。规则内满仓暂停属于预期；清位后仍无法正常恢复须另查。这里没有独审或验收结论。

**调度和停点。** 本次仅查阅 GitHub 原件、静态比对和纸面算例。未进行构建、测试、模拟、调参或实施。后续业务与契约取舍由主控拟定并交负责人决定，机械同步与已定检查优先考虑 DeepSeek 4.1 Flash 1017。实现、独审和验收执行均未新任命。独审须与实质设计及实现分离。[原裁决](https://github.com/Revee1106/idle-fishing/blob/666172688e3a788c9c87140be1118525d864b0bc/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L993-L1003)继续生效，旧失败、UNKNOWN、原账本、已用运行键及证据不变。BD-R1 保持 BD_R1_REWORK_REQUIRED，暂缓 R2，不启动其余八条、旧 CP1、BE-010、冻结或合并。本稿交付后等待负责人评议。
