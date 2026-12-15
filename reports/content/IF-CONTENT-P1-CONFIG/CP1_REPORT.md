# IF-CONTENT-P1-CONFIG · CP1 报告（CP1_REPORT）

- 状态：**CP1 本地交付完成，等待 H2 推送与独立远端读回后确认 C1_REVIEW_READY**（非 CP2/正式配置/运行验证/发行结论）。
- 任务：IF-CONTENT-P1-CONFIG · CP1 实验配置源生成、最小打包工具、真实 SIMULATOR 配置校验、可重现性与证据（TASK-CP1.md）。
- 执行时间：2026-12-15 09:24–10:1x Asia/Taipei（具体时分秒 UNKNOWN）。
- 执行者：DeepSeek 4.1 Flash 1017（Qoder Desktop，公司电脑）；主控 GPT-6.2；独审 UNASSIGNED。

## 1. 身份、基线与工作区

| 项 | 值 |
|---|---|
| 远端仓库 | https://github.com/Revee1106/idle-fishing |
| 规范分支 | dev/if-content-p1 |
| 接手 HEAD | 13680d4d84aff1419a872abfef8299f45dfd7808（= 任务书实际接手 HEAD；= 远端） |
| CP0 接手父基线 | d1b8bd677e4a90d546a807b747a9d432f87617b9（对象存在，未 reset） |
| main | 3c5e8c3dd9bd3ccee3f6b9d82e9da145923b0836（核对一致） |
| 技术基线 | 7a634657e3d404ecef0137f70910b3de1aa7eea5（HEAD 与其差异仅专项文档 6 提交，业务代码零差异） |
| 固定设计输入 | 7e081c66757fc69a4359785bce5cf7a5f3f8c63e（PRODUCT_DESIGN.md v0.24） |
| 工作区 | E:\idle-fishing-content（新建独立克隆；clean；无 stash；upstream origin/dev/if-content-p1） |
| 远端 heads | 完整枚举 58 个（evidence/cp1/00-remote-heads.txt） |
| 环境 | node v24.20.0 / npm 11.4.2（与 DECISIONS 固化工具链一致）；Windows 10.0.19045 x64 |
| 网络 | 本机 7890/7892 代理不可用；GitHub 直连间歇可用（命令级 -c 覆盖，未改 git 配置）；H2 推送时段出现连接中断（见 EVENTS 同步回执） |
| 负责人当次确认 | 未同步事项 NONE；模型选型符合 DeepSeek 4.1 Flash 1017（EVENTS HANDOVER-02） |

## 2. 交付物

| 类别 | 路径 | 说明 |
|---|---|---|
| 配置源（实验） | config/rules/if-content-p1/identity.json | 版本三元组、contentPackId、experiment、enabledFeatures |
| 配置源（实验） | config/rules/if-content-p1/rules.json | rules 切片 11 子对象 |
| 配置源（实验） | config/content/if-content-p1/content.json | 21 个内容集合（含 65 种群、12 物种、9 位置等） |
| 打包/校验工具 | tools/if-content-p1/pack/build-pack.mjs | 最小入口；仅复用 @idle-fishing/game-config 真实 API |
| 实验产物 | config/scenarios/if-content-p1/config.json | 规范（真实 canonicalStringify）配置 JSON，71648B |
| 实验产物 | config/scenarios/if-content-p1/manifest.json | 规范 Manifest（22 摘要 UTF-16 排序），2716B |
| 实验产物 | config/scenarios/if-content-p1/validation-report.json | 真实 ConfigApi SIMULATOR 校验结果 |
| 证据 | reports/content/IF-CONTENT-P1-CONFIG/evidence/cp1/ | 00–06 原始证据 + repro-run2/ 第二次生成产物 |

产物内容哈希：

- contentHash（config 与 manifest 一致）= `c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab`
- config.json SHA-256 = `7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3`
- manifest.json SHA-256 = `327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d`

## 3. 身份与版本（GAP-02 落实）

