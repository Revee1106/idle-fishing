# BE-010 F07-R4 冻结协议真实行为验证 · GPT-6.2 主控复核与裁决

- 事件 ID：BE-010-F07-R4-CODEX-VALIDATION-MASTER-REVIEW-01
- 任务：BE-010-R5-A2-F07-R4
- 子任务：BE-010-F07-R4-FROZEN-COMPAT-CODEX-VALIDATION-01
- 日期：2026-12-11（Asia/Taipei；精确时分 UNKNOWN）
- 主控/复核者：GPT-6.2；模型额度、具体档位及实例 UNKNOWN
- 工程验证执行者：Codex Desktop 0.174.0-alpha.17；模型自述 GPT-6；精确子型号、后端路由、推理档位及额度 UNKNOWN
- 独立审核者：UNASSIGNED
- 正式主控状态：BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED（维持）
- 本次主控复核状态：MASTER_EVIDENCE_REVIEW_COMPLETE_REWORK_REQUIRED
- Codex 子任务状态：CODEX_VALIDATION_REWORK_REQUIRED（主控已核验证据支持该结果）

## 1. 裁决摘要

**主控裁决：维持 BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED。**

Codex 的 FC-T05 FAIL 已由 GPT-6.2 从远端报告、原始轨迹、固定 R4 源码和物理三槽存档复核。失败不是单纯的测试断言或 fixture 问题：最终报告候选槽实际写入后，写入返回 UNCERTAIN；同进程恢复在仍为 BACKGROUND 时开出新的离线会话，真实引擎和物理存档记录了额外 120,000 ms 钓鱼、525 金币和 525 XP，后续 SHOW 又确认第二份报告。

另一个独立子项是：最终报告已确定提交的正常路径，下一次 SHOW 没有把 3,000 ms 恢复尾以 WORLD_ONLY 持久化。真实 WORLD_ONLY 无 offline 对象的三槽提交原语可以工作，但尚未接入该生命周期。

因此：
- 新增 MR3-P1-01：同进程 UNCERTAIN final 采纳后，在 BACKGROUND 状态错误开启新 offline 和新额度。
- 新增 MR3-P2-01：已确认 final 后的直接 SHOW 路径未持久化 WORLD_ONLY 恢复尾。
- 原 MR2-P1-01～03、MR2-P2-01 不关闭、不替代，仍保持未解决。
- 负责人已接受的特殊跨重启不可区分风险继续按接受限制记录；不将其扩大为严格跨重启保证，也不以此豁免同进程 FC-T05 失败。
- 不批准任何生产整改、冻结协议/公共契约/原测试修改、DeepSeek 新整改、独立审核、R5-B、FE-004、设计/代码冻结、合并 main 或创建 tag。

## 2. 固定基线与远端状态

本次核验前，GitHub 远端完整 heads 枚举为 52 个。相关分支：

| 分支 | 实际远端 SHA |
| --- | --- |
| main | e91c378c6051a9a2974a8b537e51598c281bdb0d |
| dev/be-010 | 6aac6a7ec5d6dbf546448965f362a5804d5a81f7 |
| dev/be-009 | f152de61fd5a4adeba14991e5dc3489d92eb0105 |
| dev/fe-003 | 1df727d46759f5e0427a20c6e6f21c13722fa571 |

固定业务身份不得混淆：

| 身份 | 固定 SHA |
| --- | --- |
| BE-010 固定设计候选 | 0ddc4faef9d007a72a7d943acf788b874ed232f4 |
| BE-010 R4 固定源码 | 5d380120cdb4b39801c2265f0858feb801f1a508 |
| BE-009 冻结代码 | 03c64fc6e1057c9cee8c813450d1b43b447384f4 |

Codex 证据归档提交：
- 提交：6aac6a7ec5d6dbf546448965f362a5804d5a81f7
- 唯一父提交：31e8e83e16302aa355cb3ee5822e8de5cbf55755
- 实际远端 dev/be-010 HEAD：与归档提交一致
- 归档路径：reports/backend/BE-010-R5/F07-R4/evidence/frozen-compat-codex-validation/

