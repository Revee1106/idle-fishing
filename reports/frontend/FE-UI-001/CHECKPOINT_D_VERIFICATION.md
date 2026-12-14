# FE-UI-001 / CHECKPOINT-D 工程终验（草稿，归档前补最终数据）

**FE_UI_001_REWORK_REQUIRED**（唯一实证缺陷：web-mobile-fe001-dev 确定性构建失败，待主控裁决；其余必验实际通过）。执行者：DeepSeek-Flash（Qoder CN Desktop 0.6.8，宿主登记模型 DeepSeek-Flash/内部键 dfmodel，会话 `bbe44eec-f9fe-4e30-a7a2-6d73c2e25241`；指定模型 DeepSeek 4.1 Flash 1017；「4.1/1017」子版本宿主未暴露 → UNKNOWN；额度 UNKNOWN）。

## 1. 授权与固定输入

- 依据 FE-UI-001-OWNER-CHECKPOINT-D-ROLE-02 / FE-UI-001-OWNER-CHECKPOINT-D-AUTH-02、[D 补充任务书](CHECKPOINT_D_DEEPSEEK_TASK.md)、[D 正式任务书](CHECKPOINT_D_TASK.md)、[TASK.md](TASK.md) 与 PM-002 §2–5。原执行者 Codex 的 D 阶段授权已即时撤销（未开始、无本地未同步交付，负责人确认）。
- 规范分支 `dev/fe-ui-001`，接手基线 `7996d826616e0d2c14f75ef79f654a912b4bb155`（主控归档）；固定代码/测试候选 `7a634657e3d404ecef0137f70910b3de1aa7eea5`；C-R1 工程交付 `b67adadb…`；唯一父链实测：7996d82→f6b01f2→b67adad→7a63465（每步单父，前两步各仅 +2 报告文件，b67adad +125 报告文件）。
- 固定依赖逐一核验（2026-12-14，`git ls-remote --heads origin` 共 56 heads）：main `cffdf148…`、BE-009 冻结 `03c64fc6…`/归档 `f152de61…`、FE-003 R3 代码 `c27b7ae0…`/裁决 `1df727d…`、BE-010 暂停 `3337c93…`（未接入）、UI-001 设计 `027fe25…`/批准 `2bba76e…`、P0 实测 `dd48d8b…`/裁决 `96adda3a…`、PM-004 `f3a8e4fa…`。BE-009 冻结与 FE-003 代码均为候选祖先。
- 负责人当次确认：除执行者及授权变更外未同步关键治理变更 NONE。

## 2. D0 公司电脑恢复

- 远端 main HEAD 核验后按 PM-002 恢复 PROJECT_CONTEXT/AGENTS/状态/计划/决策/问题/四份台账、PM-002 协议与冻结记录、A/A-R1/B/B-R1/C/C-R1 全部任务与工程报告、FE-003-R3 测试入口、BE-009 冻结材料、客户端 AGENTS。
- 工作区（只读盘点）：E:\idle-fishing main@6115f52（远端 main 祖先、落后 10、干净）；E:\idle-fishing-backend dev/be-010@0ddc4fa（落后 55、干净，暂停未动）；E:\idle-fishing-frontend dev/fe-003@6bed67c（落后 12、干净）；E:\idle-fishing-archive-fe003-company-20261208@512f0f66、E:\idle-fishing-f07r4-ds@b1531e9、E:\idle-fishing-r5a2-r4@1f45ee0（均 detached 干净）；C:\...\orca\...\挂机钓鱼@cffdf14（外部工作区，未触碰）。E:\idle-fishing-review、E:\idle-fishing-fe-ui-001、E:\idle-fishing-fe-ui-001-materials 原缺失。
- 新建专项工作区 E:\idle-fishing-fe-ui-001（worktree，dev/fe-ui-001 跟踪 origin @7996d82，干净）与独立 detached 构建目录 E:\idle-fishing-fe-ui-001-checkpoint-d-build（@7a634657）。
- 材料：外置目录重建 64 固定 + 1 动态，逐文件与固定 Git blob 一致（blob SHA-1 + SHA-256 双录），8 张设计原稿字节数与 GEMINI_HANDOFF §4 完全一致；原 README/MATERIALS.tsv/SHA256SUMS 及 101 清单摘要 034e8b3d… 本机不可得 → EVIDENCE_GAP，未重造未伪算（新清单身份见材料 README）。
- 工具能力：Git/GitHub（fetch/push/读回）、PowerShell 5.1、sha256sum、Node 24.20.0、npm 11.4.2、TS 5.9.3（lockfile）、Cocos 3.8.8、Chrome 159.0.8154.58、库内 CDP 自动化与 loopback 服务、E: 73GB 可用；无未批准安装或工具链变更。
- 接手事件 `FE-UI-001-DEEPSEEK-CHECKPOINT-D-HANDOFF-01` 已单父提交 `513b82aff267a05beea21326f829b2b5ba1aba66`、非强推推送、GitHub 独立读回一致（ls-remote + fetch + 文件内容核对）。复核时五关键词 ref 未漂移。

