# B4-GAP-01 / B4-DEFECT-01 · 隔离 Web 实时运行与持久化重开记录

- 固定构建候选：`8eaf75a9aa353264f407bee472516f0ad63b83c7`（目标 `web-mobile-fe003-dev`）
- 隔离域：`dev.fe003.b4r1.1798283366530`（全新 Chrome profile，本地回环静态服务，**zeroClockOffset=true, zeroInjection=true**，零直接写档）
- 浏览器控制台：`0` 游戏/JS 异常；仅 1 条本地静态服务 404（`favicon.ico`）。

## 1. 自然生成 4 份真实报告（`reportsCreated`）

| 报告 ID | effectiveFishingMs | XP | goldIn | successes |
|---|---:|---:|---:|---:|
| `a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:9` | 5979 | 171 | 71 | 3 |
| `a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:5` | 6539 | 220 | 114 | 3 |
| `a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:4` | 6482 | 162 | 0 | 3 |
| `a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:1` | 5813 | 245 | 100 | 3 |

## 2. 真实 `Page.reload` 持久化重开与 `B4-DEFECT-01` 验证

- 重载前：`reportCount=4`、`physicalRev=29`
- 重载后：`persistenceStatus=READY`、`runState=RUNNING`、`physicalRev=34`、`reportCount=5`、`welcomeVisible=False`（**无误弹旧报告！**）
- 后续真实新报告到达：`welcomeReportId=a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:14`、`welcomeVisible=True`

## 3. 首次点击「更早一页」直接命中第 4 份真实报告

- 预期第 4 份：`a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:5`
- 实得：`a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:5`
- **`firstClickHitFourth=True`**（截图：`after/after_web_b4r1_reports_page1.png`、`after/after_web_b4r1_reports_4th_selected.png`；副标题短 ID 与 `上一份` 间距清晰无拥挤，含 `明信片` 手动重开入口）

## 4. 停钓前台持续阅读（`11,123 ms` 真实墙钟）

| 采样 | UTC 时间 | monoDeltaMs | tick | rev | physicalRev | 选中 ID | page | staleReset | gold | nextSeq |
|---|---|---:|---:|---:|---:|---|---:|---:|---:|---:|
| `stopped_0` | `2026-12-26T11:10:30.190Z` | 37 | 15 | 92 | 40 | `...:5` | 1 | 0 | 585 | 5 |
| `stopped_1` | `2026-12-26T11:10:32.410Z` | 2257 | 24 | 101 | 40 | `...:5` | 1 | 0 | 585 | 5 |
| `stopped_2` | `2026-12-26T11:10:34.626Z` | 4474 | 32 | 109 | 40 | `...:5` | 1 | 0 | 585 | 5 |
| `stopped_3` | `2026-12-26T11:10:36.838Z` | 6685 | 41 | 118 | 40 | `...:5` | 1 | 0 | 585 | 5 |
| `stopped_4` | `2026-12-26T11:10:39.058Z` | 8906 | 50 | 127 | 40 | `...:5` | 1 | 0 | 585 | 5 |
| `stopped_5` | `2026-12-26T11:10:41.276Z` | 11123 | 59 | 136 | 40 | `...:5` | 1 | 0 | 585 | 5 |

- 停钓段增量：`tick 15→59 (+44)`、`rev 92→136 (+44)`、`physicalRev 40→40`、`gold 585→585`、`stoppedNextSeqDelta=0`、**全程锁定第 4 份 `report:5`，`staleReset=0`**。

## 5. 垂钓中前台持续阅读（`11,098 ms` 真实墙钟）

| 采样 | UTC 时间 | monoDeltaMs | tick | rev | physicalRev | 选中 ID | page | staleReset | gold | lv/xp | nextSeq |
|---|---|---:|---:|---:|---:|---|---:|---:|---:|---|---:|
| `active_0` | `2026-12-26T11:10:42.588Z` | 18 | 60 | 139 | 41 | `...:5` | 1 | 0 | 585 | Lv.6/231 | 6 |
| `active_1` | `2026-12-26T11:10:44.792Z` | 2222 | 69 | 148 | 41 | `...:5` | 1 | 0 | 600 | Lv.6/277 | 6 |
| `active_2` | `2026-12-26T11:10:47.014Z` | 4444 | 78 | 157 | 41 | `...:5` | 1 | 0 | 630 | Lv.7/42 | 6 |
| `active_3` | `2026-12-26T11:10:49.237Z` | 6667 | 87 | 166 | 41 | `...:5` | 1 | 0 | 649 | Lv.7/95 | 6 |
| `active_4` | `2026-12-26T11:10:51.451Z` | 8881 | 96 | 175 | 41 | `...:5` | 1 | 0 | 663 | Lv.7/140 | 6 |
| `active_5` | `2026-12-26T11:10:53.668Z` | 11098 | 105 | 184 | 41 | `...:5` | 1 | 0 | 690 | Lv.7/203 | 6 |

- 垂钓中段增量：`tick 60→105 (+45)`、`rev 139→184 (+45)`、`gold 585→690`、`xpInLevel 231→277→42→95→140→203`（真实自然升级 Lv.6→Lv.7）、**全程锁定第 4 份 `report:5`，`staleReset=0`**。
- 第 5 份真实新报告（`a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:20`）到达：`welcomeVisible=True`、`gold=769`、`Lv.8`（截图：`after/after_web_b4r1_welcome_postcard.png`）。
