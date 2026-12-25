# FE-UI-002 阶段 B3 工程验收与视觉交付报告（私人水族馆、自然图鉴与钓鱼纪录）

> **交付状态**：`FE_UI_002_B3_READY_FOR_OWNER_PREVIEW`（仅表示工程与自检必验已就绪，等待项目负责人亲自试玩与视觉确认；未授权启动 B4、综合独审、冻结、合并、tag、真机调试、微信上传、预览分发或发布）

---

## 1. 元信息、固定基线与角色记录

| 项目 | 核验值 |
|---|---|
| 专项编号 | `FE-UI-002`（阶段 B3：私人水族馆、自然图鉴、钓鱼纪录改造及 `CollectionPanel.ts` 原始 JSON 标题显示修复） |
| 规范分支 | `dev/fe-ui-002`（未改动 `main`） |
| 远端 `origin/main` HEAD | `3845f911eab7eb7ee9e1163aa9ce63c12786900e` |
| B2 固定游戏源码（已获负责人接受） | `730ab2a518f823958b63da99888bd5cc35044550` |
| 原 B3 启动授权 HEAD（`OWNER-B2-ACCEPT-01 / B3-AUTH-01 / ROLE-B3-01`） | `868e16254bb48bba3ad398ea30a83546b92bb8e0` |
| 公司机环境与接手授权 HEAD（`B3-ENV-01 / ROLE-B3-02`） | `0c2fdbc8801d8316490a300d9cd48b7695d93d63` |
| 公司机接手登记提交（`HANDOFF-B3-01`） | `e3f1c932d3e48daea67c75fb7ce97f9a41d3b15b` |
| **B3 唯一固定源码候选（本报告全部验收结论唯一绑定对象）** | **`12dd6666c23eb57f7d326798a6d055134a3d1f28`**（父提交 `e3f1c932d3e48daea67c75fb7ce97f9a41d3b15b`，80 个文件全部位于 B3 封闭白名单内） |
| 第一版唯一固定视觉设计候选 | `027fe25b21d6c136c1bcf1c93102bc01a612556f`（`design/ui-001`） |
| 隔离工作区 | `<WORKTREE_ROOT>`（未触碰主目录及其他工作区） |
| 外部改前重建运行目录 | `<EXT_RUN_ROOT>/b3-before/run-20261221054249-77bff7/devtools-project` |
| 外部改后试玩运行目录 | `<EXT_RUN_ROOT>/b3-after/run-20261221065814-9a1bbd/devtools-project` |
| 锁定工具链（公司机） | Windows 10 x64 · Node.js `v24.20.0` · npm `11.4.2` · TypeScript `5.9.3` · Cocos Creator `3.8.8`（`<COCOS_CREATOR_EXE>`）· **微信开发者工具 `2.01.2510280`**（`<WECHAT_DEVTOOLS_CLI>`，已获负责人批准沿用）· Python `3.14.3`（PIL `12.2.0`） |
| 指定执行角色与选型 | `ROLE-B3-01` / `ROLE-B3-02`：唯一 UI 设计者、美术资源制作者、交互设计者、Cocos Creator 表现层实现者与唯一专项写入者（`Gemini Neon High`，非独审；综合独审保持 `UNASSIGNED`） |
| 宿主、会话与额度 | 宿主机 `SH-WANGWENJIE10`；会话 `999ebcef-7720-47f1-96b9-b2e1dc068ef9`；额度经负责人确认可用，精确余额 `UNKNOWN` |
| 参与史 | 由原家机会话 `3489611f-6faf-4811-9d0b-059ac0121f80` 交接；公司机工程同步、独立工作区准备、按锁 `npm ci` 与工具链核验由 `DeepSeek 4.1 Flash 1017`（Qoder Desktop）完成，未提交、推送或参与 B3 UI 实现 |

> **跨机环境差异声明**：公司机经负责人 `B3-ENV-01 / ROLE-B3-02` 明确批准沿用微信开发者工具 **`2.01.2510280`** 完成改前、改后模拟器验证；历史 B2 家机记录使用 **`2.02.2612010 Stable`**，两者原样并存，**不推定两版本等效**。公司机未保留家机原 B2 试玩包，本报告改前基线包系公司机在干净接手基线上按既有 `wx-v1-dev` 入口隔离重建，**不将其描述为家机原始包**。

---

## 2. 改前基线重建、兼容性核验与缺陷复现（`e3f1c932`）

### 2.1 改前隔离重建包核验

- **源码一致性**：`git diff --name-only 730ab2a518f823958b63da99888bd5cc35044550..e3f1c932d3e48daea67c75fb7ce97f9a41d3b15b -- apps/ packages/ config/` 为空，确认游戏源码与固定 B2 源码 `730ab2a5` 100% 一致。
- **改前 `wx-v1-dev` 构建与校验**：`run-20261221054249-77bff7`（`442` 个文件，主包 `2,793,926 B` + `resources` 分包 `2,910,205 B` = `5,704,131 B`，`bundleDigest=a8634e2ff7beb69c9fc0b3e024345099ce9a79b9c3a9d0735250cbf1237985c1`，`OVERALL: PASS`，12/12 静态校验 + 3/3 负样本 `REJECTED`）。
- **外部测试副本一致性**：`<EXT_RUN_ROOT>/b3-before/devtools-project` 与 `output/wechatgame-v1-dev` `442/442` 文件 SHA-256 一致（0 差异）。
- **微信开发者工具 `2.01.2510280` 兼容性**：基础库 `3.18.2`，可正常加载 `小游戏模式`、`bootState=READY`、Console `0` 错误，自然垂钓至 `Lv.5 / 400 金 / 8/8` 并正常进入水族馆、图鉴及钓鱼纪录页，三尺寸切换可用。

### 2.2 改前缺陷截图与自动化复现

| 改前证据文件 | 大小 (B) | 说明 |
|---|---:|---|
| [before/aquarium-before.png](evidence/b3/before/aquarium-before.png) | `112,143` | 改前水族馆：扁平蓝色矩形水箱与左右双芦苇角标、图录文字墙密集 |
| [before/encyclopedia-before.png](evidence/b3/before/encyclopedia-before.png) | `76,550` | 改前图鉴：未发现鱼种直接展示灰暗实鱼（未作柔和剪影 `?` 区分），头部缺少绘本水彩氛围 |
| [before/records-before.png](evidence/b3/before/records-before.png) | `81,939` | 改前钓鱼纪录：直接裸露 5 类原始 JSON 数组（`["color","species.carp","normal"]`、`["global"]`、`["region","region.pond"]`、`["regionSpecies","region.pond","species.carp"]`、`["species","species.carp"]`） |
| [before/records-history-before.png](evidence/b3/before/records-history-before.png) | `104,119` | 改前历史弹窗：标题栏同样直接裸露原始 JSON 字符串 |
| [before/pre-change-json-title-repro.txt](evidence/b3/before/pre-change-json-title-repro.txt) | `1,590` | 修改前针对原 `CollectionPanel.ts` 的自动化复现：**`6/6 RAW_JSON_LEAK=true`**（含 `normal` 与 `gold` 体色） |

---

## 3. 第一版原稿视觉差异分析与还原对照

### 3.1 实际查验的原稿

自固定提交 `027fe25b21d6c136c1bcf1c93102bc01a612556f` 二进制提取并实图读取：
- `reports/design/UI-001/concept/04-aquarium.png`（blob `0996a01a273c7a2ccdef252a926bd6ad81c049bd`，SHA-256 `71B8469346E7B3FA87DD1AF651B9E3859C029C43FC4579A15CF2C83B773B47DC`）
- `reports/design/UI-001/concept/05-encyclopedia-records.png`（blob `18934b510adfa461740ff9edb2fd06ced8ee6888`，SHA-256 `C4B0566A1943EAD61C6C007FADE4EC1655DA75CDBEC3D36C173E6CF88C47D021`）
- `reports/design/UI-001/concept/08-style-guide-sheet.png`（blob `9a774171321584aed373d8ca84fdb7e969ae4b11`，SHA-256 `B94FE804DD1D85B4C7C49F645958F29C5D01FA8198A3A6B3F7EC8D17A681D955`）
- `reports/design/UI-001/DESIGN.md`、`reports/design/UI-001/concept/ASSET_LIST.md`

