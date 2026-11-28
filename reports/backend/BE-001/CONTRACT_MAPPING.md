# BE-001 公共契约映射表（CONTRACT_MAPPING，工作包 A）

- 冻结源：`docs/interfaces/contracts.ts`（v0.3 正式冻结）
- 工程映射：`packages/contracts/src/index.ts`
- 映射方式：**逐字节复制**（无拆分、无重命名、无增删、无改写）
- 源/包 SHA-256：`e6f634040262743e8c758efd60a37723a98b7fb1c331c4ffe9159eec622f93b2`（两者相同）
- 导出声明总数：**172**（`export type` + `export interface`）
- 声明产物：`packages/contracts/dist/index.d.ts`（SHA-256 `5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5`），声明数 172
- 运行时产物：`dist/index.js` 仅 `export {};`（纯类型包，无运行时导出）

> 由于源文件与包文件字节相同，172 个导出符号及其字段、判别联合、可选性、只读修饰与签名均为**恒等映射**。下列分组表与附录用于人工逐项核对与覆盖性审计。

## 1. 包入口映射

| 消费入口 | 类型入口 | 运行时入口 | 说明 |
|---|---|---|---|
| `@idle-fishing/contracts` | `./dist/index.d.ts` | `./dist/index.js` | 单一 `exports` 键 `"."`，无子路径 |

## 2. 冻结源分组映射（按源码行范围）

| 组 | 冻结源行范围 | 类别 | 符号数 | 符号 |
|---|---|---:|---:|---|
| R1 | 2–12 | 基础 ID / 数值 / 单位 / 属性键 | 10 | Id, Nat, Signed, Ms, Gram, Ratio, Multiplier, Dict, Stat, Stats |
| R2 | 13–25 | 枚举与字符串联合（含 Version） | 13 | Grade, Rarity, Water, BaitKind, Version, Failure, Outcome, Phase, RunState, PauseReason, Overflow, Cmp, StatKey |
| R3 | 26–34 | 条件与奖励 | 3 | Condition, Reward, RewardDef |
| R4 | 35–39 | 曲线与边界 | 5 | Curve, LuckCurve, Bounds, DurationBounds, Piecewise |
| R5 | 40–80 | 配置定义（装备/地区/生态/规则/GameConfig） | 34 | AttributeRules, RodDef, LineDef, BaitDef, RegionDef, PositionDef, PopulationDef, WeightBand, ColorDef, CombatProfile, XpProfile, SpeciesDef, DayPhase, WeatherProfile, EnvFactors, EnvironmentProfile, Modifier, PityDef, EventDef, DiscoveryDef, AchievementDef, ItemRef, ShopOffer, WarehouseTier, SlotTier, TankType, TimingRules, ProbabilityRules, CaptureRules, GrowthRules, EconomyRules, OfflineRules, AdsRules, GameConfig |
| R6 | 81–101 | 玩家状态与运行时结构 | 21 | Selection, FishPredicate, FishRule, Policies, CastSnapshot, EnvironmentSnapshot, PlannedFish, Combat, FightNode, FightPlan, WorkState, Attempt, FishingState, CatchFlags, CatchArchive, Owner, FishInstance, RecordEntry, SpeciesStats, TankInstance, AutoSaleOrigin |
| R7 | 102–118 | 历史 / 离线 / 广告 / 环境 / RNG / GameState | 12 | GoldEntry, AttemptSettlement, Aggregate, OfflineAccumulator, OfflineSession, OfflineReport, AdTarget, AdRequest, AdState, RegionEnvironment, RngState, GameState |
| R8 | 119–120 | 错误码与 Result | 2 | ErrorCode, Result |
| R9 | 121–132 | 命令、回执与分页 | 6 | Command, CommandEnvelope, BaitOverflowNotice, CommandReply, PageRequest, Page |
| R10 | 133–154 | 只读视图 / 核心模型 / 引擎接口 | 22 | PublicCatchArchive, PublicFish, PublicFishing, PlayerView, SpeciesView, OfferView, RegionView, AchievementView, TankView, PublicRecordEntry, EquipmentView, ReadApi, AdmissionResult, Candidate, Distribution, ModelContext, CoreApi, RandomApi, AdvanceContext, AdvanceResult, VersionResolver, EngineApi |
| R11 | 155–237 | 存档协议 / 恢复 / 平台适配 | 21 | SaveEnvelope, SaveIdentity, DeleteBinding, DeleteChallenge, SaveFailure, CorruptMarkerRecoveryBinding, ControlledCorruptMarkerRecoveryConfirmation, CorruptMarkerRecoveryPreview, LoadResult, CommitResult, PersistenceView, RecoveryOwner, RecoveryResult, RecoverSaveRequest, RepositoryRecoverOptions, SaveRepository, IdentityProvider, ClockProvider, FilePort, AdProvider, LifecycleProvider |
| R12 | 238–258 | 配置清单 / 原始输入 / 配置与遥测提供者 | 7 | ConfigCollectionKey, ConfigCollectionDigest, ConfigManifest, ConfigPackInput, ConfigRawInput, ConfigProvider, TelemetryProvider |
| R13 | 259–283 | 应用层通知与 ApplicationApi | 5 | StartNewGameReply, ApplicationUpdateReason, ApplicationNotice, ApplicationUpdate, ApplicationApi |
| R14 | 284–295 | 配置校验、快照与 ConfigApi | 7 | ConfigIssue, ConfigUsage, DeepReadonly, ConfigSnapshot, ValidatedConfigPack, ConfigValidation, ConfigApi |
| R15 | 296–299 | 迁移与模拟接口 | 4 | MigrationApi, SimulationRequest, SimulatorApi, SimulationReport |
| 合计 | — | — | **172** | 见附录 |

