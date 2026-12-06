# FE-D06：平台持久化验证与故障恢复验收矩阵（Acceptance Matrix）

本文响应 `FE-003-PRE` §10（FE-D06），基于 BE-009 已冻结三槽存档协议定义 FE-003 实施阶段必须执行的 17 项核心业务与故障恢复验收场景，明确区分 Node、Chrome 真实 IndexedDB、Chrome 多标签页、微信模拟、微信开发者工具与真机环境。

---

## 1. 核心验收场景矩阵（17 项必测场景）

| ID | 场景 | 初始状态 | 输入操作 | 预期业务状态 | 预期持久化结果（BE-009） | 可观察 UI 行为 | 测试环境层级 | 所需真实平台能力 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **P-01** | 首次建档 | 干净隔离域（0 文件） | 启动 `initialize()` | `RUNNING`、`gold=300`、`stateRevision=0`、`nextSeq=1` | 生成 `save_generation.json`、`save_slot_0.json`、`save_history_meta.json`，无残余 `save_tx_state.json`，`physicalRevision=1` | 从 `boot` 进入 `home`，存档页显示 `READY \| 物理版本=1 \| 逻辑版本=0` | L1 Node、L2 Chrome IDB | 真实 IndexedDB + Web Locks（L2） |
| **P-02** | 已有存档重开 | P-01 已落盘存档 | 销毁实例 / `Page.reload()` 后再次 `initialize()` | 与关闭前完全一致，同 `generation/epoch` | `load()` 返回 `VALID`，不新建世代，物理与业务版本无回退 | 直接恢复到既有进度与身份，不重置为新号 | L1 Node、L2 Chrome IDB | 跨刷新真实 IndexedDB 持久化 |
| **P-03** | 购买后刷新 | `RUNNING/READY`，`gold=300, bait=0` | 真实点击商店购饵 1 个 → 等待完成 → `Page.reload()` | 刷新后 `gold=290, bait=1, stateRevision=1, nextSeq=2` | 槽位轮转写入新物理版本，回读与历史确认均成功 | 购买后余额即时刷新且刷新页面后仍为 `290 / bait=1` | L1 Node、L2 Chrome IDB | 真实鼠标点击 + IndexedDB 持久化 |
| **P-04** | 钓鱼后刷新 | `RUNNING/READY` | 点击起钓 → 推进产生至少 1 条捕获/结算 → 停钓 → `Page.reload()` | 刷新后鱼获/经验/金币/图鉴/统计与刷新前一致 | `mustCommit` 结算事务真实落盘并确认，无丢失 | 刷新后仓库/图鉴/主面板数值与刷新前一致 | L1 Node、L2 Chrome IDB | 真实 IndexedDB + 前台单驱动器 |
| **P-05** | 离线结算及报告恢复 | `RUNNING/READY` 且正在垂钓 | 触发 `HIDE`（切后台）→ 经过有效离线时长 → 触发 `SHOW` → 刷新重开 | `onHide→BACKGROUND`；`onShow` 完成分片补算→`RUNNING/READY`，产生真实 `OfflineReport`；重开仍可查且不二次发奖 | 离线开始与结束检查点真实持久化；`read.reports()` 返回持久化报告 | `SaveAndReportsPanel` 展示离线报告明细；重复翻页/刷新金币不变 | L1 Node、L2 Chrome IDB | 真实 `visibilitychange` + IndexedDB |
| **P-06** | 正常存档提交失败 | `RUNNING/READY`，已知 `rev=N` | 故障包装在写候选槽前注入 `WRITE_IO_ERROR` / `QuotaExceededError` → 执行 `BUY` | `BUY` 失败返回 `SAVE_IO`，金币未扣减，进入冻结 | `persistence=FROZEN (IO_UNAVAILABLE / WRITE_CAPABILITY_UNAVAILABLE)`，`confirmedFloor=N` 保持，原已确认槽完好 | 强制切至恢复页，显示冻结原因与已确认下限，业务按钮禁用 | L1 Node、L2 Chrome 受控故障 | 故障注入 `FilePort` 包装真实存储 |
| **P-07** | 存档提交结果不确定 | `RUNNING/READY`，`gold=300` | 在写入落盘边界后注入 `SAVE_UNCERTAIN`（分“实际未落盘”与“实际已落盘”两子案）→ 执行 `BUY` | 返回 `SAVE_UNCERTAIN`，**不提前展示成功到账**；控制器保留 1 条权威未决重试记录 | `persistence=FROZEN (SAVE_UNCERTAIN)`，`save_tx_state.json` 持久保留 | 进入冻结页，提示提交结果不确定；不显示已扣款成功 | L1 Node、L2 Chrome 受控故障 | 故障注入 `FilePort` |
| **P-08** | 正常恢复（含 D03 首提交跨刷新） | P-06 / P-07 冻结态或 D03 首提交清标失败重开 | 解除故障后点击“执行标准恢复”（`recoverStandard()`） | 恢复至 `RUNNING/READY`，零业务收益变更（`stateRevision` 不增） | 执行零收益写验证检查点并清标；D03 场景推进至 `physicalRevision=2` | 恢复成功切回正常态，展示 `lastRecovery=RECOVERED_VALID` | L1 Node、L2 Chrome IDB | 真实写入回读与清标 |
| **P-09** | 原有命令合法重试 | P-07 发生 `SAVE_UNCERTAIN` 后经 P-08 `recoverStandard()` 恢复 | 调用 `retryPendingCommand()` 及等价句柄/信封重试（含多轮等价句柄） | 无论上次是否落盘，最终均严格仅扣费一次：`gold=290, bait=1, stateRevision=1, nextSeq=2` | 幂等回执生效，无二次扣费；pending 清空为 `null`；`retainedMax=1` | UI 余额准确为 `290`，无重复扣款 | L1 Node、L2 Chrome 受控故障 | BE-009 幂等回执 + FE-002 重试体系 |
| **P-10** | 存储不可用 | 屏蔽 `indexedDB`（Web）或缺失 `wx.getFileSystemManager`（微信模拟） | 启动或执行 `initialize()` | **绝不判为 `EMPTY` 新用户**；停留在 `PRODUCTION_UNBOUND` 或 `FROZEN / IO_UNAVAILABLE` | 0 写入，不回落 `localStorage` 或内存 `Map` | 清晰展示存储不可用/阻断提示，禁止业务操作 | L1 Node、L2 Chrome、L4 微信模拟 | 真实环境屏蔽验证 |
| **P-11** | 删除及显式新建 | 1) `READY` 态；2) `FROZEN` 态（含 `SAVE_CORRUPT`/`TX_STATE_CORRUPT`） | `requestDelete()` → 弹窗二次确认 `confirmDelete(token)`（另测超时/回拨返 `CONFIRM_REQUIRED`）→ 刷新重开 → 点击 `startNewGame()` | 删后进 `DELETED`；刷新仍 `DELETED` 不自动建档；点击新建后新 `generation/epoch` 进 `RUNNING/READY`；旧世代句柄 0 dispatch 失效 | 写墓碑并清旧槽/旧事务/旧历史；过期/回拨零删除；新建从新世代 `physicalRevision=1` 起步 | 二次危险弹窗展示完整绑定与过期时间；过期提示重发起；`DELETED` 页仅“开始新游戏”可点 | L1 Node、L2 Chrome IDB | 真实 IndexedDB + 鼠标点击确认 |
| **P-12** | 同一存储域多个应用实例 | 同页面/同进程构造实例 A 与 B 指向同一 `storageDomain` | 并发发起写命令 / 恢复 / 删档 | 经 `SaveDomainLock` 串行化；后到者遇 `expectedRevision` 冲突或旧世代拒绝，**零损坏、零静默回退** | 三槽与历史单调性保持一致，无交错半写 | 冲突实例收到结构化冻结/刷新提示 | L1 Node、L2 Chrome IDB | 共享 `SaveDomainLock` + 同域存储 |
| **P-13** | 浏览器多标签页真实互斥 | Chrome 同源打开 Tab A 与 Tab B，共享同一 `storageDomain` | Tab A 与 Tab B 并发买饵/保存；另测 Tab A 持有锁期间被 CDP 强关，Tab B 接管恢复 | 至多一方成功推进版本，另一方收到冲突/冻结不覆盖高版本；Tab A 强关后 Web Lock 自动释放，Tab B 可安全扫描恢复 | 真实 `navigator.locks` 跨标签页互斥 + IndexedDB `tx.oncomplete` 线性化，0 槽位损坏 | 双方 UI 均不出现静默回档；Tab B 清晰展示冻结/恢复态 | **L3 Chrome 多标签页** | 真实浏览器双 Target + `navigator.locks` + IndexedDB |
| **P-14** | 生命周期重复通知 | `RUNNING/READY` | 连续触发 `HIDE -> HIDE` 与 `SHOW -> SHOW`（及补算中再 `HIDE/SHOW`） | 重复事件去重无副作用；仅生成 1 份离线报告，不双倍发离线额度 | 无重复离线会话提交 | 报告列表无重复条目，前台 `ticker` 启停严格唯一 | L1 Node、L2 Chrome IDB | 真实 `visibilitychange` + 单权威驱动 |
| **P-15** | 组件销毁与迟到结果 | 正在执行 `initialize` 或 `recoverSave`（锁等待前/写前/写后三点） | 触发 Cocos 组件 `onDestroy()` / `controller.destroy()` | 前两点 `CANCELLED_DESTROYED`（0 磁盘副作用）；写后安全收尾 `COMPLETED_AFTER_DESTROY`；不抛出未捕获异常 | 无孤立监听器/定时器，无毁后非法写 | 已销毁节点与弹窗绝不重新激活 | L1 Node、L2 Chrome IDB | `RecoveryOwner` + Cocos `onDestroy` |
| **P-16** | 时间异常（`CLOCK_ERROR`） | 1) `RUNNING/READY`；2) `FROZEN` 含 `corruptMarkerPreview` | 将墙钟拨回 `< highWaterMs` 后执行 `tick`/`onShow`/`recoverSave`；再拨回正常时间重试 | 返回 `CLOCK_ERROR`，不推进时间、不发收益；冻结态下**保留原诊断与确认预览**；校正后可正常恢复 | 不降 `highWaterMs`，不清原故障标记 | 展示时间异常提示且不丢失原损坏预览；校正后恢复按钮可直接工作 | L1 Node、L2 Chrome 受控时钟 | 可控时钟注入验证 |
| **P-17** | 正式与测试存档隔离 | 同源同时运行 `web-mobile-fe003-dev` 与 `web-mobile`（及预置 S0 遗留数据） | 在 dev 环境建档、购饵、删档、注错 | 正式环境 `MainGame.scene` 保持 `PRODUCTION_UNBOUND`（且命名空间完全分离）；S0 遗留数据 0 修改 | `idle_fishing_fe003_dev_v1`、`idle_fishing_prod_v1`、`idle_fishing_fs_v1` 物理隔离，零交叉读写 | 正式包隔离审计 `OVERALL: PASS`，正式入口零开发模块 | L2 Chrome IDB + 隔离审计 | 真实双构建产物 + IndexedDB 检查 |

