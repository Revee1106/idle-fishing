# BE-009-R6 独立审核证据目录索引

- 审核工作区：`E:\idle-fishing-review-be009-r6-opus`（`03c64fc6e1057c9cee8c813450d1b43b447384f4`）
- R1 基线克隆：`E:\idle-fishing-review-be009-r6-opus-r1`（`7dbb21b13ec333242cce7400554e3ebe568b568b`）

## 1. Git、环境与退出码
- `environment.txt`：Node `v24.20.0`、npm `11.4.2`
- `remote-head.txt`：远端 `dev/be-009` 与 `main` 完整 SHA
- `git-before.txt` / `git-after.txt`：主工程及前后端开发工作区审核前后 Git 状态（完全一致）
- `git-scope.txt`：R5→R6、R6 双候选间及 BE-008→R6 范围核对、版本常量与历史测试零改动验证
- `review-clone-status.txt`：两个独立审核克隆结束时 Git 工作树状态（均为 clean）
- `exits.txt`：所有命令实际退出码汇总

## 2. 安装、构建与正式测试日志
- `npm-ci.log` / `r1-npm-ci.log` / `r1-build.log`
- `verify-be009.log`（246/246 + tsc + dist-consumer PASS）
- `r6-object-identity.log`（9/9）、`r6-compat-authorization.log`（13/13）、`r6-allocation-attribution.log`（14/14）
- `r5-retention-matrix.log`（29/29）、`d02.log`（9/9）、`save-t06.log`（2/2）
- `esm-consumer.log`（Node + Cocos ESM PASS）、`typecheck.log`、`typecheck-cocos.log`
- `verify.log`（82/82）、`verify-be001.log`（199/199）至 `verify-be008.log`（137/137）
- `curve-consistency.log`（6/6）

## 3. 独立探针源码（`probes/`）与执行日志
- `probes/*.mjs` + `probes/*.path.diff`：从 R5 原始证据复制并仅替换路径，附带与 R5 原件的 diff
- `probes/r6-vs-r5-probe-comparison.txt` & `probes/r6-vs-r5-probe-diff.txt`：R6 开发归档探针与 R5 路径适配版的差异核对（仅路径差异）
- `probe-d04-watermark.log`（1/1）、`probe-pending-and-allocations.log`（5/5）
- `probe-retention-and-d04.log`（9/9）、`probe-independent-boundaries.log`（3/3）、`probe-independent-r2-boundaries.log`（16/16）、`probe-capacity2-independent.log`（2/2）
- `probe-independent-original-on-r2.log`（18/19，仅 R-A10 失败）
- `probe-real-r1-save.log`（1/1）、`probe-business-ledger.log`（2/2）

## 4. R1 真实历史文件重生成证据
- `r1-regenerated/`：由独立 R1 克隆重生成的五个物理文件（`save_generation.json`、`save_history_meta.json`、`save_slot_0.json`、`save_slot_1.json`、`save_slot_2.json`）
- `r1-regenerate.log`：R1 生成日志
- `r1-hashes.json`：五个文件 SHA-256 与 R5 历史基线对比（5/5 `match: true`）
