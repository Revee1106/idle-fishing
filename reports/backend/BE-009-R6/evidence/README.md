# BE-009-R6 证据索引

## 1. 审核方探针

`probes/` 保存 R5 复审的九份原始探针。唯一改动是把
`file:///E:/idle-fishing-review-be009-r5/` 替换为本工作区
`file:///E:/idle-fishing-backend/`（换行符统一为 LF）。断言与样本未修改。

- `probe-provenance.json`：原始/副本 SHA-256 与“仅路径替换”的归一化核验；
- `probes-r5-six.log`：六项定点探针，**6/6**（R5 为 3/6）：
  - `D04_UNALLOCATED_GOLD_ID` → `CORRUPT`，`sameFiles=true`，历史 rev1；
  - `D04_PENDING_EXTRA_DROP` → `FAILED`，`sameFiles=true`，历史 rev1；
  - `MALFORMED_NEW_TANK` → `FAILED`，`tanks.identity`，文件不变。

## 2. 回归日志

| 文件 | 内容 | 结果 |
|---|---|---|
| `verify-be009.log` | `npm run test:be009`（最终代码） | 246/246 |
| `verify-be009-official.log` | `npm run verify:be009`（含消费者与 ESM） | 246/246 + Node/Cocos PASS |
| `verify.log` | `npm run verify`（typecheck + build:cocos + be-000） | 82/82 |
| `verify-be001.log` … `verify-be008.log` | 历史业务各套件 | 199/155/40/64/25/45/60/137，全部通过 |
| `r4-nine.log` | 审核方 R4 九项 `retention-and-d04` | 9/9 |
| `r2-r3-boundaries.log` | R3 独立 3 + R2 独立 16 + capacity2 2 | 21/21 |
| `original-19.log` | 原 19 项历史探针（保持原始结果） | 18/19（D02 旧断言，未修改） |
| `real-and-business.log` | 真实 R1 写入 + 兼容后 14 项业务 + 自动出售/级联 | 1/1、2/2 |
| `curve-consistency-6.log` | `tests/integration/curve-consistency.test.ts` | 6/6 |
| `environment.txt` | 环境与起点 SHA | — |

## 3. 关键实测输出

- `probes-r5-six.log` 中的 JSON 行记录了实际拒绝原因、`sameFiles`、确认 revision 与采纳后明细；
- `r4-nine.log` 中的 `DELETE_*` 与 `D04_INTERIOR_ONLY` 给出 R4 原负向结果；
- `real-and-business.log` 中 `R3-D04 compat accounting` / `R1 normal public commands into R2` /
  `R1_CONTINUATION` / `R1_FISHING_REOPEN` 记录真实 R1 的 rev14、9870、rev22。

## 4. Git

- `git-start.txt`：整改起点与分支；
- `git-scope.txt`：改动文件范围与统计；
- `remote-head.txt`：推送后本地/远端完整 SHA（提交后生成）。
