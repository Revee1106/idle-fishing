# FE-UI-001 CHECKPOINT-C-R1 定点整改交付报告

- **任务 ID**：`FE-UI-001` / `CHECKPOINT-C-R1`（唯一缺陷 `FE-UI-001-C-R1-01`）
- **规范分支**：`dev/fe-ui-001`
- **接手起点 HEAD**：`4bb5ca9c82fea734c4fee30c165dc7abd3ae5d3d`（`FE-UI-001-CODEX-CHECKPOINT-C-R1-HANDOFF-01`）
- **主控授权归档**：`ce6730d7bf17f4f93c86d493a5abf0eed1fb30ce`（`FE-UI-001-OWNER-C-R1-AUTH-01`）
- **原 C 工程报告**：`54b57db4182987e7eb0f04d8795f2c49cb5474ec`（[CHECKPOINT_C_VERIFICATION.md](CHECKPOINT_C_VERIFICATION.md)）
- **原 C 固定代码候选**：`a00d220ad676cadf7b50606e4e7be1ff0675cee2`
- **执行模型与会话**：Gemini Neon High（事前指定/原衔接会话 `169ea1b6-a633-4257-986d-ce402b8b66d4`；本次实际宿主 Model Selection：`Gemini 4 Neon (High)`，实际会话 `6f0c98f9-9f34-4c88-8206-0b0fa65cd5d5`，任务专属额度 `UNKNOWN`）
- **角色边界**：本人继续作为唯一 UI、图像、交互、表现层及专项测试实现者；Codex 负责后续原样收件、固定候选、工程复验与 GitHub 推送；本会话不执行 `git commit` / `git push` / `merge` / `tag`，不承担独立审核职责。
- **本地交付状态**：`FE_UI_001_CHECKPOINT_C_R1_LOCAL_READY / CODEX_SYNC_PENDING`

---

## 1. 缺陷根因与整改方案

### 1.1 根因确认
原 C 固定代码 `a00d220ad676cadf7b50606e4e7be1ff0675cee2` 中，[SaveAndReportsPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts) 将玩家本地阅读位置直接耦合到后端分页游标 `reportCursor`：
1. 每次 `render(s)` 均持当前 `this.reportCursor` 重新调用 `queryReports({ limit: 3, cursor })`。
2. 公开分页契约（`packages/game-application/src/views.ts` `reports` + `paginate`）将 opaque 游标与全局 `stateRevision` 绑定；正常 `GameForegroundTicker` 及游戏状态推进会使全局 `stateRevision` 持续递增，即使离线报告集合本身未发生任何变化，旧游标也会返回 `STALE_REVISION`。
3. 原代码收到 `STALE_REVISION` 后无条件清零 `this.reportCursor = undefined`、累计 `reportStaleResetCount += 1` 并自动跳回第 1 页最新报告，导致玩家点击「更早一页」后反复回到首页，或短暂到达旧页后在下次状态刷新时被自动复位。
4. 原 `C-T05` 第 3 子场景（原 `fe-ui-001-checkpoint-c.test.ts` 第 591–703 行）还将这种 `STALE_REVISION` 后无条件回首页复位当作正确预期进行断言。

### 1.2 整改方案（纯前端一致性只读快照 + 独立报告 ID 阅读位置 + 存档身份绑定）
1. **新增纯前端辅助模块** [OfflineReportPaginationHelper.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/OfflineReportPaginationHelper.ts)（含 Cocos `.meta` 文件，唯一小写十六进制 UUID `8f4e2a9c-6d1b-4c37-9a52-3b7e81d04f6a`）：
   - `collectAllOfflineReports(queryReports, options?)`：按固定单页上限 `DEFAULT_REPORT_QUERY_PAGE_LIMIT = 3`（不扩大分页上限）原样透传 opaque `nextCursor` 读至末页，在发布快照前严格校验：同一次扫描全页 `revision` 一致、`total` 一致、报告 ID 非空且唯一、`acc` 结构完整、非空非循环游标、无带游标的空页、无提前终止（`items.length !== total`）。
   - 遇到 `STALE_REVISION` 或跨页 `revision` 漂移时立即丢弃当次全部临时页结果并从第 1 页有界重启（上限 `DEFAULT_REPORT_MAX_STALE_RETRIES = 3`，扫描页数上限 `MAX_SAFE_REPORT_SCAN_PAGES = 1000`）；超过重试上限或遇到其他查询失败/异常时 fail-closed 退出，绝不将部分页结果冒充完整数据。
   - `resolveReportReadingView(items, selectedReportId, lastSelectedIndex, pageSize = 3)`：以独立 `selectedReportId` 锚定阅读位置并计算所属页码与页内索引。新报告插入时保留原 `selectedReportId`（自动跟随到其最新所在页，不会偏移选错）；旧报告因公开保留规则淘汰时自动关闭旧详情弹窗并安全回退至就近有效报告或空态。
   - `resolveReadableSaveIdentity(s)`：严格核验 `!s.destroyed && s.bound && s.bindingMode !== 'PRODUCTION_UNBOUND' && s.initialized && s.runState === 'RUNNING' && s.persistence.status === 'READY'` 且 `persistence.identity.generation` 与 `epoch` 均为非空去空白字符串，绑定 `identityKey`。
