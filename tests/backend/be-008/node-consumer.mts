/**
 * BE-008 NodeNext declaration consumption: the full ApplicationApi/ReadApi and
 * EngineApi surfaces must compile against the built package declarations.
 */
import type {
  ApplicationApi, ApplicationUpdate, CommandEnvelope, CommandReply, EngineApi, ReadApi, Result,
} from '@idle-fishing/contracts';
import {
  base64urlDecode, createGameApplication, type AdCoordinator, type DeleteEvidencePort, type GameApplicationOptions,
} from '@idle-fishing/game-application';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';

export function consume(port: EngineApi['settleAttempt'], options: GameApplicationOptions): {
  app: ApplicationApi;
  read: ReadApi;
  engine: EngineApi;
} {
  void createGameApplication;
  void base64urlDecode;
  const engine: EngineApi = { ...createProductionFishingEngine(), settleAttempt: port };
  const app: ApplicationApi = createGameApplication({ ...options, engine });
  const read: ReadApi = app.read;
  return { app, read, engine };
}

export async function exercise(app: ApplicationApi, envelope: CommandEnvelope): Promise<Result<CommandReply>> {
  const unsubscribe = app.subscribe((update: ApplicationUpdate) => void update.revision);
  unsubscribe();
  unsubscribe();
  await app.initialize();
  await app.tick();
  await app.onHide();
  await app.onShow();
  await app.recoverSave({ mode: 'STANDARD' });
  const challenge = await app.requestDelete();
  if (challenge.ok) await app.confirmDelete(challenge.data.token);
  const reply = await app.dispatch(envelope);
  const page = app.read.fish({ limit: 2, sort: 'PRICE_DESC' });
  if (page.ok) void page.data.items;
  const encyclopedia = app.read.encyclopedia({ limit: 2, discovered: false });
  if (encyclopedia.ok) void encyclopedia.data.total;
  void app.read.player();
  void app.read.regions();
  void app.read.offers();
  void app.read.equipmentCatalog();
  void app.read.records({ limit: 2 });
  void app.read.achievements();
  void app.read.tanks();
  void app.read.adOptions();
  return reply;
}

export type Ports = { ad: AdCoordinator; evidence: DeleteEvidencePort };
