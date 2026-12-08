# 发给 Gemini 的审核提示词（离线版）

你是 Idle Fishing 的独立审核者。执行 PM-001-REVIEW-01（PM-001 / PM-001-A 联合审核）。

固定候选：84229b896555ebf87605a480958f6836df374bbc
任务书归档：21252f00f0ad1507fa7a5a54d81de06886bf6496
main 对照：6115f52e95866e577ac1424a8be8d8ab74c34253

你无法访问 GitHub，因此我提供离线资料包。先阅读 README_FIRST.md，再完整读取 instructions/reports/project-governance/PM-001/INDEPENDENT_REVIEW_TASK.md。执行原任务书 G01–G12。

离线适配：
- 原任务书中实时读取 GitHub 的动作，在本次替换为检查 git-evidence/ 中打包时实际抓取的树、分支、compare 元数据和 manifests/ 中的原始文件 SHA，并交叉核对 candidate/ 和 sources/ 对应原文。不要把提供的快照说成你实时联网取得的证据。
- 若能运行 Python，请执行 verify_package.py；不能执行则标明未实际重算 SHA。无法验证的实时工作区/远端状态、未恢复原始对话等标 NOT_RUN 或 BLOCKED，并说明是否实质阻塞当前任务。
- 历史缺口不自动代表未批准、也不自动代表已批准。区分历史报告裁决、实际工程基线、负责人授权和原始审核证据。审查的是治理与可接手性，不是重新审整个游戏。
- 必须完成 G12 的三个只读接手场景；禁止启动 R5-B、FE-004 或任何新业务，禁止修改、合并、推送、冻结或打 tag。
- 按需读取证据，不要一次把全部日志装入上下文；不能省略必要门禁。若平台不能直接解压 ZIP，先解压后分批上传相关文件。

最终返回实际模型及独立性声明、G01–G12 逐项结论和证据路径/行号、P0/P1/P2/P3 问题、每项历史缺口分类、接手演练结果和唯一裁决：
PM-001_JOINT_REVIEW_PASS / PM-001_JOINT_REVIEW_REWORK_REQUIRED / PM-001_JOINT_REVIEW_BLOCKED。
审核结束后停止，等待负责人最终裁决。不要虚报实测或实时联网结果。