# FE-UI-001 · CHECKPOINT D 完整功能与工程终验任务书

## 1. 授权与边界
2026-12-14 Asia/Taipei，依据 EVENTS.md FE-UI-001-OWNER-C-R1-ACCEPT-01、FE-UI-001-OWNER-CHECKPOINT-D-AUTH-01，原 [TASK.md](TASK.md) §2–7、PM-002 §2–5。负责人接受 C-R1 工程验证和主控预审，关闭 FE-UI-001-C-R1-01，接受 C，不安排 C-R2。D 是 FE-UI-001 同一任务的综合工程终验，不是独立审核、FINAL_PASS、冻结或发行。唯一工程执行/归档者 Codex GPT-6.2 Sol High（已登记实际 gpt-6.2-sol/high，会话 01a26a09-5166-7b72-b57f-2214b0d341ea，额度/服务档位 UNKNOWN，开工实核）。Gemini Neon High（Gemini 4 Neon (High)，实际会话 6f0c98f9-9f34-4c88-8206-0b0fa65cd5d5，额度 UNKNOWN）仍是唯一 UI、图像、交互、表现层及专项测试实现者，本轮不启动其整改。主控 GPT-6.2 负责裁决建议、任务书和授权归档，归档后停止写入；正式独审 UNASSIGNED，DeepSeek 无本轮授权。工程验证与正式独审严格区分。
Codex 仅可同步、固定候选构建、实际执行既有测试、浏览器验证、性能初测与本专项证据归档；禁止修改任何产品代码、UI、图像资源、测试、后端、公共契约、正式配置、存档机制、ticker、构建门禁、依赖及锁文件；禁止代修、弱化断言、伪造证据、改写历史报告。允许隔离外部临时浏览器操作/只读观测脚本及既有测试本来规定的隔离故障对照，不改变跟踪候选或正式测试，不作为产品实现。若原测试会写历史报告，用既有重定向或独立一次性目录保留原件并核对；不能安全执行则如实 BLOCKED。BE-010 暂停；不接入、不启动其他任务，不启动独审、冻结、合并 main、tag、正式发行。

## 2. 固定输入（不可替换）
- 规范分支 dev/fe-ui-001；授权前报告/接手 HEAD b67adadb96615f3a56a21e2beda6963513cd3316；唯一实际代码/测试构建候选 7a634657e3d404ecef0137f70910b3de1aa7eea5，前者唯一父为后者；主控本次核验两者间125个文件全部属本专项报告路径，不将授权或报告 HEAD 当代码候选。D 授权提交以实际远端读回为准。
- main cffdf148d2693914326aba8696452d2f55058572，56 heads（本次授权前远端枚举）；FE-UI-001 持久指针已存在；原入口 f6b538673a948f73f428a00ce2bd44df4eebfc49。BE-009 冻结 03c64fc6e1057c9cee8c813450d1b43b447384f4 / 归档 f152de61fd5a4adeba14991e5dc3489d92eb0105；FE-003 R3 代码 c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3 / 裁决 1df727d46759f5e0427a20c6e6f21c13722fa571；BE-010 3337c9303d2f4107d13264f8287f83fd6443ceda 暂停。
- UI-001 设计 027fe25b21d6c136c1bcf1c93102bc01a612556f / 批准 2bba76e54153f9e323b21601e7cb6180f277c23a；P0 实测 dd48d8b1027c1976c47296565cc72c04a43b7b09 / 裁决 96adda3a60da6feb273e79066079f537c35488d5；PM-004 f3a8e4fa6cbace154a45115ba35cf90a2358ab33。固定输入依 TASK.md，不合并其他分支。
- 必读实时 main PROJECT_CONTEXT.md、AGENTS.md、DEVELOPMENT_STATUS.md、DEVELOPMENT_PLAN.md、DECISIONS.md、ISSUES.md、相关决策/证据/缺口台账、PM-002 正式协议及冻结、原 TASK、EVENTS、A/A-R1/B/B-R1/C/C-R1 的全部任务、交付、工程报告和证据清单、FE-003-R3 TASK/TEST_REPORT/裁决、BE-009 FROZEN_BASELINE、候选客户端 AGENTS.md、既有脚本与公开 API。逐项保留原历史失败及延期。

