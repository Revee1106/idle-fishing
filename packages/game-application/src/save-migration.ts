import type { ConfigProvider, ConfigSnapshot, ConfigUsage, GameState, MigrationApi, Result, Version, VersionResolver } from '@idle-fishing/contracts';
import { canonicalStringify, ConfigVersionResolver, validateConfig } from '@idle-fishing/game-config';
import { initializeEnvironment } from '@idle-fishing/game-core/environment';
import { awardMigrationAchievements, sameVersion } from '@idle-fishing/game-core/engine';
import { grantXp } from '@idle-fishing/game-core/models';
import { deepCopy, fail } from './ports.ts';
import { saveVersion, validateSaveStateWithIdentity, validateSaveTransition } from './save-validation.ts';
import { record } from './save-schema.ts';

/** Load and validate the active pack and its declared compatibility packs before opening storage. */
export async function loadPersistentVersions(
  provider: ConfigProvider, compatibility: readonly Version[] = [], usage: ConfigUsage = 'RELEASE',
): Promise<Result<VersionResolver>> {
  const resolver = new ConfigVersionResolver(usage);
  const active = await readPack(provider, usage);
  if (!active.ok) return active;
  const registered = resolver.register(active.data);
  if (!registered.ok) return registered;
  for (const version of compatibility) {
    if (resolver.has(version)) continue;
    const pack = await readPack(provider, usage, version);
    if (!pack.ok) return pack;
    const added = resolver.register(pack.data);
    if (!added.ok) return added;
  }
  const activated = resolver.activate(active.data.config.version);
  return activated.ok ? { ok: true, data: resolver } : activated;
}

async function readPack(provider: ConfigProvider, usage: ConfigUsage, version?: Version) {
  try {
    const raw = await provider.load(version);
    const pack = validateConfig(raw, usage);
    if (!pack.ok) {
      return fail(version ? 'VERSION_UNSUPPORTED' : 'CONFIG_INVALID',
        pack.error.issues.slice(0, 4).map(issue => `${issue.path} ${issue.code}`).join('; '));
    }
    if (version && !sameVersion(pack.data.config.version, version)) {
      return fail('VERSION_UNSUPPORTED', `configuration provider did not return ${version.configVersion}`);
    }
    return { ok: true as const, data: pack.data };
  } catch {
    return fail(version ? 'VERSION_UNSUPPORTED' : 'CONFIG_INVALID', 'configuration provider failed');
  }
}

export interface SchemaMigrationStep {
  from: number;
  validate(raw: unknown): boolean;
  next(raw: unknown): unknown;
}

/** Validates every source schema before its step and the target before use. */
export function createSaveMigration(
  versions: VersionResolver, steps: readonly SchemaMigrationStep[], usage: ConfigUsage = 'RELEASE',
): MigrationApi {
  const chain = new Map(steps.map(step => [step.from, step]));
  if (chain.size !== steps.length) throw new Error('duplicate schema migration');
  return {
    migrate(raw, from, to): Result<GameState> {
      if (!Number.isSafeInteger(from) || from < 0 || to !== 1 || from > to) return fail('VERSION_UNSUPPORTED');
      try {
        const sourceVersion = saveVersion(raw);
        if (sourceVersion.schemaVersion !== from) return fail('MIGRATION_FAILED', 'schema source label mismatch');
        let candidate: unknown = deepCopy(raw);
        for (let revision = from; revision < to; revision++) {
          const step = chain.get(revision);
          if (!step || saveVersion(candidate).schemaVersion !== revision || !step.validate(candidate)) {
            return fail('MIGRATION_FAILED', `invalid source or missing schema step ${revision}`);
          }
          candidate = step.next(candidate);
        }
        const destination = saveVersion(candidate);
        if (destination.schemaVersion !== to || destination.configVersion !== sourceVersion.configVersion ||
            destination.engineVersion !== sourceVersion.engineVersion) {
          return fail('MIGRATION_FAILED', 'structural migration changed a rule version');
        }
        const validated = validateSaveStateWithIdentity(candidate, versions, usage);
        if (!validated.ok) return fail('MIGRATION_FAILED', validated.error.detail ?? validated.error.code);
        if (record(raw)) {
          for (const key of ['saveEpoch', 'playerId', 'rootSeed', 'stateRevision', 'cursorMs', 'totalXp',
            'totalPointsGranted', 'rng', 'claims'] as const) {
            if (Object.prototype.hasOwnProperty.call(raw, key) &&
                canonicalStringify(raw[key]) !== canonicalStringify(validated.data[key])) {
              return fail('MIGRATION_FAILED', `structural migration changed ${key}`);
            }
          }
        }
        return validated;
      } catch {
        return fail('MIGRATION_FAILED', 'schema migration did not produce a valid target');
      }
    },
  };
}

export function activeAdPending(state: GameState): boolean {
  const request = state.ads.request;
  return !!request && ['CREATED', 'SHOWING', 'COMPLETED'].includes(request.status);
}

export function migrateConfiguration(
  state: GameState, current: ConfigSnapshot, versions: VersionResolver, usage: ConfigUsage,
): Result<GameState> {
  try {
    const previous = versions.get(state.version);
    if (!previous || current.version.engineVersion !== state.version.engineVersion || current.version.schemaVersion !== 1) {
      return fail('VERSION_UNSUPPORTED', 'no registered engine or schema compatibility path');
    }
    if (sameVersion(state.version, current.version)) return { ok: true, data: state };
    if (state.offline || activeAdPending(state)) return fail('MIGRATION_FAILED', 'unfinished offline or advertising transaction');
    if (previous.world.anchorRealMs !== current.world.anchorRealMs || previous.world.anchorGameMs !== current.world.anchorGameMs) {
      return fail('MIGRATION_FAILED', 'configuration changed the established world anchors');
    }

    const candidate = deepCopy(state);
    candidate.version = { ...current.version };
    const locked = candidate.fishing.attempt?.cast.version ?? candidate.fishing.prepare?.cast.version;
    const fresh = initializeEnvironment([current], candidate.rng, candidate.rootSeed, candidate.cursorMs);
    candidate.environment = {
      ...Object.fromEntries(Object.entries(candidate.environment).filter(([, record]) => record.configVersion === locked?.configVersion)),
      ...fresh.environment,
    };
    candidate.rng = fresh.rng;
    const growth = grantXp(candidate, '0', current);
    candidate.level = growth.level;
    candidate.xpInLevel = growth.xpInLevel;
    candidate.unspentPoints = growth.unspent;
    candidate.totalPointsGranted = growth.totalPointsGranted;
    const compatible = validateSaveStateWithIdentity(candidate, versions, usage);
    if (!compatible.ok) return fail('MIGRATION_FAILED', compatible.error.detail ?? compatible.error.code);
    awardMigrationAchievements(candidate, previous, current);
    candidate.stateRevision = (BigInt(candidate.stateRevision) + 1n).toString();
    const result = validateSaveStateWithIdentity(candidate, versions, usage);
    if (!result.ok) return fail('MIGRATION_FAILED', result.error.detail ?? result.error.code);
    validateSaveTransition(state, candidate);
    return result;
  } catch (error) {
    return fail('MIGRATION_FAILED', error instanceof Error ? error.message : 'config migration failed');
  }
}
