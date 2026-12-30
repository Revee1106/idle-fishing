# FE-UI-002 · B5-B-DESIGN-02 · 晴岚水系长卷视觉定稿与开发交接文档（`DESIGN`）

- **状态**：`B5_B_DESIGN_02_READY_FOR_OWNER_CONFIRMATION`（设计定稿与开发交接已就绪，交付即停，等待项目负责人看图确认；**零生产代码、零正式资源、零测试、零契约、零配置/规则改动**）
- **规范分支**：`dev/fe-ui-002`
- **任务书与接手基线**：[B5-B-DESIGN-02-TASK.md](../../B5-B-DESIGN-02-TASK.md)（`b2c88070521882e8a55ef31b5d81a8456afc5609`）、接手登记 `43f0aa36cecc297c7b162d32ed4c33e743d69e15`（`B5-B-DESIGN-02-AUTH-01 / ROLE-B5-B-DESIGN-02 / HANDOFF-B5-B-DESIGN-02`）
- **工程参照基线**：`B5-A` 交付 `ecd2b24e3a375df587d68b1f4bf598653e0258bb`（源码候选 `b0c2113a`、游戏源码 `27b64318`）；保留 `B5-A-EG-01` 原缺口。
- **双阶段分工**：`gemini-4-neon-high`（美术主导、统一构图裁定、交互设计与完整静态复核）、`gemini-helium-high`（只读核查、高保真合成与 Git 归档）。综合独立审核：`UNASSIGNED`。
- **设计稿声明**：本目录全部 5 张 PNG 均基于第一阶段无字原画基准、现有正式 `ui/` 素材及 `scheme-b-03` 浅→深水层标尺水彩区域执行**高保真静态合成**（零文字错字、零地标漂移），仅作视觉定稿与工程交接评审，**非实机/平台实测截图，亦不直接导入游戏作为正式资源**。

---

## 1. 统一构图基准与图稿索引

### 1.1 解决第一阶段栈桥位置不一致问题（唯一无字底图基准）
经核查第一阶段原稿：
- **`scheme-a-01-world-map-art.png`**（`756×1344`，纯无字原画）：**木栈桥位于右下岸**（`u=0.55–0.93, v=0.73–0.87`），左侧半坡小屋（`u=0.07–0.38, v=0.33–0.45`），中右木拱桥（`u=0.48–0.71, v=0.37–0.44`），桥畔木棚（`u=0.64–0.75, v=0.33–0.38`），开阔垂柳池塘水面（`u=0.16–0.76, v=0.60–0.85`）。**无烘焙文字、无烘焙费用、无烘焙锁图标。**
- `scheme-a-02-world-map-ui.png`：栈桥被生图模型绘在左下岸（与原画不一致）。

**本轮正式锁定**：全部画面（`01`、`02`、`04` 确认底层、`05` 四尺寸）统一以 **`design/b5-b-design-01/concepts/scheme-a-01-world-map-art.png`**（**右栈桥构图**）为唯一无字底图基准；所有路牌、状态角标、发光选区、底部五键导航、详情抽屉均作为动态层叠加，彻底消除跨页地形漂移。

- **归一化地标锚点表（与后端契约解耦）**：

| 地区 ID | 公开名称 | 底图水域中心 `(u, v)` | 木牌锚点 `(u, v)` | 说明 |
| --- | --- | --- | --- | --- |
| `region.pond` | `静水鱼塘` | `(0.38, 0.67)` | `(0.375, 0.585)` | 当前所在示例；避开右下栈桥主体 |
| `region.river` | `清溪河湾` | `(0.52, 0.34)` | `(0.633, 0.307)` | 可解锁示例；位于木拱桥上游溪湾 |
| *未来扩展接缝* | `S-TOP`（上游） | `v < 0.18` | 预留山谷云雾区 | 未来向上接高山溪湖分片（首期零占位） |
| *未来扩展接缝* | `S-BOT`（下游） | `v > 0.90` | 预留池塘出口草岸 | 未来向下接河口/海湾分片（首期零占位） |

