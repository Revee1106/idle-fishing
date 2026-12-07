# BE-010-R2 · 证据清单

- 证据目录：`reports/backend/BE-010-R2/evidence/`
- 校验：`cd reports/backend/BE-010-R2/evidence && sha256sum -c SHA256SUMS.txt`（41/41 OK，生成时已核验）
- 本轮所有套件、探针、typecheck、清理构建与红测日志均为当前候选实际执行结果；未引用 BE-009-FINAL 历史日志冒充本轮执行。
- 红测在固定 SHA 的独立 worktree 执行：原候选 `3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d`，R1 `1773b9ad3f70d0d307b724ad2e4adda63eb5af72`；HEAD 与探针 R1 参考树见 `evidence/red-worktrees.txt`，脚本见 `evidence/red-scripts/`。
- 历史探针仅做工作区路径适配；`r1Trim` 以 `red-scripts/r1-trim.mjs` 逐字复刻 R1 写者比较器；真实 R1 应用使用历史树 `9497629`。业务断言未改。

## 1. 结果摘要

| 项 | 结果 |
|---|---|
| BE-010 专项 | 92/92（36 原有 + 56 新增）+ Node/Cocos ESM PASS |
| BE-009 | 246/246 + ESM |
| 历史业务（verify + be001–be008） | 807/807（82+199+155+40+64+25+45+60+137） |
| 曲线一致性 | 6/6 |
| R5 原六项探针 | 6/6 |
| R5 精确保留矩阵 | 29/29 |
| R4 / R3 / R2 探针 | 9/9 / 3/3 / 16/16 |
| 容量 2 / 业务流水 / 真实 R1 | 2/2 / 2/2 / 1/1 |
| 原 19 项历史探针 | 18/19（R-A10 为 D02 旧断言，D02 9/9 替代） |
| D02 / SAVE-T06 | 9/9 / 2/2 |
| typecheck / typecheck:cocos | PASS（0 error） |

## 2. 文件 SHA-256

