# PM-002-FV 最终工程核验任务书

## 1. 授权、固定对象和停止门禁

项目负责人原文：“接受 PM-002-R1 复审结论，保留三项 P3，授权 Codex 执行最终工程核验。” 见 TASK.md §13。日期 2026-12-09 UTC+08:00。任务 ID PM-002-FV；角色为最终工程核验者 Codex（执行工具已指定，实际底层模型/档位/额度待接手如实声明，无法取得则 UNKNOWN，不猜测）。须声明未参与本轮治理候选的实质设计、整改或自查；既往其他任务参与不自动等于本轮独立性冲突。若有实际冲突停止并报告。当前主控 GPT-6.2 为材料与报告代归档责任人，不代替本轮工程核验。不得自行更换执行者。

- 仓库：https://github.com/Revee1106/idle-fishing
- 规范任务分支：docs/pm-002
- 上游冻结 main：`1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c`
- 首轮候选：`275effd7dfbf742e886e017f7de3335c8ff50cfa`
- R1 启动：`f22a5c776c2b25b5884aeed7f30587775b0271d8`
- 唯一 R1 复审候选：`b7cd476539e398cdfade44850e5b13c5673fc4b5`
- R1 交付：`0bb3ffbfb2904cc630ecbe99e911b71f8caff8a7`
- Neon High 复审授权：`26b3bb64dc9ca1c5c95db3c0f561871dc5a41ecf`
- R1 复审报告归档/本次授权前 HEAD：`581f61cc8e04f31a5a987711d4c6c5afc0e7773c`
- 本次 FV 授权归档 SHA 由主控在实际远端核验后提供；该提交不是审核候选。
- R1 原文报告 blob b50ad90cdf1008ee37f9f83f9cd456c0c9d033e1；候选协议 d227727e83e858b1283a16d276237cf52d9dfd48；验收矩阵 58efbd0362084de5fd8de2a297651d6209685b16；整改矩阵 f89a43d03948d91220288a4a2bc475fad5e533b7。

开始前核实远端 main 并从其 SHA 读取 PROJECT_CONTEXT.md，按现有治理规则恢复 AGENTS.md、状态、计划、相关台账和冻结记录；再核实 docs/pm-002 的实际 HEAD，读取本任务书与 TASK.md §13。负责人明确接受离线复审通过（5 DEF、4 原 OBS 关闭，10 静态门禁通过），保留新增 PM002-R1-OBS-01～03 三项非阻塞观察，不启动 R2；此为离线复审裁决，不是全量工程 FINAL_PASS 或冻结授权。

试行 R1 候选 §5 的严格交接规则：正式核验前须获得负责人针对已核验的本次授权 SHA、当前接手范围的明确无未同步变更确认（或先核验补充归档）；尚无该确认时仅只读恢复/材料核对，不得宣布正式开始。接手声明随报告交付，由主控接收归档。若远端漂移、发现撤销/缩权或身份冲突、必要材料缺失，停止受影响阶段并报告；不得将已知范围无异常解释为能发现未告知的离线事件。

## 2. 六项必验