## 3. D0 公司电脑恢复与接手门禁
负责人披露公司电脑尚未同步；主控未实测本地。先只读盘点 E:\idle-fishing、E:\idle-fishing-backend、E:\idle-fishing-frontend、E:\idle-fishing-review、E:\idle-fishing-fe-ui-001、E:\idle-fishing-fe-ui-001-materials 及实际相关 worktree：路径、根、分支、完整 HEAD、upstream、ahead/behind、status（含未跟踪）、stash、既有进程及外置材料。记录缺失，不读取无关隐私。不得覆盖用户工作、不 reset --hard、clean、自动 stash/pop、rebase、force、跨任务切换、修改全局 git/代理或清理旧进程。正常 fetch 获取固定对象，完整枚举远端 heads；仅干净且可快进的本任务归档分支可 ff-only 到经核实 D 授权 HEAD；不强制同步其他工作区。目录缺失/冲突使用新的唯一空目录与独立 clone/worktree；必要时新归档 clone 不覆盖旧文件，若同任务有未知未同步变更或并发则停止并报告。
核对原 C-R1 归档、代码候选、授权、main 指针、保护依赖及材料清单；保留固定101份材料清单哈希 034e8b3d25c6958040731f6cf9de6dc4716064a9ca6694c25841f4ccaffa2f78，动态材料按现行远端逐文件复算；缺失原件如实标记，不能重造。核实实际 Codex 会话/模型、负责人本次确认 NONE 的适用性；同一授权推进产生的纯归档 HEAD 经核对后接手，若再次中断或实质变化按 PM-002 §5 重新确认。先在 EVENTS.md 追加 D 接手（本地状态、模型/权限、候选、材料、未同步事项），正常单父提交并推送、独立读回后才开始 D1。另建干净 detached 候选构建目录（建议 E:\idle-fishing-fe-ui-001-checkpoint-d-build，冲突换唯一空目录），绝不在归档 HEAD 构建。记录实际工具版本、环境和退出码；历史 Node 24.20.0 / npm 11.4.2 / TS 5.9.3 / Cocos 3.8.8；缺工具停止对应门禁，不改脚本或依赖。D0 不通过不进入依赖阶段。

## 4. D1–D4 综合验收（原 TASK §6 V01–V10 不降级）
每项记录 PASS/FAIL/BLOCKED/NOT_RUN、命令、候选、环境、期望/实际、证据路径。历史结果仅作对照，不能代替本次运行。
V01 真实 Cocos 七页逐页截图对照固定设计稿、风格与资源来源，记录取舍、可读性、风格一致性；不以概念图替代运行。
V02 按 P0 TASK P0-01～08 全闭环：合法新档/免费饵、地区/钓位/装备与饵选择、开始/停止/继续、真实捕获、出售、成长/加点、合法购买/解锁、鱼护/图鉴/水族馆、正常后台/重开及离线、广告不可用。以实际公开状态核对；达不到必要业务条件则明确 BLOCKED/NOT_RUN，不刷档/改时间/造奖励。
V03 UI-R01～03、权威数据、成功/合法拒绝/空态、批售仅普通未锁鱼、确认/取消/资产差额、锁定鱼保护、图鉴隐藏信息及真实稀有度、广告不发奖；不混淆鱼种稀有度/重量/体色。对照公开 API 和真实命令回执。
V04 满仓恢复跨页、停止后继续捕获、消耗饵与拥有/库存的区别、25/60格等历史 B-R1 场景按实际合法路径重验、主要按钮/操作可达、玩家文案；检查 A/B/C 全检查点矩阵（含已关闭 R1 问题），不重开已关闭事项除非新证据显示回归。
V05 430×900、360×640、320×568 均真实浏览器实点关键操作和详情，安全区/胶囊按可得公开平台信息及原模拟验证，记录模拟与真机边界；禁止遮挡、截断、重叠。UI-R04。微信工具与真机未执行标 NOT_RUN，不外推。
V06 39张既有 UI 图片及实际使用资源、来源/许可、纹理尺寸、文件字节/包大小、动效、字体回退；对照固定设计和实际包，不凭空补许可。无业务副作用。
V07 对 FE-003 固定父基线与 BE-009 冻结核验祖先/保护路径零差异，160文件真实运行时指纹及来源、正式未绑定 PRODUCTION_UNBOUND、无开发入口/测试标记/存档/业务调度混入；构建脚本与门禁按原任务允许边界核对。候选至授权与终验归档只有授权报告路径变化；不改任何跟踪代码/测试。
V08 按 FE-003-R3 TEST_REPORT 原入口重跑历史 Node 11组142项（36+32+19+11+6+5+5+3+6+13+6，末组 fe-003-r2/r2-02-provenance.test.mjs；原 fe-002-r2 等价句柄保留）；FE-UI-001 33项专项原入口全部执行，按实际数量及结果报告。FE-003 Chrome persistence 25、R2 10、R1 7、R3 recovery-owner green 8、OBS-05 lifecycle 18，按原脚本/固定归档原件；R3 产物来源11项、正式 gate 7 对照及历史负向隔离按原规范执行；npm run verify:be009 按现有冻结入口，记录完整实际通过数、消费者与 dist smoke，不把历史246/813/1059当本轮实测。历史故障控制限独立测试隔离，不作为普通体验证据。不可安全复现的必验不得省略或冒称 PASS。
V09 真实逐页截图、三尺寸、关键状态、短运行记录及公开数据前后投影，记录真实操作路径、浏览器环境、独立 origin/profile、复现启动命令、实际退出码/日志。不得提交完整游戏存档、浏览器 profile、凭证或无关隐私。
V10 npm ci、npm run typecheck:cocos、npm --prefix apps/game-client run typecheck；逐一真实运行 node apps/game-client/scripts/build-cocos.mjs <target>：web-mobile、wechatgame、web-mobile-fe003-dev、web-mobile-fe002-dev、web-mobile-fe001-dev、web-mobile-s0。逐目标可信来源、原 verify-build-artifacts.mjs 六目标总控、audit-build-isolation.mjs 四目标、verify-wechat-build.mjs 微信静态、sync-be009-runtime.mjs --build/--strict-cache 及历史回归后完整产物门禁复验。记录真实包装器与 Cocos 退出码、产物文件数/字节/哈希、源 SHA、校验 JSON；严格按既有门禁判定，不将 Cocos 特定退出码或旧包直接当 PASS。favicon 实际 HTTP 验证，记录是否404；未通过不擅修。只允许真实可信包 loopback 预览。性能初测同设备同包记录加载（冷/热条件）、实际帧率/帧时间、交互响应、资源/纹理/包体、可取得内存、背景/离线恢复条件及采样窗口；不新设绝对阈值，不宣称正式多机型性能通过。

