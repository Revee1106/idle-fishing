# FE-002-R1 测试报告（TEST_REPORT）

## 1. 测试分层与真实性声明

本报告严格区分 5 类测试证据，绝不混同统计或将桥接/受控测试宣称为真机/真实玩家交互通过：
1. **控制器与构建配置单元测试**
2. **真实 BE-008 应用层端到端测试（Node + 未修改 `dist/cocos/*.mjs` + 受控内存/故障端口）**
3. **调试桥驱动的 Cocos Web Chrome 回归测试**
4. **真实玩家按钮交互测试（Chrome CDP 原生 `Input.dispatchMouseEvent` 点击，不经调试桥下发命令/导航）**
5. **正式构建产物全量静态与模块隔离审计（含对旧候选负向验证）**

运行环境：Node `v24.20.0`、TypeScript `5.9.3`、Cocos Creator `3.8.8`、Chrome `headless` (`390x844@2x`)。

---

## 2. 全量检查与分层测试结果

| 类别 | 执行命令 | 层级 | 结果 | 统计 | 证据 |
| --- | --- | --- | :---: | --- | --- |
| BE-008 正式产物编译与烟测 | `npm run build:contracts && npm run build:config && npm run build:cocos && npm run build:application && npm run build:cocos:application && npm run smoke:be008:dist` | 真实引擎构建与消费 | **PASS** | exit 0；146 文件 / 73 `.mjs`；manifest SHA-256 `18e45170...` | `evidence/logs/01-smoke-be008-dist.log`、`evidence/green/green-runtime-provenance.json` |
| 客户端 TS 类型检查 | `npm --prefix apps/game-client run typecheck` | 静态类型 | **PASS** | 0 errors | `evidence/logs/02-client-typecheck.log` |
| FE-000 历史回归 | `node tests/frontend/fe-000/run-node-tests.mjs` | 单元测试 / Mock-WX / Mock-DOM | **PASS** | **36 / 36 PASS** | `evidence/logs/03-fe000-36.log` |
| FE-001 历史回归 | `node tests/frontend/fe-001/run-fe001-tests.mjs` | 控制器单元测试 | **PASS** | **32 / 32 PASS** | `evidence/logs/04-fe001-32.log` |
| FE-002 历史回归 | `node tests/frontend/fe-002/run-fe002-tests.mjs` | A 类单元(7) + B 类真引擎 E2E(12) | **PASS** | **19 / 19 PASS** | `evidence/logs/05-fe002-19.log` |
| FE-002-R1 新增验收测试 | `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | 真实 BE-008 应用层 E2E + 受控漂移端口 | **PASS** | **11 / 11 PASS**（P1-02: 8 组覆盖 10 场景；P1-03: 3 组覆盖 8+ 场景） | `evidence/logs/06-fe002-r1-11.log` |
| 微信内置构建审计（历史） | `node tests/frontend/fe-000/verify-wechat-build.mjs` | 正式构建产物静态审计 | **PASS** | **10 / 10 PASS** | `evidence/logs/07-wechat-builtin-10.log` |
| 微信静态产物审计（历史） | `node tests/frontend/fe-002/audit-fe002-wechat.mjs` | 正式构建产物静态审计 | **PASS** | **8 / 8 PASS**（仅静态，不宣称真机通过） | `evidence/green/green-wechat-static-audit.json` |
| 正式产物隔离审计（正向） | `node tests/frontend/fe-002-r1/audit-build-isolation.mjs` | 正式与开发构建全量模块/标记/清单审计 | **PASS** | **3 目标 PASS** | `evidence/logs/08-build-isolation-positive.log`、`evidence/green/green-build-isolation-audit.json` |
| 正式产物隔离审计（负向） | `node tests/frontend/fe-002-r1/audit-build-isolation.mjs --build-root=E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` | 审计工具负向识别验证 | **PASS（按预期失败）** | exit 1（检出旧候选 18 模块 / 26 标记） | `evidence/logs/09-build-isolation-negative.log`、`evidence/green/negative-old-candidate-audit.json` |
| FE-002 原 Chrome E2E | `node tests/frontend/fe-002/verify-fe002-web.mjs` | 调试桥驱动 Cocos Web E2E | **PASS** | **14 / 14 PASS** + 14 张截图 | `evidence/green/fe002-web-e2e/web-e2e-report.json` |
| P1-03 漂移重确认真实 UI | `node tests/frontend/fe-002-r1/probe-p1-03-corrupt-drift.mjs --mode=green` | 真实玩家鼠标点击 Cocos Web（受控漂移端口 + 真 BE-008） | **PASS** | A->B->C 连续漂移实点击恢复至 `RUNNING/READY`，0 console error | `evidence/green/ui-corrupt-drift/green-corrupt-drift-ui.json` |
| 正式阻断 + 开发玩家实操作 | `node tests/frontend/fe-002-r1/probe-real-ui-player-ops.mjs` | 真实玩家鼠标点击 Cocos Web（零 `dispatchCommand` 桥） | **PASS** | 正式包 `PRODUCTION_UNBOUND`；开发包真实点击起钓/结算/停钓/切商店/买饵 `350->340` | `evidence/green/ui-player-ops/real-ui-player-ops.json` |
| 微信 DevTools / 真机运行时 | — | 真机运行态 | **NOT_RUN** | 本机无微信开发者工具 CLI 与真机设备 | `ISSUE_REPORT.md` |
