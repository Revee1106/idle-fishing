# ACCEPTANCE_MATRIX — FE-003-R3 验收矩阵

| 验收条目 | 来源 | 预期标准 | 实测结果 | 证据路径 | 判定 |
|---|---|---|---|---|---|
| 基线核实与任务书独立提交 | TASK §1 | 工作区为 `E:\idle-fishing-frontend`、`dev/fe-003`、起点 `20f2e374...`；`TASK.md` 单独提交并推送 | 任务提交 `b02cf486a28610a5b84b0dc4c2e57604e465a6e5`，只含 `TASK.md` | `TASK.md`、`PROGRESS.md` | **PASS** |
| 只读读取独立审核归档 | TASK §2 | 读取 `512f0f66...` 下 `REVIEW_REPORT.md` 等全套报告与 OBS-04/OBS-05 探针，不合并、不改写 | 只读读取，未合并，历史报告零改写 | `git diff --diff-filter=MDR 20f2e374..HEAD -- reports` 为空 | **PASS** |
| R3-01 可信构建记录要素与唯一来源 | TASK §3.2 | 关联前端 SHA/输入、BE-009 SHA/指纹、配置、目标平台、工具链、staging 来源、逐文件清单、包体摘要、验证结果；禁止对任意包体伪造新记录 | `build-cocos.mjs` 唯一生成 `fe003-artifact-provenance-<target>.json`，失败即删；无重算伪造入口 | `build-artifact-provenance.mjs`、`evidence/green/build-records/` | **PASS** |
| R3-01 三层信任边界区分与历史兼容 | TASK §3.3 | 区分 sync / 结构审计 / 最终产物；结构审计不冒充最终产物可信；`--build-root` 历史候选可测 | `audit-build-isolation.mjs` 标示 `finalArtifactIntegrityVerified=false`；`1d7e7e8` 仍因泄漏 FAIL | `BUILD_ARTIFACT_TRUST_MODEL.md`、`evidence/green/hist-1d7e7e8-audit.json` | **PASS** |
| R3-01 独立克隆 10 项红/绿验证 | TASK §3.4 | 10 项全部在独立临时克隆通过，含 OBS-04 B2 复现及正式目录正负对照 | 9/9 用例全过（覆盖 1–10 场景）；正式目录正负对照 7/7 PASS | `evidence/green/r3-01-artifact-provenance.log`、`evidence/green/formal-artifact-gate-control.json` | **PASS** |
| R3-02 开发入口 RecoveryOwner 语义验证与最小修复 | TASK §4 | 基于实际 dev 装配核实 5 类场景；确认缺陷后最小修复；满足写前取消、零写删、写后安全收尾、零迟到 UI、sibling 隔离、同域接管与正式不回归 | RED 2/2 复现缺陷；GREEN 8/8 通过；OBS-05 18/18 通过；正式 Chrome 零退化 | `evidence/red/r3-02-red-chrome.json`、`evidence/green/r3-02-green-chrome.json`、`evidence/green/obs05-lifecycle.json` | **PASS** |
| 构建与来源回归门禁 | TASK §6.1 | 6 Cocos 目标、4 目标隔离审计、新 Layer 3 门禁、R2-02 6 项、R1-01、`--build`、`--strict-cache`、`typecheck:cocos`、冻结指纹 `160/80/80` + 双 SHA | 全部 exit 0；指纹 `160/80/80`、`3353d7f4...`、`cfa162f6...` 精确一致 | `evidence/green/regression-results.jsonl`、`evidence/green/logs/C00..C13` | **PASS** |
| 前端与生命周期回归门禁 | TASK §6.2 | Node 142 项、FE-003 Chrome 25 项、R1 Chrome 7 项、R2-01 Chrome 10 项、OBS-05、R3-02、微信 10 项、MainGame 缺 ISS-005 零建库零写入 | Node 142/142、Chrome 25/25 + 7/7 + 10/10 + 8/8、OBS-05 18/18、微信 10/10 全部 PASS | `evidence/green/logs/N00..N10`、`H00..H04`、`wechat-build-audit.json` | **PASS** |
| 历史负向控制 | TASK §6.3 | `1d7e7e8` 负向隔离门禁失败于禁止内容；`fe-002-r2` 6/6 通过；不覆盖历史目录 | `X01` exit 1（`formal_zero_dev_*` 等失败）；`N04` 6/6 通过 | `evidence/green/hist-1d7e7e8-audit.json`、`evidence/green/logs/N04-fe002-r2.log` | **PASS** |
| 未受影响范围与保护红线 | TASK §6.4 / §8 | 后端/契约/配置/设计零差异；未改写历史证据；未接入 BE-010；未启动未授权项；不宣布 FINAL_PASS | `f152de61..HEAD` 受保护代码路径零差异；历史报告零修改 | `IMPLEMENTATION_REPORT.md` §5、`DEFERRED_ITEMS.md` | **PASS** |
