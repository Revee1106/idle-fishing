# ARCHIVE_VERIFICATION — 归档完整性核验记录

- 归档分支：`archive/fe-003-final-review-20261207`
- 归档目录：`reports/frontend/FE-003-FINAL-REVIEW/`
- 基线（未改动的 FE-003 候选）：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 证据提交（本文件写入前的归档提交）：`92ae24a9240970e9de5752346bd224d09b9488c0`
- 远端核对时刻：2026-12-08（Asia/Taipei）
- 归档分支最终 tip：以 `git rev-parse origin/archive/fe-003-final-review-20261207` 为准（本文件与 `ARCHIVE_SHA256SUMS.txt` 的更新提交在其之后）

## 1. 原始证据摘要校验（家庭电脑本地）

| 检查 | 方法 | 结果 |
|---|---|---|
| 原始 221 项是否与 `SHA256SUMS.txt` 一致 | 逐文件 `Get-FileHash -Algorithm SHA256` 与清单比对 | **221 OK / 0 MISMATCH / 0 MISSING** |
| 原始目录文件数是否与清单一致 | 递归枚举（排除 `evidence/compiled/`、排除 `SHA256SUMS.txt` 自身） | **221**，无清单外文件 |
| `SHA256SUMS.txt` 行数 | 直接计数 | **221** |

即：原交付声明的"221 项、自校验零不一致"经**实际复核成立**（不是引用原声明）。

## 2. 复制到归档工作区的字节一致性

| 检查 | 方法 | 结果 |
|---|---|---|
| 复制件 vs 原始文件 | 按 `SHA256SUMS.txt` 逐文件 SHA-256 比对 | **221 OK / 0 BAD** |
| `SHA256SUMS.txt` 自身 | 双侧 SHA-256 相等 | 一致 |

## 3. Git 提交对象字节一致性（关键：排除 autocrlf 影响）

归档目录带 `.gitattributes`：`* -text`（禁用一切 EOL/文本规范化）。核验方式为三方比对：

1. 原始文件原始字节的 blob 哈希：`git hash-object --no-filters -- <原始文件>`
2. 归档工作区文件的原始字节 blob 哈希：`git hash-object --no-filters -- <归档文件>`
3. 索引中记录的 blob SHA：`git ls-files -s`

| 检查 | 结果 |
|---|---|
| 221 项三方哈希完全相等 | **221 OK / 0 DIFF / 0 MISSING** |
| 索引条目总数（含新增说明文件） | 229 |

结论：**提交对象里存的就是原始字节**，不是"被 CRLF 转换后的文本"。

## 4. 相对候选基线的差异范围

```
git diff --cached --name-status 20f2e374… | group by status
A: 229        (无 M / D / R)
```

- 全部 229 个新增文件均位于 `reports/frontend/FE-003-FINAL-REVIEW/` 之下；归档目录之外**零改动**。
- 未改动 `packages/`、`apps/`、`config/`、`docs/`、`tests/`、根配置文件、任何生产代码或测试断言。

## 5. 提交与远端核对

| 检查 | 值 |
|---|---|
| 本地证据提交 | `92ae24a9240970e9de5752346bd224d09b9488c0` |
| 该提交树内归档文件数 | 229（`git ls-tree -r --name-only HEAD -- reports/frontend/FE-003-FINAL-REVIEW`） |
| 推送结果 | `* [new branch] archive/fe-003-final-review-20261207 -> archive/fe-003-final-review-20261207`，exit 0 |
| 远端 SHA（推送后 `git ls-remote`） | `92ae24a9240970e9de5752346bd224d09b9488c0`，与本地一致 |
| 是否已存在同名远端分支 | 推送前 `git ls-remote` 无该 ref（未覆盖任何既有分支，未使用 `--force`） |

## 6. 从远端恢复后的摘要核验（模拟公司电脑）

在**全新目录** `E:\idle-fishing-archive-verify-20261208` 执行：

```
git clone --quiet --single-branch --branch archive/fe-003-final-review-20261207 https://github.com/Revee1106/idle-fishing.git <dir>
```

