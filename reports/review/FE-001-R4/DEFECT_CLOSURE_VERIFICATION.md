# 缺陷关闭矩阵

“本轮独立”指 Codex 本次进程的实际执行。“机械”指从公司复跑目录核验的固定候选日志。行号以 85964bb 的源码为准。控制器位于 apps/game-client/assets/scripts/app/FormalAppController.ts，视图位于 apps/game-client/assets/scripts/ui/FormalShellView.ts。

| 编号 | R4 处置 | 直接依据 |
|---|---|---|
| R1-01 | 本轮关闭 | Z03、Z05、Z06、Z09、C01、C04 及新增有界读故障与共享初始化验证。 |
| R1-02 | 本轮关闭 | Z08、G01–G06 独立通过，机械 XW02–05 及本轮原生 CDP 证实失效确认零请求、后续新输入可用。 |
| R1-03 | 维持关闭 | 机械 N03 与新世代、revision 相关工程断言，投影仍取 metadata.revision。 |
| R1-04 | 本轮关闭 | Z02、Z07；FE-001 Node 断言覆盖 seq、revision、身份及 DELETED 漂移，以及合法动作一次。 |
| R1-05 | 本轮关闭 | Z01 在同步通知内把普通冻结改为损坏后 STANDARD 请求数为 0；机械 X02、Y01、XW06 保持。 |
| R1-06 | 维持关闭 | 机械 XW11、Y03 转发生命周期顺序及去重，G02 隐藏再显示使旧按压失效。 |
| R1-07 | 维持关闭 | 机械 W08/W09，禁用反馈及零业务调用。 |
| R1-08 | 维持关闭 | 机械 W12/W13 和工程用例验证 BUSY 后双 DELETED 的重试。 |
| R1-09 | 维持关闭 | 机械 XW07、W04/W05/W11/W14，返回与强制路由。 |
| R1-10 | 维持关闭 | 机械 XW01、XW08–10，实际几何、旋转及布局。 |
| R1-11 | 维持关闭 | 机械 XW12、Y02/Y03 与本轮 C02、销毁后迟到结果及订阅释放。 |
| R1-12 | 维持关闭 | 机械 N17，挂载上下文隔离。 |
| R1-13 / R2-04 | 维持关闭 | 独立 X04 留在 C，N09 在 B 与回执 B 一致时保留提示；Z04-READY、Z04-DELETED、C03 阻止迟到回执重新激活预览。 |
| R3-01 / P1 | CLOSED | 原始 Z01、Z02、Z07、Z08 均零请求。 |
| R3-02 / P2 | CLOSED | Z03、Z09 及首次故障、持续故障和成功回执对照全部通过。 |
| R3-03 / P2 | CLOSED | Z06、C02、销毁两种时点、同步异常与异步拒绝路径已有分立证据。 |
| R3-04 / P2 | CLOSED | 两套原始 CDP 脚本均通过，另以真实受信输入观测派生事件与引擎 CLICK 顺序。 |

## 四个写入口

| 操作 | 控制器行号，依次为开始通知、通知后读取、实际 API | 校验 |
|---|---|---|
| dispatchCommand | 660、668、722 | RUNNING、READY、generation 和 epoch 相同，seq 与 expectedRevision 等于已建 envelope；漂移后退出。 |
| recoverStandard | 825、833、855 | 保持 FROZEN 且 reason 非 TX_STATE_CORRUPT，仅有 STANDARD 分派。 |
| confirmCorruptMarkerRecovery | 985、993、1064 | 核对可确认预览及原凭证。224–263 行比较 token、domain、generation、epoch、标记摘要、物理 revision、槽位摘要。 |
| startNewGame | 1157、1165、1214 | 同时要求 runState 和 persistence.status 为 DELETED。 |

四条路径均在同步发布返回后检查 owner，随后以一次新读决定是否发送。读取失败分支不发请求。核对通过至 API 调用之间无新的订阅者通知。工程回归的调用数组与返回值断言覆盖有效和失效分支。此处计数为传至 ApplicationApi 的意图数，实际后端写入未验。

## 完成、重入与初始化

控制器 1404–1454 行将核心读取、owner 释放和发布分开。469 行只释放相同 token。1466–1505 行在核心读取失败时保留真实反馈、清除旧忙态、关闭四个写入口。1507 行起的 player、fishing、policies、inventory、reports 展示读取另有异常隔离，缺少展示数据时继续使用已验证的核心授权。独立注入 player 异常时观察到 player 为空，合法命令门禁开启，原回执成功。Z05、X01、C04 证实同步回调中取得的新 owner 仍有效。

控制器 494–588 行先取得 INIT token，再登记共享结果、发布通知。已存活实例的成功、业务失败、同步异常、异步拒绝及之后的合法重试，分别由 Z06、开发侧 32 项的对应断言及本轮 r4-boundaries 覆盖。共享语义按底层调用数和最终结果判断。destroy 的时序见 ISSUE_DISPOSITION.md。

## 手势与释放

视图 515–536 行在预览或门禁漂移时撤销确认。610–677 行区分原生指针、触摸派生鼠标和能力缺失，触摸取消保留一次等待状态；842、903 行分别保护 Cocos 触摸及鼠标按下路径。捕获期 mouseup 可先清除抑制标记，但失效按压没有授权凭证，随后到达的 Cocos CLICK 未增加请求。独立顺序证据见 r4-input.json。352–405、697–727、798 行起可追溯节点、全局输入、DOM 监听的成对释放及 dispose 清理。原始 XW04/Y02 与当前输入对照覆盖 touchcancel 与重挂载。
