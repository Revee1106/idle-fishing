# BE-001-R2 最终独立复验

**REWORK。** 工作包 A 保持 R1 PASS；工作包 B 有 8 项原问题仍开放，9 项在原整改范围内关闭。建议负责人退回 B 包集中整改，暂缓 BE-002。

固定候选 `0e21bdf934c0ac74e6d93934496405bbf4d9970b`，唯一父提交 `9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3`。 审核日 2026-11-30。独立 detached HEAD 工作区 E:/idle-fishing-r2-be001。契约交接 250f377f9df3ce8d1a4312f097268a51f61965ec，设计 94a306f2f1e1a4a8ae4d6b6e881a1c62dba44f26，R1 证据归档 e09d3d4de33b9154d63f5b2c3db40c374d2fe8ee。

九条工程命令全部退出 0。BE-001 78/78，S0 82/82，契约 172/172，原场景适配后 48/48；7 项适配均接受。这些结果可复现。增量测试仍检出注册表引用泄漏、Schema 执行偏差、初始生态和条件错误、整数抽样端点、数值域、工时上限、悬空引用与诊断路径问题。低层 legacy 注入入口另见静态与导出核验。

|编号|优先级|关联|发现|
|---|---|---|---|
|R2-N01|P1|D01|注册并激活 A，将 register 返回对象的 config 字段指向已独立验证的 B。current().version 随即从 cfg.v0.3.0 变为 cfg.other；调用方没有激活 B。|
|R2-N02|P1|D05|initial 多一个字符串字段 toLocaleString。Python Draft202012Validator 拒绝；候选 validateGameConfigShape 返回空诊断。其 properties[key] 会读到继承属性。|
|R2-N03|P1|D07|初始竿要求 POSITION_DISCOVERED(initial.positionId)，RELEASE 校验成功。初始选中位置被当作已发现。|
|R2-N04|P1|D07|唯一种群 eligibility=NOT(ALL([])) 恒假，整个配置获准。可捕获性循环只验证数值和物理条件。|
|R2-N05|P1|D08|n=11，alpha=1073097225628430，100 位精度尾区间约 8.88178419700126e-17，小于 2^-53。候选接受；最大离散 U 的索引仅为 9，末克要求 10。|
|R2-N06|P1|D08|activityBounds={min:-2,max:-1} 有序但全负，RELEASE 接受。任何正活动经 clamp 后均为负数。|
|R2-N07|P1|D09|单独设置 cast.minWorkMs=maxWorkMs=5001，maxActiveMs=5000。RELEASE 接受。按冻结单位，正常速度需 5001ms。|
|R2-N08|P1|D10|临时种群的内嵌钓位、种类、环境均有效，只将 modifier.regionId 设为 region.absent，RELEASE 接受。|
|R2-N09|P2|D17|输入壳增加键 a~/b，期望 /a~0~1b，inspect 实际返回 /a~/b。|
|R2-N10|P2|D04|公开入口 index.ts 再导出 runConfigValidation；该函数允许 RELEASE，并将调用者提供的 legacyLookup 传给 manifest 一致性校验。正式 validate 和 register 的对照仍正确拒绝实验映射。|

详见 [源码增量与复现](CODE_REVIEW.md)、[关闭矩阵](DEFECT_CLOSURE_VERIFICATION.md)、[逐项验收](ACCEPTANCE_CHECKLIST.md)、[探针适配](PROBE_ADAPTATION_REVIEW.md) 和 [独立测试](TEST_VERIFICATION.md)。本轮未发现需要先修改冻结业务契约的冲突。

整改后以新候选重跑工程回归、48 场景和本轮最小反例；特别检查分辨率阈值两侧、注册首次/重复返回、完整错误路径及正式与测试入口边界。
