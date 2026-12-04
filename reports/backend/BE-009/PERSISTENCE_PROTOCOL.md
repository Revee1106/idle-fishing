# 存档协议与 S0 继承

同一文件命名空间由 `FilePort` 和同一存储域的独占锁一起界定。三槽为 `save_slot_0.json`、`save_slot_1.json`、`save_slot_2.json`，世代、历史和事务分别使用 `save_generation.json`、`save_history_meta.json`、`save_tx_state.json`。元数据哈希含文件用途、域及记录正文。槽校验采用冻结数组字段序和纯 TS 规范 JSON、UTF-8、SHA-256。物理 revision 用 BigInt 比较，独立于业务 revision。

- 装载在锁内并行读取六个文件，按验证后的世代和确认历史分类。确认下限来自当前世代历史及可验证事务的此前物理版本。高槽不可读、低槽残留、未知最高版本、冲突同号都阻止静默回退。
- 写入先验证完整候选和相邻状态，核实写前标记后才覆盖候选槽，完整回读确认，再写历史并可靠清标。槽回读文本与已校验的规范文本做全量精确比较。
- 事务标记包含候选哈希、预期及目标 revision、槽位，并保留真实写验证要求。确认历史之前的完整候选由锁内认证内容确认。有既存有效档的显式恢复继续以另一槽写入原业务状态，形成真实零收益检查点。
- 损坏标记须经当前实例预览和结构化确认，比较全部原始证据。先写墓碑再清理，旧槽即使残留也受墓碑隔离，启新世代从 1 开始。

S0 的`SingleWriterSaveCoordinator` 的故障分类、确认下限、读取异常语义、确认凭证快照绑定和首提交流程以 REWORK-05～08 裁决及接口 19 §4 为依据。S0 的历史浏览器声称由其双 Chrome Profile 和 Astra 确认记录支持，证据见 `ISSUES.md`、`reports/integration/FE-000-R1-INTEGRATION-REWORK-08/TEST_REPORT.md` 及 `evidence/r8-isolated-race-profileA/B.json`。正式实现使用依赖方向内的通用文件/锁端口以及现有纯 TS 哈希原语。S0 的 IndexedDB 元数据接线、微信回退路径、实验槽载荷和客户端协调器保留其历史用途。本轮历史元数据和正式载荷属于新协议，未提供导入 S0 实验存档的迁移链。
