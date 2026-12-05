# BE-009-R6 任务登记

- 任务：BE-009-R6（对象身份完整性与兼容事务授权收口）
- 执行者：DeepSeek
- 状态：AUTHORIZED（本轮仅整改 R6-01 / R6-02 / R6-03）
- 工作区：`E:\idle-fishing-backend`
- 分支：`dev/be-009`
- 整改起点：`686c7da15ef7cdec9e02bf98862927c3760999d3`
- R4 对照：`22105606cc9fa717fa3cbd1b62b5e7db31d5a21a`
- 真实 R1 基线：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- BE-008 冻结基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- 独立复审结论：`BE-009_R5_REWORK_REQUIRED`

## 授权范围

1. **R6-01**：D04 采纳未分配流水 ID（`id == nextObjectSeq`），随后正式购饵重复流水 ID 失败。
2. **R6-02**：pending 恢复通过宽泛 `ledgerCompat` 例外删除本应保留的流水。
3. **R6-03**：普通提交接受无法归属的新坦克分配。

## 固定约束

- 先完成 `OBJECT_IDENTITY_AND_TRANSITION_SPEC.md`（含组合测试矩阵）再实施。
- 不修改正式业务规则、公共契约、版本、前端、正式配置及根构建配置。
- 优先修改 `packages/game-application/src/save-validation.ts`、`save-repository.ts` 及直接关联的解码/验证路径。
- 不重新设计 Worker 锁、删除授权、D02/D03、永久档案及已关闭问题。
- 保持 R5 的因果识别与精确流水保留规则。
- 完成后正常提交并推送 `dev/be-009`，核实本地与远端完整 SHA 一致，状态置为
  `BE-009_R6_READY_FOR_REVIEW` 或 `BE-009_R6_CONTRACT_BLOCKED`。

## 审核输入

完整读取 `E:\idle-fishing-review-output\BE-009-R5-REVIEW\` 的七份报告、关闭矩阵、
原始六项定点探针（`d04-watermark.test.mjs`、`pending-and-allocations.test.mjs`）及实际写盘证据，
并读取 R5 的 `TASK.md`、`DESIGN_DISPOSITION.md`、`LEDGER_INVARIANT_REPORT.md`、
`LEGACY_SAVE_COMPATIBILITY_REPORT.md`。历史证据原样保留，不修改 D02 旧断言。
