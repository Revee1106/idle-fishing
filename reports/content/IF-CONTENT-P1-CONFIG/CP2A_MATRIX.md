# IF-CONTENT-P1-CONFIG · CP2-A 验收矩阵（CP2A_MATRIX）

- 性质：CP2-A 逐子用例验收矩阵；配置层证据，不代替运行层/SIM。
- 执行者：DeepSeek 4.1 Flash 1017；主控 GPT-6.2；独审 UNASSIGNED。
- 固定实验包：contentHash=c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab；全部负向变体均为内存深复制、experiment=true、经真实 computeCollectionDigests/computeContentHash 重封印（标注“重封印”的用例），未生成 experiment=false 包。
- 验证入口：`tests/content/if-content-p1/config/cp2-a/cp2-a.test.mjs`（`node --test --test-reporter=spec`，最终运行 23 测试全过，EXIT=0，见 evidence/cp2-a/03-k1-node-test-final.txt）。
- 证据列 `diags/X.json` 均指 `reports/content/IF-CONTENT-P1-CONFIG/evidence/cp2-a/diags/X.json`（完整真实 diagnostics）。
- 状态口径：PASS=真实执行且目标诊断/结果与断言一致；REUSED_EVIDENCE=引用 A11 真实执行的既有回归覆盖，不计本轮新实测；NOT_RUN=本轮不要求/未授权。

## A01 固定实验包正向

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A01 | 固定 config.json/manifest.json 实际字节（SHA 7b81ee77…/327448fb…） | validateConfig JSON_TEXT SIMULATOR | ok=true、ERROR=0、唯一 CFG_WARN_EXPERIMENT_PACK@/manifest/experiment | 完全一致；inspect=validate；快照深冻结（篡改抛 TypeError）；身份 1/ifp1.config.0.1.0/engine.v0.3/pack.ifp1.core/true/[]；无 legacy；22 摘要与 computeCollectionDigests 一致且 UTF-16 排序；总哈希一致；输入字节未变 | ok=true | diags/A01.json | PASS |

## A02 RELEASE 隔离

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A02 | 同一实验包字节 | validateConfig JSON_TEXT RELEASE | CONFIG_INVALID、CFG_RELEASE_EXPERIMENT@/manifest/experiment、无快照 | 完全一致 | ok=false | diags/A02.json | PASS |
| A02-control-simulator | 同一字节 | JSON_TEXT SIMULATOR | ok=true 唯一实验警告 | 一致（正向对照） | ok=true | diags/A02-control-simulator.json | PASS |
| A02-resolver-release | SIMULATOR 合法快照 | new ConfigVersionResolver('RELEASE').register | 拒绝注册；size=0；current 抛错 | 一致 | 拒绝 | diags/A02.json | PASS |
| A02-formal-pack | — | — | 不生成 experiment=false IF-P1 包 | 未生成 | — | — | NOT_RUN（授权禁止） |

