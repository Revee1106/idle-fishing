# FE-UI-001 / CHECKPOINT-A-R1 · 基础视觉工程定点整改交付报告

**本地整改状态**：`FE_UI_001_CHECKPOINT_A_R1_LOCAL_READY / CODEX_SYNC_PENDING`  
**日期**：2026-12-13 Asia/Taipei  
**规范分支**：`dev/fe-ui-001`  
**接手固定基线（HEAD）**：`c9ecd01a62228f8787ffbdd836d8582dc3e60c35`  
**原 A 代码候选 / 固定整改基线**：`dbfc09410da54ffc7464ee390cd08d816b9d42ea` / `091d1fdad98dfef111a8bd8cc4feed3ccf1383b9`  
**授权归档提交**：`2db6e0aa87d1b7d9244aee0f32bc68829d6201a5`  
**执行模型及会话**：Gemini Neon High（宿主 Model Selection：`Gemini 4 Neon (High)`，会话 `169ea1b6-a633-4257-986d-ce402b8b66d4`，任务专属额度 UNKNOWN；沿用原已核验 [GEMINI_HANDOFF.md](GEMINI_HANDOFF.md) 并在本轮完成视觉/前端整改，不承担独立审核、后端/契约改动或 Git 提交推送）

---

## 1. A-R01 ~ A-R05 逐项完成情况

| 整改项 | 目标与验收要点 | 本地完成情况 | 关键证据 |
| --- | --- | --- | --- |
| **A-R01 插画资源接入构建** | 在 `build-cocos.mjs` 的 `FORMAL_CORE_ASSETS` 与 `TARGET_ASSET_ALLOWLISTS['web-mobile-fe003-dev']` 仅增加 4 条白名单项；保留原有 39 PNG 与构建隔离/来源校验；真机/浏览器确认真实插画加载且 `SceneWatercolorFallback` 退出 | **已完成（待 Codex 提交后跑 Layer-3 `verify-build-artifacts.mjs`）** | 三目标构建（`web-mobile-fe003-dev` / `web-mobile` / `wechatgame`）均退出 36，打包 `ui/*` 118 条路径映射；Chrome 三尺寸 `fallbackActive=false` |
| **A-R02 导航和地区名称** | 五个底部导航均可见、图标文字清晰、选中/未选中及禁用明确、点击全部可用并回主页；木质地区路牌显示真实 `ReadApi` 地区与钓位名并在切换合法钓位后更新 | **已完成** | 修复根 `Sprite alpha=0` 导致的透明吞字问题，并将路牌和装备栏名称通过 `ReadApi` `nameKey` 本地化；Chrome 验证五入口互切、往返与切换至「清溪河湾」 |
| **A-R03 Cocos 元数据修复** | 修复 5 个非标准 UUID `.meta` 并为 `ASSET_MANIFEST.json` 生成合法 `.meta`；通过 Cocos Creator 3.8.8 实际导入/构建与加载验证 | **已完成** | 由 Cocos Creator 3.8.8 CLI 实导入生成 6 个合法 v4 小写十六进制 `.meta`；全仓 `assets/` 零重复根 UUID、`resources/ui` 与 `scripts/ui` 零异常 UUID |
| **A-R04 实际视觉效果** | 以 UI-001 批准设计稿为目标，检查 `430×900`、`360×640`、`320×568` 真实画面、场景层次、角色朝向、动效、可读性与触达性 | **已完成（已对实截图做二次细节打磨）** | 修正背景 3:4 比例 (`900×1200`)、钓鱼人水平镜像面向左方水域、栈桥道具错位防遮挡、`Tween.stopAllByTarget` 水波纹清除与右上角按钮间距 |
| **A-R05 保留业务与工程门禁** | UI-R01~04 有效、GAP-01~05 延期、BE-010 暂停、保护路径零越权改动；执行类型检查、A-R1 专项与前端历史回归 | **已完成（受限于本地未提交工作树的 Layer-3 交 Codex）** | `typecheck:cocos`、`apps/game-client typecheck`、`fe-ui-001 (7/7)`、`fe-000 (36/36)`、`fe-001 (32/32)`、`fe-002 (19/19)`、`fe-002-r1 (11/11)`、`fe-002-r5 (3/3)`、`fe-003 (6/6)`、`fe-003-r1 (13/13)`、`audit-build-isolation`、`verify-wechat-build` 全部 PASS |