| Gate | 实际操作及通过条件 |
|---|---|
| FV-01 | 找到 Gemini 实际收到的原始 PM-002-R1 离线 ZIP（优先 E:\idle-fishing-review-output\PM-002-R1-OFFLINE-REVIEW-20261209.zip）。记录实际路径、字节数、SHA256；安全解压至全新隔离输出目录（检查路径穿越、重复路径、不安全链接；不覆盖任何现有文件），先阅读 README、MANIFEST 和 verify_package.py，确认脚本仅在包目录内执行校验，再实际执行 python verify_package.py（按 README 的实际调用方式）。核实完整清单、原始 Git 对象与 SHA、固定候选/授权隔离；与实时仓库固定 SHA 和核心 blob 交叉验证。记录命令、退出码、完整输出、校验数量及异常。若原 ZIP 缺失不得以重新生成的包冒充原包；明确 BLOCKED/NOT_RUN 并指出需找回的文件。派生包如另行生成仅作补充，不替代原包核验。 |
| FV-02 | 执行 git ls-remote --heads --tags origin（或等价真实 GitHub 查询，完整枚举，区分 annotated tag 与 ^{} peeled 引用）。核对 main、docs/project-context-governance、docs/pm-002、全部业务/历史分支及 tag 与包内快照及本任务授权前 refs 快照；仅本任务后续合法归档前进可解释，其他变化逐条报告，不能自动回退/覆盖。读取固定候选及所有指定对象，校验祖先关系、完整 SHA；结束再核实全部 refs，确保本任务未修改远端。若直连失败且本机已有可用代理，可对单次 Git 命令使用 -c http.proxy=http://127.0.0.1:7890；不得改全局配置。 |
| FV-03 | 实际检查 R1 启动至候选的两提交及八文件差异，固定候选到交付、复审授权、报告收件、本次 FV 授权之间的完整提交链和逐提交差异；区分规则正文与追加证据/索引。校验协议、矩阵及根规则候选身份，不能以最新 HEAD 替代固定候选。检查原审核报告及本轮原报告 blob、TASK.md 历史前缀、三项 P3 保留、授权顺序。记录完整 git diff --name-status、--stat 及必要实质 diff。 |
| FV-04 | 核对 main 冻结基线至当前 FV 授权 HEAD 的累计差异仅在 PM-002 专项目录及四个授权根文件（AGENTS.md、PROJECT_CONTEXT.md、DEVELOPMENT_STATUS.md、DEVELOPMENT_PLAN.md）；PM-001/A 冻结记录、根历史台账、其他任务、业务代码/契约/配置/测试零变化；检查候选之后所有授权与报告变更仅为追加/必要索引，不夹带规则修改，不扩大授权。核实原 4 P3/22 历史缺口、原 NOT_RUN 和业务延期保留。 |
| FV-05 | 在 Windows 实际环境只读枚举 E:\idle-fishing 及 git worktree list --porcelain 返回的全部 worktree；同时核对 E:\idle-fishing-backend、E:\idle-fishing-frontend、已存在审核目录（不存在明确列缺）。每个目录报告实际路径、分支/DETACHED、完整 HEAD、upstream、ahead/behind（相对本地跟踪 ref 与实际远端区分）、git status --porcelain=v1、stash（共享仓库 stash 不重复当成不同份），标记既有未提交/独有提交/失联工作区，不清理、不切换。主工作区与远端差异仅报告；历史工作区无需变干净才通过，但必须识别可能影响本任务的冲突。git fetch 如必要仅在新建隔离临时仓库（输出目录）进行，不改原仓库 refs/工作树。使用只读命令并尽量关闭 optional locks；不可读目录、缺关键证据或冲突不得假报通过。 |
| FV-06 | 在隔离输出目录或内存读取固定 R1 候选原始 Git blob（非受 CRLF checkout 转换影响的工作树文本），按照 GOVERNANCE_PROTOCOL.md §4.5 的冻结升格白名单进行**模拟**。三份状态行唯一且只允许 CANDIDATE→FROZEN，逆转换后逐字节相等；核对允许索引的字段边界、历史追加证据及非白名单改动拒绝例（如夹带自动授权 PM-003、改首段 ID 正则、擅改快照日期/§5 原链接）。构造模拟冻结记录与 diff 清单但标明 SIMULATION_ONLY，不创建正式冻结记录、不提交、不合并。说明真正冻结仍须负责人授权及实际最终 diff 核验；不能以模拟冒充实际冻结。 |

## 3. 权限边界与报告

允许：只读查询真实 GitHub、只读本地工作区、在全新隔离输出目录创建报告/日志/解压文件/临时 Git 仓库及非破坏性模拟文件。建议输出 E:\idle-fishing-review-output\PM-002-FV-20261209\（如存在则加唯一后缀）。报告须包括六项逐项 PASS/FAIL/BLOCKED/NOT_RUN、证据路径、实际命令与退出码、全部关键 SHA、实际执行模型/额度/参与历史/接手确认来源、工作区清单、所有差异和阻塞、结论。报告原文及必要日志提交给负责人/主控，**Codex 不获 GitHub 写入权限**；主控按 TASK.md §13 代归档报告、接手声明与必要索引并核验远端。

禁止：修改任何现有工作区/文件（含历史未提交文件）、切分支、reset、clean、stash/pop、rebase/amend、删除或迁移分支、实际合并、freeze、tag、push、业务代码修改、重审或修改已通过的协议、启动 PM-003/BE-010 R5-B/BE-011/FE-004；不得为消除证据缺口重造报告或覆盖原包。不执行真实破坏性并发/故障注入。除隔离输出和临时仓库外不写入本地。

最终裁决只选 PM-002_FINAL_VERIFICATION_PASS（六项全部实际通过，无影响冻结的工程阻塞）、PM-002_FINAL_VERIFICATION_REWORK_REQUIRED（存在实质工程证据缺陷）、PM-002_FINAL_VERIFICATION_BLOCKED（必要环境、材料、授权或身份不满足）。任何必验未执行不得判全 PASS；保留与本轮范围无关的真实故障注入、PM-003 全新会话验收及原历史 NOT_RUN，不伪装为已执行。报告完成即停止；最终负责人裁决、正式冻结、合并 main、tag 和 PM-003 分别另行明确授权。未完成远端归档的报告标 GITHUB_SYNC_PENDING。