/**
 * FE-002-A Formal BE-008 Business Runtime Bridge.
 *
 * Consumes ONLY unmodified BE-008 `dist/cocos/` ESM artifacts synced into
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
  ConfigRawInput,
  ConfigSnapshot,
  ConfigUsage,
  ConfigValidation,
  EngineApi,
  GameConfig,
  GameState,
  Id,
  Ms,
  VersionResolver,
} from '@idle-fishing/contracts';
import {
  createGameApplication,
  GameApplication,
  type AdCoordinator,
  type DeleteEvidencePort,
  type GameApplicationOptions,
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
  GameApplication,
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
  ConfigRawInput,
  ConfigSnapshot,
  ConfigUsage,
  ConfigValidation,
  DeleteEvidencePort,
  EngineApi,
  GameApplicationOptions,
  GameConfig,
  GameState,
  Id,
  Ms,
  VersionResolver,
};

export const FORMAL_ENGINE_FACTORY_NAME = 'createProductionFishingEngine' as const;
export const FORMAL_APPLICATION_FACTORY_NAME = 'createGameApplication' as const;
