/**
 * The wire harness — everything a wire file imports.
 *
 * A wire file imports from here and from `vitest`, and from NOTHING
 * ELSE in the repo. In particular it never imports server source: the
 * moment a flow test wants a `StuffApi` call it has stopped being a
 * flow test, and the thing it wants to prove belongs in the server's
 * own unit suite where it is a thousand times cheaper.
 */

export { Session, uniqueHandle, plain, SERVER_URL } from './session';
export { NavClient } from './nav';
export type {
  CommandResult,
  QueryRecord,
  SubscribeOutcome,
  SessionOptions,
  CapturedEnvelope,
  CapturedFrame,
} from './session';
export {
  expectOk,
  expectRefused,
  expectOkOr,
  expectNote,
  expectNoNote,
  engagementIdOf,
  detailOf,
  describe,
} from './assertions';
export { runCrowd, raiseAutomodDials, CROWD_SIZE, CROWD_PLACE, sampleLoop, boxLoad, foreignMeter, quietBoxRefusal, runVenueCrowd, founderStager, benchVenues, BenchVenueError, benchWalls, formatBenchReport, benchReportFile, readBenchReport, budgetVerdict, formatBudget } from './crowd';
export type { CrowdRecord, CrowdOptions, Timing, LoopRead, BoxLoad, VenueRoute, VenueFile, WayStep, BenchStager, BenchRecord, VenueCrowdOptions, DbStats, ActCount, TierTable, Walls, BudgetVerdict } from './crowd';
export { declareFile } from './registry';
export type { FileRecord } from './registry';
export {
  installedPacks,
  serverLog,
  storageSnapshot,
  collectionStats,
  storedRows,
  isOwnedTestWorld,
  advanceWorldClock,
  advanceWallClock,
  recount,
  wallClockNow,
  advanceLiving,
  toWarmSeason,
  toSeasonDay,
  nourish,
  nourishCast,
  tire,
  advanceToHour,
  arrive,
  dress,
  dressFounder,
  hand,
  WINTER_COAT,
  worldClockNow,
  realMsFor,
  pinWeather,
  unpinWeather,
  stage,
  failDatastore,
  failSavesOf,
  saveBatch,
  forceDocument,
  askVoteForTest,
  storedBallotsForTest,
  stageShip,
  restartWorld,
  stopWorld,
  requestStop,
  signalWorld,
  deployIntoBrokenBoot,
  worldGone,
  killWorld,
  forceSnapshot,
  owe,
  purgeLitter,
  forceReset,
  describePurge,
  stopWorldWithin,
  listenerPidOf,
  WIRE_STOP_GRACE,
  lastShutdownReport,
  stageStandingHistory,
  stageStanding,
  resetArchiveFixture,
  runArchiveTool,
  setSharesAside,
  archiveCopies,
  refuseTonight,
  offBoxPath,
  stageLoss,
  stageClockAt,
  stageSeason,
  SEASON_STAGE_TIMEOUT_MS,
  backdateCopies,
  stageIndex,
  indexNames,
} from './world';
export type { TrackerRecount, ShipStagePlace, ShipStageSpec, ShipStageResult, ShutdownReport, TimedStop, PurgeReport, ArchiveToolRun, CollectionStats } from './world';
export * from './scaffold';
export {
  startFollowing,
  stopFollowing,
  stageMerge,
  moveFollowTo,
  followedHead,
  followRefTip,
  headReaches,
  textAtHead,
  dropLiveEdit,
  FOLLOW_REF,
  publishClientBundle,
  CLIENT_ROOT,
} from './follow';
export type { StagedMerge, StagedChange } from './follow';