## A03 严格解析与完整性

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A03-duplicate-key | manifestJson 文本插入重复键 "experiment" | validateConfig JSON_TEXT SIMULATOR | JSON_DUPLICATE_KEY@/manifestJson/experiment | 一致 | ok=false | diags/A03-duplicate-key.json | PASS |
| A03-json-parse | configJson 截断最后一个字符 | 同上 | JSON_PARSE@/configJson | 一致 | ok=false | diags/A03-json-parse.json | PASS |
| A03-content-tamper | config.initial.gold '0'→'1'，不重算哈希 | PARSED_PACK SIMULATOR | CONTENT_HASH_MISMATCH（initial 集合摘要同时失配） | 一致（含 COLLECTION_HASH_MISMATCH@/manifest/collections/9） | ok=false | diags/A03-content-tamper.json | PASS |
| A03-collection-sha | manifest.collections[5].sha256 改首字符（故意保留旧总哈希） | 同上 | COLLECTION_HASH_MISMATCH@/manifest/collections/5/sha256 + CONTENT_HASH_MISMATCH | 一致 | ok=false | diags/A03-collection-sha.json | PASS |
| A03-collection-count | collections[0].count +1（旧哈希保留） | 同上 | COLLECTION_COUNT_MISMATCH@/manifest/collections/0/count | 一致 | ok=false | diags/A03-collection-count.json | PASS |
| A03-total-hash | manifest/config contentHash 均置 'f'×64 | 同上 | CONTENT_HASH_MISMATCH@/manifest/contentHash 与 @/config/contentHash | 一致 | ok=false | diags/A03-total-hash.json | PASS |
| A03-missing-collection | 删除 collections[0] | 同上 | COLLECTION_MISSING@/manifest/collections | 一致 | ok=false | diags/A03-missing-collection.json | PASS |
| A03-collection-order | 交换 collections[0]/[1] | 同上 | COLLECTION_ORDER@/manifest/collections/0/collection | 一致 | ok=false | diags/A03-collection-order.json | PASS |
| A03-version-mismatch | manifest.version.configVersion='ifp1.config.0.1.1'，重封印 | 同上 | MANIFEST_VERSION_MISMATCH@/manifest/version/configVersion | 一致（无哈希噪声） | ok=false | diags/A03-version-mismatch.json | PASS |
| A03-schema-unsupported | 双端 schemaVersion=2，重封印 | 同上 | VERSION_UNSUPPORTED@/config/version/schemaVersion | 一致 | ok=false | diags/A03-schema-unsupported.json | PASS |
| A03-feature-unsupported | enabledFeatures=['feat.p1.preview']，重封印 | 同上 | FEATURE_UNSUPPORTED@/manifest/enabledFeatures/0 | 一致 | ok=false | diags/A03-feature-unsupported.json | PASS |
| A03-legacy-unmapped | legacyRulesetVersion='legacy.ifp1.v0'，重封印 | 同上 | LEGACY_RULESET_UNMAPPED@/manifest/legacyRulesetVersion | 一致 | ok=false | diags/A03-legacy-unmapped.json | PASS |
| A03-experiment-mismatch | 不新造 experiment=false 包（任务书豁免） | A11 既有回归 | MANIFEST_EXPERIMENT_MISMATCH 覆盖 | tests/backend/be-001/config-manifest.test.ts:80 在 A11 全量执行中通过 | 覆盖确认 | 04-k2-a11-verify-be001.txt | REUSED_EVIDENCE |
| A03-canonical | 固定包解析重序列化 | canonicalStringify | 与固定字节逐字节相等；集合键 UTF-16 升序 | 一致 | ok | diags/A03-canonical.json | PASS |

## A04 字段与引用

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A04-ref-missing-species | pop.p1.maisui.speciesId='sp.ghost'，重封印 | PARSED_PACK SIMULATOR | REF_MISSING@/config/populations/pop.p1.maisui/speciesId | 一致 | ok=false | diags/A04-ref-missing-species.json | PASS |
| A04-id-key-mismatch | rods['rod.bamboo'].id='rod.renamed'，重封印 | 同上 | CFG01_ID_KEY_MISMATCH@/config/rods/rod.bamboo/id | 一致 | ok=false | diags/A04-id-key-mismatch.json | PASS |
| A04-required-field | 删除 timing.cast，重封印 | 同上 | SCHEMA_REQUIRED@/config/timing/cast | 一致 | ok=false | diags/A04-required-field.json | PASS |
| A04-unknown-field | rods['rod.bamboo'].extraField=1，重封印 | 同上 | SCHEMA_UNKNOWN_FIELD@/config/rods/rod.bamboo/extraField | 一致 | ok=false | diags/A04-unknown-field.json | PASS |
| A04-spaceunits-number | tank.small.spaceUnits=30（数字），重封印 | 同上 | SCHEMA_TYPE@/config/tanks/tank.small/spaceUnits | 一致（本轮独立新实测；非 CP1 原始日志补造，CP1-OBS-02 仍为 EVIDENCE_GAP） | ok=false | diags/A04-spaceunits-number.json | PASS |
| A04-spaceunits-string-control | tank.small.spaceUnits='30'（Nat 字符串），重封印 | 同上 | ok=true 唯一实验警告；四缸原值均字符串 | 一致 | ok=true | diags/A04-spaceunits-string-control.json | PASS |

