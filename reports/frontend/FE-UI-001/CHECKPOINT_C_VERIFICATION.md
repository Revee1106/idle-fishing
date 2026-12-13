# FE-UI-001 / CHECKPOINT-C 工程验证

**FE_UI_001_CHECKPOINT_C_REWORK_REQUIRED**。C-V05 的真实离线报告旧页无法稳定阅读。固定候选已完成三目标可信构建及业务验证，等待主控和负责人裁决。

- 固定代码 a00d220ad676cadf7b50606e4e7be1ff0675cee2，单父接手归档 0666cf2b8340459a7f3028e8914571ec5cb73bd6，其单父开发起点 7a4dc5e15f9543fd135d651c754dbf7a45912dfc。C 正式授权 501c8794976b91af3c30edf0d9dd52cb37bdecd8。B-R1 固定代码 9eded8c2c387cdd62ff7a6d2bee498bb1259ca28，工程报告 03a058cd2051c3736701dd03e8aa25bc592288fb。报告归档提交及远端 HEAD 以独立回读记录为准。
- 负责人确认未同步关键治理变更 NONE。Codex GPT-6.2 Sol High，实际 gpt-6.2-sol/high，原会话 01a26a09-5166-7b72-b57f-2214b0d341ea，额度 UNKNOWN。Gemini 4 Neon (High) 原会话 169ea1b6-a633-4257-986d-ce402b8b66d4 为唯一实现者，额度 UNKNOWN，正式独审 UNASSIGNED。
- 10 个文件原始 Git blob 全部一致。六个产品面板为 AquariumPanel、CollectionPanel、StatsPanel、PoliciesPanel、SaveAndReportsPanel、AdsPanel；另有 3 份专项测试文件及交付报告。39 张原图、元数据、A/B/B-R1 既有实现、三份旧专项断言及保护范围均无差异。[原始文件哈希与保护清单](evidence/checkpoint-c/intake.json) · [候选范围](evidence/checkpoint-c/candidate.json)

## C-V01～08

| 项目 | 结论 | 实测证据 |
| --- | --- | --- |
| C-V01 水族馆 | PASS | 三尺寸实测购买及取消、入缸与移回、升级及取消。购买 −30 金、升级 −100 金，容量 5→20。430×900 实测合法扩槽、切换淡水与海水缸，以及 TANK_FULL、TANK_INCOMPATIBLE、NO_TANK_SLOT 和 INSUFFICIENT_GOLD。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json) · [四份真实报告复验](evidence/checkpoint-c/browser-c-supp-430-offline-observation/browser-c-supp-430.json) · [实际业务拒绝](evidence/checkpoint-c/browser-c-reject-430-recheck/browser-c-reject-430.json) |
| C-V02 收藏 | PASS | 三尺寸实点稀有度筛选、纪录历史、成就及生涯统计。公开投影核对与 C-T02 的隔离分页、STALE_REVISION、隐藏鱼种/成就、稀有度区分补证。开发配置中超多页边界由隔离测试覆盖。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json) · [tests-fe-ui-001.log](evidence/checkpoint-c/tests-fe-ui-001.log) |
| C-V03 属性成长 | PASS | 三尺寸实际 ALLOCATE、免费 RESET、付费 RESET 的确认及取消。金币成交 −50 对应报价、点数和回执；无点数按钮禁用；不足金币拒绝后资产保持，广告重置禁用。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json) · [实际业务拒绝](evidence/checkpoint-c/browser-c-reject-430-recheck/browser-c-reject-430.json) |
| C-V04 策略 | PASS | 三尺寸草稿、取消、实际 SET_POLICIES。仅改溢出字段，其他保留、出售和补饵规则一致；真实页面往返和正常重开保持。未改策略提交返回 NO_CHANGE。满仓 SELL_NEW 实际入账 230→243 金。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json) · [四份真实报告复验](evidence/checkpoint-c/browser-c-supp-430-offline-observation/browser-c-supp-430.json) · [实际业务拒绝](evidence/checkpoint-c/browser-c-reject-430-recheck/browser-c-reject-430.json) |
| C-V05 离线报告 | FAIL | 三尺寸真实重开生成、详情及反复打开资产不变。四份真实报告下旧页反复回首页，偶尔短暂到达后也自动复位，无法稳定阅读。隔离测试的分页及 STALE_REVISION 复位结果单列。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json) · [四份真实报告复验](evidence/checkpoint-c/browser-c-supp-430-offline-observation/browser-c-supp-430.json) |
| C-V06 存档安全 | PASS | 三尺寸删档取消后身份及资产保持。430×900 隔离新档完整删除、等待仍为 DELETED、显式新建后世代 1→3，epoch 变化、300 金、空鱼护。标准恢复与损坏确认对象绑定/漂移由 C-T06 隔离故障测试补证。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json) · [tests-fe-ui-001.log](evidence/checkpoint-c/tests-fe-ui-001.log) |
| C-V07 广告及关键状态 | PASS | 三尺寸五类卡片可见且禁用，真实点击无交易、无收益；引导可开关。无正收益报告时公开 API 通常只列四类，GOLD 卡仍禁用；有正收益报告时 GOLD 也不可用。正式包仍不可调度。[browser-c-supp-320/browser-c-supp-320.json](evidence/checkpoint-c/browser-c-supp-320/browser-c-supp-320.json) · [四份真实报告复验](evidence/checkpoint-c/browser-c-supp-430-offline-observation/browser-c-supp-430.json) · [browser-formal/browser-formal.json](evidence/checkpoint-c/browser-formal/browser-formal.json) |
| C-V08 三尺寸与回归 | PASS | 六个页面、关键弹窗和确认/取消在三尺寸均实际操作。360×640 补测购买鱼饵、装备选择、真实满仓、批售取消/成交及恢复后再次捕获。保留 B-R1 25/60 格专项和既有历史证据。C-V05 的分页缺陷单列。[browser-c-360/browser-c-360.json](evidence/checkpoint-c/browser-c-360/browser-c-360.json) · [browser-c-320/browser-c-320.json](evidence/checkpoint-c/browser-c-320/browser-c-320.json) · [browser-360/browser-360.json](evidence/checkpoint-c/browser-360/browser-360.json) |

