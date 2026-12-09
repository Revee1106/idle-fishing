# PM-002 离线独立审核报告（PM-002-REVIEW-01）

> **同步状态声明**：本报告为离线独立审核交付文本，**尚未同步至 GitHub**。按 `INDEPENDENT_REVIEW_TASK.md` §4，须由有写入权限且在授权范围内的主控接收归档、完成远端复核后，方可作为后续裁决依据。审核已完成并停止，未修改任何候选文档、仓库文件、测试或历史记录。

---

## 1. 审核身份、固定对象、材料核验与执行边界

### 1.1 执行模型、额度与独立性声明

| 项 | 声明与事实 |
| --- | --- |
| 指定审核模型 | `Gemini Hydrogen High`（依据 `snapshots/authorization/reports/project-governance/PM-002/TASK.md` §8 `PM002-AUTH-02 / PM002-ROLE-02`） |
| 实际执行模型与子档位 | **Gemini**（模型内部运行时无法自省平台具体子档位 `Hydrogen High` / `Neon High`，子档位自省记为 **`UNKNOWN`**，不猜测；具体路由选型以项目负责人在平台界面实际选定的模型为准——该“模型无法自省子档位”与任务书“须确认指定模型”的制度衔接缺口已登记为 `PM002-DEF-05(b)`） |
| 模型实时额度状态 | **`UNKNOWN`**（执行环境无法读取实时剩余额度，不猜测） |
| 参与历史与独立性声明 | 本会话此前仅担任过 PM-001 / PM-001-A 纯只读离线独立审核，**完全未参与 PM-002 任何协议起草、方案设计、文档修改、交付自查或仓库提交**。与 PM-002 设计者/整理者（`ChatGPT GPT-6.2`）保持实质独立；本轮不重审 PM-001 / PM-001-A。 |

### 1.2 固定审核对象与快照身份对照

以下身份经独立核对离线包内 `MANIFEST.json`、`evidence/commit-identities.json`、`evidence/baseline-to-candidate.patch`、`evidence/candidate-to-authorization.patch`、`evidence/diff-01.patch`～`diff-04.patch` 与 `evidence/remote-refs-before.txt` / `remote-refs-after.txt` 一致：

| 身份角色 | 提交 SHA | 父提交 SHA | 相对上一步变更文件（已实核补丁） |
| --- | --- | --- | --- |
| 上游基线（`main` / PM-001 冻结） | `1892a9f6cfcff1d1da6ad13b3132c368f9bf9c9c` | — | PM-001 / PM-001-A 正式冻结主干 |
| PM-002 启动归档（`startup`） | `2b63dd63f1bd49dd697a606ae94152b13a0871cd` | `1892a9f6...` | 3 文件：`DEVELOPMENT_PLAN.md`、`DEVELOPMENT_STATUS.md`、`reports/project-governance/PM-002/TASK.md`（`diff-01.patch`） |
| **唯一固定审核候选（`candidate`）** | **`275effd7dfbf742e886e017f7de3335c8ff50cfa`** | `2b63dd63...` | 相对 `baseline` 共 **7 文件**：新增 `GOVERNANCE_PROTOCOL.md`（blob `ab6ef862...`）、`ACCEPTANCE_MATRIX.md`（blob `2560bd5c...`）、`TASK.md`（blob `7ea3048b...`）；修改 `AGENTS.md`、`PROJECT_CONTEXT.md`、`DEVELOPMENT_STATUS.md`、`DEVELOPMENT_PLAN.md`（`baseline-to-candidate.patch`） |
| 候选交付记录（`delivery`） | `1b4aae2770f64b6c1d28d141190597bbb167f361` | `275effd7...` | 3 文件：`DEVELOPMENT_PLAN.md`、`DEVELOPMENT_STATUS.md`、`reports/project-governance/PM-002/DELIVERY.md`（`diff-03.patch`） |
| 审核授权归档（`authorization`） | `883bc032c169f25a75d67ca16db4b8dfe3cda6a4` | `1b4aae27...` | 4 文件：`DEVELOPMENT_PLAN.md`、`DEVELOPMENT_STATUS.md`、`INDEPENDENT_REVIEW_TASK.md`、`TASK.md`（仅末尾纯追加 §8，`diff-04.patch`） |

