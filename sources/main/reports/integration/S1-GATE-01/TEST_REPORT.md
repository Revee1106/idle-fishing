# S1-GATE-01 联合测试报告（TEST_REPORT）

- 环境：Windows 10，Node `v24.20.0`，npm `11.4.2`，Python `3.14.3`，jsonschema `4.26.0`，Git `2.50.1.windows.1`，Cocos Creator `3.8.8`，Chrome `158.0.8127.37`。
- 构建前已清除本进程 `ELECTRON_RUN_AS_NODE`；Cocos 原始退出码 `36` 与包装退出码分别记录。
- 所有构建均使用联合集成提交源码重新执行，未复用 BE/FE 旧构建产物。

## 1. 集成工程命令（19 条）

| # | 命令 | 包装退出 | 关键结果 | 日志 |
|---|---|---:|---|---|
| 1 | `npm ci --ignore-scripts --no-audit --no-fund` | 0 | added 6 packages | `evidence/logs/01-npm-ci.log` |
| 2 | `npm run typecheck:contracts` | 0 | 通过 | `02-typecheck-contracts.log` |
| 3 | `npm run build:contracts` | 0 | 通过 | `03-build-contracts.log` |
| 4 | `npm run typecheck:config` | 0 | 通过 | `04-typecheck-config.log` |
| 5 | `npm run build:config` | 0 | dist + 声明 | `05-build-config.log` |
| 6 | `npm run typecheck:contracts:consumers` | 0 | Node + Cocos 消费者 | `06-typecheck-consumers.log` |
| 7 | `npm run test:be001` | 0 | **137/137** | `07-test-be001.log` |
| 8 | `npm run verify:be001` | 0 | **137/137** | `08-verify-be001.log` |
| 9 | `npm run verify:contracts` | 0 | **137/137**（定义含 test:be001） | `09-verify-contracts.log` |
| 10 | `npm run verify` | 0 | **82/82**（S0 后端） | `10-verify.log` |
| 11 | `npm run build:cocos` | 0 | 9 `.mjs` + 9 `.d.mts` | `11-build-cocos.log` |
| 12 | `node tests/frontend/fe-001/run-fe001-tests.mjs` | 0 | **32/32** | `12-fe001-node-tests.log` |
| 13 | `npm --prefix apps/game-client run build:web` | 0 | 成功（Cocos 原始 36） | `13-build-web.log` |
| 14 | `npm --prefix apps/game-client run typecheck` | 0 | **0 错误** | `14-typecheck-client.log` |
| 15 | `node tests/frontend/fe-001/verify-fe001-web.mjs` | 0 | **11/11**，consoleErr=0，pageErr=0 | `15-fe001-web-e2e.log` |
| 16 | `npm --prefix apps/game-client run test:frontend` | 0 | **36/36**（S0 前端） | `16-s0-frontend-node.log` |
| 17 | `node tests/frontend/fe-000/verify-web-build.mjs` | 0 | **40/40**，consoleErr=0，pageErr=0 | `17-s0-web-e2e.log` |
| 18 | `npm --prefix apps/game-client run build:wechat` | 0 | 成功（Cocos 原始 36） | `18-build-wechat.log` |
| 19 | `npm --prefix apps/game-client run verify:wechat` | 0 | **10/10** 静态审计 | `19-verify-wechat.log` |

### 命令覆盖关系

- `verify:be001` 覆盖 2/3/4/5/6/7；`verify:contracts` 覆盖 2/3/6/7。重复执行用于独立留证，不改变测试构成。
- `verify` 覆盖根 `typecheck`、`build:cocos`、`typecheck:cocos`、S0 `test`（82）。
- 未为匹配预期数量删除或修改任何测试。

## 2. 联合定点回归

### 2.1 后端（联合构建 `packages/game-config/dist`）

| 项目 | 命令 | 退出 | 结果 |
|---|---|---:|---|
| R3 原 16 项探针 + N01/N10 | `node r3-audit.mjs`（适配根路径） | 0 | **16/16 MATCH**；N01 全冻结；N10 导出面隔离 |
| 标准 Schema 33 项 | `python -X utf8 r3-oracle.py` | 0 | **33/33** 一致 |
| 高精度 Decimal 34 项 | 同上 | 0 | **34/34** 一致（不含已登记 ISS-007 刀锋值） |
| R4 定向边界 26 项 | `node r4-targeted.mjs`（适配根路径） | 0 | **26/26** |
| R4 扩展 Schema 12 项 + 严格门禁 | `python -X utf8 r4-gate-and-schema.py` | 0 | **12/12**；门禁 16/16 + 33/33 + 34/34 全部通过 |

适配仅替换 `VERIFY_ROOT`；输入、用例与断言未改。证据：`evidence/logs/20..23-*.log`、`evidence/backend/*.json`。

### 2.2 前端（联合构建与编译产物）

| 套件 | 命令 | 退出 | 结果 |
|---|---|---:|---|
| focused-node | `node --test focused-node.mjs` | 0 | **10/10** |
| controls | `node --test controls.mjs` | 0 | **3/3** |
| failure-reentry | `node --test failure-reentry.mjs` | 0 | **1/1** |
| focused-web | `node focused-web.mjs` | 0 | **7/7**（G05 1→2） |
| gesture-trace | `node gesture-trace.mjs` | 0 | **8/8**（G06 2→3） |

合计 **29/29**。Chrome 测试前已清理本次 harness 残留进程，未影响用户浏览器。证据：`evidence/logs/24..28-*.log`、`evidence/frontend/*.json`。

## 3. 关键结果汇总

- BE-001 **137/137**；FE-001 Node **32/32**；FE-001 Chrome **11/11**；S0 后端 **82/82**；S0 前端 Node **36/36**；S0 Chrome **40/40**；微信静态 **10/10**；类型检查 **0 错误**；公共契约 172 声明消费（`npm run verify:contracts` 内含消费者类型检查，契约测试 3/3）。
- 联合回归：BE 16/16 + 33/33 + 34/34 + 26/26 + 12/12；FE 29/29。

## 4. 未执行

真实后端 `ApplicationApi` 联调、微信真机、真实广告、正式发行隔离与真机性能：均未执行，按原门禁保留。
