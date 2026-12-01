# FE-001-R3 验证记录

## 公司 LLM 已执行，本轮核对的机械证据

机械工作区 E:/idle-fishing-r3-fe001-verify 的 HEAD 与冻结 SHA 相同。外部日志在 E:/idle-fishing-fe001-verify-logs；逐份日志哈希与结果摘录见 evidence/mechanical-index.json。13 条工程命令的最终包装退出均为 0，依据为冻结报告与对应实际日志。本次没有重新执行整套工程命令。原 Web 首次受 ELECTRON_RUN_AS_NODE 影响，成功重试覆盖首次日志，冻结报告保留失败原因；Chrome 重试记录单列。

|复用日志|结果|
|---|---|
|01-npm-ci.log|安装完成|
|02-build-contracts.log|契约构建|
|03-verify-contracts.log|3/3|
|04-build-cocos.log|Cocos 共享模块|
|05-fe001-node-tests.log|28/28 Node|
|06-build-web.log|Web 构建；Creator 原始码 36|
|07-typecheck.log|类型检查 0 错|
|08-fe001-web-e2e.log|9/9 Chrome|
|09-s0-frontend-node.log|36/36 Node|
|10-s0-web-e2e.log|40/40 Chrome|
|11-build-wechat.log|微信构建；Creator 原始码 36|
|12-verify-wechat.log|10/10 静态|
|13-s0-backend-verify.log|82/82 后端|
|14-r1-node-review.log|R1 Node 20/20|
|15-r1-chrome-review.log|R1 Chrome 21/21|
|16-r2-delta-node.log|X 4/4|
|17-r2-delta-chrome-retry1.log|XW 12/12 + 2|
|18-r2-delta-platform-retry6.log|Y 3/3 + 2|

## Codex 实际独立执行

Windows，Node v24.20.0，真实 Chrome CDP。隔离目录见 evidence/execution-root.txt；在其中的 reports/review/FE-001-R3/evidence 执行。只读复制机械工作区的 FE-001 编译 JS 与 Web 实际构建，逐文件比对见 zero-drift.json。七个原脚本与 R1/R2 Git 归档、整改证据及机械工作区逐字节一致，哈希在 inputs.json。没有改写历史断言或覆盖机械结果。

|命令|退出码|本轮实测|
|---|---:|---|
|node --test delta-node.mjs|0|X01–04 全通过；seq 为 [4,5]，X02 请求数 0，X04 保持 C。|
|node --test --test-name-pattern=N09 node-review.mjs|0|N09 通过，保留当前目标与回执一致时的合法重新核对。|
|node delta-chrome.mjs|0|12 项增量及 2 项启动全部通过，含 XW02/03/04 拒绝，XW05 完整凭证一次，XW06 STANDARD 一次。|
|node delta-platform.mjs|0|3 项增量及 2 项启动全部通过；Y01 为零次，Y02 旧手势失效。|
|node --test focused-node.mjs|1|10 项，3 通过、7 失败；Z01–09，见 Z.log。|
|node --test controls.mjs|0|3/3，异常后合法重试、初始化待决销毁、普通恢复 READY 迟到对照。|
|node focused-web.mjs|1|首次 DevTools 启动超时；原脚本重试完成，G01–04 通过，G05 失败。完整结果见 G-attempt2.log 和 focused-web-results.json。|

测试服务只记录实际收到的请求和可控回执，不代前端拦截。Z03/09 仅注入一次读取失败，后续读恢复正常。视图异常没有等同为永久锁死。新增 Web 输入均由 CDP 派发，HIDE/SHOW 走页面可见性事件。未调用私有手势方法。未连接真实后端或微信真机，也未验证实际磁盘写入。

补充所有权对照 C04：`node --test failure-reentry.mjs` 退出 0，业务失败后同步进入下一操作，调用序号同样保持 [4,5]。

补充真实 DOM 记录：`node gesture-trace.mjs`，结果 gesture-trace-2.json，完整运行退出 1。跟踪尾部 {"n": 1, "after": 1, "dom": {"trace": [["touchstart", true], ["touchmove", true], ["touchend", true], ["mousedown", false], ["mouseup", false]], "enabled": true}}。
