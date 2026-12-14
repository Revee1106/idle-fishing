# FE-UI-001 · Checkpoint D 验收矩阵（草稿，归档前补最终数据）

固定候选：7a634657e3d404ecef0137f70910b3de1aa7eea5
执行：DeepSeek-Flash（Qoder CN Desktop 0.6.8，会话 bbe44eec-f9fe-4e30-a7a2-6d73c2e25241）
构建工作区：E:\idle-fishing-fe-ui-001-checkpoint-d-build（detached，tree ef0815b3）
运行包：web-mobile-fe003-dev（143 文件 / 4,103,933 B / 20e5a49b…）与 web-mobile 正式包（143 文件 / 4,082,150 B / 5359731…）

状态图例：PASS / FAIL / BLOCKED / NOT_RUN / PASS*（客观验证通过，最终判定或视觉质量待主控复核）

## V01 视觉与设计一致性 —— PASS*

- 七个页面（垂钓主页、鱼护满仓、商店、水族馆、图鉴纪录、离线简报、钓具整备）均以真实运行截图采集：core-10-page-*、long2-02-full-25-banner-430、flows-01-shop、long2-08-aquarium、flows-08-collection、cr1b-02-report-4th、flows-03-gear。
- 三视口截图（430×900、360×640、320×568）见 screenshots/ 与 d3-long2/d3-core/d3-sizes 数据。
- 客观差异与取舍：加载完成前有短暂空背景；水族馆入口位于收藏二级页签；离线简报与存档设置同页（上半区报告/下半区存档）。风格一致性、可读性等主观项列主控待复核。
- 设计稿未充当运行证据；概念稿仅用于对照。

## V02 P0-01～08 真实闭环 —— PASS

| 项 | 结果 | 实测证据 |
|---|---|---|
| P0-01 新档与免费基础饵 | PASS | 全新 profile 首次 boot 生成新档：金 300、Lv1、免费饵，直接开始垂钓并真实捕获（d3-core init/cycles；d3-long2 fill-25 全程未购买即可抛竿） |
| P0-02 地区/钓位/装备/鱼饵选择 | PASS | 钓具页真实切换并「提交配置」：首次对未准入配置收到合法拒绝 NOT_OWNED「selection is not admitted」；购入精制红虫饵后提交成功，selection.baitId=bait.consumable（d3-long gear-apply） |
| P0-03 开始/停止/继续与真实捕获 | PASS | 多轮真实点击 开始/停止/继续；默认 ticker 真实捕获；停止后 IDLE；继续后再次捕获（d3-core/d3-long2 resumed-catch） |
| P0-04 交易/加点/购买 | PASS | 商店 购买×1 300→290、饵 0→1；购买×5 290→240、饵 1→6；ALLOCATE 力量 +1（unspent 20→19）；鱼获批售 944→2167 等（d3-long/d3-long2） |
| P0-05 鱼护/图鉴/水族馆 | PASS | 鱼护锁定→批售排除锁定鱼；24/53 条批售确认；图鉴/成就/纪录读取公开数据；鱼缸购买 -30 金→5 空间→入缸 1 条（d3-aquarium） |
| P0-06 正常后台/重开与离线结算 | PASS | hide→8s→show 生成真实离线报告（如 fishingMs 9835/9554、成功 5 条、XP+384 等）；刷新重开后身份/金币/等级/鱼护持续（d3-cr1b/d3-flows/d3-long2） |
| P0-07 广告不可用且不发奖 | PASS | 权益页五类卡片全部「暂未开放（BE-010 暂停）」/禁用，点击无可领奖励，金币不变；只读小贴士为引导弹窗，无交易（d3-flows ads-*） |
| P0-08 正常后台离屏 | PASS | 同 P0-06；另三尺寸与阅读中的真实交互见 V05/CR1 |

## V03 权威数据与 UI-R01～03 —— PASS