## A05 容量与成就

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A05-chain-root | 删除 wh.60.previousId，重封印 | PARSED_PACK SIMULATOR | CFG07_CHAIN_ROOT@/config/initial/warehouseTierId | 一致 | ok=false | diags/A05-chain-root.json | PASS |
| A05-chain-fork | wh.120.previousId='wh.30'，重封印 | 同上 | CFG07_CHAIN_FORK@/config/initial/wh.30 | 一致（真实实现从初始档路径派生，测试按实际契约断言） | ok=false | diags/A05-chain-fork.json | PASS |
| A05-chain-capacity | wh.60.capacity=30，重封印 | 同上 | CFG07_CHAIN_CAPACITY@/config/initial/wh.60/capacity | 一致 | ok=false | diags/A05-chain-capacity.json | PASS |
| A05-slot-fork | slot.3.previousId='slot.1'，重封印 | 同上 | CFG07_CHAIN_FORK@/config/initial/slot.1 | 一致 | ok=false | diags/A05-slot-fork.json | PASS |
| A05-stage-gap | ach.catches.1000.stageOrder=3，重封印 | 同上 | CFG10_ACHIEVEMENT_STAGE@/config/achievements | 一致 | ok=false | diags/A05-stage-gap.json | PASS |
| A05-stage-duplicate | ach.catches.1000.stageOrder=1，重封印 | 同上 | CFG10_ACHIEVEMENT_STAGE@/config/achievements | 一致 | ok=false | diags/A05-stage-duplicate.json | PASS |
| A05-tank-zero-space | tank.small.spaceUnits='0'，重封印 | 同上 | CFG10_TANK_SPACE@/config/tanks/tank.small/spaceUnits | 一致 | ok=false | diags/A05-tank-zero-space.json | PASS |
| A05-tank-upgrade-cycle | tank.medium.upgradeFromIds=['tank.large']，重封印 | 同上 | CFG10_TANK_CYCLE@/config/tanks | 一致 | ok=false | diags/A05-tank-upgrade-cycle.json | PASS |
| A05-tank-downgrade | tank.medium.spaceUnits='20'，重封印 | 同上 | CFG10_TANK_DOWNGRADE@/config/tanks/tank.medium/upgradeFromIds | 一致 | ok=false | diags/A05-tank-downgrade.json | PASS |
| A05-positive-baseline | 固定包 | 设计断言 | 容量 30/60/120/240、位 1/2/3/4、缸位空间 30/60/120/240、成就 0..2 与 0..1 | 一致 | ok | diags/A05-positive-baseline.json | PASS |
| A05-move-fish | 超限鱼实际 MOVE_FISH | 运行期 | — | 未执行 | — | — | NOT_RUN（CP2-B/后续） |

