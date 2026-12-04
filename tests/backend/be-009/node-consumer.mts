import type { ApplicationApi } from '@idle-fishing/contracts';
import { createPersistentGameApplication, type PersistentGameApplicationOptions } from '@idle-fishing/game-application';

export function open(options: PersistentGameApplicationOptions): ApplicationApi {
  return createPersistentGameApplication(options);
}
