import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigVersionResolver, validateConfig } from '@idle-fishing/game-config';
import type { Result } from '@idle-fishing/contracts';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const contentHash = 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab';
export const fixedCandidate = '699846174aff8d575a96938cb094cefbbf226137';
export const traceRoot = join(root, 'reports/content/IF-CONTENT-P1-SIM/evidence/s1/runs');
const configPath = 'config/scenarios/if-content-p1/config.json';
const manifestPath = 'config/scenarios/if-content-p1/manifest.json';

const expected = {
  'config/rules/if-content-p1/identity.json': '6e07f679c2e9435ca78f1d096f026b3f92ec4a01e7e93d995a86c89ec9569559',
  'config/rules/if-content-p1/rules.json': 'ca1946f6c973701b9cd97bf84ef9c307f241464001e762d68cef468acb20793a',
  'config/content/if-content-p1/content.json': '426914218ae134a5cd700eb1cfc7cdc3ac85565e2081d981c8b9932a9e1f7706',
  'tools/if-content-p1/pack/build-pack.mjs': '1f20139f623f4218671405dceabcb73cb225d50e0f40ceec1b7d463853f60973',
  [configPath]: '7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3',
  [manifestPath]: '327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d',
  'config/scenarios/if-content-p1/validation-report.json': 'd15f62297798f4c023a5a352c1e20c76d887da2531794dab98092b9c67898567',
};

export function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export function unwrap<T>(result: Result<T>, label: string): T {
  if (!result.ok) throw new Error(label + ': ' + JSON.stringify(result.error));
  return result.data;
}

export function loadPack() {
  const contents = new Map<string, Buffer>();
  const fingerprints = Object.entries(expected).map(([path, digest]) => {
    const bytes = readFileSync(join(root, path));
    assert.equal(sha256(bytes), digest, path);
    contents.set(path, bytes);
    return { path, bytes: bytes.length, sha256: digest };
  });
  const raw = {
    format: 'JSON_TEXT' as const,
    configJson: contents.get(configPath)!.toString('utf8'),
    manifestJson: contents.get(manifestPath)!.toString('utf8'),
  };
  const accepted = validateConfig(raw, 'SIMULATOR');
  assert(accepted.ok, JSON.stringify(accepted));
  const release = validateConfig(raw, 'RELEASE');
  assert(!release.ok);
  assert(release.error.issues.some(({ code }) => code === 'CFG_RELEASE_EXPERIMENT'));
  assert.equal(accepted.data.manifest.contentHash, contentHash);
  assert.equal(accepted.data.manifest.contentPackId, 'pack.ifp1.core');
  assert.equal(accepted.data.manifest.experiment, true);
  assert.deepEqual(accepted.data.manifest.enabledFeatures, []);
  assert.deepEqual(accepted.data.manifest.version, {
    schemaVersion: 1, configVersion: 'ifp1.config.0.1.0', engineVersion: 'engine.v0.3',
  });
  const resolver = new ConfigVersionResolver('SIMULATOR');
  unwrap(resolver.register(accepted.data), 'SIMULATOR register');
  const config = unwrap(resolver.activate(accepted.data.manifest.version), 'SIMULATOR activate');
  const releaseResolver = new ConfigVersionResolver('RELEASE');
  const releaseRegistration = releaseResolver.register(accepted.data);
  assert(!releaseRegistration.ok, 'RELEASE resolver must reject the same experiment');
  return {
    resolver, config, fingerprints, manifest: accepted.data.manifest, diagnostics: accepted.data.issues,
    releaseDiagnostics: release.error.issues, releaseRegistration,
  };
}
