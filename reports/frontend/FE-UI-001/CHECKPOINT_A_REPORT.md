# FE-UI-001 检查点 A（基础视觉工程）实现与验证报告

- **任务 ID**：`FE-UI-001`
- **检查点**：Checkpoint A（基础视觉工程：A01～A05）
- **基线分支 / 起点 SHA**：`dev/fe-ui-001` @ `00007275fb372b291bbe41355627fa2c6fcedf5f`
- **工作区路径**：`E:\idle-fishing-fe-ui-001`
- **实际实现模型**：Gemini（未改动前端唯一实现者归属，不承担独立审核、不执行 Git commit/push）
- **Git 同步状态**：`CODEX_SYNC_PENDING`（本轮未执行任何 Git 提交、推送、合并或 tag 操作）

---

## 1. 实际新增和修改的文件清单

以下经 `git status --short -uall` 实测确认，全部变更均严格限定在 `FE-UI-001` 授权白名单路径内：

### 1.1 修改文件（9 项）

- `apps/game-client/assets/scenes/Fe003Dev.scene`（相机背景色 `_color` 调整为暖亚麻色 RGBA `(245, 239, 225, 255)`）
- `apps/game-client/assets/scenes/MainGame.scene`（相机背景色 `_color` 调整为暖亚麻色 RGBA `(245, 239, 225, 255)`）
- `apps/game-client/assets/scripts/app/ViewportSafeArea.ts`（新增 `MenuButtonCapsuleRect`、`ShellResponsiveMetrics`、`readPlatformCapsuleRect`、`computeShellResponsiveMetrics`，保持原有 `computeViewportSafeAreaLayout` 等接口向后兼容）
- `apps/game-client/assets/scripts/ui/CodeFirstFactory.ts`（`UiAssets` 扩展可选 `artLoader?: HealingArtLoader | null`）
- `apps/game-client/assets/scripts/ui/ConfirmDialog.ts`（更新为暖米纸卡片 + 薄荷/珊瑚治愈风按钮风格，保留 `Fe002ConfirmOverlay`、`BtnDialogConfirm`、`BtnDialogCancel` 及原有测试/快照契约）
- `apps/game-client/assets/scripts/ui/GameTheme.ts`（升级 `GAME_THEME` 为清新治愈调色板，新增 `HEALING_COLORS`、`RARITY_TOKENS`、`GRADE_TOKENS`、`HEALING_TYPOGRAPHY`、`HEALING_LAYOUT`、`HEALING_THEME`）
- `apps/game-client/assets/scripts/ui/MainGameShellView.ts`（改造为 5 栏单行底部主导航 `NavBtn_home`/`NavBtn_warehouse`/`NavBtn_gear`/`NavBtn_shop`/`NavBtn_collection`、防胶囊遮挡顶部状态栏、右上快捷入口 `NavBtn_reports`/`NavBtn_policies`/`NavBtn_ads` 及二级上下文页签）
- `apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts`（接入全幅水边场景舞台、木质地区路牌、确认鱼获气泡、`BtnStartFishing`/`BtnStopFishing`(`'停止垂钓'`)/`BtnResumeFishing`/`BtnRestorePreferredBait`/`BtnGoWarehouseAlert` 及状态进度底座）
- `apps/game-client/assets/scripts/ui/panels/PanelTypes.ts`（`PANEL_WIDTH = 700`、`PANEL_HEIGHT = 910`，`PanelHostContext` 补充可选 `artLoader?: UiAssets['artLoader']`）

### 1.2 新增文件

- **Cocos UI 脚本与 `.meta`**：
  - `apps/game-client/assets/scripts/ui/panels/scene.meta`
  - `apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts`
  - `apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts.meta`
  - `apps/game-client/assets/scripts/ui/panels/ui-kit.meta`
  - `apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts`
  - `apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts.meta`
  - `apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts`
  - `apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts.meta`
