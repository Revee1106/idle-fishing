# FE-UI-001 / CHECKPOINT-A-R1 · 定点整改任务书

## 1. 目标、基线与角色
本轮只关闭 A 阶段实际插画未打包、底栏与地区路牌不可见、资源元数据异常，完成真实视觉样板和原有业务冒烟；不是新任务 ID，不新建分支，不扩大到 B/C/D 或重绘整套设计。继承 [TASK.md](TASK.md) 全部既有边界及 [EVENTS.md](EVENTS.md) 最新授权。原 A 工程报告 [CHECKPOINT_A_VERIFICATION.md](CHECKPOINT_A_VERIFICATION.md)，原证据 evidence/checkpoint-a/ 原样保留。
- 规范分支 dev/fe-ui-001；负责人指定固定整改报告基线 091d1fdad98dfef111a8bd8cc4feed3ccf1383b9，原代码候选 dbfc09410da54ffc7464ee390cd08d816b9d42ea；实际授权归档父 HEAD b5998253366d1caa7b69ef6cf2c3c693e93a96dc（单父为指定基线，仅 EVENTS.md 新增 UI 独占限制、代码零差异）。实际接手须采用本任务书/授权归档读回后的最新 HEAD，保留历史，不回退至旧报告基线。
- main cffdf148d2693914326aba8696452d2f55058572；FE-003 R3 原始代码 c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3，裁决 1df727d46759f5e0427a20c6e6f21c13722fa571；BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4，归档 f152de61fd5a4adeba14991e5dc3489d92eb0105；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 暂停不接入。UI-001 固定原稿 027fe25b21d6c136c1bcf1c93102bc01a612556f、裁决 2bba76e54153f9e323b21601e7cb6180f277c23a；P0 原实测 dd48d8b1027c1976c47296565cc72c04a43b7b09，裁决 96adda3a60da6feb273e79066079f537c35488d5。
- Gemini Neon High 唯一 UI/UX、美术图像、视觉风格、交互、表现层实现及整改者，且为本轮新增白名单代码唯一修改者。Codex GPT-6.2 Sol High 只负责工程接手、串行 Git 原样收件/提交/推送、固定候选构建、客观实测/截图/证据；绝不设计、生成或改绘美术、提出替代审美、调整布局/样式/交互、代修 UI 或编辑 Gemini 的代码。额度不足暂停，不得由 Codex 顶替。GPT-6.2 主控负责本轮授权/任务书归档、预审；正式独审 UNASSIGNED。执行时如实记录实际模型、会话、额度；本轮不是独审。
- Codex 先从实际 main PROJECT_CONTEXT.md 恢复，核对完整远端 heads、本任务 TASK.md/EVENTS.md、本任务书、PM-002 §2–5、AGENTS.md、固定设计与原报告；在现有 E:\idle-fishing-fe-ui-001 开发区核对工作树及未同步成果，按正常快进同步获准新 HEAD 和动态材料（固定 101 文件保持不变），不覆盖本地改动。负责人本次 NONE 确认见授权事件；核对两者实际模型、会话与接手条件并先将必要接手声明/事件归档读回，再让 Gemini 开始。若同一已核验会话继续，记录本轮授权衔接及实际基线即可，不重复要求同一有效授权；未知漂移/中断/切换按 PM-002 §5。Codex 与 Gemini 不并行编辑。

## 2. A-R01：真实美术资源纳入构建
唯一新增代码权限：apps/game-client/scripts/build-cocos.mjs 的 FORMAL_CORE_ASSETS 及 TARGET_ASSET_ALLOWLISTS['web-mobile-fe003-dev'] 各增加且仅增加 'resources/ui.meta' 和 'resources/ui'（路径相对于 assets/）。FORMAL_CORE_ASSETS 被正式 web-mobile 与 wechatgame 共用，二者继承新资源为预期；其他目标白名单原样保留（历史目标若已有广义 resources 路径不改）。不放宽为整个 assets、resources 或 scripts，不修改 staging 复制、排除规则、构建目标、产物来源/完整性校验、审计脚本、冻结运行时、失败清理及退出语义。不得把新增权限泛化为构建工具修改权。本轮不为 favicon 扩大范围或顺手整改既有 404，保留原 TASK.md 对后续 favicon 的有限授权。
- 检查新增目录全部实际文件：仅合法视觉资源及必要元数据（含已有清单）；禁止脚本、dev/test/mock、配置夹具、敏感文件、完整概念稿等混入。原 39 PNG 来源/许可/尺寸/哈希核验；不无故重新生成，若因明确缺陷确需视觉调整只由 Gemini 完成，记录依据与更新清单。无资源打包所需理由不得扩大目录或文件范围。
- 实际干净构建 web-mobile-fe003-dev，保存暂存资源清单或等价可信输入证据、最终 resources bundle 中对应关键资源/UUID/路径的实际映射、产物来源与完整性通过记录。不得以临时复制到构建输出、关掉 fallback、硬编码成功或只看到文件存在替代实际加载。正常加载完成后场景背景、角色、小猫、图标等实际加载显示，SceneWatercolorFallback 退出；保留合法加载/失败降级，失败时不会破坏核心业务。保留原 A 未包含资源的 RED 证据，至少复核实际候选对应证据和修复前后差异。

