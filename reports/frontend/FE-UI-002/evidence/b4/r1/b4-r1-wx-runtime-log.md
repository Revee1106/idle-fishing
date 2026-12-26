# B4-08 / B4-01 · 微信开发者工具三尺寸与单档完整闭环记录（B4-R1）

- 固定构建候选：`8eaf75a9aa353264f407bee472516f0ad63b83c7`（`wx-v1-dev` 补建 `run-20261226110049-80c216`）
- 运行环境：微信开发者工具 `2.02.2612242 Nightly` 本地模拟器（不推定与历史版本等效）
- 存储性质：微信 `EXPLICIT_DEV_REAL_ENGINE` 临时开发档（Web 持久化独立见 `b4-r1-web-realtime-log.md`）
- 控制台状态：全部截图全程 **`Errors: 0`**（1–2 条环境提示警告，无未捕获异常）
- 隐私脱敏：全部微信截图已对顶栏头像区域遮盖处理；不含真实 AppID、凭证或个人绝对路径。

## 1. `430×900` 单一自然测试档完整闭环（`B4-08`）

| 阶段 | 观察结果与关键数据 | 脱敏原图 (`after/`) |
|---|---|---|
| 初始自然态 | `Lv.1 · 300 金`，`STATUS_READY` | `after_430x900_home.png` |
| 简报空态 | 含新增 `明信片` 按钮，诊断默认收起 | `after_430x900_reports_empty.png` |
| 设置与诊断展开 | `rev=240 | EXPLICIT_DEV_REAL_ENGINE | 物理rev=2` | `after_430x900_settings.png` |
| 删除二次确认弹窗 | 玫瑰羊皮纸，显示目标范围/世代/指纹/过期时间/`DELETED 不自动建档` | `after_430x900_dialog_danger.png` |
| 外层遮罩防穿透 | 点击弹窗外 `策略` 胶囊位置，弹窗仍保持、未切页 | `after_430x900_scrim_blocked.png` |
| 取消删除后 | 安全取消，`Lv.1 · 300 金` 完好 | `after_430x900_after_cancel_delete.png` |
| 策略（已生效→草稿脏态→保存） | 切换 `满仓后新鱼自动出售` + `保护新纪录鱼: 开启` → `SET_POLICIES` 保存一致 | `after_430x900_policies.png` / `_dirty.png` / `_saved.png` |
| 权益与广告说明 | 5 张 `BE-010` 暂停不可用卡，无虚构奖励 | `after_430x900_ads.png` |
| 垂钓小贴士弹窗 | 只读滚动条+灯泡缝线弹窗 | `after_430x900_dialog_tips.png` |
| 自然垂钓满仓 + 待处理 | `Lv.6 · 501 金`，`8/8` + `待处理: 池塘鲤鱼 197g · 49金` | `after_430x900_home_caught.png` |
| 鱼获档案弹窗（B1 消费者） | `池塘鲤鱼 197g (纪录级) 49金 受保留策略保护` | `after_430x900_dialog_fish_archive.png` |
| 受保护鱼出售确认（B1 消费者） | 警示弹窗明确 `confirmProtected=true` / `49 金币` | `after_430x900_wh_sell_confirm.png` |
| 确认单卖 + 腾位单卖 | `501→550 金`（49金）→ `550→568 金`（18金，`7/8`），`继续垂钓` 可用 | `after_430x900_wh_after_sell.png` / `_wh_sell_second.png` |
| 返回主页恢复垂钓 | `垂钓中 · 停止垂钓`，`鱼儿上钩啦！稳住收线中...`，`Lv.6 · 568 金` | `after_430x900_home_active_fishing.png` |
| 真实 `wx.onHide()` → `wx.onShow()`（暂停期） | 真实显示 `有效垂钓 0秒 / 满仓暂停 16秒 / 0条 / +0 XP` | `after_430x900_welcome_paused_report.png` |
| 真实 `wx.onHide()` → `wx.onShow()`（活跃垂钓） | 自动弹出独立 `06` 欢迎明信片：`有效垂钓 2秒 / 满仓暂停 1分25秒 / 超限 0秒`、`成功渔获 1条 (尝试1)`、`+106 XP (+0级)`、`实际入账 0金 / 余额 568`、`鱼获估值 98金`、`亮点鱼获 1条` | `after_430x900_welcome_postcard.png` |
| 点击 `收下简报` | 只读回到 `垂钓` 主页，`Lv.6 · 568 金`（无重复发奖） | `after_430x900_after_ack.png` |
| 手动重开 `简报` | 短 ID `…:report:10` 与 `上一份` 间距清晰，含 `明信片` 按钮（说明：明信片弹层上的 `收下简报` 仅关闭弹层回主页，`SaveAndReportsPanel` 内自身按钮需在面板内点击后才变为 `已收下简报 · 返回垂钓`） | `after_430x900_reports_reopened.png` |
| `完整明细` 弹窗 | 完整未缩写 ID `2218c6c7-322b-4360-ae71-9faeefd42bd5:report:10`，逐项对账清晰 | `after_430x900_dialog.png` |
| 点击 `明信片` 手动重开 | `WelcomePostcardOverlay` 正常重开展示同一份报告 | `after_430x900_welcome_reopened_manual.png` |

## 2. `360×640` 与 `320×568` 实测（均含真实活跃垂钓生成的新报告）

- **`360×640`**（隔离自然档，报告 ID `982419d6-6ae6-4b09-90f9-e1751da7a990:report:4`）：
  - `after_360x640_home.png`、`after_360x640_welcome_postcard.png`（`有效垂钓 16秒 / 满仓暂停 31秒`、`7条 (尝试7)`、`+508 XP (+3级)`、`+50金净入账 / 余额 400`、`估值 415金`、`亮点鱼获 4条 + 新成就 2项`，零遮挡/零截断）、`after_360x640_dialog.png`、`after_360x640_settings.png`（`…:report:4` 间距清晰 + `明信片`）、`after_360x640_policies.png`、`after_360x640_ads.png`。
- **`320×568`**（隔离自然档，报告 ID `61b4332f-641e-438a-8f45-e9e6d43bc0de:report:2`）：
  - `after_320x568_home.png`、`after_320x568_welcome_postcard.png`（`有效垂钓 16秒 / 满仓暂停 27秒`、`8条 (尝试7)`、`+560 XP (+4级)`、`+100金净入账 / 余额 400`、`估值 213金`、`亮点鱼获 5条 + 新成就 3项`，零遮挡/零截断）、`after_320x568_dialog.png`、`after_320x568_settings.png`（`…:report:2` 间距清晰 + `明信片`）、`after_320x568_policies.png`、`after_320x568_ads.png`。
  - 注：`320×568` 实测中 `抛竿尝试 7次 / 成功上钩 8条` 为 BE-009 冻结引擎对切后台在途一竿的原样统计，前端 UI 如实透传未篡改。

## 3. 平台边界声明

- 微信截图不用于声称零 tick 或独立证明持久化重开；零 tick / ≥10s 持续阅读 / 删除负向拒绝由隔离 Web 实测（`b4-r1-web-realtime-log.md`）与自动化套件（`b4-r1-test-and-tsc-summary.txt`）证明。
- 原 B4 在 `360×640`、`320×568` 仅存空报告态截图，本轮对照图如实标为 `EVIDENCE_GAP`（`B4 同态截图缺失`），未以空态冒充。
