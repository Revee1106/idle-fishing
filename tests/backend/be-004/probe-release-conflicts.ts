import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, configFixture, context, draws, risks, state } from './fixtures.ts';

for (const blocker of ['normal-day-zero', 'sustain-underflow']) {
  const raw = configFixture();
  const change = blocker === 'normal-day-zero'
    ? { path: '/config/environment/env.pond/byDay/phase.day/color/normal', value: 0 }
    : { path: '/config/species/species.carp/combat/sustainExponent', value: 2000 };
  if (blocker === 'normal-day-zero') raw.environment['env.pond'].byDay['phase.day'].color.normal = 0;
  else raw.species['species.carp'].combat.sustainExponent = 2000;
  const pack = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
  if (!pack.ok) {
    console.log(JSON.stringify({
      blocker, change, hash: raw.contentHash, release: pack.ok, error: pack.error,
      hasSnapshot: 'data' in pack, modelsInvoked: false,
    }, null, 2));
    continue;
  }
  const { config, issues } = pack.data;
  const snap = cast(config);
  const ctx = context(config);
  const evidence = { blocker, change, release: pack.ok, issues, hash: config.contentHash,
    environment: ctx.environment, observed: {} as Record<string, unknown> };
  try {
    const [candidate] = coreModels.distribution(snap, ctx, state(config)).candidates;
    const fish = coreModels.individual(candidate, draws, 'fixture.fish', snap.startedAt, ctx);
    const { sustainN } = coreModels.combat(fish, config);
    evidence.observed = { fish, sustainN, Ds: sustainN / config.capture.forceReferenceN / config.rods[snap.selection.rodId].control };
    coreModels.capture(fish, snap, risks, config);
    throw new Error('expected typed rejection');
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error)) throw error;
    evidence.observed = { ...evidence.observed, code: error.code, message: error.message };
  }
  console.log(JSON.stringify(evidence, null, 2));
}
