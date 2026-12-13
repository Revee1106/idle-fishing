# FE-UI-001 / CHECKPOINT-C-R1 工程验证

**FE_UI_001_CHECKPOINT_C_R1_READY_FOR_PREVIEW**。四份真实报告中，第 4 份在首次点击后稳定可读。CR1-01～08 必验通过，交主控与负责人裁决。

- 固定候选 7a634657e3d404ecef0137f70910b3de1aa7eea5，单父接手归档 c2afc3e22d295c93a5833c1ea1f2664987b770a5，其单父开发起点 4bb5ca9c82fea734c4fee30c165dc7abd3ae5d3d。原 C-R1 授权 ce6730d7bf17f4f93c86d493a5abf0eed1fb30ce，原 C 工程归档 54b57db4182987e7eb0f04d8795f2c49cb5474ec，原 C 代码 a00d220ad676cadf7b50606e4e7be1ff0675cee2。最终报告归档 SHA 以独立远端读回为准。
- Gemini 4 Neon (High) 原登记会话 169ea1b6-a633-4257-986d-ce402b8b66d4，实际执行 6f0c98f9-9f34-4c88-8206-0b0fa65cd5d5。会话变更原因及额度 UNKNOWN。负责人明确接受新会话交付，其他未同步治理事项 NONE。会话变更、原阻塞及接手事件独立读回后解除阻塞。工程执行 Codex GPT-6.2 Sol High，实际 gpt-6.2-sol/high、原会话 01a26a09-5166-7b72-b57f-2214b0d341ea、额度 UNKNOWN。正式独审 UNASSIGNED。[handoff-readback.json](evidence/checkpoint-c-r1/handoff-readback.json)
- 本机预览 http://127.0.0.1:8783/，仅监听 127.0.0.1，HTTP 200，PID 14944。[preview.json](evidence/checkpoint-c-r1/preview.json)

## CR1-01～08

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| CR1-01 完整性 | PASS | 隔离面板用 0、1、3、4、7、10、25、53 份核对多页与选中 ID。冻结真实引擎公开边界 50 可读、51 拒绝。Chrome 公开页 3＋1，ID 与界面一致。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json) · [tests-fe-ui-001.log](evidence/checkpoint-c-r1/tests-fe-ui-001.log) |
| CR1-02 阅读操作 | PASS | 三尺寸实际历史翻页、明细、关闭保留、返回最新。430×900 实际页内下一份和上一份均与独立公开投影对照，主动返回后再翻到第 4 份。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json) |
| CR1-03 稳定性 | PASS | 真实停钓持续 11865 ms，选中 ID 不变。钓鱼中 revision 101→103、tick 61→63 保持。连续不重载切换三尺寸时，旧报告与明细仍显示。隔离面板亦覆盖资源刷新与重复 render。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json) · [chrome-resize/chrome-c-r1-report.json](evidence/checkpoint-c-r1/chrome-resize/chrome-c-r1-report.json) |
| CR1-04 一致性 | PASS | C-T05 与 CR1-T04 复验 opaque 游标、有界重试、混合 revision、持续过期、查询中途失败、重复 ID/游标、空页与总数漂移。整轮结果发布前验证完整，同存档旧快照回退明确标为「非最新」。[tests-fe-ui-001.log](evidence/checkpoint-c-r1/tests-fe-ui-001.log) |
| CR1-05 新鲜度 | PASS | 隔离 CR1-T05 检验报告插入及淘汰。第 4 份在控制器首批之外，同 ID 字段更新仍刷新明细。已淘汰报告退出明细并改选有效项。困难淘汰和字段边界采用隔离替身。[tests-fe-ui-001.log](evidence/checkpoint-c-r1/tests-fe-ui-001.log) |
| CR1-06 存档安全 | PASS | 真实隔离新档删档取消保留报告、原身份及选中；完成删除清除报告与详情，显式新建切换世代 1→3。冻结恢复与不可读状态由真实引擎隔离故障及替身补证，原 C-T06 保留。查询与结果发布均同步，未引入跨档挂起回填。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json) · [scope-audit.json](evidence/checkpoint-c-r1/scope-audit.json) |
| CR1-07 只读 | PASS | 真实停钓前后金币 564、资产、经验、属性、完整鱼获 ID 和命令序列 4 一致。报告内容与公开接口一致，浏览不会发奖或请求领取。钓鱼中自然推进另记录。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json) |
| CR1-08 实测闭环 | PASS | 独立 Chrome 档案、真实时钟、默认 ticker 及可信候选包。首次点击进入第 4 份，持续至少 10 秒、完成明细／关闭／回首页／再次翻页。430×900、360×640、320×568 均实点。两轮独立复验和一次无重载变尺寸确认均通过。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json) · [chrome-observation/chrome-c-r1-report.json](evidence/checkpoint-c-r1/chrome-observation/chrome-c-r1-report.json) · [chrome-resize/chrome-c-r1-report.json](evidence/checkpoint-c-r1/chrome-resize/chrome-c-r1-report.json) |

