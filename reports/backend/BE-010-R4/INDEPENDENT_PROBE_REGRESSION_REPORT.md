# BE-010-R4 · 独立探针原样复跑

| Gemini 原探针 | 固定 R3 | R4 |
|---|---|---|
| probe-synthetic-recovery-window | 0/5，exit 1 | 5/5，exit 0 |
| probe-anchor-gaps · P2 | FAILED / AD_TIME_UNVERIFIED | REWARDED |
| probe-anchor-gaps · P3 | MIGRATION_FAILED，文件总 exit 1 | 同一冻结守卫，文件总 exit 1 |
| probe-direct-hide-asymmetry · P5A | provider 拒绝，direct 错误 REWARDED，脚本 exit 0 | 两条入口均 FAILED / AD_TIME_UNVERIFIED，脚本 exit 0 |
| probe-additional-checks · P4A/B/C | 3/3，exit 0 | 3/3，exit 0 |

Gemini 报告将 P3 定为同进程热切配置触发的防御守卫观察项。原脚本期望带活体 SHOWING 请求进入迁移写盘并兑现，因此入口仍在迁移阶段报 MIGRATION_FAILED。其原失败、输出及断言均保留。P5A 是对照观测脚本，输出终态但没有把两入口终态写成断言。R4 的独立用例添加了两入口终态的强断言。

固定 R3 克隆原 probes 的静态导入路径从 ../../../idle-fishing-review-be010-gemini/ 替换为 ../，运行位置为克隆根的 .r4-probes。R4 在独立验证克隆外的临时目录运行，静态导入的同一前缀指向该克隆的 file URI。R4 脚本逐文件逆向替换并比较全文。历史探针只改当前候选和旧档克隆两个 file URI 前缀，其他代码及断言一致。

原脚本见 [original-probes](evidence/original-probes)，原 Gemini 日志见 [gemini-original](evidence/gemini-original)。复跑命令和退出码见 [红测](evidence/red/exits.txt) 与 [绿测](evidence/green/exits.txt)。
