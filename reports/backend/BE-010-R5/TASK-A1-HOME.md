# BE-010-R5-A — HOME 环境阶段性执行补充授权

## 1. 当前环境

当前为家庭开发电脑，工程同步已经完成。

后端工作区：

`E:\idle-fishing-backend`

分支：

`dev/be-010`

固定候选：

`1f45ee0294db8131a9160644ef4409f6498b8119`

工作树干净，与远端一致。

家庭电脑同步状态：

`WORKSPACE_SYNC_READY`

原 R5-A 正式任务书已由项目负责人重新提供。

但家庭电脑缺少公司电脑上的 Gemini R4 独立复审原始材料：

`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`

因此，项目负责人正式授权将 R5-A 临时分为 A1、A2 两个子阶段。

## 2. 本次仅授权 R5-A1

R5-A1：源码分析、内部设计梳理与初步设计方案。

R5-A2：原始独立证据补齐、原探针复跑及正式设计收口。

本次只执行 R5-A1。

R5-A2 等原始独立审核材料恢复后继续。

原 R5-A 正式任务书的产品规则、设计约束、保护范围、内部不变量和禁止事项保持不变。

本补充授权仅调整执行顺序及阶段性交付状态，不取消任何正式验收门禁。

## 3. 任务书归档

首先将后附原 R5-A 完整任务书原样保存至：

`reports/backend/BE-010-R5/TASK-A.md`

将本补充授权保存至：

`reports/backend/BE-010-R5/TASK-A1-HOME.md`

两个文件必须明确区分。

不得修改原始正式任务书内容。

单独提交任务书并正常推送 dev/be-010，再开展设计分析。

## 4. 本阶段暂缓事项

原任务书 §2 独立审核材料读取及 §4 原始独立探针复跑，暂时登记：

`BLOCKED_MISSING_ORIGINAL_REVIEW_EVIDENCE`

不得：

- 凭现有摘要伪造 Gemini 原始探针。
- 生成虚假的原始审核报告或日志。
- 将自行新增的测试冒充 Gemini 原始验证。
- 宣称 IND-A1～A4、IND-B1 原始探针已经复跑。
- 自行关闭上述证据门禁。

必须记录具体缺失的文件、对应门禁及后续恢复要求。

## 5. 本阶段可使用的审核发现摘要

以下为项目负责人已经接收并裁决的 Gemini 独立复审摘要，仅作为设计分析输入，不替代原始审核证据。

### BE10-R4-QA-01（P1）

resetWorldAnchor 与 AdTimeEvidence.active 在异步落盘及部分恢复路径中失步。

主要源码位置：

- application.ts L630–631。
- application.ts L1515–1516。
- application.ts L1374–1375。
- application.ts L1392–1393。

Gemini 报告：

- IND-A1：recoverSave 提交阶段推进 3 秒后，新广告 createdAt 为 1700000021500，落后真实逻辑基座 1700000024500 达 3000ms。
- IND-A2：普通 onShow 最终报告提交阶段推进 65 秒。
- IND-A3：自定义端口 HIDE 失败后经过 65 秒再 SHOW。
- IND-A4：新开局首次提交推进 65 秒。

后三个场景中新发起且仅 100ms 后完成的合法广告均错误失败为 AD_EXPIRED。

### BE10-R4-QA-02（P1）

最终报告或恢复收尾提交期间收到 HIDE，后续后台区间缺少明确的业务结算责任。

主要源码位置：

- application.ts L1287–1292。
- application.ts L1504–1516。
- application.ts L1445–1455。

Gemini 报告：

- IND-B1 direct/provider 双入口均复现。
- 最终报告写盘期间收到 HIDE。
- 后台驻留 65 秒后再次 SHOW。
- 新广告 createdAt 为 1700000002000。
- 新广告仅 100ms 后于 1700000067600 完成，却错误失败为 AD_EXPIRED。

以上是审核方报告的结果。

本阶段可以通过实际源码分析及自行构建的设计级测试验证其根因，但必须注明证据来源，不得将报告中的数字冒充本轮独立实测结果。

## 6. 本阶段必须完成的任务

继续执行原任务书：