### 3.2 同宽保比例视觉对照（直接取自原稿与 `430×900` 微信实机视口裁切，零拉伸、零修图）

| 对照图 | 内容 | 尺寸 | 链接 |
|---|---|---|---|
| 水族馆三方对照 | V1 原稿 (`04-aquarium`) \| 改前微信 (B2) \| 改后微信 B3 (`430×900`, 双鱼入缸) | `1324×977` | [compare-aquarium-v1-before-b3.png](evidence/b3/compare-aquarium-v1-before-b3.png) |
| 水族馆原稿 vs 改后 | V1 原稿 \| 改后微信 B3 (`430×900`) | `888×955` | [compare-aquarium-v1-vs-b3.png](evidence/b3/compare-aquarium-v1-vs-b3.png) |
| 图鉴三方对照 | V1 原稿 (`05-图鉴与纪录`) \| 改前微信 (B2) \| 改后微信 B3 (`430×900`) | `1324×977` | [compare-encyclopedia-v1-before-b3.png](evidence/b3/compare-encyclopedia-v1-before-b3.png) |
| 图鉴原稿 vs 改后 | V1 原稿 \| 改后微信 B3 (`430×900`) | `888×955` | [compare-encyclopedia-v1-vs-b3.png](evidence/b3/compare-encyclopedia-v1-vs-b3.png) |
| 钓鱼纪录三方对照 | V1 原稿 (`05-图鉴与纪录`) \| 改前微信 (原始 JSON 标题) \| 改后微信 B3 (`430×900`) | `1324×977` | [compare-records-v1-before-b3.png](evidence/b3/compare-records-v1-before-b3.png) |
| 钓鱼纪录原稿 vs 改后 | V1 原稿 \| 改后微信 B3 (`430×900`) | `888×955` | [compare-records-v1-vs-b3.png](evidence/b3/compare-records-v1-vs-b3.png) |

### 3.3 三页改造前后差异明细

| 页面 | V1 原稿要点 | 改前工程 (`730ab2a5`) | B3 改后实装 (`12dd6666`) |
|---|---|---|---|
| **私人水族馆** (`AquariumPanel.ts` + `aquarium-v2/`) | 橡木玻璃鱼缸、水草沉木与气泡、顶部缸位标签（含虚线 `+ 购置`）、`纯观赏收藏` 徽章、三张标本展示卡、底栏移入/图录操作 | 扁平蓝色矩形框加两枚芦苇贴角、普通棕色按钮、文字密度高 | 4 套独立手绘水彩玻璃缸背景（`empty`/`fresh`/`salt`/`special`，**内腔无烘焙鱼/文字**）、气泡与鱼儿轻量游动动画（离页与 `dispose()` 全清理）、`1.54:1` 保比例实鱼（舞台 `116×75` / 标本卡 `96×62`）、金黄选中缸位与虚线未购置位、`纯观赏` 徽章、诚实显示 `已建 N 缸 · 扩槽见商店`、防连点重入锁 `localCommandInFlight`、确认期间目标复核及失效选中项防静默改派 |
| **自然图鉴** (`CollectionPanel.ts` + `collection-v2/`) | 荷叶水彩绘本头部、进度条、水域/稀有度筛选、已发现鱼图与雾蓝色 `?` 剪影未发现卡、底部金色奖杯纪录横幅 | 扁平文字汇总、未发现卡仅灰暗着色实鱼无剪影区分、缺少头部氛围与纪录横幅 | 专属植物水彩头部插画（`col_v2_enc_header`）+ 进度条 + 公开水域/稀有度双筛选、**未发现公开种统一渲染雾蓝 `?` 剪影（零隐藏种泄露）**、底部金色奖杯横幅实时链接钓鱼纪录并展示清洁中文范围 |
| **钓鱼纪录** (`CollectionPanel.ts` + `collection-v2/`) | 奖杯手账头、按类别图标与颜色区分纪录卡片、清晰可读的范围标题 | **严重缺陷**：列表与历史弹窗直接输出原始 JSON（`["global"]`、`["color","species.carp","normal"]` 等） | 奖杯水彩手账头（`col_v2_rec_header`）、5 类范围独立水彩徽章图标与粉/金/蓝/绿分类胶囊、`formatRecordScopeInfo/Label` 全覆盖 5 类真实 JSON 键及异常安全回退、历史弹窗使用人类可读范围标题与时间格式且零 `rewardBaselineG` / 零 UUID 裸露；**底层选中与 `queryRecordHistory` 原样透传不透明 `scopeKey`** |

### 3.4 必要业务适配与只读边界说明

1. **公共壳层与确认弹窗保持只读**：按 B3 封闭白名单，`MainGameShellView.ts`、`GameTheme.ts`、`ConfirmDialog.ts` 未作改动，保留顶栏与次级切换条（`图鉴与纪录 / 水族馆` 及 `自然图鉴 / 钓鱼纪录 / 成就探索 / 生涯统计`），与已接受 A/B1/B2 保持一致。
2. **诚实槽位呈现（`GAP-03`）**：公开 `ReadApi` 未暴露 `slotTierId`，因此水族馆顶部如实展示 `已建 N 缸` 及当前缸位与 `扩槽见商店` 提示，不捏造未公开的解锁槽位总数。
3. **细微排版观察（非阻断，留待负责人预览裁决）**：`430×900` 及 `320×568` 图鉴卡片底部的「习性」小字清晰可读，但「深水鲈鱼 (?)」/「渊影奇鱼 (?)」习性说明存在 2 行紧凑折行；水族馆图录说明文字区域完整无截断，若负责人希望进一步放大说明字号，可在后续微调中处理。

---

## 4. 新增 B3 美术资源来源、许可、复用与指纹清单

### 4.1 资源统计与许可追溯

- **新建 B3 美术资源**：共 **28 张 PNG**，原始总计 **`336,340 B`（`328.46 KiB`）**，位于白名单目录 `apps/game-client/assets/resources/ui/aquarium-v2/`（14 张）与 `collection-v2/`（14 张），全部配齐 Cocos Creator 3.8.8 `.meta` 且 UUID 全局唯一。
- **`HealingArtLoader.ts` 仅增量注册**：仅新增 28 枚 `aq_v2_*` / `col_v2_*` 键，未改动任何 A/B1/B2 旧键、缓存或消费者。
- **零成本复用既有资源**：`wh_v2_panel_paper`、`wh_v2_pill_mint`、`wh_v2_pill_gold`、`wh_v2_pill_linen`、`wh_v2_pill_coral`、`fish_carp` 等既有水彩图与鱼图（只读复用，0 覆盖、0 体积增量）。
- **来源与许可**：全部 28 张资源均由项目授权工具 `image-generator`（Nano Banana）按 UI-001 绘本规范生成与自研 Python PIL 去底、羽化、九宫格切片、调色板量化产出；**无第三方未授权素材、无未核验字体**，归属项目原创自用许可。
- **最大新增 B3 资源**：`aquarium-v2/bg/aq_v2_tank_fresh.png`（`78,829 B` / `76.98 KiB`，`640×380`）。

### 4.2 28 张新建 B3 PNG 完整清单（固定候选 `12dd6666`）

