# S1-GATE-01 问题与债务报告（ISSUE_REPORT）

本报告不新增业务缺陷，不核销任何已裁决技术债务。完整字段见 `ISSUES.md` 与 `docs/interfaces/21-S1第一批设计补充与技术债务.md`。

## 1. 本轮未发现新增阻塞问题

联合合并无冲突；联合构建、19 条工程命令、BE/FE 定点回归全部通过。未发现新增阻塞契约违例或需要设计裁决的新冲突。

## 2. 技术债务台账（保留，不核销）

| 编号 | 事项 | 状态 | 承接 |
|---|---|---|---|
| ISS-005 | 正式内容配置与长期数值模拟 | OPEN | S3 / IF-002 |
| ISS-006 | 非初始钓位全装备物理可捕获性 | DEFERRED | IF-002+/S3 |
| ISS-007 | **n=2、alpha=6243314768165359：精确 false / double true** 的实际误判 | DEFERRED_TO_IF002 | IF-002，正式发行前关闭 |
| ISS-008 | 理论逆 CDF 跨度判据（alpha=858477780502745 仍拒绝） | OPEN | IF-002 |
| ISS-009 | `maxFightBaseMs` 物理必败路径与节点时间模型、注释修正 | DEFERRED | IF-002 |
| ISS-010 | 初始化销毁时序文档与实现差异 | ACCEPTED_OBSERVATION | 文档修正 |
| ISS-011 | FE 行数统计误差（实际 +1171/−256） | ACCEPTED_OBSERVATION | 已归档 |
| ISS-012 | 旧 WebView 输入能力双缺失保守回退 | OPEN | 平台兼容验收 |
| ISS-013 | 真实 ApplicationApi 联调 | NOT_RUN | 联合环境 |
| ISS-014 | FE 微信真机 | NOT_RUN | 真机验收 |
| ISS-015 | 正式发行隔离与真机性能 | OPEN | 原门禁 |
| ISS-016 | 历史 CRLF 日志与 BE-R3 首字节适配记录 | ACCEPTED_OBSERVATION | 保留原字节 |
| ISS-017 | `SCHEMA_ONEOF` 重复三元分支 | OPEN（低） | 后续清理 |
| ISS-018 | 单克重量区间无法由合法内容构造 | OPEN（内容阶段复核） | 内容阶段 |
| ISS-019 | 已知判别值但其余 const 不匹配时诊断粒度 | ACCEPTED_OBSERVATION | 既有风格 |
| ISS-020 | BE-R3 归档脚本首字节缺失 | ACCEPTED_OBSERVATION | 归档流程改进 |

## 3. 重点事项确认

- **ISS-007 未被本轮通过核销**：联合回归的 Decimal 34/34 仍不包含 `n=2, alpha=6243314768165359`；IF-002 必须纳入该精确反例，且不得仅测试两个相邻数值。
- **ISS-008**：`alpha=858477780502745` 仍按理论跨度拒绝，冻结抽样公式未改。
- **ISS-009**：本次集成未修改 `maxFightBaseMs` 实现或其注释。
- 既有 ISS-001（T09 广告 BLOCKED）、ISS-002（内存预算未冻结）、ISS-003（正式规则/多档性能重测）、ISS-004（首次建档丢失数据不保证恢复）原文保持。

## 4. 未验事项

| 边界 | 状态 | 说明 |
|---|---|---|
| 真实后端 ApplicationApi 联调 | NOT_RUN | 本次仅受控 API |
| FE-001 微信真机 | NOT_RUN | 仅静态构建审计 10/10 |
| T09 真实广告 | BLOCKED | 负责人批准延后 |
| 正式发行隔离 | 原门禁 | 未执行 |
| 真机内存/多档机型性能 | 原门禁 | 未冻结 |
| 正式内容与长期模拟 | 未完成 | S3/IF-002 |

## 5. 观察项

1. FE 机械验证目录存在既有 `default-s0.png` 跟踪差异；未复制进联合候选，也未清理原工作区。
2. 联合分支的 `reports/integration/S1-GATE-01/` 为本次新增；历史开发与审核证据保持不变。
3. 联合测试中 `verify:contracts` 因 BE 合并后定义包含 `test:be001`，其 137/137 与 `test:be001` 为同一测试集的独立留证，非数量变化。
