# 增量源码审查

证据均位于本目录 evidence/。运行方式见 TEST_VERIFICATION。文件路径以候选根为基准。每项均为 IMPLEMENTATION_DEFECT；P1 阻塞工作包 B，P2 影响 D04/D17 的完整关闭。

## R2-N01 · P1 · D01

位置 `packages/game-config/src/version-resolver.ts:69`。依据为文档16 版本三元组及不可变快照。

复现或证据 `registration-return-alias`。注册并激活 A，将 register 返回对象的 config 字段指向已独立验证的 B。current().version 随即从 cfg.v0.3.0 变为 cfg.other；调用方没有激活 B。

影响与整改建议：历史版本查询与当前版本可以返回错误内容。冻结内部包装或返回与注册表隔离的包装，覆盖首次和幂等注册。

## R2-N02 · P1 · D05

位置 `packages/game-config/src/json-schema.ts:207`。依据为BE-001 工作包 B，固定对象 additionalProperties:false。

复现或证据 `schema-comparison.json / branch-field`。initial 多一个字符串字段 toLocaleString。Python Draft202012Validator 拒绝；候选 validateGameConfigShape 返回空诊断。其 properties[key] 会读到继承属性。

影响与整改建议：结构校验与发布的 Schema 不一致。仅把自有属性视为已声明，并对固定对象和 Dict 分别回归。

## R2-N03 · P1 · D07

位置 `packages/game-config/src/semantics.ts:743`。依据为文档18 §1，普通钓位准入，初始发现记录为空。

复现或证据 `discovery-initial`。初始竿要求 POSITION_DISCOVERED(initial.positionId)，RELEASE 校验成功。初始选中位置被当作已发现。

影响与整改建议：初始玩家可能无法用竿。按初始化状态计算已发现记录，增加已选中但未发现的用例。

## R2-N04 · P1 · D07

位置 `packages/game-config/src/semantics.ts:838`。依据为文档16 CFG02、M04；初始位置至少一种客观可捕获普通鱼。

复现或证据 `never-eligible`。唯一种群 eligibility=NOT(ALL([])) 恒假，整个配置获准。可捕获性循环只验证数值和物理条件。

影响与整改建议：可发布永久空池。静态排除可证明恒假的种群，保留可恢复天气空池。

## R2-N05 · P1 · D08

位置 `packages/game-config/src/semantics.ts:893`。依据为文档16 §6，每个整数区间跨度至少 2^-53。

复现或证据 `mass-tail-075`。n=11，alpha=1073097225628430，100 位精度尾区间约 8.88178419700126e-17，小于 2^-53。候选接受；最大离散 U 的索引仅为 9，末克要求 10。

影响与整改建议：无法兑现整克端点可达性。采用稳定的对数域或等价比较；将阈值两侧与最大 U 纳入回归。

## R2-N06 · P1 · D08

位置 `packages/game-config/src/semantics.ts:905`。依据为文档16 M03/M04 与 CFG03，非零活动度用于正等待速率。

复现或证据 `negative-bounds`。activityBounds={min:-2,max:-1} 有序但全负，RELEASE 接受。任何正活动经 clamp 后均为负数。

影响与整改建议：等待均值失去正数前提。按各字段的定义域验证边界并保留合法显式零。

## R2-N07 · P1 · D09

位置 `packages/game-config/src/semantics.ts:1078`。依据为文档16 §4，非等待阶段须在正常速度 maxActiveMs 内完成。

复现或证据 `cast-work`。单独设置 cast.minWorkMs=maxWorkMs=5001，maxActiveMs=5000。RELEASE 接受。按冻结单位，正常速度需 5001ms。

影响与整改建议：抛竿不能在硬上限内完成。校验可证明的工作下界与硬时限，补充等号和超出 1ms 的对照。

## R2-N08 · P1 · D10

位置 `packages/game-config/src/semantics.ts:628`。依据为文档16 CFG01/05，TEMP_POPULATION 与区域引用。

复现或证据 `temp-region`。临时种群的内嵌钓位、种类、环境均有效，只将 modifier.regionId 设为 region.absent，RELEASE 接受。

影响与整改建议：事件修饰符关联不存在的地区。校验外层 regionId，另保留内嵌种群检查。

## R2-N09 · P2 · D17

位置 `packages/game-config/src/config-api.ts:57`。依据为文档16 Schema 诊断采用 JSON Pointer。

复现或证据 `raw-pointer`。输入壳增加键 a~/b，期望 /a~0~1b，inspect 实际返回 /a~/b。

影响与整改建议：工具无法用诊断定位原字段。复用 pointer 构造该路径，分别验证 inspect 与 validate。

## R2-N10 · P2 · D04

位置 `packages/game-config/src/config-api.ts:119`。依据为DI-01，夹具映射仅允许隔离的非 RELEASE 测试入口。

复现或证据 `mapping-surface.json`。公开入口 index.ts 再导出 runConfigValidation；该函数允许 RELEASE，并将调用者提供的 legacyLookup 传给 manifest 一致性校验。正式 validate 和 register 的对照仍正确拒绝实验映射。

影响与整改建议：公共低层校验入口和正式接口可给出不同映射判断。收回带注入选项的公开接口或在底层按 usage 强制约束。

## 文件与影响面

检查了 util（输入形状、转义、排序）、canonical（规范字节与空槽）、manifest（摘要/版本/正式映射）、schema/json-schema（声明和执行器）、config-api（两种输入和发布）、version-resolver（注册/激活/查询）、semantics（CFG01–10）及 index（对外导出）。测试差异包括增加可复用饵夹具，将广告键改为真实 baitId，版本查询改为值等价、显式激活，并把 legacy 断言按 usage 拆开。新增 rework01-regressions 真实运行。未发现删除正确测试来迎合实现的证据；未覆盖的边界见各反例。

R2-N10 属于低层导出/API 隔离问题。正式 register 只调用 validateConfig；它未传入映射。源代码 config-api.ts 的 runConfigValidation 接受 ValidationOptions，包入口 index.ts 对该模块作星号导出。mapping-surface.json 验证真实发布入口存在该函数，标准入口对相同 legacy 标识给出 LEGACY_RULESET_UNMAPPED。
