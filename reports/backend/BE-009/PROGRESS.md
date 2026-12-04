# BE-009 阶段进度

更新于 2026-12-04（台北时间）。授权分支 `dev/be-009`。冻结起点 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`。本提交是可继续开发的阶段检查点，整体状态为 **CONTRACT_BLOCKED**。

## 已实现

- 正式三槽仓库、规范载荷 SHA-256、可信确认下限、持久世代、受控墓碑、事务确认和零收益恢复检查点。
- 持久化应用组装、真实文件首提交流程、命令回执崩溃重开、启动与恢复时钟门禁。
- 正式引擎离线分片、报告、旧锁定目标恢复、版本装载与配置切换、持久状态与相邻事务检查。
- 旧 Schema 的受控夹具验证、Node 文件验收端口、Node Worker 独占锁、Node/Cocos 双产物消费、已证实可安全裁剪的历史范围。

## 验证证据

历史回归 813/813，BE-009 专项 40/40，失败与跳过均为 0，Node 与 Cocos ESM 消费检查通过。专项验证中的 Node 进程退出场景从 3h 已确认文件恢复，最终业务状态与不中断运行深度相等。鱼缸最后合法槽位回归已修正，红绿日志在 evidence 下。原始命令输出见 [测试报告](TEST_REPORT.md) 和 [验收矩阵](ACCEPTANCE_MATRIX.md)。

## 未完成与继续顺序

1. C01 需要设计方裁决 `onShow(): Result<void>` 与任务所需的 `reportIds`。当前 `initialize` 返回本次报告 ID，`onShow` 后的正式消费途径为订阅和 `read.reports`。
2. C02 需要设计方裁决 `RecoveryResult` 是否添加专属时钟原因。当前仓库在回拨时先阻止写入，启动及 SHOW 返回 `CLOCK_ERROR`。
3. C03 需要设计方界定裁剪后仍能识别的重要事件档案。C04 记录了所有权威世代证据均不可核实时的删除限制。
4. VER-T04 需补齐鱼和颜色删除的专项证据。浏览器真实标签页、微信开发者工具/真机、发行内存与性能仍须分别实测。IF-010 的广告 SDK 与发奖保留后续交接。
5. 接到裁决后，先补授权范围内的契约与回归，再按任务书重新执行全量验证、提交和远端 SHA 对照。建档、恢复、删除或版本规则有变化时，更新接口接线及验收矩阵。

## 家庭电脑恢复

在相同仓库获取阶段分支。已有本地分支时执行 `git switch dev/be-009` 后 `git pull --ff-only origin dev/be-009`。首次检出可执行 `git fetch origin dev/be-009` 和 `git switch --track origin/dev/be-009`。读取本文件及 [问题报告](ISSUE_REPORT.md)，使用锁定依赖 `npm ci` 后运行 `npm run verify:be009`。真实 Node 文件由测试建立在临时目录，无需复制公司电脑存档、缓存或构建目录。

继续开发以前用 `git rev-parse HEAD` 与 `git ls-remote --heads origin dev/be-009` 核对当前完整 SHA。GitHub 直连不可用时可使用本机已配置的单次代理，不写全局配置。