| 相对路径（`apps/game-client/assets/resources/ui/` 下） | 大小 (B) | 分辨率 | Cocos `.meta` UUID | SHA-256 |
|---|---:|---|---|---|
| `aquarium-v2/bg/aq_v2_tank_empty.png` | 41,783 | 640×380 | `e7874ea4-05b1-45cd-bb84-7d9b37cb7366` | `9F6A3F238E19A4AA912F48BBAD81547FD2C6F445A8C335D91F170E00672B162C` |
| `aquarium-v2/bg/aq_v2_tank_fresh.png` | 78,829 | 640×380 | `490c9307-d094-49fb-800d-43d32ffc7ede` | `ABF35537B01FD00C4939A8829E09AC32BB46AE5227D8C895E6DD7A8D05199849` |
| `aquarium-v2/bg/aq_v2_tank_salt.png` | 67,393 | 640×380 | `df981f05-17e6-42ba-a943-a1c7aeefdda5` | `276F3E39DA7032B3B814151B5DD7EA5B6D9CE87542F39EB528958EC86F5BEE31` |
| `aquarium-v2/bg/aq_v2_tank_special.png` | 72,584 | 640×380 | `6601c3bc-7da0-4bc4-9b2e-21df7bd53ae9` | `ABC1D4BEA45B833D663B555F32EBDCD350F7CC0B92D87BA861F3E135351CC155` |
| `aquarium-v2/icons/aq_v2_bubble.png` | 1,913 | 32×32 | `856d014c-4853-4c33-adc2-f41f66b30aa7` | `A4802C5D3D0B729A2698F3AB42FB9485B910D2AE51EAAEE2C5BC6CA32EE743A2` |
| `aquarium-v2/icons/aq_v2_icon_water_fresh.png` | 1,672 | 64×64 | `56182b1b-a3b5-480f-9248-712427ee00f5` | `18173F6008D511CCA900BDB32AAF7343CA961D6DD737ACBA049C371F8A49D0A9` |
| `aquarium-v2/icons/aq_v2_icon_water_salt.png` | 2,011 | 64×64 | `8bc6f91f-88d0-4c72-a75f-b0ba5ed236b4` | `554F89720EA045D2CBDB11A2BBDBCD2B0B3B80F0A71B50ABCA4A74F85FCA9F9C` |
| `aquarium-v2/icons/aq_v2_icon_water_special.png` | 2,033 | 64×64 | `84156eb3-7433-45cd-95c7-8a677efc0dde` | `FB9DADFB8B7EA06678349CE132DCF4325BA893FBA9E4C96160586332660B0DF2` |
| `aquarium-v2/kit/aq_v2_fish_card.png` | 2,559 | 96×96 | `f1714360-b416-4886-aa0a-1cf4fdf438db` | `E1879531B4A5AFF422E8C669DE820659F09CD3D141705D59CA4B02D91D174883` |
| `aquarium-v2/kit/aq_v2_fish_card_sel.png` | 3,254 | 96×96 | `d3bf0ee2-3ed2-4c82-9249-85ce0b56e468` | `A480742F02B195FA31C12958D6A3A7B84FA57806DB892B8553473FB1FF79119E` |
| `aquarium-v2/kit/aq_v2_pure_pill.png` | 1,940 | 84×36 | `bc8efbdc-c4c5-4a48-a77b-90d751a47e52` | `20491ADE34B8B10D3DE1AB569B4C65E88985B33B0520C9C1E59DB0EA37322084` |
| `aquarium-v2/kit/aq_v2_tab_active.png` | 2,998 | 88×44 | `f23fc59d-38e2-4062-bf9a-b2a01fd4f266` | `741F890098B55034E4C453631A36EE0441B23BC09C86E25C0E081E79A955FA00` |
| `aquarium-v2/kit/aq_v2_tab_dashed.png` | 2,383 | 88×44 | `3eb12652-e9a0-45cd-93cd-e69b2b069cb9` | `963E97E756C08B87D87DC60FA0F675E11BA54D07B89E2FC2B91CF11907406C10` |
| `aquarium-v2/kit/aq_v2_tab_idle.png` | 2,468 | 88×44 | `6b8cc7d8-ba3e-4102-9f8b-94165abadc79` | `8B851DED596B4B86C08B40CE3ADBDAB82A51958BAA0C7BBE7594EA1F8B4D4495` |
| `collection-v2/bg/col_v2_enc_header.png` | 11,497 | 676×140 | `40b996f7-40c2-4e4b-910c-bd2f5de0b98e` | `D7AFCD16334B3ABBA80D4EFCBD5BBFE7FC776601369F75F1B8BA8281D2DE7143` |
| `collection-v2/bg/col_v2_rec_header.png` | 9,426 | 676×112 | `d2ced25a-5048-4311-bf1d-b3f64bd14312` | `51297C81AC6E17A0EF8E8A8857CD77A13591BD8282B5D42FEFB1DDDC49A0D85B` |
| `collection-v2/icons/col_v2_icon_fish_mark.png` | 1,953 | 64×44 | `4d612438-2c1e-48da-b611-42200e790844` | `575BFCA57E6946DA71D53AB9F6FCE7F73C8B038E144B1EC61F015D8BE7C5F58F` |
| `collection-v2/icons/col_v2_icon_scope_color.png` | 1,584 | 56×56 | `7c105343-cd4e-4e7d-97c7-26fe03f58536` | `48C4C297F7738B1A3FDD6632F45D145D74CB602074EB915DB54B857F60276EE5` |
| `collection-v2/icons/col_v2_icon_scope_global.png` | 2,011 | 56×56 | `ad09f74e-17a9-46df-81fb-99237c224651` | `664B7D0BB2162AF2B77951F4A1E8AE0E982D05349A03AB4B77E3668020744A72` |
| `collection-v2/icons/col_v2_icon_scope_region.png` | 1,947 | 56×56 | `773d3b78-f332-4606-b1a0-5e2c429ad367` | `B994D51C0B2BFDCFEB0699A78594016C352F860892163CAE5D42ADDE27AAD1A9` |
| `collection-v2/icons/col_v2_icon_scope_species.png` | 1,873 | 56×56 | `2b612947-47a8-48cc-9e14-5894546ffab2` | `2A75329E2E83C6621B4CB79C4E59534D7FA0C7130CFAF76007611CA482EE1DBA` |
| `collection-v2/icons/col_v2_icon_trophy.png` | 2,440 | 64×64 | `31f6561d-3b1a-4226-b6a1-7245de2ef329` | `201AE64B245254BC6383C3B5A872826F57786DF7237720B85731BEF449242C2E` |
| `collection-v2/icons/col_v2_silhouette_fish.png` | 5,942 | 240×156 | `f57a802c-8d46-4681-afbe-1a317687c363` | `40F8BDB54D6EE8CD29912420B0C1F1C32F10BE6B72626735598DDBF84C08C7B7` |
| `collection-v2/kit/col_v2_rec_row.png` | 2,559 | 96×96 | `c569d3ec-9a32-4b17-91a4-cdfcafb98c98` | `E1879531B4A5AFF422E8C669DE820659F09CD3D141705D59CA4B02D91D174883` |
| `collection-v2/kit/col_v2_rec_row_sel.png` | 3,202 | 96×96 | `63a60e94-805e-48d6-ab99-82cc2756d984` | `3A742D445CB55ED6234933502884A707979059361E2DE6B19CBEFEB91671F34D` |
| `collection-v2/kit/col_v2_spec_card.png` | 2,583 | 96×96 | `f3896265-03a3-4a1b-a50f-12b3344593e5` | `B114AAA58869D7D222C4E6913B3D6B1C100603290F3580213A1B1FB1BF154465` |
| `collection-v2/kit/col_v2_spec_card_undisc.png` | 2,552 | 96×96 | `549ccae7-b6da-477e-aa92-3f688ad32067` | `5AABFE38FF5D7427EB572AAF9BAEAC00BEC406972AEB9142E838A5FDF9908FB9` |
| `collection-v2/kit/col_v2_trophy_banner.png` | 2,951 | 96×56 | `1c2b894b-a448-4fb7-853f-71098bb3c4a8` | `FEA2F45B3A7FCE1871ED57D4BC71B806C6881A138BE2ADF22A81B98A2256BF74` |

---

## 5. `B3-06` & `B3-07` 钓鱼纪录 JSON 标题修复证明

对应 `packages/game-core/src/engine/catch-facts.ts` `recordScopeKeys()` 全部五类真实 JSON 键（含普通与金色异色）：

