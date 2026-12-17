/**
 * ConfigApi.inspect / validate (rework 01).
 *
 * Exactly one pipeline: strict raw shell -> JSON Schema driven structure ->
 * manifest/digests/content hash -> CFG01–CFG10 semantics -> usage rules.
 * Any malformed input yields structured issues; canonical faults never escape.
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
import { validateGameConfigShape, validateManifestShape } from './schema.ts';
import {
  resolveFormalLegacyRuleset,
  validateManifestConsistency,
  type LegacyRulesetLookup,
  type PackData,
} from './manifest.ts';
import { validateSemantics } from './semantics.ts';
import { deepCloneJson, deepFreeze, freezeIssues, isPlainObject, makeIssue, pointer, sortIssues } from './util.ts';

const USAGES: readonly ConfigUsage[] = Object.freeze(['AUTOMATED_TEST', 'SIMULATOR', 'DEVELOPMENT', 'RELEASE']);

interface ValidationOptions {
  readonly legacyLookup?: LegacyRulesetLookup;
}

interface ValidationRun {
  readonly issues: readonly ConfigIssue[];
  readonly pack: PackData | null;
}

interface ShellResult {
  readonly manifest: unknown;
  readonly config: unknown;
}

function checkShell(raw: ConfigRawInput, issues: ConfigIssue[]): ShellResult | null {
  if (!isPlainObject(raw)) {
    issues.push(makeIssue('', 'RAW_FORMAT', 'ConfigRawInput must be a plain object'));
    return null;
  }
  const format = raw.format;
  if (format !== 'JSON_TEXT' && format !== 'PARSED_PACK') {
    issues.push(makeIssue('/format', 'RAW_FORMAT', 'format must be JSON_TEXT or PARSED_PACK'));
    return null;
  }
  const allowed = format === 'JSON_TEXT' ? ['format', 'manifestJson', 'configJson'] : ['format', 'pack'];
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) issues.push(makeIssue(pointer('', key), 'SCHEMA_UNKNOWN_FIELD', `unknown raw input field ${key}`));
  }
  if (format === 'JSON_TEXT') {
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
    return { manifest: manifest.value, config: config.value };
  }
  if (!isPlainObject(raw.pack)) {
    issues.push(makeIssue('/pack', 'RAW_FORMAT', 'PARSED_PACK requires a plain object pack'));
    return null;
  }
  const pack = raw.pack;
  for (const key of Object.keys(pack)) {
    if (key !== 'manifest' && key !== 'config') {
      issues.push(makeIssue(pointer('/pack', key), 'SCHEMA_UNKNOWN_FIELD', `unknown pack field ${key}`));
    }
  }
  if (!Object.prototype.hasOwnProperty.call(pack, 'manifest')) issues.push(makeIssue('/pack/manifest', 'SCHEMA_REQUIRED', 'missing pack.manifest'));
  if (!Object.prototype.hasOwnProperty.call(pack, 'config')) issues.push(makeIssue('/pack/config', 'SCHEMA_REQUIRED', 'missing pack.config'));
  return { manifest: pack.manifest, config: pack.config };
}

/** Internal pipeline shared by inspect, validate and the isolated test entry. */
function runConfigValidation(
  raw: ConfigRawInput,
  usage: ConfigUsage,
  options: ValidationOptions = {}
): ValidationRun {
  const issues: ConfigIssue[] = [];
  try {
    if (!USAGES.includes(usage)) {
      issues.push(makeIssue('', 'USAGE_INVALID', `unknown ConfigUsage ${String(usage)}`));
      return { issues: sortIssues(issues), pack: null };
    }

    const shell = checkShell(raw, issues);
    if (shell === null) return { issues: sortIssues(issues), pack: null };

    const manifestIssues = validateManifestShape(shell.manifest, '/manifest');
    const configIssues = validateGameConfigShape(shell.config, '/config');
    issues.push(...manifestIssues, ...configIssues);

    const manifestShapeOk = !manifestIssues.some((issue) => issue.severity === 'ERROR');
    const configShapeOk = !configIssues.some((issue) => issue.severity === 'ERROR');
    const pack: PackData = {
      manifest: shell.manifest as ConfigManifest,
      config: shell.config as GameConfig,
    };

    if (manifestShapeOk && configShapeOk) {
      // A caller-supplied fixture mapping can never affect RELEASE, even if a
      // future internal caller forgets to omit it.
      const lookup =
        usage === 'RELEASE' ? resolveFormalLegacyRuleset : options.legacyLookup ?? resolveFormalLegacyRuleset;
      validateManifestConsistency(pack, issues, lookup);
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
    // Stage 1 usage dispatch (doc 24 §1): a V2 pack is only valid for explicit
    // DEVELOPMENT or AUTOMATED_TEST. SIMULATOR, RELEASE and any other usage
    // reject the pack; an AUTOMATED_TEST-verified pack cannot be re-used by
    // switching the usage label.
    const schemaVersion = (pack.config as { version?: { schemaVersion?: unknown } } | null)?.version?.schemaVersion;
    if (schemaVersion === 2 && usage !== 'DEVELOPMENT' && usage !== 'AUTOMATED_TEST') {
      issues.push(makeIssue('/config/version/schemaVersion', 'CFG_V2_USAGE_DENIED',
        `schemaVersion 2 is only allowed for DEVELOPMENT or AUTOMATED_TEST, not ${usage}`));
    }

    return { issues: sortIssues(issues), pack };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    issues.push(makeIssue('', 'INVARIANT_ERROR', `configuration validation fault: ${message}`));
    return { issues: sortIssues(issues), pack: null };
  }
}

function hasError(issues: readonly ConfigIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'ERROR');
}

