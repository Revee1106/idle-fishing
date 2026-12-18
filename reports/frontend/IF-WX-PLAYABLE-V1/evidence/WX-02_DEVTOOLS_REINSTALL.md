# 微信开发者工具重装与恢复记录（2026-12-18）

- 触发：项目负责人卸载家机微信开发者工具后，要求“重新安装”。
- 下载来源：微信官方下载重定向（稳定版），得到 `wechat_devtools_2.02.2612010_win32_x64.exe`。
- 安装包校验：
  - 大小：191,697,128 字节；
  - SHA-256：`f4d0957195f213b0e1c3fc39e7614fa7eda9cab2069b3300b69f702e88664465`；
  - Authenticode：`Valid`，签名者 `CN=Tencent Technology (Shenzhen) Company Limited`。
- 安装：官方 NSIS 安装包静默安装（`/S`），退出码 `0`，安装回原安装目录；安装后元数据版本为 `2.02.2612010`。
- 启动验证：
  - 启动成功，无崩溃；窗口出现并显示项目列表/登录界面；
  - 项目负责人重新微信扫码登录；
  - 后续导入准备好的仓库外隔离副本，项目窗口标题显示 `idle-fishing-wx-v1-dev - 2.02.2612010 Stable`；
  - 控制台状态 `调试器 - Errors: 0, Warnings: 1`（1 条非阻断警告）。
- 历史保留：此前的启动崩溃、Crashpad 转储与复启失败记录仍保存在 `WX-02_08_DEVTOOLS_BLOCKER.json` 与 `WX-02_08_DEVTOOLS_RELAUNCH_RETRY.md`，不覆盖、不改写。