## A06 初始免费路径

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A06-free-price | bait.free.referenceGold='1'，重封印 | PARSED_PACK SIMULATOR | CFG02_FREE_BAIT_PRICE@/config/baits/bait.free/referenceGold | 一致 | ok=false | diags/A06-free-price.json | PASS |
| A06-free-count | bait.worm.kind='FREE'，重封印 | 同上 | CFG02_FREE_BAIT_COUNT@/config/baits | 一致 | ok=false | diags/A06-free-count.json | PASS |
| A06-rod-distance | rod.bamboo.maxCastM=4，重封印 | 同上 | CFG02_ROD_DISTANCE@/config/initial/rodId | 一致 | ok=false | diags/A06-rod-distance.json | PASS |
| A06-line-length | line.nylon.lengthM=5，重封印 | 同上 | CFG02_LINE_LENGTH@/config/initial/lineId | 一致 | ok=false | diags/A06-line-length.json | PASS |
| A06-position-disabled | pos.p1.enabled=false，重封印 | 同上 | CFG02_INITIAL_DISABLED@/config/initial/positionId | 一致 | ok=false | diags/A06-position-disabled.json | PASS |
| A06-free-bait-offer | 新增 offer.bait.free（FREE 饵上架），重封印 | 同上 | CFG07_FREE_BAIT_OFFER@/config/offers/offer.bait.free/item/id | 一致 | ok=false | diags/A06-free-bait-offer.json | PASS |
| A06-duplicate-offer | offer.bait.corn.item.id='bait.worm'，重封印 | 同上 | CFG07_DUPLICATE_OFFER@/config/offers/offer.bait.worm | 一致（canonical 排序键下 corn 先处理，重复在 worm 处报告） | ok=false | diags/A06-duplicate-offer.json | PASS |
| A06-consumable-price | offer.bait.corn.priceGold='5'，重封印 | 同上 | CFG07_REFERENCE_PRICE@/config/offers/offer.bait.corn/priceGold | 一致 | ok=false | diags/A06-consumable-price.json | PASS |
| A06-positive-baseline | 固定包 | 设计断言 | 初始 pond/p1/竹竿/尼龙/免费饵/wh.30/slot.1/0 金币；唯一 FREE、参考价 0、无上架 | 一致 | ok | diags/A06-positive-baseline.json | PASS |
| A06-9positions-catch | 全 9 钓位实际可捕获性 | SIM | — | 未执行 | — | — | NOT_RUN（SIM/ISS-006） |

## A07 鱼类、重量与资源键

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A07-band-gap | sp.jiyu.bands[1].minG=32，重封印 | PARSED_PACK SIMULATOR | CFG03_BAND_GAP@/config/species/sp.jiyu/bands/1/minG | 一致 | ok=false | diags/A07-band-gap.json | PASS |
| A07-band-order | sp.liyu.bands[0].grade='SMALL'，重封印 | 同上 | CFG03_BAND_ORDER@/config/species/sp.liyu/bands/0/grade | 一致 | ok=false | diags/A07-band-order.json | PASS |
| A07-normal-color-weight | sp.liyu normal baseWeight=0，重封印 | 同上 | CFG03_NORMAL_COLOR_WEIGHT@/config/species/sp.liyu/colors | 一致 | ok=false | diags/A07-normal-color-weight.json | PASS |
| A07-normal-color-price | sp.maisui normal priceMultiplier=1.2，重封印 | 同上 | CFG03_NORMAL_COLOR_PRICE@/config/species/sp.maisui/colors | 一致 | ok=false | diags/A07-normal-color-price.json | PASS |
| A07-normal-color-xp | sp.qingyu normal xpBonusRate=0.1，重封印 | 同上 | CFG03_NORMAL_COLOR_XP@/config/species/sp.qingyu/colors | 一致 | ok=false | diags/A07-normal-color-xp.json | PASS |
| A07-pop-normal-color-zero | pop.p2.jiyu.colorMultipliers.normal=0，重封印 | 同上 | CFG03_NORMAL_COLOR_WEIGHT@/config/populations/pop.p2.jiyu/colorMultipliers/normal | 一致 | ok=false | diags/A07-pop-normal-color-zero.json | PASS |
| A07-shape-alpha | sp.pangpi.bands[0].shapeAlpha=0，重封印 | 同上 | CFG03_SHAPE_ALPHA@/config/species/sp.pangpi/bands/0/shapeAlpha | 一致 | ok=false | diags/A07-shape-alpha.json | PASS |
| A07-design-assertions | 固定包 | 设计断言 | 12 鱼六档与设计表逐档一致；31 处显式零档；池塘青鱼最高完整档 10000g；R5 青鱼 RECORD=0；R4 RECORD=0.1；65 种群；19 组合；12 独立普通色键 asset.color.<短码>.normal；4 特殊色键不变 | 一致 | ok | diags/A07-design-assertions.json | PASS |
| A07-zero-restore-counterexample | pop.r5.qingyu RECORD 0→0.1，重封印 | PARSED_PACK SIMULATOR | 受控反例：通用 API 合法通过；设计值断言固定包 RECORD=0 | ok=true（正权合法）；不冒称通用验证器拒绝 | ok=true | diags/A07-zero-restore-counterexample.json | PASS（设计对照） |
| A07-random-draw | 实际随机抽取不复活零档 | 运行期 | — | 未执行 | — | — | NOT_RUN（SIM/CP2-B） |

