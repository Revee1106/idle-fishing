import { ThreeSlotSaveRepository } from '@idle-fishing/game-application';
import type { ThreeSlotSaveOptions } from '@idle-fishing/game-application';
import type { CommitResult, GameState, LoadResult, Nat } from '@idle-fishing/contracts';

export interface RepositoryHooks {
  onCommit?(state: Readonly<GameState>, expected: Nat | null, result: CommitResult): void;
  onLoad?(result: LoadResult): void;
}

/** CP1 observer-side repository: records every commit/load and supports one pre-registered FAILED commit. */
export class Cp1Repository extends ThreeSlotSaveRepository {
  readonly #hooks: RepositoryHooks;
  #failNext = false;

  constructor(options: ThreeSlotSaveOptions, hooks: RepositoryHooks = {}) {
    super(options);
    this.#hooks = hooks;
  }

  failNextCommit(): void {
    this.#failNext = true;
  }

  override async commit(state: Readonly<GameState>, expectedRevision: Nat | null): Promise<CommitResult> {
    let result: CommitResult;
    if (this.#failNext) {
      this.#failNext = false;
      result = { kind: 'FAILED', detail: 'CP1_E06_CONTROLLED_FAILURE' };
    } else {
      result = await super.commit(state, expectedRevision);
    }
    this.#hooks.onCommit?.(state, expectedRevision, result);
    return result;
  }

  override async load(): Promise<LoadResult> {
    const result = await super.load();
    this.#hooks.onLoad?.(result);
    return result;
  }
}
