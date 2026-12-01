# BE-001-REWORK-01 缺陷关闭矩阵（DEFECT_CLOSURE_MATRIX）

- 被审候选：`9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`
- 原审核：`REWORK`（2 P0 / 10 P1 / 4 P2 / 1 P3）
- 整改后：17/17 **CLOSED**；48 项独立对抗探针 **48/48 PASS**（适配 7 项，理由见第 2 节）
- 回归命令：`npm run test:be001`（78/78）、适配对抗脚本（48/48）、`npm run verify`（82/82）

## 1. D01–D17 逐项关闭

### D01 [P0] `register()` 接受未校验/可变对象并绕过 RELEASE 实验隔离
- 原始反例：`AUD-VER-02`（伪造 manifest 哈希、`config.experiment=true`、悬空 rodId 的普通对象被接受，事后外部修改污染 current）。
- 裁决：注册必须在目标 usage 下重新完整校验；拒绝伪造/篡改/不可信来源；RELEASE 同时看 manifest/config experiment；注册后外部修改不得影响已注册配置。
- 修改：`version-resolver.ts:39-76`；`config-api.ts:92-168`。
- 修复：`register()` 以 `PARSED_PACK` 重新执行 `validateConfig(..., this.usage)`，仅保存新冻结快照；拒绝且不改状态。
- 回归：`R01-VER registration…`、`R01-VER RELEASE resolver…`、`CFG-T15a`；探针 `AUD-VER-02`。正/反/边界：合法注册通过、伪造拒绝、`size()`/current 不变。
- 状态：**CLOSED**。

### D02 [P0] `-0` 未捕获崩溃；稀疏数组绕过并输出非法 JSON
- 原始反例：`AUD-BUG-01`、`AUD-BUG-02`。
- 裁决：任何畸形输入返回结构化诊断；稀疏数组拒绝且规范序列化不得输出非法 JSON。
- 修改：`json-schema.ts:127-135`（`-0`/非安全整数/稀疏数组）；`canonical.ts:61-75`；`config-api.ts:92-168`（边界 try/catch）。
- 修复：Schema 对 `-0` 报 `SCHEMA_NUMBER`；数组逐索引检查空槽报 `SCHEMA_SPARSE`；`canonicalStringify` 拒绝空槽；API 捕获任何规范/校验异常转为 `INVARIANT_ERROR`。
- 回归：`R01-STRICT negative zero…`、`R01-STRICT sparse arrays…`、`CFG-T11d`；探针 `AUD-BUG-01/02`。
- 状态：**CLOSED**。

### D03 [P1] 历史注册/幂等重注册覆盖 `current()`
- 原始反例：`AUD-VER-01`。
- 裁决：注册与激活分离；注册、加载历史包、重复注册均不得改变当前生效版本；初始配置必须显式激活。
- 修改：`version-resolver.ts:30-120`。
- 修复：`register` 不修改 `currentKey`；新增 `activate(version)`；未激活 `current()` 明确报错；激活失败保持原值。
- 回归：`R01-VER registration and activation…`、`CFG-T12a`；探针 `AUD-VER-01`（适配调用路径）。
- 状态：**CLOSED**。

### D04 [P1] 夹具 legacy 映射在 RELEASE 放行且映射表可运行时篡改
- 原始反例：`AUD-LEG-01`、`AUD-LEG-02`。
- 裁决：正式映射空表；夹具映射仅经明确隔离的非 RELEASE 测试入口；影响校验的常量不可被调用方修改。
- 修改：`manifest.ts:41-56`、`config-api.ts:170-200`。
- 修复：删除可变 Map 导出；模块私有冻结空表 + 纯查询函数；新增 `validateConfigForTesting`（RELEASE 直接拒绝）。
- 回归：`R01-LEG …`、`CFG-T15b`；探针 `AUD-LEG-01`，`AUD-LEG-02`（适配为“无可变导出 + 注入映射仍被 RELEASE 拒绝”）。
- 状态：**CLOSED**。

### D05 [P1] 缺标准 JSON Schema；顶层/非纯对象未拒绝
- 原始反例：`AUD-BUG-03`、`AUD-BUG-04`。
- 裁决：以标准 JSON Schema（Draft 2020-12 子集）声明并由轻量执行器解释；所有固定对象 `additionalProperties:false`；Dict 键受静态 ID 限制；非纯对象拒绝。
- 修改：新增 `json-schema.ts`；重写 `schema.ts`；`util.ts:24-29`（原型检查）；`config-api.ts:45-90`（严格壳体）。
- 修复：导出 `GAME_CONFIG_SCHEMA`/`CONFIG_MANIFEST_SCHEMA`/`CONFIG_PACK_INPUT_SCHEMA`/`CONFIG_RAW_INPUT_SCHEMA`；壳体拒绝额外字段；`isPlainObject` 拒绝 Date/Map/Set/RegExp/类实例。
- 回归：`R01-SCHEMA exported schemas…`、`R01-STRICT raw/pack…`、`R01-STRICT non-plain…`；探针 `AUD-BUG-03/04`。
- 状态：**CLOSED**。

