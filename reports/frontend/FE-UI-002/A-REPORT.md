# FE-UI-002 阶段 A 报告｜第一版钓鱼主页高保真还原

> **当前状态**：`FE_UI_002_A_OWNER_PREVIEW_CONFIRMED`（2026-12-19 15:59 Asia/Taipei 项目负责人已确认「先保持A阶段边界，新版钓鱼主页我是满意的」；严格维持 A 阶段边界零越界。独立审核仍为 `UNASSIGNED`，尚未获冻结/合入 `main`/启动 B 阶段授权，继续停止等待后续指示）  
> **日期**：2026-12-19（Asia/Taipei）  
> **规范分支**：`dev/fe-ui-002`  
> **固定源码候选 SHA**：`1f459f0d9e5bc94e2492c78d71e9f62d3b1ccfd2`（含方案 A 微信 `resources` 分包及完整 7 鱼图/4 坐姿垂脚重绘修复）

---

## 1. 会话、治理与固定基线元数据

| 项目 | 记录值 |
|---|---|
| 任务与阶段 | `FE-UI-002` 阶段 A（仅钓鱼主页 `home` 路由表现层高保真还原） |
| 执行角色 | 唯一 UI 设计师、美术资源制作者、交互设计师及 Cocos Creator 前端表现层实现者（不承担历史微信试玩专项独审职责） |
| 模型分配 | 任务指定 `Gemini Neon High`；实际平台选型 `Gemini 4 Neon (High)` |
| 宿主机 / 环境 | `DESKTOP-SU4QKI6`（Windows 10） |
| 会话 ID | `3489611f-6faf-4811-9d0b-059ac0121f80` |
| 模型额度 | 负责人确认可用，精确余额 `UNKNOWN` |
| 独立隔离工作区 | `E:\idle-fishing-fe-ui-002`（分支 `dev/fe-ui-002`，不触碰既有工作区或历史试玩包） |
| 远端 `origin/main` 基线 | `3845f911eab7eb7ee9e1163aa9ce63c12786900e`（含 `PROJECT_CONTEXT.md` §5.0 指针） |
| 专项接手起点 HEAD | `cf9442d29d29a91c31420d0e21efc2dac5a004d7` |
| 固定技术候选 | `4b736efb098eba8671fd5db80ebcf013a178f1cb` |
| 固定视觉设计基线 | `027fe25b21d6c136c1bcf1c93102bc01a612556f`（`design/ui-001`） |
| 原稿 `01-fishing-home.png` | blob `3246f7e467325d960d333cfff6d574375ea40e3e` / SHA-256 `4A5FE0DD1F07021B5A917FFB0AA02B5971C2F57F18FBB87D15896B91C7D25EA9` |
| 规范 `08-style-guide-sheet.png` | blob `9a774171321584aed373d8ca84fdb7e969ae4b11` / SHA-256 `B94FE804DD1D85B4C7C49F645958F29C5D01FA8198A3A6B3F7EC8D17A681D955` |
| 历史微信独审归档 | `dev/if-wx-playable-v1` @ `6e059880dadaa19830239b0f87e8203e39aae240`（`PASS_WITH_OBSERVATIONS`，负责人确认已交付；未将任何历史观察项合并进本专项） |
| 工具链 | Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Cocos Creator `3.8.8` / 微信开发者工具 `2.02.2612010 Stable`（`SDKVersion 3.18.2`） |
| 写入边界核验 | `git diff --name-status cf9442d2..f7245380` 显示仅涉及主页表现层、`home/`、`home-v2/`、`HealingArtLoader.ts`、`MainGameShellView.ts`（home 路由切换）、`tests/frontend/fe-ui-002/` 及 `reports/frontend/FE-UI-002/`；`packages/`、`config/`、`ASSET_MANIFEST.json`、39 张旧版 PNG、`scripts/`、`wx-v1-dev/` 均为 **0 改动** |
| 未同步事项 | 固定源码候选 `1f459f0d9e5bc94e2492c78d71e9f62d3b1ccfd2` 与前次报告归档 `448d9817be2c2fc57b6444d47b7366a4a9ad1e38` 均已推送至 `origin/dev/fe-ui-002` 并远端读回；本笔为负责人预览确认归档提交 |

### 关键提交链（`dev/fe-ui-002`）
- `cf9442d29d29a91c31420d0e21efc2dac5a004d7`：专项接手基线
- `64f7225036653a8c10daec556c8a9a447e70ce0d`：`HANDOFF-01` 接手与授权登记
- `8da7b42`：归档改版前 `IF-WX-PLAYABLE-V1` 真实对照截图（`evidence/a/before/`）
- `a697430549f4e74109cb72e11b4e5b38941f988f`：模块化 Home V2 表现层与 41 张 `home-v2/` 分层美术资源实现
- `9a07b133a61f35adeb4015a4923fa68b3fbe7394`：首轮视觉细节校准（右侧竖排圆形快捷按钮、鱼获浮条角标、装备条间距）
- `b8c1ea1dedb7d9ad0c9c689e8aa5436f6db5038c`：修复微信开发者工具 `430×900` 长屏底部白边（新增无接缝 `SceneBottomExtend` 与底栏锚定）
- `087a671335dd7eee4b9cd1850b350dc7a27f7c5b`：校准下沉操作坞基准坐标 `-396 - s`（避免遮挡人物）
- **`f7245380cc64f25b3178b8f7cae46698eca48d89`**：修复售出鱼护后未出现金色「继续垂钓」按钮的逻辑缺陷（`HomeV2LayoutSpec.ts` + `FishingMainPanel.ts` + 回归单测），收紧主页顶栏胶囊至 `228px` 避开 `320×568` 微信「更多游戏」图标，并将 `NoticeHintLabel` 上移避免贴压底栏
- `eb5718c23a2adb006c859270a9d792ad366e520c`：初版阶段 A 报告、双/三图对照与 11 张微信开发者工具实机截图归档
- **`d3dae1dcf954f9395e0db21db28a663614084d5c`（方案 A）**：经项目负责人明确批准**方案 A**（`2026-12-19 10:52 Asia/Taipei`），仅修改 `apps/game-client/settings/v2/packages/builder.json` 与 `apps/game-client/assets/resources.meta`（共 2 文件），将 `resources` bundle 在 `wechatgame` 平台配置为官方本地分包（`compressionType: "subpackage"`, `isRemote: false`），**零 TypeScript 改动、零画质压缩损失、零旧资源删除、零构建脚本修改**，彻底解除真机调试 `source size 4609KB exceed max limit 4MB` 阻塞
- `5718533734328d610eb7c33b26be46dd01625328`：方案 A 分包核验报告更新
- **`1f459f0d9e5bc94e2492c78d71e9f62d3b1ccfd2`（当前最终固定源码候选）**：针对负责人手机端实测反馈，① 新绘 7 张完整不裁腹、标准 `240×156`（`1.5385:1`，`trimType: none`）鱼类插画放入 `home-v2/fish/` 并将 `HealingArtLoader.ts` 中 7 枚 `fish_*` 键映射至此（彻底消除鱼获浮条与「鱼护」卡片的裁腹拉伸变形，零修改旧版 PNG 或 `WarehousePanel.ts`）；② 重绘全部 4 套统一坐在栈桥沿、双膝弯过木沿、小腿与光脚自然垂在桥沿下方的垂钓姿态并校准 `HomeV2LayoutSpec.ts` 坐标与竿梢；同步更新 `fe-ui-002-phase-a.test.ts` 至 `48` 张 PNG
- `448d9817be2c2fc57b6444d47b7366a4a9ad1e38`：鱼图与坐姿垂脚修复验收报告归档