- UI-R01：主界面按钮为「停止垂钓」，真实点击派发 STOP_FISHING（ok:true，FIGHTING→IDLE，未使用“暂停”语义）。
- UI-R02：鱼获浮条/简报仅展示公开真实数据；离线简报明细为公开报告字段（有效垂钓、尝试、成功、XP、金币出入、饵消耗、奖励锁值），未展示无法取得的单次结算。
- UI-R03：稀有度/图鉴/成就来自公开接口；批售报价文案明确「已自动排除所有手动锁定、保留策略保护、异色及鱼缸中鱼获」；锁定鱼实留（25格卖24余1、60格卖53余7）；无隐藏鱼种泄露证据；隔离套件 C-T02/T07 对应断言 GREEN。
- 成功/合法拒绝/空态：NOT_OWNED、RESUME 时 WAREHOUSE_FULL「the warehouse is still full」、禁用按钮（广告/无点数加点）等均实际记录。

## V04 满仓恢复与跨页流程 —— PASS

- 25 格：合法扩至 25（-100 金）→ 56.9s 自然满仓（25/25，Lv8，策略暂停横幅「⚠ 前往鱼护 (25/25)」）→ 批售 24 条报价 644 金、金 300→944、余 1 → 「继续垂钓」恢复后再次真实捕获（successes 26）。
- 60 格：合法扩至 60（-250 金）→ 130.8s 自然满仓（60/60，Lv15）→ 批售 53 条报价 1473 金、金 694→2167、余 7。
- 消耗饵数量：购入 6 个红虫饵；切换到付费饵后 8 次成功消耗 2 个（5→3，按引擎规则计费），耗尽后免费基础饵保证流程不卡死。
- 所有主要按钮在三尺寸可达（V05）。

## V05 三视口实际交互 —— PASS

- 430×900：全流程主验视口。
- 360×640 / 320×568：真实点击导航、简报翻页（选中在 report:3/report:4 间实际切换）、完整明细打开/关闭、商店购买结算（-10 金）均成功；截图 sizes-*、long2-09-*。
- 安全区：浏览器无平台胶囊，按 ViewportSafeArea 模拟；微信真机/开发者工具 NOT_RUN（历史保留，不外推）。关键按钮未见截断/重叠（截图对照）。

## V06 资源、来源与包体 —— PASS

- 39 张 UI 图片：合计 1,234,969 B（与历史 assetCount/assetTotalBytes 完全一致）；逐文件字节/分辨率见 d4-assets.json；来源字段为「Project Original (Generated …)」自产资源，无第三方许可依赖。
- 构建包：web-mobile 4,082,150 B（143 文件）、wechatgame 4,994,108→3,994,108 B（155 文件）、fe003-dev 4,103,933 B（143）、fe002-dev 2,802,076 B（25）、s0 3,505,600 B（154）。
- 字体：库内无自定义字体文件（0 处 fontFamily/ttf 引用），走系统字体回退；动效为 UI 轻量 Tween/透明度过渡，隔离审计与 C-V08 断言未见业务副作用。

## V07 固定父基线/冻结祖先/正式包 —— PASS（fe001-dev 已知失败另列）

- 候选 vs FE-003 R3 代码 c27b7ae0：受保护路径（packages/、config/、docs/、tests/backend/、tests/integration/、tests/fixtures/、根构建/锁/tsconfig）差异 0；变更仅 apps/game-client 117、tests/frontend 11、reports/frontend 553。
- BE-009 冻结 03c64fc6 为候选祖先；runtime 同步 160 文件（80 mjs+80 d.mts），合并清单 3353d7f4… 与历史一致；strict-cache VERIFIED_TRUSTED_BUILD_CACHE。
- 正式包 PRODUCTION_UNBOUND：__FORMAL_GAME_STATUS__.bindingMode=PRODUCTION_UNBOUND，零 __FE003_DEV_HARNESS__/__FE002_DEV_HARNESS__/__SPIKE_HARNESS__，禁用导航点击零效果；构建前后跟踪源码/测试零差异（dirty=0）。
- web-mobile-fe001-dev：Cocos「打包脚本」阶段确定性失败（wrapper exit 34，Cocos raw 34，产物 2 文件后清理；两次构建一致），与 C 阶段历史记录相同 → 认证缺陷，主控裁决。

