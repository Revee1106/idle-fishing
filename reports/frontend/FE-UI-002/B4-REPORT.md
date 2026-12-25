# FE-UI-002-B4 交付报告（离线简报、设置与存档安全、挂机策略、权益与共用弹窗）

> **交付状态**：**`FE_UI_002_B4_READY_FOR_OWNER_PREVIEW`**
> 仅表示 B4 全部必验项、四目标构建验证、`B4-10`（`B3-R1-OBS-02`）独立复验及脱敏证据已就绪，待项目负责人本机试玩及 ChatGPT 主控复核；**未启动**综合独审、冻结、合并、tag、真机调试、微信上传、预览分发或发布。

---

## 1. 任务元信息、交接链与固定基线

| 项 | 核验值 |
|---|---|
| 专项 / 轮次 | `FE-UI-002-B4`（含 `B4-10` 对 `B3-R1-OBS-02` 延期项的独立复验） |
| 规范分支 | `dev/fe-ui-002`（未改动 `main`） |
| `origin/main` | `3845f911eab7eb7ee9e1163aa9ce63c12786900e` |
| UI-001 原始设计固定候选 | `027fe25b21d6c136c1bcf1c93102bc01a612556f`（已从 Git 对象只读查验 `06-offline-report.png`、`08-style-guide-sheet.png`、`DESIGN.md` §4.7–4.8、`ASSET_LIST.md`） |
| BE-009 冻结核心候选 | `03c64fc6e1057c9cee8c813450d1b43b447384f4`（`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`） |
| B3 固定源码与补证交付 | 源码 `032a76972058225c391a597c6665d89cbe4591c8` / 补证交付 `ba8649680f7b7b055447ee1c8fe4371a49a23e60` |
| B4 授权起点 HEAD | `ba89420c6a877dc7e3a9158aa530b69bc6f30a92`（`OWNER-B3-ACCEPT-01` / `B3-R1-OBS-02` / `B4-AUTH-01` / `ROLE-B4-01`） |
| **Commit 1：`HANDOFF-B4-01`** | **`64d315d41ee79751bee3dad6421d2081eefff60c`**（单父 `ba89420c...`，单文件 `TASK.md`） |
| **Commit 2：固定 B4 源码/美术/测试候选** | **`2b229b80cca74f16051b5d81e99b7f2b76bcbd25`**（单父 `64d315d4...`，58 个白名单文件，+4410/-586） |
| Commit 3：`DELIVERY-B4-01`（本报告与证据） | 交付主提交 `12c5ae62e01b1ab03bdad8502a528c67e12fbfdc`（单父 `2b229b80...`）及追加补全提交（将 6 份脱敏摘要自被 `.gitignore` 忽略的 `logs/` 移至 `evidence/b4/` 根目录并刷新 `SHA256SUMS.txt`；最终完整 SHA 见交付回执） |
| 执行者 / 宿主 / 会话 | 新电脑 Antigravity `Gemini Neon High`（`ROLE-B4-01`）· Windows 11 Pro x64 · 会话 `c62354b0-05da-4c37-8036-50519fb4dde5` |
| 独审关系 | 综合独立审核仍为 `UNASSIGNED`；执行者自测不替代独审 |
| 锁定项目工具链 | Node.js `v24.20.0` · npm `11.4.2` · TypeScript `5.9.3` · Cocos Creator `3.8.8` · Python `3.13.18` / Pillow `12.2.0` |
| 微信开发者工具 | **`2.02.2612242 Nightly`**（不推定与历史 `2.01.2510280` / `2.02.2612010 Stable` 等效） |

---

## 2. 封闭白名单变更清单（Commit 2：`2b229b80`）

