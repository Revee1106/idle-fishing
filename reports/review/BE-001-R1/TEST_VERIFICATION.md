# BE-001-R1 独立测试与反例验证报告（TEST_VERIFICATION）

- **审核工作区**：`E:\idle-fishing-be001-review-r1`（独立 detached HEAD 检出于 `9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`）
- **运行环境**：Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Git `2.50.1.windows.1`（`core.autocrlf=false`、`core.longpaths=true`）
- **原则**：不使用开发者工作区、不使用已有 `node_modules` 或构建产物；开发方测试通过不等同于独立审核通过；所有独立对抗测试均直接针对编译产物 `packages/contracts/dist/` 与 `packages/game-config/dist/index.js` 执行。

---

## 1. 工程构建与开发方回归测试复验（9 项命令）

| # | 命令 | 退出码 | 实际结果 | 原始日志证据 |
|---:|---|---:|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | `0` | 干净安装 2 个 devDependencies，锁文件安装前后 SHA-256 严格一致 | `evidence/01-npm-ci.log` |
| 2 | `npm run build:contracts` | `0` | 生成 `packages/contracts/dist/index.js` 与 `dist/index.d.ts`（172 声明） | `evidence/02-build-contracts.log` |
| 3 | `npm run typecheck:contracts` | `0` | 0 错误 | `evidence/03-typecheck-contracts.log` |
| 4 | `npm run typecheck:config` | `0` | 0 错误 | `evidence/04-typecheck-config.log` |
| 5 | `npm run build:config` | `0` | 生成 `packages/game-config/dist/*.js` + `*.d.ts` | `evidence/05-build-config.log` |
| 6 | `npm run typecheck:contracts:consumers` | `0` | `NodeNext` 与 `Bundler` 消费者均 0 错误 | `evidence/06-typecheck-consumers.log` |
| 7 | `npm run test:be001` | `0` | **54/54 PASS**（0 fail, 0 skipped） | `evidence/07-test-be001.log` |
| 8 | `npm run verify:be001` | `0` | 全链路 0 错误，54/54 PASS | `evidence/08-verify-be001.log` |
| 9 | `npm run verify`（S0 回归） | `0` | `typecheck` + `build:cocos` (9 `.mjs` + 9 `.d.mts`) + `typecheck:cocos` + **82/82 PASS** | `evidence/09-verify-s0.log` |

### 锁文件与源码不变性核验

- `package.json` SHA-256（`npm ci` 前后一致）：`1d07677e737925142c15c8599d8720fda041bc42310f7cbd6e9d5e231dde108a`
- `package-lock.json` SHA-256（`npm ci` 前后一致）：`f519cf7c3215070927fb0ccd2b8791c17383ea98ac6f89d151a496dfad4836ff`
- `git diff --stat`：空（所有跟踪文件零修改）

---

## 2. 独立验证套件 A：公共契约全量 172 声明严格消费与禁依扫描

- **脚本**：`evidence/10-wpa-172-consumer-probe.mjs`
- **日志**：`evidence/10-wpa-172-consumer-probe.log`（退出码 `0`）
- **验证内容与实测结果**：
  1. 对比 `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` 完整字节：SHA-256 均为 `443477d3b1692775c3f9f3925d403e8b0eb434978f59ed9f18846efb9f8bc43a`，精确一致。
  2. 解析全部导出声明：共 **172** 项（含 4 个泛型：`Dict`、`Result`、`Page`、`DeepReadonly`），`dist/index.d.ts` 与 `src/index.ts` 1:1 一致。
  3. 动态导入 `packages/contracts/dist/index.js`：`Object.keys(mod)` 为 `[]`（0 运行时导出）。
  4. 生成临时严格消费文件导入全部 172 项并附加 4 项 `@ts-expect-error` 负例断言，分别以 `NodeNext` (`types: []`) 与 `Bundler` (`types: []`) 调用 `tsc 5.9.3` 编译：**全部 PASS**。
  5. 静态扫描 `packages/contracts/src/` 与 `packages/game-config/src/` 中的 `node:`、`require(`、`wx.`、`cc.`、`game-core`、`game-application`、`Date`、`Math.random`、`process`/`Buffer`：**0 命中**。

