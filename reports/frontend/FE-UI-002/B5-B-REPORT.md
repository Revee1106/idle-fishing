# FE-UI-002-B5-B-R1 交付报告（脱敏版 · 含 AUTH-06 补证与勘误）

- **状态**：`FE_UI_002_B5_B_R1_WX_SUPPLEMENT_SUBMITTED_FOR_REVIEW`（按 `B5-B-R1-AUTH-06` 完成三项最小补证与勘误，交付即停，等待主控直接从 GitHub 独立复核；保留前批 `081e635d` 自报历史；未提交 `DELIVERY`）
- **规范分支**：`dev/fe-ui-002`
- **固定工程候选**：`4b01e3f91435a33a5d145a1eedfabae4c8b713c3`
- **B5-A 对比基线**：`b0c2113af2bf3e2b98bad3f39fecf6b252dc7bcc`
- **最近核验 `origin/main` HEAD**：`31850e73e5aaf4b78db70b89719fcd014aa9a53f`
- **授权链**：`B5-B-R1-AUTH-04`（`902cfdbd`）→ `B5-B-R1-AUTH-05`（`2421e12b`）→ `081e635d`（前批微信交证）→ **`B5-B-R1-AUTH-06`（`5439b35bac6b3bb936fd4014a78c4fd2d238a600`，唯一父 `081e635d953386bcfc920cf21f5e320aafd40cc0`）**
- **综合独立审核**：`UNASSIGNED`（主控复核与执行者自检均不代替正式综合独立审核）
- **边界声明**：本报告及 `evidence/b5-b/` 仅含脱敏汇总与已校验 PNG 截图；未提交 AppID、私有配置、原始 `debug.log`、个人路径、用户名、原始存档、工作副本或构建包；未修改游戏源码/测试/美术/构建链/`TASK.md`；未修改或删除前批 `evidence/b5-b/{web,wx}/` 任何旧文件；未启动综合独审、冻结、合并、tag、真机调试、微信上传、分发、发布或 `BE-010`。

---

## 0. AUTH-06 补证与勘误索引（优先审阅）

