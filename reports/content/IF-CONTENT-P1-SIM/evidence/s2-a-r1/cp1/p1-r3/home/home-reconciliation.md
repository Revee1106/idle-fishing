# P1-R3 家中机单点补证 · 结论（本机 UNKNOWN）

2026-12-16 · 目标：2026-12-15 北京时间 23:52–23:56 前后，CP1 E01 第二次 supervise（worker 遇 reserved.json EEXIST、未产生新真实域；首轮 supervisor 写入 2026-12-15T15:52:17.253Z）的原始调用记录。

## 结果

**UNKNOWN（本机不存在该记录）**。原因经证据确认：本会话主机不是晚间执行机——硬件指纹（i5-8250U/19.8GiB/C:251G）与 CP0 记录（i5-8600K/16GiB/C:232G）不同；本机 Qoder run/segment/transcript/tool-output、Electron 日志（UTC 14–16 零行）、Prefetch（无 21:00–24:00 的 Qoder/Node 执行）、PowerShell 历史（最后 14:16）、仓库 reflog（无晚间条目）与 Qoder 存储时间戳均证明当晚无任何本机活动（详见 `machine-identity.md`、`search-inventory.txt`）。

## 未取得项（家中机待检清单）

如后续在真实家中桌面机执行，按相同方法定位并交付：
1. 原始调用身份与命令（tool_call_id + command）。
2. 开始/结束时间与毫秒差（tool.shell.started / tool.execution.finished 配对）。
3. 执行状态与是否完整返回（finished.data.status；无配对即无完整返回证据）。
4. 脱敏片段与来源校验值（日志路径、文件 SHA 前缀、行号/seq）。
建议检索顺序：`~/.qoder-cn/logs/sessions/**/segments/`（23:40–24:00 窗口）→ 对应 run 的 `qodercli.log`（UTC 15:40–16:00）→ `E:/QoderData/logs/<run>/main.log` 同窗口 → `host-actions`/`tool-outputs` 当晚条目。不得将首轮回执、文件冲突、备注、事件正文或 Git 时间差当作返回证明；不得重跑。

## 边界遵守

未改账本（blob 全程 2d67df2d…）、未裁定任何上界、未重复公司机补证、未动源码/测试/清单/真实运行。第二次 supervise 的 76,000 ms 预留继续保留、实耗维持 UNKNOWN；状态 P1_R3_BUDGET_BLOCKED / S2A_R1_CP1_BLOCKED 不变。本轮补证成本单列于 `supplement-costs.txt`，不入账。
