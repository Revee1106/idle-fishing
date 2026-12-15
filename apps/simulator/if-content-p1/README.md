# IF-CONTENT-P1-SIM · S1

从仓库根目录使用 Node 24 与锁定的 npm 依赖。先运行现有 Node 构建：

    npm ci
    npm run build
    npm run build:config
    npm run build:application
    npm exec --no -- tsc -p apps/simulator/if-content-p1/tsconfig.json --noEmit
    node --test tests/content/if-content-p1/sim/s1.test.ts
    node apps/simulator/if-content-p1/run.ts --suite m01 --seed 89 --run-id k1-m01

build 已包含 build:contracts。M01 对 seed 89 建两份独立内存确认域，以同一逻辑身份序列比较业务轨迹，实际耗时和执行时戳另存。测试入口检查固定输入、CLI 及时间和身份边界。每次换新的 run-id 保留旧目录。命令写入 reports/content/IF-CONTENT-P1-SIM/evidence/s1/runs/<run-id>。

## 固定策略与执行边界

- 仅 seed 89、1，直接映射到同值 seed32。M01 的固定双跑使用 89，两份各跑前台前 10 分钟，然后停钓并观察 60 秒。M02 的 89 回归可使用同一条原始轨迹，seed 1 的前 10 分钟使用其独立成长样本。成长样本先 89 再 1。
- 自然成长根据公开视图操作。每见新鱼，售出仓库内未锁定、未受保护且售值为正的鱼，合并在一笔请求。由于每次观察新鱼即处理，这同时限定 80% 接近满仓时的批售规则。可用属性点按力量、技巧、敏捷、感知、幸运轮换。保持默认 STOP、关闭自动补货、使用免费饵。
- 先在公开商店允许时购买溪流竿（2 级，160 金），用真实准入装备到 P1。此后只攒水库解锁预算，到 8 级、600 金且公开资格满足时解锁，并以同一竿线和免费饵经正式选区切到 R1。结束条件为真实水库捕获并合法出售，或预算到达。未达保留样本。
- 前台每步虚拟 1 秒，临界步缩到剩余自然及有效预算。应用负责节点分片、同刻顺序和提交。每个成长样本限 24 小时虚拟自然时间、8 小时有效作钓、2000 个终态、30 分钟实耗，先到即停。记录 10 分钟、1 小时、8 小时及实际退出。有效作钓时间取引擎计数。
- 每位置最多 20 次真实尝试、30 分钟虚拟时间、5 分钟实际时间，各限 seed 89、必要时 seed 1。优先引用可明确关联该位置及装备的 M03 成功见证。缺装备时用独立合法受控前置，按公开准入和价格、ID 顺序确定一组普通竿线，再运行固定随机流。底层分布、重量与负载诊断只用于分析。M05 的 8 小时后台、M06 重开及 M07 最小反例各为独立场景。
- CLI 每次核验固定候选 699846174aff8d575a96938cb094cefbbf226137 的七项字节哈希，真实校验、注册并在 SIMULATOR 激活，使用同字节验证 RELEASE 拒绝。前台由正式 ApplicationApi 调度生产引擎，数值速度与结算规则取固定包。

## K2 执行入口

    node apps/simulator/if-content-p1/run.ts --suite m03 --seed 89 --run-id k2-growth-89
    node apps/simulator/if-content-p1/run.ts --suite m03 --seed 1 --run-id k2-growth-1
    node apps/simulator/if-content-p1/run.ts --suite m04 --seed 89 --run-id k2-positions-89-r1

上述 M03 运行提供 M04 合法新档分支快照。若 M04 未全数达成，可用 m04、seed 1 与新 run-id 对 89 结果中未达的钓位做预先批准的复验。M02 使用 M01 的 89 开场轨迹与 M03 的 1 前 10 分钟轨迹。独立开场命令为 m02 参数配指定 seed 和新 run-id。

## K3 执行入口

    node apps/simulator/if-content-p1/run.ts --suite m05 --seed 89 --run-id k3-m05-89-r1
    node apps/simulator/if-content-p1/run.ts --suite m06 --seed 89 --run-id k3-m06-89-r1
    node apps/simulator/if-content-p1/run.ts --suite m07 --seed 89 --run-id k3-m07-89-r2

M05 与 M06 在新建临时目录用真实 ThreeSlotSaveRepository 和应用生命周期推进。M07 核对已归档轨迹，再做独立而短小的真实重放、取消和零权对照。上述 run-id 已用于本次归档；重新运行请用新名字。
