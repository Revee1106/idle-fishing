# BE-001 工作包 B 实施报告（IMPLEMENTATION_REPORT）

- 任务：BE-001 / IF-001 工作包 B，正式配置校验器
- 工作区：`E:/idle-fishing-be001`
- 分支：`dev/be-001`
- 起始提交：`250f377f9df3ce8d1a4312f097268a51f61965ec`（工作包 A 固定交接提交）
- 固定公共契约交接分支：`handoff/be-001-contracts`（保持 `250f377…`，未修改）
- 正式设计基线：`94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26`（`baseline/v0.3-contract`）
- 公共契约：`docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` 均未修改（172 声明，逐字节一致）
- 工具链：Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3`
- 日期：2026-11-29
- Git：**未 commit、未 push、未 merge**（按任务书由公司 LLM 负责候选冻结与推送）

## 1. 范围

本轮实现工作包 B：

- `ConfigManifest` / `ConfigPackInput` / `ConfigRawInput` 运行时结构与校验。
- 可执行 JSON Schema（手工实现，不引入第三方依赖）。
- `JSON_TEXT` 重复对象键检测（解析前）与 `PARSED_PACK` 可观测结构与摘要校验。
- 22 个配置集合摘要、规范 JSON、UTF-8 SHA-256、`contentHash`、版本三元组。
- 旧 `legacyRulesetVersion` 显式静态映射。
- CFG01～CFG10 语义校验。
- 四种 `ConfigUsage` 场景与 RELEASE 实验包拒绝。
- `ConfigApi.inspect` / `validate`（同一流程）。
- 深层不可变快照。
- `ConfigVersionResolver` 精确解析与冲突拒绝。
- ID / Nat / Signed / 稳定排序等工具。
- 最小合法实验配置与反向测试夹具。

未修改：`packages/contracts/`、`docs/`、`config/`、`apps/game-client/`、`tests/frontend/`、S0 实现与证据、工作包 A 的原始报告与 `EVIDENCE_MANIFEST.sha256`。

未实现（按任务书）：IF-002 及以后、M01～M08、正式状态机、结算、存档实现、广告、模拟器、正式数值与内容。

## 2. 工程结构

```
packages/game-config/
  package.json            # @idle-fishing/game-config（依赖 @idle-fishing/contracts）
  tsconfig.json
  src/
    index.ts              # 统一导出
    util.ts               # ID/Nat/Signed、JSON Pointer、稳定排序、深拷贝/冻结
    canonical.ts          # 规范 JSON、UTF-8、SHA-256 组合工具
    sha256.ts             # 纯 TS SHA-256（无平台 API）
    strict-json.ts        # JSON_TEXT 重复键检测解析器
    schema.ts             # GameConfig / ConfigManifest 运行时 Schema
    manifest.ts           # 22 集合摘要、contentHash、版本/遗留映射
    semantics.ts          # CFG01～CFG10
    config-api.ts         # inspect/validate 统一流程与快照
    version-resolver.ts   # ConfigVersionResolver
