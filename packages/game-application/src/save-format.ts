import type { ConfigUsage, FilePort, GameState, MigrationApi, SaveEnvelope, SaveIdentity, VersionResolver } from '@idle-fishing/contracts';
import { canonicalStringify, sha256HexCanonical } from '@idle-fishing/game-config';
import { isNat } from '@idle-fishing/game-core/math';
import { record } from './save-schema.ts';
import { saveVersion, validateSaveStateCompat, validateSaveStateWithIdentity, type LegacyLedgerAdjustment } from './save-validation.ts';

export const slots = ['save_slot_0.json', 'save_slot_1.json', 'save_slot_2.json'] as const;
export const generationPath = 'save_generation.json';
export const historyPath = 'save_history_meta.json';
export const transactionPath = 'save_tx_state.json';

export type Generation = {
  generation: string;
  epoch: string | null;
  retired: string[];
};
export interface History extends SaveIdentity {
  revision: string;
  candidate: string;
}
export interface Transaction extends SaveIdentity {
  expectedRevision: string | null;
  targetRevision: string;
  slot: number;
  candidate: string;
  requiresWriteVerification: true;
}

export const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
export const isRevision = (value: unknown): value is string => isNat(value) && value !== '0';
export const isHash = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
export const nextRevision = (value: string | null): string => (BigInt(value ?? '0') + 1n).toString();
export const compareRevision = (a: string, b: string): number => BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;

function metadata(raw: string | null, domain: string, path: string): Record<string, unknown> | null {
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!record(parsed) || !record(parsed.body) ||
      sha256HexCanonical([path, domain, parsed.body]) !== parsed.sha256) throw new Error(path);
  return parsed.body;
}

export function parseGeneration(raw: string | null, domain: string): Generation | null {
  const data = metadata(raw, domain, generationPath);
  if (!data) return null;
  const { generation, epoch, retired } = data;
  if (!isRevision(generation) || !(epoch === null || isId(epoch)) || !Array.isArray(retired) ||
      !retired.every(isId) || (epoch !== null && retired.includes(epoch)) || new Set(retired).size !== retired.length ||
      (epoch === null && retired.length === 0)) throw new Error(generationPath);
  return { generation, epoch, retired };
}

export function parseHistory(raw: string | null, domain: string): History | null {
  const data = metadata(raw, domain, historyPath);
  if (!data) return null;
  const { generation, epoch, revision, candidate } = data;
  if (!isRevision(generation) || !isId(epoch) || !isRevision(revision) || !isHash(candidate)) throw new Error(historyPath);
  return { generation, epoch, revision, candidate };
}

export function parseTransaction(raw: string | null, domain: string): Transaction | null {
  const data = metadata(raw, domain, transactionPath);
  if (!data) return null;
  const { generation, epoch, expectedRevision, targetRevision, slot, candidate, requiresWriteVerification } = data;
  if (!isRevision(generation) || !isId(epoch) || !(expectedRevision === null || isRevision(expectedRevision)) ||
      targetRevision !== nextRevision(expectedRevision) || typeof slot !== 'number' ||
      !Number.isInteger(slot) || slot < 0 || slot >= slots.length || !isHash(candidate) ||
      requiresWriteVerification !== true) throw new Error(transactionPath);
  return { generation, epoch, expectedRevision, targetRevision, slot, candidate, requiresWriteVerification };
}

export async function writeReadBack(files: FilePort, path: string, raw: string): Promise<void> {
  await files.write(path, raw);
  if (await files.read(path) !== raw) throw new Error(`read-back mismatch: ${path}`);
}

export function writeMetadata(files: FilePort, domain: string, path: string, body: object): Promise<void> {
  return writeReadBack(files, path, canonicalStringify({ body, sha256: sha256HexCanonical([path, domain, body]) }));
}

export async function removeReadBack(files: FilePort, path: string): Promise<void> {
  await files.remove(path);
  if (await files.read(path) !== null) throw new Error(`removal did not persist: ${path}`);
}

type SlotData = { envelope: SaveEnvelope; raw: string; schemaVersion: number };
export type Slot =
  | { slot: number; kind: 'EMPTY' | 'CORRUPT' | 'IO' }
  | ({ slot: number; kind: 'UNSUPPORTED'; detail?: string } & SlotData)
  | ({ slot: number; kind: 'VALID'; state: GameState; source?: unknown; legacy?: LegacyLedgerAdjustment } & SlotData);
export type CompleteSlot = Extract<Slot, { kind: 'VALID' | 'UNSUPPORTED' }>;

export function makeEnvelope(state: Readonly<GameState>, revision: string): SaveEnvelope {
  const magic = 'IDLE_FISHING';
  const format = 1;
  const epoch = state.saveEpoch;
  const payload = canonicalStringify(state);
  return { magic, format, revision, epoch, payload, sha256: sha256HexCanonical([magic, format, revision, epoch, payload]) };
}

export function decodeSlot(slot: number, raw: string | null, versions: VersionResolver, usage: ConfigUsage, migration?: MigrationApi): Slot {
  if (raw === null) return { slot, kind: 'EMPTY' };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!record(parsed) || Object.keys(parsed).length !== 6) return { slot, kind: 'CORRUPT' };
    const { magic, format, revision, epoch, payload, sha256 } = parsed;
    if (magic !== 'IDLE_FISHING' || format !== 1 || !isRevision(revision) || !isId(epoch) ||
        typeof payload !== 'string' || sha256HexCanonical([magic, format, revision, epoch, payload]) !== sha256) {
      return { slot, kind: 'CORRUPT' };
    }
    const state: unknown = JSON.parse(payload);
    if (!record(state) || state.saveEpoch !== epoch || canonicalStringify(state) !== payload) return { slot, kind: 'CORRUPT' };
    const { schemaVersion } = saveVersion(state);
    const envelope: SaveEnvelope = { magic, format, revision, epoch, payload, sha256 };
    if (schemaVersion < 1 && migration) {
      const migrated = migration.migrate(state, schemaVersion, 1);
      if (!migrated.ok || migrated.data.saveEpoch !== epoch) {
        return { slot, kind: 'UNSUPPORTED', raw, envelope, schemaVersion, detail: 'MIGRATION_FAILED' };
      }
      const verified = validateSaveStateWithIdentity(migrated.data, versions, usage);
      if (!verified.ok) return { slot, kind: 'UNSUPPORTED', raw, envelope, schemaVersion, detail: 'MIGRATION_FAILED' };
      return { slot, kind: 'VALID', raw, envelope, schemaVersion, state: verified.data, source: state };
    }
    const result = validateSaveStateWithIdentity(state, versions, usage);
    if (result.ok) return { slot, kind: 'VALID', raw, envelope, state: result.data, schemaVersion };
    if (result.error.code === 'VERSION_UNSUPPORTED') {
      return { slot, kind: 'UNSUPPORTED', raw, envelope, schemaVersion, detail: result.error.detail };
    }
    // BE-009-D04: physical envelope/hash/epoch/revision were verified above;
    // only a recognized historical ledger defect may be adjusted, and the
    // adjusted state is persisted by a real transaction before business opens.
    const compat = validateSaveStateCompat(state, versions, usage);
    if (compat.ok) {
      return {
        slot, kind: 'VALID', raw, envelope, schemaVersion, state: compat.data,
        ...(compat.legacy === undefined ? {} : { legacy: compat.legacy }),
      };
    }
  } catch {
    return { slot, kind: 'CORRUPT' };
  }
  return { slot, kind: 'CORRUPT' };
}
