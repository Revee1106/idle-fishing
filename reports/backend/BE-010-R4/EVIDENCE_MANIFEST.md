# BE-010-R4 · 证据清单

| 路径 | 内容 |
|---|---|
| evidence/original-probes | Gemini 四个原始探针的完整字节副本。 |
| evidence/gemini-original | Gemini 原始环境记录及四个原探针日志。 |
| evidence/red | e283ad8dbd0ec8e49f6e95af106f46c51b11c751 对照副本的构建、原探针重跑和组合红测。exits.txt 包含实际命令及退出码。 |
| evidence/green | 5d380120cdb4b39801c2265f0858feb801f1a508 三个独立验证克隆的日志。exits.txt 列出候选、命令与退出码。 |
| evidence/attempts | 首次构建中发现的类型兼容差异及历史 R1 构建准备。 |
| evidence/source-materials.txt | 独立审核材料、原值校验与冻结引用。 |
| evidence/remote-before-delivery.txt | 交付前远端引用清单，用于推送后逐项比对。 |
| evidence/run-gates.ps1 | 清理、门禁运行和仅路径适配的命令。 |
| evidence/SHA256SUMS.txt | 归档证据与交付报告的 SHA-256。 |

物理状态直接从测试临时目录的三槽文件读取。组合日志保存各槽的世代、revision、游标、广告字段和离线会话 ID，另有挂起的候选提交、收件采样、奖励转换计数、配额、AD 流水和恢复后的业务命令。日志路径见 [组合绿测](evidence/green/r4-time-evidence.log)。

红测以隔离 checkout 运行。绿测 checkout 使用整改代码提交，最终交付提交只追加报告及证据。独立审核原目录保留原状。运行路径适配见 [独立探针回归](INDEPENDENT_PROBE_REGRESSION_REPORT.md)。