> 半坡小屋（未来 `小院子`）与桥畔木棚（未来 `鱼市`）仅作纯自然风景元素，首期不挂载点击热区、灰锁或 `Coming Soon` 字样。

### 1.2 交付图稿清单（位于 `reports/frontend/FE-UI-002/design/b5-b-design-02/`）

| 文件名 | 尺寸 | 内容与评审重点 |
| --- | --- | --- |
| ![01 五键底栏世界地图](01-world-map-final-5nav.png) | `720×1550`（`951:2048`） | **核心定稿 1**：统一右栈桥底图、胶囊安全区留白、动态木牌、提示胶囊严格位于五键底栏上方、完整五键底栏 + 手势裙边 |
| ![02 水层标尺详情抽屉](02-region-detail-water-ruler.png) | `720×1550`（`951:2048`） | **核心定稿 2**：同一右栈桥池塘聚焦 + 薄荷光环、底栏完全未被遮挡、吸收方案 B 浅→深水层标尺（`0m/2m/4m/6m`）、抛距与水深分列、`● 当前生效` / `★ 拟选` 双重编码、`去换装 >` 入口 |
| ![03 钓具页携草稿换装往返](03-gear-draft-roundtrip.png) | `720×1550`（`951:2048`） | **核心定稿 3**：保留「当前生效」池塘摘要与 `世界地图 >`、独立高亮「拟选钓位（未生效）」与 `放弃草稿`、实时 `queryAdmission(draft)`、宽敞竿/线/饵三卡与 `★ 待应用` / `● 当前生效` 角标、双动作按钮与五键底栏 |
| ![04 关键交互状态与防误扣对照板](04-state-comparison-sheet.png) | `1800×1120` | 5 态对照：① 锁定预览（可解锁/金币不足/未满足条件三态分列）；② `ConfirmDialog` 全屏拦截含底栏；③ 准入未通过；④ 等待回执防连点；⑤ 拒绝/失败可恢复 |
| ![05 四尺寸与安全区布局标注稿](05-viewport-layout-checks.png) | `1920×1200` | `320×568`、`360×640`、`430×900`、`390×840`（`≈951:2048`）四尺寸静态布局标注对照（明确非平台实测截图） |

---

## 2. 五键导航、双入口返回与完整 `Selection` 草稿状态表

### 2.1 路由与五键底栏规则（零第六键）
- 拟在 `ShellNavigation.ts`（`ShellPageId`）新增 `'worldmap'` 路由（与 `'policies'` / `'reports'` 同属无新增底栏键的页面路由）。
- **底部五个一级导航按钮顺序、名称与锚点完全沿用 B5-A**：`垂钓` / `鱼护` / `钓具` / `商店` / `收藏`（高 `112` 逻辑 px，底部带 `navSkirt` 手势裙边，零切换跳动）。
- **入口与高亮规则**：
  - 从**垂钓首页木质路牌**（`BtnLocationSignpost`）进入 `'worldmap'`：底栏保持 `垂钓` 浅薄荷高亮，左上显示 `← 返回垂钓`，点击返回 `'home'`。
  - 从**钓具页摘要卡 `世界地图 >`** 进入 `'worldmap'`：底栏保持 `钓具` 浅薄荷高亮，左上显示 `← 返回钓具`（或经 `router.back()` 回到来源页）。
  - 在 `'worldmap'` 或展开详情抽屉期间直接点击底部五键中任意键：**直接切换至目标页签并清空未确认地图草稿**（绝不静默应用、绝不弹阻断确认）。
  - `ConfirmDialog`（如金币解锁二次确认）激活时：沿用现有 `BlockInputEvents` 全屏遮罩**拦截包括五键底栏在内的全部底层输入**，取消后完整恢复原地图与抽屉态。

### 2.2 完整 `Selection` 草稿生命周期与冲突处置表

草稿结构严格复用公开契约 `Selection`（`{ regionId, positionId, rodId, lineId, baitId }`），新增轻量的来源元信息（`origin: 'map' | 'gear'`, `active: boolean`）置于前端内存状态（不写入存档、不改契约）：

