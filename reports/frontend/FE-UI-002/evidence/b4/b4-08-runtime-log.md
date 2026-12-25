# B4-08 微信开发者工具同档完整闭环与多尺寸实测记录

- 固定构建候选：`2b229b80cca74f16051b5d81e99b7f2b76bcbd25`（`run-20261225142610-6f2968`）
- 运行环境：微信开发者工具 `2.02.2612242 Nightly` 本地模拟器（不推定与历史版本等效）
- 存储性质：微信 `EXPLICIT_DEV_REAL_ENGINE` 临时开发档（**明确提示重启后不保证永久保存**；Web 持久化验证独立记录于 [web-persistence-log.md](web-persistence-log.md)）
- 控制台状态：全程 **`Errors: 0`**（无未捕获异常）
- 隐私脱敏：全部截图已对顶栏用户头像位置做隐私遮盖；不含真实 AppID、凭证或个人绝对路径。

## 1. `430×900` 单一自然测试档完整闭环（`B4-08`）

全程使用真实游戏 UI，无改档、无改钟、无注入收益、无拼接不同测试档：

| 阶段 | 观察画面与关键数据 | 脱敏原图 (`after/`) |
|---|---|---|
| 初始自然态 | `Lv.1 · 300 金`，`[WX-V1] STATUS_READY` | `after_430x900_home.png` |
| 简报空态 & 默认收起诊断 | 缝线明信片 + 叶子信封空态；`存档状态正常`；诊断默认收起，风险提示始终可见 | `after_430x900_reports_empty.png` |
| 挂机策略（已生效态） | 展示当前后端已生效策略，保存按钮禁用 | `after_430x900_policies.png` |
| 挂机策略（草稿脏态） | 蜂蜜金高亮 `● 草稿已修改（尚未保存，不生效；可撤销或保存）`：切换为 `满仓后新鱼自动出售` + `保护新纪录鱼: 开启` | `after_430x900_policies_dirty.png` |
| 挂机策略（显式保存后） | 点击 `保存并应用策略 (SET_POLICIES)` 后同步生效：`✓ 当前显示与后端已生效策略完全一致`（`Lv.5 · 400 金`） | `after_430x900_policies_saved.png` |
| 设置与诊断展开 | 展开技术诊断 `[技术] rev=446 | 模式=EXPLICIT_DEV_REAL_ENGINE | 物理rev=12` | `after_430x900_settings.png` |
| 删除二次确认（危险弹窗） | 玫瑰羊皮纸 + 警示三角，`不可逆`、`目标范围`、`世代/rev`、`确认凭证指纹`、`过期时间` 及 `DELETED 不自动建档` 全明示；误点弹窗外遮罩 **零穿透**（底层页面未切换） | `after_430x900_dialog_danger.png` |
| 取消删除后 | 安全取消，清除挑战，`Lv.5 · 400 金` 完好无损 | `after_430x900_after_cancel_delete.png` |
| 权益与广告说明 | 5 张 `BE-010` 暂停不可用卡 + 锁定场记板图标，无虚构奖励、无强制广告 | `after_430x900_ads.png` |
| 垂钓小贴士弹窗 | 只读滚动条+灯泡缝线弹窗，`知道了` | `after_430x900_dialog_tips.png` |
| 自然垂钓至满仓停钓 | `Lv.5 · 400 金`，`鱼护 8/8`，`池塘鲤鱼 96g ★新纪录!` | `after_430x900_home_before_hide.png` |
| 鱼获档案弹窗（B1 消费者） | 复用 B4 缝线弹窗展示 `池塘鲤鱼 148g 巨型 37金 ★ 新纪录` | `after_430x900_dialog_fish_archive.png` |
| 鱼护腾位单卖 | `8/8 → 7/8`，`400 → 437 金`，`✓ 出售成功（获得 37 金）`，`继续垂钓` 可用 | `after_430x900_wh_after_sell.png` |
| 返回主页恢复垂钓 | 继续自然垂钓 | `after_430x900_wh_resume_home.png` |
| 满仓自动售鱼实时生效 | `8/8` 下因已保存 `SELL_NEW` 策略继续实时垂钓 | `after_430x900_home_sell_new_live.png` |
| 真实 `wx.onHide()` → `wx.onShow()` 生成离线简报 | 经小游戏胶囊 `⊙` 进入后台再由场景 `1001` 返回，自动生成 **1 份真实离线报告**：`Lv.14 · 2528 金`，`有效垂钓 1分5秒`、`暂停 0秒`、`超限 0秒`、`成功鱼获 29 条`（`尝试 29 · 空竿 0 · 替换 0`）、`+1829 XP / +3 级`、**`净入账 +982 金 (+982/-0) / 当前实时余额 2528 金`**、**`鱼获参考估值 982 金 (含自售 982 金)`**、`耗饵: 仅免费饵或无消耗`、`本次亮点: 亮点鱼获 5 条`、`广告锁值 491 金 (基数 982, 已领=false)` | `after_430x900_reports_after_show.png` |
| 离线简报完整明细弹窗 | 对账清晰：`实际净入账: +982 金（已含自动售鱼 982 金，不重复计入）`、`报告期鱼获估值: 982 金（仅供参考估值）`、`当前实时余额: 4169 金`、`BE-010 暂停不开放领取`（`Lv.17` 持续垂钓不阻塞阅读） | `after_430x900_dialog.png` |
| 点击 `收下简报` | 只读回到 `垂钓` 主页（`Lv.18 · 4244 金`），无重复发奖 | `after_430x900_after_ack.png` |
| 重新打开 `简报` | 按钮保持 `已收下简报` 禁用态，报告净额仍锁定 `+982 金 (+982/-0)`，`Lv.18 · 4258 金`（仅自然钓鱼增长） | `after_430x900_reports_reopened.png` |

## 2. 三尺寸视觉矩阵（15/15 必拍原图齐备）

- **`430×900`**：`after_430x900_reports_after_show.png`、`after_430x900_settings.png`、`after_430x900_policies.png`、`after_430x900_ads.png`、`after_430x900_dialog.png`（另附空态/脏态/已保存/危险/提示/鱼获档案/闭环过程图）
- **`360×640`**：`after_360x640_reports.png`、`after_360x640_settings.png`、`after_360x640_policies.png`、`after_360x640_ads.png`、`after_360x640_dialog.png`（另附 `after_360x640_home.png`）
- **`320×568`**：`after_320x568_reports.png`、`after_320x568_settings.png`、`after_320x568_policies.png`、`after_320x568_ads.png`、`after_320x568_dialog.png`（另附 `after_320x568_home.png`）
- **视觉观察（非阻塞优化项）**：当 `OfflineReportsCard` 展示含长 UUID 的真实报告时，`RepSubSummary` 中的完整 `report.id`（如 `622efa24-90d8-412e-8961-516fb6bea1b5:report:26`）在 430px 宽度下通过 `SHRINK` 自动缩放以避开按钮；在更宽 Web 视口中其右侧 `:report:...` 轻微紧贴 `上一份` 按钮（见 `after_web_fe003_dev_reopen_report.png`）。后续如需视觉精修，可在副标题缩写显示 ID、在明细弹窗保留完整 ID（本轮不改已冻结验证候选）。
- **平台边界声明**：微信截图不用于声称零 tick 或独立证明持久化重开；零 tick / 4 份报告 ≥10s 持续阅读 / 删除世代隔离 / `STALE_REVISION` 等由真实 BE-009 自动化 `B4-T01..T06` 与 `FE-003` `6/6` 证明。