### C-R1 防回归（D必验）
普通真实 UI、默认 ticker、实际时钟、独立新档合法获得至少4份报告；首次点更早一页进入第4份，停钓稳定阅读至少10秒且实际 revision/tick 推进；详情关闭/返回/再翻页，垂钓中刷新、三尺寸及同档选中保持；资产、命令序列与真实公开投影对照；删档取消保留，确认删除清空，显式新档世代隔离；执行 CR1-01～08 原有专项和合法反向验证。不用直接写档、注入时间或禁用 ticker 达成真实流程。历史 C-R1 28/33 RED、33/33 GREEN、136/136十组及11865ms原证据保留，本次结果单列。历史 RED 原件不得改写；D 不新增测试或重做候选。

## 5. D5 交付、状态与停止
仅 dev/fe-ui-001 本专项：EVENTS.md 追加接手/阻塞/交付；新增 CHECKPOINT_D_VERIFICATION.md、原 TASK §7 规定的 IMPLEMENTATION_REPORT.md（索引 Gemini 原件及取舍，不冒充实现者）、TEST_REPORT.md、ACCEPTANCE_MATRIX.md（V01–10、UI-R01–04、P0-01–08、A/B/C及CR1、各测试门禁逐项）和 evidence/checkpoint-d/** 脱敏证据与 SHA256SUMS.txt。不得覆盖已存在历史原件或改他任务报告；必要日志仅明确文件受控纳入，不改 .gitignore。不提交构建包、缓存或测试档。注明实际预览 URL/端口/PID（若运行）/停止方式及公司电脑实际复现命令。固定构建候选不变，报告 HEAD 单独记。每次提交前核对授权、远端 HEAD、允许路径及旧内容前缀；非 force 单父提交、推送、独立读回 ref/commit/文件、复算证据清单、检查所有非白名单差异和 main/BE-010/依赖未变。
原 TASK §7 状态：FE_UI_001_READY_FOR_REVIEW 仅全部必验通过且剩余明确不属必验；FE_UI_001_REWORK_REQUIRED 有须主控裁决的实证缺陷；FE_UI_001_BLOCKED 前置/关键路径阻塞；FE_UI_001_PARTIAL 部分验证未完。任何失败或 NOT_RUN 必验不得标 READY。资产丢失、重复收益、核心卡死、数据失真、关键路径不通、保护范围破坏、授权/候选/实际模型不符、用户数据风险、未知并发、归档失败均停止受影响动作；只记录缺陷（稳定 ID、严重性建议、复现、实际/预期、影响、证据），不修、不派 Gemini；归档失败 GITHUB_SYNC_PENDING 并提供补档任务。发现缺陷后由主控裁决与负责人另行授权。保留历史六目标总控旧失败、web-mobile-s0 未构建、favicon 404、C 首次失败日志/修复前快照缺口、微信开发者工具、微信真机、完整性能、原 P0/FE-003 及所有其他未关闭事项/证据缺口/NOT_RUN；本轮新增实测与历史状态分开，不抹除旧证据，不自动关闭历史问题。终验报告后停止，等待主控预审及负责人裁决。正式独审、冻结、合并 main、tag、正式发行、BE-010 恢复及后续任务均未授权。