| 触发事件 | 草稿状态变更 | 生效配置 (`fishing.selection`) | 命令派发 | 说明 |
| --- | --- | --- | --- | --- |
| 进入 `'worldmap'` | `null`（仅浏览）或沿用来自 `'gear'` 的同源草稿 | 不变 | **无** | 浏览全程零副作用、不中断挂机心跳 |
| 点击已解锁地区水域 | 展开抽屉，初始化草稿 = `{ ...live, regionId, positionId: firstValidPos }` | 不变 | **无** | 仅预览，**不自动切换地区** |
| 在抽屉点击浅/深钓位或浮漂 | 更新 `draft.positionId`，即时调用 `queryAdmission(draft)` | 不变 | **无** | 准入结果完全来自后端只读接口 |
| 点击抽屉 **`去换装 >`** | **保留完整 `draft`**，标记 `origin='map'`，导航至 `'gear'` | 不变 | **无** | 若 `'gear'` 此前已有旧未确认草稿，**以玩家最新明确点击的 `draft` 覆盖并高亮「★ 拟选钓位（未生效）」** |
| 在 `'gear'` 点 `更换 >`（竿/线/饵） | 仅更新 `draft.rodId/lineId/baitId`，重算 `queryAdmission(draft)` | 不变 | **无** | 同屏清晰区分「当前生效」与「★ 待应用」 |
| 在 `'gear'` 点 `放弃草稿` 或在抽屉点 `取消`/`×` | 清空 `draft`（回退为 `live`） | 不变 | **无** | 零命令派发 |
| 点击任意底部五键离页 / 返回首页（非 `去换装`） | 清空未确认 `draft` | 不变 | **无** | 杜绝切页后遗留陈旧草稿误导玩家 |
| 地区列表刷新 / `positionId` 不再合法 | 调用既有 `sanitizeDraftForRegions(draft, regions)` 修正回该区首个有效钓位或清空 | 不变 | **无** | 严禁沿用已失效钓位 ID |
| 换档 / 删档 / `FROZEN` / `DELETED` / 欢迎层抢占 | **强制立即清空 `draft` 并关闭非安全弹窗** | 由权威存档状态决定 | **无** | 高优先级安全层绝对优先；迟到回执不回弹旧弹窗 |
| 明确点击 **`确认切换钓位`** / **`确认应用配置与钓位`** | 锁定输入（`localCommandInFlight=true`）；同区发 `CHANGE_SELECTION`，跨区发 `CHANGE_REGION` | 仅在 `reply.ok=true` 后随投影更新 | **≤ 1 次** | `reply.ok=true` 清空草稿并提示「切换配置将重新抛竿」；`ok=false` 保留草稿并恢复可编辑 |

---

## 3. 防误扣、`GearAndRegionPanel.ts` 现状核对与真实点击数

### 3.1 `GearAndRegionPanel.ts` 解锁派发链只读核查发现
经核实当前源码 `apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts` **L540–L550**：
- 现有 `unlockSelectedRegion()` **在检查 `!targetRegion.unlocked` 后直接派发 `UNLOCK_REGION`，没有经过 `ConfirmDialog` 二次确认**（仅靠 `localCommandInFlight` 防连点）。
- **B5-B 工程实施必须新增的 4 项防误扣环节**：
  1. 在世界地图抽屉与钓具页点击「解锁地区 (N金)」时，**一律先弹出 `ConfirmDialog`**（`danger: false, isSafety: false`），展示目标地区名、精确金币费用、当前余额（`player.gold`）、解锁后预估余额及「解锁完成不会自动切换当前钓场」。
  2. 点击 `ConfirmDialog` 的「取消」时零派发、关闭弹窗并完整恢复原抽屉状态。
  3. 点击「确认解锁」回调内**二次复核**：`!disposed`、`canDispatchBusinessCommands`、`!localCommandInFlight`、目标地区仍存在且 `!targetRegion.unlocked` 且 `targetRegion.eligible` 且余额足够，随后置位 `localCommandInFlight=true` 派发**至多 1 次** `UNLOCK_REGION`。
  4. 收到 `reply.ok=true` 后仅刷新该地区状态为「已解锁」，**绝不自动派发 `CHANGE_REGION`**；收到 `reply.ok=false` 后如实展示 `formatErrorCode(errorCode)`，不显示虚假成功。

