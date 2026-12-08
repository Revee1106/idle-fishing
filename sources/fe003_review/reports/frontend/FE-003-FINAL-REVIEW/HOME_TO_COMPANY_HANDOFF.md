# HOME_TO_COMPANY_HANDOFF — 家庭电脑 → 公司电脑交接说明

本文件说明如何在不依赖家庭电脑任何本地路径的前提下，从 GitHub 复原 FE-003 FINAL 独立审核的**完整成果与证据**。

## 1. 唯一依赖：GitHub 归档分支

| 项 | 值 |
|---|---|
| 仓库 | `https://github.com/Revee1106/idle-fishing.git` |
| 归档分支 | `archive/fe-003-final-review-20261207` |
| 分支基线 | `20f2e3746c14973dadb683ce8ee088670b2f3055`（FE-003 固定审核候选） |
| 归档目录 | `reports/frontend/FE-003-FINAL-REVIEW/` |
| 归档提交 SHA / 远端 SHA | 见 `ARCHIVE_VERIFICATION.md`（本文件定稿时尚未产生提交） |

## 2. 获取与校验（三步）

### 2.1 取分支

```bash
git clone https://github.com/Revee1106/idle-fishing.git
cd idle-fishing
git switch --detach origin/archive/fe-003-final-review-20261207
# 期望 HEAD == 归档提交 SHA（见 ARCHIVE_VERIFICATION.md）
```

### 2.2 校验原始 221 项证据（Linux / macOS / Git-Bash）

```bash
cd reports/frontend/FE-003-FINAL-REVIEW
sha256sum -c SHA256SUMS.txt | tail -3          # 期望 "OK" 行 221 条、0 FAILED
sha256sum -c ARCHIVE_SHA256SUMS.txt | tail -3  # 归档全部文件（含 5 份新增说明）
```

### 2.3 校验（Windows PowerShell，无 `sha256sum` 时）

```powershell
$dir = '.\reports\frontend\FE-003-FINAL-REVIEW'
$bad = 0
foreach ($l in Get-Content "$dir\SHA256SUMS.txt") {
  if ($l -match '^([0-9a-f]{64})  (.+)$') {
    $p = Join-Path $dir ($Matches[2] -replace '/', '\')
    if (-not (Test-Path $p)) { "MISSING $($Matches[2])"; $bad++ }
    elseif ((Get-FileHash $p -Algorithm SHA256).Hash.ToLower() -ne $Matches[1]) { "MISMATCH $($Matches[2])"; $bad++ }
  }
}
"bad=$bad (expected 0 / 221 files)"
```

> 重要：归档目录带 `.gitattributes`（`* -text`），因此 `git checkout` 不会把证据的换行符从 LF 转成 CRLF。若手工删除该文件再 checkout，Windows 上的 `core.autocrlf=true` 会改变字节导致摘要失败 —— 这不是证据被篡改，而是换行转换；请重新 `git checkout -- reports/frontend/FE-003-FINAL-REVIEW` 恢复。

## 3. 归档内容地图

| 想看什么 | 打开 |
|---|---|
| 最终裁决与 12 点报告 | `REVIEW_REPORT.md` |
| 验收清单（A–I 组） | `ACCEPTANCE_CHECKLIST.md` |
| 10 项原始问题闭环 | `DEFECT_CLOSURE_VERIFICATION.md` |
| 设计/契约逐条对照 | `CONTRACT_AND_DESIGN_VERIFICATION.md` |
| 九项非阻断观察 | `ISSUE_LIST.md`、`DEFERRED_ITEMS.md` |
| 六项独立观察（OBS-01…06） | `INDEPENDENT_PROBE_REPORT.md` + `evidence/obs0*/` |
| O-1（产物运行时未绑定）细节 | `ISSUE_LIST.md` O-1、`evidence/obs04/obs04-artifact-provenance.json`、`evidence/obs04/audit-copy-embedded-runtime-rewritten.json` |
| 全量回归逐命令记录 | `TEST_VERIFICATION.md` + `evidence/stage-e/` |
| 历史对照 A/B 与负向候选 | `HISTORICAL_CONTROL_REPORT.md` + `evidence/stage-f/` |
| 证据清单/摘要 | `EVIDENCE_MANIFEST.md`、`SHA256SUMS.txt`、`ARCHIVE_SHA256SUMS.txt` |
| 模型切换/中断过程 | `MODEL_HANDOFF_RECORD.md` |

## 4. 已知的"不宜对外"信息（内部归档可接受）

- 日志/报告含主机路径与用户名（`C:\Users\<user>\…`、`E:\idle-fishing-…`）、本机临时目录名、Chrome 版本、CDP `clientId`、localhost 端口。
- 无凭证、令牌、Cookie、私钥；无浏览器 profile、`node_modules`、Cocos 缓存。
- 如需将归档内容对外分享（例如提交给外部审计），建议对上述路径/用户名做**复制后脱敏**，不要修改归档分支本身（否则摘要失效）。

## 5. 明确未归档 / 需人工转移的内容

| 项 | 原因 | 处理 |
|---|---|---|
| `evidence/compiled/`（192 个派生文件，1,136,578 字节） | 构建/派生产物，按任务要求排除 | 摘要已归档于 `evidence/EXCLUDED-compiled-SHA256SUMS.txt`；用 `probes/prepare-compiled.ps1` 重新生成 |
| 原始审核工作区克隆 `E:\idle-fishing-review-fe003-final-20261207-2215` | 属临时环境（含 `node_modules`、`build/`、`runtime-dist`），不可、也不必转移 | 任何需要时按 `EVIDENCE_MANIFEST.md` §5 的命令重新克隆 + `npm ci` 复现 |
| Chrome profile（`chrome-temp`） | 浏览器数据，禁止上传 | 已删除；探针每次运行自建临时 profile |
| 家庭电脑的 `.npmrc` / 全局 Git 配置 / 任何凭证 | 敏感 | 未触碰、未归档；公司电脑按公司规范自行配置 |
| `E:\idle-fishing-review-output\FE-003-FINAL-REVIEW\`（旧 Codex 目录） | 未复用、不作为证据 | 未归档；如需保留历史，由负责人单独决定 |

## 6. 交接后建议动作（供负责人）

1. 在公司电脑按 §2 校验 221 项；确认 `sha256sum -c` 全 OK。
2. 阅读 `REVIEW_REPORT.md` §12 与 `DEFERRED_ITEMS.md`，确认"PASS ≠ 可发布"。
3. 阅读 `ISSUE_LIST.md` O-1，决定是否把"产物内嵌运行时哈希绑定"列为发布前必办。
4. 若批准 `FINAL_PASS`/冻结，请按项目治理流程单独执行（本归档不创建 tag、不改结论）。
5. 不要在归档分支上继续开发；如需修改证据，请新建分支并保留原归档不变。