| 补证项 | 结论 | 核心脱敏证据 | 残余缺口 / 诚实表述 |
| --- | --- | --- | --- |
| **补证 1｜关键操作连续性与回执** | `PASS`（`seq=1..10` 单世代连续） | `evidence/b5-b/auth06/auth06-wx-key-ops-continuity.json` 及 15 张 `390×844` 实拍图 | 同一 `390×844` 内存档 `0196af82-66a1-4cc2-b218-38286ed5fed7`（`generation=1`, `epoch=4ac07f04-3732-4512-aba0-6d29c77944ce`）：自然垂钓至 `8/8 Lv.5 400金` → `seq=2` 锁定 `160g 金色异色` (`:fish:8`) → `seq=3 SELL_FISH` (`rev=214→216`, `+98金`, 4 条异色全留) → `seq=4/5/6 BUY` (`-10/-60/-80`, `348金`) → 取消解锁成对 PNG 字节一致 (`dbfdd4cb...`, `332,942 B`, `nextSeq=7` 未变) → `seq=7 UNLOCK_REGION` (`rev=2108→2110`, `-50`, 仍留 `region.pond` 未自动切区) → `seq=8 CHANGE_REGION` (`rev=2133→2135`, 手动切至 `region.river`) → 未拥有 `bait.reusable` 草稿禁用应用（`去调整装备`）→ `seq=9 SELL_FISH` (`rev=2625→2627`, `+83`, 腾仓) → 有效草稿 (`rod.plus+line.plus+bait.consumable`) 不发命令 → `seq=10 CHANGE_SELECTION` (`rev=2775→2777`, 权威切换生效) → 再钓消耗 `bait.consumable` `6→4` 并满仓至 `Lv.7 / 8/8`。**诚实缺口**：`seq=1`、`seq=2` 的中间 `expectedRevision/reply.revision` 在挂载 `05b` 采集前已被后续命令覆盖，不予编造；前批 AUTH-05 取消前 PNG 原件缺失属不可恢复历史项，已由本轮成对指纹替代。 |
| **补证 2｜四档双入口触控与视口指标** | `PASS`（`92/92` 实点，`4/4` 钓具返回字节一致） | `evidence/b5-b/auth06/auth06-wx-4preset-dual-entry-touch.json`、`wx_360x640_gear.png`、`wx_360x640_worldmap_from_gear.png` 及四档 `before/after` 成对图 | 逐档采集 `wx.getWindowInfo()`、`wx.getMenuButtonBoundingClientRect()`、`cc.view`/`canvas`/`sys.getSafeAreaRect()` 与 `capturedSize`：`320×568` (DPR 2, `342×608`)、`360×640` (DPR 2, `389×691`)、`430×900` (DPR 2, `382×799`)、`390×844` (DPR 3, `362×785`, `safeArea.top=47`, `bottom=810`, 手势底距 `34px`, 胶囊 `44..76`)。每档实点 23 次（首页中心/左缘/右缘/下扩热区/间隙/Lv 细缝/相邻头像胶囊，钓具中心/左缘/右缘/上扩/下扩热区/左侧空隙/相邻子页签），全 `92/92 PASS` 且 `nextSeq=1→1` 零误发，四档钓具返回 PNG 均逐字节一致。`390×844` 对 `390×840` 预设差异仍标 `EVIDENCE_GAP`，真机 `NOT_RUN`。 |
| **补证 3｜`fishTotal=err` 与报告勘误** | `PASS`（未改源码） | `evidence/b5-b/auth06/auth06-fishtotal-err-erratum.json`、`auth06-site-and-budget-audit.json` | 1. **`fishTotal=err` 勘误**：撤销前批“启动日志格式化时序”归因；静态证实 `DevConfigFixture.ts:286` `maxPageSize=50`、`pagination.ts:187` 拦截超限、`WxV1DevBootEntry.ts` L147/277/338 传 `limit=200`；微信运行时实测 `limit=200` 与 `limit=51` 均返回 `INVALID_ARGUMENT: limit exceeds maxPageSize`，`limit=50` 正常返回，影响仅限开发诊断/日志/journal `fishCount: null`/`getDiagnostics().fishList: null`，玩家 UI 查询（`limit<=50`）不受影响。2. **`debug.log` 覆盖勘误**：最后记录 `0102/213052.951 +08:00`（`13:30:52.951Z`）早于 `T3`（`13:34:27.624Z`），`27,727/27,727` 行均为同一 Chromium asar `WARNING` 模板、`0` 行小游戏 JS 控制台日志，不能以此证明实测窗口零控制台错误。3. **时间预算勘误**：撤销“仅 `22.4` 分钟/尚余 `67.6` 分钟”表述，见 §1 完整累计账单。 |
| **前后完整性审计** | `PASS` | `auth06-site-and-budget-audit.json`（`PRE-AUTH06` & `POST-AUTH06`） | 原包 `598/598` (`7,084,268 B`) 未变；工作副本 `600/600` 与 `T3-POST` 完全一致，`597/597` 代码资源全程 `0/0/0`，`project.config.json`/`project.private.config.json`/`debug.log` 均字节未变。 |

---

## 1. 执行分工、锁定工具链与时间预算

- **执行者变更链**：
  - 工程整改、类型与 10 组自动化、四目标构建及 Web `r1/r2` 与 `AUTH-03` 补证：原 OpenCode Pirten 单助手（已交证暂停并解除写入权）。
  - 微信 `T1 → 隔离副本 → T2 → SITE_CHECK → T3 → 模拟器验收 → T3-POST → Git 脱敏交付`：Antigravity 单助手 Gemini Neon High（`ROLE-B5-B-03 / HANDOFF-B5-B-14 / B5-B-R1-AUTH-05`，负责人已核实选型，额度可用，精确余额 `UNKNOWN`，未套用 Pirten 专属规则）。
- **锁定工具链与运行环境**：
  - 构建与校验：Node.js `v24.20.0`、npm `11.19.0`、TypeScript `5.9.3`、Cocos Creator `3.8.8`。
  - 仓外脚本环境（AUTH-04 / AUTH-05）：Node.js `v26.15.1`（纯 ESM 脚本），Python `3.13`（仅使用标准库 `zlib`/`struct`/`ctypes`，无第三方依赖，截图内存级脱敏后再落盘 PNG）。
  - 微信开发者工具：`2.02.2612242 [win32-x64]`，基础库 `3.18.3`（`2026.12.30 19:28:54`）。
