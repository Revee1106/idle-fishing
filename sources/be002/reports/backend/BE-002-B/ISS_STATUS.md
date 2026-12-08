# BE-002-B 问题整改现状（ISS-007 / ISS-008 / ISS-009）

三项均保持 **OPEN**；本轮完成生产整改中对应 G1 门禁的部分，不自行关闭。

## ISS-007（分辨率阈值精确反例）

- 本轮已实施：
  - `checkCfg03` 改用 B-D01 认证器（`span.ts`）：真实 binary64 解码 + 有理快速判定 + BigInt 定点 atanh 区间，等号接受，`UNRESOLVED` fail-closed。
  - 真实 RELEASE 配置入口：n=2 `6243314768165359` 拒绝（`CFG03_RESOLUTION@/config/species/species.carp/bands/5/shapeAlpha`），左右邻点接受/拒绝与冻结判定一致（`rework02-invariants` X01）。
  - 独立 4602 点 oracle 逐点回归通过（`span-certification.test.ts`）。
- 剩余关闭条件：真实配置对精确反例实际拒绝 ✔（已于本轮配置层验证）；独立参考全符 ✔（4602）；发行前复验仍待独立审核与负责人按台账确认。

## ISS-008（理论逆 CDF 跨度判据的跨运行时核验）

- 本轮已实施：
  - 理论判据保留并以认证器实现；配置合法性只由理论跨度裁决，旧浮点命中末桶仅作诊断（R2-N05 注释已修订）。
  - B-D05 验收资产：58 条向量（6 RNG + 52 抽样）、12 条独立精确黄金、v2 诊断/最终层比较器与硬门禁；正式生产 RNG 6/6 逐位；`alpha=1` 7/7 精确、12/12 黄金通过（Node v24.20.0）。
  - 测试侧方案 C 候选验证实现已交付并明确标注；生产 M05 未实现。
- 剩余关闭条件：M05 正式重量抽样（G2-01 `NOT_RUN`）；Cocos Web / 微信 Android / iOS 目标端 58+12 门禁（G3-01 `NOT_RUN`）；非线性 `alpha!=1` 最终差异在目标端逐一裁决（G3-02）；完整回归与性能证据。
- 状态：**OPEN**。

## ISS-009（maxFightBaseMs 物理必败路径与节点时间模型）

- 本轮已实施：
  - `maxFightBaseBound` 采用方案 A：删除工作上界路径的 `physicsOk` 排除，物理必败但可达的鱼计入完整工作；保留结构性筛选、`TEMP_POPULATION`、永久不可满足排除与三值 `unknown` 保守保留；错误注释已移除，替换为与 doc 16 §7 / doc 18 §5 一致的说明。
  - R2-N07 预期按已批准设计修订：`overloaded` 由 `ok:true` 改为 `CFG04_STAGE_WORK@/config/timing/fight`（`over-time`），`dead` 通过、`live` 超界拒绝不变；真实 RELEASE 前后对照证据见 `EVIDENCE/configapi-before-after.json`。
- 剩余关闭条件：正式节点模型、首失败提前结束与事务证据（M06/FSM，G2-02 `NOT_RUN`）；独立审查按台账确认。
- 状态：**OPEN**。

## 本轮未触碰的问题边界

- 未扩大至 ISS-006；未启动 BE-002-C、FE-002、B-D07；未宣布 BE-002 / IF-002 整体通过。
- 未修改 doc 15–21、公共契约、正式数值或内容。
