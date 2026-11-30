# 正式 Web 产物与真实 Chrome 指针

默认 S0 启动后，通过正式工厂注入独立 ControlledApi 并挂载 Cocos 节点。截图与 CDP 请求来自本次构建。鼠标/触摸由 Chrome Input 派发。

|视口与截图|安全区 L/T/R/B（CSS px）|六个按钮外包四边 L/T/R/B（CSS px）|
|---|---|---|
|[XW01-portrait](evidence/XW01-portrait.png)|[0, 47, 390, 810]|14.52, 269.78, 375.48, 362.15|
|[XW08-narrow](evidence/XW08-narrow.png)|[70, 35, 320, 548]|79.31, 189.76, 310.69, 248.97|
|[XW10-landscape](evidence/XW10-landscape.png)|[44, 0, 800, 369]|279.04, 58.77, 564.96, 131.94|

安全区参数按场景注入；W16/XW09 在手动设置横屏 inset 之前已验证自动转向。每个按钮四角的轴对齐边界、中心、interactable 及标签保存在 delta-chrome.json。XW06/XW07 实际点击标准恢复及返回。

A 上按下后预览漂移：原 W06 核对松开时调用记录；XW02 又验证 A→B→A 时请求为零，XW04 触摸取消也为零，XW05 新触摸发送一次与后端样本完全相同的凭证。XW03 移出再移回松开仍发送 A，判为失败。Y01 普通按钮按下后实时冻结原因变化仍发送 STANDARD。Y02/03 验证旧手势不能在新挂载释放成确认，以及仅新挂载转发生命周期。XW12 同刻销毁/回执/发布/resize 无新增错误或旧视图更新。

原始 21 项的观测与截图见 chrome-review.json、portrait-preview-A.png、portrait-release-after-drift.png 等。FE-001 微信真机、真实后端联调均 NOT_RUN；静态微信产物只验证构建结构。