- §1 固定环境与基线。
- §3 权威设计依据。
- §5 完整时间模型梳理。
- §6 全部锚点重建路径审查。
- §7 生命周期状态转换设计。
- §8 R5 内部设计方案比较。
- §9 INV-T01～INV-T10 内部不变量分析。
- §10 R5-B 实施验收方案。
- §11 已关闭问题及延期边界保护。

不得因缺少原始审核材料而将上述设计分析一并停止。

所有依赖缺失原始证据才能确认的设计结论，应明确标记为 PROVISIONAL。

## 7. 新增设计级红测授权

允许依据固定 R4 候选源码、冻结设计及已知问题摘要，独立编写新的设计级验证脚本。

目的：

- 验证两个 P1 的实际根因。
- 验证异步 IO 时间差是否造成时间坐标失步。
- 验证生命周期事件的结算责任。
- 检查后续新广告及普通业务连续性。
- 为候选内部设计方案提供证据。

新增测试必须：

- 使用独立临时工作区。
- 使用固定 R4 SHA。
- 不修改生产源码。
- 不修改现有测试断言。
- 使用真实 ApplicationApi、ThreeSlotSaveRepository、临时 FilePort、受控时钟及确定性事件 barrier。
- 记录真实运行结果、退出码及原始日志。

新增证据独立存放于：

`reports/backend/BE-010-R5/evidence/design-probes-a1/`

证据类型明确标记：

`NEW_DESIGN_PROBE`

不得标记为 GEMINI_ORIGINAL_PROBE。

如果自行新增的测试能够复现相同业务问题，可以支持根因分析，但不能替代 R5-A2 的原始独立探针复跑门禁。

## 8. 设计交付要求

本阶段尽可能完成原任务书要求的设计文档：

- ROOT_CAUSE_ANALYSIS.md
- TIME_MODEL_ANALYSIS.md
- LIFECYCLE_TRANSITION_DESIGN.md
- PROPOSED_TIME_MODEL.md
- INVARIANT_VERIFICATION_MATRIX.md
- IMPLEMENTATION_ACCEPTANCE_PLAN.md
- DESIGN_ISSUE_REPORT.md
- PROGRESS.md
- EVIDENCE_MANIFEST.md

额外生成：

`R5_A2_PENDING_ITEMS.md`

其中逐项说明：

1. 尚缺失的原独立审核材料。
2. 尚未复跑的原始探针。
3. 已完成的设计分析。
4. 已完成的新增设计级红测。
5. 尚未获得充分证据支持的结论。
6. 原始证据恢复后必须执行的验证。
7. 哪些设计结论可能需要根据原始证据重新调整。
8. R5-A2 收口条件。

初步设计不得标记为 FROZEN 或 FINAL。

## 9. 阶段性交付状态

本次新增以下阶段性状态：

- BE-010_R5_A1_PROVISIONAL_DESIGN_READY
- BE-010_R5_A1_DESIGN_BLOCKED
- BE-010_R5_A1_PARTIAL

即使 A1 的所有设计分析完成，R5-A 整体证据门禁仍然保持：

`BE-010_R5_A_EVIDENCE_BLOCKED`

不得宣称：

`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`

只有 A2 补齐原始材料、完成原始探针复跑并关闭相应门禁后，才允许使用原任务书规定的完整设计交付状态。

## 10. 提交与跨电脑恢复

本阶段允许提交并正常推送：

- 原正式任务书。
- 本补充授权。
- 初步设计文档。
- 新增设计级红测脚本。
- 原始测试日志。
- SHA-256 清单。
- R5-A2 待办及恢复说明。

所有成果必须归档至：

`reports/backend/BE-010-R5/`

报告任务书提交 SHA、A1 交付 SHA、实际远端 SHA 及受保护差异。

确保明天公司电脑能够从 GitHub 恢复今晚的全部设计成果。

## 11. 禁止事项

继续遵守原 R5-A 任务书全部禁止事项。

特别禁止：

- 修改生产源码。
- 修改现有测试断言。
- 修改冻结契约与产品规则。
- 修改 BE-009 三槽存档协议。
- 修改前端工作区。
- 自行进入 R5-A2。
- 自行启动 R5-B。
- 合并 main。
- 创建冻结 tag。
- 启动 BE-011。

完成 R5-A1 阶段性交付后停止，等待项目负责人进一步授权。

以下附原始 BE-010-R5-A 完整任务书。除本补充授权明确调整的执行顺序和阶段性交付状态外，其余要求全部继续有效。
