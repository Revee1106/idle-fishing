# FE-UI-001 / Checkpoint B 工程验证

**FE_UI_001_CHECKPOINT_B_REWORK_REQUIRED**。三个指定目标的构建与来源门禁通过。批量出售的「全选」范围与 TASK.md 第 19 行要求不一致，交主控与负责人裁决。

## 接手、候选与范围

- 固定代码候选 39e3219a7b188890a1d4965131ef8475d553675c，单父接手归档 ddf99949093da852dcd49545249652141f03d5fa，接手归档的单父 b439c981d6273366089d534bb04577ab252f96e9。main cffdf148d2693914326aba8696452d2f55058572。A-R1 固定代码 3d5d6738f0c4cb71f4ec7190b43dc3361241f981。接手记录 FE-UI-001-CODEX-CHECKPOINT-B-INTAKE-01 已正常推送及独立读回。
- 负责人本次确认未同步关键治理事项为 NONE。Codex GPT-6.2 Sol High，实测宿主 gpt-6.2-sol/high，会话 01a26a09-5166-7b72-b57f-2214b0d341ea，额度 UNKNOWN。Gemini 4 Neon (High)，会话 169ea1b6-a633-4257-986d-ce402b8b66d4，额度 UNKNOWN，为唯一实现者。正式独审 UNASSIGNED。
- 收件路径 E:\idle-fishing-fe-ui-001。原样固定 10 个文件，暂存前后的全部 Git blob 一致。原 A 测试断言文件未变化，测试入口仅纳入 B 套件。固定候选在 E:\idle-fishing-fe-ui-001-checkpoint-b-build 的独立干净 detached HEAD 构建。保护路径零差异。临时构建脚本、浏览器档案、存档与生成包不进入 Git。[intake.json](evidence/checkpoint-b/intake.json)

## B-V01 至 B-V05

| 项目 | 结果 | 实测 |
| --- | --- | --- |
| B-V01 购买与经济 | PASS | 精制红虫饵 10 金／个。实点 ×1，库存 0→1、金币 350→340、回执 -10。实点 ×5，库存 1→6、金币 340→290、回执 -50。请求为两个独立 BUY。余额 10 时购买 ×5 返回 INSUFFICIENT_GOLD，金币、库存均未变化。进阶碳素竿购买后为「已拥有」，免费通用饵可选并实际用于垂钓。[browser-dev.json](evidence/checkpoint-b/browser-dev.json) |
| B-V02 满仓与待处理恢复 | PASS | 默认策略真实到 8/8，状态 WAREHOUSE_FULL，首页提醒实点可达鱼护。另用既有界面设置 SELL_NEW 及保留纪录鱼，实际到 PENDING_FISH。售出 4 条后同一个待处理鱼 ID 仍在，通过 MOVE_FISH 入护一次。继续垂钓捕获后，再手动停止并开始，成功次数 11→12→13。[pending-recheck.json](evidence/checkpoint-b/pending-recheck.json) |
| B-V03 批量出售 | FAIL | 正常鱼成交及保护在 8 格实测通过，已确认全选只查询首 20 条普通鱼，扩容条件下会遗漏后续符合条件的鱼。见下节。[batch-pagination-source.txt](evidence/checkpoint-b/batch-pagination-source.txt) |
| B-V04 三尺寸关键操作 | PASS | 三尺寸实际购买、导航、开始/停止、锁定、出售与确认/取消。430×900 成功应用永久钓竿，360×640 和 320×568 成功应用已购消耗饵并切回免费饵。实点关键控制及确认弹窗均可达。[gear-recheck.json](evidence/checkpoint-b/gear-recheck.json) |
| B-V05 工程与历史回归 | PASS | 锁依赖安装、两项类型检查、专项 11/11、10 组既有回归 136/136、三个指定目标构建及来源和隔离校验通过。微信静态 10/10，正式 Web 仍 PRODUCTION_UNBOUND。[gate-three.json](evidence/checkpoint-b/gate-three.json) · [exit-codes.txt](evidence/checkpoint-b/exit-codes.txt) |

## 批量出售证据

- 正常批选以公开 ReadApi 的 WAREHOUSE 和 COMMON 过滤，再要求未锁定、未受保护及原色。430×900 在正式命令前后对照鱼卡及成交 ID，手动锁定鱼及两条金色异色鱼留在鱼护。取消前后金币及数量不变，确认仅售出 5 条且金币增加 130，与回执一致。无合格鱼时显示「暂无可批售普通鱼」，未出售剩余鱼。待处理单独验证中，受策略保护鱼保持到合法转入。
- 继续垂钓期间打开批售确认，正常 tick 使 revision 160→161，确认请求使用当前 revision，成交 ID 未超出原选范围，金额和回执一致。[browser-dev.json](evidence/checkpoint-b/browser-dev.json) 补充复测等到弹窗期间有鱼自然入护，再确认原批次。鱼护 3→4→1，按原请求成交 3 条，新增鱼仍在。[revision-additional.json](evidence/checkpoint-b/revision-additional.json)
- 缺陷 B-01。按钮「全选普通未锁鱼」背后的批选与确认前复核都只有一次 limit: 20 的查询，直接使用 items。ReadApi 的分页实现下一页返回 nextCursor。普通鱼超过 20 条时，首批之后符合条件的鱼无法被全选，且提示没有说明范围。25 格、60 格均是现有合法档位。[batch-pagination-source.txt](evidence/checkpoint-b/batch-pagination-source.txt)
- 25 格另用真实购买扩容并自然捕获至 25/25。第二次观察选中 18 条，取消后金币及 25 条鱼保留。实点下一页触发 STALE_REVISION，游标按既有规则回第一页，所以本次正常游戏未取得 25 条逐条资格清点；范围缺口依据固定源码确认，未由这次观测推断具体漏选条数。非普通稀有度及移入鱼缸鱼的排除已核对公开过滤字段，本轮无独立实际负例。[pagination-r2.json](evidence/checkpoint-b/pagination-r2.json)