---

## 2. 第一版原稿与改版前/后 24 项视觉差异分析

| # | 视觉元素 | 第一版原稿（`01-fishing-home.png`） | 改版前（`FE-UI-001`） | 差异原因 | 改版后实现方式 | 重制美术 |
|---|---|---|---|---|---|---|
| 1 | 整体画面构图 | 通透全屏插画、上轻下聚、主体居中偏右 | 顶部硬色块与底部双排实心按钮挤压画面 | 旧布局按调试面板改造，缺少悬浮分层概念 | 重组 `FishingMainPanel` 为全屏场景+悬浮顶栏+3 行浮坞+圆角底栏 | 是 |
| 2 | 主场景占屏比例 | 水岸插画几乎占满 `9:16` 全部视口 | 顶部白底与底部厚重控制区截断画面 | 缺乏长屏上下无缝延伸层 | `bg_sky_extend_v2` 上延 + `SceneBottomExtend` 下延，满屏透出 | 是 |
| 3 | 天空、云层及远景 | 柔和粉蓝水彩天空、奶白蓬松云、远山层叠 | 顶栏白条遮挡天空，远景对比度偏灰 | 旧背景无天空延展素材 | 新绘 `bg_home_pond_v2` / `bg_home_river_v2` 与 `bg_sky_extend_v2` | 是 |
| 4 | 水面、岸边和植被 | 清澈青绿水面、碎光波纹、左垂柳右远柳 | 植被与水面笔触偏碎、偏暗 | 旧背景插画与 V1 风格存在偏差 | 重绘清爽治愈水彩池塘/溪流双场景，保留水光与倒影层次 | 是 |
| 5 | 栈桥及环境装饰 | 空栈桥视角清爽，木质纹理自然柔和 | 人物与栈桥烘焙耦合或比例偏小 | 旧背景含固定杂物，不易叠加角色姿态 | 新背景绘制空栈桥，单独分层放置鱼篓/猫咪/角色 | 是 |
| 6 | 钓鱼角色造型 | 草帽背心少年、温和治愈插画线条 | 角色偏小且姿态区分不够鲜明 | 旧角色贴图细节有限 | 重绘 4 套统一画风、免镜像姿态（`idle`/`cast`/`fight`/`rest`） | 是 |
| 7 | 人物位置及比例 | 坐于栈桥中前部、占画面视觉焦点 | 人物位置偏右下且被下部控件贴压 | 操作坞高度过大遮挡栈桥 | `HomeV2LayoutSpec` 精准校准 `246×246` 角色锚点与操作坞位置 | 是 |
| 8 | 钓竿、鱼线、浮漂 | 细弯竹竿、自然下垂鱼线、红白浮漂+涟漪 | 鱼线起始点固定，与姿态脱节 | 未按姿态配置竿梢坐标 | 按 4 姿态实测竿梢坐标动态绘制贝塞尔鱼线，联动 `prop_bobber_v2` 与涟漪 | 是 |
| 9 | 装饰角色及动物 | 栈桥右侧熟睡三花猫（纯装饰） | 旧猫体积与光影融合度较弱 | 旧素材与栈桥透视不匹配 | 新绘 `prop_cat_sleep_v2`（带呼吸缩放动效，零数值/奖励）与 `prop_basket_v2` | 是 |
| 10 | 顶部玩家信息 | 左上圆润 `Lv` 徽章+紧凑米白金币胶囊 | 宽大圆角矩形条+纯色绿块 `Lv` 标签 | 旧 HUD 复用调试样式 | `home` 路由切换为圆形 `ui_home_lv_circle_v2` + `ui_home_player_pill_v2` | 是 |
| 11 | 金币、等级及经验 | `Lv` 圆环外圈绿色 XP 弧线、金币图标醒目 | 无直观环形经验条，金币文字带多余单位 | 缺少环形 XP 绘制 | 新增 `Graphics` 实时绘制绿色经验弧线，`icon_v2_coin` + 动态金币数字 | 是 |
| 12 | 地区、钓点入口 | 悬挂式双木柱木牌挂于信息胶囊下方 | 普通浅褐扁平胶囊 | 缺少原稿木牌质感与挂柱结构 | 新绘 `ui_home_signpost_v2`（含顶部双木挂柱），绑定真实 `region`/`position` | 是 |
| 13 | 装备及鱼饵展示 | 单行白色三段分隔胶囊（竿｜线｜饵） | 挤成一行长文本，缺乏图标辨识度 | 旧面板未拆分为三栏图标槽 | 新绘 `ui_home_loadout_pill_v2` 与竿/线/饵微缩图标，点击直达钓具页 | 是 |
| 14 | 钓鱼状态及进度 | 磨砂半透明白胶囊+细薄荷绿进度条 | 实心厚重双行提示框 | 旧状态条视觉沉重 | 新绘 `ui_home_progress_pill_v2`/`track_v2`/`fill_v2`，单行文案+纤细进度 | 是 |
| 15 | 核心操作按钮 | 左侧薄荷绿圆润大胶囊+右侧虚线缝合鱼护钮 | 双排五颗按钮堆叠（开始/停止/继续/换饵/前往） | 旧实现平铺所有按钮造成视觉拥挤 | 左侧按状态单槽切换（开始/垂钓中·停止垂钓/金色继续/珊瑚满仓），右侧缝合鱼护钮 | 是 |
| 16 | 底部导航 | 圆角顶部米白底栏、4 道细竖线分隔、薄荷高亮 | 直角平底栏、缺乏分隔感 | 共享底栏未针对主页做原稿皮肤 | `home` 路由启用 `ui_home_nav_bar_v2`、`ui_home_nav_active_v2` 与 4 竖线；离页恢复原版 | 是 |
| 17 | 功能图标 | 统一手绘暖棕描边线面插画图标 | 旧图标色温、粗细不均 | 部分图标沿用早期占位风格 | 重绘 13 枚 `icons/icon_v2_*.png`（导航/快捷/装备/金币/鱼篓/奖牌） | 是 |
| 18 | 鱼获结果浮条 | 居中羊皮纸描边装饰卡片、鱼图+纪录徽章+入护胶囊 | 仅底部简单文字提示 | 缺少原稿标志性鱼获卡片 | 新增 `HomeV2ToastView`（`ui_home_toast_parchment_v2` + 仅展示已确认真实鱼获） | 是 |
| 19 | 圆角及描边 | 柔和圆角、暖褐细描边、内嵌米白双线 | 硬朗直角或纯灰细框 | 旧组件缺乏 9-slice 精致边框 | 全部 UI 框体采用 9-slice 手绘切片，保留原稿圆润轮廓 | 是 |
| 20 | 字体、字号、字重 | 暖深咖色主字，清晰层级与适度留白 | 字号偏小、颜色对比略散 | 未针对悬浮浮坞重新排字 | 统一 `HEALING_COLORS.espressoInk` / `mintDeep`，关键数字/主按钮加粗并防溢出 | 否（系统安全字体） |
| 21 | 阴影、高光和材质 | 纸张颗粒、柔光按钮高光、水彩通透感 | 扁平纯色填充为主 | 缺少贴图高光与质感 | 全部胶囊、徽章、木牌、羊皮纸均由手绘质感切片承载 | 是 |
| 22 | 元素间距及留白 | 天空与水面大面积留白、UI 轻浮边缘 | 中下部按钮占屏过高，留白不足 | 旧双排按钮侵占场景 | 3 行紧凑浮坞贴底悬浮，留白占比接近 V1 原稿 | 否（布局重构） |
| 23 | 前景、中景及背景层次 | 远山云层 → 池塘中景 → 栈桥角色 → 近岸香蒲芦苇 | 缺少独立前景框景植物 | 未分层制作前景植物 | 新增 `fg_cattails_left_v2` 与 `fg_reeds_right_v2`（随底栏适配并轻柔摇曳） | 是 |
| 24 | 动画及交互反馈 | 轻松克制的垂钓氛围动效 | 静态画面偏僵硬 | 缺少环境与状态反馈 | 芦苇/香蒲微风摆动、浮漂起伏与涟漪扩散、猫咪轻呼吸、按钮缩放与满仓呼吸提示 | 否（纯表现层 tween） |