### D06 [P1] CFG01 误杀合法鱼线/拟饵装备奖励与保底目标
- 原始反例：`AUD-CFG01-01/02/03`。
- 裁决：装备奖励/拥有条件接受 ROD、LINE、REUSABLE BAIT；保底装备目标仅接受 `isSpecial=true` 鱼竿（原审核对普通 line 保底通过的预期为**错误预期**）。
- 修改：`semantics.ts:78-86`（`isEquipmentId`）、`semantics.ts:499-725`（CFG01 引用）、`semantics.ts:1397+`（保底目标）。
- 修复：装备池统一查询与跨池歧义检查；保底仅查 rods + isSpecial。
- 回归：`R01-EQUIP …`、`CFG-T01c`；探针 01/02 保持“应接受”通过，03 调整为“应拒绝”（裁决修正）。
- 状态：**CLOSED**（含 1 项审核预期修正）。

### D07 [P1] CFG02 初始可达性与基础饵闭环 8 项漏检
- 原始反例：`AUD-CFG02-01`～`08`。
- 裁决：补齐初始地区/钓位/装备/免费饵/扩容引用、几何（reserve<1、hypot、等号合法）、新手条件相容、有效等级最小克重物理拉力、普通色与活动度、FREE 饵吸引/零价/唯一。
- 修改：`semantics.ts:727-886`（`evalInitialCondition`、`checkCfg02`、`physicsOk`）。
- 修复：见上；按实际有效等级最小克重与鱼线爆发缓冲计算 `Fs/Fpeak`；天气型空池仍允许。
- 回归：`CFG-T02`、`R01-ECO physical limit equality…`、`R01-INI geometry equality…`；探针 `AUD-CFG02-01…08`。
- 状态：**CLOSED**。

### D08 [P1] CFG03 缺失 2^-53 分辨率、stealthMaxLoss、Bounds、嵌套负权重
- 原始反例：`AUD-CFG03-01`～`07`（`-08` 归 D15）。
- 裁决：`stealthMaxLoss<1`；Bounds 有限有序；全部嵌套权重/活动度非负（保留合法 0）；按冻结公式校验离散逆 CDF 跨度 ≥ `2^-53`，覆盖首尾与单克区间。
- 修改：`semantics.ts:888-1043`。
- 修复：`inverseCdfMinMass` + 全量权重遍历；显式 0 不被复活（乘法语义，负值拒绝）。
- 回归：`CFG-T03`、`R01-RES …`、`R01-ECO zero weights…`；探针 01–04/06/07 直接通过；05 按冻结公式适配（`alpha=9e15` 才低于阈值，`alpha=1000` 合法）。
- 状态：**CLOSED**（含 1 项数学预期修正，见 `DESIGN_CLARIFICATIONS.md`）。

### D09 [P1] CFG04 物理/时间/曲线漏检
- 原始反例：`AUD-CFG04-01/03/04/05`（02 原为 PASS）。
- 裁决：装备/钓位/鱼饵物理值与时间下限按字段语义校验；难度曲线正值、额外拉力/时间非负；`strengthGamma>0`；额外对抗时间为 0 合法。
- 修改：`semantics.ts:1045-1144`。
- 回归：`CFG-T04`；探针 01/03/04/05 现在通过，02 保持通过。
- 状态：**CLOSED**。

### D10 [P1] CFG05 `TEMP_POPULATION` 与条件作用域漏检
- 原始反例：`AUD-CFG05-01/02`。
- 裁决：临时种群与普通种群同等完整校验；按任务 §7.1 作用域矩阵执行；深度 32/节点 1024；发现/成就记录上下文依赖。
- 修改：`semantics.ts:88-433`（矩阵、预算、引用、`collectConditionContextRequirements`）、`conditionRoots` 加入 TEMP 种群。
- 回归：`R01-COND …`（4 项）、`CFG-T05a–c`；探针 `AUD-CFG05-01/02`。
- 状态：**CLOSED**。

