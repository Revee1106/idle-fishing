# ACCEPTANCE_MATRIX — FE-003-R3 验收矩阵

| 验收条目 | 来源 | 预期标准 | 实测结果 | 证据路径 | 判定 |
|---|---|---|---|---|---|
| 基线核实与任务书独立提交 | TASK §1 | 工作区为 `E:\idle-fishing-frontend`、`dev/fe-003`、起点 `20f2e374...`；`TASK.md` 单独提交并推送 | 任务提交 `b02cf486a28610a5b84b0dc4c2e57604e465a6e5`，只含 `TASK.md` | `TASK.md`、`PROGRESS.md` | **PASS** |
| 只读读取独立审核归档 | TASK §2 | 读取 `512f0f66...` 下全套报告与探针，不合并、不改写 | 只读读取，未合并，历史报告零改写 | `git diff --diff-filter=MDR 20f2e374..HEAD -- reports` 为空 | **PASS** |
| R3-01 可信构建记录唯一来源与无公开伪造 API | TASK §3.2 / 预审 #1 | 关联全部必须字段；禁止导出记录生成 API；非成功 Cocos/审计状态不得产出 PASS 记录 | 私有内嵌 `build-cocos.mjs` CLI 链路，Scenario 11 & 12 全部通过 | `build-artifact-provenance.mjs`、`build-cocos.mjs`、`evidence/green/r3-01-artifact-provenance.log` | **PASS** |
| R3-01 候选 SHA 与纯文档归档提交区分 & `.creator/` 绑定 | 预审 #2 / #3 | 区分构建代码 SHA 与纯 `reports/frontend/*` 归档提交；`.creator/` 纳入输入摘要与 dirty 检查 | Scenario 6(6a–6g) 全过；`inputFileCount` 含 `.creator/default-meta.json` | `BUILD_ARTIFACT_TRUST_MODEL.md`、`evidence/green/r3-01-artifact-provenance.log` | **PASS** |
| R3-01 三层信任边界区分与历史兼容 | TASK §3.3 | 区分 sync / 结构审计 / 最终产物；结构审计不冒充最终产物可信；`--build-root` 历史候选可测 | `audit-build-isolation.mjs` 标示 `finalArtifactIntegrityVerified=false`；`1d7e7e8` 仍因泄漏 FAIL | `evidence/green/hist-1d7e7e8-audit.json`、`formal-artifact-gate-control.json` | **PASS** |
| R3-01 独立克隆 11 项红/绿验证与正负对照 | TASK §3.4 | 10 项原生场景 + 预审新增场景全过；当前正式目录正负对照 PASS | 11/11 用例全过；正式目录正负对照 7/7 PASS | `evidence/green/r3-01-artifact-provenance.log`、`formal-artifact-gate-control.json` | **PASS** |
| R3-02 开发入口 RecoveryOwner 语义验证与最小修复 | TASK §4 | 基于实际 dev 装配核实；写前取消、零写删、写后安全收尾、零迟到 UI、sibling 隔离、同域接管与正式不回归 | RED 2/2 复现；GREEN 8/8 PASS；OBS-05 18/18 PASS（第一轮预审通过） | `evidence/red/r3-02-red-chrome.json`、`evidence/green/r3-02-green-chrome.json`、`obs05-lifecycle.json` | **PASS** |
| 构建与来源回归门禁 | TASK §6.1 | 6 Cocos 目标、4 目标隔离审计、Layer 3 门禁、R2-02 6 项、R1-01、`--build`、`--strict-cache`、`typecheck:cocos`、冻结指纹 | 全部 exit 0；指纹 `160/80/80`、`3353d7f4...`、`cfa162f6...` 精确一致 | `evidence/green/regression-results.jsonl`、`logs/C00..C13` | **PASS** |
| 前端与生命周期回归门禁 | TASK §6.2 | Node 142 项、Chrome 25/7/10/8 项、OBS-05 18 项、微信 10 项、MainGame 缺 ISS-005 零建库零写入 | 全部 PASS | `evidence/green/logs/N00..N10`、`H00..H04`、`wechat-build-audit.json` | **PASS** |
| 历史负向控制与受保护红线 | TASK §6.3–6.4 / §8 | `1d7e7e8` 失败于禁止内容；`fe-002-r2` 6/6；受保护路径与历史报告零差异 | 全部满足 | `IMPLEMENTATION_REPORT.md` §5、`DEFERRED_ITEMS.md` | **PASS** |
