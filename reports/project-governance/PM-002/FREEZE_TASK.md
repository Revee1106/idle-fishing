# PM-002-FREEZE 正式冻结与 main 快进合并任务书

## 1. 负责人裁决及授权

2026-12-09（UTC+08:00），项目负责人明确原文：“确认 PM-002_FINAL_PASS，授权 Codex 正式冻结 PM-002，并快进合并 main，不创建 tag。”

依据 TASK.md §15，最终裁决 PM-002_FINAL_PASS、冻结授权、main 快进合并授权分别登记，tag 明确禁止。执行者 Codex（实际模型、档位及额度接手时据实声明，未知 UNKNOWN）；当前 ChatGPT GPT-6.2 为授权归档与交付后远端复核责任人，不替 Codex 实施。此前工程核验/补档已结束；本次为新角色。不得将冻结执行等同独立审核或另行扩大权限。

## 2. 固定对象与接手

- 仓库 Revee1106/idle-fishing；仅允许写入 docs/pm-002 和在 FZ-05 条件满足时快进 main。
- 当前上游 main（必须核实）：`1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c`。
- 唯一经独立复审的 R1 候选：`b7cd476539e398cdfade44850e5b13c5673fc4b5`。
- R1 独立复审原文归档：`581f61cc8e04f31a5a987711d4c6c5afc0e7773c`。
- FV 原报告归档：`5003687b7abbc6c59e1ed9be6f4777e3e8039d7a`；原报告 blob bf6c182835de1ab4b0e6a1ef6ff87d005267f2d2。
- 主控远端复核及本次授权前实际 HEAD：`28431560155cd0e9185ead4b4b6b5f3e0eddffc7`。
- 冻结授权实际远端 SHA：由主控提交后复核并交接提供，不能替代 R1 审核候选。
- 原候选 GOVERNANCE_PROTOCOL.md blob d227727e83e858b1283a16d276237cf52d9dfd48，AGENTS.md blob 046fbf28e845a26e5b009a96cf9846ac53db297f，PROJECT_CONTEXT.md blob 1e86d7fc99cf329c074edfa7927c6a5a94d2e528；验收矩阵 58efbd0362084de5fd8de2a297651d6209685b16，整改矩阵 f89a43d03948d91220288a4a2bc475fad5e533b7。原首轮报告 b0aa3aa7b46ff7207fdfa6d0bdb9894876805129，R1 复审原报告 b50ad90cdf1008ee37f9f83f9cd456c0c9d033e1。

先核实实时 main HEAD，按其 PROJECT_CONTEXT.md 恢复根治理规则、相关台账与 PM-001/A 冻结记录；再读取实际 docs/pm-002 HEAD、TASK.md §15、本任务书、固定候选 GOVERNANCE_PROTOCOL.md §4.5、R1_INDEPENDENT_REVIEW_REPORT.md、FINAL_VERIFICATION_REPORT.md、FINAL_VERIFICATION_RECEIPT.md、FV_MAIN_CONTROL_VERIFICATION.md、FV_AUTHORIZATION_REFS.json。接手时按试行 R1 §5 确认负责人对本次已核验授权 SHA 以来无影响任务的未同步撤销、缩权、角色/授权变更及关键决定；缺确认只读，不代填 NONE。若身份、授权、基线或证据冲突立即停止。

## 3. FZ-01～06 必验与执行顺序