---

## 3. 独立验证套件 B：WP-B 48 项原子对抗反例测试

- **脚本**：`evidence/11-wpb-adversarial-audit.mjs`
- **原始日志与结构化输出**：`evidence/11-wpb-adversarial-audit.log`、`evidence/11-wpb-adversarial-results.json`
- **设计方法**：
  - 使用独立于 `packages/game-config` 的 `node:crypto` SHA-256 与独立规范 JSON 序列化器构造 22 集合摘要与 `contentHash`，确保每项语义反例均在**合法 Schema 且哈希完整一致**的前提下精准抵达语义校验层（`schemaErrorCount === 0`），杜绝因哈希失配或字段拼错导致的误判。
  - 汇总统计：**共 48 项原子探针 — 4 PASS / 44 FAIL（确认实现缺陷）**。

### 3.1 独立验证通过项（4 项）

| 探针 ID | 类别 | 验证内容 | 实测结果 |
|---|---|---|---|
| `AUD-CANON-01` | canonical-hash | 独立 `node:crypto` 规范 JSON、SHA-256、UTF-16 键排序（含 Emoji/中文/控制转义/代理对）、22 集合摘要与 `contentHash` 交叉比对 | **PASS**（与构建产物逐位一致） |
| `AUD-JSON-01` | strict-json | 严格 JSON 拒绝 Unicode 转义重复键（`\u0061` vs `a`）、RFC 6901 `~`/`/` 转义路径、尾随非法字符及 `JSON_TEXT` 中 `__proto__` | **PASS** |
| `AUD-CFG04-02` | CFG04 | `timing.reelBaseMps = 0` 被 Schema 正数约束拦截 | **PASS** |
| `AUD-SNAP-01` | immutability | `validateConfig` 返回的 `manifest`（含 `collections[0]`）与 `config`（含嵌套 `points[0]`）深冻结不可写，`inspect`/`validate` 诊断完全一致 | **PASS** |

### 3.2 独立对抗复现的缺陷项（44 项，映射至 16 项 P0–P2 缺陷）