- **拆分治愈风美术资源与清单（共 39 张 PNG、39 个 PNG `.meta`、6 个目录 `.meta`、1 份清单）**：
  - `apps/game-client/assets/resources/ui.meta`
  - `apps/game-client/assets/resources/ui/ASSET_MANIFEST.json`
  - `apps/game-client/assets/resources/ui/bg.meta` 及 `bg/{bg_pond_scene,bg_river_scene,fg_reeds}.png(.meta)`
  - `apps/game-client/assets/resources/ui/chars.meta` 及 `chars/{char_angler_idle,char_angler_cast,char_angler_fight,char_angler_rest,char_cat_sleep,prop_basket,prop_bobber}.png(.meta)`
  - `apps/game-client/assets/resources/ui/fish.meta` 及 `fish/{fish_minnow,fish_crucian,fish_carp,fish_bitterling,fish_bass,fish_koi,fish_catfish}.png(.meta)`
  - `apps/game-client/assets/resources/ui/icons.meta` 及 `icons/{icon_nav_home,icon_nav_keep,icon_nav_gear,icon_nav_shop,icon_nav_collection,icon_coin,icon_report,icon_policy,icon_settings,icon_bait}.png(.meta)`
  - `apps/game-client/assets/resources/ui/kit.meta` 及 `kit/{ui_card_cream,ui_well_linen,ui_pill_frosted,ui_btn_mint,ui_btn_gold,ui_btn_coral,ui_btn_neutral,ui_btn_disabled,ui_signpost_wood,ui_progress_track,ui_progress_fill,favicon_source}.png(.meta)`
- **FE-UI-001 检查点 A 自动化校验套**：
  - `tests/frontend/fe-ui-001/.gitignore`
  - `tests/frontend/fe-ui-001/tsconfig.json`
  - `tests/frontend/fe-ui-001/fe-ui-001-checkpoint-a.test.ts`
  - `tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs`

---

## 2. 美术资源清单、来源、许可及尺寸

清单索引文件：`apps/game-client/assets/resources/ui/ASSET_MANIFEST.json`（Schema：`fe-ui-001-asset-manifest-v1`）。
全量统计：**39 张 PNG 资源**，总磁盘体积 **1,234,969 bytes（约 1.18 MB < 2 MB 预算上限）**。所有资源均为项目自研生成或由已批准 UI-001 原创原稿（`027fe25b` / `2bba76e5`）拆分抠图，**未引入任何未经核验许可的第三方素材或外部字体**，**未将整张概念图作为交互底图**，也未烘焙示意数值、文字或金币到贴图中。

