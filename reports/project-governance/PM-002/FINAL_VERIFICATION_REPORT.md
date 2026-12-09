# PM-002-FV 最终工程核验报告

- 核验日期 2026-12-09（UTC+08:00）。收尾 GitHub 快照时间见 FV-02。
- 最终裁决 **PM-002_FINAL_VERIFICATION_PASS**。
- 报告与接手声明同步状态 **GITHUB_SYNC_PENDING**。依 TASK.md §13，由项目主控接收原文、维护获准索引并完成 GitHub 归档和复核。
- 六项必验均实际通过，未发现影响冻结的工程阻塞。最终负责人裁决、实际冻结、合并 main、tag 与后续任务分别受各自授权约束。

## 接手声明

- 执行者为 Codex，可见模型自述为 GPT‑6。精确底层模型标识、当前可获得的模型档位、运行档位及剩余额度均为 UNKNOWN。平台选型依据为负责人指定 Codex；Git/Python 能力在 Windows 环境实际验证。
- 本执行者未参与 PM-002 或 PM-002-R1 的实质治理设计、整改、候选自查或仓库写入。本次独立执行工程补验。R1 离线独立复审由归档所载 Gemini Neon High 完成，本报告未重复进行设计复审。
- 负责人在本次 PM-002-FV 指令中确认，自实际已核验的 FV 授权 SHA 至本次 Codex 接手，无影响本任务的未同步撤销、缩权、角色或授权变更及关键决策。实际远端 HEAD 与该授权 SHA 一致。接手时已知未同步事项为 NONE，范围限负责人本次确认与已核实材料。完成后的待同步事项为本报告、接手声明及必要日志。
- 仓库为 Revee1106/idle-fishing，正式任务分支为 `docs/pm-002`。从实时 `main` 的 `PROJECT_CONTEXT.md` 恢复，取得根规则、状态、计划、决策和问题台账、PM-001 冻结记录。以实际授权 SHA 的 TASK.md §13 及 FINAL_VERIFICATION_TASK.md 执行。六份指定文件和固定候选规则已从隔离 Git 对象库读取。[正式输入及命令](02-formal-inputs.txt)

## 固定对象与实时基线

| 对象 | 完整 SHA |
| --- | --- |
| GitHub 默认分支和实际 `main`（开始及结束） | `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c` |
| `docs/project-context-governance`（开始及结束） | `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c` |
| 首轮固定候选 | `275effd7dfbf742e886e017f7de3335c8ff50cfa` |
| R1 启动 | `f22a5c776c2b25b5884aeed7f30587775b0271d8` |
| 唯一 R1 固定复审候选 | `b7cd476539e398cdfade44850e5b13c5673fc4b5` |
| R1 交付 | `0bb3ffbfb2904cc630ecbe99e911b71f8caff8a7` |
| R1 复审授权及离线包快照任务分支 HEAD | `26b3bb64dc9ca1c5c95db3c0f561871dc5a41ecf` |
| R1 复审原文归档及 FV 授权前任务分支 HEAD | `581f61cc8e04f31a5a987711d4c6c5afc0e7773c` |
| FV 授权及实际 `docs/pm-002` HEAD（开始及结束） | `6888c11385d67b227461f07238dd67a19b024107` |

## FV-01 原始离线审核包 — PASS

在指定位置读取既有 `E:\idle-fishing-review-output\PM-002-R1-OFFLINE-REVIEW-20261209.zip`。文件为 **690,353 bytes**，SHA‑256 为 `fc20fe442c2daff4c1e6ae837eec880756edc0a809c5fdf80cb820da30571e53`。包身份依据为指定原件路径、包内固定对象及 Gemini 归档报告 §1.2 对同一候选和授权、相同清单及快照的引用。Gemini 会话未提供可独立比对的 ZIP 摘要，报告中的哈希是本轮对原件实际测得。

安全解压 166 项并校验 CRC。逐项检查路径穿越、Windows 保留名、目标路径、大小写重复、链接及覆盖。阅读 README、清单与校验脚本后，执行原样 `verify_package.py`，退出 0。脚本通过 165 条清单、90 份快照及记录的对象绑定和祖先校验。另从隔离仓库逐字节比对包内 11 个 Git 提交对象、45 个树对象与 90 份文件快照，提交链的 10 段包内逐提交 diff 也与真实对象的 diff 一致（比对时标准化 Git diff 头的 SHA 缩写）。固定候选与 R1 复审授权为两个对象。