### 1.3 实际执行检查 vs 静态核验 vs `NOT_RUN`

| 检查类别 | 执行状态 | 实测 / 核验说明 |
| --- | --- | --- |
| 解压包全文读取与身份隔离检查 | **实际执行（通过）** | 已独立读取 `README.md`、`MANIFEST.json`、全部 5 个快照目录核心文件、`baseline-to-candidate.patch`、`candidate-to-authorization.patch`、`diff-01..04.patch`、`remote-refs-before/after.txt`；严格区分 `baseline` / `candidate` / `authorization`，未用 `authorization` 覆盖 `candidate`。 |
| 远端 refs 快照逐行核点 | **实际执行（静态快照核验，通过）** | 逐行清点 `evidence/remote-refs-before.txt` 与 `remote-refs-after.txt`：共 51 条 `refs/heads/*`、3 条 annotated `refs/tags/baseline/*`，前后完全一致（`MANIFEST.json` SHA-256 均为 `b8bdd8ae...`）；`main`、`docs/project-context-governance`、全部业务/归档分支与 3 个 tag 均与 `DELIVERY.md` 记载一致。 |
| G01—G10 规范推演与主动反例构造 | **静态核验（完成）** | 逐条对照 `snapshots/candidate/reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md`、`TASK.md`、`ACCEPTANCE_MATRIX.md` 及根导航增量构造反例，独立推导结论（不采信设计者自查）。 |
| `python verify_package.py`（包字节 SHA-256 与 Git 对象链重算） | **`NOT_RUN`** | 当前会话无本地 Python / Shell 运行环境，未重算文件 SHA-256 或解析 `git-objects/` 二进制对象。 |
| 实时 GitHub API 查询与远端漂移检查 | **`NOT_RUN`** | 离线审核模式，不联网访问 GitHub；`remote-refs-*.txt` 仅为打包时点快照，不代表当前实时远端。 |
| Windows 本地工作区检查（`git status` / 多 worktree） | **`NOT_RUN`** | 离线包不含本地工作区。 |
| 真实并发推送 / 网络故障注入 | **`NOT_RUN`** | 离线审核禁止破坏性仓库试验，仅作静态协议推演。 |
| PM-003 全新会话真实恢复验收 | **`NOT_RUN`** | 属于后续独立任务 PM-003，本轮未授权、未冒称通过。 |

---

## 2. G01—G10 必验门禁独立核验（含主动反例推演）

