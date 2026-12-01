# FE-001-R4 测试核验

## 执行身份与产物来源

Windows、Node v24.20.0，真实 Headless Chrome 158.0.8127.37，通过 Chrome DevTools Protocol 输入。审核仓库与公司机械复跑仓库的 HEAD 均为 85964bb6b192854fef3c02a2968bd4905c1f94c9。后者的 apps、tests、packages 对 HEAD 无差异；其工作区另有一张既存的 default-s0.png 跟踪差异。字节核验使用干净审核候选的开发清单，本次未写入机械复跑目录。

从 E:/idle-fishing-r4-fe001-verify 复制 Web 目录 36 个文件、Node 编译目录 6 个文件到隔离目录 E:/fe001-r4-review-x8la0ame。Web 构建日志 06 记录的目标路径、36 个文件和 2,248,650 字节与实物一致。两目录源与副本逐文件 SHA-256 相同。又将同 SHA 源码在临时输出目录独立编译，应用项目原有相对 ESM 导入后缀规则后，6/6 编译文件一致。完整命令、输出与文件哈希见 evidence/compile-id.json、compile-id.log 和 input-identities.json。Web 使用公司实构建，本轮独立启动 Chrome 加载副本。

候选整改清单的 73 项原始字节均匹配。12 份历史脚本与 R3 归档一致，也按最早所属 R1/R2/R3 归档逐字节比对。两套真实输入脚本的原有断言均保留；附加输入能力探针作为独立脚本保存。

## Codex 本轮独立执行

工作目录为 E:/fe001-r4-review-x8la0ame/reports/review/FE-001-R4/evidence。每个用例组的原始输出、命令、工作目录、退出码及耗时分别保存在 evidence 下的 .log 与 .run.json。以该目录的原始脚本和相同产物布局可复现。

| 命令 | 实际通过 | 退出码 | 对应证据 |
|---|---:|---:|---|
| node --test focused-node.mjs | 10/10 | 0 | focused-node.log |
| node --test controls.mjs | 3/3 | 0 | controls.log |
| node --test failure-reentry.mjs | 1/1 | 0 | failure-reentry.log |
| node focused-web.mjs | 7/7 | 0 | focused-web.log、focused-web.json |
| node gesture-trace.mjs | 8/8 | 0 | gesture-trace.log、gesture-trace.json |
| node --test r4-boundaries.mjs | 9/9 | 0 | r4-boundaries.log |
| node r4-input.mjs | 8/8 边界断言，另有 2/2 启动对照 | 0 | r4-input.log、r4-input.json |
| node --test --test-name-pattern "^X0[14]" delta-node.mjs | 2/2 指定用例 | 0 | x01-x04.log |
| node --test --test-name-pattern "^N09" node-review.mjs | 1/1 指定用例 | 0 | n09.log |

### 注入点与可观测结果

- 原始 Z09 在完成后的第二次 persistence 调用才抛错。当前实现首读正常时即可发布，旧脚本该次正常返回只证明回归结果。新增探针在底层请求已发出、回执尚未交付时替换读取器：首次 persistence 读取确实抛错 1 次，共读 2 次，正常恢复可操作投影，API 调用仍为 1。commandMetadata 的单次注入同样得到 2 次读、1 次抛错、1 次 API 调用。
- 持续 metadata 故障准确记录 2 次读、2 次异常。返回原成功回执，最近命令仍成功，四写门禁全闭且无旧忙状态。修复读取器并发布正常状态后可再次操作，API 计数仍为 1。可选 player 读取故障的对照仅影响展示数据。
- 销毁已挂起的 INIT 后，底层结算前经过一个事件循环轮次，两个调用者均未结算；底层最终成功、业务失败或拒绝三种情形，两个调用者随后均得到 SHELL_DESTROYED。状态对象保持为销毁时的对象，底层订阅者已释放。开始通知内销毁另测，底层调用为 0。存活实例在异步拒绝后可合法重新初始化。
- Chrome 原始 G02/G03/G04 的请求数均为 1→1，G05 为 1→2，G06 为 2→3。新增探针用 CDP 发出真实按下、触摸、取消和抬起，只通过事件捕获观测能力与监听公开 Cocos 节点事件。原生环境的静止触摸漂移确实产生 firesTouchEvents=true 的 mousedown/mouseup，捕获到 mouseup 后 Cocos CLICK 已发生但调用数仍为 0；随后独立鼠标点击增至 1。真实 touchCancel 序列没有生成派生鼠标，随后两次独立点击从 1 到 2 到 3。
- 在同一 Chrome 上分别遮蔽 pointerType、sourceCapabilities 或两者，记录保留原生事件来源及受信标记。单项可用时新鼠标均可用。双缺失加 touchCancel、无派生事件时，首个鼠标被保守消费，第二次成功（10→10→11）。这项是能力缺失模拟。支持目标内的实际 Chrome 原生输入未见该现象，其他内核与真机仍未验。

## 公司 LLM 机械复跑证据

核验目录 E:/idle-fishing-r4-fe001-verify-logs 的 01 至 23 原始日志；全文字节指纹、历史脚本身份和结构化结果索引见 evidence/input-identities.json 及 mechanical-checks.json。

| 日志 | 核实内容 |
|---|---|
| 01–04 | 安装完成、契约构建、契约 3/3、Cocos 共享模块产物生成。 |
| 05–08 | FE-001 Node 32/32；Web 构建产物检查成功；严格类型检查输出无诊断；FE-001 Chrome 11/11。 |
| 09–13 | S0 前端 Node 36/36、Chrome 40/40、微信构建与静态审计 10/10、S0 后端回归 82/82。后端结果只作已有集成证据。 |
| 14–23 | 按日志顺序 20、21、4、14、5、10、3、1、7、8 项通过，共 93/93。XW02–05、Y02 及生命周期对照有具名断言和实际观测值。 |

公司给出的 13 条外层工程命令退出码均为 0。原日志能独立核实运行输出、断言及产物，部分 stdout 文件未记录 shell 退出码，无法单凭其字节还原该元数据。日志 06 与 11 直接记录 Cocos 子进程原始状态 36，以及包装器执行产物检查后返回 SUCCESS。以上工程命令沿用机械复跑，本轮的退出码另列于前表。

实际检查两份 Web JSON 的 assertions、failures、consoleErrors、uncaughtExceptions 和关联 PNG。11 与 40 项断言均成功。FE-001 新增两项的实测为无派生事件时 3→3→4→5，以及有派生事件时 5→5→6→7，凭证匹配。后者 DOM 轨迹明确记录 mousedown/mouseup 的 firesTouchEvents=true。开发脚本 755、805 行附近的成功断言主要检查请求数与凭证，轨迹是附带数据；本轮额外对派生事件确实出现进行了显式断言。

真实后端联调、微信真机、真实广告及真机性能均未在本轮执行。
