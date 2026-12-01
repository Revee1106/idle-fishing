/**
 * ConfigVersionResolver (rework 01).
 *
 * - Registration re-runs the full ConfigApi validation in this resolver's
 *   usage and stores the resulting immutable snapshot; caller objects are never
 *   trusted and never retained.
 * - Registration never changes the active version. Activation is explicit.
 * - Exact triple matching only; no fallback to current().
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
import { validateConfig } from './config-api.ts';
import { versionKey } from './manifest.ts';
import { isPlainObject } from './util.ts';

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

  register(candidate: ValidatedConfigPack): Result<ValidatedConfigPack> {
    const invalid = (detail: string): Result<ValidatedConfigPack> => ({
      ok: false,
      error: { code: 'CONFIG_INVALID', field: 'pack', detail, retryable: false },
    });
    if (!isPlainObject(candidate) || !isPlainObject(candidate.manifest) || !isPlainObject(candidate.config)) {
      return invalid('registration requires a validated pack with manifest and config objects');
    }
    const result = validateConfig(
      {
        format: 'PARSED_PACK',
        pack: { manifest: candidate.manifest, config: candidate.config },
      },
      this.usage
    );
    if (!result.ok) {
      const detail = result.error.issues
        .filter((issue) => issue.severity === 'ERROR')
        .slice(0, 4)
        .map((issue) => `${issue.path}:${issue.code}`)
        .join('; ');
      return invalid(detail.length > 0 ? detail : 'configuration did not pass validation');
    }
    const pack = result.data;
    const key = versionKey(pack.manifest.version);
    const existing = this.packs.get(key);
    if (existing !== undefined) {
      if (existing.contentHash === pack.manifest.contentHash) return { ok: true, data: existing.pack };
      return invalid('same version triple registered with different contentHash');
    }
    this.packs.set(key, {
      version: { ...pack.manifest.version },
      contentHash: pack.manifest.contentHash,
      pack,
    });
    return { ok: true, data: pack };
  }

  /** Explicitly switch the active version. Failure leaves current() unchanged. */
  activate(version: Version): Result<ConfigSnapshot> {
    const key = versionKey(version);
    const entry = this.packs.get(key);
    if (entry === undefined) {
      return {
        ok: false,
        error: { code: 'VERSION_UNSUPPORTED', field: 'version', detail: 'version is not registered', retryable: false },
      };
    }
    this.currentKey = key;
    return { ok: true, data: entry.pack.config };
  }

  get(version: Version): ConfigSnapshot | undefined {
    return this.packs.get(versionKey(version))?.pack.config;
  }

  current(): ConfigSnapshot {
    if (this.currentKey === null) throw new Error('no configuration has been activated');
    const entry = this.packs.get(this.currentKey);
    if (entry === undefined) throw new Error('active configuration entry is missing');
    return entry.pack.config;
  }

  getManifest(version?: Version): DeepReadonly<ConfigManifest> | undefined {
    if (version === undefined) {
      if (this.currentKey === null) return undefined;
      return this.packs.get(this.currentKey)?.pack.manifest;
    }
    return this.packs.get(versionKey(version))?.pack.manifest;
  }

  has(version: Version): boolean {
    return this.packs.has(versionKey(version));
  }

  size(): number {
    return this.packs.size;
  }
}
