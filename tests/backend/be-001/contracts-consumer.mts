/**
 * BE-001 work package A consumer check (type-only).
 * Compiled twice: NodeNext (Node consumer) and Bundler (Cocos-like consumer).
 * This file must not import runtime values or platform APIs.
 */
import type {
  Id,
  Nat,
  Signed,
  Ms,
  Gram,
  Ratio,
  Multiplier,
  Dict,
  Version,
  GameConfig,
  GameState,
  ConfigManifest,
  ConfigRawInput,
  ConfigApi,
  ConfigSnapshot,
  ConfigIssue,
  ConfigUsage,
  ConfigValidation,
  ValidatedConfigPack,
  ConfigCollectionKey,
  VersionResolver,
  ApplicationApi,
  ReadApi,
  CommandEnvelope,
  CommandReply,
  ApplicationUpdate,
  PersistenceView,
  RecoveryResult,
  ControlledCorruptMarkerRecoveryConfirmation,
  CorruptMarkerRecoveryBinding,
  DeleteBinding,
  StartNewGameReply,
  SaveRepository,
  SaveEnvelope,
  LoadResult,
  CommitResult,
  Result,
  ErrorCode,
  RepositoryRecoverOptions,
  RecoverSaveRequest,
  ConfigProvider,
  IdentityProvider,
  ClockProvider,
  FilePort,
  AdProvider,
  LifecycleProvider,
  TelemetryProvider,
  DeepReadonly,
} from '@idle-fishing/contracts';

export interface ContractConsumerCoverage {
  readonly id: Id;
  readonly nat: Nat;
  readonly signed: Signed;
  readonly ms: Ms;
  readonly gram: Gram;
  readonly ratio: Ratio;
  readonly multiplier: Multiplier;
  readonly dict: Dict<Nat>;
  readonly version: Version;
  readonly gameConfig: GameConfig;
  readonly gameState: GameState;
  readonly manifest: ConfigManifest;
  readonly raw: ConfigRawInput;
  readonly configApi: ConfigApi;
  readonly snapshot: ConfigSnapshot;
  readonly issue: ConfigIssue;
  readonly usage: ConfigUsage;
  readonly validation: ConfigValidation;
  readonly validated: ValidatedConfigPack;
  readonly collection: ConfigCollectionKey;
  readonly versions: VersionResolver;
  readonly application: ApplicationApi;
  readonly read: ReadApi;
  readonly envelope: CommandEnvelope;
  readonly reply: CommandReply;
  readonly update: ApplicationUpdate;
  readonly persistence: PersistenceView;
  readonly recovery: RecoveryResult;
  readonly confirmation: ControlledCorruptMarkerRecoveryConfirmation;
  readonly corruptBinding: CorruptMarkerRecoveryBinding;
  readonly deleteBinding: DeleteBinding;
  readonly startNewGame: StartNewGameReply;
  readonly repository: SaveRepository;
  readonly saveEnvelope: SaveEnvelope;
  readonly load: LoadResult;
  readonly commit: CommitResult;
  readonly result: Result<Nat>;
  readonly errorCode: ErrorCode;
  readonly recoverOptions: RepositoryRecoverOptions;
  readonly recoverRequest: RecoverSaveRequest;
  readonly configProvider: ConfigProvider;
  readonly identity: IdentityProvider;
  readonly clock: ClockProvider;
  readonly file: FilePort;
  readonly ads: AdProvider;
  readonly lifecycle: LifecycleProvider;
  readonly telemetry: TelemetryProvider;
  readonly readonlyConfig: DeepReadonly<GameConfig>;
}

export function describeUsage(usage: ConfigUsage): string {
  switch (usage) {
    case 'AUTOMATED_TEST':
    case 'SIMULATOR':
    case 'DEVELOPMENT':
    case 'RELEASE':
      return usage;
  }
}