- schemaVersion=1；configVersion=`ifp1.config.0.1.0`；engineVersion=`engine.v0.3`；contentPackId=`pack.ifp1.core`；experiment=true（config 与 manifest 一致）；enabledFeatures=[]；Manifest 未填 legacyRulesetVersion。
- 未生成任何 experiment=false 包；未复用旧开发夹具身份（cfg.fe002.dev.1 / pack.fe002.dev.isolated）；未使用 RELEASE 校验。

## 4. 22 集合覆盖与计数核对（实测产物）

| 集合 | count | 期望 | 集合 | count | 期望 |
|---|---|---|---|---|---|
| rules | 1 | 1 | achievements | 10 | 10 |
| rods | 8 | 6普通+2特殊 | rewards | 13 | 13 |
| lines | 4 | 4 | offers | 14 | 14 |
| baits | 7 | 7 | warehouse | 4（30/60/120/240） | 4 |
| regions | 2 | 2 | slots | 4（1/2/3/4） | 4 |
| positions | 9 | 池塘4+水库5 | tanks | 4（淡水） | 4 |
| populations | 65 | 65 | cosmetics | 0 | 0 |
| species | 12 | 12 | world | 1 | 1 |
| weather | 1（weather.main 共享） | 1 | initial | 1 | 1 |
| environment | 4（A–D） | 4 | — | — | — |
| events | 3（ENV/REPLACEMENT/EXTRA 各 1） | 3 | — | — | — |
| pity | 1（pity.sunk.rod） | 1 | — | — | — |
| discoveries | 0 | 0 | — | — | — |

专项核对（evidence/cp1/05-coverage-checks.txt）：

- 地区×鱼种组合 = 19（池塘 8、水库 11、共享 7 推导）。
- 六档整数克连续互斥：12 物种全部 6 档、首档=minG、末档=maxG、逐档连续，0 违例。
- 零权重禁档共 31 处显式 0（池塘模板 P4/P5/P6 禁档 + R5 青鱼 RECORD=0）；`pop.r5.qingyu.gradeMultipliers.RECORD=0`，池塘青鱼 GIANT/RECORD=0（最高 10000g 完整档）。
- 初始：region.pond / pos.p1 / rod.bamboo / line.nylon / bait.free / wh.30 / slot.1 / gold='0'。
- C2.1 初值：baitStockLimit='1000'、autoSaveIntervalMs=30000、erng 库存链、成就 stageOrder 0..2 与 0..1 连续、cosmetics/discoveries 空。
- 广告休眠：speedMultiplier=1、speedDailyLimit=0、extensionDailyLimit=0、goldRate=0、goldCap='0'、baitSupply={}、resetDailyLimit=0、quotaTimezoneOffsetMinutes=480。

## 5. 裁决落实

- GAP-01：ID/nameKey/标签/引用/生成规则按 CP0 登记册；每鱼 colorId=normal 不变；12 物种分别使用独立普通色资源键 `asset.color.<短码>.normal`（maisui/jiyu/liyu/caoyu/huangsang/pangpi/wulie/lianyu/qiaozui/qingyu/guiyu/ganyu，实测产物逐一确认）；四种特殊体色资源键保持 CP0 字面（asset.color.crucian.gold / asset.color.catfish.pale / asset.color.snakehead.albino / asset.color.snakehead.gold）；未改 normal 颜色 ID、普通体色价格倍率、经验与权重规则；未制作任何图片或美术资源。
- GAP-02：见 §3；Manifest 与配置身份一致。
- GAP-03：world.anchorRealMs=0、anchorGameMs=0、speed=12（实验初值，非发行冻结）。
- GAP-14：weather.main 单一共享档案，两地引用；地区状态独立由运行时承载。
- GAP-15：pity.sunk.rod.eligible = ALL[CURRENT_REGION=region.reservoir, OUTCOME=SUCCESS, NOT EQUIPMENT_OWNED=rod.sunk]，与 EXTRA 事件 eligibility 相同结构；未改保底算法/概率/曲线/事件实现。
- GAP-16：传承竹竿奖励（reward.ach.heritage）未设 duplicateRewardId；沉湖之竿重复转换 50 金币（reward.dup.sunkrod）保留。
- GAP-04/05/06 现实资料证据缺口保持开放，未伪造、未关闭；GAP-07/08/09/13 运行语义/长期概率/经济/存档验证未执行（NOT_RUN），不冒称完成。

