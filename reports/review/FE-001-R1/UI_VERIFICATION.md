# FE-001-R1 真实 Chrome UI 验证

在本轮 Cocos Creator 3.8.8 编译的 Web 包运行 Chrome 158.0.8127.37。独立测试包含 21 项断言，9 项通过、12 项失败。鼠标坐标由实际按钮节点经 Canvas 摄像机投影至浏览器 CSS 坐标，使用 CDP Input.dispatchMouseEvent 执行按下和松开。状态更新与接口结果由隔离夹具控制。截图为浏览器直接捕获，未加标记。完整坐标、组件状态及调用参数见 [原始记录](evidence/chrome-review.json)。

## 正常启动与测试挂载

正常导航到构建首页、等待 S0 初始化后，Canvas 直接子节点为 Camera、CodeFirstRoot、SpikeModalOverlay、StorageRecoveryOverlay。默认启动的是 S0。在任何正式壳测试注入之前截图。[默认场景](evidence/default-s0.png)

开发方脚本 `tests/frontend/fe-001/verify-fe001-web.mjs:224` 等待 `__SPIKE_HARNESS__.ready`，然后通过 System.import 取正式工厂、测试模块、视图和工厂工具。脚本第 274 行尝试隐藏 SpikeRoot，本次实际名称为 CodeFirstRoot；第 298 行自行 addChild，第 302、340、362、368 行直接调用控制器，第 382 行显式更新视口。6/6 支持编译加载、投影、截图和显式清理成功，不能证明默认正式游戏启动、按键门禁或自动旋转。

独立测试 W02 通过正式工厂注入独立记录器，手动创建 FormalShellView 并添加到实际 Canvas，隔离测试时隐藏确认存在的 CodeFirstRoot。无绑定的工厂返回 PRODUCTION_UNBOUND、player=null、初始化失败。绑定后得到的 PRODUCTION_REAL 是工厂的注入模式字段；本轮服务为审核用记录器。开发方产物中含 Mock，正式工厂及控制器均无到测试模块的导入。

## 三种视口实测

| CSS 视口 | 条件及操作 | 实际结果 |
|---|---|---|
| 390×844 竖屏 | T=47、B=34。真实点击 Start Fishing、Reports、恢复和新建 | 开始命令到达接口；Reports 重复进入栈深为 2，订阅数为 1。漂移和锁定按钮出现下述失败 |
| 320×568 窄屏 | L=70、T=35、B=20。显式传入布局，测按钮真实边缘 | 文本记录 L=70，但开始按钮 x=17.96 至 157.49，侵入左侧安全区 52.04 CSS px。截图可以直接看到左侧标题和按钮未平移。[窄屏截图](evidence/narrow-safe-insets.png) |
| 844×390 横屏 | 从窄屏改变真实浏览器尺寸，然后分别在手动 applyViewport 前后观测 | 自动阶段仍报告 320×568 PORTRAIT。手动应用 L/R=44、B=21 后，开始按钮约 x=322.01 至 420.24，真实点击命中。文字集中于中央窄栏，小字号可见；未制定主观字号合格阈值。[横屏截图](evidence/landscape-real-pointer.png) |

## 恢复确认手势

| 操作 | 后端预览与 UI | 实际请求 |
|---|---|---|
| 发布 A 并让界面绘制 | epoch=review-a、物理 rev=5，屏幕仅显示 canConfirm=true、rev=5，未呈现 warning 或世代 | 0 次确认 |
| 在 A 的确认按钮上按下 | 保持同一手势；更新为 B，epoch 及两项摘要已改变，物理 rev 仍为 5 | 松开前未额外触发用户确认 |
| 松开鼠标 | 两份详情文字相同，仍显示 canConfirm=true、rev=5 | 1 次 CONFIRM_CORRUPT_MARKER，参数 token=test-token-b、epoch=review-b |
| 请求仍在途时再点 | W07 的请求总数保持 1 | 重复提交已被控制器拦住 |

[按下前的预览 A](evidence/portrait-preview-A.png) · [松开后提交 B 的画面](evidence/portrait-release-after-drift.png) · [W06 完整凭证与前后文字](evidence/chrome-review.json)

## 其余交互

- **锁定与失败反馈**　W08/W09 中 Cocos Button.interactable 为 true。点击 LOCKED 钓鱼按钮改变最后命令错误码，业务接口调用数保持不变。W12 连点两次新建只到达一次；W13 返回 BUSY 后仍是双 DELETED，文字却为 LOCKED。
- **状态页**　从 Reports 更新为 RECOVERING、DELETED、INITIALIZING，W05/W11/W14 均读到实际 route=reports。状态栏正确变化，DELETED 时确实可新建；报告页工具栏没有返回按钮。W10 的普通冻结页面同样缺少 STANDARD 恢复按钮。
- **平台生命周期**　W18 用受控的 document.visibilityState 和 visibilitychange 事件驱动现有 Web 平台通道。S0 日志确实观测到 HIDE/SHOW，正式壳的注入接口记录为空。本项验证事件接线，未执行真实微信切后台。
- **销毁、重建和 Set/Map**　W19 以原生 node.destroy 销毁节点，等待跨帧后再次发布事件，失效 Label 的 string 仍被更新。W20 显式 dispose、重新挂载、切页，再销毁控制器与路由时，订阅数归零。W04/W06 的通知与路由事件在真实 Babel 产物中到达，未复现已修复的 Set 空遍历问题。W21 重建后在 READY 仍显示对旧预览的重确提示。
- **开发方的原始 UI 证据**　缺少单独命名的 UI_VERIFICATION.md，但 TEST_REPORT、清单、JSON、竖横屏截图覆盖正常渲染、通知与回执、漂移拒绝的文字呈现。本轮独立补测发现实际输入、安全几何及生命周期覆盖不足。原证据保留；同一开发脚本的本轮复跑输出在 [独立输出目录](evidence/fe-web/)。