## V08 历史与专项回归 —— PASS（X01 环境性 NOT_RUN）

| 门禁 | 结果 |
|---|---|
| Node 11 组 142 项（36+32+19+11+6+5+5+3+6+13+6） | 142/142 PASS |
| FE-UI-001 专项 33 项 | 33/33 PASS |
| Chrome 持久化 25 | 25/25 PASS |
| R2 Chrome 10 | 10/10 PASS |
| R1 Chrome 7 | 7/7 PASS |
| R3 RecoveryOwner GREEN 8 | 8/8 PASS |
| OBS-05 lifecycle 18 | 18/18 PASS |
| R3 产物来源 11 | 11/11 PASS（5998s；含 Scenario 10 历史 1d7e7e8 反例真实执行） |
| 正式产物 gate 7 项对照 | 6/7 PASS；positive_verify_all6_targets_pass FAIL（原因=fe001-dev 已知失败） |
| 历史负向隔离 X01（1d7e7e8 构建） | PASS（预期非零）：exit=1，overallStatus=FAIL，命中 dev 泄漏项，与历史一致 |
| npm run verify:be009 | 246/246 PASS + Node/Cocos 消费者 PASS + dist smoke PASS，exit 0（169s） |

## V09 运行与证据 —— PASS

- 独立 origin（loopback 随机端口）、独立临时 Chrome profile（用后删除）、真实时钟、默认 ticker、新档。
- 全部截图与 JSON 为实际运行产物；概念图未参与运行证据。复现命令与 PID 见验证报告。

## V10 构建/类型检查/性能 —— PASS*（fe001-dev 已知失败；性能初测见下）

- npm ci exit 0（4s）；typecheck:cocos exit 0（26s）；client typecheck exit 0（223s）。
- 六目标：web-mobile/wechatgame/fe003-dev/fe002-dev/s0 PASS（可信 provenance 各自 PASS，候选 SHA 匹配）；fe001-dev FAIL（确定性，见 V07）。
- 六目标总控：OVERALL FAIL（仅 fe001-dev）；四目标隔离：structural PASS + full provenance PASS；微信静态 10/10；strict-cache PASS；favicon.ico HTTP 404（历史保留）。
- 历史测试后门禁复验：五目标 digest 与测试前一致；隔离/来源再次 PASS；dirty=0。
- 性能初测（限制：无头 Chrome 159/软件渲染，不等于真机）：正式包冷 ready 7687ms、热 6606ms、资源 3,539,543B/59 项、rAF 21.4fps(avg 46.7ms, p95 66.7ms)、JSHeap 33MB；开发包冷 11094ms、FPS 16.6、导航 556–1135ms、开始垂钓回执≈3.9s、后台 8s 后 ticker 恢复并出 2 报告。详见 TEST_REPORT §9。

## UI-R04 / 安全区 —— PASS（浏览器模拟边界）

- 430/360/320 三视口实测操作；无遮挡/截断；平台胶囊与真实微信安全区 NOT_RUN（历史保留）。

## CR1-01～08 防回归（本轮新证据） —— PASS