/**
 * Snapshot and freeze the complete ValidatedConfigPack wrapper, not just its
 * nested manifest/config. Otherwise a caller could replace `data.config` on a
 * container shared with the version registry.
 */
function freezeSnapshot(pack: PackData, issues: readonly ConfigIssue[]) {
  const snapshot = deepFreeze(deepCloneJson(pack));
  return deepFreeze({ manifest: snapshot.manifest, config: snapshot.config, issues });
}

export function inspectConfig(raw: ConfigRawInput, usage: ConfigUsage): readonly ConfigIssue[] {
  return freezeIssues(runConfigValidation(raw, usage).issues);
}

export function validateConfig(raw: ConfigRawInput, usage: ConfigUsage): ConfigValidation {
  const run = runConfigValidation(raw, usage);
  const issues = freezeIssues(run.issues);
  if (run.pack === null || hasError(issues)) {
    return { ok: false, error: { code: 'CONFIG_INVALID', retryable: false, issues } };
  }
  try {
    const snapshot = freezeSnapshot(run.pack, issues);
    return { ok: true, data: snapshot };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const fault = freezeIssues([...issues, makeIssue('', 'CANONICAL_JSON', `snapshot serialization failed: ${message}`)]);
    return { ok: false, error: { code: 'CONFIG_INVALID', retryable: false, issues: fault } };
  }
}

/**
 * Isolated test entry point for fixture-only legacy mappings. It is never used
 * by production validation and refuses RELEASE usage.
 */
export function validateConfigForTesting(
  raw: ConfigRawInput,
  usage: ConfigUsage,
  legacyEntries: Readonly<Record<string, string>>
): ConfigValidation {
  if (usage === 'RELEASE') {
    const issues = freezeIssues([makeIssue('', 'USAGE_INVALID', 'fixture legacy mappings are not allowed in RELEASE')]);
    return { ok: false, error: { code: 'CONFIG_INVALID', retryable: false, issues } };
  }
  const table: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [key, value] of Object.entries(legacyEntries)) table[key] = value;
  const lookup: LegacyRulesetLookup = (legacyRulesetVersion) =>
    Object.prototype.hasOwnProperty.call(table, legacyRulesetVersion) ? table[legacyRulesetVersion] : undefined;
  const run = runConfigValidation(raw, usage, { legacyLookup: lookup });
  const issues = freezeIssues(run.issues);
  if (run.pack === null || hasError(issues)) {
    return { ok: false, error: { code: 'CONFIG_INVALID', retryable: false, issues } };
  }
  try {
    const snapshot = freezeSnapshot(run.pack, issues);
    return { ok: true, data: snapshot };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const fault = freezeIssues([...issues, makeIssue('', 'CANONICAL_JSON', `snapshot serialization failed: ${message}`)]);
    return { ok: false, error: { code: 'CONFIG_INVALID', retryable: false, issues: fault } };
  }
}

/** Frozen ConfigApi singleton for application wiring. */
export const configApi: ConfigApi = Object.freeze({
  validate: validateConfig,
  inspect: inspectConfig,
});

export type { ValidatedConfigPack };