---

## 2. 实际缺陷根因及修复方式

### 2.1 缺陷 1：Web/微信 构建包缺少 `resources/ui` 真实插画，运行时停留在 `SceneWatercolorFallback`
- **根因**：`apps/game-client/scripts/build-cocos.mjs` 采用物理白名单隔离 staging，原有 `FORMAL_CORE_ASSETS` 与 `TARGET_ASSET_ALLOWLISTS['web-mobile-fe003-dev']` 只列出了 `resources.meta` 与 `resources/textures/white_pixel.png(.meta)`，未纳入 `resources/ui.meta` 与 `resources/ui`。因此 `HealingArtLoader` 的 `resources.load` 全部 404/未命中，`FishingSceneStage` 按降级逻辑维持 `SceneWatercolorFallback` 显示。
- **修复方式**：按授权仅在 `build-cocos.mjs` 的 `FORMAL_CORE_ASSETS` 与 `TARGET_ASSET_ALLOWLISTS['web-mobile-fe003-dev']` 各追加 `'resources/ui.meta'` 与 `'resources/ui'`（`web-mobile` 与 `wechatgame` 通过 `...FORMAL_CORE_ASSETS` 继承），同时保留原有 `SceneWatercolorFallback` 降级分支，并在 `FishingSceneStage.ts` 与 `HealingComponents.ts` / `FishingMainPanel.ts` / `MainGameShellView.ts` 补齐 `artLoader` 异步加载完成后的完整卡片/纹理刷新。

### 2.2 缺陷 2：底部未选中导航入口（鱼护/钓具/商店/收藏）及地区路牌文字在真实 Cocos 渲染中不可见
- **实测根因确认**：在 Cocos Creator 3.8.8 UI 渲染管线中，将同一节点的 `Sprite.color.a` 设为 `0`（例如 `HealingComponents.ts` 未选中导航按钮根节点 `new Color(255, 251, 242, 0)`，以及 `FishingMainPanel.ts` 覆盖在路牌之上的 `BtnLocationSignpost` 根节点 `new Color(255, 255, 255, 0)`）会导致节点整体可见性/透明混合把所有挂载其下的 `_Icon` 和 `_Label` 子节点一并隐身，只在场景树中留下不可见的点击区。
- **修复方式**：
  1. **`HealingComponents.ts`（`createNavTabButton`）**：将按钮交互根节点重构为仅挂载 `UITransform` + `Button` 的纯容器节点（**不再挂载 `Sprite`**）；新增独立首层子节点 `${nodeName}_Bg` 承载选中态 `ui_pill_frosted` 或禁用态 `ui_btn_disabled` 九宫格底板，未选中态直接令 `bgNode.active = false`。`_Icon`、`_Label`、`_Badge` 作为兄弟节点挂在按钮根节点下，彻底消除透明度向下连乘吞字问题。同步为 `HealingCardHandle` 增加 `refreshArt(artLoader, tintOverride?)` 接口。
  2. **`FishingMainPanel.ts`（`BtnLocationSignpost` 与主面卡片）**：去掉原有双层透明度 `alpha=0` 覆盖做法，将 `BtnLocationSignpost` 直接重构为纯 `UITransform + Button` 容器，内部挂载木质路牌底板子节点 `LocationSignpostBg`（`WOOD` 九宫格卡片）与兄弟文字节点 `BtnLocationSignpost_Label`；并在 `render()` 中从 `ReadApi` `s.regions` 查找 `activeRegion?.nameKey` 以及从 `s.equipmentCatalog` 解析钓竿/鱼线/鱼饵 `nameKey` 本地化显示（不再直接拼接 `region.pond` / `rod.basic` 原生 ID）。
  3. **`MainGameShellView.ts`**：取消主页顶部 `headerBackdropSprite` 的 `alpha=0` 着色方式，改为 `this.headerBackdrop.active = !isHomeView`；补充顶栏胶囊、等级角标 (`ui_btn_mint`) 与右上角「简报 / 策略 / 权益」圆角胶囊的 `artLoader` 异步刷新与按钮尺寸加宽（`86×52`）以拉开图文间距。