- **时间与预算核算（`B5-B-R1-AUTH-04 / 05 / 06` 勘误后累计账单）**：
  - 微信主动操作累计上限：`90 分钟`；独立正式探针 `0` 次。
  - **勘误**：前批 AUTH-05 报告所列 `22.4 分钟` 仅覆盖 `T3 → T3-POST` 窗口，不能据此直接推定“尚余 67.6 分钟”。完整已计时明细如下（详见 `evidence/b5-b/auth06/auth06-site-and-budget-audit.json`）：
    - `AUTH-04` 脚本窗口：`2027-01-02T11:30:29.696Z → 11:31:07.836Z`（墙钟跨度 `38.1 秒`，内含脚本计算约 `8.4 秒`；脚本之外未埋点人工准备时间标 `UNKNOWN`，不按 `0` 处理）。
    - `AUTH-05 SITE_CHECK`：`13:29:34.981Z → 13:29:37.449Z`（约 `0.04 分钟`）。
    - `AUTH-05` 负责人等待打开项目窗口（**单列，不计入主动预算**）：`13:29:46.019Z → 13:31:12Z`（约 `86 秒`）。
    - `AUTH-05` 开窗后 `T3` 前准备：`13:31:12Z → 13:34:27.624Z`（约 `3.26 分钟`）。
    - `AUTH-05 T3 → 模拟器验收 → T3-POST`：`13:34:27.624Z → 13:56:49.834Z`（约 `22.37 分钟`）。
    - `AUTH-05 T3-POST` 后打包汇总：`13:56:49.834Z → 13:58:09.100Z`（约 `1.32 分钟`）。
    - **`AUTH-06` 主动补证**：`14:32:25.640Z → 15:11:32.093Z`（约 `39.11 分钟`）。
    - **已计时主动累计**：约 **`66.7 分钟` / `90 分钟` 上限**（未计入未埋点之 AUTH-04 人工准备时间 `UNKNOWN`）。
  - 项目侧固定技术尝试次数上限：按 `B5-B-R1-AUTH-04 / 05 / 06` 已解除（保留全部失败与纠错记录）。

---

## 2. 验收矩阵总览（`B5-B-01`～`B5-B-08`）