证据：[解压及摘要](FV-01-extraction.txt) · [校验脚本完整输出](FV-01-verifier.txt) · [原始清单](original-package/MANIFEST.json) · [实际对象交叉核验](FV-01-02-results.txt) · [对象命令及退出码](FV-01-github-object-crosscheck.txt)

## FV-02 实时 GitHub 远端 — PASS

开始与结束均从 GitHub 直连执行全量 `git ls-remote`，退出 0。均得到 **51 条分支、3 个 annotated tag 对象、3 条 peeled 目标**，默认 HEAD 指向 main。首末 57 条引用输出和默认 HEAD 完全一致。收尾查询时间为 **2026-12-09 09:57:01 UTC+08:00**。离线包前后快照相同，授权前 JSON 列出 54 条实际具名引用。JSON 中的 tag 对象与实时 tag SHA 一致。3 条 `^{}` 是 Git 查询派生的目标行，与离线包对应行逐一相同。

唯一变化为 `docs/pm-002`。由包快照 `26b3bb64dc9ca1c5c95db3c0f561871dc5a41ecf` 前进到 `581f61cc8e04f31a5a987711d4c6c5afc0e7773c`（复审原文、收件记录与索引归档），随后到 `6888c11385d67b227461f07238dd67a19b024107`（负责人接受 R1、保留三项 P3、授权本次 FV，并归档任务书、授权前 refs 和索引）。两次均为直接父子关系。其余 50 条分支、3 个 tag 对象及 3 条 peeled 目标无漂移。

证据：[逐项全量对照 TSV](FV-02-all-refs.tsv) · [开始查询](00-remote-initial.txt) · [授权前快照](formal-inputs/authorization/FV_AUTHORIZATION_REFS.json) · [结束查询](FV-02-remote-final.txt) · [首末比对](FV-02-final-result.txt)

## FV-03 提交链及实际差异 — PASS

R1 启动至固定候选实际经过 2 个单父提交，涉及 8 路径，即四个授权根文件和专项目录内的协议、验收矩阵、R1 整改矩阵及 TASK.md。固定候选之后 4 个提交逐一核验，根文件变动局限于 DEVELOPMENT_PLAN.md 的 PM-002 行和 DEVELOPMENT_STATUS.md 的 PM-002 状态条目，专项变动为新增交付、授权及原文报告，TASK.md 只在原始字节前缀之后追加。复审授权先于原文归档，负责人接受结论及 FV 授权随后归档。保留首轮实际模型与指定模型不同的历史记载。

| 顺序 | 提交 SHA | 直接父 SHA | 实际提交主题 | 文件数 |
| --- | --- | --- | --- | --- |
| 1 | `2b63dd63f1bd49dd697a606ae94152b13a0871cd` | `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c` | docs(pm-002): archive startup authorization and task roles | 3 |
| 2 | `275effd7dfbf742e886e017f7de3335c8ff50cfa` | `2b63dd63f1bd49dd697a606ae94152b13a0871cd` | docs(pm-002): draft lifecycle, authorization and sync protocol | 7 |
| 3 | `1b4aae2770f64b6c1d28d141190597bbb167f361` | `275effd7dfbf742e886e017f7de3335c8ff50cfa` | docs(pm-002): archive candidate delivery and remote verification | 3 |
| 4 | `883bc032c169f25a75d67ca16db4b8dfe3cda6a4` | `1b4aae2770f64b6c1d28d141190597bbb167f361` | docs(pm-002): archive independent review authorization and assignment | 4 |
| 5 | `08891690f10448e789c05cfe4c510507b4a8da1c` | `883bc032c169f25a75d67ca16db4b8dfe3cda6a4` | docs(pm-002): archive independent review report and pending decision | 4 |
| 6 | `f22a5c776c2b25b5884aeed7f30587775b0271d8` | `08891690f10448e789c05cfe4c510507b4a8da1c` | docs(pm-002): record Neon review identity and authorize R1 | 4 |
| 7 | `0a8e4f7e38d148c3ceccc46fb1b3b0b190f7d3bc` | `f22a5c776c2b25b5884aeed7f30587775b0271d8` | docs(pm-002): R1 close review findings in governance candidate | 8 |
| 8 | `b7cd476539e398cdfade44850e5b13c5673fc4b5` | `0a8e4f7e38d148c3ceccc46fb1b3b0b190f7d3bc` | docs(pm-002): clarify durable registration precondition and limits | 3 |
| 9 | `0bb3ffbfb2904cc630ecbe99e911b71f8caff8a7` | `b7cd476539e398cdfade44850e5b13c5673fc4b5` | docs(pm-002): archive R1 delivery and verification | 3 |
| 10 | `26b3bb64dc9ca1c5c95db3c0f561871dc5a41ecf` | `0bb3ffbfb2904cc630ecbe99e911b71f8caff8a7` | docs(pm-002): authorize Neon High R1 independent review | 4 |
| 11 | `581f61cc8e04f31a5a987711d4c6c5afc0e7773c` | `26b3bb64dc9ca1c5c95db3c0f561871dc5a41ecf` | docs(pm-002): archive R1 independent review pass and handoff declaration | 4 |
| 12 | `6888c11385d67b227461f07238dd67a19b024107` | `581f61cc8e04f31a5a987711d4c6c5afc0e7773c` | docs(pm-002): accept R1 review and authorize Codex final verification | 5 |