2. **定点更新 [SaveAndReportsPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts)**（上半区离线简报逻辑，完整保留下半区设置与存档安全、`recoverStandard`、`corruptMarkerPreview` 原样确认与漂移自动关闭、二次确认删档及显式新建全部行为）：
   - **纯展示刷新策略**：`artLoader` 回调仅调用 `refreshArtVisuals()`，不再重扫报告；本地「更早一页」「上一份」「下一份」「完整明细」直接消费已验证的一致只读快照（0 次 `queryReports` 调用）；重复 `render(s)` 且同身份、`s.revision` 未变、`s.reports` 指纹未变且无挂起失败时 0 次 `queryReports` 调用；仅在首次读取、身份变化、全局 `s.revision` 推进、`s.reports` 指纹变化、处于 `STALE_FALLBACK` 或玩家主动点击「最新首页 / 重试读取 / 刷新最新」时执行一次完整一致扫描。
   - **失败与非最新提示**：无同身份历史成功快照时失败，隐藏报告区、保持 `reportCount = 0` 并展示明确失败提示与「重试读取」按钮，绝不展示残缺结果；同身份已有成功快照而刷新失败时，保留上次完整只读快照及阅读锚点，标题明确标示「非最新」、页脚给出失败原因并提供「刷新最新」安全重试。
   - **跨世代/失效防残留与详情联动**：身份不可读或 `(bindingMode, generation, epoch)` 变化时立即清理报告快照、选中位置及本面板打开的旧报告详情弹窗（通过比对无取消按钮且标题匹配 `activeReportDetailDialogTitle`，绝不误关删档或损坏恢复确认弹窗）；同 ID 字段更新时同步刷新已打开的详情正文；被淘汰时自动关闭详情弹窗。
   - **`getSummarySnapshot()` 兼容保留与扩展**：保留全部原字段（`reportCount` 改为完整一致快照 `total`，不再使用 `ShellViewState.reports.length`；`reportStaleResetCount` 保持 `0`；`selectedReportId` 指向当前选中报告），新增 `reportPageIndex`、`reportTotalPages`、`reportSnapshotRevision`、`reportSnapshotIdentityKey`、`reportSnapshotStatus`、`reportSnapshotIsStale`、`reportStaleRetryCount`、`reportScanCount`、`lastReportScanFailureReason`、`lastReportScanErrorCode`。

---

## 2. 实际修改与新增文件清单

经 `git status --short` 与 `git diff --stat HEAD` 实测，仓库内仅涉及以下白名单文件（外加本交付报告）：

### 修改文件（4 个，合计 `+489/-182`）
1. [SaveAndReportsPanel.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts)（`+425/-148`）：离线报告一致性快照、独立报告 ID 阅读锚点、存档身份隔离、失败反馈与详情弹窗联动。
2. [fe-ui-001-checkpoint-c.test.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/fe-ui-001-checkpoint-c.test.ts)（`+62/-34`）：按负责人明确授权定点修订 `C-T05` 标题及第 3 子场景（见 §4 审计）。
3. [run-fe-ui-001-tests.mjs](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs)（`+1/-0`）：接入 `fe-ui-001-checkpoint-c-r1.test.js`，保留全部既有测试运行。
4. [tsconfig.json](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/tsconfig.json)（`+1/-0`）：将 `fe-ui-001-checkpoint-c-r1.test.ts` 纳入严格测试编译。

