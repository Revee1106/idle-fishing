# 挂机钓鱼｜过滤与交易公共契约变更候选 v0.1

2026-12-17 · IF-CONTENT-P1-SIM · 设计方送审稿，未生效、未映射、未冻结

**阶段 1 只增加一写一读。** 玩家能保存留鱼方案、指定下一竿使用的方案、在满仓时停钓，并在重开后恢复。普通价出售可独立完成。鱼市与周访的接口留到阶段 2、3，不在本段注册空实现。

[已决 A～E](EVENTS.md#L1194-L1198)及[T1～T3、起草授权和恢复](EVENTS.md#L1210-L1226)是产品依据。[阶段 0 方案](TRADE_STAGE0_V0.1.md)提供影响分析。本文的标识、类型、容量和错误映射为新增候选。现有冻结规则在另行批准前继续有效。下文 V1、V2 指业务结构版本，外层存档封装均为 format 1。

## 1. 契约差异及适用版本

| 对照 | V1 保留行为 | V2 阶段 1 候选 |
| --- | --- | --- |
| [接口 15 与设计类型](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/15-接口总则与开发交接.md#L15-L23) | 公共类型由设计方维护，工程端逐字节映射 | 只声明类型和接口，应用层沿用队列和命令信封。后续同时审议设计补充条款及两份类型文件 |
| [接口 16](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/16-核心计算与配置接口.md#L93-L101) | 原 22 集合、版本和摘要 | 保留集合数量，过滤限制写在 inventory 下，纳入 rules 和整包摘要。新增独立实验包身份 |
| [接口 17](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/17-应用指令与查询接口.md#L23-L37) | CMD07 替换原策略，结算时取最新值 | 过滤按本竿快照。旧策略入口只保留补饵用途。调整 CMD01、03、07、移动、查询与恢复判定 |
| [接口 18](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/18-状态机与结算事务接口.md#L74-L96) | 按旧 overflow 处理满仓，可有待处理鱼 | 所有新竿先查空位。保留占满立即暂停，不卖旧鱼、不产生待处理鱼 |
| [接口 19](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/19-平台适配存档广告与版本接口.md#L130-L132) | 原规则完成旧版事务 | 独立域新档，不导入、不补算 V1。应用和持久化层均按版本严格分派 |
| [接口 20](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/20-验收用例与开发任务拆分.md#L95-L109)及 21～23 | 原溢出、迁移、未知关联和永久引用反例仍有效 | 新增[阶段 1 的相邻验收](TRADE_STAGE1_TASK.md#acceptance)，不改旧样本期望，不放宽冻结门禁 |

**候选包身份。** 建议三元组 `(2, if.filter.0.1.0, engine.filter.0.1)`，contentPackId 为 `pack.if.filter.dev`，experiment 为 true，enabledFeatures 精确为 `["catch-filter-v1"]`。不登记 legacyRulesetVersion。仅限 DEVELOPMENT 与 AUTOMATED_TEST，拒绝 RELEASE 和不在批准范围的用途。V1 保留原白名单。新增支持须在新三元组、用途及功能组合三者同时匹配时才生效，不能只全局放开版本 2。

**输入与容量提案。** 沿用[原包](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/config/rules/if-content-p1/identity.json)的 12 种鱼、4 种特殊色、价格和容量。新增 `inventory.catchFilterLimits = {maxPresets:6, maxRules:8, maxBodyBytes:4096}`。日常、备货、巨物、收藏四类之外留两个自定义位置，8 条允许分别表达七种酒楼鱼并留一条其他条件。按规范 JSON 的 UTF-8 字节检查每份 FilterBody，超限整份拒绝。6 份草案、1 份激活内容、1 份当竿快照的内容上界为 32 KiB，未计元数据及外层转义；这只是纸面上界。实施时须另报完整存档字节与读写开销。规则条数和字节上限同时适用。

## 2. 阶段 1 公开类型增量

以下声明引用[现有基础类型](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/contracts/src/index.ts#L1-L23)。标识沿用 Id，计数及版本沿用十进制规范串 Nat，重量为正安全整数克。类型片段仅供逐项评议。

```ts
type CatchColor =
  | { kind: 'NORMAL' | 'SPECIAL' }
  | { kind: 'ONLY', ids: Id[] }

interface KeepRule {
  rarityAtLeast?: Rarity
  minG?: Gram
  maxG?: Gram
  color?: CatchColor
  speciesIds?: Id[]
}

interface FilterBody {
  protectSpecial: boolean
  rules: KeepRule[]
}

interface SavedFilter {
  slot: number
  version: Nat
  body: FilterBody
}

type AppliedFilter =
  | { mode: 'OFF' }
  | { mode: 'KEEP', preset: SavedFilter, confirmedEmpty: boolean }

type FilterEdit =
  | { op: 'SAVE', slot: number, expectedVersion: Nat, body: FilterBody,
      activate: boolean }
  | { op: 'ACTIVATE', slot: number, version: Nat, confirmEmpty: boolean }
  | { op: 'DISABLE' }
  | { op: 'DELETE', slot: number, version: Nat }

type FilterCommand = { type: 'SET_CATCH_FILTER', edit: FilterEdit }
interface CatchFilterState {
  nextVersion: Nat
  presets: SavedFilter[]
  active: AppliedFilter
}
interface CatchFilterView {
  revision: Nat
  presets: SavedFilter[]
  active: AppliedFilter
  inFlight?: AppliedFilter
  reservedSlots: 0 | 1
  limits: { maxPresets: number, maxRules: number, maxBodyBytes: number }
}
interface FilterReceipt {
  op: FilterEdit['op']
  slot?: number
  version?: Nat
  effect: 'SAVED' | 'NEXT_CAST' | 'DISABLED' | 'DELETED'
}
```

| 挂接点 | 候选签名与兼容条件 |
| --- | --- |
| Command、CommandReply | Command 并入 FilterCommand。成功回执增加 `filter?: FilterReceipt`，仅本命令有值。原外层字段和错误协议不变 |
| ReadApi | 增加 `catchFilter(): Result<CatchFilterView>`。V1 返回 UNSUPPORTED_FEATURE，新版未就绪按原读取门禁处理。只读深拷贝，不取墙钟、不推进、不展示计划鱼。同步覆盖消费者和代理的类型检查 |
| GameState、Attempt | 新增 `fishing.catchFilter` 和 `fishing.attempt.filterAtCast`。共享类型可选以容纳 V1；运行时 V1 禁止两者，V2 必有前者且有尝试必有后者。prepare、历史 CastSnapshot 和 CatchArchive 不增加过滤内容 |
| GameConfig、InventoryRules | V2 必有 catchFilterLimits，V1 禁止。能力由验证后的包身份决定，配置和存档形状必须一致 |
| 初值 | nextVersion 为 "1"，presets 为空，active 为 OFF，未启用时全留。新建方案默认 protectSpecial=true，关闭必须由玩家主动选择，保存时必须显式给出布尔值，缺失拒绝。reservedSlots 从 attempt 是否存在派生，不能写入存档 |

### 2.1 请求、副作用及冲突

1. 保留 [dispatch 协议](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/17-应用指令与查询接口.md#L5-L11)。只接受对应分支的精确字段。结构、数字或空行错误在入队前以 INVALID_ARGUMENT 拒绝，不占序号。已有同序同摘要在世代和存储确认有效时只回放最近回执，同序异参为 COMMAND_CONFLICT，旧序号为 STALE_COMMAND，外层修订不匹配为 STALE_REVISION。新命令先推进到生效时点，处理当刻旧竿结算，再修改过滤，最后允许新开竿。
2. SAVE 的 slot 为 1～6。新建须 expectedVersion="0" 且槽空，更新须与该槽当前版本一致。每次实际改写取全档 nextVersion 后递增，删除不回退，禁止占用 nextObjectSeq。预设按槽升序存。内容相同且无生效差异返回 NO_CHANGE。内容相同、要求切换到该版本时只切换，不分配新版本。
3. SAVE 的 activate=false 只改草案，正在生效的旧版内容继续完整保留。activate=true 仅限非空方案，成功时保存与激活同笔完成。空方案须先保存再 ACTIVATE，本次请求必须绑定同一世代、同槽、同版本并显式 confirmEmpty=true。零规则且保护开时仅售非保护新鱼，保护关时才可能全售。非空方案 confirmEmpty 必须为 false。修改规则或保护开关后不继承全售确认。即使删除后在同槽重建相同内容，也必须使用新的版本和新的明确确认。禁止把无效行清理成零规则。
4. ACTIVATE 保留独立内容快照。DISABLE 将 active 置 OFF，保留预设。DELETE 不得删除当前激活槽，即使草案已更新；先停用或切换。已停用的旧槽即使仍被当竿使用也可删除，当竿独立副本不变。处理成功时 SAVE 返回 SAVED 或 NEXT_CAST，ACTIVATE 返回 NEXT_CAST，DISABLE 返回 DISABLED 且省略槽与版本，DELETE 返回 DELETED 和被删身份。命令自身不改变金币、经验、鱼获、补饵或随机流。
5. 合法结构进入业务层后，槽缺失或未披露标识返回 NOT_FOUND，预设版本冲突返回新增 FILTER_VERSION_CONFLICT，空方案未确认返回 CONFIRM_REQUIRED，删除活动槽返回 LOCKED，配置限额或组合不合法返回 INVALID_ARGUMENT，未启用能力返回 UNSUPPORTED_FEATURE。正常业务拒绝记录回执并消费序号，不改变过滤状态。技术失败遵循原失败恢复流程。成功与失败回执都要能被对应版本重新载入。
6. 使用独立设置事务，避免[通用库存变化与奖励级联](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-core/src/engine/commands.ts#L980-L1014)因编辑预设被触发。仍须走原校验、修订、提交与发布流程。命令自身 goldDelta 为 "0"，fishIds 为空；时钟推进、合法开竿产生的变化分账，不得为满足断言取消推进。

### 2.2 条件真值与持有保护

每条 KeepRule 至少提供一个条件，禁止额外字段。重量含两端，双端须 minG≤maxG。稀有度取捕获时的鱼种稀有度，按 COMMON、UNCOMMON、RARE、EPIC、LEGENDARY 递增，与个体等级无关。多选 ID 非空、唯一、可见且合法。ONLY 只列具体特殊色，普通色用 NORMAL；指定鱼种时每个指定颜色须在所选鱼种中存在。无可行鱼种或重量交集的规则拒绝，阈值重叠不重复处理。上限按规范化内容计算，顺序以原命令摘要为准，不在重放时重排请求。

**留鱼判定**依次为 OFF 全留；开启保护且为特殊色则留；任一规则的全部已设条件满足则留；其余按普通价自动出售一次。同项多选命中任一即可。重复特殊色同样受保护。只处理本次成功收获的新鱼，备货命中不自动加手锁。普通出售仍走 SELL_FISH 的持有及明确确认协议，过滤预设不重写手锁。V2 的普通出售保护投影与普通出售校验共用相同判定，空 retain 下以手锁为准。T2 的特殊色强确认另适用于市场交易，不以这个投影替代。

V2 的 SET_POLICIES 仅在 retain、sell 均为空且 overflow=STOP 时可改 replenish；其他旧处置输入整单拒绝 UNSUPPORTED_FEATURE。原 policies() 只反映兼容字段。既有补饵、最低保留金币和饵不足策略与过滤分开。

## 3. 状态机、事务及存档

| 检查点 | V2 必须成立的事实 |
| --- | --- |
| 开始、连竿、恢复 | 已有待处理阻断优先。鱼护满时绝不创建下一次尝试、扣饵、买饵或消耗钓鱼随机数。只有真正开始本竿才锁定 active 的不可变深拷贝。手动恢复和内部恢复均重新检查容量和其他阻断 |
| 在途与转移 | 未决尝试包括被暂停的 CASTING、WAITING、FIGHTING，预留 1 格，准备阶段预留 0。由缸转回须满足现有条数 + 1 + 预留格 ≤ 容量，否则 WAREHOUSE_FULL，原归属不变。无在途且转入后满仓，正在准备则暂停并保留进度，原本停钓则保持停钓 |
| 成功结算 | 捕获档案、图鉴、经验、奖励仍结算一次。未留鱼沿用 AUTO_SALE / NEW_CATCH，不计入鱼护；保留鱼占满则同笔建立 prepare，phase=PAUSED、pausedFrom=PREPARING、pauseReason=WAREHOUSE_FULL，mustCommit=true，待处理数为 0。禁止额外产生第 31 条或卖旧鱼 |
| 其他终态 | 空竿、失败、替代事件不执行新鱼过滤。正常终止释放预留；手动停钓、换组按原取消规则释放，不能补发或重新抽取。新规则不允许无空位结算在途鱼，遇非法状态保留可信档、阻断并报告 |
| 清位 | 售鱼、转出、扩容均不会自动解除满仓暂停。手动恢复后接续准备，不重新结算上一竿。仍满、待处理未解决、存储或时钟异常时不得恢复。单纯变更预设不清仓、不重启 |
| 离线 | 当刻终态先于额度暂停，若恰好占满，回归不能自动解开满仓。有效作钓 + 额度内暂停 = 已补算区间，额度外单列；报告自动出售只记新鱼实际收入，估值、奖励与普通手动出售分记。重复回归不新增同会话报告 |

**两道校验必须一致。** [settle.ts](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-core/src/engine/settle.ts#L196-L245) 与 [settlement.ts](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-core/src/engine/settlement.ts#L41-L59) 都限制结算后暂停。仅 V2 合法占满的终态增设上述分支，校验鱼护计数、捕获结果、准备快照、终止序号与提交要求。禁止对所有 PAUSED 放行。另查 [advance.ts](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-core/src/engine/advance.ts#L79-L109)、命令后的 tryStart 及回归自动恢复。已清位待玩家恢复是合法持续状态，不能仅凭当前未满判档损坏。

**同一方案的可复核示例。** 新档将只留 2 kg 及以上鲤鱼的方案存入第 1 槽，规则内容为 `{"protectSpecial":true,"rules":[{"speciesIds":["sp.liyu"],"minG":2000}]}`。首次 SAVE 使用 expectedVersion="0"、activate=false，返回版本 "1"，当时仍全留。ACTIVATE 使用槽 1、版本 "1"、confirmEmpty=false。已出竿者沿用 OFF，下竿起 1,999 g 普通鲤鱼按普通价售出，2,000 g 普通鲤鱼入护。

**版本与隔离。** 开发域和物理根目录或键前缀同时隔离，独占锁与实际位置一一对应。[三槽和三个元数据文件](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-application/src/save-format.ts#L7-L10)全部受限，包括读、枚举、写、删和恢复。新档仅在确认独立域为空时创建。V2 入口遇 V1、未来版本、缺依赖、世代冲突、损坏或未决写入时，按原错误或恢复分类处理；不得将其当 EMPTY、自动迁移、换代或回退低槽。V1 入口保留原有合法读取、恢复、删除语义。旧程序遇不支持版本必须明确拒绝，不替用户改写。

**存档不变量。** V2 完整校验预设槽唯一、版本水位单调、同版本内容一致、空方案确认和槽引用。激活内容可以比同槽草案旧，当竿快照允许引用已删除的历史版本。继续存在的同一 attempt 的 filterAtCast 与原 cast 都必须逐字段不变。保存、最近回执、业务修订和世代不得拆档。活动槽版本和在途版本均小于 nextVersion。已售鱼是否可裁剪仍受[历史关联与相邻提交规则](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/docs/interfaces/23-BE-009-R2补充设计决议.md#L121-L130)约束。版本 2 的任何应有字段缺失均不得默认修成全售。

## 4. 阶段 2、3 预留契约（本次不映射）

两个阶段共享表内协议，沿用[经济初值](TRADE_ECONOMY_V0.1.md)。阶段 1 不写市场资产字段，不开放虚假渠道。未来引入市场时另审版本迁移；不能将已启用市场的残缺档当作首次开户。

| 接口 | 必需语义 |
| --- | --- |
| market(channel) | 只读期次、清单身份、有效区间、报价、剩余预算和个人已见与成交汇总。无商日、售罄、未见、未成交分开表达 |
| marketPreview(channel, period, boardId, fishIds) | 同一买家允许跨品项、跨页选整鱼。只读逐条普通价、整数实收、资格、需确认对象、总额、差额及摘要。不得预扣资金或记录已看 |
| MARK_MARKET_SEEN | 仅主动查看真实当期品项才记录。按世代、渠道、期次、清单及品项去重，后台不补录 |
| SELL_TO_MARKET | 精确绑定渠道、期次、清单、鱼 ID 集、预览摘要与本批确认。只收鱼护内未手锁整鱼，所有特殊色强确认。跨期拒绝，整批超额不代选、不拆分、不改价 |

按 UTC+8 已接受业务时钟分期，时段左闭右开。同一期一笔初始资金，支出只增，换版本不补钱。独立派生清单，禁止改变作钓随机流。新请求在推进后重新验价；已确认的最近同请求优先回原回执。新增拒绝候选 MARKET_QUOTE_STALE、MARKET_INELIGIBLE、MARKET_BUDGET_EXCEEDED 及成功交易明细仅随阶段 2 一起评审。

普通售价 P、整数百分数 q、渠道上下界 L 和 U，实收取 ⌊(P×q+50)/100⌋ 后夹到 [⌈P×L/100⌉,⌊P×U/100⌋]。逐条精确求和，折算公斤价不反算。删鱼、售鱼流水、钱包、预算、历史统计与回执必须同笔。5 金鱼两条按 150% 需要 16 金，余额 15 金整批拒绝。后来清单过期不能改变已确认结果。历史仅按实际看到和成交分别记，周期汇总不依赖有限流水重算。周访只扩展日历、池、条件和预算。销量联动继续延期。

## 5. 批准与映射边界

本候选要求裁决阶段 1 的具体命令、预设限制、包身份及兼容规则。建议另行审议设计补充文件与正式类型差异，批准后指定单一映射责任人按[逐字节门禁](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/tests/backend/be-001/contracts-mapping.test.ts#L8-L19)同步设计类型和工程导出。若版本或接口影响未授权的其他消费者，先列出实际差异并协调所有权，不将问题转嫁给 UI。未完成适用审核、负责人裁决和归档前，本文不替代冻结接口。

当前无正式类型、实现、测试、调参、独审、冻结或发布结果。来源为[已核验的实验配置关闭点](https://github.com/Revee1106/idle-fishing/tree/025718fb204b07dab2bcfeeaeb6399b07c9edc16)与本专项 [EVENTS.md](EVENTS.md)，交付 SHA 由外部提交及读回记录定位。
