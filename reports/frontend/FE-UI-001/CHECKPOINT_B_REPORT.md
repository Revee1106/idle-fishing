# FE-UI-001 / CHECKPOINT-B · 核心体验实现交付报告

**本地实现状态**：`FE_UI_001_CHECKPOINT_B_LOCAL_READY / CODEX_SYNC_PENDING`  
**日期**：2026-12-13 Asia/Taipei  
**规范分支**：`dev/fe-ui-001`  
**接手固定基线（HEAD）**：`b439c981d6273366089d534bb04577ab252f96e9`（`FE-UI-001-OWNER-CHECKPOINT-B-AUTH-01`）  
**执行模型及会话**：Gemini Neon High（宿主 Model Selection：`Gemini 4 Neon (High)`，会话 `169ea1b6-a633-4257-986d-ce402b8b66d4`，任务专属额度 UNKNOWN；作为唯一 UI/UX、美术与表现层实现者执行 Checkpoint B，Codex 为唯一 Git 提交与推送者，本会话不承担独立审核职责）

---

## 1. Checkpoint B 阶段目标与达成总览

在已通过的 Checkpoint A-R1 清新治愈插画视觉工程基础上，本阶段完成核心游戏闭环页面重构与真实业务数据绑定：

| 核心域 | 目标与体验痛点关闭 | 本地完成情况 | 关键证据 |
| --- | --- | --- | --- |
| **钓鱼主页与通用壳层 / 弹窗** | 修复二次页 `SubTabStrip` 与右上角工具栏间距重叠；修复 `ConfirmDialog` 遮罩透明连乘导致弹窗卡片半透问题；强化主页满仓/待处理提醒 Banner 可点击引导与鱼获稀有度标签显示 | **已完成** | Chrome `430×900` / `360×640` / `320×568` 全尺寸零遮挡；`warehouse-batch-confirm-430x900.png` 确认弹窗 100% 不透明暖米色卡片；`fe-ui-001` B04 通过 |
| **商店（ShopPanel）** | 消除购买消耗型鱼饵后持有状态误解：消耗饵明确显示 `当前持有：N 个`，永久钓具/拟饵显示 `✓ 已拥有` / `可购买`；保留免费基础饵提示、`×1`/`×5` 购买及鱼护/鱼缸扩容入口 | **已完成** | Chrome `shop-430x900.png` -> `shop-after-buy-430x900.png` 验证购买「精制红虫饵」×5 后 `当前持有：0 个` -> `6 个`、金币 `350 -> 290`、交易回执正常显示 |
| **钓具与钓场（GearAndRegionPanel）** | 地区卡片配合池塘/河湾插画缩略图与钓位详情预览；接入真实 `UNLOCK_REGION` 解锁与 `queryAdmission()` 实时准入检查（含有效线长与缺口原因）；3 张图文装备槽卡（竿/线/饵）及应用/恢复首选鱼饵 | **已完成** | Chrome `gear-430x900.png` -> `gear-river-430x900.png` 验证解锁并切换「清溪河湾 · 河湾浅滩（近/浅）」及实时准入胶囊 `✓ 准入通过 · 需线 2.8m / 有效线长 5.0m` |
| **鱼护与满仓恢复（WarehousePanel）** | 鱼护容量进度条与扩容快捷入口；2×2 插画鱼获卡片Grid（`WhFishCard_0..3`），严格遵守 `UI-R03` 分离显示物种稀有度与重量档位（无原色/异色强合词）；单条锁定保护/出售/放入鱼缸；手动确认批量出售未锁普通原色鱼；待处理与满仓「待处理入护 / 出售待处理 / 返回垂钓」闭环 | **已完成** | Chrome `warehouse-430x900.png`、`warehouse-inspect-430x900.png`、`warehouse-batch-confirm-430x900.png`、`warehouse-after-sell-430x900.png`、`home-river-430x900.png` 完整闭环验证 `SELL_FISH` 成交并返回主页 `IDLE` |
| **工程门禁与小屏适配** | 保留 `UI-R01~04`、`GAP-01~05` 延期、`BE-010` 暂停与全部受保护边界；全量前端回归与 3 尺寸 (`430×900`、`360×640`、`320×568`) 验证 | **已完成（Layer-3 提交态验证待 Codex 同步后执行）** | `typecheck:cocos`、`apps/game-client typecheck`、8 组前端回归套件全部通过且 zero consoleErrors |