---

## 3. 新增美术资源清单（`apps/game-client/assets/resources/ui/home-v2/`）

- **来源与许可可追溯性**：全部 41 张 PNG 均在本会话内由平台图像生成工具（`image-generator`）依据本项目自有固定视觉基线 `027fe25b21d6c136c1bcf1c93102bc01a612556f` 原创生成 5 组水彩素材表，经本地 Python 脚本（边界泛洪抠图、白孔清理、边缘去白边与 256 色量化）切片制作，并生成唯一小写 hex UUID 的 Cocos `.meta` 文件。**未使用任何来源不明第三方素材或未经核验授权字体**。
- **统计**：共 **48 张 PNG**（原 41 张 + 新增 7 张完整鱼类插画 `home-v2/fish/`），合计 **969,139 bytes（946.4 KB）**；目录内无任何杂散文件。
- **历史资源保护**：原有 `apps/game-client/assets/resources/ui/` 下 **39 张旧版 PNG（1,234,969 bytes）** 及 `ASSET_MANIFEST.json` **完全未改动**。

| 相对路径（`home-v2/` 下） | 尺寸 | 字节 | SHA-256 |
|---|---:|---:|---|
| `bg/bg_home_pond_v2.png` | 540x960 | 194,730 | `2da283a5a5d4dacd0af13254210a44b447d801071028b9cb84b31e4225fc87d1` |
| `bg/bg_home_river_v2.png` | 540x960 | 187,487 | `4956be373e421aea8b5eaf00b3cf53aef3d94ceca6dac041102cf723cfbdb363` |
| `bg/bg_sky_extend_v2.png` | 540x240 | 4,372 | `5e64a4494d3a2cc4394fa11d836706a30ecbd6aa6c200d061839c74aad8ba1a8` |
| `bg/fg_cattails_left_v2.png` | 224x336 | 15,777 | `80a61218c2d2e6ba7b990844ef687156c37baa08cd8f27eacf2322c17b218a5c` |
| `bg/fg_reeds_right_v2.png` | 168x200 | 8,744 | `5b85e8fe504892f25d8cc235e05ffd121460aa75d530b1f46abce45eb9364774` |
| `chars/char_angler_cast_v2.png` | 288x288 | 47,757 | `e660b615e2df833c4c2a3039b1d6d2cf31d3accb410bb54bc2664dfcb52b3444` |
| `chars/char_angler_fight_v2.png` | 288x288 | 45,488 | `842d09d6538b5044953431927ebf60b85941e90fbf93b3595966d1fb5c698a42` |
| `chars/char_angler_idle_v2.png` | 288x288 | 43,649 | `66452e9efb0ca3568a977e7c9f5497dfacd6dc6c6e6a6c02779dfe7e1d903e4e` |
| `chars/char_angler_rest_v2.png` | 288x288 | 40,400 | `bb12ba588fdb50298cdfce27f18c7c932502222b7b72a1ec88054fbc092f7385` |
| `fish/fish_bass_v2.png` | 240x156 | 34,540 | `9e71b638255757f8e0d7c44a79c6f35e0e6c6da960b464a09a6cbd48dd868d8e` |
| `fish/fish_bitterling_v2.png` | 240x156 | 32,305 | `1ee4a58a5dfb17f233126b29047e0503a8166001d3624701ef3d146741a5fbc8` |
| `fish/fish_carp_v2.png` | 240x156 | 33,416 | `b9fa3e319028eeb64214632be9fc710953273490ece5749900dc8f6a0651e6ad` |
| `fish/fish_catfish_v2.png` | 240x156 | 26,177 | `e8a46bf932e0aaa1d72a82d6ee534a5b0fa1f6981720e3467163d74995b22679` |
| `fish/fish_crucian_v2.png` | 240x156 | 35,869 | `d9dadab54c5a88630b2728e598d28a984a36d5159adf2240616c14f64041efb3` |
| `fish/fish_koi_v2.png` | 240x156 | 30,982 | `506b91af66ceaf2f56d87040a7e0947a0843d3dd37f5a51265a088fad91589a3` |
| `fish/fish_minnow_v2.png` | 240x156 | 23,455 | `ecd11ba5c38ce2a59e7b7d8a42d1a546effefbae712b1cc08dc8a3acf4ef00d1` |
| `icons/icon_v2_bait.png` | 96x96 | 3,319 | `5c4de4848bce66046b78e66b08b99c9b716d9f85372d621235ae93fa81ffe8ee` |
| `icons/icon_v2_basket.png` | 96x96 | 4,034 | `34b950564a1cabe24e858156a015c9c9a6d6ca18e4ff0c762ff343e0bd750e9a` |
| `icons/icon_v2_coin.png` | 96x96 | 4,046 | `7e27f4ff92d6135b61a89aab75f5d27386d2fb4465df5b7349a5013bebc3a58d` |
| `icons/icon_v2_line.png` | 96x96 | 4,048 | `ed04731ded2f068046e29e34afde091ce81efea976028c8636fa7491c48bacdc` |
| `icons/icon_v2_medal_record.png` | 96x96 | 3,508 | `626fa58bb2e505a5590e93d5be8ec2292409ec72352480d68d1227efb78febed` |
| `icons/icon_v2_nav_collection.png` | 96x96 | 3,841 | `cfb60bf2a544bca2ae30df22be30f426ef5109d9cbd6e5738f4de0f908594583` |
| `icons/icon_v2_nav_gear.png` | 96x96 | 2,821 | `9a786f2a991232dba1b8225eff841dd6dca77ab06a708c76802289d3418f6d41` |
| `icons/icon_v2_nav_home.png` | 96x96 | 2,996 | `4fcb8af7df5d4f89f040aba8069e81686b9d6fb9e2507a75c2e574084d97d485` |
| `icons/icon_v2_nav_shop.png` | 96x96 | 3,722 | `fe78b6716a17b2937da3663efd6788a8966f863f09030b0c33ca3a86705ccdbc` |
| `icons/icon_v2_policy.png` | 96x96 | 3,426 | `d4a84e9ddf006a2d8662ec94066232f0556be6c2573738fc07be5cfc268a3ebf` |
| `icons/icon_v2_report.png` | 96x96 | 3,420 | `d97a6aaea0e29c140ce0afd0de46b494678454a9096589869fc5cffad8ec1de1` |
| `icons/icon_v2_rod.png` | 96x96 | 2,769 | `423abd7bdccc6a90916e39907da9a2ca70eb9b0f65cd5933e1a396ec672be503` |
| `icons/icon_v2_settings.png` | 96x96 | 3,458 | `3bc8fc2accdf26ba83bd07f42b6a51d73d66d04ffcd8b53b7565cd1ad93ac53a` |
| `kit/ui_home_btn_coral_v2.png` | 160x88 | 9,710 | `f1b1baff9f38d7f6e923894722b6b6b464ff8fa5e93b717b653b29592c8963e5` |
| `kit/ui_home_btn_gold_v2.png` | 160x88 | 9,682 | `b85869bf8c9acd6d0dbccb54f0eb5c345b6af3ae28da4ad1fa5a2797c04499b5` |
| `kit/ui_home_btn_keep_full_v2.png` | 160x88 | 11,351 | `a1f3299ff3c754a064c99c56715fe506027e86fbabdcfb94aed29422f4a9ab51` |
| `kit/ui_home_btn_keep_v2.png` | 160x88 | 11,360 | `d46053aa89a507dee75807af135727597c501adf4677c0d57a84366c3acef57a` |
| `kit/ui_home_btn_mint_v2.png` | 160x88 | 9,594 | `7a14fd43079273b72ca419a8bc93d7e120d5bd5ccedb4cd0c2f3661a914b7ba1` |
| `kit/ui_home_loadout_pill_v2.png` | 128x64 | 4,508 | `015c8239c33fdb7e629a17b2a57ac36ddf093ec0d67c928644d5bfd40a05d65c` |
| `kit/ui_home_lv_circle_v2.png` | 104x104 | 11,068 | `1e652c716792bfddc785489e743ceee26283991640c41c20f552432af5619166` |
| `kit/ui_home_nav_active_v2.png` | 96x96 | 1,732 | `6a57839ccd22e6fcb8f0d5031817f11f63f16fcf2708c0b580ea95ba6742b1bf` |
| `kit/ui_home_nav_bar_v2.png` | 160x120 | 2,601 | `326e926d3dd60a7b7eb3134d3eba47db44f138ab5d685e6d2ffb59d8f525dc08` |
| `kit/ui_home_player_pill_v2.png` | 128x72 | 5,240 | `97b4f5c988681c40fe010b993b71a0bd03881de1d8b6c075c22aca9f91bfbfaf` |
| `kit/ui_home_progress_fill_v2.png` | 64x18 | 764 | `02d53e395ebadaaa4297951d7e9145cda5b3b51d37912d4cff4dae90d4066a05` |
| `kit/ui_home_progress_pill_v2.png` | 140x76 | 5,460 | `344cb0d5a980bd5ded50a0c5f9f3a74897491b901885cdb1a492b7256c96b37b` |
| `kit/ui_home_progress_track_v2.png` | 64x18 | 694 | `9dc98ff4acdb3159fd1b6be9ee8b2363c567965ac2247eb0599f5d57a7890976` |
| `kit/ui_home_signpost_v2.png` | 340x78 | 8,106 | `225efb9cd14abe0516f14e4a7a260cd7e2efe1ad3ba0c581feb62711a39aabbb` |
| `kit/ui_home_toast_parchment_v2.png` | 180x130 | 5,868 | `b65a2256e523d3bf0a4b2ab86ad7b5c629b051bbc5877be81b64e5e9ed396089` |
| `kit/ui_home_util_circle_v2.png` | 96x96 | 7,159 | `5a10c59fa98a5d7a45d9727eea32357a44cdfad0d4f06cc9a27bf1c6df803757` |
| `props/prop_basket_v2.png` | 144x136 | 6,188 | `61af4cd1a0ec2f3823542901daf3c45de8c056fb79eaa96f76f0f676ca253145` |
| `props/prop_bobber_v2.png` | 56x64 | 1,865 | `ad17407d246491aeb33bbe49591e3d32c546aa10d6f8fc20df8aabafd2c28c7f` |
| `props/prop_cat_sleep_v2.png` | 160x112 | 5,633 | `e3aa3810d28b91bfa0a38b6e6efd17bdff816b9072d9fe7df74737a5f9dae103` |