| 编号 | 自动化/工程 | 隔离 Web（r2 + AUTH-03） | 微信模拟器（`2.02.2612242`） | 真机 | 核心结论与关键证据 |
| --- | --- | --- | --- | --- | --- |
| `B5-B-01` 路由与双入口 | `PASS` | `PASS` | `PASS`（AUTH-06 `92/92` 实点） | `NOT_RUN` | 首页路牌与钓具摘要均进入同一世界地图；返回来源分别为 `← 返回垂钓` / `← 返回钓具` 并保持对应高亮；底栏 5 键顺序与锚点不变。AUTH-06 在四档（`320×568`、`360×640`、`430×900`、`390×844`）补齐 `92/92` 次双入口中心/左右边缘/上下扩热区/间隙/相邻控件实点（全 `nextSeq=1→1` 零误发），4 档钓具返回 PNG 均逐字节一致，并补拍 `wx_360x640_gear.png` 与 `wx_360x640_worldmap_from_gear.png`。 |
| `B5-B-02` 公开边界与美术 | `PASS` | `PASS` | `PASS` | `NOT_RUN` | 全 4 预设渲染完整 5 区连续水系（山谷/湖泊/河湾/鱼塘/海岸）；仅展示 2 处公开地标（`静水鱼塘`、`清溪河湾`），隐藏地区 `幽渊秘境` 零露牌/热区/计数/锁。 |
| `B5-B-03` 详情与准入 | `PASS` | `PASS` | `PASS` | `NOT_RUN` | `静水鱼塘` 岸边 `3m/4m/5.0m` 显示 `准入通过`；深区 `6m/6m/8.5m` 在基础竿线下明确提示抛距/水深/线长不足并显示橙色 `去换装 >`；滚动可见 `可见鱼种线索 (2 种)`。 |
| `B5-B-04` 解锁流程 | `PASS` | `PASS` | `PASS`（AUTH-06 含回执及成对哈希） | `NOT_RUN` | AUTH-06 在单世代内存档 `0196af82` 上补齐：解锁确认弹窗取消前后 PNG 逐字节一致（`dbfdd4cb...`, `332,942 B`）、`nextSeq=7` 与 `lastCommand=seq=6` 不变、零扣款、未解锁；确认解锁发 `seq=7 UNLOCK_REGION`（`rev=2108→2110`, `-50金` `348→298`），`region.pond` 保持激活未自动切区；随后手动 `seq=8 CHANGE_REGION`（`rev=2133→2135`）切至 `region.river`。前批 `081e635d` 取消前 PNG 原件缺失属不可恢复历史项，已由本轮成对指纹替代。 |
| `B5-B-05` 换装与应用 | `PASS` | `PASS` | `PASS`（AUTH-06 含权威生效与再钓） | `NOT_RUN` | AUTH-06 实测：未拥有 `bait.reusable` 草稿禁用应用 CTA（`去调整装备`, `nextSeq=9` 未变）；切换有效已拥有草稿 `rod.plus + line.plus + bait.consumable`（`[待应用]`, `nextSeq=10` 未变）后点击应用，回执 `seq=10 CHANGE_SELECTION`（`rev=2775→2777`, `ok=true`），权威 `fishing.selection` 即刻更新并再钓消耗 `bait.consumable` `6→4`。 |
| `B5-B-06` 安全与相邻路径 | `PASS` | `PASS` | `PASS`（AUTH-06 单世代补证；`seq=1/2` 回执 `EVIDENCE_GAP`） | `NOT_RUN` | AUTH-06 单世代 `0196af82`（`gen=1, epoch=4ac07f04`）实测：自然首钓至 `8/8` 满仓停钓 → `seq=2` 锁定 `160g 金色异色` (`:fish:8`) → `seq=3 SELL_FISH`（`rev=214→216`, `+98金`, 4 条异色全留）→ 购入装备 → 取消/确认解锁 → 手动切区 → 换装生效 → 再钓满仓至 `Lv.7`。另保留 AUTH-05 `360×640` 删档二次确认取消证据（`136,231 B`）。`seq=1/2` 中间回执字段未及落盘，如实标缺口不编造。 |
| `B5-B-07` 布局与触控 | `PASS` | `PASS` | `PASS`（预设差异 `EVIDENCE_GAP`） | `NOT_RUN` | 覆盖 `320×568` (DPR 2)、`360×640` (DPR 2)、`430×900` (DPR 2)、`390×844` (DPR 3)；AUTH-06 补齐逐档 `windowInfo`、渲染像素、截图尺寸、`safeArea`、胶囊与手势来源（`390×844` 含 `top=47`, `bottom=810`, 底距 `34px`）及双入口 `92/92` 实点。`BtnLocationSignpost` `336×90` 与 `BtnCycleRegion` `146×92` 均 `>=88×88` 设计 px。注：无精确 `390×840` 内置预设，沿用 `390×844`（`0.4621` vs `0.4644`）。 |
| `B5-B-08` 工程与包体 | `PASS` | `PASS` | `PASS`（`T1～T3-POST`） | `NOT_RUN` | `tsc`（列出 `280` 文件）与 `10` 组自动化 `102/102 PASS`；四目标全量构建与来源校验 `PASS`；微信原包 `598/598` 与副本 `597/597` 代码资源全程 `0/0/0`；正式 `wechatgame` `resources` 分包余量 `47,751 B`。 |

---

## 3. 类型检查、自动化测试与四目标构建对账

### 3.1 正式类型检查与 10 组自动化（`test-r2`，候选 `4b01e3f9`）

详见 `evidence/b5-b/wx/four-targets-continuity.json`（汇总自 `test-r2/logs/stage3-checks-summary.json`）。