## 3. D1 构建与来源门禁

见 TEST_REPORT §1–3 与 ACCEPTANCE_MATRIX。要点：npm ci 与两项类型检查 exit 0；六目标中五目标 PASS（可信 provenance、候选 SHA 匹配、BE-009 指纹 verified）；web-mobile-fe001-dev 在 Cocos「打包脚本」阶段确定性失败（wrapper exit 34，2/2 复现，Cocos raw 34，产物被清理），与 C 阶段历史记录同源；六目标总控 OVERALL FAIL 仅此一项。四目标 full provenance PASS；微信静态 10/10；strict-cache PASS；favicon 404（历史保留）；测试后复验五目标 digest 不变、dirty=0。

## 4. D2 测试回归

- 历史 Node 11 组 142/142；FE-UI-001 专项 33/33；Chrome 25/10/7/8 全 PASS；OBS-05 18/18；正式 gate 对照 6/7（唯一 FAIL=fe001-dev 已知）；R3 来源 11/11 PASS（5998s）；verify:be009 246/246 + 消费者 + dist smoke PASS。
- X01 历史负向隔离：PASS（预期非零）——对 E:\idle-fishing-review-output\FE-002-R1\candidate 构建实际审计 exit=1、overallStatus=FAIL、命中 dev 泄漏，与历史一致。历史测试对历史报告的写入均经既有 redirect hook 重定向至一次性外部目录，原件未被覆盖（redirect.log 见 tests/D30 产物与 logs/redirected-reports）。

## 5. D3 真实游戏综合验证

主验运行：`web-mobile-fe003-dev`（可信构建），真实浏览器 CDP Input 真实鼠标点击、默认 ticker、真实时钟、独立临时 profile、loopback 随机端口；公开状态经宿主 harness 读取（getControllerState/getSnapshot），未使用写档/改时钟/伪造资源。

- P0-01～08、UI-R01～04、商店/加点/策略/锁定/批售/满仓/图鉴/水族馆/纪录/广告/后台/重开/离线均实际完成（详见 ACCEPTANCE_MATRIX 与 TEST_REPORT §8）。
- C-R1 防回归：本轮新证据 CR1-01～08 全 PASS；4 份真实报告、首次点击即最旧、11s 稳定阅读（rev/tick 推进、资产签名不变）、钓鱼中阅读、三尺寸实点、删档取消/确认（世代 1→3）、新世代报告前缀隔离。
- 正式包 `web-mobile`：`PRODUCTION_UNBOUND`、零 dev harness、禁用入口零效果。
- 历史 11865ms 与 33/33、RED 28/33 等旧证据原样保留；本轮结果独立单列，未复用。

## 6. D4 视觉证据与性能初测

- 七页对照截图 + 三尺寸截图（screenshots/，59 张）全部为真实运行采集；客观差异与主观待复核项见 ACCEPTANCE_MATRIX。
- 39 张 UI 图片：1,234,969 B，来源「Project Original (Generated)」，无第三方许可依赖；无自定义字体（系统回退）；动效为轻量 Tween。
- 性能初测：正式包冷/热 ready 7687ms/6606ms、资源 3,539,543B/59 项、rAF 21.4fps（avg 46.7ms，p95 66.7ms）、JSHeap 33MB；开发包 cold 11094ms、FPS 16.6、导航 556–1135ms、开始垂钓回执≈3.9s、后台 8s→恢复并出 2 报告。限制：无头 Chrome/软件渲染单机，不等同微信真机/多机型；不设新阈值。

## 7. 未关闭与缺口（保留）

- 历史：favicon 404、微信开发者工具/真机、真实广告 SDK、完整多机型性能、六目标总控旧失败（fe001-dev）、C 首次失败日志与修复前快照缺口、O-2..O-9 观察项。
- 本轮：fe001-dev 确定性失败（待主控裁决）；材料 101 清单 EVIDENCE_GAP（X01 已实跑通过，初盘“输入缺失”判定已更正）。
- 待主控：V01 视觉终判、fe001-dev 归属、留库鱼（保护/异色）名单细目、可读性主观项。

## 8. 预览与复现（若进程已关闭则按命令重启）

- 开发包（判读用）：`cd E:\idle-fishing-fe-ui-001-checkpoint-d-build && node apps/game-client/scripts/serve-web.mjs 4173` → http://127.0.0.1:4173/ （仅 127.0.0.1）；进程启动方式见运行记录，结束后可 `taskkill /PID <pid> /F`。正式包预览：把根目录指向 `apps/game-client/build/web-mobile` 的等價静态服务（本次 favicon 检查用过同法）。
- 构建复现：`node apps/game-client/scripts/build-cocos.mjs <target>`；测试复现见 TEST_REPORT 命令表。

## 9. 归档与读回

⟨待填：EVENTS 事件 ID、提交 SHA、远端 HEAD、读回结果、文件清单哈希⟩