### 2.3 缺陷 3：5 个脚本/目录 `.meta` 使用非十六进制 UUID，`ASSET_MANIFEST.json` 缺少 `.meta`
- **根因**：Checkpoint A 阶段手写了 `fe001ui1-...` 前缀占位 UUID（包含非法字符 `u`、`i`），且 `ASSET_MANIFEST.json` 未由编辑器生成 `.meta`。
- **修复方式**：使用外部隔离临时 staging 工程移除上述 5 个异常 `.meta` 并保留其余既有合法 `.meta`，调用本机 `CocosCreator.exe`（3.8.8）真实执行导入与构建，将 Cocos 原生生成的 6 个 `.meta` 原样回写到 `apps/game-client/assets/`；验证无导入报错、无重复 UUID、不改写 `RuntimeClockProvider.ts.meta` 等历史文件。

### 2.4 A-R04 真实浏览器截图检查后补充的视觉与动效细节修复
首次捕获真实 Chrome 截图后，通过直接人工目视检视截图发现并顺手关闭了三项局部表现瑕疵：
1. **`FishingSceneStage.ts` 场景比例与角色朝向**：将 `SceneBgArt` 尺寸调整为严格 3:4 比例 `900×1200`（消除拉伸变形）；将钓鱼人 `CharAngler` 设 `scale=(-1, 1, 1)` 面向左方开放水域，并调整钓手 `(88, -106)`、藤编鱼篓 `(254, -124)`、纯装饰睡猫 `(242, -182)`、左岸芦苇 `(-width/2 + 58, -246)` 及溜鱼态弯曲竿尖 `( -2, -16 )` 钓线锚点，消除睡猫/鱼篓与折叠凳腿的重叠。
2. **停止垂钓时水波纹残留**：原 `tween(r.op).stop()` 仅停止空链未终止 `repeatForever` 目标，改用 `Tween.stopAllByTarget(r.node)` / `Tween.stopAllByTarget(r.op)` 并在 `IDLE` 隐去波纹节点，在最新 `river-430x900.png` 已验证水面恢复平静无残影。

---

## 3. 完整变更路径

