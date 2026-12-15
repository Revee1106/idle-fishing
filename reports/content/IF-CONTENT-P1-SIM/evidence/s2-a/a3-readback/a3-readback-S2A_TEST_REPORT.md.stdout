# IF-CONTENT-P1-SIM · S2A 测试报告

固定候选 `7559ca1df2c577699af3ae05d47dfefefb863d4c`。依锁安装、三个构建、TypeScript 检查及 7 项最后一次静态单测通过，npm audit 输出 0 漏洞。A1 早期类型检查、Node strip-only 反例及 A2 修订后的通过记录保留。静态测试和拒绝型 CLI 探针未创建模拟档。

## 实际模拟

| 运行 | seed32 | 状态 | 自然虚拟 ms | 终态 | 实机 ms | 峰值 RSS bytes | 原始证据 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| a3-h01 | 1 | COMPLETE | 86400000 | 47 | 1166 | 122626048 | [运行证据](evidence/s2-a/a3-h01/summary.json) |
| a3-h02 | 1 | COMPLETE | 86400000 | 95 | 3609 | 257146880 | [运行证据](evidence/s2-a/a3-h02/summary.json) |
| a3-h03 | 1 | COMPLETE | 86400000 | 188 | 9513 | 282017792 | [运行证据](evidence/s2-a/a3-h03/summary.json) |
| a3-h04 | 1 | COMPLETE | 86400000 | 936 | 44980 | 525021184 | [运行证据](evidence/s2-a/a3-h04/summary.json) |
| a3-h05 | 1 | COMPLETE | 86400000 | 936 | 47410 | 518848512 | [运行证据](evidence/s2-a/a3-h05/summary.json) |
| a3-h06 | 1 | COMPLETE | 86400000 | 95 | 3662 | 264527872 | [运行证据](evidence/s2-a/a3-h06/summary.json) |
| a3-h07 | 1 | COMPLETE | 604800000 | 14950 | 907075 | 728719360 | [运行证据](evidence/s2-a/a3-h07/summary.json) |
| a3-d01 | 89 | COMPLETE | 660000 | 15 | 933 | 112635904 | [运行证据](evidence/s2-a/a3-d01/summary.json) |
| a3-d02 | 89 | COMPLETE | 660000 | 15 | 992 | 117739520 | [运行证据](evidence/s2-a/a3-d02/summary.json) |
| a3-d03 | 89 | COMPLETE | 660000 | 15 | 899 | 112881664 | [运行证据](evidence/s2-a/a3-d03/summary.json) |
| a3-f01 | 1 | COMPLETE | 600000 | 18 | 856 | 119021568 | [运行证据](evidence/s2-a/a3-f01/summary.json) |
| a3-f02 | 1 | COMPLETE | 600000 | 18 | 870 | 115105792 | [运行证据](evidence/s2-a/a3-f02/summary.json) |
| a3-f03 | 1 | COMPLETE | 600000 | 18 | 819 | 121155584 | [运行证据](evidence/s2-a/a3-f03/summary.json) |
| a3-f04 | 1 | COMPLETE | 600000 | 20 | 802 | 118673408 | [运行证据](evidence/s2-a/a3-f04/summary.json) |
| a3-f05 | 1 | COMPLETE | 600000 | 18 | 765 | 115478528 | [运行证据](evidence/s2-a/a3-f05/summary.json) |
| a3-f06 | 1 | COMPLETE | 600000 | 18 | 857 | 122011648 | [运行证据](evidence/s2-a/a3-f06/summary.json) |
| a1-c01-89 | 89 | COMPLETE | 1000 | 0 | 215 | 84037632 | [运行证据](evidence/s2-a/a1-c01-89/summary.json) |
| a1-c02-89 | 89 | COMPLETE | 210000 | 5 | 416 | 85340160 | [运行证据](evidence/s2-a/a1-c02-89/summary.json) |
| a3-c03-89 | 89 | COMPLETE | 28800000 | 769 | 12672 | 422182912 | [运行证据](evidence/s2-a/a3-c03-89/summary.json) |
| a3-c04-89 | 89 | COMPLETE | 28800000 | 849 | 15204 | 427966464 | [运行证据](evidence/s2-a/a3-c04-89/summary.json) |
| a3-c05-89 | 89 | COMPLETE | 240000 | 6 | 264 | 87441408 | [运行证据](evidence/s2-a/a3-c05-89/summary.json) |
| a3-c06-89 | 89 | FAIL | 0 | 0 | 145 | 66850816 | [运行证据](evidence/s2-a/a3-c06-89/summary.json) |
| a3-c07-89 | 89 | COMPLETE | 0 | 0 | 173 | 85516288 | [运行证据](evidence/s2-a/a3-c07-89/summary.json) |
| a3-c08-89 | 89 | COMPLETE | 70000 | 1 | 225 | 84303872 | [运行证据](evidence/s2-a/a3-c08-89/summary.json) |

