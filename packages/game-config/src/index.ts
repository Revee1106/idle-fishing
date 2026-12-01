/**
 * BE-001 work package B: configuration validation package.
 *
 * Pure TypeScript, no platform dependencies. Type contracts come from the
 * frozen `@idle-fishing/contracts` package; this package adds parsing,
 * manifest/digest checking, semantic validation and immutable snapshots.
 * It does not implement any gameplay model (IF-002+).
 */
export * from './util.ts';
export * from './canonical.ts';
export * from './sha256.ts';
export * from './json-schema.ts';
export * from './strict-json.ts';
export * from './schema.ts';
export * from './manifest.ts';
export * from './semantics.ts';
export * from './config-api.ts';
export * from './version-resolver.ts';
