# BE-009-R1 验收矩阵

实际环境：Windows 10 x64、Node v24.22.1、TypeScript 5.9.3。专项入口 `npm run verify:be009`；原始日志见 [evidence/](evidence/)。Node 真实文件指本机临时目录中的正式三槽文件。Node 侧锁覆盖范围见文末说明。

| 验收项 / 设计 | 关键断言与用例 | 状态 | 证据 / 边界 |
|---|---|---|---|
| SAVE-T01 / 19 §4 | 六次提交、三槽轮换、重开最高、BigInt 超安全数值、同号异内容拒绝 | PASS | repository.test（既有） |
| SAVE-T02 / 19 §4 | 最高槽不可读后消失，确认下限保持，低槽只读 | PASS | disk-faults.test（既有） |
| SAVE-T03 / 19 §4/9 | 合法哈希的最高槽为未知版本时不回落低槽 | PASS | repository.test（既有） |
| SAVE-T04 / 19 §4/5 | 写前 FAILED、部分/全写后 UNCERTAIN、回读/历史/清标中断 | PASS | disk-faults.test（既有） |
| SAVE-T05 / 19 §5 | 写成功但 UI 未收到回执后重开，同 seq 回执不重复扣款 | PASS | application.test（既有） |
| SAVE-T05 / C03 | 同 seq 重放保持唯一重要事件关联 | PASS | ARCHIVE-T12 |
| SAVE-T06 / 18 §11，19 §5/6 | 8h 离线、3h 检查点、子进程第 4h 退出，深度相等 | PASS | offline-consistency.test（既有） |
| SAVE-T07 / 19 §7 | 墓碑后清理中断重开 DELETED，新世代 rev1，坏标记先报错 | PASS | disk-faults.test（既有） |
| **SAVE-T08 / 19 §7** | **重要事件关联永久保留、普通已售档案可裁剪、旧档 UNKNOWN 保守保留、报告/持有/纪录/首次引用保留、裁剪后重要关联仍在、版本切换不变、非法字段拒绝** | **PASS（C03 收口）** | retention.test、important-archive.test（ARCHIVE-T01～T12） |
| SAVE-T09 / 19 §4 | 最高槽暂不可读再消失，重开与历史缺失均冻结 | PASS | disk-faults.test（既有） |
| SAVE-T10 / 19 §4 | 同实例原候选恢复 rev1，换实例/错误候选拒绝 | PASS | disk-faults.test（既有） |
| SAVE-T11 / 19 §4/5 | 候选回读、历史确认、清标各自失败，零收益检查点 | PASS | disk-faults.test（既有） |
| SAVE-T12 / 19 §7，17 §6 | 过期、跨实例、revision 漂移、旧回执、排队旧命令、回读失败均不删除 | PASS | disk-faults/application.test（既有） |
| SAVE-T13 / 19 §4 | 损坏标记结构化凭证、锁内重读、写验证后清标 | PASS | disk-faults.test（既有） |
| SAVE-T14 / 19 §4 | 错误 binding、另实例、合法槽漂移、重放拒绝；时钟失败不消费凭证 | PASS | disk-faults.test（既有）、CLOCK-R01/R02 |
| SAVE-T15 / 17 §6，19 §4 | 首提交遍历写/回读/历史/清标故障；同页恢复 rev1 | PASS | application.test（既有）、CLOCK-R03 |
| LIFE-T01 / 19 §6 | 重复 HIDE/SHOW、续算保留原额度；重复 SHOW 不生成第二报告 | PASS | application.test（既有）、C01-T01 |
| LIFE-T02 / 19 §6 | 未发 HIDE 的重启合成一次会话；报告跨重启可查 | PASS | application.test（既有）、C01-T02 |
| LIFE-T03 / 18 §11，19 §6 | 结算中 HIDE、目标不扩大、重开继续 | PASS | application/offline-consistency.test（既有） |
| LIFE-T04 / 19 §4 | Worker 竞争、缺锁、销毁三阶段；**同一 Node 进程内共享 Web Locks** | PASS（范围受限） | cross-context/disk-faults.test（既有）；非跨进程/多标签页验收 |
| CLOCK-T01 / 19 §2 | 前台回拨拒绝且保留计划，不消费时间 | PASS | application.test（既有） |
| CLOCK-T02 / 19 §2 | 48h 前跳仅 8h 有效区间，其余世界时间 | PASS | offline-consistency.test（既有） |
| CLOCK-T03 / 19 §2 | 前台容差边界、启动严格拒绝、恢复回拨 1ms 零写入 | PASS | application.test（既有） |
| **CLOCK-R01 / C02** | **恢复墙钟 = highWater−1ms → 结构化 `CLOCK_ERROR`，零写入，凭证保留；等于 highWater 合法；非法采样拒绝** | **PASS** | recovery-clock.test CLOCK-R01/R01b/R01c |
| **CLOCK-R02 / C02** | **应用恢复保留原诊断/预览/token/floor；校正后同页恢复；消费后重放拒绝** | **PASS** | CLOCK-R02 |
| **CLOCK-R03 / C02** | **首次待存候选跨时钟拒绝保留，校正后恢复 rev1** | **PASS** | CLOCK-R01d、CLOCK-R03 |
| **CLOCK-R04 / C02** | **恢复已真实提交后采样时钟异常：保持 READY 真实状态、业务门禁、零伪称** | **PASS** | CLOCK-R04 |
| VER-T01 / 19 §9 | 旧报告配置、旧档案与锁定抛竿、新版定价与新抛竿 | PASS | versions.test（既有） |
| VER-T02 / 19 §9 | 缺包、实验包、旧 Schema 失败/成功、原槽保留 | PASS | versions.test（既有） |
| VER-T03 / 19 §9 | 持久事实成就一次发奖，无现场不发 | PASS | versions.test（既有） |
| VER-T04 / 19 §9 | 不兼容库存/装备/鱼缸/鱼种/体色拒绝，原槽字节不变 | PASS | versions.test（既有） |
| VER-T05 / 19 §9 | 剩余 XP 跨阈值只消费剩余，原分配保留 | PASS | versions.test（既有） |
| VER / C03 | 版本切换保留重要事件关联与不可变捕获事实，裁剪规则不变 | PASS | ARCHIVE-T10 |
| APP-T01 / 17 §6.2 | 运行态/持久化变化经订阅发布，业务 revision 不虚增 | PASS | be-008 历史回归 |
| APP-T02 / 17 §6.2 | 命令提示随回执，在线自动溢出提交后经 notices 发布 | PASS | be-008 历史回归 |
| APP-T03 / 17 §6.2，18 §11 | 离线饵料溢出多检查点汇总与崩溃恢复一致 | PASS | offline-consistency.test（既有） |
| APP-T04 / 17 §6.2 | 退订幂等、监听异常隔离、销毁后不接收、回调内异步入队 | PASS | be-008 历史回归 |
| **C01 / 任务 F4 裁决** | **`onShow` 按 void 契约；报告确认后才发布订阅；重复 SHOW 不生成第二份；崩溃后仍可查询；查询不重复发基础收益；失败/不确定不提前发布** | **PASS** | offline-report-contract.test C01-T01～T04 |
| **C04 / 极端损坏** | **全部权威证据损坏：反复 initialize/startNewGame/recoverSave/requestDelete/旧凭证均不重建、不授权、字节不变** | **ACCEPTED_BOUNDARY（PASS）** | corruption-boundary.test C04-T01～T03 |
| **C04 / 保留能力** | **仅世代损坏但历史可核实时，受控删除与新建仍工作** | **PASS** | C04-T04 |
| 多标签页 / 微信真机 | 浏览器真实多标签页、微信开发者工具/真机锁与持久化 | NOT_RUN | 保持原边界；不以 Node 测试冒充 |
| 发布前数据清除 | 目标平台彻底清除本地数据能力与用户指引 | NOT_RUN | BE-009-D01 §5.3 发布前门禁 |

## 锁覆盖范围说明

- `openNodeStore` 的锁是**同一 Node 进程内**按目录的串行队列。
- `cross-context.test.ts` 使用 `node:worker_threads` 的 Web Locks 管理器，覆盖同一进程内多个 Worker 上下文，不覆盖独立 OS 进程。
- 浏览器真实多标签页只在共享同一 Web Locks 管理器时由 `createWebSaveDomainLock` 协调；未做真实浏览器验收。
- 因此不得把现有测试标记为“真实多进程”或“浏览器多标签页”验收。

## 测试数量

- BE-009 专项：69/69 通过（42 项原专项含 1 项按 C03 更新 + 27 项 R1 新增）。
- 历史回归：见 [TEST_REPORT.md](TEST_REPORT.md)（要求保持 813 项通过）。
- 原始日志：`evidence/verify-be009.txt`、`evidence/verify.txt`、`evidence/verify-be001.txt` … `verify-be008.txt`、`evidence/curve-consistency.txt`。
