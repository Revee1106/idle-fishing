# BE-010-R3 · 证据清单

- 证据目录：`reports/backend/BE-010-R3/evidence/`
- 校验：`cd reports/backend/BE-010-R3/evidence && sha256sum -c SHA256SUMS.txt`（31/31 OK，生成时已核验）
- 红测在固定 R2 SHA `cea64a29400fddddc73cc8716ed6a1542203f274` 的独立 worktree 执行；HEAD 与历史探针参考树见 `evidence/red-worktrees.txt`；红测/绿测脚本见 `evidence/red-scripts/`。
- 历史探针仅做工作区路径适配；`r1Trim` 逐字复刻批准过的 R1 比较器；真实 R1 应用使用历史树 `9497629`。业务断言未改。

## 1. 结果摘要

| 项 | 结果 |
|---|---|
| R3 专项（真实 barrier） | 13/13 |
| R2 红测（固定 SHA） | 8 pass / 5 fail（NEW-01 三边界、NEW-02、重复 HIDE） |
| BE-010 专项（含清理构建） | 105/105 + Node/Cocos ESM PASS |
| BE-009 | 246/246 + ESM |
| 历史业务 | 807/807 |
| 曲线 | 6/6 |
| R5 六项 / 矩阵 | 6/6 / 29/29 |
| R4 / R3 / R2 | 9/9 / 3/3 / 16/16 |
| 容量2 / 业务流水 / 真实 R1 | 2/2 / 2/2 / 1/1 |
| 原 19 项探针 | 18/19（R-A10 D02 旧断言） |
| D02 / SAVE-T06 | 9/9 / 2/2 |
| typecheck / typecheck:cocos | PASS（0 error） |

## 2. 文件 SHA-256

| 文件 | SHA-256 |
|---|---|
| `evidence/curve-consistency.log` | `cac6805f93c9f0d3c068572c45b1b1b86fc95fec08b66b19ebdd51aeaac2b1ed` |
| `evidence/d02.log` | `6c1c4bd874e24b3a51259a325203a45d42e436b2cf8ad615d116ce1c14dae50e` |
| `evidence/probe-business-ledger.log` | `2b165272af8eda6adfddd3e5541f893b2b55492519cac3412f1f435d73e63d85` |
| `evidence/probe-capacity2-independent.log` | `df155e61c3b7af55714050a11d6737b8d00cef1af653d866c15bb24d2028d11f` |
| `evidence/probe-d04-watermark.log` | `3b945eb977aaa9333a015b3215675ed4c050fc47cf0195205f63ff6d3b9737cc` |
| `evidence/probe-independent-boundaries.log` | `86ececf20c6834db8690a3bcaba7386175c6a75918f6f6ae61f7c8c245765353` |
| `evidence/probe-independent-original-on-r2.log` | `90d2eaf37a3bf4d33b96b27854185a8500090b2d802cc131453667400684ce99` |
| `evidence/probe-independent-r2-boundaries.log` | `e21f8709a2d47f17dbadefd092a14b82d3ae04771c2164bec1ef15c0619d2905` |
| `evidence/probe-pending-and-allocations.log` | `8e81408406ed2563b920d36f90d9189084a5ab6d30fe9690310c85f1c553a826` |
| `evidence/probe-real-r1-save.log` | `8eda8ef8bdb391479aea36b43222799a59f9bfc3249cd479c1046745f3b39922` |
| `evidence/probe-retention-and-d04.log` | `9cb44001f93caac8f9bd62011cdc37e0b7c7e2b35cad69b77c4388c17c4cee99` |
| `evidence/r3-lifecycle-windows.log` | `9fa44adebb2490a12a8dbe6f8217a59040c5c55bc4449e986d2d26e4241ce049` |
| `evidence/r5-retention-matrix.log` | `a825323fb00b720c1d8a616671546266ec640f427a925d77de4429e3f929997a` |
| `evidence/red-r2-lifecycle-windows.log` | `152b394d87f9bc21f266db13fa60b527f1aaa836c8395da5f52cfe0cec9fd9fa` |
| `evidence/red-scripts/r3-lifecycle-windows.test.ts` | `769f07edec39dbdd7c6b8c47ad3db69593e22c4b78915d863866f6dd18036930` |
| `evidence/red-worktrees.txt` | `6b32a86d6251f6fbd4ffc4fbf0b3ad2833a2cc50554a557c6684a7fa3ca2de27` |
| `evidence/save-t06.log` | `a4cb1b9bbd0f2c5c10eafb8cbedce4b64cc67af64e2a73d32f6f0e48427df47b` |
| `evidence/typecheck-cocos.log` | `375da6707caab0da669686fd8d614b6a07513088cffa0f8fe6858743fcda28ae` |
| `evidence/typecheck.log` | `8d2bd92486211912f21f0af7b36564557a73dc1ec5efc7a7f09e648710b1d059` |
| `evidence/verify-be001.log` | `6c6e091d3d500e044777cccbd2e6523301457d3bdc221a5f35682767ab7ea568` |
| `evidence/verify-be002.log` | `f48d09513cbaa4bc72c619cdb02a2ac32c6d431fd491b3c76eb3d249288255fa` |
| `evidence/verify-be003.log` | `541c5c0ee69960a37ec242f623e3b713d70f016df9a051533e24069f8ab99009` |
| `evidence/verify-be004.log` | `a721ce949f48662dbb712b2206e07b0e454d836ce3d132f1780dec7d53af505e` |
| `evidence/verify-be005.log` | `7a036970d3d11837a7a1ef8a0f32cc96991cb1e9b16a4c85515fbda23fa44ed1` |
| `evidence/verify-be006.log` | `3736ebcd0aca3da6a82345235b25ca6b17c24521cc96e95b2fcd8fa824d3275e` |
| `evidence/verify-be007.log` | `8ea16a9b242eb2f94214969fe20fd3b91d32245cd4c09e5fd15be2244754474b` |
| `evidence/verify-be008.log` | `bd49df4b0c3763a84935444562daa805b6a56996844243ba2cb6beb4b7d4704d` |
| `evidence/verify-be009.log` | `bbfa1e292703a8fc2f3e864c3267f0e2dc10d68d784acc0760fa412c6fba5059` |
| `evidence/verify-be010-clean.log` | `3711cc6350bad3c887101ada5831c2a3b00337ff38a9f457a99a5dbfd071ea32` |
| `evidence/verify-be010.log` | `d936e8554830adcc83f6cbf8f728a6e3df0dd226af38f9fc03dc8788244f4396` |
| `evidence/verify.log` | `751a95f7ab450d361d634d87085acf4e02174aa07557e146b75cb72561563405` |
