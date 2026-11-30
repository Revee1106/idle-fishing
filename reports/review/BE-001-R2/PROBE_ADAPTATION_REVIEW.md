# 原始 48 项探针与 7 项适配

逐段差异保存于 evidence/adaptation.diff。共同夹具、独立规范化、封包摘要算法及其余 41 个场景主体保持原样。共享 probeSemantic 新增可选 requiredCode，默认 null 保持旧判断；仅 CFG03-05 指定该参数。其他变化是根路径、所需导入及输出文件名。原脚本单靠退出码无法证明 48 项均成功，本轮核对结果 JSON 中的 ID 集、唯一性与状态。

既有局限：公共辅助函数在多数反例只断言拒绝，CFG03-08 原判断甚至允许完全缺少诊断。本轮另对 32 个语义反例锁定具体 code 和完整 path，并复核 PASS 场景，见 evidence/semantic-diagnostics.json。未发现其余 41 项因适配而弱化。

|场景|R1|R2|适配裁决与理由|
|---|---|---|---|
|AUD-CANON-01|PASS|PASS|原断言保留|
|AUD-BUG-01|DEFECT|PASS|原断言保留|
|AUD-BUG-02|DEFECT|PASS|ACCEPTED · 空槽无法生成合法摘要，分别要求序列化抛错及结构诊断 SCHEMA_SPARSE，避免仅因摘要失败而通过。|
|AUD-BUG-03|DEFECT|PASS|原断言保留|
|AUD-BUG-04|DEFECT|PASS|原断言保留|
|AUD-JSON-01|PASS|PASS|原断言保留|
|AUD-ID-01|DEFECT|PASS|原断言保留|
|AUD-VER-01|DEFECT|PASS|ACCEPTED · 在两条路径显式激活新版，原历史注册及幂等重注册断言保留。|
|AUD-VER-02|DEFECT|PASS|原断言保留|
|AUD-VER-03|DEFECT|PASS|ACCEPTED · 保留原含分隔符输入的拒绝，并增加两个合法三元组精确查询。结构化函数由 R01-VER 单测另行核对。|
|AUD-LEG-01|DEFECT|PASS|原断言保留|
|AUD-LEG-02|DEFECT|PASS|ACCEPTED · 移除可变 Map 后检查导出缺失和正式 RELEASE 拒绝，两者都必须成立；低层校验入口另见 N10。|
|AUD-CFG01-01|DEFECT|PASS|原断言保留|
|AUD-CFG01-02|DEFECT|PASS|原断言保留|
|AUD-CFG01-03|DEFECT|PASS|ACCEPTED · 普通鱼线无特殊竿保底资格，实际命中目标字段 REF_MISSING。|
|AUD-CFG02-01|DEFECT|PASS|原断言保留|
|AUD-CFG02-02|DEFECT|PASS|原断言保留|
|AUD-CFG02-03|DEFECT|PASS|原断言保留|
|AUD-CFG02-04|DEFECT|PASS|原断言保留|
|AUD-CFG02-05|DEFECT|PASS|原断言保留|
|AUD-CFG02-06|DEFECT|PASS|原断言保留|
|AUD-CFG02-07|DEFECT|PASS|原断言保留|
|AUD-CFG02-08|DEFECT|PASS|原断言保留|
|AUD-CFG03-01|DEFECT|PASS|原断言保留|
|AUD-CFG03-02|DEFECT|PASS|原断言保留|
|AUD-CFG03-03|DEFECT|PASS|原断言保留|
|AUD-CFG03-04|DEFECT|PASS|原断言保留|
|AUD-CFG03-05|DEFECT|PASS|ACCEPTED · 11 克、alpha=1000 合法；9e15 正确触发指定 shapeAlpha 的 CFG03_RESOLUTION。阈值附近另见 N05。|
|AUD-CFG03-06|DEFECT|PASS|原断言保留|
|AUD-CFG03-07|DEFECT|PASS|原断言保留|
|AUD-CFG03-08|DEFECT|PASS|原断言保留|
|AUD-CFG04-01|DEFECT|PASS|原断言保留|
|AUD-CFG04-02|PASS|PASS|原断言保留|
|AUD-CFG04-03|DEFECT|PASS|原断言保留|
|AUD-CFG04-04|DEFECT|PASS|原断言保留|
|AUD-CFG04-05|DEFECT|PASS|原断言保留|
|AUD-CFG05-01|DEFECT|PASS|原断言保留|
|AUD-CFG05-02|DEFECT|PASS|原断言保留|
|AUD-CFG06-01|DEFECT|PASS|原断言保留|
|AUD-CFG07-01|DEFECT|PASS|原断言保留|
|AUD-CFG07-02|DEFECT|PASS|原断言保留|
|AUD-CFG08-01|DEFECT|PASS|原断言保留|
|AUD-CFG08-02|DEFECT|PASS|ACCEPTED · 倍率 1 合法，完整有效配置获准。|
|AUD-CFG09-01|DEFECT|PASS|原断言保留|
|AUD-CFG09-02|DEFECT|PASS|原断言保留|
|AUD-CFG10-01|DEFECT|PASS|原断言保留|
|AUD-CFG10-02|DEFECT|PASS|原断言保留|
|AUD-SNAP-01|PASS|PASS|原断言保留|
