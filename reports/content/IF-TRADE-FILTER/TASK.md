# IF-TRADE-FILTER · 交易过滤与存档隔离专项启动任务书

## IF-TRADE-FILTER-START-01 · 2026-12-17 14:11:18 +08

**状态：仅启动归档与导航登记。不得开工。** 本文件是专项唯一任务入口；历史 SIM 裁决不迁移、不重复裁决。后续授权、变更、交付和证据须按 PM-002/PM-004 在获准路径内留痕。

### 本轮负责人授权与交接

- 负责人 Wenjie Wang 在当前主控对话选择「确认 NONE，授权启动归档和 main 指针」。确认自 SIM `66a971566cfef4787b5115ec54d9372903656914` 和 main `fe2e8f906fb84543c9e86aa822e8231325d2dd91` 至本次接手未同步事项 `NONE`。
- 当前主控（OpenAI Dot，GitHub 连接器）为本轮唯一写入者。权限仅限从 `025718fb204b07dab2bcfeeaeb6399b07c9edc16` 建 `dev/if-trade-filter`、单独提交本任务书，并在任务书远端读回后仅为本任务向 main 的 `PROJECT_CONTEXT.md` §5.0 指针表追加一行（入口 SHA 为本启动提交）。分别普通非强制更新并远端读回；登记不是合并。未指派工程实现者或独立审核者；未使用外部执行人、子智能体或本地环境。主控底层模型及额度未核实，记 UNKNOWN。
- 发现基线漂移、路径/所有权冲突、提交范围不符或读回失败，停止受影响步骤；报告实际进度，不补写无授权路径。

### 固定依据