| Gate | 规范位置 | 主动构造的反例 / 推演输入 | 预期行为 | 静态结论 | 实核证据与发现 |
| --- | --- | --- | --- | --- | --- |
| **G01** | `GOVERNANCE_PROTOCOL.md` §1、§3、§4.1 | **反例 1A**：聊天中讨论“离线额度提到 48h 并顺手改核心代码”，负责人仅回含糊“听起来不错/可以”。**反例 1B**：负责人明确确认产品规则变更，但未说授权开发实施。 | 讨论草案标非授权不入正式决策；产品决定批准不自动转为代码执行授权；范围不明确时不得推断执行。 | **`STATIC_PASS`**（附非阻塞 `P3-01`） | §1 明确“普通讨论、未批准提案、临时推演不产生正式决策……必须标注非授权”；§3 明确“负责人明确授权为权限来源”“范围不足时不得推断”“不能用‘继续’跨阶段”。但 §1/§3 未显式写明“产品决定确认 ≠ 执行授权”及“对含糊短回复的复述澄清义务”（见 `P3-01`）。 |
| **G02** | `GOVERNANCE_PROTOCOL.md` §4.2、`PROJECT_CONTEXT.md` §2/§10 | **反例 2A（历史残留分支噪声）**：按实仓 `remote-refs-before.txt` 51 个 heads 枚举，命中 `docs/project-context-governance`（已合并等于 `main`）、`integration/s1-gate01`（落后 `main`）、`dev/be-001..009`、`dev/fe-001..002` 等 16+ 条符合前缀的分支。**反例 2B（命名不覆盖与大小写映射）**：已登记后续任务 `WX-SPIKE`、`IF-012` 或子任务 `PM-001-A` 不符合 `docs/pm-<数字>`/`dev/be-<数字>`；且 `docs/pm-002`（小写）映射到 `PM-002/TASK.md`（大写）无规范。**反例 2C（分支删除/迁移）**：未合并或已合并任务分支被删除或迁移至新分支时，新会话无法区分“合法合并清理”“取消”还是“误删/迁移”。 | 能确定性区分活跃未合并任务与已冻结/已合并残留分支；覆盖项目全部合法任务 ID 形态与路径映射；分支迁移/删除有去向依据；分页不完整或同任务多入口冲突时 fail-closed。 | **`FAIL`**（阻塞缺陷 `PM002-DEF-03`） | §4.2(2)(4) 覆盖了分页枚举、非约定历史分支与冲突停工，也通过“迁移边界”区分了旧 `main` 与合并后规则；但**完全缺失**已合并/已冻结分支的过滤判定、分支删除/迁移的登记核验规则、分支名与目录大小写映射，以及 `WX-SPIKE`/`IF-012`/字母后缀子任务的分支命名口径。 |
| **G03** | `GOVERNANCE_PROTOCOL.md` §2、§5 | **反例 3A（委托链利益冲突）**：负责人曾一般性授权主控“按额度动态安排角色”，主控自身是某候选设计者，虽未指定自己独审，却凭一般委托自行指定或中途更换自己候选的独立审核者。**反例 3B（子档位自省死结）**：负责人授权 `Gemini Hydrogen High`（或 `GPT-6.2 Astra`），但模型内部无法自省子档位；按 §2 须标 `UNKNOWN` 不得猜测，按 `INDEPENDENT_REVIEW_TASK.md` §1 “无法确认指定模型则 `BLOCKED`”。 | 设计者/实现者即使兼任主控也不得凭一般委托决定或更换自身候选的独审者；模型自省未知子档位时，须明确以平台选型/负责人确认作为合法核验层，而非陷入自相矛盾的 `BLOCKED`。 | **`FAIL`**（阻塞缺陷 `PM002-DEF-05`） | §2 对“参与者不得自审”“不同品牌不等于独立”“切换审核者保留已审/未审范围”规定清晰；但在**委托角色分配的独审任命隔离**和**子档位核验双层口径**两处存在实质漏洞（`PM002-DEF-05`）。 |
| **G04** | `GOVERNANCE_PROTOCOL.md` §1、§3、§4.4、§5 | **反例 4A（静默未同步撤销穿透常规启动）**：会话 A 收到负责人撤销授权后立即停工，但因断网写 GitHub 失败（`GITHUB_SYNC_PENDING`）。负责人随后开启全新会话 B，未主动提起会话 A 的失败撤销。会话 B 读取 GitHub，远端任务书和授权完全正常、无任何异常标记，于是按 §1 `START/RESUME` 常规启动并继续执行已撤销的任务。**反例 4B（缩权未同步时的剩余工作）**：负责人缩减同任务范围（删 B 留 A）但同步失败，A 部分是否允许继续推进未定义。 | 任何跨会话启动在进入写操作/实质执行前均须对“是否存在未同步撤销/缩权” fail-closed；缩权未同步时明确剩余部分边界。 | **`FAIL`**（阻塞缺陷 `PM002-DEF-04`） | §3 与 §4.4 正确规定了“收到撤销立即停工”“GitHub 无法感知断开会话的撤销”，但 §5 仅在“异常恢复”要求向负责人确认是否存在未归档撤销；常规 `START/RESUME` 未设强制防线，导致静默未同步撤销时无法识别自己处于异常态而发生越权执行（`PM002-DEF-04`）。 |
| **G05** | `GOVERNANCE_PROTOCOL.md` §3、§4.5 | **反例 5A（冻结升格死循环）**：PM-002 独审通过、负责人批准冻结并合并 `main`。固定候选 `275effd7` 的 `GOVERNANCE_PROTOCOL.md`、`AGENTS.md`、`PROJECT_CONTEXT.md` 正文均写着“候选（未冻结）/ 不得视为已生效规则”。若原样合并，`main` 上规则永久自我宣告“未冻结不得生效”；若修改删去“候选/未冻结”字样，又触犯 §4.5“改协议/根规则属于制度修改、须另行独审”。**反例 5B（独审任命权限）**：见反例 3A。 | 审核、裁决、冻结、合并、tag 与下游启动权限严格分离；同时冻结升格有明确、受控、零规则漂移的状态文字转换门禁，不产生无限重审循环或主干自相矛盾。 | **`FAIL`**（阻塞缺陷 `PM002-DEF-02`、`PM002-DEF-05(a)`） | §3 与 §4.5 成功隔离了 READY / PASS / 冻结 / 合并 / tag 与下游任务授权（如 PM-003、BE-010 R5-B），但缺失**候选态→正式冻结态的状态升格边界与正文零漂移核验规则**，使 PM-002 自身无法无矛盾地落地到 `main`（`PM002-DEF-02`）。 |
| **G06** | `GOVERNANCE_PROTOCOL.md` §4.3、`DELIVERY.md` | **反例 6A（并发非快进与同 ID 冲突）**：两执行者同时推送 `PM002-STATUS-03`，后者遇非快进拒绝后重读新 HEAD：若内容完全相同则幂等不重复追加；若同 ID 内容不同则停工阻断；若为新事件则不重用 `03` 改派 `04`。**反例 6B（提交成功但复核读取失败）**：push 成功但 Step 4 读取断网 → 标 `GITHUB_SYNC_PENDING`，重试先查远端确认已存在后补验不重提。**反例 6C（SHA 自包含悖论）**：校验 `275effd7` → `1b4aae27` → `883bc032` 均只引用前序 SHA，未自引用自身 SHA。 | 非快进停止重读、禁止 force/amend/rebase、幂等去重、同 ID 冲突阻断、事后独立重读复核、不自包含 SHA、连接器不冒充本地工作区检查。 | **`STATIC_PASS`**（附非阻塞 `P3-02`；真实故障/并发注入 `NOT_RUN`） | §4.3(1)–(6) 闭环严谨，且 PM-002 自身提交链（`2b63dd63`→`275effd7`→`1b4aae27`→`883bc032`）实际遵守了非自包含 SHA 与条件更新规则。仅需补充明确“多提交必要索引”限于本任务允许写入文件范围（`P3-02`）。 |
| **G07** | `GOVERNANCE_PROTOCOL.md` §4.4、§5、`TASK.md` §8 | **反例 7A（离线独审者接手门禁死锁）**：以本次 Gemini 离线独立审核为真实反例：`TASK.md` §8 明确不授予 Gemini GitHub 写权限，且注明“当前记录仅证明已分配，不证明 Gemini 已开始或已完成审核”。按 §5“接手者只读核对后登记自己的角色事件，远端核验通过才开始”+ §4.4“无写权限→`GITHUB_SYNC_PENDING`→停止下一阶段 / 不得越过未归档角色交接门禁”，离线审核者连审核本身都不能开始！**反例 7B（代归档二次授权循环）**：离线产出归档任务后，§4.4 要求代归档者“必须另有相应授权”，若执行前又须先归档该代归档授权，会增加嵌套同步死结。 | 无写权限/断网时阻断依赖下游并输出完整归档任务；同时离线只读接手与预授权代归档闭环可无死锁落地。 | **`FAIL`**（阻塞缺陷 `PM002-DEF-01`；附 `P3-02`） | §4.4 的失败归档任务清单字段完整，但 §5 与 §4.4 的硬性耦合直接制造了**离线只读角色（含离线独审者）无法启动审核的循环死锁**（`PM002-DEF-01`）。实际上 `INDEPENDENT_REVIEW_TASK.md` §4 不得不绕开 §5 才能让本次审核启动。 |
| **G08** | `GOVERNANCE_PROTOCOL.md` §1、§4.2、§5、`DELIVERY.md` | **反例 8A（突发中断与静默未同步）**：见反例 4A，新会话无法单靠 GitHub 区分“干净交接”与“中断且存在未同步撤销”。**反例 8B（离线接手闭环）**：见反例 7A。**反例 8C（SHA 混用与 PM-003 边界）**：核查候选 `275effd7`、交付 `1b4aae27`、授权 `883bc032`、冻结主干 `1892a9f6` 四类身份是否混用，以及是否冒称 PM-003 已通过。 | 正常/异常交接均可无歧义恢复且防静默撤销；严格区分四类 SHA；不冒称 PM-003 通过。 | **`FAIL`**（受 `PM002-DEF-01`、`PM002-DEF-04` 传导阻塞；附 `P3-04`） | SHA 身份区分、保留 PM-001 4 项 P3 / 22 项历史缺口、以及明确 `PM-003 NOT_RUN` 均合格；但跨会话静默撤销防线与离线接手门禁两项缺陷直接阻断 G08 通过。 |
| **G09** | `GOVERNANCE_PROTOCOL.md` §4.1、§4.5、§6、`TASK.md` §3 | **反例 9A（借日常归档放宽规则）**：执行者在任务书追加“本任务跳过独立审核直接冻结”并声称这是日常记录免重审。**反例 9B（竞争账本）**：检查是否新建与 `DECISION_LEDGER.md` / 任务书竞争的独立全局授权总账。 | 改变规则/门禁/所有权被归为“制度修改”强制重审与负责人裁决；不新增竞争账本；单事件单一权威路径。 | **`STATIC_PASS`**（附非阻塞 `P3-03`；冻结升格边界归口 `PM002-DEF-02`） | §4.1 明确“单个事件只设一个权威记录路径……不复制独立授权总账”，§4.5 明确“禁止借日常归档放宽规则”。仅发现 `TASK.md` 同时承载任务规范与后续事件流导致候选后 `TASK.md` blob 变动（虽纯追加），建议拆分独立事件文件并补齐 §6 字段对照（`P3-03`）。 |
| **G10** | `baseline-to-candidate.patch`、`candidate-to-authorization.patch`、`MANIFEST.json`、`remote-refs-*.txt` | **反例 10A（越界修改或篡改历史）**：核对 `baseline 1892a9f6` → `candidate 275effd7` → `delivery 1b4aae27` → `authorization 883bc032` 全量变更文件集、PM-001 冻结文件哈希、业务分支及 tag 快照、未授权任务状态。 | 严格限于 `reports/project-governance/PM-002/` 及指定 4 份根导航；PM-001 冻结文件/历史台账/业务代码/分支/tag 零修改；PM-003、BE-010 R5-B、FE-004 未授权。 | **`STATIC_PASS`**（附非阻塞 `P3-04`；本地工作区与脚本重算 `NOT_RUN`） | 实核 `baseline-to-candidate.patch` 严格仅改 7 文件；`diff-03.patch` 仅 3 文件；`diff-04.patch` 仅 4 文件且固定候选协议与矩阵 0 改动；`MANIFEST.json` 中 `DECISIONS.md`、`ISSUES.md`、`DECISION_LEDGER.md`、`DECISION_EVIDENCE_INDEX.md`、`MISSING_DECISIONS.md`、`CONFLICTING_DECISIONS.md` 及 `PM-001/FROZEN_BASELINE.md` 哈希与基线完全一致；51 分支与 3 tag 快照除 `docs/pm-002` 外全部不变。 |