| 类别 | 文件 | 变更说明 |
|---|---|---|
| 修改既有表现层（6） | `apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts` | 仅追加 19 个 `b4_*` 资源键，保留旧键与缓存行为 |
| | `apps/game-client/assets/scripts/ui/ConfirmDialog.ts` | 缝线/玫瑰羊皮纸危险弹窗框、徽章图标、`isSafety`、单调 `dialogGeneration` + 同步 `actionSettled` 防连击与替换失效、`dispose()` |
| | `apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts` | UI-001 `06` 缝线明信片、精确 `BigInt` 有符号净额、只读 `BtnRepAcknowledge`、`isReadingOlderReport()`、默认收起技术诊断（`BtnSaveToggleDiag`）、常显风险与微信临时档提示、`localSafetyActionInFlight` 锁、`isSafety: true` 删除确认 |
| | `apps/game-client/assets/scripts/ui/panels/PoliciesPanel.ts` | B4 卡片视觉、草稿/生效区分、保留自定义规则与顺序、`localCommandInFlight` + `syncAfterCommandSettled()`、换代重置草稿 |
| | `apps/game-client/assets/scripts/ui/panels/AdsPanel.ts` | B4 卡片视觉、5 类 `BE-010` 暂停不可用真实说明、`localCommandInFlight` |
| | `apps/game-client/assets/scripts/ui/MainGameShellView.ts` | 仅最小接线：向 `ConfirmDialog` 传入 `artLoader`、接入 `WelcomeReportPromptTracker`（挂载播种、每档每份新报告至多提示一次、不抢占安全态/旧报告阅读）、强制安全态关闭非安全弹窗 |
| 新增表现层模块（3+`.meta`） | `apps/game-client/assets/scripts/ui/panels/b4/{B4LayoutSpec.ts,B4ReportFormatters.ts,B4Components.ts}` | B4 布局常量、精确 `BigInt` 格式化/欢迎提示追踪器、共用卡片/徽章构造器 |
| 新增美术资源（19 PNG+`.meta`） | `apps/game-client/assets/resources/ui/b4/{bg,kit,icons}/` | 合计 **`219,743 B`**（214.6 KiB），最大单张 `b4_report_crest.png`（`280×176`, `95,364 B`）；清单见 [b4-art-inventory.md](evidence/b4/b4-art-inventory.md) |
| 新增测试（3） | `tests/frontend/fe-ui-002/{tsconfig.b4.json,run-fe-ui-002-b4-tests.mjs,fe-ui-002-b4-reports-settings-dialogs.test.ts}` | `B4-T01`–`B4-T07` 共 7 项专项验证 |

**零越界确认**：未修改 `OfflineReportPaginationHelper.ts`、`FormalAppController.ts`、A/B1/B2/B3 已接受页面主体、后端核心、公共契约、Rules/Content、依赖与锁文件、构建及验证脚本、原有测试及历史报告/证据。

---

## 3. `B4-01`～`B4-10` 验收矩阵与分类统计

