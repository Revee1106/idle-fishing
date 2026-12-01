# BE-001-REWORK-03 问题报告

## 1. 本轮新登记事项

### ISS-R03-01（非阻塞，已在本轮适配副本中处置）：R3 归档证据脚本首字节截断

- 现象：`archive/be-001-r3-review` 中 `reports/review/BE-001-R3/evidence/r3-audit.mjs` 与 `r3-oracle.py` 的原始 blob 首字节缺少 `i`（实读为 `mport ...`），直接执行会语法错误。
- 判定：归档打包时的转录痕迹，不影响 R3 审核结论（归档中同目录 `r3-audit.log`/`r3-oracle.log`/结果 JSON 均完整，且 R3 审核报告引用的运行结果可复现）。
- 处置：本轮 before/after 适配副本仅做两处调整——(a) 恢复首字节 `i`；(b) `r3-audit` 的被审计工作区根路径指向对应构建（before=`E:\idle-fishing-r3-verify-be001`，after=`E:\idle-fishing-be001-rework03`）。用例集合、探针逻辑、断言与输出结构均未改动；before/after 两次运行 33 个 Schema 用例与 34 个数值样本名称、顺序完全一致。
- 建议：归档维护方在后续归档流程中校验脚本可执行性。

### OBS-R03-01（观察项，不阻塞）：`SCHEMA_ONEOF` 消息构造存在重复三元分支

- `json-schema.ts` 中 `validCount > 1 ? 'SCHEMA_ONEOF' : 'SCHEMA_ONEOF'` 为既有冗余写法，两侧结果相同，无行为差异。本轮以最小改动原则未触碰；建议后续清理。

### OBS-R03-02（观察项，不阻塞）：单克重量区间无法通过合法内容构造

- CFG03 要求六档完整连续闭区间且首档从 `species.minWeightG` 起、末档到 `maxWeightG` 止，最小合法跨度为 6 克。`maxPiecewiseYInRange` 的 `minX==maxX` 退化路径由专项夹具（非连续档位，附随 CFG03 诊断）直接驱动验证；见 `SELF_REVIEW.md` §2。

### OBS-R03-03（观察项，不阻塞）：已知判别值但其余 const 不匹配时诊断粒度为 `SCHEMA_ONEOF`

- R3-N03 整改后，`category` 已知但 `trigger` 错误/缺失的值走完整 `oneOf` 评估并报 `SCHEMA_ONEOF`（不再误报未知标签）。与 Python `Draft202012Validator` 的布尔有效性一致（33/33）；未输出分支级细节，属当前执行器既有诊断风格。

## 2. 既有未决事项（维持登记，未声称解决）

| 编号 | 状态 | 说明 |
|---|---|---|
| ISS-R02-01 | **继续登记（ACCEPTED-WITH-EVIDENCE）** | 分辨率阈值判定约 1 ulp 灵敏度（`n=2, alpha≈6.24e15` 刀锋点）。本轮 34/34 Decimal 对照一致，但按要求不宣称已解决全部数学精度边界，供 IF-002 统一处理。 |
| ISS-R02-02 | **维持理论跨度判据** | `alpha=858477780502745` 理论跨度低于 `2^-53` 仍拒绝；不放宽阈值、不改冻结抽样公式。 |
| ISS-R02-05 | **DEFERRED-NON-BLOCKING** | 非初始钓位"全配置 `∃(rod,line)` 物理可捕获性"留 IF-002+/S3，未纳入本轮静态校验。 |

### ISS-R02-01 已知精确反例与测试覆盖边界

依据 BE-001-R3 独立审核归档：

- 归档 SHA：`f6a24e5b351c197fa0e61d65f5ce7f0cef354747`。
- 证据路径：`reports/review/BE-001-R3/evidence/r3-boundary-sensitivity.json`。
- 重量区间长度：n=2。
- shapeAlpha：6243314768165359。
- 精确数学判定：false，应拒绝。
- 当前 double 判定：true，实际接受。
- 精确末段概率跨度低于 2^-53。
- 相对阈值偏差约为 2.2054×10^-17。

这是已经发现并留证的实际数值误判，而非单纯理论风险。

当前 REWORK-03 未修改分辨率计算实现，因此不得宣称该问题已修复。

本轮 Decimal 34/34 一致仅代表实际执行的 34 组参考样本全部匹配，其中包含相邻的 alpha=6243314768165358 与 alpha=6243314768165360，但不包含上述已知误判值。

34/34 不代表全部输入空间均已实现精确判定。

处置：DEFERRED_TO_IF002。

该事项暂不阻塞 BE-001 当前阶段验收，但必须在 IF-002 随机抽样与数值计算专项中重新处理，并在正式发行前关闭。

R3 原始边界扫描脚本未完整归档，本次记录依据已归档的结果证据，不声称重新执行过原扫描。

## 3. 阻塞项

无。本轮四项整改全部完成并通过本地全部门禁；未发现新增阻塞问题。