| 分类 | 文件路径 (`apps/game-client/assets/resources/ui/...`) | 来源 | 生成 / 处理方式 | 许可 | 尺寸 (px) | 体积 (bytes) | 用途 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bg | `bg/bg_pond_scene.png` | UI-001/FE-UI-001 Pond Plate | 生成无文字水彩底图后缩放到 540x720 (8-bit PNG) | Project Original (Generated) | 540x720 | 263,324 | 乡间池塘主场景静态底图 |
| bg | `bg/bg_river_scene.png` | UI-001/FE-UI-001 River Plate | 生成无文字水彩底图后缩放到 540x720 (8-bit PNG) | Project Original (Generated) | 540x720 | 259,620 | 清溪河湾主场景静态底图 |
| bg | `bg/fg_reeds.png` | FE-UI-001 Props Sheet | 白缝分列裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 192x224 | 52,104 | 近景摇曳芦苇与柳枝前景 |
| chars | `chars/char_angler_idle.png` | FE-UI-001 Angler Sheet | 2x2 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 256x256 | 53,602 | 待机垂钓姿态 |
| chars | `chars/char_angler_cast.png` | FE-UI-001 Angler Sheet | 2x2 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 256x256 | 36,226 | 抛竿姿态 |
| chars | `chars/char_angler_fight.png` | FE-UI-001 Angler Sheet | 2x2 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 256x256 | 46,204 | 溜鱼对抗姿态 |
| chars | `chars/char_angler_rest.png` | FE-UI-001 Angler Sheet | 2x2 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 256x256 | 58,478 | 暂停/满仓小憩姿态 |
| chars | `chars/char_cat_sleep.png` | FE-UI-001 Props Sheet | 白缝分列裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 192x144 | 44,419 | 栈桥纯装饰打盹三花猫（无数值奖励） |
| chars | `chars/prop_basket.png` | FE-UI-001 Props Sheet | 白缝分列裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 160x160 | 35,064 | 栈桥编织鱼篓道具 |
| chars | `chars/prop_bobber.png` | FE-UI-001 Props Sheet | 白缝分列裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 9,813 | 水面红白浮漂 |
| icons | `icons/icon_nav_home.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 7,603 | 导航：垂钓图标 |
| icons | `icons/icon_nav_keep.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 13,407 | 导航：鱼护图标 |
| icons | `icons/icon_nav_gear.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 14,741 | 导航：钓具图标 |
| icons | `icons/icon_nav_shop.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 8,629 | 导航：商店图标 |
| icons | `icons/icon_nav_collection.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 11,422 | 导航：收藏图标 |
| icons | `icons/icon_coin.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 16,367 | 顶部金币图标 |
| icons | `icons/icon_report.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 11,516 | 顶部简报入口图标 |
| icons | `icons/icon_policy.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 8,399 | 顶部策略入口图标 |
| icons | `icons/icon_settings.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 12,011 | 顶部设置入口图标 |
| icons | `icons/icon_bait.png` | FE-UI-001 Icons Sheet | 2x5 网格裁切 + 边界 flood-fill 透明提取 | Project Original (Generated) | 96x96 | 13,560 | 鱼饵道具通用图标 |
| fish | `fish/fish_minnow.png` | UI-001 Approved Style Guide (`027fe25b`) | 贴纸裁切 + 浅底 flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 24,442 | 麦穗鱼/小型鱼类图标 |
| fish | `fish/fish_crucian.png` | UI-001 Approved Style Guide (`027fe25b`) | 贴纸裁切 + 浅底 flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 32,831 | 池塘鲫鱼图标 |
| fish | `fish/fish_carp.png` | UI-001 Approved Style Guide (`027fe25b`) | 贴纸裁切 + 浅底 flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 31,147 | 池塘鲤鱼图标 |
| fish | `fish/fish_bitterling.png` | UI-001 Approved Style Guide (`027fe25b`) | 贴纸裁切 + 浅底 flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 32,752 | 溪流鳑鲏图标 |
| fish | `fish/fish_bass.png` | UI-001 Approved Style Guide (`027fe25b`) | 贴纸裁切 + 浅底 flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 36,884 | 鲈鱼/鳜鱼大型淡水鱼图标 |
| fish | `fish/fish_koi.png` | UI-001 Approved Style Guide (`027fe25b`) | 贴纸裁切 + 浅底 flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 33,082 | 特殊体色锦鲤图标 |
| fish | `fish/fish_catfish.png` | UI-001 Approved Encyclopedia (`027fe25b`) | 图鉴标本裁切 + flood-fill 透明提取 | Project Original (Approved UI-001) | 256x256 | 41,046 | 黄颡鱼/鲶鱼图标 |
| kit | `kit/ui_card_cream.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x96 | 2,372 | 九宫格暖米纸卡片底板 |
| kit | `kit/ui_well_linen.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x96 | 1,985 | 九宫格亚麻内凹槽底板 |
| kit | `kit/ui_pill_frosted.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x64 | 2,839 | 九宫格半透明毛玻璃胶囊底板 |
| kit | `kit/ui_btn_mint.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x64 | 2,060 | 九宫格薄荷主按钮底板 |
| kit | `kit/ui_btn_gold.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x64 | 2,138 | 九宫格琥珀金按钮底板 |
| kit | `kit/ui_btn_coral.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x64 | 2,101 | 九宫格浅珊瑚警示按钮底板 |
| kit | `kit/ui_btn_neutral.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x64 | 2,000 | 九宫格中性木灰按钮底板 |
| kit | `kit/ui_btn_disabled.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 96x64 | 1,773 | 九宫格禁用状态按钮底板 |
| kit | `kit/ui_signpost_wood.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 128x64 | 1,909 | 九宫格木质地区路牌底板 |
| kit | `kit/ui_progress_track.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 64x28 | 1,027 | 九宫格进度条底槽 |
| kit | `kit/ui_progress_fill.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 64x24 | 730 | 九宫格薄荷进度条填充 |
| kit | `kit/favicon_source.png` | FE-UI-001 Programmatic 9-Slice Kit | Python Pillow 2x 超采样圆角九宫格合成 | Project Original (Generated) | 64x64 | 5,342 | Web 端站点图标源图 (favicon) |