| 检查项 | 退出码 | 用例统计 |
| --- | ---: | --- |
| `01-tsc-typecheck-r4`（真实 `cc.d.ts`） | `0` | 列出 `280` 文件，零错误 |
| `02-suite-b5-b` | `0` | `12 pass / 0 fail` |
| `03-suite-b5-a` | `0` | `5 pass / 0 fail` |
| `04-suite-b4-r1` | `0` | `7 pass / 0 fail` |
| `05-suite-fe-ui-001` | `0` | `33 pass / 0 fail` |
| `06-suite-fe-ui-002` | `0` | `3 pass / 0 fail` |
| `07-suite-b1` | `0` | `5 pass / 0 fail` |
| `08-suite-b2` | `0` | `9 pass / 0 fail` |
| `09-suite-b3` | `0` | `15 pass / 0 fail` |
| `10-suite-b4` | `0` | `7 pass / 0 fail` |
| `11-suite-fe-003` | `0` | `6 pass / 0 fail` |
| **合计** | 全 `0` | **10 组 `102 pass / 0 fail`** |

### 3.2 四目标产物与包体预算

| 目标 | 文件数 | 总字节 | `bundleDigestSha256` | 来源记录 SHA-256 | 构建/校验 |
| --- | ---: | ---: | --- | --- | --- |
| `wx-v1-dev`（`run-20270101102339-dd9568`） | `598` | `7,084,268` | `82efce0ee4829c944d959f7265e2b7616779de5a1a0c7594e5db50ae27cfb0ea` | `fbaf9c2f887a3f857ebbe7ae129d7f206a93de23283c7356f3f0646b9a8b6dc8` | `PASS`（`isFormalTarget=false`） |
| `web-mobile-fe003-dev` | `593` | `7,163,331` | `e3d97da7ac1094c129b5e4b6f161dc41a6026d6abf6cfaff66ad2416dca626f4` | `8c016ac538c29fb97722a3580a222d81cc4219764ef1154ccd889c96a8d3007b` | `PASS`（`isFormalTarget=false`） |
| `web-mobile` | `593` | `7,141,560` | `ccd9563122913d2ec1a1d15f2fe3980362f09d1e59fe7a3dec051630bfc922c9` | `8572df0303c0259011e772490ebccd295e50d8776b8b2a9dd8cc08040e21e8ad` | `PASS`（`isFormalTarget=true`） |
| `wechatgame` | `605` | `7,073,142` | `eafa809d6bfc36a3887277c92a4ba9b22e05ccd7557d6f9fdaf2447f1021d993` | `77a86e84cfd9900a17cc29caec7b44f7d0c7f8832d7c1f2d59ceb60c0d8ee8dc` | `PASS`（`isFormalTarget=true`） |

- **正式 `wechatgame` 分包与较 B5-A（`b0c2113a`）差值**：
  - `main`：`24` 文件 / `2,923,992 B`（4 MiB 余 `1,270,312 B`，较 B5-A `+61,611 B`）。
  - `resources`：`574` 文件 / `4,146,553 B`（4 MiB 余 **`47,751 B`**，较 B5-A `+267,036 B`）。
  - `spike-pack`：`7` 文件 / `2,597 B`（4 MiB 余 `4,191,707 B`，较 B5-A `+0 B`）。
  - 总量：`605` 文件 / `7,073,142 B`（较 B5-A `+328,647 B`；20 MiB 余 `13,898,378 B`）。
  - 最大新增资源：`resources/ui/worldmap/worldmap_valley_base.png`（`250,192 B`），其次 `worldmap_water_ruler.png`（`14,942 B`）。

---

## 4. 平台验收详情

### 4.1 隔离 Web（`web-r1` 失败保留、`web-r2` PASS、`AUTH-03` 补证 r3 PASS）

