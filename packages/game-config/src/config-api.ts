/**
 * ConfigApi.inspect / validate. Both entry points share exactly one internal
 * pipeline: raw parsing -> runtime schema -> manifest/digest/content hash ->
 * CFG01–CFG10 semantics -> usage rules. No partial snapshot is ever exposed.
 */
import type {
  ConfigApi,
  ConfigIssue,
  ConfigManifest,
  ConfigRawInput,
  ConfigUsage,
  ConfigValidation,
  GameConfig,
  ValidatedConfigPack,
} from '@idle-fishing/contracts';
import { parseStrictJson } from './strict-json.ts';
import { gameConfigSchema, manifestSchema, validateNode } from './schema.ts';
import { validateManifestConsistency, type PackData } from './manifest.ts';
import { validateSemantics } from './semantics.ts';
import { deepCloneJson, deepFreeze, isPlainObject, makeIssue, sortIssues } from './util.ts';

const USAGES: readonly ConfigUsage[] = Object.freeze(['AUTOMATED_TEST', 'SIMULATOR', 'DEVELOPMENT', 'RELEASE']);

export interface ValidationRun {
  readonly issues: readonly ConfigIssue[];
  readonly pack: PackData | null;
}

function parseRaw(raw: ConfigRawInput, issues: ConfigIssue[]): PackData | null {
  if (!isPlainObject(raw)) {
    issues.push(makeIssue('', 'RAW_FORMAT', 'ConfigRawInput must be an object'));
    return null;
  }
  if (raw.format === 'JSON_TEXT') {
    if (typeof raw.manifestJson !== 'string' || typeof raw.configJson !== 'string') {
      issues.push(makeIssue('', 'RAW_FORMAT', 'JSON_TEXT requires manifestJson and configJson strings'));
      return null;
    }
    const manifest = parseStrictJson(raw.manifestJson, '/manifestJson');
    if (!manifest.ok) {
      issues.push(...manifest.issues);
      return null;
    }
    const config = parseStrictJson(raw.configJson, '/configJson');
    if (!config.ok) {
      issues.push(...config.issues);
      return null;
    }
    if (!isPlainObject(manifest.value) || !isPlainObject(config.value)) {
      issues.push(makeIssue('', 'RAW_FORMAT', 'JSON_TEXT roots must be objects'));
      return null;
    }
    return { manifest: manifest.value as unknown as ConfigManifest, config: config.value as unknown as GameConfig };
  }
  if (raw.format === 'PARSED_PACK') {
    const pack = raw.pack;
    if (!isPlainObject(pack) || !isPlainObject(pack.manifest) || !isPlainObject(pack.config)) {
      issues.push(makeIssue('', 'RAW_FORMAT', 'PARSED_PACK must be {manifest, config} objects'));
      return null;
    }
    return { manifest: pack.manifest as unknown as ConfigManifest, config: pack.config as unknown as GameConfig };
  }
  issues.push(makeIssue('', 'RAW_FORMAT', 'unknown ConfigRawInput.format'));
  return null;
}

/** Shared validation pipeline used by both inspect and validate. */
export function runConfigValidation(raw: ConfigRawInput, usage: ConfigUsage): ValidationRun {
  const issues: ConfigIssue[] = [];
  if (!USAGES.includes(usage)) {
    issues.push(makeIssue('', 'USAGE_INVALID', `unknown ConfigUsage ${String(usage)}`));
    return { issues: sortIssues(issues), pack: null };
  }

  const pack = parseRaw(raw, issues);
  if (pack === null) return { issues: sortIssues(issues), pack: null };

  const shapeIssues: ConfigIssue[] = [];
  validateNode(manifestSchema, pack.manifest, '/manifest', shapeIssues);
  validateNode(gameConfigSchema, pack.config, '/config', shapeIssues);
  issues.push(...shapeIssues);

  const manifestShapeOk = !shapeIssues.some((issue) => issue.path.startsWith('/manifest'));
  const configShapeOk = !shapeIssues.some((issue) => issue.path.startsWith('/config'));

  if (manifestShapeOk && configShapeOk) {
    validateManifestConsistency(pack, issues);
  }
  if (configShapeOk) {
    issues.push(...validateSemantics(pack.config));
  }

  const experimental = pack.manifest.experiment === true || pack.config.experiment === true;
  if (usage === 'RELEASE' && experimental) {
    issues.push(makeIssue('/manifest/experiment', 'CFG_RELEASE_EXPERIMENT', 'RELEASE must not activate experimental packs'));
  } else if (experimental) {
    issues.push(
      makeIssue('/manifest/experiment', 'CFG_WARN_EXPERIMENT_PACK', 'experimental pack accepted for non-release usage', 'WARNING')
    );
  }

  return { issues: sortIssues(issues), pack };
}

function hasError(issues: readonly ConfigIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'ERROR');
}

export function inspectConfig(raw: ConfigRawInput, usage: ConfigUsage): readonly ConfigIssue[] {
  return runConfigValidation(raw, usage).issues;
}

export function validateConfig(raw: ConfigRawInput, usage: ConfigUsage): ConfigValidation {
  const run = runConfigValidation(raw, usage);
  if (run.pack === null || hasError(run.issues)) {
    return { ok: false, error: { code: 'CONFIG_INVALID', retryable: false, issues: run.issues } };
  }
  const snapshot = deepFreeze(deepCloneJson(run.pack));
  return {
    ok: true,
    data: {
      manifest: snapshot.manifest,
      config: snapshot.config,
      issues: run.issues,
    },
  };
}

/** Frozen ConfigApi singleton for application wiring. */
export const configApi: ConfigApi = Object.freeze({
  validate: validateConfig,
  inspect: inspectConfig,
});

export type { ValidatedConfigPack };
