# PM-002-FV-ARCHIVE 原始工程报告补档任务书

项目负责人于 2026-12-09（UTC+08:00，时分 UNKNOWN）在主控说明完整 FV 原报告仍位于本地、需上传归档的语境下明确回复：“直接让codex做吧”。本次为授权 Codex 直接完成原始报告补档及必要索引同步，详见 TASK.md §14。只扩展本次报告归档写入权限，不修改原 FV 只读核验历史，不是再次执行 FV 或最终冻结、合并授权。

## 固定对象及接手

- 仓库：Revee1106/idle-fishing；目标分支仅 docs/pm-002。
- 上游 main：`1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c`；唯一 R1 固定候选：`b7cd476539e398cdfade44850e5b13c5673fc4b5`。
- 原 FV 授权：`6888c11385d67b227461f07238dd67a19b024107`；交付摘要归档：`ae80150af7343359cfe09f8b7c4d7b1efac32b12`。
- 本次补档授权实际 HEAD 由主控远端复核后提供；不得将其替代固定候选。
- 读实际 main 的 PROJECT_CONTEXT.md、AGENTS.md 和相关治理材料，再核实实际 docs/pm-002 HEAD、TASK.md §14、FINAL_VERIFICATION_TASK.md、FV_SUMMARY_RECEIPT.md 和本任务书。
- 执行者 Codex（实际底层模型、档位及额度据实声明，不可见 UNKNOWN）；原核验角色已报告停止，本次仅新增归档角色。核对接手与未同步变更；按试行 R1 §5 在普通写入前取得负责人针对本次授权核验 SHA 的当次确认。没有确认或发现额外变更则只读并报告；不得自行代填 NONE。原核验报告中实际声明须保留，不以本次接手声明替代过去声明。

## 执行要求

1. 读取实际原文件 E:/idle-fishing-review-output/PM-002-FV-20261209/PM-002-FV-FINAL-VERIFICATION-REPORT.md，不重新生成、不润色、不覆盖原始文件。计算原始字节长度、SHA-256、Git blob（按原始字节、不经过 CRLF 转换）。核对原报告的 FV-01～06 实际裁决、退出码和证据、固定 SHA、身份及独立性声明、当次确认依据、原 ZIP 实测摘要和缺少 Gemini 独立 ZIP 摘要的限制、worktree 差异、辅助脚本断言修订复跑及 SIMULATION_ONLY。必要证据缺失、矛盾或原文件不可访问则标记 GITHUB_SYNC_PENDING 并报告，不能捏造或把摘要冒充原报告。
2. 只允许在 docs/pm-002 增加 reports/project-governance/PM-002/FINAL_VERIFICATION_REPORT.md（原始字节一致）、FINAL_VERIFICATION_RECEIPT.md（来源、散列、接手及核验状态、范围、证据缺口、角色结束、待裁决事项），及确实必要的 FV 原始日志证据（仅 reports/project-governance/PM-002/evidence/fv/，先检查无凭证及无关隐私，不修改原报告或伪造日志）；仅在必要时更新 DEVELOPMENT_STATUS.md 与 DEVELOPMENT_PLAN.md 的 PM-002 状态索引。历史 TASK.md、原 FV 任务书、摘要、候选、审核报告不改。收件记录中的工程 PASS 为原报告所述，不能替负责人作最终冻结裁决。原报告及必要证据完整、无阻塞时才允许登记 PM-002_FINAL_VERIFICATION_PASS 已归档，待负责人最终裁决；实际远端核验后才解除对应 GITHUB_SYNC_PENDING。原报告历史待同步声明原样保留。
3. 不使用落后 70 提交的本地 main 作为写入基线；在 E:/idle-fishing-review-output/ 下新建唯一隔离目录与临时仓库（不得改现有工作区、现有 refs 或配置），基于实际授权后远端 docs/pm-002 HEAD 操作。可使用正常 Git 提交与非 force push 或等效 GitHub API；只向 docs/pm-002 写入，不切换现有 worktree。如直连失败且已有可用代理，单次命令 -c http.proxy=http://127.0.0.1:7890，不改全局配置。
4. 提交前读取完整远端 heads/tags，和 FV_AUTHORIZATION_REFS.json 比对（仅 docs/pm-002 合法归档前进允许）；核对父 SHA、逐文件差异和所有权，检查原报告 staged blob 与原文件一致，确认无其他改动。正常非 force 提交推送；如果远端变化，停止并重读，不能覆盖。实际重新读取远端 ref 和原报告 blob，核对完整 SHA、原始字节身份、核心候选 blob、原审核报告、其他远端 refs 不变（annotated tag 与 peeled 分开计数）。只有所有必要归档验证完毕才报告同步成功。
5. 返回实际提交完整 SHA、远端 HEAD、原报告 Git blob/SHA256、归档文件路径、FV 六项结果及尚存限制、远端 refs 检查、实际模型/额度及停止声明。主控接收后独立远端复核；不得宣称自己完成负责人最终裁决。已同步事件重试先核对内容，禁止重复归档。

## 权限边界

允许的仓库写入仅为上述文件与限定证据目录，目标仅 docs/pm-002；不得修改治理协议、AGENTS.md、PROJECT_CONTEXT.md、TASK.md 历史、业务代码、其他分支、PM-001/A 冻结记录或已保留的 3 项 P3、4 项历史 P3、22 项历史缺口。禁止实际冻结、合并 main、tag、force push、reset/clean/stash、改现有工作区、重跑/重写工程核验以掩盖证据缺口，禁止启动 PM-003 或任何其他业务任务。报告归档完成即停止。若材料缺失、身份/权限不符、敏感内容冲突、远端漂移、推送失败或不能复核，标记 GITHUB_SYNC_PENDING 并给出可执行的剩余归档任务；不得越过冻结门禁。