## 3. A-R02：导航和地区路牌
Gemini 独立排查 HealingComponents.ts、FishingMainPanel.ts 等现有 UI 范围；主控静态观察根 Sprite alpha=0 是可疑原因而非已实测结论。以真实渲染为准，背景透明不得吞掉子节点文字与图标；可以分离背景/点击容器/图标文字，但由 Gemini 自主确定具体实现和视觉细节。不得只把文字强行覆盖或增加不可见点击区。五个底部入口（垂钓、鱼护、钓具、商店、收藏）选中/未选中状态均可见、可读、可触达；实际点击各入口并回主页，合法禁用状态有清晰反馈，保留原路由与强制状态拦截。地区/钓位显示真实 ReadApi/现有合法状态，进入对应选择入口，切换合法钓位后名称更新；无可切换的合法钓位则披露条件，不造数据。保持 UI-R01～04、GAP-01～05 延期，原操作与已批准视觉方向不变。

## 4. A-R03：Cocos 元数据
原 asset-check.json 五个非标准根 UUID：scripts/ui/panels/scene.meta、scene/FishingSceneStage.ts.meta、ui-kit.meta、ui-kit/HealingArtLoader.ts.meta、ui-kit/HealingComponents.ts.meta（均相对于 assets/scripts/ui/panels 的相应位置）；另 resources/ui/ASSET_MANIFEST.json 缺 .meta。使用 Cocos Creator 3.8.8 实际导入生成/修正合法稳定 UUID，核对所有受影响引用、根 UUID 全域重复情况与子资源引用的正确性，不随机重置无关既有 UUID。清单若留在资源目录须有正确 .meta。检查真实编辑器/CLI 导入日志、SpriteFrame 加载与实际图像，证明无相关导入/引用缺失，不仅正则检查。原候选 CLI 已成功，不虚报原来发生导入失败。

## 5. A-R04/A-R05：真实运行验收及针对性构建回归
Codex 收件后核对原 A 候选/本轮固定基线至新候选的完整 diff，build-cocos.mjs 仅上述四条新增白名单项；原 TASK.md 保护范围零差异（明确唯一新增例外），后端、契约、配置、冻结 runtime、旧测试断言、校验脚本不变。Gemini 可在新增 tests/frontend/fe-ui-001/** 补充最小实际可验证断言，不改历史断言。实际 npm ci、npm run typecheck:cocos、npm --prefix apps/game-client run typecheck、既有 A 专项 4/4 及新增相关测试，记录真实退出码及通过数。
- 必须执行干净 web-mobile-fe003-dev、web-mobile、wechatgame 三目标现有构建及各自实际产物来源校验（verify-build-artifacts.mjs --targets=web-mobile-fe003-dev,web-mobile,wechatgame 或现有等价逐目标命令）；执行受影响正式 Web/微信及开发目标既有构建隔离检查、微信静态审计、既有来源门禁相关回归/负向对照，按仓库原入口，保持失败封闭和禁止内容隔离；验证正式入口仍 PRODUCTION_UNBOUND、无开发夹具/模拟或越权写入，冻结 BE-009 160 文件组合指纹 3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9 保持。若测试依赖其他目标实际前置产物，可使用既有命令构建这些前置，不修改其白名单；其余历史全量回归仍为原 TASK.md D 阶段硬门禁，不在本轮宣称完成/豁免。不能仅用静态 diff 冒充正式包安全检查。
- 固定提交的干净可信 Web 包，独立 profile/loopback，默认实时时钟/autoTick，不使用 harness 修改状态或用户旧档。三尺寸 430×900、360×640、320×568 正常资源加载后实际主页截图，五入口及地区路牌可见且可操作，三尺寸开始/停止及商店往返，至少一条真实捕获、鱼护与已确认数据变化；不强制指定鱼种/重量/奖励，不造业务数据。记录截图对应真实代码 SHA、包摘要、来源记录、实际运行日志和必要资源节点/加载证据。提供与原设计稿（01 主界面及 08 风格规范）对照的 Gemini 实现自述；Codex 仅采集客观运行证据、记录可见/缺失/裁切/重叠，禁止提出审美替代或编辑图像。真实微信真机/完整性能/最终 V01–10 若未做保留 NOT_RUN，微信构建静态检查不等于真机。
- 必验失败/资源仍缺失/占位未退出/导航或名称不可见/保护边界不符不得 READY；不因测试通过而关闭实际视觉缺陷。若加载失败对照可利用隔离测试环境合法缺资源场景，不篡改正式候选/可信产物记录。

## 6. 交付及停止
Gemini 在本任务目录新增 CHECKPOINT_A_R1_REPORT.md（A-R01～05、变更路径、资产及引用、设计对照、实际自测、未完成）；Codex 新增 CHECKPOINT_A_R1_VERIFICATION.md、evidence/checkpoint-a-r1/ 真实最小日志、截图、校验 JSON、哈希清单，追加 EVENTS.md 候选/结果。旧 A 报告/证据、静态 TASK.md、本任务书不改写。Codex 唯一候选提交者，正常非 force 提交推送，核对实际远端 ref/单父链/完整路径/保护范围/证据，区分固定代码候选与报告 HEAD；失败 GITHUB_SYNC_PENDING，停止依赖工作。通过为 FE_UI_001_CHECKPOINT_A_R1_READY_FOR_PREVIEW；未通过 REWORK_REQUIRED/PARTIAL/BLOCKED（明确理由）；等待主控实际视觉预审，不直接进入 B，不自行 FINAL_PASS、独审、冻结、合并 main 或 tag，不启动 BE-010。主控视觉预审仅限定 A 阶段，不把本轮测试冒充全部 V01～10 验收。所有原 TASK.md 未授权事项继续有效。
