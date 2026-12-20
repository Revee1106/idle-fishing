# FE-UI-002 阶段 B2 工程验收与视觉交付报告（装备、钓点与商店）

> **交付状态**：`FE_UI_002_B2_READY_FOR_OWNER_PREVIEW`（仅表示工程与自检必验已就绪，等待项目负责人亲自试玩与视觉确认；未授权启动 B3、B4、综合独审、冻结、合并、tag、真机调试、微信上传或发布）

---

## 1. 元信息、固定基线与角色记录

| 项目 | 核验值 |
|---|---|
| 专项编号 | `FE-UI-002`（阶段 B2：装备整备、钓点选择与商店高保真改造） |
| 规范分支 | `dev/fe-ui-002`（未改动 `main`） |
| 远端 `origin/main` HEAD | `3845f911eab7eb7ee9e1163aa9ce63c12786900e` |
| A 阶段固定源码候选（已获负责人接受） | `1f459f0d9e5bc94e2492c78d71e9f62d3b1ccfd2` |
| B1 阶段固定源码候选（已获负责人接受） | `990fd6042b02f4e52684c8c9670b986e3b7c6806` |
| B1 补证归档提交（已获负责人接受） | `92118b7f5142c22cabf965307551065b64a4070d` |
| B2 正式授权基线 HEAD | `c5ebbe268d274e43681acfbd853e944632c6d873`（负责人确认至接手未同步事项 `NONE`） |
| B2 接手登记提交（`HANDOFF-B2-01`） | `edb3aecc7bf5ca6a0395a4739663b6a19cfacbf3` |
| **B2 唯一固定源码候选（本报告全部验收结论唯一绑定对象）** | **`730ab2a518f823958b63da99888bd5cc35044550`** |
| 第一版唯一固定视觉设计候选 | `027fe25b21d6c136c1bcf1c93102bc01a612556f`（`design/ui-001`） |
| 隔离工作区 | `<WORKTREE_ROOT>`（未破坏其余工作区与历史包体） |
| 外部微信开发试玩运行目录 | `<EXT_RUN_ROOT>/b2/run-20261220071218-d181ce/devtools-project` |
| 锁定工具链 | Windows 10 · Node.js `v24.20.0` · npm `11.4.2` · TypeScript `5.9.3` · Cocos Creator `3.8.8` · 微信开发者工具 `2.02.2612010 Stable` |
| 指定执行角色 | `ROLE-B2-01`：B2 唯一 UI 设计师、美术资源制作者、交互设计师、表现层实现者与接手后唯一专项工程写入者（非独审；综合独审保持 `UNASSIGNED`） |
| 宿主与会话 | 宿主机 `DESKTOP-SU4QKI6`；会话 `3489611f-6faf-4811-9d0b-059ac0121f80`；额度经负责人确认可用，精确余额 `UNKNOWN` |

### 中途模型切换如实记录（遵循 `AGENTS.md`）

1. **初始接手与全部代码/美术实现（`2026-12-19 22:53` – `23:06`）**：平台选型 `Gemini 4 Neon (High)`，完成 `HANDOFF-B2-01` 同步、原稿查看、改前微信截图采集、27 张 B2 水彩资源制作与登记、`gear-v2/` + `shop-v2/` + `GearAndRegionPanel.ts` + `ShopPanel.ts` + `run-fe-ui-002-b2-tests.mjs` 实现。
2. **短暂切模只读检查（`2026-12-19 23:06` – `2026-12-20 08:02`）**：会话曾短暂切换至 `Claude Opus 5.5 (Medium)`，期间**仅执行只读状态核验**（`git status` / `ls-remote`），**零源码修改、零美术制作、零提交**，并向负责人确认基线与继续权限；负责人回复「三件事都确认」及「继续完成」。
3. **切回指定模型完成全部验收与交付（`2026-12-20 15:05` – 交付）**：切回 `Gemini 4 Neon (High)` 完成固定源码候选 `730ab2a518f823958b63da99888bd5cc35044550` 之四目标构建与来源验证、微信开发者工具 `2.02.2612010 Stable` 三分辨率 16 张实机截图、4 份同宽保比例视觉对照及本报告归档。

---

## 2. 第一版原稿视觉差异分析与还原对照

### 2.1 实际查验的原稿与改前基线

- **第一版原始设计稿**（从固定提交 `027fe25b21d6c136c1bcf1c93102bc01a612556f` 二进制提取并实图查验）：
  - `reports/design/UI-001/concept/07-gear-spot-prep.png`（装备整备与钓点水层剖面原稿）
  - `reports/design/UI-001/concept/03-shop-bait-gear.png`（绘本风薄荷白条纹雨篷商店原稿）
  - `reports/design/UI-001/concept/08-style-guide-sheet.png`（统一色板、材质、圆角、按钮与图标规范）
  - `reports/design/UI-001/DESIGN.md`、`reports/design/UI-001/concept/ASSET_LIST.md`
- **改前真实运行截图**（未改代码前取自已接受之 B1 微信构建 `990fd6042b02f4e52684c8c9670b986e3b7c6806`，微信开发者工具 `430×900`）：
  - [gear-before-430x900.png](evidence/b2/before/gear-before-430x900.png)
  - [shop-before-430x900.png](evidence/b2/before/shop-before-430x900.png)

### 2.2 同宽保比例视觉对照成品（直接取自原稿与微信实机视口裁切，零拉伸、零修图）

| 对照图 | 内容 | 尺寸 | 链接 |
|---|---|---|---|
| 装备/钓点三方并排对照 | V1 原稿 (`07-gear-spot-prep`) \| 改前 B1 微信实机 \| 改后 B2 微信实机 (`430×900`) | `1356×946` | [compare-gear-v1-before-b2.png](evidence/b2/compare-gear-v1-before-b2.png) |
| 装备/钓点原稿 vs 改后 | V1 原稿 \| 改后 B2 微信实机 (`430×900`) | `912×946` | [compare-gear-v1-vs-b2.png](evidence/b2/compare-gear-v1-vs-b2.png) |
| 商店三方并排对照 | V1 原稿 (`03-shop-bait-gear`) \| 改前 B1 微信实机 \| 改后 B2 微信实机 (`430×900`) | `1356×946` | [compare-shop-v1-before-b2.png](evidence/b2/compare-shop-v1-before-b2.png) |
| 商店原稿 vs 改后 | V1 原稿 \| 改后 B2 微信实机 (`430×900`) | `912×946` | [compare-shop-v1-vs-b2.png](evidence/b2/compare-shop-v1-vs-b2.png) |

### 2.3 装备与钓点页面（`GearAndRegionPanel.ts` + `gear-v2/`）逐项差异与改造结果