## A08 事件、条件与保底

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A08-condition-scope | region.pond.unlockCondition=[FISH_COLOR gold.crucian]，重封印 | PARSED_PACK SIMULATOR | CFG05_CONDITION_SCOPE@/config/regions/region.pond/unlockCondition/children/0 | 一致 | ok=false | diags/A08-condition-scope.json | PASS |
| A08-reward-cycle | reward.dup.sunkrod.items=[EQUIPMENT rod.sunk→reward.event.sunkrod]，重封印 | 同上 | CFG05_REWARD_CYCLE@/config/rewards | 一致 | ok=false | diags/A08-reward-cycle.json | PASS |
| A08-event-mount-scope | region.pond.eventIds += event.loot.bag，重封印 | 同上 | CFG01_EVENT_SCOPE@/config/regions/region.pond/eventIds/1 | 一致 | ok=false | diags/A08-event-mount-scope.json | PASS |
| A08-modifier-region | event.pond.school.modifiers[0].regionId='region.reservoir'，重封印 | 同上 | CFG01_EVENT_SCOPE@/config/events/event.pond.school/modifiers/0/regionId | 一致 | ok=false | diags/A08-modifier-region.json | PASS |
| A08-pity-normal-rod | pity.sunk.rod.targetEquipmentId='rod.bamboo'，重封印 | 同上 | CFG10_PITY_TARGET@/config/pity/pity.sunk.rod/targetEquipmentId | 一致 | ok=false | diags/A08-pity-normal-rod.json | PASS |
| A08-pity-decreasing | pity 曲线末点 y 8→0.5，重封印 | 同上 | CFG10_PITY_CURVE@/config/pity/pity.sunk.rod/curve/points/3/y | 一致 | ok=false | diags/A08-pity-decreasing.json | PASS |
| A08-day-phase-gap | dayPhases[1].startMinute=301，重封印 | 同上 | CFG06_DAY_PHASE_GAP@/config/world/dayPhases/1/startMinute | 一致 | ok=false | diags/A08-day-phase-gap.json | PASS |
| A08-weather-weight | weather.main.initial.sunny=0，重封印 | 同上 | CFG06_WEATHER_WEIGHT@/config/weather/weather.main/initial/sunny | 一致 | ok=false | diags/A08-weather-weight.json | PASS |
| A08-event-duration | event.pond.school.durationGameMs=0，重封印 | 同上 | CFG06_EVENT_DURATION@/config/events/event.pond.school/durationGameMs | 一致 | ok=false | diags/A08-event-duration.json | PASS |
| A08-design-assertions | 固定包 | 设计断言 | 沉湖 eligible=ALL[reservoir,SUCCESS,NOT 拥有 rod.sunk]（pity 与 EXTRA 同构）；claimKey=loot.sunkrod.v1；moneybag recovery 4000；重复转换 GOLD 50；传承奖励无 duplicateRewardId；异色/竹竿成就条件结构；3 事件/13 奖励/共享 weather.main | 一致 | ok | diags/A08-design-assertions.json | PASS |
| A08-runtime-semantics | 保底计数/成就触发/事件原子结算 | 运行期 | — | 未执行 | — | — | NOT_RUN（CP2-B） |

