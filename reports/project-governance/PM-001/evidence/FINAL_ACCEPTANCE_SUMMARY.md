# PM-001 / PM-001-A 验收和工程证据摘要

记录日期 2026-12-08。依据项目负责人接收的 Gemini 原审核报告及 Codex 最终工程核验报告编制。正式授权见[冻结记录](../FROZEN_BASELINE.md)，审核范围见[独立审核任务书](../INDEPENDENT_REVIEW_TASK.md)。

## Gemini 离线独立审核

原裁决 `PM-001_JOINT_REVIEW_PASS`。固定候选 `84229b896555ebf87605a480958f6836df374bbc`，无 P0、P1 或阻塞性 P2。原报告第 2 节的 12 项离线门禁均通过。

| 门禁 | 核验范围 | 原审核结果 |
| --- | --- | --- |
| G01 | Git 与范围隔离 | PASS |
| G02 | 新会话可发现性 | PASS |
| G03 | 来源与版本优先级 | PASS |
| G04 | 冻结与候选身份 | PASS |
| G05 | BE-010 当前设计候选 | PASS |
| G06 | FE-003 当前代码候选和归档 | PASS |
| G07 | 历史证据真实性 | PASS |
| G08 | 任务授权 | PASS |
| G09 | 模型与所有权 | PASS |
| G10 | 缺口与冲突分类 | PASS |
| G11 | 导航与可读性 | PASS |
| G12 | 只读接手演练 | PASS |

[离线输入包及说明](https://github.com/Revee1106/idle-fishing/tree/a2d9f643523958139b26d32fb7c8a9f1e4af4b0c)可按固定提交恢复。Gemini 的实时远端、工作区和 SHA 重算均为离线限制下的 `NOT_RUN`，见下节 Codex 补验。

## Codex 最终工程核验

原裁决 `PM_GOVERNANCE_FINAL_VERIFICATION_PASS`，原报告 `FINAL_VERIFICATION_REPORT.md` 的 SHA-256 为 `42a0807f2a07d98c176b337743e7942d30166b24cb29919229f33a5ae2b89cfb`。保留以下可跨电脑重查的工程证据。

| 核验 | 结果 | 关键证据 |
| --- | --- | --- |
| FV-01 | PASS | 候选 `84229b896555ebf87605a480958f6836df374bbc`、父提交 `8c1bf4e97e665bc4e4212937b3fddc85d7d50f3f`、树 `0327278455d757f2c0ea4645c119b90a57a19f48` |
| FV-02 | PASS | `git ls-remote --refs`。49 个包内分支引用与实时值相符，新增的远端引用为审核包归档分支。main 为 `6115f52e95866e577ac1424a8be8d8ab74c34253`，治理分支为 `21252f00f0ad1507fa7a5a54d81de06886bf6496` |
| FV-03 | PASS | 检查 62 个工作区。主工程和前后端干净，前后端当时分别落后实时远端 9、7 个提交。61 个有 HEAD 的工作区均无 HEAD 历史提交仅存在于本地。7 个历史工作区已有改动，原样保留 |
| FV-04 | PASS | 原 ZIP 中 2,245 个文件与归档 blob 逐字节一致，原脚本返回 0，`Original files: 2220 problems: 0`，四组 Git 差异均匹配 |
| FV-05 | PASS | 状态、依赖与授权边界经固定候选及实时远端核对，未发现自动启动或授权 |
| FV-06 | PASS | 核对 Gemini 原报告第 3 节四项 P3 及 §4.1 全部 22 个缺口 ID |

原送审 ZIP `idle-fishing-a2d9f643523958139b26d32fb7c8a9f1e4af4b0c.zip` 的 SHA-256 为 `344f6de0c147825252d590735a69c2434c7a144213fac3b8c75ef6da435b9f90`。在提取后的目录运行原始 `python -B verify_package.py`。四组差异路径数为 12、1、9、54。`verify_package.py` 的 Git blob 为 `239732b9363c9cbb49408de83cbd42dbf8255d9d`。打包时远端快照在[固定归档的 git-evidence](https://github.com/Revee1106/idle-fishing/tree/a2d9f643523958139b26d32fb7c8a9f1e4af4b0c/git-evidence)。

## 非阻塞事项和未执行事项

| Gemini P3 | 观察和对应文件 |
| --- | --- |
| PM-REV-OBS-01 | [冲突清单](../../../../CONFLICTING_DECISIONS.md) CF-022 保留了 F07-R2 的旧轮次表述 |
| PM-REV-OBS-02 | [缺口清单](../../../../MISSING_DECISIONS.md) MD-028 与 MD-031 之间空行造成 Markdown 表格断开 |
| PM-REV-OBS-03 | [项目上下文](../../../../PROJECT_CONTEXT.md)、[开发计划](../../../../DEVELOPMENT_PLAN.md)和[证据索引](../../../../DECISION_EVIDENCE_INDEX.md)中的浮动证据链接，以及审核候选分支表中的治理分支定位 |
| PM-REV-OBS-04 | [证据索引](../../../../DECISION_EVIDENCE_INDEX.md) BE-003 授权措辞和[送审变更报告](../CHANGE_REPORT.md)文件索引的完整性 |

22 项缺口继续参阅[原缺口清单](../../../../MISSING_DECISIONS.md)和[历史补证记录](../../PM-001-A/evidence/HISTORICAL_REVIEW_RECOVERY_20261208.md)。MD-001–006、MD-010–013、MD-029–030、MD-020–028、MD-031 全部保留。MD-011 与 MD-013 对后续 S3 或提审发行的前置限制继续适用。

《渠道.txt》原件、完整历史对话与授权原文、2026-12-08 工程恢复报告原件及清单所列历史独立审核原件的复核仍为 `NOT_RUN`。历史业务测试与脚本复跑和 Gemini 分批补充材料的再次独审超出此次范围。已完成的工程补验保留在本报告前节。
