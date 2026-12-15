# IF-CONTENT-P1-SIM · S2A 同步回执

阶段状态 **S2A_REWORK_REQUIRED**。回执生成前已独立核对远端 59 个分支并 fetch 读回，目标分支 `dev/if-content-p1-sim` 实际 HEAD 为 `5926e782be77ef6147b27b60b935dedf9245c7a6`。正式 main 为 `0aa69bb6def04c666a94092d2dec12091864bca7`，来源记录见 evidence/s2-a/a3-readback/。本回执提交的完整身份以推送后独立读回结果和 Git 历史为准。

| 检查点 | 普通提交及核验时远端 HEAD | 实际证据 |
|---|---|---|
| A0 | `4cbe646997226f695808dbe0c16992ec4bbc6fc1` | [A0 独立读回](evidence/s2-a/a0-readback/) |
| A1 | `d760ca87dfe69ddaffc663cbfdf3552d9e252e9d` | [A1 独立读回](evidence/s2-a/a1-readback/) |
| A2 固定模拟工具与输入候选 | `7559ca1df2c577699af3ae05d47dfefefb863d4c` | [A2 独立读回](evidence/s2-a/a2-readback/) |
| A3 证据、结论与交付报告 | `5926e782be77ef6147b27b60b935dedf9245c7a6` | [A3 独立读回](evidence/s2-a/a3-readback/) |

A2 首次推送后的独立查询遇 TLS EOF，已保留失败记录并以 HTTP/1.1 独立查询、fetch 和实际文件读回恢复门禁，此后才开始 A3。A3 实际读回 EVENTS、六份阶段报告、SHA256 索引及 C06 失败摘要，字节全数与本地提交一致。A3 [原始证据索引](evidence/s2-a/SHA256SUMS) 共 575 条，逐项实际校验通过，索引 SHA256 `f26ddacc776985a86fc985a62eaedb88ad7b51be6951360e080d1f30734ab928`。回执附加的 Git 原始输出独立索引见 [A3 回执证据哈希](evidence/s2-a/a3-readback/SHA256SUMS)。

归档保留 C06 的首个失败，S2A 仍需按矩阵整改及补证。S2B 仅生成与验证 1/10/100 种子计划。现提交回执和增量事件后再独立读回。阶段结论交 GPT-6.2 主控预审及负责人裁决。