GPT-6.2 通过 GitHub Git Tree 对 parent 与 head 的完整递归树进行差异核验，两个 tree 均未截断：
- 新增文件：1,243
- 修改既有文件：0
- 删除既有文件：0

远端 SHA256SUMS 清单包含 1,242 条唯一文件记录，无重复路径。Codex 报告称本地与远端 1,242/1,242 摘要匹配、远端 1,243/1,243 文件读回匹配。GPT-6.2 已从远端读取完整 VALIDATION_REPORT、SHA256SUMS、source-integrity.tsv、关键 FC-T05 轨迹、运行日志和物理存档槽；GPT-6.2 未在本环境重新下载并逐一计算全部 1,242 个远端文件的 SHA-256，不将执行者全量复算冒充主控独立复算。

本次只读恢复已从 main 根目录 PROJECT_CONTEXT.md 开始，并读取 AGENTS.md、PM-002 治理协议、状态/计划/决策索引及任务专项材料。main、dev/be-009、dev/fe-003 均未被本次 Codex 证据归档改变。

## 3. Codex 执行与原始回归证据

### 3.1 执行身份与权限

- Codex 角色为负责人指定的冻结协议真实行为工程验证执行者，不是生产实现者、设计冻结者或独立审核者。
- Codex 自述 Windows Codex Desktop 0.174.0-alpha.17，模型 GPT-6；精确子型号、路由、档位、额度 UNKNOWN。
- GPT-6.2 继续担任项目主控、设计裁决、任务制定、报告接收及本次复核角色；实际额度 UNKNOWN。
- DeepSeek 4.1 Flash 1017 保持历史设计执行者身份，本次未被重新分配任务。
- 独立审核者仍 UNASSIGNED。Codex 工程验证不构成独立审核。

### 3.2 原始冻结测试

远端归档日志：
- be009-verify-be009.log：246 tests / 246 pass / 0 fail / exit 0，包含未修改的 LIFE-T01/T03。
- be010-r4-verify-be010.log：140 tests / 140 pass / 0 fail / exit 0。
- source-integrity.tsv 记录两套固定 checkout 的 package.json、package-lock.json SHA 匹配，且 git diff --exit-code HEAD 均为 exit 0 / CLEAN。

GPT-6.2 已读取上述日志尾部并核对测试计数。该结果证明固定原始回归命令在本次隔离环境通过，不证明 FC-T05 新路径正确，也不替代平台/SDK/真机测试。

### 3.3 专项矩阵及夹具问题

Codex 报告的 FC-T01～FC-T09 结果为：
- FC-T01～FC-T04：PASS
- FC-T05：FAIL
- FC-T06～FC-T09：PASS

必须保留以下历史运行事实：
- probe-run-03.log 首轮为 14/16，两个 FC-T03 子项因 fixture 不满足生产配置约束而失败；原日志保留。
- probe-fc03.log 对这两个 FC-T03 子项使用合法配置夹具定点复跑，2/2 PASS。
- probe-economic.log 为 1/1 PASS，含义是探针成功重现并断言了 FC-T05 缺陷，不是产品行为通过。
- 不得把修订后定点复跑覆盖或删除首轮失败日志。

GPT-6.2 已重点复核 FC-T05 的完整证据链；没有在本次主控复核中独立重跑全部九组探针，也没有重跑完整设计候选模型。因此 FC-T01～04、FC-T06～09 的 PASS 仍需按其报告与已读证据的实际范围解释，不升级为全量独立审核结论。

## 4. MR3-P1-01：同进程 BACKGROUND 恢复错误开启新离线会话

### 4.1 物理证据

关键原始轨迹：
economic-impact/traces/uncertain-final-active-fishing.json

