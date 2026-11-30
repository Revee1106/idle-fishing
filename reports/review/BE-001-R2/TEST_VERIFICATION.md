# 独立执行与证据

Windows 10 19045，Node v24.20.0、npm 11.4.2、Python 3.14.3、jsonschema 4.26.0、Git 2.50.1.windows.1。从固定候选根目录顺序执行。

|命令|退出码|实际结果 / 日志|
|---|---|---|
|`npm ci --ignore-scripts --no-audit --no-fund`|0|evidence/npm---no-fund.log|
|`npm run build:contracts`|0|evidence/npm-build-contracts.log|
|`npm run typecheck:contracts`|0|evidence/npm-typecheck-contracts.log|
|`npm run typecheck:config`|0|evidence/npm-typecheck-config.log|
|`npm run build:config`|0|evidence/npm-build-config.log|
|`npm run typecheck:contracts:consumers`|0|evidence/npm-typecheck-contracts-consumers.log|
|`npm run test:be001`|0|evidence/npm-test-be001.log|
|`npm run verify:be001`|0|evidence/npm-verify-be001.log|
|`npm run verify`|0|evidence/npm-verify.log|
|node reports/review/BE-001-R2/evidence/consumer.mjs|0|172 声明，两种严格模块消费；4 个负类型断言生效|
|node reports/review/BE-001-R2/evidence/probes.mjs|0|48 唯一场景，48 PASS，0 DEFECT|
|node reports/review/BE-001-R2/evidence/delta.mjs|0|采集独立增量结果；逐项 expected/actual 见 delta-results.json，采集退出 0 允许有不符合项|
|python -X utf8 reports/review/BE-001-R2/evidence/reference.py|0|Decimal 100 位复算首尾跨度；标准 Schema 与候选的 4 项对照有 1 项不同|

BE-001 与 verify:be001 各执行 78 项，S0 verify 执行 82 项，均没有失败或跳过。WPA 使用 R1 原脚本的同目录层级副本；WPB 仅将固定家庭路径改成相对当前审核目录的根路径。结果始终写入本轮 evidence。增量脚本使用原夹具的独立 SHA 封包并与发布构建比对集合摘要和整体哈希。

数学参考独立计算 first=(1/n)^(1/alpha)，last=1-((n−1)/n)^(1/alpha)，以十进制 100 位对 2^-53 作比较。decimal-oracle.json 含单克、线性、小/大 alpha、1000、安全整数附近 n 和上下阈值；delta-results.json 记录 U=0 和最大 U 的下标。n=11、alpha=858477780502743 合法；858477780502745 已低于阈值但误收。alpha=1073097225628430 同时实证末克不可达。

未执行正式内容、S3 模拟、Cocos/微信加载、T09 真广告、真机内存及多设备性能，均属于后续门禁。

复验精确诊断命令 `python reports/review/BE-001-R2/evidence/check-probes.py`，退出 0。