## A09 全局参数边界

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A09-dormant-ads-values | 固定包 | 设计断言 | 广告休眠全值（1/1800000/0/1800000/0/0/'0'/86400000/60000/{}/0/480）；库存 1000；自动保存 30000 | 一致 | ok | 03-k1-node-test-final.txt（A09 测试内正向断言） | PASS |
| A09-timezone | quotaTimezoneOffsetMinutes=0，重封印 | PARSED_PACK SIMULATOR | CFG08_TIMEZONE@/config/ads/quotaTimezoneOffsetMinutes | 一致 | ok=false | diags/A09-timezone.json | PASS |
| A09-ad-duration | speedDurationMs=0，重封印 | 同上 | CFG08_AD_DURATION@/config/ads/speedDurationMs | 一致 | ok=false | diags/A09-ad-duration.json | PASS |
| A09-ad-extension-cap | extensionMs=57600001，重封印 | 同上 | CFG08_AD_EXTENSION_CAP@/config/ads/extensionMs | 一致 | ok=false | diags/A09-ad-extension-cap.json | PASS |
| A09-offline-start | tiers[0].allowanceMs=28800001，重封印 | 同上 | CFG08_OFFLINE_START@/config/offline/tiers/0/allowanceMs | 一致 | ok=false | diags/A09-offline-start.json | PASS |
| A09-offline-max | tiers[4].allowanceMs=72000000，重封印 | 同上 | CFG08_OFFLINE_MAX@/config/offline/tiers/4/allowanceMs | 一致 | ok=false | diags/A09-offline-max.json | PASS |
| A09-autosave-zero | autoSaveIntervalMs=0，重封印 | 同上 | CFG09_PERSISTENCE@/config/persistence/autoSaveIntervalMs | 一致 | ok=false | diags/A09-autosave-zero.json | PASS |
| A09-stock-zero | baitStockLimit='0'，重封印 | 同上 | CFG09_STOCK@/config/inventory/baitStockLimit | 一致 | ok=false | diags/A09-stock-zero.json | PASS |
| A09-duration-order | timing.cast.minRealMs=16000，重封印 | 同上 | CFG04_DURATION_ORDER@/config/timing/cast/minRealMs | 一致 | ok=false | diags/A09-duration-order.json | PASS |
| A09-triangle-mean | triangle.b=1.66，重封印 | 同上 | CFG04_TRIANGLE_MEAN@/config/timing/triangle | 一致 | ok=false | diags/A09-triangle-mean.json | PASS |
| A09-curve-order | sp.liyu hookDifficulty.points[1].x=40，重封印 | 同上 | CFG04_CURVE_ORDER@/config/species/sp.liyu/combat/hookDifficulty/points/1/x | 一致 | ok=false | diags/A09-curve-order.json | PASS |
| A09-stage-work | prepare min/maxWorkMs=9100000000/9200000000（形状合法、量化溢出，重封印） | 同上 | CFG04_STAGE_WORK@/config/timing/prepare | 一致（量化器先 clamp 至 maxWorkMs，故不可达路径改用不可安全量化边界；此为真实契约） | ok=false | diags/A09-stage-work.json | PASS |
| A09-wait-rate | probability.activityBounds.max=1e11，重封印 | 同上 | CFG04_RATE@/config/timing/wait | 一致（速率量化超安全整数） | ok=false | diags/A09-wait-rate.json | PASS |
| A09-sustain-certification | sp.qingyu sustainExponent=5000，重封印 | 同上 | CFG04_PHYSICAL@/config/species/sp.qingyu/combat/sustainExponent | 一致（SUSTAIN_POW_UNREPRESENTABLE） | ok=false | diags/A09-sustain-certification.json | PASS |
| A09-runtime-ads | 真实广告不可用/拒绝、离线/存档运行行为 | 运行期 | — | 未执行 | — | — | NOT_RUN（CP2-B/后续） |

## A10 版本解析器