### 3.2 公开契约字段映射与首期暂缓项
- **完全复用现有公开接口（零契约修改）**：
  - `regions(): RegionView[]` → `{ id, nameKey, unlocked, eligible, cost, positions: { id, distanceM, depthM, admitted, reasons }[] }`
  - `queryAdmission(selection): AdmissionResult` → `{ allowed, reasons, requiredLineM, effectiveLineM }`
  - `player.gold` → 用于前端区分 `eligible && gold >= cost`（可解锁）与 `eligible && gold < cost`（金币不足）
  - 写入命令：`UNLOCK_REGION { regionId }`、`CHANGE_REGION { regionId, selection }`、`CHANGE_SELECTION { selection }`、`RESTORE_PREFERRED_BAIT`
- **明确区分三种锁定/异常表达**（未知原因不编造）：
  - `eligible === false` → `[未达标] 暂未满足解锁条件`（禁用解锁按钮）
  - `eligible === true && gold < cost` → `! 金币不足 · 需 X / 余 Y`（禁用解锁按钮）
  - `eligible === true && gold >= cost` → `★ 可解锁 · X金`（启用琥珀解锁按钮 → 弹二次确认）
  - **隐藏地区（`regions()` 未返回）**：名称、图标、热区、总计数与锁位**零泄露**。
- **首期暂缓项（单列备忘，不改接口）**：`RegionView` 暂不含逐项解锁条件与进度明细，`StatKey` 仅含累计统计不含五维属性；首期**暂缓**五维属性门槛、逐条条件进度条及对应未生成补图，五地区图中的示例地名、价格与门槛**不转为正式配置**。未来若需展示逐项进度，另立最小只读投影建议交主控审批（例如 `RegionView.unlockHints?`）。

### 3.3 真实点击次数分路径统计（严格按实际动作计数，不虚报）

| 用户目标路径 | 实际点击步骤分解 | 总点击次数 |
| --- | --- | :---: |
| **同区切换钓位（装备已达标）** | ① 首页木牌进地图 → ② 点 `静水鱼塘` → ③ 点 `鱼塘深区` → ④ 点 `确认切换钓位` | **4 次** |
| **切换至已解锁他区默认钓位（已达标）** | ① 首页木牌 → ② 点目标水域 → ③ 点 `确认切换钓位` | **3 次** |
| **首次付费解锁并前往新地区** | ① 首页木牌 → ② 点 `清溪河湾` → ③ 点 `解锁地区 (50金)` → ④ 弹窗 `确认解锁 (50金)` → ⑤ 点 `确认切换钓位` | **5 次** |
| **准入不足 → 去换装（已有达标竿线）→ 应用** | ① 首页木牌 → ② 点 `静水鱼塘` → ③ 点 `鱼塘深区` → ④ 点 `去换装 >` → ⑤ 换竿 → ⑥ 换线 → ⑦ 点 `确认应用配置与钓位` | **7 次** |
| **预览后放弃 / 取消** | ① 点水域 → ② 点 `取消` 或 `×`（或直接点底栏切页） | **2 次（零派发）** |

### 3.4 正常路径与相邻反例清单
- 正常路径：同区换点（`CHANGE_SELECTION`）、跨区换点（`CHANGE_REGION`）、付费解锁二次确认（`UNLOCK_REGION` 后不自动切区）、准入不足携草稿去换装再应用、恢复首选鱼饵。
- 必测反例：① 浏览/选点/取消/切页零命令派发；② `ConfirmDialog` 弹出时点原底栏五键无效（全屏拦截）；③ `commandInFlight=true` 时连点确认/解锁/浮漂最多 1 次派发；④ 后端拒绝解锁或切换后草稿保留且可继续编辑、零假成功；⑤ 切到钓具后点底栏离页不静默生效、不串选旧草稿；⑥ 切档/删档/`FROZEN`/欢迎层抢占后草稿清空、迟到回执不回弹。

