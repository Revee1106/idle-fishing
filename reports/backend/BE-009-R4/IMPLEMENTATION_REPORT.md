# BE-009-R4 实现报告

- 任务：BE-009-R4（R3 复审两项 P1）
- 分支：`dev/be-009`
- 整改起点：`c7a82de8443d155d1fd18a15691b3aa421fd5809`
- 代码与测试提交：`483ce9d1793be03f8eb2466c4795cee7f98da7a0`
- 状态：`BE-009_R4_READY_FOR_REVIEW`

## 1. 修改文件

| 文件 | 变更 |
|---|---|
| `packages/game-application/src/save-validation.ts` | R4-02：`checkLedgerTransition` 支持单事务新增超过容量；新增序号/追加顺序/裁剪净额/无裁剪精确等式。R4-01：`validateSaveStateCompat` 收紧识别（R1 磁盘排序、同毫秒组、连续前部、未计入金币尾段、R1 比较器重建、报告未裁剪） |
| `packages/game-application/src/save-repository.ts` | 提交级流水容量检查（候选自身版本 `maxLedgerEntries`） |
| `tests/backend/be-009/legacy-ledger.test.ts` | LEGACY-R3-04 改为真实 R1 排序形状；新增 LEGACY-R3-04b（任意反转拒绝） |
| `tests/backend/be-009/r3-ledger-transition.test.ts` | 受控追加补 `nextObjectSeq`（正式追加规则）；原非法断言保留 |
| `tests/backend/be-009/r4-ledger-transition.test.ts` | 新增 R4-02 专项 7 项 |
| `tests/backend/be-009/r4-legacy-d04.test.ts` | 新增 R4-01 专项 7 项 |
| `tests/backend/be-009/fixtures/r1-real-12-buy/` | 固定 R1 SHA 真实 12 连买存档（5 文件 + provenance） |
| `reports/backend/BE-009-R4/` | 本目录报告与证据 |

未修改公共契约、正式数值/内容配置、D02/D03/删除授权/Worker 锁/三槽协议。

## 2. R4-01 实现要点

- 严格失败必须仅是流水尾部规则；结构校验全通过。
- 全部 ID 为 `<saveEpoch>:gold:<正整数>`，磁盘顺序必须正好是 R1 `(at, id 字符串)` 排序。
- 数值重建后：前部连续；REORDER 需要同毫秒组内 R1 字符串重排；CLEAR 需要容量上限、最新同毫秒组 ≥2、报告未裁剪、未计入序号尾段只能为金币、R1 比较器重建的最后 `limit` 条等于留存集合。
- 可见被清除 `AUTO_SALE` 不得是档案唯一保护；调整后完整严格校验。
- 真实 R1 12 连买：rev13→14，清空流水，金币 9880、水位 12 与其他字段逐项保持；续买/钓鱼/报告/重开通过。
- 不同时间戳、无尾段、错误尾段、单条、手工反转、篡改留存条目全部冻结且字节不变。

## 3. R4-02 实现要点

- 留存旧后缀不变；新条目正式金色身份、序号 ≥ 旧 `nextObjectSeq` 且递增。
- 由 `nextObjectSeq` 与可见坦克/离线会话推断新增金色序号，可见新条目必须是最后一段。
- 无裁剪时可见收支必须精确等于累计增量；有裁剪时可见收支不超过累计、裁剪净额等于首条可见新流水期初余额减旧尾部余额且与收支差额一致。
- 提交级容量检查；未删除聚合校验、未放宽已确认流水不可变。
- 真实容量 1 场景金币 100→124、goldIn+24、合法末尾明细、COMMITTED、重开 124。

## 4. R3 用例修正

- LEGACY-R3-04：原“任意手工反转”不是 R1 来源形状；改为 R1 排序的真实形状，并新增任意反转 CORRUPT 断言。
- FR-006-R3-01/02：受控追加补充 `nextObjectSeq`，符合 R4 的正式追加规则；改写/删除拒绝断言保留。

## 5. 验证摘要

BE-009 163/163；历史 813/813；R3 边界 3/3；真实 R1 1/1；R2 边界 16/16；原 19 探针 18/19（D02 旧断言）；四条通用命令干净克隆通过；Node/Cocos ESM PASS。详见 [TEST_REPORT.md](TEST_REPORT.md)。
