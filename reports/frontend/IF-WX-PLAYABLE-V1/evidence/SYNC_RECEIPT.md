# GitHub 同步回执（IF-WX-PLAYABLE-V1）

- 记录时间：2026-12-18 Asia/Taipei
- 规范分支：`dev/if-wx-playable-v1`
- 唯一权威任务书：`reports/frontend/IF-WX-PLAYABLE-V1/TASK.md`

## 已独立读回的 Git 对象

| 对象 | 值 |
|---|---|
| 最终源码/测试候选（WX-01 构建对象） | `4b736efb098eba8671fd5db80ebcf013a178f1cb` |
| 实施候选提交 | `936db31e31cb2b52c8bb6258a2994e09b01cca35` |
| 构建静态检查修正提交 | `5921eee46c4f1e435aac1153ad65e88de165baac` |
| 报告/证据提交（本回执记录对象） | `cc5944e308c69923132e4735756d4e89ddad2dc4` |
| 报告提交的父提交 | `4b736efb098eba8671fd5db80ebcf013a178f1cb` |
| 接手/授权事件提交 | `382901e40409c47cc6d418ef820092ff56a9f899` |

- 报告提交通过 GitHub `ls-remote` 与独立 clone 的 `fetch`/`show` 核验：远端 ref、完整 SHA、父链、提交说明、8 个变更路径（`REPORT.md` + 7 个脱敏证据文件）与内容一致。
- 该提交之后仅追加本回执；本回执的最终远端 HEAD 以会话交付的读回结果为准（文件不能自含自身 SHA）。
- 全程普通非强制推送；未执行 amend / rebase / force push / tag / main 合并 / 平台上传 / 发布。

## 报告 HEAD 上的关键门禁复跑结果（2026-12-18，全 PASS）

| 门禁 | 命令 | 结果 |
|---|---|---|
| WX-01 独立校验 | `node apps/game-client/scripts/wx-v1-dev/verify.mjs` | 正向 15 项 PASS；负向对照 3/3 被拒；OVERALL PASS |
| 正式目标复用校验 | `node apps/game-client/scripts/verify-build-artifacts.mjs --targets=web-mobile,wechatgame` | OVERALL PASS（143 文件 / 4,082,150 字节；155 文件 / 3,994,102 字节） |
| 专项测试 | `node --test tests/frontend/if-wx-playable-v1/*.test.mjs` | 17 通过 / 0 失败 / 0 跳过 |

## 当前状态

- WX-01 / WX-09 / WX-10：PASS；WX-02～WX-08：BLOCKED（微信开发者工具 `2.02.2612010` 启动崩溃 `0x80000003`，详见 `WX-02_08_DEVTOOLS_BLOCKER.json`）。
- 整体未通过、未验收；等待主控预审与负责人对环境阻断的决策。
- 未宣布正式验收通过、发布就绪或启动下一阶段。
