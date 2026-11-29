# BE-001-R1 设计侧待决事项与平台边界报告（DESIGN_ISSUES）

> 说明：本文件仅记录需要产品设计方或负责人拍板确认的设计边界与历史未决事项；独立技术审核工程师不越权修改产品规则、正式契约或游戏数值。凡属于代码未遵守既有冻结文档的实现缺陷，均已独立归入 `CODE_REVIEW.md`，不混入本表。

---

## 汇总表

| 编号 | 来源 | 类别 | 简要描述 | 状态 |
|---|---|---|---|---|
| `BE001-DI-01` | 沿用 `BE001-B-ISS-01` + 独立审核 | 版本兼容设计 | 正式历史 `legacyRulesetVersion -> engineVersion` 映射表尚未发布 | `OPEN（待设计方提供）` |
| `BE001-DI-02` | 沿用 `BE001-B-ISS-02` | 正式内容依赖 | 正式 `config/rules/`、`config/content/` 配置包尚未存在 | `OPEN（待内容/S3阶段）` |
| `BE001-DI-03` | 独立审核新发现 | 规则边界细化 | `CFG05` 各条件挂载点的精确允许谓词白名单矩阵建议文档固化 | `OPEN（待设计方确认）` |
| `BE001-DI-04` | 独立审核新发现 | 规则边界细化 | `CFG07` 下架 offer 与跨区永久物品语义、`CFG08` 高级饵机器识别字段与 `quotaGroup` 约束 | `OPEN（待设计方确认）` |
| `BE001-DI-05` | 独立审核新发现 | 门禁职责分界 | `CFG02`/`CFG04` 静态图校验与后续数值模拟器（SIM）动态验证的验收边界 | `OPEN（待设计方确认）` |
| `BE001-DI-06` | 独立审核新发现 | 契约约定确认 | `AchievementDef.stageOrder` 起始下标为 `0-based` 或 `1-based` | `OPEN（待设计方确认）` |
| `BE001-DI-07` | 沿用 `BE001-B-ISS-03` / `ISS-001..003` | 平台/真机边界 | Cocos Creator 3.8.8 / 微信真机运行 `@idle-fishing/game-config`、T09 真实广告与真机内存/多设备性能未实测 | `OPEN / BLOCKED（沿用）` |

---

## 逐项说明

### `BE001-DI-01` 正式历史 `legacyRulesetVersion` 映射表待设计方发布
- **依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.1；`packages/game-config/src/manifest.ts:45-51`
- **事实**：v0.2/v0.3 冻结文档要求旧 `rulesetVersion` 仅按明确映射表映射到 `engineVersion`，但尚未公布任何正式历史标识符。开发方在代码中硬编码了夹具条目 `legacy.ruleset.v0.2 -> engine.v0.3` 并允许其在 `RELEASE` 中通过（实现缺陷部分已记入 `BE001-R1-D04`）。
- **需设计方决定**：在真实历史版本发布前，确认 `RELEASE` 默认映射表是否为空表，并在引入真实历史存档迁移前由设计方正式公布受批准的映射清单。

### `BE001-DI-02` 正式内容配置包尚未就绪
- **依据**：`reports/design/DESIGN-001/BE-001.md` §3；`reports/backend/BE-001/work-package-b/ISSUE_REPORT.md` `BE001-B-ISS-02`
- **事实**：`config/rules/` 与 `config/content/` 目前仍为空（仅 `.gitkeep`），本轮所有校验均基于测试用最小实验夹具，未验证正式首版内容（2 地区/12 鱼种或完整 P0 40 组体色）。
- **需设计方/项目管理安排**：正式内容产出后须以 `usage = 'RELEASE'` 重新执行 `CFG-01`/`CFG-02` 全量校验。

