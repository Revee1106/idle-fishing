/**
 * ConfigVersionResolver: registers only packs that already passed
 * ConfigApi.validate, matches Version triples exactly and never falls back to
 * `current()` for a missing version (doc 16 §10.1).
 */
import type {
  ConfigManifest,
  ConfigSnapshot,
  ConfigUsage,
  DeepReadonly,
  Result,
  ValidatedConfigPack,
  Version,
  VersionResolver,
} from '@idle-fishing/contracts';
import { sameVersion, versionKey } from './manifest.ts';

interface RegisteredPack {
  readonly version: Version;
  readonly contentHash: string;
  readonly pack: ValidatedConfigPack;
}

export class ConfigVersionResolver implements VersionResolver {
  private readonly packs = new Map<string, RegisteredPack>();
  private readonly usage: ConfigUsage;
  private currentKey: string | null = null;

  constructor(usage: ConfigUsage = 'RELEASE') {
    this.usage = usage;
  }

  /** Register a validated pack. Same triple + same hash is idempotent. */
  register(pack: ValidatedConfigPack): Result<ValidatedConfigPack> {
    const version = pack.manifest.version;
    const key = versionKey(version);
    const contentHash = pack.manifest.contentHash;
    if (this.usage === 'RELEASE' && pack.manifest.experiment) {
      return {
        ok: false,
        error: { code: 'CONFIG_INVALID', field: 'experiment', detail: 'RELEASE resolver cannot activate experimental packs', retryable: false },
      };
    }
    const existing = this.packs.get(key);
    if (existing !== undefined) {
      if (existing.contentHash === contentHash) {
        this.currentKey = key;
        return { ok: true, data: existing.pack };
      }
      return {
        ok: false,
        error: { code: 'CONFIG_INVALID', field: 'version', detail: 'same version triple registered with different contentHash', retryable: false },
      };
    }
    this.packs.set(key, { version: { ...version }, contentHash, pack });
    this.currentKey = key;
    return { ok: true, data: pack };
  }

  get(version: Version): ConfigSnapshot | undefined {
    const entry = this.packs.get(versionKey(version));
    return entry?.pack.config;
  }

  current(): ConfigSnapshot {
    if (this.currentKey === null) throw new Error('no validated config has been registered');
    const entry = this.packs.get(this.currentKey);
    if (entry === undefined) throw new Error('current config entry is missing');
    return entry.pack.config;
  }

  getManifest(version?: Version): DeepReadonly<ConfigManifest> | undefined {
    if (version === undefined) {
      if (this.currentKey === null) return undefined;
      return this.packs.get(this.currentKey)?.pack.manifest;
    }
    return this.packs.get(versionKey(version))?.pack.manifest;
  }

  /** Exact-match helper for tests and application wiring. */
  has(version: Version): boolean {
    return sameVersion(version, version) && this.packs.has(versionKey(version));
  }

  size(): number {
    return this.packs.size;
  }
}