| ID | 输入/修改 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A10-resolver | 固定 SIMULATOR 合法快照 + 同三元组异哈希变体（initial.gold 0→1，重封印，先验证其本身 ok=true） | ConfigVersionResolver('SIMULATOR') | 未激活抛错；register 不激活；activate 正常；同版本同 hash 幂等（同一快照引用）；异 hash 拒绝且 size/current/hash 不变；未知版本 get/getManifest/has 无回退、activate=VERSION_UNSUPPORTED 且 current 不变 | 完全一致 | PASS | diags/A10-resolver.json | PASS |
| A10-multi-version | 内存实验次级版本 ifp1.config.0.1.1-test（重封印，validate ok） | 同上 | 合法显式切换；不生成持久包 | 一致 | PASS | diags/A10-multi-version.json | PASS |

## A11 历史回归

| ID | 输入 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A11 | 固定仓库既有测试与夹具（未修改） | npm run verify:be001（typecheck:contracts→build:contracts→typecheck:config→build:config→typecheck:contracts:consumers→test:be001） | 全链退出码 0，如实记录计数 | EXIT=0；tests=199 pass=199 fail=0 cancelled=0 skipped=0 todo=0；test 阶段 duration_ms=7747；wall 59.45s | PASS | evidence/cp2-a/04-k2-a11-verify-be001.txt | PASS |

## A12 固定产物复现

| ID | 输入 | 入口 | 预期 | 实际 | 结果 | 证据 | 状态 |
|---|---|---|---|---|---|---|---|
| A12 | 固定三份源 + build-pack.mjs | node tools/if-content-p1/pack/build-pack.mjs --out evidence/cp2-a/repro | 三产物与固定候选逐字节一致；22 摘要/总哈希/源与工具指纹不变 | EXIT=0（0.383s）；config.json/manifest.json/validation-report.json cmp IDENTICAL；contentHash=c0c27879…；源与工具 SHA-256 与 CP1_MANIFEST 一致 | PASS | evidence/cp2-a/05-k2-a12-repro.txt、repro/ | PASS |

## CFG01–CFG10 专项覆盖（本包真实正向 + 至少一项实际语义负向）

| 规则 | 正向证据 | 语义负向 |
|---|---|---|
| CFG01 | A01 全包通过 | A04-id-key-mismatch、A04-ref-missing-species、A08-event-mount-scope、A08-modifier-region |
| CFG02 | A01、A06-positive-baseline | A06-free-price、A06-free-count、A06-rod-distance、A06-line-length、A06-position-disabled |
| CFG03 | A01、A07-design-assertions | A07-band-gap、A07-band-order、A07-normal-color-*、A07-pop-normal-color-zero、A07-shape-alpha |
| CFG04 | A01（stage-work/wait-rate/sustain 认证全部通过） | A09-duration-order、A09-triangle-mean、A09-curve-order、A09-stage-work、A09-wait-rate、A09-sustain-certification |
| CFG05 | A01、A08-design-assertions | A08-condition-scope、A08-reward-cycle |
| CFG06 | A01 | A08-day-phase-gap、A08-weather-weight、A08-event-duration |
| CFG07 | A01、A05-positive-baseline | A05-chain-root、A05-chain-fork、A05-chain-capacity、A05-slot-fork、A06-free-bait-offer、A06-duplicate-offer、A06-consumable-price |
| CFG08 | A01、A09-dormant-ads-values | A09-timezone、A09-ad-duration、A09-ad-extension-cap、A09-offline-start、A09-offline-max |
| CFG09 | A01 | A09-autosave-zero、A09-stock-zero |
| CFG10 | A01、A05-positive-baseline、A08-design-assertions | A05-stage-gap、A05-stage-duplicate、A05-tank-zero-space、A05-tank-upgrade-cycle、A05-tank-downgrade、A08-pity-normal-rod、A08-pity-decreasing |

## 统计

- 专项测试（K1）：23 个 node:test 测试全过（EXIT=0），覆盖上表 55 个判别子用例 + 3 项 NOT_RUN（运行期/正式包）+ 1 项 REUSED_EVIDENCE。
- 历史回归（K2/A11）：199/199 PASS。
- 复现（K2/A12）：3/3 逐字节一致。
- 失败/阻塞：无必验失败；运行层项目按任务书移交 CP2-B/SIM（NOT_RUN，不冒充）。
