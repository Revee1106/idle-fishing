# FE-UI-001 / CHECKPOINT-A-R1 工程验证

**FE_UI_001_CHECKPOINT_A_R1_READY_FOR_PREVIEW**。固定候选已实际运行，等待主控视觉预审。

- 固定代码候选 3d5d6738f0c4cb71f4ec7190b43dc3361241f981，单父 c9ecd01a62228f8787ffbdd836d8582dc3e60c35。报告归档以 dev/fe-ui-001 实际远端读回为准。
- Codex GPT-6.2 Sol High，已核验宿主 gpt-6.2-sol/high，会话 01a26a09-5166-7b72-b57f-2214b0d341ea，额度 UNKNOWN。Gemini 4 Neon (High) 原交付，会话 169ea1b6-a633-4257-986d-ce402b8b66d4，额度 UNKNOWN。主控 GPT-6.2，正式独审 UNASSIGNED。
- 工程收件依据 CHECKPOINT_A_R1_TASK.md、FE-UI-001-OWNER-A-R1-AUTH-01、FE-UI-001-OWNER-A-R1-SYNC-ROLE-01 及已读回的接手衔接事件。沿用负责人确认的本轮范围，已知未同步撤销、缩权和角色变更为 NONE。

## 预览入口

[开发版预览](http://127.0.0.1:8774/)。绑定 127.0.0.1:8774，HTTP 200，服务 PID 17540。关闭命令为 Stop-Process -Id 17540。服务退出后可用下列命令复现，建议在新 Chrome 档案打开。

~~~powershell
& "C:\Python312\python.exe" -m http.server 8774 --bind 127.0.0.1 --directory "E:\idle-fishing-fe-ui-001-a-r1-build\apps\game-client\build\web-mobile-fe003-dev"
~~~

## A-R01～05 工程验证

| 验收项 | 结果 | 实际结果 |
| --- | --- | --- |
| A-R01 资源入包 | PASS | 三目标各有 118 条 UI 路径映射，39 张源图与每个最终包逐字节一致。原 A 本地资源包同一配置中有 0 条 UI 路径。三尺寸均加载 38 个场景及 UI SpriteFrame。背景、钓鱼人、小猫、五个导航图标对应具体资源请求 HTTP 200，SceneWatercolorFallback 退出。[resource-bundle-map.json](evidence/checkpoint-a-r1/resource-bundle-map.json) |
| A-R02 导航与地区钓位 | PASS | 三尺寸五个导航均可见，430×900 逐一点击验证路由。通过路牌进入钓具，正常解锁并切换至清溪河湾／河湾浅滩。名称和场景图同步更新。[river-430x900.png](evidence/checkpoint-a-r1/river-430x900.png) |
| A-R03 Cocos 元数据 | PASS | 修复五个非标准 UUID 并补齐资源清单 .meta。全域检查 139 份 .meta，根 UUID 零重复，旧 UUID 无残留引用。实际三目标无 Missing Class，最终资产的 image、texture、spriteFrame 引用全量匹配。[meta-references.jsonl](evidence/checkpoint-a-r1/meta-references.jsonl) |
| A-R04 三尺寸实际运行 | PASS | 三尺寸实际开始、停止至 IDLE、商店往返。独立档案正常捕获 1 条，Lv.1→2、金币 300→350、鱼护 0→1，鱼护页确认 1 条。[catch-430x900.png](evidence/checkpoint-a-r1/catch-430x900.png) · [warehouse-430x900.png](evidence/checkpoint-a-r1/warehouse-430x900.png) |
| A-R05 构建与隔离 | PASS | 两项类型检查、A 专项 7/7、三目标来源和隔离、微信静态 10/10、正式 Web PRODUCTION_UNBOUND。既有来源脚本的范围内对照 6/6。历史六目标总控结果见下方。[gate-three.json](evidence/checkpoint-a-r1/gate-three.json) · [formal-unbound-430x900.png](evidence/checkpoint-a-r1/formal-unbound-430x900.png) |

## 构建、来源与保护范围

| 目标 | 脚本退出 / Cocos 原始退出 | 文件数 | 字节 | 包 SHA-256 |
| --- | --- | --- | --- | --- |
| web-mobile-fe003-dev | 0 / 36 | 143 | 3992278 | c53cd258ec39972b9527ccdffdc4b1f13863ab75e358c19cc724abc656bb347a |
| web-mobile | 0 / 36 | 143 | 3970503 | 1fde6843f1cd9571978332ae53edc17e424eb048cdebb7af18bd24a4ab61d212 |
| wechatgame | 0 / 36 | 155 | 3882450 | 7a40bd388cad4d60a0aaa529d3457150143cf487fb305b9bbc8835e83b1d60d8 |

- 开发工作区 E:\idle-fishing-fe-ui-001。构建在独立 E:\idle-fishing-fe-ui-001-a-r1-build 的 detached HEAD。Node v24.20.0、npm 11.4.2、TypeScript 5.9.3、Cocos Creator 3.8.8。
- npm ci、npm run typecheck:cocos、npm --prefix apps/game-client run typecheck、原 A 及本轮新增测试均退出 0。四项原断言未改，新增三项。项目 npm 镜像的 audit 接口返回 404，单次切换官方 registry 复测退出 0，0 项安全通报。[exit-codes.txt](evidence/checkpoint-a-r1/exit-codes.txt)
- 原构建脚本三目标均通过。逐目标和集中 verify-build-artifacts 均成功，三目标结构和带来源隔离均成功。微信主包 148 文件、3788.92 KB，静态检查 10/10。[isolation-with-provenance.json](evidence/checkpoint-a-r1/isolation-with-provenance.json) · [wechat-audit.json](evidence/checkpoint-a-r1/wechat-audit.json)
- 按原入口执行 verify-formal-artifact-gate-control。覆盖三目标的四目标带来源与结构对照、修改隔离副本和缺失来源记录的负向对照结果详见原 JSON。历史总控扩展到六目标，web-mobile-fe001-dev 在当前候选退出 34，参照原 A 候选复测退出 34。原 A 在同一 Cocos 脚本打包阶段已复现，判为历史范围问题。 本轮按三个正式任务目标交付。web-mobile-s0 未构建，完整六目标正对照仍未通过。[formal-controls/formal-artifact-gate-control.json](evidence/checkpoint-a-r1/formal-controls/formal-artifact-gate-control.json) · [reference-fe001-build.log](evidence/checkpoint-a-r1/reference-fe001-build.log)
- 核对相对接手基线的 13 条变更及各 blob。与原 A 对照，构建脚本仅新增两组各两行，保护路径零差异。BE-009 冻结代码 03c64fc6e1057c9cee8c813450d1b43b447384f4 是候选祖先，三个受影响目标均从冻结源码重建 160 文件／80 个 .mjs，组合指纹 3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9。固定材料 101 份，动态材料 5 份，哈希全部匹配。[intake.json](evidence/checkpoint-a-r1/intake.json)
- 构建来源记录保留 staging 清单 SHA-256 和文件数量。使用已核验的输入摘要、39 张源图与最终包字节对应作为可信输入证据。原脚本在退出时清理 staging。[resource-bundle-map.json](evidence/checkpoint-a-r1/resource-bundle-map.json)

## 真实浏览器与截图

| 截图 | 实际显示 | 加载帧 / 可见导航 | 已执行 |
| --- | --- | --- | --- |
| [home-430x900.png](evidence/checkpoint-a-r1/home-430x900.png) | 静水鱼塘 · 鱼塘岸边（近/浅） ▾ | 38 / 5 | 开始、停止、商店往返 |
| [home-360x640.png](evidence/checkpoint-a-r1/home-360x640.png) | 清溪河湾 · 河湾浅滩（近/浅） ▾ | 38 / 5 | 开始、停止、商店往返 |
| [home-320x568.png](evidence/checkpoint-a-r1/home-320x568.png) | 清溪河湾 · 河湾浅滩（近/浅） ▾ | 38 / 5 | 开始、停止、商店往返 |

- Chrome/158.0.8127.108 独立档案。实际验证地址 http://127.0.0.1:14857/ 与 http://127.0.0.1:14858/ 绑定 loopback，临时服务已关闭。使用实时时钟、正常自动 tick 与实际鼠标点击，读取只读状态。确认 BE-009 装配、真实 IndexedDB 库及 Web Locks 可用。运行时和浏览器控制台错误 0 条。[browser-run.json](evidence/checkpoint-a-r1/browser-run.json)
- 正式 Web 页面显示「正式版本暂未就绪 — 已安全保护」。正式状态镜像返回 PRODUCTION_UNBOUND、业务命令不可调度、ticker 停止、开发镜像缺席、IndexedDB 库为 0。实际点击顶部玩家胶囊后仍处于 boot，拦截持续可见。[formal-unbound-430x900.png](evidence/checkpoint-a-r1/formal-unbound-430x900.png)
- 430×900 有上下留边。两种较小尺寸的导航与路牌均可读可触达。设计对照见 [Gemini 原交付](CHECKPOINT_A_R1_REPORT.md) 第 6 节。
- 首次浏览器取证因切页后点击过早及将胶囊存在视为能调用业务而退出 1。使用实际路由等待、只读正式状态和点击复验后通过。首次资源映射读取已被原脚本正常清理的 staging，退出 1。改用构建时留存清单、可信输入摘要和最终输出比对后通过。复验沿用同一候选和相同的构建包。

## 未完成事项

- 既有 favicon.ico 返回 404，实测游戏可继续。
- NOT_RUN · 微信真机、完整性能、V01～10、D 阶段全量历史回归。主控视觉预审待进行。B/C/D、独审和最终验收尚未开始。BE-010 继续暂停。
- [SHA256SUMS.txt](evidence/checkpoint-a-r1/SHA256SUMS.txt)。远端提交与文件以独立读回为准。