| 探针 ID | 类别 | 构造反例 | 实测结果 | 关联缺陷 |
|---|---|---|---|---|
| `AUD-BUG-01` | schema-crash | `JSON_TEXT` 与 `PARSED_PACK` 传入 `-0` | 抛出未捕获 `CanonicalJsonError: negative zero is not allowed` | `BE001-R1-D02` (P0) |
| `AUD-BUG-02` | schema-crash | `PARSED_PACK` 稀疏数组 `const a=[]; a[1]='tag.x'` | `canonicalStringify` 输出非法 JSON `[,"tag.x"]`；`validateConfig(..., 'RELEASE')` 返回 `ok: true` 且交付空洞快照 | `BE001-R1-D02` (P0) |
| `AUD-BUG-03` | schema-strict | `ConfigRawInput` 与 `ConfigPackInput` 含额外未知字段 | `JSON_TEXT` 与 `PARSED_PACK` 在 `RELEASE` 均 `ok: true` | `BE001-R1-D05` (P1) |
| `AUD-BUG-04` | schema-strict | `pack.config.cosmetics = new Date()` | `RELEASE` 返回 `ok: true` | `BE001-R1-D05` (P1) |
| `AUD-ID-01` | schema-id | 静态鱼竿 ID `'rod:colon:bad'` | `RELEASE` 返回 `ok: true` | `BE001-R1-D14` (P2) |
| `AUD-VER-01` | version-resolver | 注册 `v2` 后注册历史 `v1`；或 `v1 -> v2 ->` 幂等重注册 `v1` | `current()` 均静默切换/回滚至 `cfg.v0.3.1` | `BE001-R1-D03` (P1) |
| `AUD-VER-02` | version-resolver | 向 `RELEASE` resolver 注册未校验篡改包（`manifest.experiment=false, config.experiment=true`, 伪造哈希, 悬空 `rodId`）并事后修改 | `register()` 返回 `ok: true`；`current().experiment === true`；事后外部修改污染 `current()` | `BE001-R1-D01` (P0) |
| `AUD-VER-03` | version-resolver | `('a\|b','c')` 与 `('a','b\|c')` 版本三元组 | `versionKey` 碰撞，`regB` 报错，`get('a','b\|c')` 错返回包 A | `BE001-R1-D13` (P2) |
| `AUD-LEG-01` | legacy-mapping | `RELEASE` 下传入夹具映射 `legacy.ruleset.v0.2` | `RELEASE` 返回 `ok: true` | `BE001-R1-D04` (P1) |
| `AUD-LEG-02` | legacy-mapping | 运行时调用 `LEGACY_RULESET_TO_ENGINE.set(...)` | 运行时成功篡改，注入映射在 `RELEASE` 立即生效 | `BE001-R1-D04` (P1) |
| `AUD-CFG01-01` | CFG01 | 合法 `Reward{ type:'EQUIPMENT', equipmentId:'line.basic' }` | 误报 `REF_MISSING: rod "line.basic" does not exist` | `BE001-R1-D06` (P1) |
| `AUD-CFG01-02` | CFG01 | 合法 `Reward{ type:'EQUIPMENT', equipmentId:'bait.reusable' }` | 误报 `REF_MISSING: rod "bait.reusable" does not exist` | `BE001-R1-D06` (P1) |
| `AUD-CFG01-03` | CFG01 | 合法 `PityDef.targetEquipmentId = 'line.basic'` | 误报 `REF_MISSING: rod "line.basic" does not exist` | `BE001-R1-D06` (P1) |
| `AUD-CFG02-01` | CFG02 | 初始竿 `maxCastM=1 < position.distanceM=3` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-02` | CFG02 | 初始线 `lengthM=4 < hypot(3,4)/0.9=5.556` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-03` | CFG02 | `admission.lineReserve = 1` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-04` | CFG02 | `bait.free.weightPreference.defaultByGrade` 全 `0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-05` | CFG02 | 初始种群仅启用 `RECORD` 且实际拉力超限（`minWeightG` 未超） | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-06` | CFG02 | 初始种群 `colorMultipliers.normal = 0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-07` | CFG02 | `bait.free.attraction = 0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG02-08` | CFG02 | 初始地区 `unlockCondition = { type:'LEVEL', min:'99' }` | `RELEASE` 返回 `ok: true` | `BE001-R1-D07` (P1) |
| `AUD-CFG03-01` | CFG03 | `probability.stealthMaxLoss = 1` | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-02` | CFG03 | `probability.speciesBounds = { min:2, max:0.5 }` | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-03` | CFG03 | `bait.consumable.speciesPreference.byRegionSpecies` 负权重 | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-04` | CFG03 | `bait.consumable.weightPreference.bySpeciesGrade` 负权重 | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-05` | CFG03 | `WeightBand.shapeAlpha = 1000`（逆 CDF 跨度 `< 2^-53`） | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-06` | CFG03 | `species.baseActivity = -1` | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-07` | CFG03 | 次种群 `population.baseWeight = -5` | `RELEASE` 返回 `ok: true` | `BE001-R1-D08` (P1) |
| `AUD-CFG03-08` | CFG03 | `byDay` 与 `byWeather` 同名键 `clear`，`byWeather.clear.activity=-1` | 错误报告为 `/byDay/clear/activity` | `BE001-R1-D15` (P2) |
| `AUD-CFG04-01` | CFG04 | `rod.special` `maxCastM=-10, capacityN=0, control=-1, reelEfficiency=0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D09` (P1) |
| `AUD-CFG04-03` | CFG04 | `timing.cast.minRealMs = 0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D09` (P1) |
| `AUD-CFG04-04` | CFG04 | `combat.fightBaseMs`/`hookDifficulty` 含负 `y` | `RELEASE` 返回 `ok: true` | `BE001-R1-D09` (P1) |
| `AUD-CFG04-05` | CFG04 | `capture.strengthGamma = 0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D09` (P1) |
| `AUD-CFG05-01` | CFG05 | `TEMP_POPULATION` 内嵌悬空 `eligibility` 与负 `baseWeight` | `RELEASE` 返回 `ok: true` | `BE001-R1-D10` (P1) |
| `AUD-CFG05-02` | CFG05 | `region.unlockCondition` 使用 `FISH_WEIGHT` | `RELEASE` 返回 `ok: true` | `BE001-R1-D10` (P1) |
| `AUD-CFG06-01` | CFG06 | `WeatherProfile` 声明 `rain` 但 `transitions` 缺 `rain` 行 | `RELEASE` 返回 `ok: true` | `BE001-R1-D11` (P1) |
| `AUD-CFG07-01` | CFG07 | `ShopOffer` 售卖 `FREE` 饵 `bait.free` | `RELEASE` 返回 `ok: true` | `BE001-R1-D11` (P1) |
| `AUD-CFG07-02` | CFG07 | 同一永久竿全局与地区商店双价重复上架 | `RELEASE` 返回 `ok: true` | `BE001-R1-D11` (P1) |
| `AUD-CFG08-01` | CFG08 | `ads.baitSupply` 配置 `REUSABLE` 饵与双 `quotaGroup` | `RELEASE` 返回 `ok: true` | `BE001-R1-D11` (P1) |
| `AUD-CFG08-02` | CFG08 | `ads.speedMultiplier = 1` | `RELEASE` 返回 `ok: true` | `BE001-R1-D11` (P1) |
| `AUD-CFG09-01` | CFG09 | `species.xp.weightMultiplier = { min:2, max:0.5 }` | `RELEASE` 返回 `ok: true` | `BE001-R1-D16` (P2) |
| `AUD-CFG09-02` | CFG09 | `minSaleGold="0"`, `autoSaveIntervalMs=0`, `checkpointMaxNodes=0` | `RELEASE` 返回 `ok: true` | `BE001-R1-D16` (P2) |
| `AUD-CFG10-01` | CFG10 | `aquariumSpace.points` `x` 递减 `[{x:199,y:1},{x:50,y:5}]` | `RELEASE` 返回 `ok: true` | `BE001-R1-D12` (P1) |
| `AUD-CFG10-02` | CFG10 | `TankType.spaceUnits = "0"` | `RELEASE` 返回 `ok: true` | `BE001-R1-D12` (P1) |