---

## 3. 视觉主题和通用组件说明

1. **统一视觉主题（`GameTheme.ts`）**：
   - 将 `GAME_THEME` 底色与文字色阶切换为清新治愈水彩手账调性（暖亚麻画布 `#F5EFE1`、暖米纸卡片 `#FFFBF2`、薄荷主色 `#2F9E77` / `#3EB489`、琥珀金 `#D98A22` / `#F2A93B`、柔珊瑚警示 `#CF5C5C` / `#EE7B5A`、暖棕手写墨水 `#3E322B`），保持与既有二级面板的向后兼容。
   - 新增 `HEALING_COLORS`、`HEALING_TYPOGRAPHY`（系统无衬线字体优雅回退链 `'PingFang SC, HarmonyOS Sans SC, Microsoft YaHei UI, sans-serif'`，主字号 28/24/21/18/17）、`HEALING_LAYOUT`（最小触控按钮高 `84`、底部导航高 `112`、卡片圆角 `20`）。
   - 严格落实 **UI-R03**：定义独立的 `RARITY_TOKENS`（`COMMON ●`、`UNCOMMON ◆`、`RARE ✦`、`EPIC ✿`、`LEGENDARY ★`，颜色 + 几何符号双编码）与 `GRADE_TOKENS`（`TINY`～`RECORD` 体型评级，不与稀有度混同）。
2. **异步美术资源加载器（`ui-kit/HealingArtLoader.ts`）**：
   - 按需异步加载 `assets/resources/ui/**` 下的 `SpriteFrame`，不阻塞场景首帧启动。
   - 当某打包白名单尚未包含 `resources/ui` 时安全降级返回 `null`，不抛出未捕获异常或阻断游戏逻辑；提供 `resolveSpeciesArtKey` 将鱼种键名映射到合法精灵图。
3. **九宫格与通用组件库（`ui-kit/HealingComponents.ts`）**：
   - 提供 `applyHealingSprite`（九宫格优先、`whiteFrame` 纯色无缝降级）、`createHealingCard`（`CREAM`/`WELL`/`PILL`/`WOOD` 四变体）、`createHealingButton`（`MINT`/`GOLD`/`CORAL`/`NEUTRAL`/`DISABLED`）、`createHealingProgressBar`、`createNavTabButton`（含红点徽章）、`playToastPopIn` 轻量入场动画。
4. **弹窗与面板容器（`ConfirmDialog.ts`、`CodeFirstFactory.ts`、`PanelTypes.ts`）**：
   - `ConfirmDialog.ts` 完成治愈风视觉升级，同时完整保留 `Fe002ConfirmOverlay`、`BtnDialogConfirm`、`BtnDialogCancel` 及快照/回调逻辑。
   - `PanelTypes.ts` 将默认面板尺寸由宽幅调试面板收敛为 `PANEL_WIDTH = 700`、`PANEL_HEIGHT = 910`，并向各面板注入可选 `artLoader`。

---

## 4. 实际 Cocos 场景接入情况

1. **实时垂钓场景舞台（`ui/panels/scene/FishingSceneStage.ts`）**：
   - 分层构建：水彩程序化兜底画布（`SceneWatercolorFallback`，在真实 PNG 尚未加载完成或构建阶段未纳入贴图时提供天水、木栈桥、极简垂钓者与打盹小猫剪影；一旦 `bgFrame && anglerFrame` 同时就绪即自动隐藏占位层）→ 场景底图 → 水波涟漪动画 → 贝塞尔鱼线与红白浮漂动态摆动 → 鱼篓道具 → 纯装饰打盹三花猫（无任何游戏数值或收益）→ 按状态阶段切换的 4 态钓手（`IDLE`/`CASTING`/`FIGHTING`/`PAUSED`）→ 轻摆近景芦苇。
   - 所有动效严格作为纯视觉表现，不修改后台计时器、状态机、结算概率或离线补偿算法。
