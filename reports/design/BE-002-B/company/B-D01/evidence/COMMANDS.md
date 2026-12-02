# 本轮执行的命令与退出码

所有命令都在 `E:\idle-fishing-temp\be002-b-design` 下运行，每条一行。

| # | 命令 | 退出码 | 输出 |
|---|---|---|---|
| 1 | `git rev-parse HEAD HEAD~1 --abbrev-ref HEAD` | 0 | 01c2951f259b54b0ee0fa1e2794adf059932f9a2 / e5428f56fb9eba027f1c1f918d2ec75a4436086c / design/be002-b-company |
| 2 | `node reports/design/BE-002-B/company/B-D01/evidence/run-4602.ts` | 0 | run-4602-out.txt, required-vectors-out.json, compare-4602.csv |
| 3 | `python reports/design/BE-002-B/company/B-D01/evidence/ref_supplementary.py` | 0 | ref-supplementary.json（129 条） |
| 4 | `node reports/design/BE-002-B/company/B-D01/evidence/run-supp.ts` | 0 | run-supp-out.txt, supp-vectors-out.json |
| 5 | `node reports/design/BE-002-B/company/B-D01/evidence/run-perf.ts` | 0 | run-perf-out.txt |
| 6 | `node node_modules/typescript/bin/tsc --noEmit --strict --target es2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions --skipLibCheck <4 个 evidence/*.ts>` | 0 | 无输出 |
| 7 | `git diff --name-only HEAD` | 0 | 空，已跟踪文件无改动 |
| 8 | `git status --porcelain --untracked-files=all` | 0 | 只有 `reports/design/BE-002-B/company/B-D01/` 下的新文件 |

**未执行的步骤**

按任务要求，以下内容没有重跑：
- 全量 oracle
- probe
- 历史测试
- 全量源码审查

以下内容超出本轮范围，没有执行：
- 跨运行时测试（Cocos / 微信）
- 正式测试套件

**说明**
- 第 2 步：十六进制格式化函数原先会去掉末尾的 0，与 Python `float.hex` 的格式不一致（例如 `…39f0p+52`）。这个修正和首次运行是同一批提交的，两次运行都报告 `hexMismatch=0`，判定结果完全相同。现在保存的输出来自修正后的重跑。
- 第 4 步首次运行时，"最难向量"选到了一条由有理预筛直接判定的点，这条点不能用来测试预算。改为只在需要区间计算的点中选取后重跑。
