import type { ApplicationApi, CatchFilterView, Result } from '@idle-fishing/contracts';
import { createPersistentGameApplication, type PersistentGameApplicationOptions } from '../../../../packages/game-application/dist/cocos/index.mjs';
import {
  createFilterBoundPersistentApplication, createFilterSaveBinding, type FilterBoundApplicationOptions,
} from '../../../../packages/game-application/dist/cocos/filter-save-binding.mjs';

/** Cocos ESM artifact consumer (not a real-device claim). */
export function open(options: PersistentGameApplicationOptions): ApplicationApi {
  return createPersistentGameApplication(options);
}

export function openBound(options: FilterBoundApplicationOptions): ReturnType<typeof createFilterBoundPersistentApplication> {
  return createFilterBoundPersistentApplication(options);
}

export const bindingFactory: typeof createFilterSaveBinding = createFilterSaveBinding;

export function filterView(app: ApplicationApi): Result<CatchFilterView> {
  return app.read.catchFilter();
}