---

## 4. 包体积与性能预算分析

| 构建目标 / 指标 | 改版前（`4b736efb`） | 改版后（`f7245380`） | 变化 |
|---|---:|---:|---:|
| `wechatgame-v1-dev`（隔离试玩包） | `148` 文件 / `4,005,205` B（`3.82 MiB`） | `271` 文件 / `4,702,323` B（`4.48 MiB`） | `+697,118` B |
| 正式 `wechatgame`（总计 / 主包 / 分包） | 基线未重打 | `278` 文件 / `4,691,226` B（主包 `4,688,629` B + 分包 `spike-pack` `2,597` B） | — |
| 正式 `web-mobile` | 基线未重打 | `266` 文件 / `4,779,279` B | — |
| `resources/ui/` 旧版 39 张 PNG | `1,234,969` B | `1,234,969` B（未改动） | `0` B |
| `resources/ui/home-v2/` 新增 41 张 PNG | `0` B | `632,302` B（`617.5 KB`） | `+632,302` B |
| 合计 `resources/ui/` PNG | `1,234,969` B | `1,867,271` B | `+632,302` B |

**`wechatgame-v1-dev` 最大 10 个产物文件**（`run-20261219011705-6b31ab`）：
1. `cc.js`：`1,522,281` B
2. `index.js`：`854,518` B
3. `54929c6b-dc12-5d98-b40c-efe41b390611.png`（旧池塘背景，只读保留）：`263,324` B
4. `d3fc2f9e-f385-52e1-89a5-cc387cc66efc.png`（旧溪流背景，只读保留）：`259,620` B
5. `9b937322-4a63-4aca-b7b6-26998abda27b.png`（`bg_home_pond_v2`）：`194,730` B
6. `7eb9d641-30bf-4dab-8823-8a137a1f6282.png`（`bg_home_river_v2`）：`187,487` B
7. `0b0f7a282.json`：`117,126` B
8. `web-adapter.js`：`90,055` B
9. `cf3a887c-60f4-5716-aeca-9f1d4ea60222.png`（旧鱼图/ UI）：`58,478` B
10. `01961ac7-ac54-5315-b170-3bff9a876596.png`：`53,602` B

