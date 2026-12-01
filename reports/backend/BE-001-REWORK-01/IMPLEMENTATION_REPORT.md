# BE-001-REWORK-01 整改实施报告（IMPLEMENTATION_REPORT）

- 任务：BE-001-REWORK-01 集中整改（工作包 B）
- 工作区：`E:/idle-fishing-be001`
- 分支：`dev/be-001`
- 起始提交：`9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`（原审核候选，父提交 `250f377…`）
- 正式设计基线：`94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`
- 原审核归档：`archive/be-001-r1-review`（`e09d3d4…`），证据 22/22、23 文件，清单 SHA-256 `e4e3db…`
- 工作包 A（`packages/contracts/`、`handoff/be-001-contracts`）：未修改，保持 PASS 基线
- Git：**未 commit / 未 push / 未 merge**（由公司 LLM 冻结候选后交独立复验）

## 1. 整改范围与结果

原审核 17 项缺陷（2 P0 / 10 P1 / 4 P2 / 1 P3）全部关闭；原 48 项独立对抗探针经裁决适配后 **48/48 PASS**（原候选为 4 PASS / 44 FAIL）。开发测试由 54 项扩展至 **78 项全通过**，S0 回归 82/82，WP-A 172 声明消费探针 PASS。

## 2. 主要工程变更

### 2.1 标准 JSON Schema 与严格输入（D02、D05、D14、D17）

- 新增 `packages/game-config/src/json-schema.ts`：零依赖 JSON Schema Draft 2020-12 子集解释器（`type/const/enum/oneOf/properties/required/additionalProperties/propertyNames/items/prefixItems/minItems/maxItems/uniqueItems/pattern/minLength/minimum/maximum/exclusiveMinimum/exclusiveMaximum/minProperties/$defs/$ref`），含深度上限、循环检测、稀疏数组/undefined 元素检测、`-0` 与非安全整数诊断。
- 重写 `schema.ts`：以标准 JSON Schema 声明 `GAME_CONFIG_SCHEMA`、`CONFIG_MANIFEST_SCHEMA`、`CONFIG_PACK_INPUT_SCHEMA`、`CONFIG_RAW_INPUT_SCHEMA`；所有固定对象 `additionalProperties:false`；字典使用 `propertyNames`（合法静态 ID 且排除危险键）+ 严格值 Schema；判别联合使用 `oneOf + const`。不再存在与展示 Schema 并行的私有 AST 校验器。
- `config-api.ts`：严格 raw/pack 壳体（拒绝顶层与 `pack` 额外字段）；所有解析、Schema、哈希与语义异常在 API 边界转为结构化 `ConfigIssue` 与 `CONFIG_INVALID`，不抛出未捕获异常；`inspect`/`validate` 共用同一流水线；issues 与快照均深层冻结。
- `util.ts`：`isPlainObject` 仅接受 `Object.prototype`/`null` 原型；`ID_PATTERN` 收紧为 `[A-Za-z0-9_.-]+`；禁止键改为私有列表 + `isForbiddenKey()` 纯函数；深拷贝/冻结拒绝稀疏数组、undefined、非 JSON 结构。
- `canonical.ts`：拒绝稀疏数组与非纯对象，保证不输出非法 JSON（深度上限提高至 4096 以支持深度守卫前的构造）。

### 2.2 版本管理与信任边界（D01、D03、D04、D13）

- `ConfigVersionResolver`：
  - `register(candidate)` 不再信任调用方对象；在解析器自身 `usage` 下重新执行完整 `ConfigApi` 校验并保存新的冻结快照。
  - 注册与激活分离：`register` 永不改变 `current()`；新增受控 `activate(version)`；未激活时 `current()` 明确抛错；激活未注册版本失败且保持原 current。
  - RELEASE 同时检查 `manifest.experiment` 与 `config.experiment`（通过重新校验实现）。
  - 同三元组同哈希幂等、不同哈希拒绝；失败不改变版本集合或当前版本。
  - `versionKey` 改为 `JSON.stringify([String(schemaVersion), configVersion, engineVersion])`。
- 正式 legacy 映射为空表且模块私有冻结；`validateConfigForTesting(raw, usage, entries)` 为非 RELEASE 的隔离测试入口，RELEASE 直接拒绝。夹具映射不再泄漏到正式发行。

### 2.3 生态、物理与概率（D06–D09、D15）

