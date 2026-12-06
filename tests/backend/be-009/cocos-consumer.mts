import type { ApplicationApi } from '@idle-fishing/contracts';
import { createPersistentGameApplication, type PersistentGameApplicationOptions } from '../../../packages/game-application/dist/cocos/index.mjs';

export function open(options: PersistentGameApplicationOptions): ApplicationApi {
  return createPersistentGameApplication(options);
}