### 方案 A（微信官方 `resources` 分包）已实施并彻底解决 4 MiB 主包超限
- **原阻塞现象**：负责人在 `eb5718c`（`f7245380`）点击微信开发者工具「真机调试」时弹出 `Error: 源码包超出最大限制, source size 4609KB exceed max limit 4MB`。
- **方案 A 授权与改动**：`2026-12-19 10:52 Asia/Taipei` 负责人回复批准 **方案 A**；提交 `d3dae1dcf954f9395e0db21db28a663614084d5c` 仅在 `apps/game-client/settings/v2/packages/builder.json` 新增 `auto_resources_wx_subpack` 并在 `apps/game-client/assets/resources.meta` 引用该 `bundleConfigID`（`wechatgame` 为 `subpackage`，`web`/`native`/其他小游戏保持 `merge_dep`）。
- **拆分后实测体积（`d3dae1dcf954f9395e0db21db28a663614084d5c`）**：
  - **`wechatgame-v1-dev`（`run-20261219025715-3084a4`）**：总计 `271` 文件 / `4,702,460` B；`subpackages/resources/` 分包 `247` 文件 / `1,961,575` B（`1.871 MiB`）；**真实主包 `2,740,885` B（`2,676.65 KB` / `2.614 MiB`）**，距 4 MiB 硬限余量 **`1.386 MiB`**。`game.json` 已注册 `{"name":"resources","root":"subpackages/resources/"}`，`src/settings.json` 已将 `"resources"` 写入 `assets.subpackages` 与 `assets.preloadBundles`。
  - **正式 `wechatgame`**：总计 `278` 文件 / `4,691,338` B；`subpackages/resources/` 分包 `247` 文件 / `1,961,575` B（`1.871 MiB`）；`subpackages/spike-pack/` 分包 `7` 文件 / `2,597` B；**真实主包 `2,727,166` B（`2,663.25 KB` / `2.601 MiB`）**，距 4 MiB 硬限余量 **`1.399 MiB`**。（注：未修改的历史脚本 `verify-wechat-build.mjs` 打印的 `sizes.mainBytes` 仅扣除了 `spike-pack`，未扣除新增 `resources` 分包；实际磁盘主包体积为 `2,727,166` B。）
  - **Web 目标无回归**：`web-mobile-fe003-dev`（`266` 文件 / `4,801,061` B，`digest=8a865e11...`）与 `web-mobile`（`266` 文件 / `4,779,285` B，`digest=fcb223b9...`）均 PASS；Chrome 实机检查确认 `artLoadedCount: 79`、`Console errors: 0`。
