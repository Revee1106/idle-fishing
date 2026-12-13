# FE-UI-001 / CHECKPOINT-B-R1 工程验证

**FE_UI_001_CHECKPOINT_B_R1_READY_FOR_PREVIEW**。在固定可信包真实完成 25 格与 60 格鱼护的跨分页闭环。等待主控预审与负责人裁决。

- 固定代码 9eded8c2c387cdd62ff7a6d2bee498bb1259ca28，单父接手归档 f899fd0ede92144dd6a8db14c4a0bf18caf4520c。接手归档单父 d9c5fb6c9d5673c6fe0f59827fcae9af616ae7c2，授权 9e8e5f2faaa2350f93479b630c15c060eb1a0491。原 B 代码 39e3219a7b188890a1d4965131ef8475d553675c，原 B 报告 673f85efcd299761f878b1b03889771af51c9d2d，main cffdf148d2693914326aba8696452d2f55058572。报告归档 HEAD 以独立远端读回为准。
- 负责人本轮确认未同步关键治理变更 NONE。Codex GPT-6.2 Sol High，实际 gpt-6.2-sol/high，原会话 01a26a09-5166-7b72-b57f-2214b0d341ea，额度 UNKNOWN。Gemini 4 Neon (High)，原会话 169ea1b6-a633-4257-986d-ce402b8b66d4，额度 UNKNOWN，为唯一实现者。正式独审 UNASSIGNED。[handoff-readback.json](evidence/checkpoint-b-r1/handoff-readback.json)
- 本机 [真实开发版预览](http://127.0.0.1:8781/)，仅监听 127.0.0.1，PID 34452。隔离构建目录 E:\idle-fishing-fe-ui-001-checkpoint-b-r1-build 的干净 detached HEAD。Node v24.20.0、npm 11.4.2、TypeScript 5.9.3、Cocos Creator 3.8.8。

如需重启，在 PowerShell 执行以下命令。

~~~powershell
C:\Python312\python.exe -m http.server 8781 --bind 127.0.0.1 --directory "E:\idle-fishing-fe-ui-001-checkpoint-b-r1-build\apps\game-client\build\web-mobile-fe003-dev"
~~~

## BR1-01～08

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| BR1-01 完整分页 | PASS | 全选、出售前与确认时完整扫描。独立以 limit 13 走公开 ReadApi，按公开 COMMON、WAREHOUSE 与被保护字段取资格，再逐 ID 对照真实选择。25 格 23 条，60 格 52 条。[browser-large.json](evidence/checkpoint-b-r1/browser-large.json) |
| BR1-02 与展示无关 | PASS | T03 覆盖仅后页有合格鱼，T04 切换到鱼缸归属、非普通和不同排序后仍纳入应选集合。实际第 20 条之后分别成交 4 和 36 条。[tests-fe-ui-001.log](evidence/checkpoint-b-r1/tests-fe-ui-001.log) |
| BR1-03 失效和一致性 | PASS | T05 复验丢弃过期整轮、从第一页有界重试。T06 覆盖中途失败、持续过期、循环游标、空页、重复鱼 ID 与总数未读完。隔离 Node 观察补证同一 revision 的 total 漂移和空游标。[projection-edge-observation.json](evidence/checkpoint-b-r1/projection-edge-observation.json) |
| BR1-04 资格及取消 | PASS | 真实应用保留手动锁定、金色异色、非普通及入缸鱼；保留策略在自动化与真实待处理流程核验。取消与无合格鱼时资产不变、未发出售指令。[browser-exclusion.json](evidence/checkpoint-b-r1/browser-exclusion.json) · [pending-recheck.json](evidence/checkpoint-b-r1/pending-recheck.json) · [browser-rejections.json](evidence/checkpoint-b-r1/browser-rejections.json) |
| BR1-05 确认安全 | PASS | T07 覆盖锁定、移入鱼缸、策略保护、报价变化和业务不可执行，确认前拒绝旧批次并按情况要求重新确认。已出售鱼从完整分页消失时，与移出鱼共用 ID 缺失分支。真实弹窗打开时 revision 36→43 且新增 1 条鱼，成交仍限原 3 条，新增鱼保留。每轮只消耗一个命令序列。[browser-revision.json](evidence/checkpoint-b-r1/browser-revision.json) |
| BR1-06 失败不提交 | PASS | T06 在全选和确认时逐案断言零 SELL_FISH、显式错误反馈及零部分选中。出售前复核的查询失败也会在确认弹窗打开前退出。真实无可售鱼有提示，未发交易。[tests-fe-ui-001.log](evidence/checkpoint-b-r1/tests-fe-ui-001.log) · [browser-rejections.json](evidence/checkpoint-b-r1/browser-rejections.json) |
| BR1-07 RED／GREEN 与真实跨页 | PASS | 独立复跑旧代码 11 通过、8 失败，新代码 19/19。Node 引擎与真实 Chrome 证据分开。合法 25 及 60 格均完整实测。[red-run.log](evidence/checkpoint-b-r1/red-run.log) · [browser-large.json](evidence/checkpoint-b-r1/browser-large.json) |
| BR1-08 保留 B 行为与门禁 | PASS | 原 11 项断言文件未变更，专项 19/19、历史 136/136。三尺寸真实批售与恢复及购买 ×1／×5、金币不足拒绝、永久装备已拥有、配置应用均复验。[exit-codes.txt](evidence/checkpoint-b-r1/exit-codes.txt) · [gate-three.json](evidence/checkpoint-b-r1/gate-three.json) |

## 真实分页与成交

| 鱼护容量 | 独立公开 ReadApi 每页数量 | 全选与成交数 | 金币及回执 | 剩余鱼获 | 截图 |
| --- | --- | --- | --- | --- | --- |
| 25 | 13 + 12 | 23（原第 20 条之后 4） | 300→904（+604） | 2 | [large/batch25-confirm-430x900.png](evidence/checkpoint-b-r1/large/batch25-confirm-430x900.png) · [large/batch25-sold-430x900.png](evidence/checkpoint-b-r1/large/batch25-sold-430x900.png) |
| 60 | 13 + 13 + 13 + 13 + 8 | 52（原第 20 条之后 36） | 654→1993（+1339） | 8 | [large/batch60-confirm-430x900.png](evidence/checkpoint-b-r1/large/batch60-confirm-430x900.png) · [large/batch60-sold-430x900.png](evidence/checkpoint-b-r1/large/batch60-sold-430x900.png) |

- 在独立 Chrome 档案、真实时间、自动 tick 和 loopback 上使用商店合法扩容至 25／60，由默认策略自然捕获至满仓，从主页进入鱼护。证据记录公开分页的实际 ID、报价、总数与 revision。每轮取消确认后，全量鱼 ID、金币、命令序列均保持。重开确认只发一笔 SELL_FISH，原选、命令、回执 ID 一致，剩余鱼获按 ID 对照。25 格保留一条手动锁定鱼和一条异色鱼，60 格保留一条手动锁定鱼及七条异色鱼。[browser-large.json](evidence/checkpoint-b-r1/browser-large.json)
- 真实解锁鱼缸并移入鱼，合法购买钓具后从深水钓位捕获非普通鱼，均没有纳入普通鱼批售。通过现有策略自然出现一条受保护待处理鱼，出售腾位后原 ID 原样入护一次，并实际从恢复及手动重启后各捕获。[browser-exclusion.json](evidence/checkpoint-b-r1/browser-exclusion.json) · [pending-recheck.json](evidence/checkpoint-b-r1/pending-recheck.json)

## RED／GREEN 原始验证

- RED 仅在独立 detached 39e3219a7b188890a1d4965131ef8475d553675c 叠加六个从新候选逐文件拷贝的测试和最小入口文件，产品实现未改。旧版 21 条只选 20，第 1 页全不合格时漏掉第 2 页 3 条，中途失败留下 20 条，T08 期望 22 条只选 19 条。退出 1，全部八个失败是实际断言。T07 在旧版先触发数量截断，确认安全分支由新候选 GREEN 覆盖。[red-run.log](evidence/checkpoint-b-r1/red-run.log) · [red-overlay-paths.txt](evidence/checkpoint-b-r1/red-overlay-paths.txt)
- T01～T07 使用实际 WarehousePanel 与 ConfirmDialog 按钮逻辑，以及公开分页／命令回执替身。Cocos loader 仅映射 cc，未替换批售逻辑。边界涵盖 0、1、20、21、25、50、51、60、65；真实引擎验证公开单页上限 50、拒绝 51。Node 同一测试体系 GREEN 19/19。[tests-fe-ui-001.log](evidence/checkpoint-b-r1/tests-fe-ui-001.log)
- T08 从空内存仓初始化，使用开发夹具和固定 seed 89，隔离时钟每步推进 1,500 ms，再以实际冻结引擎 tick 捕获及执行业务命令。断言 25 和 60 格合法扩容、锁定及鱼缸排除、超过 20 条与至少 42 条合格鱼、确认中新增鱼、取消及真实引擎成交回执。Chrome 实验另用真实时间、独立 IndexedDB 和正常按钮操作。[gemini/red-run.log](evidence/checkpoint-b-r1/gemini/red-run.log) · [gemini/green-run.log](evidence/checkpoint-b-r1/gemini/green-run.log)

## 构建、保护与历史回归

| 构建目标 | 包装脚本 / Cocos 退出 | 文件数 | 字节 | 包 SHA-256 |
| --- | --- | --- | --- | --- |
| web-mobile-fe003-dev | 0 / 36 | 143 | 4031063 | 80b252ce715e6242482c5c7177ea1dd182db7a0b9a15c0506b7fa5347640a613 |
| web-mobile | 0 / 36 | 143 | 4009287 | 26e90308dba78cfecead9d24cf9fe366eaf18f5b3428d75be196d40874196876 |
| wechatgame | 0 / 36 | 155 | 3921241 | 9b15c20986018026ae59b126e30aaa66a9b55cd6c20a0988e44b64854f1b57df |

- npm ci、两项类型检查、逐目标与合并来源验证、带来源隔离审计、微信静态检查、历史回归后再次核验完整来源均退出 0。三个包复验摘要保持一致。微信静态 10/10，主包 3826.8 KB。使用 npm 官方 registry 的依赖审计报告 0 个漏洞。按产物文件名和字节扫描，cc-test-shim、cc-test-loader 与其他测试替身标记零命中。正式 Web 实点后仍 PRODUCTION_UNBOUND，业务不可调度、ticker 停止、开发镜像及数据库不存在。[test-shim-isolation.json](evidence/checkpoint-b-r1/test-shim-isolation.json) · [browser-formal.json](evidence/checkpoint-b-r1/browser-formal.json)
- 原 10 交付文件全部匹配收件 Git blob。新增 Cocos TypeScript UUID cca112e9-721e-4e2e-8a1b-8eeadbd15b3e 合法且全域 125 份元数据根值无重复，实际构建无缺失类。冻结 BE-009 03c64fc6e1057c9cee8c813450d1b43b447384f4 为候选祖先；三个目标均基于冻结源重建 160 文件／80 个 .mjs，组合指纹 3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9。受保护路径零差异。[intake.json](evidence/checkpoint-b-r1/intake.json) · [gate-after-history.json](evidence/checkpoint-b-r1/gate-after-history.json)

| 套件 | 通过／总数 | 退出码 |
| --- | --- | --- |
| fe-000 | 36/36 | 0 |
| fe-001 | 32/32 | 0 |
| fe-002 | 19/19 | 0 |
| fe-002-r1 | 11/11 | 0 |
| fe-002-r2 | 6/6 | 0 |
| fe-002-r3 | 5/5 | 0 |
| fe-002-r4 | 5/5 | 0 |
| fe-002-r5 | 3/3 | 0 |
| fe-003 | 6/6 | 0 |
| fe-003-r1 | 13/13 | 0 |

## 三尺寸截图

| 尺寸 | 场景 |
| --- | --- |
| 430×900 | [large/batch25-confirm-430x900.png](evidence/checkpoint-b-r1/large/batch25-confirm-430x900.png) · [large/batch60-confirm-430x900.png](evidence/checkpoint-b-r1/large/batch60-confirm-430x900.png) · [large/after-resume-430x900.png](evidence/checkpoint-b-r1/large/after-resume-430x900.png) |
| 360×640 | [360/gear-360x640.png](evidence/checkpoint-b-r1/360/gear-360x640.png) · [360/batch-confirm-360x640.png](evidence/checkpoint-b-r1/360/batch-confirm-360x640.png) · [360/after-resume-360x640.png](evidence/checkpoint-b-r1/360/after-resume-360x640.png) |
| 320×568 | [320/gear-320x568.png](evidence/checkpoint-b-r1/320/gear-320x568.png) · [320/batch-confirm-320x568.png](evidence/checkpoint-b-r1/320/batch-confirm-320x568.png) · [320/after-resume-320x568.png](evidence/checkpoint-b-r1/320/after-resume-320x568.png) |

- 历史六目标总控的 web-mobile-fe001-dev 退出 34、web-mobile-s0 未构建、favicon 404 均延续。微信开发者工具、微信真机、完整性能与 D 阶段全量终验为 NOT_RUN。BE-010 暂停，Checkpoint C/D 未启动。
- 完整归档见 [SHA256SUMS.txt](evidence/checkpoint-b-r1/SHA256SUMS.txt)。报告提交及 GitHub 同步以独立读回为准。