### `BE001-DI-03` `CFG05` 各条件挂载点的允许谓词白名单矩阵
- **依据**：`docs/baseline-v0.2/10-数据配置结构与模型契约.md` §15；`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG05
- **事实**：当前无鱼上下文（如 `region.unlockCondition`、`rod.useCondition`、`offer.condition`、`tank.condition`）明显不可使用 `FISH_SPECIES`/`FISH_COLOR`/`FISH_WEIGHT`/`OUTCOME`（已记实现缺陷 `BE001-R1-D10`），但对于 `CURRENT_REGION`/`CURRENT_POSITION`/`CURRENT_BAIT`/`CURRENT_ROD`/`DAY_PHASE`/`WEATHER`/`ELIGIBLE_ATTEMPTS` 等谓词在 `discovery.condition`、`achievement.condition`、`event.eligibility`、`pity.eligible`、`population.eligibility` 中哪些允许、哪些禁止，冻结文档尚未以逐项矩阵穷举。
- **建议**：请设计方补充一份“挂载点 × 21 种 Condition.type”允许矩阵，确保 `BE-001-R2` 与后续 `BE-002` 条件求值器完全对齐。

### `BE001-DI-04` `CFG07` 禁用/跨区 offer 策略与 `CFG08` 高级饵广告标识
- **依据**：`docs/interfaces/contracts.ts` L43, L69, L79；`docs/interfaces/15-接口总则与开发交接.md` E10；`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG07/CFG08
- **需设计方明确**：
  1. `CFG07`：已下架的 `enabled: false` 商品是否允许与同一物品的 `enabled: true` 新商品共存？同一永久装备（`ROD`/`LINE`/`REUSABLE BAIT`）是否严格禁止以不同 `scopeRegionId` 上架多个 `ShopOffer`？
  2. `CFG08`：`BaitDef` 含可选字段 `adSupplyTier?: Id`，而 `AdsRules.baitSupply` 按 `baitId` 配置 `{ count, quotaGroup, dailyLimit }`。建议设计方明确“高级消耗饵”在配置上的唯一判定字段（例如要求 `kind === 'CONSUMABLE' && adSupplyTier !== undefined`），并明确全表所有 `baitSupply` 条目是否强制共享唯一一个 `quotaGroup` 且 `dailyLimit === 1`。

### `BE001-DI-05` `CFG02`/`CFG04` 静态校验与数值模拟器的职责边界
- **依据**：`docs/interfaces/16-核心计算与配置接口.md` §10.3 CFG02/CFG04；`docs/baseline-v0.2/08-数值模拟与验收.md`
- **事实**：静态配置校验器可精确验证初始竿/线/位准入几何、初始免费饵有效等级/体色与最轻可捕克重拉力、以及各常规启用位置是否存在至少一个非空种群与有效基础物理参数；但“全图鉴非隐藏内容经复杂条件链的全局可达性”与“多阶段成长下的长期正净收益期望”本质上依赖动态模拟。
- **建议**：请设计方确认静态校验器（`BE-001`）与模拟器（`SIM`）的精确验收边界，避免误将动态数值平衡指标塞入静态校验，也不遗漏静态硬不变量。

### `BE001-DI-06` `AchievementDef.stageOrder` 起始下标约定
- **依据**：`docs/interfaces/contracts.ts` L67；`packages/game-config/src/semantics.ts:996-1002`
- **事实**：`contracts.ts` 仅声明 `stageOrder?: number`，未写明首阶序号从 `0` 还是 `1` 开始；当前实现要求连续 `0..n-1`。
- **建议**：请设计方确认阶梯成就 `stageOrder` 采用 `0-based` 还是 `1-based`（并在 `docs/interfaces/16` 注明）。

### `BE001-DI-07` Cocos/微信运行时验证边界与既有项目未决事项（沿用）
- **依据**：`DECISIONS.md`、`ISSUES.md`、`reports/backend/BE-001/work-package-b/ISSUE_REPORT.md` `BE001-B-ISS-03`
- **事实**：本轮未在 Cocos Creator 3.8.8 编辑器或微信真机中加载运行 `@idle-fishing/game-config`（仅在 Node.js 24.20.0 + `tsc 5.9.3` `NodeNext`/`Bundler` 下完成验证，且静态确认 0 平台/Node IO 依赖）。既有 `ISS-001`（T09 真实微信激励广告 `BLOCKED`）、`ISS-002`（真机内存未冻结）、`ISS-003`（正式内容多设备性能重测）与 `ISS-004`（首次建档恢复边界）状态均保持不变。
