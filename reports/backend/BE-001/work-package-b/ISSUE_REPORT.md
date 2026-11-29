# BE-001 工作包 B 问题报告（ISSUE_REPORT）

- 日期：2026-11-29
- 范围：BE-001 工作包 B（正式配置校验器）
- 状态：`OPEN` 待设计/负责人确认；`BLOCKED` 缺少必要外部输入；`INFO` 已记录，不阻塞本轮实现

## 汇总

| 编号 | 摘要 | 影响 | 状态 |
|---|---|---|---|
| BE001-B-ISS-01 | P0 `enabledFeatures` 白名单未发布 | 任何特性开关当前均被拒绝 | OPEN |
| BE001-B-ISS-02 | 历史 ruleset 版本标识未发布 | 遗留映射表仅有夹具占位条目 | OPEN |
| BE001-B-ISS-03 | 支持的 `schemaVersion` 列表未发布 | 目前仅接受 `1` | OPEN |
| BE001-B-ISS-04 | CFG04 “阶段可在 maxActiveMs 完成”无法完全静态证明 | 仅校验边界/正值/曲线；完整证明依赖 IF-002/003 | INFO |
| BE001-B-ISS-05 | CFG05 条件按节点类型的白名单未成文 | 已校验预算/存在性/环；节点域限制依赖设计细化 | INFO |
| BE001-B-ISS-06 | CFG06 同 stackGroup 运行期互斥非静态属性 | 已校验周期/时长/作用域 | INFO |
| BE001-B-ISS-07 | CFG07 “永久装备数量 1”无 quantity 字段 | 按“每个永久物品唯一有效 offer”解释并校验 | INFO |
| BE001-B-ISS-08 | 根共享构建配置/锁文件在工作包 B 再次修改 | 由 BE-001 唯一责任方执行；A 旧哈希不适用于 B 后状态（任务书允许） | INFO |
| BE001-B-ISS-09 | 最终候选提交与推送未生成 | 由公司 LLM 执行 | OPEN |
| BE001-B-ISS-10 | 行尾约定 | 新增文件统一 LF；证据清单使用 LF 规范化哈希 | INFO |

## 明细

### BE001-B-ISS-01 P0 特性白名单缺失

- 描述：doc 16 §10.2 要求 `enabledFeatures` 仅允许当前引擎白名单特性并拒绝 P1/P2，但设计未发布具体特性 ID。
- 处理：采用保守规则——P0 不启用任何特性，`P0_ENABLED_FEATURES = []`，任何特性 ID 报 `FEATURE_UNSUPPORTED`。
- 影响：若后续设计发布 P0 特性清单，需要更新白名单常量与对应测试；不影响当前正式包（当前包不使用特性开关）。
- 状态：OPEN（待设计方给出清单）。

### BE001-B-ISS-02 历史 ruleset 标识缺失

- 描述：`legacyRulesetVersion` 需静态精确映射到 `engineVersion`，但 v0.2 文档未发布历史版本 ID。
- 处理：实现显式 `LEGACY_RULESET_TO_ENGINE` 表（机制完整），当前仅含 `legacy.ruleset.v0.2 → engine.v0.3` 一条明确标注为夹具用途的条目；未映射/错配一律拒绝。
- 影响：真实历史包导入前需设计方补齐映射表内容；机制本身已验收。
- 状态：OPEN（待设计方提供映射）。

### BE001-B-ISS-03 支持的 schemaVersion 列表缺失

- 描述：契约只给 `schemaVersion: number`，未声明当前引擎支持的版本集合。
- 处理：`SUPPORTED_SCHEMA_VERSIONS = [1]`，未知版本报 `VERSION_UNSUPPORTED`，resolver 亦不解析。
- 状态：OPEN（待设计方确认）。

### BE001-B-ISS-04 CFG04 可完成性

- 描述：静态可证明的包括 `minRealMs <= maxActiveMs`、`maxActiveMs > 0`、`minWorkMs <= maxWorkMs`、等待工作必须为 0、曲线单调、节点比例有序；完整“所有允许基础工作可在 maxActiveMs 内完成”需要 IF-002/003 的工作量/速率模型。
- 处理：文档与测试均只声明静态部分；未虚称完整证明。
- 状态：INFO。

### BE001-B-ISS-05 CFG05 条件域限制

- 描述：doc 16 要求条件“按节点类型限制可用域”（如环境事件不得使用个人保底）。当前通过联合 Schema 已使 ENVIRONMENT 事件不具备 luck/pity 字段，并通过引用/预算/环校验；更细的逐节点条件白名单需设计细化。
- 状态：INFO。

### BE001-B-ISS-06 CFG06 同组互斥

- 描述：同 `stackGroup` 运行期最多 1 个 active 是状态机行为，配置层只能校验周期、时长与作用域。
- 状态：INFO。

### BE001-B-ISS-07 永久装备数量

- 描述：契约的 `ShopOffer` 没有数量字段；实现将“永久装备数量只能 1”解释为“同一永久物品在给定范围只能有一条有效 offer”，与消耗饵可重复报价区分。
- 状态：INFO（解释记录，供审核确认）。

### BE001-B-ISS-08 根配置变更

- 描述：B 轮新增 `packages/game-config` workspace、脚本与 `tsconfig.test.json` include，锁文件仅新增 workspace 链接。
- 说明：任务书允许本轮作为唯一责任方修改；工作包 A 的旧根配置哈希不再适用于 B 后状态（任务书明确允许）。
- 状态：INFO。

### BE001-B-ISS-09 提交与推送

- 描述：按任务书不自行 commit/push；由公司 LLM 冻结候选并推送，然后进入完整 BE-001 独立审核。
- 状态：OPEN。

### BE001-B-ISS-10 行尾

- 描述：新源码/报告/证据统一 LF；证据清单以 LF 规范化内容计算哈希，避免工作区行尾差异影响复核。
- 状态：INFO。
