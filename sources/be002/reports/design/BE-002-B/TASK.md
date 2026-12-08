# BE-002-B-DESIGN 原任务书（重建版）

> **说明**：原任务书以对话消息形式下发，未保存在任何文件中。本文件根据执行过程中保留的任务要点重建，
> 覆盖目标、范围、交付物、禁止事项和最终回复格式。**§15 的 22 条自检项原文和 §9.7 的 26 条 B3 向量原文无法逐字恢复**，
> 下文按要点重建并已标注。恢复执行时如能取得原文，以原文为准，并按原文核对本文件。
> 本次暂停（2026-12-02 WIP 检查点）不改变原任务范围和验收标准。

## 1. 任务性质

- 项目：idle-fishing（纯客户端微信小游戏；TS 规则引擎由 Node 与 Cocos 共用）。
- 本轮只做设计与论证，**不得编写或修改生产代码**。
- 最终状态只能是 `READY_FOR_DESIGN_REVIEW` 或 `BLOCKED`。

## 2. 五个专项

| 编号 | 主题 | 关联问题 |
|---|---|---|
| B0-01 | `ratio` 下溢/上溢（FIX01 残留）：不得伪造 1，不得隐式返回 1 | FIX01 |
| B0-02 | `lerpCurve` 在 x 恰好落在控制点时的抵消误差 | FIX01 |
| B1 | 逆 CDF 跨度 ≥ 2^-53 的精确判定 | ISS-007 |
| B2 | 理论跨度与实际 U53 抽样（格点可达性）的关系 | ISS-008 |
| B3 | 物理失败路径与静态工作时间上界 | ISS-009 |

## 3. A/B 数值一致性（配置侧 vs 运行时侧）

1. `roundMicro` / `workFromMs` / `actionRateMicro` / `integrateWork`
2. `completionTimeMs` vs `requiredWorkMicro`
3. `checkStageWork` / `piecewiseYAt` / `maxPiecewiseYInRange`

## 4. 交付物（`reports/design/BE-002-B/`）

- `NUMERICAL_ANALYSIS.md`
- `ALGORITHM_PROPOSAL.md`
- `FIGHT_TIME_MODEL.md`
- `ACCEPTANCE_VECTORS.md`
- `DESIGN_DECISIONS_REQUIRED.md`
- `IMPLEMENTATION_SCOPE.md`
- `EVIDENCE/`：脚本、原始输出、oracle 结果、binary64 边界扫描、性能脚本与输出、命令及退出码、源码身份、零修改证明。

实验目录：`E:\idle-fishing-temp\be002-b-design`。

## 5. 方法要求（重建）

- binary64 值必须精确导入（`float.as_integer_ratio` / `mpf(float)` / `Decimal.from_float` / 位模式），扫描真实 nextUp/nextDown 邻点。
- 独立高精度 oracle（mpmath/区间算术），与当前生产实现逐点对比。
- 不得硬编码反例或 epsilon，不得降低 2^-53 标准。
- 性能：24h 计算目标 ≤200ms（上限 500ms）；单切片目标 ≤4ms（上限 8ms）；连续计算与切片计算结果一致。
- 报告中区分：生产代码实测、oracle 结果、影子原型、预测。预测不符属于发现，不属于失败。

## 6. 禁止事项

- 修改 `reports/design/BE-002-B/` 以外的任何已跟踪文件。
- 提交、推送、合并、rebase、amend（本次 WIP 检查点由暂停指令特别授权一次提交与正常推送）。
- 启动 BE-002-C 或 FE-002；关闭 ISS-007/008/009；宣布 BE-002 通过。
- 修改抽样、物理、RNG 公式；新增生产依赖。
- 范围：ISS-006 单独处理；保留"永久不可满足"排除逻辑。

## 7. 最终回复（12 项）

1. HEAD/工作区身份 2. 五项结论 3. 算法摘要 4. ISS-007 证明等级 5. ISS-008 抽样边界与未验证项
6. ISS-009 上界与历史测试建议 7. 实验数量与关键结果 8. 性能 9. 需审批事项 10. 报告路径
11. 零修改证明 12. 下一步实现范围。回复后停止。

## 8. §15 自检清单（22 条，原文缺失，按要点重建）

1. 是否零修改生产代码/契约/测试/配置/文档。 2. HEAD/分支是否与预期一致。 3. B0-01 是否给出不伪造 1 的方案。
4. B0-02 是否给出控制点精确命中方案。 5. ISS-007 判定是否与精确 oracle 全点一致。 6. 是否扫描了 binary64 真实邻点。
7. 是否两端（首桶、末桶）都验证。 8. 是否说明 U=0→a 与 b 的非空格点。 9. 是否区分理论跨度与实际 pow 格点。
10. 是否记录跨平台 pow 未验证。 11. 是否说明 xoshiro 能否产出 j=2^53−1。 12. ISS-009 上界是否覆盖物理失败路径。
13. 是否评估历史测试 R2-N05/R2-N07 冲突。 14. A/B 三组一致性是否逐项检查。 15. 是否有性能实测。
16. 连续与切片是否一致。 17. 是否没有硬编码 epsilon/反例。 18. 是否没有降低 2^-53。 19. 需设计裁决事项是否登记。
20. 是否注明 engineVersion 影响。 21. 证据是否含命令与退出码。 22. 是否在任务完成后停止。

## 9. §9.7 B3 向量（约 26 条，原文缺失）

原文未保留。恢复时按 doc 16:68–72、doc 18:16/66/113、doc 05:180、doc 20:156 重建，覆盖：
物理通过/失败 × 首个失败节点（SUSTAIN/BURST/OPERATION/STRENGTH/HOOK）× 最小重量/最大重量 × 鱼竿/鱼线限制 ×
tie（load==cap 不失败，LINE 优先）× 死路径/活路径 × maxWorkMs 夹取 × R2-N07 三个现有用例。