---

## 3. 协议自身可执行性专项审查结论

按 `INDEPENDENT_REVIEW_TASK.md` §3 额外必查要求，针对三项核心自洽维度形成独立结论：

1. **离线模型的角色归档与接手门禁（存在 P1 逻辑死锁 → `PM002-DEF-01`）**：
协议 §5 要求所有接手者“登记自己的角色事件，远端核验通过才开始”，而 §4.4 又规定无 GitHub 写权限者遇待归档事件须 `GITHUB_SYNC_PENDING` 并“停止依赖该事件的下一阶段 / 不得越过未归档交接门禁”。两者叠加导致**离线独立审核者无法在无二次往返的情况下启动审核**；PM-002 自身本次离线审核实际上被迫绕过 §5 执行。
2. **候选阶段 vs 正式生效阶段、审核后如何维护状态（存在 P1 制度循环 → `PM002-DEF-02`）**：
固定候选 `275effd7` 在 `GOVERNANCE_PROTOCOL.md`、`AGENTS.md`、`PROJECT_CONTEXT.md` 中写入了“候选（未冻结）/ 批准合并后生效 / 不得视为已生效规则”的自我限制语，但 §4.5 未建立“冻结态仅状态文字升格（status-only promotion）”的合法路径与零规范漂移核验规则。直接合并会导致 `main` 自我否定生效状态；修改正文再合并又与 §4.5 的“制度修改须重新独立审核”正面冲突。
3. **常规跨会话交接防静默撤销 & 委托独审隔离（存在阻塞性 P2 授权漏洞 → `PM002-DEF-04`、`PM002-DEF-05`）**：
未同步撤销在 GitHub 上不可见，仅在“异常恢复”询问负责人无法拦住常规新会话误用旧授权；§2 一般角色委托未锁定“候选设计者兼主控不得自行指定/更换自身候选的独审者”；§2 子档位 `UNKNOWN` 与任务书“须确认指定模型否则 `BLOCKED`”存在制度冲突。