| 原始不透明 `scopeKey` | 改前输出 (`e3f1c932`) | 改后列表标题 (`12dd6666`) | 分类胶囊 | 微信实机证明 |
|---|---|---|---|---|
| `["global"]` | `["global"]`（泄露） | `全区总纪录` | `全局` | `wx-430x900-records.png` / `wx-360x640-records.png` / `wx-320x568-records.png` |
| `["species","species.carp"]` | `["species","species.carp"]`（泄露） | `鱼种 · 池塘鲤鱼` | `鱼种` | `wx-430x900-records.png` |
| `["region","region.pond"]` | `["region","region.pond"]`（泄露） | `地区 · 静水鱼塘` | `地区` | `wx-430x900-records.png` / `wx-360x640-records.png` / `wx-320x568-records.png` |
| `["regionSpecies","region.pond","species.carp"]` | `["regionSpecies","region.pond","species.carp"]`（泄露） | `静水鱼塘 · 池塘鲤鱼` | `地区×鱼种` | `wx-430x900-records.png` / `wx-360x640-records.png` / `wx-320x568-records.png` |
| `["color","species.carp","normal"]` | `["color","species.carp","normal"]`（泄露） | `池塘鲤鱼 · 普通体色` | `体色` | `wx-430x900-records.png` / `wx-360x640-records.png` / `wx-320x568-records.png` |
| `["color","species.carp","gold"]` | `["color","species.carp","gold"]`（泄露） | `池塘鲤鱼 · 金色异色` | `体色` | `wx-360x640-records.png` / `wx-320x568-records.png` |
| 畸形 / 未知标签 / 缺字段 / 缺译名 | 原样输出或崩溃风险 | 安全回退 `其他纪录范围` / `未知鱼种` / `未知地区` / `特殊体色` | `纪录` | `run-fe-ui-002-b3-tests.mjs` 确定性断言 PASS |

- **历史详情弹窗修复**：[wx-430x900-records-history.png](evidence/b3/wx/wx-430x900-records-history.png) 实测显示 `范围：池塘鲤鱼 · 普通体色（体色 · 共 4 条刷新历史）` 与可读时间格式 `• #1 [最轻纪录] · 2026-12-22 10:30`；零原始 JSON、零 UUID、零原始 epoch、零 `rewardBaselineG`。
- **键语义不改写**：`CollectionPanel.ts` 始终将完整原始 `scopeKey` 原样保存在 `selectedScopeKey` 并透传至 `queryRecordHistory`，严禁按展示中文反查；经真实 BE-009 引擎捕获用例 `B3-06/07` 实测 PASS。

---

## 6. 微信开发者工具 `2.01.2510280` 三尺寸实机验证与同档账目

### 6.1 外部试玩副本来源与脱敏说明

- **运行副本**：`<EXT_RUN_ROOT>/b3-after/run-20261221065814-9a1bbd/devtools-project`
- **副本一致性**：与正式 `output/wechatgame-v1-dev` 共 `525/526` 文件 SHA-256 完全一致，仅仓库外副本的 `project.config.json`（及 `project.private.config.json`）携带开发测试 AppID 以便微信开发者工具直接以 `小游戏模式` 打开（`output/` 目录仍严格保留 `touristappid`，测试 AppID 未进入 Git、日志或本报告）。
- **截图脱敏**：全部 16 张含 DevTools 顶栏窗口的实机截图（`PrintWindow` 仅抓取开发者工具单窗体）均已统一涂抹覆盖右上角开发者头像区域；**Console 错误均为 `0` 条**（仅平台基础库标准黄色提示如 `reportRealtimeAction:fail not support`），顶部微信胶囊及安全区完整避让，无裁切、无重叠、无鱼图拉伸、无原始 JSON 泄露。
- **验证过程注记**：首次切换 `b3-after` 时曾因旧 `b3-before` 实例占用端口 36367 导致旧实例未切包；经视觉质检立即发现并彻底退出旧实例、重新以 `cli.bat open` 干净启动 `b3-after` 后，**本报告及 `evidence/b3/wx/` 收录的全部 16 张截图均 100% 来自干净 `b3-after`（`12dd6666`）**。

### 6.2 16 张改后真实微信开发者工具截图清单（全部绑定 `12dd6666`）