---

## 2. 实际修改与新增文件清单

经 `git status --short` 与 `git diff --stat HEAD` 核验：

### 修改文件（8 个）
1. [ConfirmDialog.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/ConfirmDialog.ts)（`32 +-`）：将根遮罩节点 `Fe002ConfirmOverlay` 改为纯 `UITransform + BlockInputEvents` 容器，背景半透遮罩拆分至同级子节点 `Fe002ConfirmScrim` 置于 `Fe002ConfirmCard` 之后，彻底修复 Cocos 3.8.8 透明连乘导致确认卡半透问题；补齐 `cardHandle.refreshArt` 与 `Tween.stopAllByTarget(this.card)`。
2. [MainGameShellView.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/MainGameShellView.ts)（`32 +-`）：修正 `SubTabStrip` 纵坐标（`Math.min(SHELL_HEIGHT / 2 - 208, this.responsiveMetrics.utilityButtonsTopY - 82)`），确保严格低于 `TopUtilityCol`；扩大二级页 `MainHeader` 背景板高度至 `184`；将 `panelHost` 纵坐标调整为首页 `-4`、带二级切换条路由（`gear`/`stats`/`collection`/`aquarium`）`-62`、其余二级页 `-32`。
3. [FishingMainPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts)（`30 +-`）：为 `PauseAlertBanner` 添加整条可点击跳转 `'warehouse'` 的 `Button` 组件；完善 `BtnGoWarehouseAlert` 在满仓/待处理暂停态的醒目提示文案（`⚠ 前往鱼护 (...)`）；在鱼获 Toast 中通过公开 `ReadApi.queryEncyclopedia({ limit: 50 })` 解析物种稀有度符号与中文称谓。
4. [GearAndRegionPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts)（`567 +-`）：重构为治愈风地区/钓位选择与装备整备页，接入 `ReadApi.queryAdmission()` 实时计算准入状态，订阅 `HealingArtLoader` 加载地区缩略图（池塘/河湾）与装备图标（`ROTATED/ROD` -> `icon_nav_home`、`LINE` -> `icon_nav_gear`、`BAIT` -> `icon_bait`），保留全部 `BtnCycle*`/`BtnUnlockRegion`/`BtnApplySelection`/`BtnGearRestoreBait` 节点名与 `getSummarySnapshot()` 字段契约，补齐 `dispose()`。
5. [ShopPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/ShopPanel.ts)（`549 +-`）：重构为「岸边渔具小铺」，包含木质店招横幅、3 项商品分类过滤（`BtnShopCatAll` / `BtnShopCatBait` / `BtnShopCatGear`）、4 个可点击商品卡（消耗品明确显示 `当前持有：N 个`，永久钓具/拟饵显示 `✓ 已拥有` / `可购买`）、`BtnPrevOffer`/`BtnNextOffer`/`BtnBuyOne`/`BtnBuyFive`/`BtnExpandWh`/`BtnExpandSlot`、免费基础饵说明卡，并保留原有节点名与 `getSummarySnapshot()` 契约。
6. [WarehousePanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts)（`866 +-`）：重构为鱼护与满仓恢复页，包含容量标题卡 + 进度条 + `BtnWhGoExpand` 快捷跳商店、满仓/待处理恢复区（`BtnPendingToWh` / `BtnPendingSell` / `BtnWhResumeFishing`）、筛选/排序行、2×2 插画鱼获卡网格（`WhFishCard_0..3`，通过 `queryEncyclopedia()` 严格分离展示物种稀有度与重量档位标签）、`STALE_REVISION` 分页游标重置、详情/锁定/单条出售/放入鱼缸、以及带 `ConfirmDialog` 手动确认的普通未锁原色鱼批量出售闭环。
7. [run-fe-ui-001-tests.mjs](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs)（`15 +-`）：将新增 Checkpoint B 测试编译并纳入 `fe-ui-001` 正式执行列表。
8. [tsconfig.json](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/tsconfig.json)（`1 +`）：将 `fe-ui-001-checkpoint-b.test.ts` 纳入编译范围。