| ID | 验收项 | 状态 | 证据类型与可定位路径 |
|---|---|---|---|
| `B4-01` | 视觉对照与三尺寸（`430×900`、`360×640`、`320×568`） | **`PASS`** | 同宽等比例对照：[compare_offline_report.png](evidence/b4/comparisons/compare_offline_report.png)（UI-001 `06` \| R1 改前 \| B4 改后）、[compare_policies_ads_dialog.png](evidence/b4/comparisons/compare_policies_ads_dialog.png)；改前 4 张（[evidence/b4/before/](evidence/b4/before/)）、微信三尺寸 15 类必拍 + 关键态原图（[evidence/b4/after/](evidence/b4/after/)）；19 张原创分层 PNG 清单（[b4-art-inventory.md](evidence/b4/b4-art-inventory.md)） |
| `B4-02` | 离线收益逐字段对账与只读不重发 | **`PASS`** | 微信 `wx.onHide()` → 场景 `1001` `wx.onShow()` 真实报告（[after_430x900_reports_after_show.png](evidence/b4/after/after_430x900_reports_after_show.png)、[after_430x900_dialog.png](evidence/b4/after/after_430x900_dialog.png)、[after_430x900_reports_reopened.png](evidence/b4/after/after_430x900_reports_reopened.png)）：`+982 金 (+982/-0)`、余额 `2528`→`4169`→`4258`、估值 `982 金 (含自售 982 金)`、`收下简报` 后锁定 `已收下简报` 零重发；精确 `BigInt` 零值/负净额/溢出/欢迎提示每档每份一次由真实自动化 `B4-T01` 证明 |
| `B4-03` | 历史简报 C-R1 稳定性与 ≥4 份报告持续阅读 | **`PASS`** | 原 `fe-ui-001` `33/33`（含 `C-T01`–`C-T07`、`CR1-T01`–`CR1-T07`）+ 新增真实 BE-009 `B4-T02`（4 份报告、首点更早一页入第 4 份、停钓阅读 ≥10s 及垂钓中 tick 变化零命令零漂移）：[b4-test-and-tsc-summary.txt](evidence/b4/b4-test-and-tsc-summary.txt) |
| `B4-04` | 设置与存档安全保护、默认收起诊断与风险常显 | **`PASS`** | 微信实拍默认收起 [after_430x900_reports_empty.png](evidence/b4/after/after_430x900_reports_empty.png)、展开诊断 [after_430x900_settings.png](evidence/b4/after/after_430x900_settings.png)、Web `INITIALIZING` 安全停显（[web-persistence-log.md](evidence/b4/web-persistence-log.md)）+ `B4-T03`（冻结/损坏标记预览/漂移重确认/安全抢占）+ `FE-003` `6/6` |
| `B4-05` | 独立测试档删除 token、二次确认、取消与手动新建世代 | **`PASS`** | 微信可丢弃开发档危险确认与取消零误删（[after_430x900_dialog_danger.png](evidence/b4/after/after_430x900_dialog_danger.png)、[after_430x900_after_cancel_delete.png](evidence/b4/after/after_430x900_after_cancel_delete.png)）+ 真实 BE-009 `B4-T04`（`canRequestDelete`→`requestDelete`→`confirmDelete`、连击 ≤1、取消清挑战、过期失效、`DELETED` 不自动建档、显式新建世代零串项） |
| `B4-06` | 挂机策略草稿/保存/规则顺序与 `BE-010` 权益真实态 | **`PASS`** | 微信实拍已生效/草稿脏态/显式保存（[after_430x900_policies.png](evidence/b4/after/after_430x900_policies.png)、[after_430x900_policies_dirty.png](evidence/b4/after/after_430x900_policies_dirty.png)、[after_430x900_policies_saved.png](evidence/b4/after/after_430x900_policies_saved.png)）+ `BE-010` 权益页（[after_430x900_ads.png](evidence/b4/after/after_430x900_ads.png)）+ `B4-T05`（自定义规则与顺序保留、拒绝、并发防重、换代重置） |
| `B4-07` | 共用 `ConfirmDialog` 全消费者覆盖与防误触/防穿透 | **`PASS`** | 微信实拍鱼获档案（[after_430x900_dialog_fish_archive.png](evidence/b4/after/after_430x900_dialog_fish_archive.png)）、提示（[after_430x900_dialog_tips.png](evidence/b4/after/after_430x900_dialog_tips.png)）、简报明细（[after_430x900_dialog.png](evidence/b4/after/after_430x900_dialog.png)）、危险删除外侧遮罩 **零穿透**（[after_430x900_dialog_danger.png](evidence/b4/after/after_430x900_dialog_danger.png)）+ 真实自动化 `B4-T06`（全消费者、防连击、替换失效、销毁安全）+ B1/B2/B3 回归全绿 |
| `B4-08` | 同档完整闭环 + 独立 Web 持久化重开验证 | **`PASS`** | 微信 `430×900` 同档闭环（[b4-08-runtime-log.md](evidence/b4/b4-08-runtime-log.md)）+ `web-mobile-fe003-dev` 独立整页刷新重开与 `物理rev=12` 恢复（[web-persistence-log.md](evidence/b4/web-persistence-log.md)、[after_web_fe003_dev_reopen_report.png](evidence/b4/after/after_web_fe003_dev_reopen_report.png)）；平台不可自然到达项及限制诚实单列于下表 |
| `B4-09` | 类型检查、78/78 自动化、四目标构建与隔离校验 | **`PASS`** | 真实 Creator 3.8.8 `cc.d.ts` `tsc` `160` 文件 `0` 错误；7 组自动化 **`78/78 PASS`**（[b4-test-and-tsc-summary.txt](evidence/b4/b4-test-and-tsc-summary.txt)）；四目标各 `1/1` 构建与来源隔离 **`OVERALL: PASS`**（[b4-builds-and-verify-summary.txt](evidence/b4/b4-builds-and-verify-summary.txt)） |
| `B4-10` | `B3-R1-OBS-02` 延期项在新微信构建上的独立复验 | **`PASS`** | 独立采集 **`T1` (`583/583`) → 独立 `T2` (`ideOpenedYet=false`, `582/583`, 仅 `project.config.json` `appid` 键) → `T3` (`582/583`) → `T3-POST` (`582/583`)**，见 [b4-10-copy-audit.txt](evidence/b4/b4-10-copy-audit.txt)；**不追改**历史 B3 `EVIDENCE_GAP` 记录 |

