# @idle-fishing/contracts

Frozen v0.3 public interface contract (DESIGN-001 PASS). Type-only package; it contains no runtime code and imports no modules.

- **Source of truth:** `docs/interfaces/contracts.ts` (design-owned and frozen).
- **This package:** byte-for-byte mechanical mapping in `src/index.ts`. Do not edit by hand.
- **Sync check:** `tests/backend/be-001/contracts-mapping.test.ts` fails if the two files differ.
- **Consumers:** `import type { GameState } from '@idle-fishing/contracts';`
- **Build:** `npm run build:contracts` emits `dist/index.js` + `dist/index.d.ts`.
- **Ownership:** contract semantics belong to the design owner. Engineering changes must not alter type meanings or signatures.