### 新增文件（2 个）
1. [fe-ui-001-checkpoint-b.test.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/fe-ui-001-checkpoint-b.test.ts)：新增 B01~B04 定向断言测试，覆盖商店消耗饵/永久装备分离提示、钓具/地区实时 `queryAdmission()` 调用与禁止本地重算、鱼护 `UI-R03` 分离与手动批量出售确认、壳层 `SubTabStrip` 安全间距与隔离标记检查。
2. [CHECKPOINT_B_REPORT.md](file:///E:/idle-fishing-fe-ui-001/reports/frontend/FE-UI-001/CHECKPOINT_B_REPORT.md)：本交付报告。

---

## 3. 与已批准 UI-001 设计稿的对齐与工程边界说明

1. **严格保留的业务与历史契约**：
   - `UI-R01`：停止按钮严格使用「停止垂钓」，不使用「点击暂停」。
   - `UI-R02`：零 `PlannedFish` / `FightPlan` / 隐藏未结算结果泄漏；所有状态与准入判断严格源自 `ReadApi` 与 `CommandReply`。
   - `UI-R03`：鱼护/图鉴列表及卡片严格区分 **物种稀有度**（普通/少见/稀有/珍奇/传说）与 **重量/体型档位**（小型/标准/大型/特大/奖杯/巨物）以及 **色型/变异标记**，未自行造出混合标签。
   - `UI-R04`：三代表尺寸（`430×900`、`360×640`、`320×568`）保持顶部信息胶囊与微信右上胶囊区退让，所有控件完整可触达。
   - 保留 `FE-002` / `FE-003` 全量可点击节点名称与 `getSummarySnapshot()` 键结构，确保既有自动化回归零破坏。
2. **明确延期的结构差距（`GAP-01 ~ GAP-05`）**：
   - 仍延续既定授权策略：本轮不新增通用多选后端批卖协议、不改动商店只读展示结构、不突破现有扩容档位/钓具属性只读上限、不接入 `BE-010` 或广告能力。
   - 鱼获卡片在鱼种独立矢量插画拆分尚处于通用规格阶段前，使用 `ui_pill_frosted` 卡片底板 + 清晰物种档案图文 + 稀有度/档位徽章呈现；通用 4 条鱼插画资产继续留作后续表现层细化（属于视觉迭代自由度，不阻塞业务闭环）。

---

## 4. 构建、隔离审计与多尺寸 Chrome E2E 实测结果

### 4.1 外部隔离目录本地 Cocos 构建（不修改仓库 `build-cocos.mjs` 与 repo `build/`）
通过外置脚本 `E:\idle-fishing-fe-ui-001-evidence\b-local-build\run-local-build.mjs` 在最后一次代码修改后对三目标执行完整 staging 构建（产物位于外部 `E:\idle-fishing-fe-ui-001-evidence\b-local-build\build\`）：

| 目标平台 | Cocos 退出码 | 耗时 (ms) | staged 文件数 | 隔离审计 (`audit-build-isolation.mjs`) | 包体文件数 / 总字节 / Digest (SHA-256) |
| --- | --- | --- | --- | --- | --- |
| `web-mobile-fe003-dev` | `36` | `83538` | `345` | **PASS** | `143` files / `4,023,733 B` / `d9e0c5d01fd64123ffc51d9940b74c39bcd102c659e43663db6ec1b8ef991f15` |
| `web-mobile` | `36` | `76799` | `343` | **PASS** | `143` files / `4,001,950 B` / `2954eff1c501caf9acb0704539397da4ea6b9d7487f1a5dd078d2b5c8ad68f74` |
| `wechatgame` | `36` | `78857` | `349` | **PASS** | `155` files / `3,913,898 B` / `991888bc25338efcb831ef316a8eb2efc2d103785f6440c6ea75b3f4bbe2d072` |

- `verify-wechat-build.mjs`：**PASS（10/10 项全通过）**，`mainKB = 3819.63`（< `4096 KB` 上限），`subpackageKB = 2.54`。

### 4.2 三尺寸 Chrome 实机运行端到端验证
由 `E:\idle-fishing-fe-ui-001-evidence\b-local-build\verify-chrome-b.mjs` 对上述最新 `web-mobile-fe003-dev` 产物执行无头 Chrome 真机点击回归，完整结果保存于 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-b\chrome-b-report.json`：

- **控制台报错**：`consoleErrors = []`（全流程 0 报错）。
- **`430×900` 完整业务与视觉闭环**：
  - 商店 (`ShopPanel`)：`ShopOfferTitle_0 = "▶ 精制红虫饵"`，购买 ×5 后 `ShopOfferStock_0` 从 `"当前持有：0 个"` 变为 `"当前持有：6 个"`，`ShopReceiptLabel = "✓ 交易完成（金币变动 -50）"`，`ShopBannerMeta` 从 `"350 金 · 鱼护 2/8"` 更新为 `"290 金 · 鱼护 2/8"`。
  - 钓具与钓场 (`GearAndRegionPanel`)：解锁并切换「清溪河湾」后，`GearRegionTitle = "清溪河湾"`，`GearAdmissionTitle = "✓ 准入通过 · 需线 2.8m / 有效线长 5.0m"`，`GearSummaryLive` 准确显示生效钓位、装备与已解锁地区 `2/2`。
  - 鱼护与确认弹窗 (`WarehousePanel` + `ConfirmDialog`)：`WhCapacityLabel = "鱼护 2/8 · 初始鱼护（8格）"`，第一张鱼卡 `WhFishRarity_0 = "● 普通"`、`WhFishName_0 = "▶ 池塘鲤鱼"`、`WhFishGrade_0 = "110g · 大型"`、`WhFishStatus_0 = "可出售"`（严格体现 `UI-R03` 分离）；点击详情与批量出售确认弹窗均呈现 100% 不透明暖米色卡片（已目视核对 `warehouse-inspect-430x900.png`、`warehouse-batch-confirm-430x900.png`）；执行批量出售后金币更新为 `292`、鱼护清空为 `0/8`；点击「返回垂钓」回到主页河湾场景（`phase = "IDLE"`, `canStart = true`）。
- **`360×640` 与 `320×568` 窄屏路由与适配检查**：
  - `360×640`：`routeRoundTrip = "PASS"`，`finalHome.warehouseCount = 0`（已人工检查 `warehouse-360x640.png`、`gear-360x640.png`、`shop-360x640.png`，无重叠/截断/遮挡）。
  - `320×568`：`routeRoundTrip = "PASS"`，`finalHome.warehouseCount = 0`（已人工检查 `warehouse-320x568.png`、`gear-320x568.png`、`shop-320x568.png`，小屏可读性与底部导航触区完整）。
- **视觉截图目录**：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-b\`（包含 `shop-430x900.png`、`shop-after-buy-430x900.png`、`gear-430x900.png`、`gear-river-430x900.png`、`warehouse-430x900.png`、`warehouse-inspect-430x900.png`、`warehouse-batch-confirm-430x900.png`、`warehouse-after-sell-430x900.png`、`home-river-430x900.png` 及 `360×640` / `320×568` 全套截图）。

---

## 5. 最终类型检查与自动化测试结果

以下检查均在 **全部源码修改完成后** 执行（运行 `fe-002*`/`fe-003*` 时按规范挂载 `tests/frontend/fe-003-r3/redirect-legacy-reports.cjs` 并将历史报告重定向至 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-b\legacy-reports`，确保不污染仓库既有 `reports/`）：

| 检查 / 测试套件 | 结果 | 明细 (pass / fail / skipped) |
| --- | --- | --- |
| `npm run typecheck:cocos` | **PASS** | exit `0`（含 `build:contracts`、`game-core`、`emit-cocos-mjs`、`tsconfig.cocos-consumer.json`） |
| `npm --prefix apps/game-client run typecheck` | **PASS** | exit `0`（`prepare-cc-declarations` + `tsc --noEmit`） |
| `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | **PASS** | `11 / 0 / 0`（2 suites：Checkpoint A `7/7` + Checkpoint B `4/4`） |
| `node tests/frontend/fe-000/run-node-tests.mjs` | **PASS** | `36 / 0 / 0`（`todo=0, containerFail=0, procErr=0`） |
| `node tests/frontend/fe-001/run-fe001-tests.mjs` | **PASS** | `32 / 0 / 0`（9 suites） |
| `node tests/frontend/fe-002/run-fe002-tests.mjs` | **PASS** | `19 / 0 / 0`（3 suites） |
| `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | **PASS** | `11 / 0 / 0`（2 suites） |
| `node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | **PASS** | `3 / 0 / 0` |
| `node tests/frontend/fe-003/run-fe003-tests.mjs` | **PASS** | `6 / 0 / 0`（2 suites） |
| `node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs` | **PASS** | `13 / 0 / 0`（3 suites） |

---

## 6. 未完成事项与 `NOT_RUN` 清单

1. **`NOT_RUN`（需由 Codex 在干净提交后执行）**：
   - `apps/game-client/scripts/build-cocos.mjs` 在干净工作树提交后的正式执行与 `verify-build-artifacts.mjs`（Layer-3 产物可信来源校验）。
   - `fe-002-r2`、`fe-002-r3`、`fe-002-r4` 跨目标真实 Chrome 验收（依赖仓库内 `apps/game-client/build/web-mobile` 构建产物）。
   - 微信开发者工具模拟器 / 微信真机实测（包含真实微信右上胶囊坐标与文件系统真机路径验证）。
2. **后续阶段（未在本轮提前启动）**：
   - **Checkpoint C（成长、收藏、简报与次级闭环页面）**：`GrowthStatsPanel.ts`、`EncyclopediaPanel.ts`、`AquariumPanel.ts`、`OfflineSummaryModal.ts`、`IdlePolicyPanel.ts`、`AccountDataPanel.ts` 等的治愈插画重构与交互打磨。
   - **Checkpoint D**：终审前全面自测、跨尺寸回归与正式交付封板。

---

## 7. 受保护范围核验

已通过 `git -C E:\idle-fishing-fe-ui-001 diff --name-only HEAD -- ...` 验证以下受保护路径 diff 为空（**0 修改**）：
- `packages/**`、`config/**`、`docs/**`、`apps/simulator/**`、`tests/backend/**`、`tests/integration/**`、`tests/fixtures/**`
- `apps/game-client/scripts/**`（含 `build-cocos.mjs`，Checkpoint B 期间零修改）
- `apps/game-client/assets/resources/**`（原有 39 张 PNG 与 `.meta` 零修改）
- `apps/game-client/assets/scripts/app/FormalAppController.ts`、`FormalGameBootEntry.ts`、`DevConfigFixture.ts`、`Fe003DevBootEntry.ts`、`apps/game-client/assets/scripts/platform/**`
- `package.json`、`package-lock.json`
- 历史报告及基线：`reports/frontend/FE-000..FE-003`、`reports/frontend/FE-UI-001/TASK.md`、`EVENTS.md`、`CHECKPOINT_A_REPORT.md`、`CHECKPOINT_A_VERIFICATION.md`、`CHECKPOINT_A_R1_TASK.md`、`CHECKPOINT_A_R1_REPORT.md`

本轮未执行任何 `git commit`、`git push`、`git merge` 或 `git tag`，工作区交由 Codex 原样收件、构建、复测与远端同步。