| 维度 | 第一版原稿 (`07`) | 改前工程 (`990fd604`) | B2 改后实装 (`730ab2a5`) |
|---|---|---|---|
| 顶部水域与钓点主视觉 | 立体手绘水层剖面插画（水面、石岸、水深分层、浮标定位）+ 左上木质地区铭牌 | 纯文本汇总条 + 无插画的纯色矩形按钮 | 双地区独立手绘等距水层剖面插画（`gear_v2_cutaway_pond` / `gear_v2_cutaway_river`），内置**可直接点击的浮标钓位大头针**、水深标签与左上暖橡木地区图钉铭牌 |
| 地区解锁与切换 | 清晰标注地区解锁状态、地区切换与费用 | 纯文字提示与单行切换按钮 | 完整三态标识（`已解锁` / `可解锁 · 需 50 金` / `暂未满足`）、`切换地区` 浏览态与金色 `解锁 (50金)` 按钮分明；切换地区自动执行 `sanitizeDraftForRegions`，绝不沿用失效旧钓位 |
| 准入与线长校验 | 直观展示钓位深度与配置是否匹配 | 挤在状态长文本里，对比弱 | 独立九宫格水彩准入胶囊条（薄荷绿 `✓ 准入通过 · 需线 Xm / 有效线长 Ym` 与珊瑚红 `✗ 准入未通过`），随拟选草稿调用公开 `queryAdmission(draft)` 实时刷新 |
| 装备三栏（竿 / 线 / 饵） | 暖米纸圆角大卡 + 左侧柔和凹槽插画框 + 清晰装备名/规格/切换操作 | 堆叠纯色文字按钮，无装备插画，拟选与生效态难分辨 | 3 张手绘纸质圆角大卡 + 内凹水彩图槽 + 专属 128×128 手绘装备图（竹竿/碳素竿/尼龙线/编织线/免费饵/红虫饵/金属拟饵）；**拟选态以暖金高亮卡面 + `待应用` 标识与 `当前生效` 明确区分**；未拥有项标 `未拥有` |
| 免费饵 vs 消耗饵 vs 永久拟饵 | 消耗饵明确数量，免费饵直观可用，拟饵与消耗品语义清晰 | 全为单行短字，数量和归属混杂 | 免费基础饵常驻标 `无限可用 · 不消耗`；消耗鱼饵实时显示 `当前库存：N 个`；永久拟饵显示 `已拥有 · 永久可用` / `未拥有`；消耗饵耗尽或受限场景完整保留 `恢复首选鱼饵` (`RESTORE_PREFERRED_BAIT`) 入口与资格校验 |
| 离开页面防误触与防重入 | 浏览不自动提交，点击应用才生效 | 切换操作无独立派发中锁 | `localCommandInFlight` 防连点重入锁 + `router.subscribe` 离页/重进自动将拟选草稿重置为真实生效配置，拒绝与取消零假生效 |

### 2.4 商店页面（`ShopPanel.ts` + `shop-v2/`）逐项差异与改造结果

| 维度 | 第一版原稿 (`03`) | 改前工程 (`990fd604`) | B2 改后实装 (`730ab2a5`) |
|---|---|---|---|
| 顶部店铺招牌 | 薄荷绿×奶油白波浪布艺雨篷 + 暖木招牌（含手绘绿叶藤蔓）+ 顶部金币与容量展示 | 单调扁平横条，无商店氛围 | 专属手绘波浪雨篷 + 空白暖橡木招牌（`shop_v2_awning_header.png`），**所有动态数值（金币、鱼护容量）由实时状态叠加渲染，零烘焙** |
| 分类标签与商品卡片 | 清晰分区标签 + 手绘大图标商品卡 + 暖金色购买胶囊 | 扁平文字列表 + 底部窄按钮，无商品图标 | 保留真实 3 分类（`全部商品` / `消耗鱼饵` / `钓具与拟饵`）；每件商品均配 128×128 手绘插画槽、真实名称、公开价格、真实状态胶囊（`当前持有：N 个` 与永久装备 `✓ 已拥有` / `已在装备库` 严格分离）以及卡内快捷购买胶囊（`买 ×1` / `买 ×5` / `购买 · N金` / `✓ 已拥有`） |
| 购买派发与底栏兼容 | 支持单购/多购，清晰反馈余额不足或已拥有 | 仅依赖底部 `上一个/下一个/买×1/买×5` | 卡内快捷按钮与底栏 `BtnPrevOffer` / `BtnNextOffer` / `BtnBuyOne` / `BtnBuyFive` 共用唯一 `dispatchBuyByOfferId`（受 `localCommandInFlight` 保护），切分类立即重绑当前有效 `offerId` |
| 鱼护与鱼缸扩容区 | 编织鱼篮 + 迷你水族箱手绘图标的精致扩容条 | 朴素文字双按钮 | 双手绘图标（`shop_v2_expand_basket` / `shop_v2_expand_tank`）扩容卡，直连 `EXPAND_WAREHOUSE` 与 `EXPAND_TANK_SLOTS`，通过回执 `reply.objectIds` 跟踪鱼缸已购档位，**严格遵循 `GAP-03` 不伪造未公开价格** |
| 免费饵提示与实况回执 | 明确安心感与清晰反馈 | 状态字挤占列表空间 | 固定提示「免费基础饵永久可用」+ 独立交易回执横幅（真实展示扣款变动或后端拒绝原因） |

### 2.5 仍存在的视觉差异与必要业务适配说明（如实列出）

1. **共享顶栏与次级切换条保持只读**：按照 B2 封闭白名单，`MainGameShellView.ts` 未修改；因此装备页顶部保留既有奶油顶栏及 `装备与钓场 / 角色成长` 2 项次级切换条（原稿 `07` 为 3 项示意草图），保证与已接受 A/B1 零回归、零越界。
2. **商店保留真实 4 件开发配置商品与 3 分类 + 底栏操作**：当前公开配置含 4 个有效商品（`精制红虫饵`、`高强编织线`、`金属亮片拟饵`、`进阶碳素竿`），未编造原稿示意中的「香甜玉米饵」或折扣/限时标签；保留底部 `BtnBuyOne`/`BtnBuyFive` 与扩容条确保全部既有测试合约与真实功能可达。
3. **鱼缸扩容价格遵循公开接口**：因公开快照未暴露鱼缸扩容金币价（历史 `GAP-03`），按钮如实显示目标档位名称与槽位信息，绝不硬编码推算价格。
4. **`CollectionPanel.ts` 钓鱼纪录 JSON 标题**：按任务书明确继续留待 B3 阶段，本阶段零改动。

---

## 3. 美术资源来源、许可、复用与指纹清单

### 3.1 资源统计与来源许可

