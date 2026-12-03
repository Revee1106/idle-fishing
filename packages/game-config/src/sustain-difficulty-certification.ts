import type { GameConfig, SpeciesDef } from '@idle-fishing/contracts';

const positiveFinite = (value: number): boolean => Number.isFinite(value) && value > 0;

export function rodControlEndpoints(rods: GameConfig['rods']) {
  let C_min = Infinity;
  let C_max = -Infinity;
  for (const { control } of Object.values(rods)) {
    C_min = Math.min(C_min, control);
    C_max = Math.max(C_max, control);
  }
  return { C_min, C_max };
}

interface Rejection {
  field: 'sustainExponent' | 'sustainN';
  message: string;
}

/** BE004-DI-02: certify the monotone endpoints using the production binary64 order. */
export function sustainDifficultyRejection(
  species: SpeciesDef, forceReferenceN: number, { C_min, C_max }: ReturnType<typeof rodControlEndpoints>,
): Rejection | undefined {
  const { minWeightG, maxWeightG, combat } = species;
  const { sustainExponent, sustainN } = combat;
  const wRef = combat.referenceG ?? species.referenceG;
  if (!Number.isSafeInteger(minWeightG) || !Number.isSafeInteger(maxWeightG) || minWeightG <= 0 ||
      maxWeightG < minWeightG || !Number.isSafeInteger(wRef) || wRef <= 0 || !Number.isFinite(sustainExponent) ||
      sustainExponent < 0 || !positiveFinite(sustainN) || !positiveFinite(forceReferenceN) ||
      !positiveFinite(C_min) || !positiveFinite(C_max) || C_min > C_max) {
    return { field: 'sustainN', message: `STRENGTH_ENDPOINT_INPUT_INVALID minWeightG=${minWeightG} maxWeightG=${maxWeightG} wRef=${wRef} sustainExponent=${sustainExponent} sustainN=${sustainN} forceReferenceN=${forceReferenceN} C_min=${C_min} C_max=${C_max}` };
  }

  function check(endpoint: 'min' | 'max', weightG: number, control: number): Rejection | undefined {
    const r = weightG / wRef;
    const power = Math.pow(r, sustainExponent);
    const parameters = `endpoint=${endpoint} weightG=${weightG} wRef=${wRef} sustainExponent=${sustainExponent} sustainN=${sustainN} forceReferenceN=${forceReferenceN} C_min=${C_min} C_max=${C_max} control=${control} r=${r} pow=${power}`;
    if (!positiveFinite(r) || !positiveFinite(power)) {
      return { field: 'sustainExponent', message: `SUSTAIN_POW_UNREPRESENTABLE ${parameters}` };
    }
    const Fs = sustainN * power;
    if (!positiveFinite(Fs)) {
      return { field: 'sustainN', message: `SUSTAIN_FORCE_UNREPRESENTABLE ${parameters} Fs=${Fs}` };
    }
    const Q = Fs / forceReferenceN;
    if (!positiveFinite(Q)) {
      return { field: 'sustainN', message: `STRENGTH_REFERENCE_UNREPRESENTABLE ${parameters} Fs=${Fs} Q=${Q}` };
    }
    const Ds = Q / control;
    if (!positiveFinite(Ds)) {
      return { field: 'sustainN', message: `STRENGTH_DIFFICULTY_UNREPRESENTABLE ${parameters} Fs=${Fs} Q=${Q} Ds=${Ds}` };
    }
    return undefined;
  }

  return check('min', minWeightG, C_max) ?? check('max', maxWeightG, C_min);
}
