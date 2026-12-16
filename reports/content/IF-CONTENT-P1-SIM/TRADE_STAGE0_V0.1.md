# 过滤与交易 · 阶段 0 公共契约最小变更与存档兼容方案 v0.1

2026-12-16 · IF-CONTENT-P1-SIM · 供负责人裁决，未修改正式契约、代码或存档

**建议先在独立开发档跑通过滤、离线与恢复。** 第一段增加一项写命令和一项查询。第二段再加两项写命令和两项查询。第三段的四位鱼商共用第二段的交易能力。旧档在第一轮保持原样，升级能力单独验收。

[负责人裁决与阶段 0 授权](EVENTS.md#L1194-L1203)已确定 A～E 和顺序。[范围稿](TRADE_SCOPE_V0.2.md)说明玩家行为，[交易初值](TRADE_ECONOMY_V0.1.md)供以后验证。下文名称、版本和字段均为提案，只有台账中已确认的规则生效。固定分析点 `da2950eb18c46e2fd803afad25fe01778c9d52dd`。

## 1. 建议技术决策

| 编号 | 方案 | 为什么这样选 |
| --- | --- | --- |
| T1 | 新开发包使用独立规则身份及严格的结构版本 2，存档外层仍用 format 1。旧版 1 原样识别，不自动导入 | 满仓语义、在途快照和收购资金都要跨重开保存。缺少当期已用金额不能按零初始化。旧载入器必须能明确拒绝未来版本 |
| T2 | 预设、启用状态和本竿快照分开。备货条件只管新鱼去留；手锁沿用原字段。建议手动卖给鱼市或周访鱼商时所有特殊色均须明确确认，即使玩家关闭了自动保护 | 防止切换到另一套方案后，原有库存悄然失去手动交易保护。关闭自动保护仍允许按规则过滤新鱼 |
| T3 | 常规与周访共用一个预览和一个成交入口；保留普通卖鱼命令。报价期次、累计支出、个人行情与回执同档提交 | 允许玩家从库存中自行选择鱼获，预览不能锁住过期价格，重试不会重复扣款 |

T1 只针对新实验分支的建议，版本号尚未登记。T2 对关闭自动保护后手动卖特殊鱼给鱼市或周访鱼商增加一次确认，属于新增取舍。若希望关闭保护也取消手动确认，需要另定已保存鱼获的保护边界。

## 2. 最小接口表

沿用 [ApplicationApi 的队列、请求序号和提交协议](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/17-应用指令与查询接口.md#L3-L11)。所有写操作共用现有命令信封，只有应用层采样时钟和提交。所有读取为纯查询，只使用已发布快照，返回修订号和允许披露的字段。以下为业务形状，不是已开放 API。

| 阶段 | 接口建议 | 最少输入和返回 | 核心约束 |
| --- | --- | --- | --- |
| 1 写 | `SET_CATCH_FILTER` | 四个互斥操作。SAVE 写方案标识、预期方案版本及内容；ACTIVATE 指定已保存版本及必要确认；DISABLE 关闭；DELETE 删除非活动方案。返回方案标识、版本和生效边界 | 保存草案不启用。修改当前活动方案时由 SAVE 显式选择同步生效，否则保留原激活快照。删除活动方案前先停用或切换。任何改动都不改已经抛出的竿 |
| 1 读 | `catchFilter()` | 已保存方案、激活版本、特殊色保护、本竿是否在用旧设置及预留格数 | 不暴露未上钩的鱼、随机状态或失败计划。预留格不重复计入真实鱼护数量 |
| 2 写 | `MARK_MARKET_SEEN` | 渠道、期次、清单标识、实际查看的品项标识集合 | 只认当期有效品项。重复查看同一项不累加；完全无变化沿用 NO_CHANGE。查询、预取、离线结算不写已见记录 |
| 2 写 | `SELL_TO_MARKET` | 渠道、期次、清单标识、非空唯一鱼 ID 集合、预览摘要、必要的本批保护确认 | 一个请求只占用一个买家的资金。允许多品项。成功返回逐条实收、总额、期次和剩余资金；不接受客户端金额 |
| 2 读 | `market(channel)` | 当前期次、有效区间、公开需求和倍率、可用资金、按渠道的本人行情汇总 | 无商日返回未到访，已售罄返回余额零，两者可区分。未见、未成交均保持未知。不泄漏后续抽取或概率 |
| 2 读 | `marketPreview(channel, period, boardId, fishIds)` | 各鱼可售性、规格、普通价、倍率、实收、需确认对象、批次总额、资金缺口及摘要 | 允许跨页选择，按实有鱼 ID 评估。分页大小与补饵的 maxBatch 都不限制可卖鱼数。只预览，不预扣、不登记已看 |

**现有接口怎样共存。** [原命令和回执](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/contracts/src/index.ts#L125-L139)的普通 SELL_FISH 不接受鱼商参数，手锁鱼仍依照[普通出售规则](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/17-应用指令与查询接口.md#L56-L60)执行。新版本保留 SET_POLICIES 的补饵设置，旧处置字段仅接受空 retain、空 sell、STOP，否则明确返回 UNSUPPORTED_FEATURE，禁止默默忽略。旧版继续执行旧协议。新版本的 policies() 仅反映兼容字段，实际过滤状态只由 catchFilter() 给出。PublicFish.saleGold 仍是普通售价。读接口新增能力须同步更新所有消费者、只读代理和测试替身，未启用时明确不可用。

**阶段边界。** 第一段只启用过滤，第二段增加常规渠道，第三段增加周访渠道。每段固定实验包三元组及内容哈希。相邻版本只能通过已审议的同引擎兼容路径升级，验证已有尝试和旧预算仍可解析；不兼容时各用独立开发目录，保留上一段档案，不强制清档。配置校验覆盖候选池与体色引用、组内不重复、可抽数量、重量端点、整数报价与概率总和、最高合格单鱼的预算可达性。

**参数与生效。** 一条规则内仅允许鱼种稀有度下限、正安全整数克闭区间或单边界、体色条件、鱼种集合。使用捕获时的稀有度。同行取交集，同项多选和不同行取并集。拒绝空行、倒置区间、重复或不可见引用；不能把坏规则删成空方案。关闭时全留，首次默认保护特殊色。只有明确启用零条规则才可全售未保护新鱼，确认绑定存档、方案版本、完整规则及保护开关，变更后旧确认失效。方案数量与每套规则的资源上限在正式契约候选中以体积测算确定，超限拒绝，不截断。

## 3. 引擎只在必要时改变状态

| 时点 | 持久化与约束 |
| --- | --- |
| 成功开竿 | 统一查待处理鱼与实际容量，再准入、扣饵、编号。将本竿过滤内容锁在当前 Attempt，随原尝试恢复。保留一格由在途状态推导，不另建会漂移的计数。没有成功开竿就没有预留 |
| 切预设、跨后台、重开 | 同一尝试的过滤快照不变。若旧竿在命令生效同毫秒终止，仍按原快照结算，然后应用新设置，再允许下一竿开始。仅新尝试取新设置。不给历史 CatchArchive 批量增加预设 |
| 鱼缸回护 | 目标已有 n 条，在途需预留 r 格，只有 n+1+r≤容量才可移入。暂停中的未结竿仍占预留，准备阶段无预留。拒绝时原归属、锁与资产不变 |
| 成功收鱼 | 先完成原有捕获事实、图鉴和奖励。保护或命中则入护，否则仅按普通价 AUTO_SALE / NEW_CATCH 一次。入护占满同笔转 PAUSED / WAREHOUSE_FULL，保留 PREPARING 进度并要求提交。不能生成新待处理鱼或出售旧鱼。失败、空竿、替代事件不执行鱼获过滤 |
| 解除阻断 | 售出、转走、扩容仅释放位置。手动 RESUME 校验所有阻断后恢复原阶段。离线期限自动恢复也不能越过满仓、待处理、时钟或存储阻断。停止或换钓组选项按原取消语义释放预留，不退已扣饵、不重结算 |

这涉及[结算时用最新策略](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/17-应用指令与查询接口.md#L37)、[原开竿条件](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/18-状态机与结算事务接口.md#L58)、[原准备与溢出规则](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/18-状态机与结算事务接口.md#L79-L96)三处明确差异。实现候选须同步检查[开竿](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-core/src/engine/start.ts#L167-L194)、[结算终态](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-core/src/engine/settle.ts#L196-L245)、[在途不可变检查](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-validation.ts#L525-L537)及两条恢复路径。仅调整 STOP 会漏掉满仓当刻和准备计时。

## 4. 行情、预算与成交

**期次身份。** 按应用认可的逻辑毫秒和 UTC+8 自然边界计算，常规按小时，周访按到访日，左闭右开。预算唯一键为存档世代、渠道和期次。版本只用于证明清单内容，不能纳入创建第二份资金的键。建议新交易规则在下一期启用；首轮开发包禁用热切换。报价以独立的确定性算法生成，输入包含稳定种子、世代、渠道、期次与已锁规则身份。清单按稳定顺序生成，不能改变钓鱼、个人事件或天气随机流。[原随机约束](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/19-平台适配存档广告与版本接口.md#L48)须明确批准新增派生约定。

**保存最少事实。** 每渠道保留最近生效的期次、固定规则身份、清单摘要、初始预算、已用金币及当期已看品项。余额只按初始减已用派生。清单由同版本数据重建，摘要不符或旧包缺失时不能重抽。未跨期前禁止减少已用额或删除记录。跨期纯查询只投影新一期，首次有效写操作才落档，不回填跳过的小时。历史按渠道、鱼种、适用体色、规格标识汇总，记录已见倍率极值、最高实收及对应规格和倍率、成交条数、克重、收入。汇总不按克数或每小时无限增长。有效旧记录缺失或损坏须拒绝恢复，不能解释成从未交易。

**一次成交的边界。**

1. 按[现有请求协议](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/application.ts#L668-L738)校验会话、结构、序号及修订。最近同序同摘要在可信存储身份有效时直接回原结果，跨整点也不重新估价。同序换参冲突，更早序号拒绝。新请求的修订过期不占序号。
2. 先推进到生效时刻，再验期次与清单。预览摘要绑定世代、渠道、期次、规则、按稳定顺序排列的鱼 ID、归属、保护、物种、体色、重量、普通价及实收。保护确认还要绑定需确认的具体鱼。摘要用来识别预览是否过期，金额一律由业务层重算。无关 tick 后可按最新修订重读，禁止自动代玩家换价。
3. 检查整批持有、归属、手锁、保护、品项条件与预算。普通价 P 取现有整数售价。报价 q 与渠道上下界 L、U 用整数百分点，逐鱼实收为 ⌊(P×q+50)/100⌋ 限于 [⌈P×L/100⌉, ⌊P×U/100⌋]，精确整数求和。金/千克仅折算展示。报价失效、超额、重复或任一不合格时均无交易变动，已合法推进的时间仍保留。
4. 成交同笔删除相应持有、保留应保留的历史记录、写逐鱼收入、扣等额预算、更新统计和最近回执。建议沿用 SALE 并仅在新结构增加市场来源明细，含渠道、期次、鱼 ID、报价身份及实际倍率。普通 SALE 不带该明细。回执增加可选交易结果，保留 goldDelta 的原义。**实收之和＝本批售鱼流水＝买家已用额增量**。补饵、成就等单列，不以余额净变化冒充成交。交易不额外发经验，不并入离线广告基数。
5. 提交前检查同一期已用额单调且不超预算、逐鱼收入、成交统计与回执一致，旧鱼不能重售。按[正式存储确认](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-repository.ts#L376-L408)成功后才返回结果。结果不明先恢复，不换序补发。流水裁剪后仍以已确认预算和汇总为准。[档案引用集合](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-retention.ts#L22-L44)和相邻校验须同步识别保留中的市场售鱼引用，不能仅因流水裁剪删除永久档案。

**错误口径。** 保留 INVALID_ARGUMENT、LOCKED、FISH_PROTECTED、CONFIRM_REQUIRED、NO_CHANGE、WAREHOUSE_FULL 等。建议仅新增 MARKET_QUOTE_STALE（报价或预览失效）、MARKET_INELIGIBLE（不符合该收购）、MARKET_BUDGET_EXCEEDED（整批超额）。三者属于推进后的业务拒绝，保存拒绝回执并消费序号。入队前结构错误、修订冲突、技术失败沿用原协议。枚举须同步覆盖[持久化成功与失败回执](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-schema.ts#L189-L206)，否则合法拒单也可能在保存时失败。

## 5. 存档与版本兼容

### 5.1 开发档必须隔离到实际文件

[三槽、世代、可信历史与事务标记](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-format.ts#L7-L10)使用固定相对文件名。[仓库通过 FilePort 读取这些文件](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-repository.ts#L123-L146)。因此建议为开发包指定独立文件根目录或平台键前缀、对应唯一 domain 和锁，所有读、写、删除、枚举和恢复都限制到该范围。相同物理位置不能使用两把不同的锁。开发包不得在新目录为空时搜索、复制或接管旧档。启动前证明两个位置互不重叠；无法证明则停用新开发档，不动原档。

### 5.2 版本分三层

| 范围 | 建议变更 | 保留项 |
| --- | --- | --- |
| 外壳与存储协议 | 保持 SaveEnvelope.format=1，新增内容只在 payload 内 | epoch、generation、物理 revision、三槽、事务标记、可信下限及删除恢复沿用原协议 |
| 业务状态和规则 | 新实验包使用 schemaVersion=2，独立 engineVersion、configVersion、contentPackId 和内容哈希。新增过滤状态、本竿快照、渠道与历史、回执扩展的严格形状 | 版本 1 的定义、验证、处置及旧包不变。版本 2 不接收 SELL_NEW / SMART_SELL。第一段市场关闭且初始历史为空，关闭不能清除已有交易事实 |
| 配置与发行隔离 | 建议过滤上限放在 inventory 下，收购配置放在 economy 下，按版本限定；按阶段启用过滤、常规、周访。启用条件与包身份绑定，禁用时拒绝对应写命令 | 复用[22 个配置集合](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/16-核心计算与配置接口.md#L98-L99)中 rules 的摘要，重算新包哈希。保留[旧包白名单](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-config/src/manifest.ts#L31-L49)和[RELEASE 拒绝实验包](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-config/src/config-api.ts#L129-L134)，不能把原实验包改标正式包 |

**两处容易遗漏的依赖。** 当前[载入校验](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-validation.ts#L186-L198)只接受版本 1，[槽解码](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-format.ts#L101-L127)与[应用收件](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/application.ts#L461-L499)都含固定版本判断，[结构转换](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-migration.ts#L53-L79)只允许目标 1，[配置切换](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-migration.ts#L102-L112)还要求引擎一致。建议按用途和版本明确分派校验器，禁止只把常数 1 统一替换为 2。结构转换中不得偷偷改规则版本，跨引擎升级需要单独获批的桥接方案。

[对象编号审计](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-application/src/save-validation.ts#L616-L650)把鱼缸和离线会话作为非金币分配者。预设采用存档内独立稳定标识与内容版本，报价和批次标识从现有身份派生，不消耗 nextObjectSeq。真实售鱼流水仍走[既有金币编号](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/game-core/src/engine/gold.ts#L36-L58)。这样不会把新增编号误判为已被裁剪的金币流水。

### 5.3 兼容矩阵

| 输入 | 首轮处理 | 将来允许迁移前的必要证据 |
| --- | --- | --- |
| 独立开发域确认为空 | 在该域建新档，过滤关、特殊色保护开、无已见或成交历史 | 首次提交与重开一致，原域文件清单及摘要不变 |
| 同版已存在尝试、已满或已交易 | 原样恢复，不重抽、不补钱、不重新扣饵。已满保持暂停 | 按尝试、鱼 ID、暂停阶段、命令水位、期次和余额逐项核对 |
| 旧版空闲或带旧策略 | 第一轮不导入，旧域仍由原版本使用 | 将来只处理可证明等价的部分，过滤默认关，保留旧策略来源、补饵、历史保护和资产，不能把原自动卖出偏好转为全售 |
| 旧版离线未结、在途、准备中、待处理鱼或未决广告 | 保留旧档，不能交给新规则补算 | 按[旧版过渡约束](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/19-平台适配存档广告与版本接口.md#L130-L132)验证原规则区间、旧尝试锁定和待处理归属。若补算会继续满仓作钓或卖旧鱼，单列待裁决，禁止强迁 |
| 不确定写入、缺旧包、未来版、冲突或损坏 | 恢复原事务或明确拒绝，保留现场。不能回退到可读的较低槽，不当空档 | 验证可信下限、各槽和事务身份。墓碑仍为 DELETED，仅允许原协议下显式新建 |

未来迁移须另批。先锁定可信来源，在隔离副本验证，比较逐鱼所有权、保护、金币与流水、经验、奖励键、随机状态、离线进度、报告、世代和命令水位。结构转换本身零收益。按批准的单一切换点提交并读回，失败不覆盖最后可信来源。新档一旦承载新交易，不以旧备份恢复可花余额。不得同时让两个副本承接同一份真实进度。

## 6. 后续契约候选范围与验收依据

固定点的[设计类型](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/contracts.ts#L125-L148)与[工程公共类型](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/packages/contracts/src/index.ts#L125-L148)已全文比对一致。后续以设计方批准的语义为唯一来源，禁止两端各自加一份交易算法。下列为提案涉及面，**不授予写权限**。

| 范围 | 需要审议的变化 | 不变边界 |
| --- | --- | --- |
| 接口 15、16、设计和工程公共类型 | 新版本能力、三个新增业务错误、规则校验、命令和投影类型 | [冻结及所有权](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/15-接口总则与开发交接.md#L17-L23)，不新增网络服务或第二种调度入口 |
| 接口 17、18 | 三写三读、满仓阻断、过滤生效、移动与恢复、交易原子性 | 普通出售、补货、原始捕获与结算只做一次 |
| 接口 19、20 | 版本分派、隔离、摘要、市场派生及相邻状态检查，分版本验收 | [旧版满仓反例](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/20-验收用例与开发任务拆分.md#L95-L96)仍按原规则回归；[旧版升级用例](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/20-验收用例与开发任务拆分.md#L142-L145)不以开发新档代替 |
| 接口 21～23 | 逐项对照保留，不推定需要改写 | [正式历史映射限制](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/21-S1第一批设计补充与技术债务.md#L35-L41)、[旧档未知事实](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/22-BE-009补充设计决议.md#L134)、[所有提交路径的历史保护](https://github.com/Revee1106/idle-fishing/blob/da2950eb18c46e2fd803afad25fe01778c9d52dd/docs/interfaces/23-BE-009-R2补充设计决议.md#L121-L130)不放宽 |

### 最小验收向量（预期，均未运行）

| 编号 | 输入与相邻对照 | 预期 |
| --- | --- | --- |
| F1 | 29/30，留鲤鱼且至少 2,000 g。普通鲤鱼 1,999 / 2,000 g，另测同重草鱼及重复金色鲫鱼 | 分别自动售、入护即停、自动售、默认保护入护即停。30/30 无新尝试或作钓消耗 |
| F2 | A 方案留鲤，抛竿后启用 B 留草，重开后本竿与下一竿均为普通鲤鱼，空间充足 | 本竿保留，下竿出售。反向切换反向判定。空规则取消、保护切换后复用旧确认均不得触发全售 |
| F3 | 剩一格或两格时有在途，尝试从缸转入。另测满仓后清位、回归及主动恢复 | 一格拒绝、两格允许；清位不代开竿。最后一条恰逢离线截止只结算一次，待机与额度外分列 |
| M1 | 同一报价纯查询、主动看、重复看、离线跨小时 | 只有主动看进入对应渠道历史；未交易保持成交未知；作钓随机流与同时间线对照一致 |
| M2 | 同一批两条普通价 5 金，常规 150%，余额分别 15/16；另测 1 金、180% | 前者整批拒绝，后者逐条 8 金，扣 16 金，余额零；低价鱼实收 1 金 |
| M3 | 10:59 预览，11:00 新提交；对照 10:59 已确认、11:00 重试最近请求 | 前者拒绝成交，后者只回原回执。同序换参冲突。跨页重复 ID、混入手锁或已售鱼整批无交易 |
| M4 | 周三鲫鱼 80/81/200/201 g，周六鲤鱼 2,999/3,000 g，周日指定白化乌鳢与金黄色乌鳢，周一与无商日 | 分别按常用区间、常规门槛、指定体色和日历核对。同日不重抽，不同渠道不串账 |
| S1 | 开发档建立、交易、删除及重开，对照旧域原始六个存储位置 | 旧域无写、无删。新域不得读旧域补空。墓碑不复活；未知版本不能通过低版本槽绕过 |
| S2 | 写前失败、完整写入未返回、确认后重复请求、流水裁剪后重开 | 只允许完整成交一次或未成交。恢复后逐鱼、钱包、预算、个人记录和回执一致，不能保留鱼同时到账 |

后续先评议 T1～T3。若另获授权，再编制契约差异候选及实施任务书，固定目标包、资源上限、阶段间版本兼容、验收与独审范围。建议按 PM-004 L3 覆盖受影响契约、经济、存档及历史路径，联调覆盖 L2。误售、重复入账、旧域被写、同一期余额被重置、暂停后无法恢复立即停止并保留证据。

**交付边界。** 只读核对 GitHub 文件和纸面预期。未触及玩家本机、未验证平台路径、开发包、旧档升级或真实收益，未授权正式规则变更、角色任命、代码、UI、模拟、调参、冻结或发布。独立审核未指派。BD_R1_REWORK_REQUIRED 及原有暂停事项保持不变。
