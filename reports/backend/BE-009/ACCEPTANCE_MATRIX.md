# BE-009 验收矩阵

实际环境为 Windows 10 x64、Node 24.20.0。专项入口为 `npm run verify:be009`，原始日志见 [verify-be009.txt](evidence/verify-be009.txt)。Node 真实文件指本机临时目录中的正式三槽文件。Node Worker 独立执行上下文通过原生锁访问同一目录。

| 验收项 / 设计 | 关键断言与用例 | 状态 | 尚存边界 |
|---|---|---|---|
| SAVE-T01 / 19 §4 | repository.test，6 次提交、三槽、重开选择最高、BigInt 超安全数值、同号异内容拒绝 | PASS | Node |
| SAVE-T02 / 19 §4 | disk-faults.test，最高消失后确认下限 2，低槽 1 只读 | PASS | 截断、历史缺失及权限由 Node 注入 |
| SAVE-T03 / 19 §4/9 | repository.test，合法哈希最高未来 Schema，不采纳低槽 | PASS | 未来版本以受控 fixture 注入 |
| SAVE-T04 / 19 §4/5 | disk-faults.test，写前 FAILED、部分/全写后 UNCERTAIN、原候选回读与完整检查点 | PASS | 非物理断电 |
| SAVE-T05 / 19 §5 | application.test，文件重开同 seq 返回相同回执且余额只扣一次 | PASS | Node |
| SAVE-T06 / 18 §11，19 §5/6 | offline-consistency.test，8h、3h 文件检查点、子进程第 4h 退出、完整状态深度相等 | PASS | 受控数值、真实生产引擎及 Node 进程 |
| SAVE-T07 / 19 §7 | disk-faults.test，墓碑后清除中断重开 DELETED，新世代 rev 1，坏标记先报错 | PASS | 有可信元数据的受控退休 |
| SAVE-T08 / 19 §7 | retention.test，普通档案和旧报告裁剪，首次、纪录、未关闭/活动引用、幂等键保留 | BLOCKED | 普通可证范围已测，历史重要事件的持久引用需裁决 C03 |
| SAVE-T09 / 19 §4 | disk-faults.test，最高槽不可读再消失，重开和历史缺失均冻结 | PASS | Node |
| SAVE-T10 / 19 §4 | disk-faults.test，同一实例原候选恢复 rev 1，换实例/错误候选拒绝 | PASS | Node |
| SAVE-T11 / 19 §4/5 | disk-faults.test，候选回读、历史及清标各自失败，零收益检查点 | PASS | 检查点直接写全槽，未调用小探针 |
| SAVE-T12 / 19 §7，17 §6 | disk-faults/application.test，挑战过期、跨实例、revision 漂移、回读失败不删除、旧回执/旧写者/排队旧命令拒绝 | PASS | 可核验世代范围，完全失去权威证据见 C04 |
| SAVE-T13 / 19 §4 | disk-faults.test，结构化凭证字段深度相等，完整写确认后清标 | PASS | Node |
| SAVE-T14 / 19 §4 | disk-faults.test，错误 binding、另实例、合法槽漂移和重放拒绝 | PASS | Node |
| SAVE-T15 / 17 §6，19 §4 | application.test，正式 startNewGame 遍历写、回读、历史、清标故障。刷新丢失原候选拒绝，同页恢复 rev 1 | PASS | Node |
| LIFE-T01 / 19 §6 | application.test，重复 HIDE/SHOW 和续算保留原额度 | PASS | Node |
| LIFE-T02 / 19 §6 | application.test，真实文件且未发 HIDE 的重启合成一次会话 | PASS | Node |
| LIFE-T03 / 18 §11，19 §6 | application/offline-consistency.test，结算中 HIDE，目标不扩大。子进程重开 | PASS | Node |
| LIFE-T04 / 19 §4 | cross-context/disk-faults.test，独立 Worker 竞争、缺锁和销毁三阶段 | PASS | 浏览器多标签、微信运行域另记 NOT_RUN |
| CLOCK-T01 / 19 §2 | application.test，前台拒绝回拨且保留计划、不消费时间 | PASS | 真实采样由测试时钟控制 |
| CLOCK-T02 / 19 §2 | offline-consistency.test，48h 前跳，仅 8h 有效区间及 40h 世界时间 | PASS | 不提供可信服务器时间能力 |
| CLOCK-T03 / 19 §2 | application.test，前台容差边界、启动严格拒绝、恢复回拨 1 ms 零写入，时钟修复后同页重试 | PASS | 恢复失败结果类型限制见 C02 |
| VER-T01 / 19 §9 | versions.test，旧报告配置、旧档案与锁定抛竿、新版未售鱼定价和新抛竿 | PASS | 受控配置版本 |
| VER-T02 / 19 §9 | versions.test，缺包、实验包、旧 Schema 失败和成功、原槽保留 | PASS | 受控测试 Schema 0，非发行历史 |
| VER-T03 / 19 §9 | versions.test，持久事实成就一次发奖、无现场不发奖 | PASS | 受控版本夹具 |
| VER-T04 / 19 §9 | versions.test，拒绝不兼容库存、删除持有装备/鱼缸、删除已捕获鱼种/体色。直接比较迁移拒绝前后槽位字节 | PASS | 受控配置版本和正式引擎生成的真实鱼获 |
| VER-T05 / 19 §9 | versions.test，剩余 XP 跨两个阈值，totalXp、分配、原状态保留 | PASS | 受控版本夹具 |
| APP-T03 / 17 §6.2，18 §11 | offline-consistency.test，饵料奖励多检查点及子进程恢复，整份报告一致 | PASS | 沿用正式 OFFLINE 事件及奖励逻辑 |
| onShow reportIds / 任务 F4 | application.test，对已确认报告可读。正式返回 void | BLOCKED | 见 C01 |
| 多标签页/微信 | S0 历史证据已作为设计输入 | NOT_RUN | BE-009 浏览器真实多标签页、微信开发者工具/真机、真机性能均待验证 |