- `web-r1`（FAIL 保留）：见 `evidence/b5-b/web/web-r1-fail-summary.json`（原报告 `06cf025f...`）。
- `web-r2`（PASS）：见 `evidence/b5-b/web/web-r2-pass-summary.json`（原报告 `d9bc6dd8...`，含 14 张 PNG）；首屏 `3,602 ms`、快速切换 20 次 `709 ms`、卸载 `19 ms`、`consoleErrors=0`、`runtimeExceptions=0`、`httpErrorResponses=0`。
- `AUTH-03` 触摸补证 r3（PASS）：见 `evidence/b5-b/web/auth03-touch-supplement-r3-summary.json`（原报告 `33e2b724...`，含 6 张 PNG）；四视口各 40 条 CDP 真实触摸事件链全通过，保留 v1/r2 失败记录。

### 4.2 微信开发者工具 `T1 → Pre-config → T2 → SITE_CHECK → T3 → T3-POST`

详见 `evidence/b5-b/wx/t1-to-t3post-summary.json`：

| 阶段 | 文件数 | 总字节 | 摘要 / 关键结果 | 原始报告 SHA-256 |
| --- | ---: | ---: | --- | --- |
| T1 原包 | `598` | `7,084,268` | `82efce0e...cfb0ea`（与 `build-record.json` 598/598 全同） | `0504017e...e4c8` |
| 配置前副本 | `598` | `7,084,268` | `82efce0e...cfb0ea`（与 T1 598/598 全同） | `4a2ee9b8...6753` |
| 授权 AppID 注入 | 仅 1 文件 | `+6 B` | `463 → 469 B`；仅顶层 `$.appid` 变更，前 `236 B` / 后 `215 B` 逐字节未改；`<REDACTED_APPID>`（len `18`，`^wx[0-9a-f]{16}$`，`sha256=911da505...3bcc`） | `9fb88bb9...760a` |
| T2 独立复核 | `598` | `7,084,274` | `c0ffd3c5...bf04d`（原包 598/598 未变，副本 597 项全同，泄露扫描 `0`） | `7f2b2ec1...c679` |
| `SITE_CHECK` | `600` | `10,683,907` | `582e0a5e...5d3f`（AUTH-04 `26/26`；`597/597` 代码资源 `0/0/0`；新增 `project.private.config.json` `664 B`、`debug.log` `3,598,144 B`、`project.config.json` 写回 `1,294 B`） | `58fbd856...45c1` |
| `T3` | `600` | `11,965,715` | `a645a82d...5678`（`597/597` 代码资源 `0/0/0`；`debug.log` `4,879,952 B`、`27,727/27,727` 合法日志、`gameErrs=0`、`wxIdHits=0`） | `f63e1278...5d28` |
| `T3-POST` | `600` | `11,965,715` | `a645a82d...5678`（与 `T3` 逐文件完全一致，`597/597` 代码资源 `0/0/0`，`gameErrs=0`、`wxIdHits=0`） | `52cf4aa8...6a90` |

### 4.3 微信模拟器开发档自然/操作收支流水（`390×844`，隔离内存域）

详见 `evidence/b5-b/wx/wx-simulator-acceptance-summary.json`（含 `29` 张已目检脱敏截图清单）：
- **初始基线**：`Lv.1` / `300 金` / 鱼护 `0/8` / 精制红虫饵 `0`。
- **自然收益**：垂钓首获 `池塘鲤鱼 172g`（`新纪录!`、`金色异色`）及后续至满仓，升至 `Lv.5`，金币自然增长 **`+100 金`**（`300 → 400 金`），升级奖励精制红虫饵 **`+5`**（`0 → 5`），达 `8/8` 自动触发 `仓库已满 (策略: 停止作钓)`。
- **保护与批售（操作收入）**：锁定 `170g 金色异色` → `全选普通鱼` 自动选中 `6` 条普通未锁定鱼 → 弹窗确认 **`+147 金`**（`400 → 547 金`，鱼护 `8/8 → 2/8`，两尾异色鱼均保留）。
- **商店购买（操作支出）**：`高强编织线` **`-60 金`**（`547 → 487`）、`进阶碳素竿` **`-80 金`**（`487 → 407`）、`精制红虫饵 ×1` **`-10 金`**（`407 → 397`，饵 `5 → 6`）。
- **解锁与切区（操作支出）**：`清溪河湾` 确认弹窗取消 **`0 金`**（`397`，PNG 逐字节一致 `335,454 B`）→ 确认解锁 **`-50 金`**（`397 → 347`，徽章变 `已解锁`，未自动切区）→ 手动确认前往 `清溪河湾 · 河湾浅滩` → 首页路牌更新，继续自然垂钓至 `Lv.6 / 347 金 / 8/8`。
- **删档保护**：`360×640` 简报页触发删档二次确认（展示隔离域 `wxv1dev.b524bd8c-...`）→ 点击 `取消删除`，状态不变（`136,231 B` 逐字节一致）。

