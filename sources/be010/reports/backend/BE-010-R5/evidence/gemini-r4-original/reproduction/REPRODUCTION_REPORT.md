# Gemini R4 原始独立探针复跑环境与结果（R5-A2）

- 证据类别：`GEMINI_ORIGINAL_PROBE_REPRODUCTION`（原始材料 `GEMINI_ORIGINAL_REVIEW` + 本轮复跑 `RERUN`，两者来源身份独立）
- 原始候选 SHA：`1f45ee0294db8131a9160644ef4409f6498b8119`
- 复跑固定 SHA：`1f45ee0294db8131a9160644ef4409f6498b8119`
- 复跑独立工作树：`E:/idle-fishing-r5a2-r4`（`git worktree add --detach ... 1f45ee0`，工作树 `git status --porcelain` 计数 `0`）
- Node：`v24.20.0`
- 运行命令：`node --test probe-r4-independent.test.mjs`（工作目录 `E:/idle-fishing-r5a2-probe`）
- 退出码：`1`

## 与原审核目录的关系

- 原审核输出目录 `E:/idle-fishing-review-output/BE-010-R4-FINAL-REVIEW-GEMINI` 全程只读，未覆盖、未修改。
- 原始材料整体复制到 `../original-materials/`；以其自带 `evidence/SHA256SUMS.txt` 复核，`61/61` 项全部 `OK`。
- 原审核工作区 `E:/idle-fishing-review-be010-gemini-r4` 只读；其 `HEAD = 1f45ee0294db8131a9160644ef4409f6498b8119`、工作树干净。

## 路径适配（唯一差异）

原探针使用绝对 `file:///E:/idle-fishing-review-be010-gemini-r4/...` 导入。复跑副本仅将这 6 处导入前缀替换为 `file:///E:/idle-fishing-r5a2-r4/...`，**未修改任何业务断言、场景、时钟推进或 barrier 条件**。逐行差异见 `path-adaptation.diff`。

## 固定 R4 工作树构建

独立工作树缺少构建产物与 `node_modules` 链接。复跑前仅执行：

1. 用 junction 将 `node_modules/@idle-fishing/{contracts,game-core,game-config,game-application}` 指向该工作树自身 `packages/`；`@types/typescript/undici-types` 指向本机已安装依赖。
2. `tsc -p packages/contracts/tsconfig.json`
3. `tsc -p packages/game-core/tsconfig.json`
4. `tsc -p packages/game-config/tsconfig.json`

未修改任何源码文件；`dist/` 与 `node_modules/` 均为忽略产物。

首次尝试（`probe-r4-independent.failed-first-attempt.log`）因缺少 `game-config/dist` 报 `ERR_MODULE_NOT_FOUND`，属于环境准备失败，不计入业务结果；补齐构建后得到正式复跑日志。

## 结果对照（与本轮独立复跑一致）

| 用例 | 原始日志 | 本轮复跑 | 关键实测 |
|---|---|---|---|
| IND-QA03（7 场景双入口等价） | PASS | PASS | direct/provider 逐字段一致 |
| IND-A1（recoverSave 报告提交 +3s） | FAIL | FAIL | `actual=1700000021500`，`expected=1700000024500`（失步 3000ms） |
| IND-A2（onShow 报告提交 +65s） | FAIL | FAIL | `createdAt=1700000002000`，`expiresAt=1700000062000`，`now=1700000067100` → `AD_EXPIRED` |
| IND-A3（自定义端口 HIDE 失败 +65s） | FAIL | FAIL | `createdAt=1700000000000`，`expiresAt=1700000060000`，`now=1700000065100` → `AD_EXPIRED` |
| IND-A4（createGameRecord 首提交 +65s） | FAIL | FAIL | `status=FAILED/AD_EXPIRED`，`now=1700000065100` |
| IND-B1 direct（报告提交中 HIDE +65s 后台） | FAIL | FAIL | `createdAt=1700000002000`，`cursorMs=1700000002000`，`now=1700000067600` → `AD_EXPIRED` |
| IND-B1 provider | FAIL | FAIL | 与 direct 完全一致 |
| IND-B2（交错 HIDE/时钟错误） | PASS | PASS | 保留首会话/`away`，`CLOCK_ERROR` 后精确 `REWARDED` |
| IND-C1（mono 重置） | PASS | PASS | 重置后 `AD_TIME_UNVERIFIED`，HIDE→SHOW 后精确 `REWARDED` |
| IND-C2（不可信回调不重解释） | PASS | PASS | 保持 `AD_TIME_UNVERIFIED` |
| IND-D1（已登记回调跨恢复不可变） | PASS | PASS | 原映射 `REWARDED`，`completedAt` 精确 |

汇总：`11` 项，`5 pass / 6 fail`，与原始 `probe-r4-independent.test.log` 的失败集合与关键数字逐项一致。独立重复执行第二次结果完全一致（`probe-r4-independent.repro-run2.log`）。机器可读结果见 `reproduction-summary.json`。