| 文件 | SHA-256 |
|---|---|
| `evidence/curve-consistency.log` | `f5c38cdf716661604a96ecc11d71c5c2a8f689f3c794d7ce3ad1e9c556e954cd` |
| `evidence/d02.log` | `d4c203f3435d709e3cbf1d97baec2fb6536a468fc1409efb720a3963961a2738` |
| `evidence/probe-business-ledger.log` | `913fdc77e30915beb2fc22ddfffce134310899ea0cea9286442f6ccf8a24e750` |
| `evidence/probe-capacity2-independent.log` | `d13231a6e756db00ae496045ca1f886a141fb57148d7ae2ed846d7741ae78dc4` |
| `evidence/probe-d04-watermark.log` | `f237422808ecfa0220a1e8153b6cdd3f345dfd075b0e203cd46d099d3e5d43fa` |
| `evidence/probe-independent-boundaries.log` | `d882e417ebbe1632432717248be877734b6ff95799e31e3de8568081f1859a6e` |
| `evidence/probe-independent-original-on-r2.log` | `0b2df3572c3c209e9de0ee4553e439cb128c3d6229e3ee76c421117d7499a76b` |
| `evidence/probe-independent-r2-boundaries.log` | `161ec8ee9b4edae5727f01c8947a7728f2cedc2acf597f94d68b13c50a466c06` |
| `evidence/probe-pending-and-allocations.log` | `7d4cbf12e82db00e6469ef493aed251919b6898ce9d150fa1406a17a13f04f12` |
| `evidence/probe-real-r1-save.log` | `4628ad1a6e2d29766787eed758aacfeda4fcf9063bab555098a5ff39eb132915` |
| `evidence/probe-retention-and-d04.log` | `9b492e0c269fa6a6d6927b951ce5d0b9aef7a9c2871415aaa56a8c75af7b0a35` |
| `evidence/r5-retention-matrix.log` | `3e81e38277bab8b3505c122a100d22695a542c41f100d18cfe58fc8bd7751bda` |
| `evidence/red-original.log` | `d704a48f0d455b36153d6e3f105aa247fd97fa8bba2deae7edcd24124c540d8c` |
| `evidence/red-r1-fault-downstream.log` | `efaae6d3286023cc8483110ff75fdb4f46f718bcdc666594b68a3276ead58106` |
| `evidence/red-r1-rewarded.log` | `c7ec5a66f790361f5789d8308947df5c7926772a46acb32820911380942e2375` |
| `evidence/red-r1-time-ambiguity.log` | `c5b3aa6914cb6b1acef38e581f097fd9a30e4857f6ec65199e2fa29f65a08d2b` |
| `evidence/red-r1-watchdog.log` | `2deb13279092da08c123cd6d37706295fd85309dd65c57056176f1ef264bb13d` |
| `evidence/red-scripts/README.md` | `7ae55cc37cd005c67260fb11f1a4694d56caf512c270d23b8c91dcbb49824e50` |
| `evidence/red-scripts/original/red-adjacent.ts` | `04d5f9930ea469a758eda3671c1501972b28c057f9d75c940aa725646bbb9d6d` |
| `evidence/red-scripts/original/red-evidence.ts` | `435a9856e7e4d4944a24c885839d629ec50640fbba14ac014ea20a8501037327` |
| `evidence/red-scripts/original/red-time.ts` | `f3c32da538f808ad5265c64597c9637d32ac30288ea14633dd30acdaa3efd15b` |
| `evidence/red-scripts/original/red-watchdog-launch.ts` | `cc0bc6717f52297fbac2b7a6610f26f0d4b1ba98e8835eea7c67e35fff95348f` |
| `evidence/red-scripts/r1-trim.mjs` | `a37c22970b929684bd7fbe8e721b3450c2d19d44d94fa77a2ba049c3914089c9` |
| `evidence/red-scripts/r1/red-map-replacement.ts` | `08734845abef1acce9dd070eb97fa13e525df693d58f336b2e0d141a301ca356` |
| `evidence/red-scripts/r1/red-rewarded.ts` | `54fc1827ada3f9d4305bb18878acc6a563d4197bca6c2379635b0f5e96a3fbcb` |
| `evidence/red-worktrees.txt` | `3e614593858540ced4e6936cad7c5db2c805980de2c8afdc4954a69a6bd21e49` |
| `evidence/save-t06.log` | `459570779a52836f97816dcc8180bbb7de9f5a00bac9dcb6c4db89c0bf3f76f9` |
| `evidence/typecheck-cocos.log` | `375da6707caab0da669686fd8d614b6a07513088cffa0f8fe6858743fcda28ae` |
| `evidence/typecheck.log` | `8d2bd92486211912f21f0af7b36564557a73dc1ec5efc7a7f09e648710b1d059` |
| `evidence/verify-be001.log` | `b9e77d95b7986cf8d9946889e430917ab83e7a678aabae93efb8637fad244840` |
| `evidence/verify-be002.log` | `ccdbd630224c2ea5c44efac83981ae4d70bd56d2833b330722aafa5642282476` |
| `evidence/verify-be003.log` | `5fffbaa8517fa1c1e32b095a1201d2691c79a5ed8c1ab2d4acdbe76d6ee3d82e` |
| `evidence/verify-be004.log` | `b56562aa9b07465429930d79029fb54e70d40db8618de616ee2bbc2f8644ef6c` |
| `evidence/verify-be005.log` | `909bb1ff324cebb62cd1a2dd402004deb0689a4fb657e07d7ad51f45d93aa355` |
| `evidence/verify-be006.log` | `b5fbecdab05d9a0c1859a688dc3bf85d997abdd87d32fc3715404f11919415d8` |
| `evidence/verify-be007.log` | `1a7ca41db900c970f7bdab7c3512798cdf10fe1268ad5c1780c8523d770f00e5` |
| `evidence/verify-be008.log` | `e494829eeb9038d3f36a6b308b2f687764cb23f527d5250c5bb6156d5b5a4e28` |
| `evidence/verify-be009.log` | `c1651fccf0c51fa408bda0ae3bdeed21ac5ee1bd90046b46f0e002fe73d21f69` |
| `evidence/verify-be010-clean.log` | `c5be1dab411eba924885157c1bda555a35eb21654c9ea3024dbb1f47e4ce5921` |
| `evidence/verify-be010.log` | `9914816a6fa15796c9d9619b75ec7c70abe0a759d18ff36a864faec9fc1942c6` |
| `evidence/verify.log` | `de0873baf42da1faafb21e8dea2b542dc82e54bbeb0c3c7aca43f8cf9b9e744e` |
