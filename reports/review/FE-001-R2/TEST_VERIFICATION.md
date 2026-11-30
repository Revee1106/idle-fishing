# FE-001-R2 独立测试验证

环境 {"system": "Windows-10-10.0.19045-SP0", "node": "v24.20.0", "npm": "11.4.2", "typescript": "5.9.3", "python": "3.14.3"}。执行根 E:\fe001-r2-run-0nkghsqb，从冻结候选的 503 个跟踪文件逐字节复制到空目录；依赖和 Web/微信产物均为本轮新生成。使用 C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe 和 C:/Program Files/Google/Chrome/Application/chrome.exe。在 Web 构建生成声明后运行类型检查。原始探针沿用目录层级，无路径适配或断言改写。

|命令|退出码|结果|日志|
|---|---:|---|---|
|`npm ci --ignore-scripts --no-audit --no-fund`|0|依赖安装成功|[run-01.log](evidence/run-01.log)|
|`npm run build:contracts`|0|契约构建成功|[run-02.log](evidence/run-02.log)|
|`npm run verify:contracts`|0|3/3|[run-03.log](evidence/run-03.log)|
|`npm run build:cocos`|0|共享模块构建成功|[run-04.log](evidence/run-04.log)|
|`node tests/frontend/fe-001/run-fe001-tests.mjs`|0|23/23|[run-05.log](evidence/run-05.log)|
|`npm --prefix apps/game-client run build:web`|0|官方 Web 构建成功，原始退出 36|[run-06.log](evidence/run-06.log)|
|`npm --prefix apps/game-client run typecheck`|0|0 错误|[run-07.log](evidence/run-07.log)|
|`node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir=E:\idle-fishing-r2-fe001\reports\review\FE-001-R2\evidence\fe-web`|0|6/6|[run-08.log](evidence/run-08.log)|
|`npm --prefix apps/game-client run test:frontend`|0|36/36|[run-09.log](evidence/run-09.log)|
|`node tests/frontend/fe-000/verify-web-build.mjs --out-dir=E:\idle-fishing-r2-fe001\reports\review\FE-001-R2\evidence\s0-web`|0|40/40|[run-10.log](evidence/run-10.log)|
|`npm --prefix apps/game-client run build:wechat`|0|官方微信构建成功，原始退出 36|[run-11.log](evidence/run-11.log)|
|`npm --prefix apps/game-client run verify:wechat`|0|静态审计 10/10|[run-12.log](evidence/run-12.log)|
|`npm run verify`|0|82/82|[run-13.log](evidence/run-13.log)|
|`node --test reports/review/FE-001-R2/evidence/node-review.mjs`|0|20/20|[run-14.log](evidence/run-14.log)|
|`node reports/review/FE-001-R2/evidence/chrome-review.mjs`|0|21/21|[run-15.log](evidence/run-15.log)|

## 独立增量

从执行副本的 reports/review/FE-001-R2/evidence 运行以下三个脚本。每个脚本的失败用例均已记录，测试工具完整执行。

|命令|退出码|实际结果|
|---|---:|---|
|node --test delta-node.mjs|1|4 项，X01、X02、X04 失败，X03 通过|
|node delta-chrome.mjs|1|12 项增量，XW03 失败，其余通过；另有两项启动检查通过|
|node delta-platform.mjs|1|3 项增量，Y01 失败，Y02/03 通过；另有两项启动检查通过|

## 原版 41 项

R1 为 Node 7/20、Chrome 9/21；R2 48 项历史证据原样验证。独立记录器的写方法不模拟后端拒绝能力。实际运行的四个脚本 SHA-256、两种构建产物哈希见 evidence/final-proof.json。

- ✔ N01 pending command must not share seq (9.2998ms)
- ✔ N02 pending command must not share seq (0.7818ms)
- ✔ N03 old successful reply must preserve newest read projection (1.9868ms)
- ✔ N04 failure/new user intent reads fresh metadata without replay or asset delta (3.9628ms)
- ✔ N05 fixed revision state matrix and independent persistence gates (1.9015ms)
- ✔ N06 pending initialize should hold new business intent (0.8486ms)
- ✔ N07 explicit old credential with no confirmable preview is blocked locally (1.4469ms)
- ✔ N08 explicit credential in RUNNING/READY is blocked locally (0.6541ms)
- ✔ N09 unchanged applicable preview, repeated click, drift response, no automatic reconfirm (1.2527ms)
- ✔ N10 explicit stale credential after refreshed preview is rejected before send (1.033ms)
- ✔ N11 new game single flight, forbidden states and successful projection (1.7591ms)
- ✔ N12 retryable new game refusal in DELETED restores rendered entry state (0.4737ms)
- ✔ N13 pending new game holds commands across pre-reply publication (0.4502ms)
- ✔ N14 lifecycle cleanup across command, initialize, new game and recovery (1.2177ms)
- ✔ N15 notices, repeated report reads, listener isolation and unsubscribe (1.4509ms)
- ✔ N16 unbound production shell / invalid Mock opt-in (2.0631ms)
- ✔ N17 disposed page context stays disposed after navigating back to same page ID (1.1835ms)
- ✔ N18 current command metadata is BACKGROUND while delivery to UI is pending (0.339ms)
- ✔ N19 current ReadApi has left DELETED before next UI notification (0.3272ms)
- ✔ N20 incompatible freeze reason does not authorize corrupt confirmation (0.3696ms)
- W01 default S0 boot — PASS
- W02 compiled factory injection and unbound entry — PASS
- W03 actual pointer reaches dispatch — PASS
- W04 real Reports navigation and repeated enter — PASS
- W05 recovery route from Reports — PASS
- W06 gesture on A must not authorize B — PASS
- W07 pending gesture blocks second recovery — PASS
- W08 locked fishing button consumes no UI action — PASS
- W09 locked action never reaches ApplicationApi — PASS
- W10 same-page standard recovery is reachable — PASS
- W11 DELETED route from Reports — PASS
- W12 double new game sends once — PASS
- W13 DELETED retry presents available action — PASS
- W14 initializing route from Reports — PASS
- W15 narrow asymmetric safe rectangle contains entire toolbar — PASS
- W16 automatic viewport resize refreshes mounted shell — PASS
- W17 explicit landscape layout accepts pointer — PASS
- W18 platform visibility events reach injected API — PASS
- W19 destroying mounted node detaches its view — PASS
- W20 explicit teardown / recreate / compiled iteration — PASS
- W21 READY without preview clears current reconfirm instruction — PASS

真实后端联调和 FE-001 微信真机 NOT_RUN，T09 真实广告延后 BLOCKED。