---

## 5. 保留缺口、偏差与历史问题

1. **时序偏差（`OWNER-B5-B-R1-OPEN-01`）**：负责人在主控正式放行 T3 前曾打开工作副本（无其他操作），已由 `AUTH-05` 如实登记并保留，不追溯授权。
2. **进程初查勘误（`HANDOFF-B5-B-14`）**：先前 `HANDOFF-B5-B-14` 初查因表格输出缓冲漏列常驻 `opencode` 2、`opencode-pty` 1 及桌面微信 `WeChatAppEx` 10；现场始终无并行写入，亦未触碰上述进程。
3. **微信预设比例缺口（`EVIDENCE_GAP`）**：开发者工具无内置 `390×840` 预设，使用 `iPhone 12/13 (Pro)`（`390×844`，DPR 3），比例 `0.4621` 对照目标 `951:2048 = 0.4644`。真机调试尚未授权（`NOT_RUN`）。
4. **`fishTotal=err` 与 `debug.log` 覆盖勘误（AUTH-06 实证，未改源码）**：
   - **`fishTotal=err` 根因**：撤销前批 AUTH-05 “启动日志格式化时序”表述。静态核实 `DevConfigFixture.ts:286` 设 `inventory.maxPageSize=50`、`pagination.ts:187` 拦截超限、`FormalAppController.ts:2069` 透传、`WxV1DevBootEntry.ts` L147/277/338 调用 `queryFish({ limit: 200 })`。微信运行时只读复核证实 `limit=200` 与 `limit=51` 均返回 `{ ok: false, error: { code: 'INVALID_ARGUMENT', detail: 'limit exceeds maxPageSize' } }`，`limit=50` 正常返回，仅影响显式开发入口诊断（日志 `fishTotal=err`、journal `fishCount: null`、`getDiagnostics().fishList: null`），不影响玩家 UI 查询（`FishingMainPanel`/`WarehousePanel`/`AquariumPanel` 均传 `limit<=50`）。
   - **`debug.log` 覆盖勘误**：`debug.log` 时间戳范围 `0102/193310.245 → 0102/213052.951 +08:00`（`13:30:52.951Z`）早于 `T3`（`13:34:27.624Z`），且 `27,727/27,727` 行均为同一 Chromium asar `WARNING` 模板、`0` 行小游戏 JS 控制台日志，不能以此证明实测窗口零控制台错误；AUTH-06 结束时 IDE 状态栏显示 `0` 错误/`0` 警告（期间探测使用 `Ctrl+L` 清屏）。
5. **开发者工具重载提示**：切换设备预设（AUTH-05 两次，以及 AUTH-06 `320×568 → 360×640` 一次）弹出工具端 `模拟器长时间没有响应`，关闭弹窗并 `Ctrl+R` 重载后正常完成。
6. **技术脚本与临时图调整**：本机默认 Python `3.13` 缺少 Pillow，沿用纯标准库内存级脱敏抓图脚本；AUTH-06 初次 `360×640`/`390×844` 自动框检因暗色树叶/边框产生 11 px / 5 px 偏移，已改为像素核验 `KNOWN_SIM_BOX` + 比例校验并重跑至 `23/23 PASS`；已删除全部 `_tmp_*.png` 临时探测图。`05b_finish_key_ops.py` 在 Op D 完成后因 `8/8` 满仓下 `BtnStartFishing` 变为 `BtnFullKeepAction` 抛出，已由 `task-714.log` 原文与截图哈希重建 Op B～D 并由 `05c_complete_opE_opF.py` 在同一 `0196af82` 会话接续完成 Op E/F；`seq=1/2` 中间回执字段未及落盘已如实标 `EVIDENCE_GAP`。
7. **历史继承缺口**：`B5-A-EG-01`、`web-r1` 失败记录、`AUTH-03` v1/r2 失败记录与 `30～33` 旧外壳退出码 `UNKNOWN`、AUTH-05 取消前 PNG 原件缺失、`B4-R2` 既有证据缺口均原样保留，不追溯关闭。