## 3. 工作包 A 列举类型逐项核对

| A1 列举项 | 映射符号（冻结源） | 状态 |
|---|---|---|
| 基础 ID / Nat / Signed / 时间及单位 | Id, Nat, Signed, Ms, Gram, Ratio, Multiplier | 一致 |
| GameConfig | GameConfig（L80） | 一致 |
| GameState | GameState（L118） | 一致 |
| ConfigManifest | ConfigManifest（L244） | 一致 |
| ConfigRawInput | ConfigRawInput（L254） | 一致 |
| ConfigApi | ConfigApi（L292） | 一致 |
| ConfigSnapshot | ConfigSnapshot（L287） | 一致 |
| VersionResolver | VersionResolver（L153） | 一致 |
| ApplicationApi | ApplicationApi（L271） | 一致 |
| ReadApi | ReadApi（L144） | 一致 |
| CommandEnvelope | CommandEnvelope（L128） | 一致 |
| CommandReply | CommandReply（L130） | 一致 |
| ApplicationUpdate | ApplicationUpdate（L264） | 一致 |
| PersistenceView | PersistenceView（L210） | 一致 |
| RecoveryResult | RecoveryResult（L215） | 一致 |
| 受控恢复确认契约 | CorruptMarkerRecoveryBinding（L170）, ControlledCorruptMarkerRecoveryConfirmation（L177）, CorruptMarkerRecoveryPreview（L181） | 一致 |
| StartNewGameReply | StartNewGameReply（L259） | 一致 |
| 平台适配及存档接口 | SaveRepository, IdentityProvider, ClockProvider, FilePort, AdProvider, LifecycleProvider, ConfigProvider, TelemetryProvider | 一致 |

## 4. 附录：172 个导出声明（源行号）

