# PM-002-FREEZE-ARCHIVE 冻结交付报告补档任务书

## 授权和固定基线

负责人于 2026-12-09（UTC+08:00，时分 UNKNOWN）明确：“授权 Codex 补档冻结交付报告，补档核验通过后启动 PM-003”。本任务仅执行前半项补档；后半项为依赖门禁满足后的 PM-003 条件启动授权，不授予 Codex 执行 PM-003、写 main 导航或其他任务的权限。依据 TASK.md §16。

- 仓库 Revee1106/idle-fishing；唯一写入分支 docs/pm-002。
- 已生效正式冻结 main：`7ec50af5b76b42706cc34e19553c7997dc3a4639`；固定 R1 审核候选：`b7cd476539e398cdfade44850e5b13c5673fc4b5`；实际冻结授权父：`e09869e1e91467383fa616cf0e56b0d198646b9f`。
- 本补档授权前实际 docs/pm-002 HEAD：`379e005c260623c08133742eb123633ce903d7a3`；执行父基线取主控复核后的本授权实际远端 SHA，不得用旧本地 main。
- 执行者 Codex；实际模型、档位、额度据实声明，未知 UNKNOWN；主控 ChatGPT GPT-6.2 负责独立远端复核。先读取实际 main 的 PROJECT_CONTEXT.md、AGENTS.md、已生效治理协议、规范任务分支 TASK.md §16、本任务书和 evidence/freeze/MAIN_CONTROL_VERIFICATION.md。
- 正式执行前按 §5 获取负责人针对本次核验授权 SHA 的当次无未同步变更确认；无确认只读。发现撤销/缩权、远端漂移、身份/授权冲突立即停止；不代填 NONE。

## 执行及验收

1. 取得实际原件 E:/idle-fishing-review-output/PM-002-FREEZE-20261209/PM-002-FREEZE-DELIVERY-REPORT.md，及同目录 authorization-to-freeze.files.txt、all-refs.tsv、支持 FZ-01～06 及实际推送和远端核验的必要日志（只纳入与本任务相关且无凭证/无关隐私的证据）。不得重生成、润色、覆盖或伪造原件；如缺失或敏感内容冲突，报告具体缺项，保持 GITHUB_SYNC_PENDING。
2. 记录原件路径、实际字节数、SHA256、Git blob；核对原报告裁决 PM-002_FREEZE_COMPLETE、FZ-01～06、实际冻结/合并 SHA、直接父、模型及接手声明、六文件白名单、逆转换逐字节一致性、六类越界拒绝、CRLF 初次失败及修正、单次代理、完整 refs、无 tag、保留观察及 NOT_RUN。原报告保留历史相对链接和原始字节，不改写。若原报告与已核验冻结事实冲突，停止并报告，不重新冻结。
3. 仅新增 reports/project-governance/PM-002/evidence/freeze/FREEZE_DELIVERY_REPORT.md（原报告逐字节一致）、FREEZE_ARCHIVE_RECEIPT.md（原件散列、证据清单、当前接手声明、原执行身份/限制、结论与剩余事项），以及 evidence/freeze/ 下确实必要的原始日志（必要时使用 logs/ 子目录）。保留 MAIN_CONTROL_VERIFICATION.md 与所有既有文件，不更新根索引，不改冻结记录或 TASK.md 历史，不另建权威台账。
4. 使用 E:/idle-fishing-review-output/ 下全新隔离目录/临时仓库。实际查询全部远端 heads/tags/peeled，与本次已核验授权前基线比较：main 固定为 `7ec50af5b76b42706cc34e19553c7997dc3a4639`，仅 docs/pm-002 的合法归档前进可解释，其余49分支和3 tag 对象及 peeled 目标应不变。以实际授权 HEAD 为父，检查 staged blob、原文件及逐路径差异，正常单父提交、非 force 推送 docs/pm-002；推送前重新核实实际远端。必要时使用已存在的单次 Git 代理，不改全局配置。不得改变任何现有工作区或其 refs。
5. 推送后重新从 GitHub 核实完整远端 SHA、报告原始 blob、实际原始字节、证据清单、授权范围及全部其他 refs，确认 main 和 FROZEN_BASELINE.md、三份冻结规范及原审核报告不变。必要证据全部核验才报告 PM-002_FREEZE_ARCHIVE_COMPLETE；否则 GITHUB_SYNC_PENDING，列明剩余归档任务。输出原报告路径/字节/SHA256/blob、归档提交及远端 HEAD、变更清单、实际命令与退出码、全部 refs 比对、执行者实际模型与额度、未同步事项、停止声明。主控独立复核后解除 PM-003 的本项依赖阻塞。

禁止重新执行冻结、合并 main、创建 tag、修改规范正文、业务文件、历史报告、现有工作区、其他任务或 refs；禁止启动 PM-003。补档交付即停止。PM-003 条件启动由主控在核验完成后按独立任务书、角色与导航登记门禁处理；不得因本授权自动代替负责人对 main 持久指针的单独明确授权。