---

## 4. 四尺寸与安全区布局参数表（静态计算，非平台实测）

基于现有 `apps/game-client/assets/scripts/ui/panels/b5a/FullscreenLayoutSpec.ts`（逻辑宽 `720`，`NAV_HEIGHT = 112`，`COVER_BLEED = 8`）：

| 视口（CSS） | 宽高比 | 底栏高 / 锚点策略 | 底部手势裙边 | 抽屉建议最大高度 | 小屏内部滚动 | `scheme-a-01` (`756×1344`, `0.5625`) Cover 裁切 |
| --- | :---: | --- | --- | --- | --- | --- |
| `320×568` | `0.5634` | `112`（贴安全底边） | 无 / 极薄 | 可用安全区 **`58%`** | **启用**（钓位卡+标尺可滚，准入与取消/确认固定可见） | 几乎等比，上下零明显裁切（`< 1%`） |
| `360×640` | `0.5625` | `112`（贴安全底边） | 无 | 可用安全区 **`54%`** | **启用**（轻滚动兜底，操作区固定） | **1:1 精确比例，零裁切** |
| `430×900` | `0.4778` | `112`（固定安全底边） | 有（Cover 铺满） | 可用安全区 **`46%`** | 无需滚动，完整展开 | 左右各裁约 `7.5%`，右栈桥与小屋完整保留 |
| `390×840` (`≈951:2048`) | `0.4643` | `112`（固定安全底边） | 有（Cover 铺满） | 可用安全区 **`45%`** | 无需滚动，完整展开 | 左右各裁约 `8.7%`，建议重要地标保持在 **`u ∈ [0.15, 0.85]`** 内 |

- 全部主要按钮与浮漂热区硬下限：**`≥ 88×88` 逻辑像素**（约 `44dp` 物理点击热区）。
- 顶部 `← 返回地图` 与 `Lv/金` 胶囊严格位于 `min(safeTop - 10, capsuleBottomY - 10)` 以下，避开右上角微信胶囊区（`X: 500–720, Y: 0–108`）。

---

## 5. 生产美术资源拆解与微信分包/内存可行性方案

### 5.1 精确包体预算约束（实测基线 vs 估算增量）
- **实测基线**（B5-A `wx-v1-dev` Run 3）：主包 `2,876,096 B`（`2.74 MiB` / `4 MiB` 上限）；现有 `resources` 分包 **`3,879,517 B`（`3.70 MiB`）**，对照微信单分包 `4 MiB`（`4,194,304 B`）上限**仅余 `314,787 B`（`307.4 KB`）**！
- **硬结论**：新世界地图底图**严禁塞入主包**，且若直接塞入 `resources` 分包极易超 `4 MiB` 触发审核/构建风险！

### 5.2 资产拆解清单（可复用 vs 拟新增估算）

| 类别 | 资产项 | 建议尺寸 / 格式 | 磁盘估算 | GPU RGBA32 显存估算 | 归属建议 |
| --- | --- | --- | :---: | :---: | --- |
| **直接复用**（零增量） | `ui_home_nav_bar_v2`、`ui_home_nav_active_v2`、`icon_v2_nav_*`、`icon_v2_basket`、`ui_home_signpost_v2`、`ui_home_player_pill_v2`、`ui_home_lv_circle_v2`、`ui_home_btn_mint/gold_v2`、`prop_bobber_v2`、`gear_v2_rod/line/bait_*`、`gear_v2_admit_ok/fail`、`b4_dialog_frame`、`fish_carp/bass_v2`、`wh_v2_panel_paper` | 现有正式资产 | `0 B`（已入包） | 共享已加载图集 | 既有 `resources` |
| **拟新增 1** | 世界地图主底图（去文字右栈桥版 `worldmap_valley_base`） | `768×1366` 或 `1024×1820` **WebP（q80–85）** | `240–480 KB`（估算） | `4.0–7.1 MB`（估算） | **独立分包 `worldmap`** |
| **拟新增 2** | 浅→深水层标尺底图（`worldmap_water_ruler`） | `648×144` WebP | `18–35 KB`（估算） | `0.36 MB`（估算） | 独立分包 `worldmap` |
| **拟新增 3** | 钓具页摘要缩略图（`worldmap_thumb_pond/river`） | `160×160` WebP ×2 | `12–24 KB`（估算） | `0.20 MB`（估算） | `resources`（体积极小）或 `worldmap` |
| **合计拟新增** | — | — | **`~270–539 KB`（估算）** | **`~4.6–7.7 MB` 峰值（估算）** | — |