## 真实报告、时间与资产

- 同一隔离档走合法钓鱼与正常离开／重开，累计 1→2→3→4 份报告。公开第 4 份 ID 3de8db86-c723-4200-a0ab-98977af6a9ac:report:1，有效 8551 ms，成功 3 条、经验 +259，金币入/出 100/0。READ API 两页及明细原文均保留。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json)
- 2026-12-13T15:50:35.541Z 至 2026-12-13T15:50:47.406Z，停钓 IDLE 连续 11865 ms，revision 47→90、tick 9→52。样本均保持同一报告，0 次首页复位。资产前后逐字段和 8 条鱼获 ID 一致。[固定包 Chrome 原始投影](evidence/checkpoint-c-r1/chrome-audit/chrome-c-r1-report.json)
- 360×640 实际普通鱼批售选择、取消、单笔成交、满仓恢复再捕获、购买及装备选择通过。保留原 C-V01～04、06～08 及 B-R1 历史证据，原 25/60 格长流程本轮不重复执行。[browser-360/browser-360.json](evidence/checkpoint-c-r1/browser-360/browser-360.json)

## 原样收件与独立 RED/GREEN

- 8 文件原样固定，逐文件原始 Git blob 匹配，无换行转换。C-T05 仅更新标题和第 3 个分页子场景，将过期无条件复位到 rep.1 替换为有界重试后保持 rep.4，再验证明细、关闭保留和主动回首页。原真实引擎空态、只读及 C-T06 等其他旧断言均逐字保留。[c-t05-audit.patch](evidence/checkpoint-c-r1/c-t05-audit.patch) · [scope-audit.json](evidence/checkpoint-c-r1/scope-audit.json)
- 新增 helper Cocos UUID 8f4e2a9c-6d1b-4c37-9a52-3b7e81d04f6a 合法且唯一，实际三个包的 assets/main/index.js 含 helper，来源记录无缺失类。设置/存档下半区受控确认、删档及渲染段逐字一致，后端、契约、正式配置、存档机制、ticker、运行时及其他保护路径零差异。[scope-audit.json](evidence/checkpoint-c-r1/scope-audit.json) · [isolation-test-shims.json](evidence/checkpoint-c-r1/isolation-test-shims.json)
- RED 在原 C detached 代码上仅叠加新增测试和两份入口，保留原 C-T05 语义。33 项中 28 通过、5 失败，退出 1。T01 旧版读不到 rep.7，T03 空转查询 5 次超出预期 2 次，T04 STALE 后从 rep.4 回到 rep.1，T05 新增后总数读到 3 而非 5，T06 冻结未关闭旧详情。均为行为断言。GREEN 33/33，0 跳过，退出 0。[red-overlay.json](evidence/checkpoint-c-r1/red-overlay.json) · [red-run.log](evidence/checkpoint-c-r1/red-run.log) · [tests-fe-ui-001.log](evidence/checkpoint-c-r1/tests-fe-ui-001.log)
- 专项的页异常、身份不可读与报告集合难达边界使用隔离投影。CR1-T03/06/07 的部分案例使用真实冻结引擎和隔离时间/存储工具。浏览器的正常离开、捕获、tick、持续阅读和删除均是真实运行、独立新档及普通 UI。Gemini 自测原件单列。[gemini/red-run.log](evidence/checkpoint-c-r1/gemini/red-run.log) · [gemini/green-run.log](evidence/checkpoint-c-r1/gemini/green-run.log)

