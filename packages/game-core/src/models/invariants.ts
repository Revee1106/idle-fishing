import type { CastSnapshot, ConfigSnapshot, Id, Selection } from '@idle-fishing/contracts';
import { CoreFault, numericLimit } from '../faults.ts';

export function configFault(message: string): CoreFault {
  return new CoreFault('CONFIG_INVALID', message);
}

export function own<T>(dict: Readonly<Record<Id, T>>, key: Id): T | undefined {
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
}

export function requiredDef<T>(dict: Readonly<Record<Id, T>>, id: Id, field: string): T {
  const value = own(dict, id);
  if (value === undefined) throw configFault(`missing ${field}: ${id}`);
  return value;
}

export function nonnegative(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0) throw configFault(`${field} must be finite and nonnegative`);
  return value;
}

export function positive(value: number, field: string): number {
  if (!Number.isFinite(value) || value <= 0) throw configFault(`${field} must be finite and positive`);
  return value;
}

export function proportion(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw configFault(`${field} must be in [0,1]`);
  return value;
}

export function finiteResult(value: number, field: string): number {
  if (!Number.isFinite(value)) throw numericLimit(`${field} is not finite`);
  return value;
}

export function lockedVersion(snapshot: CastSnapshot, config: ConfigSnapshot): void {
  const a = snapshot?.version, b = config.version;
  if (!a || a.schemaVersion !== b.schemaVersion || a.configVersion !== b.configVersion || a.engineVersion !== b.engineVersion) {
    throw new CoreFault('VERSION_UNSUPPORTED', 'cast and config versions differ');
  }
}

export function lockedPosition(selection: Selection, config: ConfigSnapshot) {
  requiredDef(config.regions, selection.regionId, 'region');
  const position = requiredDef(config.positions, selection.positionId, 'position');
  if (position.regionId !== selection.regionId || !position.enabled) throw configFault('invalid locked position');
  return position;
}