---

## 6. 脱敏处理清单与校验说明

| 仓库内脱敏文件 | 对应仓外原件指纹 | 脱敏处理说明 |
| --- | --- | --- |
| `evidence/b5-b/web/web-r1-fail-summary.json` | `06cf025f...475` | 替换本地绝对路径为逻辑占位符；保留错误摘要与失败状态 |
| `evidence/b5-b/web/web-r2-pass-summary.json` | `d9bc6dd8...8b1` | 替换本地绝对路径；摘要化验收矩阵、性能指标与 14 张 PNG 清单 |
| `evidence/b5-b/web/auth03-touch-supplement-r3-summary.json` | `33e2b724...491` | 替换本地绝对路径；保留四视口摘要、错误计数、v1/r2 失败历史与 6 张 PNG 清单 |
| `evidence/b5-b/wx/four-targets-continuity.json` | `c7f3f099...006` 等 | 替换本地绝对路径；保留 `tsc`/10 组测试统计、四目标指纹、分包差值与时间线 |
| `evidence/b5-b/wx/t1-to-t3post-summary.json` | `0504017e...` ～ `52cf4aa8...` | 全部 AppID 替换为 `<REDACTED_APPID>`；省略私有配置值、原始 `debug.log` 与本地路径 |
| `evidence/b5-b/wx/wx-simulator-acceptance-summary.json` | 仓外同名原件 | 全程无 AppID、无用户名、无本地路径；保留 29 张 PNG 清单及收支流水 |
| `evidence/b5-b/web/*.png`（20 张） | 原 `web-r2` + `auth03-r3` | 仅纯游戏画面，逐张校验 PNG 头与原件 SHA-256 1:1 一致 |
| `evidence/b5-b/wx/wx_*.png`（29 张） | 仓外同名截图 | 内存级切除标题栏/IDE 面板，仅保留模拟器游戏画面，无头像/昵称/AppID |
| `evidence/b5-b/auth06/auth06-site-and-budget-audit.json` | 仓外 `01/02/06` 原件（指纹见内） | 脱敏 `PRE/POST-AUTH06` 审计、`debug.log` 覆盖及完整 90 分钟累计预算账单 |
| `evidence/b5-b/auth06/auth06-fishtotal-err-erratum.json` | 仓外 `03-fishtotal-err-runtime-check.json` | 静态代码依据、运行时 `limit=200/51/50` 实测与 `debug.log` 勘误 |
| `evidence/b5-b/auth06/auth06-wx-4preset-dual-entry-touch.json` | 仓外 4 份 `04-touch-*.json` | 四档逐会话视口/渲染/安全区/胶囊/手势来源及 `92/92` 双入口实点与成对返回哈希 |
| `evidence/b5-b/auth06/auth06-wx-key-ops-continuity.json` | 仓外 `05` / `05c` 原件（指纹见内） | 单世代 `0196af82` `seq=1..10` 连续回执、取消成对哈希、换装生效与再钓 |
| `evidence/b5-b/auth06/wx_*.png`（25 张） | 仓外同名截图 | 逐张目检纯游戏画面，无标题栏/头像/AppID/用户名（含 `wx_360x640_gear.png` 及成对前后图） |

- **校验文件**：`reports/frontend/FE-UI-002/evidence/b5-b/SHA256SUMS.txt`（UTF-8 无 BOM、纯 LF、POSIX 相对路径自 `reports/frontend/FE-UI-002/` 起，覆盖 `B5-B-REPORT.md` 与 `evidence/b5-b/` 全部新旧证据，排除自身与 `TASK.md`）。
- **后续**：本笔推送并完成远端 Git Blob 全量指纹复算后即暂停，等待主控从 GitHub 独立复核。未获批准前不提交 `DELIVERY`、不启动综合独审/冻结/合并/tag/真机/发布。
