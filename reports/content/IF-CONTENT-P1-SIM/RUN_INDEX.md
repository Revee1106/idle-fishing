# IF-CONTENT-P1-SIM · S1 运行索引

下列命令从隔离仓库根目录执行。命令记录含 stdout、退出码、实际耗时；业务 JSONL 使用唯一 run-id。对象身份及同步事实见 K0～K3 的独立远端结果。

| 检查点 | 实际材料和命令 |
|---|---|
| K0 | 接手 c3ef585f662c2ffaf30a4f8ddbbd350d43446b33 → 213a60322acf2adb83f9d65f4a255499f6052ec6。[首次输出](evidence/s1/k0/preflight-first-attempt.txt) · [预检](evidence/s1/k0/preflight.txt) · [同步](evidence/s1/k0/sync.txt) |
| K1 | 74b75a94a4231c28e49ebd3b629505c79bc09421。Node 正式包构建与 4 项测试，指定入口 run.ts --suite m01 --seed 89 --run-id k1-m01。[命令](evidence/s1/k1/verify.txt) · [同种比较](evidence/s1/runs/k1-m01/comparison.json) · [同步](evidence/s1/k1/sync.txt) |
| K2 | 0fff396e684135fa692f40ec3f53c757d4ec4b4f。先 m03 --seed 89，再 m03 --seed 1；m02 复用本轮 89 开场和 1 成长前缀；m04 用 89。[成长命令](evidence/s1/k2/growth.txt) · [钓位命令](evidence/s1/k2/positions.txt) · [验证](evidence/s1/k2/verify-evidence.txt) · [同步](evidence/s1/k2/sync.txt) |
| K3 | m05、m06、m07 均用 89 的有限专项。[保存与离线命令](evidence/s1/k3/save-scenarios.txt) · [独立比对](evidence/s1/k3/verify-saves.txt) · [不变量首轮和重试](evidence/s1/k3/invariants.txt) · [变更范围](evidence/s1/k3/scope.txt) · [K3 同步回执](SYNC_RECEIPT.md) |

## 业务目录

| 实际 run-id | 结果及证据 |
|---|---|
| k1-m01 | [M01 配置与双跑](evidence/s1/runs/k1-m01/summary.json)，seed89 两份 [A](evidence/s1/runs/k1-m01/seed89-a.jsonl) / [B](evidence/s1/runs/k1-m01/seed89-b.jsonl) |
| k2-growth-89 | [正常成长 89](evidence/s1/runs/k2-growth-89/summary.json) · [原始轨迹](evidence/s1/runs/k2-growth-89/trace.jsonl) |
| k2-growth-1 | [正常成长 1](evidence/s1/runs/k2-growth-1/summary.json) · [原始轨迹](evidence/s1/runs/k2-growth-1/trace.jsonl) |
| k2-positions-89 | [受控载荷预检失败](evidence/s1/runs/k2-positions-89/failure.json)，没有开始钓位试次 |
| k2-positions-89-r1 | [九位置](evidence/s1/runs/k2-positions-89-r1/summary.json) · [几何](evidence/s1/runs/k2-positions-89-r1/geometry.jsonl) |
| k3-m05-89 | [原 8 小时采样与饵](evidence/s1/runs/k3-m05-89/summary.json)。该轮离线日志只保留切片内最近的部分终态 |
| k3-m05-89-r1 | [相同种子与业务结果复核](evidence/s1/runs/k3-m05-89-r1/summary.json) · [补齐逐结算轨迹与恢复保存](evidence/s1/runs/k3-m05-89-r1/trace.jsonl) |
| k3-m06-89 / k3-m06-89-r1 | [原短区间](evidence/s1/runs/k3-m06-89/summary.json) · [更新观测后的业务等价复核](evidence/s1/runs/k3-m06-89-r1/summary.json) |
| k3-m07-89 / k3-m07-89-r1 | [聚合行误入首轮](evidence/s1/runs/k3-m07-89/failure.json) · [第二轮检出离线日志截断](evidence/s1/runs/k3-m07-89-r1/failure.json) |
| k3-m07-89-r2 | [逐事件断言与专项重放](evidence/s1/runs/k3-m07-89-r2/summary.json) · [轨迹](evidence/s1/runs/k3-m07-89-r2/trace.jsonl) |

复跑入口与预算见 [README](../../../apps/simulator/if-content-p1/README.md)。[K2 证据断言脚本](evidence/s1/k2/verify-evidence.mjs) 与 [K3 等价复核脚本](evidence/s1/k3/verify-saves.mjs) 只读取已归档样本。文件字节哈希见 [候选证据清单](evidence/s1/k3/SHA256SUMS.txt)。
