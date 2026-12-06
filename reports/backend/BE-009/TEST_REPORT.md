# BE-009 测试报告

环境为 Windows NT 10.0.19045.0，PowerShell 7.6.9、Node v24.20.0、npm 11.4.2、TypeScript 5.9.3、Git 2.50.1.windows.1。带测试数量的历史命令合计 813 通过、0 失败、0 跳过。

| 命令 | 退出码 | 通过 / 失败 / 跳过 | 原始日志 |
|---|---:|---|---|
| npm run verify | 0 | 82 / 0 / 0 | [verify.txt](evidence/verify.txt) |
| npm run verify:be001 | 0 | 199 / 0 / 0 | [verify-be001.txt](evidence/verify-be001.txt) |
| npm run verify:be002 | 0 | 155 / 0 / 0 | [verify-be002.txt](evidence/verify-be002.txt) |
| npm run verify:be003 | 0 | 40 / 0 / 0 | [verify-be003.txt](evidence/verify-be003.txt) |
| npm run verify:be004 | 0 | 64 / 0 / 0 | [verify-be004.txt](evidence/verify-be004.txt) |
| npm run verify:be005 | 0 | 25 / 0 / 0 | [verify-be005.txt](evidence/verify-be005.txt) |
| npm run verify:be006 | 0 | 45 / 0 / 0 | [verify-be006.txt](evidence/verify-be006.txt) |
| npm run verify:be007 | 0 | 60 / 0 / 0 | [verify-be007.txt](evidence/verify-be007.txt) |
| npm run verify:be008 | 0 | 137 / 0 / 0 | [verify-be008.txt](evidence/verify-be008.txt) |
| npm run typecheck | 0 | 类型检查 | [typecheck.txt](evidence/typecheck.txt) |
| npm run build:cocos | 0 | 构建 | [build-cocos.txt](evidence/build-cocos.txt) |
| npm run typecheck:cocos | 0 | Cocos 消费端类型检查 | [typecheck-cocos.txt](evidence/typecheck-cocos.txt) |
| node --test tests/integration/curve-consistency.test.ts | 0 | 6 / 0 / 0 | [curve-consistency.txt](evidence/curve-consistency.txt) |
| npm run verify:be009 | 0 | 42 / 0 / 0，Node 与 Cocos ESM 消费通过 | [verify-be009.txt](evidence/verify-be009.txt) |
| npm audit --json --registry=https://registry.npmjs.org/ | 0 | 0 已报告漏洞。默认镜像安全端点返回 HTTP 404 | [官方 Registry 审计](evidence/npm-audit-official.txt) |

新增红证据来自目标导出缺失的编译/装载验证，绿证据来自同入口及后续真实文件运行。最后一个合法鱼缸槽位的回归也单独记录。[仓库红](evidence/persistence-red.txt) · [仓库绿](evidence/persistence-green.txt) · [应用红](evidence/application-red.txt) · [鱼缸槽位红](evidence/tank-slot-red.txt) · [鱼缸槽位绿](evidence/tank-slot-green.txt)。

Node ESM 和 Cocos ESM 在 Node 的真实文件建档与重开属于本轮双产物消费验证。真实微信运行域和浏览器标签页另见 [验收矩阵](ACCEPTANCE_MATRIX.md)。