## 构建、历史回归与隔离

- 干净 detached 候选执行 npm ci、两项类型检查均退出 0。十组历史 fe-000 36/36、fe-001 32/32、fe-002 19/19、fe-002-r1 11/11、fe-002-r2 6/6、fe-002-r3 5/5、fe-002-r4 5/5、fe-002-r5 3/3、fe-003 6/6、fe-003-r1 13/13，共 136/136。受影响三目标的逐目标和合并可信校验及历史回归后复验均通过。[exits.txt](evidence/checkpoint-c-r1/exits.txt) · [gate-after-history.json](evidence/checkpoint-c-r1/gate-after-history.json)

| 目标 | 包装/Cocos 退出 | 文件数 | 字节 | SHA-256 |
| --- | --- | --- | --- | --- |
| web-mobile-fe003-dev | 0 / 36 | 143 | 4103933 | 77d5bbb2e7a762400ad4f597eb00f698d30aa8b4584028655277bea32cb9aa6d |
| web-mobile | 0 / 36 | 143 | 4082156 | 2fcc5788aca46276a3fe1da7c728f619d62abbcd1fc91eab2a529d5370dc96a3 |
| wechatgame | 0 / 36 | 155 | 3994102 | ae516ae932bbf25ab18a45753bf3104e1657767ade362e1fd90f7492b59e1666 |

- 微信静态 10/10，主包 3991505 字节（3897.95 KB），较 C 的 3883.70 KB 增 14.25 KB。BE-009 冻结祖先不变，三个目标的 160 文件组合指纹一致。实际开发及正式包 Cocos shim 和专项测试标记零命中。正式 Web 真实 PRODUCTION_UNBOUND，无业务调度、ticker、开发镜像或游戏数据库。[wechat-audit.json](evidence/checkpoint-c-r1/wechat-audit.json) · [isolation-test-shims.json](evidence/checkpoint-c-r1/isolation-test-shims.json)

## 实际截图与仍保留事项

| 视口 | 历史报告和完整明细 |
| --- | --- |
| 430x900 | [offline-4th-report](evidence/checkpoint-c-r1/chrome-audit/offline-4th-report-430x900.png) · [offline-4th-detail](evidence/checkpoint-c-r1/chrome-audit/offline-4th-detail-430x900.png) |
| 360x640 | [offline-4th-report](evidence/checkpoint-c-r1/chrome-audit/offline-4th-report-360x640.png) · [offline-4th-detail](evidence/checkpoint-c-r1/chrome-audit/offline-4th-detail-360x640.png) |
| 320x568 | [offline-4th-report](evidence/checkpoint-c-r1/chrome-audit/offline-4th-report-320x568.png) · [offline-4th-detail](evidence/checkpoint-c-r1/chrome-audit/offline-4th-detail-320x568.png) |

- 原 C 首次 Gemini 浏览器失败日志和修复前快照缺口仍保留。历史六目标总控旧失败、web-mobile-s0 未构建、favicon 404、微信开发者工具、真机、完整性能、D 全量终验均未在本轮关闭。BE-010 暂停。

- 若预览进程已关闭，执行以下命令后打开 http://127.0.0.1:8783/。

~~~powershell
C:\Python312\python.exe -m http.server 8783 --bind 127.0.0.1 --directory "E:\idle-fishing-fe-ui-001-checkpoint-c-r1-build\apps\game-client\build\web-mobile-fe003-dev"
~~~

- 证据完整性见 [SHA256SUMS.txt](evidence/checkpoint-c-r1/SHA256SUMS.txt)。
