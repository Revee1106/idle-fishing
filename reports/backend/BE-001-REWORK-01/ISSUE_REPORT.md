# BE-001-REWORK-01 问题报告（ISSUE_REPORT）

- 日期：2026-11-29
- 范围：BE-001-REWORK-01 集中整改（工作包 B）
- 状态：`OPEN` 待设计/负责人确认；`BLOCKED` 缺外部输入/环境；`INFO` 已记录且不阻塞本轮

## 汇总

| 编号 | 摘要 | 影响 | 状态 |
|---|---|---|---|
| R01-ISS-01 | 正式历史 ruleset 映射表仍为空（设计未发布） | 真实旧档导入前需补充 | OPEN（设计） |
| R01-ISS-02 | P0 `enabledFeatures` 白名单仍为空（设计未发布） | 任何特性开关被拒绝 | OPEN（设计） |
| R01-ISS-03 | 支持的 `schemaVersion` 列表未发布（当前仅 1） | 未来结构版本需更新 | OPEN（设计） |
| R01-ISS-04 | 静态校验与 S3/IF-002+ 动态验证边界（DI-05） | 数值目标不静态证明 | OPEN（设计确认） |
| R01-ISS-05 | 正式内容包未就绪（DI-02） | 未跑正式 RELEASE 全量 | OPEN |
| R01-ISS-06 | Cocos/微信真机运行未测（DI-07） | 无平台运行证据 | BLOCKED（沿用） |
| R01-ISS-07 | 原审核 3 项预期与冻结设计冲突，已按裁决修正并记录 | 复审需确认替代断言 | INFO（待复审确认） |
| R01-ISS-08 | 本轮候选提交/推送未生成 | 由公司 LLM 执行 | OPEN |
| R01-ISS-09 | 证据按实际文件字节计算（新文件 LF） | 与工作包 A 的 CRLF 口径不同 | INFO |

## 明细

### R01-ISS-01 正式历史映射
- 正式表保持空；夹具映射仅通过 `validateConfigForTesting`（非 RELEASE）。需设计方发布受批准的历史版本标识后扩展。

### R01-ISS-02 P0 特性白名单
- 当前空表；任何 `enabledFeatures` 报 `FEATURE_UNSUPPORTED`。需设计方给出 P0 允许列表。

### R01-ISS-03 schemaVersion
- `SUPPORTED_SCHEMA_VERSIONS=[1]`；未知版本 `VERSION_UNSUPPORTED` 且 resolver 不解析。

### R01-ISS-04 静态/动态边界
- 已实现可静态证明的硬约束；`CFG04` 完整可完成性、`CFG06` 同组运行期互斥、长期经济/成功率等依赖 IF-002+/S3。未虚称已证明。

### R01-ISS-05 正式内容
- `config/rules`、`config/content` 未就绪；本轮使用合法测试夹具，不伪造正式数值。

### R01-ISS-06 平台运行
- 未运行 Cocos/微信真机；仅 Node + 严格 TypeScript 消费验证。`ISS-001/002/003/004` 状态不变。

### R01-ISS-07 审核预期修正（3 项）
1. `AUD-CFG01-03`：普通 `line.basic` 作为保底目标——冻结结构与负责人裁决仅允许 `isSpecial=true` 鱼竿；替代断言为拒绝。
2. `AUD-CFG08-02`：`ads.speedMultiplier=1`——负责人裁决合法；替代断言为通过。
3. `AUD-CFG03-05`：`shapeAlpha=1000`——按冻结公式 `w=a+floor((b-a+1)U^alpha)` 逆 CDF 最小跨度仍大于 `2^-53`，原预期基于不同公式；替代测试使用安全整数上限 `9e15`，断言 `CFG03_RESOLUTION` 拒绝。
- 另有 4 项调用路径/构造适配（BUG-02、VER-01、VER-03、LEG-02），不改变安全结论。详见 `DEFECT_CLOSURE_MATRIX.md`。

### R01-ISS-08 提交与推送
- 按要求未 commit/push；由公司 LLM 冻结整改候选后进入独立复验。

### R01-ISS-09 行尾
- 新源码/报告/证据统一 LF；证据清单按实际字节计算，可直接 `sha256sum -c`。未做全工作区行尾转换，未修改系统 Git 配置。

## 无缺陷遗留

- D01–D17 全部 CLOSED；无 OPEN/BLOCKED 实现缺陷。
