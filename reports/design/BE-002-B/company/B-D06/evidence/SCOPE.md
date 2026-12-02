# 基线、命令与变更范围证据

工作区 `E:\idle-fishing-temp\be002-b-design`，分支 `design/be002-b-company`。开工时 `git status --short --branch` 只有本地与 origin 同步的分支行。工作区、远程设计分支起点、main 及 dev/be-002 均与任务书一致。

| 引用 | 本地及 git ls-remote --heads origin 实查 SHA |
|---|---|
| design/be002-b-company（父提交，B-D05 冻结） | 4e04d4e2784733bbb438e46aeac41f4d5171d8f1 |
| main | 6115f52e95866e577ac1424a8be8d8ab74c34253 |
| dev/be-002 | 01c2951f259b54b0ee0fa1e2794adf059932f9a2 |

B-D04 冻结提交 c10341664dafc9c774ba401a436b2a630651689d 是父基线的祖先（git merge-base --is-ancestor，退出 0）。实验直接从该设计工作区读取源码和指定历史证据。Node 原生可导入正式配置 fixture；虽然本工作区没有 node_modules/.bin，专项不需构建或恢复依赖。

## 命令及结果

从工作区根目录运行 `& ./reports/design/BE-002-B/company/B-D06/evidence/run.ps1`，退出 0。该命令完成四步，逐步命令及实际退出码见 commands.json。正确性共 142 行，性能检查含 9 项独立计时，未计入向量数。脚本以断言失败或命令非零退出中止。

构造向量时出现过两类无效 fixture（config.mjs 初跑，退出 1）。直接把 1e307 写成配置数值会在摘要规范化时被拒；最终使用合法 reelBaseMps 派生有限大值。将个人替代事件添加到地区环境事件列表会得到 CFG01_EVENT_SCOPE；最终 fixture 使用个人事件入口。上述无效输入均未计为误收。最终有效向量与原始输出见 config-out.json。

提交前审计使用现有 package-lock。默认 npm 镜像的公告端点返回 404（退出 1）；以单次命令参数使用 npm 官方注册表，`npm audit --package-lock-only --ignore-scripts --registry=https://registry.npmjs.org --json` 退出 0，报告漏洞数 0。Python 仅使用标准库。

## 零生产修改证明

在全部实验及报告生成之后（提交前），目录外检查如下，两个路径查询均无输出。工作树的唯一条目是本专项未跟踪目录。

```powershell
git diff --exit-code HEAD -- . ':(exclude)reports/design/BE-002-B/company/B-D06/**'
git ls-files --others --exclude-standard -- . ':(exclude)reports/design/BE-002-B/company/B-D06/**'
git status --short --branch
```

评审者可对检查点进行独立验证：在该提交上执行以下命令。第一条应只列出 B-D06 新增文件，第二条对整个专项目录外执行逐树比较，预期退出 0。两条不依赖工作区日志或报告中的结论。

```powershell
git diff --name-status HEAD^ HEAD
git diff --exit-code HEAD^ HEAD -- . ':(exclude)reports/design/BE-002-B/company/B-D06/**'
```

范围包含实验脚本、输入/参考、原始输出和本专项报告。生产源码、正式测试、契约、依赖、配置、文档、历史成果、ISS 和其它分支的变更数均为 0。