- **最新状态**：`devtools-project` 现已具备真机调试与预览条件（待负责人点击「真机调试 / 预览」实测确认）。B 阶段完成后仍建议退休重复的旧背景以优化分包总下载体积。

---

## 5. A01～A08 验收矩阵

| 编号 | 验收项 | 状态 | 关键证据 |
|---|---|---|---|
| A01 | 固定原稿读取、24 项差异分析、分层原创美术入库 | **PASS** | `01-fishing-home.png` / `08-style-guide-sheet.png` 已实图读取；§2 24 项分析表；§3 41 张 `home-v2/` PNG 与合法 `.meta`；`fe-ui-002` `A01/A07` 单测 PASS |
| A02 | 仅改造钓鱼主页表现层，严守写入边界与 UI-R01～04 | **PASS** | `git diff cf9442d2..f7245380` 0 越界；`fe-ui-001` `33/33` PASS、`fe-ui-002` `3/3` PASS；`STOP_FISHING` 严格显示「停止垂钓」 |
| A03 | 同候选类型检查与全部构建目标隔离校验 | **PASS** | `tsc --noEmit --listFiles`（259 文件，退出 `0`）；`wx-v1-dev` PASS（含 3/3 负对照拒收）；`web-mobile` PASS；`wechatgame` PASS（10/10 审计）；`web-mobile-fe003-dev` PASS（`266` 文件 / `4,801,061` B） |
| A04 | 微信开发者工具三分辨率真实运行截图与胶囊避让 | **PASS** | `evidence/a/after/wx-320x568-01-resume-after-sell.jpg`、`wx-360x640-01-home-idle.jpg`、`wx-430x900-01-home-idle.jpg`（`2.02.2612010 Stable` 实机，胶囊/「更多游戏」均无遮挡、无底边白边） |
| A05 | 7 类真实状态流转及业务功能回归 | **PASS** | 见 §6 完整实机回归表（初始 `IDLE`、抛竿 `CASTING`、等待 `WAITING`、自然捕获 `FIGHTING`+浮条、满仓 `8/8` 强制暂停、鱼护售出与批量确认、售出后金色「继续垂钓」、停止回 `IDLE`、二级页恢复原壳层） |
| A06 | 改前/改后/原稿真实对照与视觉缺陷闭环 | **PASS** | `evidence/a/compare-v1-vs-after.png`、`evidence/a/compare-v1-before-after.png`（等宽保比例无拉伸）；实测发现并闭环修复了 `430×900` 底边白边、操作坞偏移、售出后未现「继续垂钓」及 `320×568` 顶栏间距问题 |
| A07 | 资源体积、性能、控制台错误与隐私审计 | **PASS** | §4 体积表及 4 MiB 风险分析；调试器 `Errors: 0 / Warnings: 1`；全报告及证据零真实 AppID/密钥/敏感绝对路径 |
| A08 | 检查点提交、普通推送、远端读回、停止等待负责人预览 | **PASS** | 源码候选 `f7245380cc64f25b3178b8f7cae46698eca48d89` 已推送；报告提交及独立远端读回完成后即停，不启动 B 阶段 |

---

## 6. 微信开发者工具真实运行与功能回归（`2.02.2612010 Stable`）

> **控制台状态**：`调试器 - Errors: 0, Warnings: 1`（`[WX-V1] INITIALIZED ok=true runState=RUNNING persistence=READY revision=0 level=1 gold=300 bait={} warehouse=0/8`、`[WX-V1] STATUS_READY entry=WxV1DevBootEntry bootState=READY`）。启动日志中 `fishTotal=err` 为只读诊断查询 `limit=200 > maxPageSize=50` 的已知观察，非启动错误。  
> **首屏与响应**：本地模拟器导入后正常秒进新版主页，主按钮与底部导航点击响应即时。