| Gate | 操作及验收 |
|---|---|
| FZ-01 | 实际读取全部 heads/tags 与 peeled 行，保存完整起始快照；与 FV_AUTHORIZATION_REFS.json 对照，仅 docs/pm-002 历次已授权归档合法前进。核验两分支当前完整 HEAD、固定候选、全部必要证据、main 为任务分支祖先、无未知同步阻塞、最终裁决与两项授权均明确、接手声明真实。若 main 或任务分支偏离已核验授权基线，先停止；不自行解决合并冲突。 |
| FZ-02 | 使用 E:/idle-fishing-review-output/ 下新建唯一隔离 Git 仓库/目录，以实际授权后远端 docs/pm-002 HEAD 为父基线。不得使用落后 70 提交的旧本地 main，不改变现有工作区。按固定候选 §4.5 执行机械升格：GOVERNANCE_PROTOCOL.md、AGENTS.md、PROJECT_CONTEXT.md 三份独立状态行仅 CANDIDATE→FROZEN；PROJECT_CONTEXT.md §10 的 PM-002 状态索引、DEVELOPMENT_STATUS.md §6/7 的 PM-002 条目、DEVELOPMENT_PLAN.md 的 PM-002 行仅按白名单更新状态、批准冻结日期、审核/冻结身份、证据链接。已有计划完成表无 PM-002 行，保留原表，不另改其他任务。禁止更改快照日期、§5 原冻结链接、任务 ID 正则、规范措辞或其他任务状态。分支状态可记 FROZEN；全仓生效以 main 实际包含冻结提交并核验为准，不能提前宣称已合并。 |
| FZ-03 | 新增 reports/project-governance/PM-002/FROZEN_BASELINE.md，记录负责人最终裁决、单独冻结及合并授权、执行角色、原候选完整 SHA、固定审核及 FV 报告/主控核验提交、三项新增非阻塞 P3、PM-001/A 四项 P3 与 22 项历史缺口、原 NOT_RUN、实际冻结日期、允许范围、禁止 tag、后续门禁。冻结记录自身提交 SHA 不自引用，实际 SHA 由后续查询/交付报告证明。必要接手声明与升格检查可追加专项证据（限 evidence/freeze/，不改旧报告）；冻结记录不得预填未发生的合并或成功结果。 |
| FZ-04 | 实际校验固定 R1 候选至拟冻结提交完整 diff、授权后 HEAD 至拟冻结提交精确白名单 diff、main 至拟冻结提交累计范围和每一保护对象。三份规范文件用原始 Git blob 做逆转换，状态枚举逆转及 PROJECT_CONTEXT §10 白名单索引字段逆转后逐字节相等。其他两个状态索引仅允许明确字段变更，校验未夹带 PM-003 自动授权、业务任务范围变更或其他规则。既有报告、证据、矩阵、历史 TASK 前缀、PM-001/A 冻结历史、业务代码/契约/配置/测试及历史台账不变；所有新增记录都可追溯授权。实际验证并保存六类越界拒绝例的检查输出（参照 FV-06），不是重新设计审核。任何非白名单差异、无法证明正文零漂移或保护对象变化即停止，不推送。 |
| FZ-05 | 先在隔离仓库正常单父提交冻结归档，记录实际完整 SHA；以已核验授权 HEAD 为预期父，非 force 推送 docs/pm-002，实际重新读取远端 HEAD、冻结记录和正文验证结果。只有治理分支冻结提交核验通过且实时 main 仍为固定 `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c`、是该冻结提交祖先、无其他未授权引用漂移时，才依据明确合并授权把 main 快进到**同一冻结提交**（git merge --ff-only 或等价非 force fast-forward ref 更新；禁止额外 merge commit、强推、rebase、amend）。更新前再核验两个远端 HEAD；若无法保障预期基线或远端拒绝，停止，不绕过保护。不得合并业务分支，不创建 tag。分支冻结已成功但 main 合并失败时保留真实中间状态并报告，不能自动回滚或宣称全仓生效。 |
| FZ-06 | 从真实 GitHub 重新查询全部 refs，确认 main 与 docs/pm-002 均指向同一实际冻结提交，其他 49 条分支、3 个 tag 对象及其 3 条 peeled 目标与起始快照一致（如有外部漂移如实报告并停止，不改回其他引用）。从实际 main SHA 读取 PROJECT_CONTEXT.md、AGENTS.md、GOVERNANCE_PROTOCOL.md、FROZEN_BASELINE.md，确认三份状态行 FROZEN、白名单规则正文不变、PM-002 任务指针可定位、正式记录及关键审核证据可访问。记录实际 SHA、diff、命令、退出码及核验时间。PM-003 全新会话验收仍 NOT_RUN，不能以此读取冒充完成。 |

## 4. 授权边界

允许文件：三份规范文件的机械状态升格与上述指定状态索引字段；新增 PM-002/FROZEN_BASELINE.md 及必要冻结接手/校验证据 evidence/freeze/；如确需补接手事件仅在 TASK.md 追加，不改历史。除上述明确授权外禁止修改任何文件。FZ 执行报告和完整日志优先保存在新建独立 E:/idle-fishing-review-output/PM-002-FREEZE-20261209/（若存在加唯一后缀）；禁止为了把实际合并后的 SHA 写进原冻结记录而再次随意改 main。交付报告由主控核验并按后续明确归档安排处理。保留既有报告原文与摘要，禁止改写历史待同步声明。

禁止：实际重命名/删除/迁移分支、tag、force push、reset/clean/stash、修改现有工作区/refs/全局配置、修改已审核实质规则、业务代码与前后端分支、历史冻结、其他任务状态；禁止启动 PM-003、BE-010 R5-B、BE-011、FE-004。必要代理只用于单次 Git 命令，不能改全局配置。真实故障/并发注入不在授权内。

## 5. 最终交付及停止

输出实际执行者/模型/额度、负责人接手确认依据、FZ-01～06 逐项结果、固定 R1 候选 SHA、冻结授权 SHA、冻结提交 SHA、实际 main 与 docs/pm-002 HEAD、完整变更路径、白名单和逆转换证据、全量 refs 首末比较、未执行项和真实中间状态。实际冻结与合并及远端核验全部通过才判 `PM-002_FREEZE_COMPLETE`；否则 `PM-002_FREEZE_BLOCKED` 或 `PM-002_FROZEN_MAIN_MERGE_PENDING`（按实际中间状态），涉及未同步证据标 GITHUB_SYNC_PENDING。不能以最终通过裁决替代实际冻结或合并证明。报告交付立即停止，等待主控复核及负责人下一阶段授权。