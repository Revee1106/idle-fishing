# FE-UI-001 · Checkpoint D 测试报告（草稿，归档前补最终数据）

- 候选：`7a634657e3d404ecef0137f70910b3de1aa7eea5`（detached 干净构建目录 `E:\idle-fishing-fe-ui-001-checkpoint-d-build`，tree `ef0815b38dff85d556645eea10301ed81a561c6b`）。
- 环境：Windows 10.0.19045 x64；Git 2.50.1；Node v24.20.0；npm 11.4.2；TypeScript 5.9.3（lockfile）；Cocos Creator 3.8.8；Chrome 159.0.8154.58；PowerShell 5.1。
- 所有命令在构建工作区真实执行；日志原始文件见 evidence/checkpoint-d/build、tests；浏览器证据见 browser、screenshots。

## 1. 安装与类型检查

| 步骤 | 命令 | exit | 耗时 |
|---|---|---|---|
| D01 | `npm ci` | 0 | 4s |
| D02 | `npm run typecheck:cocos` | 0 | 26s |
| D03 | `npm --prefix apps/game-client run typecheck` | 0 | 223s（含真实 Cocos 声明生成） |

## 2. 六目标构建（既有 build-cocos.mjs 包装器）

| 目标 | wrapper exit / Cocos raw | 耗时 | 文件 | 字节 | digest（bundle） | 可信 provenance |
|---|---|---|---|---|---|---|
| web-mobile | 0 / 36 | 260s | 143 | 4,082,150 | 535973169d40… | PASS |
| wechatgame | 0 / 36 | 328s | 155 | 3,994,108 | 69e6738dc9f6… | PASS |
| web-mobile-fe003-dev | 0 / 36 | ~340s（后台） | 143 | 4,103,933 | 20e5a49bc835… | PASS |
| web-mobile-fe002-dev | 0 / 36 | 340s | 25 | 2,802,076 | f51e4dfb3b88… | PASS |
| web-mobile-fe001-dev | FAIL / 34 | 189s；重试 341s | 0（清理） | 0 | - | FAIL（打包脚本阶段，确定性） |
| web-mobile-s0 | 0 / 36 | 169s | 154 | 3,505,600 | 97953d571a11… | PASS |

五份 provenance 的 frontendCandidateSha 均为 7a634657…，BE-009 冻结指纹 verified。

## 3. 门禁

- 六目标可信来源总控：`verify-build-artifacts.mjs` OVERALL FAIL（5 PASS + fe001-dev FAIL；与 C 记录同源）。
- 四目标隔离（web-mobile / fe002-dev / wechatgame / fe003-dev）：structural PASS；`--verify-artifact-provenance` full PASS（finalArtifactIntegrityVerified=true）。
- 微信静态（wechatgame）：10/10 PASS。
- BE-009 runtime：`sync-be009-runtime.mjs --build` 160 文件（80 mjs+80 d.mts），`--strict-cache` VERIFIED_TRUSTED_BUILD_CACHE；合并清单 3353d7f4…、contracts 索引 cfa162f6…（与历史一致）。
- favicon：GET / → 200（2158B）；GET /favicon.ico → 404（历史保留，仅记录）。
- 历史测试后复验：ALL6 再次 5/6（fe001-dev FAIL）；四目标 full provenance PASS；strict-cache PASS；工作树 dirty=0；五目标 digest 与测试前一致。

## 4. 历史 Node 回归（11 组 142 项）

N00 fe-000 36/36；N01 fe-001 32/32；N02 fe-002 19/19；N03 fe-002-r1 11/11；N04 fe-002-r2 6/6；N05 fe-002-r3 5/5；N06 fe-002-r4 5/5；N07 fe-002-r5 3/3；N08 fe-003 6/6；N09 fe-003-r1 13/13（361s）；N10 r2-02-provenance 6/6（535s）；合计 142/142，0 fail。

## 5. FE-UI-001 专项

N11 `run-fe-ui-001-tests.mjs`：33/33 PASS，0 fail（含 A 7/B 4/B-R1 8/C 7/CR1 新增 7 与各子断言）。

## 6. FE-003 Chrome 与生命周期

- H00 持久化 25/25 PASS（440s，totalChecks=25，failures=[]）。
- H01 R2 Chrome 10/10 PASS。
- H02 R1 Chrome 7/7 PASS（153s）。
- H03 R3 RecoveryOwner GREEN 8/8 PASS（92s，OVERALL=PASS，Chrome 控制台零错误）。
- OBS-05 lifecycle 18/18 PASS（11s，隔离副本内执行，原件未被覆盖）。
- 正式产物 gate 7 项对照：6/7 PASS；`positive_verify_all6_targets_pass` FAIL（原因=fe001-dev）。
- R3 产物来源 11 项：11/11 PASS（5998s；含 Scenario 10 历史 1d7e7e8 候选反例，历史构建目录实存于本机 E:\\idle-fishing-review-output，真实执行并通过）。
- 历史负向隔离 X01：PASS（预期非零）。对 E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build 实跑 audit-build-isolation：exit=1，overallStatus=FAIL，web-mobile/wechatgame 均命中 formal_zero_dev_modules_registered 与 formal_zero_dev_markers_in_artifacts（DevConfigFixture/DevRuntimePorts/Fe002DevBootEntry/MockApplicationApi/__FE002_DEV_HARNESS__ 等），与历史记录一致。