C02 原始摘要的虚拟时长和终态为每域最大值，跨域核算另计磁盘 210,000ms/5 终态、受控失败域 60,000ms/1 终态。C03、C04 的组摘要同样为域最大指标，各离线区间以原始报告为准。实际日志及退出码在 a1/ 与 a3/。

## 日历、现金和重复性

| 样本 | 最后确认现金 | 最后确认 XP | 有效 ms | 离线暂停 ms | 额度外 ms | 期末仓级 | 自动售实际入账 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| a3-h01 | 37 | 222 | 1713652 | 27686348 | 57000000 | wh.30 | 0 |
| a3-h02 | 68 | 482 | 3407592 | 55392408 | 27600000 | wh.30 | 0 |
| a3-h03 | 598 | 875 | 6751921 | 79648079 | 0 | wh.30 | 0 |
| a3-h04 | 3089 | 3998 | 34301419 | 24498581 | 27600000 | wh.30 | 3408 |
| a3-h05 | 2674 | 3998 | 34301419 | 24498581 | 27600000 | wh.60 | 3243 |
| a3-h06 | 68 | 482 | 3407592 | 55392408 | 27600000 | wh.30 | 0 |
| a3-h07 | 81495 | 72826 | 506609499 | 56790501 | 41400000 | wh.240 | 68039 |

H01、H02、H03 代表每天 1、2、4 次计划登录，期限上另有一次真实终点返回，未执行新一轮玩家命令。H04/H05 比较的是策略包。H05 的成本和收入与 H04 可成对描述，此轮各有一个固定种子，缺少总体分布证据。H05/H07 24h 终点以前轨迹一致。D01/D02/D03 参考调度对照一致。归一化仅排除注册标签和同一终点的前缀标识，实际业务凭证和资产保留。

未见的里程碑在已到期限的样本中保留右删失。失败样本保留实际退出状态。固定分位工具采用 nearest-rank 和 Kaplan–Meier，同刻事件先于删失。只读验证实际拒绝重复 run-id、seed0、seed101、未批准 seed100、路径穿越和 B2 计划。轨迹审计与对照结果见 [trajectory-audit.stdout](evidence/s2-a/a3/trajectory-audit.stdout)，统计分位和删失见 [sample-statistics.stdout](evidence/s2-a/a3/sample-statistics.stdout)，确认后台边界的可恢复累计量见 [backfilled-boundaries.stdout](evidence/s2-a/a3/backfilled-boundaries.stdout)。

## 专项实证

C03 单个真实生产切片观察到 60 个实际终态，旧窗口保留 50。连续 8 小时自动售路径 769 个终态，默认 STOP 邻例走到满仓并暂停。C04 观察到 1,671 笔真实流水，其中 1 笔在后台会话之前、1,670 笔在真实后台会话内，旧末态只保留最近 1,000 笔。C05 分别确认手售、6 笔自动售及补货，参考饵价单报。C06 负例选择使用免费饵零权鱼种，固定候选未提供该鱼，断言失败并退出 1，最终端点/体色/物理综合结果未归档。C07 青鱼 RECORD 零权、GIANT 正权，免费鳜鱼零权、合法虾饵正权。C08 在 318 次模型词检查范围内取得钱袋替代事件，正式入账 +20，原 attempt 重送返回 STALE_COMMAND。受控模型词检查没有增加自然样本。

## 资源

普通累计虚拟 1,125,180,000ms，短属性累计虚拟 3,600,000ms。所有已有运行摘要的模拟墙钟累计 1054.522s，实测最高峰值 RSS 728,719,360 bytes，原始轨迹 143,131,242 bytes。进程级实机外层计数和证据量详见 [a3-execution-index.json](evidence/s2-a/a3/a3-execution-index.json) 和 [resource-totals.json](evidence/s2-a/a3/resource-totals.json)。专项各真实域累计虚拟 87,051,000ms，经独立核账有 1,662 个正式确认终态。A1 RSS 为当时采样最大值，A3 RSS 采用进程高水位。失败和未知资源保留原始记录。

A2 在固定锁与最终工具候选上完成 npm audit 并返回 0 漏洞。A3 两次重复查询遇 npm registry TLS 中断，保留原始退出码 1。A2 到 A3 未变更包清单、锁文件或模拟器候选源码。