final-written-unconfirmed 物理存档：
- history 仍确认 revision 13。
- transaction marker 指向 generation 1、expectedRevision 13、targetRevision 14、slot 1，requiresWriteVerification=true。
- slot 0 revision 13 保留原 offline:1；cursor=1700000120000，target=1700000120000，allowanceMs=28,800,000，settledUntil=1700000120000。
- slot 1 revision 14 已实际写入，报告 a3513d77-61c1-4da8-b3db-fc1b0ee53186:report:1 已生成，引用原 session offline:1；history 尚未前进，写入结果返回 UNCERTAIN。

同进程 recoverSave(STANDARD) 后，fresh-allowance-before-online 的物理 slot revision 18 显示：
- runState 仍为 BACKGROUND。
- cursor=1700000240000。
- 原报告 report:1 仍完整存在，区间 [1700000000000, 1700000120000]，acc.fishingMs=120,000、goldIn=549、xp=564。
- 新 offline 对象为同 epoch 的 offline:54。
- 新会话 startedAt=1700000120000，target=1700000240000，settledUntil=1700000240000。
- 新 allowanceMs=28,800,000，deadline=1700028920000。
- 新会话 acc.fishingMs=120,000、goldIn=525、xp=525。
- 个人金币 649→1174，总 XP 564→1089。

后续 SHOW 的物理 slot revision 19 已持久化两份报告：
- report:1 / offline:1：[1700000000000, 1700000120000]
- report:54 / offline:54：[1700000120000, 1700000240000]

两段区间相邻、不重叠；两个 report/session ID 不相同。本次反例不是同一时间区间重复结算，也不是 report ID 碰撞，而是在没有真正恢复在线边界时错误开启第二份离线会话和额度。

### 4.2 固定源码根因

固定 R4 源码 packages/game-application/src/application.ts：
- recoverTask 在 RECOVERED_VALID 后调用 restoreForeground(true)，见固定源码约第 1614 行。
- restoreForeground 在判断是否仍处于前台之前，遇到 offline 缺失且 synthesize=true、wall>cursor 时调用 openOffline 并提交新会话，见约第 1433–1439 行。
- 后续离线推进后才检查 foreground；若 HIDE 已发生，再把运行态恢复为 BACKGROUND。此时新 offline 已经被持久化并取得新 allowance。

这条路径与负责人接受的方案 A 不兼容：同进程 final 已被物理确认但尚未有效 RUNNING 时，应由 RECOVERY_TAIL 承担无个人收益的 WORLD_ONLY 责任，不应再次建档或开启新额度。

### 4.3 主控定级

**MR3-P1-01 / P1 / REWORK_REQUIRED。**

理由：在仍为 BACKGROUND 的状态中创建新的 8 小时离线额度，并由真实引擎结算出 120,000 ms 钓鱼、525 金币和 525 XP。该行为直接违反负责人接受的同进程责任边界和既有收益规则，具有经济完整性影响。

此项是 R4 固定源码的真实生命周期缺陷，不是对 BE-009 冻结存档协议的修改请求。不得通过扩大 allowance、修改 target、改写已确认报告或放宽冻结校验来规避。

## 5. MR3-P2-01：正常 COMMITTED 路径遗漏 WORLD_ONLY 恢复尾

run-03/traces/final-committed.json 记录：
- final 报告提交成功。
- HIDE 后物理存档确认 revision 5，cursor=1700000006000。
- 随后 SHOW 的 wall=1700000009000，应用内状态进入 RUNNING，但物理 history、三个 slot 的 digest 与 HIDE 后完全相同。
- FC-T05 明确记录：6000→9000 的 3,000 ms WORLD_ONLY catch-up 未持久化。

另一个独立探针证明真实引擎可在无 offline 对象时执行 WORLD_ONLY，并通过正式三槽仓库提交；该可行性子项不等于生产生命周期已经接入。

**MR3-P2-01 / P2 / REWORK_REQUIRED。**

理由：负责人接受的 RECOVERY_TAIL 方向要求不丢弃真实世界时间。直接成功路径未推进并持久化恢复尾，说明责任设计仍未覆盖 final COMMITTED 的正常分支。