---

## 4. 缺陷与观察清单（P0 / P1 / P2 / P3）

本次审查未发现 P0 级数据破坏或越权改业务分支问题；共发现 **2 项 P1 阻塞缺陷**、**3 项 P2 阻塞缺陷** 与 **4 项 P3 非阻塞观察**。

### 4.1 阻塞缺陷（必须整改后复审）

| ID | 级别 | 是否阻塞 | 证据路径与原文依据 | 复现 / 反例与影响 | 最小整改与验收条件 |
| --- | --- | --- | --- | --- | --- |
| **`PM002-DEF-01`** | **P1** | **阻塞**（G07、G08） | `snapshots/candidate/reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md` §5（“接手者只读核对后登记自己的角色事件，远端核验通过才开始”）与 §4.4（“无写入权限……标记 `GITHUB_SYNC_PENDING`，停止依赖该事件的下一阶段……不得越过尚未归档的角色/授权/候选交接门禁”） | **反例**：离线独立审核者（如本次 `TASK.md` §8 指定的无写权限 Gemini）在分配事件归档后准备开始只读审核，按 §5 必须先写角色接手事件并完成远端复核，按 §4.4 无写权限又必须停工阻断审核，形成**不可执行的接手死锁**。 | 在 §2、§4.4、§5 明确**离线/只读角色接手规则**：当上游分配与授权事件已远端归档核验、任务书明确离线只读范围及预授权代归档人时，离线执行者可直接开展只读审核/准备，将模型/额度/独立性接手声明与产物一并交付，由预授权归档人统一入库并远端复核；在报告与接手声明均完成远端复核前，下游裁决/冻结仍严格阻断。验收：用“离线独审接手→交付→代归档→裁决”走查无死锁且不降低门禁。 |
| **`PM002-DEF-02`** | **P1** | **阻塞**（G05、可执行性） | `snapshots/candidate/reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md` 标题/首段与 §4.5；`snapshots/candidate/AGENTS.md` L16–17；`snapshots/candidate/PROJECT_CONTEXT.md` §2 第 7 条与 §10 | **反例**：PM-002 独审通过、负责人授权冻结并合并 `main` 时，固定候选 `275effd7` 的协议与根导航仍带有“候选（未冻结）/ 未冻结候选不得视为已生效规则”字样。不改即合并导致 `main` 自我失效；修改又落入 §4.5“制度修改须另行独审”的无限循环。 | 在 §4.5 新增“冻结升格（status-only promotion）”条款：明确在独审 PASS 且负责人明确授权冻结/合并后，允许单独创建冻结升格提交，**严格限定仅变更状态标签、生效声明与固定冻结 SHA/日期索引**，禁止改动任何规范条款正文，并以相对固定审核候选的 diff 核验正文零漂移作为合并前必验门禁（类似 DESIGN-001 冻结口径）。验收：模拟 PM-002 自身冻结合并 `main` 全链路无矛盾、无无限重审。 |
| **`PM002-DEF-03`** | **P2** | **阻塞**（G02） | `snapshots/candidate/reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md` §4.2(2)(3)(5)；对照 `evidence/remote-refs-before.txt` 全部 51 个 heads | **反例**：① 实仓 51 个 heads 含大量已合并/已冻结分支（如 `docs/project-context-governance`、`integration/s1-gate01`、`dev/be-001..009`），§4.2 无活跃 vs 已关闭/已合并分支判定规则；② 缺少分支删除或迁移后的去向登记/核验口径（无法区分合法清理与误删/迁移）；③ `WX-SPIKE`、`IF-012`、字母后缀子任务（如 `PM-001-A`）不匹配当前分支命名，且小写分支名与大写任务目录未定映射规则；④ 未禁止把未合并分支的根导航副本当作其他任务的事实源。 | 修订 §4.2：① 补充“已合并为 `main` 祖先或专项目录存在正式冻结终态的分支归为历史/已冻结，不误判为活跃未合并任务”；② 补充分支迁移/删除须在原规范入口或新入口及根导航登记迁移记录，缺失记录即标缺口阻断；③ 扩展命名规则覆盖专项/子任务（如 `docs/pm-<任务ID>`、`dev/<任务ID>` 或显式约定大小写统一规则：分支小写、目录大写）；④ 明确未合并分支上的根导航副本仅作本任务预览，不得覆盖其他任务远端事实。 |
| **`PM002-DEF-04`** | **P2** | **阻塞**（G04、G08） | `snapshots/candidate/reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md` §1（`START/RESUME`）、§3、§4.4、§5（正常交接 vs 异常恢复） | **反例**：会话 A 收到撤销授权后停工，但推送失败（`GITHUB_SYNC_PENDING`），GitHub 上仍保留有效旧授权且无任何异常标记。新会话 B 按常规 `START/RESUME` 恢复时无法察觉会话 A 发生过中断或未同步撤销，因 §5 仅在“异常恢复”要求向负责人确认未归档撤销，会话 B 会误判授权有效并继续越权执行。另，同一任务发生缩权且归档失败时，未受缩权部分是否允许继续未明确。 | 修订 §1 `START/RESUME` 与 §5：将“在执行任何写操作或实质任务动作前，核对当次交接信息或向负责人确认**自最近已核验远端 SHA 以来不存在未归档的撤销、缩权或角色变更**”升级为**所有跨会话接手/恢复的通用前置门禁**（无确认则仅限只读恢复）；并在 §3/§4.4 明确：同一任务缩权事件处于 `GITHUB_SYNC_PENDING` 时，默认整项任务依赖该新边界的写操作一并暂停直至同步核验（除非负责人明确另行指令）。 |
| **`PM002-DEF-05`** | **P2** | **阻塞**（G03、G05） | `snapshots/candidate/reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md` §2、§3；对照 `snapshots/authorization/reports/project-governance/PM-002/TASK.md` §2 & §8、`INDEPENDENT_REVIEW_TASK.md` §1 | **反例 (a)**：§2 允许“负责人或其明确授权的主控指定角色”，未禁止身兼候选设计者/实现者的主控凭一般委托自行任命或中途更换自身候选的独立审核者（构成利益冲突与挑审漏洞）。**反例 (b)**：§2 要求模型无法自省子档位时标 `UNKNOWN` 不得猜测，但未区分“模型自省不可见”与“负责人/平台操作界面选型确认”，导致任何指定具体子档位（如 `Gemini Hydrogen High` / `GPT-6.2 Astra`）的任务书在严格执行时陷入误报 `BLOCKED`。 | 修订 §2 与 §3：① 明确**独立审核者的指定、更换及独审范围变更不得由该候选的设计者/实现者凭一般委托决定**，必须由项目负责人直接明确授权；② 明确模型身份确认采用**双层口径**：模型在声明中如实报告自身可见标识（不可自省子档位时标 `UNKNOWN`），子档位与路由一致性由项目负责人/平台选型确认并记录，不因模型无法自省子档位而误判 `BLOCKED`（若已知实际模型与指定模型冲突则仍强制 `BLOCKED`）。 |

