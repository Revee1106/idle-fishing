import type { ApplicationApi, CatchFilterView, Result } from '@idle-fishing/contracts';
import { createPersistentGameApplication, type PersistentGameApplicationOptions } from '@idle-fishing/game-application';
import {
  createFilterBoundPersistentApplication, createFilterSaveBinding, type FilterBoundApplicationOptions,
} from '../../../../packages/game-application/dist/filter-save-binding.js';

/** Node artifact consumer: the DEC-01 required read method is part of the API. */
export function open(options: PersistentGameApplicationOptions): ApplicationApi {
  return createPersistentGameApplication(options);
}

/** Stage-1 V2 bound entry from the emitted Node artifact. */
export function openBound(options: FilterBoundApplicationOptions): ReturnType<typeof createFilterBoundPersistentApplication> {
  return createFilterBoundPersistentApplication(options);
}

export const bindingFactory: typeof createFilterSaveBinding = createFilterSaveBinding;

export function filterView(app: ApplicationApi): Result<CatchFilterView> {
  return app.read.catchFilter();
}