| 验证项 | 实机证据文件（`evidence/a/after/`） | 结果 |
|---|---|---|
| `430×900` 初始主页（`IDLE`、`Lv.1`、`300` 金、`0/8`）+ 控制台 | `wx-430x900-01-home-idle.jpg` | **PASS** |
| `360×640` 初始主页（`IDLE`、胶囊与「更多游戏」避让） | `wx-360x640-01-home-idle.jpg` | **PASS** |
| `320×568` 小屏验证（`f724538` 顶栏胶囊收紧后无重叠） | `wx-320x568-01-resume-after-sell.jpg` | **PASS** |
| 点击「开始垂钓」→ `CASTING`（`扬竿抛线入水中...`） | `wx-430x900-02-start-casting.jpg` | **PASS** |
| 自然等待 `WAITING`（`静候鱼儿咬钩...`、`垂钓中 · 停止垂钓`） | `wx-320x568-02-fishing-waiting.jpg` | **PASS** |
| 自然捕获确认浮条 + `FIGHTING` + 等级/金币/鱼护刷新（`Lv.3`、`400`、`3/8`） | `wx-430x900-03-natural-catch-fighting.jpg` | **PASS** |
| 自然钓满 `8/8` 触发 `WAREHOUSE_FULL` 强制暂停 | `wx-430x900-04-warehouse-full-pause.jpg` | **PASS** |
| 切换「鱼护」页（原版 FE-UI-001 壳层完整恢复） | `wx-430x900-05-nav-warehouse-full.jpg` | **PASS** |
| 鱼护单条出售（`7/8`，`+20 金` -> `420`）与批量确认弹窗 | `wx-430x900-06-warehouse-sell-single.jpg`、`wx-430x900-07-warehouse-batch-confirm.jpg` | **PASS** |
| 售出腾空后返回主页显示金色 **「继续垂钓」**（`f724538` 修复复核） | `wx-320x568-01-resume-after-sell.jpg` | **PASS** |
| 点击「垂钓中 · 停止垂钓」干净回到 `IDLE`（UI-R01） | `wx-320x568-03-stop-fishing-idle.jpg` | **PASS** |
| 前后台切换（`onHide` / `onShow`）防重入 | 代码沿用既有 `RuntimeLifecycleProvider` 接线（未改动），本次未另拍独立切后台截图 | **EVIDENCE_NOTE**（既有基线与单测保留，未发生回归） |

**实测中发现并已闭环修复的问题**：
1. `430×900` 底部留白约 `110px`（`087a671` 前版本截图捕获）→ 通过 `SceneBottomExtend` + `applyHomeBottomAnchoring` 彻底消除。
2. 操作坞基准 Y 偏移遮挡人物（Chrome 预览捕获）→ 修正 `FishingMainPanel.ts` 保留 `-396 - s` 基准偏移。
3. 售出鱼护腾空后主页未出现「继续垂钓」（负责人实机捕获）→ 修正 `HomeV2LayoutSpec.ts` 仅依据实时 `hasPending || count >= capacity` 阻塞，并在 `f724538` 实机复核通过。
4. `320×568` 顶栏 `Lv / 金币` 胶囊略挤微信「更多游戏」图标（负责人实机捕获）→ 收紧主页胶囊宽度至 `228px`，并在 `f724538` 实机复核通过。

**仍存在的细微视觉差异与业务/设备适配差异（非阻断）**：
- UI-R01：原稿按钮文案为示例「垂钓中 · 点击暂停」，实际工程严格遵循已批准规则显示 **`垂钓中 · 停止垂钓`**（真实 `STOP_FISHING`）。
- 真实数据替换：原稿示例（`Lv.7`、`338`、清溪河湾、`碳素竿/编织线/亮片拟饵`）均以实时游戏数据（初始静水鱼塘、`Lv.1`、`300`、免费通用饵等）替换。
- 平台元素避让：微信右上角自带「更多游戏」与胶囊菜单，按 UI-R04 下移右侧竖排圆形按钮并收紧左上角胶囊。
- 画面细节差异：新生成的 `bg_home_pond_v2` 垂柳与远山构图与 V1 原稿高度接近，但受生成式重绘特性影响，叶簇纹理、水面反光分布与木栈桥纹路存在细微笔触差异；提示栏文案「检测到设备时间异常，已暂停推进以保护存档安全」来自模拟器切后台/时钟保护提示（未修改时钟或绕过校验）。
- 静态昼景：按 GAP-01 延期约定，当前仅提供各地区静态昼景，无伪造昼夜/天气。
- 其他页面（鱼护、钓具、商店、收藏、水族馆、策略、简报、权益）本阶段按授权保持原状，待负责人确认主页视觉后再决定 B 阶段。
- **延期观察项（B 阶段处理，A 阶段零改动）**：负责人实测发现「收藏 → 图鉴与纪录 → 钓鱼纪录」（`apps/game-client/assets/scripts/ui/panels/CollectionPanel.ts`）标题展示原始 JSON 数组字符串（如 `["global"]`、`["region","region.pond"]`、`["regionSpecies","region.pond","species.carp"]`、`["color","species.carp","gold"]`、`["color","species.carp","normal"]`），系 `FE-UI-001` 遗留 `formatRecordScopeLabel` 按 `:` 拆分而非解析 JSON 数组所致；遵照负责人指令「先保持A阶段边界」，登记待 B 阶段统一修复。

---

## 7. 关键命令日志（摘要）