### 3.1 仓库内修改与新增（共 13 个文件，零受保护路径越权）
- 构建脚本白名单（仅 4 行授权增量）：
  - [build-cocos.mjs](file:///E:/idle-fishing-fe-ui-001/apps/game-client/scripts/build-cocos.mjs)
- UI 表现层与视觉组件代码：
  - [HealingComponents.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts)
  - [FishingMainPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts)
  - [MainGameShellView.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/MainGameShellView.ts)
  - [FishingSceneStage.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts)
- Cocos Creator 3.8.8 生成/修正的元数据（共 6 个）：
  - [scene.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/scene.meta)
  - [FishingSceneStage.ts.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts.meta)
  - [ui-kit.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/ui-kit.meta)
  - [HealingArtLoader.ts.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts.meta)
  - [HealingComponents.ts.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/ui-kit/HealingComponents.ts.meta)
  - [ASSET_MANIFEST.json.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/resources/ui/ASSET_MANIFEST.json.meta)（新增）
- 专项测试新增断言（未改历史断言）：
  - [fe-ui-001-checkpoint-a.test.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/fe-ui-001-checkpoint-a.test.ts)
- 本交付报告：
  - [CHECKPOINT_A_R1_REPORT.md](file:///E:/idle-fishing-fe-ui-001/reports/frontend/FE-UI-001/CHECKPOINT_A_R1_REPORT.md)（新增）

### 3.2 外部证据目录（不污染仓库工作树）
- 临时本地隔离构建/审计与截图验证脚本：`E:\idle-fishing-fe-ui-001-evidence\a-r1-local-build\`（含 `run-local-build.mjs`、`verify-chrome-ar1.mjs` 及三目标临时构建产物 `build/`）
- 本轮真实证据、日志与截图：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-a-r1\`

---

## 4. 构建白名单四项新增条目的准确差异

`git diff apps/game-client/scripts/build-cocos.mjs` 完整输出如下（严格 `+4 / -0`，其余白名单、`stageIsolatedProject`、隔离正则、来源校验均零修改）：

```diff
diff --git a/apps/game-client/scripts/build-cocos.mjs b/apps/game-client/scripts/build-cocos.mjs
index cc5554d..b05a6c4 100644
--- a/apps/game-client/scripts/build-cocos.mjs
+++ b/apps/game-client/scripts/build-cocos.mjs
@@ -63,6 +63,8 @@ const FORMAL_CORE_ASSETS = [
   'resources/textures.meta',
   'resources/textures/white_pixel.png',
   'resources/textures/white_pixel.png.meta',
+  'resources/ui.meta',
+  'resources/ui',
   'scenes.meta',
   'scenes/MainGame.scene',
   'scenes/MainGame.scene.meta',
@@ -113,6 +115,8 @@ export const TARGET_ASSET_ALLOWLISTS = {
     'resources/textures.meta',
     'resources/textures/white_pixel.png',
     'resources/textures/white_pixel.png.meta',
+    'resources/ui.meta',
+    'resources/ui',
     'scenes.meta',
     'scenes/Fe003Dev.scene',
     'scenes/Fe003Dev.scene.meta',
```

---

## 5. 美术资源及元数据核验结果

### 5.1 `resources/ui` 内容完整性（原 39 PNG 全量复用）
- 保留原 39 张拆分 PNG（共 `1,234,969` 字节，< 2 MB）及 39 PNG `.meta`、6 个目录 `.meta`、`ASSET_MANIFEST.json`，未新增或重绘 PNG，仅由 Cocos 3.8.8 补充生成 `ASSET_MANIFEST.json.meta`。
- 经 `fe-ui-001` `A-R01` 专项与 staging 清单核对：`resources/ui` 下除 `ASSET_MANIFEST.json(.meta)`、`.png(.meta)` 与目录 `.meta` 外无任何脚本、配置夹具、测试文件或完整概念稿。

### 5.2 Cocos Creator 3.8.8 修正后的 6 个元数据 UUID

| 文件路径（相对于 `apps/game-client/assets/`） | `importer` | `ver` | Cocos 3.8.8 生成 UUID |
| --- | --- | --- | --- |
| `scripts/ui/panels/scene.meta` | `directory` | `1.2.0` | `cae875e1-f8e7-462b-a367-ac9791905ab9` |
| `scripts/ui/panels/scene/FishingSceneStage.ts.meta` | `typescript` | `4.0.24` | `cd20c8be-952c-4305-9926-45c4cd5ffe14` |
| `scripts/ui/panels/ui-kit.meta` | `directory` | `1.2.0` | `2fcbbebd-3f4a-4a25-b5e1-3cca279adff5` |
| `scripts/ui/panels/ui-kit/HealingArtLoader.ts.meta` | `typescript` | `4.0.24` | `22a2de9f-7112-4351-b877-ea39b0be56fa` |
| `scripts/ui/panels/ui-kit/HealingComponents.ts.meta` | `typescript` | `4.0.24` | `af39f234-a013-4b14-8786-469f914551b3` |
| `resources/ui/ASSET_MANIFEST.json.meta` | `json` | `2.0.1` | `7e5399f5-ea6c-4949-b988-ca45dd7f6749` |

- 全量 `apps/game-client/assets/` 扫描结果（共 139 个 `.meta`）：`dupes = []`（零重复根 UUID）；`missingUiMeta = []`（`resources/ui` 与 `scripts/ui` 零缺失 `.meta`）；唯一既有的历史非 hex UUID 为保护目录中的 `scripts/platform/RuntimeClockProvider.ts.meta`（`fe002r10-4a1b-4c2d-8e3f-983c6f678ba4`，遵循最小变更边界未改动）。

### 5.3 真实构建 `assets/resources/config.json` 资源映射采样
`web-mobile-fe003-dev`、`web-mobile`、`wechatgame` 三目标的 `assets/resources/config.json` 均实际记录 `totalPaths: 121`、`uiPathCount: 118`（39 张贴图 × 3 子资源 + `ASSET_MANIFEST`）：
- `ui/bg/bg_pond_scene/spriteFrame` -> `54kpxr3BJdmLQM7+QbOQYR@f9941`
- `ui/bg/bg_river_scene/spriteFrame` -> `d3/C+e84VS4YmlzDh8xm78@f9941`
- `ui/chars/char_angler_idle/spriteFrame` -> `01lhrHrFRTFbFwO/+ah2WW@f9941`
- `ui/chars/char_cat_sleep/spriteFrame` -> `4fznndMXpWd5Xy49gFdWVN@f9941`
- `ui/chars/prop_bobber/spriteFrame` -> `9aEOgxvU1d6Z7BxEvaY/u5@f9941`
- `ui/icons/icon_nav_home/spriteFrame` -> `b94RjDUsBZzJDXtuafytAl@f9941`
- `ui/ASSET_MANIFEST` -> `7eU5n16mxJSbmIykXdf2dJ`

完整映射见 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-a-r1\resources-bundle-mapping.json`。

---

## 6. 与原始设计稿（`01-fishing-home.png` & `08-style-guide-sheet.png`）的差异说明

| 维度 | `01-fishing-home.png` 设计稿 | 本轮 A-R1 实装表现 | 差异原因与后续计划 |
| --- | --- | --- | --- |
| **钓鱼停表/操作钮** | 单按钮「垂钓中 · 点击暂停」 | 保留三联胶囊按钮：**「开始垂钓」「停止垂钓」「继续垂钓」** + 次行「恢复首选鱼饵 / 鱼护 (x/8)」 | **严格遵循 `UI-R01`**：停止按钮必须为「停止垂钓」对应 `STOP_FISHING`；并保持未暂停/恢复首选鱼饵的现有操作可达 |
| **底部导航视觉** | 五图标+文字：垂钓 / 鱼护 / 钓具 / 商店 / 收藏 | 一致实现，5 项图标及文字全可见、未选中透明无底框、选中呈现薄荷毛玻璃胶囊、钓具有可用属性点角标 | 在 `430×900`、`360×640`、`320×568` 三尺寸均已验证无遮挡与无透明吞字 |
| **地区路牌文案** | `清溪河湾 · 河湾浅滩` | 通过 `ReadApi` 实时本地化为 `静水鱼塘 · 鱼塘岸边（近/浅） ▾` / `清溪河湾 · 河湾浅滩（近/浅） ▾` | 完全取自授权隔离内容包的真实 `nameKey`，切图时随 `regionId` 实时切换池塘/河湾插画 |
| **装备摘要与鱼获提示** | 三枚小图标独立胶囊 | 合并为长条毛玻璃胶囊展示真实 `ReadApi` 装备名与库存；捕获提示采用确认后的 `PublicFish` + `PublicCatchArchive.flags` | 遵守 `UI-R02` 禁止超前披露，保持主操作区触达高度 |
| **小幅构图微瑕（非阻塞）** | 前景芦苇与藤篮贴图边缘完全通透 | `prop_basket.png` 两侧皮带扣环内侧与 `fg_reeds.png` 垂叶闭合围栏内各有极小一块未连通到图像边缘的原白底未镂空 | 为遵守 A-R1「不无故重新生成原 39 PNG」原则本次保留原图未改写 PNG 哈希；如需完全消除，可在 Codex 收件核验或 B 阶段按单独更新清单做内孔剔除 |
| **二级页面样式** | 独立插画风卡片与图鉴/鱼护/商店页 | 二级页面主体仍保留既有 FE-002/FE-003 结构 | 按规划属于检查点 B/C 范围，本轮仅保障 A 阶段主页样板与路由往返 |

---

## 7. 实际测试、构建审计与真实浏览器结果

### 7.1 三目标隔离构建与静态审计（外部隔离构建根，最终代码编辑后重跑）

| 检查项 | 目标 / 范围 | 结果 | 关键数值与说明 |
| --- | --- | --- | --- |
| Cocos 3.8.8 外部隔离构建 (`run-local-build.mjs`) | `web-mobile-fe003-dev` / `web-mobile` / `wechatgame` | **PASS**（raw exit `36` × 3） | `stagingHasUi=true`，staged 文件数 `345 / 343 / 349`；日志见 `checkpoint-a-r1/build-*.log` |
| `audit-build-isolation.mjs` | 三目标构建产物隔离与禁入符号审计 | **PASS**（exit `0`） | `web-mobile-fe003-dev`（143 文件 / 3,992,280 B）；`web-mobile`（143 文件 / 3,970,508 B）；`wechatgame`（155 文件 / 3,882,444 B）。Scope=`STRUCTURAL_ISOLATION_ONLY` |
| `verify-wechat-build.mjs` | `wechatgame` 微信小游戏结构与分包审计 | **PASS**（exit `0`，10/10） | 主包 `mainFiles=148`，**`mainKB=3788.91 KB`（< 4,096 KB 微信主包上限）**；`spike-pack` 分包 7 文件 `2.54 KB` |

### 7.2 真实 Chrome 三尺寸浏览器运行（无头 Chrome + 独立档案 + 实时时钟 + autoTick）
验证脚本 `E:\idle-fishing-fe-ui-001-evidence\a-r1-local-build\verify-chrome-ar1.mjs`，结果完整记录于 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-a-r1\chrome-ar1-report.json`，**console/runtime 错误 0 条**：

| 视口 | 资源加载与占位退出 | 底部五导航与地区路牌实测 | 实际捕获与场景切换 | 真实截图路径（证据目录 `checkpoint-a-r1/`） |
| --- | --- | --- | --- | --- |
| **430×900** | `artLoadedCount=38`，**`fallbackActive=false`**，`SceneBgArt=bg_pond_scene`、`CharAngler`、`DecorCatSleep`、`PropBasket`、`FgReedsLeft` 均 `active=true` | 5 项底部导航 `iconEffectiveOpacity=255` & `labelEffectiveOpacity=255`；路牌 `静水鱼塘 · 鱼塘岸边（近/浅） ▾`（alpha 255）；互点 `warehouse -> gear -> shop -> collection -> home` 全数成功 | 真实捕获 135g 池塘鲤鱼（`★ 新纪录`，Lv.1→2，金 300→350，鱼护 0/8→1/8）；点击「停止垂钓」回 IDLE；通过路牌进钓具解锁并切换「清溪河湾 · 河湾浅滩（近/浅） ▾」，`SceneBgArt` 切为 `bg_river_scene` 且无波纹残影 | `home-430x900.png`<br>`fishing-active-430x900.png`<br>`catch-430x900.png`<br>`river-430x900.png` |
| **360×640** | `artLoadedCount=38`，**`fallbackActive=false`** | 5 项底部导航全可见（含「钓具」红点徽章）；路牌 `清溪河湾 · 河湾浅滩（近/浅） ▾` 清晰不遮挡 | 开始垂钓 -> `停止垂钓` 归位 -> 商店往返 `shop -> home` 通过 | `home-360x640.png` |
| **320×568** | `artLoadedCount=38`，**`fallbackActive=false`** | 5 项底部导航全可见、按钮高度触达正常；路牌及底栏文字无截断重叠 | 开始垂钓 -> `停止垂钓` 归位 -> 商店往返 `shop -> home` 通过 | `home-320x568.png` |

### 7.3 类型检查与前端回归套件（最终编辑后执行，且历史报告输出已重定向至证据目录）

| 命令 | 退出码 | 用例结果 | 日志路径（`E:\idle-fishing-fe-ui-001-evidence\checkpoint-a-r1\`） |
| --- | --- | --- | --- |
| `npm run typecheck:cocos` | `0` | **PASS** | `typecheck-cocos.log` |
| `npm --prefix apps/game-client run typecheck` | `0` | **PASS** | `typecheck-client.log` |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | `0` | **PASS (7/7)**（含原 4 项 + A-R01/02/03 新增 3 项） | `fe-ui-001.log` |
| `node tests/frontend/fe-000/run-node-tests.mjs` | `0` | **PASS (36/36)** | `fe-000.log` |
| `node tests/frontend/fe-001/run-fe001-tests.mjs` | `0` | **PASS (32/32)** | `fe-001.log` |
| `node tests/frontend/fe-002/run-fe002-tests.mjs` | `0` | **PASS (19/19)** | `fe-002.log` |
| `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | `0` | **PASS (11/11)** | `fe-002-r1.log` |
| `node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | `0` | **PASS (3/3)** | `fe-002-r5.log` |
| `node tests/frontend/fe-003/run-fe003-tests.mjs` | `0` | **PASS (6/6)** | `fe-003.log` |
| `node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs` | `0` | **PASS (13/13)** | `fe-003-r1.log` |

*(注：自动化批量日志 `suite-exits.txt` 中此前因错将 `fe-000` 入口误写为 `run-fe000-tests.mjs` 而记录为 1，随后立即以真实入口 `tests/frontend/fe-000/run-node-tests.mjs` 独立复测获得 `36/36`、退出码 `0`。)*

---

## 8. 未完成事项与 `NOT_RUN` 声明

以下事项依权责边界或阶段切分属于 **`NOT_RUN`**，待串行移交 Codex 或后续阶段执行：
1. **仓库内提交态正式构建与 Layer-3 产物来源检验（`NOT_RUN` — 交 Codex 执行）**：由于 `build-cocos.mjs` 内的 `verifyFinalBuildArtifactProvenance` 强制校验 `frontendGit.cleanBuildInputs === true`（未提交工作树不得签发正式来源 JSON），本轮本地先通过外部隔离 staging 脚本 `run-local-build.mjs` 完成三目标编译、`audit-build-isolation.mjs` 与 `verify-wechat-build.mjs`。Codex 收件提交干净候选 SHA 后，须在其上重新执行 `node apps/game-client/scripts/build-cocos.mjs <target>` 及 `verify-build-artifacts.mjs --targets=web-mobile-fe003-dev,web-mobile,wechatgame` 并产出正式 `CHECKPOINT_A_R1_VERIFICATION.md` 证据。
2. **`fe-002-r2` / `fe-002-r3` / `fe-002-r4` 依赖仓库 `apps/game-client/build/web-mobile` 的跨端 Chrome 历史测试（`NOT_RUN`）**：依任务书属于 D 阶段全量回归与 Codex 干净构建后可验证范围，本轮未在本地污染仓库 `build/` 目录。
3. **微信开发者工具运行与真机安全区实测（`NOT_RUN`）**：仅完成了 `wechatgame` Cocos 构建与 `verify-wechat-build.mjs` / `audit-build-isolation.mjs` 静态检查，不将静态通过等同真机实测。
4. **检查点 B / C / D（`NOT_RUN`）**：其余核心业务页面重构、动效与 V01~10 验收待主控视觉预审本轮 A-R1 候选后再行授权启动。
5. **`/favicon.ico` 既有 404（`NOT_RUN`）**：依任务书 §2 保留既有范围边界，本轮未顺手扩展整改。

---

## 9. 受保护范围核验

已于 `E:\idle-fishing-fe-ui-001` 执行只读 Git 校验：
- `git diff --name-only HEAD -- packages config docs apps/simulator tests/backend tests/integration tests/fixtures apps/game-client/package.json package.json package-lock.json apps/game-client/scripts/sync-be009-runtime.mjs apps/game-client/scripts/be009-frozen-fingerprint.mjs apps/game-client/scripts/build-artifact-provenance.mjs apps/game-client/scripts/verify-build-artifacts.mjs apps/game-client/assets/scripts/testing apps/game-client/assets/scripts/platform apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts reports/backend reports/integration reports/project-governance reports/frontend/FE-000 reports/frontend/FE-001 reports/frontend/FE-002 reports/frontend/FE-003 reports/frontend/FE-UI-001/TASK.md reports/frontend/FE-UI-001/CHECKPOINT_A_R1_TASK.md reports/frontend/FE-UI-001/EVENTS.md reports/frontend/FE-UI-001/CHECKPOINT_A_REPORT.md reports/frontend/FE-UI-001/CHECKPOINT_A_VERIFICATION.md reports/frontend/FE-UI-001/GEMINI_HANDOFF.md reports/frontend/FE-UI-001/evidence/checkpoint-a`：**输出为空（零差异）**。
- BE-009 同步指纹维持 `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`（160 个文件 / 80 `.mjs`）。
- BE-010 维持暂停，未触及后端、公共契约与正式数值配置。
- 本工作区未执行任何 `git commit`、`push`、`merge` 或 `tag` 操作，现串行移交 Codex 收件、在干净提交上跑完整 `build-cocos.mjs` 与 `verify-build-artifacts.mjs` 并归档远端读回。