| 检查 | 结果 |
|---|---|
| clone 退出码 | 0 |
| 克隆后 HEAD | `92ae24a9240970e9de5752346bd224d09b9488c0` |
| 归档文件数 | 229 |
| 按 `SHA256SUMS.txt` 逐文件校验 | **221 OK / 0 MISMATCH** |
| 换行完整性（抽样 `REVIEW_REPORT.md`） | 12,310 字节、CRLF 计数 **0**、LF 总数 146 ⇒ 原始 LF 字节被完整保留 |
| 依赖家庭电脑本地路径 | **否**（仅用 GitHub HTTPS + 分支名） |

## 7. 受保护分支零修改证明

推送前后 `git ls-remote` 对照（两次结果完全一致）：

| 分支 | SHA |
|---|---|
| `refs/heads/main` | `6115f52e95866e577ac1424a8be8d8ab74c34253` |
| `refs/heads/dev/fe-003` | `20f2e3746c14973dadb683ce8ee088670b2f3055` |
| `refs/heads/dev/be-010` | `67b5e2821b1a6d8425407ef4b905cbf9025bced4` |
| `refs/heads/dev/be-009` | `f152de61fd5a4adeba14991e5dc3489d92eb0105` |
| `refs/heads/dev/fe-002` | `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6` |

- 未对上述分支执行任何写操作；未合并到 `main` 或 `dev/fe-003`；未创建 tag；未 force push。
- 归档工作在**全新克隆** `E:\idle-fishing-archive-fe003-20261208` 中进行；未切换/覆盖开发工作区（`E:\idle-fishing`）与原独立审核工作区（`E:\idle-fishing-review-fe003-final-20261207-2215`）。

## 8. 敏感信息与体积检查

| 检查 | 结果 |
|---|---|
| 凭证/令牌/私钥/Cookie/`Authorization`/`access_token`/`password`/`api_key`/`secret` 模式 | **0 命中** |
| `.env` / `.pem` / `.key` / `credential*` / `token*` / `secret*` / 浏览器 profile 文件 | **无** |
| `node_modules` / Cocos `library|temp|build` / Chrome profile 是否进入归档 | **否**（归档前已清理，且从未复制） |
| 归档体积 | 约 9.4 MB（229 文件；剔除派生 `evidence/compiled/` 1.13 MB 后） |
| 含主机路径/用户名 | 是（日志可追溯性需要），已在 `ARCHIVE_MANIFEST.md` §5 记录，不含凭证 |

## 9. 被排除项与可恢复性

| 项 | 数量 | 原始字节 | 摘要记录 | 恢复方式 |
|---|---|---|---|---|
| `evidence/compiled/` | 192 | 1,136,578 | `evidence/EXCLUDED-compiled-SHA256SUMS.txt` | `probes/prepare-compiled.ps1 -Out <输出目录>` 重新生成后逐文件核对 |

因此本归档的准确表述是：**原始 221 项证据全部远端可恢复并已逐字节校验**；另有 192 项派生产物按规则排除，其摘要已归档、可本地重建。

## 10. 本次新增文件（不属于原始证据）

| 文件 | 作用 |
|---|---|
| `ARCHIVE_MANIFEST.md` | 归档清单、排除项、敏感性结论、待裁决事项 |
| `MODEL_HANDOFF_RECORD.md` | 模型切换、上下文压缩、Codex 停止、失败与修正的真实记录 |
| `HOME_TO_COMPANY_HANDOFF.md` | 公司电脑恢复/校验命令与未归档项 |
| `ARCHIVE_VERIFICATION.md` | 本文件 |
| `ARCHIVE_SHA256SUMS.txt` | 归档全部文件的逐文件摘要（不含自身） |
| `.gitattributes` / `.gitignore` | 字节保真（`* -text`）/ 让证据日志被跟踪（`!*.log`） |
| `evidence/EXCLUDED-compiled-SHA256SUMS.txt` | 被排除派生文件的摘要 |

以上文件均为**归档说明**，不修改原始报告、不修改审核裁决、不重新确定问题等级。

## 11. 结论

- 原始 221 项证据：本地一致、复制一致、提交对象一致、远端恢复一致（四重校验全绿）。
- 归档分支仅新增证据与说明，未触碰任何生产代码或受保护分支。
- 敏感信息扫描通过；派生构建产物已排除并留有摘要与重建方式。

**归档状态：`FE003_FINAL_REVIEW_ARCHIVE_READY`**
（`FE003_FINAL_REVIEW_ARCHIVE_READY` 仅表示"证据已完整可恢复归档"，不代表 `FINAL_PASS`、不代表冻结、不改变原审核裁决。）