| 序号 | 截图文件（`evidence/b3/wx/`） | 视口 & 缩放 / DPR | 会话 / 隔离档 | 截图时间 (Asia/Taipei) | 页面与实测状态 |
|---:|---|---|---|---|---|
| 1 | [wx-430x900-encyclopedia.png](evidence/b3/wx/wx-430x900-encyclopedia.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:30:46` | 图鉴主页：`Lv.5 / 400 金`、`池塘鲤鱼` (`181g` 最大 / `62g` 最小 / 8 条)、两枚 `?` 雾蓝剪影、底部金色横幅 `全区总纪录 · 最重 181g` |
| 2 | [wx-430x900-encyclopedia-detail.png](evidence/b3/wx/wx-430x900-encyclopedia-detail.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:32:25` | 物种详情弹窗：`图鉴档案 · 池塘鲤鱼`，累计 8 条 / 总重 `873g`、`62g ~ 181g`、普通体色、静水鱼塘 |
| 3 | [wx-430x900-records.png](evidence/b3/wx/wx-430x900-records.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:34:08` | 钓鱼纪录列表：5 条公开纪录覆盖全部 5 类真实范围，**零原始 JSON**，徽章与分类胶囊清晰 |
| 4 | [wx-430x900-records-history.png](evidence/b3/wx/wx-430x900-records-history.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:34:09` | 纪录历史弹窗：`范围：池塘鲤鱼 · 普通体色（体色 · 共 4 条刷新历史）`，可读时间戳，**零原始 JSON / UUID / `rewardBaselineG`** |
| 5 | [wx-430x900-aquarium-01-empty.png](evidence/b3/wx/wx-430x900-aquarium-01-empty.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:34:13` | 水族馆无缸空态：橡木空缸插画、`已建 0 缸 · 扩槽见商店`、`移入:池塘鲤鱼 69g`、`+ 扩充缸位`、`购买(30金)` |
| 6 | [wx-430x900-aquarium-02-buy-confirm.png](evidence/b3/wx/wx-430x900-aquarium-02-buy-confirm.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:36:30` | 购缸确认弹窗：`购买观赏鱼缸确认`，基础淡水缸 / `#1` 缸位 / 淡水 5 空间 `≤250g` / `30` 金（持有 `400` 金）/ 纯观赏声明 |
| 7 | [wx-430x900-home-sync.png](evidence/b3/wx/wx-430x900-home-sync.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:40:08` | 购缸后往返商店与主页联动：`Lv.5 / 370 金` (`400-30`)、`鱼护 8/8` 满仓停钓保护有效；A 主页无回退 |
| 8 | [wx-430x900-aquarium.png](evidence/b3/wx/wx-430x900-aquarium.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:42:57` | 水族馆单鱼入缸：`#1 基础淡水缸 · 2/5`，`69g` 池塘鲤鱼实鱼入缸游动（`1.54:1` 保比例），`共 1 条 · 纯观赏`，回执 `✓ 鱼获移动成功（金币变动 0）` |
| 9 | [wx-430x900-aquarium-2fish.png](evidence/b3/wx/wx-430x900-aquarium-2fish.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:42:59` | 水族馆双鱼共游：`4/5` 空间，`69g 偏小` + `95g 标准` 双鲤鱼游动，`共 2 条 · 纯观赏`，下一待移入 `64g` |
| 10 | [wx-430x900-aquarium-returned.png](evidence/b3/wx/wx-430x900-aquarium-returned.png) | `430×900` (70%, DPR 2) | 会话 S1（同档闭环） | `2026-12-22 10:43:01` | 移回鱼护后：`69g` 归还鱼护，`95g` 留缸，`2/5` 空间、`共 1 条 · 纯观赏`，`0` 丢鱼、`0` 重复、`0` 金币漂移 |
| 11 | [wx-360x640-encyclopedia.png](evidence/b3/wx/wx-360x640-encyclopedia.png) | `360×640` (70%, DPR 3) | 会话 S2（独立新档） | `2026-12-22 10:49:55` | `360×640` 图鉴：`Lv.5 / 400 金`，实测触发 **`✦ 含异色`**，`181g` 最大 / `54g` 最小 / 8 条，胶囊避让完美 |
| 12 | [wx-360x640-records.png](evidence/b3/wx/wx-360x640-records.png) | `360×640` (70%, DPR 3) | 会话 S2（独立新档） | `2026-12-22 10:51:42` | `360×640` 钓鱼纪录：`6` 条纪录、`下一页` 可用；同时实测 **`池塘鲤鱼 · 金色异色`** 与 **`池塘鲤鱼 · 普通体色`** 双体色清洁中文显示 |
| 13 | [wx-360x640-aquarium.png](evidence/b3/wx/wx-360x640-aquarium.png) | `360×640` (70%, DPR 3) | 会话 S2（独立新档） | `2026-12-22 10:51:44` | `360×640` 水族馆空态：橡木空缸、三张占位卡、`移入:池塘鲤鱼 156g`、`购买(30金)`，无裁切重叠 |
| 14 | [wx-320x568-encyclopedia.png](evidence/b3/wx/wx-320x568-encyclopedia.png) | `320×568` (70%, DPR 2) | 会话 S3（独立新档） | `2026-12-22 10:55:42` | `320×568` 小屏图鉴：`Lv.5 / 400 金`、`✦ 含异色`、`158g` 最大 / `50g` 最小 / 8 条，胶囊与文字无挤压 |
| 15 | [wx-320x568-records.png](evidence/b3/wx/wx-320x568-records.png) | `320×568` (70%, DPR 2) | 会话 S3（独立新档） | `2026-12-22 10:55:43` | `320×568` 小屏钓鱼纪录：`6` 条纪录、`下一页` 可用，`金色异色` + `普通体色` + 全局/地区/地区×鱼种全部清洁中文 |
| 16 | [wx-320x568-aquarium.png](evidence/b3/wx/wx-320x568-aquarium.png) | `320×568` (70%, DPR 2) | 会话 S3（独立新档） | `2026-12-22 10:55:44` | `320×568` 小屏水族馆空态：橡木空缸、占位卡、按钮触控与安全区正常 |

### 6.3 会话 S1（`430×900`）单一隔离档连续闭环账目

| 步序 | 时间 (Asia/Taipei) | 操作 / 命令 | 目标 | 操作前金币 | 操作后金币 | 变动 | 鱼缸 / 鱼获 / 容量状态 | 证据截图 |
|---:|---|---|---|---:|---:|---:|---|---|
| 0 | `10:30:05` | 新档初始化 | — | — | `300` | — | `Lv.1`；鱼护 `0/8`；已建 `0` 缸 | 启动状态 |
| 1 | `10:30:05`–`10:30:44` | 自然垂钓 + 合法成就结算 | `achievement.catch1` (`+50`)、`achievement.complex` (`+50`) | `300` | `400` | `+100` | `Lv.1 → Lv.5`；鱼护 `8/8` 满仓停钓；图鉴发现 `池塘鲤鱼` (`62g~181g`)；公开纪录 `5` 条 | `wx-430x900-encyclopedia.png` / `records.png` |
| 2 | `10:36:30`–`10:38:10` | `BUY_TANK`（确认购买） | 基础淡水缸 (`#1` 缸位) | `400` | `370` | `-30` | 已建 `0 → 1` 缸 (`#1` 淡水 / `0/5` / `≤250g`) | `wx-430x900-aquarium-02-buy-confirm.png` → `home-sync.png` |
| 3 | `10:40:08` | 往返商店与垂钓主页 | 路由联动 | `370` | `370` | `0` | 主页实时同步 `Lv.5 / 370 金 / 8/8` 停钓保护 | `wx-430x900-home-sync.png` |
| 4 | `10:42:57` | `MOVE_FISH`（移入第 1 条） | `池塘鲤鱼 69g` → `#1` | `370` | `370` | `0` | `#1` 空间 `0 → 2/5`（`共 1 条 · 纯观赏`） | `wx-430x900-aquarium.png` |
| 5 | `10:42:59` | `MOVE_FISH`（移入第 2 条） | `池塘鲤鱼 95g` → `#1` | `370` | `370` | `0` | `#1` 空间 `2 → 4/5`（`共 2 条 · 纯观赏`） | `wx-430x900-aquarium-2fish.png` |
| 6 | `10:43:01` | `MOVE_FISH`（移回鱼护） | `池塘鲤鱼 69g` → 鱼护 | `370` | `370` | `0` | `#1` 空间 `4 → 2/5`（留 `95g`，`共 1 条`）；`0` 丢鱼 / `0` 重复 | `wx-430x900-aquarium-returned.png` |

> **账目闭合核验**：`300 + 50 + 50 - 30 = 370 金`，零差额、零重复扣款。会话 **S2 (`360×640`)** 与 **S3 (`320×568`)** 均为切换视口后的独立新档，绝不与 S1 拼接。

### 6.4 开发配置下平台手工实测边界透明声明（`TASK.md` §4.2）

| 边界场景 | 微信模拟器手工状态 | 真实 BE-009 自动化覆盖 | 原因说明 |
|---|---|---|---|
| `UPGRADE_TANK` 升级、多缸切换、无槽位 / 余额不足 / 非法升级拒绝 | `NOT_RUN` | **PASS**（`run-fe-ui-002-b3-tests.mjs`） | 会话 S1 保留单一基础淡水缸完成买缸/双鱼共游/移回闭环；未改档刷钱触发高阶多缸与扩槽组合 |
| 缸满、水域不兼容、超承重、鱼护满拒绝及过期选中项防静默改派 | `NOT_RUN` | **PASS**（`run-fe-ui-002-b3-tests.mjs`） | 当前池塘初始档自然产出均为 `池塘鲤鱼` (`≤181g`)，无法自然触及海水/特殊缸或 `>250g` 拒收边界 |
| 图鉴隐藏未发现种不泄密、稀有度筛选、`STALE_REVISION` 游标重置 | `NOT_RUN` | **PASS**（`run-fe-ui-002-b3-tests.mjs`） | 正常手工流程无并发游标失效或未公开种切换 |
| 同一操作控件双连点防重、确认期间切换防护、前后台 `handlePlatformHide/Show` | `NOT_RUN` | **PASS**（`run-fe-ui-002-b3-tests.mjs`） | 需精确控制首笔回执未返回窗口与生命周期回调，由真实 BE-009 自动化测试覆盖 |

---

## 7. `B3-01`～`B3-09` 逐项验收矩阵（绑定固定源码 `12dd6666c23eb57f7d326798a6d055134a3d1f28`）

| 验收项 | 结论 | 绑定证据与实测详情 |
|---|---|---|
| `B3-01` | **PASS** | 三页均产出 V1 原稿+改前+改后三方对照及双栏对照共 6 张 `compare-*.png`（等宽保比例、零拉伸）；微信开发者工具 `2.01.2510280` 三尺寸（`430×900`、`360×640`、`320×568`）共 16 张真实截图（远超 9 张底线）；Console `0` 错误，胶囊安全区、长标题、数字、按钮与触控无异常；空态/确认/详情/历史弹窗均独立留证。 |
| `B3-02` | **PASS** | 微信实机覆盖无缸、空缸、单鱼、双鱼及移回状态；清晰区分 `已建 N 缸`、扩槽引导 (`GAP-03`) 与缸内空间 (`0/5→2/5→4/5→2/5`)，标注 `纯观赏` 无产出；游动与气泡动画在路由离页与 `dispose()` 清理经自动化测试核验通过。 |
| `B3-03` | **PASS**（高阶手工边界标 `NOT_RUN`） | 微信实机完整验证 `BUY_TANK` 选择→确认弹窗（`wx-430x900-aquarium-02-buy-confirm.png`）→扣款 `-30` 金 (`400→370`)→建缸成功；`UPGRADE_TANK`、取消零派发、余额不足/无槽位/非法升级、确认期间切换及双连点防重由 `run-fe-ui-002-b3-tests.mjs` 真实 BE-009 用例验证通过。 |
| `B3-04` | **PASS**（不兼容/超重手工边界标 `NOT_RUN`） | 微信实机验证 `MOVE_FISH` 两次移入 (`69g`、`95g`) 与一次移回 (`69g`)，鱼获归属唯一、两侧计数与空间准确、`0` 丢鱼/`0` 重复/`0` 金币漂移；不兼容/缸满/鱼护满/过期选中项拒绝由真实 BE-009 用例验证通过。 |
| `B3-05` | **PASS**（游标失效手工边界标 `NOT_RUN`） | 微信三尺寸均验证已发现 `池塘鲤鱼`（含 `✦ 含异色`）与公开未发现雾蓝 `?` 剪影、详情弹窗及底部金色纪录横幅；隐藏未发现种零泄露、稀有度筛选、分页及 `STALE_REVISION` 恢复由 `fe-ui-001` (`33/33`) 与 `fe-ui-002-b3` (`8/8`) 验证通过。 |
| `B3-06` | **PASS** | 改前 `pre-change-json-title-repro.txt` 复现 `6/6 RAW_JSON_LEAK=true`；改后微信实机 S1/S2/S3 验证全部 5 类真实 `catch-facts.ts` `recordScopeKeys`（含 `normal` 与 `gold` 体色）列表与历史弹窗均显示清洁中文标题，**零原始 JSON / 内部标识**；畸形/未知/缺字段安全回退由 `fe-ui-002-b3` 验证通过。 |
| `B3-07` | **PASS** | 历史弹窗真实展示范围中文标题、刷新条数与可读时间戳，零 `rewardBaselineG`、零 UUID；`selectedScopeKey` 与 `queryRecordHistory` 原样透传完整不透明 `scopeKey`、空态/翻页/换选中/失败不串项由 `fe-ui-002-b3` 与 `fe-ui-001` 回归通过。 |
| `B3-08` | **PASS** | 会话 S1 单一隔离档走完自然垂钓→满仓停钓→图鉴/详情→钓鱼纪录/历史→购缸→双鱼移入→移回→商店与主页同步闭环（`300+50+50-30=370`）；成就/生涯/前后台/存档隔离及 A/B1/B2 回归由 5 套前端自动化测试（`58/58 PASS`）与微信实机核验通过。 |
| `B3-09` | **PASS** | 干净固定候选 `12dd6666` 上：`tsc` `RC=0`（269 文件，覆盖全部 7 份 B3 `.ts`）、5 套前端测试 `58/58 PASS`、4 目标构建与来源隔离（含正反例与正式 `PRODUCTION_UNBOUND`）全部 `RC=0` `OVERALL: PASS`；包体精确分账对比 B2 见 §8.3，主包远低于 `4 MiB` 红线。 |

---

## 8. 工程验证、四目标构建、包体对比与 G6.2 证据复用

### 8.1 类型检查与自动化测试（固定源码 `12dd6666`）

| 命令 | 结果 | 统计 / 耗时 | 备注 |
|---|---|---|---|
| `node node_modules/typescript/bin/tsc -p apps/game-client/tsconfig.typecheck.json --noEmit --listFiles` | **`RC=0` PASS** | `269` 文件 / `0` 错误 / `22.7s` | 覆盖 `HealingArtLoader.ts`、`AquariumV2LayoutSpec.ts`、`AquariumV2Components.ts`、`AquariumPanel.ts`、`CollectionV2LayoutSpec.ts`、`CollectionV2Components.ts`、`CollectionPanel.ts` 全部 7 份 TS |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | **`RC=0` PASS** | `33/33` PASS（0 fail, 0 skip） | 全量 `C-T01`/`C-T02` 及 `STALE_REVISION` 契约无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-tests.mjs` | **`RC=0` PASS** | `3/3` PASS | A 阶段主页无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-b1-tests.mjs` | **`RC=0` PASS** | `5/5` PASS | B1 阶段鱼护无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-b2-tests.mjs` | **`RC=0` PASS** | `9/9` PASS | B2 阶段装备/钓点/商店及补证强断言全无回退 |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-b3-tests.mjs` | **`RC=0` PASS** | `8/8` PASS | B3 28 资源/UUID、水族馆/购缸/升级/移动/防重、图鉴隐藏种防泄、真实 BE-009 捕获驱动 `CollectionPanel` 5 类范围与原键透传 |

脱敏汇总日志：[evidence/b3/b3-tests-run.txt](evidence/b3/b3-tests-run.txt)（`58/58 PASS`，0 失败，0 跳过）。

### 8.2 四目标真实构建与来源隔离校验（干净候选 `12dd6666`）

| 构建目标 | 文件数 | 总字节 | `bundleDigest` (SHA-256) | 构建/校验耗时 | 校验结论 |
|---|---:|---:|---|---|---|
| `wx-v1-dev` (`run-20261221065814-9a1bbd`) | `526` | `6,201,764 B` | `1b6e08dfc5af551e06a6408e95b0d74c5575941232782a1000d557c5eb73c580` | `1,349.0s` / PASS | **`OVERALL: PASS`**（12/12 静态 + 3/3 负样本 `REJECTED`） |
| `web-mobile-fe003-dev` | `521` | `6,300,349 B` | `7c10500da8137a62eebc004a69ad5a1ca74eefe36a3cb6d416ec1e2c47366da8` | `466.8s` / `7.9s` | **`OVERALL: PASS`**（`FULL_FINAL_ARTIFACT_INTEGRITY_AND_PROVENANCE`） |
| `web-mobile` | `521` | `6,278,578 B` | `630c235c77db8ca1bace94631931b4e3c23bfebfc81919b9125ac6298da79cff` | `371.6s` / `6.9s` | **`OVERALL: PASS`**（保留 `PRODUCTION_UNBOUND`） |
| `wechatgame`（正式） | `533` | `6,190,642 B` | `9819bd67745385986ae114d7177a2db6ab9295025b566283c91ffb167c572efd` | `469.8s` / `7.6s` | **`OVERALL: PASS`**（10/10 微信审计 + 保留 `PRODUCTION_UNBOUND`） |

原始摘要见 [evidence/b3/b3-wx-v1-dev-summary.txt](evidence/b3/b3-wx-v1-dev-summary.txt) 与 [evidence/b3/b3-3targets-and-tsc-summary.txt](evidence/b3/b3-3targets-and-tsc-summary.txt)。

### 8.3 包体结构变化（严格区分主包与分包，对比 B2 基线）

| 指标 | B2 核验值 (`730ab2a5`) | B3 实测值 (`12dd6666`) | 相对 B2 增量 | 平台限制 / 评估 |
|---|---:|---:|---:|---|
| 微信开发主包（`wx-v1-dev` 主包，不含分包） | `2,793,926 B` (`2.664 MiB`) | **`2,823,791 B` (`2.693 MiB`)** | `+29,865 B` (`+29.17 KiB`) | 远低于 `4 MiB`（余量 `1.307 MiB`） |
| 正式微信主包（`wechatgame` 主包，不含分包） | `2,780,206 B` (`2.651 MiB`) | **`2,810,072 B` (`2.680 MiB`)** | `+29,866 B` (`+29.17 KiB`) | 远低于 `4 MiB`（余量 `1.320 MiB`） |
| `resources` 分包体积（复用既有分包） | `2,910,205 B` (`2.775 MiB`) | **`3,377,973 B` (`3.221 MiB`)** | `+467,768 B` (`+456.80 KiB`) | 含 28 张新 PNG (`336,340 B`) 及引擎元数据；健康可控 |
| `spike-pack` 分包（仅正式 `wechatgame`） | `2,597 B` | **`2,597 B`** | `0 B` | 无变化 |
| `wx-v1-dev` 产物总计 | `5,704,131 B` (`5.440 MiB`) | `6,201,764 B` (`5.914 MiB`) | `+497,633 B` | 远低于 20 MiB 上限 |
| 正式 `wechatgame` 产物总计 | `5,693,008 B` (`5.429 MiB`) | `6,190,642 B` (`5.904 MiB`) | `+497,634 B` | 远低于 20 MiB 上限 |
| 最大新增资源文件 | — | `aq_v2_tank_fresh.png` | `78,829 B` (`76.98 KiB`) | `640×380` 量化水彩图，无膨胀 |

### 8.4 PM-004 G6.2 未改动模块证据复用表（`REUSED_EVIDENCE`）

| 模块 / 路径 | 原核验 SHA | 匹配依据（相对 `730ab2a5..12dd6666`） | 本轮消费者回归 |
|---|---|---|---|
| `packages/game-core/`、`packages/game-application/`、`packages/game-config/`、`packages/contracts/` | `730ab2a5`（承自 BE-009） | `git diff` 0 改动；无契约、经济、规则或存档机制变化 | 5 套前端集成测试（`58/58 PASS`）实时调用真实 BE-009 引擎验证 |
| `apps/game-client/scripts/wx-v1-dev/`、`build-cocos.mjs`、`verify-build-artifacts.mjs` | `730ab2a5` | `git diff` 0 改动；分包与来源校验门禁原样保留 | 本轮 4 目标全部重新执行构建与正反校验 `OVERALL: PASS` |
| `MainGameShellView.ts`、`GameTheme.ts`、`ConfirmDialog.ts`、`FishingMainPanel.ts`、`WarehousePanel.ts`、`GearAndRegionPanel.ts`、`ShopPanel.ts` | `730ab2a5` | `git diff` 0 改动；未修改共享壳层或已接受 A/B1/B2 页面 | `fe-ui-001` (`33/33`) + A/B1/B2 套件 (`17/17`) + 微信 `430×900` 主页/商店联动实测 |

---

## 9. 脱敏审计、遗留事项、环境差异与停止声明

- **脱敏审计**：本报告、`TASK.md` 追加记录及 `evidence/b3/` 下全部文件（见 [evidence/b3/SHA256SUMS.txt](evidence/b3/SHA256SUMS.txt)，共 30 个被校验文件）已执行自动化正则检查：**0** 个测试 AppID、**0** 个本机绝对路径、**0** 个用户名、**0** 个凭证/密钥；全部 16 张 DevTools 窗口截图右上角开发者头像已涂抹脱敏。
- **白名单零越界**：固定源码候选 `12dd6666c23eb57f7d326798a6d055134a3d1f28` 仅包含 B3 封闭白名单内 80 个文件；相对 `12dd6666` 之后无任何源码、资源、配置或测试改动。
- **环境差异**：公司机微信开发者工具为已批准的 `2.01.2510280`（历史 B2 为家机 `2.02.2612010 Stable`），两版本不推定等效；改前包为公司机干净隔离重建包，非家机原始包。
- **遗留事项 / 观察项**：
  1. §6.4 所列 4 类开发配置自然不可达边界在微信模拟器手工侧保持 `NOT_RUN`，均已由真实 BE-009 自动化用例验证 PASS。
  2. §3.4 图鉴未发现卡片两行小字习性说明及水族馆图录区域可随负责人试玩反馈决定是否后续微调字号。
- **未同步事项**：`NONE`（待本交付提交推送并完成独立远端读回后归零）。
- **停止声明**：报告与证据交付即停，等待项目负责人亲自试玩与视觉确认及主控预审；绝不擅自启动 B4、综合独审、冻结、合并、tag、真机调试、上传、预览分发或发布。

---

## 10. 补充勘误、缺陷复现与定点补证（`FE-UI-002-B3-SUPPLEMENT-01` · 2026-12-22）

本节仅追加归档，不修改上文任何既有内容或历史 `evidence/b3/` 原件；完整细节与原始脱敏测试输出见 [evidence/b3/supplement-01/REPORT.md](evidence/b3/supplement-01/REPORT.md) 及 [evidence/b3/supplement-01/b3-supplement-01-test-run.txt](evidence/b3/supplement-01/b3-supplement-01-test-run.txt)。

- **可信缓存与命令**：仅在 `run-fe-ui-002-b3-tests.mjs` 透传 `--no-build`，执行 `node tests/frontend/fe-ui-002/run-fe-ui-002-b3-tests.mjs --no-build`；核实 **`PASS (VERIFIED_TRUSTED_BUILD_CACHE)`**，未重建游戏、引擎或包体。
- **固定游戏源码零改动**：`12dd6666c23eb57f7d326798a6d055134a3d1f28`（`apps/`、`packages/`、`config/` `0` diff）。
- **补证测试提交**：`a73e2d86790b7942550a71411faacd5e2a7a7528`（`13` 项：`12 PASS`、`1 FAIL`、`0 skipped`，退出码 `1`）。
- **逐项结果**：
  1. **`B3-GAP-01`（购缸与升级）— `PASS`**：`B3-SUPP-01A`（UI 桩确认取消零派发、回执前 3 输入仅 1 派发、确认期间变更拦截、非法升级禁用）+ `B3-SUPP-01B`（真实 BE-009 `SAVE-B3-SUPP-01B`：`BUY_TANK` 与 `UPGRADE_TANK` 均合法制造 `INSUFFICIENT_GOLD` 零误扣并合法售鱼恢复成功、`NO_TANK_SLOT`、非法升级 UI 禁用 vs 引擎拒绝、金流闭合）。
  2. **`B3-GAP-02`（鱼获归属与保护）— `PASS`**：`B3-SUPP-02`（`WarehousePanel` 与 `AquariumPanel` 双入口、唯一 `fishId` 归属、锁定与保护往返保留、回执前连点/换缸/过期防静默、`TANK_FULL` 与 `WAREHOUSE_FULL` 腾位后同鱼重试、`TANK_INCOMPATIBLE` 及固定 `DevConfigFixture` 超重不可达证明 `199g < 250g`）。
  3. **`B3-GAP-03`（同档闭环）— `FAIL`（复现真实产品缺陷 `DEFECT-B3-SUPP-01`，源码未改）**：`B3-SUPP-03`（`SAVE-B3-SUPP-03-LOOP`）发现 `apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts:638-642` 在 `.finally()` 中仅重置 `localCommandInFlight = false` 而漏调 `this.render(latest)`（对比 `WarehousePanel.ts:728-734` 与 `ShopPanel.ts:395`），在无额外 `tick()` 刷新时 `BtnMoveWarehouseFishToTank` 卡禁用。诊断对照 `B3-SUPP-03-DIAG`（`SAVE-B3-SUPP-03-DIAG`）确认模拟前台 `tick()` 刷新后步骤 4～9（移入→图鉴→纪录→历史→移回→回主页同步及 `300+50-30=320` 金流闭合）无下游缺陷。
  4. **`B3-OBS-01`（`526/526` vs `525/526` 勘误）— `PASS`**：`b3-wx-v1-dev-summary.txt:13` 记录的是 **T1（`2026-12-21 ~16:15–16:16`，配置替换前）** `526/526` 匹配快照且未刷新；`B3-REPORT.md` §6.1 及 `DELIVERY-B3-01` 记录的是 **T2（`~17:04` 仅向仓库外 `devtools-project` 复制测试 `project.config.json` 与 `project.private.config.json` 后）及 T3（`2026-12-22 09:49:54` 开发者工具写回 mtime）** 的结果。实盘只读复核：`output/wechatgame-v1-dev` = `526` 文件（`project.config.json` `463 B`、`touristappid`）；`devtools-project` = `527` 文件（`525/526` SHA-256 匹配 + `1` 修改 `project.config.json` `1,338 B` + `1` 额外 `project.private.config.json` `622 B`）。

---

## 11. 定点整改与复验记录（`FE-UI-002-B3-R1` · 2026-12-22）

本节仅追加归档，完整报告、脱敏日志、15 张微信原图与校验清单见 [evidence/b3/r1/REPORT.md](evidence/b3/r1/REPORT.md) 及 [evidence/b3/r1/SHA256SUMS.txt](evidence/b3/r1/SHA256SUMS.txt)。第 1～10 节及历史 `evidence/b3/`（含 `supplement-01/` 原 `FAIL` 记录）均原样保留未改动。

- **接手与源码候选**：
  - 授权 HEAD：`c0fc1c5060db26e5cb81f60a8327beca7c9ea73a`
  - 接手提交（`HANDOFF-B3-R1-01`）：`4bfccce414eb1bcbb4ec219c8ff53ee807d54a93`
  - **固定修复源码候选**：`032a76972058225c391a597c6665d89cbe4591c8`（相对 `12dd6666` 游戏源码唯一修改：`apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts` `+16/-3`；专项测试仅在 `fe-ui-002-b3-aquarium-collection.test.ts` 追加 `B3-R1-01/02` `+304` 行，原 13 项与 `B3-SUPP-03` / `B3-SUPP-03-DIAG` 零修改）。
- **缺陷根因与修复**：`AquariumPanel.ts` 在 `dispatchCommand()` 同步通知早于 `.finally()` 解除 `localCommandInFlight` 后缺少重绘；现新增 `syncAfterCommandSettled()`（带 `disposed` 与活动路由守卫，优先读取 `getState?.() ?? this.lastState`），并在 `catch` / `p.finally()` / 同步 `else` 解除标记后立即调用。
- **修复前后与回归结果**：
  - 修复前（`a73e2d86` / `75ecc23a`）：`B3-SUPP-03` **`FAIL`**（`12/13 PASS`, `1 FAIL`, `EXIT_CODE=1`）。
  - 修复后（`032a7697`）：`tsc` **`EXIT_CODE=0`**（`268` 清单文件 / `68` 个 `.ts` 源码文件，覆盖 `AquariumPanel.ts`）；五组前端测试 **`65/65 PASS`**（`fe-ui-001` `33/33`、`A` `3/3`、`B1` `5/5`、`B2` `9/9`、`B3` **`15/15`**；原 `B3-SUPP-03` 在 `autoTicker=false` 且零手动 `tick`/`render` 下直接 **`PASS`**，`B3-SUPP-03-DIAG` 独立保留，`B3-R1-01/02` 全 `PASS`）。
- **四目标真实构建与隔离核对（干净 `032a7697`）**：
  - `wx-v1-dev`：`526` 文件，主包 `2,824,336 B`（较 `12dd6666` `+545 B`）+ `resources` `3,377,973 B`（`0 B` 增量），`OVERALL: PASS`（静态 `12/12` + 反例 `3/3 REJECTED`）；副本 T1 `526/526`、T2 `525/526`（预期差异 `project.config.json` 与新增 `project.private.config.json`）。
  - `web-mobile-fe003-dev`：`521` 文件，`6,300,912 B`，`OVERALL: PASS`。
  - `web-mobile`：`521` 文件，`6,279,135 B`，`OVERALL: PASS`（保留 `PRODUCTION_UNBOUND`）。
  - `wechatgame`：`533` 文件，主包 `2,810,627 B`（较 `12dd6666` `+555 B`）+ `resources` `3,377,973 B` + `spike-pack` `2,597 B`，`OVERALL: PASS`（审计 `10/10` + 保留 `PRODUCTION_UNBOUND`）。
- **微信开发者工具 `2.01.2510280` 三尺寸实测**：共 **15 张**头像脱敏原图（`430×900` 9 张完整闭环含 `15:34:16` 移回→`15:34:18` 主页同步及 `300+50+50-30=370` 账目闭合；`360×640` 3 张；`320×568` 3 张），三尺寸均 `Lv.5 / 400 金`（购缸后 `370 金`）、5 类中文纪录范围无原始 JSON、`0` Console 错误。
- **阶段状态**：**`FE_UI_002_B3_R1_READY_FOR_OWNER_PREVIEW`**；停止等待项目负责人试玩与主控复核，不启动 B4、综合独审、冻结、合并、tag、真机调试、上传或发布。

---

## 12. 跨机单次重建补证与勘误记录（`FE-UI-002-B3-R1-SUPPLEMENT-01` · 方案 B · 2026-12-25）

本节仅追加归档，第 1～11 节及历史 `evidence/b3/`（含 `evidence/b3/supplement-01/` 原 `FAIL` 与 `evidence/b3/r1/REPORT.md`、`evidence/b3/r1/SHA256SUMS.txt`）均原样保留未改动。完整报告、脱敏构建/校验摘要、副本差异记录、微信实测日志、6 张头像脱敏原图及独立纯 LF 清单见 [evidence/b3/r1/supplement-01/REPORT.md](evidence/b3/r1/supplement-01/REPORT.md) 与 [evidence/b3/r1/supplement-01/SHA256SUMS.txt](evidence/b3/r1/supplement-01/SHA256SUMS.txt)。

- **跨机接手与授权链（固定源码零改动）**：
  - 固定 R1 游戏源码及测试候选：**`032a76972058225c391a597c6665d89cbe4591c8`**（`apps/`、`packages/`、`config/`、`tests/` 零修改）
  - 方案 B 跨机授权 HEAD：`b333ed011203f842b758c043d92bb994cd7fa7a4`（`OWNER-NEW-PC-BOOTSTRAP-01` / `B3-ENV-02` / `ROLE-B3-R1-SUPPLEMENT-02` / `B3-R1-SUPPLEMENT-AUTH-02`）
  - 新机接手提交（`HANDOFF-B3-R1-SUPPLEMENT-01`）：`ece29acddf7ce32e80707c81dae0a8d2c517442a`
  - 负责人追加补建授权（`B3-R1-SUPPLEMENT-AUTH-03`）：`a82b44bb5e4ea5f243d64008a3acb54b3ce2e1c0`（原话：`额外授权1次`）
  - 执行者与环境：新电脑 Antigravity `Gemini Neon High`（宿主机 `ERICWONG`，Windows 11 Pro x64）；Node `v24.20.0` / npm `11.4.2` / TS `5.9.3` / Cocos Creator `3.8.8` / **微信开发者工具 `2.02.2612242 Nightly`**（与原公司机 `2.01.2510280` 及历史家机 `2.02.2612010 Stable` **不推定等效**）。
- **单次重建（累计 `2/2`）、校验与副本 T1/T2/T3**：
  - 第 1 次构建（`run-20261225082704-98ae33`，`153s`，`EXIT_CODE=1`）：Cocos Creator 构建 526 文件完成后，因 PowerShell 5.1 `$ErrorActionPreference='Stop'` 捕获 `stderr` 正常警告导致拷贝中断于 `10/526`；已保留现场并停报。
  - 第 2 次补建（`run-20261225083405-fbfdaf`，`80.03s`，`EXIT_CODE=0`）：`526` 文件，主包 `2,824,342 B`（较旧 R1 `2,824,336 B` 差 `+6 B`）+ `resources` `3,377,973 B`（`0 B` 差）= `6,202,315 B`，`bundleDigestSha256=94868e283f8a91a36c5c173282a64a8ebe0c082b2e05575c04d2594026c4a2c1`；`verify.mjs` **`OVERALL: PASS`**（`8.07s`，正例 `17/17` 含静态 `12/12`，反例 `NEG-01/02/03` 全部 `REJECTED`）。
  - 新副本核验：T1 `526/526` 完全匹配；T2/T3（导入打开及实测后复核）`525/526` 完全匹配（`project.config.json` 本地测试配置修改；新增 `project.private.config.json` `641 B` 与 Electron 运行日志 `debug.log` `3,598,144 B` 未入库）。
- **`B3-R1-GAP-01`（微信真实业务拒绝后直接恢复）— `PASS`**：
  - 视口 `430×900 (DPR 2)`、新隔离自然档 `NEW-PC-S1`、Console `0` Errors：`Lv.5 / 400 金 / 8/8` → 购置 `#1 基础淡水缸` (`370 金`, `0/5`) → 移入 `池塘鲤鱼 154g · 巨型` (`4/5`, 余 `1` 格) → 点击 `移入:池塘鲤鱼 195g` 触发真实缸满拒绝 **`目标鱼缸空间不足。`**（界面未显错误码；`370 金` 零误扣、`154g` 未动、`195g` 未丢未重、`移入`/`移回`/`购买` 均立即可用）→ 原面板直接点击 `移回鱼护`（`0/5`，游标保持 `195g`，`移回` 诚实禁用）→ 原面板直接点击 `移入:池塘鲤鱼 195g`（`4/5`，**`195g · 纪录级`** 唯一入缸，`154g` 归还鱼护，`✓ 鱼获移动成功（金币变动 0）`）→ 闭环后回主页 `Lv.5 / 370 金 / 鱼护 7/8`。全程无切页、无重载、无刻意等待、无手动刷新；截图不声称零 tick，关闭自动刷新证据引用原 R1 自动化。
- **`B3-R1-OBS-01`（验收矩阵编号勘误与历史引用修正）— `PASS`**：
  - 已在 [evidence/b3/r1/supplement-01/REPORT.md](evidence/b3/r1/supplement-01/REPORT.md) §4 追加严格对齐 `TASK.md` 原表的 `B3-01`～`B3-09`、`R1-FIX` 及「证据脱敏与留档」完整矩阵（分层标注新机微信、原公司机微信、真实 BE-009 自动化、UI 桩、历史复用与平台 `NOT_RUN`），并更正原 R1 §7 末历史引用：
    - 原 B3 游戏源码 `12dd6666c23eb57f7d326798a6d055134a3d1f28` → 原 B3 交付证据 `feb9f5f7b4d15f71e80eea97e8f60efa2e17b34a`
    - 原补证专项测试 `a73e2d86790b7942550a71411faacd5e2a7a7528` → 原补证交付证据 `75ecc23a855a024bdff1a679c1d64cf44b0fe580`
    - 原 R1 固定候选 `032a76972058225c391a597c6665d89cbe4591c8` → R1 交付证据 `f4b4a08a32d1a390ae2b70eba0ded4b6f68480da`
- **阶段状态**：**`FE_UI_002_B3_R1_SUPPLEMENT_01_READY_FOR_REVIEW`**；停止等待项目负责人试玩与 ChatGPT 主控复核，不自行宣布 B3 整体最终验收通过。


