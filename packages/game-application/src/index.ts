/**
 * BE-008 formal application package public surface.
 *
 * Consumers assemble the application with the required ports (see
 * reports/backend/BE-008/FRONTEND_HANDOFF.md and PERSISTENCE_HANDOFF.md):
 *
 *   const app = createGameApplication({
 *     versions, engine: createProductionFishingEngine(), save, clock, identity, storageDomain,
 *   });
 *   await app.initialize();
 *   const meta = app.read.commandMetadata();
 *   await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } });
 */
export { GameApplication, createGameApplication, createPersistentGameApplication } from './application.ts';
export type { PersistentGameApplicationOptions } from './application.ts';
export type { AdBoundary, AdTimers, DeleteEvidencePort, GameApplicationOptions } from './ports.ts';
export { fail, storageErrorFor } from './ports.ts';
export { createReadApi } from './views.ts';
export type { ReadAccess } from './views.ts';
export { SerialQueue } from './queue.ts';
export { ThreeSlotSaveRepository } from './save-repository.ts';
export type { SaveDomainLock, ThreeSlotSaveOptions } from './save-repository.ts';
export { createWebSaveDomainLock } from './save-domain-lock.ts';
export type { WebSaveLockManager } from './save-domain-lock.ts';
export { validateObjectIdentity, validateSaveState, validateSaveStateWithIdentity } from './save-validation.ts';
export { createSaveMigration, loadPersistentVersions } from './save-migration.ts';
export type { SchemaMigrationStep } from './save-migration.ts';
export {
  base64urlDecode, base64urlEncode, decodeCursor, encodeCursor, filterHash, validateLimit,
} from './pagination.ts';