```

依赖方向：`game-config → contracts`（仅类型），不依赖 game-core/application/Cocos/wx/Node IO。SHA-256 与规范 JSON 在 game-config 内实现，因为模块方向禁止依赖 game-core 的 S0 Spike 工具。

## 3. 校验流水线（inspect 与 validate 共用）

1. **原始输入解析**：`JSON_TEXT` 使用 `parseStrictJson`，在构建对象前拒绝重复键并给出 JSON Pointer；对象使用 null prototype 防原型污染。`PARSED_PACK` 直接读取 `{manifest, config}`。
2. **结构 Schema**：`manifestSchema` 与 `gameConfigSchema`——必填完整、拒绝未知字段、判别联合（Condition/Reward/Modifier/EventDef/ItemRef）、字典键合法、Nat/Signed/ID/毫秒/比例/倍率范围；不做任何隐式默认。
3. **清单与摘要**：仅在结构合法时检查——版本三元组逐字段一致、`experiment` 一致、`enabledFeatures` 白名单、22 集合完整/无重复/UTF-16 升序/计数与摘要、`contentHash` 双侧一致、`legacyRulesetVersion` 显式映射、支持的 `schemaVersion`。
4. **语义 CFG01～CFG10**：ID/外键、初始生态、重量档与体色、时间/物理、条件图与预算、天气/日相/事件、商店与扩容链、离线/广告、经济、鱼缸/成就/保底。
5. **使用场景**：`RELEASE` 拒绝实验包（当前包与 resolver 中历史包）；非发布场景接受实验包并产生 `CFG_WARN_EXPERIMENT_PACK` WARNING。
6. **输出**：`inspect` 返回排序后的 issues；`validate` 有 ERROR 时返回 `CONFIG_INVALID` + 完整 issues、不产生快照；仅 WARNING 时返回深层冻结快照（与原始输入不共享引用）。

诊断排序：`path`（UTF-16）→ `code` → `message`；路径为 JSON Pointer（`~0`/`~1` 转义）；`severity` 仅 ERROR/WARNING。

## 4. 22 集合与内容哈希

- 集合键固定 22 个，`manifest.collections` 必须按 UTF-16 升序排列且覆盖全部集合。
- `rules` 切片 = `{attributes, admission, timing, probability, capture, growth, economy, offline, ads, persistence, inventory}`，`count=1`；`world`、`initial` 各 `count=1`；其余 19 个字典集合 `count=对象自有键数`。
- 每集合摘要 = 规范 JSON 的 UTF-8 SHA-256（小写 64 hex）。
- `contentHash = sha256(utf8(canonical({manifest−contentHash, config−contentHash})))`，要求 `manifest.contentHash === config.contentHash === computed`。
- 规范 JSON：对象键 UTF-16 递归排序、数组保序、无 NaN/Infinity/undefined/-0、超 2^53 整数必须为 Nat 字符串。

## 5. 使用场景与版本解析

- `AUTOMATED_TEST` / `SIMULATOR` / `DEVELOPMENT`：允许显式 `experiment=true`；正式包同样可加载；四场景共享同一套玩法硬约束。
- `RELEASE`：当前包及 resolver 中注册的全部历史包都不得为实验包。
- `ConfigVersionResolver`：只接收已通过 `validate` 的 `ValidatedConfigPack`；`get(version)` 精确三元组，缺失返回 `undefined`（不回退 `current()`）；同三元组不同 `contentHash` 拒绝注册；`getManifest(version?)` 返回只读清单。
- 业务日时区固定 `480`（UTC+8），任何其他值报 `CFG08_TIMEZONE`。

## 6. CFG 规则实现概要

详细对应见 `CONFIG_RULE_MAPPING.md`。要点：

- **CFG01**：字典键=对象 id；全量外键（初始配置、位置/种群/地区/环境/天气/事件/奖励/商店/扩容链/鱼缸）；普通竿 luck=0；特殊竿不得进入普通商店；条件引用按类型校验。
- **CFG02**：唯一 FREE 饵且参考价 0；初始地区/位置可达且免费；初始竿线饵存在；起始池存在可用免费饵捕获的普通鱼；启用位置无永久空池（天气型空池允许）。
- **CFG03**：六档连续闭区间覆盖物种重量范围、端点可达（α>0）、参考重量正；普通色唯一、正权、价 1、XP 0；颜色/重量/饵偏好/环境/事件倍率非负（乘法语义下显式 0 不会被复活）。
- **CFG04**：四阶段时长边界、等待无量纲工作必须为 0、prepareMs 正、三角均值 1、速率上限、节点比例排序、曲线 x 严格递增、空池超时不超过等待硬上限。
- **CFG05**：条件深度 ≤32/节点 ≤1024、地区解锁环、装备奖励转换环、条件引用、特殊竿商店/广告依赖。
- **CFG06**：日相 0—1440 无缝、天气状态正权与正时长、事件周期/时长正、事件区域作用域。
- **CFG07**：商品唯一价、消耗饵标价=参考价、仓库/槽位单一链与容量严格递增、初始扩容为链根。
- **CFG08**：离线首档 8h、末档 24h、等级升序、广告加速≥1、扩展不超剩余额度、高级饵共享日组 limit=1、免费饵不广告、时区 480。
- **CFG09**：重置初始>0、cap≥initial、倍率安全整数≥2、成长参数范围、安全毫秒。
- **CFG10**：鱼缸空间曲线正且非减、鱼缸升级无环/不降级/同水体、成就阶段序、软保底仅发现/特殊竿目标。

## 7. 根构建配置变更（BE-001 为指定唯一责任方）

| 文件 | 变更 | 原因 |
|---|---|---|
| `package.json` | workspaces 增加 `packages/game-config`；新增 `typecheck:config`、`build:config`、`verify:be001` | 新包需要 workspace、独立构建/类型检查与 B 门禁脚本；`build`/`test`/`verify` 语义未变 |
| `package-lock.json` | 仅新增 game-config workspace 链接及其 contracts 依赖条目 | workspace 安装所需；未升级既有依赖 |
| `tsconfig.test.json` | include 增加 `packages/game-config/src` | 根类型检查覆盖新包 |

## 8. 已知假设与静态校验边界（详见表 ISSUE_REPORT）

- P0 特性白名单未由设计方发布；当前按“P0 不启用任何特性”处理，任意 `enabledFeatures` 均报 `FEATURE_UNSUPPORTED`。
- v0.2 历史 ruleset 版本标识未发布；`LEGACY_RULESET_TO_ENGINE` 仅含一条标注为夹具用途的占位映射，等待设计方补齐。
- `supported schemaVersion` 当前仅 `1`（设计未发布支持列表）。
- CFG04 “所有正常阶段在 maxActiveMs 内可完成”只能静态证明边界/正值关系；完整可完成性依赖 IF-002/003 的工作量模型。
- CFG06 同 stackGroup 运行期互斥无法仅凭配置静态证明；已校验周期/时长/作用域。
- 平衡、成功率、经济回本、稀有发现周期等属于 S3 数值门禁，本模块明确不声称已证明。

## 9. 交付与后续

- 报告目录：`reports/backend/BE-001/work-package-b/`（本报告、测试、问题、验收清单、BE-001 汇总、规则映射、证据清单）。
- 证据：`work-package-b/evidence/01…09-*.txt`。
- 未生成提交；由公司 LLM 冻结并推送，随后进入完整 BE-001 独立审核。
- 本报告不宣称 BE-001 整体验收通过。