## 6. 真实 SIMULATOR 校验（ConfigApi，实际执行）

- 入口：`validateConfig({format:'JSON_TEXT', manifestJson, configJson}, 'SIMULATOR')`（@idle-fishing/game-config 真实流水线：strict JSON → Schema → manifest/摘要/contentHash → CFG01–10 → usage）。
- 实际结果：`ok=true, errors=0, warnings=1`；唯一 WARNING 为 `CFG_WARN_EXPERIMENT_PACK`（experiment=true 在非 RELEASE 用途的预期警告）。完整 diagnostics 见 config/scenarios/if-content-p1/validation-report.json 与 evidence/cp1/03-pack-run1.txt。
- 过程事实：首次生成时真实校验捕获 4 个 SCHEMA_TYPE 错误（/config/tanks/*/spaceUnits：CP0 MAPPING 静态盘点将该字段记为数字，真实 Schema 为 Nat 字符串）；按真实 Schema 修正内容数据为 '30'/'60'/'120'/'240' 后复跑通过。未修改验证器，未过滤/隐藏任何 diagnostics。
- 未执行：RELEASE 校验、verify:be001 全量回归、业务测试、模拟（TASK-CP1 明确禁止/未授权）。

## 7. 可重现性（两次隔离生成）

- run1 → config/scenarios/if-content-p1/；run2 → evidence/cp1/repro-run2/（同一输入、同一版本、同一工具）。
- config.json / manifest.json / validation-report.json 全部 `cmp` 逐字节一致；两次 contentHash 与三个产物 SHA-256 完全一致（evidence/cp1/04-reproducibility.txt）。
- 输入源 SHA-256：identity 6e07f679…、rules ca1946f6…、content 426914218…（两次相同）。
- 工具链与命令、退出码、耗时见 evidence/cp1/02-toolchain-and-builds.txt。

## 8. 保护路径与一致性

- 变更均在白名单内；packages/**、apps/**、docs/**、根构建/锁/CI、旧测试/旧 fixture 零差异（evidence/cp1/06-protected-paths-and-scope.txt）。
- 未修改验证器、核心引擎、公共契约、正式配置、冻结规则；未制作 UI/美术；未接入正式运行时；未操作任何存档。
- 未执行 CP2–CP3、SIM、P2、BE-010、独审、冻结、合并或 tag。

## 9. C1 验收对照

| 项 | 状态 | 依据 |
|---|---|---|
| C1-01 固定基线/接手门禁/工作区/所有权 | PASS | HANDOVER-02；00/01 证据 |
| C1-02 22 集合及裁决一致性/ID 引用 | PASS | §4/§5；05 证据；真实语义校验 0 ERROR |
| C1-03 manifest/version/实验隔离/真实 canonical/hash | PASS | §3；validate-config 结果；产物哈希 |
| C1-04 实际 SIMULATOR 校验无 ERROR 且真实证据 | PASS | §6；validation-report.json |
| C1-05 双次生成可重现及输入输出清单 | PASS | §7；04 证据 |
| C1-06 保护路径零差异/CP0 历史不改/单父提交+push+独立读回 | 本地 PASS；远端同步见 EVENTS 同步回执（本报告生成时推送因本机网络中断待完成） | 06 证据；EVENTS |

## 10. 未完成与保留缺口

- 远端 H1/H2 推送与独立 `git ls-remote` 读回：以 EVENTS 同步回执为准；完成前不宣称 C1_REVIEW_READY。
- GAP-04/05/06 补证、GAP-07/08/09/13 运行验证、GAP-10 迁移、GAP-11 资源资产、GAP-12 语义披露：保留，转主控/CP2+/SIM/P2。
- 运行语义（软保底先判再增/关闭、成就现场条件、事件原子结算）、长期概率、经济与存档验证：未执行（NOT_RUN），不得冒称完成。

## 11. 下一道门禁

主控预审本报告及 CP1_MANIFEST → 负责人 CP2 授权（另行明确）；CP2–CP3、SIM、P2、独审、冻结、main 合并、tag 均需分别授权。