| 命令 | 候选 SHA | 退出码 | 结果摘要 |
|---|---|---:|---|
| `node apps/game-client/scripts/prepare-cc-declarations.mjs` | `f7245380` | `0` | BE-009 160 文件指纹 `3353d7f4...` PASS |
| `node node_modules/typescript/bin/tsc -p apps/game-client/tsconfig.typecheck.json --noEmit` | `f7245380` | `0` | 0 错误 |
| `node node_modules/typescript/bin/tsc -p apps/game-client/tsconfig.typecheck.json --noEmit --listFiles` | `f7245380` | `0` | `2026-12-19T09:32:29+08:00`，259 文件，0 错误 |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | `f7245380` | `0` | `33/33` PASS（0 fail / 0 skip） |
| `node tests/frontend/fe-ui-002/run-fe-ui-002-tests.mjs` | `f7245380` | `0` | `3/3` PASS（含新增售出后 `RESUME` 回归断言） |
| `node apps/game-client/scripts/wx-v1-dev/build.mjs --runs-root=E:\idle-fishing-fe-ui-002-runs\after` | `f7245380` | `0` | `run-20261219011705-6b31ab`，`271` 文件 / `4,702,323` B，`digest=ea318cb24970c34e57705a6dd13056670e5af344b448bd248064939a72a5d9a4` |
| `node apps/game-client/scripts/wx-v1-dev/verify.mjs --runs-root=E:\idle-fishing-fe-ui-002-runs\after` | `f7245380` | `0` | POSITIVE PASS + NEGATIVE CONTROLS `3/3` REJECTED + OVERALL PASS |
| `node apps/game-client/scripts/build-cocos.mjs web-mobile` & `verify-build-artifacts.mjs --targets=web-mobile` | `f7245380` | `0` / `0` | `266` 文件 / `4,779,279` B，`digest=a77b688a59a50946b9787cd5c89082b98f2bff8f22438862f8ef4a31ebba8603` PASS |
| `node apps/game-client/scripts/build-cocos.mjs wechatgame` & `verify-build-artifacts.mjs --targets=wechatgame` | `f7245380` | `0` / `0` | `278` 文件 / `4,691,226` B（主包 `4,688,629` + 分包 `2,597`），10/10 审计 PASS，`digest=570241baf9f29705e810ae11408d9ce79445800f2ba51fd9489f2ecf77323f9f` |
| `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev` & `verify-build-artifacts.mjs --targets=web-mobile-fe003-dev` | `f7245380` | `0` / `0` | `266` 文件 / `4,801,061` B，`digest=a0ec0451853ff30aa85109582db44588cc99116d60fe12c27616818e0827959d` PASS |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` & `fe-ui-002` & `tsc --noEmit` | `d3dae1dc` | `0` | `fe-ui-001` `33/33` PASS、`fe-ui-002` `3/3` PASS、`tsc` 0 错误 |
| `node apps/game-client/scripts/wx-v1-dev/build.mjs` & `verify.mjs`（方案 A） | `d3dae1dc` | `0` / `0` | `run-20261219025715-3084a4`：`271` 文件 / `4,702,460` B（**主包 `2,740,885` B** + `resources` 分包 `1,961,575` B），`digest=034bf002d653c1a06798efca9dd551e02bf78dbb594f913ddf584813011e026e`，正反校验 OVERALL PASS |
| `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev` & `verify-build-artifacts.mjs`（方案 A） | `d3dae1dc` | `0` / `0` | `266` 文件 / `4,801,061` B，`digest=8a865e11206eb4a596091c5dc4aa4521e55f2153d8eff9d84f4f791dbc623d0e` PASS；Chrome `artLoadedCount: 79`、`0` 错误 |
| `node apps/game-client/scripts/build-cocos.mjs web-mobile` & `verify-build-artifacts.mjs`（方案 A） | `d3dae1dc` | `0` / `0` | `266` 文件 / `4,779,285` B，`digest=fcb223b9f8f23fe8cebdc0334db2eb7d9fdaf1fd593379ad522b4c0792f3e642` PASS |
| `node apps/game-client/scripts/build-cocos.mjs wechatgame` & `verify-build-artifacts.mjs`（方案 A） | `d3dae1dc` | `0` / `0` | `278` 文件 / `4,691,338` B（**主包 `2,727,166` B** + `resources` 分包 `1,961,575` B + `spike-pack` `2,597` B），`digest=d02b1e0f57f7abd671f8c1c7ae8422250c57c0e67b998e1a86b8037ea0edcc24`，10/10 审计 PASS |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` & `fe-ui-002`（鱼图+坐姿修复） | `1f459f0d` | `0` | `fe-ui-001` `33/33` PASS、`fe-ui-002` `3/3` PASS（`48` PNG） |
| `node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev` & `verify-build-artifacts.mjs` | `1f459f0d` | `0` / `0` | `287` 文件 / `5,144,399` B，`digest=cf5b6f0de4d639a6d6a4e67761647768919d7d9a8117bb957632615a9065acf3` PASS；Chrome 实机复核 `79` 图、`0` 错误，坐姿/鱼获/鱼护均无裁切无拉伸 |
| `node apps/game-client/scripts/wx-v1-dev/build.mjs` & `verify.mjs` | `1f459f0d` | `0` / `0` | `run-20261219040149-3b9172`：`292` 文件 / `5,045,813` B（**真实主包 `2,740,965` B / `2.614 MiB`** + `resources` 分包 `2,304,848` B），`digest=b3a86e2f736d3b9781abb97c7676cc87700bda593d5327af0ecb0f84c94e4d7a`，正反校验 OVERALL PASS |
| `node apps/game-client/scripts/build-cocos.mjs web-mobile` & `verify-build-artifacts.mjs` | `1f459f0d` | `0` / `0` | `287` 文件 / `5,122,626` B，`digest=1c050262dcfdccaa32385e405081f2f379771ac2695cde601588d71a651629ab` PASS |
| `node apps/game-client/scripts/build-cocos.mjs wechatgame` & `verify-build-artifacts.mjs` | `1f459f0d` | `0` / `0` | `299` 文件 / `5,034,686` B（**真实主包 `2,727,241` B / `2.601 MiB`** + `resources` 分包 `2,304,848` B + `spike-pack` `2,597` B），`digest=f7c576f5da7d48951d14ef73a55a1326ebdcbfad0b2433dbe41ca61e80099df8`，10/10 审计 PASS |

---

## 8. 负责人本地试玩入口

- **微信开发者工具直接打开目录（`1f459f0` 最新修复版，含方案 A 分包）**：  
  `E:\idle-fishing-fe-ui-002-runs\after\run-20261219040149-3b9172\devtools-project`
- **源码工作区**：`E:\idle-fishing-fe-ui-002`（分支 `dev/fe-ui-002`）
- 打开方式：已在微信开发者工具打开上述 `devtools-project`（真实主包 `2.614 MiB < 4 MB`），可直接点击 **「真机调试」** 或 **「预览」** 进行手机端实测，或在模拟器切换 `320×568` / `360×640` / `430×900` 体验；该目录为隔离测试档副本，不会影响任何历史试玩包或正式存档。
- **阶段门禁**：负责人已于 `2026-12-19 15:59 Asia/Taipei` 确认阶段 A 新版钓鱼主页预览满意（`FE_UI_002_A_OWNER_PREVIEW_CONFIRMED`），并明确保持 A 阶段边界。本确认不等于独立审核 PASS（独审仍为 `UNASSIGNED`）、冻结、合并 `main` 或启动 B 阶段；继续停止等待项目负责人后续明确授权。
