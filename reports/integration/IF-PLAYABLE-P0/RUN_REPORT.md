# IF-PLAYABLE-P0 运行报告

**IF_PLAYABLE_P0_RUN_READY** · 2026-12-12 Asia/Taipei

现有 FE-003 R3 隔离开发版已从固定代码重新构建并启动。真实 Chrome 完成首次建档及八项体验检查。核心玩法和本轮检查的存档、离线结算可用，正式场景与平台发行仍待各自验收。

## 直接开玩

- [打开挂机钓鱼](http://127.0.0.1:8765/) 。本次交付时静态服务只监听 `127.0.0.1:8765`，Python PID `18988`。
- 运行目录 `E:\idle-fishing-playable-p0`。静态服务根目录 `E:\idle-fishing-playable-p0\apps\game-client\build\web-mobile-fe003-dev`。
- 建议先执行下方 Chrome 命令，使用独立体验档。进入后直接点「开始垂钓」，初始已配免费通用饵。钓到鱼后可到「仓库」出售选中鱼；满仓暂停时，腾出仓位后点「继续垂钓」。

```powershell
& 'C:\Program Files\Google\Chrome\Application\chrome.exe' '--user-data-dir=E:\idle-fishing-playable-p0-local\chrome-p0-owner' '--app=http://127.0.0.1:8765/' '--window-size=460,940'
```

停止已有服务可用 `Stop-Process -Id 18988`。需要重启时运行下方命令，保留同一 URL 和 Chrome profile 即可继续原体验档。

```powershell
& 'C:\Python312\python.exe' -m http.server 8765 --bind 127.0.0.1 --directory 'E:\idle-fishing-playable-p0\apps\game-client\build\web-mobile-fe003-dev'
```

## 实测结果

操作由独立 Chrome profile 中的真实鼠标事件完成。竖屏视口 430×900，使用普通 URL、系统实时时钟和默认自动 tick。读回确认场景入口 `Fe003DevBootEntry`、装配 `EXPLICIT_DEV_REAL_ENGINE`、BE-009、存储 `READY`、IndexedDB `idle_fishing_fe003_dev_v1` 实例及实际 I/O、真实 Web Locks 和安全随机能力。游戏脚本异常 0；浏览器另请求了缺失的 favicon。

| 项目 | 结果 | 实测与证据 |
| --- | --- | --- |
| P0-01 建档与主界面 | PASS | 独立新档自动建立，Lv.1、300 金、免费通用饵、仓库 0/8。见[首次主界面](evidence/01-main.png)。 |
| P0-02 选择与挂机 | PASS | 切换候选地区、钓位，应用装备和鱼饵。鱼塘开钓后约 5.7 秒首次观察到鱼获，此时已有两条。停止后重新开钓，后来在河湾继续捕获。满仓后出售腾位，实点「继续垂钓」恢复。见[鱼获](evidence/04-catch.png)、[装备与河湾](evidence/10-gear-river.png)。 |
| P0-03 出售 | PASS | 出售一条 82g 鲤鱼，仓库 2→1，金币 350→371，Lv.3 和经验 20/150 均保持。见[仓库](evidence/05-warehouse-catch.png)、[出售后](evidence/06-sold.png)。 |
| P0-04 成长与消费 | PASS | 正常钓鱼升到 Lv.3 后分配 1 点力量，未分配点 10→9。买红虫饵 10 金、钓线 60 金、钓竿 80 金和拟饵 45 金；达到捕获条件后花 50 金解锁河湾并成功应用配置。见[属性](evidence/07-stat-allocation.png)、[商店](evidence/08-shop-bait.png)、[配置](evidence/10-gear-river.png)。 |
| P0-05 主要页面 | PASS | 仓库、属性、商店、图鉴/纪录、策略、广告、存档/报告、水族馆和其他主导航均可进入。图鉴显示已发现鲤鱼与未发现剪影。水族馆由空态购买 30 金基础淡水缸，实际移入一条鱼。见[图鉴](evidence/16-collection.png)、[水族馆空态](evidence/15-aquarium.png)、[策略](evidence/17-policies.png)。 |
| P0-06 切后台与重开 | PASS | 满仓后台仅记暂停与零收益；腾位继续后切后台约 10.2 秒，离线报告计 4 条、+234 XP，仓库 4→8、Lv.5→6。实际退出 Chrome 后约 24.4 秒发起同 profile 重开，金币仍为 338，最新报告计 4 条、+248 XP，仓库 4→8、Lv.6→7。停钓后两次查看报告，报告总数均为 3，资产保持。再次受控关闭前后，核对 338 金、Lv.7、经验、仓库 7 条及鱼缸 1 条均一致。见[重开主界面](evidence/19-reopened-main.png)、[脱敏观察记录](evidence/play-observations.json)。 |
| P0-07 无广告可玩 | PASS | 免费开钓与后续成长、交易、解锁和离线均实际发生。广告入口显示 `AD_UNAVAILABLE` 或暂无可领报告，相关按钮禁用，无广告请求或发奖。见[广告页](evidence/11-ads.png)。 |
| P0-08 界面与体验记录 | PASS | 归档本轮竖屏实测截图。两排底部导航及主要垂钓按钮可操作；重要反馈与调试文本并列，窄屏部分状态文案折行。见[主界面](evidence/01-main.png)、[广告页](evidence/11-ads.png)。 |

## 问题与下一步体验

| 复现 | 预期／实测 | 玩家影响与建议归属 |
| --- | --- | --- |
| 开钓至满仓，回到垂钓首页 | 应能快速理解如何恢复。实测有暂停原因、按钮和仓库入口，同时展示 `PAUSED`、策略和调试信息，恢复路径分散在两个页面。见[满仓状态](evidence/19-reopened-main.png)。 | 能继续。建议归属前端体验，优先把首次鱼获、满仓原因和「去仓库出售后继续」做成清楚的玩家指引。 |
| 商店买 1 个红虫饵后继续查看同一商品 | 购买后预期看到库存。实测商店回执成功且扣 10 金，同一商品仍显示「未拥有」，装备页显示库存 1。见[商店](evidence/08-shop-bait.png)与[装备](evidence/10-gear-river.png)。 | 易误以为交易未到账，可正常购买及继续。建议归属商店展示与文案。 |
| 首次打开游戏观察网络请求 | 浏览器的 `/favicon.ico` 请求返回 404，其余本轮游戏启动路径完成。见[网络记录](evidence/play-observations.json)。 | 仅站点图标缺失，游戏可继续。建议归属 Web 包装。 |

本轮路径未复现卡死、确认档丢失或重复离线收益。广告、正式 MainGame、微信包及真机、L5/L6 与正式内容为 `NOT_RUN`。未遍历全部鱼种、钓位、鱼缸或长时间离线边界。

## 构建与归档

- 固定构建 SHA `c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`，运行工作区 detached HEAD，前后受控源码与非忽略未跟踪文件零差异。FE-003 R3 裁决归档 `1df727d46759f5e0427a20c6e6f21c13722fa571`。
- BE-009 正式冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 为构建候选祖先；冻结归档 `f152de61fd5a4adeba14991e5dc3489d92eb0105`。保护路径零差异，运行时指纹对应 160 个文件。BE-010 RR4 S1 保持暂停，远端 `3337c9303d2f4107d13264f8287f83fd6443ceda`。
- Git 2.50.1.windows.1、Node v24.20.0、npm 11.4.2、TypeScript 5.9.3、Cocos Creator 3.8.8（`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`）、Chrome 158.0.8127.108、Python 3.12.6。
- `npm ci`、`node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev`、`node apps/game-client/scripts/verify-build-artifacts.mjs --targets=web-mobile-fe003-dev` 退出码均为 0。Cocos 原始退出码 36，由既有构建脚本判定成功。Cocos 提示使用默认插屏，产物校验通过。最终 25 文件、2,668,401 字节，逐文件路径、大小、SHA-256 匹配。[退出码](evidence/build-exits.txt) · [最终门禁](evidence/artifact-gate.json) · [实际构建来源](evidence/build-provenance.json)
- 原始日志 `E:\idle-fishing-playable-p0-local`。`npm-ci.log` SHA-256 `d5a54bc04afc86f5afa6e8f6d5194460660b0a69be85a25488063b44ae242dc0`，`build.log` `ab331ff501462a164ee042744a53b23baa3a22bfe311152610cd6d8331cb379b`，`verify.log` `3b5e913d96e793d912c0b3affab7040c20be015496b3d0ec03b4861ddd761b9b`。
- 验证浏览器 profile `E:\idle-fishing-playable-p0-local\chrome-p0-validation` 已正常关闭并保留。已有 `E:\idle-fishing`、前端、后端、审核工作区保持原 HEAD 与状态，审核区原有 31 个未跟踪文件保留。
- 报告工作区为 `E:\idle-fishing-playable-p0-report-02`，分支 `integration/if-playable-p0`。初次直接远端克隆无传输进度后中止，保留其目录，改用本地独立克隆及 GitHub 正常 fetch。接手归档及实际父链见 [EVENTS.md](EVENTS.md)，本报告最终 GitHub SHA 以推送后独立读回为准。负责人交接凭证的未同步变更为 NONE（限本任务）。