### D11 [P1] CFG06/07/08 规则漏检
- 原始反例：`AUD-CFG06-01`、`AUD-CFG07-01/02`、`AUD-CFG08-01/02`。
- 裁决：天气每状态需出边行（不强制归一 1）；FREE 饵禁售；每物品全局唯一启用 offer（忽略地区）；历史禁用 offer 可共存；高级饵共享唯一 quotaGroup 且 dailyLimit 1；`speedMultiplier>=1`（1 合法）。
- 修改：`semantics.ts:1161-1370`。
- 回归：`CFG-T06/T07/T08`、`R01-SHOP …`、`R01-AD …`、`R01-SPEED …`；探针 06/07/08-01 通过，08-02 调整为“应接受”（裁决修正）。
- 状态：**CLOSED**（含 1 项审核预期修正）。

### D12 [P1] CFG10 水族馆 x 序与 tank spaceUnits=0
- 原始反例：`AUD-CFG10-01/02`。
- 裁决：水族馆曲线 x 严格递增、整数克、y 正且非减；`spaceUnits>0`。
- 修改：`semantics.ts:1397+`。
- 回归：`CFG-T10`；探针 `AUD-CFG10-01/02`。
- 状态：**CLOSED**。

### D13 [P2] `versionKey` 分隔符碰撞
- 原始反例：`AUD-VER-03`。
- 裁决：使用 `JSON.stringify([...])` 结构化键；非法版本 ID 与合法键边界区分。
- 修改：`manifest.ts:120-122`。
- 回归：`R01-VER version keys…`；探针 `AUD-VER-03`（适配：`|` 版本 ID 本身非法，改验结构化键与合法三元组精确命中）。
- 状态：**CLOSED**。

### D14 [P2] 静态 ID 允许冒号
- 原始反例：`AUD-ID-01`。
- 裁决：静态 ID 为 `[A-Za-z0-9_.-]+`；不扩大为运行时 Id 全局规则。
- 修改：`util.ts:8`。
- 回归：`CFG-T11d`、`TOOL-05`；探针 `AUD-ID-01`。
- 状态：**CLOSED**。

### D15 [P2] `byDay`/`byWeather` 同名键路径错指
- 原始反例：`AUD-CFG03-08`。
- 裁决：分别遍历，精确 JSON Pointer。
- 修改：`semantics.ts:1013-1036`。
- 回归：`R01-PATH …`；探针 `AUD-CFG03-08`。
- 状态：**CLOSED**。

### D16 [P2] CFG09 经济/持久化数值域漏检
- 原始反例：`AUD-CFG09-01/02`。
- 裁决：`xp.weightMultiplier` 有限非负有序；`minSaleGold≥1`；`autoSaveIntervalMs>0`；`checkpointMaxNodes>0`；`baitStockLimit≥1`；保留合法零值。
- 修改：`semantics.ts:1372-1395`。
- 回归：`CFG-T09`、`R01-ECO legal zero values…`；探针 `AUD-CFG09-01/02`。
- 状态：**CLOSED**。

### D17 [P3] 可变禁用键 Set 与路径拼接
- 原始反例：静态审查。
- 裁决：常量私有化、纯查询函数；JSON Pointer 统一构造。
- 修改：`util.ts:19-22`、`isForbiddenKey`；`semantics.ts` 全部路径经 `pointer()`。
- 回归：`TOOL-05/06`、`R01-STRICT dangerous keys…`。
- 状态：**CLOSED**。

## 2. 48 项独立对抗测试逐项映射

> 原始结果来自审核归档；整改后结果来自 `evidence/11-wpb-adversarial-audit-rework01.log`（脚本为原脚本的裁决适配副本，原脚本永久保留在审核归档）。“适配”列 Y 表示调用路径/预期/输入按负责人裁决或冻结公式修正；N 表示原断言不变并已实际通过。

