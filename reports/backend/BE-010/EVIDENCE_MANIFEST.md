# BE-010 · 证据清单

- 分支：`dev/be-010`
- 实施起点：`129737efa97390593f03f3c347b73c589b1cf39d`
- Phase 0 冻结提交：`24e38e9e5f478dff8b07b26bc9c46b74153a645e`
- 证据目录：`reports/backend/BE-010/evidence/`
- 机器可校验清单：`SHA256SUMS.txt`

## 1. 命令与结果

| 命令 | 结果 | 日志 |
|---|---|---|
| `node --test tests/backend/be-010/*.test.ts` | 21/21 | `evidence/verify-be010.log` |
| `npm run verify:be009` | 246/246 + ESM PASS | `evidence/verify-be009.log` |
| `npm run verify:be008` | 137/137 | `evidence/verify-be008.log` |
| `npm run verify:be006` | 45/45 | `evidence/verify-be006.log` |
| `npm run verify` | 82/82 | `evidence/verify.log` |
| `npm run verify:be001/002/003/004/005/007` | exit 0 | `evidence/verify-be00*.log` |
| `node --test tests/integration/curve-consistency.test.ts` | 6/6 | `evidence/curve-consistency.log` |
| `npm run typecheck` | PASS | `evidence/typecheck.log` |
| `npm run typecheck:cocos` | PASS | `evidence/typecheck-cocos.log` |
| 公共契约 diff | 仅 AdProvider 三类型 | `evidence/contract.diff` |

## 2. 证据文件 SHA-256

| 文件 | SHA-256 |
|---|---|
| `evidence/contract.diff` | `e6d73828ba3e843fe614bef91bd6e76f57b7ec839bc9f7aca0952828544a6180` |
| `evidence/curve-consistency.log` | `16abf33c16d4e8cc549750e388d84525fccfeb67a97797142bfd7e0db28e3f27` |
| `evidence/typecheck-cocos.log` | `375da6707caab0da669686fd8d614b6a07513088cffa0f8fe6858743fcda28ae` |
| `evidence/typecheck.log` | `8d2bd92486211912f21f0af7b36564557a73dc1ec5efc7a7f09e648710b1d059` |
| `evidence/verify-be001.log` | `14fe2ac4f9c0e8d6636dbe5218a67acb0d582ef553e742204de909cc28cbc447` |
| `evidence/verify-be002.log` | `dc8a0bd1cf5341501926f937ac5c0666df942539531b86673a1705013670551b` |
| `evidence/verify-be003.log` | `3156cd73d4a07370f86ac169ec7eaf8db6f9cbb7f3eaec98f24772bb567c1b66` |
| `evidence/verify-be004.log` | `dc5958e1cf95d16f377c3d812e53d6ac88391f9b1418ea9c0888c064a25bb243` |
| `evidence/verify-be005.log` | `23baa9bfbb40ada15d36b4ec89afcae69c942a6e145ea2aef405d9a5514ed29d` |
| `evidence/verify-be006.log` | `6d22bd8a746823e6761374c4e0910b6dd6b558627d786e100f645c1f4268315b` |
| `evidence/verify-be007.log` | `faf0ef7f17cc04522af4490043806673c0aaeb7b8c3f05428ca4246bed248a2c` |
| `evidence/verify-be008.log` | `0c6eeb19e9ee4b7999546e84b7ebc17edbfb960b232e877157859d6397bbf584` |
| `evidence/verify-be009.log` | `ecef4765809e8667f1ca43136e9b43bdc1ef677e81e0288e026bf9e7c18ddeb0` |
| `evidence/verify-be010.log` | `86b9d5200821d0989c4c89c227bd542837be2da00a8ae34aebe1eef73385bca2` |
| `evidence/verify.log` | `e830c533eea4d34d1741ee3bef9455e0c11663d7dc8959c5b7c9e374e61bf413` |
