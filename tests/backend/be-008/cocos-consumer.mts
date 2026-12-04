/**
 * BE-008 Cocos Bundler declaration consumption against the emitted .d.mts
 * artifacts (no bare workspace specifiers at runtime in the Cocos chain).
 */
import type {
  ApplicationApi, ApplicationUpdate, CommandEnvelope, CommandReply, EngineApi, ReadApi, Result,
} from '@idle-fishing/contracts';
import {
  base64urlEncode, createGameApplication, type AdCoordinator, type DeleteEvidencePort, type GameApplicationOptions,
} from '../../../packages/game-application/dist/cocos/index.mjs';
import { createProductionFishingEngine } from '../../../packages/game-core/dist/cocos/engine/index.mjs';

export function consume(port: EngineApi['settleAttempt'], options: GameApplicationOptions): {
  app: ApplicationApi;
  read: ReadApi;
  cursor: string;
} {
  void createGameApplication;
  const engine: EngineApi = { ...createProductionFishingEngine(), settleAttempt: port };
  const app: ApplicationApi = createGameApplication({ ...options, engine });
  const read: ReadApi = app.read;
  return { app, read, cursor: base64urlEncode('{"v":1}') };
}

export async function exercise(app: ApplicationApi, envelope: CommandEnvelope): Promise<Result<CommandReply>> {
  const unsubscribe = app.subscribe((update: ApplicationUpdate) => void update.runState);
  unsubscribe();
  const read: ReadApi = app.read;
  void read.fishing();
  void read.policies();
  void read.inventory();
  void read.statistics();
  void read.persistence();
  void read.commandMetadata();
  void read.tankCatalog();
  void read.discoveries();
  void read.adStatus();
  void read.admission({ regionId: '', positionId: '', rodId: '', lineId: '', baitId: '' });
  return app.dispatch(envelope);
}

export type Ports = { ad: AdCoordinator; evidence: DeleteEvidencePort };