| 项 | 结果 | 本轮证据 |
|---|---|---|
| CR1-01 完整性 | PASS | 4 份真实报告（ID report:3/4/5/6 等）；公开列表与面板一致；第4份=最旧可读 |
| CR1-02 阅读操作 | PASS | 首次点击更早一页直达第4份（trail report:6→report:3，page 0→1）；明细/关闭/返回/再翻页 |
| CR1-03 稳定阅读 | PASS | 停钓 IDLE 连续 11s：选中 ID 不变、revision 117→160、tick 25→68、0 复位；资产签名不变；钓鱼中阅读 tick 91→107 |
| CR1-04 一致性 | PASS（隔离套件） | 专项 33/33 覆盖 STALE/有界重试/游标；真实页见上 |
| CR1-05 新鲜度 | PASS（隔离套件） | CR1-T05 GREEN（插入/淘汰/同 ID 更新） |
| CR1-06 存档安全 | PASS | 删档取消：4 份报告/选中/金 400 保持；确认删除：player=null、DELETED、报告清零；显式新档 世代1→3（epoch 变更，金 300）；新世代报告前缀不同且旧 ID 不复用 |
| CR1-07 只读 | PASS | 11s 阅读期间金/经验/加点/鱼护/鱼获 ID/命令序列签名完全一致（sigBefore==sigAfter） |
| CR1-08 实测闭环 | PASS | 三尺寸真实点击；独立档案；两独立轮次（core + cr1b）；真实时钟/默认 ticker |

历史 C-R1 证据（11865ms、33/33、RED 28/33 等）原样保留，本轮结果独立单列，未复用。

## A/B/C 检查点综合回归 —— PASS（引用+抽验）

- A/A-R1、B/B-R1、C 已由负责人接受或关闭；本轮复跑 C 行为套件（含 C-V01～08，33/33）与 B-R1 25/60 长流程、锁定/批售/恢复；未重开已关闭事项，未发现回归。
- 历史未关闭项保留：favicon 404、微信开发者工具/真机、完整性能、六目标总控旧失败（fe001-dev）、C 首次失败日志/修复前快照缺口、随机隔离观测项。

## 构建六目标与门禁（汇总）

| 目标 | wrapper/Cocos exit | 文件 | 字节 | digest | 结论 |
|---|---|---|---|---|---|
| web-mobile | 0/36 | 143 | 4,082,150 | 535973169d… | PASS（正式包） |
| wechatgame | 0/36 | 155 | 3,994,108 | 69e6738dc9… | PASS |
| web-mobile-fe003-dev | 0/36 | 143 | 4,103,933 | 20e5a49bc8… | PASS |
| web-mobile-fe002-dev | 0/36 | 25 | 2,802,076 | f51e4dfb3b… | PASS |
| web-mobile-fe001-dev | FAIL(34) | 0 | 0 | - | FAIL（确定性，待主控裁决） |
| web-mobile-s0 | 0/36 | 154 | 3,505,600 | 97953d571a… | PASS（历史未构建项本轮首次实际构建） |

## 失败 / BLOCKED / NOT_RUN 清单

- FAIL：web-mobile-fe001-dev 构建（确定性，历史同源）；六目标总控 OVERALL FAIL（唯一原因上述）。
- NOT_RUN：微信开发者工具、微信真机/胶囊/文件系统锁、真实广告 SDK、完整多机型性能、原 C 首次失败日志/修复前快照（原件缺失，未重造）。
- 保留：favicon 404（历史）。
- 待主控：V01 视觉终判、fe001-dev 缺陷归属、鱼护余留鱼（保护/异色）名单核对、主观可读性。

## 待主控复核与复杂缺陷裁决

1. web-mobile-fe001-dev 打包脚本退出 34（2/2 复现，FE-003 R3 时期无、C 起出现）——产品/资源/环境归属待裁。
2. V01 七页视觉一致性与风格、小屏可读性主观复核。
3. 材料 EVIDENCE_GAP：原外置 README/MATERIALS.tsv/SHA256SUMS.txt 与 101 清单摘要 034e8b3d… 本机不可得；本次按固定 Git 对象重建并逐文件核验（新清单身份见材料 README）。
4. X01 历史负向控制本轮已实跑通过（预期非零）；原判定“输入缺失”系初盘疏漏，已更正。