### 分类汇总

- **`PASS`**：`B4-01`、`B4-02`、`B4-03`、`B4-04`、`B4-05`、`B4-06`、`B4-07`、`B4-08`、`B4-09`、`B4-10`；`tsc`（`160` 文件 `0` 错误）；7 组测试 **`78/78`**；四目标构建与校验 **`4/4`**。
- **`FAIL`**：`NONE`（开发期 B4 测试脚本两轮断言修正后于 `r3` 达成 `7/7 PASS`，产品代码无缺陷回退）。
- **`BLOCKED`**：`NONE`。
- **`NOT_RUN`（平台侧边界，诚实列示）**：
  1. 微信手工执行永久删除至 `DELETED` 及损坏标记恢复（未破坏性触发负责人/开发会话；由真实 BE-009 `B4-T03/T04` 与 `FE-003` `6/6` 证明）。
  2. 微信手工制造 4 份离线报告并做 ≥10s 停钓阅读 / `STALE_REVISION` / 负净额 / 溢出（由真实 BE-009 `B4-T01/T02` 与 `fe-ui-001` `CR1-T01..07` 证明）。
  3. 隔离浏览器 Worker 中直接枚举 `window.indexedDB.databases()` 与 `localStorage` 键名（受 `webview_browser` Worker 沙箱限制；持久化已由刷新重开 `物理rev=12` 及 `FE-003` `6/6` 证明）。
  4. 真机调试、上传、预览分发、发布、综合独审（均不在本轮授权内）。
- **`EVIDENCE_GAP`**：历史 **`B3-R1-OBS-02`** 继续保留其原 `EVIDENCE_GAP` 状态（不追改 B3 历史）；本轮新构建 `B4-10` 独立复验已完成（待主控复核并报负责人裁决是否闭合后续追踪）。
- **`REUSED_EVIDENCE`（PM-004 G6.2 无影响范围说明）**：BE-009 核心（`03c64fc6`，指纹 `3353d7f4...`）与 A/B1/B2/B3 业务逻辑及旧美术零修改；消费者端已通过本次 `fe-ui-001`（33/33）、`fe-ui-002-a/b1/b2/b3`（3+5+9+15=32/32）、`fe-003`（6/6）及四目标构建重验。

---

## 4. 四目标构建与相对 R1 包体增量

| 目标 | 配额 | 退出码 / 耗时 | 文件数 (vs R1) | 主包 B (vs R1) | `resources` B (vs R1) | 其他分包 B | 总量 B (vs R1) | `bundleDigestSha256` | 校验 |
|---|---|---|---|---:|---:|---:|---:|---|---|
| `wx-v1-dev` | `1/1` | `0` / `141.1s` | `583` (`+57`) | `2,844,890` (`+20,554`) | `3,636,709` (`+258,736`) | `0` | `6,481,599` (`+279,290`) | `60283e235e1c831c48738ae29cfc5ded8ff859c4ac6b23a4de790582d2f686df` | `OVERALL: PASS`（`17/17` 正例 + `12/12` 静态 + `NEG-01/02/03 REJECTED`） |
| `web-mobile-fe003-dev` | `1/1` | `0` / `204.6s` | `578` (`+57`) | `6,560,664` (`+259,752`) | — | — | `6,560,664` (`+259,752`) | `41f9a714c80e4f99bfb845719e1ac07fac36609d9edbd455ca034ecb26bff04c` | `OVERALL: PASS` |
| `web-mobile` (`PRODUCTION_UNBOUND`) | `1/1` | `0` / `120.8s` | `578` (`+57`) | `6,538,893` (`+259,758`) | — | — | `6,538,893` (`+259,758`) | `fbc93f9728f66b2f779eae8a310945e41113ff897242332a889e7a765c5c7227` | `OVERALL: PASS` |
| `wechatgame` (`PRODUCTION_UNBOUND`) | `1/1` | `0` / `119.8s` | `590` (`+57`) | `2,831,172` (`+20,545`) | `3,636,709` (`+258,736`) | `2,597` (`+0` `spike-pack`) | `6,470,478` (`+279,281`) | `5ce5cbd66b0a93241d13f84c6867cceb86edb8379ec8bc72d6f07837be823b5b` | `WeChat Audit 10/10 PASS` · `OVERALL: PASS` |