## C-V05 缺陷

- 固定候选开发包，独立 Chrome 档案、loopback、默认真实时间和自动 tick。用合法垂钓及四次离开/重开生成 4 份报告，正常停止钓鱼至 IDLE 后进入简报。公开 API limit 3 的第一页 3 条，第二页可读 ID 050cc12b-651c-4e52-94de-d15428e11ed7:report:9。期望界面通过「更早一页」显示该报告并能阅读详情。[四份真实报告复验](evidence/checkpoint-c/browser-c-supp-430-offline-observation/browser-c-supp-430.json)
- 三个独立档案实际复现。首次单击后仍在第一页，页失效复位计数为 1。另两轮前四次尝试均复位，第五次短暂到达旧报告，随后自动回到最新 050cc12b-651c-4e52-94de-d15428e11ed7:report:21。最终轮随后读取和等待 1254 ms 均仍在首页。源码展示分页遇 STALE_REVISION 会复位，B-R1 源码存在同类逻辑，未对旧包另做该场景运行归因。[首轮](evidence/checkpoint-c/browser-c-supp-430/browser-c-supp-430.json) · [第二轮](evidence/checkpoint-c/browser-c-supp-430-offline-recheck/browser-c-supp-430.json) · [四份真实报告复验](evidence/checkpoint-c/browser-c-supp-430-offline-observation/browser-c-supp-430.json)
- 玩家可读首屏报告，无法稳定读到第 4 份及更旧详情。公开报告与资产均未观察到丢失或重复发奖。阻塞 C-V05 必验，建议归属 Gemini C 阶段报告页面分页表现层，等待负责人安排。
- 首份报告实例 12da8d68-1512-456d-8bd5-086f5c5be4d9:report:7 有效 12587 ms、捕获 5 条、经验 +348，金币入/出 0/0。实际公开数据含消耗、报告期及锁定奖励字段。停止钓鱼并读详情、往返页面后，金币、鱼获、属性、统计、命令序列保持。[430 实测](evidence/checkpoint-c/browser-c-430/browser-c-430.json)

## 测试、构建与隔离

- 专项 A 7/7、B 4/4、B-R1 8/8、C 7/7，共 26/26。C-T01/03/04 使用实际面板及真实冻结引擎隔离构造；C-T02/05 另有分页投影替身、报告夹具；C-T06 使用受控存储故障、损坏标记预览及漂移；C-T07 的广告替身只验证协议交接。Chrome 全部使用正常真实时间及隔离档案。[tests-fe-ui-001.log](evidence/checkpoint-c/tests-fe-ui-001.log)
- 十组历史回归 fe-000 36/36、fe-001 32/32、fe-002 19/19、fe-002-r1 11/11、fe-002-r2 6/6、fe-002-r3 5/5、fe-002-r4 5/5、fe-002-r5 3/3、fe-003 6/6、fe-003-r1 13/13，合计 136/136。独立历史目录的早期尝试缺少冻结生成物及正式包前置，原始错误日志保留。完成可信构建后的十组复跑全部退出 0。[history-exits.txt](evidence/checkpoint-c/history-exits.txt) · [regression-exits.txt](evidence/checkpoint-c/regression-exits.txt)
- 独立干净 detached 候选运行 npm ci 与两项类型检查退出 0。三目标逐一可信验证，运行十组历史套件后再次核验包字节和 SHA-256。BE-009 冻结祖先、各目标 160 文件组合指纹 3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9 一致，受保护路径零差异。[exits.txt](evidence/checkpoint-c/exits.txt) · [gate-three.json](evidence/checkpoint-c/gate-three.json) · [gate-after-regression.json](evidence/checkpoint-c/gate-after-regression.json)