- CFG01：`Reward(EQUIPMENT)`/`EQUIPMENT_OWNED` 接受 ROD/LINE/REUSABLE BAIT；跨装备池 ID 歧义拒绝；`PityDef.targetEquipmentId` 仅接受特殊鱼竿。
- CFG02：初始准入几何（竿距离/深度、`hypot ≤ length·(1-reserve)`、`0≤reserve<1`、等号合法）；初始地区/竿/线/饵条件在新手初始事实上静态可满足；FREE 饵唯一、零价、正吸引；可捕获性按**实际有效等级最小克重**计算 `Fs/Fpeak`（含鱼线爆发缓冲）与额定上限；启用位置不得永久空池（天气型临时空池允许）。
- CFG03：`stealthMaxLoss<1`；Bounds 有序；全部嵌套权重/活动度非负（显式 0 保留）；按冻结公式校验离散逆 CDF 跨度 ≥ `2^-53`（首尾最窄区间、单克区间、极端 alpha）；`byDay`/`byWeather` 分开遍历并给出精确路径。
- CFG04：装备/钓位/鱼饵物理正值与非负值；非对抗阶段正 `minRealMs`；对抗难度曲线 `y>0`、额外拉力/对抗时间 `y≥0`；重量曲线整数克且 x 严格递增；`strengthGamma>0`；节点比例有序；空池超时不超过等待硬上限。
- CFG09：`xp.weightMultiplier` 有序非负；`minSaleGold≥1`、`baitStockLimit≥1`、`autoSaveIntervalMs>0`、`checkpointMaxNodes>0`；保留合法零值语义（零初始金币、零失败经验、零额外奖励）。

### 2.4 条件、环境、商店、广告、成长与鱼缸（D10–D12、D16）

- 条件作用域矩阵（任务 §7.1）：A（组合）、B（静态状态）、C（当前作钓）、D（保底计数）、E（结算/鱼事实）按挂载点允许；`NOT/ALL/ANY` 递归检查；深度 ≤32、节点 ≤1024；`TEMP_POPULATION` 内嵌种群按普通种群完整校验（ID/引用/水域/权重/条件）；发现/成就记录上下文依赖元数据（`collectConditionContextRequirements`）。
- CFG06：每个已声明天气状态必须有出边行；正权重（不强制归一为 1）；周期/时长正值；同 stackGroup 多事件允许（运行期互斥属状态机）。
- CFG07：`enabled=false` 历史 offer 可共存；每个物品全局仅一个启用 offer（忽略地区）；FREE 饵禁售；消耗饵标价=参考价；特殊竿不得进入普通商店；扩容链单根、无分叉、容量严格递增。
- CFG08：高级饵 = CONSUMABLE + adSupplyTier；`baitSupply` 仅引用此类饵；共享唯一 quotaGroup；`dailyLimit===1`；`speedMultiplier>=1`（1 合法）；UTC+8 固定 480。
- CFG10：水族馆曲线整数克 x 严格递增、y 正且非减；`tank.spaceUnits>0`；升级无环/不降级/同水体；成就 `stageOrder` 0-based 连续；保底目标仅关键发现或特殊鱼竿，保底曲线非减。

## 3. 修改文件

- 修改：`packages/game-config/src/{util,canonical,manifest,schema,config-api,version-resolver,semantics,index}.ts`
- 新增：`packages/game-config/src/json-schema.ts`
- 测试：`tests/backend/be-001/config-fixtures.ts`（新增 reusable 饵）、`config-semantics.test.ts`、`config-usage-version.test.ts`、新增 `rework01-regressions.test.ts`（24 项）
- 报告与证据：`reports/backend/BE-001-REWORK-01/**`
- 未修改：`packages/contracts/`、`docs/`、`config/`、`apps/game-client/`、`tests/frontend/`、S0 实现与测试、工作包 A/B 原始报告与独立审核归档。

## 4. 验证结果（完整命令）

| 命令 | 退出码 | 结果 |
|---|---:|---|
| `npm ci --ignore-scripts --no-audit --no-fund` | 0 | 干净安装，锁文件未变 |
| `npm run build:contracts` | 0 | 契约产物生成 |
| `npm run typecheck:contracts` | 0 | 0 错误 |
| `npm run typecheck:config` | 0 | 0 错误 |
| `npm run build:config` | 0 | 生成 ESM + `.d.ts` |
| `npm run typecheck:contracts:consumers` | 0 | NodeNext + Bundler |
| `npm run test:be001` | 0 | **78/78**（0 fail / 0 skip） |
| `npm run verify:be001` | 0 | 全链路 |
| `npm run verify` | 0 | S0 **82/82** |
| WP-A 172 声明探针 | 0 | PASS（172/172、NodeNext+Bundler、4 负例） |
| 经裁决适配的 48 项独立对抗 | 0 | **48/48 PASS** |
| 原审核反例基线复现 | 0 | 4 PASS / 44 DEFECT（保留原始证据） |

## 5. 静态与运行时职责边界

本轮只实现静态可证明的硬约束；长期经济、初始成功率、稀有发现周期、回本与多设备性能属于 S3 / IF-002+（`BE001-DI-05`）。未实现运行时条件求值器、完整游戏引擎或不存在的正式内容。

## 6. 结论

- 17 项缺陷全部 CLOSED；无 OPEN/BLOCKED 实现缺陷（剩余设计待确认项见 `ISSUE_REPORT.md`）。
- 工作区仅含授权范围内变更；未提交、未推送、未移动 `candidate/be-001`，未修改 `handoff/be-001-contracts`。
- 自评：`READY_FOR_CANDIDATE_FREEZE_AND_INDEPENDENT_REVIEW`；不宣布 BE-001 正式验收通过。
