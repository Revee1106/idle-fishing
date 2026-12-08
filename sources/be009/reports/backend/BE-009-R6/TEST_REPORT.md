# BE-009-R6 测试报告

- 环境：Windows（MINGW64_NT-10.0-19045）、Node v24.20.0、npm 11.4.2
- 起点：`686c7da15ef7cdec9e02bf98862927c3760999d3`
- 所有命令均在本工作区执行；证据日志位于 `evidence/`

## 1. R6 专项（新增 36 项）

| 套件 | 通过/执行 | 日志 |
|---|---:|---|
| `r6-object-identity.test.ts` | 9/9 | 包含在 `verify-be009.log` |
| `r6-compat-authorization.test.ts` | 13/13 | 同上 |
| `r6-allocation-attribution.test.ts` | 14/14 | 同上 |

## 2. 审核方原始六项定点探针（路径替换，断言未改）

| 样本 | 结果 |
|---|---|
| D04 `id == nextObjectSeq` | CORRUPT，文件不变，rev1 |
| D04 正常对照 | VALID rev2，后续 BUY 成功 |
| pending 精确 REORDER | RECOVERED_VALID rev3，`[9,11]` |
| pending 额外删除 | FAILED，`sameFiles=true`，rev1 |
| 普通 pending 合法缩容 | RECOVERED_VALID |
| 普通 pending 过度裁剪 | FAILED |
| 无法归属的新坦克 | FAILED，`tanks.identity`，文件不变 |

汇总 **6/6**（R5 为 3/6）：`evidence/probes-r5-six.log`。
探针源码与替换记录：`evidence/probes/`（9 份，含后续回归探针）。

## 3. 正式入口

| 实际执行 | 通过/执行 | 证据 |
|---|---:|---|
| `npm run test:be009` | **246/246**（原 210 + R6 36） | `evidence/verify-be009.log` |
| `npm run verify:be009`（含 typecheck、消费者、ESM） | **246/246** + Node/Cocos PASS | `evidence/verify-be009-official.log` |
| `npm run verify`（typecheck + build:cocos + be-000） | **82/82** | `evidence/verify.log` |
| `verify:be001` | 199/199 | `evidence/verify-be001.log` |
| `verify:be002` | 155/155 | `evidence/verify-be002.log` |
| `verify:be003` | 40/40 | `evidence/verify-be003.log` |
| `verify:be004` | 64/64 | `evidence/verify-be004.log` |
| `verify:be005` | 25/25 | `evidence/verify-be005.log` |
| `verify:be006` | 45/45 | `evidence/verify-be006.log` |
| `verify:be007` | 60/60 | `evidence/verify-be007.log` |
| `verify:be008` | 137/137 | `evidence/verify-be008.log` |

历史业务合计 **807/807**（82 + 725），全部 `exit=0`。

## 4. 独立探针与专项

| 套件 | 通过/执行 | 证据 |
|---|---:|---|
| 审核方 R4 九项（`retention-and-d04`） | 9/9 | `evidence/r4-nine.log` |
| R3 独立边界（3）+ R2 独立边界（16）+ 容量 2（2） | 21/21 | `evidence/r2-r3-boundaries.log` |
| 原 19 项历史探针 | 18/19（保持 R5 原始结果；唯一失败为已批准前的 D02 旧断言，未修改） | `evidence/original-19.log` |
| 真实 R1 写入 + R1 十四项连续业务 | 1/1 | `evidence/real-and-business.log` |
| 自动出售（容量 1/100、单检查点/多检查点）与奖励级联 | 2/2 | `evidence/real-and-business.log` |
| 曲线一致性（`tests/integration/curve-consistency.test.ts`） | 6/6 | `evidence/curve-consistency-6.log` |
| SAVE-T06 / APP-T03 | 通过 | 含在 246 项 BE-009 |
| Node / Cocos ESM 实际产物消费 | 2/2 | `verify-be009-official.log` 末尾 PASS |

R5 流水保留 29 项矩阵仍由原 R5 套件与 `r5-retention-matrix.test.ts` 覆盖，原 210 项全部通过。

## 5. 真实 R1 与合法保存/重开

- `r6-object-identity.test.ts` ID-09/10：真实夹具五文件复制后加载，
  rev13→14，金币 9880，命令水位 12，`nextObjectSeq` 13；重复加载不写；
  BUY → rev15 / 9870 / 13 / 新流水 `gold:13`；开始钓鱼、后台结算、重开，报告与尝试正常。
- `evidence/real-and-business.log`：真实 R1 兼容后 rev15、rev22（3 次尝试、2 条结算、1 份报告）。
- R6 各正向用例均在实际 `commit` 后重新 `load()` 验证持久化结果。

## 6. 平台门禁（未变化）

浏览器多标签、跨独立进程写入与平台锁、微信开发者工具/真机、广告 SDK、发行性能、
平台数据清除仍为 NOT_RUN；本轮未涉及。