```text
2:Id 4:Nat 5:Signed 6:Ms 7:Gram 8:Ratio 9:Multiplier 10:Dict 11:Stat 12:Stats
13:Grade 14:Rarity 15:Water 16:BaitKind 17:Version 18:Failure 19:Outcome 20:Phase
21:RunState 22:PauseReason 23:Overflow 24:Cmp 25:StatKey 26:Condition 32:Reward 34:RewardDef
35:Curve 36:LuckCurve 37:Bounds 38:DurationBounds 39:Piecewise 40:AttributeRules 41:RodDef
42:LineDef 43:BaitDef 44:RegionDef 45:PositionDef 46:PopulationDef 47:WeightBand 48:ColorDef
49:CombatProfile 50:XpProfile 51:SpeciesDef 52:DayPhase 53:WeatherProfile 54:EnvFactors
55:EnvironmentProfile 56:Modifier 61:PityDef 62:EventDef 66:DiscoveryDef 67:AchievementDef
68:ItemRef 69:ShopOffer 70:WarehouseTier 71:SlotTier 72:TankType 73:TimingRules
74:ProbabilityRules 75:CaptureRules 76:GrowthRules 77:EconomyRules 78:OfflineRules 79:AdsRules
80:GameConfig 81:Selection 82:FishPredicate 83:FishRule 84:Policies 85:CastSnapshot
86:EnvironmentSnapshot 87:PlannedFish 88:Combat 89:FightNode 90:FightPlan 91:WorkState
92:Attempt 93:FishingState 94:CatchFlags 95:CatchArchive 96:Owner 97:FishInstance
98:RecordEntry 99:SpeciesStats 100:TankInstance 101:AutoSaleOrigin 102:GoldEntry
108:AttemptSettlement 109:Aggregate 110:OfflineAccumulator 111:OfflineSession 112:OfflineReport
113:AdTarget 114:AdRequest 115:AdState 116:RegionEnvironment 117:RngState 118:GameState
119:ErrorCode 120:Result 121:Command 128:CommandEnvelope 129:BaitOverflowNotice 130:CommandReply
131:PageRequest 132:Page 133:PublicCatchArchive 134:PublicFish 135:PublicFishing 136:PlayerView
137:SpeciesView 138:OfferView 139:RegionView 140:AchievementView 141:TankView
142:PublicRecordEntry 143:EquipmentView 144:ReadApi 145:AdmissionResult 146:Candidate
147:Distribution 148:ModelContext 149:CoreApi 150:RandomApi 151:AdvanceContext 152:AdvanceResult
153:VersionResolver 154:EngineApi 155:SaveEnvelope 157:SaveIdentity 158:DeleteBinding
163:DeleteChallenge 164:SaveFailure 170:CorruptMarkerRecoveryBinding
177:ControlledCorruptMarkerRecoveryConfirmation 181:CorruptMarkerRecoveryPreview 202:LoadResult
207:CommitResult 210:PersistenceView 214:RecoveryOwner 215:RecoveryResult 220:RecoverSaveRequest
223:RepositoryRecoverOptions 226:SaveRepository 233:IdentityProvider 234:ClockProvider
235:FilePort 236:AdProvider 237:LifecycleProvider 238:ConfigCollectionKey
243:ConfigCollectionDigest 244:ConfigManifest 253:ConfigPackInput 254:ConfigRawInput
257:ConfigProvider 258:TelemetryProvider 259:StartNewGameReply 260:ApplicationUpdateReason
261:ApplicationNotice 264:ApplicationUpdate 271:ApplicationApi 284:ConfigIssue 285:ConfigUsage
286:DeepReadonly 287:ConfigSnapshot 288:ValidatedConfigPack 289:ConfigValidation 292:ConfigApi
296:MigrationApi 297:SimulationRequest 298:SimulatorApi 299:SimulationReport
```

## 5. 差异核验方式

- `CONTRACT-A1`：每次 `npm run test:be001` 均重新比较两份文件的完整字节。
- `npm run verify:contracts`：包独立类型检查 → 构建 → Node/Cocos 消费编译 → 映射测试。
- 冻结源任何后续变更都必须由设计方批准并同步更新本包；测试会立即发现未同步差异。