## 7. BE-009 冻结回归

`npm run verify:be009`：exit 0（169s）。测试 246/246 PASS，fail 0；Node/Cocos 消费者检查 PASS；dist smoke PASS。历史 246/813/1059 数字仅作对照，本轮实测以上。

## 8. 真实浏览器（开发包 web-mobile-fe003-dev，默认 ticker、真实时钟、独立新档）

- d3-core：4 份真实报告（合法钓鱼 + 正常离开/重开）；首次点击更早一页到最旧报告；停钓 IDLE 连续 11s 选中不变、revision 117→160、tick 25→68、0 复位；资产签名不变；明细开/关；返回再翻页保持；三视口选中保持。
- d3-cr1b：四轮 hide→8s→show 真实离线结算（fishingMs 9835 等）；首次翻页直达第 4 份（report:6→report:3，page 0→1）；10s 阅读只读签名一致（assetsUnchanged=true）；删档取消保留 4 报告与选中；确认删除 DELETED、player=null、报告清零；显式新档 世代1→3、epoch 变更、金 300；新世代报告前缀不同。
- d3-flows：购买（×1/-10、×5/-50）、装备切换与合法拒绝（NOT_OWNED）、付费饵消耗（5→3）、策略保存（retain rule 生效）、加点（20→19、力量 0→1）、锁定+批售取消/确认、收藏/图鉴/成就/统计、广告不可用零收益、后台离屏报告（ms 9554/成功5）、重开持久化（金/等级/鱼护/身份一致）。
- d3-long / d3-long2：25 格（56.9s 满仓、横幅、批售 24 条 644 金、恢复后再次捕获）与 60 格（130.8s 满仓、批售 53 条 1473 金）长流程；扩容 -100/-250；鱼缸 -30 金与入缸（usedSpace 3、fishCount 1）。
- d3-sizes：360×640 与 320×568 真实导航、翻页、明细、购买（-10 金各一次）。
- d3-formal：正式包 `PRODUCTION_UNBOUND`、零 dev harness、禁用导航点击零效果。

## 9. 性能初测（浏览器，非真机）

正式包 web-mobile（无头 Chrome 159，430×900 DPR2，软件光栅）：
- 冷启动 ready 7687ms；热重载 ready 6606ms；DOMContentLoaded 1421ms；资源 59 项 / 3,539,543 B；first-paint 1388ms。
- rAF 10s 采样：215 帧，avg 46.7ms/帧（≈21.4fps），p95 66.7ms，max 83.4ms。
- 内存：usedJSHeap 33.0MB / 上限 4GB。
- 正式包入口被 PRODUCTION_UNBOUND 阻断，导航交互不适用；后台恢复 uiReady=true（180ms 内恢复 ready 标志）。

开发包 web-mobile-fe003-dev（可操作界面）：
- 冷启动 ready 11094ms；热重载 18822ms（本轮与 r3-01 长构建相邻，噪声偏高）。
- rAF：166 帧/10s，avg 60.35ms（≈16.6fps），p95 83.2ms。
- 内存 usedJSHeap 20.4MB。
- 交互延迟：导航 556–1135ms（首页/鱼护 556/586ms，商店 1135ms 首开）；开始垂钓命令回执≈3.9s（含首帧命令队列）；停止垂钓 settle 本探针 21.5s 超时（该探针点击时正值满仓暂停抖动；既有场景 d3-diag4 实测 FIGHTING→IDLE 约 1 帧级、d3-core 多轮停止均正常，见对应 JSON）。
- 后台：hide 8s→show 后 ticker 恢复（≈15s，含离线结算生成 2 份报告）。

限制：无头 Chrome、软件渲染、单机单浏览器，FPS 显著低于常规 GPU 浏览器；不代表微信真机与多机型性能，不设新绝对阈值，正式性能仍按 ISS-003/发行前门禁保留。

## 10. 结论

- 除 web-mobile-fe001-dev 确定性构建失败与历史保留项（favicon 404、微信工具/真机）外，D 全部必验项在本轮实测通过；X01 历史负向控制已实际补跑并通过。
- 历史与专项测试 0 失败；构建与来源门禁除已知目标外全部 PASS；构建后复验零漂移。