> 注：以上磁盘与显存均为 **开发前工程估算**，需在 B5-B 实际导入 Cocos 3.8.8 并构建 `wx-v1-dev` 后实测复核。

### 5.3 两种分包方案对比（推荐方案 2）
1. **方案 1（极限压缩塞进现有 `resources` 分包）**：仅余 `314,787 B`，即使压缩至 `~270 KB` 也几乎耗尽余量，未来一旦新增第 3 个地区或第 2 张缩略图即立刻爆包 → **不推荐**。
2. **方案 2（推荐：新增独立懒加载子包 `worldmap`）**：微信小游戏单子包上限 `4 MiB`、总包上限 `20–30 MiB`。主包与现有 `resources` 分包**零增长（仅增少量脚本代码）**，后续扩展 5～12+ 地区切片均有充裕余量。
   - **按需加载与显存回收**：首次打开 `'worldmap'` 时异步加载子包并显示暖米纸轻水波加载条；离开地图且超过闲置阈值（或触发低内存告警）时调用 `assetManager.releaseAsset` 释放大图。
   - **加载失败降级**：若子包加载失败或网络中断，降级展示暖米纸纯 UI 地区卡片（仍可浏览公开地区、触发 `ConfirmDialog` 解锁与切钓位，并提供「重试加载地图」按钮），绝不白屏卡死。
   - *注：本阶段不修改任何分包构建配置。*

---

## 6. 后续 B5-B 工程实施范围与测试建议（供下一阶段授权参考）

- **预计改动/新增文件**：
  - `apps/game-client/assets/scripts/app/ShellNavigation.ts`：新增 `'worldmap'` 路由。
  - `apps/game-client/assets/scripts/ui/MainGameShellView.ts`：注册 `WorldMapPanel`、统一 `worldmap` 高亮与底栏锚点、离页/换档/安全态清空地图草稿。
  - `apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts`：首页木牌 `BtnLocationSignpost` 改跳 `'worldmap'`。
  - `apps/game-client/assets/scripts/ui/panels/worldmap/`（新增）：`WorldMapPanel.ts`、`WorldMapLayoutSpec.ts`（纯 TS 可单测）、`RegionDetailDrawer.ts`。
  - `apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts`：精简顶部拥挤区为「当前生效 + 拟选草稿 + `世界地图 >`」摘要卡，**为 `unlockSelectedRegion()` 补齐 `ConfirmDialog` 二次确认**。
  - 正式资源（需单独正式制作导入）：去文字高精度 `worldmap_valley_base`、`worldmap_water_ruler`、缩略图及对应 `.meta`。
- **推荐专项验收测试**：
  - 无头 Node 单元测试：`WorldMapLayoutSpec` 四尺寸几何零重叠与热区 `>=88×88`、草稿状态机（携草稿往返/覆盖/放弃/离页清空/换档清零/无效钓位清洗）、`UNLOCK_REGION` 二次确认防误扣与 `commandInFlight` 防连点。
  - 四目标构建校验（尤其核实 `worldmap` 分包体积与 `resources` 余量）+ 隔离 Web 与微信开发者工具四尺寸（`320×568`、`360×640`、`430×900`、`390×840`/`951:2048`）实测。