2. **钓鱼主页（`ui/panels/FishingMainPanel.ts`）**：
   - 接入 `FishingSceneStage` 作为全幅视觉中心。
   - 顶部左上方保留木质地区与钓位指示牌（支持合法跳转选点）；状态底座展示真实阶段进度与当前鱼饵余量（来自合法 `ReadApi` 状态，不造假）。
   - **UI-R01**：主操作区在停竿与垂钓状态下严格分别提供 `BtnStartFishing`、`BtnStopFishing`（文案固定为 `'停止垂钓'`，调用 `STOP_FISHING`）、`BtnResumeFishing`，杜绝误导性的 `'点击暂停'` 文案。
   - **UI-R02**：鱼获反馈气泡仅展示已确认入库的 `PublicFish` 与 `PublicCatchArchive.flags`（首次物种/花色/纪录），未触碰或泄露后端内部 `PlannedFish`/`FightPlan` 及隐藏物种/地区。
   - 满仓或缺失首选鱼饵时展示清晰动作按钮 `BtnGoWarehouseAlert` / `BtnRestorePreferredBait` 以缩短恢复垂钓路径。
3. **主壳与场景（`MainGameShellView.ts`、`Fe003Dev.scene`、`MainGame.scene`）**：
   - 底部收敛为 5 个主导航页签（`NavBtn_home`、`NavBtn_warehouse`、`NavBtn_gear`、`NavBtn_shop`、`NavBtn_collection`），二级页面通过页内顶部子切换与右上角工具入口（`NavBtn_reports`、`NavBtn_policies`、`NavBtn_ads`）直达，同时保留全部 `FE-002`/`FE-003` Chrome 端到端测试所需的节点命名、强制弹窗抢占和 `getSnapshot()` 契约。

---

## 5. 与原始设计稿的差异及原因

1. **已批准工程裁决落位（UI-R01～04）**：
   - UI-001 概念稿中含少量占位文案及示意数值，检查点 A 严格依据批准裁决修改为：`UI-R01` 停竿按钮固定 `'停止垂钓'`；`UI-R02` 仅渲染已确认鱼获与归档标志；`UI-R03` 稀有度（颜色+几何符）与体型评级严格分离；`UI-R04` 顶部操作区由胶囊安全区动态下避，不采用写死像素偏移。
2. **GAP-01～05 全部延期**：
   - 检查点 A 不新增图鉴进度/收集统计聚合、离线简报额外详情、商店批量/锁定扩展等未立项需求；打盹小猫仅作纯场景氛围装饰。
3. **二级页面留待检查点 B/C**：
   - 仓库、钓具、商店、图鉴/水族馆等二级面板在本轮仅继承更新后的 `GAME_THEME` 与主壳布局，仍保留原有可运行结构以保证零功能回退；高保真卡片流重构属于后续检查点 B 范围。
4. **`build-cocos.mjs` 打包白名单授权说明（重要交接事项）**：
   - `apps/game-client/scripts/build-cocos.mjs` 位于受保护构建脚本清单内，本轮检查点 A 严格遵守禁止修改边界，未改动 `TARGET_ASSET_ALLOWLISTS`。
   - 当前 `build-cocos.mjs` 中正式目标仅白名单放行 `resources/textures/white_pixel.png`，尚未放行 `resources/ui.meta` 与 `resources/ui`。因此由 Codex 执行 Cocos 打包前，**需要负责人/Codex 明确授权并由 Codex 在构建脚本中放行 `'resources/ui.meta'` 与 `'resources/ui'`**；否则打包产物中 `HealingArtLoader` 会安全回退至 `SceneWatercolorFallback` + 暖色九宫格纯色渲染（不报错、功能可玩，但不会显示新增水彩 PNG 美术贴图）。

---

## 6. 屏幕适配情况

1. **响应式指标计算（`ViewportSafeArea.ts`）**：
   - 新增 `computeShellResponsiveMetrics`，输入屏幕可视宽高、平台安全区 `insets` 与可选的微信右上胶囊矩形 `readPlatformCapsuleRect`。
   - 在 **430×900**（P0 参考竖屏）、**360×640**（主流小屏）与 **320×568**（超窄旧机型）三组代表尺寸下通过自动化断言验证：底部与顶部按钮可达、标题横幅不遮挡、壳层无重叠（`overlapFree === true`）、正文最小可读字号保持 `>= 20` 设计像素，且带有胶囊矩形时右上角功能入口顶部位置严格低于胶囊安全底边。