## 当前候选构建与隔离

| 目标 | 包装脚本 / Cocos 退出 | 文件数 | 字节 | 包 SHA-256 |
| --- | --- | --- | --- | --- |
| web-mobile-fe003-dev | 0 / 36 | 143 | 4023727 | 319ec49e4a85eaf73a70cc9bcff1e0950bc1aa4836ddc4635ae0d845f98088c2 |
| web-mobile | 0 / 36 | 143 | 4001958 | a21d49fba4c6ba6abba0d30833a224d399d0e3c2ab476f36f612a050a3ceb960 |
| wechatgame | 0 / 36 | 155 | 3913904 | fb4da4f3d45d0013a0c165d716883f53b6c9816b7b297a7569dd12fca4f90cb0 |

- npm ci、两项类型检查、三个既有构建脚本、逐目标及集中 verify-build-artifacts、带来源的隔离审计均通过。历史回归之后复验的三个包摘要均一致。微信主包 3819.64 KB，静态 10/10。[isolation-with-provenance.json](evidence/checkpoint-b/isolation-with-provenance.json) · [wechat-audit.json](evidence/checkpoint-b/wechat-audit.json) · [gate-after-history.json](evidence/checkpoint-b/gate-after-history.json)
- BE-009 冻结 03c64fc6e1057c9cee8c813450d1b43b447384f4 为候选祖先，三个实际构建均从冻结源码重建 160 文件／80 个 .mjs，组合 SHA-256 3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9。构建脚本、验证器、后端、契约、配置、冻结运行时、资源和历史断言均无受保护差异。
- 正式 Web 只读镜像显示 PRODUCTION_UNBOUND。实际点击顶部玩家胶囊后仍停留 boot，业务不可调度、ticker 不运行、开发镜像缺席、正式 IndexedDB 数据库数量 0。[browser-formal.json](evidence/checkpoint-b/browser-formal.json) · [formal-unbound.png](evidence/checkpoint-b/formal-unbound.png)

| 历史套件 | 通过／总数 | 退出码 |
| --- | --- | --- |
| fe-000 | 36/36 | 0 |
| fe-001 | 32/32 | 0 |
| fe-002 | 19/19 | 0 |
| fe-002-r1 | 11/11 | 0 |
| fe-002-r2 | 6/6 | 0 |
| fe-002-r3 | 5/5 | 0 |
| fe-002-r4 | 5/5 | 0 |
| fe-002-r5 | 3/3 | 0 |
| fe-003 | 6/6 | 0 |
| fe-003-r1 | 13/13 | 0 |

## 三尺寸截图

| 尺寸 | 主页、商店、钓具、鱼护与确认弹窗 |
| --- | --- |
| 430×900 | [home-430x900.png](evidence/checkpoint-b/home-430x900.png) · [shop-430x900.png](evidence/checkpoint-b/shop-430x900.png) · [gear-430x900.png](evidence/checkpoint-b/gear-430x900.png) · [warehouse-430x900.png](evidence/checkpoint-b/warehouse-430x900.png) · [batch-confirm-430x900.png](evidence/checkpoint-b/batch-confirm-430x900.png) |
| 360×640 | [home-360x640.png](evidence/checkpoint-b/home-360x640.png) · [shop-360x640.png](evidence/checkpoint-b/shop-360x640.png) · [gear-equipped-360x640.png](evidence/checkpoint-b/gear-equipped-360x640.png) · [warehouse-360x640.png](evidence/checkpoint-b/warehouse-360x640.png) · [batch-confirm-360x640.png](evidence/checkpoint-b/batch-confirm-360x640.png) |
| 320×568 | [home-320x568.png](evidence/checkpoint-b/home-320x568.png) · [shop-320x568.png](evidence/checkpoint-b/shop-320x568.png) · [gear-equipped-320x568.png](evidence/checkpoint-b/gear-equipped-320x568.png) · [warehouse-320x568.png](evidence/checkpoint-b/warehouse-320x568.png) · [batch-confirm-320x568.png](evidence/checkpoint-b/batch-confirm-320x568.png) |

- Chrome Chrome/158.0.8127.108 通过独立档案、临时 loopback 地址、默认真实时钟和自动 tick 操作固定候选构建包。仅用真实按钮执行命令，读取公开状态镜像及窗口标签。复测日志保留了首次 Windows DevToolsActivePort 文件竞争、两个窄屏首次选中未拥有拟饵导致的实际拒绝；后者复测改用合法已购消耗饵。源码和构建包保持同一候选和摘要。
- 持续保留 A-R1 历史六目标总控未通过、web-mobile-fe001-dev 退出 34、web-mobile-s0 未构建及 favicon 404。微信开发者工具、微信真机、完整性能、D 阶段全量终验 NOT_RUN。BE-010 暂停，Checkpoint C/D 及正式独审未启动。
- GitHub 同步以独立远端读回记录为准。文件校验见 [SHA256SUMS.txt](evidence/checkpoint-b/SHA256SUMS.txt)。