| 目标 | 包装退出 / Cocos 退出 | 文件数 | 字节 | 包 SHA-256 |
| --- | --- | --- | --- | --- |
| web-mobile-fe003-dev | 0 / 36 | 143 | 4089337 | 28e2bfecaba8f835b5df6ba9408cd6a574fe47f34758bc4689a88b46e4379844 |
| web-mobile | 0 / 36 | 143 | 4067559 | 4a0e88dc0469392c3472da5eb812a0f75471f642ed52863238d42c467a11d305 |
| wechatgame | 0 / 36 | 155 | 3979506 | f6ba888c458b31df6b6ab4b0841a209274c8f33c438a9ad001d3a5d815406fef |

- 微信静态 10/10，主包 3,976,909 字节，3883.7 KB，较 B-R1 3826.8 KB 增 56.9 KB，余 212.3 KB。现有隔离审计通过，正式包中测试替身和 cc-test-shim、cc-test-loader 零命中。正式 Web 实际 PRODUCTION_UNBOUND，无业务调度、ticker、开发镜像或 IndexedDB 游戏数据库。[wechat-audit.json](evidence/checkpoint-c/wechat-audit.json) · [isolation-test-shims.json](evidence/checkpoint-c/isolation-test-shims.json) · [browser-formal/browser-formal.json](evidence/checkpoint-c/browser-formal/browser-formal.json)

## 三尺寸截图

| 视口 | 实际业务截图 |
| --- | --- |
| 430x900 | [aquarium-upgrade-confirm](evidence/checkpoint-c/browser-c-430/aquarium-upgrade-confirm-430x900.png) · [stats-gold-confirm](evidence/checkpoint-c/browser-c-430/stats-gold-confirm-430x900.png) · [offline-detail](evidence/checkpoint-c/browser-c-430/offline-detail-430x900.png) · [save-delete-confirm](evidence/checkpoint-c/browser-c-430/save-delete-confirm-430x900.png) |
| 360x640 | [aquarium-upgrade-confirm](evidence/checkpoint-c/browser-c-360/aquarium-upgrade-confirm-360x640.png) · [stats-gold-confirm](evidence/checkpoint-c/browser-c-360/stats-gold-confirm-360x640.png) · [offline-detail](evidence/checkpoint-c/browser-c-360/offline-detail-360x640.png) · [save-delete-confirm](evidence/checkpoint-c/browser-c-360/save-delete-confirm-360x640.png) |
| 320x568 | [aquarium-upgrade-confirm](evidence/checkpoint-c/browser-c-320/aquarium-upgrade-confirm-320x568.png) · [stats-gold-confirm](evidence/checkpoint-c/browser-c-320/stats-gold-confirm-320x568.png) · [offline-detail](evidence/checkpoint-c/browser-c-320/offline-detail-320x568.png) · [save-delete-confirm](evidence/checkpoint-c/browser-c-320/save-delete-confirm-320x568.png) |

- Gemini 自测的原始报告、截图、构建及测试记录归入 gemini/。负责人的任务说明披露初次浏览器失败及后续修复、复验。两份交付目录找到最终自测脚本、JSON、截图和日志，未找到 Gemini 首次失败的原始日志或修复前快照，保留缺口。Codex 探针首次误判公开广告选项应有五项、金币拒绝准备余额不低于报价，原失败日志及修正探针后复验均保留，候选未改。[gemini/chrome-c-report.json](evidence/checkpoint-c/gemini/chrome-c-report.json) · [browser-c-430.log](evidence/checkpoint-c/browser-c-430.log) · [browser-c-rejections.log](evidence/checkpoint-c/browser-c-rejections.log) · [rejections-recheck.log](evidence/checkpoint-c/rejections-recheck.log)
- 历史六目标总控未通过（web-mobile-fe001-dev 退出 34）、web-mobile-s0 未构建、favicon 404、微信开发者工具/真机、完整性能与 D 全量终验继续保留。真实浏览器损坏存档异常注入 NOT_RUN，由隔离测试补证。BE-010 暂停。

- 固定开发包复现，启动后打开 http://127.0.0.1:8782/。隔离验证期间的服务已关闭。

~~~powershell
C:\Python312\python.exe -m http.server 8782 --bind 127.0.0.1 --directory "E:\idle-fishing-fe-ui-001-checkpoint-c-build\apps\game-client\build\web-mobile-fe003-dev"
~~~

- 文件哈希索引见 [SHA256SUMS.txt](evidence/checkpoint-c/SHA256SUMS.txt)。