- 规范分支：`dev/if-trade-filter`。唯一建枝父提交：[CONFIG 关闭点](https://github.com/Revee1106/idle-fishing/commit/025718fb204b07dab2bcfeeaeb6399b07c9edc16)。沿用已验收输入，不从 main、SIM、BE-010 或漂移后的分支头建枝。
- [负责人文稿接受裁决](https://github.com/Revee1106/idle-fishing/blob/66a971566cfef4787b5115ec54d9372903656914/reports/content/IF-CONTENT-P1-SIM/EVENTS.md#L1356)：`IF-CONTENT-P1-SIM-TRADE-R1-B-DOC-ACCEPT-01`。方案 B 固定候选 `aed04578703717cb1595889ea035e1c0eb8115a5`，仅作正式契约映射的文稿依据，R1-BLK-01 仅文稿闭合。
- 固定文稿：[契约 §5.3 与阶段 1 契约差异](https://github.com/Revee1106/idle-fishing/blob/aed04578703717cb1595889ea035e1c0eb8115a5/reports/content/IF-CONTENT-P1-SIM/TRADE_CONTRACT_CANDIDATE_V0.2_B.md)，SHA-256 `11305fb2ab6ac2c90c1e1425fc79e8a20cd930ab6c93dd140dde71ed3beebd74`；[阶段 1 任务书 R1（B）](https://github.com/Revee1106/idle-fishing/blob/aed04578703717cb1595889ea035e1c0eb8115a5/reports/content/IF-CONTENT-P1-SIM/TRADE_STAGE1_TASK_R1_B.md)，SHA-256 `6cc2c33bd15ec0473c4695284353f8c6fc9104905fdb7221f2d1656e557f2620`。独立定点复核归档 `401f519bedbde3ded1c7b899cdd90d8769571244`。
- BE-009 冻结基线 `03c64fc6e1057c9cee8c813450d1b43b447384f4`。其为 CONFIG 祖先；全 `packages/game-application/` 目录级零差异、工作区、工具链和实际运行环境留待获授权的 CP0 核验，不以远程比较摘要替代。

### 待批的后续门禁（不是执行授权）

1. 主干导航可恢复后，先审纸面映射：拟新增 `docs/interfaces/24-鱼护过滤与存档隔离.md`（再次核对编号），并同步 `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts`（逐字节一致）。正式映射前为设计、配置、应用、消费者及验收分别确定唯一负责人并授权；纸面差异不等于映射完成。
2. DEC-01：CP1 同一获批集成窗口落地必填 `ReadApi.catchFilter()`、应用真实投影和必要消费者适配。保持旧 `createReadApi(access)` 调用，V1 就绪显式 `UNSUPPORTED_FEATURE`，V2 从真实状态与配置只读投影。提前核实 `views.ts`、`application.ts`、只读代理、Node/Cocos 入口及 `MockApplicationApi.ts`。待单独授权的 Gemini 才能改前端；不得用空桩、可选接口、断言或跳验。旧生产 Cocos 桥接继续锁定 BE-009，不作为 V2 证据。CP2 才接通 `SET_CATCH_FILTER` 写入。
3. 保留方案 B、特殊色普通手售的显式整批确认和暂停/恢复边界。V2 仅 DEVELOPMENT/AUTOMATED_TEST，实验包、存档位置、域和锁隔离；不迁移、读写或替换 V1 存档。现有 V1 行为、原 CONFIG 与历史证据受保护，不涉及鱼市、鱼商、原模拟器、BE-010、UI、调参或发布。
4. 18 组 `V01–V04 / F01–F08 / R01–R06` 全部 `NOT_RUN`；验收等级和预算均未批准。F08 小限额附加用例仍仅 NB-08 建议。未来验证分列 V1 历史回归、当前候选真实 Node/Cocos 产物消费、实际客户端/平台覆盖；后者没执行仍为 `NOT_RUN`。保护玩家资产和核心玩法的必验不得放宽。

**本轮停止线：** 不授权正式契约生效、类型映射、阶段 1 实施、测试、预算、冻结、合并或发布；不改两稿、旧台账、源码、配置、UI 或其他治理文件。

## IF-TRADE-FILTER-CP0-READONLY-AUTH-01 · 2026-12-17 14:15:14 +08

- **负责人授权与接手。** Wenjie Wang 在当前主控对话选择「确认 NONE，授权登记只读 CP0」；自专项 `109a5562f7a573f0e71404b20959b9579f3a614a` 至当前主控接手未同步事项 `NONE`。当前主控（OpenAI Dot，直接用 GitHub 连接器）为本次唯一写入者，仅在 `dev/if-trade-filter` 的本任务书追加此事件，以 `109a5562f7a573f0e71404b20959b9579f3a614a` 为唯一父提交，普通非强制更新并独立远端读回。不修改 main 或其他文件；未启动执行者。当前主控实际底层型号和额度未核实，记 `UNKNOWN`。
- **任命及生效门槛。** 拟按本授权由 DeepSeek 4.1 Flash 1017（Qoder）仅执行 CP0 只读核验；不能以本次主控的 NONE 或历史选型确认替代执行者交接。先远端读回本授权，再由负责人核实 Qoder 的实际选型与额度可用，并明确自本归档 HEAD 至 1017 实际接手的未同步事项 `NONE` 或差异清单；缺项或漂移即停。实际型号、可用额度及接手尚未验证，精确余额不可见记 `UNKNOWN`。
- **固定依据与范围。** 启动基线 `109a5562f7a573f0e71404b20959b9579f3a614a`；依据原启动任务书的 CONFIG 固定关闭点、BE-009 冻结点和 B 两稿。只读核对 refs、工作区、upstream、stash、BE-009 祖先与 `packages/game-application/` 全目录差异、编号及双类型镜像；盘点应用投影、各代理、Mock、Node/Cocos 与真实客户端构建入口及写入责任边界；记录工具链与隔离、硬超时可行性，不执行验证。冻结生产桥接不作 V2 证据。出现漂移、差异或缺口如实报，不修复、不放宽验收。
- **交付和停止线。** 只交接手声明、只读命令与输出、差异/消费者清单、建议白名单和前置门禁。执行者不写 Git、不提交推送，不安装、编译、构建、测试、跑模拟或改工作树；不启动正式契约、类型映射、实现、阶段 1、冻结、合并或发布，不改 main、UI 或旧存档。18 组仍 `NOT_RUN`，预算未批准；归档回执另行授权。缺前置保持只读并报告，交付后即停。

## IF-TRADE-FILTER-CP0-READONLY-ARCHIVE-01 · 2026-12-17 14:49:29 +08

- **负责人确认。** 当前对话确认自专项 `36b839e68c85a6d6b3eef764f4fa1925e1359fde` 至主控本次接手未同步事项 `NONE`，接收 CP0 只读盘点并授权当前主控（OpenAI Dot，GitHub 连接器）为本次唯一归档写入者。
- **范围与产物。** 仅在本规范分支新增 [CP0 只读核验脱敏摘要](CP0_READONLY_SUMMARY.md) 并追加本索引。摘要区分主控远端核对、执行回执所述和未验证项；不上传原件或本机路径。固定单父、普通非强制更新、独立远端读回。
- **停止线。** 不判定工程验收或 CP1 就绪。18 组保持 `NOT_RUN`、预算未批准。后续兼容性只读核对须另行授权。本次不任命审核者或 Gemini，不启动正式映射、实施或测试，不改 main。

## IF-TRADE-FILTER-DEC01-FE-READONLY-AUTH-01 · 2026-12-17 14:55:39 +08

- **负责人确认与本次写入。** 当前对话确认自专项 `59d1655997f84edbbbda0885c92ff28bf1acf5d5` 至当前主控接手未同步事项 `NONE`。当前主控（OpenAI Dot，GitHub 连接器）为本次唯一写入者，仅在 `dev/if-trade-filter` 本任务书追加此任命。以该 SHA 为唯一父提交，普通非强制更新并独立远端读回；不改 main 或其他文件。
- **限定任命与开工门槛。** Gemini 4 Neon（High）仅执行 DEC-01 前端兼容性只读核查，不担任正式独立审核者、工程实现者或归档写入者。就任前核实登记后的专项实际远端 HEAD、固定材料可读性、实际选型及额度可用，并取得负责人从该登记 HEAD 至实际接手的 `NONE` 或差异清单；精确余额不可见记 `UNKNOWN`。本笔只登记，不代派发或启动；上述门槛未核实。
- **固定材料与核查范围。** 以 [CP0 脱敏摘要](CP0_READONLY_SUMMARY.md) 在 `59d1655997f84edbbbda0885c92ff28bf1acf5d5` 的版本、启动任务书固定 CONFIG/BE-009 基线与方案 B 契约 §2 为准。只追踪 V1 `MockApplicationApi.ts`、现有读取代理、冻结 BE-009 的 `BusinessRuntimeBridge.ts` 与实际导入和声明解析；分清可核验的源码/声明、运行时缺证和静态推断。只交付路径与行号、最小适配文件/责任边界、未来验证命令与阻断项。不默认增加生产代理、不替换冻结桥或指纹；材料不可读时停报缺项。
- **停止线。** 仅只读核查，不写 Git、不修改代码、UI、配置、生产桥或旧存档；不安装、不构建、不测试、不映射、不实施、不启动 CP1、不冻结、不合并。本次不批准预算；18 组仍 `NOT_RUN`。后续回执归档与实施授权另行决定。

## IF-TRADE-FILTER-DEC01-FE-READONLY-ARCHIVE-01 · 2026-12-17 15:25:21 +08

- **負責人確認。** 目前對話確認自 `9e369a0dae047e64d1583f43d148f1f5cbc34ae4` 至主控接手未同步事項 `NONE`；接收 Gemini 的 DEC-01 唯讀核查，授權目前主控（OpenAI Dot，GitHub 連接器）為本次唯一歸檔寫入者。
- **歸檔內容。** 僅在規範分支新增 [DEC-01 前端相容性唯讀摘要](DEC01_FE_READONLY_SUMMARY.md) 並追加本索引。摘要非原件，保留源碼核對、勘誤及未驗證項；原件未公開。固定單父、普通非強制推送並獨立遠端讀回。
- **停止線。** 不判定 CP1 就緒或工程驗收。18 組仍 `NOT_RUN`，預算未批；不改 main，不任命實作者，不批准正式映射、實作、CP1 或測試。

## IF-TRADE-FILTER-CP1-PLAN-01 · 2026-12-17 15:32:01 +08

- **负责人确认。** 自 `4123ab0346391125fc13886f9771fa6c813ef027` 至本次主控接手未同步事项 `NONE`；只授权当前主控（OpenAI Dot，GitHub 连接器）在专项分支为本次唯一写入者。
- **归档。** 仅新增 [CP1 同窗执行与验证待批方案](CP1_PLAN.md) 并追加本索引，固定单父、普通非强制推送、独立远端读回。
- **停止线。** 方案人员、路径、L3 与预算均待执行授权。本次不批准派发、正式映射、检出、实施、构建、测试、CP2/CP3，不改 main；18 组仍 `NOT_RUN`。

## IF-TRADE-FILTER-CP1-WINDOW-CONDITIONS-01 · 2026-12-17 15:40:22 +08

- **授权与交接。** 负责人于本对话先确认仅登记分项开窗条件，继而确认自专项 `a65b6e3a62d1545cc0aa631de80d6de85133f684` 至主控本次接手未同步事项 `NONE)。当前主控（OpenAI Dot，GitHub 连接器）是本次唯一写入者；仅在 `dev/if-trade-filter` 本任务书追加本事件，固定单父、普通非强制更新并独立远端读回。
- **待确认 A：契约。** 以 [CP1 待批方案](CP1_PLAN.md) 为据，正式契约与双类型镜像的写入授权仍待批准。先锁定方案 B §2、三份确切文件和唯一写入者；纸面计划与本索引均不使契约生效。
- **待确认 B：角色、文件和接手。** 先验证主控、Gemini 4 Neon（High）、DeepSeek 4.1 Flash 1017 各角色的实际可用性、模型和额度；Gemini 两份适配文件与独立检查入口分别列权；1017 的实验配置、非 UI 文件和集成验证分别列权，目录不作空白授权。每棒以前一棒实际读回 SHA 和负责人当次交接为准。未齐备时不开窗，中间态不作交付候选。
- **待确认 C：隔离、入口与预算。** 固定独立检出、窄前端入口、真实 Node/Cocos 产物与存档域、V1 对照和证据路径，核实宿主能强制终止整棵进程树。L3、阶段 3,600 秒、CP1 1,200 秒、单命令 900 秒且受两级剩余额度约束、零自动重试均为待批准提案。正式运行仅在权限、预算和入口齐备后开展。
- **停止线。** 本次登记不批准上述任一工程权限；不派发角色、不检出、不写正式类型、不实施、不构建或测试、不改变预算、不启动 CP1/CP2/CP3、不改 main。18 组保持 `NOT_RUN`。如发现范围或基线有变，先报告，不自行推进。

## IF-TRADE-FILTER-CP1-CONDITIONAL-WINDOW-AUTH-01 · 2026-12-17 15:45:41 +08

- **负责人确认与当次登记。** 负责人在当前对话选择「确认 NONE，按 A–D 有条件开窗」，确认从专项 `442729b3d92cb37d29bb99b88398b456b019b042` 至本次主控接手未同步事项为 `NONE`，同意下列具名角色、闭合文件、隔离检出、验证和预算，均受开窗前置约束。当前主控（OpenAI Dot，直接使用 GitHub 连接器）仅在 `dev/if-trade-filter` 本任务书登记授权；固定单父、普通非强制更新、独立远端读回。根据 [CP1 计划](CP1_PLAN.md)，本事件不记为已开窗。
- **A｜当前主控。** 窗口生效后，契约只改 `docs/interfaces/24-鱼护过滤与存档隔离.md`、`docs/interfaces/contracts.ts`、`packages/contracts/src/index.ts`；两镜像逐字节一致。专项本任务书的授权与交接仅由主控写。正式类型不在本登记提交写入，不改 main，不使 V2 在生产生效。
- **B｜Gemini 4 Neon（High）。** 前端适配只写 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts`、`apps/game-client/assets/scripts/app/ErrorMessages.ts`；独立核验文件只写 `tests/frontend/if-trade-filter/tsconfig.dec01.json`、`tests/frontend/if-trade-filter/mock-v1.test.ts`。不增生产代理，不碰 UI、冻结桥、旧测试或指纹。
- **C｜DeepSeek 4.1 Flash 1017。** 配置、非 UI 实现、集成核验是分别限定的权限。新实验包只新增 `config/rules/if-trade-filter/{identity.json,rules.json}`、`config/scenarios/if-trade-filter/{config.json,manifest.json,validation-report.json}`、`tools/if-trade-filter/pack/build-pack.mjs`。
  - 业务文件限 `packages/game-config/src/{schema,manifest,config-api,version-resolver}.ts`、`packages/game-core/src/engine/state.ts`、`packages/game-application/src/{application,ports,views,save-format,save-migration,save-repository,save-schema,save-validation}.ts`，及新 `packages/game-application/src/filter-save-binding.ts`；只做 CP1 版本、用途、初始结构、真实三槽、位置/域/锁绑定、投影。不放宽 V1、改公共 FilePort/旧锁或开放过滤写入；不改 Gemini 的文件。
  - 专用验证仅在 `tests/backend/if-trade-filter/cp1/` 新增 `v01-config.test.ts`、`v02-domain.test.ts`、`v03-reopen.test.ts`、`v04-structure.test.ts`、`read-api.test.ts`、`fixtures.ts`、`tsconfig.node-consumer.json`、`tsconfig.cocos-consumer.json`、`node-consumer.mts`、`cocos-consumer.mts`、`dist-consumer.mjs`；交付与证据限 `reports/content/IF-TRADE-FILTER/CP1_DELIVERY.md` 及同目录 `evidence/cp1/`。需要名单外文件即停报，不援引目录扩大代码授权。
- **D｜预算与验证边界。** 批准 L3 受影响专项及开窗后验证资源上限：阶段累计 3,600 秒，CP1 最多 1,200 秒；单命令取 900 秒及两级余额中最小者，自动重试 0。只验 V01–V03、V04 结构子集、DEC-01 与真实读取；前端窄检查不替代既定回归，V2 真产物必须分别验证 Node 和 Cocos ESM；旧冻结链不在专项运行。既定回归和 18 组门槛不删，现仍全部 `NOT_RUN`。
- **生效门禁与停止线。** 首个正式类型提交前，核实 Gemini 与 1017 实际选型、额度、材料可读及获准的独立可写环境，以及验证宿主可强制终止整棵进程树；隔离位置、域和锁须同源且与旧档不重叠。未核实不启动工程、不推正式类型。门禁满足后按主控 → Gemini → 1017 串行，每棒核对上一棒实际远端 SHA 和当次负责人交接，单一齐备候选才进入已批验证，中间提交仅 `INTEGRATION_PENDING`。不批 CP2/CP3、生产接入、冻结或合并；本登记未派发、检出、实现、构建或测试。

## IF-TRADE-FILTER-CP1-FE-PATCH-PROXY-AUTH-01 · 2026-12-17 16:07:09 +08

- **负责人确认与本笔范围。** 负责人在当前对话选择「确认 NONE，授权补丁代提交」，确认从专项 `f5b1db4b3d8c8ce2a0c3e1ffc187ef82bafd0e12` 至主控接手未同步事项为 `NONE`。当前主控（OpenAI Dot，GitHub 连接器）仅在 `dev/if-trade-filter` 本任务书追加 B 项写入方式变更；本登记固定单父、普通非强制推送并独立远端读回。
- **只变更 B 项落盘方式。** Gemini 4 Neon（High）仍是前端适配及测试补丁的唯一作者。因其同模型会话在 Plan Mode 不具备编辑能力，改由其在可读会话以文本交付一次性补丁，不退出换模、不绕过编辑限制、不操作仓库。本变更以同模型可读取实际契约基线并交付补丁取代 Gemini 同模型可写环境前置；不对其他角色生效。
- **开窗后的机械提交。** 仅当前主控代 Gemini 原样应用并提交，基于主控正式契约的实际远端读回 SHA（不是本登记 SHA），对照原文件标识、精确匹配行与上下文。限 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts`、`apps/game-client/assets/scripts/app/ErrorMessages.ts`、`tests/frontend/if-trade-filter/tsconfig.dec01.json`、`tests/frontend/if-trade-filter/mock-v1.test.ts`，单独单父提交，普通非强制更新，独立读回并对照补丁，分别记作者与实际提交者。禁止模糊应用、三方合并、顺手修补、换行归一化、扩大路径或与登记/契约混入同一提交；基线、路径或补丁任何一项不符，退回 Gemini 更正。
- **未变更的门禁与停止线。** `IF-TRADE-FILTER-CP1-CONDITIONAL-WINDOW-AUTH-01` 的 A/C/D、给定预算和既定验证不变。1017 的宿主硬超时整棵进程树和独立环境前置尚待核实；未齐以前不推正式类型、不派发工程。本次仅登记，未收到或应用补丁，未检出、构建或测试；18 组仍 `NOT_RUN`，不改 main、不进 CP2/CP3、不冻结或合并。

## IF-TRADE-FILTER-CP1-R1-REWORK-AUTH-01 · 2026-12-17 18:06:18 +08

- **负责人裁决与本次交接。** 自专项 `d3fa22653ee18753a806a5216b1800e7ec65b7fa` 至当前主控接手未同步事项 `NONE`。以该提交固定原 CP1 候选；预审结论 `CP1_REWORK_REQUIRED`，保留原候选、有效自测及原证据，不追认旧轮验收。当前主控（OpenAI Dot，GitHub 连接器）是本次唯一归档写入者，仅在本分支本文件末尾追加本事件，单一父提交、普通非强制更新、独立远端读回。
- **预算裁决与强制停线。** 旧轮按 1,477 秒连续墙钟入账，原 CP1 子上限超 277 秒；9 次非零退出及续跑如实保留，非自动重试或历史合规的追认。阶段总额 3,600 秒不变、不重置；若无其他计费，旧轮入账后阶段余额 2,123 秒。核实实际余额后从中划拨 CP1-R1 最多 600 秒，未核实不运行。从隔离候选首项 npm ci 或更早的生成/构建/验证开始连续计至停止，不暂停；单命令上限为 900 秒、R1 余额与阶段余额中最小值，由外层整树看门狗执行。固定唯一源码候选，仅一轮；任一非零退出、超时、证据缺失或候选变动，保全首份完整日志并停，零自动或手动续跑。
- **执行者与逐文件白名单。** 原 DeepSeek 4.1 Flash 1017（Qoder）仅作定点非 UI 返修与已批验证。仅改 `packages/game-application/src/{application,filter-save-binding,save-repository,save-validation}.ts` 和 `tests/backend/if-trade-filter/cp1/{fixtures.ts,v01-config.test.ts,v02-domain.test.ts,v03-reopen.test.ts,v04-structure.test.ts,read-api.test.ts,dist-consumer.mjs}`；仅新增本目录 `CP1_R1_DELIVERY.md` 和 `evidence/cp1-r1/`。名单外需求停报；旧交付、证据、契约、公共 FilePort、旧锁、Gemini 四文件、UI、生产链、main 不改。
- **定点范围和必验。** V2 仅可信隔离绑定和 DEVELOPMENT/AUTOMATED_TEST；应用、仓库、元数据域、物理位置、锁和激活版本同源，无绑定、错绑定和用途换标在业务文件访问前拒绝。V1/V2 双向和未知版本高低修订可信混槽须整域阻断，未决事务和写入后验证路径不得绕过；可信世代冲突须用合法封装样本，纯未决事务及合法 V1、V1 SIMULATOR 和 D04 兼容不变。V04 仍只做结构和可得相邻转换约束（水位不回退不复用、同版本同槽同内容、在途快照不改，保护合法历史副本），不实现过滤编辑。两可丢弃域分别新建、重开、删除、显式重建，旧域读、枚举、写、删为零并核对字节和清单。保留 V01–V03、V04 结构子集、DEC-01、真实读取及真实 Node/Cocos ESM 产物验证和重开实读；Cocos ESM 非真机。不得把旧候选自测替代本轮验证，不降低既定验收。
- **生效与停止。** 主控读回本登记后，1017 方可凭实际远端登记 SHA、负责人该棒 NONE 或差异、指定模型可用及隔离环境接手；缺项即停。执行者仅在规范分支依白名单 Git 提交、普通非强制推送与独立远端读回，回传源码候选与交付 SHA、父链、白名单、起止时间、退出码及证据；未跑记 `NOT_RUN`，公开证据脱敏、原件私留。交主控预审即停。本登记不等于实施、测试、通过或正式独审，不批准 CP2/CP3、生产接入、冻结或合并。

## IF-TRADE-FILTER-CP1-R2-G3-REPAIR-AUTH-01 · 2026-12-17 19:57:18 +08

- **负责人裁决与接手。** 自专项 `0c38537d95003f043694998a2deebfacec25d8c4` 至当前主控接手，未同步事项 `NONE`。负责人批准 PM-004 G3 的定点修补方案：先提交唯一源码候选并静态复核，不开验证窗口、不拨预算。当前主控（OpenAI Dot，GitHub 连接器）仅在本分支本文件末尾追加本事件；单父、普通非强制更新、独立读回。
- **PM-004 G3 取舍。** 保留 R1 原失败提交、有效证据和既定验收断言；R1 仍 `FAILED`，首项冻结哈希 `UNKNOWN`、余项据原记录 `NOT_RUN`，同步已解除，不追认通过。简化为先静态修补，再以固定提交、非空逐路径清单及哈希做未来验证冻结，不再用原嵌套引号脚本。严格隔离 V2，不碰旧档或合法 V1；无已知真实玩家资产事故，但绑定与混槽是既定阻断，不延期。CP2/CP3、真机和无关加固延期，不降低标准。阶段已计 1,565 秒；无其他用量则余 2,035 秒，本次拨给验证 0 秒。
- **执行者与闭合写入清单。** 原 DeepSeek 4.1 Flash 1017（Qoder）仅定点静态修补。可改 `packages/game-application/src/{application,filter-save-binding,save-repository,save-validation}.ts`，以及 `tests/backend/if-trade-filter/cp1/{fixtures.ts,v01-config.test.ts,v02-domain.test.ts,v03-reopen.test.ts,v04-structure.test.ts,read-api.test.ts,dist-consumer.mjs}` 中必要文件；不得扩路径，不写原报告、原证据、任务书、契约、公共 FilePort、旧锁、Gemini 文件、UI、生产链或 main。
- **定点修补与对照。** 消除仓储内部 `binding` 重名和 `resetFilterSaveBindingRegistry` 导出/引用断链，保留删除取证语义。V2 内部绑定校验实际端口、锁、域、位置、用途和激活版本，不以裸凭证代替；覆盖初始化及后续采纳、恢复，保留合法 V1 SIMULATOR/D04。普通重开、未决事务及写后验证不得绕过可信混槽和可得相邻转换门禁；保留合法历史副本，不以终态可见版本数替代相邻证据。只在既定范围保留或补齐最小失败/相邻合法对照，不启用过滤编辑。
- **生效、交付与停止。** 1017 以登记后实际远端 SHA 为接手点，另取本棒负责人 `NONE` 或差异，确认模型、额度和隔离条件；缺项、漂移或需扩范围即停。只做源码与 diff 静态核对，提交 Git 并普通非强制推送、独立远端读回，回源码候选完整 SHA、单父、变更路径、静态依据及拟用非空冻结清单；不安装、不生成、不构建、不做类型检查或测试，均为 `NOT_RUN`。交主控即停；不批准验证、CP2/CP3、生产、冻结或合并。

## IF-TRADE-FILTER-CP1-R2-V2-PAUSE-DECISION-01 · 2026-12-17 20:14:08 +08

- **负责人裁决与范围。** 负责人确认自 `79efb05ec58d20c66c93cb6db99434b0a918a9a3` 至当前主控接手未同步事项 `NONE`，接受 CP1-R2 静态预审建议：固定保留该源码候选及既有证据，V2 工作包隔离暂停。不裁定 CP1 通过，不降低验收门槛，不认定已发生玩家资产事故。当前主控（OpenAI Dot，GitHub 连接器）仅在本分支本文件末尾追加本裁决，单父、普通非强制更新、独立远端读回。
- **恢复门槛。** 暂停整个 V2 工作包不豁免已批准的阻断项。恢复须负责人另批；验证开窗前须先处理 V2 绑定贯穿初始化/采纳的边界、普通重开可得相邻状态的校验，并补足可实际观测旧域读、枚举、写、删为零的正反对照；既定存档安全门槛、相邻合法对照和未验项保留。本轮仅登记静态预审裁决，不将静态风险当实测事故；构建和测试均 `NOT_RUN`，历史 R1 失败记录及证据不改。
- **账目及停止线。** 阶段累计 1,565 秒，本次不拨预算。未授权修补、验证、CP2/CP3、生产、冻结或合并；本裁决不改候选、源码、报告、证据、V1、旧存档、其他分支或 main。
