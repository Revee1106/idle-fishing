/**
 * FE-003 Formal BE-009 Business Runtime Bridge.
 *
 * Consumes ONLY unmodified BE-009 (03c64fc6) `dist/cocos/` ESM artifacts synced into
 * `assets/scripts/runtime-dist/` with preserved 3-workspace relative layout
 * (game-config / game-core / game-application), and formal type contracts
 * strictly from `@idle-fishing/contracts`.
 *
 * Strictly ZERO copied backend TypeScript source, ZERO re-implemented business
 * algorithms, ZERO Node-only dependencies, and ZERO dev/mock/fixture imports.
 */
import type {
  ApplicationApi,
  ConfigApi,
  ConfigManifest,
  ConfigProvider,
  ConfigRawInput,
  ConfigSnapshot,
  ConfigUsage,
  ConfigValidation,
  EngineApi,
  FilePort,
  GameConfig,
  GameState,
  Id,
  MigrationApi,
  Ms,
  RecoveryFailureReason,
  RecoveryOwner,
  Version,
  VersionResolver,
} from '@idle-fishing/contracts';
import {
  createGameApplication,
  createPersistentGameApplication,
  createSaveMigration,
  createWebSaveDomainLock,
  GameApplication,
  loadPersistentVersions,
  ThreeSlotSaveRepository,
  type AdCoordinator,
  type DeleteEvidencePort,
  type GameApplicationOptions,
  type PersistentGameApplicationOptions,
  type SaveDomainLock,
  type SchemaMigrationStep,
  type ThreeSlotSaveOptions,
  type WebSaveLockManager,
} from '../runtime-dist/game-application/dist/cocos/index.mjs';
import {
  createProductionFishingEngine,
  initializeState,
} from '../runtime-dist/game-core/dist/cocos/engine/index.mjs';
import {
  computeCollectionDigests,
  computeContentHash,
  validateConfig,
} from '../runtime-dist/game-config/dist/cocos/index.mjs';

export {
  createGameApplication,
  createPersistentGameApplication,
  createSaveMigration,
  createWebSaveDomainLock,
  GameApplication,
  loadPersistentVersions,
  ThreeSlotSaveRepository,
  createProductionFishingEngine,
  initializeState,
  computeCollectionDigests,
  computeContentHash,
  validateConfig,
};

export type {
  AdCoordinator,
  ApplicationApi,
  ConfigApi,
  ConfigManifest,
  ConfigProvider,
  ConfigRawInput,
  ConfigSnapshot,
  ConfigUsage,
  ConfigValidation,
  DeleteEvidencePort,
  EngineApi,
  FilePort,
  GameApplicationOptions,
  GameConfig,
  GameState,
  Id,
  MigrationApi,
  Ms,
  PersistentGameApplicationOptions,
  RecoveryFailureReason,
  RecoveryOwner,
  SaveDomainLock,
  SchemaMigrationStep,
  ThreeSlotSaveOptions,
  Version,
  VersionResolver,
  WebSaveLockManager,
};

export const FORMAL_ENGINE_FACTORY_NAME = 'createProductionFishingEngine' as const;
export const FORMAL_APPLICATION_FACTORY_NAME = 'createPersistentGameApplication' as const;