| ID | 原始 | 整改后 | 适配 | 说明 |
|---|---|---|---|---|
| AUD-CANON-01 | PASS | PASS | N | 独立哈希/22 集合一致 |
| AUD-JSON-01 | PASS | PASS | N | 严格 JSON 边界保持 |
| AUD-CFG04-02 | PASS | PASS | N | `reelBaseMps=0` 拒绝 |
| AUD-SNAP-01 | PASS | PASS | N | 深冻结保持（issues 亦冻结） |
| AUD-BUG-01 | DEFECT | PASS | N | `-0` 返回结构化诊断，不崩溃 |
| AUD-BUG-02 | DEFECT | PASS | Y | 原脚本依赖非法 JSON 输出；适配为断言规范序列化拒绝稀疏数组且校验拒绝 |
| AUD-BUG-03 | DEFECT | PASS | N | 顶层/pack 额外字段拒绝 |
| AUD-BUG-04 | DEFECT | PASS | N | Date 等非纯对象拒绝 |
| AUD-ID-01 | DEFECT | PASS | N | 冒号 ID 拒绝 |
| AUD-VER-01 | DEFECT | PASS | Y | 显式 `activate` 后 current 保持；注册不切换 |
| AUD-VER-02 | DEFECT | PASS | N | 伪造/实验包注册拒绝 |
| AUD-VER-03 | DEFECT | PASS | Y | `\|` 版本 ID 非法；改验结构化键与合法三元组 |
| AUD-LEG-01 | DEFECT | PASS | N | RELEASE 夹具映射拒绝 |
| AUD-LEG-02 | DEFECT | PASS | Y | 不再导出可变 Map；注入映射仍拒绝 |
| AUD-CFG01-01 | DEFECT | PASS | N | 鱼线装备奖励合法 |
| AUD-CFG01-02 | DEFECT | PASS | N | 可复用拟饵装备奖励合法 |
| AUD-CFG01-03 | DEFECT | PASS | Y | 裁决：普通 line 保底应拒绝（预期翻转） |
| AUD-CFG02-01 | DEFECT | PASS | N | 竿距离不足拒绝 |
| AUD-CFG02-02 | DEFECT | PASS | N | 线长不足拒绝 |
| AUD-CFG02-03 | DEFECT | PASS | N | reserve=1 拒绝 |
| AUD-CFG02-04 | DEFECT | PASS | N | 全零重量偏好拒绝 |
| AUD-CFG02-05 | DEFECT | PASS | N | 实际等级最小克重拉力超限拒绝 |
| AUD-CFG02-06 | DEFECT | PASS | N | 普通色零权拒绝 |
| AUD-CFG02-07 | DEFECT | PASS | N | FREE 饵 attraction=0 拒绝 |
| AUD-CFG02-08 | DEFECT | PASS | N | 初始地区条件不可满足拒绝 |
| AUD-CFG03-01 | DEFECT | PASS | N | stealthMaxLoss=1 拒绝 |
| AUD-CFG03-02 | DEFECT | PASS | N | Bounds 倒置拒绝 |
| AUD-CFG03-03 | DEFECT | PASS | N | byRegionSpecies 负权拒绝 |
| AUD-CFG03-04 | DEFECT | PASS | N | bySpeciesGrade 负权拒绝 |
| AUD-CFG03-05 | DEFECT | PASS | Y | 冻结公式下 alpha=1000 可表示；改测 alpha=9e15 并断言 `CFG03_RESOLUTION` |
| AUD-CFG03-06 | DEFECT | PASS | N | baseActivity<0 拒绝 |
| AUD-CFG03-07 | DEFECT | PASS | N | population.baseWeight<0 拒绝 |
| AUD-CFG03-08 | DEFECT | PASS | N | byWeather 路径精确 |
| AUD-CFG04-01 | DEFECT | PASS | N | 装备物理负/零拒绝 |
| AUD-CFG04-03 | DEFECT | PASS | N | cast.minRealMs=0 拒绝 |
| AUD-CFG04-04 | DEFECT | PASS | N | 曲线负 y 拒绝 |
| AUD-CFG04-05 | DEFECT | PASS | N | strengthGamma=0 拒绝 |
| AUD-CFG05-01 | DEFECT | PASS | N | TEMP_POPULATION 引用/负权拒绝 |
| AUD-CFG05-02 | DEFECT | PASS | N | 地区解锁禁止 FISH_* |
| AUD-CFG06-01 | DEFECT | PASS | N | 缺失天气转移行拒绝 |
| AUD-CFG07-01 | DEFECT | PASS | N | FREE 饵禁售 |
| AUD-CFG07-02 | DEFECT | PASS | N | 跨区重复永久装备拒绝 |
| AUD-CFG08-01 | DEFECT | PASS | N | 非高级饵/拆分组拒绝 |
| AUD-CFG08-02 | DEFECT | PASS | Y | 裁决：`speedMultiplier=1` 合法（预期翻转） |
| AUD-CFG09-01 | DEFECT | PASS | N | weightMultiplier 倒置拒绝 |
| AUD-CFG09-02 | DEFECT | PASS | N | minSaleGold=0/持久化 0 拒绝 |
| AUD-CFG10-01 | DEFECT | PASS | N | aquarium x 逆序拒绝 |
| AUD-CFG10-02 | DEFECT | PASS | N | spaceUnits=0 拒绝 |

适配统计：7 项（BUG-02、VER-01、VER-03、LEG-02、CFG01-03、CFG08-02、CFG03-05）；其余 41 项原断言不变并实际通过。基线复现证据：`evidence/00-original-audit-baseline.log` 与 `.json`（4 PASS / 44 DEFECT）。