---

## 2. 微信与真机门禁登记（如实标明，不降低标准）

| 验收项 | 环境层级 | FE-003 预期状态 | 阻塞/前提条件 |
| --- | --- | :---: | --- |
| `WeChatFsFilePort` 协议单测（ENOENT/IO 错/缺 API/沙箱） | L4 微信模拟 | **可执行（PASS 目标）** | 仅证明适配器逻辑，**不冒充微信真机** |
| `wechatgame` 真实构建 + 正式包隔离审计 | Cocos 3.8.8 CLI | **可执行（PASS 目标）** | 仅静态构建与模块隔离审计 |
| 微信开发者工具真实运行态 | L5 微信 IDE | **`NOT_RUN`**（除非外部提供已开端口测试环境） | 需测试 AppID + 开启 CLI 服务端口 + 人工扫码登录 |
| 微信小游戏可靠 `SaveDomainLock` | L5 / L6 | **`BLOCKED`** | 微信无 Web Locks / `flock`，待 `DEC-03` 裁决 |
| Android / iOS 真机运行态、内存与时钟单位 | L6 真机 | **`NOT_RUN`**（归属 `IF-012` / `ISS-002` / `ISS-003`） | 需多档 Android + iOS 真机环境 |
| 真实激励视频广告 SDK | L6 真机 + `BE-010` | **`BLOCKED`**（`ISS-001`） | 依赖 `BE-010` 与正式广告位 |