固定候选核心 blob 在随后每个归档提交中均保持同一对象。

| 路径 | Blob SHA |
| --- | --- |
| PM-002/GOVERNANCE_PROTOCOL.md | `d227727e83e858b1283a16d276237cf52d9dfd48` |
| PM-002/ACCEPTANCE_MATRIX.md | `58efbd0362084de5fd8de2a297651d6209685b16` |
| PM-002/R1_CLOSURE_MATRIX.md | `f89a43d03948d91220288a4a2bc475fad5e533b7` |
| AGENTS.md | `046fbf28e845a26e5b009a96cf9846ac53db297f` |
| PROJECT_CONTEXT.md | `1e86d7fc99cf329c074edfa7927c6a5a94d2e528` |
| PM-002/INDEPENDENT_REVIEW_REPORT.md | `b0aa3aa7b46ff7207fdfa6d0bdb9894876805129` |
| PM-002/R1_INDEPENDENT_REVIEW_REPORT.md | `b50ad90cdf1008ee37f9f83f9cd456c0c9d033e1` |

R1 复审原文实际为 27,825 bytes，SHA‑256 `1456305064ee0c00d5c0c7bcae941b3676da9ae7c35745e101f7161c0a8663ec`，与收件归档一致。完整逐提交文件差异及统计记录于 JSON 和命令日志。

证据：[提交、文件和统计全量清单](FV-03-04-results.json) · [命令与退出码](FV-03-04-git-commands.txt) · [R1 启动至候选补丁](commit-diffs/R1-startup-to-candidate.patch) · [候选至 FV 授权全量补丁](commit-diffs/candidate-to-FV-authorization.patch)

## FV-04 所有权与历史保全 — PASS

12 个单父提交各自的路径及 main 至 FV 授权的累计差异均在授权边界，累计 **19 路径**，其中根目录仅 AGENTS.md、PROJECT_CONTEXT.md、DEVELOPMENT_PLAN.md、DEVELOPMENT_STATUS.md，其余 15 项属于 `reports/project-governance/PM-002/`。逐树比对了 `apps`、`packages`（含契约）、`docs`、`config`、`tests` 与 PM-001 专项目录。根 DECISIONS、ISSUES、决策台账、证据索引、历史缺口及冲突清单对象相同。PM-001/A 冻结记录引入提交为 `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c`，原 PM-001/A 固定独审候选仍是 main 的祖先。首轮及 R1 报告、收件和授权任务书 blob 自归档起保持一致。

PM-001/A 原留存 4 项 P3 及 22 项历史缺口继续保留。PM-002 首轮 4 项 OBS 的 R1 关闭结论按原文保留。TASK.md §13 确认保留 R1 新增 3 项非阻塞 P3，即交接确认 SHA 前进、任务 ID 首段数字及导航展示。业务延期、PM-003、BE-010 R5-B、BE-011、FE-004 等执行门禁保留，候选后的归档既无协议正文变动，也未扩大至冻结或业务执行授权。