不得将这 3,000 ms 改记为 OFFLINE 钓鱼收益，也不得创建新 offline 来补偿。

## 6. 已接受的跨重启限制

Codex 以两组不同进程历史验证：
- 历史 A：报告已确认，但应用仍处于 BACKGROUND。
- 历史 B：同一物理状态已处理 SHOW 并在内存中进入 RUNNING，但尚无新持久化写入。
- 两组 generation、history、三个 slot 的原始 digest 完全相同，transaction marker 均缺省。
- 两个独立 Node 进程对相同字节冷加载，得到相同合成结果。

负责人已明确接受现有冻结冷启动合成规则导致的该特殊跨重启风险，不要求本轮实现严格跨重启区分。本次将其记录为 ACCEPTED_LIMITATION，不修改 BE-009 存档协议，不新增持久化恢复标记，不宣称跨重启绝对安全。

该接受仅覆盖上述已披露的特殊跨重启不可区分限制，绝不覆盖 MR3-P1-01 同进程 BACKGROUND 新开额度的行为。

## 7. 对原 MR2 项的处置

以下事项按负责人明确要求全部保留，不因本次 FC-T06/07 运行时结果而关闭：

1. MR2-P1-01：设计候选允许同会话修改已确认 target，与 BE-009 / BE-010 R4 冻结校验的不可变 target 冲突。
2. MR2-P1-02：候选模型 NEWGEN 对旧档报告/经济资格隔离不正确；需区分同档恢复、时钟世代变化和真实删除新开局。
3. MR2-P1-03：候选模型报告 ID / session ID 分配与 GOLD 一次性键仍存在已归档碰撞反例。
4. MR2-P2-01：独立 oracle 对实际 HIDE/SHOW、锁、OFFLINE/WORLD_ONLY 责任、累计器和 ledger 截断的覆盖证明仍不充分。

FC-T06/07 是固定 R4 运行时证据，不是对 DeepSeek 候选模型的完整重新验证；Codex 没有重新运行候选模型全部 14 个 INV、完整模型测试或全部历史负控制。因此这些证据不得被用来关闭 MR2 项。

继续保留原 12 REV、14 INV、OBS-01/02/03/OBS-REW-01、MODEL_PARTIAL、全部历史证据限制、历史归档时序偏差及所有 NOT_RUN 项。

## 8. R4-G01～G10 主控复核矩阵

| Gate | 主控裁决 | 依据 |
| --- | --- | --- |
| G01 基线权限 | PASS（历史时序偏差保留） | 52 heads、固定候选/源码/冻结 SHA 和本次交接核验；受保护路径无变更。历史归档时序偏差不追溯治愈。 |
| G02 缺陷追踪 | REWORK_REQUIRED | 原 MR2-P1-01～03、MR2-P2-01 仍未关闭；新增 MR3-P1-01 / MR3-P2-01。 |
| G03 契约 | PASS（限本次核验范围） | BE-009 冻结协议、公共契约、生产源码、原测试均未被本次归档改动；原始 246/140 套件通过。 |
| G04 状态/坐标 | REWORK_REQUIRED | UNCERTAIN 恢复仍可在 BACKGROUND 开新 offline；COMMITTED 直达路径遗漏 WORLD_ONLY 尾。 |
| G05 模型 | NOT_REVERIFIED / MODEL_PARTIAL | Codex 未重新运行固定设计候选的完整模型与全部必验场景；不能采信既有自评升级 PASS。 |
| G06 不变量/负控制 | REWORK_REQUIRED | FC-T08 报告的负控制通过不等于完整 INV-T01～T14 独立重验；新生命周期反例尚未被现有模型充分约束。 |
| G07 组合覆盖 | REWORK_REQUIRED | FC-T05 的真实组合路径失败；原枚举 nodeLimitHit=true、有界限制继续保留。 |
| G08 历史/回归 | PASS（限定原始套件） | BE-009 246/246、BE-010 R4 140/140 日志通过；历史与平台 NOT_RUN 边界保持。 |
| G09 文档与风险 | PARTIAL / DESIGN_BLOCKED | 已记录负责人接受的跨重启限制及本次新反例；后续获授权的设计修订仍须同步权威设计入口、状态机、缺陷矩阵和验收映射。 |
| G10 远端交付 | PASS（证据归档范围） | 6aac6a7… 远端读回；完整 Git Tree 差异为 1,243 新增、0 修改、0 删除；清单与关键证据可读取。 |