2. **验证边界明确区分**：
   - **已执行**：Node 侧跨多档尺寸数学与状态断言测试（`fe-ui-001-checkpoint-a.test.ts` 与 `fe-001` 原有视口测试）。
   - **NOT_RUN（未在本轮执行）**：实际 Web 浏览器（Chrome）构建与截图实测、微信开发者工具及真机微信胶囊实时位置读取。上述真机/构建实测将在 Codex 同步候选并完成 Cocos 打包后由对应流程核验。

---

## 7. 已执行的真实测试与结果

以下全部测试均在**最后一笔代码改动（`FishingSceneStage.ts` 占位兜底完善）完成之后**重新执行，传统报告写入已通过环境变量与预加载脚本重定向至 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-a\redirected-reports`，未污染主仓库 `reports/frontend/FE-002/` 与 `FE-003/`。

### 7.1 类型检查与 FE-UI-001 检查点 A 专项验证

| 检查项 | 执行命令 | 退出码 | 结果详情 |
| --- | --- | --- | --- |
| 根仓 Cocos 消费端类型检查 | `npm run typecheck:cocos` | `0` | **PASS**（`@idle-fishing/contracts`、`@idle-fishing/game-core`、`emit-cocos-mjs.mjs` 及 `tsconfig.cocos-consumer.json` 全部通过） |
| 客户端 Cocos 3.8.8 类型检查 | `npm --prefix apps/game-client run typecheck` | `0` | **PASS**（`prepare-cc-declarations.mjs` 校验证实 160 个 BE-009 缓存文件并生成声明，`tsc --noEmit -p tsconfig.typecheck.json` 0 错误） |
| `FE-UI-001` 检查点 A 专项套 | `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | `0` | **PASS (4/4)**：`UI-R04` 三档分辨率与胶囊避让、`UI-R01` 停竿文案、`UI-R02`/`UI-R03` 与生产隔离、`A01` 39 张 PNG 头校验/体积(<2MB)/SHA-256 与 `.meta` 一致性全部通过 |

### 7.2 既有前端 Node 回归测试套