证据：[完整累计差异](commit-diffs/main-to-FV-authorization.patch) · [保护对象与取证](FV-03-04-git-commands.txt) · [负责人裁决原文所在任务书](formal-inputs/authorization/TASK.md)

## FV-05 本地工作区 — PASS

主仓登记的 5 个工作区均可读，未发现失联工作区。另有 5 个独立审核仓库也实际检查。下表 ahead/behind 的第一个数为 ahead，第二个数为 behind。

| 路径 | 分支与实际 HEAD | upstream 与本地跟踪 SHA | 本地 | 实时 GitHub | 未提交 |
| --- | --- | --- | --- | --- | --- |
| `E:\idle-fishing` | `refs/heads/main` · `6115f52e95866e577ac1424a8be8d8ab74c34253` | `refs/remotes/origin/main` · `6115f52e95866e577ac1424a8be8d8ab74c34253` | 0/0 | 0/70 | 干净 |
| `E:\idle-fishing-archive-fe003-company-20261208` | `DETACHED` · `512f0f668af44583cada73cdbccfd70b05f81dfb` | N/A | N/A | N/A | 干净 |
| `E:\idle-fishing-backend` | `refs/heads/dev/be-010` · `71fd39334a3b7da2ac527095d08a06cd82634ef2` | `refs/remotes/origin/dev/be-010` · `71fd39334a3b7da2ac527095d08a06cd82634ef2` | 0/0 | 0/0 | 干净 |
| `E:\idle-fishing-frontend` | `refs/heads/dev/fe-003` · `6bed67c72c7339028f9b0573643baf9e36d41878` | `refs/remotes/origin/dev/fe-003` · `6bed67c72c7339028f9b0573643baf9e36d41878` | 0/0 | 0/0 | 干净 |
| `E:\idle-fishing-r5a2-r4` | `DETACHED` · `1f45ee0294db8131a9160644ef4409f6498b8119` | N/A | N/A | N/A | 干净 |
| `E:/idle-fishing-review-be` | `DETACHED` · `eb1cecce4e78e2501cb215ee4f0a914d8525955a` | N/A | N/A | N/A | 干净 |
| `E:/idle-fishing-review-be010-gemini` | `DETACHED` · `e283ad8dbd0ec8e49f6e95af106f46c51b11c751` | N/A | N/A | N/A | 干净 |
| `E:/idle-fishing-review-be010-gemini-r1` | `DETACHED` · `9497629f815998e553db7dd732c15d9e49029db0` | N/A | N/A | N/A | 干净 |
| `E:/idle-fishing-review-be010-gemini-r4` | `DETACHED` · `1f45ee0294db8131a9160644ef4409f6498b8119` | N/A | N/A | N/A | 干净 |
| `E:/idle-fishing-review-fe` | `DETACHED` · `6115f52e95866e577ac1424a8be8d8ab74c34253` | N/A | N/A | N/A | 干净 |

主仓 5 个工作区共用 `E:\idle-fishing\.git`，共享 `refs/stash` 未设置。5 个独立审核仓库也均无 stash。全部 10 处状态命令退出 0，Git porcelain 无条目。其余受检查的审核输出及交接目录无顶层 Git 标记，完整路径见工作区 JSON。

历史 detached 目录无 upstream。仅以已知相关分支作背景对照，FE-003 公司归档相对实时 `dev/fe-003` 有 2 个仅在归档侧的提交并落后 7 个，BE-010 R4 相对实时 `dev/be-010` 为 0/12。主工作区 `main` 对本地 `origin/main` 为 0/0，对 GitHub 实时 `main` 为 0/70。本轮授权、候选、主干读取与模拟均取自已核验的固定对象，未发现上述本地历史差异与本次证据冲突。

证据：[工作区全量 JSON](FV-05-worktrees.json) · [独立审核目录与 detached 对照](FV-05-review-repositories.json) · [主仓命令](FV-05-worktrees.txt) · [补充审核仓库命令](FV-05-review-repositories.txt)

## FV-06 冻结升格模拟 — PASS（SIMULATION_ONLY）

