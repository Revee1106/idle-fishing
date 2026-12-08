# BE-010-R5-A2 · 远端证据完整性核验报告

- **核验对象**：`origin/dev/be-010`
- **证据提交 SHA**：`b2e4c75280e0363e95f1617bd361c4d8b56f25ad`
- **核验方式**：全新独立克隆 + 逐文件 SHA-256 校验（不依赖本地工作区）

---

## 1. 缺失根因

仓库根 `.gitignore` 含：

```
*.log
logs/
```

A2 首次交付只提交了未被忽略的文件，导致 40 个真实日志未进入 Git 对象树：

- `gemini-r4-original/original-materials/evidence/*.log`：33
- `gemini-r4-original/reproduction/*.log`：4
- `design-probes-a2/*.log`：3

## 2. 修复方式

- **未修改 `.gitignore`，未修改全局/本地 Git 配置**。
- 对 40 个明确路径执行 `git add -f`；文件全部来自本地既有真实原件，未重新生成。
- 提交前校验：对每个文件执行
  `sha256sum <local>` 与 `git cat-file blob :<path> | sha256sum`，
  **40/40 一致**（BOM、LF、CRLF 原样保留）。
- 证据提交：`b2e4c75`（父提交 `e11c938` 为任务书归档）。

## 3. 远端独立克隆核验

```
git clone --depth 1 --branch dev/be-010 https://github.com/Revee1106/idle-fishing.git E:/r5a2-remote-verify
cd E:/r5a2-remote-verify
git rev-parse HEAD   # b2e4c75280e0363e95f1617bd361c4d8b56f25ad
git status --porcelain   # 0
```

| 清单 | 命令 | 结果 |
|---|---|---|
| Gemini 原始 61 项 | `cd original-materials && sha256sum -c <(去 BOM 的 evidence/SHA256SUMS.txt)` | **61/61 OK** |
| 原探针复跑 8 项 | `cd reproduction && sha256sum -c SHA256SUMS.txt` | **8/8 OK** |
| A2 红测 6 项 | `cd design-probes-a2 && sha256sum -c SHA256SUMS.txt` | **6/6 文件哈希 OK**（非测试通过；测试为 `3 tests / 0 pass / 3 fail`，预期 RED） |
| A1 原始证据 4 项 | `sed -n '2,5p' evidence/design-probes-a1/SHA256SUMS.txt \| tr -d '\r' \| sha256sum -c -` | **4/4 OK** |
| 远端 evidence 文件总数 | `git ls-tree -r --name-only origin/dev/be-010` | `83` |
| 其中 `.log` | 同上 | `42`（40 新增 + A1 的 `baseline-check.log`、`design-probes-a1.log`） |

> A1 `SHA256SUMS.txt` 中另有 12 条设计文档哈希，属于 A1 交付时的历史快照。A2 按复审要求更新了这些文档，因此这些文档条目不再匹配；**A1 清单文件本身未改**，A1 的 4 个证据/日志条目仍全部 `OK`。A2 文档当前哈希以 `EVIDENCE_MANIFEST.md` 为准。

## 4. 原始字节保持

- 原始 `probe-r4-independent.test.log` 为 UTF-16LE/BOM；复跑日志为 UTF-8。两者分别以原始字节提交，未被转码。
- `original-materials/evidence/SHA256SUMS.txt` 自带 BOM/CRLF，校验前仅对**流**去 BOM，不修改文件。
- 逐项 `sha256sum` 通过即证明 BOM/换行与原件一致。

## 5. 结论

- **Gemini 原始 61/61、reproduction 8/8、design-probes-a2 6/6、A1 证据 4/4**，全部为**远端文件的 SHA-256 校验数量**，不代表任何测试通过。
- A2 设计探针实际结果：`3 tests / 0 pass / 3 fail`（`DP-A2-AUDIT02/03/04` 预期 RED）；F07 当前只有设计推演与验收方案，**尚无 F07 专项运行时绿测**。
- 远端文件树包含清单内全部路径；无缺失、无伪造、无重新生成。
- 最终文档提交后，证据 blob 不再变化；最终分支 SHA 与远端一致性在交付报告中确认。
