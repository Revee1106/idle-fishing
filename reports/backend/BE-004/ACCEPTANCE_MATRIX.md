# BE-004 验收矩阵

本表 PASS 对应已实测子项。两个真实 RELEASE 配置冲突阻塞整体交付。 [问题证据](ISSUE_REPORT.md)

| 用例 | 实际结果 | 验证入口及边界 |
|---|---|---|
| M04-01 | 权重 2/3，概率 0.4/0.6，U=0.4 选 B，活动度保持 2.5 | 真实 RELEASE，正式候选及 `weightDraw` |
| M04-02 | 地区鱼种显式零覆盖下级偏好；环境同通道显式零优先 | 真实 RELEASE，含正式环境调度 |
| M04-03 | 全档为零排除，空池与 `waitRate=0` | 专项故障夹具验证全档零；真实 RELEASE 环境通道形成空池的组合路径通过 |
| M04-04 | H 从 0.5 到 1，活动度及物理上限保持 | 两份真实 RELEASE |
| M04 上下文、ENV-T01/T02 | 快照等级/装备、生效日相及天气、跨区、同组互斥、不同组叠加、生效/到期临时种群、DI-01 上界与环境快照复制验证通过 | 预定鱼保持锁定；FSM、存档恢复 `NOT_RUN`。正常体色 RELEASE 冲突见问题报告 |
| M05-01 | [50,199] 线性首末 U53 → 50/199 | 真实 RELEASE，正式 individual |
| M05-02 | [100,199]、alpha=2、U=0.5 → 125 g；幸运变化不改变档内整数 | 真实 RELEASE，正式 individual |
| M05-03 | 90/8/2 → normal .95、gold .04、white .01；零色维持零 | 真实 RELEASE，排序、颜色抽样和越界防御 |
| M05-04 | 同种同重不同色的 combat 完全一致 | 真实 RELEASE |
| D05 生产黄金 | 52 个冻结样本、12 条独立黄金全匹配；007/013 的真实 RELEASE 拒绝通过 | 数学诊断单独执行；目标端正式 M05 待验收，ISS-008 OPEN |
| M06-01 | 61 N，正常物理通过，零额外负载无故障 | 真实 RELEASE |
| M06-02 | 76 N，LINE_OPERATION，正常物理通过 | 真实 RELEASE |
| M06-03 | 80 N 对 75 N，ROD_PHYSICAL，理论概率 0，生成完整后续节点 | 真实 RELEASE；后续 XP `NOT_RUN` |
| M06-04 | 85 N，两上限 80 N，LINE_PHYSICAL | 真实 RELEASE |
| M06-05 | 理论成功率 `(1-.1)*(1-.2)*(1-.25)`，约 .54 | 固定 draw 与正式 RNG 组合验证；无额外抽样 |
| M06-06 | HOOK、STRENGTH、BURST 在等价的 20/30/40 ms 工作位置排序，失败原因固定 | 正式计划专项；运行时首失败与结算 `NOT_RUN` |
| M06-07 | extraWork=0，baseWork>0，BURST 保持 | 真实 RELEASE |
| D02/D06 | 物理必败鱼计入完整工作上界；有限超大夹取、非有限故障、相邻安全整数边界、拆分守恒、零与同刻节点均验证 | 已有配置校验与正式 capture 对照；持续拉力下溢冲突见问题报告，ISS-009 OPEN |
| 联合与随机 | M01～M06 接线、10 次逻辑 draw 逐项位模式/四词状态、空池只用 wait | 真实 RELEASE；Node dist、Node 加载 Cocos ESM 一致 |

[完整测试记录](TEST_REPORT.md)
