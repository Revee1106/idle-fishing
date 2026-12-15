# IF-CONTENT-P1-SIM · S1 同步回执

候选交付于 2026-12-15 Asia/Taipei 推送到规范分支 dev/if-content-p1-sim。随后独立执行 git ls-remote --heads origin，再 fetch 实际分支并从 FETCH_HEAD 读回任务书、事件、五份报告、K3 验收摘要和证据清单。关键文件与提交内容逐字节相同，upstream ahead/behind 为 0/0。正式任务书仍为启动时的 blob 5af99dfef3c66634a066a36f62697c94096d6aa7。

| 节点 | 已独立核验的实际远端 SHA | 原始记录 |
|---|---|---|
| K0 接手 | 213a60322acf2adb83f9d65f4a255499f6052ec6 | [K0 同步](evidence/s1/k0/sync.txt) |
| K1 / M01 | 74b75a94a4231c28e49ebd3b629505c79bc09421 | [K1 同步](evidence/s1/k1/sync.txt) |
| K2 / M02–M04 | 0fff396e684135fa692f40ec3f53c757d4ec4b4f | [K2 同步](evidence/s1/k2/sync.txt) |
| K3 候选 / M05–M08 | 16c0cbd5c81315f1b728391f847481db994a18a4 | [K3 独立读回](evidence/s1/k3/candidate-sync.txt) |
| 固定 main | 0aa69bb6def04c666a94092d2dec12091864bca7 | [K3 全量 heads 输出](evidence/s1/k3/candidate-sync.txt) |
| 固定实验候选／contentHash | 699846174aff8d575a96938cb094cefbbf226137 ／ c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab | [七指纹](evidence/s1/k0/preflight.txt) |

候选证据清单的 75 条字节哈希全部核对，受保护路径 Git 零差异。[证据清单](evidence/s1/k3/SHA256SUMS.txt) · [范围证明](evidence/s1/k3/scope.txt)

归档执行者为负责人指定的 Codex 6.2 Sol High，本会话宿主 Codex Desktop；具体执行路由和额度为 UNKNOWN。正式独审 UNASSIGNED。M01～M08 状态、历史观察、未验证项和后续门禁见 [验收矩阵](S1_MATRIX.md) 与 [问题报告](ISSUE_REPORT.md)。

本回执是候选后的追加归档。回执提交经普通推送并独立读回后，当前状态为 **S1_REVIEW_READY**，待同步事项 NONE。回执提交自身 SHA 通过实际查询获知。主控预审、负责人裁决及 S2/S3 继续分别依各自门禁。