从 R1 固定候选读取 **原始 Git blob 字节**。GOVERNANCE_PROTOCOL.md、AGENTS.md、PROJECT_CONTEXT.md 的指定独立状态行各匹配一次。先仅改枚举为 FROZEN，再逆改为 CANDIDATE，分别逐字节相等；日志保留原始字节数与 SHA‑256。实际归档的两份状态索引以 FV 授权提交的文本为追加基底，且通过 FV-03 对归档的检查。

只替换 PROJECT_CONTEXT.md §10、DEVELOPMENT_STATUS.md §6 和 §7、DEVELOPMENT_PLAN.md 的 PM-002 行中的状态或证据链接字段。其余字节在逆转允许字段后逐字节相等。计划的已完成表没有现成 PM-002 条目，模拟选择保留原表。样例冻结记录明确固定候选与证据，日期、实际冻结身份和授权字段标为 UNSET。

实际向校验器提交并拒绝 6 种负例，即允许索引内夹带 PM-003 自动授权、修改任务 ID 首段正则、改快照日期、换掉 §5 原 main 冻结链接、改计划任务范围、改已归档的 R1 报告。生成两份差异及样例冻结记录，均标 SIMULATION_ONLY。真实冻结仍需负责人明确授权，届时须核对实际最终 diff。

证据：[实测输出及退出码](FV-06-result.txt) · [Git 读取命令](FV-06-git-commands.txt) · [相对固定候选差异](SIMULATION_ONLY/from-fixed-candidate.patch) · [相对 FV 授权差异](SIMULATION_ONLY/from-fv-authorization.patch) · [样例冻结记录](SIMULATION_ONLY/FROZEN_BASELINE.md)

## 命令、发现及剩余门禁

| 实际执行 | 结果和完整证据 |
| --- | --- |
| `git -c credential.interactive=never ls-remote --symref https://github.com/Revee1106/idle-fishing HEAD refs/heads/* refs/tags/*` | 开始、结束均 0。[开始](00-remote-initial.txt) · [结束](FV-02-remote-final.txt) |
| `git clone --bare --single-branch --branch docs/pm-002 --no-tags https://github.com/Revee1106/idle-fishing github.git`（目标绝对路径位于本输出目录） | 0。[隔离克隆日志](01-isolated-clone.txt) |
| `python -X utf8 extract_original.py`、`python -X utf8 -B original-package/verify_package.py` | 均 0。[解压](FV-01-extraction.txt) · [原包原脚本输出](FV-01-verifier.txt) |
| `python -X utf8 -B verify_objects_refs.py`、`python -X utf8 -B verify_chain.py` | 修正辅助脚本断言后均 0。[refs 和对象](FV-01-02-results.txt) · [提交链](FV-03-04-result.txt) |
| `python -X utf8 -B inspect_worktrees.py`、`python -X utf8 -B inspect_review_repositories.py` | 均 0。使用 `git --no-optional-locks`，记录 worktree、HEAD、branch、upstream、porcelain、rev-list 与共享 refs/stash 查询。[主仓](FV-05-result.txt) · [审核目录](FV-05-review-result.txt) |
| `python -X utf8 -B simulate_freeze.py`、`python -X utf8 -B verify_final_remote.py` | 均 0。[模拟](FV-06-result.txt) · [收尾](FV-02-final-result.txt) |

- 核验辅助脚本的两个初版断言分别把 peeled 行算入授权 JSON 的具名引用，并把累计文件数写成 18。按引用语义修正首项、按路径与所有权谓词修正次项后重跑，分别证实三种引用分类和实际 19 路径。保留[首次 refs 对照输出](FV-01-02-initial-comparator.txt)与[首次计数检查输出](FV-03-04-initial-count-check.txt)。解压日志还保留 Python 3.14 对路径保留名检查 API 的弃用提示，解压与 CRC 核验成功。
- 六项必验中 BLOCKED、FAIL、NOT_RUN 均为零。历史报告原有的 NOT_RUN 字样按原始报告保留，其中原包脚本、实时 GitHub 和 Windows 工作区检查已由本轮实际补验。
- 真实并发推送、非快进冲突、断网或部分提交故障注入、实际分支迁移或删除、主干实际指针写入、PM-003 全新会话验收、历史业务平台实测及历史缺口重审均为 NOT_RUN。正式冻结、合并及打 tag 尚待负责人另行裁决或授权。实际工作范围限只读查询和隔离输出。本报告交由主控归档，工程核验至此停止。
