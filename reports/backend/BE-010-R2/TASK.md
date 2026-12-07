# BE-010-R2 · 持久化终态回归修复与最终开发验收

- 工作区：`E:\idle-fishing-backend`
- 分支：`dev/be-010`（仅本分支提交，未合并 `main`，未创建 tag，未启动 BE-011）
- R2 整改起点：`1773b9ad3f70d0d307b724ad2e4adda63eb5af72`
- 原 BE-010 实现候选：`3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d`
- Phase 0 设计冻结：`24e38e9e5f478dff8b07b26bc9c46b74153a645e`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`
- 最终状态：**BE-010_R2_READY_FOR_REVIEW**
- 执行前核实：本地与 `origin/dev/be-010` 均位于 `1773b9a`，工作树干净；六个基线 SHA 均存在且类型为 commit。

## 1. 范围

本轮不重开 PRE 设计，不重构广告主体架构，不调整已批准产品规则（D-01～D-19 与 R2 附加约束保持有效）。

包含：

- R2-01：广告终态保持与相邻事务校验（BE10-R1-PRECHECK-01）。
- R2-02：真实三槽写入故障与成功证据恢复（PRECHECK-04、M4、R1-ISS-01）。
- R2-03：生命周期中间窗口与时间证据绑定（PRECHECK-02、R1-ISS-02）。
- R2-04：广告恢复与真实版本切换（PRECHECK-03、M7、TG、R1-ISS-03）。
- R2-05：GOLD 窗口、跨日、SPEED/EXTENSION 边界（R1-ISS-04/05、AD-T06）。
- R2-06：复杂奖励级联与流水容量矩阵（R1-ISS-06、RC、TV）。
- R2-07：看门狗与队列外启动剩余边界。
- 原候选红绿证据、完整历史回归与关闭矩阵。

## 2. 保护边界

未修改：前端/FE-003、公共契约、`schemaVersion/engineVersion`、正式经济配置、BE-009 三槽协议、其他冻结分支与历史证据。未改变 D-03、D-05、D-17、D-18。

## 3. 交付

见本目录：`IMPLEMENTATION_REPORT.md`、`ISSUE_CLOSURE_MATRIX.md`、`AD_TERMINAL_CONTINUITY_REPORT.md`、
`AD_FAULT_RECOVERY_REPORT.md`、`TIME_LIFECYCLE_AND_WATCHDOG_REPORT.md`、
`VERSION_AND_REWARD_REGRESSION_REPORT.md`、`ACCEPTANCE_MATRIX.md`、`TEST_REPORT.md`、
`ISSUE_REPORT.md`、`PROGRESS.md`、`EVIDENCE_MANIFEST.md`、`evidence/`。
