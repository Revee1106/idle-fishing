# GitHub 同步回执（最终 · IF-WX-PLAYABLE-V1）

- 记录时间：2026-12-18 Asia/Taipei
- 规范分支：`dev/if-wx-playable-v1`
- 唯一权威任务书：`reports/frontend/IF-WX-PLAYABLE-V1/TASK.md`

## 已独立读回的最终 Git 对象

| 对象 | 值 |
|---|---|
| 最终源码/测试候选（WX-01 构建对象） | `4b736efb098eba8671fd5db80ebcf013a178f1cb` |
| 完整仿真验证报告/证据提交 | `01c474a8f6ca00bb23c94789b030485ab5763673` |
| 报告提交的父提交 | `4d2b6848030ad6ef6a94ebc50e1a6bb042a2fd4c` |
| 专项分支最终 HEAD（本回执提交后） | 以会话交付的远端读回结果为准（文件不能自含自身 SHA） |

- 报告提交通过 GitHub `ls-remote` 与独立 clone 的 `fetch`/`show` 核验：远端 ref、完整 SHA、父链、提交说明、变更路径（报告更新 + 模拟器证据 JSON/Markdown/截图）与内容一致。
- 全程普通非强制推送；未执行 amend / rebase / force push / tag / main 合并 / 平台上传 / 发布。

## 最终报告 HEAD 上的门禁复跑（全部 PASS）

| 门禁 | 命令 | 结果 |
|---|---|---|
| WX-01 独立校验 | `node apps/game-client/scripts/wx-v1-dev/verify.mjs` | 正向检查 PASS；负向对照 3/3 被拒；OVERALL PASS |
| 正式目标复用校验 | `node apps/game-client/scripts/verify-build-artifacts.mjs --targets=web-mobile,wechatgame` | OVERALL PASS（web-mobile 143 文件 / 4,082,150 字节；wechatgame 155 文件 / 3,994,102 字节） |
| 专项测试 | `node --test tests/frontend/if-wx-playable-v1/*.test.mjs` | 17 通过 / 0 失败 / 0 跳过 |

## 当前状态

- WX-01～WX-10 按本轮工程实测均 PASS；`REPORT.md` 列出三项非阻塞观察（空竿样本未出现、首屏/响应为观察窗计时、Cocos 共享 chunk 非逐字节可复现）。
- 本回执不构成独立审核、负责人最终裁决、冻结或发布；独立审核者仍为 `UNASSIGNED`。
- 等待主控预审与独立审核；不启动下一阶段。