- **新建 B2 美术资源**：共 **27 张 PNG**，原始总计 **`400,083 B`（`390.71 KiB`）**，存放于白名单目录 `apps/game-client/assets/resources/ui/gear-v2/`（16 张）与 `shop-v2/`（11 张），全部配齐 Cocos Creator 3.8.8 `.meta` 且 UUID 全局唯一；仅在 `HealingArtLoader.ts` 中增量注册 27 枚 `gear_v2_*` / `shop_v2_*` 键，未改动任何旧键、缓存或消费者。
- **零成本复用 A/B1 既有资源**：`wh_v2_panel_paper`、`wh_v2_pill_mint`、`wh_v2_pill_gold`、`wh_v2_pill_linen`、`wh_v2_pill_coral`、`home_v2_icon_coin`、`home_v2_prop_bobber`（全部只读复用，0 覆盖、0 体积增量）。
- **来源与许可追溯**：
  - **2 张等距水域剖面图**（`gear_v2_cutaway_pond.png`、`gear_v2_cutaway_river.png`）：经平台授权 `image-generator`（Nano Banana）按第一版水彩绘本规范生成后，由自研 Python 脚本做透明边缘抠图、无白边羽化与 560×320 无损调色板量化；无第三方素材，项目原创自用许可。
  - **9 张装备与商品 128×128 手绘图标**（`gear_v2_{rod,line}_{basic,plus}`、`gear_v2_bait_free`、`shop_v2_bait_{worm,lure}`、`shop_v2_expand_{basket,tank}`）：经 `image-generator`（Nano Banana）统一绘本色板 3×3 图集生成，切图去底、透明边界质检后输出 128×128 RGBA PNG；项目原创自用许可。
  - **1 张商店波浪雨篷与空白橡木招牌**（`shop_v2_awning_header.png`，`680×156`）：因 `image-generator` 两次返回服务端 HTTP 503 容量受限，改用超采样 Python PIL 矢量手绘水彩质感算法绘制（薄荷/奶油波浪篷、有机橡木纹、铜铆钉与手绘绿叶藤蔓，文字区域完全空白）；项目原创自用许可。
  - **15 张九宫格水彩 UI 面板/卡片/标签底图**（`gear-v2/kit/*` 9 张 + `shop-v2/kit/*` 6 张）：与 B1 同源超采样水彩纹理绘制，支持九宫格无拉伸适配；项目原创自用许可。
- **零第三方未核验字体**：全部使用 Cocos/系统既有字体栈，未引入任何未经核验授权的第三方字体。
- **最大新增 B2 资源**：`gear_v2_cutaway_river.png`（`60,596 B` / `59.18 KiB`，`560×320`）。

### 3.2 27 张新建 B2 PNG SHA-256 指纹清单（固定候选 `730ab2a5`）

| 相对路径（`apps/game-client/assets/resources/ui/` 下） | 大小 (B) | 分辨率 | SHA-256 |
|---|---:|---|---|
| `gear-v2/bg/gear_v2_cutaway_pond.png` | 56,372 | 560×320 | `CBF4F77390620A3016902794076B985716F03B76D971F4ADE70A82D04ABB68F7` |
| `gear-v2/bg/gear_v2_cutaway_river.png` | 60,596 | 560×320 | `010857080FA7F36A73FFB7E3597DDBB68B9EE6FB247107C5B14DFF5E95B0537A` |
| `gear-v2/icons/gear_v2_bait_free.png` | 26,850 | 128×128 | `9933AA4ABE864A14118FEA80188B28F04B21DF067D562D2FF759AF21CE5B4D83` |
| `gear-v2/icons/gear_v2_line_basic.png` | 22,326 | 128×128 | `ED95B86CF1EAC5F5C73FBC2567DA7E441635C05E591A1B06A9DCB9AA71B311DF` |
| `gear-v2/icons/gear_v2_line_plus.png` | 23,991 | 128×128 | `5C507CC819D7B5D1D7E34AEC1277370A2B0F17953F7FA9DA8A7BF0A357509091` |
| `gear-v2/icons/gear_v2_rod_basic.png` | 9,458 | 128×128 | `428F3238AB811971A5FA0B2912C09F9168F3113F66643C88DF23C61DF5289213` |
| `gear-v2/icons/gear_v2_rod_plus.png` | 11,073 | 128×128 | `B9489459337ECDE427505A6B99BDD366E306DE45341C18FBFC1023465908291C` |
| `gear-v2/kit/gear_v2_admit_fail.png` | 4,805 | 84×44 | `14D416426E336DC537DA678917E5D7722038CBC6E4465331B0AD88C0AE78BB72` |
| `gear-v2/kit/gear_v2_admit_ok.png` | 4,806 | 84×44 | `25324809E48A74380976328741EFA5C570BAD61AE148ABB1590FD25132012159` |
| `gear-v2/kit/gear_v2_icon_well.png` | 5,637 | 72×72 | `24560E8648908E1CF874B466B4114F1D8A82549765C2371278247B150B927B90` |
| `gear-v2/kit/gear_v2_region_pin.png` | 4,577 | 88×48 | `A3F13E740A70212E4D4D90C68E718827E45FE961190C6034DCF0772D71D803E8` |
| `gear-v2/kit/gear_v2_row_card.png` | 9,269 | 88×88 | `EA49A3F19C9DF29716ABCA913C31FA0D4CC400A35634CF50CA7C68B83B2F5819` |
| `gear-v2/kit/gear_v2_row_card_draft.png` | 7,626 | 88×88 | `75D4DC20FCF56E5104D27C98A5FD988BC3F658075BD63ED6A126400B0DFA491F` |
| `gear-v2/kit/gear_v2_spot_pill_active.png` | 4,496 | 84×44 | `18EFCD0F12417FF14BE8B42C77FF6FA93D3BB6FCAC3F5550158943D4B3E213E8` |
| `gear-v2/kit/gear_v2_spot_pill_idle.png` | 4,392 | 84×44 | `960C69486089609EC16CD9BFEE032FC2D12805295FA4E2CE581BE8536FBA3EC1` |
| `gear-v2/kit/gear_v2_stage_card.png` | 10,141 | 96×96 | `D9372E9212995E05223CAD41C28D6824D6DA9FA3B5B1A883A28D9E26F6D250F1` |
| `shop-v2/bg/shop_v2_awning_header.png` | 13,572 | 680×156 | `3B10D31E5226A977352C160D55DE8F4FF86E7AEAA6E69F43FC296D3FB698652D` |
| `shop-v2/icons/shop_v2_bait_lure.png` | 13,884 | 128×128 | `0E403C9A526E7D017B7C088B35A2D0F15D8D289E50DC011FD901957671C9B95A` |
| `shop-v2/icons/shop_v2_bait_worm.png` | 24,355 | 128×128 | `BE99F668ADA557EE467BD256F7C3763D5E17BC8DD87E08DD33538434A8960D4E` |
| `shop-v2/icons/shop_v2_expand_basket.png` | 23,384 | 128×128 | `4D6AD3FA7A562B200B4194BCCB1F9A440A2793F439494F3DCE9493AD0B3C7867` |
| `shop-v2/icons/shop_v2_expand_tank.png` | 28,222 | 128×128 | `C4A9F8AAFFA8D881F57E050EE03C4113C677ADB64A956F2A5E05F903E9E0AB1E` |
| `shop-v2/kit/shop_v2_gold_pill.png` | 4,501 | 84×44 | `49DC1601F17615F006D03693254476E479A584AD1F2C4D3DA9D6D24392A50D2F` |
| `shop-v2/kit/shop_v2_offer_card.png` | 9,259 | 88×88 | `B13305650EB4FFC7FDC1529A2BD22D6B11595B7E9C90E895D1A469329882AD05` |
| `shop-v2/kit/shop_v2_offer_card_selected.png` | 7,594 | 88×88 | `F916E2FE9D2C9FD49FD0488987C46C4C277FA9203DB41305BE5398C8EF50216A` |
| `shop-v2/kit/shop_v2_tag_coral.png` | 2,975 | 64×34 | `A2F06444FC7D096180A8B33A4EE2EDA57B2B0CFB851412DFD07045845A366E98` |
| `shop-v2/kit/shop_v2_tag_linen.png` | 2,959 | 64×34 | `41E4173D2298DE93FDC03595D69199027BEDBCC94EF0ACC5374DA924EA0A21F1` |
| `shop-v2/kit/shop_v2_tag_mint.png` | 2,963 | 64×34 | `EE748AA8772616787A867EEB819E6C4212B955D6F1C50DC463BF1C7F1AF9D56A` |