### 新增文件（4 个）
1. [OfflineReportPaginationHelper.ts](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/OfflineReportPaginationHelper.ts)：纯前端离线报告分页扫描、游标一致性校验、身份核验与阅读视图解析辅助模块。
2. [OfflineReportPaginationHelper.ts.meta](file:///E:/idle-fishing-fe-ui-001/apps/game-client/assets/scripts/ui/panels/OfflineReportPaginationHelper.ts.meta)：Cocos Creator 3.8.8 元数据（`ver: "4.0.24"`，UUID `8f4e2a9c-6d1b-4c37-9a52-3b7e81d04f6a`）。
3. [fe-ui-001-checkpoint-c-r1.test.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/fe-ui-001-checkpoint-c-r1.test.ts)：`CR1-T01`～`CR1-T07` 真实面板与 BE-009 持久化引擎行为测试。
4. [CHECKPOINT_C_R1_REPORT.md](file:///E:/idle-fishing-fe-ui-001/reports/frontend/FE-UI-001/CHECKPOINT_C_R1_REPORT.md)：本交付报告。

---

## 3. CR1-01～CR1-08 验收矩阵

| 验收项 | 要求要点 | 自动化与真浏览器验证依据 | 结果 |
| --- | --- | --- | --- |
| **CR1-01 完整性** | 0/1/3/4/7 及多页、单页上限边界；不把 `ShellViewState.reports` 首批当全部；ID 唯一、顺序一致、无遗漏 | `CR1-T01`（0/1/3/4/7/10 份全分页；25 份而 `ShellViewState.reports` 仅 20 份仍完整读取 25 份并翻到 `rep.25`；真实 BE-009 `maxPageSize=50` 边界及 53 份多页扫描；所有请求 `limit <= 3`）；Chrome 实测 4/5/6 份真实报告总数与公开分页一致 | **PASS** |
| **CR1-02 阅读操作** | 更早一页、最新首页、页内上一份/下一份、完整明细显示实际选中 ID 与字段；无跳页/重复/错选 | `CR1-T02`（7 份 3 页导航、`rep.4 -> rep.6 -> rep.5 -> rep.7`、明细校验与关闭保持、主动回首页）；Chrome 430/360/320 实点 `BtnRepNext`、`BtnRepInspectDetail`、`BtnDialogConfirm`、`BtnRepFirst` | **PASS** |
| **CR1-03 稳定性** | 报告集合不变而全局 `revision` 推进、ticker、控制器订阅、重复 render、资源刷新不复位不改选；保持正常资产/其他状态刷新 | `CR1-T03` Part A（`revision` 推进 15 次 + `artLoader` 刷新 + 实时金币刷新保持 `rep.4`、同 rev 重复 render 0 重扫）& Part B（真实 BE-009 4 报告在停钓及再垂钓 `revision` 推进下保持第 4 份）；Chrome 430×900 实测第 4 份持续停留 `11668 ms`（`rev 51 -> 94`, `tick 8 -> 51`）与活跃垂钓 `rev 104 -> 106` 全程保持第 4 份、`reportStaleResetCount = 0` | **PASS** |
| **CR1-04 一致性与失败** | 游标失效有界重试、不混合 revision；覆盖中途失败、重复/空游标、空页带游标、重复 ID、`total` 漂移、提前终止、持续失效；明确反馈与安全锚点 | `CR1-T04`（第 2 页瞬时 `STALE_REVISION`、跨页 `revision` 漂移、持续 `STALE_REVISION` 有界退出并可点击 `BtnRepFirst` 恢复、7 类分页异常初始加载均 fail-closed 归零且刷新失败保留完整 `STALE_FALLBACK` 并明确标示「非最新」） | **PASS** |
| **CR1-05 报告集合变化** | 新报告插入保持原选中 ID；旧报告淘汰安全替代并关旧详情；同 ID 字段更新刷新真实数据 | `CR1-T05`（插入 `rep.0` 仍保持 `rep.4`；在 `ShellViewState.reports` 隐藏 `rep.4` 时刷新 `adClaimed: true` 与 `+777 XP`；淘汰 `rep.4` 自动关闭已打开详情弹窗并安全替代；全空转空态） | **PASS** |
| **CR1-06 存档边界** | 删除取消保留；完整删档禁显；显式新建新世代零泄露；恢复/身份切换/缺失安全禁显；保留 `C-T06` | `CR1-T06`（真实 BE-009 4 报告：删档取消保留 -> 写故障 `FROZEN` 自动关详情且 `reportCount=0` -> 标准恢复回 4 份 -> 完整删档 `DELETED` 归零 -> `startNewGame` 新世代 `reportCount=0`；隔离身份切换及 `INITIALIZING`/`OFFLINE_SETTLING`/`PRODUCTION_UNBOUND`/空 `identity`/`destroyed` 均安全禁显）；`C-T06` 原封保留并通过；Chrome 实测删档取消（6 份保留）-> 删除（`0` 份）-> 新建世代 `1 -> 3`（`0` 份） | **PASS** |
| **CR1-07 只读经济** | 查看/翻页/详情/刷新/返回零业务命令、零重复发奖、不计算收益或自动领奖；停钓态资产一致 | `CR1-T07`（真实 BE-009 4 报告监控 `dispatchCommand` 为 `0` 次，`nextSeq`、金币、经验、等级、属性、统计零变化）；Chrome 430×900 停钓态基线对比：`nextSeq="4"`、金币 `"574"`、`level="6"`、`xpInLevel="169"`、`inventoryCount=8`、`statistics` 前后逐字段完全一致 | **PASS** |
| **CR1-08 RED/GREEN 与实测** | 先在原 C 源码取得真实行为 RED，整改后 GREEN；定点修订 `C-T05`；保留原 26 项与历史回归；Chrome 三尺寸四真实报告闭环 | `red-run.log`（33 测 28 pass / **5 fail**，均为真实行为失败）；`green-run.log`（**33/33 PASS**）；7 组历史 Node 回归 **120/120 PASS**；Chrome 三尺寸 `430x900` / `360x640` / `320x568` 全程 `consoleErrors: []`，实测四真实报告 11.67s 连续阅读、详情、回首页、三目标外置构建与审计通过 | **PASS** |

---

## 4. 原 `C-T05` 定点修订逐行审计

依据 `FE-UI-001-OWNER-C-R1-AUTH-01` 与任务书 §2、§3 的明确授权，对 [fe-ui-001-checkpoint-c.test.ts](file:///E:/idle-fishing-fe-ui-001/tests/frontend/fe-ui-001/fe-ui-001-checkpoint-c.test.ts) 仅修改 `C-T05`（第 541 行标题及第 591–703 行第 3 子场景），完整保留第 1 子场景（真实引擎空态，L543–560）、第 2 子场景（真实引擎受控报告只读与金币不变，L562–589）以及所有其余测试（`C-T01`～`C-T04`、`C-T06`、`C-T07`、Checkpoint A/B/B-R1）。

| 对比维度 | 修改前（原 C 固定代码 `a00d220a`） | 修改后（C-R1 定点修订） | 修订理由与验收语义 |
| --- | --- | --- | --- |
| 用例标题（L541） | `...and multi-page STALE_REVISION reset` | `...and revision-stable historical reading under STALE_REVISION retry` | 将错误“无条件复位首页”语义替换为“游标过期有界重试下的历史阅读稳定性” |
| 装配状态（L639–662） | 静态单一 `stubState`（`revision` 固定为 `'1'`） | `makeStubState(currentRev)` 随 `rev` 同步递增 `revision` 与 `persistence.revision` | 真实模拟全局 `stateRevision` 推进触发游标失效的场景 |
| 游标契约（L666–681） | 固定 `'rep_cur_1'`，仅当 `staleTrigger` 为真时对 `'rep_cur_1'` 报错 | 动态绑定当前 `rev` 的游标 `rep_cur_r{rev}_3`；跨 `rev` 旧游标返回 `STALE_REVISION`，且在翻页读取第 2 页期间注入一次 `STALE_REVISION` 并推进 `rev += 1` | 对齐真实后端 `paginate()` 的 revision-bound opaque 游标行为，验证丢弃临时页并有界重试 |
| 翻页与阅读断言（L692–702） | 翻到 `rep.4` 后触发 `STALE_REVISION`，断言 `reportStaleResetCount === 1` 且 `selectedReportId === 'rep.1'`（错误复位） | 翻到 `rep.4`、测试页内 `BtnRepNextItem -> rep.5` 与 `BtnRepPrevItem -> rep.4`，随后全局 `rev` 推进并注入中途 `STALE_REVISION`，断言 `reportStaleResetCount === 0`、`selectedReportId === 'rep.4'`、`reportSnapshotStatus === 'READY'`、`reportCount === 5`；打开关闭 `rep.4` 详情保持选中；仅在主动点击 `BtnRepFirst` 后断言返回 `'rep.1'` | 严格验证游标失效不得重置用户阅读位置、仅玩家主动点击首页按钮才返回最新首页 |

完整差异补丁归档于 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-c-r1\c-t05-diff.patch`。

---

## 5. RED / GREEN 原始日志证据

- **RED 日志**（在未修改 `SaveAndReportsPanel.ts` 的原 C 源码上运行）：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c-r1\red-run.log`
  - 汇总：`tests 33 | pass 28 | fail 5 | skipped 0`（退出码 `1`）。
  - 原 26 项（A 7/7、B-R1 8/8、B 4/4、C 7/7）全部 PASS；新增 `CR1-T01..T07` 中 5 项真实行为断言失败（`CR1-T01`: `'rep.4' !== 'rep.7'`；`CR1-T03`: `5 !== 2`；`CR1-T04`: `'rep.1' !== 'rep.4'`；`CR1-T05`: `3 !== 5`；`CR1-T06`: `Old report detail must close when save becomes FROZEN`），无任何编译或缺少模块错误。
- **GREEN 日志**（完成整改及 `C-T05` 定点修订后在最新代码上运行）：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c-r1\green-run.log`
  - 汇总：`tests 33 | pass 33 | fail 0 | skipped 0`（`duration_ms 1580.0615`，退出码 `0`）。

---

## 6. 真实浏览器四份报告与三尺寸实测证据

外部独立构建的 `web-mobile-fe003-dev` 在本地 loopback HTTP 服务 + headless Chrome（真实时间、自动 `GameForegroundTicker`、独立可抛弃档案 `domain=dev.cr1.reports`，零改档、零伪造报告、零控时钟）上执行完整闭环，原始 JSON 与日志位于 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-c-r1\chrome-c-r1-report.json` 与 `chrome-c-r1.log`：

### 6.1 430×900 四份真实报告生成、第 4 份连续阅读（>= 10s）与只读经济闭环
1. **合法生成 4 份真实报告**：在设置策略 `overflow = SELL_NEW` 后合法垂钓并经 4 轮真实前后台切出/重开结算，公开 `ReadApi.reports({ limit: 3 })` 逐页读取共 `total = 4` 份：
   - 第 1 页（3 份）：`report:8`、`report:5`、`report:4`
   - 第 2 页第 4 份真实报告 ID：`6a88e12a-cab2-4311-ae98-c4aa833f13d3:report:1`（`fishingMs = 8302`, `attempts = "3"`, `successes = "3"`, `xp = "228"`, `levels = "2"`, `goldIn = "100"`, `goldOut = "0"`, `fishValueGold = "70"`, `adRewardGold = "0"`, `adClaimed = false`）。
2. **正常停钓与进入历史页**：`BtnStopFishing` 正常停钓至 `IDLE`（停钓基线：`revision = "45"`, `nextSeq = "4"`, `gold = "574"`, `level = "6"`, `xpInLevel = "169"`, `inventoryCount = 8`）。点击玩家按钮 `NavBtn_reports`，再点击一次「更早一页」`BtnRepNext`，**首次点击即直达第 4 份**（`selectedReportId === "6a88e12a-cab2-4311-ae98-c4aa833f13d3:report:1"`，`reportStaleResetCount = 0`）。
3. **持续阅读 >= 10 秒**：在旧页保持停留 **`11668 ms`**（11 次采样），自动 ticker 持续运行（`tickCount: 8 -> 51`，`tickerRunning: true`），全局 `revision` 真实连续推进（**`51 -> 94`**），`selectedReportId` 全程锁定 `6a88e12a-cab2-4311-ae98-c4aa833f13d3:report:1`，`reportStaleResetCount` 全程为 `0`。
4. **完整明细与往返验证**：点击 `BtnRepInspectDetail` 弹窗标题为 `离线垂钓简报明细 · 6a88e12a-cab2-4311-ae98-c4aa833f13d3:report:1`，正文核对 `+228 XP`、`成功上钩：3 条`、`广告奖励锁值：0 金` 完全一致；点击 `BtnDialogConfirm` 关闭后仍保持选中第 4 份；点击 `BtnRepFirst` 主动返回首页最新 `report:8`，再点击 `BtnRepNext` 再次稳定翻回 `report:1`。
5. **只读经济零变动核验**：阅读往返前后对比，`nextSeq = "4"` 不变，`gold = "574"`、`level = "6"`、`xpInLevel = "169"`、`inventoryCount = 8`、`allocated` 与 `statistics` 逐字段一致，公开报告列表前后完全一致（0 业务命令、0 重复发奖）。
6. **活跃垂钓期额外稳态核验**：重新点击 `BtnStartFishing` 回到简报旧页，在真实垂钓推进 `revision: "104" -> "106"` 期间，选中报告依然稳定保持 `report:1`（`reportStaleResetCount = 0`）。

### 6.2 存档身份隔离实测（真实 Chrome 430×900）
1. **删除取消**：点击 `BtnSaveRequestDelete` -> 点击 `BtnDialogCancel` -> `persistence.status = READY`，6 份报告与选中 ID 完整保留。
2. **完整删档**：点击 `BtnSaveRequestDelete` -> 点击 `BtnDialogConfirm` -> 进入 `DELETED` 态，`reportCount = 0`，`selectedReportId = null`，旧报告完全禁显。
3. **显式新建**：点击 `BtnSaveStartNewGame` -> 进入新世代（身份从 `generation="1", epoch="6a88e12a-cab2-4311-ae98-c4aa833f13d3"` 变为 `generation="3", epoch="3308883c-746c-425d-85d5-5916232c94fe"`），`reportCount = 0`、`selectedReportId = null`，零旧世代报告泄露。

### 6.3 三尺寸实机操作与人工视觉检查截图
- **430×900**：[offline-4th-report-430x900.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-4th-report-430x900.png) · [offline-4th-detail-430x900.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-4th-detail-430x900.png) · [offline-first-page-430x900.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-first-page-430x900.png) · [save-deleted-isolation-430x900.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/save-deleted-isolation-430x900.png)
- **360×640**：[offline-4th-report-360x640.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-4th-report-360x640.png) · [offline-4th-detail-360x640.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-4th-detail-360x640.png)（同一存档重入累计 5 份报告，实测 `BtnRepNext` 到达第 2 页 `report:4`、tick `2 -> 11` 保持、详情打开校验与关闭保持、`BtnRepFirst` 返回最新）
- **320×568**：[offline-4th-report-320x568.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-4th-report-320x568.png) · [offline-4th-detail-320x568.png](file:///E:/idle-fishing-fe-ui-001-evidence/checkpoint-c-r1/offline-4th-detail-320x568.png)（累计 6 份报告，实测 `BtnRepNext` 到达第 2 页 `report:5`、tick `2 -> 11` 保持、详情打开校验与关闭保持、`BtnRepFirst` 返回最新）
- 经人工逐张查看三尺寸截图：所有按钮、页码摘要、指标卡片与明细弹窗文字完整可读，无重叠、无裁切，Chrome 控制台 `consoleErrors: []`，仅存在既有的 `favicon.ico` 404。

---

## 7. 类型检查、回归、外部三目标构建与受保护边界检查

### 7.1 类型检查（末次代码编辑后）
- `npm run typecheck:cocos`：退出码 `0`（`typecheck-cocos.log`）。
- `npm --prefix apps/game-client run typecheck`：退出码 `0`（`typecheck-client.log`，160 个 BE-009 `dist/cocos` 文件同步校验通过，`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`）。

### 7.2 专项与历史回归（末次代码编辑后）
- `node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs`：**33/33 PASS**（6 suites，0 fail，0 skip）。
- 7 组历史前端 Node 回归（通过 `redirect-legacy-reports.cjs` 重定向至 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-c-r1\legacy-reports`，日志 `regressions.log`），合计 **120/120 PASS**：
  - `fe-000`：**36/36 PASS** (`exit 0`)
  - `fe-001`：**32/32 PASS** (`exit 0`)
  - `fe-002`：**19/19 PASS** (`exit 0`)
  - `fe-002-r1`：**11/11 PASS** (`exit 0`)
  - `fe-002-r5`：**3/3 PASS** (`exit 0`)
  - `fe-003`：**6/6 PASS** (`exit 0`)
  - `fe-003-r1`：**13/13 PASS** (`exit 0`)

### 7.3 外部三目标构建、隔离审计与包体变化
通过 `E:\idle-fishing-fe-ui-001-evidence\c-r1-local-build\run-local-build.mjs` 在仓库外独立目录构建（仓库 `apps/game-client/build/` 零写入）：

| 构建目标 | Cocos 退出码 | 文件数 | 总字节 | 隔离审计摘要 (`digest`) |
| --- | --- | --- | --- | --- |
| `web-mobile-fe003-dev` | `36` | `143` | `4,103,939` | `PASS`（`2ecfdf5c801cab68bd42125c38fdcc802062aa6f43ecaee30c32f7117182aaef`） |
| `web-mobile` | `36` | `143` | `4,082,160` | `PASS`（`a3752ddc47094afe6645fbba1dc2c68e79ff3b13d30a262ebda8a9407803c46a`） |
| `wechatgame` | `36` | `155` | `3,994,109` | `PASS`（`612d2331b1618166fb9be0887d5bab7af6b989d9cb11fa7a09f8a418f7803f8d`） |

- **隔离审计**：`tests/frontend/fe-002-r1/audit-build-isolation.mjs` 退出码 `0`（`OVERALL: PASS`，正式包内测试替身、`cc-test-shim`、`cc-test-loader` 零命中；注：结构隔离审计，Layer-3 正式提交态来源校验 `verify-build-artifacts.mjs` 待 Codex 固定候选执行）。
- **微信静态审计**：`tests/frontend/fe-000/verify-wechat-build.mjs` **10/10 PASS**（退出码 `0`）：
  - 主包 `mainBytes = 3,991,512`（**`3897.96 KB`**），较原 C 工程报告 `3883.7 KB` 增加 **`14.26 KB`**，距 `4096 KB` 上限剩余 **`198.04 KB`**；分包 `spike-pack` `2.54 KB`。
- **正式包 `PRODUCTION_UNBOUND` 实测**：外部 `web-mobile` 在 Chrome 下实测 `__FORMAL_GAME_STATUS__.bindingMode === "PRODUCTION_UNBOUND"`，`consoleErrors: []`。

### 7.4 受保护路径零差异核验
对 `packages`、`config`、`docs`、`apps/simulator`、`tests/backend`、`tests/integration`、`tests/fixtures`、`apps/game-client/scripts`、`apps/game-client/assets/resources`、`apps/game-client/assets/scripts/{app,bootstrap,platform,testing}`、其他 5 个 C 面板、A/B/B-R1 既有面板及共享组件、`package.json`、`package-lock.json`、`EVENTS.md` 及未修改测试执行 `git diff --name-only HEAD` 输出为空（**0 差异**）。

---

## 8. 未完成事项、保留事项与证据路径

1. **待 Codex 固定候选执行（`NOT_RUN`）**：
   - 本人未执行 `git commit`、`git push` 或修改 `EVENTS.md`；
   - 提交态干净 detached HEAD 下的 `npm ci`、既有 `build-cocos.mjs`、`verify-build-artifacts.mjs` Layer-3 来源完整性校验、浏览器依赖套件 `fe-002-r2` / `fe-002-r3` / `fe-002-r4` 及 Codex 独立工程复验由 Codex 接手完成。
2. **保留原 C 与历史未关闭事项（不删改、不豁免）**：
   - 保留原 C 初次 Gemini 浏览器失败原始日志与修复前快照缺口；
   - 保留历史六目标总控未通过（`web-mobile-fe001-dev` 退出 `34`）、`web-mobile-s0` 未构建、`favicon.ico` 404、微信开发者工具与真机实测、完整性能验收与 `Checkpoint D` 全量终验；
   - `BE-010` 继续暂停，不启动 D 阶段、正式独审、冻结、合并 `main` 或创建 `tag`。
3. **仓库外完整证据路径**：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c-r1\`（含 `red-run.log`、`green-run.log`、`typecheck-cocos.log`、`typecheck-client.log`、`regressions.log`、`build-audits.log`、`isolation-audit.json`、`wechat-audit.json`、`c-t05-diff.patch`、`chrome-c-r1-report.json`、`chrome-c-r1.log` 及全部 8 张三尺寸 PNG 截图）。
