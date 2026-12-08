# PM-001 / PM-001-A 正式冻结记录

项目负责人于 2026-12-08 接受 Gemini 离线独立审核及 Codex 最终工程核验，批准项目治理成果正式冻结。授权范围为本次治理归档、治理分支推送及合并并推送 `main`。冻结范围包含项目治理文档、恢复入口及现有授权边界。4 项 P3 观察与 22 项历史证据缺口继续作为本次非阻塞事项保留，历史业务门禁沿用各自裁决。

## 基线与追溯

| 对象 | Git 身份 |
| --- | --- |
| 合并前 `main` | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| 固定独立审核候选 | `84229b896555ebf87605a480958f6836df374bbc` |
| 冻结增量的直接父提交 | `21252f00f0ad1507fa7a5a54d81de06886bf6496`，候选之后只归档了[独立审核任务书](INDEPENDENT_REVIEW_TASK.md) |
| 原始离线审核包 | [归档提交 a2d9f643](https://github.com/Revee1106/idle-fishing/tree/a2d9f643523958139b26d32fb7c8a9f1e4af4b0c) |
| 最终治理冻结提交 | 引入本记录的 `docs/project-context-governance` 提交。合并后可从 `main` 历史复核 |

~~~sh
git log -1 --diff-filter=A --format=%H main -- reports/project-governance/PM-001/FROZEN_BASELINE.md
git merge-base --is-ancestor 84229b896555ebf87605a480958f6836df374bbc main
git ls-remote origin refs/heads/main refs/heads/docs/project-context-governance
~~~

[验收和工程证据摘要](evidence/FINAL_ACCEPTANCE_SUMMARY.md)保留各项结论及未执行事项。[变更报告](CHANGE_REPORT.md)和[送审前置核对](PRE_REVIEW_CHECK.md)记录送审时点的状态。

## 后续授权

PM-002 与 PM-003 仍为计划事项。BE-010 R5-B、BE-011、FE-004 及其他后续研发任务均需各自独立授权。该裁决不关闭历史业务缺陷或业务门禁。唯一正式恢复入口为主干根目录 [PROJECT_CONTEXT.md](../../../PROJECT_CONTEXT.md)。