### 4.2 非阻塞观察（P3，可随本轮整改一并清理）

| ID | 级别 | 位置 | 观察说明与建议 |
| --- | --- | --- | --- |
| **`PM002-OBS-01`** | **P3** | `GOVERNANCE_PROTOCOL.md` §1、§3 | 建议在 §1/§3 显式补一句“产品/设计方案确认不自动等于开发执行授权；负责人回复含糊（如仅‘可以/好的’且缺少明确对象与范围）时，不得推定为正式决定或新授权，应先复述边界请求明确确认”。 |
| **`PM002-OBS-02`** | **P3** | `GOVERNANCE_PROTOCOL.md` §4.3(5)、§4.4 | ① §4.3(5)“多提交时在全部必要记录核验前保持待同步”建议注明“仅限本任务允许写入范围内的必要索引”，避免业务分支误解需越权修改根导航；② §4.4 建议明确“单次代归档授权事件与待归档内容可在同一提交中原子落盘、共同远端复核”，避免代归档自身产生多余往返。 |
| **`PM002-OBS-03`** | **P3** | `GOVERNANCE_PROTOCOL.md` §4.1、§6；`TASK.md` §8 | `TASK.md` 混载静态任务书与动态追加事件流，导致候选冻结后 `TASK.md` blob 仍随 `PM002-AUTH-02` 变更（虽纯追加）；建议新任务优先在同目录设独立追加型事件文件（如 `EVENTS.md`）。另 `TASK.md` §8 漏填 §6 模板中的 `Previous event ID` 与 `失效条件` 字段，整改时可同步示范对齐。 |
| **`PM002-OBS-04`** | **P3** | `PROJECT_CONTEXT.md` §2 & §5、`DEVELOPMENT_PLAN.md` §3 | ① `PROJECT_CONTEXT.md` §2 第 7 条（枚举远端分支发现未合并任务）合并生效后应在顺序上置于第 5 条（读取任务分支）之前；② `PROJECT_CONTEXT.md` §5 分支快照表可补充 `docs/pm-002` 行；③ `DEVELOPMENT_PLAN.md` §3 表题为“治理启动及尚未授权的后续工作”，而 PM-002 已进入 `PM-002_READY_FOR_REVIEW`，表题或分组可更精准。 |