---

## 4. 测试质量客观评价

1. **开发方既有测试价值**：54 项 BE-001 测试覆盖了基础结构、22 集合哈希、四场景基本行为、部分 CFG01–CFG10 正负例及 S0 82 项回归，未删除或弱化任何 S0 断言。
2. **开发方测试盲区**：
   - 未覆盖 `VersionResolver` 历史包注册/重注册对 `current()` 的影响，也未对 `register()` 传入伪造/未校验对象或 `manifest.experiment !== config.experiment` 做反例测试；
   - `CFG-T15b` 直接把夹具映射 `legacy.ruleset.v0.2` 当作 `RELEASE` 正例断言通过，反而固化了错误边界；
   - 未覆盖 `-0`、稀疏数组、`ConfigRawInput`/`ConfigPackInput` 顶层额外键及非普通 JS 对象；
   - `CFG01` 未测试鱼线/拟饵装备奖励与保底；`CFG02`–`CFG10` 大量正式子规则缺少边界与反例测试（例如 `CFG02` 未测初始准入几何与有效等级拉力，`CFG03` 未测 `2^-53` 离散分辨率与 `stealthMaxLoss=1`，`CFG05` 未测 `TEMP_POPULATION` 与作用域，`CFG06` 未测缺转移行，`CFG10` 未测 `aquariumSpace` `x` 序）。
