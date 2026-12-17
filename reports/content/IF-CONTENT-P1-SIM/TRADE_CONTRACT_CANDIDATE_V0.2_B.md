# 挂机钓鱼｜过滤与交易公共契约变更候选 v0.2（R1）

2026-12-17 · IF-CONTENT-P1-SIM · **文稿返修，未生效、未映射、未实施、未验收**

玩家先选留鱼条件，本竿按出竿时的方案处置，下一竿才用新方案。最后一格被占用就停钓。清位后由玩家恢复，普通手售含特殊色鱼时整批先确认。阶段 1 只新增一项写命令和一项查询，不开放市场接口。

| 身份 | 固定依据 |
| --- | --- |
| 原稿 | [契约 v0.1](https://github.com/Revee1106/idle-fishing/blob/639b90d2c141aa47937806547b2bcb0b76db4bd1/reports/content/IF-CONTENT-P1-SIM/TRADE_CONTRACT_CANDIDATE_V0.1.md)及同提交阶段 1 任务书，固定于 `639b90d2c141aa47937806547b2bcb0b76db4bd1`，均原样保留 |
| 返修依据 | [Gemini 独审 v0.3](https://github.com/Revee1106/idle-fishing/blob/4dcdff72f66c8c2bcb0e7e6f5c89036cba3b8dd8/reports/content/IF-CONTENT-P1-SIM/TRADE_CONTRACT_PRECHANGE_INDEPENDENT_REVIEW.md)与[负责人 DEC-01～03](https://github.com/Revee1106/idle-fishing/blob/659a69069a678f4f7a06478698da7f3210750d1f/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1264-L1275)，接手基线 `659a69069a678f4f7a06478698da7f3210750d1f`；负责人于 2026-12-17 09:55:32 +08 在本次 R1 两稿起草交接中确认未同步事项 NONE，仅适用于本次接手 |
| 技术对照 | [CONFIG 关闭点](https://github.com/Revee1106/idle-fishing/tree/025718fb204b07dab2bcfeeaeb6399b07c9edc16) `025718fb204b07dab2bcfeeaeb6399b07c9edc16` 的接口 15～23、公共类型及实现，含 BE-009 冻结行为。它是拟建枝父点，不是开发授权 |
| 配套文稿 | [阶段 1 任务书 R1](TRADE_STAGE1_TASK_R1_B.md)。本文中 DEC 决策按台账执行；具体类型、错误码落点、校验和衔接方式属于待审提案。并非已改写冻结规则 |

## 1. 分版与能力

V1、V2 指业务结构版本；两者 `SaveEnvelope.format` 均为 1。先验证配置身份，再决定允许的读写及存档形状。不得只扩展全局版本白名单，也不得依赖前端隐藏功能。

| 范围 | V1 保留 | V2 阶段 1 候选 |
| --- | --- | --- |
| 配置 | 原规则及合法用途不变；原 12 鱼实验包 `(1, ifp1.config.0.1.0, engine.v0.3)`、`pack.ifp1.core`、`enabledFeatures=[]`，仍允许 SIMULATOR | `(2, if.filter.0.1.0, engine.filter.0.1)`、`pack.if.filter.dev`、`experiment=true`、`enabledFeatures=["catch-filter-v1"]`，不登记 legacyRulesetVersion |
| 用途 | RELEASE 仍拒绝实验包 | 仅显式 DEVELOPMENT 或 AUTOMATED_TEST；SIMULATOR、RELEASE、缺失或其他用途均拒绝 |
| 处置 | 原 retain、sell、overflow 与结算时最新策略；原满仓及待处理行为 | 新鱼按当竿快照处置，旧溢出处置禁用，鱼护满即停，不产生待处理鱼 |
| 档案 | 合法旧档仍可按旧协议读取、恢复、删除 | 仅独立开发域，不导入旧档，不补算，不复活墓碑 |

**校验必须贯通。** `game-config` 校验原始输入、注册与解析时查结构、版本三元组、包名、实验标志、功能、用途、22 集合及摘要；应用在接收已验证包和切入运行时再按实际用途核对；持久化层在读取、采纳、提交和恢复时复核主版本及所有嵌套引用的锁定身份和用途。禁止借在 AUTOMATED_TEST 验过的包换用途。配置结构、摘要或限额错误为 `CONFIG_INVALID`；不支持的版本或用途拒绝进入业务，按所在层原有错误映射，不打开替代存档。两份实验包内容版本隔离，旧包 7 项指纹不改，V2 另生成并报告，不沿用旧摘要。

**容量。** 沿用原 12 鱼、4 特殊色、价格、成长、容量、掉率、广告和离线额度。只新增 `inventory.catchFilterLimits={maxPresets:6,maxRules:8,maxBodyBytes:4096}`，计入 rules 与整包摘要。每份 `FilterBody` 取现有 `canonicalStringify(body)` 的 UTF-8 字节长（无 BOM；对象键按规范排序，所有数组保序），不得用字符数、命令信封大小或存档外层转义长度代替。独立限额同时满足，超限整份拒绝。6 份草案、1 份激活副本、1 份在途副本的内容上界为 32 KiB，不含元数据、外层转义或三槽复制。F08 仍验 6/7、8/9、4096/4097；字节边界允许独立规范化向量，另报最大合法样本实际字节、完整存档和读写成本。真实样本触不到边界时如实标明，禁止伪造鱼种；不新增缩小上限的端到端必验。

## 2. 公开类型及消费者（BLK-01、BLK-02、DEC-01）

以下为相对[现行双类型基线](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/contracts/src/index.ts)的增量提案。沿用 `Id`、`Nat`、`Gram`、`Rarity`、`SaveIdentity={generation:Nat;epoch:Id}` 与 `Result<T>`。所有输入按判别分支精确验证；类型可选不代表运行时允许 V1/V2 混用。

```ts
export type CatchColor =
  | { kind: 'NORMAL' | 'SPECIAL' }
  | { kind: 'ONLY'; ids: Id[] };
export interface KeepRule {
  rarityAtLeast?: Rarity;
  minG?: Gram;
  maxG?: Gram;
  color?: CatchColor;
  speciesIds?: Id[];
}
export interface FilterBody { protectSpecial: boolean; rules: KeepRule[] }
export interface SavedFilter { slot: number; version: Nat; body: FilterBody }
export type AppliedFilter =
  | { mode: 'OFF' }
  | { mode: 'KEEP'; preset: SavedFilter; confirmedEmpty: boolean };
export type FilterEdit =
  | { op: 'SAVE'; slot: number; expectedVersion: Nat; body: FilterBody; activate: boolean }
  | { op: 'ACTIVATE'; slot: number; version: Nat; expectedIdentity: SaveIdentity;
      bodySha256: Id; confirmEmpty: boolean }
  | { op: 'DISABLE' }
  | { op: 'DELETE'; slot: number; version: Nat };
export type FilterCommand = { type: 'SET_CATCH_FILTER'; edit: FilterEdit };
export interface CatchFilterLimits { maxPresets: number; maxRules: number; maxBodyBytes: number }
export interface CatchFilterState {
  nextVersion: Nat;
  presets: SavedFilter[];
  active: AppliedFilter;
}
export interface CatchFilterView {
  revision: Nat;
  presets: SavedFilter[];
  active: AppliedFilter;
  inFlight?: AppliedFilter;
  reservedSlots: 0 | 1;
  limits: CatchFilterLimits;
}
export type FilterReceipt =
  | { op: 'SAVE'; slot: number; version: Nat; effect: 'SAVED' | 'NEXT_CAST' }
  | { op: 'ACTIVATE'; slot: number; version: Nat; effect: 'NEXT_CAST' }
  | { op: 'DISABLE'; effect: 'DISABLED' }
  | { op: 'DELETE'; slot: number; version: Nat; effect: 'DELETED' };
```

| 现有声明位置 | 精确挂接差异 |
| --- | --- |
| `Command` | 联合末尾追加 `\| FilterCommand`。不改变 `CommandEnvelope={seq,expectedRevision,command}` 或已有命令参数 |
| `ErrorCode`、`CommandReply` | 前者追加字面量 `'FILTER_VERSION_CONFLICT'`；后者增加 `filter?: FilterReceipt`，仅成功的过滤命令必须有，其他成功回执不得带。失败仍为原 `Result` 错误分支 |
| `ReadApi` | 必填方法 `catchFilter(): Result<CatchFilterView>`。不加写入旁路，不改变 `commandMetadata()` 与 `persistence()` |
| `GameConfig.inventory` | 在现有内联对象内增加 `catchFilterLimits?: CatchFilterLimits`，无须抽取或假定存在 `InventoryRules` |
| `GameState.fishing` 即 `FishingState` | 增加 `catchFilter?: CatchFilterState`。V2 必有，初始 `{nextVersion:"1",presets:[],active:{mode:"OFF"}}` |
| `Attempt` | 增加 `filterAtCast?: AppliedFilter`。V2 有尝试即必有，含 OFF 和暂停在途。无尝试不造快照；不向 `CastSnapshot`、`prepare`、`CatchArchive` 增加字段 |
| 最近回执与配置、存档校验 | V1 禁限额、状态、快照、`reply.data.filter` 和 `FILTER_VERSION_CONFLICT`；配置混入报 `CONFIG_INVALID`，同版本存档结构越界报 `SAVE_CORRUPT`，不以兼容修复接纳。V2 成功、业务拒绝与全部历史合法回执能按所属版本重载 |

**纯读取。** 从已发布的 `ReadAccess.state()/config()` 同步投影，`revision` 是业务修订，不是物理提交号；按槽升序返回草案、激活副本、当前尝试快照（仅存在尝试时）、限额与派生预留格。逐项深拷贝，不读钟、不推进、不写盘、不消耗随机数，不暴露计划鱼或失败节点。没有可读状态按原读取门禁返回 `NOT_RUNNING`，已就绪 V1 返回 `UNSUPPORTED_FEATURE`。保持既有 `createReadApi(access)` 调用点，不要求旧测试新增必填回调。

**同窗交接。** 正式映射前先列明两份类型、`views.ts`、只读代理、Node/Cocos 消费者及 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts` 的影响和责任人。未来设计责任人单独获批后同步 `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts`，要求逐字节一致。CP1 要有真实 V2 读取与 V1 明确不支持，CP2 接通写入；不能等到 CP2 才补齐使 CP1 可编译的读取。前端实改只由另获授权的 Gemini 在同一集成窗口完成；未获授权、消费者断裂或不可核验时，停在受影响的集成点，报告路径与错误。不得用可选方法、空桩、类型断言、改旧测试、跳过编译来冒充兼容。真实 Node/Cocos 构建产物消费与实际客户端覆盖分别列证，不能以 Node 测试代替真机结论。

## 3. 命令、确认与重放

### 3.1 世代绑定与排队顺序

1. 仅运行中且可提交时受理。调用方从同一已发布快照取得 `read.persistence()` 的 READY 身份、`commandMetadata()` 的下一序号与业务修订、`catchFilter()` 中的槽、版本和内容。读取跨修订或换代须重新读取，不能把新档身份自动套在旧确认上。玩家确认的对象为**当前存储域绑定的世代 + 槽 + 版本 + 完整内容（含 protectSpecial）**。V2 每个新档的 epoch 按本域命名空间唯一生成，禁止跨独立域复用同一身份；域切换销毁旧会话。
2. `ACTIVATE.expectedIdentity` 使用上述原始 `{generation,epoch}`；`bodySha256=sha256HexCanonical(preset.body)`，即 §1 规范字节的 SHA-256 小写 64 位十六进制。两者连同槽、版本和确认布尔值原样纳入请求摘要。摘要只证明内容对应，不能代替明确确认。入队前复制并检查结构，执行时在现有串行队列内先核对入队会话与当前会话，再核对请求身份与当前可信身份、`state.saveEpoch`，之后才看序号、重放、修订、时钟。提交前由同一域的锁内存储协议核对世代和预期物理修订，不能只信请求或只采集 dispatch 时的当前世代。
3. R03 的两种旧确认都要拒绝：A 档已排队后换到 B；或换到 B 后才把 A 的原请求再次提交。哪怕两档 `seq/expectedRevision/slot/version` 完全相同，且 B 将 `protectSpecial` 从真改成假，旧确认也不得激活 B 的空方案。两种情况由会话或请求身份检查返回 `NOT_RUNNING`（detail `SAVE_EPOCH_CHANGED`），不消费序号、不推进、不写业务档。若存储本身与已发布身份或确认水位冲突，按原冻结与恢复协议处理，不能降为普通业务拒绝。
4. 新序号且修订正确才推进至当前时点。先完成同毫秒全部到期旧节点，再执行编辑，最后才允许正常 `tryStart`。成功和普通业务拒绝均在可信提交后应答。命令编辑自身不发布库存变化、不触发奖励级联、不改鱼、经验、金币、补饵、随机流或在途竿；不绕过不变量检查及持久化。

| 优先顺序 | 结果 | 序号、业务修订和物理提交 |
| --- | --- | --- |
| 运行/存储门禁、结构、世代 | 沿用原门禁；结构错误 `INVALID_ARGUMENT`；世代不符如上 | 本次请求不消费、不推进、不提交 |
| `seq < last`；`seq = last` 且摘要不同 | 分别 `STALE_COMMAND`、`COMMAND_CONFLICT` | 均不消费、不推进、不提交 |
| 最近同序同摘要 | 在可信身份、物理修订及最近回执相符时，原样返回已确认成功或拒绝；即使之后时间已走，不重验旧内容、不再结算 | 均不变；无可信回执或存储矛盾时阻断，不伪造成功 |
| 跳号；下一序号但业务修订过期 | 分别 `INVALID_ARGUMENT`、`STALE_REVISION` | 均不消费、不推进、不提交 |
| 成功编辑 | `changed=true`，回当前最终业务修订及 `filter`；`goldDelta="0"`，`fishIds=[]`，`objectIds=[]` | 消费一号；实际编辑使业务修订增加一次；推进与开竿按原协议另计。最近回执和业务状态同一最终物理提交 |
| 正常业务拒绝（含 NO_CHANGE） | 返回确定错误，编辑本身不改任何业务字段 | 消费一号并提交拒绝回执；编辑不加业务修订，合法推进/正常启动的变化照实保留 |
| 未决写入、时钟或技术失败 | 按原错误阻断，不用新序号补发 | 以恢复后的可信结果判定是否已提交，不把未返回一律当未落盘 |

**同笔分账。** 不改变原推进检查点和强制提交语义。按推进前、推进结束、编辑结束、合法开竿后四个边界分别取余额，整次钱包差额 = 推进净额 + 编辑净额 0 + 开竿净额。旧竿自动售或奖励记推进，末端开竿自动买饵记 `BAIT_BUY`；不把这些金额计入编辑回执，也不为凑零取消推进、跳过对账或新增提交。用各边界流水与统计增量复核，先前已提交的检查点不能重复计入最终提交差额。

### 3.2 编辑与校验次序

**入队前。** 分支字段必须精确。拒绝缺项、多项、非法枚举、非规范计数、非法摘要、非正安全整数克、倒置区间、全空条件行、空或重复的多选 ID 列表、`ONLY` 填 `normal`、缺失布尔值等。槽号必须是正安全整数，具体上限按包校验；新建可用 `expectedVersion="0"`，已存版本为正 Nat。新建交互默认保护特殊色，但入参必须显式传入布尔值，不能自动修复缺字段。

**业务层。** 入队与推进通过后，按以下次序对照，不得先走内容相同的快捷路径：

1. 检查能力及槽上限。V1 对合法新命令按不支持能力返回 `UNSUPPORTED_FEATURE`，不写 V2 回执字段；V2 超槽限 `INVALID_ARGUMENT`。SAVE 新建要求空槽且预期 0，更新要求命中当前版本。对不存在的既有槽操作返回 `NOT_FOUND`；槽已占而期望 0、版本不一致返回 `FILTER_VERSION_CONFLICT`。
2. SAVE 即使内容与旧草案相同，只要 `activate=true` 且 `rules=[]` 就返回 `CONFIRM_REQUIRED`。空方案只能先保存再 ACTIVATE。ACTIVATE 对照目标槽当前完整内容重算摘要；摘要不符或空方案未明确传真，返回 `CONFIRM_REQUIRED`。非空方案确认值只能为假，传真为 `INVALID_ARGUMENT`。控制开关变更、删后重建、同槽换版都不继承旧确认。
3. 校验规则引用、可行交集、规则数、字节上限，非法整单拒绝。隐藏或未知引用统一 `NOT_FOUND`，不得回显隐藏信息；其他非法组合或超限返回 `INVALID_ARGUMENT`。不删坏行、不截断、不静默变为全售。DELETE 命中活动槽返回 `LOCKED`，哪怕草案比活动副本新。再判断真实效果，无变化返回 `NO_CHANGE`。
4. 唯一实际变更按下表提交。版本为全档 `nextVersion`，每次新建或改写草案时取当前水位并递增一次；不可复用、回退或占用 `nextObjectSeq`。比较内容使用规范字节，数组顺序不同不等同。容量、计数或序列溢出均不得截断。

| 操作 | 变更及成功回执 |
| --- | --- |
| SAVE，非激活 | 修改草案，活动及在途副本不变；`SAVED` 加槽号、版本 |
| SAVE，并激活 | 仅非空。改写与激活同笔；同内容但切入该版本时不分配新版本。返回 `NEXT_CAST` 加槽号、版本 |
| ACTIVATE | 锁存当前草案的完整独立副本，空方案且有效确认才写 `confirmedEmpty=true`；非空为假。返回 `NEXT_CAST` 加槽号、版本 |
| DISABLE | 置 OFF，保留全部草案及已有在途副本。返回 `DISABLED`，不得带槽号或版本 |
| DELETE | 仅删除非活动槽，返回 `DELETED` 加被删槽、版本。仍被本竿引用的内容独立保存，不受影响 |

## 4. 留鱼、保护与普通出售（BLK-04、DEC-02）

**规则可行性。** 同一行的已填条件取交集；同项多选、各行之间取并集。稀有度按捕获时鱼种的 COMMON、UNCOMMON、RARE、EPIC、LEGENDARY 递增，与个体档位无关；克重为闭区间，可单边。验证用本档已披露集合：普通可见鱼种及已发现的隐藏鱼种（`stats.bySpecies[id].count > 0`），颜色引用只查这些鱼种可披露的配置体色。显式鱼种列表先限制候选集，再与稀有度、鱼种合法重量区间及体色相交；每行至少存在一个同时满足全部条件的可见鱼种和合法重量。每个 ONLY 颜色必须**各自至少有一种**符合其他条件的所选可见鱼种能出现，不要求每种鱼都支持全部颜色。未指定鱼种时在可见集合内检查；普通色仅用 NORMAL，任意特殊色用 SPECIAL。按同一已提交档的可见性和对应锁定配置在保存、激活、重开中复核，不能依赖当前设备的临时显示状态。运行时按真实新鱼判定，不向查询者泄露未解锁对象。

**新鱼处置顺序。** OFF 全留；开启保护且为特殊色则留（含重复体色）；其余命中任一规则则留；仍未命中才按普通价自动售新鱼一次。保护关闭也不跳过规则。已确认零规则、保护开时仅售普通色，保护关时才全售。命中多行只持有一次；不自动手锁，不扫描或出售旧库存。V2 的 `SET_POLICIES` 只接受空 retain、空 sell、overflow=STOP 并按旧规则改 replenish，其他合法旧处置输入整单 `UNSUPPORTED_FEATURE`，`policies()` 不冒充真正的过滤状态。

**普通手售。** 仍走 `SELL_FISH{fishIds,confirmProtected}`。全批验证非空、唯一、持有与合法性；V2 的 `PublicFish.protected` 与出售判定共用「原手锁保护或 `colorId !== 'normal'`」。任一特殊色或原保护对象在未明确确认时使整批返回 `FISH_PROTECTED`，零删鱼、零售鱼入账。玩家确认后按最新有效序号、修订和本批具体 ID 重提，重新校验全批；不得复用对旧批的确认替玩家更换鱼。普通手锁的原有明确确认语义不改，不额外要求先解锁；未来鱼市仍只收鱼护内未手锁整鱼，特殊色必须另行按市场批次确认。手售不被自动保护开关、当前预设或本竿快照削弱。

## 5. 当竿快照、末格结算与恢复（BLK-04、DEC-03）

### 5.1 开竿前与在途

- 手动开始、连竿、命令后尝试、恢复或回归均先守原运行、时钟和存储门禁。开始新竿先查待处理，再查鱼护，之后才准入、买饵、扣饵、分配尝试号或抽取作钓随机数。满仓不可开竿，即使方案会自动卖出所有新鱼也不例外。未启用保持停钓；尝试启动被满仓挡住时按原暂停协议表达，不能借 START 解锁已有暂停。
- 只有真正出竿才把 `active` 的独立深拷贝放入 `attempt.filterAtCast`。本竿跟随该副本直到终态，横跨编辑、删槽、离线与重开；同一尝试的 cast 和过滤快照均不可改。未决尝试预留 1 格，含暂停中的 CASTING、WAITING、FIGHTING；准备阶段或无尝试预留 0 格。预留只由尝试派生，不持久化计数，不重复计入持有量。SETTLING 是内部零时长事务，禁止持久化半竿。
- 鱼缸转入鱼护要求 `当前条数 + 1 + 预留格 ≤ 容量`。不满足返回 `WAREHOUSE_FULL`，不改变归属、锁或资产。无在途且正在准备，转入占满立即保留准备并暂停，回执 notices 追加 `PAUSED:WAREHOUSE_FULL`。原来停钓则仍停钓，已有 NO_BAIT 等暂停则不覆盖原因，恢复前仍须查容量。

### 5.2 终态与双层校验

成功时按原链完成捕获事实、图鉴、经验、奖励与统计各一次；未留新鱼按普通价写一次 `AUTO_SALE`，来源 `NEW_CATCH`，保留鱼只入护。无空位的在途终态本身非法，不能以「刚好卖掉」遮掩。空竿、失败、替代事件不执行新鱼过滤。正常终态释放预留，按旧竿快照和结果建立 prepare；显式停钓和允许的在途取消按原规则处理，不退饵、不重发、不重抽。

[内层 settle](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-core/src/engine/settle.ts) 与[外层 settlement](https://github.com/Revee1106/idle-fishing/blob/025718fb204b07dab2bcfeeaeb6399b07c9edc16/packages/game-core/src/engine/settlement.ts)须分别核对原输入和候选终态。仅当下列条件**全部成立**，V2 的成功结算才允许新增「无待处理鱼且暂停」这一分支：

1. V2 身份、原尝试、序号和成功终态一致；结算前同口径持有数恰为容量减一，结算后恰满；不能靠改变容量、转移或售出旧鱼伪造。
2. 当竿快照判定保留；结算的 `fishId` 就是本次新鱼，持有且归属 WAREHOUSE，无该鱼自动售流水，pending 为 0。
3. 终止序号推进到本竿，尝试已移除，prepare 对应原 cast、终态和工作量；`phase=PAUSED`、`pausedFrom=PREPARING`、`pauseReason=WAREHOUSE_FULL`，保持启用，`mustCommit=true`。完成该候选的强制持久化后才能继续，不得在确认前开下一竿。

普通非满终态维持原检查。若原已满、实际售新鱼、归属错误、缺准备、标志或强制提交不符，不能只凭 PAUSED 和零 pending 放行。违反不变量时拒绝该候选、保全最后可信状态。此处约束的是**刚完成结算的转换**，不是要求所有持久化的满仓暂停态当前仍满。

**核对样例。** 29/30，`{"protectSpecial":true,"rules":[{"speciesIds":["sp.liyu"],"minG":2000}]}`。普通鲤鱼 1,999 g、普通草鱼 2,000 g 各在独立对照中只售本条，仍 29/30；普通鲤鱼 2,000 g 或重复金色鲫鱼均入护并暂停。30/30 时不得有第 31 条判定机会。

### 5.3 暂停后的动作

| 动作 | V2 可观察结果 |
| --- | --- |
| 售鱼、转出、扩容、编辑或停用过滤 | 按各自规则执行。腾位不自动解除满仓暂停；改方案不清旧鱼。重开仍保留暂停与准备 |
| 未腾位即恢复；OFFLINE_LIMIT、NO_BAIT 等暂停中又满仓 | 手动和内部恢复共用门禁。先排除时钟/存储故障，继而重查 pending、实际容量、原原因及锁定阶段引用。待处理未清或仍满则不恢复；严禁借内部恢复绕过。额度自动恢复只限原有额度暂停且其他阻断已解除 |
| 满仓暂停或已腾位待恢复时换区、换组、恢复首选饵 | 保留各入口既有准入、结构和故障门禁；首选饵可检查可用性，不实际买饵。存在 `prepare` 时，仍须核验原锁定版本适用且版本三元组一致；拟选的区域、位置、竿、线、饵相对当前选择均未改变则返回 `NO_CHANGE`；任一项实际改变均返回 `LOCKED`，保持原选型、偏好、准备快照、进度及暂停，不得先取消准备。玩家显式 `STOP_FISHING` 后才可另选。不存在 `prepare` 时，合法换选可更新选型，但仍保持暂停。上述切换均不得自动开竿、扣饵、买饵或消耗作钓随机数 |
| 显式 `RESUME_FISHING` | 门禁满足才恢复原阶段，接续准备剩余工作，不重复结算或扣原竿饵。准备完成后才可按最新激活方案开下一竿。无在途、无准备时按原合法开竿流程 |
| 显式 `STOP_FISHING` | 用户主动放弃准备后可另选，再主动开始。上一竿已结资产与终止序号不倒退，满仓时依旧不能开竿 |

三种切换都不能通过 `cancelCandidate → tryStartNow` 解除满仓暂停，也不能扣饵、买饵或抽取作钓随机数。配置缺失、存储冻结等异常仍按原技术错误处理，不伪装成可用的普通切换。拒绝时“原态不变”指该动作不改业务对象，不排除 §3 规定的合法推进与拒绝回执。

### 5.4 离线

按既有逻辑时间和离线额度推进。到期同毫秒先完成已达终态，末格暂停不得被 OFFLINE_LIMIT 覆盖；提前 1 ms 占满，则额度内剩余 1 ms 计暂停。额度外仅按原规则推进世界，不能再产生作钓消耗、结算或收益。8 小时额度、作钓 2 小时即满、12 小时回归，对应有效 2 小时、额度内暂停 6 小时、额度外 4 小时。在线与离线只比较同一可比作钓区间。重复回归不重发报告或收益。

自动售实际到账按 `newFishAutoSaleGold` 计；`fishValueGold` 是估值，不是额外收入。普通手售记 SALE，不进离线广告基数；奖励、补饵和原参考饵值各按既有口径。原永久关联与历史 UNKNOWN 不因裁剪、过滤或重开被重写。

## 6. 存档隔离、载入及故障定界（BLK-03、BLK-05A）

**实际端口约束。** 当前公共 `FilePort` 只有相对路径读写、删除和枚举，不能从一个字符串 domain 推断实际存储位置。本候选不改 V1 公共端口。要求 V2 的应用装配入口在把适配器交给真实三槽仓库前，取得可信适配器提供的规范物理根或有边界的键命名空间、同一位置绑定的 FilePort、唯一 domain 与锁；将这些信息作为应用内部不可分的绑定，不能只给测试脚本加路径断言。由同一构造入口从受控、互不重叠的根或命名空间派生所有路径和互斥键，锁与元数据域一一对应。规范化并比较受控配置提供的旧、新位置，解析大小写、路径折叠、别名及链接；同址异名、同名异址、父子覆盖、路径逃逸、无法证明不重叠或锁不可用时，在业务文件访问前拒绝开档。不要扫描旧档去猜位置，验证用独立可丢弃样本。真实平台能力未证不得外推。

仅允许本域的 `save_slot_0.json`、`save_slot_1.json`、`save_slot_2.json`、`save_generation.json`、`save_history_meta.json`、`save_tx_state.json`。读、枚举、写、删除、恢复、重开均受相同边界和独占锁约束。对旧域零读、零枚举、零写、零删；不复制、不接管、不借用旧锁。初始创建只认可信 EMPTY。DELETED 保留墓碑，另走原显式重建流程；未知、损坏、未决或缺依赖绝不当空档。

**版本和可信链。** 先验证信封、摘要、世代、退役记录与事务元数据，再选候选。扫描所有未退役槽，不只看最高物理 revision。可信封装内任一槽的业务版本、所需规则、功能或用途与目标域不兼容，无论它的 revision 较高还是较低，整域明确不支持或阻断（`UNSUPPORTED` / `VERSION_UNSUPPORTED`）；禁止回落、静默清档、新建替代世代或自动迁移。这是未来候选读入器的要求，不声称历史二进制已具备。损坏、读写不确定、世代冲突按原分类保留可信证据并进入受控恢复，不以损坏为由忽略已确认下限。D04 历史账本兼容仅在 V1 且确属已批准的旧缺陷时可用；V2 不得调用该重写或旧迁移兜底。加载、提交、重开、恢复和新采纳入口按 BE-009 OBS-05 做完整身份核验。

**结构与相邻提交。** 档内预设槽唯一且升序，版本正且低于 `nextVersion`；全档同版本必须同槽同内容，已分配水位不回退、不复用。活动槽必须仍存在，活动副本可早于同槽新草案；在途快照可引用已删除、已改写或已重建的旧槽版本。KEEP 的 `confirmedEmpty` 必须且仅当规则数为零时为真，OFF 不带内容；新激活的零规则副本只能由 §3 有效 ACTIVATE 产生。重开验证结构、已保存上下文及可得相邻转换，不把单个布尔位解释为重新确认。当前尝试存续时快照不变；新尝试取开竿时的有效副本。不得补默认值、消除坏规则、重算旧收益或丢弃成功/拒绝回执来修档。

**R04 唯一期望。** 对过滤激活、末格入护、离线新鱼自动售分别确定目标物理事务，旧态指该笔之前最后可信提交（含更早合法检查点），新态指这笔完整候选。保留六文件故障瞬间证据，先恢复、再核对，不在重试或时间推进后反推落盘结果。

| 已证实的故障切点 | 唯一允许的业务结果 |
| --- | --- |
| 事务标记未落盘，或标记已落盘但目标槽尚未写入、旧态可证 | 完整旧态，不得提前激活或发奖 |
| 目标槽完整写入、读回及候选和相邻校验通过，历史尚未写入 | 恢复完整新态，不得回退 |
| 历史已确认，清标或返回前失败 | 恢复完整新态，不得回退或补发 |

按可信世代、目标修订、候选摘要、历史下限和事务标记核实，证据不足、半写或相互冲突按原协议阻断；不套用“新旧皆可”。恢复检查点可产生新的物理修订，不得因此改变已证实的业务态。逐项对照鱼、钱、锁、预设、在途、饵、经验、报告、离线额度、最近序号及回执，不能鱼钱双得、丢失、重复发奖或重建额度。

## 7. 阶段 2、3 预留契约（本次不映射）

两个阶段共享表内协议，沿用[经济初值](TRADE_ECONOMY_V0.1.md)。阶段 1 不写市场资产字段，不开放虚假渠道。未来引入市场时另审版本迁移；不能将已启用市场的残缺档当作首次开户。

| 接口 | 必需语义 |
| --- | --- |
| market(channel) | 只读期次、清单身份、有效区间、报价、剩余预算和个人已见与成交汇总。无商日、售罄、未见、未成交分开表达 |
| marketPreview(channel, period, boardId, fishIds) | 同一买家允许跨品项、跨页选整鱼。只读逐条普通价、整数实收、资格、需确认对象、总额、差额及摘要。不得预扣资金或记录已看 |
| MARK_MARKET_SEEN | 仅主动查看真实当期品项才记录。按世代、渠道、期次、清单及品项去重，后台不补录 |
| SELL_TO_MARKET | 精确绑定渠道、期次、清单、鱼 ID 集、预览摘要与本批确认。只收鱼护内未手锁整鱼，所有特殊色强确认。跨期拒绝，整批超额不代选、不拆分、不改价 |

按 UTC+8 已接受业务时钟分期，时段左闭右开。同一期一笔初始资金，支出只增，换版本不补钱。独立派生清单，禁止改变作钓随机流。新请求在推进后重新验价；已确认的最近同请求优先回原回执。新增拒绝候选 MARKET_QUOTE_STALE、MARKET_INELIGIBLE、MARKET_BUDGET_EXCEEDED 及成功交易明细仅随阶段 2 一起评审。

普通售价 P、整数百分数 q、渠道上下界 L 和 U，实收取 ⌊(P×q+50)/100⌋ 后夹到 [⌈P×L/100⌉,⌊P×U/100⌋]。逐条精确求和，折算公斤价不反算。删鱼、售鱼流水、钱包、预算、历史统计与回执必须同笔。5 金鱼两条按 150% 需要 16 金，余额 15 金整批拒绝。后来清单过期不能改变已确认结果。历史仅按实际看到和成交分别记，周期汇总不依赖有限流水重算。周访只扩展日历、池、条件和预算。销量联动继续延期。

## 8. 文稿回应与停止边界

| 独审项 | 本稿回应 | 对应验证（全部 NOT_RUN） |
| --- | --- | --- |
| BLK-01 | §2、§3：身份、版本、内容与空方案确认共同绑定；排队失效和换档重递分开 | F01、F03、R03 |
| BLK-02 | §1、§2：三层用途校验、精确类型挂接、V1 回执隔离、DEC-01 同窗衔接 | V01、V04、R06 |
| BLK-03 | §6：实际端口边界、未退役混合槽双向拒绝、V2 禁 D04 重写 | V02、V03、V04 |
| BLK-04 | §3～5：可见交集、命令分账、末格双校验、跨原因恢复、DEC-02/03 | F02～F07、R01、R02、R05 |
| BLK-05A | §6：按事故切点分别取唯一旧态或新态 | R04 |
| BLK-05B | 旧 CONFIG 脚本硬编码输出不得在原工作区运行。用仓库外独立临时副本，只有新诊断进入新专项，主工作区旧证据零变化；详见配套任务书 | R06 及原包回归 |
| NB-01～08 | 手售确认、SAVE 顺序、规范字节、暂停与换组、历史读取调用点、消费者、冻结基线和 F08 量测分别在两稿中澄清；F08 仍为 NB-08 | 不另设新组，不将提案当作已执行证据 |

以上是对审查意见的**文稿回应**，不宣称独审核销、工程 PASS 或已发生玩家事故。正式复审、R1 入库、建枝与 main 指针、契约补充及双类型实际映射、配置与应用实施、前端改动、验收、冻结、合并、发布均须另行授权。当前文件不更改任何正式类型、旧档、实装或数值。BD-R1 保留原结论，R2、旧 CP1/P1-R3、其余八条及 BE-010 不启动。