以上 Gate 结论不代表设计 READY、独立审核 PASS、负责人 FINAL_PASS 或冻结。

## 9. 后续整改方案建议（未授权）

优先保持 BE-009 冻结协议、一次性 target 锁定、原 allowance/deadline/extension 和现有收益规则。建议下一轮只解决现有 F07-R4 范围内的设计与模型缺陷：

1. 明确 RECOVERY_TAIL 的同进程责任状态：绑定已确认 reportId、endedAt、可信 cursor、通知配对/版本、广告 claim 和配置迁移门控；不得伪造仍存在的 offline 对象。
2. 修复设计层生命周期：UNCERTAIN final 物理恢复成功但仍 BACKGROUND 时，不得调用会合成新 offline 的路径；不创建新 offline、不分配新额度、不发钓鱼收益、不生成第二份报告。
3. 正常 COMMITTED final 路径的下一次 SHOW 必须先以 WORLD_ONLY 推进并持久化恢复尾，再建立有效 RUNNING 边界；不得把恢复尾计为 OFFLINE，也不得改写已确认报告。
4. 只有在真正有效 RUNNING 之后发生新的 HIDE，才允许依 BE-009 冻结 openOffline 规则建立下一会话。
5. 对 COMMITTED、确定失败、UNCERTAIN 且落盘/未落盘，叠加 HIDE/SHOW 在 final 写入前/中/后的 direct/provider 交错；核对三槽确认、report/session ID、nextObjectSeq、target/A/D、settledUntil、acc、lostMs、金币、XP、鱼获、RNG、广告 claim 和配置迁移。
6. 增加独立 oracle 负控制：后台 recoverTask 不得新开 offline；WORLD_ONLY 尾必须推进且持久化；HIDE 在 WORLD_ONLY 写入中不得重复推进或丢失责任；未确认写入不得先开放新额度。
7. 冷启动仍按负责人已接受的限制处理，不改存档协议、不增加持久化标记，不声称严格跨重启保证。
8. MR2-P1-01～03、MR2-P2-01 必须分别完成，不能以 FC-T05 新修复代替；完整重验原 12 REV、14 INV、G01～G10，保留 246/140 原始回归和所有历史观察/NOT_RUN。

建议的下一执行对象仍未任命。若负责人之后授权设计/模型返工，再依据当时额度和独立审核关系动态指定 DeepSeek 或其他模型；本报告不构成 DeepSeek 新任务授权。

## 10. 最终门禁与未授权事项

当前状态：
- BE-010 F07-R4：BE-010_F07_R4_REWORK_REQUIRED / DESIGN_BLOCKED。
- Codex 验证子任务：CODEX_VALIDATION_REWORK_REQUIRED，已完成交付并由主控复核。
- MR3-P1-01、MR3-P2-01：OPEN / REWORK_REQUIRED。
- MR2-P1-01～03、MR2-P2-01：OPEN，全部保留。
- 独立审核者：UNASSIGNED。
- DeepSeek 新整改：NOT_AUTHORIZED。
- R5-B、FE-004、设计冻结、代码冻结、合并 main、创建 tag：NOT_AUTHORIZED。
- main 与 FE-003 分支不变；FE-003 R3 既有 FINAL_PASS 不等于冻结、合并或 FE-004 授权。

本次只完成远端证据审查、主控裁决报告和动态任务书归档。未修改生产源码、冻结协议、公共契约、原测试、候选模型或任何前端文件；未启动其他模型的后续整改或独立审核。

