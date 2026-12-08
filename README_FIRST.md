# Idle Fishing · PM-001 / PM-001-A 离线独立审核包

## 固定审核身份
- 治理候选：`84229b896555ebf87605a480958f6836df374bbc`
- 审核任务书归档：`21252f00f0ad1507fa7a5a54d81de06886bf6496`
- main 对照：`6115f52e95866e577ac1424a8be8d8ab74c34253`
- 打包时点：2026-12-08。包本身的归档 SHA 不等于治理候选。
- 共收录 2,220 个原始仓库文件（含不同版本、重复归档路径），原始文件累计 74,369,336 字节，另附 Git 元数据、清单和使用说明。三个分批文件清单记录原路径、提交、Git blob SHA、字节数。原始文件直接复用仓库对象，不重写。

## 阅读顺序（不要一次加载所有日志）
1. OFFLINE_REVIEW_PROMPT.md，再读 instructions/reports/project-governance/PM-001/INDEPENDENT_REVIEW_TASK.md（完整任务书原文）。
2. candidate/ 下的 PROJECT_CONTEXT.md、AGENTS.md、DEVELOPMENT_STATUS.md、DEVELOPMENT_PLAN.md、DECISION_LEDGER.md、DECISION_EVIDENCE_INDEX.md、MISSING_DECISIONS.md、CONFLICTING_DECISIONS.md、DECISIONS.md、ISSUES.md 及治理报告。注意 candidate 仅是待审候选。
3. sources/main/ 下的正式设计 v0.2、v0.3、文档21、公共契约、DECISIONS/ISSUES、S1 验收；sources/design/ 为 DESIGN-001 原始冻结点。
4. sources/be001 ～ be010、fe001 ～ fe003：各自固定来源，保留原始报告目录、验收记录及证据。sources/be010_previous/ 是前版九个变化文件；sources/be010/ 是第三轮最新设计。sources/fe003_candidate/ 为代码候选时 R3 资料；sources/fe003/ 为归档 HEAD；sources/fe003_review/ 为原独立审核归档。
5. sources/be010_a2_task/、sources/be010_a2_rework_task/、sources/fe003_r3_task/ 为三份任务书原始提交版本。
6. git-evidence/ 下有打包时实际读取的远端分支、固定来源 refs、完整树清单以及四组 Git 比较结果。通过 manifests/part1.tsv、part2.tsv、part3.tsv 找到原始文件及来源。各来源不得混成同一个代码工作树。
7. MISSING_OR_EXCLUDED.md 说明缺失与离线限制。若能运行 Python，执行 python verify_package.py，实际核验所有原始文件 Git blob SHA 与四组树差异。

GitHub URL 在离线审查中只作为原始出处标记。此包不包含完整 .git 历史，不允许宣称自己实时联网或复跑业务测试。