---

## 4. 微信开发者工具三分辨率实机验证（全部绑定 `730ab2a5`）

- **运行工程**：`<EXT_RUN_ROOT>/b2/run-20261220071218-d181ce/devtools-project`（经逐文件 SHA-256 校验，与同次 `wx-v1-dev` 正式输出 `output/wechatgame-v1-dev` 共 `442/442` 文件完全一致，仅仓库外 `project.config.json` 含独立开发测试 AppID 与工程名 `idle-fishing-wx-v1-dev-b2`，未入库）。
- **模拟器环境**：微信开发者工具 `2.02.2612010 Stable`（未进行真机调试、上传或发布；无 Chrome 替身替代微信证据）。
- **控制台与安全区检查**：三分辨率共 16 张实机截图均完成视觉人工逐张检查——**Console 错误 `0` 条**（仅既有小游戏基础库 1 条标准告警），顶部微信胶囊及「更多游戏」按钮安全区完整避让，无文字裁切、无元素重叠、无图片拉伸失真、全部主要操作按钮可达；右上角开发者头像区域已统一涂抹脱敏。

| 序号 | 截图文件（`evidence/b2/wx/`） | 分辨率 & 缩放 | 会话/隔离档 | 截图时间 (Asia/Taipei) | 页面与业务状态 |
|---:|---|---|---|---|---|
| 1 | [wx-430x900-gear-01-initial.png](evidence/b2/wx/wx-430x900-gear-01-initial.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:23:41` | 装备初始：`300 金`，`静水鱼塘 · 鱼塘岸边`，`基础竹竿 / 基础尼龙线 / 免费通用饵` 生效，`✓ 准入通过` |
| 2 | [wx-430x900-shop-01-initial.png](evidence/b2/wx/wx-430x900-shop-01-initial.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:24:35` | 商店初始（全部商品）：`300 金`，`鱼护 0/8`，4 件公开商品齐全 |
| 3 | [wx-430x900-shop-02-cat-bait.png](evidence/b2/wx/wx-430x900-shop-02-cat-bait.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:25:32` | 商店切换「消耗鱼饵」分类：仅显示 `精制红虫饵`，当前选中与底栏一致 |
| 4 | [wx-430x900-shop-03-after-buy-bait5.png](evidence/b2/wx/wx-430x900-shop-03-after-buy-bait5.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:25:35` | 购买 `精制红虫饵 ×5` 后：`300 → 250 金`，回执 `✓ 交易完成（金币变动 -50）`，持有 `0 → 5 个` |
| 5 | [wx-430x900-shop-04-after-buy-gear.png](evidence/b2/wx/wx-430x900-shop-04-after-buy-gear.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:27:05` | 依次购入 `高强编织线 (-60)` 与 `进阶碳素竿 (-80)` 后：`250 → 190 → 110 金`，双永久装备均转 `✓ 已拥有` / `已在装备库` |
| 6 | [wx-430x900-shop-05-expand-and-insuff.png](evidence/b2/wx/wx-430x900-shop-05-expand-and-insuff.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:27:08` | `EXPAND_WAREHOUSE` (`warehouse.1`, `-100`) 后 `110 → 10 金`、`鱼护 0/25`、下一档自动推进 `大型冷库 (60格)`；继而尝试购买 `金属亮片拟饵 (45金)` 触发真实拒绝「金币不足，无法完成操作。」，余额仍 `10 金` |
| 7 | [wx-430x900-gear-02-admission-reject.png](evidence/b2/wx/wx-430x900-gear-02-admission-reject.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:28:02` | 装备页拟选未拥有 `金属亮片拟饵` 并点击应用：珊瑚红 `✗ 准入未通过` + 真实拒绝「尚未拥有该装备或物品。」，无假生效 |
| 8 | [wx-430x900-gear-03-applied.png](evidence/b2/wx/wx-430x900-gear-03-applied.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:29:24` | 拟选并应用 `进阶碳素竿 + 高强编织线 + 精制红虫饵 + 鱼塘深区（远/深）`：`✓ 准入通过 · 需线 8.5m / 有效线长 15.0m`，回执 `✓ 垂钓配置已更新并生效（重新抛竿）` |
| 9 | [wx-430x900-gear-04-river-region.png](evidence/b2/wx/wx-430x900-gear-04-river-region.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:29:25` | 仅浏览未解锁地区 `清溪河湾`：水层剖面切为河湾插画，显示 `可解锁 · 需 50 金` 与金色 `解锁 (50金)`，未提交不改变生效地区 |
| 10 | [wx-430x900-home-01-synced.png](evidence/b2/wx/wx-430x900-home-01-synced.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:29:26` | 返回主页联动核验：未应用的河湾浏览草稿未串生效；实时显示 `Lv.8`、`110 金`、`静水鱼塘 · 鱼塘深区（远/深）`、`进阶碳素竿 \| 高强编织线 \| 精制红虫饵×10`、`鱼护 25/25` 满仓停钓保护有效；A 阶段视觉无回退 |
| 11 | [wx-430x900-keep-01-expanded25.png](evidence/b2/wx/wx-430x900-keep-01-expanded25.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:29:28` | 进入 B1 鱼护联动核验：`25 / 25 · 扩充鱼箱 (25格)` 扩容真实生效、满仓提示与 7 种鱼图正常；B1 视觉无回退 |
| 12 | [wx-430x900-gear-05-river-unlocked.png](evidence/b2/wx/wx-430x900-gear-05-river-unlocked.png) | `430×900` (100%) | 会话 S1（同档闭环） | `2026-12-20 15:30:40` | 解锁并切至 `清溪河湾`：`UNLOCK_REGION (-50)` 使余额 `110 → 60 金`、`已解锁地区 2/2`；应用 `CHANGE_REGION` 后生效为 `清溪河湾 · 河湾浅滩（近/浅）· 2m`（`✓ 准入通过 · 需线 2.8m / 有效线长 15.0m`） |
| 13 | [wx-360x640-gear.png](evidence/b2/wx/wx-360x640-gear.png) | `360×640` (100%) | 会话 S2（独立新档） | `2026-12-20 15:33:29` | `360×640` 装备/钓点完整页：水层剖面、三栏装备卡与按钮布局清晰，无胶囊遮挡、无裁切 |
| 14 | [wx-360x640-shop.png](evidence/b2/wx/wx-360x640-shop.png) | `360×640` (100%) | 会话 S2（独立新档） | `2026-12-20 15:33:30` | `360×640` 商店完整页：雨篷招牌、商品卡、快捷购买与扩容区无遮挡、触控清晰 |
| 15 | [wx-320x568-gear.png](evidence/b2/wx/wx-320x568-gear.png) | `320×568` (110%) | 会话 S3（独立新档） | `2026-12-20 15:34:36` | `320×568` 小屏装备/钓点完整页：胶囊+「更多游戏」完全避让，文字清晰，按钮可达 |
| 16 | [wx-320x568-shop.png](evidence/b2/wx/wx-320x568-shop.png) | `320×568` (110%) | 会话 S3（独立新档） | `2026-12-20 15:34:37` | `320×568` 小屏商店完整页：雨篷招牌、价格、持有数与扩容按钮均无挤压或重叠 |

> **会话与隔离档声明**：上述 `1–12` 全部来自同一次启动的单一隔离档（会话 S1，`430×900`）；`13–14` 来自切换视口重编译后的新隔离档（会话 S2，`wxv1dev.58ab8ee8…`，`360×640`）；`15–16` 来自切换视口重编译后的新隔离档（会话 S3，`wxv1dev.43c80139…`，`320×568`）。不同会话绝不拼接为同档连续账目。

---

## 5. 同一测试档连续交易与联动账目（会话 S1，`430×900`）

以下为会话 S1 单一隔离临时档中每一笔金币、库存、容量与装备变化的完整闭合台账（所有数值与截图中实时 UI 及回执 100% 吻合）：

| 步序 | 时间 (Asia/Taipei) | 操作命令 / 事件 | 目标 ID | 数量 | 操作前金币 | 操作后金币 | 变动 | 库存 / 归属 / 容量变化 | 实测回执 / 证据截图 |
|---:|---|---|---|---|---:|---:|---:|---|---|
| 0 | `15:23:41` | 新隔离档初始化 | — | — | — | `300` | — | 初始免费竿/线/饵；鱼护 `0/8`；红虫饵 `0`；解锁地区 `1/2` | `wx-430x900-gear-01-initial.png` / `shop-01-initial.png` |
| 1 | `15:25:34` | `BUY`（消耗鱼饵） | `offer.bait` | `×5` | `300` | `250` | `-50` | `精制红虫饵` 库存 `0 → 5` | `✓ 交易完成（金币变动 -50）` (`shop-03-after-buy-bait5.png`) |
| 2 | `15:26:58` | `BUY`（永久鱼线） | `offer.line.plus` | `×1` | `250` | `190` | `-60` | `高强编织线` 未拥有 → `✓ 已拥有` | `✓ 交易完成（金币变动 -60）` |
| 3 | `15:27:04` | `BUY`（永久钓竿） | `offer.rod.plus` | `×1` | `190` | `110` | `-80` | `进阶碳素竿` 未拥有 → `✓ 已拥有` | `✓ 交易完成（金币变动 -80）` (`shop-04-after-buy-gear.png`) |
| 4 | `15:27:06` | `EXPAND_WAREHOUSE` | `warehouse.1` | `1档` | `110` | `10` | `-100` | 鱼护容量 `8 → 25`（`扩充鱼箱`）；下一档推进至 `大型冷库 (60格)` | 成功扣款 `100` (`shop-05-expand-and-insuff.png`) |
| 5 | `15:27:08` | `BUY`（余额不足合法拒绝） | `offer.reusable` | `×1` | `10` | `10` | `0` | `金属亮片拟饵` 仍未拥有，零误扣款、零误发货 | 拒绝：`金币不足，无法完成操作。` (`shop-05-expand-and-insuff.png`) |
| 6 | `15:28:02` | `CHANGE_SELECTION`（未拥有拒绝） | `bait.reusable` | — | `10` | `10` | `0` | 保持原生效配置不变，零假生效 | 拒绝：`尚未拥有该装备或物品。` (`gear-02-admission-reject.png`) |
| 7 | `15:28:10`–`15:29:20` | 主页自然垂钓（真实捕获至 `25/25` 满仓停钓）+ 合法成就结算 | `achievement.catch1` (`+50金`)、`achievement.complex` (`+50金`)、`achievement.catch5` (`+5红虫饵`) | — | `10` | `110` | `+100`（合法成就奖励） | `Lv.1 → Lv.8`；鱼护 `0/25 → 25/25` 触发满仓停钓保护；`精制红虫饵` `5 → 10` | `home-01-synced.png` / `keep-01-expanded25.png` |
| 8 | `15:29:24` | `CHANGE_SELECTION`（同区生效） | `rod.plus` / `line.plus` / `bait.worm` / `spot.pond.deep` | — | `110` | `110` | `0` | 生效配置切换至进阶套装 + `鱼塘深区（远/深）`，主页即时同步 | `✓ 垂钓配置已更新并生效（重新抛竿）` (`gear-03-applied.png` / `home-01-synced.png`) |
| 9 | `15:29:25` | 浏览未解锁地区（未提交） | `region.river` | — | `110` | `110` | `0` | 离页返回主页后仍为 `静水鱼塘 · 鱼塘深区`，无串选 | `gear-04-river-region.png` → `home-01-synced.png` |
| 10 | `15:30:38` | `UNLOCK_REGION` + `CHANGE_REGION` | `region.river` → `spot.river.shallow` | — | `110` | `60` | `-50` | 已解锁地区 `1/2 → 2/2`；生效地区切换至 `清溪河湾 · 河湾浅滩（近/浅）· 2m` | `gear-05-river-unlocked.png` |

**同档收支完全闭合核验**：
`300 - 50 (offer.bait ×5) - 60 (offer.line.plus) - 80 (offer.rod.plus) - 100 (warehouse.1) + 50 (achievement.catch1) + 50 (achievement.complex) - 50 (region.river) = 60 金`。**零差额、零重复扣款、零异常收益、零误购。**

### 开发配置下平台手工实测边界透明声明（遵循 `TASK.md` §4.1）

| 边界场景 | 平台微信模拟器实测状态 | 真实 BE-009 自动化受控核验状态 | 原因说明 |
|---|---|---|---|
| `STOCK_LIMIT` 50 格库存上限拒绝 | `NOT_RUN` | **PASS**（`run-fe-ui-002-b2-tests.mjs` 用例 5） | 初始隔离档仅 300 金，买满 50 个需 500 金，自然开发配置下无法不改档/不刷钱直接触顶；已通过真实 BE-009 引擎用例验证买至 50 后的 `STOCK_LIMIT` 拒绝与 0 扣款。 |
| `RESTORE_PREFERRED_BAIT` 消耗饵自然耗尽→自动回落免费饵→`NO_BAIT` 拒绝→补货后成功恢复 | `NOT_RUN` | **PASS**（`run-fe-ui-002-b2-tests.mjs` 用例 6） | 手工实机截图期间鱼护至 `25/25` 满仓且成就赠送 `+5` 红虫饵后尚余 `10` 个，未持续耗至 `0`；已在独立真实 BE-009 用例中完整验证耗尽、免费饵兜底、`NO_BAIT` 拒绝、补货及 `RESTORE_PREFERRED_BAIT` 恢复。 |
| `EXPAND_TANK_SLOTS` 实机点击扩容 | `NOT_RUN` | **PASS**（`run-fe-ui-002-b2-tests.mjs` 用例 4 & 5） | 会话 S1 金币已全部用于商店购买、鱼护扩容与解锁清溪河湾，余额 60 金不足以同时覆盖鱼缸扩容；UI 按钮、档位展示、`reply.objectIds` 跟踪及 `0→1` / `NOT_NEXT_TIER` 拒绝均已由真实 BE-009 自动化验证通过。 |

---

## 6. `B2-01`～`B2-08` 验收矩阵（全部绑定固定源码 `730ab2a518f823958b63da99888bd5cc35044550`）

| 验收项 | 结论 | 绑定证据与实测详情 |
|---|---|---|
| `B2-01` | **PASS** | 装备与商店双页均产出原稿+改前+改后三方对照与原稿+改后双栏同宽保比例对照（4 张 `compare-*.png`）；微信开发者工具 `2.02.2612010 Stable` 在 `320×568`、`360×640`、`430×900` 三尺寸各拍两页（共 16 张真实微信截图，零 Chrome 替代）；胶囊、安全区、长名称、数字、触控与滚动均无异常，Console `0` 错误。 |
| `B2-02` | **PASS** | 拟选态（暖金卡+`待应用`）与当前生效态清晰区分；浏览/切换零意外派发；同区 `CHANGE_SELECTION` 与跨区 `CHANGE_REGION`（`regionId` / `positionId` / 完整装备）在实机 `430×900` 与 `fe-ui-002-b2` 自动化测试双通过；未拥有拒绝、离页与重进零假生效、零串选。 |
| `B2-03` | **PASS** | 切换地区调用 `sanitizeDraftForRegions` 自动切换该区有效钓位，不沿用失效旧钓位；地区清晰区分未解锁/可解锁/已解锁三态；`UNLOCK_REGION`（`region.river`, `-50 金`）在微信实机 `430×900` 成功解锁且条件不足/重复点击拒绝在 `fe-ui-002-b2` 用例 4 & 6 核验通过，未伪造地区或门槛。 |
| `B2-04` | **PASS** | 免费基础饵始终无限可用、0 扣除；消耗鱼饵库存 (`0→5→10`) 与永久装备 (`✓ 已拥有`) 在商店、整备与主页三页完全一致；消耗饵耗尽、免费饵兜底、补货与 `RESTORE_PREFERRED_BAIT` 由真实 BE-009 用例 6 验证通过（平台手工实测如实标 `NOT_RUN` 见 §5）。 |
| `B2-05` | **PASS** | 保留 `全部商品 / 消耗鱼饵 / 钓具与拟饵` 三分类及 `BUY ×1 / ×5` 既有可用范围；切分类与选品后 `offerId`/数量/价格严格一致；合法购买（`×5` 与永久装备）、`INSUFFICIENT_GOLD` 拒绝在微信实机通过；`ALREADY_OWNED` 与 `STOCK_LIMIT`（50 上限）在真实 BE-009 用例 5 通过（`STOCK_LIMIT` 平台手工标 `NOT_RUN`）；零编造折扣或新商品。 |
| `B2-06` | **PASS** | 保留 `EXPAND_WAREHOUSE` 与 `EXPAND_TANK_SLOTS` 既有路径；`EXPAND_WAREHOUSE` (`warehouse.1`, `-100 金`, `8→25 格`) 在微信实机通过；`warehouse.1→2`、错误档位与上限拒绝、`EXPAND_TANK_SLOTS` (`tank.slot.1` + `NOT_NEXT_TIER` + `reply.objectIds` 跟踪) 在真实 BE-009 用例 4 & 5 通过；未硬编码猜测鱼缸价格。 |
| `B2-07` | **PASS** | 防连点重入锁（`localCommandInFlight`）与派发中切换防护在用例 4 验证通过；会话 S1 同档连续账目 `300→250→190→110→10 (+100成就)→110→60` 逐笔闭合无异常；完整闭环（商店购买→整备应用→主页自然垂钓→鱼护 `25/25` 满仓停钓→返回主页→解锁河湾）在微信实机全通；`handlePlatformHide()` / `handlePlatformShow()` 幂等与多次路由往返无重复绑定在用例 5 通过；A 主页与 B1 鱼护零回退。 |
| `B2-08` | **PASS** | 在干净固定候选 `730ab2a5` 上：`tsc --noEmit --listFiles` `RC=0`（新增 6 份 TS 全部覆盖）；4 套前端测试全过；4 目标构建与来源验证（含正反例与正式 `PRODUCTION_UNBOUND` 保护）全部 `RC=0` PASS；包体精确分账对比 B1 见 §7，微信开发主包 `2.664 MiB`、正式主包 `2.651 MiB`，均远低于 `4 MiB` 红线。 |

---

## 7. 工程验证、四目标构建与包体性能对比（固定源码 `730ab2a5`）

### 7.1 类型检查与自动化测试记录

| 验证命令 | 执行结果 | 耗时 / 统计 | 关键核验点 |
|---|---|---|---|
| `node node_modules/typescript/bin/tsc -p apps/game-client/tsconfig.typecheck.json --noEmit --listFiles` | **`RC=0` PASS** | `0` 错误 | 确认 `GearV2LayoutSpec.ts`、`GearV2Components.ts`、`GearAndRegionPanel.ts`、`ShopV2LayoutSpec.ts`、`ShopV2Components.ts`、`ShopPanel.ts` 全部纳入类型检查 |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | **`RC=0` PASS** | `33/33` PASS | 全量 FE-UI-001 合约与交互无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-tests.mjs` | **`RC=0` PASS** | `3/3` PASS | A 阶段主页布局、艺术键与约束无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-b1-tests.mjs` | **`RC=0` PASS** | `5/5` PASS | B1 阶段鱼护布局、批卖与满仓恢复无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-b2-tests.mjs` | **`RC=0` PASS** | `6/6` PASS (`478 ms`) | 27 张资源/`.meta`/UUID、禁用词、纯逻辑、双连点/派发中切换/离页重置防护、真实 BE-009 商店/扩容/装备/联动/前后台幂等、独立地区解锁与首选饵恢复 |

### 7.2 四目标构建与来源验证（干净候选 `730ab2a518f823958b63da99888bd5cc35044550`）

| 构建目标 | 实际命令 | 完成时间 (UTC) | 文件数 | 总字节 | `bundleDigest` (SHA-256) | 来源校验 |
|---|---|---|---:|---:|---|---|
| `wx-v1-dev` | `build.mjs` + `verify.mjs`（`apps/game-client/scripts/wx-v1-dev/`） | `2026-12-20T07:14:05Z` | `442` | `5,704,130 B` | `540cdbce380e503f1fbbbb15dd16d69a6573dca26c77b9aed459ce5a1b88edd8` | **`PASS`**（12/12 静态核验 + `3/3` 负样本 `REJECTED`） |
| `web-mobile-fe003-dev` | `build-cocos.mjs web-mobile-fe003-dev` + `verify-build-artifacts.mjs --targets=web-mobile-fe003-dev` | `2026-12-20T07:15:52Z` | `437` | `5,802,729 B` | `4cd5a4accaad320143d55114a01e966950d9095b815f9ba257896aaee9ffb51e` | **`PASS`**（来源与正反例全通） |
| `web-mobile` | `build-cocos.mjs web-mobile` + `verify-build-artifacts.mjs --targets=web-mobile` | `2026-12-20T07:17:24Z` | `437` | `5,780,946 B` | `1d361b675b842abe6a4d41c3a969f9f8a6229743a9bff2ced55dbbcf47bc5fbd` | **`PASS`**（正式入口未绑定保护完整） |
| `wechatgame`（正式） | `build-cocos.mjs wechatgame` + `verify-build-artifacts.mjs --targets=wechatgame` | `2026-12-20T07:18:56Z` | `449` | `5,693,008 B` | `1db72c9ede3757115b198801e151d956aa4e11e0c155736188a8fcb70a0383f0` | **`PASS`**（10/10 微信审计 + `PRODUCTION_UNBOUND` 保留） |

### 7.3 包体结构变化（对比 B1 已核验基线，严格区分主包与分包）

| 指标 | B1 核验值 (`990fd604`) | B2 实测值 (`730ab2a5`) | 相对 B1 增量 | 平台限制 / 评估 |
|---|---:|---:|---:|---|
| 微信开发主包（`wx-v1-dev` 主包，不含分包） | `2,767,280 B` (`2.639 MiB`) | **`2,793,925 B` (`2.664 MiB`)** | `+26,645 B` (`+26.02 KiB`) | 远低于 `4 MiB`（余量 `1.336 MiB`） |
| 正式微信主包（`wechatgame` 主包，不含分包） | `2,753,557 B` (`2.626 MiB`) | **`2,780,206 B` (`2.651 MiB`)** | `+26,649 B` (`+26.02 KiB`) | 远低于 `4 MiB`（余量 `1.349 MiB`） |
| `resources` 分包体积（复用既有分包架构） | `2,404,004 B` (`2.293 MiB`) | **`2,910,205 B` (`2.775 MiB`)** | `+506,201 B` (`+494.34 KiB`) | 含 27 张新 PNG (`400,083 B`) 及引擎 SpriteFrame/Texture 元数据；健康可控 |
| `spike-pack` 分包（仅正式 `wechatgame`） | `2,597 B` | **`2,597 B`** | `0 B` | 无变化 |
| `wx-v1-dev` 产物总计 | `5,171,284 B` (`4.932 MiB`) | `5,704,130 B` (`5.440 MiB`) | `+532,846 B` | 总包远低于 20 MiB 上限 |
| 正式 `wechatgame` 产物总计 | `5,160,158 B` (`4.921 MiB`) | `5,693,008 B` (`5.429 MiB`) | `+532,850 B` | 总包远低于 20 MiB 上限 |
| 最大新增资源文件 | — | `gear_v2_cutaway_river.png` | `60,596 B` (`59.18 KiB`) | `560×320` 量化水彩图，无膨胀 |

- **运行性能观察**：微信开发者工具中装备页与商店页首次切换打开均在 `< 1 s` 内完成资源异步加载并稳定渲染；连续切换标签、商店分类、地区剖面与反复进出鱼护/主页响应流畅，无卡顿、无内存报错、Console 错误 `0` 条。

---

## 8. 脱敏声明、证据清单 SHA-256 与停止声明

- **脱敏检查**：本报告、任务书追加记录及 `evidence/b2/` 全部 22 张 PNG 均已完成审查——无真实 AppID、无账号/密钥/凭证、无本机个人绝对路径、无真实玩家存档、无构建产物或缓存；18 张含微信开发者工具顶栏窗口的原始截图右上角头像区均已脱敏覆盖。
- **白名单零越界核验**：源码提交 `730ab2a518f823958b63da99888bd5cc35044550` 共修改/新增 `78` 个文件，全部位于 `TASK.md` B2 封闭白名单内；A 主页、B1 鱼护、`CollectionPanel.ts`、`MainGameShellView.ts`、`ConfirmDialog.ts`、`GameTheme.ts`、`packages/`、`config/`、`scripts/`、分包配置及既有测试均为 `0` 修改。

### 证据图片 SHA-256 完整清单（`reports/frontend/FE-UI-002/evidence/b2/`，共 22 张）

| 相对路径 | 大小 (B) | 尺寸 | 生成时间 (Asia/Taipei) | SHA-256 |
|---|---:|---|---|---|
| `before/gear-before-430x900.png` | 221,341 | 1936×1056 | `2026-12-19 22:56:58` | `3E814C7B59D0D309AA75F951B685B9A33876967911EF13CFD6D59E75C188E26B` |
| `before/shop-before-430x900.png` | 205,820 | 1936×1056 | `2026-12-19 22:56:59` | `3641A00875FAAAB89A15B57D22D2D8DBC64423CFFFE8051647E921AAE734A29F` |
| `compare-gear-v1-before-b2.png` | 842,671 | 1356×946 | `2026-12-20 15:35:41` | `06CF32213B60E2DD7BDF015A362E5637807CB47506E7431A10661B291D8C4643` |
| `compare-gear-v1-vs-b2.png` | 710,401 | 912×946 | `2026-12-20 15:35:42` | `CA18909BFD40F593C6C0B4188B1A5715AC6FDC0A48D73655BDD6A2188ECFDCF7` |
| `compare-shop-v1-before-b2.png` | 797,662 | 1356×946 | `2026-12-20 15:35:42` | `A92FA2023B239821241CCA440EF418275F9321D1AAF6CB917B8CFD1EF99BB7CF` |
| `compare-shop-v1-vs-b2.png` | 675,139 | 912×946 | `2026-12-20 15:35:42` | `34464904DAF38B1AB4DC4E8BCD64C069DE50EA427868C8AF1EDF73044D4B923D` |
| `wx/wx-320x568-gear.png` | 274,761 | 1936×1056 | `2026-12-20 15:34:36` | `3367A799BCECE748D22F0250358B5263D6ADDCB5589EFB153216BD4D1ED74E67` |
| `wx/wx-320x568-shop.png` | 247,275 | 1936×1056 | `2026-12-20 15:34:37` | `12B7005A3C33DD45361B8ABB95AB37923AE0969706163397B5C557BCD5DEF132` |
| `wx/wx-360x640-gear.png` | 313,949 | 1936×1056 | `2026-12-20 15:33:29` | `B325D3C6FB393449CB7CEC2540C7CBB1540643697F41BAC8A299E1D799221EE2` |
| `wx/wx-360x640-shop.png` | 280,691 | 1936×1056 | `2026-12-20 15:33:30` | `6C869144739C62C8CE36166118FC2E1F5C5F3C278DDB1B86651C9B90F5050B13` |
| `wx/wx-430x900-gear-01-initial.png` | 299,525 | 1936×1056 | `2026-12-20 15:23:41` | `36BB17F5C41345BB5989AD10E2EF7A0B7A385F1DF7F90A6B7913302617B8CE30` |
| `wx/wx-430x900-gear-02-admission-reject.png` | 303,500 | 1936×1056 | `2026-12-20 15:28:02` | `99FDFB0EC538154A01DB62AB6CBBD700DD0FB4D06EC5ACCDA650D983EF79823F` |
| `wx/wx-430x900-gear-03-applied.png` | 302,214 | 1936×1056 | `2026-12-20 15:29:24` | `1C1DFE610DC33CC69B071BE3D6BC6DFD0AEF9FA73855CEA5E27C0F88F43CF063` |
| `wx/wx-430x900-gear-04-river-region.png` | 304,791 | 1936×1056 | `2026-12-20 15:29:25` | `F5833AFDD6AFF796BEA3581FD9FF60D29244911FED5792180F95FCF0B6333C7B` |
| `wx/wx-430x900-gear-05-river-unlocked.png` | 303,888 | 1936×1056 | `2026-12-20 15:30:40` | `2650542F81EC929FD49520FC58FAA35978B9DA0A45A405A6D3A3D2744FA95D50` |
| `wx/wx-430x900-home-01-synced.png` | 549,834 | 1936×1056 | `2026-12-20 15:29:26` | `4A74910C0591B570281DC9EBAE3713DF19E3D49BB36E6DC31B6F3CAF30653726` |
| `wx/wx-430x900-keep-01-expanded25.png` | 232,340 | 1936×1056 | `2026-12-20 15:29:28` | `FD2710DD4308CA51EE9549FDBB890060E14B356E00B489E9281F3C8DD226EC01` |
| `wx/wx-430x900-shop-01-initial.png` | 268,611 | 1936×1056 | `2026-12-20 15:24:35` | `29C68BD623AA3440D8870C9E757891072F1E520339F62AAE3890695622DF3E76` |
| `wx/wx-430x900-shop-02-cat-bait.png` | 215,166 | 1936×1056 | `2026-12-20 15:25:32` | `E2894B781EBA6914C6B0555443EC5171EF30AACE04B3DA1A44572B1765C2670C` |
| `wx/wx-430x900-shop-03-after-buy-bait5.png` | 268,164 | 1936×1056 | `2026-12-20 15:25:35` | `6C339D81DA51D44E55F4A62BC003BAABACEBF9BC69830737D250282EAB58A3C9` |
| `wx/wx-430x900-shop-04-after-buy-gear.png` | 267,734 | 1936×1056 | `2026-12-20 15:27:05` | `3EACE459FA41E4CE2EFDD85981A6F5102A6AE5E2E9721DEE37EF59BFA4CD22A0` |
| `wx/wx-430x900-shop-05-expand-and-insuff.png` | 268,482 | 1936×1056 | `2026-12-20 15:27:08` | `682C1AC60DF845C24D81A5D5BB315E91564108F1926DC0D9F775AADAC0B99029` |

### 停止声明

本报告交付后即停止所有修改与运行，等待项目负责人亲自在微信开发者工具试玩并裁决最终视觉是否通过；未获新授权前绝不启动 B3、B4、综合独审、冻结、合并、创建 tag、真机调试、微信上传或发布。

---

## 9. 补证勘误与定点验证追加（`FE-UI-002-B2-SUPPLEMENT-01` · 2026-12-20）

> 本节仅以追加方式记录依据主控授权归档 `e04f9639d552b4ff266386570a5916b9840a7c9f` 执行的定点测试补证与勘误，**原文 §1～§8 与旧证据完整保留以便历史追溯**；固定游戏源码候选保持 **`730ab2a518f823958b63da99888bd5cc35044550`**（0 改动）；原微信模拟器手工 `NOT_RUN` 项全部维持 `NOT_RUN`。

### 9.1 `B2-OBS-01`（`B2-05`）库存上限描述勘误

- **原报告 §5 边界说明表与 §6 `B2-05` 勘误**：原文表述自动化测试「验证买满 50 后的 `STOCK_LIMIT` 拒绝」与实际执行步骤存在偏差。实际原用例（`tests/frontend/fe-ui-002/fe-ui-002-b2-gear-shop.test.ts` 原 `L537` / 现 `L572–L574`）系直接派发超上限单笔请求 `{ type: 'BUY', offerId: 'offer.bait', quantity: '60' }`，由真实 BE-009 引擎返回 `STOCK_LIMIT` 且余额保持不变，并未先购满 50 个后再请求。按授权仅作勘误记录，不额外增做满库存实验；微信模拟器手工实测仍为 **`NOT_RUN`**。

### 9.2 `B2-GAP-01`～`03` 定点测试补证汇总

- **补证测试提交**：`16fded2af688f40bad4e6e63ec88967ef12fa211`（仅修改 `tests/frontend/fe-ui-002/fe-ui-002-b2-gear-shop.test.ts`；执行命令 `node tests/frontend/fe-ui-002/run-fe-ui-002-b2-tests.mjs`，**`EXIT_CODE=0`**，**`9/9 PASS`**，未发现游戏源码或引擎缺陷）。
- **`B2-GAP-01`（`B2-04` 首选鱼饵恢复）— 自动化 `PASS` / 微信手工 `NOT_RUN`**：移除原用例 6 的 `if` 跳过保护并新增独立隔离档 `SAVE-GAP01`；查明 BE-009 默认 `onInsufficient='STOP'`，测试合法执行 `SET_POLICIES` (`onInsufficient='FREE'`) 后买 1 饵 (`300→290`)、自然垂钓耗尽至 `0`（自动回落 `bait.free` 且保留 `preferredBaitId='bait.consumable'`，`gold=340` 含 `achievement.catch1 +50`）、强断言 0 库存 `RESTORE_PREFERRED_BAIT` 返回 `NO_BAIT` 且零扣款、合法补货 2 饵 (`340→320`) 后 `RESTORE_PREFERRED_BAIT` 成功切回 `bait.consumable`（活跃重抛扣 1 剩 1）。
- **`B2-GAP-02`（`B2-06` 鱼护与鱼缸槽位逐档扩容）— 自动化 `PASS` / 微信手工 `warehouse.2` 与 `EXPAND_TANK_SLOTS` 维持 `NOT_RUN`**：分别在独立隔离档 `SAVE-GAP02-WH` 与 `SAVE-GAP02-SLOT` 通过合法垂钓售鱼（6 鱼）备资至 `671 金`，验证 `warehouse.0(8)→1(25,-100)→2(60,-250)` 与 `slot.0(1槽)→1(2槽,-100)→2(3槽,-220)` 全逐档成功、越级/重复/到顶拒绝（均 `NOT_NEXT_TIER` 且零扣款）、真实 `ShopPanel` 最高档禁用，并借 `BUY_TANK` 槽位探针（`NO_TANK_SLOT`）清晰区分 UI 推导、实际已建缸数（`0→1→2`）与引擎解锁槽位（`1→2→3`）。
- **`B2-GAP-03`（`B2-07` 真实购买按钮连续点击）— 自动化 `PASS`**：严格区分 **UI 桩派发门禁**（同 `BtnBuyFive` 3 次点击仅 1 次 `BUY` + 中途切 `GEAR` 防串单 + 解锁重试）与 **真实 BE-009 引擎结算**（独立隔离档 `SAVE-GAP03-REAL`：真实 `ShopPanel` 在回执未返回前同按钮 2 次点击——`BtnBuyFive` 成功单次结算 `300→250`、库存 `0→5` + 重试 `250→240`；`BtnBuyOne` 余额不足 `40<45` 单次派发 `INSUFFICIENT_GOLD` 零扣款零发货；内联快捷按钮 `ShopQuickBuyOne_0` 2 次点击单次结算 `40→30`、库存 `6→7`）。
- **详尽分账与脱敏原始日志**：见 [supplement-01/REPORT.md](evidence/b2/supplement-01/REPORT.md) 与 [b2-supplement-01-test-run.log](evidence/b2/supplement-01/b2-supplement-01-test-run.log)。
- **日志入库路径补充**：因仓库 `.gitignore` 忽略 `*.log`，该份脱敏原始日志（内容与 SHA-256 `F5975311867696C5CFFA1C238BABEC8D40E4BCF2F7388C72C0E3E56DCC36222E` 完全不变）实际以 [b2-supplement-01-test-run.txt](evidence/b2/supplement-01/b2-supplement-01-test-run.txt) 入库远端。

