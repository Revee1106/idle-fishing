# PM-002-FV 原始工程核验报告收件记录

## 收件与接手

- 2026-12-09（UTC+08:00）。任务 `PM-002-FV-ARCHIVE`，依据 TASK.md §14 的 `PM002-AUTH-06 / PM002-ROLE-07` 及 FV_ARCHIVE_TASK.md。基于已核对的 GitHub 授权 HEAD `8239284b00e6e9a83d69bfb246788a37670d6474`，项目负责人在本次执行指令中确认，自该 SHA 以来未有影响本任务的未同步撤销、缩权、角色或授权变更及关键决策。
- 本次归档执行者为 Codex，可见模型自述 GPT‑6，精确模型标识、可用档位、运行档位和额度为 UNKNOWN。本次角色限归档及远端复核。原 FV 的模型、独立性与接手声明完整保留在[原始报告](FINAL_VERIFICATION_REPORT.md)。
- 来源为 Windows 原文件 `E:/idle-fishing-review-output/PM-002-FV-20261209/PM-002-FV-FINAL-VERIFICATION-REPORT.md`，归档为 [FINAL_VERIFICATION_REPORT.md](FINAL_VERIFICATION_REPORT.md)。原文为 **17,397 字节**，SHA‑256 为 `e03e7d1dcfabddf4489589f1b8f067fdfb4bd9e96e61d60e77f1fb474058253e`，Git blob 为 `bf6c182835de1ab4b0e6a1ef6ff87d005267f2d2`。原文件、暂存及提交按原始字节比对。
- 固定 R1 复审候选 `b7cd476539e398cdfade44850e5b13c5673fc4b5`，上游 main `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c`，原 FV 授权 `6888c11385d67b227461f07238dd67a19b024107`。原摘要见 [FV_SUMMARY_RECEIPT.md](FV_SUMMARY_RECEIPT.md)。

## 原报告裁决与实测证据

| 核验项 | 原报告裁决及依据 |
| --- | --- |
| FV-01 | PASS。原始 ZIP 为 690,353 bytes，SHA‑256 `fc20fe442c2daff4c1e6ae837eec880756edc0a809c5fdf80cb820da30571e53`。原校验脚本退出 0，90 份文件快照、11 个提交对象和 45 个树对象与隔离 Git 对象交叉验证。Gemini 归档没有独立 ZIP 摘要可供跨会话验证。 |
| FV-02 | PASS。实时首末查询一致，51 条分支、3 个 annotated tag、3 条 peeled 引用。离线包到 FV 授权时点仅任务分支因合法归档前进。 |
| FV-03 | PASS。原核验确认 12 个单父提交、8 个 R1 变更路径、候选后 4 个归档及核心 blob 一致。 |
| FV-04 | PASS。原核验累计 19 路径，限 PM-002 专项与四个授权根文件。PM-001/A 冻结及根历史台账保全，负责人批准保留 R1 的三项 P3。 |
| FV-05 | PASS。主仓 5 个工作区和 5 个独立审核仓库已核验。本地 main 相对当次实时 main 为 0/70，未影响固定对象核验。 |
| FV-06 | PASS（SIMULATION_ONLY）。三份原始状态行逆转换逐字节相等，六种非白名单变更被拒绝。 |

原报告裁决为 **PM-002_FINAL_VERIFICATION_PASS**。下列证据文件按原字节归档。原报告中的本地相对链接保持历史原样，可用下列链接查阅此次入库证据。

- FV-01 [FV-01-extraction.txt](evidence/fv/FV-01-extraction.txt) · [FV-01-verifier.txt](evidence/fv/FV-01-verifier.txt) · [FV-01-02-results.txt](evidence/fv/FV-01-02-results.txt)
- FV-02 [00-remote-initial.txt](evidence/fv/00-remote-initial.txt) · [FV-02-remote-final.txt](evidence/fv/FV-02-remote-final.txt) · [FV-02-all-refs.tsv](evidence/fv/FV-02-all-refs.tsv) · [FV-02-final-result.txt](evidence/fv/FV-02-final-result.txt)
- FV-03 与 FV-04 [FV-03-04-result.txt](evidence/fv/FV-03-04-result.txt) · [FV-03-04-results.json](evidence/fv/FV-03-04-results.json)
- FV-05 [FV-05-result.txt](evidence/fv/FV-05-result.txt) · [FV-05-review-result.txt](evidence/fv/FV-05-review-result.txt)
- FV-06 [FV-06-result.txt](evidence/fv/FV-06-result.txt)
- 辅助断言初次记录 [FV-01-02-initial-comparator.txt](evidence/fv/FV-01-02-initial-comparator.txt) · [FV-03-04-initial-count-check.txt](evidence/fv/FV-03-04-initial-count-check.txt)

两次初始断言失败及修正后的通过输出一并保留。真实故障、并发冲突、实际分支迁移与删除、PM-003 全新会话和历史业务平台验收继续为 NOT_RUN。

## 同步状态与下一门禁

本提交将原文、原接手声明和上述必要证据纳入 docs/pm-002。原报告中的 GITHUB_SYNC_PENDING 是原交付时的记录。解除该待同步项的依据为本提交实际推送成功、实际远端完整 SHA、原始 blob 与 refs 复核结果，由当次执行交付报告提供。主控保留独立远端复核职责。

核验角色此前已停止，本次归档执行者在远端复核后停止。下一门禁为项目负责人最终裁决。正式冻结、合并 main、tag、PM-003 与业务任务继续按各自授权执行。