| 测试套 | 执行脚本 | 退出码 | 通过/总数 | 说明 |
| --- | --- | --- | --- | --- |
| `fe-000` | `tests/frontend/fe-000/run-node-tests.mjs` | `0` | `36/36` | 全量 PASS |
| `fe-001` | `tests/frontend/fe-001/run-fe001-tests.mjs` | `0` | `32/32` | 全量 PASS |
| `fe-002` | `tests/frontend/fe-002/run-fe002-tests.mjs` | `0` | `19/19` | 全量 PASS |
| `fe-002-r1` | `tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | `0` | `11/11` | 全量 PASS |
| `fe-002-r2` | `tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | `1` | `5/6` | 5 项纯逻辑/隔离测试 PASS；仅 `NEW-06-01` 失败，原因：`Precondition missing: apps\game-client\build\web-mobile`（Cocos 打包产物尚未由 Codex 生成） |
| `fe-002-r3` | `tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` | `1` | `4/5` | 4 项纯逻辑测试 PASS；仅 `R3-02-01` 失败，原因：`Missing prerequisite build at apps\game-client\build\web-mobile` |
| `fe-002-r4` | `tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs` | `1` | `4/5` | 4 项纯逻辑测试 PASS；仅 `R4-02-01` 失败，原因：`Missing prerequisite build at apps\game-client\build\web-mobile` |
| `fe-002-r5` | `tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | `0` | `3/3` | 全量 PASS |
| `fe-003` | `tests/frontend/fe-003/run-fe003-tests.mjs` | `0` | `6/6` | 全量 PASS |
| `fe-003-r1` | `tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs` | `0` | `13/13` | 全量 PASS |

### 7.3 明确未执行项（NOT_RUN）

- **Cocos Creator 正式构建（`web-mobile` / `wechatgame` / `web-mobile-fe003-dev`）**：`NOT_RUN`（按权限由 Codex 负责）
- **真实浏览器（Chrome）实际运行截图与 E2E 交互回放**：`NOT_RUN`（依赖 Cocos 构建产物与 Codex 执行）
- **微信小游戏开发者工具及真机胶囊实测**：`NOT_RUN`

证据日志保存在工作区外部证据目录：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-a\`。

---

## 8. 已完成和未完成事项

### 已完成（Checkpoint A）
- [x] A01：39 张可独立复用治愈插画风美术资源（背景/前景/角色姿态/纯装饰小猫/道具/鱼类/图标/九宫格控件）、Cocos `.meta` 及 `ASSET_MANIFEST.json` 生成与校验通过。
- [x] A02：`GameTheme.ts`、`HealingArtLoader.ts`、`HealingComponents.ts`、`ConfirmDialog.ts`、`PanelTypes.ts`、`CodeFirstFactory.ts` 视觉主题与通用 UI 套件上线。
- [x] A03：`FishingSceneStage.ts`、`FishingMainPanel.ts`、`MainGameShellView.ts` 及两个主场景完成治愈风水边样板接入并连接真实 BE-009 运行时。
- [x] A04：实现并单测覆盖 430×900 / 360×640 / 320×568 屏幕适配及 `UI-R04` 胶囊安全区避让；输出 `ASSET_MANIFEST.json` 控制总贴图在 1.18 MB 内。
- [x] A05：全量 Cocos/客户端类型检查、`FE-UI-001` 检查点 A 测试（4/4）与 10 套前端既有 Node 回归执行完毕并留存日志。

### 未完成 / 移交事项
- [ ] Codex 对检查点 A 变更执行审核与提交，视负责人授权放行 `build-cocos.mjs` 中 `resources/ui` 白名单并完成 `web-mobile` / 真实浏览器运行与截图归档。
- [ ] 检查点 B～D（二级核心业务页面视觉改造、端到端交互联调与最终体验验收，待本轮 Codex 远端读回及下一检查点授权后启动）。

---

## 9. 受保护范围核验

最后一轮测试结束后执行受保护路径精准核验：
```powershell
git diff --name-only HEAD -- packages/ config/ docs/ apps/simulator/ tests/backend/ tests/integration/ tests/fixtures/ apps/game-client/scripts/ apps/game-client/assets/scripts/runtime-dist/ apps/game-client/assets/scripts/testing/DevConfigFixture.ts apps/game-client/assets/scripts/app/FormalAppController.ts apps/game-client/assets/scripts/app/FormalGameBootEntry.ts apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts apps/game-client/assets/scripts/platform/ reports/backend/ reports/integration/ reports/project-governance/ reports/frontend/FE-000/ reports/frontend/FE-001/ reports/frontend/FE-002/ reports/frontend/FE-003/ package.json package-lock.json apps/game-client/package.json
```
实际输出：**为空（0 个受保护文件被修改）**。
- BE-009 冻结运行时未改动，BE-010 未接入；
- 公共契约、正式配置、存档/事务/时钟/重试语义未改动；
- 历史报告与 `package.json` / 锁文件未改动；
- 未执行任何 `git commit`、`git push`、`git merge` 或 `git tag`。

---

## 10. 后续检查点 B 的剩余工作

在 Codex 完成检查点 A 候选提交、构建实测及远端读回授权后，检查点 B 将重点围绕既有合法接口开展以下二级业务页高保真视觉与交互改造：
1. **鱼护页（WarehousePanel）**：卡槽式鱼获列表、体型/稀有度双编码徽章、锁定保护及**满仓后一键处理/恢复垂钓体验**。
2. **钓具与成长页（GearPanel / AttributesPanel）**：手账式装备槽对比与柔和成长加点反馈。
3. **商店页（ShopPanel）**：清晰区分消耗品（如鱼饵余量）与永久装备持有状态，消除持有误解（保留免费基础鱼饵与无强广原则）。
4. **图鉴与水族馆（CollectionPanel / AquariumPanel）**：水彩插画标本卡、水族箱观赏展台与明确标注的占位展示数据隔离。
5. **策略、简报与设置页（PoliciesPanel / ReportsPanel / SettingsPanel）**：折叠技术术语、离线收益手账卡片化及存档安全确认优化。
