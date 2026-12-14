# PM-004-R1 · 独立定点复审任务书

## 1. 固定对象与接手

依据 [TASK.md §14](TASK.md) PM-004-OWNER-R1-REVIEW-AUTH-01 / PM-004-R1-ROLE-REVIEW-01。负责人指定 Gemini Neon High 继续独立复审，沿用原审核会话 27431165-8131-464d-9c31-8b8a2762ef26；原宿主 Antigravity (Windows)，实际 Gemini 4 Neon (High)。本次实际平台、会话、额度及未参与 R1 实质设计/改动的独立性必须重新核验，未知照实记 UNKNOWN；原独审提出缺陷及最小修订建议本身不等于实施。设计者 GPT-6.2 不承担独审。仅文本逻辑复审，不需要另行工程执行者。

- 规范分支 docs/pm-004；唯一 R1 固定审核候选及原接手基线 8490c0fc482d15e302a58ea4a11422e6e6d05ebc，POLICY.md blob d6efad33c2a79241e9a4820d9ecfc0c1e2275fad，TASK.md blob a2c6e0af8ff86ceef9de1fdfae7f1030138c4958。新授权归档 HEAD 与固定候选区分，以主控独立远端读回为准。
- 原独审候选 0154778cddcf0d875509d2b2367b2a90e606dcaa，POLICY blob 86a831e0ee9e4f8c382b4d06ce1073b819f1b69c；原审核交付 422b71e9885c61482d732fe87de32fe4f62a986b，INDEPENDENT_REVIEW_REPORT.md blob ae6170eaee5414efa568a646096ac8ffa33a7b82；原接手真实 SHA d16a0ee72cec4411405792c83bb0e4b60f8c94b5；R1 授权提交 6829c6c053d20111cabaad7eff0d11672b87ac8a。
- 现行正式 main cffdf148d2693914326aba8696452d2f55058572；PROJECT_CONTEXT.md blob be47f4e33147f8726df903d9575c4880d31409f8、AGENTS.md blob 7df50f6c47bc30f1f20ee1bf48b733ec4b1dc360、PM-002/GOVERNANCE_PROTOCOL.md blob f21c65aba54f8b405b6f7fd2e969926d7bdee226、PM-002/FROZEN_BASELINE.md blob ffe0526e314f093a466b95b5da81189696349fe5，定位 DL-MOD-002。FE-UI-001 82b483af38bfb80ff3e914a01440ab9105491c32 的授权及阶段裁决仅按需参照 UI 边界；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 继续暂停。

按 PM-002 §2–5 核验实际远端全部 heads、main 持久指针、当前授权、依赖、候选与本次实际身份、会话、额度、独立性；负责人本次确认未同步关键治理变更 NONE，关联本次接手及固定基线。可直接读取本地 Git 对象（无需离线包），沿用上次在线方式，必要时安全 fetch；不切换/覆盖其他工作区，隔离临时 worktree 仅用于报告归档。若身份/会话不符、独立性不明、未知授权变化、候选漂移、必要材料缺失或读回失败，停止受影响动作，报告主控；不能自动改派。在线接手仅 TASK.md 追加 PM-004-R1-REVIEW-HANDOFF-01，正常单父提交、非强推及独立远端读回通过后开始正式复审。若失去在线能力，未预授权离线代归档人，按 §4.4 仅只读恢复、报告待确认，不擅自开始正式离线审核；如已发生同步失败标 GITHUB_SYNC_PENDING。主控完成本次授权归档后停止并行写入。

## 2. 定点复审矩阵（只读规则/差异）

| ID | 必核范围与判定 |
|---|---|
| R01 / IR-01 | G5 与 PM-002 §2、AGENTS、DL-MOD-002 相容：所有模型逐任务动态分配；当前负责人 UI/图像/美术/交互/表现层授权由指定 Gemini 执行；无明确授权的 Codex/DeepSeek/其他模型不得代写或整改。无额度、不可用或独立性冲突暂停受影响 UI 工作，不自动接管；仅负责人另行明确角色/范围、授权并归档读回后恢复，不能暗改冻结制度。以 C08 正反向对照核验授权/独审边界。 |
| R02 / OBS-01 | POLICY 文首条件式生效及 TASK §13 机械升格白名单与 PM-002 §4.5 相容：只允许独立状态行枚举变化、经授权的专项追加/新报告及冻结记录，正文逆转换逐字节一致；旧报告不动；额外差异停止；冻结、main 合并、tag 各自授权，合并时核验当时 main 祖先/实际拟合并差异与导航，禁止假定快进；未实际合并读回不生效。不执行升格或模拟写入，只静态核验白名单能否安全执行。 |
| R03 / OBS-02 | G6.2 昂贵套件由主控在任务书预先提出并经负责人批准；C05 相关反向：主控单方决定无效、输入漂移/UNKNOWN 必须新实测或 BLOCKED、原必验不可自行省略；REUSED_EVIDENCE 非新 PASS。 |
| R04 / OBS-03 | 160文件、R3来源11项明确仅示例，未来范围按真实基线，不改变四项复用条件。 |
| R05 / SHA 勘误 | 原报告 §1、§2 错写 d16a0ee72cec4411405792c8fec67fd6a3f23ddca；TASK §12 追加勘误为真实 d16a0ee72cec4411405792c83bb0e4b60f8c94b5；核对真实父链、原报告 blob 保持。 |
| R06 / 零退化 | 原独审交付→R1 两正常单父提交；仅 POLICY 三行替换（文首/G5/G6.2）、TASK 追加，原历史前缀不变。与原规范候选对照正文无其他差异；原 G1–G4、G6.1/G6.3、G6.2 四项复用条件、G5 其他语义及原独审已通过的结论保留；仅核对差异及相关逻辑无退化，不重复 G1–G6/C01–C08 全量审核。授权后仅复审任务书与合法追加事件，候选正文不得漂移。 |

每项记录条款依据、实际静态推演、STATIC_PASS/FAIL/BLOCKED/NOT_RUN；IR-01 独立关闭状态和 OBS-01～03 处置分别列出。发现确切新实质退化如实报告，不为文字润色扩大返工。未执行业务运行不得称运行 PASS。禁止修改候选、历史报告、冻结协议、业务/配置/测试、main 或 tag；不进行构建、业务回归、全仓历史重审、新验证器、冻结、发行、新业务或恢复 BE-010。

## 3. 交付

仅新增本目录 R1_INDEPENDENT_REVIEW_REPORT.md（接手身份、依赖、矩阵、缺陷/观察、限制、结论），追加 TASK.md 交付事件 PM-004-R1-REVIEW-DELIVERY-01。正常提交 Git、推送 docs/pm-004、独立读回远端 ref/提交/报告/blob/候选零漂移，保留过程证据、实际 SHA 和工作区状态；安全移除本人临时干净 worktree。最终裁决 PM-004-R1_INDEPENDENT_REVIEW_PASS / PM-004-R1_INDEPENDENT_REVIEW_REWORK_REQUIRED / PM-004-R1_INDEPENDENT_REVIEW_BLOCKED 三选一，必验静态通过且无阻断才 PASS，保留原 REWORK_REQUIRED 历史，未审核项目如实标注。完成即停止，主控预审及负责人最终裁决、必要工程核验、冻结、合并和新业务均需另行明确授权；不宣称 FINAL_PASS 或制度生效。