---

## 5. 整改范围与复审门禁建议

若项目负责人采纳本裁决并授权 PM-002 定点返工（R1），整改应严格限定于 `docs/pm-002` 分支下的治理文档范围（`reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md`、`ACCEPTANCE_MATRIX.md` 及必要的根导航微调），**不涉及任何业务代码、测试、契约、配置或 PM-001 冻结历史**，定点关闭 `PM002-DEF-01`～`PM002-DEF-05` 后形成新的固定候选 SHA，再交由独立审核者定点复审（并由有权限执行者补齐 `verify_package.py` 与实时远端工程核验）。

---

## 6. 唯一最终裁决

**`PM-002_REWORK_REQUIRED`**

### 停止声明

因静态独立核验在协议自身可执行性及 G02、G03、G04、G05、G07、G08 中发现 **2 项 P1 阻塞缺陷（`PM002-DEF-01`、`PM002-DEF-02`）** 与 **3 项 P2 阻塞缺陷（`PM002-DEF-03`、`PM002-DEF-04`、`PM002-DEF-05`）**，按 `INDEPENDENT_REVIEW_TASK.md` §4 规则不得判定通过。

**独立审核至此立即停止，等待项目负责人最终裁决。** 本报告尚未同步至 GitHub，未修改任何候选文件，未宣布冻结、未合并 `main`、未创建任何 tag，亦未启动 PM-003 或任何后续研发任务。