全部构建基于同一干净固定候选 `2b229b80cca74f16051b5d81e99b7f2b76bcbd25`，构建后工作区保持干净。`resources` 分包增量 `+258,736 B` 主要对应新增 19 张 B4 分层 PNG（原始 `219,743 B`）及元数据/清单；主包增量约 `+20.1 KiB` 对应 B4 表现层模块。

---

## 5. `B4-10`（`B3-R1-OBS-02`）独立复验摘要

| 阶段 | 本地时间 (`+08:00`) | 源/副本文件数 | SHA-256 匹配 | 差异与说明 |
|---|---|---:|---:|---|
| **`T1`** | `2026-12-25T22:29:15` | `583 / 583` | **`583 / 583`** | 复制完成未配置，零增删改 |
| **`T2`（独立）** | `2026-12-25T22:49:02` | `583 / 583` | **`582 / 583`** | **`ideOpenedYet=false`**；仅 `project.config.json` 的 `appid` 键变化（值已脱敏），零新增/缺失 |
| **`T3`** | `2026-12-25T22:52:54` | `583 / 585` | **`582 / 583`** | IDE `2.02.2612242 Nightly` 打开后写回配置键并新增 `project.private.config.json`（`664 B`）与 Electron 诊断警告日志 `debug.log`（`3,599,904 B` / `20,454` 行，已核源且未入库）；游戏代码与资源 **100% 字节一致** |
| **`T3-POST`** | `2026-12-25T23:28:30` | `583 / 585` | **`582 / 583`** | 全部实测完成后复核，与 `T3` 完全一致，游戏代码与资源零变动 |

---

## 6. 遗留观察项、未完成事项与停止声明

1. **轻微非阻塞视觉观察项**：`OfflineReportsCard` 的副标题 `RepSubSummary` 在渲染长 UUID `report.id`（如 `622efa24-90d8-412e-8961-516fb6bea1b5:report:26`）时，在 `430×900` 经 `SHRINK` 自动缩小避开按钮，在更宽 Web 视口中右端轻微紧贴 `上一份` 按钮（见 [after_web_fe003_dev_reopen_report.png](evidence/b4/after/after_web_fe003_dev_reopen_report.png)）。建议后续视觉精修时在副标题缩写展示、明细弹窗保留完整 ID；本轮不改动已验证固定候选。
2. **微信 `debug.log`**：由 `2.02.2612242 Nightly` 启动自动生成的 Electron `archive.cc:195` 警告日志，未入库。
3. **历史延期状态**：`B3-R1-OBS-02` 历史记录保留 `EVIDENCE_GAP` 不追改；本轮 `B4-10` 独立复验证据已归档待主控复核。
4. **未完成事项**：`NONE`；**未同步事项**：待本次 `DELIVERY-B4-01` 推送并完成远端 Git blob SHA-256 独立复算后确认。
5. **停止声明**：交付状态 **`FE_UI_002_B4_READY_FOR_OWNER_PREVIEW`**。本机已保留经过核验的微信试玩副本供负责人试玩（具体路径仅在交付回执中提供）。交付即停，不启动综合独审、冻结、合并、tag、真机调试、上传、预览分发或发布。
