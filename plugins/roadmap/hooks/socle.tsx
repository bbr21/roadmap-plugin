// Le socle du module de hooks (#646) : l'état de la session et tout ce que partagent le dessin du panneau
// (panneau.tsx) et l'enregistrement des hooks (register.tsx) : lectures, gestes, textes, arbres. Il n'importe ni l'un
// ni l'autre : trois couches, sans cycle. Une variable d'état (`let`) qu'une couche plus haute écrit a sa fonction
// d'écriture `setX`, posée sous elle : un import se lit, vivant, mais ne s'écrit pas.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput, ToolCallResult } from 'claude-code'
import type { LiveEntry, ShortTitle, VersionCheck, View } from '../types'
import { CAPTURE_WAIT_MS, WRITE_PICTURE, captureName, captureRel, pastedPaths, pictureType, readPasted } from './capture-jointe'
import type { Pasted } from './capture-jointe'
import { THUMB } from './fichiers'
import { citedDocs, isSendable, unseenDocs, unseenDocsNote, type UnseenDoc } from './documents-cloud'
import { closeProposal, proposalNote, proposalRefusal } from './cloture'
import { freshNotes, postsReport, reportText, resetGivenNotes, withReports } from './compte-rendu'
import { lessonGap, lessonReminder } from './lecon'
import { loadMessageRule } from './regle-message'
import { MAC_BASES, oldTestsGap } from './vieux-tests'
import { wakeWordOf } from './reveil-cloud'
import { asleepIn, namedIds, touchedIds, withTouches } from './endormies'
import type { Touches } from './endormies'
import { checkAsk, checkPrompt, checkReminder, checkTaskId, fireAt, newChecks } from './controle-a-date'
import type { Proposal } from './cloture'
import { catchUpText, clickedSentStatus, reopenAskText, sentByClickNote, sentNext, withSentStatus } from './envoi'
import {
  PALETTES,
  veiled,
  axisColor,
  brandLanesIcon,
  brandMarkIcon,
  brandStationsIcon,
  barIcon,
  axisPillIcon,
  axisTint,
  pillIcon,
  cornerIcon,
  memo,
  activityFills,
  activityGridIcon,
  resolveTheme,
  appAppearance,
  fullWidth,
  stepIcon,
  stepsBarIcon,
} from './icons'
import type { PillMark, Corner, Palette, ThemeName } from './icons'
import { CLEAR, MIX, RADIUS, SIZE, SPACE, TEXT } from './tokens'
import { roundEdge } from './briques'
import { sameWhen, whenOf, type When } from './frise'
import { clientCardOf, sameCardTitle, withTargetTitle } from './titre'
import { LOST_MAIL_EVERY_MS, LOST_MAIL_KEY, cloudMailHit, heldByMode, lostMailStep, lostMailText, orphanRelays, relayReopen, reopenSeen, transcriptDirOf, transcriptHasMail, undeliveredSend, undeliveredTitle } from './courrier'
import type { LostMail, LostMailProbe } from './courrier'
import {
  CARD_DEADLINE_MS,
  CARD_LATE_WHY,
  cardTargetOf,
  cloudCardBackground,
  missionCardBackground,
  dismissCall,
  panelChoiceIn,
  FRESH_BACKGROUND_MIN,
  proposalIdIn,
  reachableReco,
  CLOUD_OFF_WHY,
  taskCardBackground,
  recoTargetRefusal,
  withFreshBackground,
} from './depart'
import type { Place } from './depart'
import { WORDS_HELD_REASON, isWordsRefusal, launchTurnEnded, launchTurnNext, launchTurnOpen, panelMayAsk, type LaunchMessage, type LaunchTurn } from './tour-accepte'
import { cardAsked, launchAsked, isCodeTask, reservedFor, selfBriefAsk, selfLaunchRemoteText, selfLaunchText, selfLaunchable, type SelfLaunchWaiting } from './depart-seul'
import type { SelfLaunch } from './depart-seul'
import {
  cloudRequested,
  CLOUD_WATCH_EVERY_MS,
  CLOUD_WATCH_KEY,
  MISSION_START_KEY,
  addMissionStart,
  addWatch,
  briefBranchOf,
  dueWatches,
  isResumeBrief,
  advanceBranch,
  lineVerdict,
  priseAnswer,
  refusedTakeText,
  heldLaunchText,
  missionStartList,
  pushedSince,
  remoteHeads,
  startedCardTitles,
  watchList,
  silentStarts,
  silentStartText,
  unclickedCards,
  startedAtCall,
} from './prise-cloud'
import type { CloudWatch, PriseAnswer } from './prise-cloud'
import {
  CLOUD_REMIND_EVERY_MS,
  CLOUD_WAKE_EVERY_MS,
  CLOUD_WAKE_KEY,
  CLOUD_WAKE_PR_FIELDS,
  cadrageMissing,
  cadrageReminder,
  cloudReminders,
  cloudWakeAdopts,
  cloudWakeDue,
  cloudWakes,
  goesToGardienEvent,
  mergedBranches,
  closureAskPrs,
  mergedTalkMaybe,
  mergeRepoPrs,
  readyPrs,
  relayPrompt,
  relayRoot,
  wakeKey,
  wakePrompt,
  wakeStateOf,
} from './reveil-cloud'
import { closedSignalMaybe, closedSignalsDue, isRecentClosed, type ClosedTask } from './reveil-cloud'
import type { CloudWakeState, WakeEvent, WakeRole } from './reveil-cloud'
import { keptMaestro, withKeptMaestro } from './maestro-garde'
import { queuedSessions, restingSessions, sessionStopped, stallNotice, stallSaid, stallText, stalls, STOPPED_MS, toldKept, toldOf, quietCloudPrs, quietSaid, quietText, type QuietCloud, type Stall, type StallNote } from './arret'
import { RefusalCount, refusalText } from './refus'
import { deliveredNews, DELIVERY_EVERY_MS, deliveryRoot, depositArgs, dueMessages, LIVRAISON_FILE, needsRestart, parseLivraison, relayText, reportedPr, type Livraison, type LivraisonMessage } from './livraison'
import { commonGitDir, holdKeys, livePrises, mergeHoldRefusal, mergeOption, parsePrises, PRISES_PR_FILE, prMergeBranches, prMergeTargets, resumeDue, unreadRepo, type BranchMerge, type HoldRole, type MergeTarget, type PrHold } from './prise-pr'
import { MISSION_WAKE_EVERY_MS, MISSION_WAKE_KEY, missionDeparted, missionsDelivered, missionsUndelivered, missionWakeDue, missionWakePrompt, missionWakeStateOf, missionWakes } from './reveil-mission'
import { bashScriptsWritten, bashWrite } from './bash-ecrit'
import { withOutputs } from './livrables'
import type { TypedFields } from './frappe'
import { compactArgs, compactDue, compactFloorAfter, compactLimits, compactThreshold, compactToast } from './compactage'
import type { CompactRole } from './compactage'
import {
  BOX_READ_MAX,
  BOX_TEXT_MAX,
  boxItem,
  boxNotice,
  mainFromGitFile,
  elsewhereNote,
  elsewhereBrief,
  openThere,
  projectAt,
  ownContent,
  ownProjectItems,
  boxText as arrivalText,
  crossProjectSends,
  directoryRoot,
  parseBoxItem,
  keptTitles,
  parseEntry,
  parseMaestroEntry,
  projectKey,
  registrable,
  resolveProject,
  safeName,
  sameEntry,
  unresolvedReminder,
} from './annuaire'
import type { BoxItem, BoxOrigin, ProjectEntry } from './annuaire'
import { bornInLedger, bornInRecord, bornInReplies, bornInSources, bornOfTurn, lineOfId, mergeRecord, onePerTask } from './et-apres'
import type { Born, BornAway } from './et-apres'
import { SHARED_KEY, freshRows, sharedRows } from './releve'
import { atOf, brokenHeld, claimName, OLD_QUIET_MS, leaseState, leaseView, parseState, statePath, stateRoot, stateText, tornState, type StateKind, type StateRead } from './etat'
import { joinMarks, marksOf, noMarks, type MethodMarks } from './marques'
import { PIN_MAX_TRIES, archiveOrder, archivedGardien, archivedGardienText, pinAfter, pinAskText, pinDue, pinnedIn, lotsOverText, lotsPinKey, lotsPinOver, pinsLotsTask, readLotsPin, stayRefusal, unpinHint, type LotsPin, type PinState, type StayRole } from './epingle'
import { closedBar, compactBar, firstBar, guardBar, stuckBar, tryBar, waitBar } from './barre'
import type { Bar } from './barre'
import { TRI_MS, triDrop, triHold, triInText, triSplit, triUndo } from './tri'
import type { TriGesture } from './tri'
import { gardienBandRow, gardienCardRefusal, gardienLateKey, gardienLateOf, gardienOf, gardienRelayKey, gardienRelayText, gardienReminder, readGardienLate, goesToGardien, isGardienSession, maestroOpenFor, relayTarget, wakeRoleOf, withoutGardien } from './gardien'
import { computerVerdict, openControl } from './controle'
import { awaitedAfterTurn, awaitedQuestions, questionLifted, questionsAsked } from './question-seule'
import { RESUME_MARK, readResumePoint, resumeBriefBlock, resumePointKey, resumePointOf, withResumeBlock } from './sommeil'
import type { ResumePoint } from './sommeil'
import type { ControlDeps } from './controle'
import { askedIn, doneOf, GESTURE_KEEP_MS, gesturesOf, joinAsked, leftOf, pullOf, type Gesture } from './gestes'
import { computerReading, parseMachine, readingStale, type ComputerReading, type Machine, type Verdict } from './ordinateur'
import { cloudAllowed, cloudAllowedNow, openSettings, prefsFile, readCloudAllowed, readCompactHere, sessionProject } from './reglages'
import type { SettingsProject } from './reglages'
import {
  archiveIntent,
  CLASSIC_SKIPS_OFF,
  childNoteStale,
  retryOnLock,
  noteSeen,
  freshSeen,
  STORE_SEEN_MS,
  storeJson,
  slimCloudPrs,
  staleTaskKeys,
  ownOptions,
  axisLabel,
  branchGap,
  branchText,
  brandText,
  maestroBarText,
  roadmapHelpText,
  roadmapSubcommand,
  maestroBrandTasks,
  firstLaunch,
  maestroTaskSessions,
  sessionBrand,
  archiveReminder,
  rangementReminder,
  rangementSeen,
  captureReminder,
  ideaOffer,
  ideaReminder,
  studySteps,
  studyStepsReminder,
  reviewAsked,
  reviewLinkGap,
  reviewLinkReminder,
  codeWithoutTests,
  isMethodSkill,
  isSwiftUISkill,
  isDesignSkill,
  isMockupPage,
  mockupPagesOf,
  fileUrl,
  mockupAskText,
  archiveAskText,
  archiveRefusalWhy,
  autoArchiveText,
  awaitsPerson,
  awaitsPersonKey,
  autoArchivedNote,
  finishedOpenSessions,
  tasksWriteDirs,
  mockupHttpUrl,
  mockupServeArgs,
  viewUnseen,
  designReminder,
  designSkills,
  PANEL_SKILL,
  panelSkillNote,
  PANE_ID,
  SETTINGS_SKILL,
  settingsSkillNote,
  methodReminder,
  projectStack,
  reviewNeeds,
  reviewSkillOf,
  isRenderFile,
  fidelityGaps,
  fidelityImage,
  fidelityNoteText,
  fidelityRequired,
  captureConsigneGaps,
  captureConsigneNoteText,
  captureTemplatePath,
  mockupYesReminder,
  uiFilesToMock,
  swiftUIFiles,
  sessionIdIn,
  isLaunchAsk,
  leadKey,
  leadOf,
  leadPrompt,
  pitchOf,
  launchInBox,
  launchBoxRefusal,
  parseEndFiche,
  recapKey,
  pitchBlocks,
  pitchKey,
  docCopyPath,
  ficheDocNames,
  ficheResume,
  parseWorktrees,
  changeZones,
  changesKey,
  heavyTest,
  timingKey,
  timingOf,
  changesMissingNote,
  changesOf,
  mergeZones,
  parseChangeBlock,
  batchAskText,
  batchPlan,
  batchSummary,
  pickToggle,
  caseGesture,
  caseConfirmKeys,
  undoDue,
  UNDO_MS,
  DONE_DAYS_STEP,
  closeRoute,
  isRoutine,
  nextDue,
  rollDaySteps,
  rollRoute,
  routineBrief,
  routineDue,
  checkRoute,
  closeWithParentInTexts,
  editInTexts,
  editRoute,
  fieldEdit,
  withParentDates,
  cachedTitle,
  fallbackTitle,
  shortDate,
  prereqsOf,
  cardTool,
  delegationNote,
  isCodeEdit,
  isPlanLine,
  isPrintRun,
  launchModelOf,
  codeModelOf,
  chargeLaunch,
  judgedCharge,
  MODEL_IDS,
  projectSettings,
  heldByOther,
  forcedWork,
  natureOf,
  runsCode,
  closeVerdict,
  sessionWork,
  taskWork,
  workOf,
  unlockedBy,
  launchable,
  isMother,
  onceBlocks,
  sessionPrefsStartText,
  mockupRuleText,
  type OnceBlock,
  type OwnRemoteOff,
  type PlaceBy,
  archiveContext,
  archiveVerdicts,
  cloudArchiveSessions,
  ledgerTraces,
  unreadPrNote,
  unreadPrOf,
  whyFiches,
  whyKey,
  whyContext,
  maestroAxisNote,
  maestroContext,
  maestroExecReminder,
  handWriteReminder,
  handWritesRoadmap,
  maestroDayContext,
  maestroIntro,
  maestroRelaunchContext,
  welcomeCardShown,
  welcomeFacts,
  welcomeText,
  MAESTRO_MENU,
  hashLabel,
  keyPart,
  attachmentKind,
  fileLinks,
  draftPreview,
  commState,
  unsentRefusal,
  unsentNote,
  isPreviewable,
  PREVIEW,
  isDocumentPath,
  openRefusal,
  openVerdict,
  documentTwins,
  pathCandidates,
  type Reach,
  parseLots,
  thumbSvg,
  briefDocs,
  launchBrief,
  treeContext,
  TREE_MARK,
  withTreeContext,
  FOLDER_MARK,
  folderContext,
  folderPaths,
  withFolderContext,
  launchPrompt,
  namedFiles,
  panelSubmit,
  checkBrief,
  briefPaths,
  reglesNote,
  reglesPath,
  mainCheckout,
  baseName,
  clip,
  parseProjectConfig,
  depotOf,
  isOverdue,
  newProblems,
  parseBilans,
  DEFAULT_BILAN,
  doneIds,
  occurrencesBySrc,
  occurrenceClosedSince,
  missingBilans,
  bilanReminder,
  idProblems,
  taskKey,
  taskLabel,
  heldBySession,
  prefixOf,
  parseRoadmap,
  partialCloseNote,
  saysFinished,
  attendWho,
  parsePerso,
  person,
  personNamed,
  setPerson,
  Person,
  parseTitles,
  addedOpenTasks,
  taskForSessionTitle,
  launchTitleRefusal,
  closeLaterReminder,
  closeReminder,
  leavesProject,
  originSession,
  publishedRelease,
  releaseCommandIds,
  testSessionNote,
  testsUnder,
  testTitle,
  withoutTests,
  sessionName,
  sessionTitleId,
  pickTaskSource,
  taskIdIn,
  discoveredSource,
  sessionTitleKind,
  taskSessionRow,
  sessionRowsOf,
  taskSessionIndex,
  macHeldIds,
  taskTitle,
  reopenOutcome,
  branchesToPrune,
  openBranchesOf,
  parseRefTips,
  parseWorktreeBranches,
  sweepNote,
  sessionTitleIn,
  sessionParentIn,
  sessionModeIn,
  oneTaskStep,
  isMaestroSession,
  maestroProjectTitle,
  maestroSessionIds,
  withSelfRow,
  sessionScanNote,
  maestroTasksNote,
  heavyQueueDir,
  launchPlaces,
  PLACE_IDLE_MS,
  placeIdleMs,
  macLoad,
  liveLine,
  launchGate,
  projectTaken,
  globalQueueOrder,
  targetTitle,
  withoutPlace,
  bareTitle,
  clientTitle,
  liveQueue,
  launchInFlight,
  pauseRunnable,
  queueHeld,
  queueRetained,
  sessionIsMaestro,
  queueMaestroIds,
  heldByNonMaestro,
  orphanTake,
  stuckEntries,
  queueAlertMs,
  openSteps,
  LAUNCH_PENDING_MS,
  PRIO_MARKS_KEY,
  rootOfCwd,
  SESSION_PAUSES_KEY,
  pickYield,
  prioHold,
  prioHolds,
  prioMarksOf,
  queueAtBetween,
  resumeText,
  sessionPausesOf,
  sessionWeight,
  queueHead,
  queueEntryText,
  releasePrompt,
  releaseVia,
  remoteOffAfter,
  remoteOffAllowed,
  remoteOffDue,
  REMOTE_OFF_MAX_TRIES,
  isRemoteControlRefusal,
  cardNotProposed,
  remoteCardWhy,
  sessionRemoteIn,
  typedReleaseText,
  queuedRefusal,
  readHeavyQueue,
  openingView,
  roadmapAxes,
  otherTaskNote,
  problemsText,
  sourceFor,
  titlePrompt,
  todayOf,
  cloudArchiveNote,
  cloudBrandTasks,
  cloudAdopted,
  CLOUD_ADOPT_MS,
  localPrStates,
  cloudFiche,
  cloudSteps,
  cloudSessionIdOf,
  cloudTakePickaxe,
  cloudTakenAt,
  cloudExtraHeads,
  cloudPrShown,
  cloudQuietSince,
  resumedClosed,
  quietSinceText,
  cloudSessionLinkOf,
  cloudBranchOf,
  cloudBriefText,
  planFiles,
  launchLayer,
  archiveRoute,
  cloudGate,
  cloudPlaces,
  proofOf,
  specOfLine,
  cloudDepotRefusal,
  isPlainBranch,
  macResumeRule,
  resumeRefusal,
  takeCloudLine,
  releaseCloudLine,
  controlCloudState,
  retiredMarks,
  cloudLeavesRunning,
  cloudRetiredNow,
  takeMissionLine,
  missionCardPrompt,
  isMissionPrompt,
  missionAskText,
  missionViaClaudeNote,
  missionTakenText,
  MISSION_QUI,
  isPanelOnlyRefusal,
  cloudAskText,
  withCloudLaunch,
  cloudViaClaudeNote,
  MISSIONS_FILE,
  isMissionTask,
  missionBrandTasks,
  missionFiche,
  missionSteps,
  parseMissions,
  judgedReco,
  maestroReco,
  otherRepoIn,
  parseRecoCache,
  parseRecoVerdicts,
  recoCacheText,
  recoJudgePrompt,
  recoKeyOf,
  recosToJudge,
  RECO_CACHE_FILE,
  RECO_JUDGE_BATCH,
  withTargetNote,
  githubRepoOf,
  zoneDrawn,
  zoneKeyOf,
  zoneReload,
  zoneWatch,
  heldFocus,
  DEFAULT_SESSION_PREFS,
  sessionPrefs,
  sessionPrefsShortText,
  sessionPrefsText,
  pendingAskRefusal,
  readReportBlock,
  reportPersonNote,
  personNoteSaid,
  personNotesText,
  contextAfterCompact,
  contextUseOf,
  contextView,
  closedTooSoon,
  archivedChildrenOf,
  archivedOpenText,
  ownLineState,
  selfArchiveRefusal,
  lineOpenRefusal,
  STEP_LIST_MIN_TOOLS,
  stepListReminder,
  deliveries,
  deliveryReminder,
  dropBilanCsv,
  reopenInTexts,
  checkMoveAt,
  CHECK_HOLD_MS,
  CHECK_WAIT_MS,
  abandonBilan,
  doneBilan,
  bilanCsvRow,
  appendBilanCsv,
  isAutoModeRefusal,
  viaClaudeNote,
  AUTO_VIA_CLAUDE,
  autoBypassNote,
  maestroParentOf,
  PROPOSAL_OPTIONS,
  ELSEWHERE_OPTIONS,
  proposalRetryNote,
  proposalElsewhereNote,
  FINDING_LINE_MAX,
  findingLines,
  findingReminder,
  sourceClaimReminder,
  voiceRepeatReminder,
  sourceClaims,
  blockingPlanGaps,
  blockingPlanNote,
  findingsDelta,
  unreadableFindings,
  ledgerFindings,
  maestroProposalText,
  proposalSentNote,
  AGENTS_AGAIN_MS,
  agentsAtWork,
  backgroundWork,
  childWake,
  childWakeText,
  wakesMaestro,
  stoppedState,
  mergeSteps,
  childAlerts,
  childStop,
  relaunchState,
  stepLabel,
  STUCK_MS,
  stepsStamp,
  stateBand,
  resumedAfterClose,
  stepsView,
  childAlertText,
  childrenOf,
  finishedCheck,
  isChildStep,
  liveQuestion,
  maestroSplit,
  BYPASS_MODE,
  withBypassClause,
  bypassCard,
  wantsBypass,
  isModeRefusal,
  forbiddenGit,
  keepsReposApart,
  roadmapCommits,
  roadmapCommitTouches,
  roadmapDiffIds,
  roadmapCommitText,
  queuedCommand,
  guardText,
  todaySections,
  isPriority,
  ownTaskPrio,
  isToRelaunch,
  publishedVersionOf,
  RELOAD_COMMAND,
  reloadOutcome,
  versionNote,
  LOCAL_UPDATE_REQUEST,
  livraisonDeclared,
  localAppVersion,
  STORE_MARKETS,
  updateLocalOutcome,
  mergeChanges,
  newQuestions,
  renderReport,
  reportOf,
  reportReminder,
  roadmapChanges,
  withOpenKids,
  srcDocuments,
  srcFile,
  axisName,
  axisSlug,
  renameAxisInTexts,
  renameAxisRoute,
  withAxisStyle,
  withPersoAxisStyle,
  isCloudSession,
  utf8Length,
  LIST_LIMIT,
  nextListLimit,
  holdWrite,
  unverifyInText,
  verifyInText,
  crossProjectCandidate,
  crossProjectGap,
  crossProjectReminder,
  knownProjects,
  plancheGap,
  plancheReminder,
  CADRAGE_MAX_REFUSALS,
  cadrageBriefOf,
  openPointOf,
  cadrageEcho,
  cadrageRefusal,
  cadrageSaid,
  resumeLotsText,
  rareOf,
  retirePressedFocus,
  LOTS_RULE,
  LOTS_RULE_HEAD,
  oneLotTitle,
  prKey,
} from './parse'
import type {
  Account,
  Brand,
  BrandTask,
  StoredTiming,
  ChangeZone,
  EditField,
  LintRules,
  BatchChange,
  BatchAsk,
  SentByClick,
  BatchStep,
  DoneUndo,
  EditSpec,
  TaskEdit,
  TaskCharge,
  TreeBlock,
  Mode,
  Travail,
  ArchiveSession,
  MaestroAction,
  Welcome,
  ActivityMode,
  WelcomeCardSeen,
  WelcomePill,
  DraftPreview,
  BriefFound,
  Bilan,
  BilanConfig,
  TaskSessionRow,
  StuckEntry,
  SessionPause,
  YieldCandidate,
  QueuedLaunch,
  GlobalQueued,
  MacLoad,
  DoseWhy,
  MissionEntry,
  JudgedReco,
  RecoCache,
  Sessions,
  CloudPr,
  CloudControlInput,
  SessionPrefs,
  Source,
  Task,
  ContextUse,
  FinishedSession,
  ArchivedOpen,
  OwnLineContext,
  CloseKind,
  MaestroProposal,
  BackgroundWork,
  ChildWake,
  MaestroTracked,
  ChildRelaunch,
  ChildRow,
  ChildStatus,
  StepSegment,
  ChildStep,
  FinishedFacts,
  Delivery,
  GitHit,
  Design,
  CheckMove,
  TaskChange,
  Waiting,
  AxisStyle,
  HeavyQueue,
  StoreSeen,
  ViewIcon,
  Worktree,
} from './parse'

/**
 * L'attente du moteur entre deux essais d'une écriture du store (#350) : son horloge, sinon `setTimeout` ;
 * sans l'une ni l'autre, l'essai suivant part aussitôt.
 */
function engineWait($: EngineInterface, ms: number): Promise<void> {
  return new Promise(resolve => {
    try {
      $.clock.after(ms, () => resolve())
      return
    } catch {
      // horloge refusée : on tente la minuterie de l'environnement
    }
    if (typeof setTimeout === 'function') setTimeout(resolve, ms)
    else resolve()
  })
}

export type StoreValue = Parameters<EngineInterface['store']['set']>[1]

/**
 * L'heure des valeurs qui font foi une seconde : la vraie dans l'app ; au banc (`perfBench`), celle des pas de l'horloge
 * simulée. Sans cela, un gel du Mac au milieu d'un test de budget périmait des valeurs et comptait des lectures de trop.
 */
const seenNow = () => (perfBench ? pollTick * TICK_MS : Date.now())

/** Ce que ce module a lu ou écrit de chaque clé du store, et quand (#526). */
const storeSeen: StoreSeen = new Map()

/** Toute lecture du store passe par ici (#526) : la valeur lue fait foi une seconde pour l'écriture qui suit. */
export async function storeGet($: EngineInterface, key: string): Promise<unknown> {
  const value: unknown = await $.store.get(key)
  noteSeen(storeSeen, key, value, seenNow())
  return value
}

/**
 * Une lecture qui peut attendre une seconde (#611) : la valeur vue dans la seconde (lue ou écrite par ce module, `storeSeen`
 * de #526) fait foi, sans aller-retour au moteur. Les lecteurs d'un même dessin et des dessins qui suivent un clic
 * relisaient la même clé chacun (78 lectures des notes d'enfant à l'ouverture de Maestro avec 5 sessions). Une écriture
 * de ce module se lit telle quelle ; celle d'une autre session se voit au plus une seconde plus tard.
 */
export async function storeGetKept($: EngineInterface, key: string): Promise<unknown> {
  const fresh = keptTick.get(key) === pollTick ? freshSeen(storeSeen, key, seenNow()) : undefined
  if (fresh) return fresh.json === undefined ? undefined : JSON.parse(fresh.json)
  const value = await storeGet($, key)
  keptTick.set(key, pollTick)
  return value
}

/**
 * Le pas de la minuterie de chaque lecture gardée : un nouveau pas relit. Dans l'app, un pas dure 3 s et la seconde
 * suffit ; au banc et aux tests, l'horloge simulée avance de 3 s en quelques millisecondes réelles, et sans ce pas
 * ils compteraient moins de lectures que l'app.
 */
const keptTick = new Map<string, number>()

/**
 * La clé est déjà à cette valeur (#526) : la valeur vue dans la seconde, sinon relue. Une relecture en panne ne
 * tranche pas : l'écriture part.
 */
async function storeHolds($: EngineInterface, key: string, json: string | undefined): Promise<boolean> {
  try {
    const fresh = freshSeen(storeSeen, key, seenNow())
    return (fresh ? fresh.json : storeJson(await storeGet($, key))) === json
  } catch {
    return false
  }
}

/**
 * Toute écriture du store passe par ici (#350) : le store est un fichier partagé par les sessions ouvertes,
 * et une écriture refusée parce qu'une autre session tient son verrou se réessaie au lieu d'échouer. Une valeur
 * égale à celle que garde le store ne s'écrit pas (#526) : le moteur réécrirait le fichier entier, sous verrou.
 */
export function storeSet($: EngineInterface, key: string, value: StoreValue): Promise<void> {
  const json = storeJson(value)
  return retryOnLock(async () => {
    if (await storeHolds($, key, json)) return
    await $.store.set(key, value)
    noteSeen(storeSeen, key, value, seenNow())
  }, ms => engineWait($, ms))
}

/** Une clé déjà absente ne se supprime pas (#526) : le moteur prendrait le verrou pour rien. */
export function storeDelete($: EngineInterface, key: string): Promise<void> {
  return retryOnLock(async () => {
    if (await storeHolds($, key, undefined)) return
    await $.store.delete(key)
    noteSeen(storeSeen, key, undefined, seenNow())
  }, ms => engineWait($, ms))
}

/** Le fichier d'un état (RM-817) ; undefined sans HOME : tout reste alors au store. */
export async function stateFile($: EngineInterface, kind: StateKind, key: string): Promise<string | undefined> {
  const home = await homeDir($)
  return home ? statePath(home, kind, key) : undefined
}

/** HOME ne change pas pendant la vie du module : la minuterie ne le redemande pas à chaque pas (RM-847). */
let homeSeen: string | undefined

async function homeDir($: EngineInterface): Promise<string | undefined> {
  if (polling && homeSeen) return homeSeen
  try {
    homeSeen = (await $.env.get('HOME')) || undefined
  } catch {
    return undefined
  }
  return homeSeen
}

/** L'attente avant de relire un état : une horloge du moteur muette ne retient pas la lecture (la minuterie prend le relais). */
function rereadWait($: EngineInterface, ms: number): Promise<unknown> {
  if (typeof setTimeout !== 'function') return engineWait($, ms)
  return Promise.race([engineWait($, ms), new Promise(resolve => setTimeout(resolve, ms * 4))])
}

/** L'état lu dans son fichier ; un texte coupé, lu pendant son écriture (`tornState`), se relit une fois après 50 ms. */
export async function stateRead($: EngineInterface, kind: StateKind, key: string): Promise<StateRead> {
  const path = await stateFile($, kind, key)
  return path ? stateAt($, path, key) : { state: 'absent' }
}

/** `stateRead` d'un chemin déjà calculé : qui l'a demandé ne redemande pas HOME. */
async function stateAt($: EngineInterface, path: string, key: string): Promise<StateRead> {
  const text = await readOr($, path)
  const read = parseState(text, key)
  if (read.state !== 'broken' || !tornState(text ?? '')) return read
  await rereadWait($, 50)
  return parseState(await readOr($, path), key)
}

/** Écrit l'état, sauf si le fichier le dit déjà ; faux sans HOME ou si l'écriture échoue. */
export async function stateWrite($: EngineInterface, kind: StateKind, key: string, value: unknown): Promise<boolean> {
  const path = await stateFile($, kind, key)
  if (!path) return false
  const text = stateText(key, value)
  if ((await readOr($, path)) === text) return true
  try {
    await $.fs.write(path, text)
    return true
  } catch {
    return false
  }
}

/** Les écritures des marques de méthode, l'une après l'autre : aucune ne part d'une lecture dépassée. */
let marking: Promise<void> = Promise.resolve()

/** Les marques de méthode gardées pour une session (RM-732), celle-ci par défaut ; illisibles : vides. */
export async function readMarks($: EngineInterface, id?: string): Promise<MethodMarks> {
  try {
    const read = await stateRead($, 'method-marks', id ?? (await $.session.id()))
    return marksOf(read.state === 'ok' ? read.value : undefined)
  } catch {
    return noMarks()
  }
}

/** Ajoute des marques à celles du fichier : écrit seulement s'il change ; une panne ne bloque rien. */
export function keepMarks($: EngineInterface, marks: MethodMarks): Promise<void> {
  marking = marking.then(async () => {
    try {
      const id = await $.session.id()
      await stateWrite($, 'method-marks', id, joinMarks(await readMarks($, id), marks))
    } catch {
      // session ou fichier illisible : les marques restent en mémoire
    }
  })
  return marking
}

/** Un /clear vide le fichier des marques, s'il y en a un. */
export function clearMarks($: EngineInterface, id?: string): Promise<void> {
  marking = marking.then(async () => {
    try {
      const key = id ?? (await $.session.id())
      if ((await stateRead($, 'method-marks', key)).state !== 'absent') await stateWrite($, 'method-marks', key, noMarks())
    } catch {
      // session ou fichier illisible : rien à vider
    }
  })
  return marking
}

/** La valeur vue de chaque note d'enfant dont le fichier existe ou non (RM-817), gardée comme `storeGetKept`. */
const noteSeenByFile: StoreSeen = new Map()

/**
 * La note d'une session (RM-817) : son fichier, sinon (absent, abîmé) la clé du store qu'écrit une version d'avant.
 * Gardée une seconde et par pas de la minuterie, comme `storeGetKept` ; sans HOME, le store seul.
 */
export async function readChildNote($: EngineInterface, id: string): Promise<unknown> {
  const key = `${CHILD_STATUS_PREFIX}${id}`
  const fresh = keptTick.get(`file:${key}`) === pollTick ? freshSeen(noteSeenByFile, key, seenNow()) : undefined
  if (fresh) return fresh.json === undefined ? undefined : JSON.parse(fresh.json)
  const { home, stamps } = await noteFiles($)
  if (!home) return storeGetKept($, key)
  const path = statePath(home, 'child-status', id)
  const stamp = stamps?.get(path.slice(path.lastIndexOf('/') + 1))
  const kept = noteKept.get(id)
  let value: unknown
  if (stamp !== undefined && kept?.stamp === stamp) value = kept.value
  else {
    // Sans la liste (dossier absent, liste refusée), le fichier se lit comme avant.
    const read: StateRead = stamps && stamp === undefined ? { state: 'absent' } : await stateAt($, path, id)
    if (read.state === 'ok' && stamp !== undefined) noteKept.set(id, { stamp, value: read.value })
    else noteKept.delete(id)
    value = read.state === 'ok' ? read.value : await storedNote($, key)
  }
  keepChildNote(key, value)
  return value
}

/** Chaque note lue, avec la date et la taille qu'avait son fichier : pareilles, elle ne se relit pas (RM-847). */
const noteKept = new Map<string, { stamp: string; value: unknown }>()

/** HOME, et la date et la taille de chaque note par nom de fichier ; sans elles si le dossier ne se liste pas. */
type NoteFiles = { home?: string; stamps?: Map<string, string> }

/** Le dossier des notes listé en un appel, pour toutes les sessions d'un même pas et d'une même seconde (RM-847). */
let noteListing: { tick: number; at: number; files: Promise<NoteFiles> } | undefined

async function noteFiles($: EngineInterface): Promise<NoteFiles> {
  const now = seenNow()
  if (noteListing && noteListing.tick === pollTick && now >= noteListing.at && now - noteListing.at < STORE_SEEN_MS) return noteListing.files
  const listing = {
    tick: pollTick,
    at: now,
    files: (async (): Promise<NoteFiles> => {
      const home = await homeDir($)
      if (!home) return {}
      try {
        const dir = statePath(home, 'child-status', '').replace(/\/[^/]*$/, '')
        return { home, stamps: new Map((await $.fs.list(dir)).filter(f => f.kind === 'file').map(f => [f.name, `${f.mtimeMs}:${f.size}`])) }
      } catch {
        return { home }
      }
    })(),
  }
  noteListing = listing
  const found = await listing.files
  // Une liste en panne ne se garde que le temps d'un pas de la minuterie : un dessin la redemande.
  if (!found.stamps && !polling && noteListing === listing) noteListing = undefined
  return found
}

/** Les clés du store, listées en un appel par pas complet (RM-847) : une session sans note n'y relit pas la sienne à chaque pas. */
let storeKeysSeen: { tick: number; keys: Promise<Set<string> | undefined> } | undefined

/** La note qu'une version d'avant RM-817 garde au store ; la minuterie voit une clé nouvelle au pas complet suivant. */
async function storedNote($: EngineInterface, key: string): Promise<unknown> {
  if (!polling) return storeGetKept($, key)
  if (!storeKeysSeen || pollTick - storeKeysSeen.tick >= POLL_MS / TICK_MS) {
    const keys = (async () => {
      try {
        return new Set(await $.store.keys())
      } catch {
        return undefined
      }
    })()
    storeKeysSeen = { tick: pollTick, keys }
  }
  const keys = await storeKeysSeen.keys
  return keys && !keys.has(key) ? undefined : storeGetKept($, key)
}

function keepChildNote(key: string, value: unknown): void {
  noteSeen(noteSeenByFile, key, value, seenNow())
  keptTick.set(`file:${key}`, pollTick)
}

export const PANE = PANE_ID
export const BAR_HIT = 'bar-hit'
/** La zone de la frise du temps (RM-847). */
export const FRISE_HIT = 'frise-hit'
/** La zone de clic du donut de la durée (#314). */
export const DONUT_HIT = 'donut-hit'
// Les zones de clic des lignes et des boutons dessinés : `press-<empreinte>`, et ce que chaque id déclenche,
// reposé à chaque dessin.
export const PRESS = 'press-'
/** Lignes de texte que couvre la zone de clic d'un bouton dessiné de 32 px. */
export const BUTTON_HIT_ROWS = 2
// Les zones de clic (régions Client) sont réservées à la légende, aux états et aux en-têtes de
// section, au plus ZONE_LIMIT par dessin, toujours les mêmes d'un dessin à l'autre. Monter plus de
// ~30 régions d'un coup (une par tâche, sections dépliées) faisait démonter toutes les régions par
// l'app (« flooded the page with messages », 2026-10-22, deux fois) et figeait le panneau. Les
// tâches et les tiers gardent leurs boutons : le texte se clique.
export const ZONE_LIMIT = 26
/**
 * Les zones muettes des lignes (`row-hit.tsx`, RM-867, lot H), à part de `ZONE_LIMIT` : deux par ligne, pour LINE_CAP
 * lignes. L'app démonte tout au-delà de 400 messages en une seconde ; chacune n'en envoie qu'un ou deux à son montage
 * (son dessin, un second si sa taille bouge), 160 au plus. Au-delà, le bouton reste seul, avec le gris de l'app.
 */
export const ROW_ZONE_LIMIT = 80
/**
 * Lignes de tâches dessinées au plus par dessin, toutes sections ouvertes comprises : au-delà,
 * chaque section dit « Voir les N autres ». Une ligne pèse ~14 éléments et 1 à 3 Svg.
 */
export const ROW_BUDGET = 40
/**
 * Le poids du dessin (#414) : l'app de bureau laisse tomber sans rien dire un arbre trop gros, et le volet
 * reste sur « has not drawn in this pane » (AAFES, 2026-11-10 : 221 Ko s'affichent, 266 Ko non). Le dessin
 * vise `PANE_TARGET_KB` ; au-dessus, il se refait avec moins de lignes (`paneLineCap`), deux fois au plus ;
 * encore au-dessus de `PANE_MAX_KB`, la carte d'erreur le dit. Les Ko sont ceux de `weighTree`.
 */
export const PANE_TARGET_KB = 200
export const PANE_MAX_KB = 240
/** Lignes dessinées au plus, têtes de mères et étapes du jour comprises, avant qu'une bande se replie seule. */
export const LINE_CAP = 40
export const LINE_CAP_MIN = 6
/**
 * Ce que le dessin pèse sans ses lignes, compté un peu bas : la tête, la barre, les têtes de section. Relevé sur la grosse roadmap
 * rangée par jour (RM-874) : 242,4 Ko à 40 lignes, 201,3 à 29, donc 3,7 Ko la ligne et 93 Ko qui ne maigrissent pas.
 */
const PANE_FIXED_KB = 80
/** Le plafond de lignes du dessin refait plus léger : la part fixe sort de la règle de trois, pour qu'un seul allègement suffise. */
export const lighterCap = (cap: number, weight: number): number =>
  Math.max(LINE_CAP_MIN, Math.floor(((cap * (PANE_TARGET_KB - PANE_FIXED_KB)) / (weight - PANE_FIXED_KB)) * 0.9))
/** Le plafond de lignes du dessin en cours, resserré quand un dessin pèse trop ; il repart de `LINE_CAP` quand les filtres changent. */
export let paneLineCap = LINE_CAP
/** Écrit `paneLineCap` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPaneLineCap(v: typeof paneLineCap): typeof paneLineCap {
  return (paneLineCap = v)
}
export let paneCapView = ''
/** Écrit `paneCapView` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPaneCapView(v: typeof paneCapView): typeof paneCapView {
  return (paneCapView = v)
}
/** La section à part des récurrentes d'aujourd'hui, au bas de la liste quand ce jour est choisi (#268). */
export const TODAY_RECURRING = 'jour:Récurrentes qui tombent'
/** Le même budget quand chaque ligne porte sa pastille de département (#156) : un Svg de plus par ligne ; 20, choix de Bertrand (2026-10-31). */
export const ROW_BUDGET_AXIS_PILL = 20
/**
 * La clé d'une zone de clic : lettres, chiffres et tiret seulement. Un nom de section porte des
 * espaces, des accents ou des deux-points, et l'app de bureau a cessé de dessiner le panneau
 * quand ces clés ont rejoint la liste (la barre, à clé simple, se dessinait).
 */
export function pressKey(id: string): string {
  return `${PRESS}${hashLabel(id)}`
}
// Les zones de clic de ce chargement du module : la relance quand leur cadre ne dit pas « prêt ».
export const zones = zoneWatch()
// L'élément du panneau que la personne tient, et ceux qu'un défilement a fait quitter (#154).
export const focusHeld = heldFocus()
// Celui du volet Réglages, à part : ses clés ne sont pas celles du panneau (#767).
export const settingsFocusHeld = heldFocus()
// Les champs du panneau et la frappe en cours : le dessin ne la renvoie pas à l'app (RM-842).
export const typedFields: TypedFields = new Map()
/** Les clés des boutons sans encre d'une ligne (sa case, son titre) sur le bureau, relevées au dessin (#351). */
export const ghostPressKeys = new Set<string>()
// Où se pose chaque masque de coin, en cellules depuis les bords de la Box.
export const CORNERS: [Corner, { top?: number; bottom?: number; left?: number; right?: number }][] = [
  ['tl', { top: 0, left: 0 }],
  ['tr', { top: 0, right: 0 }],
  ['bl', { bottom: 0, left: 0 }],
  ['br', { bottom: 0, right: 0 }],
]
export const pressHandlers = new Map<string, () => void>()
// Ce que dit le détail quand la session est lancée ; il le dessine dans un encart.
export const LAUNCHED = 'Session lancée : elle apparaît dans la barre latérale.'
// Quand l'app n'accepte qu'une proposition : la carte attend le clic de la personne.
export const LAUNCHING = 'Lancement…'
const PROPOSED = 'Session proposée : clique « Start » sur sa carte dans la conversation pour la démarrer.'
// Le segment des faites ; « # » n'entre dans aucun nom d'axe.
export const DONE_SEGMENT = '#faites'
// La largeur demandée à l'ouverture, en colonnes de la police mono de l'app (~7,8 px, estimé) :
// ~450 px (choix de Bertrand, 2026-10-22). Une demande : la largeur que la personne a tirée l'emporte.
const COLUMNS = 58
/** Toutes les 15 s, le dossier de la roadmap se recherche (un projet peut changer de source). */
const POLL_MS = 15_000
/**
 * Le pas de la minuterie : 3 s. À chaque pas, les sessions (liste de l'app et fiche de celle-ci) et
 * l'empreinte des fichiers se relisent (2026-10-27 : avant, toutes les 15 s, sauf 30 à 60 s après un
 * clic ; une session ouverte ailleurs attendait jusqu'à 15 s sa roue). Mesuré : ~230 ms la liste.
 */
export const TICK_MS = 3_000
const BATCH = 30
// Titres de Sonnet : une clé neuve les régénère tous une fois, ceux de Haiku restent ignorés.
// `titles-langue` (#125) : les titres gardent la langue du libellé, les anciens (en français) se refont.
const STORE_KEY = 'titles-langue'
// L'outil de l'app de bureau qui démarre une session à part.
export const START_SESSION_TOOL = 'mcp__ccd_session__start_session'
/** Le message d'une session à une autre : la proposition d'une sous-session part à son Maestro. */
export const SEND_MESSAGE_TOOL = 'mcp__ccd_session_mgmt__send_message'
/** L'arrêt net d'une session (#367) : la pause d'une session cédée à une prioritaire ou mise en pause à la main. */
export const STOP_SESSION_TOOL = 'mcp__ccd_session_mgmt__stop_session'
/** Les propositions gardées pour leur Maestro quand le message direct est refusé (#67). */
const PROPOSALS_KEY = 'lot-proposals'
/** Une proposition gardée plus d'une semaine sans que son Maestro reprenne la main : retirée. */
const PROPOSAL_MAX_MS = 7 * 86_400_000
/** Les outils d'où un enfant tire son état (#84) : sa liste d'étapes, sa question, son récap. */
export const UPDATE_PLAN_TOOL = 'mcp__ccd_turn__update_plan'
export const WRAP_UP_TOOL = 'mcp__ccd_turn__wrap_up' // aussi le texte de la boîte, pour le rappel d'une idée sans ligne (#83)
export const ASK_TOOL = 'AskUserQuestion'
/** Le côté du petit donut de la durée, en px (#314). */
export const DURATION_DONUT = 44
/** La note d'un enfant (`ChildStatus`), une clé par session : deux enfants n'écrasent pas la note l'un de l'autre. */
const CHILD_STATUS_PREFIX = 'child-status:'
/** Les relances faites par un parent : enfant → `lastActivityAt` de l'attente relancée. */
const CHILD_ALERTED_PREFIX = 'child-alerted:'
/** Les sessions où Bertrand a dit « Maestro » : elles coordonnent ce qu'elles lancent (#71). */
const MAESTROS_KEY = 'maestro-sessions'
/** #597 : les sessions Maestro déjà nommées du nom de leur projet (identifiant → date), pour ne les nommer qu'une fois. */
const MAESTRO_NAMED_KEY = 'maestro-named'
/** F339 : la fiche de chaque Maestro, par identifiant du moteur (`maestro-garde.ts`). */
const MAESTRO_SELF_KEY = 'maestro-self'
/** Ce que le hook de la carte d'accueil a vu sur cette machine (#153) : `WelcomeCardSeen`. */
const WELCOME_CARD_KEY = 'welcome-card'
/** Une marque sans nouveau « Maestro » depuis 30 jours tombe. */
const MAESTRO_MARK_MS = 30 * 86_400_000
/** #597 : une session nommée par Maestro s'oublie au bout d'un an (le store ne grossit pas sans fin). */
const MAESTRO_NAMED_MS = 365 * 86_400_000
/** Les efforts que l'outil de lancement accepte ; « hérite » (ou toute autre valeur) n'en passe pas. */
const LAUNCH_EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max'])
/**
 * Le dernier refus du mode auto : la carte posée par le panneau est refusée à chaque fois tant que
 * la session reste en mode auto. Pendant cette fenêtre, le lancement passe droit par Claude, sans
 * deux appels perdus (2026-10-27) ; passé ce délai, le panneau réessaie (le mode a pu changer).
 */
export let autoModeRefusal: { at: number; text: string } | undefined
/** Écrit `autoModeRefusal` depuis un autre module : un import ne s'écrit pas (#646). */
export function setAutoModeRefusal(v: typeof autoModeRefusal): typeof autoModeRefusal {
  return (autoModeRefusal = v)
}
const AUTO_MODE_SKIP_MS = 30 * 60_000
// Celui qui montre un fichier dans le panneau Fichiers.
const SHOW_PANE_TOOL = 'mcp__ccd_view__show_pane'
// Ceux du bouton des maquettes (#306) : le volet navigateur et la disposition.
const PREVIEW_START_TOOL = 'mcp__Claude_Browser__preview_start'
const GET_LAYOUT_TOOL = 'mcp__ccd_view__get_layout'
// Ceux qui lisent la fiche d'une session et la montrent.
export const GET_SESSION_TOOL = 'mcp__ccd_session_mgmt__get_session'
const SET_MODE_TOOL = 'mcp__ccd_session_mgmt__set_session_permission_mode'
const SET_REMOTE_TOOL = 'mcp__ccd_session_mgmt__set_remote_control'
const OPEN_SESSION_TOOL = 'mcp__ccd_window__open_session_in'
export const ARCHIVE_SESSION_TOOL = 'mcp__ccd_session_mgmt__archive_session'
const UNARCHIVE_SESSION_TOOL = 'mcp__ccd_session_mgmt__unarchive_session'
export const SET_PINNED_TOOL = 'mcp__ccd_sidebar__set_pinned'
/** Lignes de tâches faites qui portent les boutons de leur session (2 zones de clic chacune). */
export const SESSION_ROWS = 4
// Celui qui liste les autres sessions de l'app.
export const LIST_SESSIONS_TOOL = 'mcp__ccd_session_mgmt__list_sessions'
const SET_TITLE_TOOL = 'mcp__ccd_session_mgmt__set_session_title'
// Les sessions lancées depuis le panneau, gardées entre les sessions par empreinte du libellé.
const LIVE_KEY = 'live-sessions'
// Une session suivie au plus 7 jours ; sans fiche lisible, 12 heures.
const LIVE_MAX_MS = 7 * 86_400_000
const UNKNOWN_MAX_MS = 12 * 3_600_000

/**
 * L'état qu'un clic change, en une seule valeur : filtres, sections, tâche choisie, lancement.
 * Un clic l'écrit une fois (`setView`). En valeurs séparées, un clic en écrivait jusqu'à cinq, l'une
 * après l'autre, et l'app dessinait deux ou trois fois, la première avec un état à moitié écrit
 * (relevés du 2026-10-23 : l'ancienne vue revenait le temps d'un dessin).
 */
const VIEW: View = {
  axis: 'all',
  // Toutes les tâches (#188) ; un clic sur un filtre le remplace jusqu'à la prochaine ouverture.
  attend: 'all',
  who: 'all',
  moreFilters: false,
  // Pas choisie : la vue Done d'office à 0 tâche ouverte (#202).
  showDone: undefined,
  // `auto` : les ouvertes par sujet, les faites par jour ; un clic sur « Par jour / Par sujet » vaut pour toutes les vues.
  groupBy: 'auto',
  selected: '',
  openGroups: [],
  closedGroups: [],
  moreGroups: [],
  launchNote: '',
  launched: [],
  openNote: '',
  openAt: '',
  conclusionOpen: '',
  cancelAsk: '',
  closeKind: 'abandon',
  cancelNote: '',
}
const viewAtom = atom({ plugin: 'roadmap', key: 'view' } as const, VIEW)
/** Lit `viewAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readViewAtom($: EngineInterface) {
  return read($, viewAtom)
}
const searchAtom = atom({ plugin: 'roadmap', key: 'search' } as const, '')
/** Lit `searchAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readSearchAtom($: EngineInterface) {
  return read($, searchAtom)
}
/** Change `searchAtom` pour un autre module (#646). */
export function updateSearchAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readSearchAtom>>) => Awaited<ReturnType<typeof readSearchAtom>>) {
  return update($, searchAtom, change)
}
/** Au plus tant de résultats de recherche affichés : au-delà, le dessin alourdit le panneau. */
export const SEARCH_MAX = 40
const stampAtom = atom({ plugin: 'roadmap', key: 'stamp' } as const, 0)
/** Lit `stampAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readStampAtom($: EngineInterface) {
  return read($, stampAtom)
}
const titlesVersionAtom = atom({ plugin: 'roadmap', key: 'titlesVersion' } as const, 0)
/** Lit `titlesVersionAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readTitlesVersionAtom($: EngineInterface) {
  return read($, titlesVersionAtom)
}
const titleNoteAtom = atom({ plugin: 'roadmap', key: 'titleNote' } as const, '')
/** Lit `titleNoteAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readTitleNoteAtom($: EngineInterface) {
  return read($, titleNoteAtom)
}
const themeStampAtom = atom({ plugin: 'roadmap', key: 'themeStamp' } as const, 0)
/** Lit `themeStampAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readThemeStampAtom($: EngineInterface) {
  return read($, themeStampAtom)
}
/** Change `themeStampAtom` pour un autre module (#646). */
export function updateThemeStampAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readThemeStampAtom>>) => Awaited<ReturnType<typeof readThemeStampAtom>>) {
  return update($, themeStampAtom, change)
}
const liveVersionAtom = atom({ plugin: 'roadmap', key: 'liveVersion' } as const, 0)
/** Lit `liveVersionAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readLiveVersionAtom($: EngineInterface) {
  return read($, liveVersionAtom)
}
/** Change `liveVersionAtom` pour un autre module (#646). */
export function updateLiveVersionAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readLiveVersionAtom>>) => Awaited<ReturnType<typeof readLiveVersionAtom>>) {
  return update($, liveVersionAtom, change)
}
/** #416 : redessine le panneau sans recharger ses données (l'interrupteur Cloud | Mac, la reco lue). */
const recoStampAtom = atom({ plugin: 'roadmap', key: 'recoStamp' } as const, 0)
/** Lit `recoStampAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readRecoStampAtom($: EngineInterface) {
  return read($, recoStampAtom)
}
const retryAtom = atom({ plugin: 'roadmap', key: 'retry' } as const, 0)
/** Lit `retryAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readRetryAtom($: EngineInterface) {
  return read($, retryAtom)
}
/** Change `retryAtom` pour un autre module (#646). */
export function updateRetryAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readRetryAtom>>) => Awaited<ReturnType<typeof readRetryAtom>>) {
  return update($, retryAtom, change)
}
const zoneGenAtom = atom({ plugin: 'roadmap', key: 'zoneGen' } as const, 0)
/** Lit `zoneGenAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readZoneGenAtom($: EngineInterface) {
  return read($, zoneGenAtom)
}
const checkMoveAtom = atom({ plugin: 'roadmap', key: 'checkMove' } as const, 0)
/** Lit `checkMoveAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readCheckMoveAtom($: EngineInterface) {
  return read($, checkMoveAtom)
}
/** Pourquoi les autres sessions manquent (liste refusée ou illisible) ; vide quand elle se lit. */
const scanNoteAtom = atom({ plugin: 'roadmap', key: 'scanNote' } as const, '')
/** Lit `scanNoteAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readScanNoteAtom($: EngineInterface) {
  return read($, scanNoteAtom)
}
/** Ce que montre la grille de l'accueil (#335) : les faites ou les ajoutées, au choix du bouton ; vaut pour toute la session. */
const welcomeGridAtom = atom({ plugin: 'roadmap', key: 'welcomeGrid' } as const, 'done' as ActivityMode)
/** Lit `welcomeGridAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readWelcomeGridAtom($: EngineInterface) {
  return read($, welcomeGridAtom)
}
const versionNoteAtom = atom({ plugin: 'roadmap', key: 'versionNote' } as const, { state: 'none', text: '', foot: '' } as VersionCheck)
/** Lit `versionNoteAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readVersionNoteAtom($: EngineInterface) {
  return read($, versionNoteAtom)
}
/**
 * Le bloc des réglages de session donné en dernier à la conversation (#116), vide sinon : un bloc qui
 * a changé depuis (#119) se redonne. L'état de session survit au rechargement du module.
 */
const prefsGivenAtom = atom({ plugin: 'roadmap', key: 'prefsGivenText' } as const, '')
/** Lit `prefsGivenAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readPrefsGivenAtom($: EngineInterface) {
  return read($, prefsGivenAtom)
}
/** Change `prefsGivenAtom` pour un autre module (#646). */
export function updatePrefsGivenAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readPrefsGivenAtom>>) => Awaited<ReturnType<typeof readPrefsGivenAtom>>) {
  return update($, prefsGivenAtom, change)
}
/** Les règles fixes données en dernier (#654), JSON `{kind, count}` ; vide : à redonner en entier. */
const rulesGivenAtom = atom({ plugin: 'roadmap', key: 'rulesGiven' } as const, '')
/** Lit `rulesGivenAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readRulesGivenAtom($: EngineInterface) {
  return read($, rulesGivenAtom)
}
/** Change `rulesGivenAtom` pour un autre module (#646). */
export function updateRulesGivenAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readRulesGivenAtom>>) => Awaited<ReturnType<typeof readRulesGivenAtom>>) {
  return update($, rulesGivenAtom, change)
}
/** Les findings donnés à Maestro (#654), JSON des clés ; vide : la liste entière. */
const findingsGivenAtom = atom({ plugin: 'roadmap', key: 'findingsGiven' } as const, '')
/** Lit `findingsGivenAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readFindingsGivenAtom($: EngineInterface) {
  return read($, findingsGivenAtom)
}
/** Change `findingsGivenAtom` pour un autre module (#646). */
export function updateFindingsGivenAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readFindingsGivenAtom>>) => Awaited<ReturnType<typeof readFindingsGivenAtom>>) {
  return update($, findingsGivenAtom, change)
}
/** Les blocs donnés en entier depuis le dernier vidage (#676), JSON `{clé: empreinte}` ; vide : tout se redonne. */
const blocksGivenAtom = atom({ plugin: 'roadmap', key: 'blocksGiven' } as const, '')
/** Les tasks dont une carte a été refusée pour son lieu (RM-860), JSON de clés `<racine>|<id>` : un seul refus par task et par session. */
const placeRefusedAtom = atom({ plugin: 'roadmap', key: 'placeRefused' } as const, '')
/** Un bloc du contexte d'un message, par `step` (`onceClock`, `onceWake`, `onceChildAlert`) : entier à son changement, sinon sa ligne (#676). */
export async function onceGiven($: EngineInterface, step: (raw: string) => { text: string; next: string }): Promise<string> {
  const r = step(await read($, blocksGivenAtom))
  await update($, blocksGivenAtom, () => r.next)
  return r.text
}
/** Un démarrage (#676) : les blocs du contexte d'un message se redonnent entiers. */
export async function forgetBlocks($: EngineInterface): Promise<void> {
  await update($, blocksGivenAtom, () => '')
}
/** Une conversation vidée ou compactée : ce qui se donne en entier se redonne. */
export async function forgetGiven($: EngineInterface): Promise<void> {
  await update($, prefsGivenAtom, () => '')
  await update($, blocksGivenAtom, () => '')
  await update($, rulesGivenAtom, () => '')
  await update($, findingsGivenAtom, () => '')
}
/**
 * Les questions que les boîtes de fin de Maestro ont posées depuis le dernier message de la personne
 * (#133) : un tour réveillé par une session ne les repose pas. L'état de session survit au rechargement.
 */
const pendingAsksAtom = atom({ plugin: 'roadmap', key: 'pendingAsks' } as const, [] as readonly string[])
/** Lit `pendingAsksAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readPendingAsksAtom($: EngineInterface) {
  return read($, pendingAsksAtom)
}
/** Change `pendingAsksAtom` pour un autre module (#646). */
export function updatePendingAsksAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readPendingAsksAtom>>) => Awaited<ReturnType<typeof readPendingAsksAtom>>) {
  return update($, pendingAsksAtom, change)
}
/** Le plancher du compactage au-delà du seuil (#657) : -1 demandé, 0 aucun, sinon le contexte mesuré juste après. */
const compactFloorAtom = atom({ plugin: 'roadmap', key: 'compactFloor' } as const, 0)
/** Le contexte du message précédent, en jetons (#119) : 0 quand rien n'est mesuré depuis le dernier vidage. */
const contextSeenAtom = atom({ plugin: 'roadmap', key: 'contextSeen' } as const, 0)
/** Lit `contextSeenAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readContextSeenAtom($: EngineInterface) {
  return read($, contextSeenAtom)
}
/** Change `contextSeenAtom` pour un autre module (#646). */
export function updateContextSeenAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readContextSeenAtom>>) => Awaited<ReturnType<typeof readContextSeenAtom>>) {
  return update($, contextSeenAtom, change)
}
/** Le contexte de cette session à la fin de son dernier tour (#157), pour la barre de Maestro. */
const bandContextAtom = atom({ plugin: 'roadmap', key: 'bandContext' } as const, null as ContextUse | null)
/** Lit `bandContextAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readBandContextAtom($: EngineInterface) {
  return read($, bandContextAtom)
}
/** Change `bandContextAtom` pour un autre module (#646). */
export function updateBandContextAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readBandContextAtom>>) => Awaited<ReturnType<typeof readBandContextAtom>>) {
  return update($, bandContextAtom, change)
}
/** Les entrées de la file commune bloquées au-delà du seuil (#400), que la relève de Maestro calcule et que sa bande dit. */
const queueAlertAtom = atom({ plugin: 'roadmap', key: 'queueAlert' } as const, [] as readonly StuckEntry[])
/**
 * L'axe que « Maestro <axe> » a posé pour cette session (#239), vide pour tous : le filtre du panneau à
 * chaque ouverture et la portée des briefs de Maestro, jusqu'au prochain « Maestro <axe> » ou « Maestro »
 * seul. Un atome est l'état de la session : deux Maestro sur deux axes ne se gênent pas.
 */
const maestroAxisAtom = atom({ plugin: 'roadmap', key: 'maestroAxis' } as const, '')
/** Lit `maestroAxisAtom` pour un autre module : le moteur ne suit un atome que dans le fichier qui le déclare (#646). */
export function readMaestroAxisAtom($: EngineInterface) {
  return read($, maestroAxisAtom)
}
/** Change `maestroAxisAtom` pour un autre module (#646). */
export function updateMaestroAxisAtom($: EngineInterface, change: (value: Awaited<ReturnType<typeof readMaestroAxisAtom>>) => Awaited<ReturnType<typeof readMaestroAxisAtom>>) {
  return update($, maestroAxisAtom, change)
}

/**
 * Change l'état d'un clic en une écriture : `patch` dit les champs qui changent, d'après l'état
 * courant. Rien ne change vraiment : aucune écriture, donc aucun dessin.
 */
export async function setView($: EngineInterface, patch: (v: View) => Partial<View>): Promise<void> {
  const same = (v: View, p: Partial<View>) =>
    (Object.keys(p) as (keyof View)[]).every(k => JSON.stringify(p[k]) === JSON.stringify(v[k]))
  const current = await read($, viewAtom)
  if (same(current, patch(current))) return
  await update($, viewAtom, v => ({ ...v, ...patch(v) }))
}

/** Un dessin à l'opacité 0,4 : une ligne estompée sous un filtre. */
export const faint = memo((source: string): string => source.replace('<svg ', `<svg opacity="${MIX.faint}" `))

export function axisCount(tasks: Task[], axis: string): number {
  return tasks.filter(t => t.axis === axis).length
}

/** Les réglages du plugin (userConfig), relus à chaque chargement du module. */
export let settings = { me: [] as string[], autoOpen: true, titleModel: 'sonnet', capture: true, theme: 'auto', launchEffort: 'high', launchModel: 'opus', codeModel: 'sonnet', launchBypass: false, pruneBranches: true, launchQueue: true, projectSessions: '3', macSessions: '12', testSlots: '1', idleMinutes: '10', queueAlertMinutes: '30', autoCompact: true, compactAt: '350', compactAtLead: '250', axisPill: false, priorities: false, dateFormat: 'us', account: 'auto' as Account }
/** Écrit `settings` depuis un autre module : un import ne s'écrit pas (#646). */
export function setSettings(v: typeof settings): typeof settings {
  return (settings = v)
}

/** L'identifiant du modèle qui cadre (#327), ou undefined s'il hérite de la session qui lance. */
function launchModelId(): string | undefined {
  const m = launchModelOf(settings.launchModel)
  return m === 'hérite' ? undefined : MODEL_IDS[m]
}

/**
 * Le modèle et l'effort d'une session lancée pour cette tâche (#490) : sa charge, jugée par le modèle sur la tâche
 * entière (#492), sinon lue sur son libellé, les choisit parmi « Modèle qui cadre » et « Modèle qui code », l'effort
 * borné par le réglage « Effort ».
 */
async function taskLaunch($: EngineInterface, source: Source, task: Task): Promise<{ charge: TaskCharge; model?: 'opus' | 'sonnet'; modelId?: string; effort?: string }> {
  await loadRecoCache($, source).catch(() => undefined)
  const { charge } = judgedCharge(task, recoCache.cache)
  const l = chargeLaunch(charge, launchModelOf(settings.launchModel), codeModelOf(settings.codeModel, launchModelOf(settings.launchModel)), LAUNCH_EFFORTS.has(settings.launchEffort) ? settings.launchEffort : 'hérite')
  return { charge, ...l, ...(l.model ? { modelId: MODEL_IDS[l.model] } : {}) }
}

/** L'apparence de l'app de bureau lue en dernier (#417) : son fichier, gardé par sa date et sa taille, et le Mac, relu après MAC_APPEARANCE_MS. */
let appSeen: { stamp: string; mode: string | undefined } | undefined
let macSeen: { at: number; value: ThemeName | undefined } | undefined
const MAC_APPEARANCE_MS = 30_000

/** L'apparence du Mac : `defaults` ne trouve AppleInterfaceStyle qu'en sombre ; undefined s'il ne répond pas. */
async function macAppearance($: EngineInterface): Promise<ThemeName | undefined> {
  const now = await $.clock.now()
  if (macSeen && now - macSeen.at < MAC_APPEARANCE_MS) return macSeen.value
  let value: ThemeName | undefined
  try {
    const run = await $.process.run(['defaults', 'read', '-g', 'AppleInterfaceStyle'])
    // Sans la clé (le Mac en clair), `defaults` sort en erreur.
    value = run.exitCode === 0 && /dark/i.test(run.stdout) ? 'dark' : 'light'
  } catch {
    value = undefined
  }
  macSeen = { at: now, value }
  return value
}

/**
 * L'apparence de l'app de bureau (#417) : le mod ne la reçoit pas, il la tire du `config.json` de
 * l'app (`userThemeMode`), et de celle du Mac quand l'app le suit. Undefined hors de l'app.
 * Ce fichier porte aussi le cache de jetons de l'app : il n'est jamais lu en entier, `plutil` n'en
 * rend que la clé `userThemeMode`.
 */
async function desktopAppearance($: EngineInterface): Promise<ThemeName | undefined> {
  const home = ((await homeDir($)) ?? '').replace(/\/+$/, '')
  if (!home) return undefined
  const path = `${home}/Library/Application Support/Claude/config.json`
  let stamp: string
  try {
    const st = await statOnce($, path)
    stamp = `${st.mtimeMs}:${st.size}`
  } catch {
    return undefined
  }
  if (appSeen?.stamp !== stamp) {
    let mode: string | undefined
    try {
      const run = await $.process.run(['plutil', '-extract', 'userThemeMode', 'raw', '-o', '-', path])
      mode = run.exitCode === 0 ? run.stdout.trim() : undefined
    } catch {
      mode = undefined
    }
    appSeen = { stamp, mode }
  }
  if (!appSeen.mode) return undefined
  return appAppearance(appSeen.mode, undefined) ?? appAppearance(appSeen.mode, await macAppearance($))
}

/**
 * La palette du panneau. Le mod ne reçoit pas l'apparence de l'app : il la lit dans le réglage de
 * l'app de bureau (#417), puis dans le thème de Claude Code, et le réglage « Thème du panneau »
 * l'impose quand les deux mentent.
 */
/**
 * Les gris en voile (RM-847, validés par BBR sur capture le 2026-12-23) : sur le bureau, pour tous. Le terminal ne mêle
 * pas deux couleurs, et rien ne dit que VS Code ou le téléphone le fasse : ils gardent les gris pleins et leurs masques de coin.
 */
export const followsColor = (surface: string): boolean => surface === 'desktop'
export const tinted = (palette: Palette, surface: string): Palette => (followsColor(surface) ? veiled(palette) : palette)
export { roundEdge }

export async function paletteOf($: EngineInterface): Promise<Palette> {
  let configured: unknown
  let app: ThemeName | undefined
  if (settings.theme === 'auto') {
    try {
      app = await desktopAppearance($)
    } catch {
      app = undefined
    }
    try {
      configured = (await $.config.list()).find(row => row.key === 'theme')?.value
    } catch {
      // configuration illisible : le sombre par défaut
    }
  }
  return PALETTES[resolveTheme(settings.theme, configured, app)]
}

/** La place d'une ligne dans l'arbre (#125) : la tête d'un bloc, ou un enfant avec son rang. */
// Une ligne de l'arbre par axe (#168) : la mère (sa flèche dans son carré, son bloc pour
// l'avancement), une fille (son coude), une tâche seule ; leur carré coche, sauf celui de la mère, qui la replie (#198).
export type TreeMark =
  | { kind: 'head'; id: string; open: boolean; ghost: boolean; block: TreeBlock; /** Rien sous elle : pas de flèche (RM-867). */ empty?: boolean }
  | { kind: 'child'; last: boolean; parent?: Task }
  | { kind: 'alone' }

/**
 * La capture des tasks, pour la session : la roadmap telle qu'au début de la session et telle que
 * vue à la dernière écriture, et ce que le tour en cours a modifié. Remise à zéro à chaque
 * rechargement du module, comme ses autres variables.
 */
type Capture = {
  source: Source
  /** Dossiers dont une écriture compte comme du travail sur le projet. */
  roots: string[]
  atStart: string
  seen: { open?: string; done?: string }
  wroteThisTurn: boolean
  gitAtTurn?: string
  /** Les tâches dont l'archivage de la session a déjà été proposé : une fois par tâche. */
  archiveAsked: Set<string>
  /** Les tâches dont le rangement a été rappelé avant l'archivage (#101) : une fois par tâche. */
  rangementAsked: Set<string>
  /** La ligne de rangement du projet vue dans une réponse de la session (#101 ; perdu au rechargement du module). */
  rangeSeen: boolean
  /** HEAD au début du tour : les commits du tour se lisent depuis lui. */
  headAtTurn?: string
  /** Une skill de méthode superpowers lancée dans la session (gardé au fichier des marques, RM-732, comme les suivantes). */
  methodUsed: boolean
  /** `swiftui-pro` lancée dans la session. */
  swiftUIUsed: boolean
  /** Une maquette montrée dans la session (#96). */
  mockupShown: boolean
  /** Une skill de design lancée dans la session (#292). */
  designUsed: boolean
  /** Le dernier `read_me` du visualiseur a chargé le module `mockup` : un widget est une maquette (#292). */
  mockupModule: boolean
  /** La maquette dessinée pendant le tour (une page, ou « un widget de maquette ») ; remise à zéro à chaque tour (#292). */
  mockupDrawn?: string
  /** Le chemin complet de la dernière page de maquettes écrite pendant le tour (#671) ; remis à zéro avec `mockupDrawn`. */
  mockupPage?: string
  /** La dernière maquette dessinée que la personne n'a pas encore validée d'un oui (#322) ; vide sinon. */
  mockupAwaiting?: string
  /** Le rappel du oui déjà donné pour cette maquette (#322) : une fois par maquette dessinée. */
  mockupYesWarned: boolean
  /** Les HEAD dont le rappel de méthode a déjà été donné : une fois par commit. */
  methodAsked: Set<string>
  /** Les skills de relecture (écran, React, base, sécurité) lancées dans la session (#737). */
  reviewUsed: Set<string>
  /** Les skills de relecture déjà rappelées : une fois par skill et par session (#737). */
  reviewAsked: Set<string>
  /** La roadmap au début du tour : une idée à coder n'appelle sa ligne que si elle n'a pas bougé (#83). */
  roadmapAtTurn?: string
  /** Une carte de session posée pendant le tour (`start_session` sans erreur). */
  cardThisTurn: boolean
  /** Le texte de la boîte de fin du tour : récap, question, boutons. */
  boxThisTurn: string
}
export let capture: Capture | undefined

/** Le visualiseur (#292) : son `read_me` dit le module chargé, son widget dessine. */
export const VISUALIZE_README = 'mcp__visualize__read_me'
export const VISUALIZE_WIDGET = 'mcp__visualize__show_widget'

export async function readOr($: EngineInterface, path: string): Promise<string | undefined> {
  try {
    return await $.fs.read(path)
  } catch {
    return undefined
  }
}

/** Le texte gardé de chaque roadmap, avec l'empreinte (date:taille) du `stat` qui l'a précédé (#523). */
const roadmapTexts = new Map<string, { stamp: string; text: string }>()

/**
 * Lit un fichier de roadmap, sans le relire tant que sa date et sa taille n'ont pas bougé (#523). `$.fs.stat`
 * direct, jamais `statOnce` : le `stat` d'un pas de minuterie peut précéder l'écriture de l'outil. Un stat qui
 * ne dit pas la taille lue (fichier changé entre les deux, monde d'essai à taille fixe) fait relire à chaque fois.
 */
async function readKept($: EngineInterface, path: string): Promise<string | undefined> {
  let stamp: string
  let size: number
  try {
    const st = await $.fs.stat(path)
    stamp = `${st.mtimeMs}:${st.size}`
    size = st.size
  } catch {
    roadmapTexts.delete(path)
    return readOr($, path)
  }
  const kept = roadmapTexts.get(path)
  if (kept?.stamp === stamp) return kept.text
  const text = await readOr($, path)
  if (text === undefined) {
    roadmapTexts.delete(path)
    return undefined
  }
  if (utf8Length(text) === size) roadmapTexts.set(path, { stamp, text })
  else roadmapTexts.delete(path)
  return text
}

export async function roadmapNow($: EngineInterface, source: Source): Promise<{ open?: string; done?: string }> {
  const { open, done } = files(source)
  const [openText, doneText] = await Promise.all([readKept($, open), readKept($, done)])
  return { open: openText, done: doneText }
}

export const joined = (r: { open?: string; done?: string }) => `${r.open ?? ''}\u0000${r.done ?? ''}`

export async function startCapture($: EngineInterface, source: Source): Promise<void> {
  const cwd = await $.session.cwd()
  const root = await $.session.root()
  const now = await roadmapNow($, source)
  capture = {
    source,
    roots: [...new Set([cwd, root, mainCheckout(root), source.dir])].map(r => r.replace(/\/+$/, '')),
    atStart: joined(now),
    seen: now,
    wroteThisTurn: false,
    archiveAsked: new Set(),
    rangementAsked: new Set(),
    rangeSeen: false,
    methodUsed: false,
    swiftUIUsed: false,
    mockupShown: false,
    designUsed: false,
    mockupModule: false,
    mockupYesWarned: false,
    methodAsked: new Set(),
    reviewUsed: new Set(),
    reviewAsked: new Set(),
    cardThisTurn: false,
    boxThisTurn: '',
  }
  await loadMarks($, capture)
}

/** Les marques de la capture, sous la forme du fichier. */
function marksFrom(c: Capture): MethodMarks {
  const { methodUsed, swiftUIUsed, mockupShown, designUsed } = c
  return { ...noMarks(), methodUsed, swiftUIUsed, mockupShown, designUsed, reviewUsed: [...c.reviewUsed], reviewAsked: [...c.reviewAsked], methodAsked: [...c.methodAsked] }
}

/** La capture reprend les marques du fichier, en plus de celles posées pendant la lecture (RM-732). */
async function loadMarks($: EngineInterface, c: Capture): Promise<void> {
  await marking
  const kept = await readMarks($)
  c.methodUsed ||= kept.methodUsed
  c.swiftUIUsed ||= kept.swiftUIUsed
  c.mockupShown ||= kept.mockupShown
  c.designUsed ||= kept.designUsed
  for (const s of kept.reviewUsed) c.reviewUsed.add(s)
  for (const s of kept.reviewAsked) c.reviewAsked.add(s)
  for (const h of kept.methodAsked) c.methodAsked.add(h)
}

/** Pose des marques sur la capture ; le fichier ne s'écrit que si quelque chose a changé. */
export async function markCapture($: EngineInterface, change: (c: Capture) => void): Promise<void> {
  const c = capture
  if (!c) return
  const before = JSON.stringify(marksFrom(c))
  change(c)
  const after = marksFrom(c)
  if (JSON.stringify(after) !== before) await keepMarks($, after)
}

const inProject = (c: Capture, path: string) => c.roots.some(r => path === r || path.startsWith(`${r}/`))

/** Les commandes git du dépôt de la session déjà lancées, gardées jusqu'au prochain outil ou à la fin du tour (#523). */
const gitRuns = new Map<string, { at: number; ran: Promise<{ exitCode: number; stdout: string }> }>()
const GIT_KEEP_MS = 30_000

export function forgetGit(): void {
  gitRuns.clear()
}

/** Une commande git, rendue sans la relancer si la même a tourné depuis moins de 30 s sans outil entre deux ; un échec ne se garde pas. */
function gitOnce($: EngineInterface, args: string[], opts?: { timeoutMs: number }): Promise<{ exitCode: number; stdout: string }> {
  const key = args.join('\u0000')
  const kept = gitRuns.get(key)
  if (kept && Date.now() - kept.at < GIT_KEEP_MS) return kept.ran
  const ran = opts ? $.process.run(['git', ...args], opts) : $.process.run(['git', ...args])
  const entry = { at: Date.now(), ran }
  gitRuns.set(key, entry)
  const drop = () => {
    if (gitRuns.get(key) === entry) gitRuns.delete(key)
  }
  ran.then(r => (r.exitCode !== 0 ? drop() : undefined)).catch(drop)
  return ran
}

/** HEAD et fichiers modifiés du dépôt de la session ; hors dépôt git, rien. */
export async function gitState($: EngineInterface): Promise<string | undefined> {
  try {
    const root = await $.session.root()
    const head = await gitOnce($, ['-C', root, 'rev-parse', 'HEAD'])
    if (head.exitCode !== 0) return undefined
    const status = await gitOnce($, ['-C', root, 'status', '--porcelain'])
    return status.exitCode === 0 ? `${head.stdout}${status.stdout}` : undefined
  } catch {
    return undefined
  }
}

/** Le dossier est-il dans un dépôt git ? (« Vérifier » sans code, #76.) */
async function isGitDir($: EngineInterface, dir: string): Promise<boolean> {
  try {
    return (await $.process.run(['git', '-C', dir, 'rev-parse', '--git-dir'])).exitCode === 0
  } catch {
    return false
  }
}

/** HEAD du dépôt de la session ; hors dépôt git, rien. */
export async function gitHead($: EngineInterface): Promise<string | undefined> {
  try {
    const head = await gitOnce($, ['-C', await $.session.root(), 'rev-parse', 'HEAD'])
    return head.exitCode === 0 ? head.stdout.trim() : undefined
  } catch {
    return undefined
  }
}

/**
 * Le rappel de méthode, en fin de tour : le tour a enregistré des commits (les siens, chaîne
 * principale, sans les merges qui apportent le travail des autres) qui touchent du code sans
 * fichier de test, ou la session n'a lancé aucune skill de méthode, ou des fichiers Swift sans
 * `swiftui-pro`. Une fois par HEAD.
 */
async function methodNote($: EngineInterface, c: Capture): Promise<string | undefined> {
  // Sans code (#76, #176) : pas de rappel de méthode de code.
  if (taskWork(c.source) === 'projet') return undefined
  const before = c.headAtTurn
  if (before === undefined) return undefined
  const now = await gitHead($)
  if (now === undefined || now === before || c.methodAsked.has(now)) return undefined
  const log = await gitOnce($, ['-C', await $.session.root(), 'log', '--first-parent', '--no-merges', '--format=', '--name-only', `${before}..${now}`])
  if (log.exitCode !== 0) return undefined
  const files = [...new Set(log.stdout.split('\n').map(l => l.trim()).filter(l => l !== ''))]
  const code = files.some(f => codeWithoutTests([f]) !== undefined)
  // #96 : de l'interface créée ou très modifiée, sans aucune maquette montrée dans la session.
  const unmocked = c.mockupShown ? undefined : await uiToMock($, before, now)
  // #737 : la skill de relecture qui va avec les fichiers, une fois par skill et par session.
  const stack = projectStack(await readOr($, `${await $.session.root()}/package.json`))
  const needs = reviewNeeds(files, stack).filter(n => !c.reviewUsed.has(n.skill) && !c.reviewAsked.has(n.skill))
  if (!code && !unmocked && needs.length === 0) return undefined
  const note = methodReminder(codeWithoutTests(files), code && !c.methodUsed, c.swiftUIUsed ? undefined : swiftUIFiles(files), unmocked, needs)
  if (note) {
    c.methodAsked.add(now)
    for (const n of needs) c.reviewAsked.add(n.skill)
    await keepMarks($, marksFrom(c))
  }
  return note
}

/**
 * Les fichiers de code que le fil principal a édités pendant le tour, et ses appels à un sous-agent (#327) :
 * remis à zéro au début de chaque tour de la session principale.
 */
export let delegation = { files: new Set<string>(), agentCalls: 0 }
/** Écrit `delegation` depuis un autre module : un import ne s'écrit pas (#646). */
export function setDelegation(v: typeof delegation): typeof delegation {
  return (delegation = v)
}

/** Un `plan.md` sous `docs/plans/` change-t-il sur la branche (commité depuis main, ou pas encore) ? */
async function planChanged($: EngineInterface): Promise<boolean> {
  const root = await $.session.root()
  const isPlan = isPlanLine
  const branch = await $.process.run(['git', '-C', root, 'diff', '--name-only', 'main...HEAD'])
  if (branch.exitCode !== 0) throw new Error('git illisible')
  if (branch.stdout.split('\n').some(isPlan)) return true
  const pending = await $.process.run(['git', '-C', root, 'status', '--porcelain'])
  return pending.exitCode === 0 && pending.stdout.split('\n').some(isPlan)
}

/** Le rappel de déléguer (#327) : le tour a codé lui-même après le plan, sans sous-agent. */
async function delegationReminder($: EngineInterface): Promise<string | undefined> {
  if (delegation.files.size < 3 || delegation.agentCalls > 0) return undefined
  const note = (planned: boolean) =>
    delegationNote({ edits: delegation.files.size, agentCalls: delegation.agentCalls, planChanged: planned, codeModel: codeModelOf(settings.codeModel, launchModelOf(settings.launchModel)) })
  return note(await planChanged($))
}

/** Le rappel de design (#292) : une maquette dessinée pendant le tour, aucune skill de design dans la session. */
function designNote(c: Capture): string | undefined {
  if (c.mockupDrawn === undefined || c.designUsed) return undefined
  return designReminder(c.mockupDrawn, designSkills(c.source.design), Array.isArray(c.source.design))
}

/**
 * Le rappel de la planche (#671) : une page de maquettes écrite par le fil principal et un formulaire à choix posé dans
 * le même tour (`reportTurn.choice` : refusé faute de lien par `formGate`, il compte aussi, #756), puis `plancheGap` sur le texte du tour (`turnText`, plus le dernier message) et la page.
 */
async function plancheNote($: EngineInterface, c: Capture, last: string | undefined): Promise<string | undefined> {
  if (c.mockupPage === undefined || !reportTurn.choice) return undefined
  let html: string | undefined
  try {
    html = await $.fs.read(c.mockupPage)
  } catch {
    html = undefined
  }
  const text = [turnText, turnThought, last].filter(t => t !== undefined && t !== '').join('\n\n')
  const gap = plancheGap({ page: c.mockupPage, html, text, asked: reportTurn.choice })
  return gap === undefined ? undefined : plancheReminder(gap)
}

/** Un fichier de code édité par le fil principal (#327), pour le rappel de déléguer. */
export function noteCodeEdit(e: { agentId?: unknown }, path: unknown): void {
  if (e.agentId !== undefined || typeof path !== 'string' || !isCodeEdit(path)) return
  delegation.files.add(path)
}

/** Une maquette dessinée par le fil principal (#292) : une page `maquettes*.html` écrite, ou un widget du module `mockup`. */
export function noteMockupDrawn(e: { agentId?: unknown; file_path?: unknown }): void {
  if (!capture || e.agentId !== undefined) return
  if (isMockupPage(typeof e.file_path === 'string' ? e.file_path : undefined)) {
    capture.mockupDrawn = `\`${baseName(e.file_path as string)}\``
    capture.mockupPage = e.file_path as string
    awaitYes(capture.mockupDrawn)
  }
}

/** Une maquette dessinée (#322) : jusqu'au oui de la personne, un fichier de rendu édité se rappelle, une fois. */
export function awaitYes(what: string): void {
  if (!capture) return
  capture.mockupAwaiting = what
  capture.mockupYesWarned = false
}

/** Un fichier de rendu édité par le fil principal sans oui depuis la dernière maquette (#322) : le rappel, au tour même. */
export function yesNote(e: { agentId?: unknown; file_path?: unknown }, ran: ToolCallResult): ToolCallResult {
  const c = capture
  if (!c || e.agentId !== undefined || c.mockupAwaiting === undefined || c.mockupYesWarned) return ran
  if (ran.deny !== undefined || ran.isError === true || !isRenderFile(typeof e.file_path === 'string' ? e.file_path : undefined)) return ran
  c.mockupYesWarned = true
  return { ...ran, context: [...(ran.context ?? []), mockupYesReminder(`\`${baseName(e.file_path as string)}\``, c.mockupAwaiting)] }
}

/** Les fichiers d'interface créés ou très modifiés par les commits du tour (#96). */
async function uiToMock($: EngineInterface, before: string, now: string): Promise<string[] | undefined> {
  const stat = await gitOnce($, ['-C', await $.session.root(), 'log', '--first-parent', '--no-merges', '--numstat', '--summary', '--format=', `${before}..${now}`])
  return stat.exitCode === 0 ? uiFilesToMock(stat.stdout) : undefined
}

/** Le rappel de roadmap de fin de tour : bilan manquant, archivage, ou task non inscrite ; rien sinon. */
async function roadmapBlock($: EngineInterface, c: Capture): Promise<string | undefined> {
  const now = await roadmapNow($, c.source)
  if (joined(now) !== c.atStart) {
    // La roadmap a bougé : une task cochée pendant la session sans son bilan ne passe pas.
    const atStartDone = c.atStart.split('\u0000')[1] ?? ''
    const bilan = await bilanNote($, c.source, atStartDone, now.done)
    if (bilan) return bilan
    // Bilan en place : la tâche de la session, cochée pendant la session, appelle l'archivage.
    const own = await readOwnSession($)
    const id = sessionTitleId(own.title)
    if (id === undefined || c.archiveAsked.has(id) || !doneIds(now.done).has(id) || doneIds(atStartDone).has(id)) return undefined
    // Un Maestro coche les lignes de ses tâches : le numéro de son titre n'est pas son chantier.
    if (await ownIsMaestro($, own)) return undefined
    // Un projet qui range sa mémoire en fin de sujet (#101) : pas d'archivage avant la ligne de rangement.
    const r = c.source.rangement
    if (r && !c.rangeSeen) {
      if (c.rangementAsked.has(id)) return undefined
      c.rangementAsked.add(id)
      return rangementReminder(id, r)
    }
    // #617 : une session épinglée reste ouverte, l'archivage ne lui est pas rappelé.
    if ((await stayRole($)) !== undefined) return undefined
    c.archiveAsked.add(id)
    return archiveReminder(id, c.source.prefix, sessionWork(c.source))
  }
  const git = c.gitAtTurn === undefined ? undefined : await gitState($)
  const changed = c.wroteThisTurn || (git !== undefined && git !== c.gitAtTurn)
  // Un enfant de Maestro ne touche pas la roadmap : le rappel ne lui ferait écrire qu'une justification (#124).
  return changed && !(await parentIsMaestro($)) ? captureReminder(c.source) : undefined
}

/**
 * Le rappel d'une idée à coder restée sans ligne (#83) : la dernière réponse ou la boîte de fin
 * propose une chose à construire, et ni la roadmap ni une carte de session n'ont bougé pendant le tour.
 */
async function ideaNote($: EngineInterface, c: Capture, last: string | undefined): Promise<string | undefined> {
  if (c.cardThisTurn || c.roadmapAtTurn === undefined) return undefined
  const phrase = ideaOffer(`${last ?? ''}\n\n${c.boxThisTurn}`)
  if (phrase === undefined) return undefined
  if (joined(await roadmapNow($, c.source)) !== c.roadmapAtTurn) return undefined
  // Le parent Maestro mémorisé par le message (prompt.submit, #216) : pas d'appel d'outil en fin de tour.
  return ideaReminder(c.source, phrase, parentMaestro)
}

/** #293 : une réponse qui recommande des étapes, sans carte ni roadmap changée pendant le tour. */
async function studyNote($: EngineInterface, c: Capture, last: string | undefined): Promise<string | undefined> {
  if (c.cardThisTurn || c.roadmapAtTurn === undefined) return undefined
  const steps = studySteps(last ?? '')
  if (steps === undefined) return undefined
  if (joined(await roadmapNow($, c.source)) !== c.roadmapAtTurn) return undefined
  return studyStepsReminder(c.source, steps, parentMaestro)
}

/** Ce que dit une boîte de fin : récap, question, boutons. */
export function boxText(e: unknown, withRecap = true): string {
  const box = e as { recap?: unknown; ask?: unknown; actions?: unknown }
  const actions = Array.isArray(box.actions) ? (box.actions as { label?: unknown; message?: unknown }[]) : []
  const texts = [withRecap ? box.recap : undefined, box.ask, ...actions.flatMap(a => [a?.label, a?.message])]
  return texts.filter((t): t is string => typeof t === 'string').join('\n')
}

/** Ce que dit la boîte de fin du tour, gardé pour le rappel d'une idée sans ligne. */
export function noteBox(e: unknown): void {
  if (capture) capture.boxThisTurn = boxText(e)
}

/**
 * Le compte rendu du tour (#244), quelle que soit la skill qui écrit : les tâches que les écritures
 * de la session ont changées (relues juste avant et juste après chaque outil, #70), les questions de
 * `ROADMAP-questions.json` au début du tour et celles qu'a imprimées `tasks.py write`, le formulaire
 * posé, la boîte déjà refusée, et le compte rendu déjà remis au modèle.
 */
/** `choice` : un formulaire tenté par le fil principal, refusé par `formGate` ou non, pour le rappel de la planche (#671, #756) ; `asked` : posé à Bertrand. */
type ReportTurn = { changes: TaskChange[]; touched: boolean; questionsAtTurn?: string; fromTasks: Waiting[]; asked: boolean; choice: boolean; refused: boolean; given: string }
export const freshReport = (): ReportTurn => ({ changes: [], touched: false, fromTasks: [], asked: false, choice: false, refused: false, given: '' })
export let reportTurn: ReportTurn = freshReport()
/** Écrit `reportTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setReportTurn(v: typeof reportTurn): typeof reportTurn {
  return (reportTurn = v)
}

// #671 : le texte que le modèle principal a écrit depuis le début du tour (le lien de la planche de maquettes).
export let turnText = ''
/** Les phrases du tour que l'app n'a gardées qu'en bloc `thinking` (RM-871, F171) : le lien de la planche s'y lit aussi. */
let turnThought = ''
/** Écrit `turnThought` depuis un autre module (#646). */
export function setTurnThought(v: string): string {
  return (turnThought = v)
}
export function addTurnThought(v: string): void {
  turnThought = [turnThought, v].filter(t => t !== '').join('\n\n').slice(-60_000)
}
/** Écrit `turnText` depuis un autre module : un import ne s'écrit pas (#646). */
export function setTurnText(v: typeof turnText): typeof turnText {
  return (turnText = v)
}

// #710 : le cadrage de départ d'une session de tâche : le brief du premier message, le cadrage dit ou non, les refus faits.
// #712 : `scripts`, les scripts que les commandes Bash de la session ont posés dans /tmp ou le scratchpad, relus s'ils sont lancés.
export let cadrage: { task?: { id: string; open: boolean }; said: boolean; refusals: number; scripts?: Record<string, string> } = { said: false, refusals: 0 }
/** Écrit `cadrage` depuis un autre module : un import ne s'écrit pas (#646). */
export function setCadrage(v: typeof cadrage): typeof cadrage {
  return (cadrage = v)
}

/** Note le brief de tâche du premier message (#710) ; seul le premier brief de la session compte. Rend `e` tel quel. */
export function noteCadrageBrief<E>(e: E): E {
  if (cadrage.task) return e
  const text = (e as { text?: unknown } | undefined)?.text
  const task = cadrageBriefOf(text)
  if (task) setCadrage({ task, said: false, refusals: 0 })
  return e
}

/** Note le cadrage dit par le modèle principal dans une réponse (#710). Rend `e` tel quel. */
export function noteCadrageReply<E>(e: E): E {
  const r = e as { agentId?: unknown; message?: { content?: unknown } } | undefined
  if (cadrage.task && !cadrage.said && r?.agentId === undefined && cadrageSaid(r?.message?.content, cadrage.task.open)) {
    setCadrage({ ...cadrage, said: true })
  }
  return e
}

/**
 * Le garde du premier geste qui écrit (#710) : refus avec le rappel, au plus `CADRAGE_MAX_REFUSALS` fois, jamais pour un sous-agent.
 * #712 : un appel Bash (il porte `command`) n'est retenu que si sa commande écrit dans le projet (`bashWrite`) ; sinon il
 * passe, et les scripts qu'il pose dans /tmp ou le scratchpad sont gardés pour être relus s'ils sont lancés ensuite.
 * Fonction pure, sans aller-retour au moteur : elle vaut telle quelle en cloud (`tools/test_cloud_muet.py`).
 */
export function cadrageGate(e: unknown): { deny: string } | undefined {
  if (fromAgent(e) || !cadrage.task || cadrage.said || cadrage.refusals >= CADRAGE_MAX_REFUSALS) return undefined
  const command = (e as { command?: unknown }).command
  // #714 : la ligne dite par `echo "Cadrage : …"`, la voie du refus quand l'app a reformulé celle du message.
  if (typeof command === 'string' && !cadrage.task.open && cadrageEcho(command)) {
    setCadrage({ ...cadrage, said: true })
    return undefined
  }
  const seen = typeof command === 'string' ? bashWrite(command, cadrage.scripts) : undefined
  if (typeof command === 'string' && seen === undefined) {
    const posed = bashScriptsWritten(command)
    if (Object.keys(posed).length > 0) setCadrage({ ...cadrage, scripts: { ...cadrage.scripts, ...posed } })
    return undefined
  }
  const tries = cadrage.refusals
  setCadrage({ ...cadrage, refusals: tries + 1 })
  return { deny: cadrageRefusal(cadrage.task.open, tries, seen) }
}

export const questionsPath = (source: Source) => files(source).open.replace(/[^/]*$/, 'ROADMAP-questions.json')

/** Le clic sur une carte de tâche écrite (#371) : le panneau s'ouvre, sur la fiche de la tâche (le geste d'un clic sur sa ligne). */
export async function openTaskFiche($: EngineInterface, source: Source, id: string): Promise<void> {
  await paneToFront($, source)
  launchExtra = ''
  await setView($, () => ({ selected: `id:${id}`, launchNote: '', openNote: '', openAt: '', cancelAsk: '', cancelNote: '', editing: '', editOpen: '', editSaved: '', editNote: '', editField: '' }))
}

/** Le compte rendu du tour, ou rien quand le tour n'a écrit ni la roadmap ni une question. */
export async function turnReport($: EngineInterface): Promise<{ markdown: string; waiting: number } | undefined> {
  if (!settings.capture || !capture) return undefined
  const fromFile = reportTurn.touched ? newQuestions(reportTurn.questionsAtTurn, await readOr($, questionsPath(capture.source))) : []
  if (reportTurn.changes.length === 0 && fromFile.length === 0) return undefined
  const waiting = [...reportTurn.fromTasks, ...fromFile.filter(q => !reportTurn.fromTasks.some(w => w.question === q.question))]
  // #245 : une close et sa suite chez un tiers, dites en une ligne ; le tiers se juge par les noms `me` du projet.
  const data = reportOf(reportTurn.changes, waiting, capture.source.me)
  if (data.ajoutees.length + data.mises_a_jour.length + data.t_attendent.length === 0) return undefined
  let now = Date.now()
  try {
    now = await $.clock.now()
  } catch {
    // horloge du moteur illisible : celle du module
  }
  return { markdown: renderReport(data, 'ecrit', todayOf(now)), waiting: data.t_attendent.length }
}

/**
 * Le journal du tour remis avec le résultat d'une écriture (#261), s'il n'a pas déjà été remis tel quel :
 * le modèle l'a avant d'écrire son message, et le rappel de fin de tour ne le relance plus pour un second.
 */
async function reportNote($: EngineInterface): Promise<string | undefined> {
  const report = await turnReport($)
  if (report === undefined || report.markdown === reportTurn.given) return undefined
  reportTurn.given = report.markdown
  return reportReminder(report.markdown)
}

/**
 * Le tour en cours de cette session, pour le bloc de fin de tour (#85) : hors de `Capture`, il vaut
 * dans tout projet, roadmap ou non. Un tour de travail a appelé la boîte de fin ou la liste d'étapes.
 */
export let closingTurn = { work: false, box: '', asked: '', wake: false, maestro: false }
/** Écrit `closingTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setClosingTurn(v: typeof closingTurn): typeof closingTurn {
  return (closingTurn = v)
}
/**
 * La liste d'étapes de cette session telle que l'app la montre (#133) : chez Maestro, une boîte de fin
 * sans question la cocherait toute. Une boîte acceptée la coche ici aussi.
 */
export let ownSteps: ChildStep[] = []
/** Écrit `ownSteps` depuis un autre module : un import ne s'écrit pas (#646). */
export function setOwnSteps(v: typeof ownSteps): typeof ownSteps {
  return (ownSteps = v)
}
/** La boîte qui reposait une question en attente, déjà refusée dans ce tour réveillé (#133) : une fois, jamais deux. */
export let wakeRefused = false
/** Écrit `wakeRefused` depuis un autre module : un import ne s'écrit pas (#646). */
export function setWakeRefused(v: typeof wakeRefused): typeof wakeRefused {
  return (wakeRefused = v)
}

/** Cette session est-elle un Maestro (#133) ? Fiche ou liste illisible : non, rien ne change. */
export async function maestroHere($: EngineInterface): Promise<boolean> {
  try {
    return await ownIsMaestro($, await readOwnSession($))
  } catch {
    return false
  }
}

/**
 * Cette session est un gardien (#528) : titrée « Gardien … » et lancée par une autre session. Rend l'id de son
 * Maestro, sinon rien ; une fiche illisible dit non.
 */
export async function gardienHere($: EngineInterface): Promise<string | undefined> {
  try {
    const own = await readOwnSession($)
    if (!isGardienSession(own.title)) return undefined
    return typeof own.parent === 'string' && own.parent !== '' ? own.parent : undefined
  } catch {
    return undefined
  }
}

/**
 * Cette session est-elle un gardien, à son titre seul, avec ou sans parent sur sa fiche (F216, RM-871) ? Les gardes le
 * demandent ainsi, comme `wakeRoleOf` ; `gardienHere` ne sert plus qu'à nommer son Maestro. Fiche illisible : non.
 */
export async function isGardienHere($: EngineInterface): Promise<boolean> {
  try {
    return isGardienSession((await readOwnSession($)).title)
  } catch {
    return false
  }
}

/** #528, #615 : une carte Gardien vraiment posée par ce chargement ; d'ici là, chaque carte de tâche posée rappelle la sienne. */
export let gardienTold = false
/** Écrit `gardienTold` depuis un autre module : un import ne s'écrit pas (#646). */
export function setGardienTold(v: typeof gardienTold): typeof gardienTold {
  return (gardienTold = v)
}

/** Le rappel de la carte du gardien pour cette carte de tâche, ou rien ; il revient tant qu'aucune carte Gardien n'est posée (#615). */
export async function gardienCardNote($: EngineInterface, cardTitle: string): Promise<string | undefined> {
  const maestro = await maestroHere($)
  if (!maestro) return undefined
  const source = await sourceNow($)
  if (!source) return undefined
  const own = await readOwnSession($)
  const note = gardienReminder({
    maestro,
    code: projectSettings(source).travail !== 'projet',
    cardTitle,
    open: own.id !== undefined && gardienOf((await readListRows($)).rows, own.id, source.match) !== undefined,
    told: gardienTold,
    script: `${$.plugin.root}/skills/maestro/scripts/gardien.py`,
  })
  return note
}

/** Le gardien compare les versions toutes les dix minutes : deux petits fichiers, jamais dans une autre session. */
const GARDIEN_LATE_MS = 10 * 60_000
let gardienLateAt: number | undefined

/** Le gardien note au store qu'il tourne derrière la version de l'app, et l'efface une fois à jour (RM-871). */
export async function noteGardienLate($: EngineInterface): Promise<void> {
  try {
    const own = ownSession ?? (await readOwnSession($))
    if (!own.id || !isGardienSession(own.title)) return
    const now = await $.clock.now()
    if (gardienLateAt !== undefined && now >= gardienLateAt && now - gardienLateAt < GARDIEN_LATE_MS) return
    gardienLateAt = now
    const late = gardienLateOf(await loadSessionVersion($), await appVersion($))
    if (late !== undefined) await storeSet($, gardienLateKey(own.id), late)
    else if ((await storeGet($, gardienLateKey(own.id))) !== undefined) await storeDelete($, gardienLateKey(own.id))
  } catch {
    // fiche, fichier ou store illisible : le contrôle suivant reprend
  }
}

/** Maestro, au message de la personne : le gardien en retard se propose à remplacer, une fois par mise à jour (RM-871). */
export async function gardienRelayNote($: EngineInterface): Promise<string | undefined> {
  try {
    const own = ownSession ?? (await readOwnSession($))
    if (!own.id) return undefined
    const id = gardienOf((await readListRows($)).rows, own.id, (await sourceNow($))?.match)
    if (id === undefined) return undefined
    const late = readGardienLate(await storeGet($, gardienLateKey(id)))
    if (late === undefined || (await storeGet($, gardienRelayKey(id))) === late.to) return undefined
    await storeSet($, gardienRelayKey(id), late.to)
    return gardienRelayText({ id, late, script: `${$.plugin.root}/skills/maestro/scripts/gardien.py` })
  } catch {
    return undefined
  }
}

/**
 * Le gardien neuf archive celui qu'il remplace (RM-871) : l'épingle, que le plugin a posée, part d'abord. Seulement d'un
 * gardien à un autre, noté en retard. Rend vrai si l'épingle est partie : l'archivage refusé la remet.
 */
export async function unpinLateGardien($: EngineInterface, target: unknown): Promise<boolean> {
  try {
    if (typeof target !== 'string' || target === 'self' || !(await isGardienHere($))) return false
    if (readGardienLate(await storeGet($, gardienLateKey(target))) === undefined) return false
    return await setPinned($, target, false)
  } catch {
    return false
  }
}

/**
 * La boîte de fin d'un tour réveillé qui repose une question en attente (#133) : refusée une fois par
 * tour ; une question vraiment nouvelle passe au second envoi.
 */
export async function pendingAsk($: EngineInterface, ask: unknown): Promise<string | undefined> {
  if (!closingTurn.wake || wakeRefused || typeof ask !== 'string' || ask.trim() === '') return undefined
  const pending = await read($, pendingAsksAtom).catch(() => [] as readonly string[])
  if (pending.length === 0) return undefined
  wakeRefused = true
  return pendingAskRefusal(pending)
}

/** La session se dit finie et sa ligne est encore ouverte (#124) : le seul rappel de fin de session qui reste (RM-906). */
async function closingNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  // Un réveil de Maestro n'écrit rien à la personne, sauf un besoin (#133).
  if (!closingTurn.work || closingTurn.wake) return undefined
  const line = await ownLine($).catch(() => undefined)
  return line && closedTooSoon(last, closingTurn.asked, line) ? lineOpenRefusal(line.id, line.file, line.maestro, line.prefix, sessionWork(capture?.source)) : undefined
}

/**
 * Le rappel de clôture partielle d'une session (#245) : elle se dit finie, et sa ligne `#N`, encore
 * ouverte, attend un tiers. Sous Maestro elle la propose, seule elle l'écrit. Sans `attend:`, le tiers que son texte
 * nomme (RM-873) la fait proposer (`proposalEndNote`).
 */
async function partialNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  const c = capture
  if (!c || closingTurn.wake) return undefined
  const title = (await readOwnSession($)).title
  const id = sessionTitleId(title)
  if (id === undefined || sessionTitleKind(title) === 'check') return undefined
  const open = await load($, files(c.source).open, 'ROADMAP.md')
  const task = typeof open === 'string' ? undefined : open.find(t => t.id === id && !t.done)
  if (!task) return undefined
  return partialCloseNote({ id, ...(task.prefix ? { prefix: task.prefix } : {}), attend: task.attend, me: c.source.me, maestro: await parentIsMaestro($), ...(wakeBox.recap !== undefined ? { recap: wakeBox.recap } : {}), ...(last !== undefined ? { answer: last } : {}) })
}

/**
 * La clôture proposée en fin de tour (RM-873, lot C), sans boîte : rien quand la question a été posée, que la boîte a
 * été refusée dans ce tour, ou que la phrase de #245 est déjà dite.
 */
async function proposalEndNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  if (proposalState.refused) return undefined
  const said = { ...(wakeBox.recap !== undefined ? { recap: wakeBox.recap } : {}), ...(last !== undefined ? { answer: last } : {}) }
  if (/cl[ôo]ture partielle propos[ée]e/iu.test(`${said.recap ?? ''}\n${said.answer ?? ''}`)) return undefined
  const own = await proposalTask($)
  if (!own) return undefined
  const p = await proposalFor($, own, said)
  return p ? proposalNote(p, taskLabel(own.id, own.task.prefix), await parentIsMaestro($)) : undefined
}

/**
 * La ligne `#N` de cette session dans la roadmap de la capture (#124), lue à chaque fois : Maestro la
 * coche pendant que l'enfant attend. Aucune sans capture, sans numéro, pour une session de
 * vérification (elle ne porte pas la tâche), ou quand la ligne est dans une autre roadmap.
 */
async function ownLine($: EngineInterface): Promise<OwnLineContext | undefined> {
  const c = capture
  if (!settings.capture || !c) return undefined
  const title = (await readOwnSession($)).title
  const id = sessionTitleId(title)
  if (id === undefined || sessionTitleKind(title) === 'check') return undefined
  const now = await roadmapNow($, c.source)
  const line = ownLineState(id, now.open, now.done)
  if (line.state === 'absent') return undefined
  return { ...line, id, file: files(c.source).open, maestro: await parentIsMaestro($), ...(c.source.prefix ? { prefix: c.source.prefix } : {}) }
}

/**
 * La fiche de fin d'une session (#123) gardée pour la fiche de sa tâche (#144) : dans le store, sous
 * le projet et le numéro que dit le récap (sinon celui du titre de la session), sans purge, pour
 * survivre à l'archivage. Une session de vérification ne remplace pas le récap de celle de travail.
 */
export async function saveEndFiche($: EngineInterface, answer: string | undefined): Promise<void> {
  const c = capture
  if (!settings.capture || !c || !answer) return
  const fiche = parseEndFiche(answer)
  if (!fiche) return
  try {
    const title = (await readOwnSession($)).title
    if (sessionTitleKind(title) === 'check') return
    // Le numéro du récap d'abord : une session qui clôt une autre task dit aussi son récap (RM-906).
    const id = fiche.id ?? sessionTitleId(title)
    if (id === undefined) return
    await storeSet($, recapKey(c.source.name, id), { ...fiche, at: await $.clock.now() })
  } catch {
    // store ou fiche de session illisibles : la fiche de tâche garde son cadre
  }
}

/**
 * Les phrases « Ce qu'on va lancer » d'un message de Claude (#341, C1), gardées sous leur tâche dans le store,
 * comme « Ce qu'on a fait » : un bloc `**Ce qu'on va lancer (#N).** …` par tâche ouverte ou reprise.
 */
export async function savePitches($: EngineInterface, answer: string | undefined): Promise<void> {
  const c = capture
  if (!settings.capture || !c || !answer) return
  const blocks = pitchBlocks(answer)
  if (blocks.length === 0) return
  try {
    const at = await $.clock.now()
    for (const b of blocks) await storeSet($, pitchKey(c.source.name, b.id), { text: b.text, at })
  } catch {
    // store illisible : la fiche garde la mission seule
  }
}

/**
 * Les fiches « why N » d'un message de Claude (#535), gardées sous leur tâche dans le store comme « Ce qu'on va
 * lancer » : l'accroche et les quatre cases du gabarit de #529, avec l'empreinte du libellé de la ligne expliquée,
 * pour que la fiche du panneau la montre sans la redemander. Une tâche inconnue de la roadmap ne garde rien.
 */
export async function saveWhys($: EngineInterface, answer: string | undefined): Promise<void> {
  if (!settings.capture || !capture || !answer) return
  const fiches = whyFiches(answer)
  if (fiches.length === 0) return
  try {
    const data = await brandData($)
    if (!data) return
    const at = await $.clock.now()
    for (const f of fiches) {
      const task = data.tasks.find(t => t.id === f.id)
      if (task) await storeSet($, whyKey(data.source.name, f.id), { hook: f.hook, rows: f.rows, at, line: hashLabel(task.label) })
    }
  } catch {
    // roadmap ou store illisible : la fiche garde son lien « Expliquer cette tâche »
  }
}

/**
 * Les zones du diff de la branche de cette session contre sa base (#269), et ses commits : capture allumée,
 * pour une session qui porte le numéro de sa tâche (pas une vérification). Sans git (le mode Projet, le plus
 * souvent), ou git en échec : rien, comme la ligne Branche de la fiche (`readFocusFacts`).
 */
async function branchZones($: EngineInterface): Promise<{ id: string; key: string; zones: ChangeZone[]; commits: number } | undefined> {
  const c = capture
  if (!settings.capture || !c) return undefined
  const own = await readOwnSession($)
  if (sessionTitleKind(own.title) === 'check') return undefined
  const id = sessionTitleId(own.title)
  if (id === undefined) return undefined
  const root = await $.session.root()
  const base = own.id ? (await childFiche($, own.id)).base : 'main'
  const names = await gitInOnce($, root, 'diff', '--name-only', `${base}...HEAD`)
  if (names.code !== 0) return undefined
  const count = await gitInOnce($, root, 'rev-list', '--count', `${base}..HEAD`)
  return { id, key: changesKey(c.source.name, id), zones: changeZones(names.out.split('\n')), commits: count.code === 0 ? Number(count.out.trim()) || 0 : 0 }
}

/**
 * Le relevé « Ce qui a changé » de la tâche de cette session (#269), gardé à chaque fin de tour : les zones
 * du diff, fondues avec le bloc de la session et les phrases d'avant. Une branche sans diff ni bloc : rien.
 */
export async function saveChanges($: EngineInterface, answer: string | undefined): Promise<void> {
  try {
    const branch = await branchZones($)
    if (!branch) return
    const said = parseChangeBlock(answer ?? '')
    if (branch.zones.length === 0 && !said) return
    const prev = changesOf(await storeGet($, branch.key).catch(() => undefined))
    const zones = mergeZones(branch.zones, said, prev?.zones)
    if (zones.length === 0) return
    // Mêmes zones et mêmes commits que le relevé gardé : rien à écrire (#523).
    if (prev && prev.commits === branch.commits && JSON.stringify(prev.zones) === JSON.stringify(zones)) return
    await storeSet($, branch.key, { zones, commits: branch.commits, at: await $.clock.now() })
  } catch {
    // store ou git illisibles : la fiche garde le relevé d'avant
  }
}

/** La clé du relevé des temps de la tâche de cette session (#314), trouvée une fois : capture allumée, session numérotée, pas une vérification. */
let timingTarget: string | null | undefined
/** La boîte de fin de ce tour laisse une question à BBR (#314) : son attente court jusqu'au tour suivant. */
export let timingAsked = false
/** Écrit `timingAsked` depuis un autre module : un import ne s'écrit pas (#646). */
export function setTimingAsked(v: typeof timingAsked): typeof timingAsked {
  return (timingAsked = v)
}
async function timingKeyHere($: EngineInterface): Promise<string | undefined> {
  if (timingTarget !== undefined) return timingTarget ?? undefined
  const c = capture
  if (!settings.capture || !c) return undefined
  const title = (await readOwnSession($)).title
  const id = sessionTitleId(title)
  if (id === undefined) return undefined
  timingTarget = sessionTitleKind(title) === 'check' ? null : timingKey(c.source.name, id)
  return timingTarget ?? undefined
}

/** L'heure, ou rien quand l'horloge ne répond pas : le relevé des temps (#314) ne doit jamais faire sauter un hook. */
export async function timingNow($: EngineInterface): Promise<number | undefined> {
  try {
    return await $.clock.now()
  } catch {
    return undefined
  }
}

/** Le relevé des temps (#314) passé par un réducteur et regardé ; store ou session illisibles : rien ne change. */
export async function noteTiming($: EngineInterface, step: (t: StoredTiming | undefined, now: number) => StoredTiming | undefined): Promise<void> {
  try {
    const key = await timingKeyHere($)
    if (key === undefined) return
    const next = step(timingOf(await storeGet($, key).catch(() => undefined)), await $.clock.now())
    if (next !== undefined) await storeSet($, key, next)
  } catch {
    // le relevé garde son état d'avant
  }
}

/** Le rappel du bloc « Ce qui a changé » (#269) : prête sans bloc, les zones de sa branche encore sans phrase. */
async function changesNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  if (closingTurn.wake) return undefined
  const branch = await branchZones($)
  if (!branch || branch.zones.length === 0) return undefined
  const prev = changesOf(await storeGet($, branch.key).catch(() => undefined))
  const missing = mergeZones(branch.zones, undefined, prev?.zones).filter(z => !z.why)
  return changesMissingNote({ zones: missing, ...(wakeBox.recap !== undefined ? { recap: wakeBox.recap } : {}), ...(last !== undefined ? { answer: last } : {}) })
}

/**
 * Le rappel de fidélité (#357) : la session se dit prête à fusionner, sa branche (commits et fichiers pas
 * encore commités) code un rendu d'après une maquette, et aucune page `fidelite.html` n'est complète.
 */
async function fidelityNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  const c = capture
  if (closingTurn.wake || !settings.capture || !c || taskWork(c.source) === 'projet') return undefined
  const said = { ...(wakeBox.recap !== undefined ? { recap: wakeBox.recap } : {}), ...(last !== undefined ? { answer: last } : {}) }
  if (childWake(said).kind !== 'ready') return undefined
  const root = await $.session.root()
  const names = await gitInOnce($, root, 'diff', '--name-only', 'main...HEAD')
  if (names.code !== 0) return undefined
  const pending = await gitInOnce($, root, 'status', '--porcelain', '--untracked-files=all')
  const files = [...new Set([
    ...names.out.split('\n'),
    ...(pending.code === 0 ? pending.out.split('\n').map(l => l.slice(3).replace(/^.* -> /, '')) : []),
  ].map(f => f.trim()).filter(f => f !== ''))]
  if (!fidelityRequired(files)) return undefined
  const proofs: string[][] = []
  for (const page of files.filter(f => /(^|\/)fidelite\.html$/.test(f))) {
    const html = await $.fs.read(`${root}/${page}`).catch(() => undefined)
    const image = fidelityImage(html)
    const dir = page.includes('/') ? page.slice(0, page.lastIndexOf('/') + 1) : ''
    const found = image !== undefined && (await $.fs.exists(`${root}/${dir}${image}`).catch(() => false))
    proofs.push(fidelityGaps(html, found))
  }
  return fidelityNoteText({ ...said, files, proofs, script: `${$.plugin.root}/skills/maestro/scripts/fidelite.py` })
}

/** RM-740 : les tests livrés changés sur la branche, à nommer au « prête à fusionner » ; projets à code seulement. */
async function oldTestsNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  if (closingTurn.wake || !settings.capture || !capture || withoutCode() || wakeWordOf(last) !== 'ready') return undefined
  return oldTestsGap($, await $.session.root(), MAC_BASES, [last, wakeBox.recap].join('\n\n'))
}

/** Le projet lu au Mac est-il déclaré sans code ? */
export const withoutCode = (): boolean => !!capture && taskWork(capture.source) === 'projet'

/** Le rappel de la leçon (RM-732) déjà donné : une fois par session. */
let lessonSaid = false

/** Prête à fusionner, un défaut d'outil cité et sa leçon rangée nulle part (hooks/lecon.ts) ; git en échec, rien. */
async function lessonNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  const c = capture
  if (lessonSaid || last === undefined || closingTurn.wake || !settings.capture || !c || taskWork(c.source) === 'projet') return undefined
  const recap = wakeBox.recap
  if (childWake({ ...(recap !== undefined ? { recap } : {}), answer: last }).kind !== 'ready') return undefined
  const root = await $.session.root()
  const names = await gitInOnce($, root, 'diff', '--name-only', 'main...HEAD')
  const pending = await gitInOnce($, root, 'status', '--porcelain', '--untracked-files=all')
  if (names.code !== 0 || pending.code !== 0) return undefined
  const files = [...names.out.split('\n'), ...pending.out.split('\n').map(l => l.slice(3).replace(/^.* -> /, ''))].map(f => f.trim()).filter(f => f !== '')
  const line = c.source.rangement?.ligne
  const phrase = lessonGap({ text: [last, recap ?? ''].join('\n\n'), files, ...(line !== undefined ? { line } : {}) })
  if (phrase === undefined) return undefined
  lessonSaid = true
  return lessonReminder(phrase, line)
}

/**
 * La garde de l'archivage à la boîte de fin (#124) : « Archiver cette session ? » alors que la ligne de
 * la session est encore ouverte. Une boîte sans cette question, ou une roadmap illisible, passe.
 */
export async function openLineAsk($: EngineInterface, ask: unknown): Promise<string | undefined> {
  if (typeof ask !== 'string' || !/archiver cette session/i.test(ask)) return undefined
  try {
    const line = await ownLine($)
    return line?.state === 'open' ? lineOpenRefusal(line.id, line.file, line.maestro, line.prefix, sessionWork(capture?.source)) : undefined
  } catch {
    return undefined
  }
}

/**
 * La clôture proposée (RM-873, lot C). `asked` : les tasks dont la question a été posée à la personne, elle ne revient
 * plus de la session ; `told` : les tiers déjà dits à la session, par la boîte ou la note, une seule fois chacun ;
 * `refused` : la boîte déjà refusée dans ce tour.
 */
const proposalState = { asked: new Set<string>(), told: new Set<string>(), refused: false }
export function resetProposalTurn(): void {
  proposalState.refused = false
}

/** La task ouverte de cette session dans un projet sans code, et son numéro ; rien ailleurs. */
async function proposalTask($: EngineInterface): Promise<{ c: Capture; id: string; task: Task; known: string[] } | undefined> {
  const c = capture
  if (!c || !settings.capture || closingTurn.wake || sessionWork(c.source) !== 'projet') return undefined
  const title = (await readOwnSession($)).title
  const id = sessionTitleId(title)
  if (id === undefined || sessionTitleKind(title) === 'check' || proposalState.asked.has(id)) return undefined
  const [open, done] = await Promise.all([load($, files(c.source).open, 'ROADMAP.md'), load($, files(c.source).done, 'ROADMAP-fait.md')])
  const task = typeof open === 'string' ? undefined : open.find(t => t.id === id && !t.done)
  if (typeof open === 'string' || !task) return undefined
  const known = [...open, ...(typeof done === 'string' ? [] : done)].flatMap(t => (t.attend ? attendWho(t.attend).split(',').map(n => n.trim()) : []))
  return { c, id, task, known }
}

async function proposalFor($: EngineInterface, own: { c: Capture; id: string; task: Task; known: string[] }, said: { recap?: string; answer?: string }): Promise<Proposal | undefined> {
  const { c, id, task, known } = own
  if (!saysFinished(said)) return undefined
  const p = closeProposal({
    id,
    ...(task.prefix ? { prefix: task.prefix } : {}),
    said: `${said.recap ?? ''}\n${said.answer ?? ''}`,
    finished: true,
    ...(task.attend !== undefined ? { attend: task.attend } : {}),
    unsent: (await unsentDeliverables($, c.source, task)).length,
    known,
    me: c.source.me,
  })
  // Reposée telle quelle, ou « personne n'est attendu » : la même personne ne se redit pas.
  const key = `${id}|${p?.third ?? ''}`
  if (p === undefined || proposalState.told.has(key)) return undefined
  proposalState.told.add(key)
  return p
}

/**
 * La boîte de fin d'une session seule qui se dit finie alors qu'un tiers est encore attendu : refusée une fois par
 * personne attendue, avec la question à reposer. Celle qui la porte passe. Lecture en échec : passe.
 */
export async function proposalAsk($: EngineInterface, box: unknown): Promise<string | undefined> {
  try {
    const own = await proposalTask($)
    if (!own) return undefined
    const { ask, recap } = box as { ask?: unknown; recap?: unknown }
    if (typeof ask === 'string' && /\bclore\b[^?]*\bouvrir la suite\b/i.test(ask)) {
      proposalState.asked.add(own.id)
      return undefined
    }
    if (proposalState.refused || typeof recap !== 'string' || (await parentIsMaestro($))) return undefined
    const p = await proposalFor($, own, { recap })
    if (!p) return undefined
    proposalState.refused = true
    return proposalRefusal(p, taskLabel(own.id, own.task.prefix))
  } catch {
    return undefined
  }
}

/**
 * La garde de l'envoi à la boîte de fin (#242) : « Archiver cette session ? » alors qu'un livrable de sa
 * tâche, ouverte ou close, est une communication pas encore partie. Roadmap illisible : passe.
 */
export async function unsentAsk($: EngineInterface, ask: unknown): Promise<string | undefined> {
  const c = capture
  if (typeof ask !== 'string' || !/archiver cette session/i.test(ask) || !settings.capture || !c) return undefined
  try {
    const title = (await readOwnSession($)).title
    const id = sessionTitleId(title)
    if (id === undefined || sessionTitleKind(title) === 'check') return undefined
    const now = await roadmapNow($, c.source)
    const task = [...parseRoadmap(now.done ?? '', 'ROADMAP-fait.md'), ...parseRoadmap(now.open ?? '', 'ROADMAP.md')].find(t => t.id === id)
    if (task === undefined) return undefined
    const unsent = await unsentDeliverables($, c.source, task)
    return unsent.length > 0 ? unsentRefusal(id, unsent, 'archive', task.prefix) : undefined
  } catch {
    return undefined
  }
}

/** Une tâche de la session dont le rangement a été rappelé et dont l'archivage attend encore (#101). */
const rangementWaiting = (c: Capture) => (c.rangeSeen ? undefined : [...c.rangementAsked].find(id => !c.archiveAsked.has(id)))

/**
 * La ligne de rangement du projet dans la réponse ou la boîte de fin du tour (#101). Écrite au
 * deuxième arrêt du tour, à la demande du rappel : l'archivage se propose aussitôt, sans attendre
 * le tour suivant.
 */
function rangementNote(c: Capture | undefined, last: string | undefined, active: boolean): string | undefined {
  const r = c?.source.rangement
  if (!c || !r || c.rangeSeen) return undefined
  const waiting = rangementWaiting(c)
  if (!rangementSeen(`${last ?? ''}\n${closingTurn.box}`, r)) return undefined
  c.rangeSeen = true
  if (!active || waiting === undefined) return undefined
  c.archiveAsked.add(waiting)
  return archiveReminder(waiting, c.source.prefix, sessionWork(c.source))
}

/**
 * La liste d'étapes de la session, pour son rappel (#98, partout depuis #104) : posée une fois (crochet
 * `update_plan` des nouvelles des enfants, #84), et les outils du tour en cours, ceux de la session seule.
 */
export let stepList = { planned: false, tools: 0 }
/** Les lectures de source du tour (#680) : les outils qui ont lu Slack, un email, une plateforme ou un fichier. */
export let sourceTurn = { reads: 0 }
/** Écrit `sourceTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setSourceTurn(v: typeof sourceTurn): typeof sourceTurn {
  return (sourceTurn = v)
}
/** Ce que la voix a dit depuis la fin du dernier tour (RM-871), les 20 derniers bouts : l'appel court à côté des tours. */
export let voiceSaid: readonly string[] = []
/** Écrit `voiceSaid` depuis un autre module. */
export function setVoiceSaid(v: readonly string[]): typeof voiceSaid {
  return (voiceSaid = v.slice(-20))
}
/** Les gestes d'exécution d'un tour de la personne chez Maestro (#250) : redits une fois en fin de tour. */
export let maestroExec: string[] = []
/** Écrit `maestroExec` depuis un autre module : un import ne s'écrit pas (#646). */
export function setMaestroExec(v: typeof maestroExec): typeof maestroExec {
  return (maestroExec = v)
}

/** Le rappel de la skill tasks déjà donné ce tour-ci à un Maestro qui écrit la roadmap à la main (#255). */
export let handWarned = false
/** Écrit `handWarned` depuis un autre module : un import ne s'écrit pas (#646). */
export function setHandWarned(v: typeof handWarned): typeof handWarned {
  return (handWarned = v)
}

/**
 * #255 : Maestro qui écrit ROADMAP.md à la main, hors de `tasks.py`, reçoit le rappel de la skill tasks
 * dans le résultat, une fois par tour ; jamais un refus. Un sous-agent, un appel refusé ou en échec : rien.
 */
export async function handWriteNote($: EngineInterface, e: unknown, tool: string, ran: ToolCallResult): Promise<ToolCallResult> {
  if (handWarned || fromAgent(e) || ran.deny !== undefined || ran.isError === true || !handWritesRoadmap(tool, e)) return ran
  try {
    if (!(await maestroHere($))) return ran
  } catch {
    return ran
  }
  handWarned = true
  return { ...ran, context: [...(ran.context ?? []), handWriteReminder()] }
}

/** Le rappel « Maestro n'exécute pas » (#250), une fois par tour qui a exécuté. */
function maestroExecNote(): string | undefined {
  if (maestroExec.length === 0) return undefined
  const text = maestroExecReminder(maestroExec)
  maestroExec = []
  return text
}
/**
 * Les cartes de session posées pendant le tour (leur « #N ») et le refus déjà donné (#122) : une boîte de
 * fin qui redemande de les lancer est refusée une fois par tour, jamais deux, pour ne pas enfermer le modèle.
 */
export let launchTurn: { cards: string[]; refused: boolean; fromPanel: boolean } = { cards: [], refused: false, fromPanel: false }
/** Écrit `launchTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setLaunchTurn(v: typeof launchTurn): typeof launchTurn {
  return (launchTurn = v)
}
/** Le message du plugin qui lance depuis le panneau (#140) est entré : le tour qu'il ouvre ne laisse aucun rappel. */
export let launchPending = false
/** Écrit `launchPending` depuis un autre module : un import ne s'écrit pas (#646). */
export function setLaunchPending(v: typeof launchPending): typeof launchPending {
  return (launchPending = v)
}
/**
 * Sous sec-default, le rappel de fin de tour attend le message suivant (#140) : `pendingReminder` le
 * garde, `reminderCarried` dit que le message qui ouvre le tour l'a reçu (le tour tient alors le rôle
 * du deuxième arrêt d'un tour, `stop_hook_active`).
 */
export let pendingReminder: string | undefined
/** Écrit `pendingReminder` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPendingReminder(v: typeof pendingReminder): typeof pendingReminder {
  return (pendingReminder = v)
}
export let reminderCarried = false
/** Écrit `reminderCarried` depuis un autre module : un import ne s'écrit pas (#646). */
export function setReminderCarried(v: typeof reminderCarried): typeof reminderCarried {
  return (reminderCarried = v)
}

/** Cette session est un `claude -p` (F411, `isPrintRun`) : un rappel de fin de tour remplacerait sa sortie. */
export let printRun = false
/** Le note au départ de la session, au Mac comme en VM ; l'environnement ne se lit que sans terminal. */
export async function notePrintRun($: EngineInterface, e: unknown): Promise<void> {
  const interactive = (e as { isInteractive?: unknown }).isInteractive
  printRun = interactive === false && isPrintRun(interactive, await $.env.get('CLAUDE_CODE_ENTRYPOINT'), await $.env.get('CLAUDE_CODE_CHILD_SESSION'))
}

/** Le rappel de la liste d'étapes : tour de travail, aucune liste posée dans la session, dans tout projet (#104). */
async function stepListNote($: EngineInterface): Promise<string | undefined> {
  if (printRun || stepList.planned || stepList.tools < STEP_LIST_MIN_TOOLS) return undefined
  // F339 : rechargé, le module ne sait plus qu'une liste est posée ; la conversation, elle, la garde.
  try {
    const rows = await $.session.messages({ last: 400 })
    if (Array.isArray(rows) && rows.some(r => r.toolUses?.some(u => u.tool === UPDATE_PLAN_TOOL))) stepList.planned = true
  } catch {
    // conversation illisible : le rappel reste
  }
  return stepList.planned ? undefined : stepListReminder()
}

/**
 * Les livraisons (#136) dont la liste d'étapes n'a pas encore été renvoyée : une fusion sur main ou une
 * publication les note, un `update_plan` avec sa liste entière les efface, la fin de tour les redit une fois.
 */
export let delivered: { kinds: Delivery['kind'][]; maestro: boolean } = { kinds: [], maestro: false }
/** #761 : la session a fusionné elle-même dans ce tour ; gardé après `deliveryNote`, pour la nouvelle à Maestro. */
export let mergedByMe = false
export function setMergedByMe(v: boolean): boolean {
  return (mergedByMe = v)
}
/** Écrit `delivered` depuis un autre module : un import ne s'écrit pas (#646). */
export function setDelivered(v: typeof delivered): typeof delivered {
  return (delivered = v)
}

/** Les livraisons d'une commande Bash réussie : une fusion dans le dossier principal du dépôt, ou celle d'une PR par GitHub (`gh pr merge`, #428). */
export async function deliveredBy($: EngineInterface, command: unknown): Promise<Delivery['kind'][]> {
  if (typeof command !== 'string' || !/\bmerge\b|release\.py/.test(command)) return []
  const kinds: Delivery['kind'][] = []
  for (const d of deliveries(command, await $.session.cwd(), (await $.env.get('HOME')) ?? '')) {
    if (d.kind === 'publication') {
      kinds.push('publication')
      continue
    }
    if (d.github) {
      kinds.push('fusion')
      continue
    }
    const repo = /[$`]/.test(d.dir) ? undefined : await repoOf($, d.dir)
    if (repo !== undefined && repo.top === repo.main) kinds.push('fusion')
  }
  return kinds
}

/**
 * #366 (retirée par #634) : les #N publiés par ce Maestro ne passent plus en test, mais la variable reste pour
 * `testsUnder` : le panneau montre encore les sessions de test ouvertes (#635 retire cet affichage). Plus rien n'y est ajouté.
 */
let publishedTests: string[] = []

/**
 * Le rappel de clôture d'une publication de Maestro (#634) : la version et les #N ouverts lus dans la sortie de
 * `release.py release` ou `remote` (#410), la session d'origine de chacun ; les tâches se closent à leur publication
 * (`vérifié:non`, `essai:`), sans carte de test. Publication lancée en arrière-plan (pas de sortie) : le rappel de
 * les clore à sa fin. Rien sans #N ouvert.
 */
export async function testAfterRelease($: EngineInterface, command: string, stdout: string): Promise<string | undefined> {
  const pub = publishedRelease(stdout)
  const ids = pub ? pub.ids : releaseCommandIds(command)
  if (ids.length === 0) return undefined
  const source = await sourceNow($)
  if (!source) return undefined
  const open = await load($, files(source).open, 'ROADMAP.md')
  if (typeof open === 'string') return undefined
  const kept = ids.flatMap(id => open.filter(t => t.id === id && !t.done))
  if (kept.length === 0) return undefined
  if (!pub) return closeLaterReminder(kept.map(t => t.id as string), source.prefix)
  const titles = await loadTitles($)
  const rows = (await readListRows($)).rows
  const tasks = kept.map(t => {
    const id = t.id as string
    const origin = originSession(rows, id, source.match)
    return { id, name: t.nom ?? cachedTitle(t, titles) ?? fallbackTitle(t.label), ...(origin ? { origin } : {}), ...(t.prefix ? { prefix: t.prefix } : {}) }
  })
  return closeReminder({ version: pub.version, tasks })
}

/** La consigne d'une session de test (#366), à chaque message de la personne : rien hors d'une session « Tester #N · X.Y.Z ». */
export async function testSessionText($: EngineInterface): Promise<string | undefined> {
  // La fiche déjà lue seulement : un message ne relit pas la fiche de la session (le brief porte les règles d'ici là).
  const own = ownSession
  const test = own ? testTitle(own.title) : undefined
  if (!own || !test) return undefined
  const source = await sourceNow($)
  const origin = source ? originSession((await readListRows($)).rows, test.id, source.match) : undefined
  return testSessionNote({ ...test, ...(origin ? { origin } : {}), ...(own.parent ? { maestro: own.parent } : {}) })
}

/** Le rappel de fin de tour d'une livraison sans liste renvoyée (#136), une seule fois. */
function deliveryNote(): string | undefined {
  if (delivered.kinds.length === 0) return undefined
  const text = deliveryReminder(delivered.kinds, delivered.maestro, true, closingTurn.wake)
  delivered = { kinds: [], maestro: false }
  return text
}

/**
 * Le tour du fil principal, pour le rappel de fin de tour (#116) : son id, si Stop a tourné pendant lui
 * (sinon sec-default l'a sauté), et si son message a reçu le rappel du tour d'avant (#140 ; il tient alors le rôle du
 * deuxième arrêt d'un tour, `stop_hook_active`).
 */
export let stopTurn: { id: string; stopRan: boolean; fromReminder: boolean; background?: unknown; awaits?: string; said?: string } = { id: '', stopRan: false, fromReminder: false }
/** Écrit `stopTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setStopTurn(v: typeof stopTurn): typeof stopTurn {
  return (stopTurn = v)
}

/** Les commandes `run_in_background` du fil principal encore en vol (identifiant → heure de départ), #347. */
export let backgroundShells = new Map<string, number>()
/** Écrit `backgroundShells` depuis un autre module : un import ne s'écrit pas (#646). */
export function setBackgroundShells(v: typeof backgroundShells): typeof backgroundShells {
  return (backgroundShells = v)
}
/** Une commande de fond suivie plus d'une heure est tenue pour finie (sa notification a pu se perdre). */
const BACKGROUND_SHELL_MAX_MS = 3_600_000
/** Le message qui lance le tour est la notification d'une tâche de fond : pas un vrai message (#347). */
export let noticeTurn = false
/** Écrit `noticeTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setNoticeTurn(v: typeof noticeTurn): typeof noticeTurn {
  return (noticeTurn = v)
}

/**
 * Les tours finis sans Stop de ce chargement (#219) : sous sec-default, l'app dit « hook was skipped » pour
 * chaque hook classic enregistré. En Compte Auto, au `CLASSIC_SKIPS_OFF`-ième sans qu'un seul Stop ait tourné,
 * le module passe son option Compte à `team` ; rechargé, il n'enregistre plus ces hooks. Une demande par chargement.
 */
export let classicSkips = { skipped: 0, stopSeen: false, asked: false }
/** Écrit `classicSkips` depuis un autre module : un import ne s'écrit pas (#646). */
export function setClassicSkips(v: typeof classicSkips): typeof classicSkips {
  return (classicSkips = v)
}

/** Un tour du fil principal fini par une réponse : Stop a-t-il tourné ? Le deuxième saut passe le Compte Auto à Team (#219, #223). */
export async function noteClassicSkip($: EngineInterface, stopRan: boolean): Promise<void> {
  if (settings.account !== 'auto' || classicSkips.asked) return
  if (stopRan) {
    classicSkips.stopSeen = true
    return
  }
  classicSkips.skipped += 1
  if (classicSkips.stopSeen || classicSkips.skipped < CLASSIC_SKIPS_OFF) return
  classicSkips.asked = true
  // Deux plugins « roadmap » actifs : la ligne s'appelle `roadmap@<id>.account`, et la clé courte est refusée (#227).
  const name = $.plugin.name
  let keys = [`${name}.account`]
  try {
    keys = ownOptions(await $.config.list(), name).find(o => o.field === 'account')?.keys ?? keys
  } catch {
    // liste illisible : la clé d'un plugin seul
  }
  await noteAccountSwitch($, { keys })
  const outcome: Record<string, string> = {}
  for (const key of keys) {
    try {
      const { deny } = await $.config.set({ key, value: 'team' })
      outcome[key] = deny === undefined ? 'team' : `refusé : ${deny}`
    } catch (err) {
      // option non écrite : les hooks restent, et leurs secours tiennent
      outcome[key] = `refusé : ${err instanceof Error ? err.message : String(err)}`
    }
  }
  await noteAccountSwitch($, { outcome })
}

const ACCOUNT_SWITCH_KEY = 'account-switch'

/**
 * Le sort de la bascule du Compte Auto sur Team (#227), au store, clé `account-switch` : les clés visées, puis ce que le
 * moteur a répondu pour chacune. Une ligne grise restée sur une autre machine se lit dans `~/.claude/plugins/store/roadmap_*.json`.
 */
async function noteAccountSwitch($: EngineInterface, part: Record<string, unknown>): Promise<void> {
  try {
    const stored = await storeGet($, ACCOUNT_SWITCH_KEY)
    const seen = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? stored : {}
    await storeSet($, ACCOUNT_SWITCH_KEY, { ...seen, ...part, at: await $.clock.now(), version: sessionVersion ?? '?' })
  } catch {
    // store illisible, ou module déjà rechargé par l'écriture : la bascule tient sans sa note
  }
}

/** Un rappel calculé, ou rien quand git, le store, la roadmap ou la session sont illisibles. */
const orNothing = (note: () => Promise<string | undefined>): Promise<string | undefined> =>
  Promise.resolve()
    .then(note)
    .catch(() => undefined)

/** Les comptes rendus postés dans ce tour par cette session (RM-906) : lus avant son message par ceux qui le lisaient. */
export let turnReports: string[] = []
/** Le tour d'avant a été interrompu : personne n'a lu ses comptes rendus ni sa fusion, le suivant les garde. */
let unreadTurn = false
export function noteTurnRead(aborted: boolean): void {
  unreadTurn = aborted
}
/** Un tour s'ouvre ; `carried` : son message a porté le rappel du précédent. */
export function openReports(carried: boolean): void {
  if (!unreadTurn) {
    turnReports = []
    mergedByMe = false
  }
  unreadTurn = false
  resetGivenNotes(carried)
}

/** L'état du travail, sans lire le message : dit à la boîte de fin, avant le message (RM-906), sinon en fin de tour. */
async function workNotes($: EngineInterface): Promise<(string | undefined)[]> {
  const c = capture
  if (!settings.capture || !c) return [deliveryNote()]
  return [await orNothing(() => roadmapBlock($, c)), await orNothing(() => methodNote($, c)), designNote(c), datedReminder(), deliveryNote()]
}

/** Ce qui manque à un compte rendu « prête », et ses findings illisibles : dit quand il est posté, sinon en fin de tour. */
async function readyNotes($: EngineInterface, text: string): Promise<(string | undefined)[]> {
  return [
    // Le bloc « Ce qui a changé » (#269) : prête sans lui, les zones de sa branche sans phrase.
    settings.capture && capture ? await orNothing(() => changesNote($, text)) : undefined,
    // La fidélité à la maquette (#357) : prête, un rendu tiré d'une maquette sans sa preuve.
    await orNothing(() => fidelityNote($, text)),
    // Les vieux tests (RM-740) : prête, un test déjà livré et changé que le compte rendu ne nomme pas.
    await orNothing(() => oldTestsNote($, text)),
    // La leçon d'un outil en défaut (RM-732) : prête, sa leçon rangée nulle part.
    await orNothing(() => lessonNote($, text)),
    // Une ligne « finding · » illisible (#641) : la session la réécrit ; pur, dans tout projet.
    findingReminder(unreadableFindings(text)),
  ]
}

/**
 * Un compte rendu vient d'être posté (RM-906) : il est gardé pour les lecteurs de la fin du tour, et ce qui lui manque est
 * rendu, à temps pour le compléter avant le message. Ceux de Maestro et du gardien parlent de la PR d'un autre : rien.
 */
export async function reportPosted($: EngineInterface, tool: string, input: { command?: unknown; body?: unknown }): Promise<string[]> {
  if (!postsReport(tool, input) || closingTurn.maestro || isGardienSession(ownSession?.title ?? '')) return []
  const text = await reportText($, tool, input)
  if (text === undefined) return []
  turnReports.push(text)
  return freshNotes(await readyNotes($, text))
}

/** La boîte de fin acceptée (RM-906) : l'état du travail se dit ici, le message vient après. */
export async function boxNotes($: EngineInterface): Promise<string[]> {
  const notes = await workNotes($)
  const c = capture
  // La boîte propose déjà l'archivage : son rappel n'a plus rien à demander.
  const id = sessionTitleId(ownSession?.title ?? '')
  const asked = c && id !== undefined && archiveIntent(undefined, closingTurn.asked) ? archiveReminder(id, c.source.prefix, sessionWork(c.source)) : undefined
  return freshNotes(notes.filter(n => n === undefined || n !== asked))
}

/**
 * Le rappel de fin de tour, ou rien. Il ne relance jamais le modèle (RM-906) : il attend le message suivant. Ce qu'un
 * outil du tour a déjà dit (`reportPosted`, `boxNotes`) n'y revient pas.
 * `active` : l'arrêt est le deuxième du tour, un autre plugin a relancé Claude ; `blocked` : un autre plugin retient déjà l'arrêt.
 */
export async function endOfTurnBlock($: EngineInterface, last: string | undefined, active: boolean, blocked: boolean): Promise<string | undefined> {
  // Le tour d'un lancement depuis le panneau n'a fait que poser une carte : aucun rappel (#140).
  if (launchTurn.fromPanel) return undefined
  const c = capture
  const ranged = settings.capture ? rangementNote(c, last, (active || stopTurn.fromReminder) && !blocked) : undefined
  if (ranged !== undefined) return ranged
  // Un tour ouvert par un rappel se contrôle aussi : seuls les rappels qu'il a portés ne se redisent pas (`openReports`).
  if (active || blocked) return undefined
  const said = withReports(turnReports, last)
  const notes: (string | undefined)[] = [...(await workNotes($)), ...(await readyNotes($, said))]
  if (settings.capture && c) {
    // #327 : mode Code seulement.
    if (taskWork(c.source) !== 'projet') notes.push(await orNothing(() => delegationReminder($)))
    // #671 : une page de maquettes écrite et un choix demandé dans le même tour, sans lien ou sans versions numérotées.
    notes.push(await orNothing(() => plancheNote($, c, last)))
    // Des étapes recommandées (#293) : leur rappel prend la place de celui d'une idée.
    notes.push(await orNothing(async () => (await studyNote($, c, said)) ?? (await ideaNote($, c, said))))
    // La consigne de capture (#406) : relue au gabarit, hors mode Projet (pas de preuve de fidélité).
    if (taskWork(c.source) !== 'projet') notes.push(captureConsigneNoteText(captureConsigneGaps(last), captureTemplatePath(`${$.plugin.root}/skills/maestro/scripts/fidelite.py`)))
    // Le document à valider (#587) : une demande de lecture sans lien que la personne ouvre d'un clic.
    notes.push(await orNothing(() => reviewNote($, last)))
    // Le finding cross-projet (#670) : signalé sans son prompt à coller pour le Maestro du projet cible.
    notes.push(await orNothing(() => crossProjectNote($, said)))
    // La clôture partielle (#245) : finie, sa ligne attend encore un tiers.
    notes.push(await orNothing(async () => (await partialNote($, said)) ?? (await proposalEndNote($, said))))
  }
  // Un envoi ou un état affirmé sans qu'une source ait été lue dans le tour (#680) ; pur, dans tout projet.
  notes.push(sourceClaimReminder(sourceClaims(last), sourceTurn.reads > 0))
  // Un email ou une réponse annoncés par l'appel vocal et repris sans lecture (RM-871) ; pur, dans tout projet.
  notes.push(voiceRepeatReminder(voiceSaid, last, sourceTurn.reads > 0))
  // Un défaut bloquant sans son plan ni sa ligne pour Maestro (#811) ; pas chez Maestro, qui relaie celui d'une fille.
  const blockingGaps = blockingPlanGaps(said)
  if (blockingGaps.length > 0) notes.push(await orNothing(async () => ((await maestroHere($)) ? undefined : blockingPlanNote(blockingGaps))))
  // La liste d'étapes (#98, #104) : dans tout projet ; après une fusion ou une publication (#136).
  notes.push(await stepListNote($))
  // Maestro qui a exécuté lui-même (#250) : la session fille à la place.
  notes.push(maestroExecNote())
  // Une session qui se dit finie avant sa clôture (#124) : dans tout projet.
  notes.push(await orNothing(() => closingNote($, last)))
  const block = freshNotes(notes, true).join('\n\n')
  return block === '' ? undefined : block
}

/**
 * Le rappel du document à valider (#587) : seulement quand le message demande une lecture. La racine est
 * le dossier de cette session ; sous Maestro, celui de Maestro, où la personne lit, et un chemin relatif
 * (qui viserait le worktree de la sous-session) ne s'y ouvre pas.
 */
async function reviewNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  if (last === undefined || !reviewAsked(last)) return undefined
  const maestro = await maestroHere($)
  const child = !maestro && (await parentIsMaestro($))
  let roots = [await $.session.cwd()]
  if (child) {
    const me = await ownParent($)
    const ran = me ? await sessionRead($, { tool: GET_SESSION_TOOL, session_id: me.parent }) : undefined
    let cwd: unknown
    try {
      cwd = ran && ran.deny === undefined && !ran.isError ? (JSON.parse(ran.text ?? '') as { cwd?: unknown }).cwd : undefined
    } catch {
      cwd = undefined
    }
    roots = typeof cwd === 'string' && cwd !== '' ? [cwd] : []
  }
  const gap = reviewLinkGap(last, { roots, relative: !child })
  return gap === undefined ? undefined : reviewLinkReminder(gap, maestro ? 'maestro' : child ? 'child' : 'solo', sessionWork(capture?.source))
}

/**
 * Le rappel du finding cross-projet (#670) : seulement sur un signal net du message (`crossProjectCandidate`, sans
 * lecture de fichier tant qu'il n'y en a pas), avec les projets connus des réglages de session.
 */
async function crossProjectNote($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  // #683 : un message avec ses blocs de code est envoyé par le plugin ; une cible que l'annuaire ne résout pas se rappelle.
  const sends = crossProjectSends(last)
  if (sends.length > 0) {
    // Le cloud n'a pas l'annuaire : rien n'y part, rien ne s'y rappelle.
    if (await inCloud($)) return undefined
    const root = await directoryDir($)
    const entries = root ? await readDirectory($, root) : []
    const source = await localSource($)
    const own = source ? [{ nom: source.name, dossier: (source.root ?? source.dir).replace(/\/+$/, ''), roadmap: source.dir, sujets: [] }] : []
    // Sans clé courante, le projet de la session se résout comme un autre : rien à envoyer, rien à rappeler.
    const lost = sends.filter(s => resolveProject(s.target, entries) === undefined && resolveProject(s.target, own) === undefined)
    return lost.length === 0 ? undefined : lost.map(s => unresolvedReminder(s.target, entries.map(e => e.nom))).join(' ')
  }
  if (!crossProjectCandidate(last)) return undefined
  let text: string | undefined
  let home = ''
  try {
    const file = await prefsFile($)
    if (file) {
      home = file.home
      text = (await $.fs.exists(file.path)) ? await $.fs.read(file.path) : undefined
    }
  } catch {
    return undefined
  }
  const project = await sessionProject($)
  const root = await directoryDir($).catch(() => undefined)
  const names = [...knownProjects(text, home)]
  for (const e of root ? await readDirectory($, root) : []) if (!names.includes(e.nom)) names.push(e.nom)
  const gap = crossProjectGap(last, { projects: names, ...(project.name === undefined ? {} : { current: project.name }) })
  return gap === undefined ? undefined : crossProjectReminder(gap)
}

type BilanData = { config: BilanConfig; bilans: Map<string, Bilan> }

/**
 * Le bilan de clôture de la roadmap : le journal et les bilans déjà écrits.
 */
async function loadBilan($: EngineInterface, source: Source): Promise<BilanData> {
  const config = DEFAULT_BILAN
  return { config, bilans: parseBilans((await readOr($, `${source.dir}/${config.log}`)) ?? '') }
}

/** Les tasks cochées depuis `before` (texte de ROADMAP-fait.md) qui n'ont pas leur bilan : le rappel, ou rien. */
async function bilanNote($: EngineInterface, source: Source, before: string | undefined, after: string | undefined): Promise<string | undefined> {
  if (after === undefined || after === before) return undefined
  const b = await loadBilan($, source)
  const missing = missingBilans(after, doneIds(before), b.bilans, b.config)
  return missing.length > 0 ? bilanReminder(source, b.config, missing) : undefined
}

/**
 * La source avec `cles`, `requis`, `requisSur` et la nature (RM-833) relus dans `<racine>/.claude/roadmap.json` (#591) ;
 * la source captée au début du tour sinon (pas de racine, fichier absent ou illisible).
 */
async function liveSource($: EngineInterface, source: Source): Promise<Source> {
  if (!source.root) return source
  try {
    const config = `${source.root}/.claude/roadmap.json`
    if (!(await $.fs.exists(config))) return source
    const fresh = parseProjectConfigSafe(await readOr($, config), source.root, { name: source.name, me: source.me })
    return fresh ? { ...source, cles: fresh.cles, requis: fresh.requis, requisSur: fresh.requisSur, nature: fresh.nature, mode: fresh.mode, cloud: fresh.cloud, ...(fresh.prefix ? { prefix: fresh.prefix } : {}) } : source
  } catch {
    return source
  }
}

/**
 * Le contrôle à date (RM-873, lot H). `wanted` : les tasks dont la tâche planifiée est demandée et pas encore vue
 * posée (numéro → son écriture à l'écran) ; `posed` : ce que les appels de tâche planifiée de la session ont nommé.
 */
const datedState = { wanted: new Map<string, string>(), posed: [] as { taskId: string; said: string }[] }

/** Un appel nomme-t-il la task `id` : son numéro dans `taskId`, ou `#id` / `RM-id` dans le titre ou le texte. */
const namesTask = (call: { taskId: string; said: string }, id: string): boolean =>
  new RegExp(`(?<!\\d)${id}(?!\\d)`).test(call.taskId) || new RegExp(`(?:#|\\b[A-Z]{2,4}-)${id}(?!\\d)`).test(call.said)

export function noteScheduled(input: unknown): void {
  const { taskId, title, prompt } = input as Record<string, unknown>
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  const call = { taskId: text(taskId), said: `${text(title)}\n${text(prompt)}` }
  datedState.posed.push(call)
  for (const id of [...datedState.wanted.keys()]) if (namesTask(call, id)) datedState.wanted.delete(id)
}

/** Le rappel de fin de tour, une fois par demande. */
function datedReminder(): string | undefined {
  const refs = [...datedState.wanted.values()]
  datedState.wanted.clear()
  return refs.length > 0 ? checkReminder(refs) : undefined
}

/** Les tâches planifiées à poser pour les contrôles à date que cette écriture ouvre ou redate. */
async function datedCheckNotes($: EngineInterface, source: Source, before: string | undefined, after: string): Promise<string[]> {
  if (sessionWork(source) !== 'projet' || (await inCloud($))) return []
  const { prefix } = projectSettings(source)
  const notes: string[] = []
  for (const { task, day, moved } of newChecks({ before, after, today: todayOf(await $.clock.now()), me: source.me })) {
    const id = task.id as string
    const ref = taskLabel(id, prefix)
    const taskId = checkTaskId(source.name, id)
    const prompt = checkPrompt({ ref, day, root: source.root ?? source.dir, roadmap: files(source).open, taskId })
    if (prompt === undefined) continue
    const [y, m, d] = day.split('-').map(Number) as [number, number, number]
    // Le décalage du jour visé : l'heure d'été peut changer d'ici là.
    notes.push(checkAsk({ ref, day, fireAt: fireAt(day, new Date(y, m - 1, d, 9).getTimezoneOffset()), taskId, prompt, moved }))
    // Posée avant la ligne : rien à rappeler, sauf si sa date vient de changer.
    if (moved || !datedState.posed.some(call => namesTask(call, id))) datedState.wanted.set(id, ref)
  }
  return notes
}

/**
 * Après une écriture : contrôle les lignes de la roadmap qui ont changé depuis la dernière vue.
 * `before`, la roadmap relue juste avant l'outil (juste après un Bash qui ne l'écrit pas, #89) :
 * seules les tâches que lui a ajoutées sont à la session, pas celles qu'une autre session a écrites
 * depuis sa dernière écriture (#70).
 */
async function checkRoadmap($: EngineInterface, c: Capture, before?: { open?: string; done?: string }): Promise<string[]> {
  const now = await roadmapNow($, c.source)
  // Rien n'a bougé depuis la dernière vue : aucun contrôle à refaire (#523).
  if (now.open === c.seen.open && now.done === c.seen.done) return []
  // #591 : les clés et les champs exigés se relisent ici, pas au début du tour : une clé déclarée
  // pendant le tour (ou par une autre session) ne se refuse plus « clé inconnue ».
  const live = await liveSource($, c.source)
  const ids = idProblems(now.open, now.done, live.prefix)
  const notes: string[] = []
  for (const [key, file, done] of [['open', 'ROADMAP.md', false], ['done', 'ROADMAP-fait.md', true]] as const) {
    const after = now[key]
    if (after === undefined || after === c.seen[key]) continue
    const old = new Set((c.seen[key] ?? '').split('\n').map(l => l.replace(/\r$/, '')))
    const { requis, requiredOn, cles, prefix, freeAxes } = projectSettings(live)
    const problems = [...newProblems(c.seen[key], after, done, { requis, requiredOn, cles, freeAxes, ...(prefix ? { prefix } : {}), today: todayOf(Date.now()), closed: doneIds(now.done) }), ...ids[key].filter(p => !old.has(p.text))]
    if (problems.length > 0) notes.push(problemsText(file, problems))
    if (!done) {
      const added = addedOpenTasks((before ?? c.seen).open, after)
      const step = await addedLinesNote($, added)
      if (step) notes.push(step)
      // #171 : une ligne neuve rappelle le fichier des règles, s'il existe ; jamais un refus.
      const regles = reglesPath(c.source)
      const rule = added.length > 0 && (await $.fs.exists(regles).catch(() => false)) ? reglesNote(regles, added) : undefined
      if (rule) notes.push(rule)
      // RM-873 : le contrôle à date que personne ne porterait le jour dit.
      notes.push(...(await datedCheckNotes($, live, (before ?? c.seen).open, after).catch(() => [])))
    }
  }
  const bilan = await bilanNote($, c.source, c.seen.done, now.done)
  if (bilan) notes.push(bilan)
  // #242 : une ligne cochée dont une communication n'est pas partie.
  if (now.done !== undefined && now.done !== c.seen.done) {
    const before = doneIds(c.seen.done)
    for (const t of parseRoadmap(now.done, 'ROADMAP-fait.md')) {
      if (!t.done || t.id === undefined || before.has(t.id)) continue
      const unsent = await unsentDeliverables($, c.source, t).catch(() => [])
      if (unsent.length > 0) notes.push(unsentRefusal(t.id, unsent, 'close', t.prefix))
    }
  }
  // RM-873, lot E : seules les lignes changées par cet outil-ci la réveillent.
  if (now.open !== undefined) await noteTouched($, live, touchedIds(before?.open, now.open))
  // RM-873 : seules les clôtures de cet outil-ci (`before`, relu juste avant lui).
  await noteSentClose($, c.source, before ?? c.seen, now).catch(() => undefined)
  c.seen = now
  return notes
}

/** Les touches qui réveillent une task (RM-873, lot E) : une clé du store par projet, numéro → jour. */
const touchesKey = (source: Source) => `task-touches:${source.dir}`

export async function readTouches($: EngineInterface, source: Source): Promise<Touches> {
  try {
    const was = await storeGetKept($, touchesKey(source))
    return withTouches(was, [], todayOf(await $.clock.now())) ?? (was as Touches | undefined) ?? {}
  } catch {
    // store illisible : les dates de la ligne décident
    return {}
  }
}

/** Garde la touche du jour de ces tasks ; sans code seulement, jamais au cloud. */
export async function noteTouched($: EngineInterface, source: Source, ids: readonly string[]): Promise<void> {
  if (ids.length === 0 || natureOf(source) !== 'projet' || (await inCloud($))) return
  try {
    const next = withTouches(await storeGet($, touchesKey(source)), ids, todayOf(await $.clock.now()))
    if (next) await storeSet($, touchesKey(source), next)
  } catch {
    // store illisible ou verrouillé : la touche est perdue, rien d'autre
  }
}

/** Un message de la personne : la task de la session, et celles qu'il nomme. */
export async function noteSaid($: EngineInterface, text: string): Promise<void> {
  const source = await sourceNow($)
  if (!source || natureOf(source) !== 'projet') return
  const title = (await readOwnSession($)).title
  const own = typeof title === 'string' ? sessionTitleId(title) : undefined
  // Une note de l'app jointe au message n'est pas un mot de la personne.
  const said = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
  await noteTouched($, source, [...(own === undefined ? [] : [own]), ...namedIds(said, projectSettings(source).prefix)])
}

/** La phrase du catch-up quand une task dort : le plugin ne lit pas les emails lui-même. */
async function asleepNote($: EngineInterface, source: Source): Promise<string | undefined> {
  if (natureOf(source) !== 'projet') return undefined
  try {
    const now = await roadmapNow($, source)
    const { prefix } = projectSettings(source)
    const open = parseRoadmap(now.open ?? '', 'ROADMAP.md', prefix).filter(t => !t.done)
    const closed = parseRoadmap(now.done ?? '', 'ROADMAP-fait.md', prefix)
    const asleep = asleepIn(open, { today: todayOf(await $.clock.now()), touches: await readTouches($, source), closed, busy: () => false })
    return asleep.size === 0 ? undefined : 'Des tasks de ce projet sont en sommeil (rien depuis 30 jours) : un email qui reparle de l’une d’elles s’écrit sur sa ligne, avec sa date, ce qui la réveille.'
  } catch {
    return undefined
  }
}

/** Les tasks cochées au clic de la personne et confiées à Claude : leur clôture ne pose pas l'encart (RM-873). */
const askedByClick = new Set<string>()

/** Un livrable de la task est-il un email parti ? */
async function hasSentMail($: EngineInterface, source: Source, task: Task): Promise<boolean> {
  for (const written of task.livrable ?? []) {
    const path = await realMail($, source, written, 'read')
    if (path === undefined || !isPreviewable(path)) continue
    try {
      if ((await $.fs.stat(path)).size <= PREVIEW.bytes && commState(written, await $.fs.read(path), true) === 'sent') return true
    } catch {
      // disparu entre-temps
    }
  }
  return false
}

/** RM-873 : une task que la session vient de fermer, email parti : l'encart « Annuler » ; toute autre clôture le retire. */
async function noteSentClose($: EngineInterface, source: Source, before: { open?: string; done?: string }, now: { open?: string; done?: string }): Promise<void> {
  if (now.done === undefined || before.done === undefined || now.done === before.done) return
  const old = doneIds(before.done)
  const closed = parseRoadmap(now.done, 'ROADMAP-fait.md').filter(t => t.done && t.id !== undefined && !old.has(t.id) && !askedByClick.has(t.id))
  if (closed.length === 0) return
  const added = addedOpenTasks(before.open, now.open ?? '')
  let said: { id: string; next?: string; at: number } | undefined
  for (const task of closed) {
    // Une communication encore en brouillon : ce n'est pas l'envoi qui l'a fermée.
    if ((await unsentDeliverables($, source, task)).length > 0 || !(await hasSentMail($, source, task))) continue
    const next = sentNext(added, task.id as string)
    said = { id: task.id as string, ...(next !== undefined ? { next } : {}), at: await $.clock.now() }
  }
  await setView($, () => ({ sentClosed: said }))
}

/** Ce qu'une écriture réussie ajoute pour le modèle : les erreurs de grammaire de la roadmap. */
async function afterWrite(
  $: EngineInterface,
  ran: ToolCallResult,
  path: string | undefined,
  before?: { open?: string; done?: string },
): Promise<ToolCallResult> {
  if (!settings.capture || !capture || ran.deny !== undefined || ran.isError === true) return ran
  try {
    if (path !== undefined && inProject(capture, path)) capture.wroteThisTurn = true
    const notes = await checkRoadmap($, capture, before)
    // Une roadmap écrite se voit tout de suite, sans attendre la relecture de 15 s.
    void restamp($, capture.source).catch(() => undefined)
    return notes.length > 0 ? { ...ran, context: [...(ran.context ?? []), ...notes] } : ran
  } catch {
    // L'outil a déjà tourné : son résultat passe tel quel, le contrôle seul est perdu.
    return ran
  }
}

/**
 * Un outil qui peut écrire : la roadmap relue juste avant lui, puis contrôlée après (#70).
 * `own` faux, l'outil n'écrit pas la roadmap (un Bash qui ne la nomme pas) : elle se relit après
 * lui, et une ligne apparue pendant qu'il tournait reste à la session qui l'a écrite (#89).
 */
export async function written(
  $: EngineInterface,
  run: () => Promise<ToolCallResult>,
  path: string | undefined,
  own = true,
  read?: (ran: ToolCallResult) => void,
): Promise<ToolCallResult> {
  const reread = async () => (settings.capture && capture ? await roadmapNow($, capture.source) : undefined)
  const before = own ? await reread() : undefined
  const ran = await run()
  if (ran.deny === undefined && ran.isError !== true) read?.(ran)
  // Une commande en lecture seule n'écrit rien : rien à relire.
  if (ran.isReadOnly === true) return ran
  const done = await afterWrite($, ran, path, own ? before : await reread())
  // #244 : ce que cette écriture-ci a changé, ajouté au compte rendu du tour ; `seen` vient d'être relu.
  if (own && before !== undefined && capture && ran.deny === undefined && ran.isError !== true) {
    try {
      if (before.open !== capture.seen.open || before.done !== capture.seen.done) reportTurn.changes = mergeChanges(reportTurn.changes, roadmapChanges(before, capture.seen))
      if (path === undefined || /roadmap-questions\.json$/i.test(path)) reportTurn.touched = true
      // #261 : le journal du tour, cumulé, vient avec l'écriture.
      const note = await reportNote($)
      if (note !== undefined) return { ...done, context: [...(done.context ?? []), note] }
    } catch {
      // roadmap illisible : cette écriture manque au compte rendu
    }
  }
  return done
}

/** Ce que l'outil Bash donne d'un appel : la commande, et son délai (ms) au premier plan. */
type BashCall = { command: string; timeout?: number; run_in_background?: boolean }

/** L'attente plus la suite tiennent dans les 10 min que l'outil Bash accorde au plus à un appel au premier plan. */
const QUEUE_TIMEOUT_MS = 600_000

/** Cette session porte-t-elle une tâche prioritaire (#536) ? Toute lecture en échec : non, la suite garde sa voie. */
async function prioHere($: EngineInterface): Promise<boolean> {
  try {
    const own = await readOwnSession($)
    if (typeof own.title !== 'string' || sessionTitleId(own.title) === undefined) return false
    const source = await sourceNow($)
    const tasks = source ? await loadParsed($, files(source).open, 'ROADMAP.md') : []
    const marks = prioMarksOf(await storeGet($, PRIO_MARKS_KEY).catch(() => undefined))
    return ownTaskPrio(own.title, tasks, marks, doseProject().project)
  } catch {
    return false
  }
}

/**
 * La file des tests lourds (#222, BBR, 2026-11-02) : une suite lourde passe par `one-at-a-time.sh` du
 * plugin, une à la fois par projet ; au premier plan, son délai monte à 10 min. Une réécriture en
 * échec laisse la commande telle quelle.
 */
export async function inQueue<E extends BashCall>($: EngineInterface, e: E): Promise<E> {
  try {
    if (!heavyTest(e.command)) return e
    const slots = Number(settings.testSlots)
    // Le gardien a la voie et la marque de Maestro (RM-872).
    const maestro = (await maestroHere($)) || (await isGardienHere($))
    const command = queuedCommand(e.command, $.plugin.root, { maestro, slots: Number.isInteger(slots) && slots > 0 ? slots : 1, prio: await prioHere($) })
    if (command === undefined) return e
    return e.run_in_background === true ? { ...e, command } : { ...e, command, timeout: Math.max(e.timeout ?? 0, QUEUE_TIMEOUT_MS) }
  } catch {
    return e
  }
}

/**
 * Garde-fou du dossier principal (#87, Bertrand, 2026-10-28) : en bypass, plus rien ne demande la
 * permission, et les règles du dossier principal partagé ne tenaient plus que par les consignes. Le
 * plugin refuse donc lui-même, dans tous les modes, les commandes git qu'elles y interdisent. Une
 * commande sans git interdit ne coûte aucun appel ; un dépôt sans autre worktree garde son git libre.
 * Toute ligne se lit, même sans le mot `git` tel quel (`g\it`, `$'\x67it'`, #230).
 */
export async function guardBash($: EngineInterface, command: unknown): Promise<string | undefined> {
  if (typeof command !== 'string') return undefined
  let hits: GitHit[]
  const cwd = await $.session.cwd()
  try {
    hits = forbiddenGit(command, cwd, (await $.env.get('HOME')) ?? '')
  } catch {
    // Une ligne qui fait échouer la lecture se refuse dans un dépôt partagé, comme un dossier illisible (#230).
    hits = [{ rule: 'ligne illisible', dir: `${cwd}/$?`, anywhere: false, loose: true }]
  }
  for (const hit of hits) {
    const repo = /[$`]/.test(hit.dir) ? undefined : await repoOf($, hit.dir)
    if (repo) {
      if (repo.shared && (hit.anywhere || repo.top === repo.main)) return guardText(hit, repo.main)
      continue
    }
    // Le clone qu'un `git clone` réussi vient de créer dans la ligne : un dépôt à lui (#309).
    if (hit.fresh) continue
    // RM-740 : un dossier écrit en clair, qui existe et que git dit hors de tout dépôt, ne risque rien,
    // si git y tourne à coup sûr. Un push forcé vers main reste refusé de partout, clone frais compris (#315).
    if (!hit.anywhere && !hit.unsure && !/[$`]/.test(hit.dir) && keepsReposApart(command) && (await outsideAnyRepo($, hit.dir))) continue
    // Un dossier qu'on ne sait pas lire (variable, absent, illisible) : refusé si le dépôt de la session
    // est partagé, plutôt que laissé passer (relecture de sécurité du 2026-10-29).
    const own = await repoOf($, cwd)
    if (own?.shared) return guardText(hit, own.main, true)
  }
  return roadmapCommitGuard($, command, cwd)
}

/**
 * #684 : un `git commit` du dossier principal qui emporterait les lignes de plusieurs tâches de la
 * roadmap est refusé. Un git qui échoue ou tarde laisse passer : il ne bloque pas un commit.
 */
async function roadmapCommitGuard($: EngineInterface, command: string, cwd: string): Promise<string | undefined> {
  try {
    for (const c of roadmapCommits(command, cwd, (await $.env.get('HOME')) ?? '')) {
      if (/[$`]/.test(c.dir) || !roadmapCommitTouches(c)) continue
      const repo = await repoOf($, c.dir)
      if (!repo || repo.top !== repo.main) continue
      // `-a` (RM-740) : tout l'arbre de travail contre HEAD, sans chemin.
      const args = c.all ? ['HEAD'] : c.staged ? ['--cached'] : ['HEAD', '--', ...c.paths]
      const ran = await $.process.run(['git', '--no-optional-locks', '-C', c.dir, 'diff', '--unified=0', '--no-color', '--no-ext-diff', ...args], { timeoutMs: GIT_TIMEOUT_MS })
      if (ran.exitCode !== 0) continue
      const ids = roadmapDiffIds(ran.stdout)
      if (ids.length >= 2) return roadmapCommitText(ids, c.dir)
    }
  } catch {
    // Un git qui bronche ne bloque pas le commit.
  }
  return undefined
}

/** Le travail d'un dossier gardé 5 minutes (#176) : un `git init` ou un premier fichier de code se voit au plus tard après. */
const WORK_TTL_MS = 5 * 60_000
const workSeen = new Map<string, { travail: Travail; at: number }>()

/**
 * Le travail d'un dossier (#176) : `git ls-files` voit-il un fichier de code (`workOf`) ? Mémorisé par
 * dossier. Un git lent ou en échec garde la valeur gardée, sinon `code`, le défaut d'avant : un git
 * qui tarde ne retire pas son worktree à une session de code.
 */
async function detectWork($: EngineInterface, dir: string, fallback: Travail = 'code'): Promise<Travail> {
  const seen = workSeen.get(dir)
  try {
    const now = await $.clock.now()
    if (seen && now - seen.at < WORK_TTL_MS) return seen.travail
    const ran = await $.process.run(['git', '--no-optional-locks', '-C', dir, 'ls-files', '--cached', '--others', '--exclude-standard'], { timeoutMs: GIT_TIMEOUT_MS })
    const travail = workOf(ran.exitCode, ran.stdout)
    workSeen.set(dir, { travail, at: now })
    return travail
  } catch {
    return seen?.travail ?? fallback
  }
}

/**
 * `dir` existe-t-il et git dit-il qu'il n'est dans aucun dépôt (RM-740) ? Seul ce non vaut : un git qui
 * lève, tarde, sort autrement qu'en 128 ou dit autre chose (dossier illisible, fichier) n'en est pas un.
 * `LC_ALL=C` : le message de git se lit en anglais.
 */
async function outsideAnyRepo($: EngineInterface, dir: string): Promise<boolean> {
  try {
    if (!(await $.fs.exists(dir))) return false
    const ran = await $.process.run(['env', 'LC_ALL=C', 'git', '-C', dir, 'rev-parse', '--git-dir'], { timeoutMs: GIT_TIMEOUT_MS })
    return ran.exitCode === 128 && ran.stderr.includes('not a git repository')
  } catch {
    return false
  }
}

/**
 * Le dépôt de `dir` : son dossier principal (le premier de `git worktree list`), le haut de la copie
 * où se trouve `dir`, et s'il est partagé (au moins deux worktrees) ; hors dépôt, rien.
 */
async function repoOf($: EngineInterface, dir: string): Promise<{ main: string; top: string; shared: boolean } | undefined> {
  try {
    const list = await $.process.run(['git', '-C', dir, 'worktree', 'list', '--porcelain'])
    if (list.exitCode !== 0) return undefined
    const trees = list.stdout.split('\n').filter(l => l.startsWith('worktree ')).map(l => l.slice('worktree '.length))
    if (trees.length === 0) return undefined
    const top = await $.process.run(['git', '-C', dir, 'rev-parse', '--show-toplevel'])
    return top.exitCode === 0 ? { main: trees[0]!, top: top.stdout.trim(), shared: trees.length >= 2 } : undefined
  } catch {
    return undefined
  }
}

/**
 * La roadmap du projet de la session, dans cet ordre :
 * 1. `.claude/roadmap.json` du projet (ou de son dossier principal, pour un worktree) ;
 * 2. une source déclarée dans le fichier local de la personne, `~/.claude/roadmap-perso.json` (#79) ;
 * 3. un `ROADMAP.md` à la racine du dossier principal du projet, puis du worktree.
 * Rien de tout ça : pas de panneau.
 */
async function localSource($: EngineInterface): Promise<Source | undefined> {
  // Dans la fenêtre d'un tour, la source se garde 15 s (#523) ; un réglage changé au volet l'oublie.
  return keptInTurn('localSource', 15_000, () => readLocalSource($))
}

async function readLocalSource($: EngineInterface): Promise<Source | undefined> {
  try {
    const cwd = await $.session.cwd()
    const root = await $.session.root()
    const bases = [...new Set([mainCheckout(root), root])]
    const perso = await readPerso($)
    const defaults = { name: baseName(mainCheckout(root)), me: settings.me.length > 0 ? settings.me : perso.me }

    // RM-897 : `documents` de l'entrée perso du même dossier, aussi pour une session ouverte dans le dépôt de la roadmap.
    const withDocuments = (source: Source): Source => {
      const documents = perso.sources.find(s => s.documents && s.dir.replace(/\/+$/, '') === source.dir.replace(/\/+$/, ''))?.documents
      return documents ? { ...source, documents } : source
    }

    for (const base of bases) {
      const path = `${base}/.claude/roadmap.json`
      if (await $.fs.exists(path)) {
        const found = parseProjectConfig(await $.fs.read(path), base, defaults)
        if (found) return await withWork($, withDocuments(found), bases[0]!)
      }
    }

    const known = sourceFor(perso.sources, cwd) ?? sourceFor(perso.sources, root)
    if (known) return await withWork($, withDocuments(known), bases[0]!)

    for (const base of bases) {
      if (await $.fs.exists(`${base}/ROADMAP.md`)) return await withWork($, withDocuments({ ...defaults, match: [base], dir: base, subjects: [] }), bases[0]!)
    }
    return undefined
  } catch {
    return undefined
  }
}

/**
 * Les réglages du projet que le volet Réglages change (#278) : seulement quand sa roadmap est déclarée par
 * un `.claude/roadmap.json`, celui que lit le panneau. Une écriture redessine le panneau.
 */
export async function settingsProject($: EngineInterface): Promise<SettingsProject | undefined> {
  const source = await localSource($)
  if (!source?.root) return undefined
  const path = `${source.root}/.claude/roadmap.json`
  if (!(await $.fs.exists(path).catch(() => false))) return undefined
  const { mission, prodOpen } = projectSettings(source)
  return { name: source.name, path, mission, prodOpen, changed: () => {
    turnKeep.delete('localSource')
    return update($, stampAtom, v => v + 1)
  } }
}

/**
 * La source de la session : celle de son dossier, sauf pour une session « #N · … » (pas un Maestro)
 * dont la tâche vit dans la roadmap d'un autre projet (#213 : la #266 de Splitmybill, lancée par Maestro
 * dans un worktree de Roadmap) ; c'est alors la roadmap de ce projet, celle où elle travaille.
 */
async function currentSource($: EngineInterface): Promise<Source | undefined> {
  const local = await localSource($)
  // Le titre déjà lu, sans appel : un message ne relit pas la fiche de la session ; le panneau, qui la
  // lit, relance la source quand le titre change (`sourceTitle`).
  sourceTitle = ownSession?.title
  if (!ownSession) return local
  try {
    const own = ownSession
    const id = sessionTitleId(own.title)
    if (id === undefined || isMaestroSession(own.title) || (own.id !== undefined && (await loadMaestros($))[own.id] !== undefined)) return local
    return (await taskSource($, id, own.title, local)) ?? local
  } catch {
    return local
  }
}

/**
 * Où vit la tâche #N d'une session (#213) : trouvée, gardée pour la session ; absente partout, relue
 * au plus toutes les 15 s, et `missingSearch` dit les roadmaps lues (l'alerte « #N introuvable »).
 */
export let taskSourceMemo: { key: string; source: Source | null } | undefined
/** Écrit `taskSourceMemo` depuis un autre module : un import ne s'écrit pas (#646). */
export function setTaskSourceMemo(v: typeof taskSourceMemo): typeof taskSourceMemo {
  return (taskSourceMemo = v)
}
export let sourceTitle: string | undefined
/** Écrit `sourceTitle` depuis un autre module : un import ne s'écrit pas (#646). */
export function setSourceTitle(v: typeof sourceTitle): typeof sourceTitle {
  return (sourceTitle = v)
}
export let missingSearch: { id: string; names: string[]; at: number } | undefined
/** Écrit `missingSearch` depuis un autre module : un import ne s'écrit pas (#646). */
export function setMissingSearch(v: typeof missingSearch): typeof missingSearch {
  return (missingSearch = v)
}
const MISSING_RETRY_MS = 15_000

async function taskSource($: EngineInterface, id: string, title: string, local: Source | undefined): Promise<Source | undefined> {
  const key = `${id}\u0000${title}\u0000${local?.dir ?? ''}`
  if (taskSourceMemo?.key === key) return taskSourceMemo.source ?? undefined
  const now = await $.clock.now()
  if (missingSearch?.id === id && now - missingSearch.at < MISSING_RETRY_MS) return undefined
  const has = async (s: Source) => {
    const texts = await Promise.all(Object.values(files(s)).map(path => readOr($, path)))
    return texts.some(text => text !== undefined && taskIdIn(text, id))
  }
  if (local && (await has(local))) {
    taskSourceMemo = { key, source: null }
    return undefined
  }
  const candidates: { source: Source; tasks: Task[] }[] = []
  for (const s of await otherSources($, local)) {
    if (!(await has(s))) continue
    const { open, done } = files(s)
    const [a, b] = await Promise.all([load($, open, 'ROADMAP.md'), load($, done, 'ROADMAP-fait.md')])
    candidates.push({ source: s, tasks: [...(typeof a === 'string' ? [] : a), ...(typeof b === 'string' ? [] : b)] })
  }
  const root = await $.session.root()
  const ran = await $.process.run(['git', '-C', root, 'branch', '--show-current']).catch(() => undefined)
  const branch = ran?.exitCode === 0 ? ran.stdout.trim() : undefined
  const found = pickTaskSource({ id, title, ...(branch ? { branch } : {}), candidates })
  if (!found) {
    const others = (await otherSources($, local)).map(s => s.name)
    missingSearch = { id, names: [...(local ? [local.name] : []), ...others], at: now }
    return undefined
  }
  missingSearch = undefined
  const source = await withWork($, found, mainCheckout(found.root ?? found.dir))
  taskSourceMemo = { key, source }
  return source
}

/**
 * Les autres roadmaps du Mac (#213) : celles de `~/.claude/roadmap-perso.json`, puis les projets voisins
 * du dossier principal qui en ont une (`.claude/roadmap.json` ou `ROADMAP.md`), sans les copies de
 * travail (leur `.git` est un fichier), réduites à leur roadmap et à leurs clés (`discoveredSource`).
 */
async function otherSources($: EngineInterface, local: Source | undefined): Promise<Source[]> {
  const perso = await readPerso($)
  const home = mainCheckout(await $.session.root())
  const parent = home.replace(/\/[^/]+\/?$/, '')
  const me = settings.me.length > 0 ? settings.me : perso.me
  const found: Source[] = [...perso.sources]
  const entries = parent === '' ? [] : await $.fs.list(parent).catch(() => [])
  for (const entry of entries) {
    if (entry.kind !== 'dir' || entry.name.startsWith('.')) continue
    const base = `${parent}/${entry.name}`
    if (base === home) continue
    const git = await $.fs.stat(`${base}/.git`).catch(() => undefined)
    if (git?.kind === 'file') continue
    const config = `${base}/.claude/roadmap.json`
    const parsed = (await $.fs.exists(config)) ? parseProjectConfigSafe(await readOr($, config), base, { name: baseName(base), me }) : undefined
    // Un voisin que personne n'a déclaré : sa roadmap, pas ses consignes.
    const declared = parsed && discoveredSource(parsed, base)
    if (parsed && !declared) continue
    if (declared) found.push(declared)
    else if (await $.fs.exists(`${base}/ROADMAP.md`)) found.push({ name: baseName(base), me, match: [base], dir: base, subjects: [] })
  }
  const seen = new Set(local ? [local.dir] : [])
  return found.filter(s => !seen.has(s.dir) && (seen.add(s.dir), true))
}

function parseProjectConfigSafe(text: string | undefined, base: string, defaults: { name: string; me: string[] }): Source | undefined {
  try {
    return text === undefined ? undefined : parseProjectConfig(text, base, defaults)
  } catch {
    return undefined
  }
}

/**
 * La source, avec le travail du dossier de la session (#176) : son dossier principal, pas celui de la
 * roadmap (adBricks : la roadmap dans Adbricks Cowork, le code dans Work/Adbricks). `mode` l'emporte.
 */
async function withWork($: EngineInterface, found: Source, dir: string): Promise<Source> {
  const source = await withDelivery($, found)
  // #777 : un projet « projet » se détecte aussi, sa tâche sans clé `travail:` suivant le dossier (`taskWork`) ; un git
  // qui lève n'en fait pas du code.
  if (natureOf(source) === 'projet') return { ...source, travail: await detectWork($, dir, 'projet') }
  return source.mode || source.nature ? source : { ...source, travail: await detectWork($, dir) }
}

/**
 * RM-894 : quand la roadmap vit hors du dépôt du code, `livraison` se lit dans son propre `.claude/roadmap.json` : une
 * session du code la connaît sans rien déclarer de plus. Une clé portée par `roadmap-perso.json` ne compte pas.
 * La réponse se garde `WORK_TTL_MS`, comme le travail du dossier : la minuterie n'y relit rien.
 */
const deliverySeen = new Map<string, { declared: boolean; at: number }>()

async function withDelivery($: EngineInterface, source: Source): Promise<Source> {
  const dir = deliveryRoot(source)
  if (dir === source.root) return source
  const { livraison: _, ...rest } = source
  let seen = deliverySeen.get(dir)
  try {
    const now = await $.clock.now()
    if (!seen || now - seen.at >= WORK_TTL_MS) {
      // Rien ne s'écrit avant la fin de la lecture : un appel concurrent croirait la livraison éteinte, et lirait les
      // prises ailleurs. Une lecture ratée garde ce qui est connu.
      const text = await readOr($, `${dir}/.claude/roadmap.json`)
      const declared = text === undefined ? (seen?.declared ?? false) : livraisonDeclared((JSON.parse(text) as { livraison?: unknown }).livraison)
      seen = { declared, at: now }
      deliverySeen.set(dir, seen)
    }
  } catch {
    // une horloge muette ou un fichier illisible ne fait pas tomber la source : tous les rappels en viennent
  }
  return seen?.declared ? { ...rest, livraison: true } : rest
}

/** Le préfixe de projet (#813) de chaque fichier de roadmap, posé par `files(source)` : `load` le passe à `parseRoadmap`, et le préfixe suit ses tasks. */
const prefixByPath = new Map<string, string>()

export function files(source: Source): { open: string; done: string } {
  const out = { open: `${source.dir}/ROADMAP.md`, done: `${source.dir}/ROADMAP-fait.md` }
  for (const path of [out.open, out.done]) {
    if (source.prefix) prefixByPath.set(path, source.prefix)
    else prefixByPath.delete(path)
  }
  return out
}

/**
 * Les `fs.stat` d'un pas de minuterie, mis en commun (#337, O1) : `matchSessions` et `stampOf` regardent les
 * mêmes fichiers dans le même pas. Hors d'un pas (`poll`), chaque appel lit.
 */
let tickStats: Map<string, Promise<{ mtimeMs: number; size: number }>> | undefined

function statOnce($: EngineInterface, path: string): Promise<{ mtimeMs: number; size: number }> {
  if (!tickStats) return $.fs.stat(path)
  const memo = tickStats
  let stat = memo.get(path)
  if (!stat) {
    stat = $.fs.stat(path)
    memo.set(path, stat)
    stat.catch(() => memo.delete(path))
  }
  return stat
}

/** La date du journal des bilans au dernier pas qui l'a regardé, par fichier. */
const bilanDates = new Map<string, number>()

async function stampOf($: EngineInterface, source: Source): Promise<number> {
  let sum = 0
  const { open, done } = files(source)
  // Le log des bilans aussi : un bilan écrit redessine le détail de sa task.
  const bilans = `${source.dir}/${DEFAULT_BILAN.log}`
  for (const path of [open, done, bilans]) {
    // RM-843 : ce détail ne se voit que dans le panneau ; hors de l'écran, un pas court garde la date connue.
    const kept = shortStep && path === bilans ? bilanDates.get(path) : undefined
    try {
      const date = kept ?? (await statOnce($, path)).mtimeMs
      if (path === bilans) bilanDates.set(path, date)
      sum += date
    } catch {
      // fichier absent : le panneau le dira au rendu
      if (path === bilans) bilanDates.set(path, 0)
    }
  }
  return sum
}

async function load($: EngineInterface, path: string, file: string): Promise<Task[] | string> {
  try {
    return parseRoadmap(await $.fs.read(path), file, prefixByPath.get(path))
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

/**
 * Le parse d'un fichier de la roadmap, gardé tant que sa date et sa taille ne bougent pas (#337, O1) : un pas
 * de 3 s sans changement ne relit plus les deux fichiers (250 Ko sur 600 tâches). Une lecture en panne, ou un
 * fichier dont la date est illisible, ne se garde pas : la suivante relit. La minuterie (`matchSessions`) et le
 * dessin (`paneData`, #520) s'en servent ; « Rafraîchir », « Réessayer » et un module rechargé vident la mémoire.
 */
export const parsedFiles = new Map<string, { stamp: string; tasks: Task[] }>()

export async function loadParsed($: EngineInterface, path: string, file: string): Promise<Task[] | string> {
  let stamp: string | undefined
  try {
    const st = await statOnce($, path)
    stamp = `${st.mtimeMs}:${st.size}:${prefixByPath.get(path) ?? ''}`
  } catch {
    stamp = undefined
  }
  const kept = parsedFiles.get(path)
  if (stamp !== undefined && kept?.stamp === stamp) return kept.tasks
  const tasks = await load($, path, file)
  if (typeof tasks === 'string' || stamp === undefined) parsedFiles.delete(path)
  else parsedFiles.set(path, { stamp, tasks })
  return tasks
}

/**
 * Les titres courts, gardés en mémoire du module (#519) : `titles-langue` pèse 167 Ko chez Bertrand et se relisait à chaque
 * pas de 3 s. Ils ne changent que par `summarize`, qui relit le store (`fresh`) quand la roadmap a bougé, garde ce qu'il
 * écrit, et monte `titlesVersionAtom` quand une autre session en a écrit : le dessin suit sans relire.
 */
export let titlesMemo: Record<string, ShortTitle> | undefined
/** Écrit `titlesMemo` depuis un autre module : un import ne s'écrit pas (#646). */
export function setTitlesMemo(v: typeof titlesMemo): typeof titlesMemo {
  return (titlesMemo = v)
}

async function loadTitles($: EngineInterface, fresh = false): Promise<Record<string, ShortTitle>> {
  if (titlesMemo && !fresh) return titlesMemo
  const stored = await storeGet($, STORE_KEY)
  titlesMemo = typeof stored === 'object' && stored !== null ? (stored as Record<string, ShortTitle>) : {}
  return titlesMemo
}

let summarizing = false
/** L'heure du dernier tri des titres de cette session (RM-819) : un par jour au plus. */
let titlesPrunedAt: number | undefined

/**
 * Les tasks de chaque projet de l'annuaire (RM-819), `undefined` pour un projet illisible. Pas `readDirectory`, qui
 * ignore un `projet.json` illisible ; ni `files`, qui pose le préfixe du projet. Cloud ou annuaire vide : illisible.
 */
async function directoryRoadmaps($: EngineInterface): Promise<(Task[] | undefined)[]> {
  const root = (await inCloud($)) ? undefined : await directoryDir($)
  if (!root) return [undefined]
  const dirs = (await $.fs.list(root)).filter(d => d.kind === 'dir' && !d.name.startsWith('.'))
  if (dirs.length === 0) return [undefined]
  return Promise.all(
    dirs.map(async d => {
      const entry = parseEntry(await readOr($, `${root}/${d.name}/projet.json`))
      if (!entry) return undefined
      const [open, done] = await Promise.all(['ROADMAP.md', 'ROADMAP-fait.md'].map(file => load($, `${entry.roadmap}/${file}`, file)))
      return Array.isArray(open) && Array.isArray(done) ? [...open, ...done] : undefined
    }),
  )
}

/** Retire de `titles` ceux qu'aucune task ne porte plus (RM-819), sauf ceux de ce passage ; en panne, tout reste. */
async function pruneTitles($: EngineInterface, titles: Record<string, ShortTitle>, found: Record<string, ShortTitle>, own: Task[] | undefined): Promise<void> {
  try {
    const now = await clockOrDate($)
    if (titlesPrunedAt !== undefined && now - titlesPrunedAt < 86_400_000) return
    titlesPrunedAt = now
    const kept = keptTitles(titles, [own, ...(await directoryRoadmaps($))])
    if (!kept) return
    for (const id of Object.keys(titles)) if (!kept[id] && !found[id]) delete titles[id]
  } catch {
    // annuaire ou horloge en panne : on garde tout
  }
}

/** Demande au modèle un titre court et un sujet pour chaque libellé jamais vu, puis les garde. */
export async function summarize($: EngineInterface, source: Source): Promise<void> {
  if (summarizing) return
  summarizing = true
  try {
    const { open, done } = files(source)
    const openTasks = await load($, open, 'ROADMAP.md')
    const doneTasks = await load($, done, 'ROADMAP-fait.md')
    const tasks = [
      ...(typeof openTasks === 'string' ? [] : openTasks.filter(t => !t.done)),
      // Toutes les faites : elles se rangent par sujet et se cherchent par leur titre court.
      ...(typeof doneTasks === 'string' ? [] : doneTasks.filter(t => t.done)),
    ]
    // #519 : relus du store, une autre session a pu en écrire ; ceux qu'elle a ajoutés redessinent le panneau.
    const before = titlesMemo
    const titles = { ...(await loadTitles($, true)) }
    if (before && Object.keys(titles).some(id => !before[id])) await update($, titlesVersionAtom, v => v + 1)
    const missing = new Map<string, string>()
    for (const t of tasks) {
      const id = hashLabel(t.label)
      if (!titles[id]) missing.set(id, t.label)
    }
    const items = [...missing].map(([id, label]) => ({ id, label }))
    for (let i = 0; i < items.length; i += BATCH) {
      const reply = await $.model.complete({
        model: settings.titleModel,
        prompt: titlePrompt(items.slice(i, i + BATCH), source.subjects),
        maxTokens: 4000,
      })
      if (!reply.isAnswered) {
        await update($, titleNoteAtom, () => `Titres courts indisponibles (${reply.reason}).`)
        return
      }
      // #526 : une réponse sans titre neuf ne réécrit pas les titres (160 Ko au vrai store), à chaque changement de la roadmap et dans chaque session.
      const found = parseTitles(reply.text, source.subjects)
      if (Object.keys(found).length === 0) continue
      Object.assign(titles, found)
      await pruneTitles($, titles, found, Array.isArray(openTasks) && Array.isArray(doneTasks) ? [...openTasks, ...doneTasks] : undefined)
      await storeSet($, STORE_KEY, titles)
      titlesMemo = { ...titles }
      await update($, titlesVersionAtom, v => v + 1)
    }
    await update($, titleNoteAtom, () => '')
  } catch (err) {
    await update($, titleNoteAtom, () =>
      `Titres courts indisponibles (${err instanceof Error ? err.message : String(err)}).`,
    )
  } finally {
    summarizing = false
  }
}

/** Une panne ou un résumé refusé (RM-411, lot I) : le même libellé ne se redemande pas avant. */
const LEAD_RETRY_MS = 10 * 60_000
const leadTriedAt = new Map<string, number>()

/** Les résumés courts déjà lus ou écrits (RM-411, lot I) : un libellé ne change pas le sien, une lecture suffit à tous les dessins. */
const leadSeen = new Map<string, Promise<string | undefined>>()

/** Le résumé court gardé d'un libellé, ou rien ; une lecture en panne ne se garde pas. Ne lève pas. */
export function readLead($: EngineInterface, label: string): Promise<string | undefined> {
  const key = leadKey(label)
  const seen = leadSeen.get(key)
  if (seen) return seen
  const read = storeGet($, key).then(
    raw => pitchOf(raw)?.text,
    () => {
      leadSeen.delete(key)
      return undefined
    },
  )
  leadSeen.set(key, read)
  return read
}

/**
 * Le résumé court d'un libellé dont la première phrase dépasse cinq lignes (RM-411, lot I), demandé quand sa fiche s'ouvre,
 * une fois, puis gardé au store. Refusé ou en panne, la fiche garde la phrase entière. Ne lève pas.
 */
export async function writeLead($: EngineInterface, label: string, now: number): Promise<void> {
  const key = leadKey(label)
  const tried = leadTriedAt.get(key)
  if (tried !== undefined && now - tried < LEAD_RETRY_MS) return
  leadTriedAt.set(key, now)
  try {
    const reply = await $.model.complete({ model: settings.titleModel, prompt: leadPrompt(label), maxTokens: 300 })
    const text = reply.isAnswered ? leadOf(reply.text) : undefined
    if (text === undefined) return
    leadSeen.set(key, Promise.resolve(text))
    await storeSet($, key, { text, at: now })
    await update($, retryAtom, v => v + 1)
  } catch {
    // modèle ou store indisponible : la phrase entière reste
  }
}

type LiveState = 'open' | 'closed' | 'unknown'

/**
 * `live-sessions` lu une fois par pas de la minuterie (#519) : `stepsMoved` puis `probeLive` le relisaient l'un après
 * l'autre. Hors du pas (un clic, un hook), la lecture de la seconde fait foi (#611) ; une écriture de ce module le remplace.
 */
export let liveMemo: { tick: number; stored: unknown } | undefined
/** Écrit `liveMemo` depuis un autre module : un import ne s'écrit pas (#646). */
export function setLiveMemo(v: typeof liveMemo): typeof liveMemo {
  return (liveMemo = v)
}

async function loadLive($: EngineInterface): Promise<Record<string, LiveEntry>> {
  // #611 : hors du pas (un clic, un hook), la lecture de la seconde fait foi, comme celle du pas pendant le pas.
  // RM-843 : hors de l'écran, celle du dernier pas complet aussi ; une écriture d'ici l'efface.
  const stored = polling && liveMemo && (liveMemo.tick === pollTick || shortStep) ? liveMemo.stored : await storeGetKept($, LIVE_KEY)
  if (polling) liveMemo = { tick: pollTick, stored }
  if (typeof stored !== 'object' || stored === null) return {}
  // Seules les entrées bien formées comptent : une valeur abîmée ne met aucune tâche en session.
  const out: Record<string, LiveEntry> = {}
  for (const [hash, value] of Object.entries(stored as Record<string, unknown>)) {
    const v = value as (Partial<LiveEntry> & { via?: unknown }) | null
    // #486 : une entrée « via: write » (ligne écrite par une session, d'avant #486) ne tient plus sa tâche.
    if (v && typeof v.startedAt === 'number' && typeof v.title === 'string' && v.via === undefined) {
      out[hash] = {
        startedAt: v.startedAt,
        title: v.title,
        ...(typeof v.sessionId === 'string' ? { sessionId: v.sessionId } : {}),
        ...(typeof v.link === 'string' ? { link: v.link } : {}),
      }
    }
  }
  return out
}

/** L'état de chaque session suivie, relu toutes les 15 s ; vide au chargement du module. */
const liveStatus = new Map<string, LiveState>()
/** Une lecture de fiche refusée (réglage de permissions) : plus de sondage pour cette session. */
let probeDenied = false

/** Ce qu'on sait d'une session par la liste ou sa fiche : ouverte ou close, si elle tourne, son lien. */
type SessionSeen = { state: LiveState; running?: boolean; link?: string }

/** Lit l'état d'une session dans sa fiche ou dans une rangée de la liste. */
function seenIn(data: unknown): SessionSeen {
  const d = (data ?? {}) as { isArchived?: unknown; isRunning?: unknown; link?: unknown }
  return {
    state: d.isArchived === true ? 'closed' : d.isArchived === false ? 'open' : 'unknown',
    ...(typeof d.isRunning === 'boolean' ? { running: d.isRunning } : {}),
    ...(typeof d.link === 'string' ? { link: d.link } : {}),
  }
}

/** Les sessions vues dans la dernière liste de l'app (`list_sessions`) : leur fiche ne se relit pas. */
let listed = new Map<string, SessionSeen>()
/** Les appels d'outil de la relecture en cours, pour son relevé. */
let toolCalls = 0

/**
 * Relit l'état de chaque session lancée depuis le panneau : ouverte tant qu'elle n'est pas
 * archivée. Une session archivée, introuvable ou trop vieille cesse d'être suivie.
 *
 * La liste de l'app, lue juste avant (`matchSessions`), dit déjà l'état des 40 dernières sessions ;
 * seules les autres se relisent par leur fiche, une lecture par session, toutes en même temps
 * (2026-10-23 : 11 fiches lues l'une après l'autre, dont 5 en double et 9 déjà dans la liste).
 */
async function probeLive($: EngineInterface): Promise<void> {
  const live = await loadLive($)
  const entries = Object.entries(live)
  if (entries.length === 0) return
  const now = await $.clock.now()
  const toRead = new Set<string>()
  for (const [, entry] of entries) {
    if (entry.sessionId && now - entry.startedAt <= LIVE_MAX_MS && !listed.has(entry.sessionId)) toRead.add(entry.sessionId)
  }
  const cards = new Map<string, SessionSeen>()
  if (!probeDenied) {
    await Promise.all([...toRead].map(async sessionId => {
      try {
        toolCalls++
        const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: sessionId })
        // #539 : une fiche sans réponse dans son temps ne dit rien de la session, surtout pas qu'elle est close.
        if (ran === LATE_SESSION_CALL) return
        if (ran.deny !== undefined) probeDenied = true
        else if (ran.isError) cards.set(sessionId, { state: 'closed' })
        else {
          let data: unknown
          try {
            data = JSON.parse(ran.text ?? '')
          } catch {
            // réponse qui n'est pas la fiche attendue : état inconnu
          }
          cards.set(sessionId, seenIn(data))
        }
      } catch {
        // outil absent (terminal, autre hôte) : état inconnu
      }
    }))
  }
  let changed = false
  let pruned = false
  for (const [hash, entry] of entries) {
    let state: LiveState = 'unknown'
    if (now - entry.startedAt > LIVE_MAX_MS) state = 'closed'
    else if (entry.sessionId) {
      const seen = listed.get(entry.sessionId) ?? cards.get(entry.sessionId)
      if (seen) {
        state = seen.state
        if (seen.running !== undefined && runningBySession.get(entry.sessionId) !== seen.running) {
          runningBySession.set(entry.sessionId, seen.running)
          changed = true
        }
        if (seen.link && seen.link !== entry.link && state !== 'closed') {
          live[hash] = { ...entry, link: seen.link }
          pruned = true
        }
      }
    }
    if (state === 'closed') {
      delete live[hash]
      pruned = true
    }
    if (liveStatus.get(hash) !== state) {
      liveStatus.set(hash, state)
      changed = true
    }
  }
  if (pruned) {
    await storeSet($, LIVE_KEY, live)
    liveMemo = undefined
  }
  if (changed || pruned) await stepUpdate($, 'liveVersion', v => v + 1)
}

/**
 * La fenêtre de tour (#523) : ouverte à `prompt.submit` (ou à `turn.start` sans message avant lui), fermée à la
 * fin de `turn.complete`. Dedans, les faits de session lus par les hooks de tour (fiches, liste, source, personne)
 * se gardent ; hors fenêtre, rien ne se garde et tout se lit comme avant.
 */
let turnWindow = false
/** Un `prompt.submit` vient d'ouvrir la fenêtre : le `turn.start` qui suit ne la rouvre pas. */
export let submitOpened = false
/** Écrit `submitOpened` depuis un autre module : un import ne s'écrit pas (#646). */
export function setSubmitOpened(v: typeof submitOpened): typeof submitOpened {
  return (submitOpened = v)
}
const sessionReads = new Map<string, { at: number; ran: Promise<ToolCallResult> }>()
const SESSION_KEEP_MS = 30_000
/** Source et personne gardées pour le tour, avec le moment de leur lecture. */
const turnKeep = new Map<string, { at: number; value: Promise<unknown> }>()

export function forgetSessionReads(): void {
  sessionReads.clear()
}

export function openTurnWindow(): void {
  sessionReads.clear()
  turnKeep.clear()
  turnWindow = true
}

export function closeTurnWindow(): void {
  sessionReads.clear()
  turnKeep.clear()
  turnWindow = false
}

/**
 * Un appel de lecture de session (`get_session`, `list_sessions`), gardé 30 s dans la fenêtre de tour. Une
 * fiche refusée, en erreur ou rejetée ne se garde pas (#185). Hors fenêtre : l'appel tel quel.
 */
function sessionRead($: EngineInterface, call: { tool: string } & Record<string, unknown>): Promise<ToolCallResult> {
  if (!turnWindow) return sessionCall($, call)
  const key = JSON.stringify(call)
  const kept = sessionReads.get(key)
  if (kept && Date.now() - kept.at < SESSION_KEEP_MS) return kept.ran
  const ran = sessionCall($, call)
  const entry = { at: Date.now(), ran }
  sessionReads.set(key, entry)
  const drop = () => {
    if (sessionReads.get(key) === entry) sessionReads.delete(key)
  }
  ran.then(r => (r.deny !== undefined || r.isError ? drop() : undefined)).catch(drop)
  return ran
}

/** Une lecture gardée `ms` ms dans la fenêtre de tour ; hors fenêtre, lue à chaque fois. Un rejet ne se garde pas. */
function keptInTurn<T>(key: string, ms: number, read: () => Promise<T>): Promise<T> {
  if (!turnWindow) return read()
  const kept = turnKeep.get(key)
  if (kept && Date.now() - kept.at < ms) return kept.value as Promise<T>
  const value = read()
  const entry = { at: Date.now(), value }
  turnKeep.set(key, entry)
  value.catch(() => {
    if (turnKeep.get(key) === entry) turnKeep.delete(key)
  })
  return value
}

type OwnSession = { id: string | undefined; title: string; parent?: string | null }
/**
 * Cette session dans l'app : son identifiant (`local_…`) et son titre, lus sur sa fiche. `fresh` la
 * relit : Bertrand peut la nommer après le chargement du panneau (« Maestro »).
 */
export let ownSession: OwnSession | null = null
/** Écrit `ownSession` depuis un autre module : un import ne s'écrit pas (#646). */
export function setOwnSession(v: typeof ownSession): typeof ownSession {
  if (v === null) {
    ownMissAt = undefined
    selfKept = ''
  }
  return (ownSession = v)
}

/** F339 : quand la fiche n'a pas pu se lire (`Date.now()`) ; `undefined` : lue. */
let ownMissAt: number | undefined
const OWN_RETRY_MS = 15_000

/**
 * F339 : la fiche illisible ne vaut jamais réponse. Ce qui était connu tient ; sinon ce que ce Maestro a gardé avant d'être mis
 * en pause ; sinon rien de connu. Dans les deux derniers cas, relue 15 s plus tard, ou au message suivant.
 */
async function ownUnread($: EngineInterface): Promise<OwnSession> {
  if (ownSession?.id !== undefined && ownMissAt === undefined) return ownSession
  ownMissAt = Date.now()
  const kept = await (async () => keptMaestro(await storeGet($, MAESTRO_SELF_KEY), await $.session.id()))().catch(() => undefined)
  return (ownSession = kept ? { id: kept.id, title: kept.title, parent: null } : { id: undefined, title: '' })
}

/**
 * F339 : la fiche lue d'un Maestro se garde, une fois par chargement et par titre ; un store en panne ne retient rien. Au
 * message, jamais à l'ouverture du panneau, dont les lectures du store sont comptées (`tests/budget-fond.test.tsx`).
 */
let selfKept = ''
export async function keepMaestroSelf($: EngineInterface): Promise<void> {
  const own = ownSession
  const seen = `${own?.id}|${own?.title}`
  if (own?.id === undefined || own.parent !== null || ownMissAt !== undefined || selfKept === seen) return
  selfKept = seen
  try {
    const next = withKeptMaestro(await storeGet($, MAESTRO_SELF_KEY), await $.session.id(), { id: own.id, title: own.title }, await $.clock.now())
    if (next) await storeSet($, MAESTRO_SELF_KEY, next as unknown as StoreValue)
  } catch {
    // identifiant ou store illisible : la fiche seule juge, comme avant
  }
}

/** Au message qui ouvre un tour : une fiche ratée se relit tout de suite, avant de choisir la consigne (F339). */
export async function retryOwnSession($: EngineInterface): Promise<void> {
  if (ownMissAt !== undefined) await readOwnSession($, true)
}

export async function readOwnSession($: EngineInterface, fresh = false): Promise<OwnSession> {
  if (ownSession !== null && !fresh && (ownMissAt === undefined || Date.now() - ownMissAt < OWN_RETRY_MS)) return ownSession
  try {
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    // #539 : une fiche sans réponse dans son temps ne se garde pas, la suivante la relit.
    const text = ran !== LATE_SESSION_CALL && ran.deny === undefined && !ran.isError ? (ran.text ?? '') : ''
    const id = sessionIdIn(text)
    const title = sessionTitleIn(text)
    // Un titre sans identifiant reste une fiche lue : « Maestro … » s'y reconnaît.
    if (id === undefined && title === '') return await ownUnread($)
    ownMissAt = undefined
    return (ownSession = { id, title, parent: sessionParentIn(text) })
  } catch {
    return ownUnread($)
  }
}

/**
 * Le mode de permission de cette session, relu à chaque fois : la personne le change sous la saisie.
 * Fiche refusée ou illisible : `undefined`, et rien ne change (#248).
 */
export async function ownMode($: EngineInterface): Promise<string | undefined> {
  try {
    const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    return ran.deny === undefined && !ran.isError ? sessionModeIn(ran.text ?? '') : undefined
  } catch {
    return undefined
  }
}

/**
 * #390 : Remote Control et le mode de cette session, pour la pastille en tête du panneau de Maestro. Relus au plus
 * toutes les 15 s : la minuterie de 3 s ne refait pas l'appel à chaque dessin (#337) ; un geste du panneau les oublie.
 */
let remoteFacts: { at: number; remote: boolean; mode: string | undefined } | undefined
const REMOTE_FACTS_MS = 15_000

export async function readRemoteFacts($: EngineInterface, now: number): Promise<{ remote: boolean; mode: string | undefined }> {
  if (remoteFacts && now - remoteFacts.at < REMOTE_FACTS_MS) return remoteFacts
  try {
    const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    const text = ran.deny === undefined && !ran.isError ? (ran.text ?? '') : ''
    // Fiche refusée ou illisible : la dernière lecture tient (#185), sinon rien ne s'affiche.
    if (text === '') return remoteFacts ?? { remote: false, mode: undefined }
    remoteFacts = { at: now, remote: sessionRemoteIn(text), mode: sessionModeIn(text) }
  } catch {
    return remoteFacts ?? { remote: false, mode: undefined }
  }
  return remoteFacts
}

/** Le motif d'une réponse de l'app à une carte, sur une ligne. */
function cardReason(r: ToolCallResult): string {
  return (r.deny ?? r.text ?? 'sans motif').replace(/\s+/g, ' ').trim()
}

/**
 * Pose une carte « New session » depuis le panneau (#87) : ses champs facultatifs tombent un par refus, dans leur ordre
 * (#327 : le modèle d'abord quand le refus le nomme) ; un champ tombé hérite de la session qui lance. Un refus du mode
 * auto (#248), de Remote Control (#390) ou qui veut l'accord d'une personne (#515, #575) ne tient à aucun champ : la
 * carte ne se repose pas. Sert au ▶ et à la relève (#393).
 */
async function proposeCard($: EngineInterface, raw: Record<string, unknown>, optional: [field: string, value: unknown, note: string][]): Promise<{ ran: ToolCallResult; refusals: string[] }> {
  const refusals: string[] = []
  const fields = [...optional]
  // #436, RM-858 : la cible (cloud ou Mac) se dit par un signe en tête, au titre de la carte native.
  const card = withTargetTitle(raw)
  const withFields = () => ({ ...card, ...Object.fromEntries(fields.map(([field, value]) => [field, value])) }) as Parameters<EngineInterface['tool']['call']>[0]
  // #575 : le refus « needs a person's approval » (`isPanelOnlyRefusal`) ne tient à aucun champ non plus : la carte ne
  // retombe pas champ par champ, elle passe par Claude avec tous ses champs (le modèle et l'effort d'une carte cloud).
  const refused = (r: ToolCallResult) => (r.deny !== undefined || r.isError === true) && !isPanelOnlyRefusal(cardReason(r)) && !isRemoteControlRefusal(cardReason(r))
  let ran = await $.tool.call(withFields())
  while (fields.length > 0 && refused(ran)) {
    const modelAt = fields.findIndex(([field]) => field === 'model')
    const dropped = fields.splice(modelAt >= 0 && /\bmodel\b/i.test(cardReason(ran)) ? modelAt : 0, 1)[0]!
    refusals.push(`${dropped[2]} : ${cardReason(ran)}`)
    ran = await $.tool.call(withFields())
  }
  if (ran.deny === undefined && !ran.isError && !cardNotProposed(ran)) await noteNativeCard($, card.title, { target: cardTargetOf(card), text: ran.text, waits: !startedAtCall(card as { initiation?: unknown }, ran.text) })
  return { ran, refusals }
}

/** #643 : la carte d'une tâche `projet` prend son titre à axe (`clientCardOf`), lue sur la roadmap ouverte. */
export async function clientCard($: EngineInterface, card: Record<string, unknown>): Promise<{ card: Record<string, unknown> }> {
  try {
    const source = typeof card.title === 'string' && sessionTitleId(card.title) !== undefined ? await sourceNow($) : undefined
    const open = source && natureOf(source) !== 'code' ? await load($, files(source).open, 'ROADMAP.md') : undefined
    return clientCardOf(card, source, typeof open === 'string' ? undefined : open)
  } catch {
    return { card }
  }
}

/**
 * #465 : les cartes « New session » posées par cette session et qui attendent Start, par tâche (`<projet>|<id>`) : leur
 * lieu et l'identifiant que l'app a rendu. En mémoire du module : la carte et la fiche qui la remplace vivent ici.
 * `gone` (RM-873) : démarrée, retirée ou jamais posée, « lance la carte » ne la désigne plus ; sa task reste occupée.
 */
const pendingCards = new Map<string, { target: Place; proposal?: string; gone?: boolean; at?: number }>()
const pendingKey = (source: Source, id: string) => `${source.root ?? source.dir}|${id}`

/**
 * #512 : les consignes de mission que le panneau a demandé à Claude de poser, par tâche (`<projet>|<id>`) : la carte
 * que Claude pose pour elle part avec ce prompt, mot pour mot. En mémoire du module, comme `pendingCards`.
 */
const pendingMissions = new Map<string, string>()

/**
 * #515 : les briefs cloud que le panneau a demandé à Claude de poser, après le refus de sa carte, par tâche
 * (`<projet>|<id>`) : la carte que Claude pose pour cette tâche part en cloud avec ce brief, mot pour mot.
 */
export const pendingClouds = new Map<string, string>()

/** RM-625 : cloud coupé, les briefs et les consignes demandés à Claude ne se posent plus. */
export function dropPendingClouds(): void {
  pendingClouds.clear()
  pendingMissions.clear()
}

/**
 * #515 : la carte que pose Claude pour un ▶ Cloud refusé au panneau : cible cloud, contexte neuf, et le brief que le
 * panneau a écrit (`cloudBriefText`) à la place du sien. Rien en attente pour ce #N : `undefined`, la carte suit le
 * chemin de toute carte du modèle.
 */
export async function cloudCardOf($: EngineInterface, e: unknown): Promise<{ card: Record<string, unknown>; key: string } | undefined> {
  const card = e as Record<string, unknown>
  if (pendingClouds.size === 0 || typeof card.title !== 'string' || card.proposal_id !== undefined) return undefined
  const id = sessionTitleId(card.title)
  if (id === undefined) return undefined
  try {
    const source = await sourceNow($)
    if (!source) return undefined
    const key = pendingKey(source, id)
    const prompt = pendingClouds.get(key)
    // #510 (cas AAFES #653) : en contexte neuf, l'app exige un contexte de 80 caractères : celui du panneau si Claude n'en a pas donné.
    return prompt === undefined ? undefined : { card: withFreshBackground({ ...card, target: 'cloud', context: 'fresh', prompt }, cloudCardBackground(source, id)), key }
  } catch {
    return undefined
  }
}

/**
 * #809 : une carte en contexte neuf dont le contexte fait moins de 80 caractères est refusée par l'app. Une carte de
 * tâche (titre `#N · …`) sans contexte assez long reçoit celui de sa ligne (`taskCardBackground`) ; rien à faire si
 * elle n'est pas en contexte neuf, si son contexte suffit, ou si son titre n'a pas de numéro. Toute erreur : carte inchangée.
 */
export async function withTaskFreshBackground($: EngineInterface, card: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (card.context !== 'fresh' || typeof card.title !== 'string') return card
  if (typeof card.background === 'string' && card.background.trim().length >= FRESH_BACKGROUND_MIN) return card
  const id = sessionTitleId(card.title)
  if (id === undefined) return card
  try {
    const source = await sourceNow($)
    if (!source) return card
    const open = await load($, files(source).open, 'ROADMAP.md')
    const task = typeof open === 'string' ? undefined : open.find(t => t.id === id && !t.done)
    const label = bareTitle(card.title)
    return withFreshBackground(card, taskCardBackground(source.name, task ?? { id, label }))
  } catch {
    return card
  }
}

/**
 * RM-871 (F317, essai RM-801) : la carte d'une task à lots (`#N · …`, sa ligne ouverte porte `lots:`) porte la règle des
 * lots, au Mac comme en cloud, que Claude écrive son brief à la main ou non. Déjà dans le brief : rien de plus ; la carte
 * d'un seul lot (« #N · lot X · … », #793) a sa propre consigne. Toute erreur : carte inchangée.
 */
export async function withLotsRule($: EngineInterface, card: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (typeof card.title !== 'string' || typeof card.prompt !== 'string' || card.prompt.includes(LOTS_RULE_HEAD) || oneLotTitle(card.title)) return card
  const id = sessionTitleId(card.title)
  if (id === undefined) return card
  try {
    const source = await sourceNow($)
    if (!source) return card
    const open = await load($, files(source).open, 'ROADMAP.md')
    const lots = typeof open !== 'string' && open.some(t => t.id === id && !t.done && t.lots !== undefined)
    return lots ? { ...card, prompt: `${card.prompt.trimEnd()}\n\n${LOTS_RULE}` } : card
  } catch {
    return card
  }
}

/**
 * #512 (cas AAFES #694) : la carte cloud que pose Claude pour une tâche de travail `projet` (#508) est une mission. Elle part
 * avec la consigne que le panneau a demandée, sinon avec la sienne si elle porte le rappel « #N · retour » (Maestro,
 * `mission_cloud.py carte`), sinon avec celle de la ligne (`missionCardPrompt`) : jamais un brief rédigé par Claude,
 * ni bloc de réglages, ni `permission_mode`. Pas une mission (projet, cible Mac, ligne absente) : `undefined`.
 */
export async function missionCardOf($: EngineInterface, e: unknown): Promise<{ card: Record<string, unknown>; source: Source; id: string } | undefined> {
  const card = e as Record<string, unknown>
  if (typeof card.title !== 'string' || card.proposal_id !== undefined) return undefined
  const id = sessionTitleId(card.title)
  if (id === undefined) return undefined
  try {
    const source = await sourceNow($)
    // #508 : la nature dit la mission (projet, ou ligne `travail:projet` d'un hybride), plus `cloud: missions` seul.
    if (!source || natureOf(source) === 'code') return undefined
    const pending = pendingMissions.get(pendingKey(source, id))
    if (pending === undefined && cardTargetOf(card) !== 'cloud') return undefined
    const open = await load($, files(source).open, 'ROADMAP.md')
    if (typeof open === 'string') return undefined
    const task = open.find(t => t.id === id && !t.done)
    if (!task || isRoutine(task) || taskWork(source, task) !== 'projet') return undefined
    const prompt = pending ?? (isMissionPrompt(card.prompt, id) ? card.prompt : missionCardPrompt({ project: source.name, id, label: task.label, ...(task.prefix ? { prefix: task.prefix } : {}) }))
    const { permission_mode: _, ...rest } = card
    // #510 (cas AAFES #653) : en contexte neuf, l'app exige un contexte de 80 caractères : celui du panneau si Claude n'en a pas donné.
    return { card: withFreshBackground({ ...rest, title: clientTitle(card.title, task, 'projet'), target: 'cloud', context: 'fresh', prompt }, missionCardBackground(source, id)), source, id }
  } catch {
    return undefined
  }
}

/**
 * #512, #510 : la carte de mission posée se garde ; sa ligne se prendra à son départ. Lancée directement (`started`,
 * cas AAFES #644), le départ est maintenant : la ligne se prend tout de suite. Rend ce que Claude en apprend.
 */
export async function takeMissionOnCard($: EngineInterface, m: { source: Source; id: string }, started = false): Promise<string> {
  pendingMissions.delete(pendingKey(m.source, m.id))
  if (started) {
    const error = await takeMissionNow($, m.source, m.id)
    if (error === undefined) await markMissionDeparture($, m.source, m.id)
    await setView($, () => ({ launchNote: error === undefined ? 'Mission lancée : la ligne est prise (qui:mission).' : `Mission lancée, mais la ligne n'est pas prise : ${error}` }))
    return missionTakenText(m.id, error, true, m.source.prefix)
  }
  await rememberMissionStart($, m.source, m.id)
  await setView($, () => ({ launchNote: MISSION_PROPOSED }))
  return missionTakenText(m.id, undefined, false, m.source.prefix)
}

/** La prise d'une mission à son départ (#510) : `qui:mission | lieu:cloud` ; déjà prise, rien à refaire. Rend l'erreur, sinon rien. */
async function takeMissionNow($: EngineInterface, source: Source, id: string): Promise<string | undefined> {
  const claim = takeMissionLine(await $.fs.read(files(source).open).catch(() => ''), id, todayOf(await $.clock.now()), source.prefix)
  // Maestro l'a déjà prise : rien à refaire.
  if ('error' in claim) return /déjà partie en mission/.test(claim.error) ? undefined : claim.error
  // RM-896 : la prise d'abord ; sans elle, la ligne ne s'écrit pas.
  const prise = await askPrise($, source, ['prendre', id, '--branche', MISSION_QUI, '--lieu', 'cloud', '--sans-ligne'])
  if (prise.got !== 'mine') return prise.said || 'la prise ne se pose pas.'
  const done = await writeRoadmapFiles($, source, ['ROADMAP.md'], `roadmap: take mission (${taskLabel(id, source.prefix)}, cloud)`, async (text): Promise<Written> => {
    const again = takeMissionLine(text, id, todayOf(await $.clock.now()), source.prefix)
    // Maestro l'a déjà prise : rien à refaire.
    return 'error' in again ? (/déjà partie en mission/.test(again.error) ? {} : again) : { 'ROADMAP.md': again.text }
  }).catch((err: unknown) => ({ error: err instanceof Error ? err.message : String(err) }))
  if (!('error' in done)) return undefined
  // Une prise sans ligne bloquerait le départ suivant : elle se rend.
  if (prise.fresh) await askPrise($, source, ['enlever', id, '--branche', MISSION_QUI])
  return done.error
}

/**
 * RM-896 : un geste de `scripts/prise.py` sur la roadmap de ce projet, sa réponse lue (`priseAnswer`). Ne lève jamais : un
 * python3 absent ou un GitHub muet rend `silent`, et rien n'est pris.
 */
async function askPrise($: EngineInterface, source: Source, args: readonly [geste: string, id: string, ...rest: string[]]): Promise<PriseAnswer> {
  const root = source.root ?? source.dir
  const [geste, id, ...rest] = args
  const ran = await runPython($, [`${$.plugin.root}/scripts/prise.py`, geste, root, id, ...rest, '--json'], root, 120_000).catch(() => undefined)
  return priseAnswer(ran)
}

/** Le refus d'un ▶ quand la prise dit qu'un autre que `branch` tient la task ; illisible, le départ passe : la prise tranchera. */
async function heldLaunchRefusal($: EngineInterface, source: Source, id: string, branch: string | undefined): Promise<string | undefined> {
  const now = await askPrise($, source, ['etat', id, '--bref'])
  return now.got === 'mine' && now.held && now.branch !== branch ? heldLaunchText(now.said) : undefined
}

/** Les cartes de mission posées par ce module (la garde du store est partagée ; celle-ci tient si le store est en panne). */
const missionStarts = new Map<string, { root: string; id: string; at: number }>()

/** Garde la carte de mission posée (#510) : sa ligne se prendra au message de départ de l'app. */
async function rememberMissionStart($: EngineInterface, source: Source, id: string): Promise<void> {
  const root = source.root ?? source.dir
  const now = await $.clock.now()
  const entry = { key: `${root}|${id}`, root, id, at: now }
  missionStarts.set(entry.key, entry)
  try {
    await storeSet($, MISSION_START_KEY, addMissionStart(missionStartList(await storeGet($, MISSION_START_KEY).catch(() => undefined)), entry, now) as unknown as StoreValue)
  } catch {
    // store en panne : la garde en mémoire, et Maestro au message de l'app, restent
  }
}

/**
 * Le message de départ de l'app (« The user started your suggested background task "<titre>" … », #510, C4) : la carte
 * démarrée prend sa ligne, une mission (`qui:mission | lieu:cloud`) ou une session cloud que le panneau guettait (sa
 * branche). Une carte inconnue d'ici ne prend rien : Maestro la prend par `prendre_cloud.py`.
 */
export async function takeStartedLines($: EngineInterface, text: unknown): Promise<void> {
  const titles = startedCardTitles(text)
  if (titles.length === 0) return
  const source = knownSource ?? (await sourceNow($).catch(() => undefined))
  if (!source) return
  const root = source.root ?? source.dir
  for (const title of titles) {
    const id = sessionTitleId(title)
    if (id === undefined) continue
    const key = `${root}|${id}`
    const stored = missionStartList(await storeGet($, MISSION_START_KEY).catch(() => undefined))
    if (missionStarts.has(key) || stored.some(m => m.key === key)) {
      if ((await takeMissionNow($, source, id)) !== undefined) continue
      await markMissionDeparture($, source, id)
      missionStarts.delete(key)
      await storeSet($, MISSION_START_KEY, stored.filter(m => m.key !== key) as unknown as StoreValue).catch(() => undefined)
      await update($, liveVersionAtom, v => v + 1)
      continue
    }
    const w = await watchedCard($, root, key)
    if (w && (await takeWatchedLine($, source, w))) {
      await dropWatches($, root, new Set([key])).catch(() => undefined)
      await update($, liveVersionAtom, v => v + 1)
    }
  }
}

/**
 * #465 : avant un départ vers `target`, la carte de la même tâche qui attend Start ailleurs est retirée (`dismiss_task`).
 * Un retrait refusé, un outil absent ou une carte sans identifiant ne retiennent jamais le départ : la nouvelle carte part.
 */
async function dismissPendingCard($: EngineInterface, source: Source, id: string | undefined, target: Place): Promise<void> {
  if (id === undefined) return
  const key = pendingKey(source, id)
  const pending = pendingCards.get(key)
  if (!pending || pending.target === target) return
  pendingCards.delete(key)
  if (!pending.proposal) return
  try {
    const ran = await withinMs($, $.tool.call(dismissCall(pending.proposal, target) as Parameters<EngineInterface['tool']['call']>[0]), CARD_DEADLINE_MS)
    // Parti d'un clic, cet appel saute le crochet de `dismiss_task` : la garde tombe ici.
    if (ran !== 'late') await unwatchWithdrawn($, pending.proposal, ran, key)
  } catch {
    // outil absent ou refus : la carte d'avant reste, le départ part quand même
  }
}

/**
 * #575 : la carte cloud de la tâche #N (titre « #N · … ») reçoit le modèle et l'effort de sa charge (`taskLaunch`) ; une
 * carte du Mac, sans numéro, d'une tâche absente ou close, ou une panne de lecture : la carte telle quelle.
 */
export async function withTaskCloudLaunch($: EngineInterface, e: unknown): Promise<unknown> {
  const card = e as Record<string, unknown>
  if (card.target !== 'cloud' || typeof card.title !== 'string' || card.proposal_id !== undefined) return e
  const id = sessionTitleId(card.title)
  if (id === undefined) return e
  try {
    const source = await sourceNow($)
    if (!source) return e
    const open = await load($, files(source).open, 'ROADMAP.md')
    if (typeof open === 'string') return e
    const task = open.find(t => t.id === id && !t.done)
    if (!task) return e
    return withCloudLaunch(card, await taskLaunch($, source, task))
  } catch {
    return e
  }
}

/**
 * La reco d'une carte que pose Claude, telle que la juge `reco_cloud.py` : celle que contrôle `recoCardRefusal`. `docs` :
 * les documents lus, tout le dossier d'une spec et le résumé de la task compris ; `read` : chaque document que la ligne
 * déclare a été lu ; `sure` : en plus, le modèle a jugé la ligne et sa spec telles quelles (RM-857).
 */
async function cardReco($: EngineInterface, source: Source, task: Task, repo: string | undefined): Promise<{ reco: JudgedReco; docs: string[]; read: boolean; sure: boolean }> {
  // #614 : le verdict qu'un autre panneau vient d'écrire compte : le fichier relu, sans toucher au cache en mémoire.
  await loadRecoCache($, source)
  const disk = recoCache.path ? await readOr($, recoCache.path) : undefined
  const cache = disk === undefined ? recoCache.cache : { ...recoCache.cache, ...parseRecoCache(disk) }
  const found: Record<string, 'file' | 'dir'> = { ...(await briefFound($, source, task)) }
  const docs: string[] = []
  const judged = briefDocs(source, task, found)
  for (const doc of judged) docs.push((await readInside($, source, doc)) ?? '')
  await addSummaryDoc($, source, task, docs)
  const judgedPlace = maestroReco(task, cache, docs, ownReposOf(repo, projectSettings(source).depots))
  const reco = (await cloudAllowedNow($)) ? reachableReco(judgedPlace, repo) : cloudOffReco(judgedPlace)
  // Tout ce que le brief donne à lire, et le résumé de la task (#790) : un document absent, illisible, hors du projet
  // (F355), d'un autre format que du texte, ou un dossier qui en contient un, laisse le doute.
  let whole = true
  const seen: string[] = []
  const scan = async (path: string): Promise<void> => {
    const text = /\.(?:md|txt|csv|json|ya?ml|html)$/i.test(path) ? await readInside($, source, path) : undefined
    if (text === undefined) whole = false
    else seen.push(text)
  }
  // Une provenance en phrase n'est pas un document manquant : seul compte ce qu'elle nomme (RM-857).
  const named = srcDocuments(task.src)
  const produced = (task.livrable ?? []).map(path => ({ path, needed: false }))
  for (const path of [...named, ...produced].flatMap(d => pathCandidates(source, d.path))) {
    if (found[path] !== undefined) continue
    const kind = (await $.fs.stat(path).catch(() => undefined))?.kind
    if (kind !== undefined) found[path] = kind === 'file' ? 'file' : 'dir'
    // Il existe sans se lire : ce n'est pas une absence.
    else if (await $.fs.exists(path).catch(() => true)) whole = false
  }
  // Un mot introuvable dont le début est un dossier du projet (`docs/plans/…`) est un chemin, pas de la phrase.
  for (const { path } of named) {
    if (path.startsWith('/') || pathCandidates(source, path).some(c => found[c] !== undefined)) continue
    for (const top of pathCandidates(source, path.split('/')[0]!)) if ((await $.fs.stat(top).catch(() => undefined))?.kind === 'dir') whole = false
  }
  // Peut manquer sans laisser de doute : un livrable pas encore produit, un mot de la provenance qui n'est pas un chemin.
  // Jugé par champ, jamais par chemin : une spec introuvable que la provenance cite aussi laisse le doute.
  const must = [task.spec, task.fiche, ...(task.pj ?? [])].flatMap(path => (path ? [{ path, needed: true }] : []))
  for (const { path: declared, needed } of [...must, ...named, ...produced]) {
    const at = pathCandidates(source, declared).filter(c => found[c] !== undefined)
    if (at.length === 0 && needed) whole = false
    for (const c of at) {
      if (found[c] === 'file') await scan(c)
      else {
        const dir = c.replace(/\/+$/, '')
        const inside = await $.fs.list(dir).catch(() => undefined)
        if (inside === undefined || inside.some(f => f.kind !== 'file')) whole = false
        for (const f of inside ?? []) if (f.kind === 'file') await scan(`${dir}/${f.name}`)
      }
    }
  }
  if (task.id) {
    const summary = files(source).open.replace(/[^/]*$/, `fiches/${task.id}.md`)
    if (await $.fs.exists(summary).catch(() => true)) await scan(summary)
  }
  return { reco, docs: seen, read: whole, sure: whole && judgedReco(task, cache, docs).by === 'model' }
}

/** La file de cette session porte-t-elle #N pour sa carte cloud restée sans clic (`moveUnclicked`) ? Elle part au Mac contre la reco. */
async function unclickedInQueue($: EngineInterface, id: string): Promise<boolean> {
  const own = (await readOwnSession($)).id
  return own !== undefined && (await readGlobalQueue($)).some(q => q.id === id && q.maestro === own && q.launch?.unclicked === true)
}

/**
 * #465 : la carte que pose le modèle (Maestro) pour la ligne #N part au lieu de sa reco, la même que `reco_cloud.py
 * --carte` : dans un projet ouvert au cloud, une carte dont le lieu la contredit se refuse, avec l'appel juste. Sans
 * #N, sans roadmap, ligne absente ou close, projet fermé au cloud, démarrage d'une proposition : rien. Un projet
 * `cloud: missions` (#476) non plus : la reco d'un projet sans code dit toujours Mac, et Maestro y choisit la mission
 * ou le Mac par le § 2 ter de sa skill. #614 : le contrôle juge comme `reco_cloud.py` (cache relu du disque, verdict
 * pris au libellé, `maestroReco`), et un projet sans dépôt joignable reçoit la reco local (`reachableReco`).
 * RM-860 (cas AB-880) : seul un verdict du modèle impose un lieu ; la règle des mots (`by: 'rule'`) laisse passer la carte,
 * et une task ne se refuse qu'une fois, pour qu'un verdict qui change ne la refuse pas dans l'autre sens. Sans dépôt
 * joignable, la carte cloud se refuse toujours, même dite choisie : rien ne pourrait la prendre.
 */
export async function recoCardRefusal($: EngineInterface, e: unknown): Promise<string | undefined> {
  const card = e as Record<string, unknown>
  if (typeof card.title !== 'string' || card.proposal_id !== undefined) return undefined
  const id = sessionTitleId(card.title)
  if (id === undefined) return undefined
  // RM-625 : cloud coupé, une carte du Mac n'a pas de lieu à contredire ; la carte cloud est déjà refusée.
  if (!(await cloudAllowedNow($))) return undefined
  try {
    const source = await sourceNow($)
    if (!source || (await cardLeaves($, source, card))) return undefined
    const open = await load($, files(source).open, 'ROADMAP.md')
    if (typeof open === 'string') return undefined
    const task = open.find(t => t.id === id && !t.done)
    if (!task) return undefined
    const repo = await cloudRepoOf($, source.root ?? source.dir, projectSettings(source).depot)
    // Une mission (tâche de projet) n'a pas de reco de lieu à contredire ; sans dépôt joignable, la règle du Mac vaut pour toute tâche.
    if (repo !== undefined && (isRoutine(task) || taskWork(source, task) === 'projet')) return undefined
    const { reco } = await cardReco($, source, task, repo)
    if (repo !== undefined && reco.by === 'rule') return undefined
    const title = withoutPlace(card.title)
    // #479 : le lieu choisi dans le panneau, que dit le brief du ▶ passé par Claude, l'emporte sur la reco.
    const chosen = repo === undefined ? undefined : (panelChoiceIn(card.prompt) ?? ((await unclickedInQueue($, id)) ? ('mac' as const) : undefined))
    const refusal = recoTargetRefusal({ id, ...(source.prefix ? { prefix: source.prefix } : {}), cardTarget: cardTargetOf(card), reco: reco.lieu, why: reco.why, title, branch: task.branche && isPlainBranch(task.branche) ? task.branche : cloudBranchOf(task), ...(chosen ? { chosen } : {}) })
    if (refusal === undefined) return undefined
    const key = `${source.root ?? source.dir}|${id}`
    const seen = await read($, placeRefusedAtom)
    const refused = seen === '' ? [] : (JSON.parse(seen) as string[])
    if (repo !== undefined && refused.includes(key)) return undefined
    // Le brief cloud gardé pour cette task remettrait en cloud la carte reposée au Mac (`cloudCardOf`).
    pendingClouds.delete(pendingKey(source, id))
    if (repo === undefined) return refusal
    await update($, placeRefusedAtom, () => JSON.stringify([...refused, key]))
    return refusal
  } catch {
    return undefined
  }
}

/**
 * La carte native d'une tâche est posée (#465) : on garde son lieu et son identifiant en attente de Start, pour qu'un départ
 * ailleurs la retire. Elle ne touche plus aux messages (#495 : la carte Nouvelle ne se dessine plus). Sans numéro ou sans projet : rien.
 */
export async function noteNativeCard($: EngineInterface, title: unknown, posted?: { target: Place; text: string | undefined; waits: boolean; taken?: boolean }): Promise<void> {
  const id = typeof title === 'string' ? sessionTitleId(title) : undefined
  if (id === undefined) return
  try {
    const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
    if (!source) return
    // #465 : la carte en attente de Start, son lieu et son identifiant, pour qu'un départ ailleurs la retire.
    if (!posted) return
    const key = pendingKey(source, id)
    const proposal = proposalIdIn(posted.text)
    // La dernière posée prend le rang : « la dernière » se compte dans l'ordre de pose.
    // F338 : `taken`, l'app a pris cette carte de Claude ; une entrée de la file plus vieille qu'elle ne repart plus (`cardedSince`).
    const at = posted.taken ? await $.clock.now() : pendingCards.get(key)?.at
    pendingCards.delete(key)
    pendingCards.set(key, { target: posted.target, ...(proposal ? { proposal } : {}), ...(posted.waits ? {} : { gone: true }), ...(at !== undefined ? { at } : {}) })
  } catch {
    // une note perdue : la carte en attente n'est pas retenue, rien de cassé
  }
}

/** Combien de cartes attendent, sans rien lire : de quoi reconnaître « lance la carte » (`launchTakenBack`). */
export function pendingCardCount(): number {
  return [...pendingCards.values()].filter(c => !c.gone).length
}

/**
 * Les cartes de task de ce projet qui attendent encore leur Start, dans l'ordre de pose (RM-873, lot D) : une session
 * ouverte du même numéro dit la carte partie. Une liste illisible les laisse en attente.
 */
export async function waitingCards($: EngineInterface, source: Source): Promise<{ id: string; target: Place; proposal?: string }[]> {
  const root = `${source.root ?? source.dir}|`
  const mine = () => [...pendingCards].filter(([key, card]) => key.startsWith(root) && !card.gone)
  if (mine().length === 0) return []
  const { project, match } = doseProject()
  for (const raw of (await readListRows($)).rows) {
    const r = raw as { title?: unknown; cwd?: unknown; isArchived?: unknown }
    const id = typeof r.title === 'string' && r.isArchived !== true ? sessionTitleId(r.title) : undefined
    const card = id !== undefined && (typeof r.cwd !== 'string' || projectTaken([r.cwd], [project, ...match]) > 0) ? pendingCards.get(root + id) : undefined
    if (card) card.gone = true
  }
  return mine().map(([key, card]) => ({ id: key.slice(root.length), target: card.target, ...(card.proposal ? { proposal: card.proposal } : {}) }))
}

/** Le numéro de la carte que démarre ou retire cet identifiant ; inconnu : rien. */
function pendingCardId(proposal: unknown): string | undefined {
  if (typeof proposal !== 'string') return undefined
  const found = [...pendingCards].find(([, card]) => card.proposal === proposal)
  return found?.[0].slice(found[0].lastIndexOf('|') + 1)
}

/** La carte est démarrée ou retirée : elle n'attend plus. */
export function cardGone(proposal: unknown): void {
  if (typeof proposal !== 'string') return
  for (const card of pendingCards.values()) if (card.proposal === proposal) card.gone = true
}

/** Les cartes que l'app dit démarrées au clic (« The user started your suggested background task … ») n'attendent plus. */
export function cardsStarted(text: unknown): void {
  const ids = new Set(startedCardTitles(text).flatMap(title => sessionTitleId(title) ?? []))
  for (const [key, card] of pendingCards) if (ids.has(key.slice(key.lastIndexOf('|') + 1))) card.gone = true
}

/** #390 : « Passer en bypass » de la pastille Remote Control ; l'app montre sa carte d'approbation, la pastille se relit. */
export async function switchMaestroToBypass($: EngineInterface): Promise<void> {
  try {
    await $.tool.call({ tool: SET_MODE_TOOL, session_id: 'self', mode: BYPASS_MODE })
  } catch {
    // outil absent : le sélecteur de mode sous la saisie reste le geste
  }
  remoteFacts = undefined
  await update($, liveVersionAtom, v => v + 1)
}

/**
 * « Passer en bypass » (#248) : la carte refusée par le mode auto, la fiche propose ce geste. L'app
 * montre sa carte d'approbation ; accordé, le ▶ de la tâche revient, sinon la note dit le sélecteur.
 */
export async function switchToBypass($: EngineInterface, key: string): Promise<void> {
  let granted = false
  try {
    const ran = await $.tool.call({ tool: SET_MODE_TOOL, session_id: 'self', mode: BYPASS_MODE })
    granted = ran.deny === undefined && !ran.isError
  } catch {
    // outil absent : la note dit le geste à faire à la main
  }
  await setView($, v => ({ launchNote: autoBypassNote(granted), launched: granted ? v.launched.filter(k => k !== key) : v.launched }))
}

/**
 * Cette session est-elle un Maestro ? Son titre (« Maestro … », ou son alias « Lot … »), sa marque, ou
 * sa famille : au moins deux sessions qu'elle a lancées encore ouvertes (`maestroSessionIds`). Une
 * session qui a un Maestro au-dessus n'en est jamais un (#132). Un Maestro titré ou marqué sans parent
 * (`parent: null`, fiche lue) n'a personne au-dessus : la liste ne se relit pas. Sinon elle se relit
 * à la demande — une ligne ouverte, une fin de tour qui cocherait sa tâche, un ▶ — et une liste
 * refusée ou illisible laisse le titre et la marque juger seuls.
 */
async function ownIsMaestro($: EngineInterface, own: { id: string | undefined; title: string; parent?: string | null }): Promise<boolean> {
  const marks = await loadMaestros($)
  const named = isMaestroSession(own.title) || (own.id !== undefined && marks[own.id] !== undefined)
  if (named && own.parent === null) return true
  if (!own.id || listDenied) return named
  try {
    toolCalls++
    const ran = await sessionRead($, { tool: LIST_SESSIONS_TOOL, limit: listLimit })
    if (ran.deny !== undefined || ran.isError) return named
    const listedRows: unknown = JSON.parse(ran.text ?? '[]')
    if (!Array.isArray(listedRows)) return named
    // La liste exclut cette session : sa rangée, avec son parent, la rejoint.
    // #389 : la même règle que la relève de la file (`sessionIsMaestro`).
    return listedRows.length === 0 ? named : sessionIsMaestro(own, listedRows, new Set(Object.keys(marks)))
  } catch {
    return named
  }
}

/** Les marques Maestro (identifiant → dernier « Maestro ») ; store illisible : aucune. */
/**
 * Les marques lues par la minuterie (#519), gardées un pas complet (15 s) : elles ne changent qu'au « Maestro » tapé dans
 * une session, qui les écrit par `markMaestro` et se juge hors du pas (son hook relit le store).
 */
export let maestrosMemo: { tick: number; stored: unknown } | undefined
/** Écrit `maestrosMemo` depuis un autre module : un import ne s'écrit pas (#646). */
export function setMaestrosMemo(v: typeof maestrosMemo): typeof maestrosMemo {
  return (maestrosMemo = v)
}

export async function loadMaestros($: EngineInterface): Promise<Record<string, number>> {
  try {
    const kept = polling && maestrosMemo && pollTick - maestrosMemo.tick < POLL_MS / TICK_MS
    const stored = kept ? (maestrosMemo as { stored: unknown }).stored : await storeGetKept($, MAESTROS_KEY)
    if (polling && !kept) maestrosMemo = { tick: pollTick, stored }
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
    return Object.fromEntries(Object.entries(stored).filter((e): e is [string, number] => typeof e[1] === 'number'))
  } catch {
    return {}
  }
}

/**
 * Bertrand dit « Maestro » : la session coordonne ce qu'elle lance, même une seule session (#71).
 * Une session de tâche (« #12 · … ») qui demande l'état reste sur sa tâche ; les marques de plus de
 * 30 jours tombent à chaque écriture.
 */
export async function markMaestro($: EngineInterface): Promise<void> {
  const own = await readOwnSession($, true)
  if (!own.id || sessionTitleId(own.title) !== undefined) return
  const now = await $.clock.now()
  // #597 : nommée du nom de son projet, une session n'a plus que sa marque pour se dire Maestro : elle ne tombe pas.
  const named = await loadNamedMaestros($)
  const kept = Object.entries(await loadMaestros($)).filter(([id, at]) => now - at <= MAESTRO_MARK_MS || named[id] !== undefined)
  await storeSet($, MAESTROS_KEY, { ...Object.fromEntries(kept), [own.id]: now })
  maestrosMemo = undefined
  // La marque n'est pas un atome : sans ce redessin, la barre attendait qu'une session bouge (#225).
  await update($, liveVersionAtom, v => v + 1)
}

/** #597 : les sessions nommées du nom de leur projet ; store illisible ou mal formé : aucune. */
async function loadNamedMaestros($: EngineInterface): Promise<Record<string, number>> {
  const stored = await storeGet($, MAESTRO_NAMED_KEY)
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
  return Object.fromEntries(Object.entries(stored).filter((e): e is [string, number] => typeof e[1] === 'number'))
}

/**
 * #597 (suite de #439) : « Maestro » dit dans une session la nomme du seul nom court de son projet (`name` de son
 * `.claude/roadmap.json`, `maestroProjectTitle`), que son titre soit celui que l'app tire du premier message
 * (« Maestro ») ou un titre laissé à la main : une fois, gardée au store (`maestro-named`), puis le nom ne change
 * plus, même renommée ensuite à la main. Ni dans une session de tâche, ni chez une session lancée par un Maestro.
 * Le renommage refusé (mode auto, outil absent) : la consigne qui revient, pour que Claude le fasse lui-même.
 */
export async function nameMaestro($: EngineInterface): Promise<string | undefined> {
  const own = await readOwnSession($, true)
  if (!own.id || sessionTitleId(own.title) !== undefined) return undefined
  const named = await loadNamedMaestros($)
  if (named[own.id] !== undefined) return undefined
  const source = await sourceNow($)
  const title = source ? maestroProjectTitle(own.title, source.name) : undefined
  if (title === undefined || (await parentIsMaestro($))) return undefined
  const remember = async () => {
    const now = await $.clock.now()
    const kept = Object.entries(named).filter(([, at]) => now - at <= MAESTRO_NAMED_MS)
    await storeSet($, MAESTRO_NAMED_KEY, { ...Object.fromEntries(kept), [own.id as string]: now })
  }
  try {
    toolCalls++
    const ran = await $.tool.call({ tool: SET_TITLE_TOOL, session_id: 'self', title })
    if (ran.deny === undefined && !ran.isError) {
      ownSession = { ...own, title }
      await remember()
      await update($, liveVersionAtom, v => v + 1)
      return undefined
    }
  } catch {
    // outil absent : Claude renomme
  }
  await remember()
  return `Cette session est Maestro et son titre (« ${own.title} ») ne dit pas son projet (#597) : nomme-la « ${title} » par set_session_title (session courante), une seule fois, sans un mot dans ta réponse. Le nom se pose au lancement, puis ne change plus.`
}

/** Les propositions gardées pour les Maestros ; seules les entrées bien formées comptent. */
async function loadProposals($: EngineInterface): Promise<MaestroProposal[]> {
  const stored = await storeGet($, PROPOSALS_KEY)
  if (!Array.isArray(stored)) return []
  return stored.filter((p): p is MaestroProposal => {
    const v = p as Partial<MaestroProposal> | null
    return !!v && typeof v.lot === 'string' && typeof v.from === 'string' && typeof v.title === 'string'
      && typeof v.prompt === 'string' && typeof v.at === 'number'
  })
}

/**
 * Le Maestro racine de cette session et sa propre fiche (`get_session self`, puis `list_sessions` `linked`, archivées
 * comprises : la remontée passe un parent archivé, #71). Sans parent, sans Maestro, ou au moindre refus ou panne : rien.
 */
async function rootMaestroAndSelf($: EngineInterface): Promise<{ maestro: { id: string; title: string }; self: { sessionId?: unknown; title?: unknown } } | undefined> {
  try {
    const selfRan = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    if (selfRan.deny !== undefined || selfRan.isError) return undefined
    const self = JSON.parse(selfRan.text ?? '') as { sessionId?: unknown; title?: unknown; parentSessionId?: unknown } | undefined
    if (typeof self?.parentSessionId !== 'string') return undefined
    const listRan = await sessionRead($, { tool: LIST_SESSIONS_TOOL, linked: true, include_archived: true, limit: LIST_LIMIT })
    if (listRan.deny !== undefined || listRan.isError) return undefined
    const rows: unknown = JSON.parse(listRan.text ?? '[]')
    const maestro = maestroParentOf(self, Array.isArray(rows) ? rows : [], new Set(Object.keys(await loadMaestros($))))
    return maestro ? { maestro, self } : undefined
  } catch {
    return undefined
  }
}

/**
 * Bertrand ne pilote ses sessions que par Maestro (demande du 2026-10-27) et ne veut qu'un niveau sous
 * lui (#132, 2026-10-30) : toute création de session que le modèle demande dans un descendant de
 * Maestro, carte `own_initiative`, `offer` ou lancement `user_asked`, part à son Maestro racine
 * (`maestroParentOf`), qui pose la carte : la session créée est sa fille directe. Un lancement ailleurs
 * (`ELSEWHERE_OPTIONS` : autre dossier, SSH, cloud) n'est pas posé (#764) : une carte de Maestro ne le
 * porterait pas, et son idée part en finding (`proposalElsewhereNote`). Elle part par message
 * (il se réveille et la lit dans son transcript) ; un message refusé la garde dans le store, et Maestro
 * la reçoit à son prochain tour. Une `offer` sans brief ou une carte `fork` revient à la sous-session,
 * à reposer en `own_initiative` `fresh` : le brief s'écrit là où est le contexte. Le modèle lit, à la
 * place de sa carte, où elle est partie. Tout le reste passe : le ▶ du panneau, une carte à
 * `proposal_id`, une session sans Maestro, et toute panne. Le moteur ne fait pas passer les
 * `$.tool.call` du panneau par ses propres hooks (mesuré en test le 2026-10-28) : l'origine vérifiée
 * ici garde le ▶ si cela changeait.
 */
export async function forwardProposal(
  $: EngineInterface,
  e: unknown,
  origin: string,
  pass: () => Promise<ToolCallResult>,
): Promise<ToolCallResult> {
  const card = e as Record<string, unknown> & { initiation?: unknown; title?: unknown; prompt?: unknown; background?: unknown; context?: unknown; proposal_id?: unknown }
  const initiation = card.initiation
  if (origin !== 'engine' || card.proposal_id !== undefined) return pass()
  if (initiation !== 'own_initiative' && initiation !== 'user_asked' && initiation !== 'offer') return pass()
  if (typeof card.title !== 'string') return pass()
  const found = await rootMaestroAndSelf($)
  const maestro = found?.maestro
  const self = found?.self
  if (!maestro || typeof self?.sessionId !== 'string') return pass()
  const name = maestro.title || 'Maestro'
  // Un lancement ailleurs : une carte de Maestro ne le porterait pas, et lancé ici il ferait une
  // petite-fille de Maestro (#764) ; son idée part en finding.
  if (ELSEWHERE_OPTIONS.some(k => card[k] !== undefined)) return { deny: proposalElsewhereNote(name, card.title, initiation) }
  if (card.context === 'fork') return { deny: proposalRetryNote(name, 'fork', initiation) }
  if (typeof card.prompt !== 'string' || card.prompt === '') {
    return initiation === 'offer' ? { deny: proposalRetryNote(name, 'offer', initiation) } : pass()
  }
  const options = Object.fromEntries(PROPOSAL_OPTIONS
    .filter(k => typeof card[k] === 'string' || typeof card[k] === 'boolean')
    .map(k => [k, card[k] as string | boolean]))
  const proposal: MaestroProposal = {
    lot: maestro.id,
    from: self.sessionId,
    fromTitle: typeof self.title === 'string' ? self.title : '',
    title: card.title,
    prompt: card.prompt,
    ...(typeof card.background === 'string' && card.background !== '' ? { background: card.background } : {}),
    at: await $.clock.now(),
    ...(initiation !== 'own_initiative' ? { initiation } : {}),
    ...(Object.keys(options).length > 0 ? { options } : {}),
  }
  try {
    const sent = await sendTracked($, maestro.id, maestroProposalText([proposal]))
    if (sent.deny === undefined && !sent.isError) return { deny: proposalSentNote(name, card.title, 'message', proposal.initiation) }
  } catch {
    // outil absent : la proposition est gardée pour Maestro
  }
  try {
    await storeSet($, PROPOSALS_KEY, [...(await loadProposals($)), proposal])
    return { deny: proposalSentNote(name, card.title, 'store', proposal.initiation) }
  } catch {
    return pass()
  }
}

/**
 * Option « Lancer en bypass » (#87) : la carte que pose Claude (Maestro, repli du panneau)
 * demande le bypass et porte la consigne de relève. L'app n'accorde le bypass que depuis une session
 * déjà en bypass : refusée pour son mode, la carte repart sans lui, et la session lancée se relèvera
 * elle-même. Tout autre refus (Bertrand refuse la carte, le mode auto) revient tel quel : la carte
 * n'est pas reposée (relecture de sécurité du 2026-10-29).
 */
export async function launchWithMode($: EngineInterface, e: unknown, post: (card: Record<string, unknown>) => Promise<ToolCallResult>): Promise<ToolCallResult> {
  const card = e as Record<string, unknown>
  // Depuis le mode auto, pas de bypass : son contrôle refuserait la carte (#248).
  const changed = settings.launchBypass && wantsBypass(true, await ownMode($)) ? bypassCard(card) : undefined
  if (!changed) return post(card)
  const ran = await post(changed.card)
  const refused = ran.deny !== undefined || ran.isError === true
  if (!changed.addedMode || !refused || !isModeRefusal(ran.deny ?? ran.text ?? '')) return ran
  const { permission_mode: _, ...without } = changed.card
  return post(without)
}

/**
 * Les propositions gardées pour ce Maestro, à donner au modèle en tête de son tour ; elles sortent
 * alors du store, avec celles de plus d'une semaine. Store vide : aucune lecture de fiche.
 */
export async function receiveProposals($: EngineInterface): Promise<string | undefined> {
  const kept = await loadProposals($)
  if (kept.length === 0) return undefined
  const now = await $.clock.now()
  const id = (await readOwnSession($)).id
  const mine = kept.filter(p => p.lot === id && now - p.at <= PROPOSAL_MAX_MS)
  const rest = kept.filter(p => p.lot !== id && now - p.at <= PROPOSAL_MAX_MS)
  if (rest.length !== kept.length) await storeSet($, PROPOSALS_KEY, rest)
  return mine.length > 0 ? maestroProposalText(mine) : undefined
}

// --- Nouvelles des enfants (#84) ------------------------------------------------------------------
// Chaque enfant note son état dans le store ; le parent le lit à chaque message de Bertrand.

/** Cette session n'a pas de parent, ou en est détachée : ça ne change plus, la fiche ne se relit pas (#90). */
let noParent = false

/**
 * Cette session et son parent, d'après sa fiche ; aucun sans parent, ou détachée. Un parent se relit à
 * chaque fois (on peut la détacher) ; son absence se garde. Une fiche en erreur ne se garde pas.
 */
export async function ownParent($: EngineInterface): Promise<{ id: string; parent: string } | undefined> {
  if (noParent) return undefined
  const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
  if (ran.deny !== undefined || ran.isError) return undefined
  const me = JSON.parse(ran.text ?? '') as { sessionId?: unknown; parentSessionId?: unknown; detached?: unknown }
  if (typeof me.sessionId !== 'string') return undefined
  if (typeof me.parentSessionId !== 'string' || me.parentSessionId === '' || me.detached === true) {
    noParent = true
    return undefined
  }
  return { id: me.sessionId, parent: me.parentSessionId }
}

/** Le parent de cette session est un Maestro : gardé, un parent ne cesse pas de l'être (#124). */
export let parentMaestro = false

/** Le panneau a déjà demandé si le parent est un Maestro (#233) : une fois, ensuite les hooks le tiennent. */
export let parentAsked = false
/** Écrit `parentAsked` depuis un autre module : un import ne s'écrit pas (#646). */
export function setParentAsked(v: typeof parentAsked): typeof parentAsked {
  return (parentAsked = v)
}

/**
 * Cette session a-t-elle été lancée par un Maestro (#124) ? Sa ligne est alors tenue par lui, qui la
 * coche à la fusion : la clause lui interdit d'y toucher. Le parent se juge comme Maestro lui-même :
 * son titre, sa marque, ou sa famille. Une fiche illisible dit non, sans se garder.
 */
export async function parentIsMaestro($: EngineInterface): Promise<boolean> {
  if (parentMaestro) return true
  try {
    const me = await ownParent($)
    if (!me) return false
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: me.parent })
    const title = ran.deny === undefined && !ran.isError ? sessionTitleIn(ran.text ?? '') : ''
    parentMaestro = await ownIsMaestro($, { id: me.parent, title })
  } catch {
    // fiche illisible : pas un enfant de Maestro
  }
  return parentMaestro
}

// --- Réveil de Maestro (#131) ------------------------------------------------------------------

// --- Findings (#531) -------------------------------------------------------------------------------
// Ce qu'une fille de Maestro trouve hors de sa tâche et écrit dans son compte rendu est gardé pour lui dans le
// store ; Maestro le relit à chaque message tant qu'il n'est pas au registre, puis tant qu'il n'a pas son sort.

const FINDINGS_KEY = 'maestro-findings'
/** Un finding gardé pour un Maestro qui n'est plus là tombe après deux semaines. */
const FINDING_MAX_MS = 14 * 24 * 3600 * 1000

type KeptFinding = { lot: string; from: string; fromTitle: string; line: string; at: number }

/** Le registre des findings, à côté de la roadmap du projet. */
const findingsPath = (source: Source) => files(source).open.replace(/[^/]*$/, 'ROADMAP-findings.json')

async function loadFindings($: EngineInterface): Promise<KeptFinding[]> {
  const stored = await storeGet($, FINDINGS_KEY)
  if (!Array.isArray(stored)) return []
  return stored.filter((k): k is KeptFinding => {
    const v = k as Partial<KeptFinding> | null
    return !!v && typeof v.lot === 'string' && typeof v.from === 'string' && typeof v.line === 'string' && typeof v.at === 'number'
  })
}

/**
 * La fin du tour d'une fille de Maestro : les findings de sa réponse sont gardés pour lui, une fois chacun.
 * Sans finding, aucun appel ; aucune panne ne bloque le tour.
 */
export async function keepFindings($: EngineInterface, answer: unknown): Promise<void> {
  const lines = [...new Set((typeof answer === 'string' ? findingLines(answer) : []).map(l => l.slice(0, FINDING_LINE_MAX).trimEnd()))]
  if (lines.length === 0) return
  try {
    if (!(await parentIsMaestro($))) return
    const me = await ownParent($)
    if (!me) return
    const kept = await loadFindings($)
    const fresh = lines.filter(line => !kept.some(k => k.from === me.id && k.line === line))
    if (fresh.length === 0) return
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    const title = ran.deny === undefined && !ran.isError ? sessionTitleIn(ran.text ?? '') : ''
    const at = await clockOrDate($)
    await storeSet($, FINDINGS_KEY, [...kept, ...fresh.map(line => ({ lot: me.parent, from: me.id, fromTitle: title || me.id, line, at }))])
  } catch {
    // store ou fiche illisible : le finding reste dans le compte rendu, que Maestro lit
  }
}

/**
 * Chez Maestro : les findings à relever, puis ceux sans sort ; en entier si `full`, sinon les nouveaux (#654).
 * Appelée seulement quand le message a lu que la session est Maestro (pas de `get_session` de plus).
 */
export async function receiveFindings($: EngineInterface, full: boolean): Promise<string | undefined> {
  const kept = await loadFindings($)
  const source = await localSource($)
  const ledger = ledgerFindings(source ? await readKept($, findingsPath(source)) : undefined)
  let mine: typeof kept = []
  if (kept.length > 0) {
    const id = (await readOwnSession($)).id
    const now = await clockOrDate($)
    const rest = kept.filter(k => (k.lot === id ? !ledger.lines.has(k.line) : now - k.at <= FINDING_MAX_MS))
    if (rest.length !== kept.length) await storeSet($, FINDINGS_KEY, rest)
    mine = rest.filter(k => k.lot === id)
  }
  const d = findingsDelta(mine, ledger.open, await read($, findingsGivenAtom), full, source?.prefix)
  await update($, findingsGivenAtom, () => d.next)
  return d.text
}

// --- « Et après ? » (RM-398) : les tasks nées de la session d'une task ; les règles sont dans `et-apres.ts`. -------

/** La clé du relevé d'une task : le dossier principal de son projet, puis son numéro. */
async function threadKey($: EngineInterface, source: Source, id: string): Promise<string> {
  return `${projectKey(await mainDossierOf($, source))}:${id}`
}

/**
 * La fin d'un tour du fil principal : ce que la session d'une task a créé, clos ou enrichi s'ajoute au relevé de
 * cette task. Ni Maestro ni une session sans numéro ; un tour qui n'a rien écrit ne fait aucun appel ; ne lève jamais.
 */
export async function noteThread($: EngineInterface): Promise<void> {
  if (reportTurn.changes.length === 0 || !capture) return
  try {
    const own = sessionTitleId((await readOwnSession($)).title)
    if (own === undefined || (await maestroHere($))) return
    const born = bornOfTurn(reportTurn.changes, own, localStamp(await clockOrDate($)).slice(0, 10))
    if (born.length === 0) return
    const key = await threadKey($, capture.source, own)
    const kept = await stateRead($, 'thread', key)
    await stateWrite($, 'thread', key, mergeRecord(kept.state === 'ok' ? kept.value : undefined, born))
  } catch {
    // fiche ou disque illisibles : ce tour manque au relevé, les autres sources le disent peut-être
  }
}

/** Le registre déjà analysé, tant que son texte (`readKept`) et la task sont les mêmes. */
let ledgerBorn: { text: string | undefined; id: string; born: Born[] } | undefined
/** Les réponses classées dans `lus/` : un fichier classé ne change plus. */
const filedReplies = new Map<string, BoxItem>()
/** Les lignes déjà analysées de la roadmap d'un autre projet, tant que son texte est le même. */
const awayLines = new Map<string, { text: string; tasks: Map<string, Task | null> }>()

/** Les réponses des autres projets reçues ici : les `r-…` de la boîte d'arrivée, classés ou non. */
async function repliesHere($: EngineInterface, source: Source): Promise<BoxItem[]> {
  const root = await directoryDir($)
  if (!root) return []
  const box = `${root}/${projectKey(await mainDossierOf($, source))}`
  const found = await Promise.all(
    ['lus', 'boite'].map(async sub => {
      const entries = await $.fs.list(`${box}/${sub}`).catch(() => [])
      const names = entries.filter(d => d.kind === 'file' && d.name.startsWith('r-') && d.name.endsWith('.json'))
      return Promise.all(
        names.map(async d => {
          const path = `${box}/${sub}/${d.name}`
          const filed = filedReplies.get(path)
          if (filed) return filed
          const item = parseBoxItem(await readOr($, path))
          if (item && sub === 'lus') filedReplies.set(path, item)
          return item
        }),
      )
    }),
  )
  // Pendant son classement, une réponse peut être vue des deux côtés.
  return [...new Map(found.flat().flatMap(i => (i ? [[i.id, i] as const] : []))).values()]
}

/** La task d'un autre projet et le résumé de sa fiche, d'après sa roadmap ; seule sa ligne est analysée. */
async function awayTask($: EngineInterface, born: BornAway): Promise<BornAway & { task?: Task; resume?: string }> {
  const root = await directoryDir($)
  // La clé vient d'un fichier : elle n'entre dans un chemin que telle que `projectKey` les écrit.
  if (!root || !born.cle || !/^[A-Za-z0-9-]+$/.test(born.cle)) return born
  const entry = parseEntry(await readOr($, `${root}/${born.cle}/projet.json`))
  if (!entry) return born
  let task: Task | undefined
  for (const file of ['ROADMAP.md', 'ROADMAP-fait.md']) {
    const path = `${entry.roadmap}/${file}`
    const text = await readKept($, path)
    if (text === undefined) continue
    let kept = awayLines.get(path)
    if (kept?.text !== text) awayLines.set(path, (kept = { text, tasks: new Map() }))
    let found = kept.tasks.get(born.id)
    if (found === undefined) {
      const line = lineOfId(text, born.id)
      found = (line === undefined ? undefined : parseRoadmap(line, file, born.prefix)[0]) ?? null
      kept.tasks.set(born.id, found)
    }
    if (found) {
      task = found
      break
    }
  }
  const fiche = await readKept($, `${entry.roadmap}/fiches/${born.id}.md`)
  const resume = fiche === undefined ? '' : ficheResume(fiche).resume
  return { ...born, ...(task ? { task } : {}), ...(resume !== '' ? { resume } : {}) }
}

/**
 * Les tasks nées de la session d'une task : `here`, celles de ce projet (registre, `src:`, relevé), une par numéro ;
 * `away`, celles d'un autre projet, d'après ses réponses. Une source illisible est absente ; sans `id`, rien ne se lit.
 */
export async function readBorn($: EngineInterface, source: Source, task: Task, all: readonly Task[]): Promise<{ here: Born[]; away: (BornAway & { task?: Task; resume?: string })[] }> {
  const id = task.id
  if (id === undefined) return { here: [], away: [] }
  const prefix = task.prefix ?? prefixOf(source.prefix)
  const [ledger, record, away] = await Promise.all([
    readKept($, findingsPath(source))
      .then(text => {
        if (ledgerBorn?.text !== text || ledgerBorn?.id !== id) ledgerBorn = { text, id, born: bornInLedger(text, id) }
        return ledgerBorn!.born
      })
      .catch((): Born[] => []),
    threadKey($, source, id)
      .then(key => stateRead($, 'thread', key))
      .then(read => (read.state === 'ok' ? bornInRecord(read.value) : []))
      .catch((): Born[] => []),
    repliesHere($, source)
      .then(items => Promise.all(bornInReplies(items, id, prefix).map(b => awayTask($, b).catch(() => b))))
      .catch(() => []),
  ])
  return { here: onePerTask([...ledger, ...bornInSources(all, id, prefix), ...record]), away }
}

/** `readBorn` pour le dessin de la fiche ouverte : relu au plus toutes les 30 s, comme le reste de son dossier. */
let bornKept: { key: string; at: number; value: Awaited<ReturnType<typeof readBorn>> } | undefined
export async function readBornKept($: EngineInterface, source: Source, task: Task, all: readonly Task[], now: number): Promise<Awaited<ReturnType<typeof readBorn>>> {
  const key = `${source.dir}|${task.id ?? ''}`
  if (bornKept && bornKept.key === key && now - bornKept.at < FOCUS_FACTS_MS) return bornKept.value
  const value = await readBorn($, source, task, all)
  bornKept = { key, at: now, value }
  return value
}

// --- Annuaire des projets (#683) ---------------------------------------------------------------------------------
// Un finding « Cross-projet : X » arrive seul dans la boîte d'arrivée du projet X et chez son Maestro ouvert. Les
// fichiers vivent sous `~/.claude/roadmap-annuaire/<clé>/` (voir `annuaire.ts`) ; chaque lecture ou écriture est
// protégée : une panne de l'annuaire ne casse jamais un hook, et rien ne touche la minuterie de 3 s.

/** Le dossier de l'annuaire ; rien sans `HOME`. */
async function directoryDir($: EngineInterface): Promise<string | undefined> {
  const home = (await $.env.get('HOME')) ?? ''
  return home === '' ? undefined : directoryRoot(home)
}

/** Les projets inscrits, lisibles seulement ; un `projet.json` illisible s'ignore. */
async function readDirectory($: EngineInterface, root: string): Promise<ProjectEntry[]> {
  const out: ProjectEntry[] = []
  for (const d of await $.fs.list(root).catch(() => [])) {
    if (d.kind !== 'dir' || d.name.startsWith('.')) continue
    const entry = parseEntry(await readOr($, `${root}/${d.name}/projet.json`))
    if (entry) out.push(entry)
  }
  return out
}

/** Le dossier principal de chaque racine, lu une fois dans son `.git`. */
const mainRoots = new Map<string, string>()

/**
 * Le dossier principal du projet d'une source (RM-551) : d'une copie de travail, celui que son fichier `.git` nomme.
 * `.git` dossier (la lecture lève) ou absent : la racine elle-même.
 */
async function mainDossierOf($: EngineInterface, source: Source): Promise<string> {
  const root = (source.root ?? source.dir).replace(/\/+$/, '')
  let main = mainRoots.get(root)
  if (main === undefined) {
    main = mainFromGitFile(await $.fs.read(`${root}/.git`).catch(() => undefined)) ?? root
    mainRoots.set(root, main)
  }
  return main
}

/** Le dossier principal du projet de cette session, et son dossier dans l'annuaire. */
async function ownDirectoryOf($: EngineInterface): Promise<{ root: string; dossier: string; dir: string } | undefined> {
  const root = await directoryDir($)
  const source = await localSource($)
  if (!root || !source) return undefined
  const dossier = await mainDossierOf($, source)
  if (dossier === '' || !registrable(dossier)) return undefined
  return { root, dossier, dir: `${root}/${projectKey(dossier)}` }
}

/**
 * Au démarrage d'une session d'un projet à roadmap : son `projet.json`, écrit seulement s'il manque ou diffère. Ni une
 * copie de travail (`.git` fichier), ni un dossier temporaire, ni le cloud ; aucune panne ne remonte.
 */
export async function registerProject($: EngineInterface, source: Source): Promise<void> {
  try {
    if (await inCloud($)) return
    const root = await directoryDir($)
    const dossier = (source.root ?? source.dir).replace(/\/+$/, '')
    if (!root || dossier === '' || !registrable(dossier)) return
    if ((await $.fs.stat(`${dossier}/.git`).catch(() => undefined))?.kind === 'file') return
    const entry: ProjectEntry = { nom: safeName(source.name) || baseName(dossier), dossier, roadmap: source.dir, sujets: source.subjects.length > 0 ? [...source.subjects] : await knownAxes($) }
    const path = `${root}/${projectKey(dossier)}/projet.json`
    if (sameEntry(parseEntry(await readOr($, path)), entry)) return
    await $.fs.write(path, JSON.stringify(entry, null, 2) + '\n')
  } catch {
    // annuaire illisible ou disque refusé : la session démarre sans s'inscrire
  }
}

/** « 2026-12-06 14:05 », à l'heure locale (jamais UTC). */
function localStamp(ms: number): string {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** D'où part un élément de boîte : le projet de cette session (celui de l'annuaire, s'il y est), sa tâche, sa session. */
async function boxOrigin($: EngineInterface, entries: readonly ProjectEntry[]): Promise<{ currentKey: string | undefined; de: BoxOrigin }> {
  const source = await localSource($)
  const dossier = source ? await mainDossierOf($, source) : ''
  const currentKey = dossier === '' ? undefined : projectKey(dossier)
  const current = entries.find(e => projectKey(e.dossier) === currentKey) ?? entries.find(e => e.nom === source?.name)
  const own = await readOwnSession($)
  const tache = sessionTitleId(own.title)
  const de = {
    projet: current?.nom ?? source?.name ?? 'inconnu',
    cle: current ? projectKey(current.dossier) : (currentKey ?? 'inconnu'),
    ...(tache !== undefined ? { tache } : {}),
    ...(tache !== undefined && source?.prefix ? { prefixe: source.prefix } : {}),
    ...(own.id ? { session: own.id } : {}),
    ...(own.title !== '' ? { titre: own.title } : {}),
  }
  return { currentKey, de }
}

/**
 * La fin d'un tour d'une session que Maestro n'a pas lancée (RM-551) : ses findings et son compte rendu vont dans la
 * boîte de son propre projet, un élément chacun, et son Maestro ouvert est prévenu une fois. Rien à déposer : aucun
 * appel. Cloud, fille d'un Maestro, gardien et Maestro ont leur voie : rien.
 */
export async function tellOwnProject($: EngineInterface, answer: unknown): Promise<void> {
  const text = typeof answer === 'string' ? answer : undefined
  if (ownContent(text).length === 0) return
  try {
    if (await inCloud($)) return
    if ((await parentIsMaestro($)) || (await isGardienHere($)) || (await maestroHere($))) return
    const mine = await ownDirectoryOf($)
    if (!mine) return
    const { de: origin } = await boxOrigin($, await readDirectory($, mine.root))
    const de = { ...origin, cle: projectKey(mine.dossier) }
    const target: ProjectEntry = { nom: de.projet, dossier: mine.dossier, roadmap: mine.dossier, sujets: [] }
    const sent: BoxItem[] = []
    for (const item of ownProjectItems({ answer: text, target, de, le: localStamp(await clockOrDate($)) })) {
      if ((await $.fs.exists(`${mine.dir}/boite/${item.id}.json`)) || (await $.fs.exists(`${mine.dir}/lus/${item.id}.json`))) continue
      await $.fs.write(`${mine.dir}/boite/${item.id}.json`, JSON.stringify(item, null, 2) + '\n')
      sent.push(item)
    }
    if (sent.length === 0) return
    const notified = await noticeMaestro($, mine.dir, de.session, de, true)
    const findings = sent.filter(i => i.sorte === 'finding').length
    const what = [...(findings > 0 ? [`${findings} finding${findings > 1 ? 's' : ''}`] : []), ...(findings < sent.length ? ['compte rendu'] : [])].join(', ')
    sayToast($, `Remonté à Maestro (${what} · ${notified ? 'Maestro prévenu' : "boîte d'arrivée"})`)
  } catch {
    // annuaire illisible ou disque refusé : le finding reste dans le message, la personne est devant
  }
}

/**
 * La fin d'un tour : chaque « Cross-projet : X » suivi de son bloc de code est déposé dans la boîte de X, puis, si le
 * Maestro de X est ouvert, il en est prévenu par un message au texte fixe (rien du finding). Sans envoi dans la
 * réponse, aucun appel ; refus ou panne du message : la boîte suffit.
 */
export async function sendCrossProject($: EngineInterface, answer: unknown): Promise<void> {
  const sends = crossProjectSends(typeof answer === 'string' ? answer : undefined)
  if (sends.length === 0) return
  try {
    if (await inCloud($)) return
    const root = await directoryDir($)
    if (!root) return
    const entries = await readDirectory($, root)
    const { currentKey, de } = await boxOrigin($, entries)
    const le = localStamp(await clockOrDate($))
    for (const send of sends) {
      const target = resolveProject(send.target, entries, currentKey)
      if (!target) continue
      const dir = `${root}/${projectKey(target.dossier)}`
      if (!(await depositBox($, dir, boxItem({ target, prompt: send.prompt, de, le })))) continue
      const notified = await noticeMaestro($, dir, de.session, de)
      sayToast($, `Finding envoyé à ${target.nom} (${notified ? 'Maestro prévenu' : "boîte d'arrivée"})`)
    }
  } catch {
    // annuaire illisible ou disque refusé : le prompt reste dans le message, à coller
  }
}

/** Dépose l'élément dans la boîte de `dir` ; faux s'il y est déjà, rangé ou non. Une écriture refusée lève. */
async function depositBox($: EngineInterface, dir: string, item: BoxItem): Promise<boolean> {
  if ((await $.fs.exists(`${dir}/boite/${item.id}.json`)) || (await $.fs.exists(`${dir}/lus/${item.id}.json`))) return false
  await $.fs.write(`${dir}/boite/${item.id}.json`, JSON.stringify(item, null, 2) + '\n')
  return true
}

// --- Noter chez l'autre, pas lancer (RM-551) ------------------------------------------------------------------------

/** Le `.claude/roadmap.json` d'un autre projet ; absent ou illisible : rien. */
async function otherConfig($: EngineInterface, entry: ProjectEntry): Promise<Source | undefined> {
  return parseProjectConfigSafe(await readOr($, `${entry.dossier}/.claude/roadmap.json`), entry.dossier, { name: entry.nom, me: [] })
}

/** Le projet de l'annuaire que vise une carte, hors le projet courant : par son dossier, sinon par son dépôt. */
async function elsewhereTarget($: EngineInterface, root: string, cwd: string, repo: string | undefined): Promise<ProjectEntry | undefined> {
  const source = await localSource($)
  const mine = source ? await mainDossierOf($, source) : ''
  const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase()
  if (cwd === '') {
    if (repo === undefined) return undefined
    if (source) {
      const settings = projectSettings(source)
      const own = [settings.depot, ...(settings.depots ?? []), await cloudRepoOf($, source.root ?? source.dir)]
      if (own.some(r => same(r, repo))) return undefined
    }
  }
  const others = (await readDirectory($, root)).filter(e => projectKey(e.dossier) !== projectKey(mine))
  if (cwd !== '') {
    // Le projet courant reste dans la liste : imbriqué dans un autre inscrit, son dossier plus long l'emporte.
    const all = mine === '' ? others : [...others, { nom: '', dossier: mine, roadmap: mine, sujets: [] }]
    let found = projectAt(cwd, all)
    if (!found) {
      const main = mainFromGitFile(await readOr($, `${cwd.replace(/\/+$/, '')}/.git`))
      if (main !== undefined) found = projectAt(main, all)
    }
    return found && found.dossier !== mine ? found : undefined
  }
  for (const e of others) if (same((await otherConfig($, e))?.depot, repo!)) return e
  for (const e of others) if (same(await cloudRepoOf($, e.dossier), repo!)) return e
  return undefined
}

/**
 * Le refus d'une carte du modèle qui vise un autre projet de l'annuaire sans task ouverte là-bas : son brief va dans la
 * boîte de ce projet, son Maestro ouvert est prévenu. Tout le reste passe (`undefined`), comme toute panne de l'annuaire ;
 * seule une roadmap visée illisible refuse : on ne devine pas.
 */
export async function elsewhereRefusal($: EngineInterface, e: unknown): Promise<string | undefined> {
  const card = e as Record<string, unknown>
  const title = card.title
  if (typeof title !== 'string' || title === '' || card.host !== undefined || card.proposal_id !== undefined) return undefined
  const cwd = typeof card.cwd === 'string' ? card.cwd : ''
  const repo = depotOf(card.repository)
  if (cwd === '' && repo === undefined) return undefined
  let found: { root: string; target: ProjectEntry }
  try {
    const root = await directoryDir($)
    if (!root) return undefined
    const target = await elsewhereTarget($, root, cwd, repo)
    if (!target) return undefined
    const text = await readOr($, `${target.roadmap}/ROADMAP.md`)
    if (text !== undefined && openThere(title, parseRoadmap(text, 'ROADMAP.md', (await otherConfig($, target))?.prefix))) return undefined
    found = { root, target }
  } catch {
    return undefined
  }
  const { root, target } = found
  let box: 'depose' | 'deja' | 'panne' = 'panne'
  let told = false
  let cut = false
  try {
    const { de } = await boxOrigin($, await readDirectory($, root))
    const str = (v: unknown) => (typeof v === 'string' ? v : undefined)
    const background = str(card.background)
    const prompt = str(card.prompt)
    const brief = elsewhereBrief({ title, ...(background !== undefined ? { background } : {}), ...(prompt !== undefined ? { prompt } : {}) })
    cut = brief.length > BOX_TEXT_MAX
    const dir = `${root}/${projectKey(target.dossier)}`
    box = (await depositBox($, dir, boxItem({ target, prompt: brief, de, le: localStamp(await clockOrDate($)) }))) ? 'depose' : 'deja'
    if (box === 'depose') told = await noticeMaestro($, dir, de.session, de)
  } catch {
    // boîte impossible à écrire : la note demande de donner le brief à la personne
  }
  return elsewhereNote({ title, projet: target.nom, person: person(), box, told, cut })
}

/** Prévient le Maestro ouvert du projet cible ; faux si aucun, archivé, refusé ou en panne. */
async function noticeMaestro($: EngineInterface, dir: string, ownId: string | undefined, de: BoxItem['de'], own = false): Promise<boolean> {
  try {
    const maestro = parseMaestroEntry(await readOr($, `${dir}/maestro.json`))
    if (!maestro || maestro.session === ownId) return false
    const fiche = await $.tool.call({ tool: GET_SESSION_TOOL, session_id: maestro.session })
    if (fiche.deny !== undefined || fiche.isError) return false
    if ((JSON.parse(fiche.text ?? '{}') as { isArchived?: unknown }).isArchived !== false) return false
    // #729 : l'avis se suit en silence (la boîte suffit) ; retenu par l'app, il ne compte pas comme prévenu.
    const sent = await sendTracked($, maestro.session, boxNotice(de, own), { kind: 'box' })
    return sent.deny === undefined && !sent.isError && !heldByMode(sent.text ?? '')
  } catch {
    return false
  }
}

/**
 * Chez Maestro, à son message : il s'inscrit comme le Maestro de son projet (`maestro.json`, si sa session diffère),
 * puis la boîte d'arrivée (20 éléments au plus) : les nouveaux entiers, les déjà donnés en une ligne. Les ids donnés
 * se gardent dans `blocksGivenAtom` (clé `boite`) : une compaction les redonne.
 */
export async function receiveBox($: EngineInterface): Promise<string | undefined> {
  if (await inCloud($)) return undefined
  const mine = await ownDirectoryOf($)
  if (!mine) return undefined
  const own = await readOwnSession($)
  if (own.id !== undefined && /^local_[0-9a-f-]{36}$/.test(own.id)) {
    const path = `${mine.dir}/maestro.json`
    if (parseMaestroEntry(await readOr($, path))?.session !== own.id) await $.fs.write(path, JSON.stringify({ session: own.id, titre: own.title }, null, 2) + '\n')
  }
  const names = (await $.fs.list(`${mine.dir}/boite`).catch(() => [])).filter(e => e.kind === 'file' && /^[a-z0-9-]{1,64}\.json$/.test(e.name)).map(e => e.name).sort()
  const items: BoxItem[] = []
  for (const name of names) {
    if (items.length >= BOX_READ_MAX) break
    const item = parseBoxItem(await readOr($, `${mine.dir}/boite/${name}`))
    if (item && `${item.id}.json` === name) items.push(item)
  }
  if (items.length === 0) return undefined
  items.sort((a, b) => a.le.localeCompare(b.le) || a.id.localeCompare(b.id))
  const script = `${$.plugin.root}/skills/maestro/scripts/annuaire.py`
  let text: string | undefined
  await onceGiven($, raw => {
    let given: Record<string, unknown> = {}
    try {
      const v: unknown = JSON.parse(raw)
      if (v && typeof v === 'object' && !Array.isArray(v)) given = v as Record<string, unknown>
    } catch {
      // vide ou illisible : tout se redonne
    }
    const ids = typeof given.boite === 'string' ? given.boite.split(',').filter(x => x !== '') : []
    text = arrivalText(items, ids, script, mine.dossier)
    return { text: '', next: JSON.stringify({ ...given, boite: items.map(i => i.id).join(',') }) }
  })
  return text
}

// --- Les gestes laissés à la personne (RM-890, lot B) ----------------------------------------------------------
// Chaque session écrit les siens dans son fichier d'état (`gestes/<session>`) : deux sessions qui finissent ensemble ne
// s'écrasent pas. Les faits sont à part (`gestes/faits`), écrits par un clic ou une PR fusionnée. Le panneau lit le
// dossier et n'en garde que les gestes de son projet (BBR, 2026-12-27). Rien ici ne lance une commande.

const GESTURES_DONE = 'faits'
/** Une PR dont on attend la fusion ne se redemande pas à GitHub avant ce temps, par session au panneau montré. */
const MERGE_ASK_MS = 3 * 60_000
/** Le temps d'« Annuler » après une coche. */
export const GESTURE_UNDO_MS = 10_000

type GesturesSeen = { files: Map<string, { stamp: string; key: string; value: unknown }>; sign: string }
let gesturesSeen: GesturesSeen | undefined
const mergeAsked = new Map<string, number>()

/** La fin d'un tour : les gestes que la réponse laisse à la personne, joints à ceux de cette session. Ne lève jamais. */
export async function keepGestures($: EngineInterface, answer: string): Promise<void> {
  const asked = askedIn(answer)
  if (asked.length === 0) return
  try {
    const session = await $.session.id()
    const project = (await sourceNow($))?.name ?? (await $.session.cwd()).split('/').filter(Boolean).pop() ?? 'Sans projet'
    const read = await stateRead($, 'gestes', session)
    await stateWrite($, 'gestes', session, joinAsked(gesturesOf(read.state === 'ok' ? read.value : undefined), asked, { session, project, at: await $.clock.now() }))
  } catch {
    // session ou disque illisibles : le geste reste dans la conversation
  }
}

/** Relit le dossier des gestes : un appel, puis les seuls fichiers changés. Vrai si quelque chose a bougé. */
async function readGestures($: EngineInterface): Promise<boolean> {
  const home = await homeDir($)
  if (!home) return false
  const dir = statePath(home, 'gestes', '').replace(/\/[^/]*$/, '')
  const now = await $.clock.now()
  const before = gesturesSeen
  const files: GesturesSeen['files'] = new Map()
  // Un dossier absent : personne n'a encore rien demandé.
  const listed = await $.fs.list(dir).catch(() => [])
  for (const f of listed) {
    if (f.kind !== 'file' || now - (f.mtimeMs ?? now) > GESTURE_KEEP_MS) continue
    const stamp = `${f.mtimeMs}:${f.size}`
    const kept = before?.files.get(f.name)
    if (kept?.stamp === stamp) {
      files.set(f.name, kept)
      continue
    }
    const text = await readOr($, `${dir}/${f.name}`)
    let key = ''
    try {
      key = String((JSON.parse(text ?? '') as { cle?: unknown }).cle ?? '')
    } catch {
      // lu pendant son écriture : le pas suivant le relit
    }
    const read = parseState(text, key)
    if (read.state === 'ok') files.set(f.name, { stamp, key, value: read.value })
    else if (kept) files.set(f.name, kept)
  }
  const sign = [...files].map(([name, f]) => `${name}:${f.stamp}`).sort().join('|')
  gesturesSeen = { files, sign }
  return sign !== (before?.sign ?? '')
}

/** Ce qui reste à faire de la main de la personne dans un projet, toutes ses sessions réunies. */
export async function gesturesNow($: EngineInterface, now: number, project: string): Promise<Gesture[]> {
  try {
    if (!gesturesSeen) await readGestures($)
  } catch {
    // dossier illisible : la section attend le pas suivant
  }
  const files = [...(gesturesSeen?.files.values() ?? [])]
  return leftOf(files.filter(f => f.key !== GESTURES_DONE).map(f => gesturesOf(f.value).filter(g => g.project === project)), doneOf(files.find(f => f.key === GESTURES_DONE)?.value), now)
}

/** Les écritures des gestes faits, l'une après l'autre : deux coches rapprochées comptent toutes les deux. */
let tickingGestures: Promise<void> = Promise.resolve()

/** Coche (`at`) ou décoche des gestes pour toutes les sessions, puis redessine. */
export function markGestures($: EngineInterface, keys: readonly string[], at: number | undefined): Promise<void> {
  tickingGestures = tickingGestures.then(async () => {
    try {
      const read = await stateRead($, 'gestes', GESTURES_DONE)
      const now = await $.clock.now()
      const done = Object.fromEntries(Object.entries(doneOf(read.state === 'ok' ? read.value : undefined)).filter(([, t]) => now - t <= GESTURE_KEEP_MS))
      for (const key of keys) {
        if (at === undefined) delete done[key]
        else done[key] = at
      }
      await stateWrite($, 'gestes', GESTURES_DONE, done)
      gesturesSeen?.files.clear()
      await readGestures($)
      await update($, liveVersionAtom, v => v + 1)
    } catch {
      // disque illisible : le geste reste affiché, il se recoche
    }
  })
  return tickingGestures
}

/** Un pas complet : les gestes d'une autre session, et les PR fusionnées entre-temps, qui s'enlèvent seules. */
async function gestureStep($: EngineInterface): Promise<void> {
  try {
    if (await readGestures($)) await update($, liveVersionAtom, v => v + 1)
    const project = (knownSource ?? (await sourceNow($)))?.name
    if (project === undefined) return
    const now = await $.clock.now()
    const gone: string[] = []
    for (const g of await gesturesNow($, now, project)) {
      const ref = pullOf(g)
      if (!ref || now - (mergeAsked.get(g.key) ?? 0) < MERGE_ASK_MS) continue
      mergeAsked.set(g.key, now)
      const pr = (await runGh($, ['pr', 'view', ref.n, '-R', ref.repo, '--json', 'state'])) as { state?: unknown } | undefined
      if (pr?.state === 'MERGED' || pr?.state === 'CLOSED') gone.push(g.key)
    }
    if (gone.length > 0) await markGestures($, gone, now)
  } catch {
    // dossier, horloge ou GitHub muets : le pas suivant réessaie
  }
}

/** Une coche : le geste part pour toutes les sessions, et « Annuler » reste le temps de `GESTURE_UNDO_MS`. */
export async function tickGesture($: EngineInterface, g: Gesture): Promise<void> {
  const now = await $.clock.now()
  const until = now + GESTURE_UNDO_MS
  await setView($, v => ({ gestures: { ...v.gestures, done: { key: g.key, say: g.say, until } } }))
  await markGestures($, [g.key], now)
  $.clock.after(GESTURE_UNDO_MS, () => void setView($, v => (v.gestures?.done?.until === until ? { gestures: { ...v.gestures, done: undefined } } : {})).catch(() => undefined))
}

export async function untickGesture($: EngineInterface, key: string): Promise<void> {
  await setView($, v => ({ gestures: { ...v.gestures, done: undefined } }))
  await markGestures($, [key], undefined)
}

/** Copie la commande d'un geste ; « Copié » le dit deux secondes. Une copie refusée se dit en toast. */
export async function copyGesture($: EngineInterface, g: Gesture): Promise<void> {
  if (g.copy === undefined) return
  const copied = await $.ui.copy({ text: g.copy }).then(r => r.isCopied, () => false)
  if (!copied) return void $.ui.toast('La copie a été refusée : déplie le geste pour lire la commande.')
  await setView($, v => ({ gestures: { ...v.gestures, copied: g.key } }))
  $.clock.after(2_000, () => void setView($, v => (v.gestures?.copied === g.key ? { gestures: { ...v.gestures, copied: undefined } } : {})).catch(() => undefined))
}

// --- La note « Pour la personne » du compte rendu (#640) -------------------------------------------------------
// La puce « Pour <la personne> » du compte rendu d'une fille de Maestro (les cas à regarder, avec leurs sous-puces) est
// gardée pour lui dans le store ; il la reçoit à chaque tour de la personne, jusqu'à ce que sa réponse la reprenne.

const PERSON_NOTES_KEY = 'maestro-person-notes'
/** Une note non dite tombe après sept jours, ou après cinq fois redonnée. */
const PERSON_NOTE_MAX_MS = 7 * 24 * 3600 * 1000
const PERSON_NOTE_MAX_GIVEN = 5

type KeptPersonNote = { lot: string; from: string; fromTitle: string; label: string; text: string; subs?: string[]; at: number; given: number }

/** Les notes données à Maestro à ce tour, que sa réponse doit reprendre pour les faire tomber. */
let personNotesGiven: { from: string; text: string }[] = []

async function loadPersonNotes($: EngineInterface): Promise<KeptPersonNote[]> {
  const stored = await storeGet($, PERSON_NOTES_KEY)
  if (!Array.isArray(stored)) return []
  return stored.filter((k): k is KeptPersonNote => {
    const v = k as Partial<KeptPersonNote> | null
    return (
      !!v &&
      typeof v.lot === 'string' &&
      typeof v.from === 'string' &&
      typeof v.text === 'string' &&
      typeof v.at === 'number' &&
      typeof v.given === 'number' &&
      (v.subs === undefined || (Array.isArray(v.subs) && v.subs.every(x => typeof x === 'string')))
    )
  })
}

/**
 * La fin du tour d'une fille de Maestro : sa note « Pour la personne » est gardée pour lui, une par session.
 * Sans note, aucun appel ; aucune panne ne bloque le tour.
 */
export async function keepPersonNote($: EngineInterface, answer: unknown): Promise<void> {
  const block = typeof answer === 'string' ? readReportBlock(answer) : undefined
  const note = block ? reportPersonNote(block.lines) : undefined
  if (!note) return
  try {
    if (!(await parentIsMaestro($))) return
    const me = await ownParent($)
    if (!me) return
    const kept = await loadPersonNotes($)
    const subs = note.subs ?? []
    const same = kept.find(k => k.from === me.id && k.lot === me.parent && k.text === note.text && (k.subs ?? []).join('\n') === subs.join('\n'))
    if (same) return
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    const title = ran.deny === undefined && !ran.isError ? sessionTitleIn(ran.text ?? '') : ''
    const at = await clockOrDate($)
    const fresh: KeptPersonNote = { lot: me.parent, from: me.id, fromTitle: title || me.id, label: note.label, text: note.text, ...(subs.length > 0 ? { subs } : {}), at, given: 0 }
    await storeSet($, PERSON_NOTES_KEY, [...kept.filter(k => k.from !== me.id), fresh])
  } catch {
    // store ou fiche illisible : la note reste dans le compte rendu, que Maestro lit
  }
}

/**
 * Chez Maestro, à chaque tour de la personne (pas un réveil) : les notes « Pour la personne » de ses sessions pas encore
 * reprises. Une note trop vieille ou déjà redonnée cinq fois tombe. Appelée seulement quand le message a déjà lu que la
 * session est Maestro.
 */
export async function receivePersonNotes($: EngineInterface): Promise<string | undefined> {
  const kept = await loadPersonNotes($)
  if (kept.length === 0) return undefined
  const id = (await readOwnSession($)).id
  const now = await clockOrDate($)
  const live = kept.filter(k => now - k.at <= PERSON_NOTE_MAX_MS && k.given < PERSON_NOTE_MAX_GIVEN)
  const mine = live.filter(k => k.lot === id)
  const next = live.map(k => (mine.includes(k) ? { ...k, given: k.given + 1 } : k))
  if (mine.length > 0 || live.length !== kept.length) await storeSet($, PERSON_NOTES_KEY, next)
  personNotesGiven = mine.map(k => ({ from: k.from, text: k.text }))
  return personNotesText(mine)
}

/** La fin du tour de Maestro : une note donnée à ce tour que sa réponse reprend tombe. Sans note donnée, aucun appel. */
export async function settlePersonNotes($: EngineInterface, answer: unknown, aborted: boolean): Promise<void> {
  const given = personNotesGiven
  personNotesGiven = []
  if (given.length === 0 || aborted || typeof answer !== 'string') return
  try {
    const kept = await loadPersonNotes($)
    const rest = kept.filter(k => !(given.some(g => g.from === k.from && g.text === k.text) && personNoteSaid(k, answer)))
    if (rest.length !== kept.length) await storeSet($, PERSON_NOTES_KEY, rest)
  } catch {
    // store illisible : la note revient au tour suivant
  }
}

/** La clé du dernier état dit à Maestro : le même ne repart pas tant qu'aucun vrai message n'a relancé la session. */
export let toldMaestro: string | undefined
/** Écrit `toldMaestro` depuis un autre module : un import ne s'écrit pas (#646). */
export function setToldMaestro(v: typeof toldMaestro): typeof toldMaestro {
  return (toldMaestro = v)
}

/** Ce que la boîte de fin du tour a dit (récap et question), lu à la fin du tour. */
export let wakeBox: { recap?: string; ask?: string } = {}
/** Écrit `wakeBox` depuis un autre module : un import ne s'écrit pas (#646). */
export function setWakeBox(v: typeof wakeBox): typeof wakeBox {
  return (wakeBox = v)
}

/** L'heure du moteur, sinon celle du processus : une horloge en panne ne coupe pas le suivi (#347). */
export async function clockOrDate($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Date.now()
  }
}

/**
 * Le travail de fond en vol à la fin du tour (#347) : le `background_tasks` du Stop du même tour fait foi ;
 * sans lui (Stop sauté), les agents de `$.agent.list()` et les commandes suivies depuis moins d'une heure.
 * Ne lève jamais : une panne ou un refus compte pour « rien en vol ».
 */
export async function inFlight($: EngineInterface, turnId: string): Promise<BackgroundWork | undefined> {
  try {
    if (stopTurn.id === turnId && Array.isArray(stopTurn.background)) return backgroundWork({ stopTasks: stopTurn.background })
    let agents: unknown = []
    try {
      agents = await $.agent.list()
    } catch {
      agents = []
    }
    const now = await clockOrDate($)
    backgroundShells = new Map([...backgroundShells].filter(([, at]) => now - at < BACKGROUND_SHELL_MAX_MS))
    return backgroundWork({ agents, commands: [...backgroundShells.keys()] })
  } catch {
    return undefined
  }
}

/**
 * Un message que le panneau envoie lui-même (#718) : la réponse « undelivered » ou « unconfirmed » se suit comme celle
 * d'un envoi du modèle (#675), que le hook de l'outil ne voit pas (origine du plugin). Rend la réponse telle quelle ;
 * lève comme `$.tool.call`. Jamais pour le renvoi du suivi lui-même.
 */
export async function sendTracked($: EngineInterface, to: string, message: string, carried?: LostMail['carried']): Promise<ToolCallResult> {
  const ran = await $.tool.call({ tool: SEND_MESSAGE_TOOL, session_id: to, message })
  if (ran.deny !== undefined || ran.isError) return ran
  // #729 : un message porté et retenu par l'app (modes différents) ne se suit pas : l'appelant le tient pour non remis.
  if (carried !== undefined && heldByMode(ran.text ?? '')) return ran
  await noteLostMail($, ran.text ?? '', message, to, carried).catch(() => undefined)
  return ran
}

/**
 * Une session lancée par Maestro lui dit, par message, l'état où elle s'arrête (#131) : l'app ne le
 * réveille que quand toutes ses sessions sont au repos. Une fois par état ; rien sans Maestro pour
 * parent ; aucune panne (fiche, message refusé) ne bloque le tour.
 */
export async function tellMaestro($: EngineInterface, said: ChildWake | (() => Promise<ChildWake>)): Promise<void> {
  if (typeof said !== 'function' && said.key === toldMaestro) return
  try {
    if (!(await parentIsMaestro($))) return
    // Lue seulement chez une fille de Maestro : le travail de fond coûte un appel au moteur (#347).
    const wake = typeof said === 'function' ? await said() : said
    if (wake.key === toldMaestro || !wakesMaestro(wake)) return
    const me = await ownParent($)
    if (!me) return
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    const fiche = ran.deny === undefined && !ran.isError ? (JSON.parse(ran.text ?? '{}') as { title?: unknown; branch?: unknown }) : {}
    const child = {
      id: me.id,
      title: typeof fiche.title === 'string' ? fiche.title : '',
      ...(typeof fiche.branch === 'string' && fiche.branch !== '' ? { branch: fiche.branch } : {}),
    }
    // #528 : le gardien ne réveille pas Maestro à chaque fin de tour ; il lui écrit lui-même ses livraisons.
    if (isGardienSession(child.title)) return
    const source = await sourceNow($).catch(() => undefined)
    const travail = sessionWork(source)
    // RM-881 : dans un projet inscrit, une « prête à fusionner » se dépose chez le livreur et personne n'est réveillé ; tout
    // autre code, une panne ou une branche inconnue : le chemin d'après. Une « prête à clore » n'a rien à fusionner. La PR
    // que nomme le compte rendu d'abord : la session a pu changer de branche pour sa PR suivante (PR 528).
    if (wake.kind === 'ready' && delivers(source) && !closeVerdict(wake.said)) {
      const root = source.root ?? source.dir
      const pr = reportedPr(wake.block, await cloudRepoOf($, root, projectSettings(source).depot))
      const at = deliveryRoot(source) // RM-894
      const id = sessionTitleId(child.title)
      if ((pr !== undefined || child.branch !== undefined) && (await runDelivery($, at, depositArgs({ root: at, ...(pr !== undefined ? { pr } : { branch: child.branch }), session: me.id, maestro: me.parent, ...(id ? { id } : {}) })))) {
        toldMaestro = wake.key
        return
      }
    }
    // #528 : une livraison à faire va au gardien ouvert de son Maestro, sinon à celui du projet (RM-871) ; aucun, ou
    // message refusé : à Maestro.
    if (goesToGardien(wake.kind)) {
      const gardien = gardienOf((await readListRows($)).rows, me.parent, (await sourceNow($).catch(() => undefined))?.match)
      if (gardien !== undefined && gardien !== me.id) {
        const toGardien = await sendTracked($, gardien, childWakeText(wake, child, { maestro: me.parent }, travail))
        if (toGardien.deny === undefined && !toGardien.isError) {
          toldMaestro = wake.key
          return
        }
      }
    }
    const sent = await sendTracked($, me.parent, childWakeText(wake, child, undefined, travail))
    if (sent.deny === undefined && !sent.isError) toldMaestro = wake.key
  } catch {
    // fiche illisible ou outil absent : Maestro l'apprendra par l'app ou au message suivant
  }
}

const refusals = new RefusalCount()

/**
 * Le sort d'un appel du modèle (RM-857) : le troisième refus de la même commande se dit à Maestro, une fois ; un message
 * raté se retente au refus suivant. Rien sans Maestro pour parent ; aucune panne ne touche la réponse de l'outil.
 */
export async function noteRefusal($: EngineInterface, call: object, denied: boolean): Promise<void> {
  if (!denied) return refusals.passed(call)
  if (!refusals.refused(call)) return
  try {
    if (!(await parentIsMaestro($))) return
    const me = await ownParent($)
    if (!me) return
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    const title = ran.deny === undefined && !ran.isError ? sessionTitleIn(ran.text ?? '') : ''
    const sent = await sendTracked($, me.parent, refusalText({ id: me.id, title }, call))
    if (sent.deny !== undefined || sent.isError) refusals.missed(call)
  } catch {
    refusals.missed(call)
  }
}

/**
 * Une note d'enfant lue du store ; illisible, aucune : une étape ou une question d'un autre format
 * ferait lever la lecture du parent et couperait les nouvelles de tous ses enfants (#90).
 */
function childStatusOf(value: unknown): ChildStatus | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const v = value as { steps?: unknown; question?: unknown }
  if (!Array.isArray(v.steps) || !v.steps.every(isChildStep)) return undefined
  if (v.question !== undefined) {
    const q = v.question as { text?: unknown; since?: unknown } | null
    if (typeof q !== 'object' || q === null || typeof q.text !== 'string' || typeof q.since !== 'number' || !Number.isFinite(q.since)) return undefined
  }
  // Un contexte d'un autre format tombe seul : la note garde ses étapes (#157).
  let out = value as ChildStatus
  if ((value as { context?: unknown }).context !== undefined && !contextUseOf((value as { context?: unknown }).context)) {
    const { context: _, ...rest } = out
    out = rest
  }
  // RM-411, lot H : de même la question en court ; la fiche la relit alors sur la question.
  if (out.question?.short !== undefined && typeof out.question.short !== 'string') {
    const { short: _, ...question } = out.question
    out = { ...out, question }
  }
  // #384 : un verdict ou une attente mal formés tombent seuls, la note garde ses étapes.
  if (out.ready !== undefined && typeof out.ready !== 'boolean') {
    const { ready: _, ...rest } = out
    out = rest
  }
  if (out.waits !== undefined && typeof out.waits !== 'string') {
    const { waits: _, ...rest } = out
    out = rest
  }
  if (out.after !== undefined && !(Array.isArray(out.after) && out.after.every(a => typeof a === 'string'))) {
    const { after: _, ...rest } = out
    out = rest
  }
  if (out.release !== undefined && typeof out.release !== 'boolean') {
    const { release: _, ...rest } = out
    out = rest
  }
  return out
}

/** La note sans sa question : l'outil a rendu sa réponse, ou le tour a repris. */
export function withoutQuestion(s: ChildStatus): ChildStatus {
  const { question: _, ...rest } = s
  return rest
}

/** Les notes de cette session, l'une après l'autre : deux outils du même message ne s'écrasent pas (#90). */
let noting: Promise<void> = Promise.resolve()

/**
 * Change la note de cette session, si elle a un parent ; une erreur, horloge comprise, ne bloque
 * jamais l'outil. Chaque note attend la précédente : elle relit ce que l'autre vient d'écrire.
 * `keepAt` garde l'heure de la note (#157 : le contexte n'est pas une nouvelle de ses étapes) ; un
 * `change` qui rend la note telle quelle n'écrit rien.
 */
export function noteChild($: EngineInterface, change: (s: ChildStatus, now: number) => ChildStatus, opts: { keepAt?: boolean } = {}): Promise<void> {
  noting = noting.then(async () => {
    try {
      const me = await ownParent($)
      if (!me) return
      const key = `${CHILD_STATUS_PREFIX}${me.id}`
      // Lu frais, sans la garde d'une seconde : le fichier (RM-817) et le store, qu'écrit une version d'avant ; la note
      // la plus récente l'emporte, le fichier à égalité.
      const read = await stateRead($, 'child-status', me.id)
      const own = childStatusOf(read.state === 'ok' ? read.value : undefined)
      const old = childStatusOf(await storeGet($, key))
      const prev = (own && old && old.at > own.at ? old : (own ?? old)) ?? { steps: [], at: 0 }
      const now = await $.clock.now()
      const changed = change(prev, now)
      if (changed === prev) return
      const next = { ...changed, at: opts.keepAt && prev.at > 0 ? prev.at : now }
      if (!(await stateFile($, 'child-status', me.id))) await storeSet($, key, next)
      // Une écriture en panne perd la note cette fois : le store ne la reprend pas.
      else if (await stateWrite($, 'child-status', me.id, next)) keepChildNote(key, next)
    } catch {
      // fiche, horloge ou store illisible : rien de noté, l'outil passe
    }
  })
  return noting
}

/** Les pas qui comptent encore les agents (RM-411, lot F) : au chargement, qui a pu les perdre de vue, et dès qu'un part ; trois comptes à zéro d'affilée arrêtent, un agent pouvant mettre un pas à paraître. */
const AGENTS_LOOK = 3
let agentsLook = AGENTS_LOOK
/** Le compte que porte la note de cette session, et son heure. */
let agentsNoted: { n: number; at: number } | undefined

/** Un agent part, un tour commence ou finit : la minuterie les compte jusqu'à ce qu'il n'en reste aucun. */
export function lookForAgents(): void {
  agentsLook = AGENTS_LOOK
}

/**
 * Un pas du compte des agents (RM-411, lot F), écrit dans la note de cette session que la fiche de la task lit ailleurs.
 * Sans agent lancé, aucun appel au moteur ; une liste illisible ne dit rien et le compte d'avant vieillit seul.
 */
async function countAgents($: EngineInterface): Promise<void> {
  if (agentsLook <= 0) return
  let n: number | undefined
  try {
    n = agentsAtWork(await $.agent.list())
  } catch {
    // moteur sans liste d'agents : rien à compter
  }
  if (n) agentsLook = AGENTS_LOOK
  else agentsLook--
  if (n === undefined) return
  const now = await clockOrDate($)
  if (n === (agentsNoted?.n ?? -1) && (n === 0 || now - (agentsNoted as { at: number }).at < AGENTS_AGAIN_MS)) return
  const count = { n, at: now }
  await noteChild(
    $,
    s => {
      if (s.at === 0) return s
      agentsNoted = count
      if (n > 0) return { ...s, agents: count }
      if (s.agents === undefined) return s
      const { agents: _, ...rest } = s
      return rest
    },
    { keepAt: true },
  )
}

/** Un appel d'un sous-agent : son état n'est pas celui de la session. */
export function fromAgent(e: unknown): boolean {
  return (e as { agentId?: unknown }).agentId !== undefined
}

/** Ce que le parent lit de sa roadmap pour juger ses enfants : les numéros ouverts et clos, le `mode` qui force, ses dossiers. */
type ParentLines = { open: Set<string>; done: Set<string>; fait?: Map<string, string | undefined>; occurrences?: Map<string, string[]>; mode?: Mode; match: string[]; attend: Map<string, string | undefined>; me: string[]; prefix?: string }

/** git lit le dossier d'un enfant en 5 s au plus : le message de Bertrand attend la réponse (#90). */
const GIT_TIMEOUT_MS = 5_000

/**
 * Le code de sortie d'une commande git dans le dossier d'un enfant, et sa sortie. Sans verrou
 * optionnel : lire l'état ne prend pas l'index d'une session qui y travaille. Passé le délai, rejette.
 */
async function gitIn($: EngineInterface, cwd: string, ...args: string[]): Promise<{ code: number; out: string }> {
  const ran = await $.process.run(['git', '--no-optional-locks', '-C', cwd, ...args], { timeoutMs: GIT_TIMEOUT_MS })
  return { code: ran.exitCode, out: ran.stdout }
}

/** Comme `gitIn`, mais gardé entre deux outils (`gitOnce`, #523) : pour le dépôt de la session, pas pour les dossiers des enfants. */
async function gitInOnce($: EngineInterface, cwd: string, ...args: string[]): Promise<{ code: number; out: string }> {
  const ran = await gitOnce($, ['--no-optional-locks', '-C', cwd, ...args], { timeoutMs: GIT_TIMEOUT_MS })
  return { code: ran.exitCode, out: ran.stdout }
}

/**
 * Ce que dit la fiche d'un enfant pour juger son dossier : distante ou locale (`undefined` : fiche
 * illisible), et sa branche de base, celle d'où l'app a tiré son worktree (`main` sans elle).
 */
async function childFiche($: EngineInterface, id: string): Promise<{ remote?: boolean; base: string }> {
  try {
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: id })
    if (ran.deny !== undefined || ran.isError) return { base: 'main' }
    const fiche = JSON.parse(ran.text ?? '') as { isRemote?: unknown; sourceBranch?: unknown }
    return {
      ...(typeof fiche.isRemote === 'boolean' ? { remote: fiche.isRemote } : {}),
      base: typeof fiche.sourceBranch === 'string' && fiche.sourceBranch !== '' ? fiche.sourceBranch : 'main',
    }
  } catch {
    return { base: 'main' }
  }
}

/** Le dossier qui contient celui-ci (`/` à la racine). */
function parentDir(path: string): string {
  const trimmed = path.replace(/\/+$/, '')
  const at = trimmed.lastIndexOf('/')
  return at > 0 ? trimmed.slice(0, at) : '/'
}

/**
 * Ce que le parent sait d'un enfant qui ne tourne pas, pour le dire fini (l'archivage nettoie son
 * worktree : un doute ne dit jamais fini). La ligne `#N` de son titre ne compte que si l'enfant
 * travaille dans le projet du parent (deux roadmaps ont chacune leur #76) ; close, ses commits
 * doivent aussi être arrivés, dans sa base ou poussés sur leur branche distante. Sans ligne, sa
 * branche à lui (pas sa base) fusionnée, et sa liste d'étapes toute faite. Sa base est celle de sa
 * fiche (`sourceBranch`), sinon `main` (#90). Sans code (#176), un enfant dans le dossier partagé du
 * projet est jugé par sa ligne seule. Une session distante ne se juge pas par le git d'ici. Une
 * question encore vivante ou un enfant ouvert suffisent à dire non : git ne tourne pas pour rien.
 */
async function finishedFacts(
  $: EngineInterface,
  child: ChildRow,
  status: ChildStatus | undefined,
  openChildren: number,
  lines: () => Promise<ParentLines | undefined>,
): Promise<FinishedFacts> {
  const id = sessionTitleId(child.title)
  const facts: FinishedFacts = { running: child.running, question: liveQuestion(status, child) !== undefined, openChildren, dirty: undefined, landed: undefined, ...(id ? { line: `#${id}` } : {}) }
  // RM-902 : une question posée avant son dernier message la garde ouverte aussi.
  if (!facts.question && awaitedQuestions(await storeGetKept($, awaitsPersonKey(child.id)).catch(() => undefined)).length > 0) facts.question = true
  if (facts.running || facts.question || openChildren > 0 || !child.cwd) return facts
  const cwd = child.cwd
  const known = await lines()
  const inProject = known !== undefined && known.match.some(prefix => cwd.startsWith(prefix))
  const line = id && inProject && (known.done.has(id) || known.open.has(id)) ? (known.done.has(id) ? 'closed' : 'open') : undefined
  if (line === 'closed' && id && resumedAfterClose(status?.steps ?? [], known?.fait?.get(id))) return { ...facts, resumed: true }
  // Sans code (#76, #176) : les sessions partagent le dossier du projet, sans branche ; seule la ligne
  // compte. Le dossier de l'enfant le dit, sauf `mode` de la roadmap qui force.
  if (inProject && !cwd.includes('/.claude/worktrees/') && (known?.mode ?? (await detectWork($, cwd))) === 'projet') {
    facts.dirty = 0
    if (line) facts.landed = line === 'closed'
    return facts
  }
  const fiche = await childFiche($, child.id)
  if (fiche.remote === true) {
    facts.remote = true
    return facts
  }
  try {
    if (!(await $.fs.exists(cwd))) {
      // Plus de dossier : rien à perdre au nettoyage s'il a été retiré (son dossier parent est là)
      // d'une session locale ; la ligne close suffit. Un volume démonté, une fiche illisible : le doute.
      if (fiche.remote === false && (await $.fs.exists(parentDir(cwd)))) {
        facts.dirty = 0
        if (line) facts.landed = line === 'closed'
      }
      return facts
    }
    // Les fichiers non suivis comptent, quel que soit le réglage git (`status.showUntrackedFiles`).
    const st = await gitIn($, cwd, 'status', '--porcelain', '--untracked-files=normal')
    facts.dirty = st.code === 0 ? st.out.split('\n').filter(l => l.trim() !== '').length : undefined
    if (facts.dirty !== 0) return facts
    const inBase = (await gitIn($, cwd, 'merge-base', '--is-ancestor', 'HEAD', fiche.base)).code
    if (line === 'open') {
      facts.landed = false
    } else if (line === 'closed') {
      // Ligne close, mais un correctif commité après se perdrait : dans la base, ou poussé, sinon pas fini.
      if (inBase === 0 || (await gitIn($, cwd, 'rev-list', '--count', '@{u}..HEAD')).out.trim() === '0') {
        facts.landed = true
      } else {
        const ahead = await gitIn($, cwd, 'rev-list', '--count', `${fiche.base}..HEAD`)
        facts.landed = false
        if (ahead.code === 0 && /^\d+$/.test(ahead.out.trim())) facts.ahead = Number(ahead.out.trim())
      }
    } else {
      // Sans ligne : HEAD dans la base ne prouve rien d'une session sur sa base ou qui n'a rien fait.
      const own = child.branch !== undefined && child.branch !== fiche.base && child.branch !== 'main'
      const allDone = (status?.steps.length ?? 0) > 0 && (status?.steps ?? []).every(s => s.status === 'completed')
      facts.landed = inBase === 0 ? own && allDone : inBase === 1 ? false : undefined
    }
  } catch {
    // git ou fichier illisible : le doute ne dit jamais fini
  }
  return facts
}

/** Les silences déjà dits et les messages envoyés d'un parent, relus du store ; une entrée illisible n'y est pas. */
function relaunchesOf(stored: unknown): Record<string, ChildRelaunch> {
  const out: Record<string, ChildRelaunch> = {}
  if (typeof stored !== 'object' || stored === null) return out
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (typeof v === 'object' && v !== null && typeof (v as ChildRelaunch).at === 'number') out[k] = v as ChildRelaunch
  }
  return out
}

/** Les envois se notent l'un après l'autre : deux messages du même tour ne s'écrasent pas. */
let sending: Promise<void> = Promise.resolve()

/**
 * Le modèle vient d'écrire à une session (F363) : l'heure se garde sous la cible telle qu'elle est écrite, identifiant ou
 * nom ; `childAlertContext` la rattache à l'enfant et oublie le reste. Seulement chez un parent qui suit déjà des silences.
 */
export function noteSentTo($: EngineInterface, target: unknown): Promise<void> {
  sending = sending.then(async () => {
    try {
      if (typeof target !== 'string' || target === '') return
      const own = (await readOwnSession($)).id
      if (!own) return
      const key = `${CHILD_ALERTED_PREFIX}${own}`
      const stored = await storeGet($, key)
      if (stored === undefined) return
      const to = target.replace(/ \[[^\]]*\]$/, '')
      const kept = relaunchesOf(stored)
      await storeSet($, key, { ...kept, [to]: { at: 0, ...kept[to], sent: await $.clock.now() } })
    } catch {
      // horloge ou store illisible : le silence se redira « pas encore relancée »
    }
  })
  return sending
}

/**
 * L'alerte du parent (#84) : ses enfants qui coincent ou sont à archiver, rien quand tout avance ou
 * qu'il n'a pas d'enfant. Note les silences dits, pour n'en dire qu'un par arrêt ; `prompt`, le message qui
 * ouvre ce tour, a pu déjà en dire un (le réveil des quinze minutes, F363).
 */
export async function childAlertContext($: EngineInterface, prompt = ''): Promise<string | undefined> {
  // Les archivées comprises : le filet de #124 voit un enfant archivé avant la clôture de sa ligne.
  const listed = await sessionRead($, { tool: LIST_SESSIONS_TOOL, linked: true, include_archived: true, limit: LIST_LIMIT })
  if (listed.deny !== undefined || listed.isError) return undefined
  const rows: unknown = JSON.parse(listed.text ?? '[]')
  if (!Array.isArray(rows)) return undefined
  // La liste exclut cette session : une rangée lancée par une session absente de la liste est peut-être
  // son enfant. Sans aucune, pas d'enfant, et la fiche ne se lit pas (un message reste léger).
  const ids = new Set(rows.map(r => (r as { sessionId?: unknown } | null)?.sessionId))
  if (!rows.some(r => typeof (r as { startedBy?: unknown } | null)?.startedBy === 'string' && !ids.has((r as { startedBy: string }).startedBy))) return undefined
  const id = (await readOwnSession($)).id
  if (!id) return undefined
  const children = childrenOf(rows, id)
  let archived: ChildRow[] = []
  // #617 : le gardien de ce Maestro est archivé, aucun autre n'est ouvert : le rouvrir, sauf si la personne l'a fermé.
  let reopen: string | undefined
  try {
    const now = await $.clock.now()
    archived = archivedChildrenOf(rows, id, now)
    const match = (await sourceNow($).catch(() => undefined))?.match
    const lost = archivedGardien(rows, id, now, undefined, match)
    if (lost !== undefined) {
      const closed = await storeGet($, `gardien-closed:${id}`)
      const kept = archivedGardien(rows, id, now, typeof closed === 'string' ? closed : undefined, match)
      if (kept !== undefined) reopen = archivedGardienText(kept)
    }
  } catch {
    // horloge ou store illisible : pas de filet ce message-ci
  }
  if (children.length === 0 && archived.length === 0) return reopen
  let known: Promise<ParentLines | undefined> | undefined
  const lines = () => {
    known ??= (async () => {
      const source = await sourceNow($)
      if (!source) return undefined
      const ids = (tasks: Task[] | string) => new Set(typeof tasks === 'string' ? [] : tasks.flatMap(t => (t.id ? [t.id] : [])))
      const open = await load($, files(source).open, 'ROADMAP.md')
      // #245 : l'`attend:` de chaque ligne ouverte, pour la clôture partielle.
      const attend = new Map(typeof open === 'string' ? [] : open.flatMap(t => (t.id && !t.done ? [[t.id, t.attend] as const] : [])))
      const done = await load($, files(source).done, 'ROADMAP-fait.md')
      // #395 : le `fait:` de chaque ligne close, pour voir une session qui reprend après la clôture.
      const fait = new Map(typeof done === 'string' ? [] : done.flatMap(t => (t.id ? [[t.id, t.fait] as const] : [])))
      // #602 : les `fait:` des occurrences closes de chaque récurrente, citée par `src:#N`.
      const occurrences = occurrencesBySrc(typeof done === 'string' ? [] : done)
      return { open: ids(open), done: ids(done), fait, occurrences, ...(forcedWork(source) ? { mode: forcedWork(source) } : {}), match: source.match, attend, me: [...source.me], ...(source.prefix ? { prefix: source.prefix } : {}) }
    })()
    return known
  }
  const statuses: Record<string, ChildStatus | undefined> = {}
  const finished: Record<string, { ok: boolean; why?: string }> = {}
  // Tous les enfants à la fois (#90) : le message de Bertrand attend le plus lent, pas leur somme.
  // Un enfant illisible compte sans note et pas fini ; il ne coupe pas les nouvelles des autres.
  await Promise.all(
    children.map(async child => {
      try {
        statuses[child.id] = childStatusOf(await readChildNote($, child.id))
      } catch {
        statuses[child.id] = undefined
      }
      if (child.running) return
      try {
        finished[child.id] = finishedCheck(await finishedFacts($, child, statuses[child.id], childrenOf(rows, child.id).length, lines))
      } catch {
        // roadmap ou fiche illisible : le doute ne dit jamais fini
      }
    }),
  )
  const alertedKey = `${CHILD_ALERTED_PREFIX}${id}`
  // Un envoi du tour d'avant finit de se noter.
  await sending
  const stored = await storeGet($, alertedKey)
  const alerted = relaunchesOf(stored)
  // F363 : un message s'envoie à l'identifiant d'un enfant ou à son nom court.
  for (const r of rows as ({ sessionId?: unknown; name?: unknown } | null)[]) {
    const sent = typeof r?.name === 'string' ? alerted[r.name]?.sent : undefined
    if (sent === undefined || typeof r?.sessionId !== 'string') continue
    const own = alerted[r.sessionId]
    alerted[r.sessionId] = { at: 0, ...own, sent: Math.max(sent, own?.sent ?? 0) }
  }
  for (const child of children) {
    if (!stallSaid(prompt, child.id)) continue
    const status = statuses[child.id]
    const said = relaunchState(alerted[child.id], status, child)
    const step = stepLabel(status?.steps ?? [])
    const sent = alerted[child.id]?.sent
    alerted[child.id] = { at: childStop(status, child), ...(step ? { step } : {}), ...(said ? { said, ...(sent !== undefined ? { sent } : {}) } : {}) }
  }
  // #245 : la ligne encore ouverte de chaque enfant au repos qui a fini ses étapes, pour la clôture partielle. RM-871 : et
  // de celui qui se tait depuis 15 min, dont la ligne ou le récap dit peut-être quelle task il attend.
  const openLines: Record<string, { id: string; attend?: string }> = {}
  let me: string[] = []
  let openIds: ReadonlySet<string> | undefined
  let prefix: string | undefined
  const now = await $.clock.now()
  const resting = children.filter(c => !c.running && (now - c.lastActivityAt >= STUCK_MS || ((statuses[c.id]?.steps.length ?? 0) > 0 && (statuses[c.id]?.steps ?? []).every(s => s.status === 'completed'))))
  if (resting.length > 0) {
    try {
      const known = await lines()
      if (known) {
        me = known.me
        openIds = new Set([...known.attend.keys()].filter(n => !known.done.has(n)))
        prefix = known.prefix
        for (const c of resting) {
          const n = sessionTitleId(c.title)
          if (n && known.attend.has(n) && !known.done.has(n)) openLines[c.id] = { id: n, ...(known.attend.get(n) ? { attend: known.attend.get(n) as string } : {}) }
        }
      }
    } catch {
      // roadmap illisible : les nouvelles d'avant, sans la clôture partielle
    }
  }
  // #678 : le point de reprise de chaque enfant au repos ou qui a posé une question, pour le mettre en sommeil à 1 h d'attente.
  const points = await restingPoints($, children, statuses)
  // #366 (reste) : une session « Tester #N » qui traîne ne fait pas de nouvelle « prête » ni « silencieuse ».
  const alerts = withoutTests(childAlerts({ children: withoutGardien(children), statuses, finished, alerted, now, lines: openLines, me, points: points.alive, ...(openIds ? { openIds } : {}), ...(prefix ? { prefix } : {}) }), testsUnder(rows, publishedTests))
  // Les relances de cette fois s'ajoutent, avec l'étape de l'enfant ; un enfant qui n'est plus listé sort.
  const next: Record<string, ChildRelaunch> = {}
  for (const child of children) if (alerted[child.id] !== undefined) next[child.id] = alerted[child.id] as ChildRelaunch
  for (const a of alerts) {
    if (a.kind !== 'silent') continue
    const sent = alerted[a.child.id]?.sent
    // Un envoi d'avant une étape franchie ne compte plus : il ne ferait pas passer le silence suivant pour relancé.
    next[a.child.id] = { at: childStop(statuses[a.child.id], a.child), ...(a.step ? { step: a.step } : {}), ...(a.relaunched ? { said: a.answered ? ('answered' as const) : ('sent' as const), ...(sent !== undefined ? { sent } : {}) } : {}) }
  }
  if (Object.keys(next).length === 0) {
    if (stored !== undefined) await storeDelete($, alertedKey)
  } else if (JSON.stringify(next) !== JSON.stringify(stored)) {
    await storeSet($, alertedKey, next)
  }
  const lost = await archivedOpen($, archived, lines, points.of).catch(() => [])
  const text = [reopen, childAlertText(alerts, sessionWork(await sourceNow($).catch(() => undefined))), archivedOpenText(lost)].filter((t): t is string => t !== undefined).join('\n\n')
  return text === '' ? undefined : text
}

/**
 * #678 : le point de reprise de chaque enfant à titre « #N · … » qui attend la personne (au repos, ou avec une question
 * notée), lu au store par projet et tâche ; seul celui que cette session a écrit (`session` = l'enfant) compte. Le projet
 * ne se lit que s'il y a un enfant à regarder. Un store illisible : aucun point, l'alerte d'avant. `alive` : ce que juge
 * `childAlerts` ; `of` : le point de n'importe quel enfant, archivé compris, pour le filet de #124.
 */
async function restingPoints($: EngineInterface, children: readonly ChildRow[], statuses: Readonly<Record<string, ChildStatus | undefined>>): Promise<{ alive: Record<string, { at: number; question: string }>; of: (child: ChildRow) => Promise<ResumePoint | undefined> }> {
  const alive: Record<string, { at: number; question: string }> = {}
  let project: Promise<string | undefined> | undefined
  const of = async (child: ChildRow): Promise<ResumePoint | undefined> => {
    try {
      const n = sessionTitleId(child.title)
      if (n === undefined) return undefined
      project ??= sourceNow($).then(source => source?.name)
      const name = await project
      if (name === undefined) return undefined
      const point = readResumePoint(await storeGet($, resumePointKey(name, n)))
      return point && point.session === child.id ? point : undefined
    } catch {
      return undefined
    }
  }
  await Promise.all(
    children.map(async child => {
      if (child.running && statuses[child.id]?.question === undefined) return
      const point = await of(child)
      if (point) alive[child.id] = { at: point.at, question: point.question }
    }),
  )
  return { alive, of }
}

/**
 * Le filet (#124) : les enfants archivés dont la ligne `#N` est encore ouverte dans la roadmap de
 * Maestro, et leur branche fusionnée ou non dans leur base, lue dans le dépôt de Maestro (le worktree
 * de l'enfant a pu partir avec l'archivage, sa branche reste). Hors du projet de Maestro : rien. Une
 * récurrente garde sa ligne ouverte (#602) : une occurrence close depuis le lancement de la session l'écarte.
 */
async function archivedOpen($: EngineInterface, archived: readonly ChildRow[], lines: () => Promise<ParentLines | undefined>, pointOf: (child: ChildRow) => Promise<ResumePoint | undefined>): Promise<ArchivedOpen[]> {
  if (archived.length === 0) return []
  const known = await lines()
  if (!known) return []
  const root = await $.session.root()
  const out: ArchivedOpen[] = []
  for (const child of archived) {
    const n = sessionTitleId(child.title)
    const cwd = child.cwd
    if (!n || !known.open.has(n) || known.done.has(n) || !cwd || !known.match.some(prefix => cwd.startsWith(prefix))) continue
    // #678 : une session mise en sommeil (archivée avec son point de reprise) n'est pas perdue : sa tâche reprend à la réponse.
    if ((await pointOf(child)) !== undefined) continue
    // #602 : une récurrente garde sa ligne ouverte ; l'occurrence cochée depuis le lancement de la session la clôt.
    const faits = known.occurrences?.get(n)
    if (faits !== undefined) {
      await learnCreated($, [child.id], await $.clock.now()).catch(() => undefined)
      if (occurrenceClosedSince(faits, createdBySession.get(child.id))) continue
    }
    let merged: boolean | undefined
    if (child.branch) {
      try {
        const base = (await childFiche($, child.id)).base
        const code = (await gitIn($, root, 'merge-base', '--is-ancestor', child.branch, base)).code
        merged = code === 0 ? true : code === 1 ? false : undefined
      } catch {
        // git illisible : la ligne ouverte suffit à le dire
      }
    }
    out.push({ child, ...(merged !== undefined ? { merged } : {}) })
  }
  return out
}

/**
 * La boîte de fin qui redemande de lancer une session (#122) : sa carte est posée dans ce tour, ou sa
 * session liée tourne déjà. La famille ne se relit que pour une question de lancement ; illisible,
 * seules les cartes du tour comptent. Refusée une fois par tour.
 */
export async function launchAsk($: EngineInterface, box: { ask?: unknown; actions?: unknown }): Promise<string | undefined> {
  if (launchTurn.refused || !isLaunchAsk(box)) return undefined
  let rows: unknown[] = []
  let selfId = ''
  try {
    const listed = await sessionCall($, { tool: LIST_SESSIONS_TOOL, linked: true, include_archived: true, limit: LIST_LIMIT })
    const parsed: unknown = listed.deny === undefined && !listed.isError ? JSON.parse(listed.text ?? '[]') : []
    if (Array.isArray(parsed) && parsed.length > 0) {
      rows = parsed
      selfId = (await readOwnSession($)).id ?? ''
    }
  } catch {
    rows = []
  }
  const found = launchInBox(box, launchTurn.cards, rows, selfId)
  if (found.card.length === 0 && found.live.length === 0) return undefined
  launchTurn.refused = true
  return launchBoxRefusal(found)
}

/** La purge des notes d'enfant tourne une fois par chargement du module, au premier message. */
let childNotesPurged = false

/**
 * Les notes `child-status:` et `child-alerted:` d'une session archivée resteraient pour toujours (#90) :
 * une note sans écriture depuis une semaine (`CHILD_NOTE_MAX_MS`, #518) sort, illisible aussi ; des relances
 * sortent quand la plus récente attente relancée a plus d'une semaine. Le même passage retire ce que le store
 * n'a plus à porter (#518) : le journal de la sonde coupée (`surface-log`), les relevés `perf` hors banc (#805), et les relevés `timing:` et
 * `changes:` du projet de cette session dont la tâche n'est plus ouverte ni close depuis moins de 14 jours.
 * Avec HOME (RM-817), la clé `cloud-prs` sort aussi, les fichiers de notes de plus d'une semaine et les marques de
 * méthode de plus de 30 jours (RM-732).
 */
export async function purgeChildNotes($: EngineInterface): Promise<void> {
  if (childNotesPurged) return
  childNotesPurged = true
  const now = await $.clock.now()
  const fresh = (at: unknown) => !childNoteStale(at, now)
  const keys = await $.store.keys()
  const home = await homeDir($)
  for (const key of keys) {
    if (key === CLOUD_PRS_KEY && home) {
      await storeDelete($, key)
    } else if (key.startsWith(CHILD_STATUS_PREFIX)) {
      if (!fresh(childStatusOf(await storeGet($, key))?.at)) await storeDelete($, key)
    } else if (key.startsWith(CHILD_ALERTED_PREFIX)) {
      const value = await storeGet($, key)
      const ats = typeof value === 'object' && value !== null ? Object.values(value).map(v => (v as { at?: unknown } | null)?.at) : []
      if (!ats.some(fresh)) await storeDelete($, key)
    } else if (/^(?:relayed|given)-answers:/.test(key)) {
      // RM-902 : une réponse passée d'une session à l'autre ne sert plus après une semaine.
      const value = await storeGet($, key)
      const { answers, told } = (Array.isArray(value) ? { answers: value } : (value ?? {})) as { answers?: unknown; told?: unknown }
      const ats = [told, ...(Array.isArray(answers) ? answers.map(a => (a as { at?: unknown } | null)?.at) : [])]
      if (!ats.some(fresh)) await storeDelete($, key)
    } else if (key === SURFACE_LOG_KEY) {
      await storeDelete($, key)
    } else if (key === PERF_KEY) {
      // `perf` hors banc : laissé par les versions d'avant #805, plus écrit ni lu. Le banc se relit au store : une
      // session qui n'a pas vu son départ (`session.start`) ne connaît pas `perfBench`.
      if ((await storeGet($, PERF_BENCH_KEY)) !== true) await storeDelete($, key)
    }
  }
  if (home) {
    try {
      await $.process.run(['find', `${stateRoot(home)}/child-status`, '-name', '*.json', '-mtime', '+7', '-delete'], { timeoutMs: 5_000 })
    } catch {
      // les vieux fichiers attendent le prochain chargement
    }
    try {
      await $.process.run(['find', `${stateRoot(home)}/method-marks`, '-name', '*.json', '-mtime', '+30', '-delete'], { timeoutMs: 5_000 })
    } catch {
      // de même
    }
  }
  const source = capture?.source
  if (!source) return
  const [open, done] = await Promise.all([loadParsed($, files(source).open, 'ROADMAP.md'), loadParsed($, files(source).done, 'ROADMAP-fait.md')])
  // Une roadmap illisible ne juge rien : sans elle, toutes les clés passeraient pour périmées.
  if (typeof open === 'string' || typeof done === 'string') return
  for (const key of staleTaskKeys(keys, source.name, [...open, ...done], now)) await storeDelete($, key)
}

/**
 * Le nom montré d'une tâche (#263) : celui du titre de sa session ouverte (`sessionName`), que dit la liste
 * latérale de l'app, sinon son titre court (`taskTitle`). Le titre d'une session ne change jamais : c'est
 * l'écran qui s'aligne sur lui (AAFES Cowork, 2026-11-03 : la bande disait « Campagne DCO 26… » pour
 * « #565 · Lancer la Weekly Deals »).
 */
export function shownTitle(task: Task, titles: Readonly<Record<string, { titre: string }>>, sessionTitle = sessionMatches.get(taskKey(task))?.title): string {
  return sessionName(sessionTitle ?? '') ?? taskTitle(task, titles)
}

/** Le titre d'une session parmi les rangées lues de l'app. */
function rowTitle(sessionId: string): string | undefined {
  const row = sessionRows.find(r => (r as { sessionId?: unknown } | null)?.sessionId === sessionId) as { title?: unknown } | undefined
  return typeof row?.title === 'string' ? row.title : undefined
}

/** Le titre court d'une tâche : son `nom:` (#235), sinon celui du cache, sinon les premiers mots du libellé. */
async function shortTitleOf($: EngineInterface, task: Task): Promise<string> {
  return taskTitle(task, await loadTitles($))
}

/**
 * Une session qui ouvre la ligne d'UNE tâche y travaille (règle : un travail ouvre sa ligne dès le
 * départ) : la tâche passe « en session » dans tous les panneaux, jusqu'à l'archivage de la session
 * ou la clôture de la tâche. Une session qui ajoute plusieurs tâches les note pour plus tard : elle
 * ne travaille sur aucune, et ses déductions précédentes tombent (2026-10-23 : trois notes ajoutées
 * d'un coup passaient « en cours »). Une ligne réécrite ne compte pas, ni une session sans identifiant.
 *
 * Une session, une tâche (2026-10-23) : une session « #N · … » qui ouvre une autre tâche n'y
 * travaille pas, et la note rendue rappelle au modèle de proposer une session à part. Le titre se
 * pose au lancement, puis ne change plus (2026-10-25) : le panneau ne renomme aucune session.
 * Une session Maestro ouvre et coche les lignes de ses features sans travailler sur aucune : elle
 * n'est jamais en cours, et ce qu'elle tenait d'avant tombe.
 */
/**
 * La clé d'une tâche dans le suivi des sessions, partagé par tous les panneaux : son numéro préfixé
 * du dossier de sa roadmap (deux roadmaps ont chacune leur #142 : sans le dossier, une session
 * Splitmybill faisait tourner la #142 d'adBricks, 2026-10-23), sinon l'empreinte de son libellé.
 */
/**
 * La session qui travaille une tâche : lancée depuis le panneau (`live`), ou trouvée par son titre
 * dans la liste de l'app. Une session écartée à la main, archivée, ou d'état inconnu depuis plus de
 * 12 heures ne compte pas.
 */
export function trackedSession(
  source: Source,
  t: Task,
  liveEntries: Record<string, LiveEntry>,
  ignored: Record<string, string[]>,
  now: number,
): { entry: LiveEntry; state: LiveState; key: string; inferred: boolean } | undefined {
  // Suivie sous son numéro ; une entrée d'avant les numéros reste sous l'empreinte du libellé.
  // Une entrée d'avant le dossier dans la clé (« #142 » seul) ne dit pas de quelle roadmap elle
  // vient : elle est ignorée.
  const hash = liveEntries[liveKeyOf(source, t)] ? liveKeyOf(source, t) : hashLabel(t.label)
  const matched = sessionMatches.get(taskKey(t))
  const entry = liveEntries[hash] ?? matched
  if (!entry) return undefined
  // Une session écartée à la main de cette tâche ne la rattache plus.
  const sid = entry.sessionId ?? ''
  if (sid !== '' && (ignored[taskKey(t)]?.includes(sid) || ignored[hash]?.includes(sid))) return undefined
  // Une session trouvée par son titre est ouverte par construction (non archivée, listée).
  const state = liveEntries[hash] ? (liveStatus.get(hash) ?? (entry.sessionId ? 'open' : 'unknown')) : 'open'
  if (state === 'closed' || (state === 'unknown' && now - entry.startedAt > UNKNOWN_MAX_MS)) return undefined
  // Déduite (titre de session) plutôt que lancée du panneau.
  return { entry, state, key: hash, inferred: !liveEntries[hash] }
}

function liveKeyOf(source: Source, task: Task): string {
  return task.id ? `${source.dir}|#${task.id}` : hashLabel(task.label)
}

/**
 * Après qu'une session a ajouté des lignes : la note qu'elle reçoit, ou rien. Écrire une ligne ne fait
 * pas de la session sa tenante (#486) : la ligne reste ouverte, cherchable et lançable par son ▶. Seule
 * une session lancée par le panneau, titrée #N, ou une ligne prise (`qui:`, `branche:`) tient une tâche.
 */
async function addedLinesNote($: EngineInterface, added: Task[]): Promise<string | undefined> {
  if (added.length === 0) return undefined
  try {
    const own = await readOwnSession($, true)
    if (!own.id) return undefined
    // Un Maestro (titre ou famille) n'est sur aucune tâche : il les lance.
    if (await ownIsMaestro($, own)) return maestroTasksNote(added)
    const step = oneTaskStep(own.title, added)
    if (step.kind === 'other') return otherTaskNote(step.own, step.task, await shortTitleOf($, step.task))
  } catch {
    // fiche de la session illisible : pas de note, l'écriture reste valable
  }
  return undefined
}

/** Les sessions écartées à la main d'une tâche (« Pas en cours ») : clé de tâche → identifiants. */
const IGNORED_KEY = 'live-ignored'

async function loadIgnored($: EngineInterface): Promise<Record<string, string[]>> {
  const stored = await storeGet($, IGNORED_KEY)
  if (typeof stored !== 'object' || stored === null) return {}
  const out: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string')
  }
  return out
}



/**
 * Les sessions de l'app qui travaillent sur une tâche sans l'avoir signalé (lancées ailleurs, ou
 * avec une version du plugin qui ne le faisait pas) : une session non archivée, ouverte dans le
 * projet depuis moins de 7 jours, dont le titre désigne une seule tâche ouverte. Clé : empreinte
 * du libellé.
 */
let sessionMatches = new Map<string, LiveEntry>()
/**
 * Si chaque session tourne (`isRunning`), relevé à chaque sondage : une session ouverte qui ne
 * tourne pas a fini son tour et attend Bertrand — sa tâche porte la main au lieu de la roue.
 */
export const runningBySession = new Map<string, boolean>()
/** La dernière activité de chaque session listée (ms) : depuis quand une session qui ne tourne pas attend Bertrand. */
const lastActivityBySession = new Map<string, number>()
/** La dernière activité de la session (ms), lue de la dernière liste ; absente si elle n'y était pas (#774, lot B2). */
export function lastActivityOf(sessionId: string): number | undefined {
  return lastActivityBySession.get(sessionId)
}
/** La session qui a lancé chaque session listée (`startedBy`) : Maestro ne compte que les siennes (#121). */
const startedBySession = new Map<string, string>()
/** Les sessions ouvertes (non archivées) de la dernière relecture : le parent d'une session suivie est-il encore là (#121) ? */
let openSessionIds = new Set<string>()
// Les sessions archivées par le panneau ou la bande (#174) : fermées avant la relecture suivante des sessions.
export const archivedSessionIds = new Set<string>()
/** #522 : la bande « Finies » pliée (par défaut) ; et le dernier archivage fait d'un clic, ses refusées gardées sur leur ligne. */
export let finishedFolded = true
/** Écrit `finishedFolded` depuis un autre module : un import ne s'écrit pas (#646). */
export function setFinishedFolded(v: typeof finishedFolded): typeof finishedFolded {
  return (finishedFolded = v)
}
export let finishedBatch: { archived: number; refused: Map<string, string>; asked: Set<string> } | undefined

/**
 * « Archiver les N » de la bande « Finies » (#522) : le clic de BBR archive chacune ; une refusée dit son motif sur sa ligne.
 * Quand l'app refuse l'appel du panneau (mode Auto, #248), les sessions restantes partent en une seule demande à Claude,
 * comme le ▶ refusé (#601), au lieu d'un « refusée par l'app » sans issue.
 */
export async function archiveFinished($: EngineInterface, list: readonly FinishedSession[]): Promise<void> {
  let archived = 0
  const refused = new Map<string, string>()
  const asked: LiveEntry[] = []
  for (const s of list) {
    // RM-902 : en lot, une session dont une question attend reste ouverte ; son propre bouton l'archive encore.
    const pending = awaitedQuestions(await storeGet($, awaitsPersonKey(s.sessionId)).catch(() => undefined))
    if (pending.length > 0) {
      refused.set(s.sessionId, `une question attend ${person()} : « ${clip(pending[0]!, 80)} »`)
      continue
    }
    const entry = { sessionId: s.sessionId, startedAt: Date.now(), title: s.title }
    const done = await archiveSession($, `session:${s.sessionId}`, entry, asked)
    if (done === 'archived') archived++
    else if (done !== 'asked') refused.set(s.sessionId, done.why)
  }
  if (asked.length > 0) {
    queueSubmit($, archiveAskText(asked.map(a => ({ sessionId: a.sessionId ?? '', title: a.title }))))
    await setView($, () => ({ openAt: '', openNote: `Archivage demandé à Claude dans la conversation (${archiveRefusalWhy(autoModeRefusal?.text ?? AUTO_MODE_WHY)}).` }))
  }
  finishedBatch = { archived, refused, asked: new Set(asked.map(a => a.sessionId ?? '')) }
  if (refused.size > 0 || asked.length > 0) finishedFolded = false
  await update($, liveVersionAtom, v => v + 1)
}
/** Les rangées de la dernière relecture, fiche de cette session comprise : les filles de Maestro s'y lisent (#137). */
export let sessionRows: unknown[] = []
/** #375 : les rangées de la dernière relecture, lues par le panneau, où un `sessionRows` local les masque. */
export const listedSessionRows = (): readonly unknown[] => sessionRows
export let listDenied = false
/** Écrit `listDenied` depuis un autre module : un import ne s'écrit pas (#646). */
export function setListDenied(v: typeof listDenied): typeof listDenied {
  return (listDenied = v)
}

// ── Les lectures de sessions bornées (#539) ──────────────────────────────────

/**
 * Le temps qu'une lecture de sessions (`list_sessions`, `get_session`) se laisse. La nuit du 11 au 12/11, sous une
 * charge de 20 à 100, `list_sessions` a pris de 1 à 24 s (0,1 s d'ordinaire), et une réponse jamais venue a tenu la
 * minuterie, le dessin et les commandes du Maestro deux heures. Au-delà, la lecture compte pour une panne : chacun
 * garde ce qu'il savait, et la réponse tardive, si elle vient, sert au suivant.
 */
const SESSION_CALL_MS = 4_000
/** Le résultat d'une lecture de sessions restée sans réponse dans son temps (comparé par identité). */
const LATE_SESSION_CALL = { result: {}, isError: true, text: '' } as unknown as ToolCallResult

/**
 * L'échéance partagée des lectures de sessions : un appel à l'horloge du moteur est un aller-retour, et un pas de la
 * minuterie lit plusieurs fiches. Les lectures parties dans la même seconde attendent la même échéance (3 à 4 s).
 */
type SessionDeadline = { at: number; fired: boolean; late: Promise<'late'>; waits: number; cancel?: () => void }
export let sessionDeadline: SessionDeadline | undefined
/** Écrit `sessionDeadline` depuis un autre module : un import ne s'écrit pas (#646). */
export function setSessionDeadline(v: typeof sessionDeadline): typeof sessionDeadline {
  return (sessionDeadline = v)
}
function sharedSessionDeadline($: EngineInterface): SessionDeadline {
  const now = Date.now()
  // Une échéance déjà passée ne se reprend jamais : la lecture qui la reprendrait serait « en retard » d'office.
  if (!sessionDeadline || sessionDeadline.fired || now - sessionDeadline.at >= 1_000) {
    const next: SessionDeadline = { at: now, fired: false, late: Promise.resolve('late' as const), waits: 0 }
    next.late = new Promise<void>(resolve => {
      try {
        const timer = $.clock.after(SESSION_CALL_MS, () => resolve())
        next.cancel = () => timer.cancel()
      } catch {
        void engineWait($, SESSION_CALL_MS).then(resolve)
      }
    }).then(() => {
      next.fired = true
      return 'late' as const
    })
    sessionDeadline = next
  }
  return sessionDeadline
}

/**
 * `ran`, ou « late » passé l'échéance commune. La dernière réponse arrivée annule la minuterie (RM-843) : laissée
 * courir, elle réveillait le module une seconde fois à chaque pas, 4 s plus tard, dans chaque session.
 */
export async function beforeDeadline<T>($: EngineInterface, ran: Promise<T>): Promise<T | 'late'> {
  const deadline = sharedSessionDeadline($)
  deadline.waits++
  try {
    return await Promise.race([ran, deadline.late])
  } finally {
    deadline.waits--
    if (deadline.waits === 0 && !deadline.fired) {
      if (sessionDeadline === deadline) sessionDeadline = undefined
      try {
        deadline.cancel?.()
      } catch {
        // minuterie pas rendue ou déjà partie : elle sonne pour rien, la réponse reçue, elle, ne se perd jamais
      }
    }
  }
}

/** Une lecture de sessions, bornée à `SESSION_CALL_MS` : sans réponse, `LATE_SESSION_CALL` ; l'appel continue en fond. */
function sessionCall($: EngineInterface, call: { tool: string } & Record<string, unknown>): Promise<ToolCallResult> {
  const ran = Promise.resolve().then(() => $.tool.call(call as never))
  return beforeDeadline($, ran).then(r => (r === 'late' ? LATE_SESSION_CALL : r))
}

/**
 * Ce que le dessin attend d'une relecture de sessions (fiches des filles, avance des branches) : `DRAW_SIDE_MS` au
 * plus (#539). Au-delà, le dessin part avec ce qui est connu et se refait quand la relecture finit.
 */
const DRAW_SIDE_MS = 300
export async function behindDraw($: EngineInterface, work: Promise<unknown>): Promise<void> {
  let done = false
  const settled = work.catch(() => undefined).then(() => {
    done = true
  })
  // Le cas courant, tout connu : la relecture finit sans attendre le moteur, et l'horloge n'est pas appelée.
  for (let i = 0; i < 4 && !done; i++) await Promise.resolve()
  if (done) return
  if ((await withinMs($, settled, DRAW_SIDE_MS)) !== 'late') return
  void settled.then(() => update($, liveVersionAtom, v => v + 1)).catch(() => undefined)
}

/** La limite courante de la liste des sessions (#562) : grandit quand la réponse est pleine, redescend quand elle est petite. */
let listLimit = LIST_LIMIT
/** La dernière liste lue : une panne passagère la garde, au lieu de vider « En cours » le temps d'un pas. */
export let lastListRows: unknown[] = []
/** Écrit `lastListRows` depuis un autre module : un import ne s'écrit pas (#646). */
export function setLastListRows(v: typeof lastListRows): typeof lastListRows {
  return (lastListRows = v)
}
/** Le pas de la minuterie où `lastListRows` a été lue (#519) : `doseState` la reprend dans ce même pas. */
export let listReadTick = -1
/** Écrit `listReadTick` depuis un autre module : un import ne s'écrit pas (#646). */
export function setListReadTick(v: typeof listReadTick): typeof listReadTick {
  return (listReadTick = v)
}
/**
 * Ce que la fin d'un tour de cette session a dit (`turn.start` / `turn.complete`) et quand : pendant
 * OWN_EVENT_MS, il l'emporte sur `isRunning` de sa fiche, que l'app pose un peu après l'événement.
 */
export let ownRunningEvent: { running: boolean; at: number } | undefined
/** Écrit `ownRunningEvent` depuis un autre module : un import ne s'écrit pas (#646). */
export function setOwnRunningEvent(v: typeof ownRunningEvent): typeof ownRunningEvent {
  return (ownRunningEvent = v)
}
const OWN_EVENT_MS = 5_000

/**
 * Un refus de la liste se réessaie au bout de tant de pas (une minute) : avant, un seul refus (le
 * classificateur du mode auto qui ne répond pas, par exemple) coupait la détection jusqu'au
 * rechargement du module.
 */
const LIST_RETRY_TICKS = 20
export let listDeniedTick = 0
/** Écrit `listDeniedTick` depuis un autre module : un import ne s'écrit pas (#646). */
export function setListDeniedTick(v: typeof listDeniedTick): typeof listDeniedTick {
  return (listDeniedTick = v)
}

/**
 * La liste des autres sessions de l'app. Refusée par les réglages : vide, jusqu'au nouvel essai d'une
 * minute plus tard ; refusée par le contrôle du mode auto, en panne ou illisible : la dernière lue (#185 :
 * vidée, Maestro perdait ses sessions et son bloc « En cours »). Un outil absent ne dit rien.
 */
export async function readListRows($: EngineInterface): Promise<{ rows: unknown[]; note: string }> {
  const kept = () => ({ rows: lastListRows, note: lastListRows.length > 0 ? '' : sessionScanNote('denied') })
  if (listDenied && pollTick - listDeniedTick < LIST_RETRY_TICKS) return kept()
  // #539 : une seule lecture en vol ; sans réponse dans son temps, la dernière liste lue, et la réponse
  // tardive, si elle vient, remplace la liste gardée pour le pas suivant.
  if (!listCall || Date.now() - listCall.at > LIST_CALL_DEAD_MS) {
    toolCalls++
    const at = Date.now()
    // #562 : une réponse pleine (autant de rangées que la limite) a pu en couper : la même lecture repart aussitôt
    // à la limite doublée, jusqu'à LIST_MAX, pour rendre la liste entière ; la limite atteinte se garde.
    const readGrowing = async (): Promise<{ rows: unknown[]; note: string }> => {
      for (;;) {
        const used = listLimit
        const before = lastListRows
        const asked = await listClock($)
        const reads = listReads
        const ran = await $.tool.call({ tool: LIST_SESSIONS_TOOL, limit: used })
        const read = takeListRows(ran)
        if (listReads !== reads) listReadAt = asked
        // Refus (qui peut vider la liste gardée), panne ou réponse illisible : la limite ne bouge pas.
        if (ran.deny !== undefined || ran.isError || lastListRows === before) return read
        const next = nextListLimit(used, read.rows.length)
        listLimit = next
        if (read.rows.length < used || next <= used) return read
      }
    }
    const ran = Promise.resolve()
      .then(readGrowing)
      .catch(() => ({ rows: lastListRows, note: '' }))
    listCall = { at, ran }
    void ran.finally(() => {
      if (listCall?.ran === ran) listCall = undefined
    })
  }
  const read = await beforeDeadline($, listCall.ran)
  return read === 'late' ? { rows: lastListRows, note: '' } : read
}

/** La lecture de `list_sessions` en vol (#539), et quand elle est partie. */
export let listCall: { at: number; ran: Promise<{ rows: unknown[]; note: string }> } | undefined
/** Écrit `listCall` depuis un autre module : un import ne s'écrit pas (#646). */
export function setListCall(v: typeof listCall): typeof listCall {
  return (listCall = v)
}
/** Une lecture en vol depuis plus longtemps est tenue pour perdue : la suivante repart. */
const LIST_CALL_DEAD_MS = 60_000

/** La réponse de `list_sessions`, prise en compte quand elle arrive, même après son temps (#539). */
function takeListRows(ran: ToolCallResult): { rows: unknown[]; note: string } {
  if (ran.deny !== undefined) {
    listDenied = true
    listDeniedTick = pollTick
    if (!isAutoModeRefusal(ran.deny)) lastListRows = []
    return { rows: lastListRows, note: lastListRows.length > 0 ? '' : sessionScanNote('denied') }
  }
  listDenied = false
  if (ran.isError) return { rows: lastListRows, note: sessionScanNote('error', ran.text ?? '') }
  try {
    const rows: unknown = JSON.parse(ran.text ?? '[]')
    if (!Array.isArray(rows)) return { rows: lastListRows, note: sessionScanNote('error', 'réponse inattendue') }
    lastListRows = rows
    listReadTick = pollTick
    listReads++
    return { rows, note: '' }
  } catch {
    return { rows: lastListRows, note: sessionScanNote('error', 'réponse illisible') }
  }
}

/**
 * La fiche de cette session, relue à chaque relecture : la liste de l'app ne la rend jamais. Elle
 * tient aussi à jour l'identifiant et le titre gardés (`ownSession`) : une session nommée « Maestro · … »
 * après coup se reconnaît au pas suivant.
 */
async function readSelfRow($: EngineInterface): Promise<unknown> {
  try {
    toolCalls++
    const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    if (ran.deny !== undefined || ran.isError) return undefined
    const text = ran.text ?? ''
    const row: unknown = JSON.parse(text)
    if (typeof row !== 'object' || row === null) return undefined
    const before = ownSession
    ownSession = { id: sessionIdIn(text), title: sessionTitleIn(text), parent: sessionParentIn(text) }
    // Une session renommée « Maestro … » (ou une fiche enfin lue) : la bande se redessine (#225).
    if (before?.id !== ownSession.id || before?.title !== ownSession.title) await stepUpdate($, 'liveVersion', v => v + 1)
    return row
  } catch {
    return undefined
  }
}

// ── La liste lue une fois pour toutes les sessions du Mac (RM-843) ────────────────

/** Les listes que l'app a rendues à cette session : zéro, elle n'a pas l'outil et ne prend pas le relevé d'une autre. */
let listReads = 0
/** L'heure de la dernière liste rendue par l'app : un relevé d'avant elle ferait reculer l'effet d'un geste. */
let listReadAt = 0
/** L'heure d'une liste. Horloge du moteur refusée, celle du module : une heure manquée ne perd jamais la liste elle-même. */
async function listClock($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Date.now()
  }
}
/** Le dernier relevé écrit par cette session : encore frais, il ne se relit pas au disque. */
let sharedOwn: unknown
/** Vrai pendant un pas hors de l'écran que ni un geste ni un retour n'a demandé : lui seul prend le relevé partagé. */
let takesShared = false

/** Vrai pendant un pas court hors de l'écran : les sessions suivies y gardent leur valeur du dernier pas complet. */
let shortStep = false

type ListedSessions = { rows: unknown[]; note: string; self: unknown }

/** La liste et la fiche de cette session, lues à l'app ; hors de l'écran, le relevé partagé se refait au passage. */
async function readListed($: EngineInterface): Promise<ListedSessions> {
  const reads = listReads
  // La liste et la fiche ensemble : la liste exclut cette session (2026-10-27).
  const [list, self] = await Promise.all([readListRows($), readSelfRow($)])
  if (takesShared && listReads !== reads) await shareList($, list.rows, self)
  return { ...list, self }
}

async function shareList($: EngineInterface, listed: readonly unknown[], self: unknown): Promise<void> {
  try {
    const rows = sharedRows(listed, self)
    const path = rows && (await stateFile($, 'sessions-list', SHARED_KEY))
    if (!path) return
    // L'heure de la demande, pas de l'écriture : un geste tombé entre les deux n'est pas dans ces rangées.
    const value = { at: listReadAt, by: ownSession?.id, rows }
    await $.fs.write(path, stateText(SHARED_KEY, value))
    sharedOwn = value
  } catch {
    // relevé pas écrit : chaque session lit l'app, comme avant
  }
}

/** Le relevé d'une autre session, ou de celle-ci, s'il est frais ; sinon rien, et l'app se lit. */
async function takeShared($: EngineInterface): Promise<ListedSessions | undefined> {
  const own = ownSession
  if (!takesShared || listReads === 0 || listDenied || !own?.id) return undefined
  const now = await listClock($)
  let found = freshRows(sharedOwn, own.id, now, listReadAt)
  if (!found) {
    const read = await stateRead($, 'sessions-list', SHARED_KEY)
    if (read.state === 'ok') found = freshRows(read.value, own.id, now, listReadAt)
  }
  if (!found) return undefined
  // `listReadTick` ne bouge pas : une décision de la file, dans ce même pas, relit l'app (`doseState`).
  lastListRows = found.rows
  if (typeof found.own.title === 'string' && found.own.title !== own.title) {
    ownSession = { ...own, title: found.own.title }
    await stepUpdate($, 'liveVersion', v => v + 1)
  }
  return { rows: found.rows, note: '', self: found.own }
}

/** Pose la note de relecture des sessions ; inchangée, rien ne se redessine. */
async function setScanNote($: EngineInterface, note: string): Promise<void> {
  if ((await read($, scanNoteAtom)) !== note) await update($, scanNoteAtom, () => note)
}

/**
 * L'état « tourne / t'attend » de cette session, posé dès l'événement de tour : la relecture de 3 s
 * le confirme ensuite. Sans identifiant connu (fiche pas encore lue), la relecture s'en charge.
 */
export async function markOwnRunning($: EngineInterface, running: boolean): Promise<void> {
  try {
    ownRunningEvent = { running, at: await $.clock.now() }
    const id = ownSession?.id
    if (!id || runningBySession.get(id) === running) return
    runningBySession.set(id, running)
    await update($, liveVersionAtom, v => v + 1)
  } catch {
    // horloge ou état indisponibles : la relecture de 3 s le dira
  }
}

export async function matchSessions($: EngineInterface, source: Source): Promise<void> {
  // Une liste refusée ou illisible ne dit rien des autres : leurs fiches se relisent.
  listed = new Map()
  try {
    const { rows, note, self } = (await takeShared($)) ?? (await readListed($))
    await setScanNote($, note)
    const sessions = withSelfRow(rows, self)
    const selfId = typeof (self as { sessionId?: unknown } | undefined)?.sessionId === 'string'
      ? (self as { sessionId: string }).sessionId
      : undefined
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof tasks === 'string') return
    const doneTasks = await loadParsed($, files(source).done, 'ROADMAP-fait.md')
    // Une session « Roadmap #N · … » se rattache à sa tâche par le numéro, faite ou non : une
    // tâche close dont la session reste ouverte garde le lien vers elle.
    const numbered = [...tasks, ...(typeof doneTasks === 'string' ? [] : doneTasks)]
    const titles = await loadTitles($)
    const now = await $.clock.now()
    const next = new Map<string, LiveEntry>()
    const maestros = maestroSessionIds(sessions, new Set(Object.keys(await loadMaestros($))))
    // Une session qui finit son tour (ou le reprend) change sa marque : la main ou la roue.
    let runningChanged = false
    const open = new Set<string>()
    for (const raw of sessions) {
      const sess = raw as { sessionId?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown; lastActivityAt?: unknown; link?: unknown; startedBy?: unknown }
      if (typeof sess.sessionId === 'string' && sess.isArchived !== true) open.add(sess.sessionId)
      if (typeof sess.sessionId === 'string' && typeof sess.startedBy === 'string') startedBySession.set(sess.sessionId, sess.startedBy)
      // Une rangée qui dit l'archivage vaut la fiche de la session : `probeLive` ne la relit pas.
      if (typeof sess.sessionId === 'string' && typeof sess.isArchived === 'boolean') listed.set(sess.sessionId, seenIn(raw))
      if (typeof sess.sessionId === 'string' && typeof (raw as { isRunning?: unknown }).isRunning === 'boolean') {
        const running = (raw as { isRunning: boolean }).isRunning
        // L'événement de tour de cette session, tout frais, l'emporte sur sa fiche un peu en retard.
        const fresh = sess.sessionId === selfId && ownRunningEvent !== undefined && now - ownRunningEvent.at < OWN_EVENT_MS
        const value = fresh ? (ownRunningEvent as { running: boolean }).running : running
        if (runningBySession.get(sess.sessionId) !== value) runningChanged = true
        runningBySession.set(sess.sessionId, value)
      }
      if (typeof sess.sessionId === 'string' && typeof sess.lastActivityAt === 'string' && !Number.isNaN(Date.parse(sess.lastActivityAt))) {
        lastActivityBySession.set(sess.sessionId, Date.parse(sess.lastActivityAt))
      }
      if (sess.isArchived === true || typeof sess.title !== 'string' || typeof sess.sessionId !== 'string') continue
      if (typeof sess.cwd !== 'string' || !source.match.some(prefix => (sess.cwd as string).startsWith(prefix))) continue
      // Une session Maestro (titre ou famille) coordonne ses features : aucune n'est la sienne.
      if (isMaestroSession(sess.title) || maestros.has(sess.sessionId)) continue
      const last = typeof sess.lastActivityAt === 'string' ? Date.parse(sess.lastActivityAt) : Number.NaN
      if (Number.isNaN(last) || now - last > LIVE_MAX_MS) continue
      const id = sessionTitleId(sess.title)
      const task = id !== undefined ? numbered.find(t => t.id === id) : taskForSessionTitle(sess.title, tasks, t => cachedTitle(t, titles))
      if (!task) continue
      // Une session de réalisation l'emporte sur une session de vérification de la même tâche.
      const prev = next.get(taskKey(task))
      if (prev && sessionTitleKind(prev.title) === 'work' && sessionTitleKind(sess.title) === 'check') continue
      next.set(taskKey(task), {
        sessionId: sess.sessionId,
        startedAt: last,
        title: sess.title,
        ...(typeof sess.link === 'string' ? { link: sess.link } : {}),
      })
    }
    openSessionIds = open
    sessionRows = sessions
    const same = next.size === sessionMatches.size && [...next].every(([k, v]) => sessionMatches.get(k)?.sessionId === v.sessionId)
    sessionMatches = next
    // Les étapes des sessions suivies (#143) : une étape cochée en plein tour redessine le panneau.
    const stepsChanged = await stepsMoved($)
    if (!same || runningChanged || stepsChanged) await stepUpdate($, 'liveVersion', v => v + 1)
  } catch {
    // réponse illisible : rien
  }
}

/**
 * La source du panneau, gardée en mémoire du module : cherchée au premier dessin, puis relue au
 * début de session, toutes les 15 s et par /roadmap. `null` : aucune roadmap pour ce dossier.
 */
export let knownSource: Source | null | undefined
/** Écrit `knownSource` depuis un autre module : un import ne s'écrit pas (#646). */
export function setKnownSource(v: typeof knownSource): typeof knownSource {
  return (knownSource = v)
}

export async function sourceNow($: EngineInterface): Promise<Source | undefined> {
  const found = await currentSource($)
  knownSource = found ?? null
  return found
}

/**
 * Ce que le panneau dessine, lu une fois et gardé en mémoire du module : les deux fichiers parsés,
 * les titres courts, le suivi des sessions, les bilans, la palette. Un dessin qui suit un clic n'en
 * relit rien (2026-10-23 : 12 lectures de fichiers, du store et de la configuration par dessin) ;
 * tout se relit quand la version change (empreinte des fichiers, titres, thème, « Réessayer »,
 * sessions suivies). Une roadmap illisible ne se garde pas : le dessin suivant réessaie.
 */
type PaneData = {
  key: string
  /** La version des sessions suivies (`liveVersion`) : changée, seuls `live` et `ignored` se relisent (#520). */
  liveKey: string
  palette: Palette
  open: Task[] | string
  done: Task[]
  titles: Record<string, ShortTitle>
  live: Record<string, LiveEntry>
  ignored: Record<string, string[]>
  bilan: BilanData
}
export let paneCache: PaneData | undefined
/** Écrit `paneCache` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPaneCache(v: typeof paneCache): typeof paneCache {
  return (paneCache = v)
}

function parsePending(text: string, file: string, prefix?: string): Task[] | string {
  try {
    return parseRoadmap(text, file, prefix)
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

/** L'empreinte et « Réessayer » (avec le dossier) du dernier dessin qui a lu les fichiers : changés, ils se relisent. */
let parsedFor: string | undefined

/** `version` : l'empreinte des fichiers, les titres, le thème et « Réessayer », joints par `|`, dans cet ordre. */
export async function paneData($: EngineInterface, source: Source, version: string, liveVersion: number): Promise<PaneData> {
  // L'attente d'affichage (#354) entre dans la clé ici, pas chez l'appelant : la marque (`brandData`) partage
  // ce cache, et deux clés différentes pour les mêmes données le faisaient relire à chaque dessin.
  const key = `${source.dir}\u0000${version}\u0000${pendingRev}`
  // #520 : les sessions suivies et la file des tests changent `liveVersion` au moins une fois par minute ; elles
  // ne relisent que ce qui dépend d'elles, jamais les fichiers (~760 Ko relus à chaque raté chez Bertrand).
  const liveKey = `${source.dir}\u0000${liveVersion}`
  if (paneCache?.key === key) {
    perfCached = true
    if (paneCache.liveKey === liveKey) return paneCache
    const kept = paneCache
    const [live, ignored] = await Promise.all([loadLive($), loadIgnored($).catch(() => ({}) as Record<string, string[]>)])
    const data: PaneData = { ...kept, liveKey, live, ignored }
    if (paneCache === kept) paneCache = data
    return data
  }
  // L'empreinte des fichiers ou « Réessayer » a changé : les fichiers se relisent en entier. Une écriture du plugin
  // (une case cochée, `afterCheck`) relance `retryAtom` sans que la date ni la taille bougent forcément, et
  // `loadParsed` rendait l'ancienne roadmap : la ligne cochée perdait sa tenue (#520, correctif).
  const [stamp = '', , , retry = ''] = version.split('|')
  const filesFor = `${source.dir}\u0000${stamp}\u0000${retry}`
  if (filesFor !== parsedFor) {
    parsedFor = filesFor
    parsedFiles.clear()
  }
  const paths = files(source)
  // Une édition enregistrée et pas encore écrite (#354) : le panneau montre ce que la roadmap dira.
  const pending = pendingFor(source)
  // #520 : un fichier dont la date et la taille n'ont pas bougé ne se relit pas (`loadParsed`), quand seuls un titre ou le thème changent.
  const [palette, open, done, titles, live, ignored, bilan] = await Promise.all([
    paletteOf($),
    pending?.open !== undefined ? parsePending(pending.open, 'ROADMAP.md', source.prefix) : loadParsed($, paths.open, 'ROADMAP.md'),
    pending?.done !== undefined ? parsePending(pending.done, 'ROADMAP-fait.md', source.prefix) : loadParsed($, paths.done, 'ROADMAP-fait.md'),
    loadTitles($),
    loadLive($),
    loadIgnored($).catch(() => ({}) as Record<string, string[]>),
    loadBilan($, source),
  ])
  const data: PaneData = { key, liveKey, palette, open, done: typeof done === 'string' ? [] : done, titles, live, ignored, bilan }
  paneCache = typeof open === 'string' ? undefined : data
  return data
}

/** Relit l'empreinte des fichiers ; changée, le panneau relit ses données et se redessine. */
async function restamp($: EngineInterface, source: Source): Promise<boolean> {
  const next = await stampOf($, source)
  if (next === (await read($, stampAtom))) return false
  await stepUpdate($, 'stamp', () => next)
  return true
}

/** Des zones dessinées dont le cadre n'a pas dit « prêt » : nouvelles clés, l'app recharge le cadre. */
async function checkZones($: EngineInterface): Promise<void> {
  if (zones.drawnAt.size > 0 && zoneReload(zones, await $.clock.now())) await stepUpdate($, 'zoneGen', v => v + 1)
}

/**
 * Les sessions seules : la liste de l'app, puis les fiches de celles qui n'y sont pas. Le relevé
 * dit la durée de chaque étape et le nombre d'appels d'outil.
 */
async function refreshSessions($: EngineInterface, source: Source, fast: boolean): Promise<void> {
  toolCalls = 0
  const t0 = tick()
  await matchSessions($, source)
  const t1 = tick()
  await probeLive($)
  const t2 = tick()
  noteRefresh({ fast, totalMs: t2 - t0, listMs: t1 - t0, probeMs: t2 - t1, calls: toolCalls })
}

// ── La sonde de visibilité (#337, préalable d'O12) : coupée (#518) ────────────────

/**
 * Le journal des surfaces de l'app (`surface-log`) a dit ce qu'il devait (#348 : le repos d'une session cachée
 * s'appuie dessus) ; il réécrivait le store entier à chaque arrivée, départ et changement de surface. Coupé
 * (#518) : sa clé sort du store au premier message (`purgeChildNotes`).
 */
const SURFACE_LOG_KEY = 'surface-log'

// ── Le repos d'une session cachée (#348, O12 de l'audit #337) ─────────────────

/**
 * Une session que l'app ne dessine plus nulle part (`$.session.surfaces()` vide : ni fenêtre de l'app, ni
 * terminal, qui compte comme une surface) est au repos : sa minuterie ne relit plus rien qu'une fois par
 * `REST_MS`. Une arrivée (`session.attach`) la réveille et la relit aussitôt. Une lecture des surfaces qui
 * échoue ne change rien : sans signal, la session reste à 3 s, comme avant (décision de BBR, 2026-11-06).
 */
const REST_MS = 60_000
let resting = false
/** L'heure de la dernière relecture faite au repos, ou de la mise au repos. */
let restReadAt = 0
/** Réveillée par une arrivée : le pas qui suit relit tout, sans attendre le pas complet. */
let wokeUp = false
/** Un réveil arrivé pendant un pas en vol : un pas repart dès qu'il finit. */
let pollAgain = false

/** Lit les surfaces et met la session au repos (aucune) ou à l'écran ; rend les surfaces, ou rien sur un échec. */
export async function readVisibility($: EngineInterface): Promise<string[] | undefined> {
  let surfaces: string[]
  try {
    surfaces = [...(await $.session.surfaces())]
  } catch {
    return undefined
  }
  const hidden = surfaces.length === 0
  if (hidden && !resting) restReadAt = await $.clock.now()
  resting = hidden
  return surfaces
}

/** Une arrivée de l'app : la session sort du repos et se relit tout de suite. */
export function wake($: EngineInterface): void {
  resting = false
  idleTicks = 0
  paneHidden = false
  slowSkipped = 0
  wokeUp = true
  if (polling) pollAgain = true
  else void poll($)
}

// ── La minuterie lente (#522, rang 6 de l'audit #514) ─────────────────────────

/**
 * Une session au repos coûte ~2 % d'un cœur, surtout par la minuterie de 3 s. Elle ne fait plus qu'un pas toutes
 * les `SLOW_MS` quand le panneau est caché (présent mais pas montré), quand la session n'a vu aucun geste depuis
 * `IDLE_MS`, ou au repos de #348. Les pas sautés ne font aucun appel au moteur : l'inactivité se compte en pas.
 * Le premier geste (un message, un clic dans le panneau, une arrivée) relit tout de suite et remet les 3 s.
 * Une liste des volets illisible ne change rien (décision de #348 : sans signal, 3 s).
 */
const SLOW_MS = 15_000
const IDLE_MS = 5 * 60_000
/** Les pas de 3 s depuis le dernier geste. */
let idleTicks = 0
/** Le panneau fermé (RM-843), ou présent mais pas montré, lu au pas complet ; `false` sans signal. */
let paneHidden = false
/** Les pas sautés depuis le dernier pas fait, en marche lente. */
let slowSkipped = 0

/** Hors de l'écran (RM-843) : ni panneau montré, ni session dessinée ; la barre et les cartes, elles, peuvent l'être. */
const offScreen = (): boolean => resting || paneHidden

/** La marche lente : panneau caché ou fermé, session sans geste depuis 5 min, ou au repos. */
const pollIsSlow = (): boolean => resting || paneHidden || idleTicks * TICK_MS >= IDLE_MS

/** Un pas de la minuterie : en marche lente, un sur `SLOW_MS / TICK_MS`, les autres sautés sans rien lire. */
export function onTick($: EngineInterface): void {
  clockTicks++
  idleTicks++
  if (pollIsSlow()) {
    slowSkipped++
    if (slowSkipped < SLOW_MS / TICK_MS) return
  }
  slowSkipped = 0
  void poll($)
}

let paneChecking = false

/** Le panneau se dessine alors qu'il était tenu pour caché ou fermé (RM-843) : montré, il se relit tout de suite. */
export function paneDrawn($: EngineInterface): void {
  if (!paneHidden || paneChecking) return
  paneChecking = true
  void readPaneHidden($).then(() => {
    paneChecking = false
    if (paneHidden) return
    idleTicks = 0
    slowSkipped = 0
    wokeUp = true
    if (polling) pollAgain = true
    else void poll($)
  })
}

/** Un geste de la personne : la marche lente cesse ; en marche lente, la session se relit tout de suite. */
export function gesture($: EngineInterface): void {
  const wasSlow = pollIsSlow() && !resting
  idleTicks = 0
  paneHidden = false
  slowSkipped = 0
  if (!wasSlow) return
  wokeUp = true
  if (polling) pollAgain = true
  else void poll($)
}

/** Le panneau fermé, ou présent mais pas montré ; une liste illisible le garde pour montré (sans signal, 3 s). */
async function readPaneHidden($: EngineInterface): Promise<void> {
  paneHidden = await paneAway($)
}

async function paneAway($: EngineInterface): Promise<boolean> {
  try {
    const pane = (await $.ui.panes()).find(p => p.id === PANE)
    return pane === undefined || pane.isShown === false
  } catch {
    return false
  }
}

/** Les surfaces de cette session, relues au pas complet : elles mettent la session au repos ou l'en sortent (#348). */
async function noteSurfacesSeen($: EngineInterface): Promise<void> {
  await readVisibility($)
}

async function refresh($: EngineInterface): Promise<void> {
  await checkZones($)
  // Rien n'a changé : aucun dessin. Chaque étape ne redessine que ce qu'elle a vu bouger.
  const before = knownSource?.dir
  const source = await sourceNow($)
  if (!source) return
  if (before !== undefined && before !== source.dir) await stepUpdate($, 'themeStamp', v => v + 1)
  await refreshSessions($, source, false)
  const stamped = await restamp($, source)
  await flushStep($)
  if (stamped) {
    await summarize($, source)
    void judgeRecos($, source)
  }
  await noteSurfacesSeen($)
}

// ── Rafraîchir (#138) ─────────────────────────────────────────────────────

/**
 * Où la dernière version publiée se lit : le `plugin.json` du dépôt public, que `tools/release.py` publie
 * à chaque version (`PUBLIC_REPO`). Le dépôt de travail, privé, n'est pas lisible des autres comptes.
 */
const PUBLISHED_RAW = 'https://raw.githubusercontent.com/bbr21/roadmap-plugin/main/plugins/roadmap/.claude-plugin/plugin.json'
const PUBLISHED_API = 'repos/bbr21/roadmap-plugin/contents/plugins/roadmap/.claude-plugin/plugin.json'
/**
 * Les lectures, dans l'ordre : `curl`, sans compte ; puis `gh`, en secours. Chacune par le PATH, puis à sa
 * place sur le Mac (l'app lance les commandes sans le PATH du terminal).
 */
const PUBLISHED_READS: readonly (readonly string[])[] = [
  ...['curl', '/usr/bin/curl'].map(c => [c, '-fsSL', '--max-time', '10', PUBLISHED_RAW]),
  ...['gh', '/opt/homebrew/bin/gh', '/usr/local/bin/gh'].map(g => [g, 'api', '-H', 'Accept: application/vnd.github.raw', PUBLISHED_API]),
]

/** La version que tourne cette session : lue au chargement du module, avant qu'une synchro de l'app ne réécrive le fichier. */
let sessionVersion: string | undefined

async function pluginVersionAt($: EngineInterface, root: string): Promise<string | undefined> {
  return publishedVersionOf((await readOr($, `${root}/.claude-plugin/plugin.json`)) ?? '')
}

export async function loadSessionVersion($: EngineInterface): Promise<string> {
  // Illisible, elle vaut « ? » une fois pour toutes : un dessin ne relit pas le fichier (un clic ne relit rien).
  sessionVersion ??= (await pluginVersionAt($, $.plugin.root)) ?? '?'
  return sessionVersion
}

/**
 * La version de l'app, que prendra la prochaine session, et d'où elle la tient. D'abord le magasin du compte :
 * le `manifest.json` du dossier `rpm` qui contient ce plugin dit le dossier de l'entrée roadmap, rangée sous
 * `roadmap` ou sous le dépôt public `roadmap-plugin` (`STORE_MARKETS`, #281). Sinon le
 * catalogue local de Claude Code (#178) : l'entrée `roadmap@roadmap` de `installed_plugins.json`.
 * Ni l'un ni l'autre (`--plugin-dir`, terminal) : rien.
 */
async function appVersion($: EngineInterface): Promise<{ version?: string; source?: 'store' | 'local' }> {
  const rpm = $.plugin.root.replace(/\/[^/]+\/?$/, '')
  try {
    const manifest = JSON.parse(await $.fs.read(`${rpm}/manifest.json`)) as { plugins?: { id?: unknown; name?: unknown; marketplaceName?: unknown }[] }
    const entry = (manifest.plugins ?? []).find(p => p.name === 'roadmap' && STORE_MARKETS.includes(String(p.marketplaceName)))
    if (entry && typeof entry.id === 'string') return { version: await pluginVersionAt($, `${rpm}/${entry.id}`), source: 'store' }
  } catch {
    // pas de magasin : le catalogue local
  }
  const config = ((await $.env.get('CLAUDE_CONFIG_DIR')) || `${(await $.env.get('HOME')) ?? ''}/.claude`).replace(/\/+$/, '')
  const version = localAppVersion((await readOr($, `${config}/plugins/installed_plugins.json`)) ?? '')
  return version ? { version, source: 'local' } : {}
}

/** La dernière version publiée, ou pourquoi elle ne se lit pas (la raison de la dernière lecture qui a démarré). */
async function publishedVersion($: EngineInterface): Promise<{ version?: string; error?: string }> {
  let error = 'ni curl ni gh'
  // Un outil qui a démarré et échoué (hors ligne, refus) ne se relance pas par un autre chemin.
  const started = new Set<string>()
  for (const argv of PUBLISHED_READS) {
    const tool = (argv[0] ?? '').replace(/^.*\//, '')
    if (started.has(tool)) continue
    try {
      const r = await $.process.run(argv, { timeoutMs: 15_000 })
      started.add(tool)
      const version = r.exitCode === 0 ? publishedVersionOf(r.stdout) : undefined
      if (version) return { version }
      error = (r.stderr.trim().split('\n')[0] ?? '').slice(0, 80) || 'réponse de GitHub illisible'
    } catch {
      // cette commande ne démarre pas : la suivante
    }
  }
  return { error }
}

/**
 * « Recharger » (#162) : le moteur refuse /reload-plugins lancé par un plugin dans une session de l'app ;
 * le bouton pose la commande dans la saisie (sinon la copie), puis redevient « Rafraîchir » et l'encart dit
 * ce qui s'est passé.
 */
export async function reloadPlugin($: EngineInterface): Promise<void> {
  let filled = false
  let copied = false
  try {
    filled = (await $.prompt.fill({ text: RELOAD_COMMAND })).isFilled
  } catch {
    // pas de saisie : la copie
  }
  if (!filled) {
    try {
      copied = (await $.ui.copy({ text: RELOAD_COMMAND })).isCopied
    } catch {
      // ni saisie ni presse-papiers : le texte seul
    }
  }
  await update($, versionNoteAtom, note => ({ ...note, action: undefined, gesture: reloadOutcome({ filled, copied }) }))
}

/**
 * « Mettre à jour » (#178, maquette A) : le catalogue local se met à jour par deux commandes que le panneau ne
 * peut pas lancer ; le bouton pose dans la saisie la demande à Claude (sinon la copie), puis redevient
 * « Rafraîchir » et l'encart dit ce qui s'est passé.
 */
export async function updateLocal($: EngineInterface): Promise<void> {
  let filled = false
  let copied = false
  try {
    filled = (await $.prompt.fill({ text: LOCAL_UPDATE_REQUEST })).isFilled
  } catch {
    // pas de saisie : la copie
  }
  if (!filled) {
    try {
      copied = (await $.ui.copy({ text: LOCAL_UPDATE_REQUEST })).isCopied
    } catch {
      // ni saisie ni presse-papiers : le texte seul
    }
  }
  await update($, versionNoteAtom, note => ({ ...note, action: undefined, gesture: updateLocalOutcome({ filled, copied }) }))
}

let refreshing = false

/** Le bouton Rafraîchir : tout se relit (fichiers, titres, sessions), puis les versions se comparent. */
export async function refreshAll($: EngineInterface): Promise<void> {
  if (refreshing) return
  refreshing = true
  try {
    const session = await loadSessionVersion($)
    await update($, versionNoteAtom, () => ({ state: 'checking', text: '', foot: `roadmap ${session} · vérification…`, session }))
    paneCache = undefined
    parsedFiles.clear()
    await update($, retryAtom, v => v + 1)
    await refresh($)
    const [app, published] = await Promise.all([appVersion($), publishedVersion($)])
    const note = versionNote({ session, app: app.version, source: app.source, published: published.version, publishedError: published.error })
    await update($, versionNoteAtom, () => ({ ...note, session }))
  } catch {
    const session = await loadSessionVersion($)
    await update($, versionNoteAtom, () => ({ state: 'unknown', text: '', foot: `roadmap ${session} · non vérifiée`, session }))
  } finally {
    refreshing = false
  }
}

// ---------------------------------------------------------------- la file des tests lourds (#321)

/** Les PID vivants de la file, relus par `ps` au plus toutes les 30 s et quand la file change ; `undefined` : `ps` illisible, tout PID vit. */
export let queuePids: { key: string; at: number; alive?: Set<number> } = { key: '', at: 0 }
/** Écrit `queuePids` depuis un autre module : un import ne s'écrit pas (#646). */
export function setQueuePids(v: typeof queuePids): typeof queuePids {
  return (queuePids = v)
}
const QUEUE_PS_MS = 30_000
/** Ce que le dernier pas a vu de la file (et la minute) : changé, le panneau se redessine. */
export let queueSeen = ''
/** Écrit `queueSeen` depuis un autre module : un import ne s'écrit pas (#646). */
export function setQueueSeen(v: typeof queueSeen): typeof queueSeen {
  return (queueSeen = v)
}
/** Vrai quand le dernier dessin était celui de Maestro, seul à montrer la file : les pas ne la relisent que pour lui. */
export let queueWanted = false
/** Écrit `queueWanted` depuis un autre module : un import ne s'écrit pas (#646). */
export function setQueueWanted(v: typeof queueWanted): typeof queueWanted {
  return (queueWanted = v)
}

/**
 * La file des tests lourds du Mac (#222, #249, #323), lue des fichiers de one-at-a-time.sh (#321) : le dossier
 * commun `heavy-tests/mac`, ses places `lock*` et ses tickets. Quelques lectures de
 * fichiers ; un `ps` borné, seulement quand la file n'est pas vide, dit les PID morts. Rien ne lève.
 */
export async function readQueue($: EngineInterface): Promise<HeavyQueue | undefined> {
  try {
    // Le dossier par défaut du script ; ROADMAP_LOCKS_DIR ne sert qu'à ses tests.
    const locks = `${((await homeDir($)) ?? '').replace(/\/+$/, '')}/.claude/locks`
    const dir = heavyQueueDir(locks)
    const text = (path: string) => $.fs.read(path).catch(() => undefined)
    const entries = await $.fs.list(dir).catch(() => [])
    const places = entries.filter(e => e.kind === 'dir' && /^lock(?:-(?:\d+|types|release))?$/.test(e.name)).map(e => e.name).sort()
    const names = (await $.fs.list(`${dir}/queue`).catch(() => [])).filter(e => e.kind === 'file' && !e.name.startsWith('.')).map(e => e.name)
    const [slots, tickets] = await Promise.all([
      Promise.all(places.map(async place => {
        const [owner, load] = await Promise.all([text(`${dir}/${place}/owner`), text(`${dir}/${place}/load`)])
        return { ...(owner !== undefined ? { owner } : {}), ...(load !== undefined ? { load } : {}) }
      })),
      Promise.all(names.map(async name => ({ name, text: (await text(`${dir}/queue/${name}`)) ?? '' }))),
    ])
    const now = await $.clock.now()
    const files = { slots, tickets }
    const all = readHeavyQueue(files, Math.floor(now / 1000))
    if (!all) return undefined
    const pids = [...all.owners.map(o => o.pid), ...all.waiting.map(w => w.pid)].sort((a, b) => a - b)
    const key = pids.join(',')
    if (key !== queuePids.key || now - queuePids.at >= QUEUE_PS_MS) {
      queuePids = { key, at: now }
      const ran = await $.process.run(['ps', '-o', 'pid=', '-p', key], { timeoutMs: 5_000 }).catch(() => undefined)
      // `ps -p` sort en 1 quand aucun PID ne vit ; tout autre code : illisible.
      if (ran && (ran.exitCode === 0 || ran.exitCode === 1)) queuePids.alive = new Set(ran.stdout.split(/\s+/).filter(Boolean).map(Number))
    }
    const alive = queuePids.alive
    return alive ? readHeavyQueue(files, Math.floor(now / 1000), pid => alive.has(pid)) : all
  } catch {
    return undefined
  }
}

/** Un pas de la minuterie chez Maestro : la file relue ; changée (ou une minute passée tant qu'elle n'est pas vide), le panneau se redessine. */
async function restampQueue($: EngineInterface): Promise<void> {
  if (!queueWanted) return
  const q = await readQueue($)
  const seen = q ? JSON.stringify([q, Math.floor((await $.clock.now()) / 60_000)]) : ''
  if (seen === queueSeen) return
  queueSeen = seen
  await stepUpdate($, 'liveVersion', v => v + 1)
}

// ---------------------------------------------------------------- Maestro dose ses sessions (#324)

/**
 * La file des lancements, commune à tous les Maestro du Mac (#345), et les cartes posées pas encore démarrées :
 * dans le store, ils survivent au rechargement. `launch-queue:<id>` est la file par Maestro de #324, versée une fois.
 */
const LAUNCH_QUEUE_KEY = 'launch-queue'
const LAUNCH_QUEUE_PREFIX = 'launch-queue:'
const LAUNCH_CARDS_KEY = 'launch-cards'
/** La santé du Mac (charge, mémoire, sessions vivantes, #403), relue au plus toutes les 30 s, et seulement quand un lancement se décide. */
let doseLoad: { at: number; load?: MacLoad } = { at: -Infinity }
const DOSE_LOAD_MS = 30_000
/** Un départ raté (le message n'a pas pu se préparer) : la tête de file se réessaie une minute plus tard. */
let doseRetryAt = 0
const DOSE_RETRY_MS = 60_000
/** Les tâches que la relève vient de lancer : leur carte passe la décision (repli par Claude compris). */
const doseAllowed = new Map<string, number>()
/** Depuis quand chaque entrée d'un autre Maestro peut partir sans partir (#372, `liveQueue`). */
const queueSince = new Map<string, number>()
/** Ce que le dernier pas a vu de la file de ce Maestro, pour le bloc « En cours » ; changé, le panneau se redessine. */
type DoseView = { queue: (GlobalQueued & { rank: number })[]; projectTaken: number; projectMax: number; macTaken: number; macMax: number; queued: number; why: DoseWhy; load?: MacLoad }
export let doseView: DoseView | undefined
let doseSeenKey = ''
/**
 * La liste vue par le dernier compte des places au repos (#367, #611) : son contenu et le pas du compte. Comparée par son
 * adresse, elle ne se retrouvait jamais (chaque lecture rend une liste neuve) : le raccourci ne servait pas, deux lectures
 * du store de plus par pas. Un compte se refait au moins une fois par pas complet : une session devient oisive sans que
 * la liste change.
 */
let idleRowsSeen: { json: string; tick: number } | undefined
let relieving = false

/** Les deux plafonds réglés (options `projectSessions` et `macSessions`), 3 et 12 par défaut. */
/** Le délai après lequel une session au repos, ou une carte pas démarrée, rend sa place (option `idleMinutes`, #374). */
function doseIdleMs(): number {
  return placeIdleMs(settings.idleMinutes)
}

function doseMaxes(): { projectMax: number; macMax: number } {
  const pos = (v: unknown, fallback: number) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : fallback)
  return { projectMax: pos(settings.projectSessions, 3), macMax: pos(settings.macSessions, 12) }
}

async function readMacLoad($: EngineInterface, now: number): Promise<MacLoad | undefined> {
  if (now - doseLoad.at < DOSE_LOAD_MS) return doseLoad.load
  doseLoad = { at: now }
  try {
    const ran = await $.process.run(['sysctl', '-n', 'vm.loadavg', 'hw.ncpu', 'vm.swapusage'], { timeoutMs: 5_000 })
    if (ran.exitCode !== 0) return doseLoad.load
    // #403 : la mémoire libre et les sessions vivantes ; chacun illisible, la décision s'en passe.
    let pressure = ''
    try {
      const r = await $.process.run(['memory_pressure', '-Q'], { timeoutMs: 5_000 })
      if (r.exitCode === 0) pressure = r.stdout
    } catch {
      // memory_pressure absent : la mémoire ne décide pas
    }
    let live = ''
    try {
      const r = await $.process.run(['pgrep', '-x', 'claude'], { timeoutMs: 5_000 })
      if (r.exitCode === 0 || r.exitCode === 1) live = liveLine(r.stdout)
    } catch {
      // pgrep absent : les sessions vivantes ne décident pas
    }
    doseLoad.load = macLoad([ran.stdout, pressure, live].join('\n'))
  } catch {
    // sysctl absent (hors macOS) : seul le plafond décide
  }
  return doseLoad.load
}

function globalQueueOf(value: unknown): GlobalQueued[] {
  if (!Array.isArray(value)) return []
  return value.filter((q): q is GlobalQueued => {
    const v = q as Partial<GlobalQueued> | null
    return (
      !!v && typeof v.id === 'string' && typeof v.title === 'string' && typeof v.at === 'number' && typeof v.maestro === 'string' && typeof v.project === 'string' &&
      Array.isArray(v.match) && Array.isArray(v.after) &&
      (typeof v.card === 'object' || typeof v.launch === 'object' || (v.kind === 'resume' && typeof v.sessionId === 'string'))
    )
  })
}

async function readGlobalQueue($: EngineInterface): Promise<GlobalQueued[]> {
  return globalQueueOf(await storeGet($, LAUNCH_QUEUE_KEY).catch(() => undefined)).filter(e => !cardedSince(e))
}

/**
 * F338, suite (RM-732, 2026-12-24) : l'entrée de ce Maestro dont l'app a déjà pris la carte, posée après elle. Son retrait peut
 * se perdre (une autre session réécrit la file qu'elle avait lue avant) : elle ne compte plus, et la relève l'ôte du store.
 * Un ▶ cliqué depuis la carte est plus jeune : il reste.
 */
function cardedSince(e: GlobalQueued): boolean {
  if (e.kind === 'resume' || e.carded !== undefined || e.maestro !== ownSession?.id || !knownSource) return false
  if (e.project !== doseProject().project) return false
  const at = pendingCards.get(pendingKey(knownSource, e.id))?.at
  return at !== undefined && e.at < at
}

/** Ôte du store les entrées que `cardedSince` écarte ; rien à ôter : aucune écriture. */
async function dropCarded($: EngineInterface): Promise<void> {
  if (![...pendingCards.values()].some(c => c.at !== undefined)) return
  const stored = globalQueueOf(await storeGet($, LAUNCH_QUEUE_KEY).catch(() => undefined))
  const next = stored.filter(e => !cardedSince(e))
  if (next.length !== stored.length) await storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue)
}

/** Les sessions que la liste donne pour archivées : leurs entrées de la file n'ont plus de Maestro pour les lancer. */
function archivedIds(rows: readonly unknown[]): Set<string> {
  return new Set(rows.flatMap(r => {
    const row = r as { sessionId?: unknown; isArchived?: unknown }
    return typeof row.sessionId === 'string' && row.isArchived === true ? [row.sessionId] : []
  }))
}

/**
 * Écrit la file commune : relue juste avant, `change` ne s'applique qu'aux entrées de ce Maestro, celles des
 * autres restent telles quelles (celles d'un Maestro archivé aussi : un Maestro qui tourne les reprend, #374).
 * Rend la file écrite. `_rows` reste pour les appelants, sans effet depuis #374.
 */
async function writeOwnQueue($: EngineInterface, ownId: string, change: (own: GlobalQueued[]) => GlobalQueued[], _rows?: readonly unknown[]): Promise<GlobalQueued[]> {
  const stored = await readGlobalQueue($)
  const others = stored.filter(e => e.maestro !== ownId)
  const next = [...others, ...change(stored.filter(e => e.maestro === ownId))]
  if (JSON.stringify(next) !== JSON.stringify(stored)) await storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue)
  return next
}

/**
 * Reprend l'entrée lâchée d'un autre Maestro (#374) : la file relue juste avant, l'entrée encore à lui et pas en
 * vol devient celle de ce Maestro, avec la trace de la reprise. Deux Maestros qui la reprennent au même pas : la
 * dernière écriture l'emporte, et chacun ne la lance qu'au pas suivant, s'il la tient encore. Rend la file écrite.
 */
async function takeEntry($: EngineInterface, ownId: string, lost: GlobalQueued, now: number, wrongful = false, keepHeld = false): Promise<GlobalQueued[]> {
  const stored = await readGlobalQueue($)
  const same = (e: GlobalQueued) => e.maestro === lost.maestro && e.id === lost.id && e.project === lost.project && e.kind !== 'resume'
  const found = stored.find(same)
  if (!found || launchInFlight(found, now)) return stored
  // #389 : l'entrée prise à tort double celle qu'un autre Maestro tient encore (#187, deux fois en file le 2026-11-09) : elle sort.
  if (wrongful && stored.some(e => !same(e) && e.id === found.id && e.project === found.project && e.kind !== 'resume')) {
    const next = stored.filter(e => !same(e))
    await storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue)
    return next
  }
  const { launching: _, ...kept } = found
  // #382 : la retenue de Remote Control tenait au Maestro d'avant ; reprise, l'entrée part normalement d'ici.
  const { failed: held, ...plain } = kept
  const unheld = held?.remote ? plain : kept
  // #389 : la retenue posée chez une session qui n'est pas un Maestro (son tour de relève fini sans lancement) ne vaut rien.
  // #424 : celle d'un Maestro parti (`keepHeld`) vaut encore : l'entrée change de Maestro et attend toujours son ▶.
  const { held: _held, ...free } = unheld
  const rest = wrongful && !keepHeld ? free : unheld
  const next = stored.map(e => (same(e) ? { ...rest, maestro: ownId, taken: { from: found.maestro, at: now } } : e))
  await storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue)
  return next
}

/** La source et les tâches ouvertes du projet d'une entrée (#374) : celui de ce Maestro, ou un autre projet connu (entrée reprise). */
async function entrySource($: EngineInterface, e: GlobalQueued, own: { source: Source | null | undefined; open: readonly Task[] | undefined }): Promise<{ source: Source; open: readonly Task[] | undefined; away: boolean } | undefined> {
  const mine = doseProject().project
  if (e.project === mine) return own.source ? { source: own.source, open: own.open, away: false } : undefined
  const local = own.source ?? undefined
  const found = (await otherSources($, local)).find(s => (s.root ?? s.dir) === e.project)
  if (!found) return undefined
  const tasks = await load($, files(found).open, 'ROADMAP.md')
  return { source: found, open: typeof tasks === 'string' ? undefined : tasks, away: true }
}

/** Les prérequis d'une tâche (`après:`), pour l'ordre de la file. */
function prereqsIn(tasks: readonly Task[]): (id: string) => readonly string[] {
  return id => (tasks.find(t => t.id === id)?.apres ?? '').split(/[,\s]+/).filter(Boolean)
}

/** Le projet de ce Maestro : sa racine, les préfixes de ses dossiers et son nom (le dernier segment de la racine). */
function doseProject(): { project: string; match: string[]; name: string } {
  const project = knownSource ? (knownSource.root ?? knownSource.dir) : ''
  return { project, match: knownSource?.match ?? [], name: project.split('/').filter(Boolean).pop() ?? '' }
}

/** Les sessions dont la file de #324 a été lue vide (RM-847) : plus rien ne l'écrit, elle ne se relit pas à chaque pas. */
const oldQueueEmpty = new Set<string>()

/** La file de #324 de ce Maestro, versée une fois dans la file commune, puis effacée. */
async function migrateOldQueue($: EngineInterface, ownId: string): Promise<void> {
  if (oldQueueEmpty.has(ownId)) return
  const oldKey = `${LAUNCH_QUEUE_PREFIX}${ownId}`
  const stored = await storeGet($, oldKey).then(value => ({ value }), () => undefined)
  if (!stored) return
  const old = queuedOf(stored.value)
  if (old.length === 0) oldQueueEmpty.add(ownId)
  if (old.length === 0 || !knownSource) return
  const tasks = await load($, files(knownSource).open, 'ROADMAP.md')
  const after = prereqsIn(typeof tasks === 'string' ? [] : tasks)
  const { project, match } = doseProject()
  await writeOwnQueue($, ownId, own => [...own, ...old.filter(q => !own.some(o => o.id === q.id)).map(q => ({ ...q, maestro: ownId, project, match, after: [...after(q.id)] }))])
  await storeDelete($, oldKey)
}

function queuedOf(value: unknown): QueuedLaunch[] {
  if (!Array.isArray(value)) return []
  return value.filter((q): q is QueuedLaunch => {
    const v = q as Partial<QueuedLaunch> | null
    return !!v && typeof v.id === 'string' && typeof v.title === 'string' && typeof v.at === 'number' && (typeof v.card === 'object' || typeof v.launch === 'object')
  })
}

type DoseCard = { title: string; at: number; project: string }

async function doseCards($: EngineInterface, now: number): Promise<DoseCard[]> {
  const stored: unknown = await storeGet($, LAUNCH_CARDS_KEY).catch(() => undefined)
  if (!Array.isArray(stored)) return []
  return stored.filter((c): c is DoseCard => !!c && typeof c.title === 'string' && typeof c.at === 'number' && now - c.at < doseIdleMs()).map(c => ({ ...c, project: typeof c.project === 'string' ? c.project : '' }))
}

/** Une carte posée par Maestro réserve sa place, pour son projet et pour le Mac, jusqu'au Start de BBR (le délai de repos au plus, #374). */
export async function reserveCard($: EngineInterface, title: string): Promise<void> {
  try {
    const now = await $.clock.now()
    const kept = (await doseCards($, now)).filter(c => !sameCardTitle(c.title, title))
    await storeSet($, LAUNCH_CARDS_KEY, [...kept, { title, at: now, project: doseProject().project }])
  } catch {
    // store illisible : la place se lira à l'ouverture de la session
  }
}

/** Rend la place qu'une carte réservait (#374) : son départ a raté, rien ne démarrera. */
async function unreserveCard($: EngineInterface, title: string): Promise<void> {
  try {
    const now = await $.clock.now()
    const cards = await doseCards($, now)
    if (cards.some(c => sameCardTitle(c.title, title))) await storeSet($, LAUNCH_CARDS_KEY, cards.filter(c => !sameCardTitle(c.title, title)))
  } catch {
    // store illisible : la réservation tombera à son délai
  }
}

/**
 * La réponse de l'app à la carte `#N` de ce Maestro (#374) : acceptée, l'entrée `#N` sort de la file ; refusée
 * (Remote Control, mode auto), elle y reste, sans vol, avec la trace du refus, et sa place se rend.
 */
export async function settleQueued($: EngineInterface, ownId: string, title: string, ran: ToolCallResult, card?: Record<string, unknown>): Promise<boolean> {
  const id = sessionTitleId(title)
  if (id === undefined) return false
  const stored = await readGlobalQueue($)
  const mine = stored.find(q => q.maestro === ownId && q.id === id && q.kind !== 'resume')
  // #810 : « Nothing was proposed » (#452) arrive sans `deny` ni `isError` : il compte comme un refus.
  const refused = ran.deny !== undefined || !!ran.isError || cardNotProposed(ran)
  if (!mine) {
    // F338 : le refus « own words » d'une carte hors de la file ne se retient pas : elle partirait au premier « ok », sans accord.
    if (!refused || !card || !isRemoteControlRefusal(ran.deny ?? ran.text ?? '')) return false
    // #810 : la carte de Maestro, place libre, refusée sous Remote Control : retenue en file jusqu'au prochain mot tapé.
    const at = await $.clock.now()
    const { project, match } = doseProject()
    const reason = clip((ran.deny ?? ran.text ?? '').replace(/\s+/g, ' ').trim(), 200)
    await writeOwnQueue($, ownId, own => [...own.filter(q => q.id !== id || q.kind === 'resume'), { id, title, card, at, maestro: ownId, project, match, after: [], failed: { at, reason, remote: true as const } }])
    await unreserveCard($, title)
    doseSeenKey = ''
    return true
  }
  if (!refused) {
    await writeOwnQueue($, ownId, own => own.filter(q => q.id !== id || q.kind === 'resume'))
    return false
  }
  const now = await $.clock.now()
  const said = ran.deny ?? ran.text ?? 'refusée sans motif'
  // #382 : Remote Control retient l'entrée jusqu'au prochain mot de la personne ; une entrée déjà retenue le reste, sans réécriture.
  // F338 : le même sort quand l'app refuse un tour que la personne n'a pas ouvert.
  const words = isWordsRefusal(said)
  const remote = words || isRemoteControlRefusal(said)
  if (remote && mine.failed?.remote) return true
  const reason = clip(said.replace(/\s+/g, ' ').trim(), 200)
  await writeOwnQueue($, ownId, own => own.map(q => (q.id === id && q.kind !== 'resume' ? failedEntry(q, now, reason, remote, words) : q)))
  await unreserveCard($, title)
  // #383 : la carte de repli du même tour passe la décision, au lieu de rentrer en file.
  doseAllowed.set(id, now + DOSE_RETRY_MS * 2)
  doseRetryAt = now + DOSE_RETRY_MS
  doseSeenKey = ''
  return remote
}

/** L'entrée retenue (#383) : plus en vol, ni départ raté ; elle attend un ▶ de la personne. */
function heldEntry(q: GlobalQueued, at: number, reason: string, cause: 'refused'): GlobalQueued {
  const { launching: _, failed: __, ...rest } = q
  return { ...rest, held: { at, reason, cause } }
}

/** L'entrée dont le départ a raté (#374) : plus en vol, la trace de son refus ; `remote` (#382) : retenue jusqu'au mot de la personne, `words` : hors Remote Control. */
function failedEntry(q: GlobalQueued, at: number, reason: string, remote = false, words = false): GlobalQueued {
  const { launching: _, ...rest } = q
  return { ...rest, failed: { at, reason, ...(remote ? { remote: true as const } : {}), ...(words ? { words: true as const } : {}) } }
}

/** Les pauses du store (#367) : `session-pauses`, les valeurs mal formées ignorées. */
export async function readPauses($: EngineInterface): Promise<Record<string, SessionPause>> {
  return sessionPausesOf(await storeGet($, SESSION_PAUSES_KEY).catch(() => undefined))
}

/** Pose (ou, sans `p`, ôte) la pause d'une session (#367) : la clé relue juste avant, écrite par `storeSet`, effacée quand elle se vide. */
export async function writePause($: EngineInterface, sessionId: string, p: SessionPause | undefined): Promise<void> {
  const current = await readPauses($)
  const next = { ...current }
  if (p) next[sessionId] = p
  else delete next[sessionId]
  if (JSON.stringify(next) === JSON.stringify(current)) return
  if (Object.keys(next).length === 0) await storeDelete($, SESSION_PAUSES_KEY)
  else await storeSet($, SESSION_PAUSES_KEY, next as unknown as StoreValue)
}

/** Ce que les décisions de ce pas lisent : les places du Mac, les cartes réservées, la charge, les plafonds. */
type DoseState = { pauses: Record<string, SessionPause>; maestros: Set<string>; marks: Set<string>; statuses: Map<string, ChildStatus | undefined>; rows: unknown[]; cwds: string[]; reserved: string[]; cards: DoseCard[]; macTaken: number; macSessions: number; load?: MacLoad; projectMax: number; macMax: number; cloudTaken?: number }

async function doseState($: EngineInterface, now: number, read?: Record<string, SessionPause>, cached = false): Promise<DoseState> {
  const pauses = read ?? (await readPauses($))
  // `cached` (#367) : la dernière liste lue, sans appel d'outil ; la file vide ne fait pas relire la liste à chaque pas (#348).
  // #519 : la liste lue par ce pas de la minuterie (`matchSessions`, juste avant) ne se relit pas.
  const rows = cached || (polling && listReadTick === pollTick) ? lastListRows : (await readListRows($)).rows
  const statuses = new Map<string, ChildStatus | undefined>()
  // #519 : les notes ensemble, et les marques avec elles, pas l'une après l'autre.
  const ids = rows.flatMap(raw => {
    const r = raw as { sessionId?: unknown; title?: unknown; isRunning?: unknown }
    return typeof r.sessionId === 'string' && typeof r.title === 'string' && r.isRunning !== true && sessionTitleId(r.title) !== undefined ? [r.sessionId] : []
  })
  const [notes, stored] = await Promise.all([
    Promise.all(ids.map(id => readChildNote($, id).then(childStatusOf, () => undefined))),
    loadMaestros($),
  ])
  ids.forEach((id, i) => statuses.set(id, notes[i]))
  const marks = new Set(Object.keys(stored))
  const maestros = maestroSessionIds(rows, marks)
  const cards = await doseCards($, now)
  // #367 : une session en pause ne tient aucune place
  const paused = new Set(Object.entries(pauses).flatMap(([id, p]) => (p.state === 'paused' ? [id] : [])))
  const places = launchPlaces(rows, id => statuses.get(id), cards, now, maestros, doseProject().match, paused, doseIdleMs())
  const { projectMax, macMax } = doseMaxes()
  const load = places.taken < macMax ? await readMacLoad($, now) : doseLoad.load
  // #510 : les lignes cloud tenues du projet (la roadmap se garde par sa date et sa taille, #337) ; au repos (`cached`),
  // le dernier compte, sans appel au moteur.
  if (!cached) lastCloudTaken = cloudPlaces(await openTasksNow($), places.reserved)
  const cloudTaken = lastCloudTaken
  return { cloudTaken, pauses, maestros, marks, statuses, rows, cwds: places.cwds, reserved: places.reserved, cards, macTaken: places.taken, macSessions: places.taken - places.reserved.length, ...(load ? { load } : {}), projectMax, macMax }
}

/** Les places tenues par les lignes cloud du projet, au dernier pas qui a relu la roadmap (#510). */
let lastCloudTaken = 0

/** Les tâches ouvertes du projet de ce panneau, vides en panne (la roadmap se garde par sa date et sa taille, #337). */
async function openTasksNow($: EngineInterface): Promise<Task[]> {
  if (!knownSource) return []
  const loaded = await load($, files(knownSource).open, 'ROADMAP.md').catch(() => [] as Task[])
  return typeof loaded === 'string' ? [] : loaded
}

/** Les places d'un projet : ses sessions (par `cwd`) et ses cartes réservées dont la session n'est pas ouverte. */
function placesOf(state: DoseState, project: string, match: readonly string[]): number {
  const cards = state.cards.filter(c => c.project === project && state.reserved.includes(sessionTitleId(c.title) ?? '')).length
  // #510 : les sessions cloud du projet de ce Maestro, par leurs lignes (la liste de l'app ne les montre pas).
  const cloud = project === doseProject().project ? (state.cloudTaken ?? 0) : 0
  return projectTaken(state.cwds, match) + cards + cloud
}

/** La cible qu'une entrée de la file a gardée : un ▶ Cloud, ou la carte cible cloud d'un modèle, mission comprise. */
function entryAskedCloud(e: Pick<QueuedLaunch, 'launch' | 'card'>): boolean {
  return e.launch?.target === 'cloud' || (e.card !== undefined && cardTargetOf(e.card) === 'cloud')
}

/** Une entrée de la file qui part en cloud (#510) ; cloud coupé (RM-625), elle repart en local. */
function entryIsCloud(e: Pick<QueuedLaunch, 'launch' | 'card'>): boolean {
  return cloudAllowed() && entryAskedCloud(e)
}

/**
 * La décision pour un projet : son plafond, celui du Mac, puis la charge. Une entrée cloud (#510) ne regarde que le
 * plafond du projet : elle tient une place chez Maestro, mais ne charge pas le Mac.
 */
function gateFor(state: DoseState, project: string, match: readonly string[], cloud = false) {
  if (cloud) return cloudGate({ projectTaken: placesOf(state, project, match), projectMax: state.projectMax })
  return launchGate({ projectTaken: placesOf(state, project, match), projectMax: state.projectMax, macTaken: state.macTaken, macMax: state.macMax, ...(state.load ? { load: state.load } : {}) })
}

/**
 * Le lancement d'une tâche chez Maestro passe-t-il (#324, #345) ? Il passe quand aucune entrée de la file commune
 * qui peut partir n'est devant lui et que son projet a une place ; sinon il entre dans la file, à son rang du Mac,
 * et la réponse est le refus à dire. Une entrée devant retenue par son projet plein, ou lâchée par son Maestro
 * (`liveQueue`), ne le retient pas (#372). Hors Maestro, sans numéro, lancé par la relève, ou l'option « File de
 * lancement » éteinte (#372) : il passe.
 */
export async function doseLaunch($: EngineInterface, id: string | undefined, entry: Omit<QueuedLaunch, 'at' | 'id'>): Promise<{ refusal?: string; ownId?: string }> {
  if (id === undefined || !settings.launchQueue) return {}
  await cloudAllowedNow($)
  try {
    if (!(await maestroHere($))) return {}
    const own = await readOwnSession($)
    if (!own.id) return {}
    const ownId = own.id
    const now = await $.clock.now()
    const allowed = doseAllowed.get(id)
    if (allowed !== undefined && now < allowed) return { ownId }
    await migrateOldQueue($, ownId)
    const { project, match, name } = doseProject()
    const state = await doseState($, now)
    const gate = gateFor(state, project, match, entryIsCloud(entry))
    const queue = await readGlobalQueue($)
    const gateOf = (e: GlobalQueued) => gateFor(state, e.project, e.match, entryIsCloud(e))
    // #383 : ni une entrée retenue ni une entrée en vol (sa place est déjà réservée) ne sont tête.
    // #389 : une entrée retenue par Remote Control non plus : elle garde son rang, la suivante passe.
    const head = queueHead(liveQueue(globalQueueOrder(queue), gateOf, ownId, queueSince, now).filter(e => !queueRetained(e) && !launchInFlight(e, now)), gateOf)
    if (gate.go && (!head || (head.maestro === ownId && head.id === id))) {
      // #382 : une entrée retenue par Remote Control reste en file ; la réponse de l'app à la carte la règle (`settleQueued`).
      if (queue.some(q => q.maestro === ownId && q.id === id && q.kind !== 'resume' && !q.failed?.remote)) await writeOwnQueue($, ownId, own => own.filter(q => q.id !== id || q.kind === 'resume'), state.rows)
      return { ownId }
    }
    const tasks = knownSource ? await load($, files(knownSource).open, 'ROADMAP.md') : []
    const after = [...prereqsIn(typeof tasks === 'string' ? [] : tasks)(id)]
    // #367 : une tâche `prio:oui` entre en file prioritaire.
    const prio = typeof tasks !== 'string' && tasks.some(t => t.id === id && isPriority(t))
    const written = await writeOwnQueue(
      $,
      ownId,
      own => [...own.filter(q => q.id !== id || q.kind === 'resume'), { ...entry, id, at: queue.find(q => q.maestro === ownId && q.id === id && q.kind !== 'resume')?.at ?? now, maestro: ownId, project, match, after, ...(prio ? { prio: true as const } : {}) }],
      state.rows,
    )
    doseSeenKey = ''
    const rank = liveQueue(globalQueueOrder(written), gateOf, ownId, queueSince, now).findIndex(q => q.maestro === ownId && q.id === id) + 1
    const text = { id, rank, projectName: name, projectTaken: placesOf(state, project, match), projectMax: state.projectMax, macTaken: state.macTaken, macMax: state.macMax, why: gate.go ? ('project' as const) : gate.why, ...(state.load ? { load: state.load } : {}), ...(gate.go && head ? { ahead: head.id } : {}) }
    // Au ▶, le panneau dit l'entrée en file dans la conversation de Maestro ; à la carte du modèle, le refus est ce message.
    // #393 : sous Remote Control, hors mode Auto, ce message marquerait Maestro « piloté à distance » et ferait refuser la
    // carte de la relève (#390) : la note du ▶ (« En file : … ») et l’écran « Ordinateur » le disent seuls.
    if (entry.launch && releaseVia(await readRemoteFacts($, now)) === 'claude') queueSubmit($, queueEntryText(text))
    return { refusal: queuedRefusal(text) }
  } catch {
    return {}
  }
}

/** Le brief d'une relève ; en cloud, les champs de sa carte que l'app peut refuser et la mission, pour `cardEntry`. */
type ReleaseBrief = Parameters<typeof releasePrompt>[0] & { optional?: [field: string, value: unknown, note: string][]; mission?: boolean }

/**
 * Le brief que la relève donne à Maestro pour lancer l'entrée de tête : la carte stockée, ou celui du ▶ rejoué. `note`
 * s'ajoute au brief rendu et à celui que le crochet de `start_session` remet à la carte cloud (RM-857) : les mêmes mots.
 * `by` : qui a choisi le lieu, la personne au panneau si rien n'est dit.
 */
async function releaseBrief($: EngineInterface, head: GlobalQueued, source: Source | null | undefined, open: readonly Task[] | undefined, note = '', by?: PlaceBy): Promise<ReleaseBrief | undefined> {
  // Un ▶, et depuis #374 une carte en file, partent seuls : le brief se refait de la roadmap, jamais d'un texte gardé dans le store.
  const task = open?.find(t => t.id === head.id && !t.done)
  if ((!head.launch && !head.card) || !source || !task) return undefined
  await cloudAllowedNow($)
  const shortTitle = head.launch?.shortTitle ?? bareTitle(head.title)
  const brief = await briefOf($, source, task, shortTitle, head.launch?.extra ?? '', head.launch?.kind ?? '', false, by ?? (head.launch?.unclicked ? 'faute de clic en cloud' : undefined))
  // #510 : un ▶ Cloud mis en file repart en cloud : sa carte (brief cloud ou mission) se refait par sa couche, et le
  // crochet de `start_session` la donne telle quelle à la carte que pose Maestro (#512, #515).
  if (entryIsCloud(head) && task.id) {
    const mission = launchLayer(source, task, 'cloud') === 'mission'
    const layer = cloudLayer($, source, task, brief.title, mission)
    const prepared = await layer.prepare().catch(() => undefined)
    if (!prepared) return undefined
    // La raison du refus va à la file, au lieu d'un « task introuvable ».
    if ('why' in prepared) throw new Error(prepared.why)
    const prompt = `${String(prepared.card.prompt ?? '')}${note}`
    if (mission) pendingMissions.set(pendingKey(source, task.id), prompt)
    else pendingClouds.set(pendingKey(source, task.id), withTargetNote(prompt, 'cloud', recoOf(source, task), by))
    return { id: head.id, title: targetTitle(brief.title, 'cloud'), prompt, background: String(prepared.card.background ?? ''), travail: taskWork(source, task), bypass: false, target: 'cloud', optional: prepared.optional, mission }
  }
  const bypass = wantsBypass(settings.launchBypass, await ownMode($))
  // #490 : le modèle et l'effort que dit la tâche.
  const { effort, modelId: model } = await taskLaunch($, source, task)
  return {
    id: head.id,
    title: brief.title,
    prompt: `${bypass ? withBypassClause(brief.prompt) : brief.prompt}${note}`,
    background: brief.background,
    ...(effort ? { effort } : {}),
    ...(model ? { model } : {}),
    travail: taskWork(source, task),
    bypass,
  }
}

/**
 * Les sessions non prioritaires relancées à la main pendant une prio (#536) : elles ne lui cèdent plus jusqu'à la fin
 * de la prio. Gardées par ce panneau seulement ; un autre Maestro ouvert peut encore les redemander (limite admise).
 */
const prioExempt = new Set<string>()

/** Une session en pause relancée à la main tourne dès qu'elle a reçu son arrêt : sa pause ne s'efface qu'après ce délai, le temps que la liste le dise (#367). */
const PAUSE_SETTLE_MS = 15_000

/**
 * Le `at` de l'entrée `resume` d'une session mise en pause (#367) : cédée à une prioritaire, devant la première non
 * prioritaire ; cédée à une tâche passée devant, juste après son entrée (devant les non prioritaires si elle est
 * déjà partie) ; à la main, en bout de file.
 */
function resumeAt(queue: readonly GlobalQueued[], p: Pick<SessionPause, 'by' | 'for'>, now: number): number {
  const plain = queue.filter(e => !e.prio)
  const front = () => queueAtBetween(undefined, plain.length > 0 ? Math.min(...plain.map(e => e.at)) : undefined, now)
  if (p.by === 'hand') return queueAtBetween(queue.length > 0 ? Math.max(...queue.map(e => e.at)) : undefined, undefined, now)
  const target = p.by === 'order' ? queue.find(e => e.id === p.for && e.kind !== 'resume') : undefined
  if (!target) return front()
  const later = plain.filter(e => e.at > target.at).map(e => e.at)
  return queueAtBetween(target.at, later.length > 0 ? Math.min(...later) : undefined, now)
}

/**
 * Une session arrêtée passe en pause (#367, #383) : son entrée de reprise d'abord (une pause sans entrée ne
 * reprendrait jamais ; une entrée sans pause s'ôte au pas suivant), puis la pause exécutée. Une pause à la main ne
 * reprend qu'au « Reprendre » de la personne, jamais seule dès qu'une place se libère. Sert à la relève et au clic.
 */
async function parkStopped($: EngineInterface, ownId: string, sessionId: string, p: SessionPause, rows: readonly unknown[], now: number, fileOn = settings.launchQueue): Promise<{ pause: SessionPause; queue?: GlobalQueued[] }> {
  const row = openRowOf(rows, sessionId)
  const taskId = row ? sessionTitleId(row.title) : undefined
  let queue: GlobalQueued[] | undefined
  // #415 : une pause à la main a son entrée de reprise même la file éteinte (retenue, elle ne part qu'à « Reprendre ») ;
  // sans elle, la session sortait d'En cours et ne se montrait plus nulle part à l’écran « Ordinateur ».
  if (row && (fileOn || p.by === 'hand') && taskId !== undefined) {
    const stored = await readGlobalQueue($)
    if (!stored.some(q => q.kind === 'resume' && q.sessionId === sessionId)) {
      const mine = doseProject()
      const inMine = mine.match.some(prefix => row.cwd.startsWith(prefix))
      const root = row.cwd.split('/.claude/worktrees')[0].replace(/\/+$/, '')
      const at = resumeAt(stored, p, now)
      queue = await writeOwnQueue(
        $,
        ownId,
        own => [...own, { id: taskId, title: row.title, at, kind: 'resume', sessionId, maestro: ownId, project: inMine ? mine.project : root, match: inMine ? mine.match : [root], after: [], ...(p.by === 'hand' ? { held: { at: now, reason: 'mise en pause à la main', cause: 'refused' as const } } : {}) }],
        [...rows],
      )
    }
  }
  const { failed: _failed, ...asked } = p
  const pause: SessionPause = { ...asked, state: 'paused', maestro: ownId, at: now }
  await writePause($, sessionId, pause)
  return { pause, ...(queue ? { queue } : {}) }
}

/** La rangée de la liste d'une session ouverte (#367). */
type PauseRow = { sessionId: string; title: string; cwd: string; startedBy?: string; isRunning: boolean }
function openRowOf(rows: readonly unknown[], sessionId: string): PauseRow | undefined {
  for (const raw of rows) {
    const r = raw as { sessionId?: unknown; title?: unknown; cwd?: unknown; startedBy?: unknown; isArchived?: unknown; isRunning?: unknown }
    if (r.sessionId !== sessionId || r.isArchived === true) continue
    return { sessionId, title: typeof r.title === 'string' ? r.title : '', cwd: typeof r.cwd === 'string' ? r.cwd : '', ...(typeof r.startedBy === 'string' ? { startedBy: r.startedBy } : {}), isRunning: r.isRunning === true }
  }
  return undefined
}

/**
 * Les sessions de tâche ouvertes du Mac qui tiennent une place (#367, #536), avec leur Maestro parent (`startedBy`) :
 * ni les Maestros ni les sessions au repos depuis plus de 15 min (`launchPlaces`), ni celles de `pauses`, ni les
 * archivées. Une prioritaire se reconnaît à la marque de l’écran « Ordinateur », ou à `prio:` dans la roadmap de ce Maestro.
 * Partagée par `pickVictim` (qui cède) et par le mode prio (qui est retenu).
 */
async function openTaskSessions(
  $: EngineInterface,
  state: DoseState,
  queue: readonly GlobalQueued[],
  pauses: Record<string, SessionPause>,
  tasks: readonly Task[] | string,
  now: number,
): Promise<(YieldCandidate & { parent: string | undefined })[]> {
  const mine = doseProject()
  const marks = prioMarksOf(await storeGet($, PRIO_MARKS_KEY).catch(() => undefined))
  const heavyQueue = await readQueue($)
  const heavy = new Set([...(heavyQueue?.owners.map(o => o.branch) ?? []), ...(heavyQueue?.waiting.map(w => w.branch) ?? [])])
  const known = [{ project: mine.project, match: mine.match }, ...queue.map(e => ({ project: e.project, match: e.match }))]
  const open = typeof tasks === 'string' ? [] : tasks
  const found: { row: Record<string, unknown>; sessionId: string; id: string }[] = []
  for (const raw of state.rows) {
    const row = raw as Record<string, unknown>
    const sessionId = row.sessionId
    const id = typeof row.title === 'string' ? sessionTitleId(row.title) : undefined
    if (typeof sessionId !== 'string' || id === undefined || pauses[sessionId] || row.isArchived === true) continue
    // seule une session qui tient une place en libère une en la quittant (ni Maestro, ni au repos depuis plus de 15 min)
    if (launchPlaces([raw], sid => state.statuses.get(sid), [], now, state.maestros, [], undefined, doseIdleMs()).taken !== 1) continue
    found.push({ row, sessionId, id })
  }
  await learnCreated($, found.map(f => f.sessionId), now)
  const candidates: (YieldCandidate & { parent: string | undefined })[] = found.map(({ row, sessionId, id }) => {
    const cwd = typeof row.cwd === 'string' ? row.cwd : ''
    const root = cwd.split('/.claude/worktrees')[0].replace(/\/+$/, '')
    const owner = known.find(k => k.match.some(prefix => cwd.startsWith(prefix)))
    const project = owner?.project ?? root
    const prio = marks.has(`${project}#${id}`) || (project === mine.project && open.some(t => t.id === id && isPriority(t)))
    // la rangée de la liste ne porte pas toujours sa branche : celle de la ligne de roadmap (`branche:`) de ce projet
    const branch = typeof row.branch === 'string' ? row.branch : project === mine.project ? (open.find(t => t.id === id)?.branche ?? '') : ''
    return { sessionId, id, running: row.isRunning === true, prio, weight: sessionWeight(cwd, branch !== '' && heavy.has(branch)), createdAt: createdBySession.get(sessionId) ?? 0, cwd, parent: typeof row.startedBy === 'string' ? row.startedBy : undefined }
  })
  return candidates
}

/**
 * Qui cède sa place à la prioritaire `first` (#367) : parmi les sessions de tâche ouvertes du Mac qui tiennent une
 * place et ne sont pas déjà en pause, `pickYield` (jamais une prioritaire, d'abord celle qui ne tourne pas, puis la
 * plus lourde, puis la dernière lancée). La demande revient au Maestro parent de la session (`startedBy`), sinon à
 * celui-ci. Une prioritaire se reconnaît à la marque de l’écran « Ordinateur », ou à `prio:` dans la roadmap de ce Maestro.
 */
async function pickVictim(
  $: EngineInterface,
  ownId: string,
  state: DoseState,
  queue: readonly GlobalQueued[],
  first: GlobalQueued,
  pauses: Record<string, SessionPause>,
  tasks: readonly Task[] | string,
  now: number,
): Promise<{ sessionId: string; maestro: string } | undefined> {
  const gate = gateFor(state, first.project, first.match, entryIsCloud(first))
  if (gate.go) return undefined
  const candidates = await openTaskSessions($, state, queue, pauses, tasks, now)
  const picked = pickYield(candidates, gate.why, first.match)
  if (!picked) return undefined
  const parent = candidates.find(c => c.sessionId === picked.sessionId)?.parent
  return { sessionId: picked.sessionId, maestro: parent !== undefined && parent !== '' ? parent : ownId }
}

/** Ouvre une adresse en https dans le navigateur par défaut (#583) ; tout autre lien, ou un `open` refusé, lève avec un mot lisible. */
export async function openHttpsUrl($: EngineInterface, url: string): Promise<void> {
  if (!/^https:\/\/\S+$/.test(url)) throw new Error('seule une adresse en https s\'ouvre.')
  try {
    await $.process.run(['open', url], { timeoutMs: 10_000 })
  } catch {
    throw new Error(`le navigateur n'a pas ouvert ${url}.`)
  }
}

const CONTROL_CLOUD_MS = 60_000
let controlCloudMem: { at: number; value: CloudControlInput[] } | undefined
let controlCloudFlight: Promise<CloudControlInput[]> | undefined

/**
 * #629 : l'entrée de carte de l’écran « Ordinateur » d'une ligne cloud (`undefined` : pas de carte), sortie de
 * `readControlCloud` pour que le bloc « En cours » et la bande retrouvent la même carte et la même marque (#632).
 */
function controlCloudInputOf(t: BrandTask, root: string, now: number): CloudControlInput | undefined {
  if (!t.cloud || t.cloud.state === 'delivered' || t.mission?.state === 'done') return undefined
  const band = cloudRowFiche({ cloud: t.cloud, ...(t.mission ? { mission: t.mission } : {}) }).band
  // #566 : une PR ouverte sans mouvement depuis 12 h n'est plus « en session » : elle est sans nouvelles.
  const quietAt = t.mission ? undefined : cloudQuietSince(t.cloud, now)
  // #629 : une PR fusionnée n'a plus de carte (#635 : plus d'exception « en test », la ligne se clôt à la publication)
  const state = controlCloudState({ state: t.cloud.state, mark: band.mark, word: band.word, ...(quietAt !== undefined ? { quietAt } : {}), ...(t.mission ? { mission: true } : {}), now })
  if (!state) return undefined
  const movedAt = t.cloud.updatedAt ?? t.cloud.createdAt
  const session = cloudSessionLinkOf(t)
  return {
    root,
    id: t.id,
    title: t.label,
    word: state.word,
    tone: state.tone,
    ...(movedAt !== undefined ? { movedAt } : {}),
    ...(session ? { session } : {}),
    ...(t.cloud.url || t.cloud.number !== undefined ? { pr: { ...(t.cloud.number !== undefined ? { number: t.cloud.number } : {}), ...(t.cloud.url ? { url: t.cloud.url } : {}) } } : {}),
    ...(t.launchedAt !== undefined ? { launchedAt: t.launchedAt } : {}),
  }
}

/**
 * Les sessions cloud en cours de tous les projets connus, pour l’écran « Ordinateur » (#583) : les lignes `lieu:cloud`
 * de la roadmap de cette session et de chaque autre (`otherSources`), lues comme la bande de Maestro (`cloudTasksOf`).
 * Une source en panne n'empêche pas les autres ; gardé 60 s, une seule lecture en vol.
 */
async function readControlCloud($: EngineInterface, ownSource: () => Promise<Source | undefined>): Promise<CloudControlInput[]> {
  const now = await $.clock.now()
  if (controlCloudMem && now - controlCloudMem.at < CONTROL_CLOUD_MS) return controlCloudMem.value
  if (controlCloudFlight) return controlCloudFlight
  const run = (async () => {
    const own = await ownSource().catch(() => undefined)
    const sources = [...(own ? [own] : []), ...(await otherSources($, own).catch(() => [] as Source[]))]
    const out: CloudControlInput[] = []
    for (const s of sources) {
      try {
        const open = await loadParsed($, files(s).open, 'ROADMAP.md')
        const done = await loadParsed($, files(s).done, 'ROADMAP-fait.md')
        const tasks = [...(typeof open === 'string' ? [] : open), ...(typeof done === 'string' ? [] : done)]
        const root = s.root ?? s.dir
        for (const t of await cloudTasksOf($, s, tasks, x => x.nom ?? x.label, now)) {
          const entry = controlCloudInputOf(t, root, now)
          if (entry) out.push(entry)
        }
      } catch {
        // une source en panne ne retient pas les autres
      }
    }
    controlCloudMem = { at: await $.clock.now(), value: out }
    return out
  })()
  controlCloudFlight = run
  try {
    return await run
  } finally {
    controlCloudFlight = undefined
  }
}

/** #629 : les cartes retirées d'« En cours » de l’écran « Ordinateur », partagées par tous les panneaux. */
const CONTROL_RETIRED_KEY = 'control-retired'

/** #632 : les marques retirées, gardées en mémoire pour le bloc « En cours » et la bande ; relues au plus toutes les 60 s. */
let controlRetiredMem: { at: number; marks: ControlRetired } | undefined
async function controlRetiredNow($: EngineInterface, now: number): Promise<ControlRetired> {
  if (controlRetiredMem && now - controlRetiredMem.at >= 0 && now - controlRetiredMem.at < CLOUD_PRS_MS) return controlRetiredMem.marks
  controlRetiredMem = { at: now, marks: retiredMarks(await storeGet($, CONTROL_RETIRED_KEY).catch(() => undefined)) }
  return controlRetiredMem.marks
}

/**
 * #629 : lève la prise d'une ligne cloud (`releaseCloudLine`) dans la roadmap du projet `root`, quand sa carte muette
 * est retirée de l’écran « Ordinateur ». Une ligne déjà libre ou absente n'écrit rien. Lève si l'écriture est refusée.
 */
async function releaseCloudTake($: EngineInterface, own: Source | undefined, root: string, id: string): Promise<{ branch?: string; note?: string }> {
  const sources = [...(own ? [own] : []), ...(await otherSources($, own).catch(() => [] as Source[]))]
  const source = sources.find(s => (s.root ?? s.dir) === root)
  if (!source) throw new Error('la roadmap de ce projet ne se lit pas d\'ici.')
  let branch: string | undefined
  const wrote = await writeRoadmapFiles($, source, ['ROADMAP.md'], `roadmap: release ${taskLabel(id, source.prefix)} (cloud, retirée de l’écran « Ordinateur »)`, async (text): Promise<Written> => {
    branch = undefined
    const out = releaseCloudLine(text, id, source.prefix)
    // pas prise en cloud, ou introuvable : rien à écrire, la ligne n'était rattachée que par sa PR
    if ('error' in out) return {}
    branch = out.branch
    return { 'ROADMAP.md': out.text }
  })
  if ('error' in wrote) throw new Error(wrote.error)
  let note = wrote.note
  if (branch !== undefined) {
    const prise = await askPrise($, source, ['enlever', id, '--branche', branch])
    if (prise.got !== 'mine') note = [note, `Sa prise reste posée : ${prise.said || 'sans réponse'}`].filter(Boolean).join(' ')
    controlCloudMem = undefined
    try {
      await update($, liveVersionAtom, v => v + 1)
      $.ui.invalidate('ui.render')
    } catch {
      // le panneau se redessine à son prochain pas
    }
  }
  return { ...(branch !== undefined ? { branch } : {}), ...(note ? { note } : {}) }
}

/**
 * Ce que l’écran « Ordinateur » (#367) demande à ce module : la liste des sessions, la file, les pauses, les
 * marques de priorité, la roadmap de ce projet et l'ouverture d'une session. `controle.tsx` n'importe pas ce fichier.
 */
export function controlDeps($: EngineInterface): ControlDeps {
  const ownSource = async () => (knownSource !== undefined ? knownSource : await sourceNow($))
  return {
    rows: () => readListRows($),
    pauses: () => readPauses($),
    writePause: (sessionId, p) => writePause($, sessionId, p),
    queue: () => readGlobalQueue($),
    writeQueue: next => storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue),
    marks: async () => prioMarksOf(await storeGet($, PRIO_MARKS_KEY).catch(() => undefined)),
    ownPrio: async () => {
      const source = await ownSource()
      if (!source) return undefined
      const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
      if (typeof tasks === 'string') return undefined
      return { project: source.root ?? source.dir, ids: new Set(tasks.flatMap(t => (!t.done && t.id && isPriority(t) ? [t.id] : []))) }
    },
    statusOf: sessionId => readSteps($, sessionId),
    learnCreated: async ids => learnCreated($, ids, await $.clock.now()),
    createdOf: sessionId => createdBySession.get(sessionId),
    suites: () => readQueue($),
    machine: () => readMachine($),
    previous: async () => computerReading(await storeGet($, COMPUTER_KEY))?.verdict,
    publish: verdict => publishComputer($, verdict),
    now: async () => $.clock.now(),
    own: async () => {
      const own = await readOwnSession($)
      return own.id ? { sessionId: own.id, title: own.title, cwd: await $.session.cwd(), isRunning: ownRunningEvent?.running === true, isArchived: false } : undefined
    },
    maestros: async rows => maestroSessionIds(rows, new Set(Object.keys(await loadMaestros($)))),
    places: async (rows, statusOf, pauses) => {
      const now = await $.clock.now()
      const maestros = maestroSessionIds(rows, new Set(Object.keys(await loadMaestros($))))
      const paused = new Set(Object.entries(pauses).flatMap(([id, p]) => (p.state === 'paused' ? [id] : [])))
      // #374 : le compteur ne montre que les sessions ; une carte réservée pas démarrée n'y entre pas.
      return { taken: launchPlaces(rows, statusOf, [], now, maestros, [], paused, doseIdleMs()).taken, max: doseMaxes().macMax }
    },
    projectOf: queue => {
      const mine = doseProject()
      const known = [{ project: mine.project, match: mine.match }, ...queue.map(e => ({ project: e.project, match: e.match }))].filter(k => k.project !== '')
      return cwd => known.find(k => k.match.some(prefix => cwd.startsWith(prefix)))?.project ?? rootOfCwd(cwd)
    },
    ownId: async () => (await readOwnSession($)).id ?? '',
    ownIsMaestro: () => maestroHere($),
    // #383, retour de test : la Pause cliquée arrête la session tout de suite quand l'app le permet, sans attendre
    // le pas d'un Maestro (celui de la session pouvait ne pas tourner : #658, son Maestro dans un autre dossier).
    stopNow: async (sessionId, p) => {
      const ran = await $.tool.call({ tool: STOP_SESSION_TOOL, session_id: sessionId })
      if (ran.deny !== undefined || ran.isError) return false
      const ownId = (await readOwnSession($)).id ?? p.maestro
      const now = await $.clock.now()
      await parkStopped($, ownId, sessionId, p, lastListRows, now)
      return true
    },
    // #374 : le lien de la rangée sert de repli ; rien n'a ouvert la session, le volet lui-même le dit.
    open: async (sessionId, title, link) => {
      // L'identifiant de cette session, gardé dès le premier pas : son mode se lit dans la liste, sans appel au clic.
      await readOwnSession($)
      const via = await openSession($, { sessionId, title, ...(link ? { link } : {}) } as LiveEntry)
      if (via === 'note') throw new Error(`Session « ${title} » : ouvre-la depuis la barre latérale.`)
    },
    closed: async () => {
      const own = await ownSource().catch(() => undefined)
      const out = new Set<string>()
      // RM-874 : les roadmaps de tous les projets connus : une session finie d'un autre projet se compte finie aussi.
      for (const source of [...(own ? [own] : []), ...(await otherSources($, own).catch(() => [] as Source[]))]) {
        const tasks = await loadParsed($, files(source).done, 'ROADMAP-fait.md').catch(() => '')
        if (typeof tasks !== 'string') for (const t of tasks) if (t.done && t.id) out.add(`${source.root ?? source.dir}#${t.id}`)
      }
      return out
    },
    archive: async sessionId => {
      const ran = await $.tool.call({ tool: ARCHIVE_SESSION_TOOL, session_id: sessionId })
      if (ran.deny !== undefined || ran.isError) throw new Error(`archivage refusé : ${ran.deny ?? ran.text ?? 'sans motif'}`)
      archivedSessionIds.add(sessionId)
      sweepAfterArchive($, await sourceNow($).catch(() => undefined))
    },
    cloud: () => readControlCloud($, ownSource),
    cloudAllowed: () => readCloudAllowed($),
    rowZones: async () => {
      const gen = await read($, zoneGenAtom)
      let drawnCount = 0
      return (id, onPress) => {
        if (drawnCount >= ROW_ZONE_LIMIT) return undefined
        drawnCount += 1
        pressHandlers.set(id, onPress)
        return zoneKeyOf(zones, pressKey(id), gen)
      }
    },
    openUrl: url => openHttpsUrl($, url),
    retired: async () => retiredMarks(await storeGet($, CONTROL_RETIRED_KEY).catch(() => undefined)),
    writeRetired: async next => {
      await (Object.keys(next).length === 0 ? storeDelete($, CONTROL_RETIRED_KEY) : storeSet($, CONTROL_RETIRED_KEY, next as unknown as StoreValue))
      // #632 : le bloc « En cours » et la bande suivent aussitôt le retrait.
      controlRetiredMem = { at: await $.clock.now(), marks: next }
    },
    releaseCloud: async (root, id) => releaseCloudTake($, await ownSource().catch(() => undefined), root, id),
    // RM-816 : le préfixe de chaque projet des cartes, lu une fois par chargement avec son nom (`projectNameOf`).
    prefixes: async roots => {
      for (const root of new Set(roots)) if (root !== '') await projectNameOf($, root)
      return root => projectPrefixes.get(root)
    },
    nameOf: root => projectNames.get(root) ?? baseName(root),
  }
}

/** Le dernier relevé du Mac (RM-874), gardé 5 s : seul l'écran « Ordinateur » ouvert le demande. */
const MACHINE_MS = 5_000
let machineMem: { at: number; run: Promise<Machine | undefined> } | undefined

/** Le relevé du Mac pour l'écran « Ordinateur » : `ps`, `vm_stat`, `sysctl`, en lecture seule ; illisible : rien, l'écran le dit. */
async function readMachine($: EngineInterface): Promise<Machine | undefined> {
  const now = await $.clock.now()
  if (machineMem && now >= machineMem.at && now - machineMem.at < MACHINE_MS) return machineMem.run
  // Chaque programme en toutes lettres à son appel : la page de sécurité (`tools/securite.py`) les y lit.
  const out = (ran: { exitCode: number | null; stdout: string }) => (ran.exitCode === 0 ? ran.stdout : '')
  const run = Promise.all([
    $.process.run(['ps', '-Ao', 'pid=,ppid=,rss=,pcpu=,comm='], { timeoutMs: 5_000 }).then(out),
    $.process.run(['vm_stat'], { timeoutMs: 5_000 }).then(out),
    $.process.run(['sysctl', '-n', 'hw.ncpu', 'hw.memsize'], { timeoutMs: 5_000 }).then(out),
  ])
    .then(([ps, vm, sys]) => parseMachine(ps, vm, sys))
    .catch(() => undefined)
  machineMem = { at: now, run }
  return run
}

// ── Le verdict de l'ordinateur, partagé (RM-874, lot C) ──────────────────

/** `{ at, verdict }` au store : une seule lecture du Mac par minute, quel que soit le nombre de sessions. */
const COMPUTER_KEY = 'computer'

/** Le dernier verdict connu de ce panneau, que lit le dessin ; vide : pas de mot. Il ne change qu'avec le verdict. */
export const computerAtom = atom({ plugin: 'roadmap', key: 'computer' } as const, '' as Verdict | '')

/** Pour le dessin : le dernier verdict connu (`undefined` : « Ordinateur » seul). Le dessin qui le lit se refait quand il change. */
export async function computerVerdictNow($: EngineInterface): Promise<Verdict | undefined> {
  return (await read($, computerAtom)) || undefined
}

/** Le dernier relevé vu par ce module : tant qu'il est frais, un pas ne lit même pas le store. */
let computerSeen: ComputerReading | undefined
let computerBusy = false

async function noteComputer($: EngineInterface, reading: ComputerReading): Promise<void> {
  computerSeen = reading
  const word = reading.verdict ?? ''
  if ((await read($, computerAtom)) !== word) await update($, computerAtom, () => word)
}

async function writeComputer($: EngineInterface, at: number, verdict: Verdict | undefined): Promise<void> {
  const reading: ComputerReading = { at, ...(verdict ? { verdict } : {}) }
  await storeSet($, COMPUTER_KEY, reading as unknown as StoreValue)
  await noteComputer($, reading)
}

/** L'écran « Ordinateur » ouvert garde son verdict : au plus une écriture par minute, sauf s'il change. */
async function publishComputer($: EngineInterface, verdict: Verdict | undefined): Promise<void> {
  const now = await $.clock.now()
  if (computerSeen && computerSeen.verdict === verdict && !readingStale(computerSeen.at, now)) return
  await writeComputer($, now, verdict)
}

/**
 * Un pas d'un panneau montré : le verdict gardé est périmé, la session le relit au store ; personne ne l'a refait,
 * elle le réserve (la date, l'ancien mot), lit le Mac et écrit. Panneau fermé ou caché : rien ne se lit ni ne s'écrit.
 */
async function computerStep($: EngineInterface): Promise<void> {
  if (computerBusy || offScreen()) return
  computerBusy = true
  try {
    const now = await $.clock.now()
    if (computerSeen && !readingStale(computerSeen.at, now)) return
    // Le panneau fermé depuis le dernier pas complet ne se sait pas encore : la liste des volets tranche, sans toucher au
    // rythme de la minuterie, que le pas règle seul.
    if (await paneAway($)) return
    const held = computerReading(await storeGet($, COMPUTER_KEY))
    if (held && !readingStale(held.at, now)) return await noteComputer($, held)
    await writeComputer($, now, held?.verdict)
    const deps = controlDeps($)
    // La liste que le pas vient de lire suffit, vide comprise ; jamais lue, elle se demande.
    const rows = listReads > 0 ? async () => ({ rows: lastListRows, note: '' }) : deps.rows
    await writeComputer($, now, await computerVerdict({ ...deps, rows }, held?.verdict))
  } finally {
    computerBusy = false
  }
}

/**
 * Cette session a-t-elle à regarder la file ? À l'écran, toujours : ses compteurs s'y montrent. Hors de l'écran (RM-843),
 * seulement un Maestro (titre, marque ou famille), le seul qui prend, lance et met en pause ; dans le doute, oui.
 */
async function tendsQueue($: EngineInterface): Promise<boolean> {
  if (!offScreen() || !ownSession?.id || (await isMaestroHere($))) return true
  return sessionIsMaestro(ownSession, lastListRows, new Set(Object.keys(cloudWakeMarks?.ids ?? {})))
}

/**
 * La relève (#324, #345), à chaque pas chez Maestro : la file commune relue ; une tâche de ce Maestro close ou
 * déjà en session en sort ; la tête éligible (la première dont le projet a une place, le Mac aussi), si elle est
 * à ce Maestro, sort de la file et le panneau écrit dans Maestro « La file est débloquée » avec son brief. Une
 * entrée d'un autre Maestro qui peut partir et ne part pas en deux minutes ne retient plus la file (#372,
 * `liveQueue`). L'option « File de lancement » éteinte (#372) : chaque tâche de ce Maestro en file part à son
 * tour de pas, sans plafond ni charge, une par pas (le message d'un ▶ part au dessin), et le bloc ne montre
 * plus de file.
 */
async function relieveLaunches($: EngineInterface): Promise<void> {
  if (relieving) return
  const ownId = ownSession?.id
  if (!ownId) return
  relieving = true
  try {
    await migrateOldQueue($, ownId)
    await dropCarded($)
    let queue = await readGlobalQueue($)
    const pauses = await readPauses($)
    if (queue.length === 0 && Object.keys(pauses).length === 0) {
      // #400 : file vide, plus rien de bloqué (sans écriture si l'alerte était déjà vide).
      await showQueueAlert($, [])
      // #367 : même file vide, la ligne des compteurs du panneau a besoin des places du Mac.
      // Sans relecture de la liste ni du store tant que la liste n'a pas changé (le repos de #348 tient).
      const rowsJson = JSON.stringify(lastListRows)
      const same = idleRowsSeen !== undefined && idleRowsSeen.json === rowsJson && pollTick - idleRowsSeen.tick < POLL_MS / TICK_MS
      // RM-843 : hors de l'écran, ces compteurs ne se voient pas ; ils se refont au retour.
      if (doseView && doseView.queue.length === 0 && doseView.queued === 0 && (same || offScreen())) return
      idleRowsSeen = { json: rowsJson, tick: pollTick }
      const now0 = await $.clock.now()
      const idle = await doseState($, now0, pauses, true)
      const at = doseProject()
      const gate0 = gateFor(idle, at.project, at.match)
      // #374 : les compteurs ne montrent que les sessions ; une carte réservée pas démarrée n'y entre pas (la décision la compte).
      await showDose($, { queue: [], projectTaken: projectTaken(idle.cwds, at.match), projectMax: idle.projectMax, macTaken: idle.macSessions, macMax: idle.macMax, queued: 0, why: gate0.go ? 'project' : gate0.why, ...(idle.load ? { load: idle.load } : {}) })
      return
    }
    const source = knownSource
    const now = await $.clock.now()
    const state = await doseState($, now, pauses)
    const fileOn = settings.launchQueue
    const gateOf = fileOn ? (e: GlobalQueued) => gateFor(state, e.project, e.match, entryIsCloud(e)) : () => ({ go: true as const })
    const counted = (q: readonly GlobalQueued[]) => (fileOn ? liveQueue(globalQueueOrder(q), gateOf, ownId, queueSince, now) : globalQueueOrder(q).filter(e => e.maestro === ownId))
    // Les compteurs du panneau ; ses propres entrées en file, chez un Maestro seulement.
    const showCounts = async (mine: boolean) => {
      const at = doseProject()
      const ordered = counted(queue)
      // #367 : une entrée `resume` compte au rang du Mac mais ne se montre pas comme une tâche en file
      const ownQueue = fileOn && mine ? ordered.flatMap((q, i) => (q.maestro === ownId && q.kind !== 'resume' && !launchInFlight(q, now) ? [{ ...q, rank: i + 1 }] : [])) : []
      const gate = gateFor(state, at.project, at.match)
      await showDose($, { queue: ownQueue, projectTaken: projectTaken(state.cwds, at.match), projectMax: state.projectMax, macTaken: state.macSessions, macMax: state.macMax, queued: ordered.filter(q => q.kind !== 'resume' && !launchInFlight(q, now)).length, why: gate.go ? 'project' : gate.why, ...(state.load ? { load: state.load } : {}) })
    }
    // #389 : seul un Maestro tient la file (prend, lance, met en pause) ; une session de tâche ou planifiée ne fait que compter les places.
    if (!sessionIsMaestro(ownSession ?? { id: ownId, title: '' }, state.rows, state.marks)) {
      await showCounts(false)
      return
    }
    // #519 : le parse gardé tant que le fichier ne bouge pas, comme `matchSessions` au même pas.
    const tasks = source ? await loadParsed($, files(source).open, 'ROADMAP.md') : []
    const open = typeof tasks === 'string' ? undefined : tasks
    // #374 : « déjà en session » se juge dans les dossiers de l'entrée (un même numéro vit dans plusieurs projets).
    const sessions = state.rows.flatMap(r => {
      const row = r as { title?: unknown; isArchived?: unknown; cwd?: unknown }
      const id = typeof row.title === 'string' && row.isArchived !== true ? sessionTitleId(row.title) : undefined
      return id !== undefined ? [{ id, cwd: typeof row.cwd === 'string' ? row.cwd : '' }] : []
    })
    const held = (q: GlobalQueued) => sessions.some(x => x.id === q.id && (x.cwd === '' || q.match.length === 0 || q.match.some(prefix => x.cwd.startsWith(prefix))))
    const gone = archivedIds(state.rows)
    // #367 : l'entrée `resume` d'une session en pause n'est jamais « déjà en session » : sa session est ouverte, c'est tout son sens.
    // #374 : la roadmap de ce Maestro ne dit rien d'une entrée reprise d'un autre projet.
    const ownProject = doseProject().project
    const stale = (q: GlobalQueued) => q.kind !== 'resume' && (held(q) || (q.project === ownProject && open !== undefined && !open.some(t => t.id === q.id && !t.done)))
    if (queue.some(q => q.maestro === ownId && stale(q))) {
      queue = await writeOwnQueue($, ownId, own => own.filter(q => !stale(q)), state.rows)
    }
    // --- les pauses (#367) ---
    // Des rangées illisibles (liste en panne) ne disent rien d'une session : ni pause effacée, ni victime choisie.
    const listed = state.rows.length > 0
    let changed = false
    const dropResume = async (sessionId: string) => {
      queue = await writeOwnQueue($, ownId, own => own.filter(q => !(q.kind === 'resume' && q.sessionId === sessionId)), state.rows)
      // #383 : la pause effacée, son entrée s'ôte aussi chez un autre Maestro.
      if (queue.some(q => q.kind === 'resume' && q.sessionId === sessionId)) queue = await dropOrphanResumes($, pauses)
    }
    const clearPause = async (sessionId: string) => {
      await writePause($, sessionId, undefined)
      delete pauses[sessionId]
      await dropResume(sessionId)
      changed = true
    }
    // (b) une session en pause qui tourne de nouveau (relancée à la main), ou fermée : pause et entrée s'effacent
    if (listed) {
      for (const [sessionId, p] of Object.entries(pauses)) {
        if (p.state !== 'paused') continue
        const row = openRowOf(state.rows, sessionId)
        if (!row || (row.isRunning && now - p.at > PAUSE_SETTLE_MS)) {
          // #536 : relancée à la main pendant la prio, elle ne lui cède plus (le geste de la personne l'emporte).
          if (row && p.by === 'prio') prioExempt.add(sessionId)
          await clearPause(sessionId)
        }
      }
      // une entrée `resume` de ce Maestro sans pause exécutée (reprise faite ailleurs, pause ôtée) n'a plus de raison d'être
      const orphans = queue.filter(q => q.maestro === ownId && q.kind === 'resume' && pauses[q.sessionId ?? '']?.state !== 'paused')
      if (orphans.length > 0) queue = await writeOwnQueue($, ownId, own => own.filter(q => !orphans.includes(q)), state.rows)
      // #383 : celle d'un autre Maestro dont la pause a disparu aussi : une tâche n'a qu'une place (En cours et « en pause » à la fois, #336 et #371).
      if (queue.some(q => q.maestro !== ownId && q.kind === 'resume' && pauses[q.sessionId ?? ''] === undefined)) queue = await dropOrphanResumes($, pauses)
    }
    // (a) les demandes de pause de ce Maestro (et celles d'un autre, restées deux minutes sans réponse)
    const runPauses = async () => {
      // #383 : la pause de Bertrand, ou celle d'un Maestro fermé, s'exécute ici tout de suite.
      const openMaestros = new Set([ownId, ...[...state.maestros].filter(id => openRowOf(state.rows, id) !== undefined)])
      for (const [sessionId, p] of Object.entries(pauses)) {
        if (!pauseRunnable(p, ownId, now, openMaestros)) continue
        const row = openRowOf(state.rows, sessionId)
        if (!row) {
          if (listed) await clearPause(sessionId)
          continue
        }
        if (p.mode === 'soft' && row.isRunning) continue
        if (p.mode === 'stop') {
          // #383 : un arrêt refusé dit son motif à l’écran « Ordinateur », et se réessaie une fois par minute.
          const refused = async (reason: string) => {
            const failed: SessionPause = { ...p, failed: { at: now, reason: clip(reason.replace(/\s+/g, ' ').trim(), 200) } }
            await writePause($, sessionId, failed)
            pauses[sessionId] = failed
          }
          try {
            const ran = await $.tool.call({ tool: STOP_SESSION_TOOL, session_id: sessionId })
            if (ran.deny !== undefined || ran.isError) {
              await refused(ran.deny ?? ran.text ?? 'arrêt refusé sans motif')
              continue
            }
          } catch (err) {
            await refused(err instanceof Error ? err.message : String(err))
            continue
          }
        }
        const parked = await parkStopped($, ownId, sessionId, p, state.rows, now, fileOn)
        if (parked.queue) queue = parked.queue
        pauses[sessionId] = parked.pause
        changed = true
      }
    }
    await runPauses()
    // #536 mode prio : tant qu'une tâche prioritaire tourne, les autres lui cèdent la place (pause, puis reprise quand elle finit).
    // Sans la file de lancement, ou sans liste lisible, rien ne se met en pause.
    let holdActive = false
    if (fileOn && listed) {
      const sessions = await openTaskSessions($, state, queue, {}, tasks, now)
      const hold = prioHold(sessions, new Set(Object.keys(pauses)), prioExempt)
      holdActive = hold.active.length > 0
      // la prio finie, l'exemption tombe : la prochaine prio retient tout le monde
      if (!holdActive) prioExempt.clear()
      for (const sessionId of hold.yield) {
        const parent = sessions.find(c => c.sessionId === sessionId)?.parent
        const ask: SessionPause = { mode: 'stop', state: 'asked', by: 'prio', for: hold.active[0], maestro: parent !== undefined && parent !== '' ? parent : ownId, at: now }
        await writePause($, sessionId, ask)
        pauses[sessionId] = ask
      }
      if (hold.yield.length > 0) {
        await runPauses()
        changed = true
      }
    }
    // (c) la tête prioritaire est refusée et personne n'a déjà demandé de pause pour elle : une session cède sa place
    // #374 : une entrée en vol a déjà sa place réservée : elle ne demande pas une autre pause.
    const first = fileOn && !changed ? counted(queue).filter(q => !launchInFlight(q, now) && !queueRetained(q) && !prioHolds(q, holdActive))[0] : undefined
    if (first?.prio && first.kind !== 'resume' && !gateFor(state, first.project, first.match, entryIsCloud(first)).go) {
      const fresh = await readPauses($)
      if (!Object.values(fresh).some(p => p.state === 'asked' && p.for === first.id)) {
        const victim = await pickVictim($, ownId, state, queue, first, fresh, tasks, now)
        if (victim) {
          const ask: SessionPause = { mode: 'stop', state: 'asked', by: 'prio', for: first.id, maestro: victim.maestro, at: now }
          await writePause($, victim.sessionId, ask)
          pauses[victim.sessionId] = ask
          await runPauses()
          changed = true
        }
      }
    }
    // #374 : un départ resté en vol sans session revient en file, avec sa trace ; sa place se rend.
    const expired = queue.filter(q => q.maestro === ownId && q.launching !== undefined && !launchInFlight(q, now))
    if (expired.length > 0) {
      const reason = `aucune session n'a démarré en ${LAUNCH_PENDING_MS / 60_000} min`
      queue = await writeOwnQueue($, ownId, own => own.map(q => (expired.some(x => x.id === q.id && x.kind === q.kind) ? failedEntry(q, now, reason) : q)), state.rows)
      for (const x of expired) await unreserveCard($, x.title)
    }
    // #374 : l'entrée d'un autre Maestro lâchée (elle peut partir et ne part pas en deux minutes) ou dont le Maestro
    // est archivé est reprise ici ; elle ne part qu'au pas suivant, si ce Maestro la tient encore.
    // #389 : l'entrée tenue par une session qui n'est pas un Maestro est reprise tout de suite, retenue comprise, d'abord
    // par un Maestro de son projet ; elle attend seulement la fin d'un départ en vol.
    if (fileOn && !changed) {
      const live = new Set(counted(queue))
      const maestros = queueMaestroIds(state.rows, state.marks)
      // Le doublon tenu à tort d'une entrée qu'un autre tient encore (#187, deux fois en file le 2026-11-09) sort : `globalQueueOrder`,
      // qui range par projet et numéro, le cachait derrière son jumeau.
      const twinOf = (e: GlobalQueued, all: readonly GlobalQueued[]) => all.some(o => o !== e && o.id === e.id && o.project === e.project && o.kind !== 'resume' && !heldByNonMaestro(o, state.rows, maestros))
      const twin = (all: readonly GlobalQueued[]) => (e: GlobalQueued) => listed && e.kind !== 'resume' && e.maestro !== ownId && heldByNonMaestro(e, state.rows, maestros) && twinOf(e, all)
      if (queue.some(twin(queue))) {
        const stored = await readGlobalQueue($)
        const next = stored.filter(e => !twin(stored)(e))
        if (next.length !== stored.length) await storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue)
        queue = next
      }
      // #424 : orpheline (session non Maestro, archivée ou absente de la liste complète), retenue comprise ; un Maestro
      // d'un autre projet la prend aussi quand celui de son projet ne l'a pas prise en `QUEUE_ORPHAN_MS`.
      const orphan = (e: GlobalQueued) => (listed ? orphanTake(e, { ownProject, rows: state.rows, maestros, marks: state.marks, complete: state.rows.length < listLimit, now }) : undefined)
      const lost = globalQueueOrder(queue).find(e => e.maestro !== ownId && e.kind !== 'resume' && !launchInFlight(e, now) && e.carded === undefined && (orphan(e)?.take === true || (!queueHeld(e) && (gone.has(e.maestro) || (!e.failed?.remote && !live.has(e) && gateOf(e).go)))))
      const lostOrphan = lost ? orphan(lost) : undefined
      if (lost) queue = await takeEntry($, ownId, lost, now, lostOrphan?.take === true, lostOrphan?.keepHeld === true)
    }
    // (d) et (e) : la tête, une entrée `resume` à reprendre ou une tâche à lancer ; un pas qui vient de poser ou lever une pause attend le suivant.
    // Une entrée en vol (#374) n'est plus une tête : elle attend sa session ; une entrée reprise à ce pas attend le suivant.
    const headOf = () => changed ? undefined : queueHead(counted(queue).filter(q => !launchInFlight(q, now) && !queueRetained(q) && !prioHolds(q, holdActive) && q.taken?.at !== now), gateOf)
    // #382 : une entrée de ce Maestro retenue par Remote Control n'est relancée que par un mot de la personne (`typedRelease`) ; les reprises (`resume`) partent toujours.
    const remoteHeld = queue.some(q => q.maestro === ownId && q.kind !== 'resume' && q.failed?.remote)
    const leaves = (e: GlobalQueued | undefined): e is GlobalQueued => e !== undefined && e.maestro === ownId && now >= doseRetryAt && (e.kind === 'resume' || !remoteHeld)
    let head = headOf()
    // RM-625 : le réglage se relit quand une entrée cloud va partir, jamais à chaque pas ; coupé, elle se rejuge comme une entrée du Mac.
    if (leaves(head) && entryAskedCloud(head)) {
      await cloudAllowedNow($)
      head = headOf()
    }
    if (leaves(head)) {
      try {
        if (head.kind === 'resume') {
          const p = pauses[head.sessionId ?? '']
          if (p && head.sessionId) {
            const ran = await sendTracked($, head.sessionId, resumeText(p.by, p.for))
            if (ran.deny !== undefined || ran.isError) throw new Error('reprise refusée')
            await writePause($, head.sessionId, undefined)
            delete pauses[head.sessionId]
          }
          queue = await writeOwnQueue($, ownId, own => own.filter(q => q.id !== head.id || q.kind !== 'resume'), state.rows)
        } else {
          // #374 : un ▶ comme une carte du modèle partent seuls (voir `startEntry`). #393 : sous Remote Control, hors
          // mode Auto, l'app refuserait le message du panneau : le panneau pose la carte lui-même (`cardEntry`).
          // F338 : hors d'un tour où l'app laisse lancer, ce message serait refusé et fermerait les réveils suivants : rien ne
          // s'écrit, l'entrée attend le prochain mot tapé (`typedRelease`).
          if (releaseVia(await readRemoteFacts($, now)) === 'card') queue = await cardEntry($, ownId, head, { source, open }, now, state.rows)
          else if (panelMayAsk(launchTurnNow) === false) queue = await writeOwnQueue($, ownId, own => own.map(q => (q.id === head.id && q.kind !== 'resume' ? failedEntry(q, now, WORDS_HELD_REASON, true, true) : q)), state.rows)
          else queueSubmit($, await startEntry($, ownId, head, { source, open }, now, state.rows))
        }
      } catch (err) {
        doseAllowed.delete(head.id)
        doseRetryAt = now + DOSE_RETRY_MS
        // #374 : un départ raté laisse sa trace, au lieu de réessayer chaque minute sans rien dire.
        const reason = clip(err instanceof Error ? err.message : String(err), 200)
        if (head.kind !== 'resume') queue = await writeOwnQueue($, ownId, own => own.map(q => (q.id === head.id && q.kind !== 'resume' ? failedEntry(q, now, reason) : q)), state.rows).catch(() => queue)
      }
    }
    // #400 : ce qui reste bloqué au-delà du seuil, tous projets compris, paraît dans la barre de ce Maestro.
    await showQueueAlert($, await queueAlertOf($, queue, state, ownId, now))
    await showCounts(true)
  } catch {
    // un pas raté : le suivant relit
  } finally {
    relieving = false
  }
}

/**
 * Ôte de la file commune, quel que soit leur Maestro, les entrées `resume` dont la session n'a plus de pause (#383).
 * La file est relue juste avant ; une pause encore demandée garde son entrée (son Maestro l'écrit avant la pause).
 */
async function dropOrphanResumes($: EngineInterface, pauses: Record<string, SessionPause>): Promise<GlobalQueued[]> {
  const stored = await readGlobalQueue($)
  const next = stored.filter(q => q.kind !== 'resume' || pauses[q.sessionId ?? ''] !== undefined)
  if (next.length !== stored.length) await storeSet($, LAUNCH_QUEUE_KEY, next as unknown as StoreValue)
  return next
}

/**
 * Le tour de relève de ce Maestro (#383) : ouvert par « La file est débloquée : #N démarre. », fini sans
 * `start_session` pour `#N`, il retient l'entrée : la personne a dit de ne pas la lancer ; elle ne repart qu'à son ▶.
 */
export let releaseTurn: { id: string; tried: boolean } | undefined
/** Écrit `releaseTurn` depuis un autre module : un import ne s'écrit pas (#646). */
export function setReleaseTurn(v: typeof releaseTurn): typeof releaseTurn {
  return (releaseTurn = v)
}

export async function holdUnlaunched($: EngineInterface, id: string): Promise<void> {
  const ownId = ownSession?.id
  if (!ownId) return
  const stored = await readGlobalQueue($)
  const entry = stored.find(q => q.maestro === ownId && q.id === id && q.kind !== 'resume')
  if (!entry) return
  const now = await $.clock.now()
  await writeOwnQueue($, ownId, own => own.map(q => (q === entry || (q.id === id && q.kind !== 'resume') ? heldEntry(q, now, "pas lancée au tour de sa relève", 'refused') : q)))
  await unreserveCard($, entry.title)
  doseAllowed.delete(id)
  doseSeenKey = ''
}

/** La VM part du dépôt de cette session : l'entrée cloud d'un autre projet partirait du mauvais. */
function refuseAwayCloud(head: GlobalQueued, away: boolean): void {
  if (away && entryIsCloud(head)) throw new Error('carte cloud d’un autre projet : à lancer depuis son Maestro')
}

/**
 * Le départ d'une entrée non `resume` (#374, #382) : le brief refait de la roadmap, la place réservée, l'entrée passée en
 * vol (sa trace de refus ôtée). Rend le texte à écrire dans Maestro, sans l'envoyer : la relève l'envoie par `queueSubmit`,
 * le mot tapé par la personne le joint à son message (`typedRelease`). Lève si la tâche n'est plus lançable.
 */
async function startEntry($: EngineInterface, ownId: string, head: GlobalQueued, ctx: { source: Source | null | undefined; open: readonly Task[] | undefined }, now: number, rows: unknown[]): Promise<string> {
  // Le panneau ne lance rien lui-même (l'app refuse `user_asked` à un plugin) : il l'écrit à Claude dans Maestro. L'entrée
  // reste en file, en vol, jusqu'à la réponse de l'app à la carte (`settleQueued`).
  // Une entrée reprise d'un autre Maestro (#374) part avec la roadmap de son projet, dans son dossier ; sa carte
  // n'est pas dans cette conversation.
  const at = await entrySource($, head, ctx)
  if (!at) throw new Error(`projet introuvable : ${head.project}`)
  refuseAwayCloud(head, at.away)
  // RM-625 : la carte cloud posée plus haut ne se relance pas quand le cloud est coupé : son brief ne vaut plus.
  const cloudCut = head.card !== undefined && cardTargetOf(head.card) === 'cloud' && !(await cloudAllowedNow($))
  const mineCard = head.card !== undefined && head.taken === undefined && !cloudCut
  await recheckQueuedResume($, head, at.source, at.open)
  const found = await releaseBrief($, head, at.source, at.open)
  const brief = found && at.away ? { ...found, cwd: head.project } : found
  // Relecture de sécurité (#374) : seule une tâche ouverte de la roadmap part seule, carte comprise.
  if (!brief) throw new Error('task introuvable dans la roadmap')
  const text = releasePrompt({ ...brief, ...(mineCard ? { card: true } : {}), ...(head.launch?.unclicked ? { unclicked: true } : {}) })
  doseAllowed.set(head.id, now + PLACE_IDLE_MS)
  await reserveCard($, brief.title)
  await writeOwnQueue(
    $,
    ownId,
    own => own.map(q => {
      if (q.id !== head.id || q.kind === 'resume') return q
      // #382 : la retenue de Remote Control s'ôte au départ ; la trace d'un autre échec reste (#374).
      if (!q.failed?.remote) return { ...q, launching: { at: now } }
      const { failed: _, ...rest } = q
      return { ...rest, launching: { at: now } }
    }),
    rows,
  )
  return text
}

/**
 * Le départ d'une entrée par la carte du panneau (#393) : sous Remote Control, hors mode Auto, l'app refuse tout départ
 * écrit par le panneau à Claude (#390), pas une carte que le panneau pose lui-même par son outil, comme son ▶ (#87).
 * Le brief refait de la roadmap (`releaseBrief`), la carte part sans aucun message ; posée, sa place se réserve et
 * l'entrée attend le Start de la personne (`carded`) ; refusée, `settleQueued` en garde la trace (Remote Control : retenue
 * jusqu'au mot tapé, #382). Rend la file écrite. Lève si la tâche n'est plus lançable, comme `startEntry`.
 * Une carte cloud porte `target` dans la carte même (jamais un champ qui tombe), et se guette comme celle du ▶.
 */
async function cardEntry($: EngineInterface, ownId: string, head: GlobalQueued, ctx: { source: Source | null | undefined; open: readonly Task[] | undefined }, now: number, rows: unknown[]): Promise<GlobalQueued[]> {
  const at = await entrySource($, head, ctx)
  if (!at) throw new Error(`projet introuvable : ${head.project}`)
  refuseAwayCloud(head, at.away)
  await recheckQueuedResume($, head, at.source, at.open)
  const brief = await releaseBrief($, head, at.source, at.open)
  if (!brief) throw new Error('task introuvable dans la roadmap')
  const cloud = brief.target === 'cloud'
  // Une carte cloud n'a ni bypass, ni worktree, ni dossier : les champs de sa couche seuls.
  const optional: [field: string, value: unknown, note: string][] = cloud ? [...(brief.optional ?? [])] : []
  if (brief.bypass) optional.push(['permission_mode', BYPASS_MODE, `en ${BYPASS_MODE}`])
  if (brief.effort) optional.push(['effort', brief.effort, `avec effort ${brief.effort}`])
  if (brief.model) optional.push(['model', brief.model, `avec le modèle ${brief.model}`])
  if (brief.travail === 'projet' && !cloud) optional.push(['use_worktree', false, 'sans worktree'])
  // Une entrée reprise d'un autre Maestro (#374) part dans le dossier de son projet.
  if (at.away) optional.push(['cwd', head.project, `dans ${head.project}`])
  const { ran } = await proposeCard($, { tool: START_SESSION_TOOL, initiation: 'own_initiative', context: 'fresh', ...(cloud ? { target: 'cloud' as const } : {}), title: brief.title, prompt: brief.prompt, background: brief.background }, optional)
  // Le brief gardé par `releaseBrief` pour une carte de Claude n'a plus d'emploi : celle-ci est posée d'ici.
  if (cloud) {
    pendingClouds.delete(pendingKey(at.source, head.id))
    pendingMissions.delete(pendingKey(at.source, head.id))
  }
  if (ran.deny !== undefined || ran.isError || cardNotProposed(ran)) {
    await settleQueued($, ownId, brief.title, ran)
    return readGlobalQueue($)
  }
  await reserveCard($, brief.title)
  // Comme `posted` de la couche cloud : la ligne se prend au départ de la session.
  if (cloud) {
    if (brief.mission) await rememberMissionStart($, at.source, head.id)
    else await watchCloudCard($, head.id, brief.prompt, ran.text)
  }
  doseSeenKey = ''
  return writeOwnQueue(
    $,
    ownId,
    own => own.map(q => {
      if (q.id !== head.id || q.kind === 'resume') return q
      const { launching: _, failed: __, ...rest } = q
      return { ...rest, carded: { at: now } }
    }),
    rows,
  )
}

/**
 * Le départ que joint le message tapé par la personne (#382) : la première entrée de ce Maestro retenue par Remote Control
 * (ordre de la file) dont le projet a une place part, son texte est rendu. Rien à lancer ou tout échec : `undefined`, l'entrée reste retenue.
 * RM-857 : un mot qui arrête tout (`stopped`) ne lance rien, et une task refusée attend un ordre ou un ▶. `woken` : un réveil où
 * l'app laisse encore lancer (F338).
 */
export async function typedRelease($: EngineInterface, stopped: boolean, woken = false): Promise<string | undefined> {
  if (stopped) return undefined
  try {
    const ownId = ownSession?.id
    if (!ownId) return undefined
    const queue = await readGlobalQueue($)
    if (!queue.some(q => q.maestro === ownId && q.kind !== 'resume' && q.failed?.remote)) return undefined
    const now = await $.clock.now()
    const state = await doseState($, now)
    // #389 : le mot tapé dans une session qui n'est pas un Maestro ne lance rien ; un Maestro reprend l'entrée.
    if (!sessionIsMaestro(ownSession ?? { id: ownId, title: '' }, state.rows, state.marks)) return undefined
    // #389 : Remote Control retient tout départ écrit par le panneau dans ce Maestro (#382), pas seulement celui qui a été refusé ;
    // le mot de la personne lance donc, dans l'ordre de la file, chaque tâche de ce Maestro qui a sa place (retenue ou non).
    const source = knownSource
    const tasks = source ? await load($, files(source).open, 'ROADMAP.md') : []
    const open = typeof tasks === 'string' ? undefined : tasks
    const added = new Map<string, number>()
    let macAdded = 0
    const texts: string[] = []
    for (const e of globalQueueOrder(queue)) {
      // #393 : une carte déjà posée par le panneau attend le Start : le mot tapé ne la relance pas.
      if (e.maestro !== ownId || e.kind === 'resume' || queueHeld(e) || e.carded !== undefined || launchInFlight(e, now) || refusedLaunch.has(e.id)) continue
      const gate = launchGate({ projectTaken: placesOf(state, e.project, e.match) + (added.get(e.project) ?? 0), projectMax: state.projectMax, macTaken: state.macTaken + macAdded, macMax: state.macMax, ...(state.load ? { load: state.load } : {}) })
      if (!gate.go) continue
      try {
        texts.push(await startEntry($, ownId, e, { source, open }, now, state.rows))
        added.set(e.project, (added.get(e.project) ?? 0) + 1)
        macAdded++
      } catch {
        // tâche ou projet introuvable : les autres partent quand même
      }
    }
    if (texts.length === 0) return undefined
    doseSeenKey = ''
    return typedReleaseText(texts, woken)
  } catch {
    return undefined
  }
}

/** Le tour en cours ou le dernier fini, vu des messages : dit si l'app accepterait un départ (F338). */
let launchTurnNow: LaunchTurn | undefined

/** Un message arrive chez cette session ; rend si l'app y laisse lancer (`undefined` : inconnu). */
export function noteLaunchMessage(m: LaunchMessage): boolean | undefined {
  launchTurnNow = launchTurnNext(launchTurnNow, m)
  return launchTurnOpen(launchTurnNow)
}

/** Le tour de cette session finit. */
export function noteLaunchTurnEnd(cut: boolean): void {
  launchTurnNow = launchTurnEnded(launchTurnNow, cut)
}

/** Les tasks que la consigne de ce tour laisse partir : leurs seules cartes cloud gardent leur départ direct. */
let selfLaunchIds: ReadonlySet<string> = new Set()

/** Un nouveau message ferme l'accord du tour d'avant. */
export function closeSelfLaunch(): void {
  selfLaunchIds = new Set()
}

/** Les tasks que la personne a dit de lancer dans ce tour (`launchAsked`) : son mot vaut le clic. `last` : dans son dernier message. */
let askedLaunch: { turn: ReadonlySet<string>; last: readonly string[] } = { turn: new Set(), last: [] }
/**
 * Elle a dit de lancer une task sans numéro (`launchNewAsked`) : `turn`, une carte de ce tour y a droit ; `last`, dit dans son
 * dernier message ; `lines`, le texte des lignes ouvertes à ce message (`lineTexts`) ; `id`, la seule task qui a pris l'accord.
 */
let newLaunch: { turn: boolean; last: boolean; lines?: ReadonlyMap<string, string>; id?: string } = { turn: false, last: false }
/** Combien de fois un mot tapé a repris l'ordre : un accord encore en lecture à ce moment ne s'écrit plus, une carte en route ne part plus. */
let askedLaunchStops = 0
/** Les tasks que la personne a dit de ne pas lancer (`launchRefused`) : hors du départ seul de cette conversation, jusqu'à son ordre. */
const refusedLaunch = new Set<string>()
/**
 * La personne a tout arrêté (« stop », « attends ») : aucun départ sans clic jusqu'à son prochain mot tapé, fins de session
 * comprises. Rien : pas d'arrêt ; sinon, les tasks dont elle a cliqué le ▶ depuis.
 */
let launchPaused: Set<string> | undefined

/**
 * Un message arrive, avant toute lecture : une note garde l'ordre du tour, un mot tapé qui le reprend (`launchTakenBack`)
 * l'efface. `refused` : ce qu'il ne veut pas voir partir ; un arrêt sans nom retient ce qu'il venait de demander.
 */
export function closeAskedLaunch(takenBack: boolean, refused: { ids: readonly string[]; all: boolean } = { ids: [], all: false }): number {
  if (takenBack) {
    askedLaunchStops++
    launchPaused = refused.all ? new Set() : undefined
    for (const id of [...refused.ids, ...(refused.all ? [...askedLaunch.turn, ...(newLaunch.id !== undefined ? [newLaunch.id] : [])] : [])]) refusedLaunch.add(id)
  }
  askedLaunch = { turn: takenBack ? new Set() : askedLaunch.turn, last: [] }
  newLaunch = takenBack ? { turn: false, last: false } : { ...newLaunch, last: false }
  return askedLaunchStops
}

/** Un ▶ cliqué dans le panneau est un ordre de la personne : il lève son refus et son arrêt pour cette task. */
export function clickedLaunch(id: string): void {
  refusedLaunch.delete(id)
  launchPaused?.add(id)
}

/**
 * La carte sans clic d'une task que la personne a dit de ne pas lancer, ou posée quand elle a tout arrêté : le refus à rendre ;
 * sinon rien. Son dernier geste l'emporte, mot ou ▶. L'arrêt ne vaut pas pour la relève de la file, qu'elle a déjà cliquée.
 */
export function launchBarred(card: Record<string, unknown>): string | undefined {
  const id = card.initiation === 'user_asked' && typeof card.title === 'string' ? sessionTitleId(card.title) : undefined
  if (id === undefined) return undefined
  if (!refusedLaunch.has(id))
    return launchPaused === undefined || launchPaused.has(id) || releaseTurn?.id === id
      ? undefined
      : `Rien n'est parti : ${person()} vient de tout arrêter (« stop » ou « attends »). Ne lance rien avant son prochain message.`
  return `Rien n'est parti : ${person()} a dit de ne pas lancer #${id}. Laisse la task ; si ${person()} la redemande depuis, pose sa carte en initiation own_initiative, à lancer d'un clic.`
}

/**
 * La carte que Claude démarre par son seul `proposal_id` (RM-873) : connue, elle repasse `launchBarred` sous son numéro. Inconnue
 * (remplacée, ou plugin rechargé), sa task ne se lit plus : un arrêt ou un refus de la personne la retient.
 */
export function proposalBarred(proposal: unknown): string | undefined {
  const id = pendingCardId(proposal)
  if (id !== undefined) return launchBarred({ initiation: 'user_asked', title: `#${id} · carte` })
  if (launchPaused === undefined && refusedLaunch.size === 0) return undefined
  return `Rien n'est parti : cette carte n'est plus connue du plugin, et ${person()} a demandé de ne pas lancer. Repose la carte avec son titre.`
}

/** Où en sont les reprises, à relire (`launchStopped`) juste avant de poser une carte sans clic. */
export function launchStops(): number {
  return askedLaunchStops
}

/** Un mot tapé depuis a repris l'accord : le refus à rendre ; sinon rien. */
export function launchStopped(at: number, title: unknown): string | undefined {
  if (at === askedLaunchStops) return undefined
  const id = typeof title === 'string' ? sessionTitleId(title) : undefined
  return `Rien n'est parti : ${person()} a écrit pendant ce lancement${id !== undefined ? ` de #${id}` : ''}. Lis son message ; s'il ne s'y oppose pas, repose la carte, sinon laisse la task.`
}

/** L'ordre de ce message s'ajoute à ceux du tour, sauf repris depuis (`at` : ce que `closeAskedLaunch` a rendu). */
export function noteAskedLaunch(ids: readonly string[], at: number): boolean {
  if (at !== askedLaunchStops) return false
  launchPaused = undefined
  for (const id of ids) refusedLaunch.delete(id)
  askedLaunch = { turn: new Set([...askedLaunch.turn, ...ids]), last: ids }
  return true
}

/** Un tour commence : seul vaut l'ordre du message qui l'ouvre, une seule fois (un tour peut s'ouvrir sans message). */
export function openAskedLaunch(): void {
  askedLaunch = { turn: new Set(askedLaunch.last), last: [] }
  newLaunch = newLaunch.last ? { ...newLaunch, last: false } : { turn: false, last: false }
}

/** Ce que dit une ligne de son travail : une date, une priorité ou une prise changées ne la complètent pas. */
const lineText = (t: Task): string => JSON.stringify([t.label, t.note, t.src, t.spec, t.fiche])

/** Le texte de chaque ligne ouverte, lu au message qui lance sans numéro ; `undefined` : illisible, donc aucun accord. */
export async function lineTexts($: EngineInterface, source: Source): Promise<ReadonlyMap<string, string> | undefined> {
  const open = await load($, files(source).open, 'ROADMAP.md')
  return typeof open === 'string' ? undefined : new Map(open.flatMap(t => (t.id !== undefined ? [[t.id, lineText(t)] as const] : [])))
}

/** L'ordre sans numéro de ce message, sauf repris depuis (`at` : ce que `closeAskedLaunch` a rendu). */
export function noteNewLaunch(at: number, lines: ReadonlyMap<string, string> | undefined): boolean {
  if (at !== askedLaunchStops || lines === undefined) return false
  launchPaused = undefined
  newLaunch = { turn: true, last: true, lines }
  return true
}

/**
 * L'ordre sans numéro vaut-il pour cette carte ? La personne n'a pas nommé la task : il ne va qu'à une seule, dont la ligne a
 * été créée ou complétée depuis son message, sous les conditions du départ seul (`selfLaunchReady`), et dont la carte demande
 * le brief du plugin. Rejugé à chaque carte ; toute autre garde son clic. Ses documents et la note de Maestro se jugent dans
 * `selfBriefCard`, sur la lecture qui fait le brief.
 */
export async function grantNewLaunch($: EngineInterface, e: unknown): Promise<boolean> {
  const card = e as Record<string, unknown>
  const { turn, lines } = newLaunch
  if (!turn || lines === undefined || card.initiation !== 'user_asked' || card.proposal_id !== undefined) return false
  const id = typeof card.title === 'string' ? sessionTitleId(card.title) : undefined
  if (id === undefined || selfBriefAsk(card.prompt)?.id !== id || (newLaunch.id ?? id) !== id || askedLaunch.turn.has(id) || selfLaunchIds.has(id)) return false
  const at = askedLaunchStops
  try {
    const source = await sourceNow($)
    const ready = source ? await selfLaunchReady($, source) : undefined
    const task = ready?.free.find(t => t.id === id)
    if (!source || !task || lines.get(id) === lineText(task)) return false
    // Un mot tapé, un autre ordre ou une autre carte pendant la lecture l'emporte.
    if (at !== askedLaunchStops || newLaunch.lines !== lines || (newLaunch.id ?? id) !== id) return false
    newLaunch = { ...newLaunch, id }
    return true
  } catch {
    return false
  }
}

/** Au plus tant de tasks dont les documents sont lus pour un départ seul : le reste attend le message suivant. */
const SELF_LAUNCH_SCAN = 20

/**
 * Les tasks que le départ seul peut lancer, `prio:oui` d'abord, avant la lecture de leurs documents et des places : projet de
 * code, prérequis livrés, ligne libre (`selfLaunchable`), ni partie, ni promise, ni refusée, ni tenue par une autre personne.
 * `waiting` : les tasks dont la carte cloud attend, que cette carte ne rend pas occupées (`moveUnclicked`).
 * `undefined` : cette session ne lance rien (un gardien), ou la roadmap ne se lit pas. Sans code (RM-873), aucune task n'est
 * écartée pour son travail : seul le départ sans demande reste réservé aux projets de code, à l'appelant de le dire.
 */
async function selfLaunchReady($: EngineInterface, source: Source, waiting: ReadonlySet<string> = new Set()) {
  const code = runsCode(source)
  const own = await readOwnSession($)
  if (!own.id || isGardienSession(own.title)) return undefined
  const [open, done, titles, live, ignored, view, now] = await Promise.all([
    load($, files(source).open, 'ROADMAP.md'),
    load($, files(source).done, 'ROADMAP-fait.md'),
    loadTitles($),
    loadLive($),
    loadIgnored($),
    read($, viewAtom),
    $.clock.now(),
  ])
  if (typeof open === 'string') return undefined
  const { project, match } = doseProject()
  const queue = await readGlobalQueue($)
  const state = await doseState($, now)
  const all = [...open, ...(typeof done === 'string' ? [] : done)]
  const root = source.root ?? source.dir
  const watched = (await fileWatches($, root).catch(() => undefined))?.cards ?? (await storedWatches($))
  // Déjà partie ou promise : une session ouverte du projet, une carte en attente, un départ cloud guetté, une entrée retenue.
  const taken = new Set<string>([
    ...state.rows.flatMap(raw => {
      const r = raw as { title?: unknown; cwd?: unknown; isArchived?: unknown }
      const id = typeof r.title === 'string' && r.isArchived !== true ? sessionTitleId(r.title) : undefined
      return id !== undefined && (typeof r.cwd !== 'string' || projectTaken([r.cwd], [project, ...match]) > 0) ? [id] : []
    }),
    ...[...state.cards.flatMap(c => (c.project === project ? [sessionTitleId(c.title) ?? ''] : [])), ...watched.flatMap(w => (w.root === root ? [w.id] : []))].filter(id => !waiting.has(id)),
    ...queue.flatMap(e => (e.project === project ? [e.id] : [])),
  ])
  const axis = await sessionAxis($)
  const ready = launchable(open, {
    prereqOf: t => prereqsOf(t, all, x => cachedTitle(x, titles)),
    isLive: t => trackedSession(source, t, live, ignored, now) !== undefined,
    me: source.me,
  })
  await loadRecoCache($, source).catch(() => undefined)
  const free = selfLaunchable(ready, {
    today: todayOf(now),
    besoinsOf: t => recoOf(source, t).besoins,
    busy: t =>
      taken.has(t.id ?? '') || refusedLaunch.has(t.id ?? '') || view.launched.includes(taskKey(t)) || (pendingCards.has(pendingKey(source, t.id ?? '')) && !waiting.has(t.id ?? '')) || isMother(t, all) ||
      heldByOther(t, source.me) || (code && (taskWork(source, t) === 'projet' || !isCodeTask(t, all, source))) || (axis !== undefined && axis !== '' && t.axis !== axis),
  })
  const queued = queue.some(e => e.project === project && e.kind !== 'resume' && !queueRetained(e))
  return { own: own.id, open, titles, now, project, match, state, root, free, queued }
}

/**
 * Le départ seul (RM-857) : les tasks prêtes, sans choix réservé à la personne, au plus autant que de places libres,
 * à joindre au contexte d'un tour où l'app laisse Maestro lancer : un message que la personne tape (`woken` faux), ou la
 * fin de ses sessions (`woken`, où une task du cloud se pose en carte ; Remote Control allumé, ou tour fermé aux départs, une
 * ligne sans départ). Rien n'est envoyé ni lancé d'ici : Claude lance, l'app décide.
 * La file commune passe devant ; une panne de lecture ne lance rien, ni un mot tapé pendant la lecture (`at` : `closeAskedLaunch`).
 */
export async function selfLaunch($: EngineInterface, woken: boolean, at: number): Promise<string | undefined> {
  if (launchPaused !== undefined) return undefined
  try {
    const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
    const ready = source && runsCode(source) ? await selfLaunchReady($, source) : undefined
    if (!source || ready === undefined || ready.queued) return undefined
    const { own, open, titles, now, project, match, state, root, free } = ready
    const repo = await cloudRepoOf($, root, projectSettings(source).depot)
    const remote = woken && (await readRemoteFacts($, now)).remote
    const closed = woken && !remote && launchTurnOpen(launchTurnNow) === false
    let picked: { task: Task; cloud: boolean; point?: string }[] = []
    let mac = 0
    // Ce qui retient les autres, par cause : la consigne le dit tel quel.
    const waiting: SelfLaunchWaiting = {}
    const hold = (why: keyof SelfLaunchWaiting, n = 1) => void (waiting[why] = (waiting[why] ?? 0) + n)
    if (free.length > SELF_LAUNCH_SCAN) hold('later', free.length - SELF_LAUNCH_SCAN)
    const scanned = free.slice(0, SELF_LAUNCH_SCAN)
    for (const [i, t] of scanned.entries()) {
      const projectTakenNow = placesOf(state, project, match) + picked.length
      if (projectTakenNow >= state.projectMax) {
        hold('project', scanned.length - i)
        break
      }
      // La reco que contrôle `recoCardRefusal`, documents lus : un départ au mauvais lieu serait refusé.
      // Sans verdict du modèle sur ce texte exact, documents compris, la task garde son clic : le doute ne lance rien.
      const { reco, docs, read: whole, sure } = await cardReco($, source, t, repo)
      const cloud = reco.lieu === 'cloud'
      if (woken && cloud && remote) continue
      const reserved = reservedFor(t, reco.besoins, docs) !== undefined
      if (!sure || reserved) {
        hold(reserved ? 'click' : whole ? 'verdict' : 'doc')
        continue
      }
      const gate = cloud
        ? cloudGate({ projectTaken: projectTakenNow, projectMax: state.projectMax })
        : launchGate({ projectTaken: projectTakenNow, projectMax: state.projectMax, macTaken: state.macTaken + mac, macMax: state.macMax, ...(state.load ? { load: state.load } : {}) })
      if (!gate.go) {
        hold(gate.why)
        continue
      }
      // Un point ouvert que seuls sa fiche ou sa spec disent : le brief le cite, et le garde du cadrage exige le formulaire.
      const point = docs.map(openPointOf).find(p => p !== undefined)
      picked.push({ task: t, cloud, ...(point !== undefined ? { point } : {}) })
      if (!cloud) mac++
    }
    if (picked.length === 0) return undefined
    // L'app refuse ce tour : Remote Control allumé (RM-612, 2026-12-24), ou message de machine depuis le dernier mot tapé (F338).
    // Rien n'est marqué donné, la consigne vient au message tapé ; une carte cloud, elle, se pose sur tout tour sans Remote Control.
    const held = remote ? picked : closed ? picked.filter(p => !p.cloud) : []
    let heldText: string | undefined
    if (held.length > 0) {
      if (at !== askedLaunchStops) return undefined
      const blocks = held.map((p): OnceBlock => ({ key: `depart-seul-remote:${p.task.id}`, full: p.task.id!, short: '' }))
      const { texts, next } = onceBlocks(await read($, blocksGivenAtom), blocks)
      const news = held.filter((_, i) => texts[i] !== '').map(p => ({ id: p.task.id!, ...(p.task.prefix ? { prefix: p.task.prefix } : {}) }))
      heldText = news.length > 0 ? await onceGiven($, () => ({ text: selfLaunchRemoteText(news, remote ? 'remote' : 'words'), next })) : undefined
      picked = picked.filter(p => !held.includes(p))
      if (picked.length === 0) return heldText
    }
    // Une task se donne une fois par conversation, la règle aussi (`blocksGivenAtom`, vidé à la compaction) : ensuite, une ligne.
    const bypass = wantsBypass(settings.launchBypass, await ownMode($))
    const rule: OnceBlock = { key: 'depart-seul', full: 'à dire', short: '', same: cloudAllowed() ? 'règle' : 'règle, cloud coupé' }
    const blockOf = (p: (typeof picked)[number]): OnceBlock => ({ key: `depart-seul:${p.task.id}`, full: 'à dire', short: '', same: `${p.task.label}|${p.point ?? ''}|${p.cloud}|${bypass}` })
    const [ruleSeen, ...seen] = onceBlocks(await read($, blocksGivenAtom), [rule, ...picked.map(blockOf)]).texts
    const fresh: SelfLaunch[] = []
    const told: typeof picked = []
    const given: { id: string; prefix?: string }[] = []
    for (const [i, p] of picked.entries()) {
      const name = { id: p.task.id!, ...(p.task.prefix ? { prefix: p.task.prefix } : {}) }
      if (seen[i] === '') given.push(name)
      else {
        const brief = await selfBrief($, source, open, p.task, { shortTitle: taskTitle(p.task, titles), cloud: p.cloud, own, now, ...(p.point !== undefined ? { point: p.point } : {}) })
        if (!brief) continue
        const fields = [
          ...(brief.target === 'cloud' ? ['target cloud'] : []),
          ...(brief.effort ? [`effort ${brief.effort}`] : []),
          ...(brief.model ? [`model ${brief.model}`] : []),
          ...(brief.bypass ? ['permission_mode bypassPermissions'] : []),
        ]
        fresh.push({ ...name, title: brief.title, fields })
      }
      told.push(p)
    }
    if (told.length === 0 || at !== askedLaunchStops) return heldText
    selfLaunchIds = new Set(told.map(p => p.task.id!))
    const text = selfLaunchText(fresh, { waiting: woken ? {} : waiting, cards: woken ? told.filter(p => p.cloud).map(p => ({ id: p.task.id!, ...(p.task.prefix ? { prefix: p.task.prefix } : {}) })) : [], given, rules: ruleSeen !== '', cloud: cloudAllowed() })
    const said = await onceGiven($, raw => ({ text, next: onceBlocks(raw, [rule, ...told.map(blockOf)]).next }))
    return heldText === undefined ? said : `${said}\n\n${heldText}`
  } catch {
    return undefined
  }
}

/** Le brief d'une task qui part seule, celui du ▶ : son point ouvert, puis ce que Maestro ajoute, le ferment. */
async function selfBrief($: EngineInterface, source: Source, open: readonly Task[], task: Task, o: { shortTitle: string; cloud: boolean; point?: string; added?: string; own: string; now: number }): Promise<Parameters<typeof releasePrompt>[0] | undefined> {
  const { project, match } = doseProject()
  const point = o.point === undefined ? '' : `\n\n> Point ouvert de ses documents, à trancher avec ${person()} dans cette session : « ${o.point} »`
  const added = o.added ? `\n\nAjouté par Maestro :\n${o.added}` : ''
  return releaseBrief($, { id: task.id!, title: o.shortTitle, launch: { shortTitle: o.shortTitle, ...(o.cloud ? { target: 'cloud' as const } : {}) }, at: o.now, maestro: o.own, project, match, after: [] }, source, open, `${point}${added}`, 'par Maestro').catch(() => undefined)
}

/**
 * La carte dont le brief est la ligne « Brief du plugin roadmap : #N » (`selfBriefAsk`) : le brief entier et son contexte y
 * prennent sa place, refaits à l'appel depuis la ligne et ses documents. Un numéro autre que celui du titre, ou un brief qui
 * ne se fait pas, refuse la carte : une session ne part jamais sans son brief. Un départ sans clic repasse les gardes de la
 * consigne sur ce qui part vraiment : task de la consigne de ce tour, documents relus ; celle que son ordre sans numéro a prise
 * (`fresh` : `grantNewLaunch`) aussi, sauf le verdict du modèle, qu'une ligne neuve n'a pas encore. Une task que la personne
 * vient de nommer part sur son mot. Toute autre carte : `undefined`.
 */
export async function selfBriefCard($: EngineInterface, e: unknown, fresh = false): Promise<{ card: Record<string, unknown> } | { deny: string } | undefined> {
  const card = e as Record<string, unknown>
  const ask = selfBriefAsk(card.prompt)
  if (ask === undefined || card.proposal_id !== undefined) return undefined
  const id = typeof card.title === 'string' ? sessionTitleId(card.title) : undefined
  if (id !== ask.id) return { deny: `Rien n'est parti : le titre et le brief ne disent pas la même task (brief demandé : #${ask.id}). Reprends la carte avec le même numéro dans les deux.` }
  const at = askedLaunchStops
  const missing = { deny: `Rien n'est parti : le plugin n'a pas pu écrire le brief de #${id} (ligne introuvable, close ou illisible). Relis sa ligne dans la roadmap ; si elle est bien à lancer, écris son brief toi-même.` }
  try {
    const source = await sourceNow($)
    const open = source ? await load($, files(source).open, 'ROADMAP.md') : undefined
    if (!source || open === undefined || typeof open === 'string') return missing
    const task = open.find(t => t.id === id && !t.done)
    if (!task) return missing
    const repo = await cloudRepoOf($, source.root ?? source.dir, projectSettings(source).depot)
    // RM-873 : sans dépôt, le cloud n'a rien à cloner ; le dire, pas « ligne introuvable ». Une tâche de code garde le refus de la reco.
    const unlinked = repo === undefined && cardTargetOf(card) === 'cloud' ? { deny: `Rien n'est parti : #${id}, pas de dépôt relié pour le cloud : lance-la en local.` } : undefined
    if (unlinked && taskWork(source, task) === 'projet') return unlinked
    const { reco, docs, read: whole, sure } = await cardReco($, source, task, repo)
    if (card.initiation !== 'own_initiative' && !askedLaunch.turn.has(id!)) {
      const click = `pose sa carte (initiation own_initiative, la même ligne de brief), que ${person()} lance d'un clic.`
      if (!fresh && !selfLaunchIds.has(id!) && newLaunch.turn)
        return { deny: `Rien n'est parti : l'ordre sans numéro de ${person()} ne vaut que pour une seule task, dont la ligne a été créée ou complétée dans ce tour, prête, à la date non dépassée et sans geste réservé (note de la carte comprise). Pour #${id}, ${click}` }
      if (!fresh && !selfLaunchIds.has(id!)) return { deny: `Rien n'est parti : #${id} n'est pas dans la consigne « Départ seul » de ce tour. Si ${person()} vient de demander ce départ, écris son brief toi-même ; sinon ${click}` }
      const held = reservedFor(task, reco.besoins, [...docs, ask.note])
      if (isOverdue(task, todayOf(await $.clock.now()))) return { deny: `Rien n'est parti : #${id} garde son clic (sa date est dépassée) : ${click}` }
      if (fresh && (held !== undefined || !whole || task.attend !== undefined || task.branche !== undefined))
        return { deny: `Rien n'est parti : #${id} garde son clic (${held ?? (whole ? 'task prise ou en attente' : 'un de ses documents ne se lit pas')}) : ${click}` }
      if (!fresh && (held !== undefined || !sure || task.attend !== undefined || task.branche !== undefined))
        return { deny: `Rien n'est parti : la ligne ou les documents de #${id} ont changé depuis la consigne (${held ?? 'task prise, en attente, ou pas encore rejugée'}) : ${click}` }
    }
    const point = docs.map(openPointOf).find(p => p !== undefined)
    const [own, titles, now] = await Promise.all([readOwnSession($), loadTitles($), $.clock.now()])
    const brief = await selfBrief($, source, open, task, { shortTitle: taskTitle(task, titles), cloud: cardTargetOf(card) === 'cloud', added: ask.note, own: own.id ?? '', now, ...(point !== undefined ? { point } : {}) })
    // Le brief se fait en plusieurs lectures : un « non » tapé entre-temps l'emporte, quel que soit l'accord.
    const stopped = card.initiation !== 'own_initiative' ? launchStopped(at, card.title) : undefined
    if (stopped !== undefined) return { deny: stopped }
    return brief ? { card: { ...card, prompt: brief.prompt, background: brief.background } } : (unlinked ?? missing)
  } catch {
    return missing
  }
}

/**
 * Le modèle de cette session pour la carte cloud d'une task que la consigne de ce tour laisse partir (RM-857), ou que la
 * personne vient de dire de lancer (`fresh` : sans numéro, `grantNewLaunch`) : du même modèle, elle garde son départ direct. Toute autre carte, ou un accord repris
 * pendant la lecture : rien, elle garde son clic.
 */
export async function selfLaunchModel($: EngineInterface, card: Record<string, unknown>, fresh = false): Promise<string | undefined> {
  const id = typeof card.title === 'string' ? sessionTitleId(card.title) : undefined
  const granted = () => id !== undefined && (selfLaunchIds.has(id) || askedLaunch.turn.has(id) || (fresh && newLaunch.id === id))
  if (card.target !== 'cloud' || !granted()) return undefined
  try {
    if (!(await maestroHere($))) return undefined
    const ran = await sessionRead($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    if (ran === LATE_SESSION_CALL || ran.deny !== undefined || ran.isError) return undefined
    const model = (JSON.parse(ran.text ?? '{}') as { model?: unknown }).model
    return typeof model === 'string' && model !== '' && granted() ? model : undefined
  } catch {
    return undefined
  }
}

/** Ce que le dernier pas a vu (#345, #367) : le panneau se redessine seulement si un compteur a changé. */
/** #400 : la dernière alerte posée dans l'atome, pour ne le réécrire que quand elle change. */
let queueAlertSeen = '[]'
/** #400 : le nom déclaré de chaque projet de la file (`name` de son `.claude/roadmap.json`), lu une fois par chargement. */
const projectNames = new Map<string, string>()
/** RM-816 : le préfixe déclaré de chaque projet lu par `projectNameOf` (`prefixe`, #813) ; absent, pas de préfixe. */
const projectPrefixes = new Map<string, string | undefined>()

async function projectNameOf($: EngineInterface, project: string): Promise<string> {
  const known = projectNames.get(project)
  if (known !== undefined) return known
  let name = baseName(project)
  let prefix: string | undefined
  try {
    const parsed = JSON.parse((await readOr($, `${project}/.claude/roadmap.json`)) ?? '{}') as { name?: unknown; prefixe?: unknown }
    if (typeof parsed.name === 'string' && parsed.name.trim() !== '') name = parsed.name.trim()
    prefix = prefixOf(parsed.prefixe)
  } catch {
    // configuration illisible : le nom du dossier, sans préfixe
  }
  projectPrefixes.set(project, prefix)
  projectNames.set(project, name)
  return name
}

/**
 * #400 : les entrées de la file commune bloquées au-delà du seuil (option « File bloquée après »), tous projets
 * compris, jugées sur ce que ce pas de la relève vient de lire : la file, les sessions, la décision de dose. Ni
 * lecture du store ni appel d'outil de plus ; le nom d'un autre projet, une fois par chargement.
 */
async function queueAlertOf($: EngineInterface, queue: readonly GlobalQueued[], state: DoseState, ownId: string, now: number): Promise<StuckEntry[]> {
  const alertMs = queueAlertMs(settings.queueAlertMinutes)
  const old = queue.filter(e => now - e.at >= alertMs)
  if (old.length === 0) return []
  for (const project of new Set(old.map(e => e.project))) await projectNameOf($, project)
  const maestros = queueMaestroIds(state.rows, state.marks)
  maestros.add(ownId)
  return stuckEntries(old, {
    now,
    alertMs,
    rows: state.rows,
    maestros,
    gate: e => gateFor(state, e.project, e.match, entryIsCloud(e)),
    places: e => ({ projectTaken: placesOf(state, e.project, e.match), projectMax: state.projectMax, macTaken: state.macTaken, macMax: state.macMax, ...(state.load?.live !== undefined ? { live: state.load.live } : {}) }),
    name: project => projectNames.get(project) ?? baseName(project),
    prefix: project => projectPrefixes.get(project),
  })
}

/** #400 : pose l'alerte dans l'atome que lit la barre, seulement quand elle change (elle se redessine alors). */
async function showQueueAlert($: EngineInterface, list: readonly StuckEntry[]): Promise<void> {
  const key = JSON.stringify(list)
  if (key === queueAlertSeen) return
  queueAlertSeen = key
  await update($, queueAlertAtom, () => list)
}

async function showDose($: EngineInterface, next: DoseView): Promise<void> {
  const key = JSON.stringify([next.queue.map(q => [q.id, q.rank]), next.queued, next.projectTaken, next.projectMax, next.macTaken, next.macMax, next.why, next.why === 'load' ? Math.round(next.load?.load ?? 0) : 0, next.why === 'memory' ? [next.load?.free, next.load?.swap] : 0, next.why === 'live' ? next.load?.live : 0])
  doseView = next
  if (key !== doseSeenKey) {
    doseSeenKey = key
    await update($, liveVersionAtom, v => v + 1)
  }
}

/** Ce que cette session retient de ses essais d'éteindre son Remote Control (`turnOffOwnRemote`). */
let ownRemoteOff: OwnRemoteOff = { tries: 0 }
let ownRemoteBusy = false

/**
 * RM-857 : Remote Control est éteint tout le temps sur Maestro (BBR, 2026-12-24, remplace #402). L'app l'allume à l'ouverture
 * de chaque session et refuse alors tout départ sur un tour non tapé : une fois par minute, Maestro relit sa fiche et l'éteint.
 */
async function turnOffOwnRemote($: EngineInterface): Promise<void> {
  if (ownRemoteBusy) return
  ownRemoteBusy = true
  try {
    const now = await $.clock.now()
    if (!remoteOffDue(ownRemoteOff, now) || (await coordinatorRole($)) !== 'maestro') return
    ownRemoteOff = { ...ownRemoteOff, at: now }
    const { remote, mode } = await readRemoteFacts($, now)
    if (!remote) {
      // Mode inconnu : la fiche ne s'est pas lue, ce n'est pas un Remote Control éteint.
      if (mode !== undefined) ownRemoteOff = { tries: 0, at: now }
      return
    }
    if (!remoteOffAllowed(mode) || ownRemoteOff.tries >= REMOTE_OFF_MAX_TRIES) return
    const ran = await $.tool.call({ tool: SET_REMOTE_TOOL, session_id: 'self', enabled: false })
    ownRemoteOff = remoteOffAfter(ownRemoteOff, ran, now)
    remoteFacts = undefined
  } catch {
    // outil absent ou fiche en panne : la minute suivante réessaie
  } finally {
    ownRemoteBusy = false
  }
}

/** Le numéro du pas, pour la recherche du dossier ; une relecture en vol fait sauter le pas suivant. */
export let pollTick = 0
/** Écrit `pollTick` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPollTick(v: typeof pollTick): typeof pollTick {
  return (pollTick = v)
}
export let polling = false
/** Écrit `polling` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPolling(v: typeof polling): typeof polling {
  return (polling = v)
}

// ── Un pas, un dessin (#520) ────────────────────────────────────────────────

/** Les atomes qu'un pas de la minuterie écrit et que le dessin du panneau lit, par leur nom. */
type StepAtom = 'stamp' | 'liveVersion' | 'zoneGen' | 'themeStamp'
/**
 * Les écritures d'atomes du pas en cours, gardées par atome (`holdWrite`) ; `undefined` hors d'un pas. Le moteur
 * redessine à chaque écriture : les sessions, l'empreinte des fichiers et la file des tests, écrites l'une après
 * l'autre entre deux lectures lentes, donnaient deux dessins à moins de 50 ms (audit #514, rang 4).
 */
let stepWrites: Map<StepAtom, (v: number) => number> | undefined

/** L'écriture elle-même : le contrôle du plugin veut un atome nommé à chaque `update`. */
function writeStepAtom($: EngineInterface, a: StepAtom, fn: (v: number) => number): Promise<unknown> {
  if (a === 'stamp') return update($, stampAtom, fn)
  if (a === 'liveVersion') return update($, liveVersionAtom, fn)
  if (a === 'zoneGen') return update($, zoneGenAtom, fn)
  return update($, themeStampAtom, fn)
}

/** Écrit un atome du dessin, ou le garde pour la fin du pas s'il y en a un en cours. */
async function stepUpdate($: EngineInterface, a: StepAtom, fn: (v: number) => number): Promise<void> {
  if (stepWrites) return void holdWrite(stepWrites, a, fn)
  await writeStepAtom($, a, fn)
}

/** Pose d'un coup les écritures gardées du pas : une par atome, l'une derrière l'autre, sans lecture entre elles. */
async function flushStep($: EngineInterface): Promise<void> {
  const held = stepWrites
  if (!held || held.size === 0) return
  stepWrites = new Map()
  for (const [a, fn] of held) await writeStepAtom($, a, fn)
}

/**
 * Un pas de la minuterie : les zones, les sessions et l'empreinte des fichiers ; tous les POLL_MS,
 * la relecture complète, qui recherche aussi le dossier.
 */
/** Les coups de la minuterie depuis le chargement, marche lente comprise (#539). */
export let clockTicks = 0
/** Écrit `clockTicks` depuis un autre module : un import ne s'écrit pas (#646). */
export function setClockTicks(v: typeof clockTicks): typeof clockTicks {
  return (clockTicks = v)
}
/** Le pas en cours, et le coup de minuterie où il est parti (#539). */
export let pollGen = 0
/** Écrit `pollGen` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPollGen(v: typeof pollGen): typeof pollGen {
  return (pollGen = v)
}
export let pollStartedTick = 0
/** Écrit `pollStartedTick` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPollStartedTick(v: typeof pollStartedTick): typeof pollStartedTick {
  return (pollStartedTick = v)
}
/**
 * Un pas en vol depuis tant de coups de minuterie (30 s) est tenu pour perdu (#539) : un appel au moteur resté
 * sans réponse tenait `polling` et la minuterie ne faisait plus rien, ni relecture ni redessin, deux heures durant.
 * Le pas suivant repart ; l'ancien, s'il finit un jour, ne touche plus à l'état du pas.
 */
const POLL_STUCK_TICKS = 10

async function poll($: EngineInterface): Promise<void> {
  if (polling && clockTicks - pollStartedTick < POLL_STUCK_TICKS) return
  const gen = ++pollGen
  polling = true
  pollStartedTick = clockTicks
  tickStats = new Map()
  stepWrites = new Map()
  try {
    pollTick++
    // #474 : la garde des cartes cloud, qui ne dépend d'aucune autre étape du pas (elle ne lève jamais).
    await checkCloudWatches($)
    // #496 : le réveil de Maestro par le dernier commentaire d'une PR cloud (il ne lève jamais).
    await checkCloudWake($)
    // #723 : la reprise d'une PR que cette session tient encore, sa ligne ouverte (il ne lève jamais).
    await checkHoldResume($)
    // #716 : le relais des projets dont Maestro et le gardien dorment ; pas attendu, l'envoi peut demander un accord.
    void checkCloudRelay($)
    // RM-857 : une session du projet arrêtée depuis plus de 15 minutes réveille Maestro ; pas attendu, comme le relais.
    void checkStalls($)
    // RM-881 : l'état du livreur, relayé ; pas attendu, comme le relais (il ne lève jamais).
    void checkDelivery($)
    // #581 : le rappel de Maestro tant qu'une mission cloud n'a pas de fin lue (il ne lève jamais).
    await checkMissionWake($)
    // #675 : les messages de cette session classés « undelivered », renvoyés une fois s'ils n'ont laissé aucune trace (il ne lève jamais).
    await checkLostMail($)
    // #617 : Maestro et le gardien s'épinglent (il ne lève jamais).
    await pinCoordinator($)
    // RM-871 : la ligne d'une task à lots close, l'épingle que le plugin a posée part (il ne lève jamais).
    await releaseLotsPin($)
    // RM-871 : le gardien note s'il tourne derrière la version de l'app (il ne lève jamais).
    await noteGardienLate($)
    // RM-411, lot F : ses agents au travail, comptés même au repos (il ne lève jamais).
    await countAgents($)
    if (resting) {
      // Au repos (#348) : la file de lancement de Maestro avance quand même ; le reste attend sa minute.
      takesShared = true
      if (await tendsQueue($)) await relieveLaunches($)
      await turnOffOwnRemote($)
      const now = await $.clock.now()
      if (now - restReadAt < REST_MS) return
      restReadAt = now
      await refresh($)
      await retryCreated($)
      return
    }
    const woke = wokeUp
    wokeUp = false
    // #522 : le panneau caché se lit au pas complet, et à chaque pas de la marche lente (il peut revenir à l'écran).
    const complete = woke || pollTick % (POLL_MS / TICK_MS) === 0
    const hidden = paneHidden
    if (complete || pollIsSlow()) await readPaneHidden($)
    const back = hidden && !paneHidden
    const full = complete || back
    takesShared = offScreen() && !woke
    if (full || !knownSource) await refresh($)
    else {
      shortStep = takesShared
      if (!offScreen()) await checkZones($)
      await refreshSessions($, knownSource, true)
      const stamped = await restamp($, knownSource)
      shortStep = false
      if (!offScreen()) await restampQueue($)
      await restampBar($)
      // Les sessions, l'empreinte et la file : un seul dessin, avant les titres courts, qui attendent le modèle.
      await flushStep($)
      if (stamped) {
        await summarize($, knownSource)
        void judgeRecos($, knownSource)
      }
    }
    if (await tendsQueue($)) await relieveLaunches($)
    await turnOffOwnRemote($)
    await retryCreated($)
    // RM-874 : pas attendu, comme le relais : un `ps` lent sous la charge ne retient pas le pas.
    void computerStep($).catch(() => undefined)
    // RM-890 : les gestes des autres sessions, au pas complet d'un panneau montré (il ne lève jamais).
    if (full && !offScreen()) void gestureStep($)
  } catch {
    // un pas raté (module rechargé, état indisponible) : le suivant réessaie, sans rejet laissé en l'air
  } finally {
    // #539 : un pas tenu pour perdu, s'il finit un jour, ne touche plus à l'état du pas en cours.
    if (gen === pollGen) {
      await flushStep($).catch(() => undefined)
      stepWrites = undefined
      polling = false
      takesShared = false
      shortStep = false
      tickStats = undefined
      if (pollAgain) {
        pollAgain = false
        void poll($)
      }
    }
  }
}

/**
 * Démarre une session à part sur la task, par l'outil de l'app de bureau ; le clic de la
 * personne est la demande. Sans cet outil (terminal, autre hôte), la demande passe à Claude
 * dans la conversation en cours, qui la lance lui-même.
 */
/** Le brief d'un lancement : la vérification, la routine ou le travail, avec le « Message additionnel » (#324 : la relève le rejoue). */
async function briefOf($: EngineInterface, source: Source, task: Task, shortTitle: string, extra = '', kind = '', routineClosed = false, by?: PlaceBy): Promise<{ title: string; prompt: string; background: string }> {
  const projet = taskWork(source, task) === 'projet'
  const base =
    kind === 'check'
      ? checkBrief(source, task, shortTitle, !projet || (await isGitDir($, source.dir)), await briefFound($, source, task))
      : kind === 'routine'
        ? routineBrief(source, task, shortTitle, { today: todayOf(await $.clock.now()), closed: routineClosed, found: await briefFound($, source, task) })
        : await workBrief($, source, task, shortTitle)
  // #416 : la carte d'une session du Mac dit la cible et la reco.
  // RM-625 : cloud coupé, le brief ne dit ni cible ni reco.
  const placed = kind === '' && (await cloudAllowedNow($)) ? { ...base, prompt: withTargetNote(base.prompt, 'mac', recoOf(source, task), by) } : base
  // RM-443 : une ligne déjà tenue se reprend sur sa branche.
  // Son nom entre dans une commande : douteux, il n'y va pas, et `resumeCheck` retient le départ.
  const noted = kind === '' && task.branche && isPlainBranch(task.branche) ? { ...placed, prompt: `${placed.prompt}\n\n${macResumeRule(task.branche, task.lieu === 'cloud')}` } : placed
  return extra.trim() === '' ? noted : { ...noted, prompt: `${noted.prompt}\n\nMessage additionnel :\n${extra.trim()}` }
}

// --- La cible de lancement (#416, maquette B) ---------------------------------------------------------
// Dans un projet ouvert au cloud, la fiche d'une tâche à lancer porte un interrupteur Cloud | Mac posé sur la reco, puis « Lancer ». La reco
// se lit d'abord sur la ligne, puis sur sa spec et sa fiche, lues une fois par tâche (`recoDocs`).

/** Les documents (spec, fiche) lus pour la reco, par tâche ; la signature garde une ligne réécrite à jour. */
const recoDocs = new Map<string, { sig: string; docs: string[] }>()
const recoReading = new Set<string>()
/** Les tasks sans spec ni fiche dont le résumé a été cherché sans le trouver. */
const recoNoSummary = new Set<string>()
/** La cible que BBR a posée sur l'interrupteur, par tâche ; absente, la reco. */
const launchTargets = new Map<string, Sessions>()

const recoSig = (task: Task) => `${task.label}|${task.spec ?? ''}|${task.fiche ?? ''}`

/**
 * #622 : le dépôt que le cloud peut cloner (`cloudRepoOf`), lu une fois par projet (dossier et `depot`) : la fiche
 * n'appelle jamais `git` à chaque dessin. `known` reste faux tant que `git` n'a pas répondu ; la reco ne change qu'après.
 */
export const repoReach: { key?: string; known: boolean; repo?: string; run?: Promise<void>; redraw?: boolean; shown?: Task } = { known: false }
const repoReachKey = (source: Source) => `${source.root ?? source.dir}|${projectSettings(source).depot ?? ''}`

/** Lit une fois le dépôt joignable du projet, puis redessine s'il n'y en a pas ; la promesse sert au lancement qui l'attend. */
export function loadRepoReach($: EngineInterface, source: Source): Promise<void> {
  const key = repoReachKey(source)
  if (repoReach.key === key && repoReach.run) return repoReach.run
  const depot = projectSettings(source).depot
  repoReach.key = key
  repoReach.redraw = false
  repoReach.known = depot !== undefined
  repoReach.repo = depot
  repoReach.run = depot !== undefined
    ? Promise.resolve()
    : (async () => {
        const repo = await cloudRepoOf($, source.root ?? source.dir)
        if (repoReach.key !== key) return
        repoReach.known = true
        repoReach.repo = repo
        // RM-443 : la fiche montrée change aussi de lieu quand elle lit un autre dépôt.
        const shown = repoReach.shown
        const elsewhere = repo !== undefined && shown !== undefined && otherRepoIn([shown.label, shown.note ?? '', ...(recoDocs.get(taskKey(shown))?.docs ?? [])], ownReposOf(repo, projectSettings(source).depots)) !== undefined
        // Redessine seulement si une fiche a montré Cloud avant la réponse : la lecture part dès le premier dessin du
        // panneau, et un clic n'écrit l'état qu'une fois (tests/roadmap-zones-reglages.test.tsx).
        if (repoReach.redraw && (repo === undefined || elsewhere)) await update($, recoStampAtom, v => v + 1).catch(() => undefined)
      })()
  return repoReach.run
}

/** #622 : faux seulement quand le dépôt du projet est lu et qu'aucun n'est joignable : le cloud ne se propose plus. */
export function cloudReachable(source: Source): boolean {
  return !(repoReach.key === repoReachKey(source) && repoReach.known && repoReach.repo === undefined)
}

/**
 * La reco d'une tâche : le verdict du modèle s'il est à jour (#430), sinon la règle, avec ses documents s'ils sont lus ;
 * sans dépôt joignable, le Mac et sa raison (#622, comme `reco_cloud.py` et le contrôle des cartes depuis #614).
 */
export function recoOf(source: Source, task: Task): JudgedReco {
  const kept = recoDocs.get(taskKey(task))
  const docs = kept && kept.sig === recoSig(task) ? kept.docs : undefined
  const reco = judgedReco(task, recoCache.cache, docs, knownOwnRepos(source))
  if (!cloudAllowed()) return cloudOffReco(reco)
  return cloudReachable(source) ? reco : reachableReco(reco, undefined)
}

/** Les dépôts du projet d'après ce qui est déjà lu (`loadRepoReach`), sans git ; principal inconnu : aucun. */
function knownOwnRepos(source: Source): string[] {
  const { depot, depots } = projectSettings(source)
  return ownReposOf(depot ?? (repoReach.key === repoReachKey(source) ? repoReach.repo : undefined), depots)
}

/** RM-625 : cloud coupé, la reco dit le Mac et pourquoi ; besoins, charge et `by` restent. */
function cloudOffReco<T extends JudgedReco>(reco: T): T {
  return { ...reco, lieu: 'mac', why: CLOUD_OFF_WHY }
}

// --- La reco jugée par le modèle (#430) ---------------------------------------------------------------
// Dès qu'une tâche ouverte apparaît ou change (ligne, spec, fiche), le modèle des titres courts la juge sur la
// tâche entière ; le verdict se garde dans `.git/roadmap-reco.json` du projet, que `reco_cloud.py` de Maestro lit
// aussi. Le jugement tourne en fond, au changement de la roadmap et à l'ouverture d'une fiche ; une panne laisse
// la règle des marqueurs répondre.

/** Les verdicts du projet, relus une fois par dossier, et le chemin du cache (absent : ni `.git` ni `.claude`). */
const recoCache: { dir?: string; path?: string; cache: RecoCache } = { cache: {} }
let judging = false
let judgeAgain = false

/**
 * Les fichiers d'un état partagé avec Maestro (`etat_local.py`) : sous `.git/`, le commun depuis un worktree, où
 * l'ancien `.claude/` se lit encore en repli (F414) ; sans git, sous `.claude/`. Le premier s'écrit. Aucun : vide.
 */
async function sharedFiles($: EngineInterface, root: string, name: string): Promise<string[]> {
  const isDir = async (path: string): Promise<boolean> => {
    try {
      return (await $.fs.stat(path)).kind === 'dir'
    } catch {
      return false
    }
  }
  if (await isDir(`${root}/.git`)) return [`${root}/.git/${name}`]
  const common = commonGitDir(root, await readOr($, `${root}/.git`))
  const shared = common !== undefined && (await isDir(common)) ? [`${common}/${name}`] : []
  return (await isDir(`${root}/.claude`)) ? [...shared, `${root}/.claude/${name}`] : shared
}

/**
 * Le cache du projet, relu au premier besoin ou au changement de projet : dans `.git`, hors du dépôt suivi ; un
 * projet sans code qui n'a pas de `.git` le garde dans son `.claude` (#492), sinon chaque session rejugerait tout.
 */
async function loadRecoCache($: EngineInterface, source: Source): Promise<void> {
  const root = source.root ?? source.dir
  if (recoCache.dir === root) return
  recoCache.dir = root
  recoCache.cache = {}
  recoCache.path = undefined
  const paths = await sharedFiles($, root, RECO_CACHE_FILE)
  recoCache.path = paths[0]
  for (const path of paths) {
    const text = await readOr($, path)
    if (text === undefined) continue
    recoCache.cache = parseRecoCache(text)
    return
  }
}

/** Les documents d'une tâche pour son jugement : ceux déjà lus, sinon lus maintenant et gardés. */
async function recoDocsNow($: EngineInterface, source: Source, task: Task, summaries: ReadonlySet<string>): Promise<string[]> {
  const key = taskKey(task)
  const sig = recoSig(task)
  const kept = recoDocs.get(key)
  if (kept?.sig === sig) return kept.docs
  if (!task.spec && !task.fiche && !summaries.has(`${task.id}.md`)) return []
  const docs = await recoDocsRead($, source, task)
  // Rien à lire : rien de gardé, le libellé suffit à son verdict.
  if (docs.length > 0 || task.spec || task.fiche) recoDocs.set(key, { sig, docs })
  return docs
}

/** Les documents d'une task pour sa reco : sa spec et sa fiche, puis son résumé. */
async function recoDocsRead($: EngineInterface, source: Source, task: Task): Promise<string[]> {
  const docs: string[] = []
  if (task.spec || task.fiche) {
    const found = await briefFound($, source, task)
    for (const doc of briefDocs(source, task, found)) docs.push((await readInside($, source, doc)) ?? '')
  }
  await addSummaryDoc($, source, task, docs)
  return docs
}

/** RM-443 : ajoute à `docs` le résumé `fiches/<id>.md`, à côté de la roadmap, s'il existe et n'y est pas déjà. */
async function addSummaryDoc($: EngineInterface, source: Source, task: Task, docs: string[]): Promise<void> {
  if (!task.id) return
  const path = files(source).open.replace(/[^/]*$/, `fiches/${task.id}.md`)
  if (!(await $.fs.exists(path).catch(() => false))) return
  const text = await readInside($, source, path)
  if (text !== undefined && !docs.includes(text)) docs.push(text)
}

/** Les tâches dont la fiche a déjà demandé un jugement, par clé et libellé : une fiche ne le redemande pas à chaque dessin. */
const judgeAsked = new Set<string>()

/** Une fiche à lancer sans verdict du modèle : le jugement part, une fois par tâche et par libellé (#430). */
export function askJudge($: EngineInterface, source: Source, task: Task): void {
  const asked = `${recoKeyOf(task)}|${task.label}`
  // #492 : un projet sans code n'a jamais de lieu jugé ; sa charge jugée suffit.
  const judged = taskWork(source, task) === 'projet' ? judgedCharge(task, recoCache.cache).by === 'model' : recoOf(source, task).by === 'model'
  if (judgeAsked.has(asked) || judged) return
  judgeAsked.add(asked)
  void judgeRecos($, source)
}

/**
 * Fait juger par le modèle les tâches ouvertes sans verdict à jour (#430), par paquets, puis garde les verdicts
 * et redessine. Dans un projet ouvert au cloud, et depuis #492 dans tout projet sans code, où le verdict ne sert qu'à
 * la charge (son lieu reste le Mac) ; un appel en cours en reprend un second après lui.
 */
export async function judgeRecos($: EngineInterface, source: Source): Promise<void> {
  if (judging) {
    judgeAgain = true
    return
  }
  judging = true
  try {
    await loadRecoCache($, source)
    // #492 : le juge tourne aussi dans un projet sans code ; il prend la roadmap déjà lue par la minuterie (#337).
    const open = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof open === 'string') return
    const tasks = open.filter(t => !t.done && !isRoutine(t))
    const docs = new Map<Task, string[]>()
    // RM-443 : `fiches/` se liste une fois, pas un appel par task sans résumé.
    const listed = await $.fs.list(files(source).open.replace(/[^/]*$/, 'fiches')).catch(() => [])
    const summaries = new Set(listed.map(f => f.name))
    for (const t of tasks) docs.set(t, await recoDocsNow($, source, t, summaries))
    const todo = recosToJudge(tasks, recoCache.cache, t => docs.get(t) ?? [])
    if (todo.length === 0) return
    // RM-443 : le juge reçoit les dépôts du projet ; le principal se lit une fois par projet.
    if (await cloudAllowedNow($)) await loadRepoReach($, source)
    const today = todayOf(await $.clock.now())
    for (let i = 0; i < todo.length; i += RECO_JUDGE_BATCH) {
      const batch = todo.slice(i, i + RECO_JUDGE_BATCH)
      const reply = await $.model.complete({ model: settings.titleModel, prompt: recoJudgePrompt(batch, knownOwnRepos(source)), maxTokens: 2000 })
      if (!reply.isAnswered) return
      const verdicts = parseRecoVerdicts(reply.text)
      let changed = false
      for (const item of batch) {
        const v = verdicts[item.key]
        if (!v) continue
        recoCache.cache[item.key] = { label: item.task.label.trim(), sig: item.sig, lieu: v.lieu, why: v.why, ...(v.besoins ? { besoins: v.besoins } : {}), ...(v.charge ? { charge: v.charge } : {}), at: today }
        changed = true
      }
      if (!changed) continue
      // Les verdicts des tâches closes ou retirées partent : le cache ne garde que la roadmap ouverte.
      const keep = new Set(tasks.map(recoKeyOf))
      for (const key of Object.keys(recoCache.cache)) if (!keep.has(key)) delete recoCache.cache[key]
      if (recoCache.path) await $.fs.write(recoCache.path, recoCacheText(recoCache.cache)).catch(() => undefined)
      await update($, recoStampAtom, v => v + 1)
    }
  } catch {
    // le modèle ou un fichier en panne : la règle des marqueurs répond, le prochain changement réessaie
  } finally {
    judging = false
    if (judgeAgain) {
      judgeAgain = false
      void judgeRecos($, source)
    }
  }
}

/** Lit une fois la spec et la fiche d'une tâche pour sa reco, puis redessine. Une panne garde la reco de la ligne. */
export function loadRecoDocs($: EngineInterface, source: Source, task: Task): void {
  const key = taskKey(task)
  const sig = recoSig(task)
  // RM-443 : la fiche montrée, relue quand le dépôt du projet répond (`loadRepoReach`).
  if (!repoReach.known) repoReach.shown = task
  const cited = Boolean(task.spec || task.fiche)
  if (recoDocs.get(key)?.sig === sig || recoReading.has(key) || (!cited && (!task.id || recoNoSummary.has(`${key}|${sig}`)))) return
  recoReading.add(key)
  void (async () => {
    try {
      const docs = await recoDocsRead($, source, task)
      if (!cited && docs.length === 0) return void recoNoSummary.add(`${key}|${sig}`)
      recoDocs.set(key, { sig, docs })
      await update($, recoStampAtom, v => v + 1)
      // Une spec ou une fiche changée depuis le verdict : le modèle la rejuge (#430).
      void judgeRecos($, source)
    } catch {
      recoDocs.set(key, { sig, docs: [] })
    } finally {
      recoReading.delete(key)
    }
  })()
}

/** La cible posée sur l'interrupteur d'une tâche, sinon sa reco. */
export function launchTargetOf(source: Source, task: Task): Sessions {
  // #622 : sans dépôt joignable, le cloud n'est jamais la cible, même posé avant que le dépôt soit lu.
  // RM-625 : coupé non plus, même posé sur l'interrupteur avant.
  if (!cloudAllowed() || !cloudReachable(source)) return 'mac'
  return launchTargets.get(taskKey(task)) ?? recoOf(source, task).lieu
}

/** Un clic sur l'interrupteur : la cible change, la fiche se redessine sans recharger les données du panneau. */
export async function setLaunchTarget($: EngineInterface, task: Task, target: Sessions): Promise<void> {
  launchTargets.set(taskKey(task), target)
  await update($, recoStampAtom, v => v + 1)
}

/** Le lancement en cloud (#416), choisi sur l'interrupteur : le même chemin que le local (`launchTask`, #510). */
export async function launchCloud($: EngineInterface, source: Source, task: Task, shortTitle: string): Promise<void> {
  await launchTask($, source, task, shortTitle, 'cloud')
}

/** Ce qu'une couche ajoute au tronc du lancement (#510) : sa carte, son repli par Claude, et la suite de sa pose. */
type LaunchLayer = {
  /** Rien ne part : la raison (dépôt, branche à pousser, ligne à prendre), sinon la carte et ses champs facultatifs. */
  prepare: () => Promise<{ why: string } | { card: Record<string, unknown>; optional: [field: string, value: unknown, note: string][] }>
  /** Passer droit par Claude sans essayer la carte (le mode de la session). */
  skipCard: (mode: string | undefined) => boolean
  /** Un refus de la carte que Claude contourne en la posant lui-même. */
  fallsBack: (reason: string) => boolean
  /** Le repli par Claude : `refusals`, ce que l'app a répondu. */
  viaClaude: (refusals: readonly string[], auto: boolean) => Promise<void>
  /** La carte posée : la suite (réservation, prise de ligne, note). */
  posted: () => Promise<void>
}

/** L'avance en cours : des cartes posées ensemble la partagent, sinon leurs `git fetch` se gênent. */
let advancing: Promise<string | undefined> | undefined

/**
 * RM-443 : avant une carte cloud, la branche de cette session s'avance au niveau de main sur GitHub (`advanceBranch`) ;
 * le refus du départ, ou rien.
 */
async function advanceLaunchBranch($: EngineInterface): Promise<string | undefined> {
  advancing ??= (async () => {
    try {
      const here = await $.session.cwd()
      return await advanceBranch(args => $.process.run(['git', '-C', here, ...args], { timeoutMs: 20_000 }))
    } catch {
      return undefined
    }
  })().finally(() => {
    advancing = undefined
  })
  return advancing
}

/** Ce qui dit à l'app de partir d'ailleurs que de la branche de cette session. */
const OTHER_START = ['repository', 'source_branch', 'cwd', 'host'] as const

/** RM-443 : le refus du départ d'une carte de Claude, après l'avance. Rien pour une carte du Mac, qui part d'ailleurs, ou d'un projet sans roadmap. */
export async function cardStartRefusal($: EngineInterface, card: Record<string, unknown>): Promise<string | undefined> {
  if (cardTargetOf(card) !== 'cloud' || OTHER_START.some(k => card[k] !== undefined)) return undefined
  if (!(await sourceNow($).catch(() => undefined))) return undefined
  return advanceLaunchBranch($)
}

/**
 * La couche cloud d'un lancement (#416, #476) : la carte cible cloud au brief qui se suffit (`cloudBriefText`), ou pour
 * une tâche de projet la mission (`missionCardPrompt`) ; une session cloud part de la branche de cette session, qui
 * doit être sur GitHub (#426), dans le dépôt que nomme `depot` (#444, #454) ; une mission n'a ni branche ni PR.
 */
function cloudLayer($: EngineInterface, source: Source, task: Task, title: string, mission: boolean): LaunchLayer {
  const id = task.id!
  const { open } = files(source)
  // RM-443 : une ligne déjà tenue repart sur sa branche, pas sur celle qu'aurait une ligne libre.
  const resume = !mission && !!task.branche
  const branch = mission ? MISSION_QUI : (task.branche ?? cloudBranchOf(task))
  const take = (text: string, today: string) => (mission ? takeMissionLine(text, id, today, source.prefix) : takeCloudLine(text, id, branch, today, source.prefix))
  let card: Record<string, unknown> = {}
  let launch: { modelId?: string; effort?: string } = {}
  // RM-870 : ce que la ligne cite et que GitHub n'a pas, dit dans la note et joint à la consigne.
  let unseen: UnseenDoc[] = []
  const withUnseen = (note: string) => (unseen.length > 0 ? `${note} ${unseenDocsNote(unseen)}` : note)
  return {
    prepare: async () => {
      if (!mission && !isPlainBranch(branch)) return { why: oddBranch(id, source.prefix, branch) }
      const depot = projectSettings(source).depot
      const here = await $.session.cwd()
      if (depot !== undefined) {
        const depotRefused = cloudDepotRefusal(depot, await cloudRepoOf($, here))
        if (depotRefused !== undefined) return { why: depotRefused }
      }
      // La VM part de la branche de cette session, mission comprise (le dépôt porte).
      const startRefused = await advanceLaunchBranch($)
      if (startRefused !== undefined) return { why: startRefused }
      const taken = take(await $.fs.read(open), todayOf(await $.clock.now()))
      if ('error' in taken) return { why: taken.error }
      unseen = await unseenDocsOf($, source, task, { branch, mission, ...(depot !== undefined ? { depot } : {}) }).catch(() => [])
      if (mission) {
        card = {
          tool: START_SESSION_TOOL,
          initiation: 'own_initiative',
          context: 'fresh',
          target: 'cloud',
          title,
          prompt: missionCardPrompt({ project: source.name, id, label: task.label, ...(task.prefix ? { prefix: task.prefix } : {}), unseen }),
          background: missionCardBackground(source, id),
        }
        return { card, optional: [] }
      }
      // #449 : les réglages de session de la personne partent avec le brief ; une panne de lecture n'empêche pas le lancement.
      const read = await readSessionPrefs($).catch(() => undefined)
      const prefs = read ? { prefs: read.prefs, ...(read.error !== undefined ? { prefsError: read.error } : {}), ...(personNamed() ? { who: personNamed() } : {}) } : {}
      // #455 : une preuve de fidélité nomme le chantier de la tâche qu'elle prouve, lu à son `spec:` (ouverte ou close).
      const proved = proofOf(task.label)
      const proofSpec = proved ? specOfLine([taken.text, await $.fs.read(files(source).done).catch(() => undefined)], proved) : undefined
      // #490, #575 : la carte cloud porte le modèle et l'effort de la tâche ; le brief les redit, avec la consigne #327.
      const tl = await taskLaunch($, source, task)
      launch = { ...(tl.modelId ? { modelId: tl.modelId } : {}), ...(tl.effort ? { effort: tl.effort } : {}) }
      // #510 : le brief est la jumelle de `brief_cloud.py` : le chemin de la roadmap et les fichiers que cite le plan.
      const root = source.root ?? source.dir
      const rel = open.startsWith(`${root}/`) ? open.slice(root.length + 1) : 'ROADMAP.md'
      const plan = task.spec ? await readInside($, source, `${root}/${task.spec.replace(/\/+$/, '')}/plan.md`) : undefined
      const prompt = cloudBriefText({ launch: { charge: tl.charge, ...(tl.effort ? { effort: tl.effort } : {}), ...(tl.model ? { model: tl.model } : {}) }, project: source.name, id, ...(task.prefix ? { prefix: task.prefix } : {}), label: task.label, line: taken.line, branch, rel, taken: false, files: plan ? planFiles(plan) : [], ...(task.spec ? { spec: task.spec } : {}), ...(depot ? { depot } : {}), ...(proofSpec ? { proofSpec } : {}), ...prefs, unseen, ...(resume ? { resume } : {}) })
      card = {
        tool: START_SESSION_TOOL,
        initiation: 'own_initiative',
        context: 'fresh',
        target: 'cloud',
        title,
        prompt,
        background: cloudCardBackground(source, id),
      }
      // #575 : refusés par l'app, le modèle et l'effort tombent un par un, comme sur la carte du Mac (`macLayer`).
      const optional: [field: string, value: unknown, note: string][] = []
      if (launch.effort) optional.push(['effort', launch.effort, `avec effort ${launch.effort}`])
      if (launch.modelId) optional.push(['model', launch.modelId, `avec le modèle ${launch.modelId}`])
      return { card, optional }
    },
    // #512 : hors Bypass, l'app refuse la carte d'une mission posée par un mod ; le mode auto refuse tout clic du panneau (#248).
    skipCard: mode => mode === 'auto' || (mission && mode !== undefined && mode !== BYPASS_MODE),
    // #515 : seul le refus que lève une carte de Claude passe par lui ; une mission y passe toujours (#512).
    fallsBack: reason => mission || isPanelOnlyRefusal(reason),
    viaClaude: async refusals => {
      const prompt = String(card.prompt ?? '')
      const background = String(card.background ?? '')
      if (mission) {
        pendingMissions.set(pendingKey(source, id), prompt)
        queueSubmit($, missionAskText({ title: targetTitle(title, 'cloud'), id, ...(task.prefix ? { prefix: task.prefix } : {}), prompt, background }))
        await setView($, () => ({ launchNote: withUnseen(missionViaClaudeNote(refusals.length > 0)) }))
        return
      }
      // Le brief imposé mot pour mot, avec la cible choisie (la reco ne la retient pas, #479).
      const asked = withTargetNote(prompt, 'cloud', recoOf(source, task))
      pendingClouds.set(pendingKey(source, id), asked)
      queueSubmit($, cloudAskText({ title: targetTitle(title, 'cloud'), id, ...(task.prefix ? { prefix: task.prefix } : {}), branch, prompt: asked, background, ...launch }))
      await setView($, () => ({ launchNote: withUnseen(cloudViaClaudeNote()) }))
    },
    // #510 (C4) : la carte posée ne prend rien ; la ligne se prend au départ de la session : sa branche poussée (#474)
    // ou le message de départ de l'app pour une session de code, ce message seul pour une mission.
    posted: async () => {
      if (mission) await rememberMissionStart($, source, id)
      else await watchCloudCard($, id, card.prompt)
      await setView($, () => ({ launchNote: withUnseen(mission ? MISSION_PROPOSED : CLOUD_PROPOSED) }))
    },
  }
}

// --- La ligne prise au départ d'une carte cloud de Maestro (#474) -------------------------------------------------
// Maestro pose sa carte cloud ; l'app ne lui dit son départ qu'au réveil suivant. Le brief fait pousser la branche
// dans la première minute : le panneau la guette sur origin (une fois par minute au plus, toutes sessions confondues,
// et seulement tant qu'une carte attend) et prend la ligne comme `prendre_cloud.py`. La liste vit dans un fichier par
// projet (RM-817), `{ at, cartes }`, `at` = le dernier regard : un autre panneau ouvert, ou un module rechargé, reprend
// la garde ; la prise est la même partout, la seconde ne change rien. La clé `cloud-watch` du store reste la place d'une
// version d'avant (et des sessions sans HOME). La minuterie ne les lit qu'une fois par minute, et plus du tout quand
// rien n'attend.

/** Le module a des cartes à guetter (ou n'a pas encore relu le store une fois). */
let cloudWatchArmed = false
let cloudWatchLoaded = false
const cloudWatchStart = Date.now()
let cloudWatchNextAt = 0
let cloudWatching = false

/** La tête de `branch` sur l'origin de `repo` ('' : absente ; `undefined` : git en panne). */
async function remoteHeadsOf($: EngineInterface, repo: string, branches: readonly string[]): Promise<Record<string, string> | undefined> {
  const run = await $.process.run(['git', '-C', repo, 'ls-remote', '--heads', 'origin', ...branches], { timeoutMs: 20_000 }).catch(() => undefined)
  return run && run.exitCode === 0 ? remoteHeads(run.stdout) : undefined
}

/** `posted` : la réponse de l'app, d'où l'identifiant de la carte (`moveUnclicked`) et la demande prise sans clic (`cloudRequested`), dont le silence se dit (`tellSilentStarts`). */
export async function watchCloudCard($: EngineInterface, id: string, prompt: unknown, posted?: string): Promise<void> {
  const branch = briefBranchOf(prompt)
  if (branch === undefined) return
  try {
    const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
    if (!source) return
    const root = source.root ?? source.dir
    // #444 : une roadmap hors du dépôt de code ; la carte part de la session, ouverte dans ce dépôt.
    const repo = projectSettings(source).depot !== undefined ? await $.session.cwd() : root
    const heads = await remoteHeadsOf($, repo, [branch])
    const now = await $.clock.now()
    const from = (await readOwnSession($)).id
    const proposal = proposalIdIn(posted)
    const session = await Promise.resolve().then(() => $.session.id()).catch(() => undefined)
    // Le cloud choisi au panneau par la personne reste son choix : sa carte l'attend (RM-857).
    const kept = panelChoiceIn(prompt) === 'cloud'
    const resume = isResumeBrief(prompt)
    // RM-896 : la prise qu'on remplace se cite ; changée d'ici au départ, la reprise est refusée.
    const seen = resume ? await askPrise($, source, ['etat', id, '--bref']) : undefined
    const entry: CloudWatch = { key: `${root}|${id}`, root, id, branch, repo, base: heads?.[branch] ?? '', at: now, checkedAt: now, ...(from !== undefined ? { from, ...(cloudRequested(posted) ? { by: from } : {}) } : {}), ...(proposal !== undefined ? { proposal } : {}), ...(session ? { session } : {}), ...(kept ? { stays: true as const } : {}), ...(resume ? { resume: true as const } : {}), ...(seen?.held && seen.prise ? { prise: seen.prise } : {}) }
    const own = await fileWatches($, root)
    if (!own) await storeSet($, CLOUD_WATCH_KEY, addWatch(await storedWatches($), entry) as unknown as StoreValue)
    // Un fichier abîmé récent n'est pas écrasé : la prise de Maestro au message de l'app reste le filet.
    else if (!own.held) await stateWrite($, 'cloud-watch', root, { at: own.at, cartes: addWatch(own.cards, entry) })
    cloudWatchArmed = true
    cloudWatchLoaded = true
    cloudWatchNextAt = now + CLOUD_WATCH_EVERY_MS
  } catch {
    // store ou git en panne : la prise de Maestro au message de l'app reste le filet
  }
}

/** Un pas de la minuterie : rien tant que la minute n'est pas passée ; sinon les cartes dues de ce projet. */
async function checkCloudWatches($: EngineInterface): Promise<void> {
  if (cloudWatching) return
  if (!cloudWatchArmed && (cloudWatchLoaded || tick() - cloudWatchStart < CLOUD_WATCH_EVERY_MS)) return
  const source = knownSource ?? undefined
  if (!source) return
  cloudWatching = true
  try {
    const now = await $.clock.now()
    // Une horloge revenue en arrière (veille, réglage) ne fige pas la garde.
    if (now < cloudWatchNextAt && cloudWatchNextAt - now <= CLOUD_WATCH_EVERY_MS) return
    cloudWatchNextAt = now + CLOUD_WATCH_EVERY_MS
    cloudWatchLoaded = true
    const root = source.root ?? source.dir
    const { armed, waiting, look } = await claimWatches($, root, now)
    cloudWatchArmed = armed
    const pushed: CloudWatch[] = []
    for (const repo of new Set(look.map(w => w.repo))) {
      const group = look.filter(w => w.repo === repo && w.refused === undefined)
      if (group.length === 0) continue
      const heads = await remoteHeadsOf($, repo, group.map(w => w.branch))
      if (heads) pushed.push(...group.filter(w => pushedSince(w, heads)))
    }
    const done = await takeWatchedLines($, source, pushed)
    if (done.size > 0) {
      cloudWatchArmed = (await dropWatches($, root, done)) > 0 || waiting
      await update($, liveVersionAtom, v => v + 1)
    }
    if (!(await tellRefusedTakes($, root))) await tellSilentStarts($, source, root, now)
  } catch {
    // un regard raté : la minute suivante réessaie
  } finally {
    cloudWatching = false
  }
}

/**
 * RM-857 : un départ sans clic que l'app a accepté et n'a jamais ouvert se dit une fois, à la session qui l'a demandé. Origin
 * se relit ici : un regard en panne, ou celui d'un autre panneau, ne prouve pas l'absence. L'envoi attend une boîte libre.
 */
async function tellSilentStarts($: EngineInterface, source: Source, root: string, now: number): Promise<void> {
  if (wakeInFlight || wakeOutbox !== undefined || launchOutbox !== undefined) return
  const cards = (await fileWatches($, root))?.cards ?? (await storedWatches($)).filter(w => w.root === root)
  if (!cards.some(w => w.by !== undefined && w.told !== true)) return
  const due = silentStarts(cards, (await readOwnSession($)).id, now)
  const silent: CloudWatch[] = []
  for (const repo of new Set(due.map(w => w.repo))) {
    const group = due.filter(w => w.repo === repo)
    const heads = await remoteHeadsOf($, repo, group.map(w => w.branch))
    if (heads) silent.push(...group.filter(w => !pushedSince(w, heads)))
  }
  if (silent.length === 0 || !(await markWatches($, root, new Set(silent.map(w => w.key)), { told: true }))) return
  queueWake($, silentStartText(silent, source.prefix))
  await update($, liveVersionAtom, v => v + 1)
}

/** RM-896 : une task que tenait déjà un autre se dit une fois, à la session qui a posé la carte ; la garde tombe une fois le message remis. */
async function tellRefusedTakes($: EngineInterface, root: string): Promise<boolean> {
  if (wakeInFlight || wakeOutbox !== undefined || launchOutbox !== undefined) return false
  const cards = ((await fileWatches($, root))?.cards ?? (await storedWatches($)).filter(w => w.root === root)).filter(w => w.refused !== undefined)
  if (cards.length === 0) return false
  const own = (await readOwnSession($)).id
  const mine = cards.filter(w => w.from === undefined || w.from === own)
  if (mine.length === 0) return false
  queueWake($, refusedTakeText(mine), async () => {
    await dropWatches($, root, new Set(mine.map(w => w.key)))
  })
  await update($, liveVersionAtom, v => v + 1)
  return true
}

/** Ce que le retrait des cartes sans clic peut prendre au message qui le porte ; au-delà, le reste attend le message suivant. */
const UNCLICKED_BUDGET_MS = 6_000

/**
 * RM-857 : une carte cloud de cette session, restée sans clic dix minutes, se retire et sa task part au Mac, de jour comme de nuit
 * (BBR, 2026-12-24). F338 : seulement au message d'un tour où l'app laisse lancer, jamais par la minuterie : ce jour-là RM-732 a
 * perdu sa carte, puis son départ au Mac. Rien ne se retire tant que le Mac n'a pas de place ou que la branche a paru. L'app répond
 * « Not withdrawn » d'une carte déjà partie : rien ne repart. Retirée, la task entre en file retenue, et `typedRelease`, appelé
 * juste après, la joint au message ; un retrait qui répond trop tard la laisse retenue jusqu'au mot suivant. Un message (`text`) qui
 * parle lui-même de ces cartes ou de cette task décide seul.
 */
export async function moveUnclicked($: EngineInterface, text: string): Promise<void> {
  if (launchPaused !== undefined || !(cloudWatchArmed || !cloudWatchLoaded)) return
  const source = knownSource ?? undefined
  if (!source || !runsCode(source) || !(await isMaestroHere($))) return
  const now = await $.clock.now()
  const root = source.root ?? source.dir
  const cards = (await fileWatches($, root))?.cards ?? (await storedWatches($)).filter(w => w.root === root)
  const due = unclickedCards(cards, ownSession?.id, now)
  if (!due.some(w => w.proposal !== undefined) || cardAsked(text, due.length) !== undefined) return
  const named = launchAsked(text, source.prefix)
  const ready = await selfLaunchReady($, source, new Set(due.map(w => w.id)))
  if (!ready || ready.queued) return
  const { state, project, match } = ready
  // La place de la carte cloud se rend avec elle.
  const back = (id: string) => (state.reserved.includes(id) ? 1 : 0)
  const repo = await cloudRepoOf($, root, projectSettings(source).depot)
  let moved = 0
  for (const w of due) {
    const left = UNCLICKED_BUDGET_MS - ((await $.clock.now()) - now)
    if (left <= 0) return
    const task = ready.free.find(t => t.id === w.id)
    if (!task || named.includes(w.id)) continue
    const gate = launchGate({ projectTaken: placesOf(state, project, match) - back(w.id) + moved, projectMax: state.projectMax, macTaken: state.macTaken - back(w.id) + moved, macMax: state.macMax, ...(state.load ? { load: state.load } : {}) })
    if (!gate.go) return
    const { reco, docs, sure } = await cardReco($, source, task, repo)
    if (!sure || reservedFor(task, reco.besoins, docs) !== undefined) continue
    const heads = await withinMs($, remoteHeadsOf($, w.repo, [w.branch]), left)
    if (heads === 'late' || !heads || pushedSince(w, heads)) continue
    // Notée avant l'appel : un retrait sans réponse ne se rejoue pas, une session est peut-être partie.
    if (!(await markWatches($, root, new Set([w.key]), { stays: true }))) return
    const shortTitle = taskTitle(task, ready.titles)
    const settle = async (ran: ToolCallResult): Promise<boolean> => {
      if (ran.deny !== undefined || ran.isError || /not withdrawn/i.test(ran.text ?? '')) return false
      const key = pendingKey(source, w.id)
      pendingCards.delete(key)
      pendingClouds.delete(key)
      await unreserveCard($, `#${w.id} · ${shortTitle}`)
      await writeOwnQueue($, ready.own, own => [...own.filter(q => q.id !== w.id || q.kind === 'resume'), { id: w.id, title: shortTitle, launch: { shortTitle, unclicked: true }, at: now, maestro: ready.own, project, match, after: [], failed: { at: now, reason: WORDS_HELD_REASON, remote: true as const, words: true as const }, ...(isPriority(task) ? { prio: true as const } : {}) }])
      await dropWatches($, root, new Set([w.key]))
      await update($, liveVersionAtom, v => v + 1)
      return true
    }
    const asked = $.tool.call(dismissCall(w.proposal!, 'mac') as Parameters<EngineInterface['tool']['call']>[0]).then(settle).catch(() => false)
    if ((await withinMs($, asked, left)) === true) moved++
  }
}

/** Note ces cartes (leur silence dit, leur retrait tenté), l'état relu juste avant ; faux si l'écriture n'a pas pris. */
async function markWatches($: EngineInterface, root: string, keys: ReadonlySet<string>, note: Pick<CloudWatch, 'told' | 'stays' | 'refused'>): Promise<boolean> {
  const mark = (list: readonly CloudWatch[]) => list.map(w => (keys.has(w.key) ? { ...w, ...note } : w))
  const own = await fileWatches($, root)
  if (own) return !own.held && (await stateWrite($, 'cloud-watch', root, { at: own.at, cartes: mark(own.cards) }))
  await storeSet($, CLOUD_WATCH_KEY, mark(await storedWatches($)) as unknown as StoreValue)
  return true
}

/** Les cartes gardées au store : la place d'une version d'avant, et des sessions sans HOME. */
async function storedWatches($: EngineInterface): Promise<CloudWatch[]> {
  return watchList(await storeGet($, CLOUD_WATCH_KEY).catch(() => undefined))
}

/** Les cartes du fichier d'un projet ; `held` : fichier abîmé récent, à ne ni prendre ni écraser. Sans HOME : undefined. */
async function fileWatches($: EngineInterface, root: string): Promise<{ at: number; cards: CloudWatch[]; held: boolean; torn: boolean } | undefined> {
  const path = await stateFile($, 'cloud-watch', root)
  if (!path) return undefined
  const { file, fileAgeMs } = await leaseFile($, 'cloud-watch', root, path)
  const value = file.state === 'ok' ? (file.value as { cartes?: unknown } | null) : undefined
  return { at: atOf(value), cards: watchList(value?.cartes), held: brokenHeld(file, fileAgeMs), torn: file.state === 'broken' }
}

/** La carte d'une tâche : au fichier, sinon au store. */
async function watchedCard($: EngineInterface, root: string, key: string): Promise<CloudWatch | undefined> {
  return (await fileWatches($, root))?.cards.find(w => w.key === key) ?? (await storedWatches($)).find(w => w.key === key)
}

/** Ce que la minute a à faire, vu du fichier d'un projet et de ses entrées au store. */
function watchPlan(root: string, inFile: readonly CloudWatch[], stored: readonly CloudWatch[], now: number) {
  const own = stored.filter(w => w.root === root)
  const alive = dueWatches(own, now).kept
  // Une entrée regardée depuis moins de `OLD_QUIET_MS` reste à la version d'avant : ni regardée ni retirée.
  const quiet = alive.filter(w => Math.abs(now - w.checkedAt) >= OLD_QUIET_MS)
  const out = new Set([...quiet, ...own.filter(w => !alive.includes(w))].map(w => w.key))
  let cards = dueWatches(inFile, now).kept
  const dropped = inFile.length - cards.length
  for (const w of quiet) if (!cards.some(c => c.key === w.key && c.at >= w.at)) cards = addWatch(cards, w)
  const due = dueWatches(cards, now).due
  const waiting = alive.length > quiet.length
  return { cards, due, out, waiting, armed: cards.length > 0 || waiting, idle: due.length === 0 && out.size === 0 && dropped === 0 }
}

/**
 * La prise de la minute (RM-817) : `look`, les cartes que ce panneau seul regarde ; `armed`, des cartes attendent encore ;
 * `waiting`, une version d'avant en tient au store. La prise passe par le bail du fichier (`claimLease` sur l'`at` lu, puis
 * relecture) ; les entrées muettes du store passent alors au fichier et sortent du store. Sans HOME : le store seul.
 */
export async function claimWatches($: EngineInterface, root: string, now: number): Promise<{ armed: boolean; waiting: boolean; look: CloudWatch[] }> {
  const first = await fileWatches($, root)
  if (!first) {
    const { due, kept } = dueWatches(await storedWatches($), now)
    const look = due.filter(w => w.root === root)
    // La garde prise pour cette minute : un autre panneau ne regarde pas les mêmes cartes en même temps.
    const claimed = new Set(look.map(w => w.key))
    if (look.length > 0) await storeSet($, CLOUD_WATCH_KEY, kept.map(w => (claimed.has(w.key) ? { ...w, checkedAt: now } : w)) as unknown as StoreValue)
    return { armed: kept.length > 0, waiting: false, look }
  }
  const seen = watchPlan(root, first.cards, await storedWatches($), now)
  const nothing = { armed: first.held || seen.armed, waiting: seen.waiting, look: [] }
  if (first.held || seen.idle || !(await claimLease($, 'cloud-watch', root, first.at))) return nothing
  const again = await fileWatches($, root)
  if (!again || again.held || again.at !== first.at) return nothing
  // Relu après la prise : une entrée qu'une version d'avant vient d'écrire redevient la sienne.
  const plan = watchPlan(root, again.cards, await storedWatches($), now)
  const claimed = new Set(plan.due.map(w => w.key))
  const cards = plan.cards.map(w => (claimed.has(w.key) ? { ...w, checkedAt: now } : w))
  if (plan.idle || !(await claimHolds($, 'cloud-watch', root, now, first.at, again.torn))) return nothing
  if (!(await stateWrite($, 'cloud-watch', root, { at: now, cartes: cards }))) return nothing
  // Un store en panne garde ses entrées, que la minute suivante retire : le regard pris se fait quand même.
  await dropStoredWatches($, plan.out).catch(() => undefined)
  return { armed: plan.armed, waiting: plan.waiting, look: cards.filter(w => claimed.has(w.key)) }
}

/** Retire des cartes du store sans toucher aux autres ; la dernière retirée, la clé part ; rien à retirer, rien d'écrit. */
async function dropStoredWatches($: EngineInterface, keys: ReadonlySet<string>): Promise<void> {
  const all = await storedWatches($)
  const left = all.filter(w => !keys.has(w.key))
  if (left.length === all.length) return
  if (left.length === 0) await storeDelete($, CLOUD_WATCH_KEY)
  else await storeSet($, CLOUD_WATCH_KEY, left as unknown as StoreValue)
}

/**
 * Retire des cartes (ligne prise, plus à prendre), l'état relu juste avant : une carte posée entre-temps ne se perd pas.
 * Rend le nombre de cartes qui restent (du projet ; sans HOME, de la liste entière, comme avant ; fichier abîmé récent :
 * au moins une, la garde reste armée).
 */
export async function dropWatches($: EngineInterface, root: string, keys: ReadonlySet<string>): Promise<number> {
  const own = await fileWatches($, root)
  if (!own) {
    const left = (await storedWatches($)).filter(w => !keys.has(w.key))
    await storeSet($, CLOUD_WATCH_KEY, left as unknown as StoreValue)
    return left.length
  }
  const cards = own.cards.filter(w => !keys.has(w.key))
  if (!own.held && cards.length < own.cards.length) await stateWrite($, 'cloud-watch', root, { at: own.at, cartes: cards })
  await dropStoredWatches($, keys)
  return own.held ? 1 : cards.length
}

/**
 * Une carte retirée ne se guette plus : ni « Départ cloud muet », ni départ au Mac (`moveUnclicked`). « Not withdrawn » (la
 * carte est déjà partie) n'est pas un retrait. La carte du ▶ n'a pas noté son identifiant : sa clé vient de `pendingCards`.
 */
export async function unwatchWithdrawn($: EngineInterface, proposal: unknown, ran: ToolCallResult, key?: string): Promise<void> {
  if (typeof proposal !== 'string' || ran.deny !== undefined || ran.isError || /not withdrawn/i.test(ran.text ?? '')) return
  try {
    const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
    if (!source) return
    const root = source.root ?? source.dir
    const posted = key ?? [...pendingCards].find(([, card]) => card.proposal === proposal)?.[0]
    const cards = [...((await fileWatches($, root))?.cards ?? []), ...(await storedWatches($))]
    const keys = new Set(cards.filter(w => w.proposal === proposal || (w.key === posted && w.proposal === undefined)).map(w => w.key))
    if (keys.size > 0) await dropWatches($, root, keys)
  } catch {
    // store en panne : la carte reste guettée, et l'outil a répondu
  }
}

/** La prise de la ligne guettée ; vrai quand la garde s'arrête (prise, déjà prise, plus à prendre). */
async function takeWatchedLine($: EngineInterface, source: Source, w: CloudWatch): Promise<boolean> {
  return (await takeWatchedLines($, source, [w])).has(w.key)
}

/**
 * RM-443 : les lignes guettées dont la branche a paru se prennent en une écriture (un pull, un commit, un push). Une
 * ligne qui refuse reste guettée sans retenir les autres. Rend les clés dont la garde s'arrête.
 */
async function takeWatchedLines($: EngineInterface, source: Source, watches: readonly CloudWatch[]): Promise<Set<string>> {
  const done = new Set<string>()
  if (watches.length === 0) return done
  const { open } = files(source)
  const read = await $.fs.read(open)
  const wanted: CloudWatch[] = []
  const refuse = (w: CloudWatch, refused: string) => markWatches($, w.root, new Set([w.key]), { refused })
  const free: CloudWatch[] = []
  for (const w of watches) {
    if (w.refused !== undefined) continue
    if (lineVerdict(read, w.id, w.branch, w.resume) === 'take') {
      free.push(w)
      continue
    }
    // Close, absente ou déjà prise : la garde s'arrête. Tenue par un autre : celui qui a lancé l'apprend (RM-896).
    const claim = takeCloudLine(read, w.id, w.branch, '', source.prefix)
    if (!('error' in claim) || !/déjà (?:tenue|partie)/.test(claim.error) || !(await refuse(w, claim.error))) done.add(w.key)
  }
  // RM-896 : la prise d'abord. Un autre la tient : dit à celui qui a lancé ; GitHub muet : la carte reste guettée.
  const fresh = new Set<string>()
  await Promise.all(
    free.map(async w => {
      // RM-897 : le lancement est la session qui a posé la carte, pas celle du panneau qui se trouve prendre.
      const prise = await askPrise($, source, ['prendre', w.id, '--branche', w.branch, '--lieu', 'cloud', '--sans-ligne', ...(w.session ? ['--par', w.session] : []), ...(w.prise ? ['--reprendre', w.prise] : [])])
      if (prise.got === 'mine') wanted.push(w)
      if (prise.got === 'mine' && prise.fresh) fresh.add(w.key)
      if (prise.got === 'other') await refuse(w, prise.said)
    }),
  )
  if (wanted.length === 0) return done
  const settled: CloudWatch[] = []
  const taken: CloudWatch[] = []
  const lost: CloudWatch[] = []
  const name = (w: CloudWatch) => taskLabel(w.id, source.prefix)
  const message = () => {
    const [first, ...rest] = taken.length > 0 ? taken : wanted
    return rest.length === 0 ? `roadmap: take ${first!.branch.replace(/^feat\//, '')} (${name(first!)}, cloud)` : `roadmap: take ${[first!, ...rest].map(name).join(', ')} (cloud)`
  }
  const wrote = await writeRoadmapFiles($, source, ['ROADMAP.md'], message, async (text): Promise<Written> => {
    const today = todayOf(await $.clock.now())
    let next = text
    // Recalculé à chaque essai de la porte.
    settled.length = taken.length = lost.length = 0
    for (const w of wanted) {
      // Relue à chaque essai : Maestro, ou un autre panneau, est peut-être passé entre-temps.
      const verdict = lineVerdict(next, w.id, w.branch, w.resume)
      if (verdict !== 'take') {
        settled.push(w)
        if (verdict === 'gone') lost.push(w)
        continue
      }
      const again = takeCloudLine(next, w.id, w.branch, today, source.prefix)
      if ('error' in again) continue
      next = again.text
      settled.push(w)
      taken.push(w)
    }
    return next === text ? {} : { 'ROADMAP.md': next }
  })
  if ('error' in wrote) {
    // RM-897 : sans session, pas de `--par` : au prochain essai la prise neuve refuserait sa propre carte. Elle se rend.
    for (const w of wanted) if (fresh.has(w.key) && !w.session) await askPrise($, source, ['enlever', w.id, '--branche', w.branch])
    return done
  }
  for (const w of settled) done.add(w.key)
  // Close ou prise par un autre pendant l'échange : la prise qui vient de se poser se rend.
  for (const w of lost) if (fresh.has(w.key)) await askPrise($, source, ['enlever', w.id, '--branche', w.branch])
  return done
}

// --- Maestro réveillé par le cloud (#496) ---------------------------------------------------------------------------
// L'app réveille Maestro quand une session du Mac finit un tour, jamais pour une session cloud, qui ne lui parle que par
// les commentaires de sa PR (essai #503). Le panneau de la session Maestro lit, une fois par minute au plus et toutes
// sessions confondues (état `cloud-wake`, par projet), les PR ouvertes des lignes `lieu:cloud`, par un seul `gh` ;
// le dernier commentaire de l'auteur qui dit « prête à fusionner », « bloquée » ou « attend une réponse » dépose un
// message dans la boîte d'envoi, que le dessin du panneau vide (un hook, comme `launchOutbox`, #140). Le message vient
// du plugin, pas d'un clic : il part sans `asUser`, et le moteur l'encadre comme tel.
// #621 : Maestro relit aussi les PR toutes les 10 minutes au plus, même derrière un gardien qui lit, pour redire les
// « prêtes à fusionner » qui attendent (`cloudReminders`) ; il n'écrit alors rien dans `cloud-wake`, le gardien garde
// ses réveils. La trace de ce rappel vit en mémoire de la session, jamais au store.

let cloudWakeNextAt = 0
/** #621 : l'instant (horloge du moteur) de la dernière lecture du rappel ; 0 avant la première depuis le chargement. */
let remindLookAt = 0
/** RM-871 (F184) : la dernière lecture dont le rappel a été remis, ou qui n'avait rien à dire : les paliers se comptent d'elle. */
let remindReadAt = 0
/** #621 : l'instant du premier passage de `checkCloudWake` dans ce chargement : le premier rappel attend 10 min depuis lui. */
let remindLoadedAt = 0
/** #621 : les PR prêtes et rattachées à la dernière lecture du rappel : une prête qui n'y était pas se redit tout de suite. */
let remindKnown: Set<string> | undefined
let cloudWaking = false
/** Les marques Maestro, relues au plus une fois par minute (temps réel) : la minuterie de 3 s ne lit pas le store. */
let cloudWakeMarks: { at: number; ids: Record<string, number> } | undefined
/** Le message de réveil en attente d'envoi, avec son rappel « une fois remis » (#721). */
type Wake = { text: string; onSent?: () => Promise<void> | void; again?: () => Promise<Wake | undefined> }
let wakeOutbox: Wake | undefined
/** #759 : un envoi de réveil est parti et n'est ni accepté ni refusé : la boîte ne reçoit rien d'autre d'ici là. */
let wakeInFlight = false

/**
 * Envoie le réveil en attente, une seule fois : depuis le dessin du panneau, ou le secours. #721 : le rappel `onSent`
 * (qui marque les PR vues) ne part qu'une fois `$.prompt.submit` résolu ; un envoi refusé ne marque rien, la PR revient.
 */
export function sendWake($: EngineInterface, text?: string): void {
  if (wakeOutbox === undefined || (text !== undefined && wakeOutbox.text !== text)) return
  const out = wakeOutbox
  wakeOutbox = undefined
  // #759 : l'app retient l'envoi d'une session occupée (formulaire, tour en cours) sans l'accepter ni le refuser ; tant
  // que la promesse est en suspens, aucun autre réveil ne part chez cette session (`wakeInFlight`).
  wakeInFlight = true
  const off = (): void => {
    wakeInFlight = false
  }
  const submit = (send: Wake): Promise<void> =>
    $.prompt.submit({ text: send.text }).then(async () => {
      off()
      try {
        await send.onSent?.()
      } catch {
        // marque non écrite : la PR revient à la minute suivante
      }
    })
  // RM-443 : un message qui se relit (`again`) part avec ce qui vaut encore, ou pas du tout ; en panne, tel quel.
  if (!out.again) void submit(out).catch(off)
  else void out.again().catch(() => out).then(send => (send ? submit(send) : off())).catch(off)
}

function queueWake($: EngineInterface, text: string, onSent?: Wake['onSent'], again?: Wake['again']): void {
  wakeOutbox = { text, onSent, again }
  try {
    $.clock.after(LAUNCH_FALLBACK_MS, () => sendWake($, text))
  } catch {
    // horloge refusée : le prochain dessin du panneau l'envoie seul
  }
}

// --- Le message perdu d'une session en pause (#675) -----------------------------------------------------------------
// L'envoi classé « undelivered » se note au store sous l'identifiant de l'envoyeur (`noteLostMail`, depuis le hook de
// l'outil d'envoi) ; la minuterie de l'envoyeur regarde le transcript du destinataire toutes les 30 s
// (`checkLostMail`) : la trace trouvée, le suivi tombe ; sans trace, la session revenue à la vie et au repos, le
// message lui est renvoyé une fois, et l'envoyeur l'apprend par un réveil ; sans trace ensuite, perdu, il l'apprend
// aussi. Une session elle-même mise en pause garde son suivi : il est au store.

let lostMail: LostMail[] | undefined
let lostMailNextAt = 0
// #617 : Maestro et le gardien s'épinglent seuls, pour que l'app ne les archive pas (PR fermée, deux jours de repos).
let pinState: PinState = { settled: false, tries: 0, at: 0 }
let pinRunning = false
let pinAsked = false
/** La dernière fois que le rôle a été cherché sans en trouver : la liste des sessions ne se relit pas à chaque pas. */
let pinRoleAt: number | undefined
/** Le dernier tour de `lotsTaskHere` (#774) : titre, heure, réponse. */
let lotsCheck: { title: string; at: number; yes: boolean } | undefined

/** Le rôle qui garde cette session ouverte : gardien, ou Maestro (titre ou marque, et sa famille). Rien pour une tâche. */
export async function coordinatorRole($: EngineInterface): Promise<'maestro' | 'gardien' | undefined> {
  try {
    if (await isGardienHere($)) return 'gardien'
    const own = await readOwnSession($)
    const marks = await loadMaestros($)
    const named = isMaestroSession(own.title) || (own.id !== undefined && marks[own.id] !== undefined)
    return named && (await ownIsMaestro($, own)) ? 'maestro' : undefined
  } catch {
    return undefined
  }
}

/**
 * Cette session porte-t-elle une tâche à lots ouverte (#774) ? Le titre « #N · … » nomme une ligne ouverte qui porte
 * `lots:`. La roadmap vient de `loadParsed` (gardée par sa date et sa taille) : aucune relecture au pas de 3 s ; sans
 * numéro dans le titre, aucun appel. Toute lecture en échec : non.
 */
async function lotsTaskHere($: EngineInterface, title: string | undefined): Promise<boolean> {
  try {
    if (typeof title !== 'string' || sessionTitleId(title) === undefined) return false
    // La source se cherche (config, dossier) : une réponse « non » se garde une minute, pas un appel de plus à chaque pas.
    const now = await $.clock.now()
    if (lotsCheck !== undefined && lotsCheck.title === title && now >= lotsCheck.at && now - lotsCheck.at < 60_000) return lotsCheck.yes
    const source = await sourceNow($)
    const yes = source ? pinsLotsTask(title, await loadParsed($, files(source).open, 'ROADMAP.md')) : false
    lotsCheck = { title, at: now, yes }
    return yes
  } catch {
    return false
  }
}

/**
 * Épingle cette session si elle coordonne (#617) : un `get_session` « self » (déjà épinglée : réglé), sinon `set_pinned`.
 * Trois essais à une minute ; refusé trois fois, `pinAsk` le demande à Claude. Sans titre qui dise un coordinateur,
 * aucun appel d'outil : le pas de 3 s reste léger.
 */
async function pinCoordinator($: EngineInterface): Promise<void> {
  if (pinRunning || pinState.settled || pinState.tries >= PIN_MAX_TRIES) return
  // La fiche se lit une fois (gardée ensuite) : un Maestro dont le panneau ne s'est pas encore dessiné est épinglé quand même.
  const own = ownSession ?? (await readOwnSession($))
  if (!own.id) return
  // #774 : une session de tâche à lots s'épingle aussi, sans chercher de rôle de coordinateur.
  const named = isGardienSession(own.title) || (await isMaestroHere($))
  const lotsTask = !named && (await lotsTaskHere($, own.title))
  if (!named && !lotsTask) return
  pinRunning = true
  try {
    const now = await $.clock.now()
    if (!pinDue(pinState, now)) return
    if (pinRoleAt !== undefined && now >= pinRoleAt && now - pinRoleAt < 60_000) return
    if (!lotsTask && (await coordinatorRole($)) === undefined) {
      pinRoleAt = now
      return
    }
    pinRoleAt = undefined
    let ok = false
    try {
      toolCalls++
      const fiche = await $.tool.call({ tool: GET_SESSION_TOOL, session_id: 'self' } as never)
      if (fiche.deny === undefined && !fiche.isError && pinnedIn(fiche.text ?? '')) {
        pinState = { ...pinState, settled: true, at: now }
        return
      }
      toolCalls++
      const ran = await $.tool.call({ tool: SET_PINNED_TOOL, session_id: 'self', pinned: true } as never)
      ok = ran.deny === undefined && !ran.isError
      // RM-871 : son épingle à lui se note, pour partir au dernier lot ; une session déjà épinglée l'est par la personne.
      if (ok && lotsTask) await noteLotsPin($, own.id, own.title, now)
    } catch {
      // outil absent ou module rechargé : un essai de plus
    }
    pinState = pinAfter(pinState, ok, now)
  } catch {
    // horloge illisible : le pas suivant reprend
  } finally {
    pinRunning = false
  }
}

/** L'épingle que le plugin a posée sur cette session (RM-871) : `null`, aucune au store ; relue une fois. */
let ownLotsPin: LotsPin | null | undefined
let lotsPinAt: number | undefined
/** La task à lots de cette session est close : à dire au message suivant, une fois. */
let lotsOverRef: string | undefined

async function noteLotsPin($: EngineInterface, sessionId: string, title: string | undefined, at: number): Promise<void> {
  const id = typeof title === 'string' ? sessionTitleId(title) : undefined
  const source = await sourceNow($).catch(() => undefined)
  if (id === undefined || !source) return
  ownLotsPin = { id, dir: source.dir, at }
  await storeSet($, lotsPinKey(sessionId), ownLotsPin).catch(() => undefined)
}

/**
 * Retire l'épingle que le plugin a posée sur une session de task à lots (RM-871) quand sa ligne n'est plus ouverte dans
 * la roadmap de ce projet. Jamais une épingle non notée : c'est celle de la personne. Rend vrai si elle est partie.
 */
async function dropLotsPin($: EngineInterface, sessionId: string): Promise<boolean> {
  try {
    const pin = readLotsPin(await storeGet($, lotsPinKey(sessionId)))
    if (pin === undefined || pin.off) return false
    const source = await sourceNow($)
    if (!source || source.dir !== pin.dir) return false
    if (!lotsPinOver(pin.id, await loadParsed($, files(source).open, 'ROADMAP.md'))) return false
    if (!(await setPinned($, sessionId, false))) return false
    await storeSet($, lotsPinKey(sessionId), { ...pin, off: true })
    return true
  } catch {
    return false
  }
}

/**
 * La session d'une task à lots, une fois par minute (RM-871) : sa ligne close, son épingle part (sauf si Maestro ou le
 * gardien l'a déjà retirée), et le message suivant le lui dit. Sans épingle notée, une seule lecture du store.
 */
export async function releaseLotsPin($: EngineInterface, force = false): Promise<void> {
  try {
    const own = ownSession ?? (await readOwnSession($))
    // Seule une session « #N · … » porte cette épingle (`noteLotsPin`) : les autres, Maestro compris, ne lisent rien.
    if (!own.id || ownLotsPin === null || sessionTitleId(own.title) === undefined) return
    const now = await $.clock.now()
    // Le premier pas attend sa minute : l'ouverture du panneau ne lit pas le store pour cela (budget de `budget-fond`).
    const first = lotsPinAt === undefined
    if (!force && lotsPinAt !== undefined && now >= lotsPinAt && now - lotsPinAt < 60_000) return
    lotsPinAt = now
    if (first && !force) return
    const pin = readLotsPin(await storeGet($, lotsPinKey(own.id)))
    if (pin === undefined) {
      ownLotsPin = null
      return
    }
    if (!pin.off && !(await dropLotsPin($, own.id))) return
    lotsOverRef = taskLabel(pin.id, (await sourceNow($))?.prefix)
    ownLotsPin = null
    await storeDelete($, lotsPinKey(own.id)).catch(() => undefined)
  } catch {
    // horloge, store ou fiche illisible : le pas suivant reprend
  }
}

/** Ce que la session d'une task à lots close apprend, une fois (RM-871, F316). */
export async function lotsOver($: EngineInterface): Promise<string | undefined> {
  // La minuterie n'a pas encore lu sa fiche : elle dira au message d'après ; un message ne relit jamais la fiche (#392).
  if (ownSession === null) return undefined
  await releaseLotsPin($, true)
  if (lotsOverRef === undefined) return undefined
  const text = lotsOverText(lotsOverRef)
  lotsOverRef = undefined
  return text
}

/** Avant `archive_session` sur une session (RM-871) : l'épingle posée par le plugin part si sa task est close. */
export async function unpinLotsSession($: EngineInterface, target: unknown): Promise<void> {
  if (typeof target !== 'string') return
  const id = target === 'self' ? (ownSession ?? (await readOwnSession($).catch(() => undefined)))?.id : target
  if (id) await dropLotsPin($, id)
}

/** La personne a parlé d'archivage dans ce tour (#617) : écrit par `turn.start`, lu par le crochet d'`archive_session`. */
export let archiveOrdered = false
/** Écrit `archiveOrdered` depuis un autre module : un import ne s'écrit pas (#646). */
export function setArchiveOrdered(v: typeof archiveOrdered): typeof archiveOrdered {
  return (archiveOrdered = v)
}
/** Dit si le texte d'un tour est une demande d'archivage de la personne (#617). */
export function orderedArchive(text: unknown): boolean {
  return archiveOrder(typeof text === 'string' ? text : undefined)
}

/** Cette session est-elle épinglée ? Fiche relue sans garde ; refusée ou illisible : non (#617). */
async function ownPinned($: EngineInterface): Promise<boolean> {
  try {
    const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: 'self' })
    return ran !== LATE_SESSION_CALL && ran.deny === undefined && !ran.isError && pinnedIn(ran.text ?? '')
  } catch {
    return false
  }
}

/** Ce qui garde cette session ouverte : Maestro, gardien, ou une épingle de la personne (#617). */
export async function stayRole($: EngineInterface): Promise<StayRole | undefined> {
  return (await coordinatorRole($)) ?? ((await ownPinned($)) ? 'epinglee' : undefined)
}

/** La boîte « Archiver cette session ? » d'une session qui reste ouverte : refusée, la question ne se pose plus (#617). */
export async function stayAsk($: EngineInterface, ask: unknown): Promise<string | undefined> {
  if (typeof ask !== 'string' || !/archiver cette session/i.test(ask)) return undefined
  // RM-871 : l'épingle du plugin part d'abord ; elle passait pour celle de la personne.
  await releaseLotsPin($, true)
  const role = await stayRole($)
  return role === undefined ? undefined : stayRefusal(role)
}

/** Ce que `archive_session` change dans les épingles : la cible est ce coordinateur ou son gardien, ceux dont l'épingle est retirée, et le gardien qui se ferme. */
export type ArchivePlan = { coordinator?: true; unpinned: string[]; gardienClosed?: { maestro: string; gardien: string } }

export async function setPinned($: EngineInterface, id: string, pinned: boolean): Promise<boolean> {
  try {
    toolCalls++
    const ran = await $.tool.call({ tool: SET_PINNED_TOOL, session_id: id, pinned } as never)
    return ran.deny === undefined && !ran.isError
  } catch {
    return false
  }
}

/**
 * La personne a demandé l'archivage et le modèle appelle `archive_session` (#617) : retire l'épingle de cette session
 * quand elle coordonne et que la cible est elle, et celle de son gardien ouvert quand elle est Maestro ; ou celle du
 * gardien visé par Maestro. Jamais celle d'une session de tâche. Ne lève pas.
 */
export async function unpinForArchive($: EngineInterface, target: unknown): Promise<ArchivePlan> {
  const plan: ArchivePlan = { unpinned: [] }
  try {
    if (typeof target !== 'string') return plan
    const role = await coordinatorRole($)
    if (role === undefined) return plan
    const own = await readOwnSession($)
    if (!own.id) return plan
    const self = target === 'self' || target === own.id
    const candidates: string[] = []
    if (self && (await ownPinned($))) candidates.push(own.id)
    let gardienId: string | undefined
    if (role === 'maestro') {
      const listed = await sessionCall($, { tool: LIST_SESSIONS_TOOL, limit: LIST_LIMIT })
      const rows: unknown = listed.deny === undefined && !listed.isError ? JSON.parse(listed.text ?? '[]') : []
      gardienId = Array.isArray(rows) ? gardienOf(rows, own.id) : undefined
      const row = Array.isArray(rows) ? rows.find(r => (r as { sessionId?: unknown } | null)?.sessionId === gardienId) : undefined
      if (gardienId !== undefined && (self || target === gardienId) && (row as { pinned?: unknown } | undefined)?.pinned === true) candidates.push(gardienId)
    }
    if (self || (gardienId !== undefined && target === gardienId)) plan.coordinator = true
    for (const id of candidates) if (await setPinned($, id, false)) plan.unpinned.push(id)
    if (role === 'maestro' && gardienId !== undefined && target === gardienId) plan.gardienClosed = { maestro: own.id, gardien: gardienId }
    if (role === 'gardien' && self && typeof own.parent === 'string') plan.gardienClosed = { maestro: own.parent, gardien: own.id }
  } catch {
    // liste ou fiche illisible : rien n'est retiré, l'app refusera l'archivage d'une épinglée
  }
  return plan
}

/**
 * L'archivage a été refusé (#617) : les épingles retirées reviennent, la fermeture gardée s'efface. Rien retiré, le refus
 * parle d'épingle et la cible est le coordinateur ou son gardien : le geste à faire. Jamais pour une session de tâche,
 * dont l'épingle est celle de la personne.
 */
export async function repinAfterRefusal($: EngineInterface, plan: ArchivePlan, target: unknown, refusal: string): Promise<string | undefined> {
  for (const id of plan.unpinned) await setPinned($, id, true)
  if (plan.gardienClosed) await storeDelete($, `gardien-closed:${plan.gardienClosed.maestro}`).catch(() => undefined)
  if (!plan.coordinator || plan.unpinned.length > 0 || !/pinned|épingl/i.test(refusal)) return undefined
  return unpinHint(typeof target === 'string' && target !== 'self' ? target : ((await readOwnSession($)).id ?? 'self'))
}

/** Un gardien archivé sur demande : Maestro ne le rouvre pas (#617). Gardé avant l'archivage, qui arrête la session qui se ferme. */
export async function noteGardienClosed($: EngineInterface, plan: ArchivePlan): Promise<void> {
  if (plan.gardienClosed) await storeSet($, `gardien-closed:${plan.gardienClosed.maestro}`, plan.gardienClosed.gardien).catch(() => undefined)
}

/** La demande à Claude d'épingler cette session, une fois, quand les essais du plugin sont épuisés sans succès (#617). */
export function pinAsk(): string | undefined {
  if (pinAsked || pinState.settled || pinState.tries < PIN_MAX_TRIES) return undefined
  pinAsked = true
  return pinAskText()
}

let lostMailBusy = false
/** Les transcripts déjà lus sans trace, par chemin : leur date, pour ne pas relire un fichier qui n'a pas bougé. */
const lostMailSeen = new Map<string, number>()

/** L'identifiant de cette session, gardé par la fiche lue ou relu tel quel (la fiche bornée peut revenir en retard). */
let lostMailOwner: string | undefined

function lostMailKey(): string | undefined {
  const id = lostMailOwner ?? ownSession?.id
  return id ? `${LOST_MAIL_KEY}:${id}` : undefined
}

async function loadLostMail($: EngineInterface): Promise<LostMail[]> {
  if (lostMail !== undefined) return lostMail
  const key = lostMailKey()
  if (key === undefined) return []
  const kept = await storeGet($, key).catch(() => undefined)
  lostMail = Array.isArray(kept) ? (kept as LostMail[]).filter(m => typeof m?.to === 'string' && typeof m?.messageId === 'string') : []
  return lostMail
}

async function saveLostMail($: EngineInterface, mails: LostMail[]): Promise<void> {
  lostMail = mails
  const key = lostMailKey()
  if (key === undefined) return
  await (mails.length === 0 ? storeDelete($, key) : storeSet($, key, mails as never)).catch(() => undefined)
}

/**
 * L'outil d'envoi a répondu « undelivered » ou « unconfirmed » : le message se suit ; rend la note jointe à la réponse.
 * `to` : le destinataire, pour un envoi du panneau dont la réponse ne le nommerait pas (#718).
 */
export async function noteLostMail($: EngineInterface, resultText: string, body: string, to?: string, carried?: LostMail['carried']): Promise<string | undefined> {
  const sent = undeliveredSend(resultText, to)
  if (!sent) return undefined
  // Le suivi vit sous l'identifiant de l'envoyeur : la fiche gardée, sinon relue sans borne de temps.
  if (!lostMailOwner) {
    lostMailOwner = (await readOwnSession($, !ownSession?.id)).id
    if (!lostMailOwner) {
      const ran = await $.tool.call({ tool: GET_SESSION_TOOL, session_id: 'self' })
      lostMailOwner = ran.deny === undefined && !ran.isError ? sessionIdIn(ran.text ?? '') : undefined
    }
  }
  const mail: LostMail = {
    ...sent,
    ...(lostMailOwner ? { from: lostMailOwner } : {}),
    title: undeliveredTitle(resultText, sent.to),
    body,
    sentAt: await $.clock.now(),
    ...(carried !== undefined ? { carried } : {}),
  }
  const mails = (await loadLostMail($)).filter(m => m.messageId !== mail.messageId)
  await saveLostMail($, [...mails, mail])
  lostMailNextAt = 0
  return lostMailText('track', mail)
}

/**
 * Un envoi du Mac vers une session cloud (#720) : sa PR ouverte, lue dans les PR du projet déjà gardées 60 s
 * (`readCloudPrs`), et le dépôt où la commenter. Inconnue (pas de roadmap, pas de `gh`, PR pas encore ouverte) : rien,
 * et le message part avec un rappel. Jamais d'exception.
 */
export async function cloudMailRoute($: EngineInterface, session: string): Promise<{ pr: number; repo: string } | undefined> {
  try {
    const source = await sourceNow($)
    if (!source) return undefined
    const root = source.root ?? source.dir
    const settings = projectSettings(source)
    const hit = cloudMailHit(await readCloudPrs($, root, settings), session)
    if (hit === undefined) return undefined
    const repo = hit.repo ?? (await cloudRepoOf($, root, settings.depot))
    return repo === undefined ? undefined : { pr: hit.pr, repo }
  } catch {
    return undefined
  }
}

/**
 * Les lignes « peer » d'un journal, par `grep` : un journal de 125 Mo ne se lit pas en entier par `$.fs.read`, et les seules lignes utiles
 * valent mieux que sa fin, qu'un gros travail après le message dépasserait. `whole` faux : sortie coupée par le moteur.
 * Un Maestro peut en porter plus que la coupe (3,6 Mo vus) : elles se relisent alors par leur seul envoyeur `from`.
 * Lecture en panne : `undefined`. Une minute : un journal d'un gigaoctet demande onze secondes.
 */
async function peerLinesOf($: EngineInterface, path: string, from?: string): Promise<{ text: string; whole: boolean } | undefined> {
  const grep = (...args: string[]) => $.process.run(['grep', '-F', ...args, path], { timeoutMs: 60_000 }).catch(() => undefined)
  let run = await grep('"peer"')
  if (run?.exitCode === 0 && run.isStdoutTruncated && from) {
    const bare = from.replace(/^(?:local|session)_/, '')
    run = await grep(...['local_', 'session_', ''].flatMap(p => ['-e', `"from":"${p}${bare}"`]))
  }
  if (run?.exitCode === 1) return { text: '', whole: true }
  return run?.exitCode === 0 ? { text: run.stdout, whole: !run.isStdoutTruncated } : undefined
}

/** Ce que montre le destinataire : sa fiche (dossier, tour en cours) et ses transcripts depuis l'envoi ; `undefined` : lecture en panne. */
async function probeLostMail($: EngineInterface, mail: LostMail, home: string): Promise<LostMailProbe | undefined> {
  const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: mail.to })
  if (ran.deny !== undefined || ran.isError) return undefined
  let fiche: { cwd?: unknown; isRunning?: unknown; isArchived?: unknown }
  try {
    fiche = JSON.parse(ran.text ?? '{}') as typeof fiche
  } catch {
    return undefined
  }
  if (typeof fiche.cwd !== 'string' || fiche.cwd === '' || home === '') return undefined
  const dir = transcriptDirOf(home, fiche.cwd)
  // Un dossier vraiment absent ne porte aucune trace ; un dossier présent qui ne se liste pas est une panne.
  const entries = await $.fs.list(dir).catch(async () => ((await $.fs.exists(dir).catch(() => true)) ? undefined : []))
  if (!entries) return undefined
  let traced = false
  let wroteSince = false
  let unread = false
  for (const entry of entries) {
    if (entry.kind === 'dir' || !entry.name.endsWith('.jsonl')) continue
    const path = `${dir}/${entry.name}`
    const st = await $.fs.stat(path).catch(() => undefined)
    if (!st) {
      unread = true
      continue
    }
    if (st.mtimeMs < mail.sentAt - 60_000) continue
    if (st.mtimeMs > mail.sentAt) wroteSince = true
    const seenKey = `${mail.messageId}|${mail.resentAt ?? ''}|${path}`
    if (lostMailSeen.get(seenKey) === st.mtimeMs) continue
    // Une lecture en panne ne dit rien : ni absence, ni date gardée ; la vérification suivante relit.
    const read = await peerLinesOf($, path, mail.from)
    if (read && transcriptHasMail(read.text, mail)) {
      traced = true
      break
    }
    if (read?.whole) lostMailSeen.set(seenKey, st.mtimeMs)
    else unread = true
  }
  if (!traced && unread) return undefined
  return { traced, running: fiche.isRunning === true, wroteSince }
}

// --- Les baux des réveils (RM-817) ------------------------------------------------------------------------------------
// `cloud-wake` et `mission-wake` vivent dans leurs fichiers ; une version d'avant ne lit et n'écrit que le store, à la
// clé du même nom (`{ [racine]: état }`). Dans le doute, une session ne prend pas : un réveil en retard vaut mieux que deux.

type LeaseKind = 'cloud-wake' | 'mission-wake' | 'stall-watch' | 'livraison'
/** Un bail lu : son fichier (`path` absent sans HOME) et l'entrée du projet au store ; pris, l'heure de la prise. */
export type LeaseRead = { path?: string; file: StateRead; fileAgeMs?: number; entry: unknown; takenAt?: number }

const LEASE_KEYS = { 'cloud-wake': CLOUD_WAKE_KEY, 'mission-wake': MISSION_WAKE_KEY, 'stall-watch': 'stall-watch', livraison: 'livraison' } as const
const LEASE_MARKS = { 'cloud-wake': 'seen', 'mission-wake': 'missions', 'stall-watch': 'told', livraison: 'sent' } as const
/** Au-delà de ce délai depuis sa prise, une session ne l'écrit plus : figée (veille du Mac), une autre a pu reprendre. */
const CLAIM_HOLD_MS = 60_000
/** L'instant du premier essai de prise, par sorte et projet, dans ce chargement. */
const leaseTriedAt = new Map<string, number>()
const asMap = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {})

/** L'état d'un projet vu du fichier et du store, sous la forme `{ [racine]: état }` que lisent `wakeStateOf` et `missionWakeStateOf`. */
function leaseMap(kind: LeaseKind, root: string, read: LeaseRead): Record<string, unknown> {
  return { [root]: leaseState(LEASE_MARKS[kind], read.file, read.entry) }
}

/** Un fichier qui existe mais ne se lit pas est abîmé, pas absent : seul un fichier vraiment absent l'est. */
export async function leaseRead($: EngineInterface, kind: LeaseKind, root: string): Promise<LeaseRead> {
  const path = await stateFile($, kind, root)
  // `stall-watch` (RM-857) et `livraison` (RM-881) sont nés au fichier : aucune version d'avant ne les a écrits au store,
  // qui ne sert que sans HOME.
  const stored = path && (kind === 'stall-watch' || kind === 'livraison') ? undefined : storeGet($, LEASE_KEYS[kind])
  if (!path) return { file: { state: 'absent' }, entry: asMap(await stored?.catch(() => undefined))[root] }
  // Avec HOME, un store en panne lève : sans lui, rien ne dit qu'une version d'avant se tait.
  const entry = stored && asMap(await stored)[root]
  return { path, ...(await leaseFile($, kind, root, path)), entry }
}

/** Le fichier d'un bail, et son âge quand il est abîmé. */
async function leaseFile($: EngineInterface, kind: StateKind, root: string, path: string): Promise<{ file: StateRead; fileAgeMs?: number }> {
  let file = await stateRead($, kind, root)
  if (file.state === 'absent' && (await $.fs.exists(path).catch(() => true))) file = { state: 'broken' }
  if (file.state !== 'broken') return { file }
  const now = await $.clock.now()
  const fileAgeMs = await $.fs.stat(path).then(st => now - st.mtimeMs, () => undefined)
  return { file, fileAgeMs }
}

/**
 * La prise : un dossier nommé d'après l'`at` lu, en trois commandes sans shell, les chemins en arguments entiers. `find`
 * retire d'abord les prises de ce bail de plus de 2 min (son échec, dossier absent compris, n'arrête rien) ; `mkdir -p`
 * crée le dossier de la sorte ; le dernier `mkdir`, sans `-p`, ne réussit que pour une session.
 */
export async function claimLease($: EngineInterface, kind: StateKind, root: string, at: number): Promise<boolean> {
  const path = await stateFile($, kind, root)
  if (!path) return false
  const base = path.replace(/\.json$/, '')
  const cut = base.lastIndexOf('/')
  const dir = base.slice(0, cut)
  try {
    await $.process.run(['find', dir, '-maxdepth', '1', '-type', 'd', '-name', `${base.slice(cut + 1)}.prise-*`, '-mmin', '+2', '-delete'], { timeoutMs: 5_000 })
  } catch {
    // les vieilles prises attendent la suivante
  }
  try {
    if ((await $.process.run(['mkdir', '-p', dir], { timeoutMs: 5_000 })).exitCode !== 0) return false
    return (await $.process.run(['mkdir', `${base}.${claimName(at)}`], { timeoutMs: 5_000 })).exitCode === 0
  } catch {
    return false
  }
}

/**
 * Prend le bail lu (`read`) : rend le bail relu après la prise, sinon undefined (tenu, déjà pris, ou changé entre-temps).
 * La prise reste en place : elle arrête qui avait lu le même `at`. Sans HOME, le store comme avant.
 */
export async function leaseTake($: EngineInterface, kind: LeaseKind, root: string, read: LeaseRead, now: number): Promise<LeaseRead | undefined> {
  if (!read.path) return read
  const key = `${kind}:${root}`
  let triedAt = leaseTriedAt.get(key)
  if (triedAt === undefined || triedAt > now) leaseTriedAt.set(key, (triedAt = now))
  // RM-881 : `livraison` n'a aucune version d'avant à laisser se taire, il se prend dès le premier essai.
  if (kind === 'livraison') triedAt = 0
  const atRead = (r: LeaseRead) => (r.file.state === 'ok' ? atOf(r.file.value) : 0)
  const open = (r: LeaseRead) => leaseView({ file: r.file, fileAgeMs: r.fileAgeMs, storedAt: atOf(r.entry), triedAt, now }) === 'open'
  if (!open(read)) return undefined
  // L'heure de la prise, et non `now` : une lecture de PR a pu s'intercaler depuis le début du pas.
  const takenAt = await $.clock.now()
  if (!(await claimLease($, kind, root, atRead(read)))) return undefined
  const again = await leaseRead($, kind, root)
  return atRead(again) === atRead(read) && atOf(again.entry) === atOf(read.entry) && open(again) ? { ...again, takenAt } : undefined
}

/**
 * La prise tient-elle encore, juste avant d'écrire ? Elle a `CLAIM_HOLD_MS` au plus, et le fichier a toujours son `at` :
 * ni repris par une autre, ni en cours d'écriture (`torn` : il était déjà abîmé à la prise).
 */
async function claimHolds($: EngineInterface, kind: StateKind, root: string, takenAt: number, at: number, torn: boolean): Promise<boolean> {
  if (Math.abs((await $.clock.now()) - takenAt) > CLAIM_HOLD_MS) return false
  const file = await stateRead($, kind, root)
  if (file.state === 'broken' && !torn) return false
  return (file.state === 'ok' ? atOf(file.value) : 0) === at
}

/** Écrit l'état du projet au store, sans toucher aux autres projets. */
async function leaseStore($: EngineInterface, kind: LeaseKind, root: string, value: unknown): Promise<void> {
  const all = asMap(await storeGet($, LEASE_KEYS[kind]))
  await storeSet($, LEASE_KEYS[kind], { ...all, [root]: value } as unknown as StoreValue)
}

/** Réécrit un bail tenu : au fichier, au store sans HOME. */
async function leaseWrite($: EngineInterface, kind: LeaseKind, root: string, value: unknown): Promise<boolean> {
  if (await stateFile($, kind, root)) return stateWrite($, kind, root, value)
  await leaseStore($, kind, root, value)
  return true
}

/**
 * L'écriture qui suit la prise : faux (prise qui ne tient plus, `claimHolds`, ou écriture refusée), rien n'est à faire.
 * Puis l'entrée du projet sort du store, pour que le relais d'une version d'avant ne lise plus rien pour lui.
 */
export async function leaseCommit($: EngineInterface, kind: LeaseKind, root: string, value: unknown, taken: LeaseRead): Promise<boolean> {
  if (taken.path) {
    const at = taken.file.state === 'ok' ? atOf(taken.file.value) : 0
    if (!(await claimHolds($, kind, root, taken.takenAt ?? 0, at, taken.file.state === 'broken'))) return false
  }
  if (!(await leaseWrite($, kind, root, value))) return false
  if (!taken.path || taken.entry === undefined) return true
  try {
    const all = asMap(await storeGet($, LEASE_KEYS[kind]))
    delete all[root]
    if (Object.keys(all).length === 0) await storeDelete($, LEASE_KEYS[kind])
    else await storeSet($, LEASE_KEYS[kind], all as unknown as StoreValue)
  } catch {
    // l'entrée reste : la prise suivante la retire
  }
  return true
}

/**
 * Sans bail (relais perdu, départ d'une mission) : l'état vit encore au store tant que le projet n'a pas de fichier et
 * que le store a une entrée ; ensuite au fichier. Faux : fichier abîmé (rien n'est écrasé) ou écriture refusée.
 */
async function leaseAmend($: EngineInterface, kind: LeaseKind, root: string, change: (map: Record<string, unknown>) => unknown): Promise<boolean> {
  const read = await leaseRead($, kind, root)
  const inStore = !read.path || (read.file.state === 'absent' && read.entry !== undefined)
  if (!inStore && read.file.state === 'broken') return false
  const next = change({ [root]: inStore ? read.entry : read.file.state === 'ok' ? read.file.value : undefined })
  if (!inStore) return stateWrite($, kind, root, next)
  await leaseStore($, kind, root, next)
  return true
}

/** Des PR vues de plus, en cours de tour : l'état relu (`fallback`, le sien, si le fichier ne se lit pas), la minute et le lecteur gardés. */
async function markSeen($: EngineInterface, root: string, marks: Record<string, string>, fallback: CloudWakeState): Promise<void> {
  const read = await leaseRead($, 'cloud-wake', root)
  const held = !read.path ? read.entry : read.file.state === 'ok' ? read.file.value : fallback
  const cur = wakeStateOf({ [root]: held }, root)
  await leaseWrite($, 'cloud-wake', root, { ...cur, seen: { ...cur.seen, ...marks } })
}

/**
 * Les projets à relayer, `{ [racine]: état }` : ceux du store et ceux des fichiers de `cloud-wake/` (la racine est leur
 * clé `cle` ; les dossiers de prise sont ignorés).
 */
async function relayCandidates($: EngineInterface): Promise<Record<string, unknown>> {
  const found = asMap(await storeGet($, CLOUD_WAKE_KEY))
  const home = await homeDir($)
  if (!home) return found
  const dir = `${stateRoot(home)}/cloud-wake`
  for (const file of await $.fs.list(dir).catch(() => [])) {
    if (file.kind !== 'file' || !file.name.endsWith('.json')) continue
    const text = await readOr($, `${dir}/${file.name}`)
    let root: unknown
    try {
      root = (JSON.parse(text ?? '') as { cle?: unknown } | null)?.cle
    } catch {
      continue // lu pendant son écriture : le passage suivant le reverra
    }
    if (typeof root !== 'string' || statePath(home, 'cloud-wake', root) !== `${dir}/${file.name}`) continue
    found[root] = leaseState('seen', parseState(text, root), found[root])
  }
  return found
}

/** Un relais perdu (#729) : ses PR redeviennent à lire et la prise se libère ; cette session ne le reprend pas elle-même. */
export async function reopenRelay($: EngineInterface, carried: { root: string; prs: string[] }, sentAt: number): Promise<boolean> {
  if (!(await leaseAmend($, 'cloud-wake', carried.root, map => relayReopen(wakeStateOf(map, carried.root), carried.prs, sentAt)))) return false
  relayNextAt = (await $.clock.now()) + RELAY_REFUSED_MS
  return true
}

/** Le prochain passage sur les relais orphelins, par projet : toutes les 10 min au plus, la liste des clés se relit. */
const orphansNextAt = new Map<string, number>()
const ORPHANS_EVERY_MS = 10 * 60_000

/**
 * #772 : les relais de ce projet qu'une session endormie ne suit plus (`orphanRelays`), repris par qui lit ses PR. `prs` :
 * à rouvrir dans ce qu'il a vu ; `drop` les retire du suivi, une fois ce vu écrit. Il ne lève jamais.
 */
async function takeOrphans($: EngineInterface, root: string, now: number): Promise<{ prs: string[]; drop: () => Promise<void> }> {
  const none = { prs: [], drop: async () => undefined }
  const next = orphansNextAt.get(root) ?? 0
  if (now < next && next - now <= ORPHANS_EVERY_MS) return none
  orphansNextAt.set(root, now + ORPHANS_EVERY_MS)
  try {
    const mine = lostMailKey()
    const found: { key: string; kept: LostMail[]; prs: string[] }[] = []
    for (const key of await $.store.keys()) {
      // Le sien se tranche par `checkLostMail`, qui le garde aussi en mémoire.
      if (!key.startsWith(`${LOST_MAIL_KEY}:`) || key === mine) continue
      const { kept, prs } = orphanRelays(await storeGet($, key), root, now)
      if (prs.length > 0) found.push({ key, kept, prs })
    }
    if (found.length === 0) return none
    return {
      prs: [...new Set(found.flatMap(f => f.prs))],
      drop: async () => {
        for (const f of found) await (f.kept.length === 0 ? storeDelete($, f.key) : storeSet($, f.key, f.kept as never)).catch(() => undefined)
      },
    }
  } catch {
    return none // le passage suivant reprend
  }
}

/** Un pas de la minuterie : les messages suivis de cette session, toutes les 30 s au plus (il ne lève jamais). */
async function checkLostMail($: EngineInterface): Promise<void> {
  if (lostMailBusy || lostMailKey() === undefined) return
  lostMailBusy = true
  try {
    const now = await $.clock.now()
    if (now < lostMailNextAt) return
    lostMailNextAt = now + LOST_MAIL_EVERY_MS
    const mails = await loadLostMail($)
    if (mails.length === 0) return
    const home = ((await homeDir($)) ?? '').replace(/\/+$/, '')
    const kept: LostMail[] = []
    const told: string[] = []
    for (const mail of mails) {
      const probe = await probeLostMail($, mail, home).catch(() => undefined)
      // Lecture en panne : on garde, et la limite des deux heures tranche, sans rien affirmer.
      const step = lostMailStep(mail, probe, now)
      if (step === 'arrived') continue
      // Un relais, lui, rouvre ses PR dans les deux cas : sans lecture, personne d'autre ne les reprendrait.
      if (step === 'lost' || step === 'unread') {
        // #729 : un message porté ne réveille jamais l'envoyeur ; un relais perdu rouvre ses PR pour une autre session.
        if (mail.carried === undefined) told.push(lostMailText(step, mail, person()))
        // RM-817 : l'état du réveil illisible, le message reste suivi.
        else if (mail.carried.kind === 'relay' && !(await reopenRelay($, mail.carried, mail.sentAt))) kept.push(mail)
        continue
      }
      if (step === 'resend') {
        const ran = await $.tool.call({ tool: SEND_MESSAGE_TOOL, session_id: mail.to, message: lostMailText('body', mail) }).catch(() => undefined)
        // Un refus ne lève pas (Pièges) : refusé ou en erreur, rien n'est parti.
        if (!ran || ran.deny !== undefined || ran.isError) {
          // F135 : le refus se compte et espace le prochain essai ; au troisième, le message est dit perdu, refus nommé.
          kept.push({ ...mail, refused: (mail.refused ?? 0) + 1, refusedAt: now })
          continue
        }
        const resentId = /message_id: ([0-9a-f-]{36})/.exec(ran.text ?? '')?.[1]
        kept.push({ ...mail, resentAt: now, ...(resentId ? { resentId } : {}) })
        if (mail.carried === undefined) told.push(lostMailText('resend', mail))
        continue
      }
      kept.push(mail)
    }
    if (kept.length !== mails.length || told.length > 0 || kept.some((m, i) => m !== mails[i])) await saveLostMail($, kept)
    if (told.length > 0) queueWake($, told.join('\n\n'))
  } catch {
    // la vérification suivante reprend
  } finally {
    lostMailBusy = false
  }
}

/** Cette session est Maestro : par son titre, sinon par sa marque (relue au plus une fois par minute). */
async function isMaestroHere($: EngineInterface): Promise<boolean> {
  const own = ownSession
  if (!own) return false
  if (isMaestroSession(own.title)) return true
  if (own.id === undefined) return false
  if (!cloudWakeMarks || tick() - cloudWakeMarks.at >= CLOUD_WAKE_EVERY_MS) cloudWakeMarks = { at: tick(), ids: await loadMaestros($) }
  return cloudWakeMarks.ids[own.id] !== undefined
}

/**
 * Un pas de la minuterie : dans une session Maestro, une fois par minute au plus, les PR des lignes cloud.
 * #721 : une PR n'est marquée vue qu'une fois son réveil remis (`sendWake`) ; un réveil perdu revient à la minute suivante.
 */
async function checkCloudWake($: EngineInterface): Promise<void> {
  if (cloudWaking || !knownSource || !ownSession) return
  cloudWaking = true
  try {
    // #528 : le gardien lit les PR à la place de Maestro, qui ne les reprend que s'il se tait.
    // #759 : le rôle se décide par le titre (`wakeRoleOf`) : un gardien sans parent sur sa fiche, ou marqué Maestro, lit
    // quand même en gardien. L'id de Maestro qu'on lui nomme vient de sa fiche, s'il en a un.
    const role: WakeRole | undefined = wakeRoleOf({ title: ownSession.title, maestro: await isMaestroHere($) })
    if (role === undefined) return
    const gardienOfMaestro = role === 'gardien' ? await gardienHere($) : undefined
    const now = await $.clock.now()
    // Une horloge revenue en arrière (veille, réglage) ne fige pas la garde.
    if (now < cloudWakeNextAt && cloudWakeNextAt - now <= CLOUD_WAKE_EVERY_MS) return
    cloudWakeNextAt = now + CLOUD_WAKE_EVERY_MS
    // Un envoi attend déjà : rien n'est lu ni marqué vu, la minute suivante réessaie.
    if (wakeOutbox !== undefined || launchOutbox !== undefined) return
    const source = knownSource
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof tasks === 'string') return
    const root = source.root ?? source.dir
    // #580 : une tâche ouverte sans `branche:` peut se rattacher à une PR par son titre ou sa branche. Sans ligne cloud
    // prise, le rattachement se décide sur `readCloudPrs` (#621, gardée 60 s en mémoire et dans son fichier
    // `cloud-prs`, partagée avec la bande), jamais sur ce que la bande a déjà lu : chez un gardien ou une session sans bande récente, la mémoire
    // manquait et la PR d'une tâche non prise ne réveillait personne. L'ordre des conditions garde le budget : avec une
    // ligne cloud prise, rien n'est lu ici.
    // #722 : avec des dépôts suivis (`depots`), la garde ne lit pas la bande, qui ne connaît que le principal : une PR
    // de cowork-plugins rattachée par son seul titre (#695) ne réveillait personne ; la lecture se fait plus bas.
    // #776 : les lignes closes depuis 7 jours au plus (`ROADMAP-fait.md`, lecture gardée par date et taille) peuvent
    // encore attendre leur signal de clôture : leur présence garde le filet éveillé quand rien d'autre ne l'est.
    const doneParsed = await loadParsed($, files(source).done, 'ROADMAP-fait.md')
    const closed: ClosedTask[] = typeof doneParsed === 'string' ? [] : doneParsed.filter(t => isRecentClosed(t, now))
    if (!projectSettings(source).depots?.length && !tasks.some(t => !t.done && t.lieu === 'cloud' && t.branche)) {
      const known = await readCloudPrs($, root, projectSettings(source))
      if (!cloudWakeAdopts(tasks, known, now) && !closedSignalMaybe(closed, known, now) && resumedClosed(closed, known, now, new Set(), tasks).length === 0) return
    }
    if (!remindLoadedAt) remindLoadedAt = now
    const lease = await leaseRead($, 'cloud-wake', root)
    let state = wakeStateOf(leaseMap('cloud-wake', root, lease), root)
    // Une autre session du projet a pris cette minute ; derrière un gardien qui lit, Maestro attend (#528) : il ne lit
    // alors que pour le rappel (#621), toutes les 10 minutes au plus. RM-817 : la minute n'est à lire qu'avec son bail.
    const taken = cloudWakeDue(state, now, role) ? await leaseTake($, 'cloud-wake', root, lease, now) : undefined
    const due = taken !== undefined
    const remind = role === 'maestro' && (due || now - (remindLookAt || remindLoadedAt) >= CLOUD_REMIND_EVERY_MS)
    if (!due && !remind) return
    // #759 : `who` dit quelle session lisait, pour le prochain réveil manqué.
    const who = ownSession.id !== undefined ? { who: ownSession.id } : {}
    // Ce que cette session a écrit à sa prise : le repli des réécritures si le fichier se lit mal.
    let claimed: CloudWakeState = state
    if (taken) {
      const orphans = await takeOrphans($, root, now)
      state = wakeStateOf(leaseMap('cloud-wake', root, taken), root)
      state = { ...state, seen: reopenSeen(state.seen, orphans.prs) }
      claimed = { at: now, seen: state.seen, by: role, ...who }
      if (!(await leaseCommit($, 'cloud-wake', root, claimed, taken))) return
      await orphans.drop()
    }
    let read = await readOpenCloudPrs($, root, projectSettings(source))
    if (read === undefined) return
    // #759 : une ligne cloud prise sans PR ouverte peut avoir sa PR fusionnée : elles se lisent alors aussi.
    const merged = due ? mergedBranches(tasks, read.prs) : []
    if (merged.length > 0) read = (await readOpenCloudPrs($, root, projectSettings(source), merged)) ?? read
    const { prs, main: repo } = read
    // #776, #782 : les dernières fusions de chaque dépôt, lues une fois par tour : le filet de clôture, et la PR fusionnée
    // qui demande la clôture d'une ligne jamais prise (cas #738 d'adBricks), que `mergedBranches` ne lit pas.
    // Elles ne se lisent que pour une close récente ou une PR fusionnée remuée depuis 12 h (`mergedTalkMaybe`, sur la liste
    // légère gardée 60 s) : sinon la lecture des PR reste à une par minute.
    const recentMerged =
      due && (closed.length > 0 || mergedTalkMaybe(tasks, await readCloudPrs($, root, projectSettings(source)), now))
        ? await readRecentMergedPrs($, root, projectSettings(source))
        : []
    const wakePrs = withClosureAsks(prs, recentMerged)
    const { held, all } = await withReopened($, source, tasks, closed, wakePrs, now)
    let events: WakeEvent[] = []
    let onSent: (() => Promise<void>) | undefined
    const mergeRead = new Map<string, Promise<unknown>>()
    if (due) {
      const woke = cloudWakes(all, wakePrs, state.seen, now, held, projectSettings(source).risk, await scriptedPrs($, source))
      events = woke.events
      // #710 : le filet du cadrage de départ, sur les PR déjà lues : un rappel par session, jamais deux.
      for (const m of cadrageMissing(tasks, prs, now, held)) {
        try {
          await runGh($, ['api', '-X', 'POST', `repos/${m.repo ?? repo}/issues/${m.pr}/comments`, '-f', `body=${cadrageReminder(m.id, m.prefix)}`])
        } catch {
          // un rappel raté : la minute suivante réessaie
        }
      }
      // #776 : le signal de clôture que `tasks.py` n'a pas posé (ligne close sans PR trouvée alors) : la session cloud
      // qui y parle encore le lit, sinon elle redit sa question chaque heure (#740 d'adBricks).
      // Leur PR fusionnée se cherche dans les dernières fusions de chaque dépôt, lues à part (une lecture par dépôt,
      // jamais une par close) : elles ne nourrissent que ce filet, pas le rattachement des lignes ouvertes.
      await postClosedSignals($, closed, prs, recentMerged, repo, now)
      // #759 : chez Maestro, un gardien ouvert reçoit par message ses réveils (prête, PR fusionnée à clore) sans attendre
      // un tour de Maestro, qui peut être dans un formulaire : remis, ils sont vus tout de suite ; refusé ou retenu, ils
      // restent dans le réveil de Maestro.
      // RM-881 : les prêtes partent chez le livreur avant de réveiller qui que ce soit.
      events = await depositReady($, source, root, events, woke.seen, claimed, role === 'maestro' ? ownSession.id : gardienOfMaestro)
      events = await withMergeOption($, events, repo, mergeRead, projectSettings(source).depot)
      const toGardien = role === 'maestro' ? events.filter(goesToGardienEvent) : []
      if (toGardien.length > 0 && ownSession.id !== undefined) {
        const rows = (await readListRows($)).rows
        const gardien = gardienBandRow(rows, ownSession.id, { match: source.match })
        // RM-857 : arrêté sur une carte ou en échec, il ne lirait pas le message ; en pause, le message le réveille (#675).
        const stop = gardien && (await stoppedRow($, rows, gardien.sessionId, now))
        if (gardien !== undefined && (stop === undefined || stop.kind === 'paused')) {
          const keys = toGardien.map(wakeKey)
          const prises = livePrises(await loadPrises($, holdRoot(source)).catch(() => ({})), openTaskIds(all))
          const ran = await sendTracked($, gardien.sessionId, wakePrompt(toGardien, 'gardien', ownSession.id, [], { prises, gardienOpen: true }), { kind: 'relay', root, prs: keys }).catch(() => undefined)
          // Un refus ne lève pas (Pièges) : refusé, en erreur ou retenu par l'app (#729), rien n'est remis.
          if (ran && ran.deny === undefined && !ran.isError && !heldByMode(ran.text ?? '')) {
            const marks: Record<string, string> = {}
            for (const k of keys) if (woke.seen[k] !== undefined) marks[k] = woke.seen[k]
            await markSeen($, root, marks, claimed)
            events = events.filter(e => !goesToGardienEvent(e))
          }
        }
      }
      // #721 : sans événement, rien à remettre, les marques s'écrivent tout de suite ; avec, elles attendent l'envoi.
      if (events.length === 0) {
        await leaseWrite($, 'cloud-wake', root, { at: now, seen: woke.seen, by: role, ...who })
      } else {
        // La minute et le lecteur d'après (une lecture suivante, le relais #716) se gardent : seules les PR vues changent.
        onSent = () => markSeen($, root, woke.seen, claimed)
      }
    }
    // #621 : le rappel des prêtes qui attendent, chez Maestro seulement ; sa trace reste en mémoire de la session.
    const reminders = role === 'maestro' ? await withoutScripted($, source, cloudReminders(all, prs, now, remindReadAt, held, remindKnown, projectSettings(source).risk)) : []
    // RM-871 (F184) : un rappel ne se note que remis ; refusé ou perdu, son palier revient à la lecture suivante.
    const remindSaid = () => {
      remindReadAt = now
      remindKnown = readyPrs(all, prs, now, held)
    }
    if (role === 'maestro') {
      remindLookAt = now
      if (reminders.length === 0) remindSaid()
    }
    if (events.length === 0 && reminders.length === 0) return
    // #759 : un réveil est déjà parti et attend sa remise (formulaire, tour en cours) : un second ne ferait que se doubler.
    if (wakeInFlight) return
    // #723 : chaque prête dit qui la tient ; chez Maestro, un gardien ouvert lui fait écrire la prête au gardien au lieu
    // de la fusionner. La liste des sessions ne se lit qu'ici, quand un réveil part.
    const gardienOpen = await gardienOpenFor($, role)
    const prises = livePrises(await loadPrises($, holdRoot(source)).catch(() => ({})), openTaskIds(all))
    const markWake = onSent
    const said = await withMergeOption($, reminders, repo, mergeRead, projectSettings(source).depot)
    queueWake($, wakePrompt(events, role, gardienOfMaestro, said, { prises, gardienOpen }), async () => {
      if (reminders.length > 0) remindSaid()
      await markWake?.()
    })
    // Le panneau se redessine et envoie le réveil.
    await update($, liveVersionAtom, v => v + 1)
  } catch {
    // un regard raté : la minute suivante réessaie
  } finally {
    cloudWaking = false
  }
}

// --- La reprise d'une PR tenue (#723) ---------------------------------------------------------------------------------
// Le 07/12, l'app a été quittée entre la fusion de la PR 256 et sa publication, et le gardien n'a pas repris seul. Une
// fois par minute, chez Maestro ou son gardien, une prise de cette session dont la tâche est encore ouverte et dont la
// dernière étape date de plus de `RESUME_MS` lui revient en message : « Reprends #N … », une fois par prise et par
// étape dans ce chargement du panneau (un chargement neuf, après un redémarrage de l'app, la redit).

/** Un gardien est-il ouvert, et pas arrêté sur une carte (RM-857), pour ce rôle (#723) : toujours chez le gardien ; chez Maestro, le sien ou celui du projet (RM-871). */
async function gardienOpenFor($: EngineInterface, role: WakeRole): Promise<boolean> {
  if (role === 'gardien') return true
  try {
    const id = (await readOwnSession($)).id
    const rows = (await readListRows($)).rows
    const gardien = id === undefined ? undefined : gardienOf(rows, id, knownSource?.match)
    if (gardien === undefined) return false
    const stop = await stoppedRow($, rows, gardien, await $.clock.now())
    return stop === undefined || stop.kind === 'paused'
  } catch {
    return false
  }
}

/** Les prises déjà redites dans ce chargement : `<pr>:<étape>`. */
const resumeTold = new Set<string>()
let resumeNextAt = 0
let resuming = false

async function checkHoldResume($: EngineInterface): Promise<void> {
  if (resuming || !knownSource || !ownSession) return
  resuming = true
  try {
    // #759 : même décision de rôle que le réveil cloud (`wakeRoleOf`) ; un envoi encore en suspens n'en reçoit pas un second.
    const role: WakeRole | undefined = wakeRoleOf({ title: ownSession.title, maestro: await isMaestroHere($) })
    if (role === undefined || wakeInFlight) return
    const gardienFor = role === 'gardien' ? await gardienHere($) : undefined
    const now = await $.clock.now()
    if (now < resumeNextAt && resumeNextAt - now <= CLOUD_WAKE_EVERY_MS) return
    resumeNextAt = now + CLOUD_WAKE_EVERY_MS
    // Un envoi attend déjà (le réveil cloud de cette minute) : la minute suivante redira la reprise.
    if (wakeOutbox !== undefined || launchOutbox !== undefined) return
    const source = knownSource
    const root = holdRoot(source)
    const all = await loadPrises($, root)
    if (Object.keys(all).length === 0) return
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof tasks === 'string') return
    const prises = livePrises(all, openTaskIds(tasks))
    const due = resumeDue(prises, role, now, resumeTold, source.prefix)
    if (due.length === 0) return
    const gardienOpen = await gardienOpenFor($, role)
    // Dit seulement une fois parti (RM-443) : ce qui ne part pas reste à redire.
    const message = (held: Record<string, PrHold>, lines: typeof due): Wake => ({
      text: wakePrompt([], role, gardienFor, [], { prises: held, gardienOpen, resume: lines.map(d => d.line) }),
      onSent: () => {
        for (const d of lines) resumeTold.add(d.key)
      },
    })
    const queued = new Set(due.map(d => d.key))
    const first = message(prises, due)
    // #733 : le message part plus tard ; les prises et la roadmap se relisent juste avant, sans le cache.
    queueWake($, first.text, first.onSent, async () => {
      const file = prisesKept.get(root)!.path!
      const text = (await readOr($, file))!
      JSON.parse(text) // illisible : lève, le message part tel quel
      const listed = await loadParsed($, files(source).open, 'ROADMAP.md')
      if (typeof listed === 'string') return first
      const held = livePrises(parsePrises(text), openTaskIds(listed))
      const still = resumeDue(held, role, await $.clock.now(), resumeTold, source.prefix).filter(d => queued.has(d.key))
      return still.length > 0 ? message(held, still) : undefined
    })
    await update($, liveVersionAtom, v => v + 1)
  } catch {
    // un regard raté : la minute suivante réessaie
  } finally {
    resuming = false
  }
}

/** Les tâches ouvertes plus les closes reprises (RM-443, `resumedClosed`), et celles qu'une session du Mac tient. */
async function withReopened($: EngineInterface, source: Source, tasks: readonly Task[], closed: readonly ClosedTask[], prs: unknown, now: number): Promise<{ held: Set<string>; all: (Task | ReturnType<typeof resumedClosed<ClosedTask>>[number])[] }> {
  const asks = cloudWakeAdopts(tasks, prs, now) || resumedClosed(closed, prs, now, new Set(), tasks).length > 0
  const held = asks ? await macHeld($, source, now).catch(() => new Set<string>()) : new Set<string>()
  return { held, all: [...tasks, ...resumedClosed(closed, prs, now, held, tasks)] }
}

// --- Le relais des PR cloud (#716) ------------------------------------------------------------------------------------
// L'app met Maestro et son gardien en pause ensemble, et leur minuterie s'arrête : une PR prête attendait des heures.
// Toute session éveillée du Mac, quel que soit son projet (BBR, 2026-12-08), regarde une fois par minute la clé
// `cloud-wake` ; un projet que personne n'a lu depuis `CLOUD_RELAY_MS` est pris (`at`, `token`), ses PR lues, et le
// réveil part en message à son gardien, sinon à son Maestro, trouvés par l'annuaire (#683) : un message relance une
// session en pause (#675). La PR n'est marquée vue qu'une fois le message parti. #729 : un envoi que l'app retient (les
// deux sessions n'ont pas le même mode) n'est pas remis : cible suivante, sinon la session se tait une heure ; un envoi
// non confirmé se suit en silence, et perdu il rouvre la PR pour une autre session (`relayReopen`).

/** Le prochain regard de cette session ; 0 : au premier pas, il se pose une minute plus loin. */
let relayNextAt = 0
let relaying = false
/** Après un envoi refusé, cette session se tait : une autre relaiera, et l'app ne redemande pas sans cesse l'accord. */
const RELAY_REFUSED_MS = 3_600_000

/** La source d'un autre projet, par son inscription à l'annuaire ; sans `roadmap.json`, `roadmap-perso.json`, sinon son dossier. */
async function relaySource($: EngineInterface, entry: ProjectEntry): Promise<Source> {
  const perso = await readPerso($)
  const declared = parseProjectConfigSafe(await readOr($, `${entry.dossier}/.claude/roadmap.json`), entry.dossier, { name: entry.nom, me: perso.me })
  return declared ?? perso.sources.find(s => (s.root ?? s.dir) === entry.dossier) ?? { name: entry.nom, me: perso.me, match: [entry.dossier], dir: entry.roadmap, subjects: [] }
}

/** Un pas de la minuterie : une fois par minute au plus, un projet que personne ne lit (il ne lève jamais). */
async function checkCloudRelay($: EngineInterface): Promise<void> {
  if (relaying || ownSession?.id === undefined) return
  relaying = true
  try {
    const now = await $.clock.now()
    if (relayNextAt === 0) relayNextAt = now + CLOUD_WAKE_EVERY_MS
    // Une horloge revenue en arrière (veille, réglage) ne fige pas la garde.
    if (now < relayNextAt && relayNextAt - now <= RELAY_REFUSED_MS) return
    relayNextAt = now + CLOUD_WAKE_EVERY_MS
    if (await inCloud($)) return
    const me = ownSession.id
    const reads = knownSource && ((await isMaestroHere($)) || isGardienSession(ownSession.title))
    const own = reads && knownSource ? (knownSource.root ?? knownSource.dir) : undefined
    // RM-817 : un projet dont le bail est tenu (transition, prise perdue) laisse sa place au suivant.
    const candidates = await relayCandidates($)
    let root: string | undefined
    let taken: LeaseRead | undefined
    while (!taken) {
      root = relayRoot(candidates, now, own)
      if (root === undefined) return
      const read = await leaseRead($, 'cloud-wake', root)
      // Relu : une autre session a pu le lire depuis la liste.
      if (relayRoot(leaseMap('cloud-wake', root, read), now, own) !== undefined) taken = await leaseTake($, 'cloud-wake', root, read, now)
      delete candidates[root]
    }
    if (root === undefined) return
    const orphans = await takeOrphans($, root, now)
    const last = wakeStateOf(leaseMap('cloud-wake', root, taken), root)
    const before = { ...last, seen: reopenSeen(last.seen, orphans.prs) }
    const claimed: CloudWakeState = { at: now, seen: before.seen, by: 'relais', token: me }
    if (!(await leaseCommit($, 'cloud-wake', root, claimed, taken))) return
    await orphans.drop()
    // Ma prise tient-elle encore ? Une autre session, ou le gardien revenu (une version d'avant écrit au store), a pu la reprendre.
    const oldAt = atOf(taken.entry)
    const mine = async () => {
      const held = await leaseRead($, 'cloud-wake', root!)
      const s = wakeStateOf({ [root!]: !held.path ? held.entry : held.file.state === 'ok' ? held.file.value : undefined }, root!)
      return s.at === now && s.token === me && (!held.path || atOf(held.entry) === 0 || atOf(held.entry) === oldAt)
    }
    const directory = await directoryDir($)
    if (!directory) return
    const dir = `${directory}/${projectKey(root.replace(/\/+$/, ''))}`
    const entry = parseEntry(await readOr($, `${dir}/projet.json`))
    const maestro = parseMaestroEntry(await readOr($, `${dir}/maestro.json`))
    if (!entry) return
    const source = await relaySource($, entry)
    const targets = maestro ? relayTarget((await readListRows($)).rows, maestro.session, source.match).filter(t => t.id !== me) : []
    // #777 (finding F229) : le signal de clôture tardif (#776) ne partait que du réveil de Maestro ou du gardien ; eux
    // fermés ou endormis, la session cloud redisait sa question chaque heure. Les closes récentes se lisent ici aussi, et
    // seules elles font lire les PR quand personne n'est là pour recevoir un réveil.
    const doneParsed = await loadParsed($, files(source).done, 'ROADMAP-fait.md')
    const closed: ClosedTask[] = typeof doneParsed === 'string' ? [] : doneParsed.filter(t => isRecentClosed(t, now))
    if (targets.length === 0 && closed.length === 0) return
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof tasks === 'string') return
    if (!(await mine())) return
    const read = await readOpenCloudPrs($, root, projectSettings(source))
    if (read === undefined) return
    let prs = read.prs
    // #763 : comme le réveil (#759), une ligne cloud prise sans PR ouverte fait lire aussi les PR fusionnées.
    const merged = mergedBranches(tasks, prs)
    if (merged.length > 0) prs = (await readOpenCloudPrs($, root, projectSettings(source), merged))?.prs ?? prs
    // #782 : les dernières fusions, lues une fois et seulement pour une close récente (le coût du relais d'avant, #716) :
    // le filet de clôture, et la PR fusionnée qui demande une clôture ; une ouverte qui la demande est déjà dans `prs`.
    const recentMerged = closed.length > 0 ? await readRecentMergedPrs($, root, projectSettings(source)) : []
    await postClosedSignals($, closed, prs, recentMerged, read.main, now)
    if (targets.length === 0 || !maestro) return
    const wakePrs = withClosureAsks(prs, recentMerged)
    const { held, all } = await withReopened($, source, tasks, closed, wakePrs, now)
    const woke = cloudWakes(all, wakePrs, before.seen, now, held, projectSettings(source).risk, await scriptedPrs($, source))
    if (!(await mine())) return
    const events = await depositReady($, source, root, woke.events, woke.seen, claimed, maestro.session)
    if (events.length > 0) {
      const toSay = await withMergeOption($, events, read.main, new Map(), projectSettings(source).depot)
      let told = false
      // Une PR déposée est vue pour de bon : un relais perdu ne la rouvre pas.
      const deposited = new Set(woke.events.filter(e => !events.includes(e)).map(wakeKey))
      const sentPrs = Object.keys(woke.seen).filter(n => woke.seen[n] !== before.seen[n] && !deposited.has(n))
      for (const t of targets) {
        const ran = await sendTracked($, t.id, relayPrompt(toSay, t.role, maestro.session), { kind: 'relay', root, prs: sentPrs }).catch(() => undefined)
        // Un refus ne lève pas (Pièges) : refusé, en erreur ou retenu par l'app (#729), rien n'est remis : cible suivante.
        if (ran && ran.deny === undefined && !ran.isError && !heldByMode(ran.text ?? '')) {
          told = true
          break
        }
      }
      if (!told) {
        relayNextAt = now + RELAY_REFUSED_MS
        return
      }
    }
    if (woke.events.length === 0 && Object.entries(woke.seen).every(([n, at]) => before.seen[n] === at)) return
    // Envoyé : vu, même si l'envoi a attendu et qu'une autre lecture a pris la suite.
    await markSeen($, root, woke.seen, claimed)
  } catch {
    // un regard raté : le suivant réessaie
  } finally {
    relaying = false
  }
}

// --- Ce qui est arrêté depuis plus de 15 minutes (RM-857) --------------------------------------------------------------
// Toutes les trois minutes et une fois par projet (état `stall-watch`), une session éveillée du projet, Maestro, gardien ou task, lit la
// liste des sessions. L'app met Maestro en pause au repos : sa minuterie seule ne suffirait pas, un message le réveille.
// La liste ne donne pas la session qui la lit : sa fiche s'y ajoute, un gardien seul éveillé dit ainsi qu'il attend.

const STALL_EVERY_MS = 3 * 60_000
let stallNextAt: number | undefined
let stalling = false

/** Ce qu'une session arrêtée a laissé en fin de tour : une question à la personne, « prête », les tasks qu'elle attend, ses commandes de fond (F340), l'heure de sa question et de son tour (F358). */
async function stallNoteOf($: EngineInterface, id: string): Promise<StallNote> {
  const note = childStatusOf(await readChildNote($, id).catch(() => undefined))
  const when = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : undefined)
  const [asked, began, ended] = [when(note?.question?.since), when(note?.began), when(note?.ended)]
  const dates = { ...(asked !== undefined ? { asked } : {}), ...(began !== undefined ? { began } : {}), ...(ended !== undefined ? { ended } : {}) }
  const mark = (await storeGet($, awaitsPersonKey(id)).catch(() => undefined)) as { why?: unknown } | null | undefined
  if (typeof mark?.why === 'string') return { ...dates, waits: mark.why }
  if (note === undefined) return {}
  if (note.ready ?? (note.recap !== undefined && childWake({ recap: note.recap }).kind === 'ready')) return { ...dates, ready: true }
  return { ...dates, ...(note.after !== undefined ? { after: note.after } : {}), ...(note.release ? { release: true } : {}), ...(note.waits !== undefined ? { background: true } : {}) }
}

/** Les sessions qui ont un test vivant dans la file du Mac (F340) ; file vide ou illisible : aucune. */
async function sessionsInQueue($: EngineInterface, rows: readonly unknown[]): Promise<Set<string>> {
  const q = await readQueue($)
  if (!q) return new Set()
  const ran = await $.process.run(['ps', '-A', '-o', 'pid=,ppid='], { timeoutMs: 5_000 }).catch(() => undefined)
  return ran?.exitCode === 0 ? queuedSessions(rows, [...q.owners, ...q.waiting].map(e => e.pid), ran.stdout) : new Set()
}

/** Trois PR au plus par regard se relisent avec leurs commentaires. */
const QUIET_READS = 3

/**
 * RM-443 : les sessions cloud muettes (`quietCloudPrs`), sur la liste légère déjà gardée ; les commentaires ne se lisent
 * que pour elles. `kept` : l'état `cloud` à garder, les PR fermées sorties, les « prête » ou en attente notées vues.
 * Une lecture en panne ne dit ni ne note rien.
 */
async function quietCloud($: EngineInterface, source: Source, tasks: readonly Task[], rows: readonly unknown[], now: number, told: Record<string, unknown>): Promise<{ quiet: QuietCloud[]; kept: Record<string, unknown> }> {
  const none = { quiet: [], kept: told }
  if (!tasks.some(t => !t.done && t.lieu === 'cloud' && t.branche)) return none
  const root = source.root ?? source.dir
  const settings = projectSettings(source)
  const prs = await readCloudPrs($, root, settings)
  if (!Array.isArray(prs)) return none
  const open = new Set(prs.flatMap(p => ((p as { state?: unknown } | null)?.state === 'OPEN' ? [prKey(p as { number: number; repo?: unknown })] : [])))
  const kept = Object.fromEntries(Object.entries(told).filter(([key]) => open.has(key)))
  const mine = rows.filter(r => source.match.some(prefix => String((r as { cwd?: unknown } | null)?.cwd ?? '').startsWith(prefix)))
  let found = quietCloudPrs(tasks, prs, mine, now, kept)
  if (found.length > 0) found = quietCloudPrs(tasks, prs, mine, now, kept, await macHeld($, source, now).catch(() => new Set<string>()))
  const repo = found.length > 0 ? await cloudRepoOf($, root, settings.depot) : undefined
  if (!repo) return { quiet: [], kept }
  const quiet: QuietCloud[] = []
  for (const q of found.slice(0, QUIET_READS)) {
    const view = await runGh($, ['pr', 'view', String(q.pr), '-R', q.repo ?? repo, '--json', 'number,author,comments,updatedAt,state'])
    if (!view || typeof view !== 'object') continue
    if (quietSaid(view)) kept[q.key] = { at: q.at, n: q.n }
    else quiet.push(q)
  }
  return { quiet, kept }
}

async function checkStalls($: EngineInterface): Promise<void> {
  if (stalling || !knownSource || ownSession?.id === undefined) return
  stalling = true
  try {
    const me = ownSession.id
    const maestro = await isMaestroHere($)
    if (!maestro && !isGardienSession(ownSession.title) && sessionTitleId(ownSession.title) === undefined) return
    const now = await $.clock.now()
    // Une horloge revenue en arrière (veille, réglage) ne fige pas la garde.
    // Le premier regard attend trois minutes : l'ouverture du panneau ne lit rien de plus (`budget-fond.test.tsx`).
    const first = stallNextAt === undefined
    if (stallNextAt !== undefined && now < stallNextAt && stallNextAt - now <= RELAY_REFUSED_MS) return
    stallNextAt = now + STALL_EVERY_MS
    if (first) return
    // Chez Maestro, un envoi attend déjà : le regard suivant réessaie.
    if (maestro && (wakeInFlight || wakeOutbox !== undefined || launchOutbox !== undefined)) return
    if (await inCloud($)) return
    const source = knownSource
    const root = source.root ?? source.dir
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof tasks === 'string') return
    const taken = new Set(tasks.flatMap(t => (!t.done && t.id !== undefined && t.branche !== undefined ? [t.id] : [])))
    const read = await leaseRead($, 'stall-watch', root)
    const last = asMap(leaseMap('stall-watch', root, read)[root])
    if (now - atOf(last) >= 0 && now - atOf(last) < STALL_EVERY_MS) return
    const lease = await leaseTake($, 'stall-watch', root, read, now)
    if (!lease) return
    const rows = [...(await readListRows($)).rows]
    if (!maestro) {
      const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: 'self' })
      if (ran.deny === undefined && !ran.isError) {
        const own = asMap(JSON.parse(ran.text ?? '{}'))
        rows.push({ ...own, startedBy: own.startedBy ?? own.parentSessionId })
      }
    }
    const told = asMap(asMap(leaseMap('stall-watch', root, lease)[root]).told)
    const cloudTold = asMap(asMap(leaseMap('stall-watch', root, lease)[root]).cloud)
    const base = { now, match: source.match, taken, told, open: openTaskIds(tasks) }
    const held = Object.values(livePrises(await loadPrises($, holdRoot(source)).catch(() => ({})), openTaskIds(tasks))).some(h => h.par === 'gardien' && now - Date.parse(h.maj) >= STOPPED_MS)
    // Les notes ne se lisent que pour les sessions au repos dont la date a bougé depuis leur arrêt dit : le plus souvent, aucune.
    const notes: Record<string, StallNote> = {}
    for (const s of restingSessions(rows, base)) notes[s.sessionId] = await stallNoteOf($, s.sessionId)
    let found = stalls(rows, { ...base, held, notes })
    // La file ne se lit que s'il reste une session au repos à dire.
    if (found.some(s => s.kind === 'idle')) found = stalls(rows, { ...base, held, notes, queued: await sessionsInQueue($, rows) })
    // F363 : un arrêt que son Maestro a déjà lu dans les nouvelles de ses sessions est dit.
    const known: Stall[] = []
    for (const s of found) if (s.kind === 'idle' && s.maestro !== undefined && s.stop > 0 && relaunchesOf(await storeGet($, `${CHILD_ALERTED_PREFIX}${s.maestro}`).catch(() => undefined))[s.sessionId]?.at === s.stop) known.push(s)
    found = found.filter(s => !known.includes(s))
    const cloud = await quietCloud($, source, tasks, rows, now, cloudTold)
    // Un arrêt n'est noté que remis ; une session partie de la liste sort des notes.
    const kept = { at: now, told: { ...toldKept(told, rows), ...Object.fromEntries(known.map(s => [s.sessionId, toldOf(s)])) }, ...(Object.keys(cloud.kept).length > 0 ? { cloud: cloud.kept } : {}) }
    if (!(await leaseCommit($, 'stall-watch', root, kept, lease)) || (found.length === 0 && cloud.quiet.length === 0)) return
    const mark = (list: readonly Stall[], quiet: readonly QuietCloud[]) =>
      leaseAmend($, 'stall-watch', root, map => {
        const state = asMap(map[root])
        return {
          ...state,
          told: { ...asMap(state.told), ...Object.fromEntries(list.map(s => [s.sessionId, toldOf(s)])) },
          ...(quiet.length > 0 ? { cloud: { ...asMap(state.cloud), ...Object.fromEntries(quiet.map(q => [q.key, { at: q.at, n: q.n + 1 }])) } } : {}),
        }
      })
    const textOf = (list: readonly Stall[], quiet: readonly QuietCloud[]) => [...(list.length > 0 ? [stallText(list)] : []), ...(quiet.length > 0 ? [quietText(quiet)] : [])].join('\n')
    const notify = async (list: readonly Stall[]) => {
      const notice = stallNotice(list)
      if (notice !== undefined) await $.tool.call({ tool: 'PushNotification', message: notice, status: 'proactive' }).catch(() => undefined)
    }
    if (maestro) {
      queueWake($, textOf(found, cloud.quiet), async () => {
        await mark(found, cloud.quiet)
        await notify(found)
      })
      await update($, liveVersionAtom, v => v + 1)
      return
    }
    // À qui l'écrire : au Maestro qui a lancé la session arrêtée, sinon au Maestro du projet, ouverts.
    const open = rows.map(r => r as { sessionId?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown }).filter(r => r.isArchived === false && typeof r.sessionId === 'string')
    const project = open.find(r => typeof r.title === 'string' && isMaestroSession(r.title) && typeof r.cwd === 'string' && source.match.some(p => (r.cwd as string).startsWith(p)))?.sessionId as string | undefined
    const byMaestro = new Map<string, Stall[]>()
    for (const s of found) {
      const to = s.maestro !== undefined && open.some(r => r.sessionId === s.maestro) ? s.maestro : project
      if (to !== undefined && to !== me) byMaestro.set(to, [...(byMaestro.get(to) ?? []), s])
    }
    // RM-443 : les muettes vont au Maestro du projet.
    const mute = project !== undefined && project !== me ? cloud.quiet : []
    if (mute.length > 0 && !byMaestro.has(project as string)) byMaestro.set(project as string, [])
    for (const [to, list] of byMaestro) {
      const quiet = to === project ? mute : []
      const ran = await sendTracked($, to, textOf(list, quiet)).catch(() => undefined)
      // Un refus ne lève pas (Pièges) : rien n'est noté, et cette session se tait une heure, comme le relais (#729).
      if (!ran || ran.deny !== undefined || ran.isError || heldByMode(ran.text ?? '')) {
        stallNextAt = now + RELAY_REFUSED_MS
        continue
      }
      await mark(list, quiet)
      await notify(list)
    }
  } catch {
    // un regard raté : le suivant réessaie
  } finally {
    stalling = false
  }
}

// --- La livraison par script (RM-881) -------------------------------------------------------------------------------------
// Dans un projet qui déclare `livraison`, une PR prête se dépose chez `livrer_serie.py` au lieu de réveiller qui fusionne.
// Le script ne sait écrire à aucune session : il écrit un état, qu'un panneau éveillé du projet lit une fois par minute et
// relaie. Un projet pas inscrit ne paie aucun appel. Les fonctions pures sont dans `livraison.ts`.

/** Les projets dont les PR se livrent par script : inscrits, et avec du code. */
function delivers(source: Source | null | undefined): source is Source {
  return !!source?.livraison && runsCode(source)
}

/** `livrer_serie.py <args>` : son code 0 seul dit que c'est fait. Il ne lève jamais. */
async function runDelivery($: EngineInterface, root: string, args: string[]): Promise<boolean> {
  try {
    return (await runPython($, [`${$.plugin.root}/skills/maestro/scripts/livrer_serie.py`, ...args], root, 10_000)).exitCode === 0
  } catch {
    return false
  }
}

/** L'état du livreur d'un projet, relu seulement quand sa date ou sa taille change, comme `loadPrises`. */
const deliveryKept = new Map<string, { stamp: string; state: Livraison }>()

async function loadDelivery($: EngineInterface, root: string): Promise<Livraison> {
  const path = `${root}/.git/${LIVRAISON_FILE}`
  let stamp: string
  try {
    const st = await statOnce($, path)
    stamp = `${st.mtimeMs}:${st.size}`
  } catch {
    return parseLivraison(undefined)
  }
  const kept = deliveryKept.get(root)
  if (kept?.stamp === stamp) return kept.state
  const text = await readOr($, path)
  const state = parseLivraison(text)
  // Illisible (lu pendant son écriture) : rien n'est gardé, le pas suivant relit.
  if (text !== undefined) deliveryKept.set(root, { stamp, state })
  return state
}

/** Les messages partis dont `remis` n'a pas encore réussi, par projet et clé : ils ne repartent pas. */
const deliverySent = new Set<string>()
const sentKey = (root: string, cle: string): string => `${root}\n${cle}`

let deliveryNextAt = 0
let delivering = false

/** Les sessions finies des tasks `ids` à archiver : faux, la liste n'a pas pu se lire, le message reste dû. */
async function archiveDelivered($: EngineInterface, source: Source, ids: readonly string[]): Promise<boolean> {
  try {
    // La session d'une de ces tasks s'écarte d'elle-même de la liste : elle laisse une autre l'archiver.
    const mine = sessionTitleId(ownSession?.title ?? '')
    if (mine !== undefined && ids.includes(mine)) return false
    return (await archiveLines($, source, ids)) !== undefined
  } catch {
    return false
  }
}

/** Note au bail les clés parties, sans toucher au reste : une autre session ne les renvoie pas. */
async function noteDelivered($: EngineInterface, root: string, keys: readonly string[]): Promise<void> {
  const at = await $.clock.now()
  for (const k of keys) deliverySent.add(sentKey(root, k))
  await leaseAmend($, 'livraison', root, map => {
    const state = asMap(map[root])
    return { ...state, sent: { ...asMap(state.sent), ...Object.fromEntries(keys.map(k => [k, at])) } }
  }).catch(() => false)
}

/** Dit la clé remise au livreur. Réussi, elle s'oublie : le livreur peut redire la même clé (`redire`). */
async function acknowledge($: EngineInterface, root: string, k: string): Promise<void> {
  if (!(await runDelivery($, root, ['remis', root, '--cle', k]))) return
  deliverySent.delete(sentKey(root, k))
  await leaseAmend($, 'livraison', root, map => {
    const state = asMap(map[root])
    return { ...state, sent: Object.fromEntries(Object.entries(asMap(state.sent)).filter(([key]) => key !== k)) }
  }).catch(() => false)
}

/** Le message est parti : noté, puis dit au livreur. */
async function deliveredMessage($: EngineInterface, root: string, keys: readonly string[]): Promise<void> {
  await noteDelivered($, root, keys)
  for (const k of keys) await acknowledge($, root, k)
}

/** La session à qui écrire pour ce message : la sienne, le gardien ouvert, sinon Maestro. Rien : il reste dû. */
async function deliveryTarget($: EngineInterface, source: Source, m: LivraisonMessage): Promise<string | undefined> {
  if (m.cible === 'session') return m.session || undefined
  const me = ownSession!.id!
  const gardienHereNow = isGardienSession(ownSession!.title)
  if (m.cible === 'gardien' && gardienHereNow) return me
  const maestroHereNow = !gardienHereNow && (await isMaestroHere($))
  const rows = (await readListRows($)).rows
  // Le Maestro du message s'il le nomme et qu'il est ouvert, sinon cette session, sinon celui du projet.
  const open = rows.map(r => r as { sessionId?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown }).filter(r => r.isArchived === false && typeof r.sessionId === 'string')
  const named = open.find(r => r.sessionId === m.session)?.sessionId
  const project = open.find(r => typeof r.title === 'string' && isMaestroSession(r.title) && typeof r.cwd === 'string' && source.match.some(p => (r.cwd as string).startsWith(p)))?.sessionId
  const maestro = (named ?? (maestroHereNow ? me : project)) as string | undefined
  if (m.cible === 'gardien') {
    const gardien = relayTarget(rows, maestro ?? '', source.match).find(t => t.role === 'gardien')
    if (gardien) return gardien.id
  }
  return maestro
}

/**
 * Un pas de la minuterie, chez Maestro, un gardien ou une task du projet : une fois par minute et par projet (bail
 * `livraison`), le livreur mort est relancé et les messages dus partent. Refusé, en erreur ou retenu : il reste dû.
 * Il ne lève jamais.
 */
async function checkDelivery($: EngineInterface): Promise<void> {
  if (delivering || !delivers(knownSource) || ownSession?.id === undefined) return
  delivering = true
  try {
    const source = knownSource
    const now = await $.clock.now()
    // Une horloge revenue en arrière (veille, réglage) ne fige pas la garde.
    if (now < deliveryNextAt && deliveryNextAt - now <= DELIVERY_EVERY_MS) return
    deliveryNextAt = now + DELIVERY_EVERY_MS
    const maestro = await isMaestroHere($)
    if (!maestro && !isGardienSession(ownSession.title) && sessionTitleId(ownSession.title) === undefined) return
    if (await inCloud($)) return
    const root = deliveryRoot(source)
    const state = await loadDelivery($, root)
    const restart = needsRestart(state, now)
    // Une nouvelle sans réveil attend le message de la personne (`deliveredForMaestro`).
    const due = dueMessages(state).filter(m => !(m.cible === 'maestro' && !m.reveille))
    if (!restart && due.length === 0) return
    const read = await leaseRead($, 'livraison', root)
    const last = asMap(leaseMap('livraison', root, read)[root])
    if (now - atOf(last) >= 0 && now - atOf(last) < DELIVERY_EVERY_MS) return
    const lease = await leaseTake($, 'livraison', root, read, now)
    if (!lease) return
    const sent = asMap(asMap(leaseMap('livraison', root, lease)[root]).sent)
    // Les clés sorties de l'état ne se gardent pas.
    const kept = Object.fromEntries(Object.entries(sent).filter(([k]) => dueMessages(state).some(m => m.cle === k)))
    if (!(await leaseCommit($, 'livraison', root, { at: now, sent: kept }, lease))) return
    if (restart) await runDelivery($, root, ['relancer', root])
    const mine: LivraisonMessage[] = []
    for (const m of due) {
      // Déjà parti, pas encore « remis » : seul `remis` se rejoue.
      if (deliverySent.has(sentKey(root, m.cle)) || kept[m.cle] !== undefined) {
        await acknowledge($, root, m.cle)
        continue
      }
      if (m.cible === 'panneau') {
        if (await archiveDelivered($, source, m.clos)) await deliveredMessage($, root, [m.cle])
        continue
      }
      const to = await deliveryTarget($, source, m)
      if (to === undefined) continue
      if (to === ownSession.id) {
        mine.push(m)
        continue
      }
      // `box` : retenu par l'app, rien ne se suit (#729), le message reste dû ici.
      const ran = await sendTracked($, to, relayText(m), { kind: 'box' }).catch(() => undefined)
      if (ran && ran.deny === undefined && !ran.isError && !heldByMode(ran.text ?? '')) await deliveredMessage($, root, [m.cle])
    }
    // Un envoi attend déjà : la minute suivante réessaie.
    if (mine.length === 0 || wakeInFlight || wakeOutbox !== undefined || launchOutbox !== undefined) return
    queueWake($, mine.map(relayText).join('\n\n'), () => deliveredMessage($, root, mine.map(m => m.cle)))
    await update($, liveVersionAtom, v => v + 1)
  } catch {
    // un regard raté : la minute suivante réessaie
  } finally {
    delivering = false
  }
}

/** Les livraisons sans réveil à joindre au message que la personne tape chez Maestro, puis dites remises. */
export async function deliveredForMaestro($: EngineInterface): Promise<string | undefined> {
  try {
    const source = knownSource !== undefined ? knownSource : await sourceNow($)
    if (!delivers(source) || (await inCloud($))) return undefined
    const root = deliveryRoot(source)
    const quiet = dueMessages(await loadDelivery($, root)).filter(m => m.cible === 'maestro' && !m.reveille)
    if (quiet.length === 0) return undefined
    const sent = asMap(asMap(leaseMap('livraison', root, await leaseRead($, 'livraison', root))[root]).sent)
    const fresh = quiet.filter(m => !deliverySent.has(sentKey(root, m.cle)) && sent[m.cle] === undefined)
    const text = deliveredNews(fresh)
    if (text !== undefined) await deliveredMessage($, root, fresh.map(m => m.cle))
    return text
  } catch {
    return undefined
  }
}

/**
 * Les « prête » d'une lecture des PR cloud, déposées chez le livreur : rend les réveils qui restent à dire. Une PR déposée
 * est marquée vue (`seen`) tout de suite et ne réveille personne ; une fusionnée à la ligne ouverte que le livreur tient
 * non plus. Une PR d'un dépôt secondaire (#722) garde son chemin : `deposer` ne nomme pas de dépôt.
 */
async function depositReady($: EngineInterface, source: Source, root: string, events: WakeEvent[], seen: Record<string, string>, claimed: CloudWakeState, maestro: string | undefined): Promise<WakeEvent[]> {
  if (!delivers(source) || events.length === 0 || (await inCloud($))) return events
  const at = deliveryRoot(source) // RM-894 ; `root` reste celui des marques
  const prises = await loadPrises($, at).catch(() => ({}) as Record<string, PrHold>)
  const left: WakeEvent[] = []
  const marks: Record<string, string> = {}
  for (const e of events) {
    const scripted = e.repo === undefined && prises[String(e.pr)]?.par === 'script'
    if (scripted && e.word === 'merged' && !e.after) continue
    // RM-443 : jamais la PR d'une close reprise, le livreur clorait une ligne déjà close.
    if (e.word === 'ready' && !e.merged && !e.resumed && e.repo === undefined && (await runDelivery($, at, depositArgs({ root: at, pr: e.pr, id: e.id, ...(maestro ? { maestro } : {}) })))) {
      const key = wakeKey(e)
      if (seen[key] !== undefined) marks[key] = seen[key]
      continue
    }
    left.push(e)
  }
  if (Object.keys(marks).length > 0) await markSeen($, root, marks, claimed)
  return left
}

/** Les PR de ce dépôt que tient le livreur, par leur clé de lecture (RM-888). */
async function scriptedPrs($: EngineInterface, source: Source): Promise<ReadonlySet<string>> {
  if (!delivers(source)) return new Set()
  const prises = await loadPrises($, deliveryRoot(source)).catch(() => ({}) as Record<string, PrHold>)
  return new Set(Object.keys(prises).filter(n => prises[n]?.par === 'script'))
}

/** Les rappels des prêtes (#621), sans les PR que tient le livreur. */
async function withoutScripted<T extends { pr: number; repo?: string }>($: EngineInterface, source: Source, list: T[]): Promise<T[]> {
  if (!delivers(source) || list.length === 0) return list
  const prises = await loadPrises($, deliveryRoot(source)).catch(() => ({}) as Record<string, PrHold>)
  return list.filter(r => r.repo !== undefined || prises[String(r.pr)]?.par !== 'script')
}

// --- Maestro rappelé pendant une mission cloud (#581) -----------------------------------------------------------------
// Rien ne dit à Maestro qu'une mission a fini : le panneau ne peut pas appeler `RemoteTrigger` (#509) et `list_sessions`
// ne voit pas les sessions cloud. Tant qu'une ligne `qui:mission | lieu:cloud` ouverte n'a pas d'état final dans
// `roadmap-missions.json`, le panneau de la session Maestro la lui rappelle à 2, 5, 15, 30 puis 60 min de son départ
// (état `mission-wake`, par projet). Même boîte d'envoi que le réveil cloud : `queueWake`.

let missionWakeNextAt = 0
let missionWaking = false

/** Le départ d'une mission est connu (sa ligne vient d'être prise) : ses paliers de rappel partent de maintenant. */
export async function markMissionDeparture($: EngineInterface, source: Source, id: string): Promise<void> {
  try {
    const root = source.root ?? source.dir
    const now = await $.clock.now()
    await leaseAmend($, 'mission-wake', root, map => missionDeparted(missionWakeStateOf(map, root), id, now))
  } catch {
    // store en panne : la première garde verra la mission et prendra cet instant pour son départ
  }
}

/** Un pas de la minuterie : dans une session Maestro, une fois par minute au plus, le rappel des missions sans fin lue. */
async function checkMissionWake($: EngineInterface): Promise<void> {
  if (missionWaking || !knownSource || !ownSession) return
  missionWaking = true
  try {
    if (!(await isMaestroHere($))) return
    const now = await $.clock.now()
    // Une horloge revenue en arrière (veille, réglage) ne fige pas la garde.
    if (now < missionWakeNextAt && missionWakeNextAt - now <= MISSION_WAKE_EVERY_MS) return
    missionWakeNextAt = now + MISSION_WAKE_EVERY_MS
    const source = knownSource
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    // Aucune lecture du store sans mission ouverte et numérotée : le budget de l'ouverture de Maestro tient.
    if (typeof tasks === 'string' || !tasks.some(t => !t.done && t.id && isMissionTask(t))) return
    // Un envoi attend déjà : rien n'est lu ni marqué, la minute suivante réessaie.
    if (wakeInFlight || wakeOutbox !== undefined || launchOutbox !== undefined) return
    const root = source.root ?? source.dir
    const lease = await leaseRead($, 'mission-wake', root)
    if (!missionWakeDue(missionWakeStateOf(leaseMap('mission-wake', root, lease), root), now)) return
    const taken = await leaseTake($, 'mission-wake', root, lease, now)
    if (!taken) return
    const missions = await loadMissions($, source)
    const state = missionWakeStateOf(leaseMap('mission-wake', root, taken), root)
    const next = missionWakes(tasks, missions, state, now)
    // RM-871 (F184) : le palier d'une mission rappelée ne se note qu'une fois le message remis.
    if (!(await leaseCommit($, 'mission-wake', root, { at: now, missions: missionsUndelivered(next.missions, state.missions, next.ids) }, taken))) return
    if (next.ids.length === 0) return
    queueWake($, missionWakePrompt(next.ids, next.minutes), async () => {
      await leaseAmend($, 'mission-wake', root, map => missionsDelivered(missionWakeStateOf(map, root), next.missions, next.ids))
    })
    // Le panneau se redessine et envoie le rappel.
    await update($, liveVersionAtom, v => v + 1)
  } catch {
    // un regard raté : la minute suivante réessaie
  } finally {
    missionWaking = false
  }
}

/** La note d'un lancement en cloud réussi : la carte attend Start, la ligne se prendra à son départ (#510). */
const CLOUD_PROPOSED = 'Carte cloud posée : clique Start. La ligne se prendra à son départ (lieu:cloud).'

/** La note d'une mission cloud posée (#476) : la carte attend Start, la ligne se prendra à son départ, sans branche (#510). */
const MISSION_PROPOSED = 'Carte de mission posée : clique Start. La ligne se prendra à son départ (qui:mission).'

/** Le « Message additionnel » tapé dans le détail, ajouté au brief ; vidé à chaque changement de tâche. */
export let launchExtra = ''
/** Écrit `launchExtra` depuis un autre module : un import ne s'écrit pas (#646). */
export function setLaunchExtra(v: typeof launchExtra): typeof launchExtra {
  return (launchExtra = v)
}

export async function launchSession($: EngineInterface, source: Source, task: Task, shortTitle: string, extra = '', kind = '', routineClosed = false, resumeLots = false): Promise<void> {
  await launchTask($, source, task, shortTitle, 'mac', extra, kind, routineClosed, resumeLots)
}

/**
 * « Reprendre » une task à lots arrêtée (#774, lot B2). Sa session existe : elle reçoit `resumeLotsText` (suivi comme
 * tout envoi du panneau, #718) puis s'ouvre ; un envoi refusé le dit dans la note du panneau et n'ouvre rien. Elle a
 * disparu : une session neuve part comme au ▶, ce texte en plus dans son brief.
 */
export async function resumeLotsTask($: EngineInterface, source: Source, task: Task, shortTitle: string, session: LiveEntry | undefined, letter: string): Promise<void> {
  const text = resumeLotsText(task, letter)
  if (session?.sessionId === undefined) return await launchSession($, source, task, shortTitle, text, '', false, true)
  try {
    const ran = await sendTracked($, session.sessionId, text)
    if (ran.deny !== undefined || ran.isError) {
      await setView($, () => ({ launchNote: `Reprise impossible : ${(ran.deny ?? ran.text ?? 'message refusé').replace(/\s+/g, ' ').trim()}` }))
      return
    }
  } catch (error) {
    await setView($, () => ({ launchNote: `Reprise impossible : ${error instanceof Error ? error.message : String(error)}` }))
    return
  }
  await openSession($, session)
}

/**
 * Le lancement d'une tâche, un seul chemin pour le local, le cloud et la mission (#510, C2, décision #482) : le
 * numéro, le brief et le refus du titre (#263), la file de Maestro (#324 ; une session cloud y tient une place mais
 * n'attend jamais la charge du Mac, choix de BBR), la carte d'une même tâche sur l'autre cible retirée (#465), la
 * carte posée dans son délai, le repli par Claude (#248, #512, #515), « Nothing was proposed » sous Remote Control
 * (#452), puis la suite de la pose. La couche (`launchLayer`) ne choisit que la carte, son repli et cette suite.
 */
async function launchTask($: EngineInterface, source: Source, task: Task, shortTitle: string, target: Sessions, extra = '', kind = '', routineClosed = false, resumeLots = false): Promise<void> {
  // RM-625 : un ▶ Cloud dessiné avant la coupure part en local.
  if (target === 'cloud' && !(await cloudAllowedNow($))) target = 'mac'
  // `check` : le bouton « Vérifier », une session qui contrôle la tâche sans la faire.
  const key = taskKey(task)
  if (task.id) clickedLaunch(task.id)
  const layerKind = launchLayer(source, task, target)
  const failPrefix = layerKind === 'mac' ? 'Lancement impossible : ' : 'Lancement en cloud impossible : '
  // Le bouton se grise et dit « Lancement… » : une seule écriture.
  await setView($, v => ({ launched: v.launched.includes(key) ? v.launched : [...v.launched, key], launchNote: LAUNCHING }))
  // Un refus net de l'app ou une panne : rien n'est parti, le bouton redevient cliquable.
  const fail = (why: string) => setView($, v => ({ launched: v.launched.filter(k => k !== key), launchNote: `${failPrefix}${why}` }))
  try {
    if (layerKind !== 'mac' && !task.id) return void (await fail('la task n\'a pas de numéro (id:)'))
    const projet = taskWork(source, task) === 'projet'
    // #490 : le modèle et l'effort de la tâche partent avec le brief, jusqu'à la carte que pose Claude en repli.
    const launch = await taskLaunch($, source, task)
    const brief = { ...(await briefOf($, source, task, shortTitle, extra, kind, routineClosed)), launch, travail: taskWork(source, task) }
    // #263 : le titre vient de la ligne, mais une session ouverte (endormie, le ▶ revenu) peut déjà porter son #N.
    // #760 : en cloud, la branche que nommera le brief : la ligne déjà prise par elle ne refuse pas sa carte.
    // #774 (lot B2) : « Reprendre » une task à lots dont la session a disparu relance la branche qui tient déjà la ligne : #760 ne la refuse pas.
    // RM-443 : une ligne tenue se reprend sur sa branche, au Mac comme en cloud, si personne n'y travaille plus.
    const held = layerKind !== 'mission' && kind === '' ? task.branche : undefined
    const refusalBranch = held ?? (layerKind === 'cloud' ? cloudBranchOf(task) : resumeLots ? task.branche : undefined)
    const titleRefused = await launchRefusal($, { title: brief.title, ...(refusalBranch !== undefined ? { branch: refusalBranch } : {}) })
    if (titleRefused !== undefined) return void (await fail(titleRefused))
    const resumeRefused = held === undefined ? undefined : await resumeCheck($, source, task, layerKind === 'cloud' ? 'cloud' : 'mac')
    if (resumeRefused !== undefined) return void (await fail(resumeRefused))
    // #324 : chez Maestro, plus de place ou le Mac chargé, la tâche entre dans la file ; la relève rejouera ce ▶.
    const dose = kind === 'routine' ? {} : await doseLaunch($, task.id, { title: brief.title, launch: { shortTitle, ...(extra.trim() ? { extra } : {}), ...(kind ? { kind } : {}), ...(target === 'cloud' ? { target } : {}) } })
    if (dose.refusal !== undefined) {
      const held = dose.refusal
      await setView($, v => ({ launched: v.launched.filter(k => k !== key), launchNote: `En file : ${held}` }))
      await update($, liveVersionAtom, v => v + 1)
      return
    }
    const mode = await ownMode($)
    // RM-896 : la ligne d'ici peut retarder ; la prise dit si un autre a déjà la task.
    const taken = kind === '' && task.id !== undefined ? await heldLaunchRefusal($, source, task.id, held) : undefined
    if (taken !== undefined) return void (await fail(taken))
    const layer = layerKind === 'mac' ? macLayer($, brief, launch, mode, projet) : cloudLayer($, source, task, brief.title, layerKind === 'mission')
    const prepared = await layer.prepare()
    if ('why' in prepared) return void (await fail(prepared.why))
    // Ce que l'app a répondu à chaque essai : la note en tire sa cause, le relevé le garde tel quel.
    const refusals: string[] = []
    const reasonOf = (r: ToolCallResult) => (r.deny ?? r.text ?? 'sans motif').replace(/\s+/g, ' ').trim()
    const started = tick()
    const noteLaunch = (via: LaunchRow['via'], skipped = false) => {
      pushPerf({
        mod: PERF_MOD,
        at: tick(),
        kind: 'launch',
        via,
        launchMs: tick() - started,
        ...(refusals.length > 0 ? { refusal: clip(refusals.join(' ; '), 300) } : {}),
        ...(skipped ? { skipped } : {}),
      })
      perfFlush?.()
    }
    const settle = async () => {
      if ((await read($, viewAtom)).launchNote.startsWith(failPrefix)) await setView($, v => ({ launched: v.launched.filter(k => k !== key) }))
    }
    // En mode auto, le panneau n'essaie pas : son contrôle refuse un appel qu'aucun message de la personne ne demande
    // (un clic lui est invisible), et l'essai coûtait ~40 s avant le repli (#248).
    if (layer.skipCard(mode)) {
      noteLaunch('claude', true)
      await layer.viaClaude([], mode === 'auto')
      return void (await settle())
    }
    // Le mode auto vient de refuser la carte du panneau : elle passe droit par Claude.
    if (autoModeRefusal && tick() - autoModeRefusal.at < AUTO_MODE_SKIP_MS) {
      refusals.push(autoModeRefusal.text)
      noteLaunch('claude', true)
      await layer.viaClaude(refusals, false)
      return void (await settle())
    }
    // #465 : une carte de la même tâche sur l'autre cible, qui attend Start, est retirée.
    await dismissPendingCard($, source, task.id, target === 'cloud' ? 'cloud' : 'mac')
    // L'app ne démarre jamais une session sur un clic de plugin : elle n'accepte qu'une proposition, la carte « New
    // session » que la personne démarre d'un clic sur « Start » (deux refus mesurés le 2026-10-22). #465 : l'app qui ne
    // répond pas ne laisse pas la fiche sur « Lancement… ».
    const posted = await withinMs($, proposeCard($, prepared.card, prepared.optional), CARD_DEADLINE_MS)
    if (posted === 'late') {
      noteLaunch('panel')
      return void (await fail(CARD_LATE_WHY))
    }
    const proposed = posted.ran
    refusals.push(...posted.refusals)
    // #452 : « Nothing was proposed » sous Remote Control n'est ni deny ni isError : aucune carte, rien n'est pris ni réservé.
    if (cardNotProposed(proposed)) {
      refusals.push(reasonOf(proposed))
      noteLaunch('panel')
      return void (await fail(remoteCardWhy()))
    }
    if (proposed.deny === undefined && !proposed.isError) {
      // #510 : une carte cloud tient sa place chez Maestro comme une carte locale.
      if (dose.ownId) await reserveCard($, brief.title)
      noteLaunch('panel')
      await layer.posted()
      return
    }
    const reason = reasonOf(proposed)
    refusals.push(reason)
    if (isAutoModeRefusal(reason)) autoModeRefusal = { at: tick(), text: reason }
    if (!layer.fallsBack(cardReason(proposed))) {
      noteLaunch('panel')
      return void (await fail(cardReason(proposed)))
    }
    // Refusée depuis le panneau : Claude la pose dans la conversation.
    noteLaunch('claude')
    await layer.viaClaude(refusals, false)
    await settle()
  } catch (err) {
    if (layerKind !== 'mac') return void (await fail(err instanceof Error ? err.message : String(err)))
    // Le local en panne passe par Claude, comme avant (#248).
    const brief = await briefOf($, source, task, shortTitle, extra, kind, routineClosed).catch(() => undefined)
    if (brief) await askClaude($, { ...brief, launch: await taskLaunch($, source, task), travail: taskWork(source, task) })
    if ((await read($, viewAtom)).launchNote.startsWith(failPrefix)) await setView($, v => ({ launched: v.launched.filter(k => k !== key) }))
  }
}

/**
 * La couche locale d'un lancement (#510) : la carte « New session » et ses champs que l'app peut refuser, dans l'ordre
 * où ils tombent, un par refus : le mode (#87 : l'app n'accorde le bypass que depuis une session déjà en bypass),
 * l'effort (borné à celui de la session qui lance), le modèle (#327, #490), puis, sans code (#76, #176), le dossier du
 * projet sans worktree (le panneau ne lit pas la copie d'un worktree). Un champ tombé hérite de la session qui lance.
 */
function macLayer($: EngineInterface, brief: LaunchBrief, launch: { modelId?: string; model?: string; effort?: string }, mode: string | undefined, projet: boolean): LaunchLayer {
  return {
    prepare: async () => {
      const optional: [field: string, value: unknown, note: string][] = []
      if (wantsBypass(settings.launchBypass, mode)) optional.push(['permission_mode', BYPASS_MODE, `en ${BYPASS_MODE}`])
      if (launch.effort) optional.push(['effort', launch.effort, `avec effort ${launch.effort}`])
      if (launch.model && launch.modelId) optional.push(['model', launch.modelId, `avec le modèle ${launch.model}`])
      if (projet) optional.push(['use_worktree', false, 'sans worktree'])
      return {
        card: {
          tool: START_SESSION_TOOL,
          initiation: 'own_initiative',
          context: 'fresh',
          title: brief.title,
          // Option « Lancer en bypass » (#87) : la consigne n'entre que dans la carte ; envoyée dans la conversation qui
          // lance (repli par Claude), elle aurait pu y relever cette session-ci (relecture de sécurité du 2026-10-29).
          prompt: wantsBypass(settings.launchBypass, mode) ? withBypassClause(brief.prompt) : brief.prompt,
          background: brief.background,
        },
        optional,
      }
    },
    skipCard: m => m === 'auto',
    fallsBack: () => true,
    viaClaude: (refusals, auto) => (auto ? askClaude($, brief, refusals, AUTO_VIA_CLAUDE) : askClaude($, brief, refusals)),
    posted: () => setView($, () => ({ launchNote: PROPOSED })),
  }
}

/**
 * Le brief d'une session de travail sur une tâche : le journal des bilans du dossier, et la clause
 * de Maestro quand la session qui lance en est un (elle ne fusionne pas).
 */
async function workBrief($: EngineInterface, source: Source, task: Task, shortTitle: string): Promise<{ title: string; prompt: string; background: string }> {
  const own = await readOwnSession($, true)
  const maestro = own && (await ownIsMaestro($, own)) ? own.title || 'Maestro' : undefined
  const found = await briefFound($, source, task)
  // #194 : les fichiers que nomment la spec et la fiche ouvrent le brief, sous la mission.
  const named: string[] = []
  for (const doc of briefDocs(source, task, found)) for (const f of namedFiles((await readInside($, source, doc)) ?? '')) if (!named.includes(f)) named.push(f)
  return launchBrief(source, task, shortTitle, DEFAULT_BILAN.log, maestro, found, named, await treeFor($, source, task), await folderFor($, source), codeModelOf(settings.codeModel, launchModelOf(settings.launchModel)))
}

/**
 * Le bloc du dossier (#301) : ses règles et ses cartes qui existent, et ses dossiers du premier niveau,
 * relevés maintenant. Une lecture en panne ôte sa part ; le bloc part toujours.
 */
async function folderFor($: EngineInterface, source: Source): Promise<string[]> {
  const found: Record<string, 'file' | 'dir'> = {}
  for (const path of folderPaths(source)) {
    try {
      if ((await $.fs.stat(path)).kind === 'file') found[path] = 'file'
    } catch {
      // absent : le bloc ne le cite pas
    }
  }
  const entries = await $.fs.list(source.root ?? source.dir).catch(() => [])
  return folderContext({ source, found, entries })
}

/**
 * La section de l'arbre d'une tâche (#237) : les deux fichiers de la roadmap, le journal des bilans et
 * la liste des sessions, archivées comprises, relus maintenant. Un fichier de la roadmap en panne ôte sa
 * part (un `deny` ne lève pas, #195), le reste du brief part ; la liste des sessions se relit dans son
 * fichier quand elle est trop grosse, et sa panne se dit dans la rubrique (#302).
 */
async function treeFor($: EngineInterface, source: Source, task: Task): Promise<string[]> {
  const { open, done } = files(source)
  const [openTasks, doneTasks, bilan, listed] = await Promise.all([
    load($, open, 'ROADMAP.md'),
    load($, done, 'ROADMAP-fait.md'),
    loadBilan($, source).catch(() => undefined),
    allSessionRows($),
  ])
  return treeContext({
    source,
    task,
    open: typeof openTasks === 'string' ? [] : openTasks,
    done: typeof doneTasks === 'string' ? [] : doneTasks,
    ...(bilan ? { bilans: bilan.bilans } : {}),
    ...('rows' in listed ? { sessions: listed.rows } : { sessionsFail: listed.fail }),
  })
}

/** La carte vise-t-elle un autre projet (`leavesProject`) ? Le dépôt ne se lit que si elle en porte un ; ceux de `depots` sont d'ici. */
async function cardLeaves($: EngineInterface, source: Source, card: Record<string, unknown>): Promise<boolean> {
  let repo: string | undefined
  if (card.repository !== undefined) {
    const settings = projectSettings(source)
    const main = await cloudRepoOf($, source.root ?? source.dir, settings.depot)
    const want = depotOf(card.repository)?.toLowerCase()
    repo = settings.depots?.find(d => d.toLowerCase() === want) ?? main
  }
  return leavesProject(card, { match: source.match, ...(repo ? { repo } : {}) })
}

/**
 * Une carte que le modèle écrit lui-même (Maestro, ou une session qui propose), titrée « #N · … » :
 * le même générateur que le ▶ y ajoute la section de l'arbre, si elle ne l'a pas (#237). Sans
 * roadmap, sans tâche #N ou en panne : la carte part telle quelle.
 */
export async function withTree($: EngineInterface, e: unknown): Promise<unknown> {
  const card = e as { title?: unknown; prompt?: unknown }
  const id = typeof card.title === 'string' ? sessionTitleId(card.title) : undefined
  if (id === undefined || typeof card.prompt !== 'string') return e
  const done = card.prompt.includes(TREE_MARK) && card.prompt.includes(FOLDER_MARK)
  if (done && card.prompt.includes(RESUME_MARK)) return e
  try {
    const source = await sourceNow($)
    if (!source || (await cardLeaves($, source, e as Record<string, unknown>))) return e
    const { open, done: doneFile } = files(source)
    const tasks = [open, doneFile].map(async (p, i) => load($, p, i === 0 ? 'ROADMAP.md' : 'ROADMAP-fait.md'))
    const task = (await Promise.all(tasks)).flatMap(t => (typeof t === 'string' ? [] : t)).find(t => t.id === id)
    if (!task) return e
    // #301 : le dossier, puis l'arbre ; chacun seulement s'il manque à la carte.
    const withFolder = card.prompt.includes(FOLDER_MARK) ? card.prompt : withFolderContext(card.prompt, await folderFor($, source))
    const withBranches = card.prompt.includes(TREE_MARK) ? withFolder : withTreeContext(withFolder, await treeFor($, source, task))
    // #678 : la tâche dont la session dort reprend d'un point de reprise court, joint après le `---` du brief.
    const point = card.prompt.includes(RESUME_MARK) ? undefined : readResumePoint(await storeGet($, resumePointKey(source.name, id)).catch(() => undefined))
    const prompt = point ? withResumeBlock(withBranches, resumeBriefBlock(point, await $.clock.now())) : withBranches
    return prompt === card.prompt ? e : { ...(e as object), prompt }
  } catch {
    return e
  }
}

/** Les sessions ouvertes (non archivées) du projet, parmi les rangées de `list_sessions`. */
function openProjectSessions(rows: readonly unknown[], match: readonly string[]): { sessionId: string; title: string }[] {
  return rows.flatMap(r => {
    const o = r as { sessionId?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown } | null
    if (typeof o !== 'object' || o === null || typeof o.sessionId !== 'string' || typeof o.title !== 'string') return []
    if (o.isArchived === true || typeof o.cwd !== 'string' || !match.some(p => (o.cwd as string).startsWith(p))) return []
    return [{ sessionId: o.sessionId, title: o.title }]
  })
}

/**
 * Le refus d'une carte de session dont le titre ne vient pas de la ligne écrite, ou dont le #N tient
 * déjà une session ouverte (#263, `launchTitleRefusal`) : la roadmap et la liste relues à l'instant.
 * Sans roadmap, roadmap illisible ou sans numéros, lancement ailleurs, proposition à démarrer : rien.
 */
export async function launchRefusal($: EngineInterface, e: unknown): Promise<string | undefined> {
  const card = e as Record<string, unknown>
  if (typeof card.title !== 'string' || card.proposal_id !== undefined) return undefined
  // RM-443 : une carte cloud ne passe pas le contrôle du titre, mais sa reprise a ses refus.
  if (ELSEWHERE_OPTIONS.some(k => card[k] !== undefined)) return cardResumeRefusal($, card)
  try {
    // #528 : la carte du gardien n'a pas de #N ; seul Maestro la pose, une seule ouverte à la fois.
    if (isGardienSession(card.title)) {
      const own = await readOwnSession($)
      const maestro = await maestroHere($)
      // RM-871 : le gardien du projet compte, même lancé par un autre Maestro.
      const open = maestro && own.id !== undefined ? gardienOf((await readListRows($)).rows, own.id, (await sourceNow($))?.match) : undefined
      // RM-871 : un gardien resté sur l'ancienne version du plugin se remplace, au clic de la personne.
      const late = open !== undefined && readGardienLate(await storeGet($, gardienLateKey(open)).catch(() => undefined)) !== undefined
      // #615 : `gardienTold` ne passe à vrai qu'une fois la carte vraiment posée, au retour de l'app.
      return gardienCardRefusal({ title: card.title, maestro, open: open !== undefined, late, initiation: card.initiation })
    }
    const source = await sourceNow($)
    if (!source) return undefined
    const [open, done] = await Promise.all([load($, files(source).open, 'ROADMAP.md'), load($, files(source).done, 'ROADMAP-fait.md')])
    if (typeof open === 'string') return undefined
    const closed = typeof done === 'string' ? [] : done
    if (![...open, ...closed].some(t => t.id !== undefined)) return undefined
    const titles = await loadTitles($)
    const sessions = openProjectSessions((await readListRows($)).rows, source.match)
    // #760 : la branche du brief, pour ne pas refuser la carte de la branche qui tient déjà la ligne.
    const branch = typeof card.branch === 'string' ? card.branch : briefBranchOf(card.prompt)
    const resume = typeof card.prompt === 'string' && card.prompt.includes(RESUME_MARK)
    return launchTitleRefusal({ title: card.title, open, done: closed, sessions, titleOf: t => cachedTitle(t, titles), ...(branch !== undefined ? { branch } : {}), ...(resume ? { resume } : {}) })
  } catch {
    return undefined
  }
}

/**
 * RM-443 : la carte cloud d'ici dont le brief nomme la branche qui tient déjà la ligne est une reprise (la carte de
 * Claude, celle de `brief_cloud.py --reprise` comprise) ; toute autre carte : rien.
 */
async function cardResumeRefusal($: EngineInterface, card: Record<string, unknown>): Promise<string | undefined> {
  const branch = briefBranchOf(card.prompt)
  const id = typeof card.title === 'string' ? sessionTitleId(card.title) : undefined
  if (cardTargetOf(card) !== 'cloud' || branch === undefined || id === undefined) return undefined
  try {
    const source = await sourceNow($)
    if (!source || (await cardLeaves($, source, card))) return undefined
    const open = await load($, files(source).open, 'ROADMAP.md')
    const task = typeof open === 'string' ? undefined : open.find(t => t.id === id && !t.done && t.branche === branch)
    return task ? await resumeCheck($, source, task, 'cloud') : undefined
  } catch {
    return undefined
  }
}

/** La branche écrite sur la ligne ne peut pas entrer dans une commande (`isPlainBranch`). */
function oddBranch(id: string, prefix: string | undefined, branch: string): string {
  return `${taskLabel(id, prefix)} ne repart pas : sa ligne porte un nom de branche inattendu (${clip(branch, 60)}). Corrige \`branche:\`, puis relance.`
}

/** RM-443 : un ▶ mis en file sur une ligne tenue se recontrôle quand il part ; retenu, il lève sa raison, que la file garde. */
async function recheckQueuedResume($: EngineInterface, head: GlobalQueued, source: Source | null | undefined, open: readonly Task[] | undefined): Promise<void> {
  const task = open?.find(t => t.id === head.id && !t.done)
  if (!source || !task?.branche || !head.launch || head.launch.kind) return
  const cloud = entryIsCloud(head)
  if (cloud && launchLayer(source, task, 'cloud') === 'mission') return
  const why = await resumeCheck($, source, task, cloud ? 'cloud' : 'mac')
  if (why !== undefined) throw new Error(why)
}

/**
 * RM-443 : ce qui retient la reprise d'une ligne tenue (`resumeRefusal`), lu au lancement seulement : la liste des
 * sessions, les PR ouvertes de la task (sans PR sur sa branche, le dernier commit de celle-ci), et pour le cloud la branche sur
 * GitHub. Une ligne du Mac que porte une session d'ici, archivée, se passe de GitHub ; ailleurs, une panne n'y retient rien.
 */
async function resumeCheck($: EngineInterface, source: Source, task: Task, target: 'cloud' | 'mac'): Promise<string | undefined> {
  const branch = task.branche!
  // La branche vient de la ligne : un nom douteux n'atteint ni git, ni gh, ni le brief.
  if (!isPlainBranch(branch)) return oddBranch(task.id!, source.prefix, branch)
  const root = source.root ?? source.dir
  const listed = await allSessionRows($)
  let prs: unknown[] | null | undefined
  let commitAt: number | null | undefined
  const cloudLine = task.lieu === 'cloud'
  const ours = 'rows' in listed && listed.rows.some(raw => {
    const r = (raw ?? {}) as { title?: unknown; cwd?: unknown; branch?: unknown }
    return typeof r.cwd === 'string' && source.match.some(p => (r.cwd as string).startsWith(p)) && (r.branch === branch || (typeof r.title === 'string' && sessionTitleId(r.title) === task.id))
  })
  if (cloudLine || !ours) {
    const settings = projectSettings(source)
    const repos = await cloudReposOf($, root, settings.depot, settings.depots)
    const lists = await Promise.all(repos.map(repo => runGh($, ['pr', 'list', '-R', repo, '--state', 'open', '--limit', '200', '--json', 'number,title,headRefName,updatedAt,isCrossRepository'])))
    prs = lists.length > 0 && lists.every(Array.isArray) ? lists.flat() : null
    // Une PR bouge à chaque poussée ; sans PR, seul le dernier commit dit qu'une session cloud travaille.
    const onBranch = (p: unknown) => (p as { headRefName?: unknown }).headRefName === branch && (p as { isCrossRepository?: unknown }).isCrossRepository !== true
    if (prs && !prs.some(onBranch)) {
      const tips = await Promise.all(repos.map(repo => runGh($, ['api', `repos/${repo}/commits/${branch}`])))
      const dates = tips.map(t => Date.parse(String((t as { commit?: { committer?: { date?: unknown } } } | null | undefined)?.commit?.committer?.date))).filter(Number.isFinite)
      commitAt = dates.length > 0 ? Math.max(...dates) : null
    }
    if (!cloudLine) {
      prs = prs ?? undefined
      commitAt = commitAt ?? undefined
    }
  }
  let pushed: boolean | null | undefined
  if (target === 'cloud') {
    const heads = await remoteHeadsOf($, projectSettings(source).depot !== undefined ? await $.session.cwd() : root, [branch])
    pushed = heads ? heads[branch] !== undefined : null
  }
  return resumeRefusal({ id: task.id!, ...(source.prefix ? { prefix: source.prefix } : {}), branch, target, match: source.match, rows: 'fail' in listed ? listed : listed.rows, ...(prs !== undefined ? { prs } : {}), ...(commitAt !== undefined ? { commitAt } : {}), ...(pushed !== undefined ? { pushed } : {}), now: await $.clock.now() })
}

/** Les chemins de la ligne (`fiche:`, `spec:`, `src:`) qui existent : le brief ne donne à lire que ceux-là (#93). */
async function briefFound($: EngineInterface, source: Source, task: Task): Promise<BriefFound> {
  const found: Record<string, 'file' | 'dir'> = {}
  for (const path of briefPaths(source, task)) {
    try {
      found[path] = (await $.fs.stat(path)).kind === 'file' ? 'file' : 'dir'
    } catch {
      // absent : le brief le nomme sans le donner à lire
    }
  }
  return found
}

/**
 * « Maestro » (Bertrand, 2026-10-27) : ouvre le panneau et rend à Claude l'état d'avancement,
 * orienté objectif — les sessions qui attendent Bertrand, celles qui tournent, et les tâches à
 * lancer, la plus utile d'abord, avec leur carte prête. Rien n'est lancé ni écrit ici.
 */
export async function maestroText($: EngineInterface, go: boolean, only?: 'launch' | 'sessions', request?: string): Promise<string> {
  const source = await sourceNow($)
  if (!source) {
    return `${Person()} a dit « Maestro », mais ce projet (${await $.session.root()}) n'a pas de roadmap : dis-le en une phrase, et propose la skill roadmap:onboarding, qui la pose dans le dépôt (et peut la reconstituer depuis son historique).`
  }
  void openPane($, source)
  // La liste des sessions relue maintenant : qui tourne, qui attend, depuis quand.
  await matchSessions($, source)
  await probeLive($)
  const [open, done, titles, live, ignored, view, now] = await Promise.all([
    load($, files(source).open, 'ROADMAP.md'),
    load($, files(source).done, 'ROADMAP-fait.md'),
    loadTitles($),
    loadLive($),
    loadIgnored($),
    read($, viewAtom),
    $.clock.now(),
  ])
  if (typeof open === 'string') return `${Person()} a dit « Maestro », mais la roadmap ${source.name} est illisible (${open}) : dis-le en une phrase.`
  const all = [...open, ...(typeof done === 'string' ? [] : done)]
  const titleOf = (t: Task) => taskTitle(t, titles)
  // Toutes les prérequises (#76) : une tâche est bloquée tant qu'une est ouverte, et débloque toutes ses dépendantes.
  const prereq = (t: Task) => prereqsOf(t, all, x => cachedTitle(x, titles))
  const tracked = (t: Task) => (t.done ? undefined : trackedSession(source, t, live, ignored, now))
  // Au repos n'est pas « en attente » : il y faut une question notée et vivante ; et seules ses
  // sessions comptent, celles d'un autre Maestro ouvert se disent à part (#121).
  const followed: MaestroTracked[] = []
  for (const t of open.filter(x => !x.done)) {
    const s = tracked(t)
    if (!s) continue
    const sid = s.entry.sessionId
    const parent = sid ? startedBySession.get(sid) : undefined
    followed.push({
      task: t,
      title: titleOf(t),
      ...(sid ? { id: sid } : {}),
      running: !sid || runningBySession.get(sid) !== false,
      startedAt: s.entry.startedAt,
      lastActivityAt: (sid && lastActivityBySession.get(sid)) || s.entry.startedAt,
      ...(parent ? { startedBy: parent } : {}),
      ...(s.entry.link ? { link: s.entry.link } : {}),
    })
  }
  const statuses: Record<string, ChildStatus | undefined> = {}
  for (const f of followed) if (f.id) statuses[f.id] = childStatusOf(await readChildNote($, f.id).catch(() => undefined))
  const me = ownSession?.id
  const { waiting, running, others } = maestroSplit({ tracked: followed, ...(me ? { me } : {}), openSessions: openSessionIds, statuses, now })
  // #76, #176 : une tâche qu'une autre personne porte (`resp:`) ne se lance pas, elle se relance.
  const projet = !runsCode(source)
  // Les candidates de l'axe de la session (#239) ; les sessions, elles, se disent toutes.
  const axis = await sessionAxis($)
  const ready = launchable(open, { prereqOf: prereq, isLive: t => tracked(t) !== undefined, me: source.me }).filter(
    t => !view.launched.includes(taskKey(t)) && !heldByOther(t, source.me) && (!axis || t.axis === axis),
  )
  const openTasks = open.filter(t => !t.done)
  const othersLate = openTasks.filter(t => heldByOther(t, source.me) && isOverdue(t, todayOf(now))).length
  // Les réglages de session du projet (#119) : `questions` et `adhd` règlent le texte de Maestro.
  // Illisibles : les défauts.
  const prefs = await readSessionPrefs($).then(r => r.prefs, () => DEFAULT_SESSION_PREFS)
  // Un projet de code : les tasks partent seules ou par carte, sans menu (RM-857). Sans code, Maestro garde son menu.
  const shown = ready.slice(0, go || !projet ? 3 : MAESTRO_MENU)
  const candidates = await Promise.all(
    shown.map(async t => ({
      task: t,
      title: titleOf(t),
      unlocks: unlockedBy(t, openTasks, prereq).length,
      brief: await workBrief($, source, t, titleOf(t)),
    })),
  )
  const context = maestroContext({
    source,
    today: todayOf(now),
    waiting,
    running,
    others,
    candidates,
    more: ready.length - candidates.length,
    go,
    questions: prefs.questions,
    adhd: prefs.adhd,
    ...(othersLate > 0 ? { othersLate } : {}),
    ...(LAUNCH_EFFORTS.has(settings.launchEffort) ? { launchEffort: settings.launchEffort } : {}),
    ...(launchModelId() ? { launchModel: launchModelId() } : {}),
    ...(only ? { only } : {}),
    ...(request !== undefined ? { request } : {}),
  })
  return withAxisNote(context, only === 'sessions' ? undefined : axis)
}

/** Sans roadmap dans ce projet, « Maestro » propose l'onboarding. */
async function noRoadmapText($: EngineInterface): Promise<string> {
  return `${Person()} a dit « Maestro », mais ce projet (${await $.session.root()}) n'a pas de roadmap : dis-le en une phrase, et propose la skill roadmap:onboarding, qui la pose dans le dépôt (et peut la reconstituer depuis son historique).`
}

/**
 * L'accueil de Maestro (#141), compté sur la roadmap seule : la carte et le contexte de « Maestro »
 * le partagent. Rien des sessions n'est relu (#126) : seules les tâches de Maestro déjà connues comptent.
 */
export async function welcomeOf($: EngineInterface, data: NonNullable<Awaited<ReturnType<typeof brandData>>>, axis?: string): Promise<Welcome> {
  const ms = await $.clock.now()
  const settings = projectSettings(data.source)
  const facts = welcomeFacts({
    // « Maestro <axe> » compte sur son axe (#239).
    tasks: onAxis(data.tasks, axis),
    today: todayOf(ms),
    me: data.source.me ?? [],
    relanceDays: settings.relanceDays,
    sessions: data.maestroTasks.filter(t => t.state !== 'done').length,
    // Les derniers travaux (#270) : le livré d'une ligne qui ne le dit pas vient de son bilan.
    bilans: (await loadBilan($, data.source).catch(() => undefined))?.bilans ?? new Map(),
    titleOf: data.short,
  })
  return welcomeText(facts, { person: Person(), now: new Date(ms) })
}

/**
 * « Maestro » seul (#126, #141) : le panneau s'ouvre, la carte d'accueil porte les chiffres et les
 * boutons, et Maestro ne dit que l'encouragement ; rien n'est lu des sessions avant un clic.
 */
export async function maestroIntroText($: EngineInterface, axis?: string): Promise<string> {
  const source = await sourceNow($)
  if (!source) return noRoadmapText($)
  void openPane($, source)
  const data = await brandData($)
  if (!data) throw new Error('roadmap illisible')
  return withAxisNote(maestroIntro({ source, welcome: await welcomeOf($, data, axis), cardShown: welcomeCardShown(await loadWelcomeCard($)) }), axis)
}

/** Les tâches d'un axe ; sans axe, toutes (#239). */
function onAxis<T extends { axis: string }>(tasks: readonly T[], axis: string | undefined): T[] {
  return axis ? tasks.filter(t => t.axis === axis) : [...tasks]
}

/** Un brief limité à l'axe de la session le dit en tête (#239). */
function withAxisNote(text: string, axis: string | undefined): string {
  return axis ? `${maestroAxisNote(axis)}\n\n${text}` : text
}

/** L'axe de la session (#239) ; état illisible : tous. */
async function sessionAxis($: EngineInterface): Promise<string | undefined> {
  return (await read($, maestroAxisAtom).catch(() => '')) || undefined
}

/** Le plus de caractères de la fiche d'une tâche joints à « why N » (#529). */
const WHY_FICHE_MAX = 6000

/**
 * Le contexte de « why N » (#529) : la roadmap que lit le panneau, la fiche de la ligne (un document du projet,
 * `srcFile`), et pour une ligne ouverte qui a sa branche l'état de sa PR (`readCloudPrs`, gardée 60 s). Une lecture
 * qui échoue laisse sa part de côté : la tâche s'explique d'après sa ligne.
 */
export async function whyText($: EngineInterface, id: string): Promise<string> {
  const data = await brandData($)
  const base = { id, titleOf: (t: Task) => data?.short(t) ?? t.nom ?? t.label, isLive: (t: Task) => data !== undefined && data.live[liveKeyOf(data.source, t)] !== undefined }
  const task = data?.tasks.find(t => t.id === id)
  if (!data || !task) return whyContext({ ...base, tasks: data?.tasks })
  const { source } = data
  const fiche = srcFile(task.fiche) ? await readInside($, source, `${source.dir}/${task.fiche!.trim()}`) : undefined
  const prs = !task.done && task.branche ? await readCloudPrs($, source.root ?? source.dir, projectSettings(source)).catch(() => undefined) : undefined
  const pr = prs !== undefined && task.branche ? cloudPrShown(data.tasks, prs, task).state : undefined
  return whyContext({
    ...base,
    tasks: data.tasks,
    ...(typeof fiche === 'string' && fiche.trim() !== '' ? { fiche: fiche.length > WHY_FICHE_MAX ? `${fiche.slice(0, WHY_FICHE_MAX)}…` : fiche } : {}),
    ...(task.lieu === 'cloud' && pr !== undefined && pr !== 'unknown' ? { cloud: pr } : {}),
    ...(task.lieu !== 'cloud' && prs !== undefined && localPrStates([task], prs, await clockOrDate($)).get(id) === 'merged' ? { merged: true } : {}),
  })
}

/** Le titre d'une session de rôle (#560) : Maestro, son gardien, ou un ancien « Lot ». */
const ROLE_TITLE = /^\s*(?:maestro|gardien|lot)\b/i

/**
 * Le contexte de « quoi archiver » (#560) : les sessions ouvertes du projet (toutes, quel que soit le Maestro qui
 * les a lancées : #548 avait été fusionnée par un autre), sauf celle qui demande, puis les sessions cloud, que
 * `list_sessions` ne rend pas, tirées des lignes `lieu:cloud` ; leurs verdicts viennent des faits (ligne, PR,
 * version, findings), pas de Claude. Les findings d'une session du Mac sont ceux qu'elle a écrits et que le registre
 * n'a pas encore ; une session cloud close attend la trace du relevé de sa PR au registre (#558, `ledgerTraces`).
 */
export async function archiveText($: EngineInterface): Promise<string> {
  const data = await brandData($)
  if (!data) return `${Person()} demande quelles sessions archiver (« quoi archiver »), mais ce dossier n'a pas de roadmap lue par le plugin : dis-le en une ligne, sans rien inventer.`
  const { source, tasks } = data
  const root = source.root ?? source.dir
  const [list, prs, own, kept, ledgerText, now] = await Promise.all([
    readListRows($),
    readCloudPrs($, root, projectSettings(source)).catch(() => undefined),
    readOwnSession($),
    loadFindings($).catch((): KeptFinding[] => []),
    readKept($, findingsPath(source)).catch(() => undefined),
    clockOrDate($),
  ])
  if (list.rows.length === 0 && list.note !== '') return archiveContext(undefined, list.note)
  const ledger = ledgerFindings(ledgerText)
  type Row = { sessionId: string; title: string; cwd: string; branch?: unknown; isArchived?: unknown; isRunning?: unknown; startedBy?: unknown }
  const rows = list.rows.filter((r): r is Row => {
    const o = r as Partial<Row> | null
    return !!o && typeof o.sessionId === 'string' && typeof o.title === 'string' && typeof o.cwd === 'string'
      && o.isArchived !== true && o.sessionId !== own.id && source.match.some(p => (o.cwd as string).startsWith(p))
  })
  const starters = new Set(list.rows.map(r => (r as { startedBy?: unknown } | null)?.startedBy).filter((x): x is string => typeof x === 'string'))
  const local: ArchiveSession[] = rows.map(r => ({
    title: r.title,
    running: r.isRunning === true,
    cloud: false,
    role: ROLE_TITLE.test(r.title) || starters.has(r.sessionId),
    ...(typeof r.branch === 'string' && r.branch !== '' ? { branch: r.branch } : {}),
    findings: kept.filter(k => k.from === r.sessionId && !ledger.lines.has(k.line)).length,
  }))
  // #558 : une session cloud close garde la main tant que le registre n'a pas la trace du relevé de sa PR.
  const traces = ledgerTraces(ledgerText)
  const cloud = cloudArchiveSessions(tasks, now).map(s => {
    const id = sessionTitleId(s.title) ?? /^(?:#(?:[A-Z]{2,4}-)?|[A-Z]{2,4}-)(\d+)/.exec(s.title)?.[1]
    const task = id !== undefined ? tasks.find(t => t.id === id) : undefined
    return task?.done ? { ...s, traced: traces.has(id as string) } : s
  })
  return archiveContext(archiveVerdicts([...local, ...cloud], tasks, prs))
}

/** Les axes de la roadmap, pour reconnaître « Maestro <axe> » (#239) ; roadmap illisible : aucun. */
export async function knownAxes($: EngineInterface): Promise<string[]> {
  try {
    const data = await brandData($)
    return data ? roadmapAxes(data.tasks) : []
  } catch {
    return []
  }
}

/** Ce que la carte d'accueil a vu sur cette machine ; store illisible : la carte compte pour vue. */
async function loadWelcomeCard($: EngineInterface): Promise<WelcomeCardSeen | undefined> {
  try {
    const stored = await storeGet($, WELCOME_CARD_KEY)
    return typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as WelcomeCardSeen) : undefined
  } catch {
    return { reachedAt: 0 }
  }
}

/** Le dessin d'un message se note une fois par module ; une carte, dessinée ou en panne, à chaque fois (#153). */
let welcomeCardReached = false
/** Les écritures du sort, l'une après l'autre : deux dessins ne s'effacent pas leurs champs. */
let welcomeCardWrites: Promise<void> = Promise.resolve()

/** Note le sort de la carte d'accueil (#153) ; jamais bloquant. */
export function noteWelcomeCard($: EngineInterface, kind: 'reachedAt' | 'drawnAt' | 'failedAt', error?: string): Promise<void> {
  if (kind === 'reachedAt') {
    if (welcomeCardReached) return welcomeCardWrites
    welcomeCardReached = true
  }
  welcomeCardWrites = welcomeCardWrites.then(async () => {
    try {
      const at = await $.clock.now()
      const seen = (await loadWelcomeCard($)) ?? {}
      await storeSet($, WELCOME_CARD_KEY, { ...seen, [kind]: at, ...(error !== undefined ? { error } : {}) })
    } catch {
      // store illisible : le sort se notera au prochain chargement du module
    }
  })
  return welcomeCardWrites
}

/**
 * Le sort du dessin du panneau (#220), noté au store comme celui de la carte d'accueil (#153) : sa première
 * arrivée, son premier dessin réussi, sa dernière panne (le message, la pile, la version). Un panneau resté
 * vide sur une autre machine se lit là, dans `~/.claude/plugins/store/roadmap_*.json`, clé `pane-draw`.
 */
const PANE_DRAW_KEY = 'pane-draw'
type PaneFailure = { kind: 'throw' | 'timeout' | 'heavy'; message: string; stack?: string; stage?: string }
/**
 * L'étape où en est le dessin du panneau (#414) : la carte d'un dessin sans réponse la nomme, et le store la
 * garde par session (`pane-draw`, champ `sessions`), pour savoir où une session restée vide attendait.
 */
export let paneStage = ''
/** Écrit `paneStage` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPaneStage(v: typeof paneStage): typeof paneStage {
  return (paneStage = v)
}
/**
 * Le temps que le panneau se laisse pour dessiner (#414) : au-delà, il montre sa carte d'erreur au lieu
 * d'attendre une réponse du moteur qui peut ne jamais venir (l'app dit alors « has not drawn in this pane »
 * sans rappeler `.catch`, dossier AAFES le 2026-11-10). Sous les 10 s que l'app laisse à un dessin.
 */
export const PANE_DEADLINE_MS = 8_000
/** Une attente bornée du sort du dessin : la carte d'erreur ne doit rien attendre plus que ça. */
const PANE_FAILURE_WAIT_MS = 500
/** Les sessions gardées dans `pane-draw.sessions`, les plus récentes. */
const PANE_DRAW_SESSIONS = 20
/** La promesse, ou `late` si elle n'a pas répondu dans `ms` (horloge du moteur). Elle continue en fond. */
export function withinMs<T>($: EngineInterface, promise: Promise<T>, ms: number): Promise<T | 'late'> {
  return Promise.race([promise, engineWait($, ms).then(() => 'late' as const)])
}
let paneDrawReached = false
let paneDrawDrawn = false
let paneDrawWrites: Promise<void> = Promise.resolve()

/** Note le sort du dessin du panneau ; jamais bloquant. Une arrivée et un dessin réussi se notent une fois, une panne à chaque fois. */
export function notePaneDraw($: EngineInterface, kind: 'reachedAt' | 'drawnAt' | 'failedAt', failure?: PaneFailure): Promise<void> {
  if (kind === 'reachedAt') {
    if (paneDrawReached) return paneDrawWrites
    paneDrawReached = true
  }
  if (kind === 'drawnAt') {
    if (paneDrawDrawn) return paneDrawWrites
    paneDrawDrawn = true
  }
  // Après une panne, le dessin réussi suivant se note de nouveau.
  if (kind === 'failedAt') paneDrawDrawn = false
  // Une écriture sans réponse ne bloque pas les suivantes (#414) : la suivante part au plus tard 2 s après.
  paneDrawWrites = withinMs($, paneDrawWrites, PANE_FAILURE_WAIT_MS * 4).then(async () => {
    try {
      const at = await $.clock.now()
      const stored = await storeGet($, PANE_DRAW_KEY)
      const seen = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? stored : {}
      const why = failure ? { error: failure.message, kind: failure.kind, stack: (failure.stack ?? '').split('\n').slice(0, 8).join('\n') } : {}
      // Par session (#414) : le sort global vient de la dernière session venue, quelle qu'elle soit.
      const id = ownSession?.id
      const before = (seen as { sessions?: unknown }).sessions
      const sessions = typeof before === 'object' && before !== null && !Array.isArray(before) ? { ...(before as Record<string, Record<string, unknown>>) } : {}
      if (id) {
        const mine = { ...(sessions[id] ?? {}), [kind]: at, ...(failure ? { error: failure.message, kind: failure.kind, stage: failure.stage ?? '' } : {}) }
        delete sessions[id]
        sessions[id] = mine
      }
      const kept = Object.fromEntries(Object.entries(sessions).slice(-PANE_DRAW_SESSIONS))
      await storeSet($, PANE_DRAW_KEY, { ...seen, [kind]: at, version: sessionVersion ?? '?', ...why, sessions: kept })
    } catch {
      // store illisible : le sort se notera au dessin suivant
    }
  })
  return paneDrawWrites
}

/** Le premier nouvel essai seul d'un dessin qui a dépassé son temps, puis le double à chaque échec, 5 min au plus (#539). */
const PANE_RETRY_FIRST_MS = 15_000
const PANE_RETRY_MAX_MS = 5 * 60_000
export let paneRetryMs = 0
/** Écrit `paneRetryMs` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPaneRetryMs(v: typeof paneRetryMs): typeof paneRetryMs {
  return (paneRetryMs = v)
}
export let paneRetryArmed = false
/** Écrit `paneRetryArmed` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPaneRetryArmed(v: typeof paneRetryArmed): typeof paneRetryArmed {
  return (paneRetryArmed = v)
}

/**
 * Un dessin qui a dépassé son temps se retente seul (#539) : le 12/11, la carte d'erreur est restée deux heures,
 * rien ne redessinait le panneau. L'attente double à chaque échec (15 s, 30 s… 5 min), le temps que la charge
 * retombe, et repart de zéro au premier dessin réussi. Le redessin passe par `checkMoveAtom`, qui ne relit pas les fichiers.
 */
function armPaneRetry($: EngineInterface): void {
  if (paneRetryArmed) return
  paneRetryArmed = true
  paneRetryMs = paneRetryMs === 0 ? PANE_RETRY_FIRST_MS : Math.min(PANE_RETRY_MAX_MS, paneRetryMs * 2)
  void engineWait($, paneRetryMs)
    .then(() => {
      paneRetryArmed = false
      return update($, checkMoveAtom, v => v + 1)
    })
    .catch(() => {
      paneRetryArmed = false
    })
}

/**
 * La carte d'un dessin du panneau en panne (#220) : ce qui s'est passé, le message, la version du plugin et
 * « Réessayer », plutôt que « has not drawn in this pane ». Rien de ce que le dessin lit d'ordinaire n'est
 * exigé : la palette illisible, les couleurs du thème de l'app.
 */
export async function paneFailure($: EngineInterface, e: RenderInput<'Pane'>, failure: PaneFailure): Promise<RenderElement> {
  void notePaneDraw($, 'failedAt', failure)
  if (failure.kind === 'timeout') armPaneRetry($)
  const { Box, Text, Button } = $.ui.resolve(e)
  // Rien n'attend plus d'un instant (#414) : la carte doit paraître même quand le moteur ne répond plus.
  const bounded = <T,>(p: Promise<T>) => withinMs($, p, PANE_FAILURE_WAIT_MS).catch(() => 'late' as const)
  const versionRead = await bounded(loadSessionVersion($))
  const version = versionRead === 'late' ? sessionVersion ?? '?' : versionRead
  const paletteRead = await bounded(paletteOf($).then(p => tinted(p, e.surface)))
  const palette = paletteRead === 'late' ? undefined : paletteRead
  // Lu pour que « Réessayer » redessine le panneau.
  await bounded(read($, retryAtom))
  const retry = () => {
    knownSource = undefined
    paneCache = undefined
    parsedFiles.clear()
    paneLineCap = LINE_CAP
    // Un dessin trop gros (#414) : ce qui était déplié se replie, sinon le même dessin reviendrait.
    if (failure.kind === 'heavy') void setView($, () => ({ openGroups: [], moreGroups: [] }))
    void update($, retryAtom, v => v + 1)
  }
  const what =
    failure.kind === 'timeout' ? 'Le dessin a dépassé le temps que lui laisse l\'app.' : failure.kind === 'heavy' ? 'Le dessin est trop gros pour l\'app, qui ne l\'afficherait pas.' : 'Une erreur a interrompu le dessin.'
  const waiting = failure.stage ? `Le dessin attendait encore : ${failure.stage}.` : ''
  return (
    <Box flexDirection="column" gap={SPACE.block} paddingX={SPACE.screen} paddingTop="sm">
      <Text weight="semibold" {...(palette ? { color: palette.late } : { color: 'error' })}>Le panneau n'a pas pu se dessiner</Text>
      <Text wrap="wrap" {...(palette ? { color: palette.text2 } : {})}>{what}</Text>
      {waiting !== '' && <Text wrap="wrap" {...(palette ? { color: palette.text2 } : {})}>{waiting}</Text>}
      {failure.message !== '' && <Text mono size="caption" wrap="wrap">{failure.message}</Text>}
      <Text size="caption" {...(palette ? { color: palette.text2 } : {})}>{`Version du plugin : roadmap ${version}`}</Text>
      <Box flexDirection="row">
        <Button key="pane-error-retry" label="Réessayer" onPress={retry} />
      </Box>
      <Text size="caption" wrap="wrap" {...(palette ? { color: palette.text2 } : {})}>Une capture de ce cadre suffit pour corriger le panneau.</Text>
    </Box>
  )
}

/** Une action de l'accueil (#141) : ce que lit son bouton, à la place du scan entier. */
export async function maestroActionText($: EngineInterface, action: MaestroAction): Promise<string> {
  if (action === 'lancer') return maestroText($, false, 'launch')
  if (action === 'sessions') return maestroText($, false, 'sessions')
  const source = await sourceNow($)
  if (!source) return noRoadmapText($)
  void openPane($, source)
  const data = await brandData($)
  if (!data) throw new Error('roadmap illisible')
  const today = todayOf(await $.clock.now())
  const me = source.me ?? []
  // La journée et les relances de l'axe de la session (#239).
  const axis = await sessionAxis($)
  const tasks = onAxis(data.tasks, axis)
  if (action === 'journee') return withAxisNote(maestroDayContext({ source, sections: todaySections(tasks, today, me), titleOf: data.short, today }), axis)
  const relanceDays = projectSettings(source).relanceDays
  return withAxisNote(maestroRelaunchContext({ source, tasks: tasks.filter(t => isToRelaunch(t, today, me, relanceDays)), titleOf: data.short, today, me }), axis)
}

/**
 * Un bouton de l'accueil envoie son message au nom de la personne (#141). Parti d'un clic, l'envoi
 * sauterait les hooks de ce plugin (#140) : il attend dans la boîte d'envoi, que le dessin du panneau
 * vide ; le panneau se redessine tout de suite.
 */
export async function submitWelcome($: EngineInterface, text: string): Promise<void> {
  queueSubmit($, text)
  await update($, liveVersionAtom, v => v + 1)
}

/** Sans outil de lancement utilisable, la demande part à Claude dans la conversation en cours. */
type LaunchBrief = { title: string; prompt: string; background: string; travail?: Travail; launch?: { modelId?: string; effort?: string } }

async function askClaude($: EngineInterface, brief: LaunchBrief, refusals: readonly string[] = [], note = viaClaudeNote(refusals)): Promise<void> {
  try {
    await submitLaunch($, brief, note, brief.travail ?? 'code')
  } catch (err) {
    await setView($, () => ({ launchNote: `Lancement impossible : ${err instanceof Error ? err.message : String(err)}` }))
  }
}

/**
 * Le lancement par Claude en attente d'envoi (#140). Un envoi parti d'un bouton du panneau saute tous
 * les hooks de ce plugin (vérifié au kit, 2026-10-30) : le hook prompt.submit n'y réduirait pas le
 * brief à une ligne. Le bouton dépose donc le texte ici, et le dessin du panneau qui suit l'envoie.
 */
let launchOutbox: string | undefined
/** Sans dessin du panneau dans ce délai, le lancement part quand même, le brief entier visible. */
const LAUNCH_FALLBACK_MS = 3000

/** Envoie le lancement en attente, une seule fois : depuis le dessin du panneau, ou le secours ; au nom de la personne (#170). */
export function sendLaunch($: EngineInterface, text?: string): void {
  if (launchOutbox === undefined || (text !== undefined && launchOutbox !== text)) return
  const out = launchOutbox
  launchOutbox = undefined
  void $.prompt.submit(panelSubmit(out)).catch(() => undefined)
}

/** Dépose un envoi dans la boîte d'envoi : le prochain dessin du panneau l'envoie, sinon le secours. */
export function queueSubmit($: EngineInterface, text: string): void {
  launchOutbox = text
  try {
    $.clock.after(LAUNCH_FALLBACK_MS, () => sendLaunch($, text))
  } catch {
    // horloge refusée : le prochain dessin du panneau l'envoie seul
  }
}

async function submitLaunch($: EngineInterface, brief: LaunchBrief, note: string, travail: Travail = 'code'): Promise<void> {
  // La conversation n'en montre que la première ligne : le hook prompt.submit passe le reste en contexte (#140).
  const text = launchPrompt(
    brief.title,
    [
      `Propose cette session sous forme de carte (${cardTool(brief.launch ? brief.launch.effort : LAUNCH_EFFORTS.has(settings.launchEffort) ? settings.launchEffort : undefined, travail, brief.launch ? brief.launch.modelId : launchModelId())}), titre « ${brief.title} », avec ce brief. Pose la carte sans essayer de la lancer, puis réponds en une phrase au plus :`,
      '',
      brief.prompt,
      '',
      `Contexte : ${brief.background}`,
    ].join('\n'),
  )
  queueSubmit($, text)
  // La note change la vue : le panneau se redessine et envoie le lancement.
  await setView($, () => ({ launchNote: note }))
}

/**
 * Montre la session d'une tâche : dans la fenêtre si cette session l'a lancée, sinon par son lien
 * (qui ouvre l'app sur elle), sinon un mot dit où la trouver.
 *
 * L'outil part en premier, sans rien lire ni écrire devant (2026-10-23 : la note vidée d'abord
 * coûtait un aller-retour d'état avant l'appel) ; la note se vide après, sans être attendue. Le
 * relevé dit le chemin pris et le temps du clic au retour de l'outil.
 */
/** Le mode de cette session, lu de la dernière liste des sessions (#374) : sans appel d'outil, qu'un clic ne peut pas faire en mode auto. */
function ownListedMode(): string | undefined {
  const id = ownSession?.id
  const row = lastListRows.find(r => (r as { sessionId?: unknown }).sessionId === id) as { permissionMode?: unknown } | undefined
  return typeof row?.permissionMode === 'string' && row.permissionMode !== '' ? row.permissionMode : undefined
}

/**
 * Ouvre une session : l'outil de l'app, puis son lien `claude://`, puis la note (#374, `openSteps`). Rend la voie
 * qui a servi ; `note` : rien n'a pu l'ouvrir, la note du panneau dit la barre latérale.
 */
export async function openSession($: EngineInterface, entry: LiveEntry): Promise<OpenRow['via']> {
  const press = lastPress
  const from = press?.at ?? tick()
  const opened = (via: OpenRow['via']) => {
    pushPerf({ mod: PERF_MOD, at: tick(), kind: 'open', ...(press ? { press: press.id } : {}), openMs: tick() - from, via })
    perfFlush?.()
    return via
  }
  const autoRefused = autoModeRefusal !== undefined && tick() - autoModeRefusal.at < AUTO_MODE_SKIP_MS
  for (const step of openSteps({ mode: ownListedMode(), ...(entry.link ? { link: entry.link } : {}), autoRefused })) {
    if (step === 'focus' && entry.sessionId) {
      try {
        const ran = await $.tool.call({ tool: OPEN_SESSION_TOOL, session_id: entry.sessionId, target: 'focus' })
        if (ran.deny === undefined && !ran.isError) {
          void setView($, () => ({ openAt: '', openNote: '' })).catch(() => undefined)
          return opened('focus')
        }
        const why = ran.deny ?? ran.text ?? ''
        if (isAutoModeRefusal(why)) autoModeRefusal = { at: tick(), text: why }
      } catch {
        // outil absent : repli plus bas
      }
    }
    if (step === 'link' && entry.link) {
      try {
        const ran = await $.process.run(['open', entry.link])
        if (ran.exitCode === 0) {
          void setView($, () => ({ openAt: '', openNote: '' })).catch(() => undefined)
          return opened('link')
        }
      } catch {
        // `open` refusé : la note
      }
    }
  }
  await setView($, () => ({ openAt: '', openNote: `Session « ${entry.title} » : ouvre-la depuis la barre latérale.` }))
  return opened('note')
}

/**
 * L'archivage de sa propre session depuis la fiche (#336) : la roadmap est relue au clic, et la ligne doit
 * être close ; sinon la note du refus, sans appel à l'outil.
 */
export async function archiveSelf($: EngineInterface, source: Source, task: { id?: string }, own: { id?: string; title?: string }): Promise<void> {
  const note = (openNote: string) => setView($, () => ({ openAt: '', openNote }))
  if (!own.id) return await note('Session introuvable : archivage impossible.')
  let state: Parameters<typeof selfArchiveRefusal>[1]
  try {
    const now = await roadmapNow($, source)
    state = ownLineState(task.id, now.open, now.done).state
  } catch {
    return await note('Roadmap illisible : archivage suspendu.')
  }
  const refusal = selfArchiveRefusal(task.id ?? '?', state, task.prefix)
  if (refusal !== undefined) return await note(refusal)
  await archiveSession($, `session:${own.id}`, { sessionId: own.id, startedAt: Date.now(), title: own.title ?? task.id ?? '' })
}

/**
 * Archive la session d'une tâche faite. L'archivage se défait depuis la barre latérale ; la tâche
 * cesse aussitôt de pointer vers la session.
 */
/**
 * #601 : l'app refuse tout appel d'outil parti d'un clic du panneau en mode Auto (#248). Là, ou après un premier refus du
 * contrôle du mode auto, le panneau ne retente pas : la demande part à Claude, qui appelle `archive_session` au tour suivant.
 * `batch` : la bande « Finies » les rassemble en une seule demande ; seule, la demande part ici. Un autre refus se dit en
 * mots simples (`archiveRefusalWhy`).
 */
type ArchiveOutcome = 'archived' | 'asked' | { why: string }
const AUTO_MODE_WHY = 'auto mode classifier'
export async function archiveSession($: EngineInterface, key: string, entry: LiveEntry, batch?: LiveEntry[]): Promise<ArchiveOutcome> {
  await setView($, () => ({ openAt: '', openNote: '' }))
  if (!entry.sessionId) return { why: 'session introuvable' }
  const askClaude = async (): Promise<'asked'> => {
    if (batch) batch.push(entry)
    else {
      queueSubmit($, archiveAskText([{ sessionId: entry.sessionId ?? '', title: entry.title }]))
      // La note redessine le panneau, et ce dessin envoie le message.
      await setView($, () => ({ openAt: '', openNote: `Archivage demandé à Claude dans la conversation (${archiveRefusalWhy(autoModeRefusal?.text ?? AUTO_MODE_WHY)}).` }))
    }
    return 'asked'
  }
  if (autoModeRefusal !== undefined && tick() - autoModeRefusal.at < AUTO_MODE_SKIP_MS) return await askClaude()
  if ((await ownMode($)) === 'auto') {
    autoModeRefusal = { at: tick(), text: AUTO_MODE_WHY }
    return await askClaude()
  }
  try {
    const ran = await $.tool.call({ tool: ARCHIVE_SESSION_TOOL, session_id: entry.sessionId })
    if (ran.deny !== undefined || ran.isError) {
      const why = ran.deny ?? ran.text ?? ''
      if (isAutoModeRefusal(why)) {
        autoModeRefusal = { at: tick(), text: why }
        return await askClaude()
      }
      const plain = archiveRefusalWhy(why)
      await setView($, () => ({ openAt: '', openNote: `Archivage refusé : ${plain}.` }))
      return { why: plain }
    }
    // La session est archivée : le panneau cesse d'y pointer tout de suite, puis oublie son suivi ; la
    // bande de Maestro la compte archivée avant la relecture des sessions (#174).
    archivedSessionIds.add(entry.sessionId)
    liveStatus.set(key, 'closed')
    // #313 : la session archivée libère son worktree ; sa branche fusionnée part au ménage qui suit.
    sweepAfterArchive($, await sourceNow($).catch(() => undefined))
    for (const [k, v] of sessionMatches) if (v.sessionId === entry.sessionId) sessionMatches.delete(k)
    await setView($, () => ({ openAt: '', openNote: `Session « ${entry.title} » archivée.` }))
    await update($, liveVersionAtom, v => v + 1)
    try {
      const live = await loadLive($)
      for (const k of Object.keys(live)) if (live[k]?.sessionId === entry.sessionId) delete live[k]
      await storeSet($, LIVE_KEY, live)
      liveMemo = undefined
      await update($, liveVersionAtom, v => v + 1)
    } catch {
      // stockage indisponible : l'entrée reste, marquée close ; le sondage suivant la retire
    }
    return 'archived'
  } catch (err) {
    await setView($, () => ({ openAt: '', openNote: `Archivage impossible : ${err instanceof Error ? err.message : String(err)}` }))
    return { why: 'l’app n’a pas répondu' }
  }
}

/**
 * #674 : à la fin d'un tour, la session note au store si son dernier message attend la personne (`awaitsPerson`), pour que
 * l'archivage d'office d'une clôture la laisse ouverte. `why` calculé d'avance (le Stop qui a relancé Claude, #307) l'emporte
 * sur celui de la réponse. Une clé déjà à la même raison ne se réécrit pas (`at` changerait à chaque tour). Ne lève jamais.
 */
export async function noteAwaitsPerson($: EngineInterface, answer: string | undefined, box?: string, earlier?: string, before?: string): Promise<void> {
  try {
    const id = (await readOwnSession($)).id
    if (id === undefined) return
    const why = awaitsPerson(answer, box) ?? earlier
    const key = awaitsPersonKey(id)
    const held = await storeGet($, key).catch(() => undefined)
    // RM-902 : une question sans réponse tient d'un tour à l'autre ; seule sa réponse, ou « Question levée », la retire.
    const said = [before, answer].filter((t): t is string => typeof t === 'string').join('\n')
    const mark = awaitedAfterTurn(held, { ...(why !== undefined ? { why } : {}), questions: questionsAsked(said, box), lifted: questionLifted(said) }, await $.clock.now())
    if (mark === undefined) return await storeDelete($, key)
    const same = (m: unknown) => JSON.stringify([(m as { why?: unknown } | null)?.why, awaitedQuestions(m)])
    if (held && typeof held === 'object' && same(held) === same(mark)) return
    await storeSet($, key, mark)
  } catch {
    // stockage indisponible : le repère reste tel quel, l'archivage d'office se décidera sans lui
  }
}

/**
 * #678 : la session d'une tâche (titre « #N · … ») garde au store le point de reprise de son message qui attend la personne :
 * quand une heure passe sans réponse, Maestro la met en sommeil (l'archive) et une session neuve repart de ce point au lieu
 * de relire toute la conversation. `awaits` (décidé par l'appelant : `awaitsPerson`, ou l'appel du formulaire) l'écrit, la
 * clé par projet et tâche ; sinon un tour qui n'attend rien la retire. Une écriture identique ne se refait pas (`at` garde
 * l'heure de la première question). Une session sans titre de tâche ou sans projet n'écrit rien. Ne lève jamais.
 */
export async function noteResumePoint($: EngineInterface, text: string | undefined, awaits: boolean, fallback?: string): Promise<void> {
  try {
    const own = await readOwnSession($)
    const taskId = sessionTitleId(own.title)
    if (own.id === undefined || taskId === undefined) return
    const source = await sourceNow($)
    if (!source) return
    const key = resumePointKey(source.name, taskId)
    const held = await storeGet($, key).catch(() => undefined)
    if (!awaits) {
      if (held !== undefined && held !== null && (typeof held !== 'object' || Object.keys(held).length > 0)) await storeDelete($, key)
      return
    }
    const parsed = resumePointOf(text, fallback)
    if (!parsed) return
    const where = parsed.where ?? (await $.session.cwd())
    const point = { question: parsed.question, ...(where ? { where } : {}), ...(parsed.next ? { next: parsed.next } : {}) }
    const old = readResumePoint(held)
    if (old && old.session === own.id && old.question === point.question && old.where === point.where && old.next === point.next) return
    await storeSet($, key, { ...point, at: await $.clock.now(), session: own.id })
  } catch {
    // stockage ou horloge indisponibles : le point reste tel quel, Maestro jugera sans lui
  }
}

/**
 * La partie de l'archivage à la clôture (#669) commune à l'écriture de `tasks.py` et au livreur (RM-881) : les sessions
 * finies des lignes `ids` vraiment closes, sauf rendu (#455), message qui attend la personne (#674), épinglée ou autre
 * projet. Rien quand la roadmap ou la liste ne se lit pas ; lève comme ses appels.
 */
async function archiveLines($: EngineInterface, source: Source, ids: readonly string[]) {
  const [openTasks, doneTasks] = await Promise.all([load($, files(source).open, 'ROADMAP.md'), load($, files(source).done, 'ROADMAP-fait.md')])
  if (typeof openTasks === 'string' || typeof doneTasks === 'string') return undefined
  const openIds = new Set(openTasks.map(t => t.id).filter((x): x is string => x !== undefined))
  const closed = doneTasks.filter(t => t.id !== undefined && ids.includes(t.id) && !openIds.has(t.id))
  if (closed.length === 0) return { archived: [], asModel: [], refused: [] }
  // #455 : une tâche de rendu (une page de maquettes dans son chantier) donne la consigne de capture après la publication :
  // sa session reste ouverte, au clic de BBR.
  const rendu = new Set<string>()
  for (const t of closed) {
    if (!t.spec) continue
    const page = `${source.root ?? source.dir}/${t.spec.replace(/\/+$/, '')}/maquettes.html`
    if (await $.fs.exists(page).catch(() => false)) rendu.add(t.id!)
  }
  const listed = await sessionCall($, { tool: LIST_SESSIONS_TOOL, limit: listLimit })
  if (listed.deny !== undefined || listed.isError || !listed.text) return undefined
  const rows: unknown = JSON.parse(listed.text)
  if (!Array.isArray(rows)) return undefined
  const own = await readOwnSession($).catch(() => undefined)
  // RM-871 : une session épinglée par le plugin pour ses lots, sa ligne close, se désépingle et se range comme les autres.
  for (const r of rows as { sessionId?: unknown; title?: unknown; pinned?: unknown; isRunning?: unknown }[]) {
    const id = r?.pinned === true && r.isRunning === false && typeof r.title === 'string' ? sessionTitleId(r.title) : undefined
    if (id !== undefined && ids.includes(id) && typeof r.sessionId === 'string' && (await dropLotsPin($, r.sessionId))) r.pinned = false
  }
  const all = finishedOpenSessions(rows, { done: new Set(closed.map(t => t.id!)), open: openIds, match: source.match, selfId: own?.id })
  if (all.length === 0) return { archived: [], asModel: [], refused: [] }
  const refused: { title: string; why: string; sessionId?: string }[] = all
    .filter(s => rendu.has(s.id))
    .map(s => ({ title: s.title, why: 'task de rendu, elle donne la consigne de capture après la publication (#455)' }))
  // #674 : une session dont le dernier message attend encore la personne reste ouverte (le repère de sa fin de tour).
  const waiting = new Map<string, string>()
  for (const s of all) {
    if (rendu.has(s.id)) continue
    const mark = await storeGet($, awaitsPersonKey(s.sessionId)).catch(() => undefined)
    const why = mark && typeof mark === 'object' ? (mark as { why?: unknown }).why : undefined
    // RM-902 : la question elle-même, posée au dernier message ou avant.
    const questions = (mark as { questions?: unknown } | undefined)?.questions !== undefined ? awaitedQuestions(mark) : []
    if (typeof why === 'string') waiting.set(s.sessionId, questions.length > 0 ? `une question attend ${person()} : ${questions.map(q => `« ${clip(q.replace(/[`\s]+/g, ' '), 160)} »`).join(' ; ')}` : `son dernier message attend ${person()} (${why})`)
  }
  for (const s of all) {
    const why = waiting.get(s.sessionId)
    if (why !== undefined) refused.push({ title: s.title, sessionId: s.sessionId, why })
  }
  const found = all.filter(s => !rendu.has(s.id) && !waiting.has(s.sessionId))
  const asModel: typeof found = []
  const archived: string[] = []
  const viaModel =
    (autoModeRefusal !== undefined && tick() - autoModeRefusal.at < AUTO_MODE_SKIP_MS) || (await ownMode($)) === 'auto'
  if (viaModel) asModel.push(...found)
  else {
    for (const s of found) {
      // RM-857 : livrée et close, la session n'est plus suivie du téléphone ; un refus ne retient pas l'archivage.
      await $.tool.call({ tool: SET_REMOTE_TOOL, session_id: s.sessionId, enabled: false }).catch(() => undefined)
      const ran = await $.tool.call({ tool: ARCHIVE_SESSION_TOOL, session_id: s.sessionId })
      if (ran.deny !== undefined || ran.isError) {
        const why = ran.deny ?? ran.text ?? ''
        if (isAutoModeRefusal(why)) {
          autoModeRefusal = { at: tick(), text: why }
          asModel.push(s)
        } else refused.push({ title: s.title, why: archiveRefusalWhy(why) })
        continue
      }
      archivedSessionIds.add(s.sessionId)
      for (const [k, v] of sessionMatches) if (v.sessionId === s.sessionId) sessionMatches.delete(k)
      archived.push(s.title)
    }
    if (archived.length > 0) {
      sweepAfterArchive($, source)
      await update($, liveVersionAtom, v => v + 1)
    }
  }
  return { archived, asModel, refused }
}

/**
 * #669 : à la clôture de lignes par `tasks.py write --apply`, archive d'office, sans tour de modèle, les sessions finies de ces
 * seules lignes (`finishedOpenSessions`). Rend les lignes de contexte à joindre au résultat de la commande : ce qui a été
 * archivé, et, quand le plugin ne peut pas archiver lui-même (mode Auto, refus du contrôle du mode auto), la consigne qui
 * demande au modèle d'appeler `archive_session` dans le même tour. Un refus de l'app se dit en une ligne, la session reste
 * dans la bande « Finies ». Ne lève jamais.
 */
export async function archiveClosedSessions($: EngineInterface, ids: readonly string[], command: string): Promise<string[]> {
  if (ids.length === 0) return []
  try {
    const source = await sourceNow($)
    if (!source) return []
    // Relecture du gardien (PR 230) : la roadmap écrite doit être celle de ce projet (sa racine ou son dossier de roadmap),
    // et chaque #N vraiment close ici : dans ROADMAP-fait, absente des ouvertes. Dans le doute, rien.
    const home = ((await homeDir($)) ?? '').replace(/\/+$/, '')
    const written = tasksWriteDirs(command, await $.session.cwd(), home)
    const mine = new Set([source.dir, source.root ?? source.dir, source.dir.replace(/\/[^/]+$/, '')].map(d => d.replace(/\/+$/, '')))
    if (written.length === 0 || written.some(d => !mine.has(d.replace(/\/+$/, '')))) return []
    const done = await archiveLines($, source, ids)
    if (!done) return []
    return [autoArchivedNote(done.archived), autoArchiveText(done.asModel, done.refused)].filter((l): l is string => l !== undefined)
  } catch (err) {
    return []
  }
}

/**
 * La session d'une tâche close, archivée comprise (#206, #302) : lue à l'ouverture de sa fiche, une fois par
 * minute au plus. D'abord par l'index du store (`task-session-ids`) et `get_session`, une petite réponse ;
 * sinon par toute la liste, archivées comprises, que l'outil range dans un fichier quand elle est trop
 * grosse (#302 : 109 175 caractères dès 200 rangées) et qui se relit alors par `$.fs.read`. Cette lecture
 * remplit l'index de tout le projet. Un refus, une panne ou une réponse illisible se disent (`fail`).
 */
type TaskSessionLook = { row?: TaskSessionRow; fail?: string }
const taskSessions = new Map<string, TaskSessionLook & { at: number }>()
const taskSessionsAsked = new Set<string>()
const TASK_SESSION_MS = 60_000
/** Toutes les sessions de l'app, ou presque : BBR en avait 1 716 le 2026-11-04 (#302). */
const TASK_SESSION_LIMIT = 2000
const TASK_SESSION_IDS_KEY = 'task-session-ids'

async function loadTaskSessionIds($: EngineInterface): Promise<Record<string, string>> {
  const stored = await storeGet($, TASK_SESSION_IDS_KEY).catch(() => undefined)
  return typeof stored === 'object' && stored !== null ? (stored as Record<string, string>) : {}
}

/** La session de l'index, relue par sa fiche : rien quand elle n'y est pas ou ne se lit plus. */
async function indexedTaskSession($: EngineInterface, source: Source, t: Task, ids: Record<string, string>): Promise<TaskSessionRow | undefined> {
  const id = ids[`${source.name}:${t.id}`]
  if (id === undefined) return undefined
  try {
    const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: id })
    if (ran.deny !== undefined || ran.isError || !ran.text) return undefined
    return taskSessionRow(t, [JSON.parse(ran.text)], source.match)
  } catch {
    return undefined
  }
}

/**
 * Toute la liste des sessions, archivées comprises (#302) : relue par `$.fs.read` quand l'outil l'a rangée
 * dans un fichier. Sert la fiche d'une close et le contexte de l'arbre du brief (#237). Un refus, une
 * erreur ou une réponse illisible rendent leur cause, que l'appelant dit.
 */
async function allSessionRows($: EngineInterface): Promise<{ rows: unknown[] } | { fail: string }> {
  try {
    toolCalls++
    const ran = await $.tool.call({ tool: LIST_SESSIONS_TOOL, include_archived: true, limit: TASK_SESSION_LIMIT })
    if (ran.deny !== undefined) return { fail: `liste refusée${ran.deny ? ` (${ran.deny})` : ''}` }
    if (ran.isError) return { fail: ran.text || 'liste en erreur' }
    let read = sessionRowsOf(ran.text ?? '')
    if ('path' in read) read = sessionRowsOf(await $.fs.read(read.path))
    if ('error' in read) return { fail: read.error }
    if ('path' in read) return { fail: 'la liste des sessions est illisible' }
    return { rows: read.rows }
  } catch (err) {
    return { fail: err instanceof Error ? err.message : String(err) }
  }
}

/** Toute la liste des sessions (#302), et l'index du projet remis à jour. */
async function listedTaskSession($: EngineInterface, source: Source, t: Task, ids: Record<string, string>): Promise<TaskSessionLook> {
  try {
    const read = await allSessionRows($)
    if ('fail' in read) return { fail: read.fail }
    const found = taskSessionIndex(read.rows, source.match)
    const next = { ...ids }
    for (const [n, sid] of Object.entries(found)) next[`${source.name}:${n}`] = sid
    await storeSet($, TASK_SESSION_IDS_KEY, next).catch(() => undefined)
    const row = taskSessionRow(t, read.rows, source.match)
    return row ? { row } : {}
  } catch (err) {
    return { fail: err instanceof Error ? err.message : String(err) }
  }
}

export function taskSessionOf($: EngineInterface, source: Source, t: Task, now: number): TaskSessionLook | undefined {
  if (!t.done || !t.id) return undefined
  const key = `${source.name}:${t.id}`
  const kept = taskSessions.get(key)
  if ((!kept || now - kept.at > TASK_SESSION_MS) && !taskSessionsAsked.has(key)) {
    taskSessionsAsked.add(key)
    void (async () => {
      const ids = await loadTaskSessionIds($)
      const indexed = await indexedTaskSession($, source, t, ids)
      const look = indexed ? { row: indexed } : await listedTaskSession($, source, t, ids)
      taskSessions.set(key, { ...look, at: now })
      taskSessionsAsked.delete(key)
      await update($, liveVersionAtom, v => v + 1).catch(() => undefined)
    })()
  }
  return kept
}

/** La tâche dont la confirmation « désarchiver la session » est ouverte (#302), gardée aussi en mémoire : un clic ailleurs la referme. */
let reopenAskNow = ''

/** Un clic ailleurs que l'icône et sa confirmation referme la confirmation ouverte (#302). */
export async function closeReopenAsk($: EngineInterface, element: string): Promise<void> {
  if (reopenAskNow === '' || element.includes('reopen-')) return
  reopenAskNow = ''
  await setView($, () => ({ reopenAsk: '' }))
}

/** Ouvre ou referme la confirmation du désarchivage de la session de cette tâche (#302). */
export async function askReopen($: EngineInterface, key: string): Promise<void> {
  reopenAskNow = reopenAskNow === key ? '' : key
  await setView($, () => ({ reopenAsk: reopenAskNow }))
}

/** Le relevé du dernier ménage des branches (#313), au store : heure, branches parties, refus. */
const BRANCH_SWEEP_KEY = 'branch-sweep'
/** Au démarrage, un ménage au plus toutes les 10 minutes par projet ; après un archivage, toujours. */
const BRANCH_SWEEP_EVERY_MS = 10 * 60_000
/** Le délai entre un archivage et son ménage : l'app libère le worktree de la session une seconde après. */
const BRANCH_SWEEP_DELAYS_MS = [5_000, 30_000] as const
let sweeping = false

/**
 * Le ménage des branches (#313) : en mode code, l'option `pruneBranches` allumée, les branches fusionnées
 * dans la base que rien ne tient partent du Mac (`git branch -d`, qui refuse encore une branche non
 * fusionnée) puis de GitHub (un seul `git push origin --delete`). Décision : `branchesToPrune`. Rend la
 * ligne qui le dit, vide quand rien n'est parti.
 */
export async function sweepBranches($: EngineInterface, source: Source, why: 'start' | 'archive'): Promise<string> {
  if (!settings.pruneBranches || sweeping || taskWork(source) !== 'code') return ''
  sweeping = true
  try {
    const now = await $.clock.now()
    if (why === 'start') {
      const last = (await storeGet($, BRANCH_SWEEP_KEY).catch(() => undefined)) as { at?: number } | undefined
      if (typeof last?.at === 'number' && now - last.at < BRANCH_SWEEP_EVERY_MS) return ''
    }
    const run = (dir: string, ...args: string[]) => $.process.run(['git', '-C', dir, ...args], { timeoutMs: 60_000 })
    const listed = await run(source.root ?? source.dir, 'worktree', 'list', '--porcelain')
    if (listed.exitCode !== 0) return ''
    const main = /^worktree (.+)$/m.exec(listed.stdout)?.[1]?.trim()
    if (!main) return ''
    const current = (await run(main, 'rev-parse', '--abbrev-ref', 'HEAD')).stdout.trim()
    const base = ['main', 'master'].find(b => b === current)
    if (!base) return ''
    const baseTip = (await run(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${base}`)).stdout.trim()
    const hasOrigin = (await run(main, 'remote')).stdout.split('\n').some(r => r.trim() === 'origin')
    if (hasOrigin) await run(main, 'fetch', '--prune', '--quiet', 'origin')
    const format = '--format=%(objectname) %(refname)'
    const refs = await run(main, 'for-each-ref', '--merged', base, format, 'refs/heads')
    if (refs.exitCode !== 0 || !baseTip) return ''
    // Sur GitHub, une branche ne part que fusionnée dans la base de GitHub elle-même : un main local en
    // avance, pas encore poussé, ne suffit pas.
    const remoteRefs = hasOrigin ? await run(main, 'for-each-ref', '--merged', `origin/${base}`, format, 'refs/remotes/origin') : undefined
    const open = await load($, files(source).open, 'ROADMAP.md')
    const plan = branchesToPrune({
      base,
      current,
      baseTip,
      local: parseRefTips(refs.stdout, 'refs/heads/'),
      remote: remoteRefs?.exitCode === 0 ? parseRefTips(remoteRefs.stdout, 'refs/remotes/origin/') : new Map(),
      held: parseWorktreeBranches(listed.stdout),
      open: typeof open === 'string' ? [] : openBranchesOf(open),
    })
    if (typeof open === 'string') return '' // roadmap illisible : on ne sait pas ce que tiennent les lignes ouvertes
    const local: string[] = []
    const failed: string[] = []
    for (const name of plan.local) ((await run(main, 'branch', '-d', '--', name)).exitCode === 0 ? local : failed).push(name)
    let remote: string[] = []
    if (plan.remote.length > 0) {
      // Des refspecs complets (`:refs/heads/<nom>`) : un nom ne se lit jamais comme une option.
      const pushed = await run(main, 'push', 'origin', ...plan.remote.map(n => `:refs/heads/${n}`))
      remote = pushed.exitCode === 0 ? plan.remote : []
      if (pushed.exitCode !== 0) failed.push(...plan.remote.map(n => `origin/${n}`))
    }
    await storeSet($, BRANCH_SWEEP_KEY, { at: now, why, local, remote, failed, kept: plan.kept.length }).catch(() => undefined)
    return sweepNote({ local, remote, failed })
  } catch {
    return ''
  } finally {
    sweeping = false
  }
}

/** Le ménage qui suit un archivage (#313) : après la libération du worktree, puis une seconde fois plus tard. */
export function sweepAfterArchive($: EngineInterface, source: Source | undefined): void {
  if (!source || !settings.pruneBranches || taskWork(source) !== 'code') return
  for (const ms of BRANCH_SWEEP_DELAYS_MS) {
    try {
      $.clock.after(ms, () => {
        void sweepBranches($, source, 'archive').then(note => {
          if (note) $.ui.toast(note)
        })
      })
    } catch {
      // horloge indisponible : le démarrage suivant fera le ménage
    }
  }
}

/**
 * « Rouvrir la session » d'une tâche close (#206 ; confirmée depuis #302) : désarchive sa session, puis l'ouvre comme
 * « Ouvrir la session » (le lien, quand l'app ne la range pas d'ici). Un refus s'écrit sous la fiche.
 */
export async function reopenSession($: EngineInterface, source: Source, t: Task, row: TaskSessionRow, now: number): Promise<void> {
  reopenAskNow = ''
  await setView($, () => ({ openAt: '', openNote: '', reopenAsk: '' }))
  // #313 : l'app rattache un worktree à la branche de la session par son nom ; supprimée par le ménage,
  // elle se recrée d'abord depuis la base, où son travail est déjà fusionné.
  const branch = row.branch ?? t.branche
  if (branch) await restoreBranch($, source, branch)
  let outcome: ReturnType<typeof reopenOutcome>
  try {
    outcome = reopenOutcome(await $.tool.call({ tool: UNARCHIVE_SESSION_TOOL, session_id: row.sessionId }))
  } catch (err) {
    outcome = { open: false, note: `Réouverture impossible : ${err instanceof Error ? err.message : String(err)}` }
  }
  if (!outcome.open) return void (await setView($, () => ({ openAt: '', openNote: outcome.note })))
  archivedSessionIds.delete(row.sessionId)
  taskSessions.set(`${source.name}:${t.id}`, { row: { ...row, isArchived: false }, at: now })
  await update($, liveVersionAtom, v => v + 1)
  await openSession($, { sessionId: row.sessionId, startedAt: now, title: row.title, ...(row.link ? { link: row.link } : {}) })
}

/**
 * La branche d'une session qu'on rouvre (#313) : présente, rien ; absente (le ménage l'a supprimée),
 * recréée à la pointe de la base (`main`, sinon `master`) dans le dossier principal. Un nom qui se lirait
 * comme une option n'est jamais passé à git. Un échec n'empêche pas la réouverture.
 */
async function restoreBranch($: EngineInterface, source: Source, name: string): Promise<void> {
  if (name.startsWith('-')) return
  try {
    const run = (dir: string, ...args: string[]) => $.process.run(['git', '-C', dir, ...args], { timeoutMs: 30_000 })
    const dir = source.root ?? source.dir
    const listed = await run(dir, 'worktree', 'list', '--porcelain')
    const main = (listed.exitCode === 0 ? /^worktree (.+)$/m.exec(listed.stdout)?.[1]?.trim() : undefined) || dir
    if ((await run(main, 'show-ref', '--verify', '--quiet', `refs/heads/${name}`)).exitCode === 0) return
    for (const base of ['main', 'master']) {
      if ((await run(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${base}`)).exitCode !== 0) continue
      await run(main, 'branch', name, base)
      return
    }
  } catch {
    // git indisponible : l'app dira elle-même si la branche manque
  }
}

/** Un /compact lancé par la barre et pas encore répondu : un second clic n'en lance pas un autre (#197). */
let compactAsked = false

/**
 * « Compacter » de la barre de Maestro (#197) : /compact comme si la personne le tapait, mis en file
 * jusqu'au repos de la session. Un refus se dit en toast.
 */
export async function compactFromBand($: EngineInterface): Promise<void> {
  if (compactAsked) return
  compactAsked = true
  try {
    await $.command.run({ command: 'compact' })
    // Parti d'un bouton, l'appel saute les hooks du plugin, `command.run` compris : le % se relit ici (#491).
    await rereadBandContext($)
  } catch (err) {
    $.ui.toast(`Compaction impossible : ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    compactAsked = false
  }
}

/**
 * Le compactage au-delà du seuil (#657), à la fin d'un tour du fil principal : le contexte du dernier appel passe
 * 350 k par défaut (Maestro et le gardien : 250 k ; seuils et interrupteurs réglables, #664), /compact se met en file avec ce que le résumé garde (`compactArgs`), et un
 * toast le dit, hors du contexte. Le plancher (`compactFloorAtom`) retient la suivante tant que le contexte n'a pas
 * repris 100 k au-dessus de sa mesure d'après compactage. Usage ou fiche illisibles : rien.
 */
export async function compactPastThreshold($: EngineInterface): Promise<void> {
  try {
    // Coupé (« Partout » ou « Cette session », #664) : rien en file, le plancher reste tel quel.
    if (!settings.autoCompact || !(await readCompactHere($))) return
    const tokens = (await $.session.usage()).context.tokens
    const floor = compactFloorAfter(await read($, compactFloorAtom), tokens)
    let role: CompactRole = 'tache'
    try {
      const own = await readOwnSession($)
      role = isGardienSession(own.title) ? 'gardien' : (await ownIsMaestro($, own)) ? 'maestro' : 'tache'
    } catch {
      // fiche illisible : le seuil d'une tâche
    }
    const limits = compactLimits(settings)
    if (!compactDue({ tokens, role, floor, limits })) {
      await update($, compactFloorAtom, () => floor)
      return
    }
    await update($, compactFloorAtom, () => -1)
    $.ui.toast(compactToast(tokens ?? 0, compactThreshold(role, limits)))
    // En file jusqu'au repos de la session : jamais attendu ici, le tour n'est pas encore fini.
    void $.command.run({ command: 'compact', args: compactArgs(role) }).catch((err: unknown) => {
      $.ui.toast(`Compaction impossible : ${err instanceof Error ? err.message : String(err)}`)
    })
  } catch {
    // usage ou état illisibles : la fin du tour suivant relit
  }
}

/**
 * Après une compaction (#491) : la barre ne lit que la mesure de fin de tour, et un /compact ne finit aucun tour ; elle
 * disait 86 % pour 14 % réels jusqu'au message suivant. Le contexte relu remplace la mesure (`contextAfterCompact`),
 * ou la vide : la barre relit alors le contexte à son dessin. Par `session.compact`, sauté sous sec-default, par
 * `command.run` sur `compact` (/compact tapé, son secours) et au retour de « Compacter » (`compactFromBand`).
 */
export async function rereadBandContext($: EngineInterface): Promise<void> {
  try {
    const measured = (await $.session.usage().catch(() => undefined))?.context
    await update($, bandContextAtom, before => contextAfterCompact(before, measured))
  } catch {
    // état illisible : la fin du tour suivant récrit la mesure
  }
}

/**
 * L'archivage d'une ligne de la bande ou du bloc (#174, #510 C8), une seule entrée pour le local, le cloud et la
 * mission (`archiveRoute`) : une ligne locale s'archive par sa session, par son suivi s'il y en a un ; une ligne cloud
 * ou de mission se cache (#408), puis sa session cloud s'archive par l'id que porte sa PR (#435) ou que Maestro a lu
 * au retour de la mission. L'app refuse, ou l'id manque : la note dit d'archiver dans la liste de gauche.
 */
export async function archiveTaskRow($: EngineInterface, t: BrandTask, now: number): Promise<void> {
  const route = archiveRoute(t)
  if (!route) return
  if (route.kind === 'local') {
    const live = await loadLive($).catch(() => ({}) as Record<string, LiveEntry>)
    const key = Object.keys(live).find(k => live[k]?.sessionId === route.sessionId)
    await archiveSession($, key ?? `session:${route.sessionId}`, (key ? live[key] : undefined) ?? { sessionId: route.sessionId, startedAt: now, title: t.label })
    return
  }
  const source = await sourceNow($).catch(() => undefined)
  if (!source) return
  await hideCloudRow($, t, source)
  let sessionId: string | undefined
  if (route.kind === 'mission') sessionId = route.sessionId
  else if (route.number !== undefined) {
    const repo = route.repo ?? (await cloudRepoOf($, source.root ?? source.dir, projectSettings(source).depot))
    const pr = repo === undefined ? undefined : await runGh($, ['pr', 'view', String(route.number), '-R', repo, '--json', 'body,comments'])
    sessionId = cloudSessionIdOf(pr)
  }
  const title = t.label
  if (sessionId === undefined) return setView($, () => ({ openAt: '', openNote: cloudArchiveNote(title, route.kind === 'mission' ? 'no-return' : 'no-id') }))
  let outcome: 'archived' | 'refused' = 'refused'
  try {
    const ran = await $.tool.call({ tool: ARCHIVE_SESSION_TOOL, session_id: sessionId })
    if (ran.deny === undefined && !ran.isError) outcome = 'archived'
  } catch {
    // outil absent ou en panne : la note dit où archiver
  }
  if (outcome === 'archived') archivedSessionIds.add(sessionId)
  await setView($, () => ({ openAt: '', openNote: cloudArchiveNote(title, outcome) }))
}

// --- Sessions cloud (#408, tâche 5) ----------------------------------------------------------------
// Une ligne `lieu:cloud` prise (`branche:`) n'a pas de session locale : le panneau lit sa PR par `gh`, une fois par
// minute au plus et pas du tout tant qu'aucune ligne ouverte n'est cloud ; `gh` absent ou en panne, tout est « inconnu ».

const CLOUD_PRS_KEY = 'cloud-prs'
const CLOUD_HIDDEN_KEY = 'cloud-hidden'
/** Les branches des lignes cloud vues ouvertes (`<dossier>|#<id>` → branche, #468) : une ligne close perd `branche:`. */
const CLOUD_SEEN_KEY = 'cloud-seen'
/** Au-delà, les plus anciennes branches vues s'oublient : une livrée ne se montre que 7 jours. */
const CLOUD_SEEN_MAX = 60
let cloudSeenMem: { at: number; map: Record<string, string> } | undefined
const CLOUD_PRS_MS = 60_000
// `body` : le lien de la session cloud, que `slimCloudPrs` seul garde (#583).
// `title` : le « #N » qui rattache à sa tâche une session cloud lancée par la carte native (#445).
const CLOUD_PR_FIELDS = 'headRefName,title,number,url,state,isDraft,mergeable,statusCheckRollup,createdAt,updatedAt,isCrossRepository,body'
let cloudPrsMem: { root: string; at: number; value: unknown } | undefined
let cloudPrsFlight: { root: string; run: Promise<unknown> } | undefined
let cloudHiddenMem: { at: number; keys: Set<string> } | undefined

/** `gh <args>` lancé par l'un de ses chemins connus, sa sortie JSON lue ; `undefined` s'il manque, refuse ou lève. */
async function runGh($: EngineInterface, args: string[]): Promise<unknown> {
  try {
    // Chaque chemin de `gh` en clair, pour que `tools/securite.py` lise le programme lancé (pas de variable en tête).
    const opts = { timeoutMs: 10_000 }
    const tries = [
      () => $.process.run(['gh', ...args], opts),
      () => $.process.run(['/opt/homebrew/bin/gh', ...args], opts),
      () => $.process.run(['/usr/local/bin/gh', ...args], opts),
    ]
    for (const attempt of tries) {
      let ran: Awaited<ReturnType<EngineInterface['process']['run']>>
      try {
        ran = await attempt()
      } catch {
        continue // cette commande ne démarre pas : la suivante
      }
      // Un `gh` qui a démarré et refusé (pas connecté, hors ligne) ne se relance pas par un autre chemin.
      return ran.exitCode === 0 ? (JSON.parse(ran.stdout) as unknown) : undefined
    }
  } catch {
    // illisible ou en panne : « état inconnu »
  }
  return undefined
}

/**
 * RM-886 : sur chaque entrée qui porte un `gate`, l'option de `gh pr merge` que son dépôt permet (`merge`) ; les réglages
 * d'un dépôt se lisent une fois par `read`, et jamais sans `gate`. Illisible : `--merge`. `depot` déclaré : `merge` commence
 * par son `-R`, le dossier du projet n'étant pas forcément ce dépôt.
 */
async function withMergeOption<T extends { gate?: unknown; repo?: string; word?: string }>($: EngineInterface, list: readonly T[], main: string, read: Map<string, Promise<unknown>>, depot?: string): Promise<(T & { merge?: string })[]> {
  return Promise.all(
    list.map(async e => {
      // La commande ne se dit que sur une « prête » (`word`), ou sur un rappel, qui n'en porte pas.
      // RM-890 : une « review » est au gardien, sans commande à dire : rien à lire du dépôt.
      if (!e.gate || e.gate === 'review' || (e.word !== undefined && e.word !== 'ready')) return e
      const repo = e.repo ?? main
      if (!read.has(repo)) read.set(repo, runGh($, ['api', `repos/${repo}`]))
      const option = mergeOption(await read.get(repo))
      return { ...e, merge: e.repo === undefined && depot ? `-R ${depot} ${option}` : option }
    }),
  )
}

/** `owner/repo` du dépôt du projet : `depot` de roadmap.json (#444), sinon l'origine git de `root` ; `undefined` sans `git` ou hors GitHub. */
async function cloudRepoOf($: EngineInterface, root: string, depot?: string): Promise<string | undefined> {
  if (depot !== undefined) return depot
  try {
    const remote = await $.process.run(['git', '-C', root, 'remote', 'get-url', 'origin'], { timeoutMs: 5_000 })
    return remote.exitCode === 0 ? githubRepoOf(remote.stdout) : undefined
  } catch {
    return undefined
  }
}

/** #722 : `owner/repo` du dépôt principal (`cloudRepoOf`) suivi des `depots` du projet, sans doublon (casse ignorée) ; `[]` sans dépôt principal. */
async function cloudReposOf($: EngineInterface, root: string, depot?: string, depots?: readonly string[]): Promise<string[]> {
  return ownReposOf(await cloudRepoOf($, root, depot), depots)
}

/** Le principal suivi des `depots`, sans doublon (casse ignorée) ; `[]` sans principal. */
function ownReposOf(main: string | undefined, depots?: readonly string[]): string[] {
  if (!main) return []
  const out = [main]
  for (const d of depots ?? []) if (!out.some(o => o.toLowerCase() === d.toLowerCase())) out.push(d)
  return out
}

/**
 * #722 : les PR ouvertes du dépôt principal et de chaque dépôt de `depots`, en une liste (`mergeRepoPrs`), pour le
 * réveil de Maestro et son relais. `undefined` : pas de dépôt, ou le principal illisible.
 */
async function readOpenCloudPrs($: EngineInterface, root: string, settings: { depot?: string; depots?: string[] }, branches: readonly string[] = []): Promise<{ prs: unknown[]; main: string } | undefined> {
  const repos = await cloudReposOf($, root, settings.depot, settings.depots)
  if (repos.length === 0) return undefined
  const lists = await Promise.all(
    repos.map(async repo => {
      const open = await runGh($, ['pr', 'list', '-R', repo, '--state', 'open', '--limit', '100', '--json', CLOUD_WAKE_PR_FIELDS])
      if (!Array.isArray(open)) return { repo, prs: open }
      // #759, #772 : les PR fusionnées de chaque branche de `mergedBranches` s'ajoutent à la liste du dépôt ; une lecture illisible n'en ajoute pas.
      const merged = await Promise.all(branches.map(branch => runGh($, ['pr', 'list', '-R', repo, '--head', branch, '--state', 'merged', '--limit', '3', '--json', CLOUD_WAKE_PR_FIELDS])))
      return { repo, prs: [...open, ...merged.flatMap(m => (Array.isArray(m) ? m : []))] }
    }),
  )
  const prs = mergeRepoPrs(lists)
  return prs === undefined ? undefined : { prs, main: repos[0] }
}

/**
 * #776 : le signal de clôture que `tasks.py` n'a pas posé (ligne close sans PR trouvée alors) : la session cloud qui y
 * parle encore le lit, sinon elle redit sa question chaque heure (#740 d'adBricks). Leur PR fusionnée se cherche dans
 * les dernières fusions de chaque dépôt, lues à part (une lecture par dépôt, jamais une par close) : elles ne nourrissent
 * que ce filet, pas le rattachement des lignes ouvertes. #777 : le réveil de Maestro et le relais d'une autre session
 * (`checkCloudRelay`) passent par lui ; un signal posté se relit sur la PR, et `closedSignalsDue` ne le redonne pas.
 */
async function postClosedSignals($: EngineInterface, closed: readonly ClosedTask[], prs: readonly unknown[], recentMerged: readonly unknown[], repo: string | undefined, now: number): Promise<void> {
  if (closed.length === 0) return
  for (const c of closedSignalsDue(closed, [...prs, ...recentMerged], now)) {
    const target = c.repo ?? repo
    if (!target) continue
    try {
      await runGh($, ['api', '-X', 'POST', `repos/${target}/issues/${c.pr}/comments`, '-f', `body=${c.body}`])
    } catch {
      // un envoi raté : le regard suivant réessaie
    }
  }
}

/** La clé d'une PR lue (#782) : son dépôt s'il est secondaire, et son numéro ; pour ne pas compter deux fois une PR. */
function cloudPrKey(p: unknown): string {
  const o = (p && typeof p === 'object' ? p : {}) as { repo?: unknown; number?: unknown }
  return `${typeof o.repo === 'string' ? o.repo : ''}#${String(o.number)}`
}

/** #782 : les PR lues, plus les fusionnées récentes qui demandent la clôture d'une ligne (`closureAskPrs`), sans doublon. */
function withClosureAsks(prs: readonly unknown[], recentMerged: readonly unknown[]): unknown[] {
  const known = new Set(prs.map(cloudPrKey))
  return [...prs, ...closureAskPrs(recentMerged).filter(p => !known.has(cloudPrKey(p)))]
}

/** #776 : les 30 dernières PR fusionnées de chaque dépôt suivi, en une liste (`mergeRepoPrs`) ; illisible : aucune. */
async function readRecentMergedPrs($: EngineInterface, root: string, settings: { depot?: string; depots?: string[] }): Promise<unknown[]> {
  const repos = await cloudReposOf($, root, settings.depot, settings.depots)
  const lists = await Promise.all(repos.map(async repo => ({ repo, prs: await runGh($, ['pr', 'list', '-R', repo, '--state', 'merged', '--limit', '30', '--json', CLOUD_WAKE_PR_FIELDS]) })))
  return mergeRepoPrs(lists) ?? []
}

/**
 * `gh pr list` du dépôt du projet et de chaque dépôt de `depots`, en une liste (`mergeRepoPrs`, RM-443) ; `undefined` si
 * `git` ou `gh` manquent, ne sont pas connectés ou lèvent sur le principal. Un autre dépôt illisible est sauté.
 */
async function runCloudGh($: EngineInterface, root: string, settings: { depot?: string; depots?: string[] }): Promise<unknown> {
  const repos = await cloudReposOf($, root, settings.depot, settings.depots)
  return mergeRepoPrs(await Promise.all(repos.map(async repo => ({ repo, prs: await runGh($, ['pr', 'list', '-R', repo, '--state', 'all', '--limit', '100', '--json', CLOUD_PR_FIELDS]) }))))
}

/**
 * Les PR du dépôt de `root`, gardées en mémoire et dans le fichier d'état `cloud-prs` du dossier (RM-817 ; sans HOME,
 * au store) 60 s : la minuterie de 3 s ne relance jamais `gh`, et les sessions ouvertes se partagent la lecture.
 * Jamais d'exception : `undefined` dit « inconnu ».
 */
export async function readCloudPrs($: EngineInterface, root: string, settings: { depot?: string; depots?: string[] }): Promise<unknown> {
  try {
    const now = await $.clock.now()
    if (cloudPrsMem && cloudPrsMem.root === root && now - cloudPrsMem.at < CLOUD_PRS_MS) return cloudPrsMem.value
    if (cloudPrsFlight && cloudPrsFlight.root === root) return await cloudPrsFlight.run
    const run = (async () => {
      const inFile = (await stateFile($, 'cloud-prs', root)) !== undefined
      const read = inFile ? await stateRead($, 'cloud-prs', root) : undefined
      const stored = inFile ? undefined : await storeGet($, CLOUD_PRS_KEY).catch(() => undefined)
      const entry = read?.state === 'ok' ? read.value : typeof stored === 'object' && stored !== null ? (stored as Record<string, unknown>)[root] : undefined
      const kept = (entry ?? undefined) as { at?: unknown; value?: unknown } | undefined
      if (kept && typeof kept.at === 'number' && now - kept.at >= 0 && now - kept.at < CLOUD_PRS_MS) {
        cloudPrsMem = { root, at: kept.at, value: kept.value }
        return kept.value
      }
      // #518 : seuls les champs lus se gardent (la sortie entière pesait 105 Ko).
      const value = slimCloudPrs(await runCloudGh($, root, settings))
      cloudPrsMem = { root, at: now, value }
      if (value !== undefined && inFile) await stateWrite($, 'cloud-prs', root, { at: now, value })
      else if (value !== undefined) {
        const all = typeof stored === 'object' && stored !== null ? { ...(stored as Record<string, unknown>) } : {}
        all[root] = { at: now, value }
        await storeSet($, CLOUD_PRS_KEY, all as StoreValue).catch(() => undefined)
      }
      return value
    })()
    cloudPrsFlight = { root, run }
    try {
      return await run
    } finally {
      cloudPrsFlight = undefined
    }
  } catch {
    return undefined
  }
}

/** La prise de chaque ligne cloud (#426), par `<dossier>|<branche>` : trouvée, elle ne change plus ; pas trouvée, relue après 60 s. */
const cloudTakeMem = new Map<string, { at?: number; read: number }>()

/**
 * La date de la prise des lignes cloud (#426) : le dernier commit de `ROADMAP.md` où `branche:<branche>` change de
 * compte (`cloudTakePickaxe`), lu par `git log`, une fois par branche. `git` absent, dossier hors git, prise pas encore
 * tirée sur ce clone : rien, relu au plus toutes les 60 s ; jamais d'exception.
 */
async function cloudTakes($: EngineInterface, dir: string, branches: readonly string[], now: number): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  await Promise.all(
    branches.map(async branche => {
      const key = `${dir}|${branche}`
      const kept = cloudTakeMem.get(key)
      if (kept && (kept.at !== undefined || now - kept.read < CLOUD_PRS_MS)) {
        if (kept.at !== undefined) out.set(branche, kept.at)
        return
      }
      let at: number | undefined
      try {
        const ran = await $.process.run(['git', '-C', dir, 'log', '-1', '--format=%ct', '--pickaxe-regex', '-S', cloudTakePickaxe(branche), '--', 'ROADMAP.md'], { timeoutMs: 5_000 })
        at = ran.exitCode === 0 ? cloudTakenAt(ran.stdout) : undefined
      } catch {
        at = undefined
      }
      cloudTakeMem.set(key, { at, read: now })
      if (at !== undefined) out.set(branche, at)
    }),
  )
  return out
}

/**
 * Les branches des lignes cloud déjà vues ouvertes (#468), relues au plus toutes les 60 s ; une ligne nouvelle s'y
 * ajoute, une seule écriture par changement. C'est par elles qu'une ligne close dans ROADMAP-fait, qui a perdu
 * `branche:`, retrouve sa PR et se montre livrée.
 */
async function cloudSeen($: EngineInterface, root: string, open: readonly Task[], now: number): Promise<Record<string, string>> {
  if (!cloudSeenMem || now - cloudSeenMem.at >= CLOUD_PRS_MS) {
    const stored = await storeGet($, CLOUD_SEEN_KEY).catch(() => undefined)
    const map: Record<string, string> = {}
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) for (const [k, v] of Object.entries(stored)) if (typeof v === 'string') map[k] = v
    cloudSeenMem = { at: now, map }
  }
  const map = cloudSeenMem.map
  const fresh = open.filter(t => t.id !== undefined && t.branche !== undefined && map[`${root}|#${t.id}`] !== t.branche)
  if (fresh.length > 0) {
    for (const t of fresh) {
      const key = `${root}|#${t.id}`
      delete map[key]
      map[key] = t.branche as string
    }
    const keys = Object.keys(map)
    for (const k of keys.slice(0, Math.max(0, keys.length - CLOUD_SEEN_MAX))) delete map[k]
    await storeSet($, CLOUD_SEEN_KEY, { ...map } as StoreValue).catch(() => undefined)
  }
  return map
}

/** Les lignes cloud fusionnées dont Bertrand a « archivé » la ligne (`<dossier>|#<id>`) ; relues au plus toutes les 60 s. */
async function cloudHidden($: EngineInterface, now: number): Promise<Set<string>> {
  if (cloudHiddenMem && now - cloudHiddenMem.at < CLOUD_PRS_MS) return cloudHiddenMem.keys
  const stored = await storeGet($, CLOUD_HIDDEN_KEY).catch(() => undefined)
  cloudHiddenMem = { at: now, keys: new Set(Array.isArray(stored) ? stored.filter((x): x is string => typeof x === 'string') : []) }
  return cloudHiddenMem.keys
}

/**
 * Les lignes cloud du projet pour le bloc « En cours » et la bande (`cloudBrandTasks`). Depuis #482 le cloud est ouvert
 * à tout projet : les PR se lisent même sans ligne cloud, une session lancée par la carte native, sans ligne
 * prise, s'y reconnaît au « #N » du titre de sa PR (#445). Le titre court de la tâche remplace son libellé ; une
 * fusionnée déjà archivée n'y est plus.
 */
export async function cloudTasksOf($: EngineInterface, source: Source, tasks: readonly Task[], short: (t: Task) => string, now: number): Promise<BrandTask[]> {
  const missions = await missionTasksOf($, source, tasks, short, now)
  const cloud = await prCloudTasksOf($, source, tasks, short, now)
  const rows = missions.length === 0 ? cloud : [...cloud.filter(c => !missions.some(m => m.id === c.id)), ...missions]
  // #813 : le préfixe du projet suit ses lignes cloud.
  return source.prefix ? rows.map(r => ({ ...r, prefix: source.prefix as string })) : rows
}

/**
 * #632 : les lignes cloud « en cours » du bloc et de la bande : celles de `cloudTasksOf` sans ce que le Centre de
 * contrôle a trié (la fusionnée en sort, comme la livrée), et sans la carte retirée au
 * « Ordinateur », jusqu'à ce que sa tâche bouge. La fiche d'une tâche garde `cloudTasksOf`.
 */
export async function runningCloudTasksOf($: EngineInterface, source: Source, tasks: readonly Task[], short: (t: Task) => string, now: number): Promise<BrandTask[]> {
  const rows = (await cloudTasksOf($, source, tasks, short, now)).filter(bt => !cloudLeavesRunning(bt))
  if (rows.length === 0) return rows
  const root = source.root ?? source.dir
  const marks = await controlRetiredNow($, now).catch(() => ({}) as ControlRetired)
  return rows.filter(bt => {
    const entry = controlCloudInputOf(bt, root, now)
    return !entry || !cloudRetiredNow(entry, marks)
  })
}

/** La jauge d'une ligne cloud : celle de sa PR, ou les trois étapes d'une mission (#469). */
export const cloudRowSteps = (t: { cloud: CloudPr; mission?: BrandTask['mission'] }) => (t.mission ? missionSteps(t.mission.state) : cloudSteps(t.cloud.state))
/** La bande d'état de la fiche d'une ligne cloud : celle de sa PR, ou celle de sa mission (#469). */
export const cloudRowFiche = (t: { cloud: CloudPr; mission?: BrandTask['mission'] }) => (t.mission ? missionFiche(t.mission.state, t.mission.phrase) : cloudFiche(t.cloud.state))

/**
 * #566 : « sans nouvelles · depuis le 12 à 18h40 » pour une ligne cloud dont la PR est ouverte et immobile depuis 12 h ;
 * rien pour une mission (sa PR n'est pas ce qui la fait avancer) ni pour une PR qui a bougé.
 */
export const cloudQuietWord = (t: { cloud?: CloudPr; mission?: BrandTask['mission'] }, now: number): string | undefined => {
  const at = t.mission ? undefined : cloudQuietSince(t.cloud, now)
  return at === undefined ? undefined : `sans nouvelles · ${quietSinceText(at, now)}`
}

/** Le fichier des missions d'un projet, relu seulement quand sa date ou sa taille change (#337), comme `loadParsed`. */
const missionsKept = new Map<string, { paths: string[]; stamp?: string; missions: Record<string, MissionEntry> }>()

/** Le fichier des prises de PR d'un projet (#723), relu seulement quand sa date ou sa taille change, comme `loadMissions`. */
const prisesKept = new Map<string, { path?: string; stamp?: string; prises: Record<string, PrHold> }>()

/**
 * Les prises de PR du projet (#723), écrites par `prise_pr.py` de la skill maestro : `.git/roadmap-prises-pr.json`, dans
 * le dossier git commun quand `.git` est un fichier (worktree, sous-module, RM-903), sinon `.claude/`.
 * Absent ou illisible : aucune prise, jamais d'exception.
 */
export async function loadPrises($: EngineInterface, root: string): Promise<Record<string, PrHold>> {
  let kept = prisesKept.get(root)
  if (kept?.path === undefined) {
    const kindOf = async (path: string): Promise<string | undefined> => (await $.fs.stat(path).catch(() => undefined))?.kind
    // Un `.git` absent ne se lit pas : un appel au moteur de trop par session au repos (RM-843, `budget-fond.test.tsx`).
    const git = await kindOf(`${root}/.git`)
    const gitDir = git === 'dir' ? `${root}/.git` : git === undefined ? undefined : commonGitDir(root, await readOr($, `${root}/.git`))
    const dir = gitDir ?? ((await kindOf(`${root}/.claude`)) === 'dir' ? `${root}/.claude` : undefined)
    kept = { ...(dir ? { path: `${dir}/${PRISES_PR_FILE}` } : {}), prises: {} }
    prisesKept.set(root, kept)
  }
  if (kept.path === undefined) return {}
  let stamp: string | undefined
  try {
    const st = await statOnce($, kept.path)
    stamp = `${st.mtimeMs}:${st.size}`
  } catch {
    stamp = undefined
  }
  if (stamp === undefined) {
    kept.stamp = undefined
    kept.prises = {}
  } else if (kept.stamp !== stamp) {
    kept.stamp = stamp
    kept.prises = parsePrises((await readOr($, kept.path)) ?? '')
  }
  return kept.prises
}

/** Le dossier des prises de PR : celui du livreur quand le projet livre par script (RM-894), pour que chacun voie les siennes. */
function holdRoot(source: Source): string {
  return delivers(source) ? deliveryRoot(source) : (source.root ?? source.dir)
}

/**
 * Les prises relues là où elles vivent, l'origin (RM-898), par `prise_pr.py lire`, qui remet aussi le fichier à jour : une
 * prise faite d'un autre Mac ou d'un bac à sable n'est pas encore dans le fichier. Une panne garde le fichier.
 */
async function freshPrises($: EngineInterface, root: string): Promise<Record<string, PrHold>> {
  const ran = await runPython($, [`${$.plugin.root}/skills/maestro/scripts/prise_pr.py`, 'lire', root], root, 20_000).catch(() => undefined)
  if (ran?.exitCode === 0 && ran.stdout.trimStart().startsWith('{')) return parsePrises(ran.stdout)
  return loadPrises($, root)
}

/** L'arrêt d'une session de la liste, d'après son identifiant (RM-857) et ce qu'elle a daté dans sa note (F360). */
async function stoppedRow($: EngineInterface, rows: readonly unknown[], id: string, now: number): Promise<ReturnType<typeof sessionStopped>> {
  return sessionStopped(rows.find(r => (r as { sessionId?: unknown } | null)?.sessionId === id), now, await stallNoteOf($, id))
}

/** Les numéros des tâches ouvertes : une prise dont la tâche est close ne compte plus (#723). */
function openTaskIds(tasks: readonly Pick<Task, 'id' | 'done'>[]): Set<string> {
  return new Set(tasks.flatMap(t => (!t.done && typeof t.id === 'string' ? [t.id] : [])))
}

/**
 * F412 : chaque PR visée, demandée à `prise_pr.py reservee` : revient-elle à la personne ? `refusal` : oui ; `blocked` :
 * rien ne le dit (GitHub muet, ni numéro ni branche) ; `named` : les PR trouvées par leur branche, pour les prises.
 */
async function reservedMerges($: EngineInterface, root: string, targets: readonly MergeTarget[], branches: readonly BranchMerge[]): Promise<{ refusal?: string; blocked?: string; named: MergeTarget[] }> {
  const script = `${$.plugin.root}/skills/maestro/scripts/prise_pr.py`
  const named: MergeTarget[] = []
  let blocked: string | undefined
  const asks: { args: string[]; what: string; byBranch: boolean }[] = []
  for (const t of targets) {
    if (t.unread !== undefined || t.disarm || unreadRepo([t]) !== undefined) continue
    asks.push({ args: ['--pr', t.repo ? `${t.repo}#${t.pr}` : String(t.pr)], what: `la PR ${t.pr}`, byBranch: false })
  }
  for (const b of branches) {
    if (b.branch === '' || (b.repo !== undefined && unreadRepo([{ pr: 1, repo: b.repo }]) !== undefined)) {
      blocked = 'Refusé (RM-880) : cette fusion ne nomme pas sa PR, rien ne dit si elle revient à la personne. Relance avec son numéro et son dépôt en clair : `gh pr merge N -R owner/repo`.'
      continue
    }
    asks.push({ args: ['--branche', b.branch, ...(b.repo ? ['--depot', b.repo] : [])], what: `la branche ${b.branch.slice(0, 80)}`, byBranch: true })
  }
  for (const ask of asks) {
    const ran = await runPython($, [script, 'reservee', root, ...ask.args], root, 30_000).catch(() => undefined)
    let said: { pr?: unknown; refus?: unknown } | undefined
    try {
      said = ran?.exitCode === 0 ? (JSON.parse(ran.stdout) as { pr?: unknown; refus?: unknown }) : undefined
    } catch {
      said = undefined
    }
    const key = /^(?:(.+)#)?([1-9]\d*)$/.exec(typeof said?.pr === 'string' ? said.pr : '')
    if (!key) {
      blocked = `Refusé (RM-880) : impossible de vérifier que ${ask.what} ne revient pas à la personne (${ran?.stderr.trim().split('\n').pop()?.slice(0, 200) || 'sans réponse'}). Relance ; si GitHub reste muet, donne-lui la commande.`
      continue
    }
    if (typeof said?.refus === 'string') return { refusal: `Refusé (RM-880) : ${said.refus} Ne la fusionne pas, par aucun autre chemin.`, named }
    if (ask.byBranch) named.push({ pr: Number(key[2]), ...(key[1] ? { repo: key[1] } : {}) })
  }
  return { ...(blocked !== undefined ? { blocked } : {}), named }
}

/**
 * La garde de la fusion (#723) : chez Maestro ou son gardien, `gh pr merge N` d'une PR tenue par l'autre (encore
 * ouvert), ou que personne ne tient quand un gardien est ouvert, est refusée, avec la commande qui la prend. Une
 * session de tâche passe. Maestro sans gardien ouvert fusionne une PR ordinaire sans la prendre, mais pas une PR qui
 * revient à la personne (F412). Une lecture qui échoue laisse passer, sauf celle-là : sans réponse de GitHub, la fusion
 * attend.
 */
export async function mergeHoldGuard($: EngineInterface, command: unknown): Promise<string | undefined> {
  const targets = prMergeTargets(command)
  const branches = prMergeBranches(command)
  if (targets.length === 0 && branches.length === 0) return undefined
  // Ce que GitHub n'a pas pu dire reste un refus, même si une lecture d'après échoue.
  let blocked: string | undefined
  try {
    const own = await readOwnSession($)
    // RM-871 : le rôle se lit au titre (un gardien sans parent est gardé aussi, F216), et les deux côtés se cherchent dans
    // tout le projet : un seul gardien pour tous ses Maestro.
    const me: HoldRole | undefined = isGardienSession(own.title) ? 'gardien' : (await maestroHere($)) ? 'maestro' : undefined
    if (me === undefined) return undefined
    const source = await sourceNow($)
    if (!source) return undefined
    const at = holdRoot(source)
    const reserved = await reservedMerges($, at, targets, branches)
    if (reserved.refusal !== undefined) return reserved.refusal
    const aimed = [...targets, ...reserved.named]
    const unread = unreadRepo(aimed)
    // F413 : ce qui ne se lit pas (GraphQL, `$N`) n'a pas pu être vérifié.
    blocked = reserved.blocked ?? (unread === undefined ? undefined : `Refusé (RM-880) : « ${unread.slice(0, 80)} » dans cette fusion ne se lit pas, rien ne dit si sa PR revient à la personne. Relance avec \`gh pr merge N -R owner/repo\`.`)
    const rows = (await readListRows($)).rows
    const gardien = me === 'maestro' && own.id !== undefined ? gardienOf(rows, own.id, source.match) : undefined
    const gardienOpen = me === 'gardien' || gardien !== undefined
    // RM-857 : un gardien arrêté depuis plus de 15 minutes laisse sa PR ; Maestro la prend d'abord par écrit.
    const stopped = gardien === undefined ? undefined : (await stoppedRow($, rows, gardien, await $.clock.now()))?.minutes
    const otherOpen = me === 'maestro' ? gardienOpen : maestroOpenFor(rows, typeof own.parent === 'string' && own.parent !== '' ? own.parent : undefined, source.match)
    const tasks = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof tasks === 'string') return blocked
    const root = source.root ?? source.dir
    // RM-443 : la prise d'une PR se cherche sous son dépôt ; le principal ne se lit que si un dépôt est nommé.
    const settings = projectSettings(source)
    const main = aimed.some(t => t.repo) ? await cloudRepoOf($, root, settings.depot) : undefined
    const prs = holdKeys(aimed, main, settings.depots)
    // #773 : toutes les prises, même d'une ligne close (une PR qui reprend un reste) ; la reprise garde `livePrises`.
    const prises = await freshPrises($, at)
    const held = mergeHoldRefusal({ prs, ...(unread !== undefined ? { unread } : {}), me, prises, openIds: openTaskIds(tasks), otherOpen, gardienOpen, ...(stopped !== undefined ? { stopped } : {}), ...(source.prefix ? { prefix: source.prefix } : {}), script: `${$.plugin.root}/skills/maestro/scripts/prise_pr.py`, dossier: at })
    return held ?? blocked
  } catch {
    return blocked
  }
}

/**
 * Les missions du fichier de Maestro (#469) : `roadmap-missions.json`, là où vit le cache de la reco (`sharedFiles`). Un projet qui n'a ni l'un ni l'autre, un fichier absent ou illisible : aucune mission connue, jamais d'exception.
 */
async function loadMissions($: EngineInterface, source: Source): Promise<Record<string, MissionEntry>> {
  const root = source.root ?? source.dir
  let kept = missionsKept.get(root)
  if (!kept?.paths.length) {
    kept = { paths: await sharedFiles($, root, MISSIONS_FILE), missions: {} }
    missionsKept.set(root, kept)
  }
  let found: string | undefined
  let stamp: string | undefined
  for (const path of kept.paths) {
    try {
      const st = await statOnce($, path)
      found = path
      stamp = `${path}:${st.mtimeMs}:${st.size}`
      break
    } catch {
      // absent : le repli
    }
  }
  if (found === undefined) {
    kept.stamp = undefined
    kept.missions = {}
  } else if (kept.stamp !== stamp) {
    kept.stamp = stamp
    kept.missions = parseMissions((await readOr($, found)) ?? '')
  }
  return kept.missions
}

/**
 * Les lignes de mission cloud du projet (#469) : rien, sans lire quoi que ce soit, tant qu'aucune ligne ouverte n'est
 * `qui:mission` + `lieu:cloud`. Une ligne close depuis moins de 7 jours compte si elle l'est restée, ou si le fichier
 * de Maestro connaît son numéro (une ligne close perd son `qui:` à la clôture) ; le fichier ne se lit alors que dans
 * un projet qui lance des missions (nature `projet`, ou ligne `travail:projet` d'un hybride, #508).
 */
async function missionTasksOf($: EngineInterface, source: Source, tasks: readonly Task[], short: (t: Task) => string, now: number): Promise<BrandTask[]> {
  const recent = (t: Task) => t.done && t.fait !== undefined && now - Date.parse(t.fait.slice(0, 10)) <= CLOUD_ADOPT_MS
  const openMissions = tasks.some(t => !t.done && isMissionTask(t) && t.id !== undefined)
  const keptClosed = tasks.some(t => recent(t) && isMissionTask(t) && t.id !== undefined)
  // #508 : un projet qui lance des missions est un projet de nature `projet` ou hybride (ses lignes `travail:projet`).
  const maybeClosed = natureOf(source) !== 'code' && tasks.some(t => recent(t) && t.id !== undefined && taskWork(source, t) === 'projet')
  if (!openMissions && !keptClosed && !maybeClosed) return []
  const known = await loadMissions($, source).catch(() => ({}) as Record<string, MissionEntry>)
  const closed = tasks.flatMap(t => (recent(t) && t.id !== undefined && (isMissionTask(t) || known[t.id] !== undefined) ? [{ ...t, qui: MISSION_QUI, lieu: 'cloud' as const }] : []))
  const byId = new Map(tasks.flatMap(t => (t.id !== undefined ? [[t.id, t] as const] : [])))
  const root = source.root ?? source.dir
  const hidden = await cloudHidden($, now).catch(() => new Set<string>())
  return missionBrandTasks(tasks.filter(t => !t.done), closed, known, now)
    .filter(bt => !(bt.cloud?.state === 'delivered' && hidden.has(`${root}|#${bt.id}`)))
    .map(bt => {
      const task = byId.get(bt.id)
      return task ? { ...bt, label: short(task) } : bt
    })
}

/** L'index `task-session-ids` du store, relu au plus toutes les 60 s (#571). */
let taskIdsMem: { at: number; map: Record<string, string> } | undefined

/**
 * Les tâches du projet qu'une session du Mac porte, archivée comprise (#571, `macHeldIds`) : l'index du store et la
 * dernière liste lue. Une session « #N · » de la liste qui manque à l'index s'y ajoute, une écriture par nouveauté :
 * archivée plus tard, elle n'est plus dans la liste, mais l'index la garde, et sa tâche reste du Mac.
 */
async function macHeld($: EngineInterface, source: Source, now: number): Promise<Set<string>> {
  const justRead = !taskIdsMem || now - taskIdsMem.at >= CLOUD_PRS_MS
  if (justRead) taskIdsMem = { at: now, map: await loadTaskSessionIds($) }
  const index = (taskIdsMem as { map: Record<string, string> }).map
  const seen = taskSessionIndex(lastListRows, source.match)
  const fresh = Object.entries(seen).filter(([n, sid]) => index[`${source.name}:${n}`] !== sid)
  if (fresh.length > 0) {
    // Relu juste avant d'écrire, sauf s'il vient de l'être : une autre session a pu y ajouter les siennes.
    const next = { ...(justRead ? index : await loadTaskSessionIds($)) }
    for (const [n, sid] of fresh) next[`${source.name}:${n}`] = sid
    await storeSet($, TASK_SESSION_IDS_KEY, next).catch(() => undefined)
    taskIdsMem = { at: now, map: next }
  }
  return macHeldIds((taskIdsMem as { map: Record<string, string> }).map, source.name, lastListRows, source.match)
}

async function prCloudTasksOf($: EngineInterface, source: Source, tasks: readonly Task[], short: (t: Task) => string, now: number): Promise<BrandTask[]> {
  const wanted = tasks.filter(t => !t.done && t.lieu === 'cloud' && t.branche !== undefined && t.id !== undefined)
  const root = source.root ?? source.dir
  // #468 : une ligne close dans ROADMAP-fait (à la publication) retrouve sa branche par ce que le panneau a vu.
  const seen = await cloudSeen($, root, wanted, now).catch(() => ({}) as Record<string, string>)
  const closed = tasks.flatMap((t): Task[] => {
    const branche = t.done && t.id !== undefined ? seen[`${root}|#${t.id}`] : undefined
    if (branche) return [{ ...t, lieu: 'cloud' as const, branche }]
    // RM-443 : sans branche vue, une close cloud ne se dit pas livrée, mais une PR neuve la reprend.
    return t.done && t.lieu === 'cloud' ? [{ ...t, branche: undefined }] : []
  })
  const [prs, hidden, taken] = await Promise.all([
    readCloudPrs($, root, projectSettings(source)),
    cloudHidden($, now).catch(() => new Set<string>()),
    cloudTakes($, source.dir, wanted.map(t => t.branche as string), now).catch(() => new Map<string, number>()),
  ])
  // #571 : l'index des sessions du Mac ne se lit que si une PR « #N » rattacherait une tâche (pas à chaque pas). Une PR
  // de session du Mac paraît pendant que la session vit : elle est alors dans la liste et entre dans l'index.
  const open = tasks.filter(t => !t.done)
  const held = cloudAdopted(open, prs, now).size > 0 || cloudExtraHeads(open, prs).size > 0 || resumedClosed(closed, prs, now, new Set(), open).length > 0 ? await macHeld($, source, now).catch(() => new Set<string>()) : new Set<string>()
  const byId = new Map(tasks.flatMap(t => (t.id !== undefined ? [[t.id, t] as const] : [])))
  return cloudBrandTasks(open, prs, now, b => taken.get(b), closed, held)
    .filter(bt => !((bt.cloud?.state === 'merged' || bt.cloud?.state === 'delivered') && hidden.has(`${root}|#${bt.id}`)))
    .map(bt => {
      const task = byId.get(bt.id)
      return task ? { ...bt, label: short(task) } : bt
    })
}

/**
 * L'état de la PR des tasks ouvertes du Mac (#468, RM-411, `localPrStates`) : la même lecture des PR que les lignes cloud
 * (`readCloudPrs`, gardée 60 s), et rien à lire tant qu'aucune n'a de `branche:` ni de session suivie. `sessionOf` : l'id de
 * la session qui tient la task ; sa branche est celle de sa rangée dans la liste des sessions.
 */
export async function localPrsOf($: EngineInterface, source: Source, tasks: readonly Task[], sessionOf: (t: Task) => string | undefined): Promise<Map<string, 'open' | 'merged'>> {
  if (!tasks.some(t => !t.done && t.lieu !== 'cloud' && (t.branche || sessionOf(t) !== undefined))) return new Map()
  const prs = await readCloudPrs($, source.root ?? source.dir, projectSettings(source)).catch(() => undefined)
  return localPrStates(tasks, prs, await clockOrDate($), t => {
    const sid = sessionOf(t)
    if (sid === undefined) return undefined
    const branch = sessionBranch(sid)
    return branch === undefined ? {} : { branch }
  })
}

/** La rangée d'une session dans la dernière liste lue ; absente, `undefined`. */
function sessionRow(sid: string): unknown {
  return sessionRows.find(r => typeof r === 'object' && r !== null && (r as { sessionId?: unknown }).sessionId === sid)
}

/** La branche d'une session du Mac, telle que la dit sa rangée dans la liste des sessions ; inconnue, `undefined`. */
function sessionBranch(sid: string): string | undefined {
  const row = sessionRow(sid) as { branch?: unknown } | undefined
  return typeof row?.branch === 'string' && row.branch !== '' ? row.branch : undefined
}

/**
 * La PR de la branche de chaque tâche qui a des livraisons (#480), pour dire quelle passe est en cours : la même lecture
 * des PR que `localPrsOf` (`readCloudPrs`, gardée 60 s : aucun appel de plus dans la minuterie), et rien à lire tant
 * qu'aucune de ces tâches n'a de `branche:`.
 */
export async function prsOfDelivered($: EngineInterface, source: Source, tasks: readonly Task[]): Promise<unknown> {
  if (!tasks.some(t => (t.livre?.length ?? 0) > 0 && t.branche)) return undefined
  return readCloudPrs($, source.root ?? source.dir, projectSettings(source)).catch(() => undefined)
}

/** La PR courante d'une tâche d'après les PR lues : rien quand elle n'a pas de branche, ni de PR, ni de lecture. */
export function currentPr(prs: unknown, t: Task, tasks: readonly Task[] = []): { number?: number; repo?: string; state: CloudPr['state'] } | undefined {
  if (!t.branche || prs === undefined) return undefined
  const pr = cloudPrShown(tasks, prs, t)
  return pr.state === 'none' || pr.state === 'unknown' ? undefined : { ...(pr.number !== undefined ? { number: pr.number } : {}), ...(pr.repo ? { repo: pr.repo } : {}), state: pr.state }
}

/** Cache une ligne cloud livrée du bloc et de la bande (`cloud-hidden`) : aucune session locale à archiver (#408). */
async function hideCloudRow($: EngineInterface, t: BrandTask, source: Source): Promise<void> {
  const key = `${source.root ?? source.dir}|#${t.id}`
  const stored = await storeGet($, CLOUD_HIDDEN_KEY).catch(() => undefined)
  const keys = new Set(Array.isArray(stored) ? stored.filter((x): x is string => typeof x === 'string') : [])
  keys.add(key)
  cloudHiddenMem = { at: await $.clock.now(), keys }
  await storeSet($, CLOUD_HIDDEN_KEY, [...keys] as StoreValue)
  await update($, liveVersionAtom, v => v + 1)
  $.ui.invalidate('ui.render')
}

/** Ouvre la PR d'une ligne cloud dans le navigateur par défaut ; seule une adresse en https part (`cloudPrOf` ne garde que celle-là). */
export async function openCloudPr($: EngineInterface, cloud: CloudPr | undefined): Promise<void> {
  const url = cloud?.url
  if (url === undefined || !/^https:\/\/\S+$/.test(url)) return
  try {
    await $.process.run(['open', url], { timeoutMs: 10_000 })
  } catch {
    // `open` refusé : rien à dire de plus, la PR s'ouvre depuis GitHub
  }
}

/** La clôture en cours, au bouton de confirmation : un second clic n'écrit pas deux fois. */
export const CANCEL_BUSY = '…'
let cancelling = false
/** La raison tapée dans la confirmation d'annulation ; vidée à chaque nouvelle confirmation. */
export let cancelReason = ''
/** Écrit `cancelReason` depuis un autre module : un import ne s'écrit pas (#646). */
export function setCancelReason(v: typeof cancelReason): typeof cancelReason {
  return (cancelReason = v)
}

/** La dernière ligne utile d'une sortie d'outil, pour dire un refus sans le recopier en entier. */
function lastLine(text: string): string {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l !== '')
  return clip(lines[lines.length - 1] ?? 'sans message', 300)
}

/** python3 du PATH de l'app, sinon celui du Mac ; isolé (-I) : rien n'est importé du dossier du script ni du dossier courant. */
async function runPython($: EngineInterface, args: string[], cwd: string, timeoutMs = 60_000, stdin?: string): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const init = { cwd, timeoutMs, ...(stdin !== undefined ? { stdin } : {}) }
  const started = await $.clock.now()
  try {
    return await $.process.run(['python3', '-I', ...args], init)
  } catch (err) {
    // Un python3 introuvable échoue tout de suite ; un script coupé par le délai, relancé, referait son geste.
    if ((await $.clock.now()) - started >= timeoutMs / 2) throw err
    return await $.process.run(['/usr/bin/python3', '-I', ...args], init)
  }
}

/** La réponse de la porte d'écriture (`scripts/porte.py`, RM-897) : son code, sa phrase, les commits mis de côté. */
type Gate = { code: number; texte: string; ecartes: readonly { mien: boolean }[] }

async function gate($: EngineInterface, source: Source, args: readonly string[], stdin?: string): Promise<Gate> {
  try {
    // La porte ne retente pas un échange muet (60 s chacun, 60 s pour le verrou) : le panneau l'attend, sinon une ligne
    // enregistrée passe pour perdue.
    const ran = await runPython($, [`${$.plugin.root}/scripts/porte.py`, ...args, '--json'], source.dir, 300_000, stdin)
    try {
      const said = JSON.parse(ran.stdout) as Partial<Gate>
      return { code: ran.exitCode, texte: said.texte ?? '', ecartes: said.ecartes ?? [] }
    } catch {
      return { code: 1, texte: lastLine(ran.stderr || ran.stdout), ecartes: [] }
    }
  } catch (err) {
    return { code: 1, texte: `La porte d’écriture n’a pas répondu : ${err instanceof Error ? err.message : String(err)}`, ecartes: [] }
  }
}

const GATE_TRIES = 5

/**
 * Les fichiers `names` de la roadmap réécrits. `compute` reçoit leurs textes lus sur le disque (absent : undefined)
 * et rend ceux à écrire, ou un refus ; rien à écrire, rien ne part. Hors de git, le panneau écrit lui-même. Dans
 * git, seulement sur main, et par la porte, qui tire, écrit, committe et pousse : sur « à relire », les textes se
 * relisent et se recalculent. Le premier refus, ou calcul vide, ne vaut qu'une fois le dossier mis à jour : il a
 * pu être fait sur un disque en retard.
 */
async function throughGate<E extends { error: string }>(
  $: EngineInterface,
  source: Source,
  names: readonly string[],
  message: () => string,
  compute: (texts: Record<string, string | undefined>) => Promise<Record<string, string> | E>,
  extra: readonly string[] = [],
): Promise<{ note?: string } | E | { error: string }> {
  const head = await $.process.run(['git', '-C', source.dir, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: 60_000 })
  const inGit = head.exitCode === 0
  const branch = head.stdout.trim()
  if (inGit && branch !== 'main' && branch !== 'master') {
    return { error: `${source.name} est sur « ${branch} », pas sur main : sa roadmap ne s'écrit que sur main. Rien n'a été écrit.` }
  }
  // Ce que la porte a mis de côté du travail d'une autre session : toujours dit.
  const aside: string[] = []
  const keep = (said: Gate) => {
    if (said.ecartes.some(e => !e.mien)) aside.push(said.texte)
  }
  let fresh = !inGit
  let last = ''
  for (let sent = 0; sent < GATE_TRIES; ) {
    const before = Object.fromEntries(await Promise.all(names.map(async name => [name, await readOr($, `${source.dir}/${name}`)] as const)))
    const texts = await compute(before)
    const refused = 'error' in texts ? (texts as E) : undefined
    const changed = refused ? [] : Object.entries(texts as Record<string, string>).filter(([name, text]) => text !== before[name])
    if (changed.length === 0) {
      if (!fresh) {
        fresh = true
        const said = await gate($, source, ['envoyer', source.dir])
        keep(said)
        if (said.code === 0 || said.code === 2) continue
      }
      if (refused) return aside.length > 0 ? { ...refused, error: [refused.error, ...aside].join(' ') } : refused
      return aside.length > 0 ? { note: aside.join(' ') } : {}
    }
    if (!inGit) {
      for (const [name, text] of changed) await $.fs.write(`${source.dir}/${name}`, text)
      return {}
    }
    fresh = true
    sent++
    const files = changed.map(([path, after]) => ({ path, before: before[path] ?? null, after }))
    const said = await gate($, source, ['ecrire'], JSON.stringify({ dir: source.dir, message: message(), files, extra }))
    keep(said)
    if (said.code === 2) {
      last = said.texte
      continue
    }
    if (said.code !== 0 && said.code !== 3) return { error: [said.texte, ...aside.filter(t => t !== said.texte)].join(' ') }
    const note = [...new Set([said.code === 3 ? said.texte || 'Enregistrée ici, elle partira avec la prochaine écriture.' : '', ...aside])].filter(Boolean).join(' ')
    return note ? { note } : {}
  }
  return { error: [`La roadmap a changé à chacun des ${GATE_TRIES} essais : rien n'a été écrit.`, last, ...aside].filter(Boolean).join(' ') }
}

/**
 * Clôt une tâche ouverte : faite (« Marquer faite », #73) ou annulée (« Annuler la tâche », décision
 * de Bertrand du 2026-10-26, cochée « (abandonné) »), en tête de ROADMAP-fait.md, avec son bilan.
 * Le panneau écrit les deux fichiers et le journal (`throughGate`). Rend le numéro de la tâche et, quand tout
 * n'est pas allé au bout, ce qui reste à faire.
 */
async function closeTask(
  $: EngineInterface,
  source: Source,
  task: Task,
  kind: CloseKind,
  reason: string,
): Promise<{ id?: string; note?: string; unwritten?: string; unread?: string } | { error: string }> {
  await afterBackgroundWrites()
  // RM-873 : le clic de la personne vaut envoi ; les statuts ne s'écrivent qu'après une clôture réussie.
  const unsent = kind === 'done' ? await unsentDeliverables($, source, task).catch(() => []) : []
  // RM-551 : pas de clôture tant que la PR cloud de la tâche n'est pas relevée au registre des findings.
  const held = kind === 'done' ? await unreadPrClose($, source, task) : {}
  if (held.refusal) return { error: held.refusal }
  const out = await writeClose($, source, task, kind, reason)
  if ('error' in out) return out
  const unwritten = unsent.length > 0 ? await writeSentStatuses($, source, unsent) : undefined
  if (!held.note && unwritten === undefined) return out
  return {
    ...out,
    note: [out.note, held.note, unwritten].filter(Boolean).join(' ; '),
    ...(held.note ? { unread: held.note } : {}),
    ...(unwritten !== undefined ? { unwritten } : {}),
  }
}

/** Le nom que porte « dit par … » : la première personne de la source. */
const clickPerson = (source: Source) => source.me[0] ?? 'la personne'

/**
 * Le statut d'un email, écrit dans son chemin réel et nulle part ailleurs, sur un texte relu à l'instant.
 * `true` aussi quand il est déjà envoyé : rien à réécrire.
 */
async function writeSentStatus($: EngineInterface, source: Source, written: string, status: string): Promise<boolean> {
  const real = await realMail($, source, written)
  if (real === undefined || !isPreviewable(real)) return false
  try {
    if ((await $.fs.stat(real)).size > PREVIEW.bytes) return false
    const text = await $.fs.read(real)
    const state = commState(written, text, true)
    if (state === 'unsent') await $.fs.write(real, withSentStatus(text, status))
    return state !== 'none'
  } catch {
    return false
  }
}

/** RM-873 : « Envoyé le … » en tête de chaque email ; rend ce qui n'a pas pu s'écrire, ou rien. */
async function writeSentStatuses($: EngineInterface, source: Source, mails: readonly string[]): Promise<string | undefined> {
  const status = clickedSentStatus(todayOf(await $.clock.now()), clickPerson(source))
  const failed: string[] = []
  for (const written of mails) {
    if (!(await writeSentStatus($, source, written, status))) failed.push(written)
  }
  return failed.length > 0 ? `statut pas écrit dans ${failed.join(', ')} (hors du projet, absent ou illisible)` : undefined
}

/** RM-873 : ce qu'une demande de coche à Claude dit des emails encore en brouillon de ces tasks. */
async function sentByClick($: EngineInterface, source: Source, tasks: readonly Task[]): Promise<SentByClick | undefined> {
  const unsent = new Set<string>()
  for (const task of tasks) for (const m of await unsentDeliverables($, source, task).catch(() => [])) unsent.add(m)
  if (unsent.size === 0) return undefined
  // Seuls les emails du projet se nomment.
  const mails: string[] = []
  for (const written of unsent) if ((await realMail($, source, written).catch(() => undefined)) !== undefined) mails.push(written)
  return { mails, others: mails.length < unsent.size, person: clickPerson(source), day: todayOf(await $.clock.now()) }
}

/** L'écriture de `closeTask`, ses gardes passées, sans rien des emails. */
async function writeClose(
  $: EngineInterface,
  source: Source,
  task: Task,
  kind: CloseKind,
  reason: string,
): Promise<{ id?: string; note?: string } | { error: string }> {
  const now = new Date(await $.clock.now())
  const day = todayOf(now.getTime())
  const moment = `${day} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const abandon = kind === 'abandon'
  const bilan = abandon ? abandonBilan(reason) : doneBilan()
  const config = DEFAULT_BILAN
  const logged = day >= config.depuis
  const names = ['ROADMAP.md', 'ROADMAP-fait.md', ...(logged ? [config.log] : [])]
  files(source)
  let id = ''
  let parent: string | undefined
  let parentNote: string | undefined
  const wrote = await throughGate(
    $,
    source,
    names,
    () => `roadmap: ${abandon ? 'abandon' : 'done'} ${taskLabel(id, source.prefix)}${parent ? `, ${taskLabel(parent, source.prefix)}` : ''}`,
    async texts => {
      const doneText = texts['ROADMAP-fait.md']
      if (doneText === undefined) return { error: "ROADMAP-fait.md est introuvable : rien n'a été écrit." }
      const openText = texts['ROADMAP.md']
      if (openText === undefined) return { error: "ROADMAP.md est introuvable : rien n'a été écrit." }
      // Le dernier enfant fait ferme (ou reconduit) son parent dans la même écriture (#125), contrôlé avec les clés du projet (#155).
      const out = closeWithParentInTexts(openText, doneText, task, moment, kind, reason, projectSettings(source).cles)
      if ('error' in out) return out
      id = out.id
      parent = out.parent?.id
      parentNote = out.parent === undefined ? undefined : out.parent.next !== undefined ? `thème ${taskLabel(out.parent.id, source.prefix)} reconduit au ${shortDate(out.parent.next)}` : `thème ${taskLabel(out.parent.id, source.prefix)} fait aussi`
      // Les faites d'abord : hors de git, une ligne perdue entre deux écritures ne se retrouve pas.
      const next = { 'ROADMAP-fait.md': out.done, 'ROADMAP.md': out.open }
      if (!logged) return next
      const withChild = appendBilanCsv(texts[config.log], bilanCsvRow(day, out.ref, bilan))
      const closedParent = out.parent !== undefined && out.parent.next === undefined ? out.parent.ref : undefined
      return { ...next, [config.log]: closedParent ? appendBilanCsv(withChild, bilanCsvRow(day, closedParent, doneBilan())) : withChild }
    },
  )
  if ('error' in wrote) return wrote
  // RM-896 : la prise d'une task close s'enlève, sans retenir la clôture ; restée, elle ne gêne que sa réouverture.
  if (heldBySession(task)) void askPrise($, source, ['enlever', id])
  const note = [wrote.note, parentNote].filter(Boolean).join(' ; ')
  return { id, ...(note ? { note } : {}) }
}

/**
 * Le ▶ d'une routine (#280) : due, il coche son occurrence par la voie de « Marquer faite » (le panneau ;
 * avec `ecriture`, la coche ouvre le brief, Claude seul écrivant par cet outil), puis
 * pose la carte de sa session au brief léger. Pas due (déjà faite aujourd'hui), la carte seule.
 */
export async function launchRoutine($: EngineInterface, source: Source, task: Task, shortTitle: string): Promise<void> {
  const today = todayOf(await $.clock.now())
  if (!routineDue(task, today) || source.ecriture !== undefined) return launchSession($, source, task, shortTitle, '', 'routine')
  // #242 : le ▶ lance, il ne dit pas qu'un email est parti.
  const unsent = await unsentDeliverables($, source, task).catch(() => [])
  if (unsent.length > 0) {
    await setView($, () => ({ launchNote: unsentNote(unsent) }))
    return
  }
  if (cancelling) return
  cancelling = true
  let out: { id?: string; note?: string } | { error: string }
  try {
    out = await closeTask($, source, task, 'done', '').catch((err: unknown) => ({ error: `Routine non lancée : ${err instanceof Error ? err.message : String(err)}` }))
  } finally {
    cancelling = false
  }
  if ('error' in out) {
    await setView($, () => ({ launchNote: out.error }))
    return
  }
  await update($, retryAtom, v => v + 1)
  const next = task.due !== undefined && task.tous !== undefined ? nextDue(task.due, task.tous, today) : undefined
  try {
    $.ui.toast(`${task.id ? taskLabel(task.id, source.prefix) : 'Routine'} lancée · cochée${next ? `, revient le ${next}` : ''}${out.note ? ` : ${out.note}` : ''}`)
  } catch {
    // pas de toast sur cette surface : la carte suit
  }
  await launchSession($, source, task, shortTitle, '', 'routine', true)
}

/** Le clic sur « Confirmer » de l'encart : une écriture à la fois, puis le détail montre la tâche faite ou annulée. */
export async function confirmClose($: EngineInterface, source: Source, task: Task, kind: CloseKind, settled = false): Promise<void> {
  if (cancelling) return
  cancelling = true
  try {
    // Un projet qui écrit sa roadmap par son propre outil (`ecriture`, #164) : le panneau n'écrit pas,
    // il demande à Claude, par la boîte d'envoi (#140), pour passer par les hooks du plugin.
    // RM-551 : les findings de sa PR cloud se relèvent, avant le sursis.
    const held = kind === 'done' ? await unreadPrClose($, source, task) : {}
    if (held.refusal) return void (await setView($, () => ({ cancelNote: held.refusal as string })))
    // #556 : « Marquer faite » ne s'écrit qu'à la fin du sursis de 10 s ; l'abandon reste immédiat.
    // `settled` : l'écriture du sursis (`flushUndo`, via `fiche`) ; elle ne rouvre pas la fiche.
    if (kind === 'done' && !settled) return void (await startUndo($, source, [taskKey(task)], 'fiche'))
    const sent = source.ecriture !== undefined && kind === 'done' ? await sentByClick($, source, [task]) : undefined
    const route = closeRoute({ ecriture: source.ecriture, task, kind, reason: kind === 'abandon' ? cancelReason : '', sent })
    if (route.via === 'claude') {
      if (kind === 'done' && task.id !== undefined) askedByClick.add(task.id)
      cancelReason = ''
      queueSubmit($, route.text)
      await setView($, () => ({ cancelAsk: '', cancelNote: `Demandé à Claude : ${route.text}${held.note ? ` (${held.note})` : ''}` }))
      try {
        $.ui.toast(`Demandé à Claude : ${route.text}`)
      } catch {
        // pas de toast sur cette surface : le détail le montre
      }
      return
    }
    await setView($, () => ({ cancelNote: CANCEL_BUSY }))
    // La raison ne vaut que pour une annulation : tapée puis abandonnée pour « Marquer faite », elle ne passe pas.
    const out = await closeTask($, source, task, kind, kind === 'abandon' ? cancelReason : '').catch((err: unknown) => ({
      error: `${kind === 'abandon' ? 'Annulation' : 'Clôture'} impossible : ${err instanceof Error ? err.message : String(err)}`,
    }))
    if ('error' in out) {
      await setView($, () => ({ cancelNote: out.error }))
      return
    }
    cancelReason = ''
    await setView($, () => ({ cancelAsk: '', cancelNote: out.note ?? '', ...(settled ? {} : { selected: out.id ? `id:${out.id}` : '' }) }))
    await update($, retryAtom, v => v + 1)
    try {
      $.ui.toast(`${out.id ? `${taskLabel(out.id, source.prefix)} ` : 'Task '}${kind === 'abandon' ? 'annulée' : 'faite'}${out.note ? ` : ${out.note}` : ''}`)
    } catch {
      // pas de toast sur cette surface : le détail le montre
    }
  } finally {
    cancelling = false
  }
}

/**
 * Rouvre une tâche faite ou annulée (#163, sa case décochée dans l'arbre) : `reopenInTexts`, sa
 * mère faite comprise, et son bilan (et celui de sa mère) retiré du journal. Écrite comme une clôture (`throughGate`).
 */
async function reopenTask($: EngineInterface, source: Source, task: Task): Promise<{ id?: string; note?: string } | { error: string }> {
  await afterBackgroundWrites()
  const day = (task.fait ?? '').slice(0, 10)
  const config = DEFAULT_BILAN
  files(source)
  let id = ''
  let parent: string | undefined
  const wrote = await throughGate(
    $,
    source,
    ['ROADMAP.md', 'ROADMAP-fait.md', config.log],
    () => `roadmap: reopen ${taskLabel(id, source.prefix)}${parent ? `, ${taskLabel(parent, source.prefix)}` : ''}`,
    async texts => {
      const doneText = texts['ROADMAP-fait.md']
      if (doneText === undefined) return { error: "ROADMAP-fait.md est introuvable : rien n'a été écrit." }
      const openText = texts['ROADMAP.md']
      if (openText === undefined) return { error: "ROADMAP.md est introuvable : rien n'a été écrit." }
      const out = reopenInTexts(openText, doneText, task, projectSettings(source).cles)
      if ('error' in out) return out
      id = out.id
      parent = out.parent
      // L'ouverte d'abord : hors de git, une ligne perdue entre deux écritures ne se retrouverait pas.
      const next = { 'ROADMAP.md': out.open, 'ROADMAP-fait.md': out.done }
      const logText = texts[config.log]
      if (logText === undefined || day === '') return next
      return { ...next, [config.log]: [out.id, ...(out.parent ? [out.parent] : [])].reduce((text, one) => dropBilanCsv(text, one, day), logText) }
    },
  )
  if ('error' in wrote) return wrote
  const note = [parent ? `son thème ${taskLabel(parent, source.prefix)} rouvert aussi` : '', wrote.note].filter(Boolean).join(' ; ')
  return { id, ...(note ? { note } : {}) }
}

let checking = false

/**
 * Un projet qui écrit sa roadmap par son propre outil (`ecriture`, #164) : la case ne l'écrit pas,
 * elle le demande à Claude par la boîte d'envoi, comme « Marquer faite ». Rend `true` si c'est fait.
 * Dans un lot (`asks`, #555), la demande ne part pas : elle rejoint celles du lot, envoyées ensemble
 * par `applyBatch` (la boîte d'envoi n'a qu'une place).
 */
async function checkByClaude($: EngineInterface, source: Source, task: Task, action: 'done' | 'reopen' | 'family', open = 0, asks?: BatchAsk[], kids: readonly Task[] = []): Promise<boolean> {
  const sent = source.ecriture !== undefined && action !== 'reopen' ? await sentByClick($, source, [...kids, task]) : undefined
  const route = checkRoute({ ecriture: source.ecriture, task, action, open, sent })
  if (route.via !== 'claude') return false
  if (action !== 'reopen') for (const t of [...kids, task]) if (t.id !== undefined) askedByClick.add(t.id)
  if (asks !== undefined && action !== 'family') {
    asks.push({ kind: action, task, sent })
    return true
  }
  queueSubmit($, route.text)
  try {
    $.ui.toast(`Demandé à Claude : ${route.text}`)
  } catch {
    // pas de toast sur cette surface
  }
  return true
}

/** Ce qu'a donné une case de l'arbre, en toast ; l'arbre se relit. */
async function afterCheck($: EngineInterface, out: { id?: string; note?: string } | { error: string }, said: string, prefix?: string): Promise<void> {
  // `id` peut dire « 3 tasks » (la vérification en lot) : seul un numéro seul prend le préfixe.
  const text = 'error' in out ? out.error : `${out.id ? `${/^\d+$/.test(out.id) ? taskLabel(out.id, prefix) : `#${out.id}`} ` : ''}${said}${out.note ? ` : ${out.note}` : ''}`
  await update($, retryAtom, v => v + 1)
  try {
    $.ui.toast(text)
  } catch {
    // pas de toast sur cette surface
  }
}

/**
 * Les mouvements de case demandés (#182), par `taskKey` : posés à la confirmation, joués par la ligne
 * au premier dessin où elle a changé (`checkMoveAt`), puis oubliés. En mémoire : un rechargement les perd.
 */
export const checkMoves = new Map<string, CheckMove>()

/**
 * Le temps passé du mouvement de cette ligne au dessin de `now`, s'il joue (#182). À son départ, une
 * minuterie redessine le panneau une fois, `CHECK_HOLD_MS` plus tard : la case redevient fixe.
 */
export function checkMoveOf($: EngineInterface, key: string, done: boolean, now: number): number | undefined {
  const out = checkMoveAt(checkMoves.get(key), done, now)
  if (out.move) checkMoves.set(key, out.move)
  else checkMoves.delete(key)
  if (out.elapsed === 0 && typeof setTimeout === 'function') {
    setTimeout(() => {
      void update($, checkMoveAtom, v => v + 1).catch(() => {
        // le panneau a pu se fermer : rien à redessiner
      })
    }, CHECK_HOLD_MS)
  }
  return out.elapsed
}

/** L'écriture d'un lot en cours (#316) : un second lot attend la fin du premier. */
let batching = false

/**
 * La case d'une ligne (#316, maquette C) : elle choisit sa tâche ou la retire, sans rien écrire ; une
 * mère emmène ses étapes dessinées (`kids`). Le bilan du dernier lot s'efface.
 */
async function togglePick($: EngineInterface, task: Task, kids: readonly Task[]): Promise<void> {
  await setView($, v => {
    const picked = pickToggle(v.picked ?? [], task, kids)
    return { picked, batchNote: '', confirmDone: [], ...(picked.length === 0 ? { batchMenu: '' } : {}) }
  })
}

/** Le ✕ de la barre (#316) : la sélection se vide, la ligne de la liste revient. */
export async function clearPick($: EngineInterface): Promise<void> {
  await setView($, () => ({ picked: [], batchMenu: '', batchNote: '', confirmDone: [] }))
}

/**
 * Les tâches du sursis de #556 en cours d'écriture : le sursis a quitté la vue (il est retiré avant d'écrire),
 * mais leurs lignes restent dessinées cochées jusqu'à la fin de l'écriture, pour ne pas revenir ouvertes un instant.
 */
export const undoWriting = new Set<string>()
/**
 * Les tâches d'un sursis confiées à Claude (`ecriture`, #164) : la demande est partie, la roadmap
 * n'est pas encore écrite. Leur ligne reste cochée jusqu'à ce que la roadmap les montre faites, au plus
 * `CHECK_WAIT_MS` (l'échéance, par clé) ; passé ce délai encore ouvertes, la coche se retire et un toast le dit.
 */
export const undoAwaiting = new Map<string, number>()
/** Un sursis s'écrit une seule fois : l'échéance, le filet du dessin et un nouveau « Marquer faite » peuvent arriver ensemble. */
let flushingUndo = false
/** Un « Marquer faite » qui démarre son sursis : un second clic en même temps (double appui) est ignoré. */
let startingUndo = false
/** L'attente d'une écriture en cours avant d'écrire un sursis, par pas de `UNDO_STEP_MS`, au plus `UNDO_WAIT_MS`. */
const UNDO_STEP_MS = 200
const UNDO_WAIT_MS = 30_000

/**
 * Arme la minuterie d'un sursis (#556) : `flushUndo` à son échéance. Elle ne se rearme que si l'échéance n'est
 * pas tout à fait venue (horloge du moteur en retard de quelques ms), trois fois au plus ; le dessin du panneau
 * reprend le reste (`undoDue`). Sans horloge du moteur, pas de minuterie : le dessin s'en charge.
 */
function armUndo($: EngineInterface, source: Source, ms: number, again = 3): void {
  const run = () =>
    void flushUndo($, source)
      .then(wait => {
        if (wait > 0 && again > 0) armUndo($, source, wait, again - 1)
      })
      .catch(() => undefined)
  try {
    $.clock.after(ms, run)
  } catch {
    // pas d'horloge sur cette surface : le dessin écrit le sursis échu
  }
}

/**
 * Un « Marquer faite » (#556) : rien ne s'écrit pendant `UNDO_MS`. La vue retient le sursis (`undo`), les
 * tâches cochées jouent leur mouvement et restent à leur place ; la question, la sélection (gardée dans le
 * sursis, que « Annuler » rend), la fiche et les notes se ferment. Un sursis déjà là s'écrit d'abord : son
 * annulation n'est plus offerte. Rend `false`, rien de changé, si cette écriture ne peut pas partir.
 */
export async function startUndo($: EngineInterface, source: Source, keys: readonly string[], via: DoneUndo['via'], mother?: string): Promise<boolean> {
  if (startingUndo) return false
  startingUndo = true
  try {
    if ((await read($, viewAtom)).undo !== undefined) {
      await flushUndo($, source, true)
      if ((await read($, viewAtom)).undo !== undefined) {
        try {
          $.ui.toast('Une écriture est en cours : réessaie dans un instant.')
        } catch {
          // pas de toast sur cette surface
        }
        return false
      }
    }
    const now = await $.clock.now()
    const picked = (await read($, viewAtom)).picked ?? []
    for (const key of keys) checkMoves.set(key, { done: true, at: now })
    const undo: DoneUndo = { keys: [...keys], via, ...(mother !== undefined ? { mother } : {}), until: now + UNDO_MS, picked: [...picked] }
    await setView($, () => ({ undo, sentClosed: undefined, confirmDone: [], picked: [], cancelAsk: '', cancelNote: '', batchNote: '', batchMenu: '', selected: '' }))
    armUndo($, source, UNDO_MS)
    return true
  } finally {
    startingUndo = false
  }
}

/**
 * Écrit le sursis de #556 (`lot` : `applyBatch` ; `fiche` : `confirmClose` ; `famille` : `closeFamily`, leurs fonctions d'avant, inchangées)
 * quand son échéance est venue, ou tout de suite avec `force`. Le sursis quitte la vue AVANT l'écriture : un
 * second passage ne l'écrit pas deux fois. Une écriture en cours (`batching`, `checking`) est attendue, pas
 * perdue. L'écriture n'ouvre pas de fiche et ne fait pas défiler. Rend le délai avant de réessayer si
 * l'échéance n'est pas tout à fait venue, 0 sinon.
 */
export async function flushUndo($: EngineInterface, source: Source, force = false): Promise<number> {
  if (flushingUndo) {
    if (!force) return 0
    while (flushingUndo) await engineWait($, UNDO_STEP_MS)
  }
  flushingUndo = true
  try {
    const before = await read($, viewAtom)
    const undo = before.undo
    if (undo === undefined) return 0
    const now = await $.clock.now()
    if (!force && !undoDue(undo, now)) return Math.max(50, undo.until - now)
    const saved = before.picked ?? []
    for (const key of undo.keys) {
      undoWriting.add(key)
      checkMoves.delete(key)
    }
    await setView($, () => ({ undo: undefined }))
    try {
      // Une autre écriture tient la main : on l'attend, sans perdre le sursis (les lignes restent cochées).
      for (let waited = 0; (batching || checking) && waited < UNDO_WAIT_MS; waited += UNDO_STEP_MS) await engineWait($, UNDO_STEP_MS)
      if (batching || checking) {
        // Elle ne finit pas : le sursis revient, échu, pour le dessin suivant.
        await setView($, () => ({ undo: { ...undo, until: now } }))
        return 0
      }
      if (undo.via === 'lot') await applyBatch($, source, { status: 'done' }, undo.keys.length === 1 ? 'faite' : 'faites', undo.keys)
      else if (undo.via === 'fiche') {
        // « Marquer faite » de la fiche garde sa voie d'avant (`confirmClose`), qui ferme aussi une tâche prise par une session.
        const task = (await batchTasks($, source)).find(t => !t.done && taskKey(t) === undo.keys[0])
        if (task) await confirmClose($, source, task, 'done', true)
        else await afterCheck($, { error: 'a quitté la roadmap' }, '')
      } else {
        const mother = (await batchTasks($, source)).find(t => !t.done && taskKey(t) === undo.mother)
        if (mother) await closeFamily($, source, mother)
        else await afterCheck($, { error: 'a quitté la roadmap' }, '')
      }
    } finally {
      // Ce que Claude écrit pour le panneau n'est pas encore dans la roadmap : la coche tient jusqu'à son écriture.
      try {
        const still = (await batchTasks($, source)).filter(t => !t.done && undo.keys.includes(taskKey(t)))
        const until = (await $.clock.now()) + CHECK_WAIT_MS
        for (const t of still) if (checkRoute({ ecriture: source.ecriture, task: t, action: 'done', open: 0 }).via === 'claude') undoAwaiting.set(taskKey(t), until)
      } catch {
        // la roadmap ne se relit pas : les lignes reviennent ouvertes, le bilan a dit ce qui s'est passé
      }
      for (const key of undo.keys) undoWriting.delete(key)
      // La sélection ouverte entre-temps reste : `applyBatch` la remplace par ses refus.
      if (saved.length > 0) await setView($, () => ({ picked: saved })).catch(() => undefined)
      await update($, checkMoveAtom, v => v + 1).catch(() => undefined)
    }
    return 0
  } finally {
    flushingUndo = false
  }
}

/** « Annuler » de l'encart (#556) : le sursis s'efface, la sélection d'avant revient, rien n'a été écrit. */
export async function cancelUndo($: EngineInterface): Promise<void> {
  const undo = (await read($, viewAtom)).undo
  if (undo === undefined) return
  for (const key of undo.keys) checkMoves.delete(key)
  await setView($, () => ({ undo: undefined, picked: [...undo.picked], batchNote: '' }))
}

/**
 * « Annuler » de l'encart « email parti » (RM-873) : la task rouverte par le panneau quand il écrit lui-même et
 * qu'aucune suite n'est née ; sinon demandé à Claude. Le statut de l'email reste : il est parti.
 */
export async function cancelSentClose($: EngineInterface, source: Source): Promise<void> {
  const closed = (await read($, viewAtom)).sentClosed
  if (closed === undefined || batching || checking) return
  checking = true
  try {
    await setView($, () => ({ sentClosed: undefined }))
    if (closed.next !== undefined || source.ecriture !== undefined) {
      const text = reopenAskText({ ...closed, prefix: source.prefix })
      queueSubmit($, text)
      sayToast($, `Demandé à Claude : ${text}`)
      return
    }
    const task = (await batchTasks($, source)).find(t => t.done && t.id === closed.id)
    const out = task === undefined ? { error: 'a quitté les faites' } : await reopenTask($, source, task).catch((err: unknown) => ({ error: `Réouverture impossible : ${err instanceof Error ? err.message : String(err)}` }))
    await afterCheck($, 'error' in out ? { error: `${taskLabel(closed.id, source.prefix)} ${out.error}` } : out, 'rouverte', source.prefix)
  } finally {
    checking = false
  }
}

/**
 * Les gestes du tri du retard partis à l'écriture (RM-847, lot H), par `taskKey` : la liste les montre écrits jusqu'à ce
 * que la roadmap le soit. Confiés à Claude (`ecriture`), ils tiennent au plus `CHECK_WAIT_MS`, comme une coche.
 */
export const triSent = new Map<string, TriGesture & { until: number }>()
/** Ce que dit la note d'une task abandonnée depuis le tri. */
const TRI_REASON = 'trié avec le retard'
let flushingTri = false

/** « Les trier une par une » ouvre le tri ; « Fermer le tri » le ferme, et ses gestes s'écrivent tout de suite. */
export async function pressTri($: EngineInterface, source: Source): Promise<void> {
  const open = (await read($, viewAtom)).tri?.open === true
  await setView($, v => ({ tri: { held: [], ...v.tri, open: !open, skip: [] }, batchNote: '' }))
  if (open) await flushTri($, source, true)
}

/** Un clic du tri : la nouvelle date de la task, ou, sans date, son abandon. Il attend `TRI_MS` avant de s'écrire. */
export async function holdTri($: EngineInterface, source: Source, key: string, due?: string): Promise<void> {
  const now = await $.clock.now()
  await setView($, v => ({ tri: triHold(v.tri ?? { open: true, skip: [], held: [] }, { key, ...(due === undefined ? {} : { due }) }, now), batchNote: '' }))
  try {
    // Une minuterie par geste : seule la dernière trouve l'échéance venue.
    $.clock.after(TRI_MS + 50, () => void flushTri($, source).catch(() => undefined))
  } catch {
    // pas d'horloge sur cette surface : le dessin écrit les gestes échus
  }
  await flushTri($, source)
}

/** « Passer › » : la task reste en retard, la suivante s'offre. */
export async function skipTri($: EngineInterface, key: string): Promise<void> {
  await setView($, v => (v.tri ? { tri: { ...v.tri, skip: [...v.tri.skip, key] } } : {}))
}

/** « Annuler le dernier geste » : rien n'avait été écrit, il n'y a rien à défaire. */
export async function undoTri($: EngineInterface): Promise<void> {
  await setView($, v => (v.tri ? { tri: triUndo(v.tri) } : {}))
}

/**
 * Écrit les gestes du tri dont la pause est finie, ou tous avec `force` (RM-847) : toutes les dates en une écriture, un
 * commit et un envoi ; un abandon par la clôture de la fiche. Une autre écriture en cours est attendue, pas perdue. Un
 * refus se dit sous la barre, sa task revient en retard.
 */
export async function flushTri($: EngineInterface, source: Source, force = false): Promise<void> {
  if (flushingTri) {
    if (!force) return
    while (flushingTri) await engineWait($, UNDO_STEP_MS)
  }
  flushingTri = true
  try {
    const now = await $.clock.now()
    const { write } = triSplit((await read($, viewAtom)).tri, now, force)
    if (write.length === 0) return
    for (const g of write) triSent.set(g.key, { ...g, until: now + CHECK_WAIT_MS })
    await setView($, v => (v.tri ? { tri: triDrop(v.tri, write) } : {}))
    let asked = false
    try {
      for (let waited = 0; (batching || checking) && waited < UNDO_WAIT_MS; waited += UNDO_STEP_MS) await engineWait($, UNDO_STEP_MS)
      if (batching || checking) {
        // Elle ne finit pas : les gestes reviennent, échus, pour le dessin suivant.
        await setView($, v => ({ tri: { open: false, skip: [], ...v.tri, held: [...write, ...(v.tri?.held ?? [])], until: now } }))
        return
      }
      batching = true
      checking = true
      try {
        const out = await writeTri($, source, write)
        asked = out.asked
        if (out.notes.length > 0) await setView($, () => ({ batchNote: out.notes.join(' ; ') }))
      } finally {
        batching = false
        checking = false
      }
    } finally {
      if (!asked) for (const g of write) triSent.delete(g.key)
      await update($, retryAtom, v => v + 1).catch(() => undefined)
    }
  } finally {
    flushingTri = false
  }
}

/** La session se ferme ou repart à vide : les gestes en attente s'écrivent d'abord. Rien n'attend, rien n'est lu. */
export async function endTri($: EngineInterface): Promise<void> {
  if (((await read($, viewAtom)).tri?.held ?? []).length === 0) return
  const source = await sourceNow($)
  if (source) await flushTri($, source, true)
}

/** L'écriture des gestes du tri, par les voies existantes : le panneau, ou Claude avec `ecriture`, en une demande. */
async function writeTri($: EngineInterface, source: Source, gestures: readonly TriGesture[]): Promise<{ asked: boolean; notes: string[] }> {
  await afterBackgroundWrites()
  const notes: string[] = []
  const asks: BatchAsk[] = []
  const name = (key: string) => (key.startsWith('#') ? taskLabel(key.slice(1), source.prefix) : 'une task sans numéro')
  const say = (key: string, why: string | undefined) => {
    if (why !== undefined && why !== '') notes.push(`${name(key)} : ${why}`)
  }
  const failed = (err: unknown) => ({ error: err instanceof Error ? err.message : String(err) })
  const dates = gestures.filter(g => g.due !== undefined)
  const fresh = async (key: string) => (await batchTasks($, source)).find(t => !t.done && taskKey(t) === key)
  if (dates.length > 0 && source.ecriture === undefined) {
    // Rejouée après un rebase, l'écriture repart de zéro : les refus se disent une fois, à la fin.
    let moved: Task[] = []
    let refused: { key: string; why: string }[] = []
    const out = await writeRoadmapFiles($, source, ['ROADMAP.md'], () => `roadmap: reschedule ${moved.map(t => (t.id ? taskLabel(t.id, source.prefix) : clip(t.label, 40))).join(', ')}`, async (text): Promise<Written> => {
      const next = triInText(text, dates, await editRules($, source))
      moved = next.moved
      refused = next.refused
      return next.open === text ? {} : { 'ROADMAP.md': next.open }
    }).catch(failed)
    if ('error' in out) notes.push(out.error)
    else {
      for (const r of refused) say(r.key, r.why)
      if (out.note) notes.push(out.note)
    }
  }
  for (const g of gestures) {
    if (g.due !== undefined && source.ecriture === undefined) continue
    const task = await fresh(g.key)
    if (task === undefined) say(g.key, 'a quitté la roadmap')
    else if (g.due !== undefined) {
      const out = await saveEdit($, source, task, { due: g.due }, asks).catch(failed)
      say(g.key, 'error' in out ? out.error : out.note)
    } else if (closeRoute({ ecriture: source.ecriture, task, kind: 'abandon', reason: TRI_REASON }).via === 'claude') asks.push({ kind: 'abandon', task })
    else {
      const out = await closeTask($, source, task, 'abandon', TRI_REASON).catch(failed)
      say(g.key, 'error' in out ? out.error : out.note)
    }
  }
  const text = batchAskText(asks)
  if (text !== undefined) {
    queueSubmit($, text)
    sayToast($, `Demandé à Claude : ${text}`)
  }
  return { asked: text !== undefined, notes }
}

/** Les tâches de la roadmap, ouvertes (dates de parent comprises) et faites, relues pour un lot. */
async function batchTasks($: EngineInterface, source: Source): Promise<Task[]> {
  const [open, done] = await Promise.all([load($, files(source).open, 'ROADMAP.md'), load($, files(source).done, 'ROADMAP-fait.md')])
  return [...(typeof open === 'string' ? [] : withParentDates(open.filter(t => !t.done))), ...(typeof done === 'string' ? [] : done.filter(t => t.done))]
}

/**
 * Une édition en lot (#316) : le plan de `batchPlan`, puis chaque tâche relue et écrite par les voies
 * existantes, une à la fois : `saveEdit` pour sa date et sa récurrence, `closeTask` ou `reopenTask`
 * (ou Claude, avec `ecriture`) pour son statut. Un refus ne bloque pas les autres ; le bilan se pose
 * sous la barre, et la sélection ne garde que les tâches refusées. Avec `ecriture`, tout le lot part
 * à Claude en une demande (`batchAskText`, #555), et le bilan dit « demandé à Claude ».
 */
export async function applyBatch($: EngineInterface, source: Source, change: BatchChange, what: string, keys?: readonly string[]): Promise<void> {
  if (batching || checking) {
    try {
      $.ui.toast('Une écriture est en cours : réessaie dans un instant.')
    } catch {
      // pas de toast sur cette surface
    }
    return
  }
  batching = true
  checking = true
  try {
    await afterBackgroundWrites()
    await setView($, () => ({ batchNote: SAVE_BUSY, confirmDone: [] }))
    const picked = (await read($, viewAtom)).picked ?? []
    // La question d'une coche (#355) dit ses tâches ; sans sélection ouverte, la sélection reste vide.
    const steps = batchPlan(await batchTasks($, source), keys ?? picked, change)
    const at = await $.clock.now()
    const outcomes: { task: Task; ok: boolean; why?: string }[] = []
    // Ce que le lot demande à Claude (`ecriture`, #555) : réuni ici, envoyé en un seul message.
    const asks: BatchAsk[] = []
    // RM-551 : ce qui n'a pas pu se vérifier, dit une fois au bilan.
    const notes = new Set<string>()
    for (const step of steps) {
      const whys = await runBatchStep($, source, step, at, asks, notes)
      outcomes.push({ task: step.task, ok: whys.length === 0, ...(whys.length > 0 ? { why: whys.join(' ; ') } : {}) })
    }
    const asked = batchAskText(asks)
    if (asked !== undefined) {
      queueSubmit($, asked)
      try {
        $.ui.toast(`Demandé à Claude : ${asked}`)
      } catch {
        // pas de toast sur cette surface
      }
    }
    const keep = outcomes.filter(o => !o.ok).map(o => taskKey(o.task))
    await update($, retryAtom, v => v + 1)
    // Une coche seule (#355) n'ouvre pas de sélection : ses refus se lisent au bilan.
    const kept = picked.length === 0 ? [] : keep
    await setView($, () => ({ picked: kept, batchNote: [batchSummary(outcomes, asked !== undefined ? `demandé à Claude (${what})` : what), ...[...notes].map(n => `${n}.`)].join(' '), ...(kept.length === 0 ? { batchMenu: '' } : {}) }))
  } finally {
    batching = false
    checking = false
  }
}

/**
 * Un pas d'un lot (#316), ou d'un clic sur une case (#355) : la tâche relue, ses champs réécrits par
 * `saveEdit`, puis sa clôture (`closeTask`) ou sa réouverture (`reopenTask`), ou Claude avec `ecriture` ;
 * la case joue son mouvement (#182). Rend ce qui ne s'est pas fait, vide quand tout a pris. Dans un lot,
 * ce qui part à Claude se range dans `asks` au lieu de partir (#555).
 */
async function runBatchStep($: EngineInterface, source: Source, step: BatchStep, at: number, asks?: BatchAsk[], notes?: Set<string>): Promise<string[]> {
  const key = taskKey(step.task)
  const fresh = async () => (await batchTasks($, source)).find(t => taskKey(t) === key)
  const whys: string[] = step.refused ? [step.refused] : []
  if (Object.keys(step.edit).length > 0) {
    const task = await fresh()
    const out = task === undefined ? { error: 'a quitté la roadmap' } : await saveEdit($, source, task, step.edit, asks).catch((err: unknown) => ({ error: err instanceof Error ? err.message : String(err) }))
    if ('error' in out) whys.push(out.error)
  }
  if (step.close || step.reopen) {
    const task = await fresh()
    const held = task !== undefined && step.close ? await claudeHeld($, source, [task]) : {}
    if (held.note) notes?.add(held.note)
    if (task === undefined) whys.push('a quitté la roadmap')
    else if (held.refusal) whys.push(held.refusal)
    else if (!(await checkByClaude($, source, task, step.close ? 'done' : 'reopen', 0, asks))) {
      // #556 : la case du sursis a déjà joué son mouvement ; à l'écriture, la ligne part sans le rejouer.
      if (!undoWriting.has(key)) checkMoves.set(key, { done: step.close, at })
      const out = step.close
        ? await closeTask($, source, task, 'done', '').catch((err: unknown) => ({ error: `Clôture impossible : ${err instanceof Error ? err.message : String(err)}` }))
        : await reopenTask($, source, task).catch((err: unknown) => ({ error: `Réouverture impossible : ${err instanceof Error ? err.message : String(err)}` }))
      if ('error' in out) {
        checkMoves.delete(key)
        whys.push(out.error)
      } else {
        if ('unwritten' in out && out.unwritten !== undefined) sayToast($, `${task.id ? `${taskLabel(task.id, source.prefix)} : ` : ''}${out.unwritten}`)
        if ('unread' in out && out.unread) notes?.add(out.unread)
      }
    }
  }
  // Une mère qui attend sa dernière étape : fermée avec elle, ou encore ouverte si une étape a refusé.
  // Avec `ecriture` (#555), rien ne la ferme ici : elle part dans la demande à Claude, après ses étapes, sauf si
  // l'une d'elles est retenue (RM-551).
  if (step.motherWaits) {
    const task = await fresh()
    const openKids = task?.id === undefined ? [] : (await batchTasks($, source)).filter(t => !t.done && t.parent === task.id && t.id !== task.id)
    const held = task?.done === false ? await claudeHeld($, source, [...openKids, task]) : {}
    if (held.refusal) whys.push(held.refusal)
    else if (task?.done === false && !(await checkByClaude($, source, task, 'done', 0, asks))) whys.push('se cochera avec sa dernière étape')
  }
  return whys
}

/**
 * Le clic sur une ligne (#355, maquette C ; retours de Bertrand du 2026-11-06) : son numéro choisit
 * (`togglePick`) ; sa case pose la question d'une coche en haut (`confirmDone` : la tâche seule, ou le lot
 * qu'elle rejoint), et le panneau remonte jusqu'à elle ; sans sélection, la case d'une faite la rouvre, sans
 * question, par les gardes d'un lot (`batchPlan`), ce qu'il a donné en toast.
 */
export async function caseClick($: EngineInterface, source: Source, task: Task, kids: readonly Task[], via: 'case' | 'number'): Promise<void> {
  const picked = (await read($, viewAtom)).picked ?? []
  const gesture = caseGesture({ task, picked, via })
  if (gesture === 'pick') return togglePick($, task, kids)
  // #596 : la case d'une mère prend ses filles ouvertes dans le même sursis.
  if (gesture === 'ask') return askDone($, withOpenKids(await batchTasks($, source), caseConfirmKeys(picked, task)))
  if (batching || checking) {
    try {
      $.ui.toast('Une écriture est en cours : réessaie dans un instant.')
    } catch {
      // pas de toast sur cette surface
    }
    return
  }
  batching = true
  checking = true
  try {
    await afterBackgroundWrites()
    const [step] = batchPlan(await batchTasks($, source), [taskKey(task)], { status: 'open' })
    if (step === undefined) return void (await afterCheck($, { error: 'a quitté la roadmap' }, ''))
    const whys = await runBatchStep($, source, step, await $.clock.now())
    await afterCheck($, whys.length > 0 ? { error: `${task.id ? `${taskLabel(task.id, source.prefix)} ` : ''}${whys.join(' ; ')}` } : { id: task.id }, 'rouverte', source.prefix)
  } finally {
    batching = false
    checking = false
  }
}

/**
 * La question d'une coche (#355) : le bandeau la pose en haut pour ces tâches, et le panneau remonte jusqu'à
 * lui (`nearest` : rien ne bouge s'il se voit déjà). « ✓ Faites » écrit par `applyBatch`, « Annuler » la retire.
 */
export async function askDone($: EngineInterface, keys: readonly string[]): Promise<void> {
  await setView($, () => ({ confirmDone: [...keys], batchNote: '', batchMenu: '' }))
  try {
    await $.ui.scroll({ to: { key: 'confirm-bar' }, in: PANE, block: 'nearest' })
  } catch {
    // le panneau a pu se fermer, ou la surface ne défile pas : la question reste posée
  }
}

/** Le geste d'une date dans le bilan d'un lot (#316) : « date au lun. 9 nov. », ou « sans date ». */
export function batchDueWord(day: string): string {
  if (day === '') return 'sans date'
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const at = new Date(Date.UTC(y, m - 1, d))
  const wd = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][at.getUTCDay()]
  const mo = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][m - 1]
  return `date au ${wd} ${d} ${mo}`
}

/**
 * « Tout clore » (#163, règle choisie par Bertrand) : les filles ouvertes d'abord, une par une par
 * `closeTask` (qui ferme la mère avec la dernière), puis la mère si elle reste ouverte. Chaque tâche est relue avant sa clôture : les lignes bougent.
 */
async function closeFamily($: EngineInterface, source: Source, mother: Task): Promise<void> {
  if (checking) return
  checking = true
  try {
    const listed = await load($, files(source).open, 'ROADMAP.md')
    const openKids = typeof listed === 'string' ? [] : listed.filter(t => !t.done && t.parent === mother.id && t.id !== mother.id)
    const open = openKids.length
    // Chaque fille cochée joue son mouvement (#182), à son premier dessin faite.
    const at = await $.clock.now()
    for (const kid of openKids) if (!undoWriting.has(taskKey(kid))) checkMoves.set(taskKey(kid), { done: true, at })
    const held = await claudeHeld($, source, [...openKids, mother])
    if (held.refusal) return void (await afterCheck($, { error: held.refusal }, ''))
    if (await checkByClaude($, source, mother, 'family', open, undefined, openKids)) return
    const fresh = async (id: string | undefined) => {
      const tasks = await load($, files(source).open, 'ROADMAP.md')
      return typeof tasks === 'string' ? undefined : withParentDates(tasks).find(t => !t.done && t.id === id)
    }
    const all = await load($, files(source).open, 'ROADMAP.md')
    const kids = typeof all === 'string' ? [] : all.filter(t => !t.done && t.parent === mother.id && t.id !== undefined && t.id !== mother.id).map(t => t.id)
    let out: { id?: string; note?: string } | { error: string } = { id: mother.id }
    for (const id of kids) {
      const kid = await fresh(id)
      if (kid === undefined) continue
      out = await closeTask($, source, kid, 'done', '').catch((err: unknown) => ({ error: `Clôture impossible : ${err instanceof Error ? err.message : String(err)}` }))
      if ('error' in out) return void (await afterCheck($, out, ''))
      if ('unwritten' in out && typeof out.unwritten === 'string') sayToast($, out.unwritten)
    }
    const head = await fresh(mother.id)
    if (head !== undefined) out = await closeTask($, source, head, 'done', '').catch((err: unknown) => ({ error: `Clôture impossible : ${err instanceof Error ? err.message : String(err)}` }))
    if ('error' in out) return void (await afterCheck($, out, ''))
    await afterCheck($, { id: mother.id }, `faite, avec ses ${kids.length} étape${kids.length > 1 ? 's' : ''} ouverte${kids.length > 1 ? 's' : ''}`, source.prefix)
  } finally {
    checking = false
  }
}

/** Les valeurs tapées dans la fiche en édition (#161), par `<taskKey>|<champ>` : un redessin ne les perd pas. */
export const editDrafts = new Map<string, string>()
export const SAVE_BUSY = '…'
let saving = false

/**
 * L'édition affichée sans attendre (#354). Enregistrer pose ici ce que la roadmap dira une fois écrite, le
 * panneau le dessine aussitôt, et l'écriture (pull, fichiers, commit, push) tourne en fond, une à la fois
 * (`inBackground`). D'affichage seul : les écritures relisent toujours les vrais fichiers, jamais ceci.
 * `open` et `done` sont les textes des deux fichiers à montrer, `axes` les styles d'axe à appliquer dans l'ordre.
 */
type AxisMove = { from: string; to: string; style: AxisStyle }
type PendingEdit = { dir: string; open?: string; done?: string; axes: AxisMove[] }
let pendingEdit: PendingEdit | undefined
/** Change à chaque pose ou retrait de l'attente : la clé des données gardées en mémoire. */
let pendingRev = 0
let backgroundJobs = 0
let backgroundChain: Promise<unknown> = Promise.resolve()

function setPending(next: PendingEdit | undefined): void {
  pendingEdit = next
  pendingRev++
  // Une écriture du plugin relit toujours ses fichiers : la date et la taille d'une ligne cochée (`[ ]` → `[x]`) peuvent
  // ne pas bouger, et `loadParsed` rendrait l'ancienne roadmap (#520, la tenue d'une ligne cochée perdue).
  paneCache = undefined
  parsedFiles.clear()
}

/** L'attente de cette source, s'il y en a une. */
export function pendingFor(source: { dir: string }): PendingEdit | undefined {
  return pendingEdit && pendingEdit.dir === source.dir ? pendingEdit : undefined
}

/** Les styles d'axe d'une source, les mouvements en attente appliqués : `from` retiré, `to` reçoit son style. */
export function applyAxisMoves(axes: Readonly<Record<string, AxisStyle>> | undefined, moves: readonly AxisMove[]): Record<string, AxisStyle> {
  const out: Record<string, AxisStyle> = { ...(axes ?? {}) }
  for (const m of moves) {
    delete out[m.from]
    if (m.style.color !== undefined || m.style.label !== undefined) out[m.to] = m.style
    else delete out[m.to]
  }
  return out
}

/** Les textes que le panneau montre : l'attente d'abord, sinon les fichiers. */
async function shownTexts($: EngineInterface, source: Source): Promise<{ open: string; done: string | undefined }> {
  const { open, done } = files(source)
  const pending = pendingFor(source)
  return { open: pending?.open ?? (await $.fs.read(open)), done: pending?.done ?? (await readOr($, done)) }
}

/**
 * Une écriture en fond, après les précédentes. `job` rend `true` quand elle a réussi. Elle ne lève jamais.
 * Succès : plus rien en attente que pour les écritures qui suivent, les données se relisent. Échec : l'attente
 * s'efface tout de suite (`job` a rouvert l'édition), les fichiers relus font foi.
 */
/**
 * Attend la fin des écritures en fond (#354) : une autre écriture de la roadmap (clore, rouvrir, cocher, le
 * drapeau) part après elles, jamais en même temps. Jamais depuis un job de la chaîne : il s'attendrait lui-même.
 */
async function afterBackgroundWrites(): Promise<void> {
  await backgroundChain.catch(() => undefined)
}

function inBackground($: EngineInterface, job: () => Promise<boolean>): void {
  backgroundJobs++
  backgroundChain = backgroundChain
    .then(job)
    .catch(() => false)
    .then(async ok => {
      backgroundJobs--
      if (!ok || backgroundJobs === 0) setPending(undefined)
      else {
        paneCache = undefined
        parsedFiles.clear()
      }
      knownSource = undefined
      await update($, retryAtom, v => v + 1).catch(() => undefined)
    })
}

export function clearDrafts(key: string): void {
  for (const k of [...editDrafts.keys()]) if (k.startsWith(`${key}|`)) editDrafts.delete(k)
}

/** Les règles du projet qui contrôlent la ligne éditée (#155), les parents clos compris : refusés à la fiche comme à l'écriture (#289). */
async function editRules($: EngineInterface, source: Source): Promise<Partial<LintRules>> {
  const settings = projectSettings(source)
  return { requis: settings.requis, requiredOn: settings.requiredOn, cles: settings.cles, freeAxes: settings.freeAxes, closed: doneIds(await readOr($, files(source).done)) }
}

/**
 * Réécrit la ligne d'une tâche ouverte depuis sa fiche (#161), par le chemin de « Marquer faite »
 * (`closeTask`) : le panneau écrit
 * ROADMAP.md (`throughGate`). La
 * ligne se contrôle d'abord (`editInTexts`, règles du projet) : refusée, rien ne s'écrit. Un projet
 * qui déclare `ecriture` (#164) : la ligne contrôlée, la demande part à Claude (`asked`), rien ne s'écrit ici.
 */
async function saveEdit(
  $: EngineInterface,
  source: Source,
  task: Task,
  edit: TaskEdit,
  asks?: BatchAsk[],
  /** Des fichiers neufs qui partent au même commit que la ligne (une capture jointe, RM-411), par chemin entier. */
  extra: readonly string[] = [],
): Promise<{ id?: string; warnings: string[]; note?: string; asked?: string } | { error: string; field?: EditField }> {
  const { open } = files(source)
  const rules = await editRules($, source)
  const route = editRoute({ ecriture: source.ecriture, task, edit })
  if (route.via === 'claude') {
    // `ecriture` (#164) : la ligne se contrôle ici, puis Claude l'écrit par l'outil du projet ; refusée, rien ne part.
    const out = editInTexts(await $.fs.read(open), task, edit, rules)
    if ('error' in out) return out
    if (!out.changed) return { ...(task.id ? { id: task.id } : {}), warnings: [] }
    // Dans un lot (#555), la demande rejoint celles du lot : `applyBatch` les envoie ensemble.
    if (asks !== undefined) asks.push({ kind: 'edit', task, edit })
    else queueSubmit($, route.text)
    return { ...(task.id ? { id: task.id } : {}), warnings: out.warnings, asked: route.text }
  }
  let warnings: string[] = []
  const wrote = await throughGate(
    $,
    source,
    ['ROADMAP.md'],
    () => `roadmap: edit ${task.id ? taskLabel(task.id, source.prefix) : clip(task.label, 40)}`,
    async (texts): Promise<Record<string, string> | { error: string; field?: EditField }> => {
      const openText = texts['ROADMAP.md']
      if (openText === undefined) return { error: "ROADMAP.md est introuvable : rien n'a été écrit." }
      const out = editInTexts(openText, task, edit, rules)
      if ('error' in out) return out
      warnings = out.warnings
      return out.changed ? { 'ROADMAP.md': out.open } : {}
    },
    // Un fichier joint que git refuse (dossier ignoré, autre dépôt) reste sur le disque, et la ligne part seule.
    extra,
  )
  if ('error' in wrote) return wrote
  return { ...(task.id ? { id: task.id } : {}), warnings, ...(wrote.note ? { note: wrote.note } : {}) }
}

/** Ce que rend l'écriture à `writeRoadmapFiles` : les textes à écrire, par nom, ou un refus. */
type Written = Record<string, string> | { error: string }

/**
 * `throughGate` pour un ou deux fichiers : `write` reçoit le texte du premier de `names`, puis celui du second
 * s'il existe, et rend les textes à écrire, par nom ; un `message` qui dépend de ce qui a pris se dit après elle.
 */
async function writeRoadmapFiles(
  $: EngineInterface,
  source: Source,
  names: readonly string[],
  message: string | (() => string),
  write: (first: string, second: string | undefined) => Promise<Written>,
): Promise<{ note?: string } | { error: string }> {
  return throughGate($, source, names, typeof message === 'string' ? () => message : message, async texts => {
    const first = texts[names[0] as string]
    if (first === undefined) return { error: `${names[0]} est introuvable : rien n'a été écrit.` }
    return write(first, texts[names[1] as string])
  })
}

/**
 * Où vit le style des axes d'une roadmap (#286) : son `.claude/roadmap.json` ; une source déclarée dans
 * `~/.claude/roadmap-perso.json`, son entrée ; une roadmap seule, un `.claude/roadmap.json` à créer à sa racine.
 */
async function axisConfigOf($: EngineInterface, source: Source): Promise<{ path: string; perso?: string }> {
  const project = `${source.root ?? source.dir}/.claude/roadmap.json`
  if (await $.fs.exists(project).catch(() => false)) return { path: project }
  const perso = await readPerso($)
  if (perso.sources.some(s => s.name === source.name)) {
    let home = ''
    try {
      home = ((await $.env.get('HOME')) ?? '').replace(/\/+$/, '')
    } catch {
      // sans HOME, le chemin part de la racine et l'écriture échoue, dite sous le champ
    }
    return { path: `${home}/.claude/roadmap-perso.json`, perso: source.name }
  }
  return { path: project }
}

let axisSaving = false

/** Un toast, sans lever sur une surface qui n'en a pas. */
export function sayToast($: EngineInterface, text: string): void {
  try {
    $.ui.toast(text)
  } catch {
    // pas de toast sur cette surface
  }
}

/**
 * L'étiquette vérifiée (#635) : « vérifié:non » devient « vérifié:<aujourd'hui> » sur les lignes closes des `ids`,
 * en une seule écriture de ROADMAP-fait.md, ou l'inverse (`on` faux). Le même geste que l'op `verify` de `tasks`.
 */
export async function setVerified($: EngineInterface, source: Source, ids: readonly string[], on: boolean): Promise<void> {
  await afterBackgroundWrites()
  const today = todayOf(await $.clock.now())
  const list = ids.map(id => taskLabel(id, source.prefix)).join(', ')
  const out = await writeRoadmapFiles($, source, ['ROADMAP-fait.md'], `roadmap: ${on ? 'verify' : 'unverify'} ${list}`, async (text): Promise<Written> => {
    const next = on ? verifyInText(text, ids, today) : ids.reduce((t, id) => unverifyInText(t, id), text)
    if (next === text) return { error: `${list} a bougé dans ROADMAP-fait.md depuis l'affichage : rien n'a été écrit, réessaie.` }
    return { 'ROADMAP-fait.md': next }
  }).catch((err: unknown) => ({ error: `Écriture impossible : ${err instanceof Error ? err.message : String(err)}` }))
  if (!('error' in out)) {
    paneCache = undefined
    parsedFiles.clear()
    knownSource = undefined
    await setView($, v => ({ verifyPick: (v.verifyPick ?? []).filter(id => !ids.includes(id)) }))
  }
  await afterCheck($, 'error' in out ? out : { note: out.note ?? '', id: ids.length === 1 ? ids[0] as string : `${ids.length} tasks` }, on ? 'vérifiée' : 'repassée non vérifiée', source.prefix)
}

/**
 * `livrable:` de la task `id` gagne les chemins que rend `missing`, calculés sur la ligne relue (RM-299), par le
 * chemin de l'édition d'une fiche. `added` : ceux écrits ; `error` : rien ne l'est.
 */
export async function saveOutputs(
  $: EngineInterface,
  source: Source,
  id: string,
  missing: (tasks: readonly Task[]) => string[],
): Promise<{ added: string[]; note?: string } | { error: string }> {
  try {
    await afterBackgroundWrites()
    // Aucun script du projet ne part sans geste (#277).
    if (source.ecriture !== undefined) return { error: "ce projet écrit sa roadmap par son propre outil" }
    // Ce que la capture savait avant notre écriture : elle seule dit si la session avait touché la roadmap.
    const c = capture?.source.dir === source.dir ? capture : undefined
    const before = c ? joined(await roadmapNow($, c.source)) : undefined
    // Lues avant la roadmap : entre sa lecture et son écriture, plus aucun aller-retour.
    const rules = await editRules($, source)
    let added: string[] = []
    const out = await writeRoadmapFiles($, source, ['ROADMAP.md'], `roadmap: livrable ${taskLabel(id, source.prefix)}`, async (text): Promise<Written> => {
      const tasks = parseRoadmap(text, 'ROADMAP.md')
      const task = tasks.find(t => t.id === id && !t.done)
      if (!task) return { error: `${taskLabel(id, source.prefix)} n'est plus ouverte dans ROADMAP.md` }
      added = missing(tasks)
      if (added.length === 0) return {}
      const livrable = withOutputs(task.livrable, added)
      if (livrable === undefined) return { error: 'un chemin que la ligne ne sait pas porter' }
      const edited = editInTexts(text, task, { livrable }, rules)
      return 'error' in edited ? edited : { 'ROADMAP.md': edited.open }
    })
    if ('error' in out) return out
    if (added.length > 0) {
      paneCache = undefined
      parsedFiles.clear()
      knownSource = undefined
      try {
        await restamp($, source)
        if (c) {
          // L'écriture du plugin ne passe pas pour celle de la session.
          const after = await roadmapNow($, c.source)
          if (c.atStart === before) c.atStart = joined(after)
          if (c.roadmapAtTurn === before) c.roadmapAtTurn = joined(after)
          if (joined(c.seen) === before) c.seen = after
        }
      } catch {
        // la ligne est écrite : le panneau et la capture se rattraperont
      }
    }
    return { added, ...(out.note !== undefined ? { note: out.note } : {}) }
  } catch (err) {
    return { error: `écriture impossible : ${err instanceof Error ? err.message : String(err)}` }
  }
}

/**
 * Enregistre l'édition d'un axe (#286) : le renommage d'abord, quand le slug du nom change (le panneau écrit
 * ROADMAP.md et ROADMAP-fait.md ; avec `ecriture` : la demande part à Claude), puis la couleur et le
 * libellé dans la config. Un refus connu d'avance (nom sans slug, axe déjà pris) se dit sous le champ, l'édition
 * reste ouverte. Le reste s'affiche aussitôt et s'écrit en fond (#354) : l'édition se ferme, le nouveau nom est
 * dessiné ; un échec remet l'ancien nom, rouvre l'édition avec le brouillon et l'erreur, et le dit en toast.
 * La voie `claude` n'attend rien : la roadmap est écrite plus tard par Claude, la config ici, comme avant.
 */
export async function saveAxisEdit($: EngineInterface, source: Source, from: string, label: string, color: AxisStyle['color']): Promise<void> {
  if (axisSaving) return
  axisSaving = true
  const fail = (why: string) => setView($, () => ({ axisNote: why }))
  try {
    const name = label.replace(/\s+/g, ' ').trim()
    const to = axisSlug(name)
    if (to === '') return void (await fail('Ce nom ne donne aucun slug : mets-y au moins une lettre ou un chiffre.'))
    await setView($, () => ({ axisNote: SAVE_BUSY }))
    const origin = (await read($, viewAtom)).axisEdit ?? ''
    const shown = await shownTexts($, source)
    const check = to !== from ? renameAxisInTexts(shown.open, shown.done, from, to) : undefined
    if (check && 'error' in check) return void (await fail(check.error))
    const route = to !== from ? renameAxisRoute({ ecriture: source.ecriture, from, to }) : undefined
    // Le libellé ne se garde que s'il dit autre chose que l'axe à majuscule.
    const style: AxisStyle = { ...(color ? { color } : {}), ...(name !== axisName(to, undefined) ? { label: name } : {}) }
    const before = source.axes?.[from] ?? {}
    const styleChanged = to !== from || before.color !== style.color || before.label !== style.label
    const closeEdit = () =>
      setView($, v => ({ axisEdit: '', axisDraft: undefined, axisPick: '', axisNote: '', ...(v.axis === from ? { axis: to } : {}) }))
    if (!styleChanged) return void (await closeEdit())
    /** Les écritures : les fichiers de la roadmap (voie du panneau), puis la config. */
    const write = async (): Promise<{ note: string } | { error: string }> => {
      try {
        let note = ''
        if (route?.via === 'panel') {
          const out = await writeRoadmapFiles($, source, ['ROADMAP.md', 'ROADMAP-fait.md'], `roadmap: axe ${from} → ${to}`, async (open, done) => {
            const fresh = renameAxisInTexts(open, done, from, to)
            if ('error' in fresh) return fresh
            return { 'ROADMAP.md': fresh.open, ...(fresh.done !== undefined ? { 'ROADMAP-fait.md': fresh.done } : {}) }
          })
          if ('error' in out) return out
          note = out.note ?? ''
        }
        const where = await axisConfigOf($, source)
        const text = await readOr($, where.path)
        const next = where.perso !== undefined && text !== undefined ? withPersoAxisStyle(text, where.perso, { from, to, style }) : withAxisStyle(text, { from, to, style })
        await $.fs.write(where.path, next)
        return { note }
      } catch (err) {
        return { error: `Rien d'écrit : ${err instanceof Error ? err.message : String(err)}` }
      }
    }
    if (route?.via === 'claude') {
      // Claude écrit la roadmap, le panneau la config, tout de suite : rien à afficher en attente.
      queueSubmit($, route.text)
      const out = await write()
      if ('error' in out) return void (await fail(out.error))
      knownSource = undefined
      await update($, stampAtom, v => v + 1)
      await closeEdit()
      sayToast($, [route.note, out.note].filter(n => n !== '').join(' ; '))
      return
    }
    // Le nouveau nom se dessine aussitôt (#354) ; l'écriture suit en fond, derrière les précédentes.
    const prev = pendingFor(source)
    const open = check ? check.open : prev?.open
    const done = check ? (check.done ?? prev?.done) : prev?.done
    setPending({ dir: source.dir, ...(open !== undefined ? { open } : {}), ...(done !== undefined ? { done } : {}), axes: [...(prev?.axes ?? []), { from, to, style }] })
    await closeEdit()
    inBackground($, async () => {
      const out = await write()
      if ('error' in out) {
        setPending(undefined)
        await setView($, v => ({
          axisEdit: origin !== '' ? origin : `head:${from}`,
          axisDraft: label,
          axisPick: color ?? '',
          axisNote: out.error,
          ...(to !== from && v.axis === to ? { axis: from } : {}),
        }))
        sayToast($, `Pas enregistré : ${out.error}`)
        return false
      }
      await update($, stampAtom, v => v + 1)
      if (out.note !== '') sayToast($, out.note)
      return true
    })
  } catch (err) {
    await fail(`Rien d'écrit : ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    axisSaving = false
  }
}

/** La clé du store qui garde le jour du dernier report des étapes de journée d'une roadmap (#277). */
function dayStepsKey(source: Source): string {
  return `day-steps:${source.dir}`
}

/**
 * Les étapes de journée qui passent (#277), une fois par jour au démarrage d'une session : le jour
 * se pose au store avant d'écrire (deux sessions ouvertes ensemble n'écrivent qu'une fois), puis les
 * étapes passées avancent par la voie du projet : Claude pour l'outil d'`ecriture`
 * (aucun script du projet ne se lance sans geste), sinon le panneau (`throughGate`). Rien n'est demandé ; une panne
 * se tait.
 */
export async function rollDayStepsOnStart($: EngineInterface, source: Source): Promise<void> {
  const today = todayOf(await $.clock.now())
  const key = dayStepsKey(source)
  if ((await storeGet($, key).catch(() => undefined)) === today) return
  const { open } = files(source)
  const aPreuve = projectSettings(source).aPreuve
  const first = rollDaySteps((await readOr($, open)) ?? '', today, aPreuve)
  await storeSet($, key, today)
  if (first.moves.length === 0) return
  // Aucun script du projet ne se lance seul au démarrage : `ecriture` passe par Claude.
  const route = rollRoute({ ecriture: source.ecriture, moves: first.moves, ...(source.prefix ? { prefix: source.prefix } : {}) })
  if (route === undefined) return
  if (route.via === 'claude') return queueSubmit($, route.text)
  let ids = ''
  const wrote = await throughGate($, source, ['ROADMAP.md'], () => `roadmap: report des étapes de journée ${ids}`, async (texts): Promise<Record<string, string> | { error: string }> => {
    // Relue à chaque essai : une autre machine a pu reporter ou cocher entre-temps.
    const out = rollDaySteps(texts['ROADMAP.md'] ?? '', today, aPreuve)
    ids = out.moves.map(m => (m.id ? taskLabel(m.id, source.prefix) : clip(m.label, 30))).join(', ')
    return out.moves.length > 0 ? { 'ROADMAP.md': out.open } : {}
  })
  if (!('error' in wrote) && ids !== '') await update($, retryAtom, v => v + 1)
}

/**
 * Entrée dans un champ ouvert de la fiche (#342, remplace « Enregistrer » de #161) : ce seul champ s'écrit.
 * Valeur inchangée : le champ se referme, rien n'est écrit. La ligne se contrôle d'abord sur le texte affiché :
 * refusée, le refus se dit sous le champ, qui reste ouvert. Sinon (#354) le champ se referme, la fiche montre
 * la ligne éditée aussitôt avec le V « enregistré », et l'écriture tourne en fond, une à la fois : un second
 * champ peut s'enchaîner pendant ce temps. Un échec rouvre ce champ avec son brouillon et l'erreur, et le dit
 * en toast. La voie `claude` (`ecriture`) n'attend rien : l'écriture se fait ici, comme avant.
 */
export async function confirmField($: EngineInterface, source: Source, task: Task, spec: EditSpec, value: string): Promise<void> {
  if (saving) return
  saving = true
  const key = taskKey(task)
  const draftKey = `${key}|${spec.field}`
  try {
    const edit = fieldEdit(spec, value)
    if (Object.keys(edit).length === 0) {
      editDrafts.delete(draftKey)
      await setView($, () => ({ editOpen: '', editNote: '', editField: '' }))
      return
    }
    editDrafts.set(draftKey, value)
    await setView($, () => ({ editNote: SAVE_BUSY, editField: spec.field }))
    const refuse = (out: { error: string; field?: EditField }) => setView($, () => ({ editNote: out.error, editField: spec.field }))
    const shown = await shownTexts($, source).catch(() => undefined)
    const rules = await editRules($, source)
    const first = shown ? editInTexts(shown.open, task, edit, rules) : undefined
    if (first && 'error' in first) return void (await refuse(first))
    const route = editRoute({ ecriture: source.ecriture, task, edit })
    const finish = async (out: { id?: string; warnings: string[]; note?: string; asked?: string }, inFront: boolean) => {
      editDrafts.delete(draftKey)
      // En fond, l'édition a déjà avancé (peut-être rouverte sur un autre champ) : seul le toast le dit.
      if (inFront) {
        const note = [...(out.asked ? [`Demandé à Claude : ${out.asked}`] : []), ...out.warnings, ...(out.note ? [out.note] : [])].join(' ; ')
        await setView($, () => ({ editOpen: '', editSaved: spec.field, editNote: note, editField: '', ...(out.id ? { selected: `id:${out.id}` } : {}) }))
      }
      await update($, retryAtom, v => v + 1)
      sayToast($, out.asked ? `Demandé à Claude : ${out.asked}` : `${out.id ? `${taskLabel(out.id, source.prefix)} ` : 'Task '}enregistrée${out.note ? ` : ${out.note}` : ''}`)
    }
    const caught = (err: unknown) => ({ error: `Enregistrement impossible : ${err instanceof Error ? err.message : String(err)}` })
    if (!first || !first.changed || route.via === 'claude') {
      // Rien à écrire, ou Claude l'écrit plus tard : pas d'attente d'affichage, l'écriture se fait ici.
      const out = await saveEdit($, source, task, edit).catch(caught)
      if ('error' in out) return void (await refuse(out))
      return void (await finish(out, true))
    }
    const prev = pendingFor(source)
    setPending({ dir: source.dir, open: first.open, ...(prev?.done !== undefined ? { done: prev.done } : {}), axes: prev?.axes ?? [] })
    await setView($, () => ({ editOpen: '', editSaved: spec.field, editNote: '', editField: '', ...(task.id ? { selected: `id:${task.id}` } : {}) }))
    inBackground($, async () => {
      const out = await saveEdit($, source, task, edit).catch(caught)
      if ('error' in out) {
        // Les écritures qui suivaient s'appuyaient sur celle-ci : l'attente s'efface, les fichiers font foi.
        setPending(undefined)
        // Un autre champ ouvert depuis : il reste tel quel, le brouillon de celui-ci est gardé et le toast le dit.
        await setView($, v => (v.editOpen && v.editOpen !== spec.field && v.editing === key ? {} : { editing: key, editOpen: spec.field, editSaved: '', editNote: out.error, editField: spec.field }))
        sayToast($, `Pas enregistré : ${out.error}`)
        return false
      }
      await finish(out, false)
      return true
    })
  } finally {
    saving = false
  }
}

/**
 * Le clic sur le drapeau de la fiche (#300, F1) : pose `prio:oui`, ou retire `prio:` d'une prioritaire
 * (`prio:1` de l'ancienne échelle comprise), par `saveEdit`, la voie d'écriture du projet ; une à la fois.
 */
export async function togglePriority($: EngineInterface, source: Source, task: Task): Promise<void> {
  if (saving) return
  saving = true
  try {
    await afterBackgroundWrites()
    const out = await saveEdit($, source, task, { prio: isPriority(task) ? '' : 'oui' }).catch((err: unknown) => ({
      error: `Enregistrement impossible : ${err instanceof Error ? err.message : String(err)}`,
    }))
    if (!('error' in out)) await update($, retryAtom, v => v + 1)
    try {
      $.ui.toast('error' in out ? out.error : out.asked ? `Demandé à Claude : ${out.asked}` : `${out.id ? `${taskLabel(out.id, source.prefix)} ` : 'Task '}enregistrée${out.note ? ` : ${out.note}` : ''}`)
    } catch {
      // pas de toast sur cette surface : la ligne redessinée le montre
    }
  } finally {
    saving = false
  }
}

/**
 * Écrit un fichier neuf sous `base`, sans suivre de lien : ni son dossier ni lui ne mènent ailleurs (relecture de sécurité de la
 * PR 489). `false` : rien n'est écrit.
 */
async function writeUnder($: EngineInterface, base: string, path: string, data: string | { base64: string }): Promise<boolean> {
  try {
    const dir = parentDir(path)
    if ((await $.process.run(['mkdir', '-p', dir], { timeoutMs: 5_000 })).exitCode !== 0) return false
    const realOf = async (p: string) => (await $.fs.stat(p, { resolve: true })).realPath
    const realBase = await realOf(base)
    const realDir = await realOf(dir)
    if (realBase === undefined || realDir !== `${realBase}${dir.slice(base.length)}`) return false
    // Un lien à la place du fichier se refuse, même cassé : l'écriture le suivrait.
    if ((await $.fs.stat(path).catch(() => undefined))?.isLink) return false
    if (typeof data !== 'string') return (await runPython($, ['-c', WRITE_PICTURE, path], realDir, 30_000, data.base64)).exitCode === 0
    await $.fs.write(path, data)
    return true
  } catch {
    return false
  }
}

/** La task qui attend une capture (RM-411, lot D) : posée au clic sur « + Capture », gardée en mémoire, le temps que sa fiche reste ouverte. */
let captureWait: { source: Source; id: string; at: number } | undefined

export const captureWaiting = (source: Source, id: string | undefined, now: number): boolean =>
  captureWait !== undefined && captureWait.source.dir === source.dir && captureWait.id === id && now - captureWait.at < CAPTURE_WAIT_MS

/** Une autre fiche, ou la liste, à l'écran : l'attente s'oublie, une image collée ensuite n'est pas pour elle. */
export function leaveCapture(source?: Source, id?: string): void {
  if (captureWait && (captureWait.source.dir !== source?.dir || captureWait.id !== id)) captureWait = undefined
}

/** Le clic sur « + Capture » (`id`) ou sur « Annuler ». */
export async function waitCapture($: EngineInterface, source: Source, id?: string): Promise<void> {
  captureWait = id === undefined ? undefined : { source, id, at: await $.clock.now() }
  await update($, retryAtom, v => v + 1)
}

/**
 * L'image du message de la personne, rangée dans le projet puis écrite dans `pj:` de la task qui l'attend, par la voie d'écriture
 * de son projet. Les octets se lisent pendant le message, l'écriture part en fond : le message n'attend pas git. Rend ce que
 * Claude doit savoir ; sans image, rien, et l'attente reste. Une ligne refusée : l'image s'efface, et la case attend encore.
 */
export async function joinCapture($: EngineInterface, e: { text?: string; attachments?: readonly Pasted[] }): Promise<string | undefined> {
  const wait = captureWait
  const now = await $.clock.now()
  if (!wait || !captureWaiting(wait.source, wait.id, now)) return undefined
  const pictures = await readPasted(e.attachments, async o => await $.prompt.media(o))
  if (pictures.length === 0) {
    for (const path of pastedPaths(e.text ?? '')) {
      // Le chemin vient du texte du message : son chemin réel doit rester dans le dossier des images de Claude.
      const real = await $.fs.stat(path, { resolve: true }).then(x => (x.kind === 'file' ? x.realPath : undefined), () => undefined)
      if (real === undefined || pastedPaths(`[Image: source: ${real}]`)[0] !== real) continue
      const base64 = await $.fs.read(real, { as: 'bytes' }).then(x => x.base64, () => undefined)
      const mediaType = pictureType(base64 ?? '')
      if (base64 !== undefined && mediaType !== undefined) pictures.push({ base64, mediaType })
    }
  }
  const { source, id } = wait
  // Le chemin de `pj:` part de la racine du projet ; une roadmap tenue hors de lui garde ses images à côté d'elle.
  const base = source.root && `${source.dir}/`.startsWith(`${source.root}/`) ? source.root : source.dir
  const shots: { rel: string; path: string; base64: string }[] = []
  let rank = 0
  for (const p of pictures) {
    // Deux captures dans la même minute : la seconde ne remplace pas la première.
    for (let tries = 0; tries < 50; tries++, rank++) {
      const name = captureName(now, rank, p.mediaType)
      const rel = name === undefined ? undefined : captureRel(id, name)
      if (rel === undefined) break
      if (await $.fs.exists(`${base}/${rel}`).catch(() => false)) continue
      shots.push({ rel, path: `${base}/${rel}`, base64: p.base64 })
      rank++
      break
    }
  }
  if (shots.length === 0) return undefined
  captureWait = undefined
  const label = taskLabel(id, source.prefix)
  inBackground($, async () => {
    const written: string[] = []
    const drop = async (why: string) => {
      if (written.length > 0) await $.process.run(['rm', '-f', '--', ...written], { timeoutMs: 5_000 }).catch(() => undefined)
      captureWait ??= { ...wait, at: await $.clock.now() }
      sayToast($, `Capture pas jointe à ${label}, colle-la à nouveau : ${why}`)
      return false
    }
    for (const f of shots) {
      if (!(await writeUnder($, base, f.path, { base64: f.base64 }))) return await drop("l'image ne s'écrit pas dans le projet")
      written.push(f.path)
    }
    const task = parseRoadmap(await $.fs.read(files(source).open), 'ROADMAP.md').find(t => t.id === id && !t.done)
    if (!task) return await drop("sa ligne n'est plus ouverte")
    const pj = [...new Set([...(task.pj ?? []), ...shots.map(f => f.rel)])].join(',')
    const out = await saveEdit($, source, task, { pj }, undefined, shots.map(f => f.path)).catch((err: unknown) => ({ error: err instanceof Error ? err.message : String(err) }))
    if ('error' in out) return await drop(out.error)
    sayToast($, out.asked ? `Demandé à Claude : ${out.asked}` : `${shots.length > 1 ? 'Images rangées' : 'Image rangée'} sur la fiche de ${label}${out.note ? ` : ${out.note}` : ''}`)
    return true
  })
  const many = shots.length > 1
  return `Plugin roadmap : la personne joint ${many ? 'les images' : "l'image"} de ce message à la task ${label} depuis sa fiche ; le plugin ${many ? 'les' : 'la'} range dans ${shots.map(f => `\`${f.rel}\``).join(', ')} et l'écrit dans \`pj:\`. Rien à faire pour cela ; réponds au reste du message, s'il en a un.`
}

/** Le chemin réel (liens résolus) et ce que `openVerdict` en dit sous le dossier du projet (#349). */
async function resolveInside($: EngineInterface, source: Source, path: string, reach: Reach = 'own'): Promise<{ verdict: ReturnType<typeof openVerdict>; real?: string }> {
  const realOf = async (p: string): Promise<string | undefined> => {
    try {
      return (await $.fs.stat(p, { resolve: true })).realPath
    } catch {
      return undefined
    }
  }
  const real = await realOf(path)
  let kind: string | undefined
  if (real !== undefined) {
    try {
      kind = (await $.fs.stat(real)).kind
    } catch {
      kind = undefined
    }
  }
  const bases = [...new Set([await realOf(source.root ?? source.dir), await realOf(source.dir)])]
  const documents = reach === 'read' ? await Promise.all((source.documents ?? []).map(realOf)) : []
  const verdict = openVerdict(real !== undefined && kind !== undefined ? { path: real, kind } : undefined, bases, documents)
  return { verdict, ...(real !== undefined ? { real } : {}) }
}

/** RM-873 : le chemin réel d'un fichier que le plugin peut lire ou écrire : un document du projet, sinon `undefined`. `read` ne sert qu'à lire. */
export async function realInside($: EngineInterface, source: Source, path: string, reach: Reach = 'own'): Promise<string | undefined> {
  const { verdict, real } = await resolveInside($, source, path, reach)
  return verdict === 'ok' ? real : undefined
}

/**
 * Le texte d'un fichier du projet, par son chemin réel ; `undefined` : absent, illisible, ou hors du projet (chemin absolu,
 * `..`, lien). Ce qui part au modèle ou dans un brief se lit par ici (F354, F355).
 */
async function readInside($: EngineInterface, source: Source, path: string): Promise<string | undefined> {
  const { verdict, real } = await resolveInside($, source, path)
  // `notDocument` ne dit que l'extension, que `open` lancerait : le fichier est du projet, et une lecture ne lance rien.
  return real !== undefined && (verdict === 'ok' || verdict === 'notDocument') ? readOr($, real) : undefined
}

/**
 * RM-870 : les documents que cite la ligne et qu'une session cloud ne verra pas (`unseenDocs`). Une mission ne lit aucun
 * dépôt ; un `depot` déclaré qui n'est pas l'origine du dossier ne porte rien de ce dossier.
 */
async function unseenDocsOf($: EngineInterface, source: Source, task: Task, o: { branch: string; mission: boolean; depot?: string }): Promise<UnseenDoc[]> {
  const paths = citedDocs(task)
  if (paths.length === 0) return []
  const root = source.root ?? source.dir
  const realRoots = (await Promise.all([...new Set([root, source.dir])].map(async p => (await $.fs.stat(p, { resolve: true }).catch(() => undefined))?.realPath))).filter(p => p !== undefined)
  const elsewhere = o.mission || (o.depot !== undefined && (await cloudRepoOf($, root))?.toLowerCase() !== o.depot.toLowerCase())
  return unseenDocs(
    {
      git: (...args) => $.process.run(['git', '-C', root, ...args], { timeoutMs: 30_000 }),
      open: async written => {
        for (const path of pathCandidates(source, written)) {
          const { verdict, real } = await resolveInside($, source, path)
          if (real === undefined || (verdict !== 'ok' && verdict !== 'notDocument')) continue
          const text = realRoots.some(r => isSendable(real, r)) ? await readOr($, real) : undefined
          return { ...(path.startsWith(`${root}/`) ? { rel: path.slice(root.length + 1) } : {}), ...(text !== undefined ? { text } : {}) }
        }
        return undefined
      },
    },
    { paths, branch: o.branch, elsewhere },
  )
}

/** Le chemin réel d'un email tel qu'écrit sur la ligne, parmi ses candidats ; `undefined` : hors du projet ou absent. `read` : pour lire son statut, jamais pour l'écrire. */
export async function realMail($: EngineInterface, source: Source, written: string, reach: Reach = 'own'): Promise<string | undefined> {
  for (const path of pathCandidates(source, written, reach)) {
    const real = await realInside($, source, path, reach)
    if (real !== undefined) return real
  }
  return undefined
}

/**
 * Ouvre un fichier dans le panneau Fichiers de Claude Code, à la ligne voulue. Ce panneau n'ouvre
 * que les dossiers de la session : hors de ceux-là, le fichier part dans l'app par défaut du Mac.
 */
export async function openFile($: EngineInterface, source: Source, path: string, opts: { line?: number; at?: string } = {}): Promise<void> {
  await setView($, () => ({ openNote: '', openAt: '' }))
  // #349 : `open` lance un programme comme il ouvre un document. Rien ne part avant que le chemin réel (liens
  // résolus) soit un fichier ordinaire, d'une extension de document, sous le dossier du projet.
  let found = await resolveInside($, source, path, 'read')
  // RM-897 : `fiche:` et `src:` arrivent écrits sous le projet ; absents, le même chemin dans `documents`.
  for (const twin of documentTwins(source, path)) {
    if (found.real !== undefined) break
    found = await resolveInside($, source, twin, 'read')
  }
  const { verdict, real } = found
  if (verdict !== 'ok') {
    const note = openRefusal(verdict, path)
    await setView($, () => ({ openNote: note, openAt: opts.at ?? '' }))
    return
  }
  const target = real!
  const line = opts.line
  try {
    const ran = await $.tool.call({ tool: SHOW_PANE_TOOL, pane: 'file', path: target, ...(line ? { line } : {}) })
    if (ran.deny === undefined && !ran.isError) return
  } catch {
    // outil absent (terminal, autre hôte) : repli plus bas
  }
  await $.process.run(['open', target])
  await setView($, () => ({
    openNote: "Ouvert dans l'app par défaut : ce dossier n'est pas un dossier de la session, le panneau Fichiers ne l'affiche pas.",
  }))
}

/** La sortie d'une commande git de lecture dans `base` ; en échec, `undefined`. */
async function gitText($: EngineInterface, base: string, args: string[]): Promise<string | undefined> {
  try {
    const ran = await $.process.run(['git', '--no-optional-locks', '-C', base, ...args], { timeoutMs: GIT_TIMEOUT_MS })
    return ran.exitCode === 0 ? ran.stdout : undefined
  } catch {
    return undefined
  }
}

/**
 * Le worktree où vit une task prise (#790) : celui qui tient sa `branche:`. À défaut, le dossier de sa session (RM-411) :
 * sur le Mac, elle garde `claude/…` sur sa ligne et travaille sur une autre branche. Sa rangée est celle de la dernière
 * liste lue, sans lecture de plus. Aucun, `undefined`.
 */
async function branchTree($: EngineInterface, source: Source, task: Task): Promise<Worktree | undefined> {
  const base = source.root ?? source.dir
  const trees = parseWorktrees((await gitText($, base, ['worktree', 'list', '--porcelain'])) ?? '')
  const held = trees.find(t => t.branch === task.branche)
  if (held) return held
  const session = task.id === undefined ? undefined : taskSessionRow({ id: task.id }, sessionRows, source.match)
  if (!session || session.isArchived) return undefined
  const cwd = (sessionRow(session.sessionId) as { cwd?: string }).cwd?.replace(/\/+$/, '')
  return trees.find(t => t.path === cwd && t.path !== base)
}

/** Les noms du dossier `rel` sur la branche, lus par git : celle du Mac, puis celle de GitHub déjà rapportée (#790). */
async function branchNames($: EngineInterface, base: string, branche: string, rel: string): Promise<{ ref: string; names: string[] } | undefined> {
  for (const ref of [branche, `origin/${branche}`]) {
    const listed = await gitText($, base, ['ls-tree', '--name-only', ref, `${rel}/`])
    if (listed !== undefined) return { ref, names: listed.split('\n').map(l => l.trim().split('/').pop() ?? '') }
  }
  return undefined
}

/**
 * Où lire les fichiers `paths` (relatifs au dépôt) d'une task prise, main ne les ayant pas encore : son worktree (`tree`),
 * sinon sa branche par git (`ref`, et les `names` du dossier `rel`). `changed` : la branche a ajouté ou changé ce fichier
 * depuis son départ de main, travail pas committé compris ; sinon sa copie est l'ancienne, et celle de main l'emporte
 * (RM-411). Git muet là-dessus, la branche garde la main. Pas de branche à part, `undefined`.
 */
type BranchPlace = { branch: string; tree?: string; ref?: string; names: string[]; changed: (path: string) => boolean }

async function branchPlace($: EngineInterface, source: Source, task: Task, rel: string, paths: readonly string[] = []): Promise<BranchPlace | undefined> {
  if (!task.branche || task.done) return undefined
  const base = source.root ?? source.dir
  const held = await branchTree($, source, task)
  if (held?.path === base) return undefined
  const on = held ? undefined : await branchNames($, base, task.branche, rel)
  if (!held && !on) return undefined
  const [committed, pending] = await Promise.all([
    gitText($, base, ['diff', '--name-only', '-z', `HEAD...${held?.head ?? on?.ref ?? task.branche}`, '--', rel, ...paths]),
    held ? gitText($, held.path, ['status', '--porcelain', '-z', '--untracked-files=all', '--', rel, ...paths]) : '',
  ])
  const touched = committed === undefined || pending === undefined ? undefined : new Set([...committed.split('\0'), ...pending.split('\0').map(l => l.slice(3))])
  return {
    branch: held?.branch ?? task.branche,
    ...(held ? { tree: held.path } : {}),
    ...(on ? { ref: on.ref } : {}),
    names: on?.names ?? [],
    changed: path => touched === undefined || touched.has(path),
  }
}

/**
 * La page de maquettes d'une task. `root`, le dossier dont elle ne sort pas (le projet, ou le worktree de sa branche) ;
 * `ref`, elle se lit par git (`path` relatif au dépôt), et sa copie se sert (RM-411).
 */
export type MockupPage = { path: string; name: string; root: string; ref?: string }

/** La page de maquettes d'une tâche (#306) : la plus récente, relue au plus toutes les 30 s. */
let mockupRead: { key: string; at: number; page: MockupPage | undefined } | undefined

/**
 * La page qu'ouvre « Maquettes » (#306). RM-411, lot B : d'une task prise, celle de sa branche d'abord (son
 * worktree, sinon la branche par git), que main n'a pas encore ; sans page que la branche a changée, celle de main.
 */
export async function readMockupPage($: EngineInterface, source: Source, task: Task, now: number): Promise<MockupPage | undefined> {
  const base = source.root ?? source.dir
  const key = `${base}|${task.key}|${task.spec ?? ''}|${(task.livrable ?? []).join(',')}|${task.branche ?? ''}`
  if (mockupRead && mockupRead.key === key && now - mockupRead.at < FOCUS_FACTS_MS) return mockupRead.page
  const page = (await branchMockup($, source, task)) ?? (await newestMockup($, base, task, rel => pathCandidates(source, rel)))
  mockupRead = { key, at: now, page }
  return page
}

/** La plus récente des pages de maquettes de la task sous `root` ; `at`, les chemins où chercher chacune. */
async function newestMockup($: EngineInterface, root: string, task: Task, at: (rel: string) => readonly string[]): Promise<MockupPage | undefined> {
  const dir = task.spec ? `${root}/${task.spec.replace(/\/+$/, '')}` : undefined
  const names = dir ? (await $.fs.list(dir).catch(() => [])).filter(e => e.kind === 'file').map(e => e.name) : []
  let best: { path: string; name: string; mtime: number } | undefined
  for (const rel of mockupPagesOf(task, names)) {
    for (const path of at(rel)) {
      try {
        const st = await $.fs.stat(path)
        if (st.kind !== 'file') continue
        if (!best || st.mtimeMs > best.mtime) best = { path, name: baseName(path), mtime: st.mtimeMs }
        break
      } catch {
        // absent ici : le candidat suivant
      }
    }
  }
  return best ? { path: best.path, name: best.name, root } : undefined
}

async function branchMockup($: EngineInterface, source: Source, task: Task): Promise<MockupPage | undefined> {
  if (!task.spec) return undefined
  const base = source.root ?? source.dir
  const on = await branchPlace($, source, task, task.spec.replace(/\/+$/, ''), mockupPagesOf(task, []).filter(p => !p.startsWith('/')))
  if (!on) return undefined
  const tree = on.tree
  if (tree) {
    const found = await newestMockup($, tree, task, r => (r.startsWith('/') || !on.changed(r) ? [] : [`${tree}/${r}`]))
    // Un `spec:` avec `..`, ou un lien, ne sort pas du worktree (F356) : le vrai chemin y est, et c'est lui qui se sert.
    if (!found) return undefined
    const [real, inside] = await Promise.all([found.path, tree].map(p => $.fs.stat(p, { resolve: true }).then(st => st.realPath, () => undefined)))
    return real !== undefined && inside !== undefined && real.startsWith(`${inside}/`) ? { ...found, path: real, root: inside } : undefined
  }
  const ref = on.ref!
  const pages = mockupPagesOf({ ...task, livrable: undefined }, on.names).filter(on.changed)
  if (pages.length === 0) return undefined
  // Plusieurs pages : la dernière committée, comme la plus récente d'un dossier.
  const dates = pages.length > 1 ? await Promise.all(pages.map(async p => Number((await gitText($, base, ['log', '-1', '--format=%ct', ref, '--', p]))?.trim() || 0))) : [0]
  const path = pages[dates.indexOf(Math.max(...dates))]!
  return { path, name: baseName(path), root: base, ref }
}

/** Le serveur de maquettes de la skill mockups (#369), dans la copie installée du plugin. */
function mockupServeScript($: EngineInterface): string {
  return `${$.plugin.root}/skills/mockups/scripts/serve.py`
}

/** Le délai de `serve.py <page>` : il attend 5 s au plus le démarrage du serveur, et sa sonde 2 s. */
const MOCKUP_URL_MS = 10_000

/**
 * L'adresse où ouvrir une page de maquettes (#401) : son url sur le serveur de `serve.py`, qui réutilise
 * celui du dossier de la page ou en démarre un (choix de BBR, 2026-11-10), et ne sert que ce dossier
 * (`mockupServeArgs`, revue de sécurité) ; sinon, page hors du projet `root` ou script en échec, son
 * `file://`. Le panneau n'ouvre que l'url que `mockupHttpUrl` accepte.
 */
async function mockupUrl($: EngineInterface, path: string, root: string): Promise<string> {
  const args = mockupServeArgs(mockupServeScript($), path, root)
  if (args === undefined) return fileUrl(path)
  try {
    const ran = await runPython($, args, parentDir(path), MOCKUP_URL_MS)
    return (ran.exitCode === 0 ? mockupHttpUrl(ran.stdout) : undefined) ?? fileUrl(path)
  } catch {
    return fileUrl(path)
  }
}

/** La trace du dernier clic du bouton des maquettes (#401), au store : chaque outil appelé, son sort, le début de sa réponse. */
const MOCKUP_CLICK_KEY = 'mockup-click'
type MockupStep = { tool: string; ok: boolean; text: string }

/**
 * Un appel d'outil du bouton des maquettes, noté dans sa trace ; refusé, en erreur ou levé : `undefined`.
 * Le jeton d'une url de `serve.py` ne s'écrit pas au store.
 */
async function mockupCall($: EngineInterface, call: { tool: string } & Record<string, unknown>, steps: MockupStep[]): Promise<string | undefined> {
  let ok = false
  let text = ''
  try {
    const ran = await $.tool.call(call)
    ok = ran.deny === undefined && !ran.isError
    text = ok ? (ran.text ?? '') : String(ran.deny ?? ran.text ?? 'erreur')
  } catch (err) {
    text = err instanceof Error ? err.message : String(err)
  }
  steps.push({ tool: call.tool, ok, text: clip(text.replace(/(127\.0\.0\.1:\d+\/)[A-Za-z0-9_-]+\//g, '$1…/'), 200) })
  return ok ? text : undefined
}

/**
 * Le bouton des maquettes (#306) : à chaque clic, ouvre la page dans le volet navigateur, en http par le
 * serveur de `serve.py` (#401). Il ne replie plus la barre latérale de l'app, et ne ferme rien : le volet
 * se ferme par sa croix (BBR, 2026-11-10). En mode auto, l'ouverture refusée, ou la session hors de toute fenêtre vue du panneau
 * (#401), la demande passe par Claude (#248), avec l'url seule. La trace de chaque clic se lit au store,
 * clé `mockup-click`. Une page lue par git (RM-411) se copie d'abord dans le dossier de la session,
 * `.claude/a-valider/<id>/` : c'est la copie qui se sert.
 */
export async function openMockup($: EngineInterface, page: MockupPage, id: string): Promise<void> {
  await setView($, () => ({ openAt: '', openNote: '' }))
  let { path, root } = page
  if (page.ref) {
    const cwd = (await $.session.cwd()).replace(/\/+$/, '')
    const text = await gitText($, root, ['show', `${page.ref}:${path}`])
    const copy = docCopyPath(cwd, id, path)
    try {
      if (text === undefined) throw new Error('illisible')
      if (!(await writeUnder($, cwd, copy, text))) throw new Error('pas écrite')
    } catch {
      return void (await setView($, () => ({ openAt: '', openNote: `Maquettes illisibles sur la branche ${page.ref}.` })))
    }
    ;[path, root] = [copy, cwd]
  }
  const steps: MockupStep[] = []
  try {
    await mockupGesture($, path, root, call => mockupCall($, call, steps))
  } finally {
    try {
      await storeSet($, MOCKUP_CLICK_KEY, { at: await $.clock.now(), version: sessionVersion ?? '?', session: ownSession?.id ?? '', page: baseName(path), steps })
    } catch {
      // store occupé : la trace de ce clic se perd, le geste est fait
    }
  }
}

async function mockupGesture($: EngineInterface, path: string, root: string, call: (c: { tool: string } & Record<string, unknown>) => Promise<string | undefined>): Promise<void> {
  const url = await mockupUrl($, path, root)
  const viaClaude = async () => {
    queueSubmit($, mockupAskText(path, url))
    // La note redessine le panneau, et ce dessin envoie le message.
    await setView($, () => ({ openAt: '', openNote: 'Demandé à Claude : ouvrir les maquettes dans son volet navigateur.' }))
  }
  if ((await ownMode($)) === 'auto') return viaClaude()
  // #401 (essai de BBR en 0.252.1) : vue du panneau, la session peut n'être dans aucune fenêtre ; ses outils de
  // vue répondent alors sans erreur et ne font rien. Claude montre le volet.
  const layout = await call({ tool: GET_LAYOUT_TOOL })
  if (layout !== undefined && viewUnseen(layout)) return viaClaude()
  if ((await call({ tool: PREVIEW_START_TOOL, url })) === undefined) return viaClaude()
  const shown = await call({ tool: SHOW_PANE_TOOL, pane: 'preview' })
  if (shown === undefined || viewUnseen(shown)) return viaClaude()
}

// Les filtres d'axe, partagés par la légende et la barre. Un filtre change : les sections se rouvrent.
/** Un clic sur un axe garde le compteur ou l'état choisi, pour les combiner (#99, partout depuis #176) ; posé à chaque dessin. */
export let axisKeepsState = false
/** Écrit `axisKeepsState` depuis un autre module : un import ne s'écrit pas (#646). */
export function setAxisKeepsState(v: typeof axisKeepsState): typeof axisKeepsState {
  return (axisKeepsState = v)
}

export function pressAxis($: EngineInterface, a: string): void {
  void setView($, v => ({ axis: v.axis === a ? 'all' : a, attend: axisKeepsState ? v.attend : 'all', showDone: false, closedGroups: [], moreGroups: [] }))
}

/**
 * Des jours choisis sur la frise (RM-847) : le même choix l'enlève. La recherche ignore les filtres et cacherait le
 * choix : elle s'efface, et le choix se pose toujours.
 */
export async function pressWhen($: EngineInterface, next: When): Promise<void> {
  const searched = (await read($, searchAtom)).trim() !== ''
  if (searched) {
    // Sous une clé neuve, comme « Effacer » : l'app garde la frappe d'un champ vidé par le code (RM-842).
    retirePressedFocus(focusHeld, 'search')
    await update($, searchAtom, () => '')
  }
  await setView($, v => ({ when: !searched && sameWhen(whenOf(v), next) ? undefined : next, attend: rareOf(v.attend), showDone: false, closedGroups: [], moreGroups: [], ...(v.tri ? { tri: { ...v.tri, open: false, skip: [] } } : {}) }))
}

/** Un thème choisi sur sa carte de l'accueil (RM-847) : un filtre de plus, qui se cumule ; le même choix l'enlève. */
export function pressTheme($: EngineInterface, id: string): void {
  void setView($, v => ({ theme: v.theme === id ? undefined : id, showDone: false, openGroups: [], closedGroups: [], moreGroups: [] }))
}

/**
 * Une vue à icône, l'accueil, les plus récentes ou les axes (RM-847, maquette finale) : elle repart de zéro. Ni filtre, ni recherche,
 * ni livrées, ni pli : d'où qu'on soit, un clic ramène la même liste.
 */
export async function pressView($: EngineInterface, by: ViewIcon): Promise<void> {
  if ((await read($, searchAtom)).trim() !== '') {
    retirePressedFocus(focusHeld, 'search')
    await update($, searchAtom, () => '')
  }
  await setView($, () => ({ groupBy: by, axis: 'all', attend: 'all', when: undefined, theme: undefined, who: 'all', showDone: false, openGroups: [], closedGroups: [], moreGroups: [] }))
}

/** `shown` : la vue Done telle que dessinée, d'office comprise (#202) : le clic en sort. */
export function pressDone($: EngineInterface, shown: boolean): void {
  // La fenêtre des faites repart à 14 jours (#497).
  void setView($, () => ({ showDone: !shown, axis: 'all', attend: 'all', when: undefined, theme: undefined, closedGroups: [], moreGroups: [], doneDays: DONE_DAYS_STEP, doneKind: 'done' }))
}

// --- Mesures du rendu (2026-10-23) ------------------------------------------------------------
// Chaque dessin du panneau note sa durée, son poids et, s'il suit un clic, le délai depuis ce clic ;
// les derniers relevés vont dans le store (clé `perf`), pour les lire pendant qu'on clique.
const PERF_KEY = 'perf'
/** Au banc (`true` au store), les relevés partent après chaque dessin, pour que les budgets lisent le leur (#518). */
export const PERF_BENCH_KEY = 'perf-banc'
const PERF_ROWS = 40
/**
 * Les déplacements de la fenêtre et du focus gardés en plus, à part (#111) : chaque cran redemande un
 * dessin, et les 40 relevés ne tenaient qu'une vingtaine de crans, le saut chassé par les dessins.
 */
const MOVE_ROWS = 80
/** Les relevés gardés au store, toutes sessions confondues. */
const PERF_KEPT = 200
/**
 * Ce chargement du module : le store est partagé par toutes les sessions, et chacune écrasait les
 * relevés des autres (2026-10-23). Chaque relevé porte la marque de son chargement ; l'écriture
 * remplace les siens et garde ceux des autres.
 */
const PERF_MOD = Math.random().toString(36).slice(2, 8)
type PerfBase = {
  /** Le chargement du module qui l'a noté (une session, jusqu'à son rechargement). */
  mod: string
  /** Heure de fin (ms depuis l'époque). */
  at: number
}
/** Un clic qui mène à une session : du clic au retour de l'outil, et le chemin pris. */
type OpenRow = PerfBase & {
  kind: 'open'
  press?: string
  openMs: number
  /** `focus` : l'outil de la fenêtre ; `link` : le lien de la session ; `note` : ni l'un ni l'autre. */
  via: 'focus' | 'link' | 'note'
}
/** Une relecture des sessions : la liste, les fiches, et les appels d'outil en tout. */
type RefreshRow = PerfBase & {
  kind: 'refresh'
  /** Relecture rapprochée (fenêtre après un clic ou un lancement), sinon celle des 15 s. */
  fast: boolean
  totalMs: number
  listMs: number
  probeMs: number
  calls: number
}
/** Un dessin du panneau. */
type DrawRow = PerfBase & {
  kind?: undefined
  /** Le clic qui l'a provoqué, s'il y en a un depuis le dessin précédent. */
  press?: string
  /** Du clic à la fin du dessin. */
  clickMs?: number
  /** Durée du hook, dont la lecture des données (le reste : construire l'arbre). */
  ms: number
  loadMs: number
  /** Les données venaient de la mémoire du module (aucune lecture de fichier ni du store). */
  cached: boolean
  /** Combien de fois ce dessin, trop lourd, s'est refait (#414), et les lignes de task qu'il a dû rebâtir pour ça (RM-847). */
  again: number
  rebuilt: number
  /** Où l'app tenait la fenêtre quand elle a demandé ce dessin (#111) : le premier rang montré. */
  offset?: number
  bodyRows?: number
  elements: number
  svg: number
  clients: number
  kb: number
}
/**
 * Un lancement : la carte posée par le panneau, ou demandée à Claude dans la conversation, et le
 * refus brut de l'app, que le panneau n'affiche jamais.
 */
type LaunchRow = PerfBase & {
  kind: 'launch'
  via: 'panel' | 'claude'
  launchMs: number
  /** Les refus de l'app, tels quels, coupés à 300 caractères. */
  refusal?: string
  /** Le panneau n'a pas essayé : le mode auto venait de refuser sa carte. */
  skipped?: boolean
}
/**
 * Un déplacement de la fenêtre du panneau (#106 : il remontait seul en haut pendant qu'on faisait
 * défiler, sans que rien du panneau ne le déplace) : où le moteur la pose, de combien elle bouge, sur
 * quelle hauteur, et qui le demande. Un saut se voit à `offset` loin de la position d'avant plus `by`.
 */
type ScrollRow = PerfBase & {
  kind: 'scroll'
  offset: number
  by: number
  bodyRows: number
  contentRows: number
  /** `person` : la molette ou les touches ; `plugin` : un `$.ui.scroll`. */
  origin: string
  /** Le refus du moteur (#111) : l'app remet alors la fenêtre à sa position d'avant. */
  deny?: string
  /** Du crochet à la réponse du moteur (#111). */
  answerMs?: number
}
/**
 * Un mouvement du focus dans le panneau (#111) : l'app de bureau refocalise, sans `preventScroll`,
 * l'élément que le moteur dit tenu quand ce n'est pas celui qu'elle a, et le navigateur fait défiler
 * jusqu'à lui. L'élément qui prend le focus, qui le déplace, et le refus du moteur s'il y en a un.
 */
type FocusRow = PerfBase & {
  kind: 'focus'
  element?: string
  origin: string
  deny?: string
}
type PerfRow = DrawRow | OpenRow | RefreshRow | LaunchRow | ScrollRow | FocusRow
const perfRows: PerfRow[] = []
let perfPress: { id: string; at: number } | undefined
/** Le dernier clic, que le dessin ne consomme pas : le trajet jusqu'à la session part de lui. */
let lastPress: { id: string; at: number } | undefined
export let perfLoaded = 0
/** Écrit `perfLoaded` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPerfLoaded(v: typeof perfLoaded): typeof perfLoaded {
  return (perfLoaded = v)
}
export let perfCached = false
/** Les lignes de task bâties depuis le chargement du module (RM-847) : chacune coûte une trentaine d'éléments au moteur. */
export let perfRowsBuilt = 0
export function countRowBuilt(): void {
  perfRowsBuilt++
}
/** Écrit `perfCached` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPerfCached(v: typeof perfCached): typeof perfCached {
  return (perfCached = v)
}
export let perfFlush: (() => unknown) | undefined
/** Écrit `perfFlush` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPerfFlush(v: typeof perfFlush): typeof perfFlush {
  return (perfFlush = v)
}
/** Au banc (`perf-banc` au store), les relevés partent après chaque dessin (#518). */
export let perfBench = false
/** Écrit `perfBench` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPerfBench(v: typeof perfBench): typeof perfBench {
  return (perfBench = v)
}
/** Les relevés au store tout de suite, sans attendre la minute (#518) : la session se ferme. */
export let perfFlushNow: (() => unknown) | undefined
/** Écrit `perfFlushNow` depuis un autre module : un import ne s'écrit pas (#646). */
export function setPerfFlushNow(v: typeof perfFlushNow): typeof perfFlushNow {
  return (perfFlushNow = v)
}
// L'horloge du module : `$.clock.now()` est un aller-retour par appel, et le banc de test la fige.
export const tick = () => Date.now()

export function notePress(id: string): void {
  perfPress = { id, at: tick() }
  lastPress = perfPress
}

/** Le relevé d'un déplacement de la fenêtre, parti au store comme celui d'un dessin. */
export function noteScroll(
  e: { offset: number; by: number; bodyRows: number; contentRows: number; origin: { kind: string } },
  result: { deny?: string },
  answerMs: number,
): void {
  pushPerf({
    mod: PERF_MOD,
    at: tick(),
    kind: 'scroll',
    offset: e.offset,
    by: e.by,
    bodyRows: e.bodyRows,
    contentRows: e.contentRows,
    origin: e.origin.kind,
    ...(result.deny !== undefined ? { deny: result.deny } : {}),
    answerMs,
  })
  perfFlush?.()
}

/** Le relevé d'un mouvement du focus, avec la réponse du moteur. */
export function noteFocus(e: { element?: string; origin: { kind: string } }, result: { deny?: string }): void {
  pushPerf({
    mod: PERF_MOD,
    at: tick(),
    kind: 'focus',
    ...(e.element !== undefined ? { element: e.element } : {}),
    origin: e.origin.kind,
    ...(result.deny !== undefined ? { deny: result.deny } : {}),
  })
  perfFlush?.()
}

const isMove = (r: PerfRow) => r.kind === 'scroll' || r.kind === 'focus'

/** Garde les `max` derniers relevés que `keep` retient, sans toucher aux autres. */
function trimPerf(keep: (r: PerfRow) => boolean, max: number): void {
  const kept = perfRows.filter(keep)
  for (const r of kept.slice(0, Math.max(0, kept.length - max))) perfRows.splice(perfRows.indexOf(r), 1)
}

function pushPerf(row: PerfRow): void {
  perfRows.push(row)
  trimPerf(r => !isMove(r), PERF_ROWS)
  trimPerf(isMove, MOVE_ROWS)
}

/** Les relevés de relecture gardés au plus, pour qu'ils ne chassent pas ceux des dessins. */
const REFRESH_ROWS = 10
/** Une relecture des 15 s part au store au plus une fois par minute ; une rapprochée, toujours. */
const REFRESH_FLUSH_MS = 60_000
export let refreshFlushed = 0
/** Écrit `refreshFlushed` depuis un autre module : un import ne s'écrit pas (#646). */
export function setRefreshFlushed(v: typeof refreshFlushed): typeof refreshFlushed {
  return (refreshFlushed = v)
}

function noteRefresh(row: Omit<RefreshRow, 'mod' | 'at' | 'kind'>): void {
  const at = tick()
  pushPerf({ mod: PERF_MOD, at, kind: 'refresh', ...row })
  const refreshes = perfRows.filter(r => r.kind === 'refresh')
  if (refreshes.length > REFRESH_ROWS) perfRows.splice(perfRows.indexOf(refreshes[0] as PerfRow), 1)
  // #518 : hors banc, chaque relecture passe à `perfFlush`, qui ne vide qu'une fois par minute à l'horloge du
  // moteur : elle porte ainsi ce qu'il a retenu. Au banc, une relecture des 15 s part une fois par minute, comme avant.
  if (!perfBench || row.fast || at - refreshFlushed >= REFRESH_FLUSH_MS) {
    refreshFlushed = at
    perfFlush?.()
  }
}

/** Le poids d'un arbre : ses éléments, ses Svg, ses zones de clic, sa taille sérialisée. */
export function weighTree(tree: unknown): { elements: number; svg: number; clients: number; kb: number } {
  let elements = 0
  let svg = 0
  let clients = 0
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) {
      for (const c of n) walk(c)
      return
    }
    if (!n || typeof n !== 'object') return
    const node = n as { type?: unknown; children?: unknown }
    if (typeof node.type === 'string') {
      elements++
      if (node.type === 'Svg') svg++
      else if (node.type === 'Client') clients++
    }
    walk(node.children)
  }
  walk(tree)
  let size = 0
  try {
    size = JSON.stringify(tree).length
  } catch {
    // arbre non sérialisable : taille inconnue
  }
  return { elements, svg, clients, kb: Math.round(size / 102.4) / 10 }
}

/** Le relevé d'un dessin, avec le poids que le dessin a déjà pesé : l'arbre ne se sérialise qu'une fois (#520). */
export function notePerf(t0: number, weight: ReturnType<typeof weighTree>, redrawn: { again: number; rebuilt: number }, scroll?: { offset: number; bodyRows: number }): void {
  const end = tick()
  const press = perfPress
  perfPress = undefined
  pushPerf({
    mod: PERF_MOD,
    at: end,
    ...(press ? { press: press.id, clickMs: end - press.at } : {}),
    ms: end - t0,
    loadMs: Math.max(0, perfLoaded - t0),
    cached: perfCached,
    ...redrawn,
    ...(scroll ? { offset: scroll.offset, bodyRows: scroll.bodyRows } : {}),
    ...weight,
  })
  perfFlush?.()
}

let perfWritten = 0

/**
 * Les relevés au store, s'il y en a de nouveaux ; sans attendre l'écriture. Au banc seulement (#805) : hors banc,
 * ils restent en mémoire du module, que rien du panneau ne relit ; une fois par minute, ils faisaient encore 14
 * des 33 réécritures du store entier (1,45 Mo) mesurées en 120 s le 2026-12-21.
 */
export function writePerf($: EngineInterface): void {
  if (!perfBench) return
  const last = perfRows[perfRows.length - 1]
  if (!last || last.at === perfWritten) return
  perfWritten = last.at
  void (async () => {
    const stored = await storeGet($, PERF_KEY)
    const others = Array.isArray(stored) ? (stored as PerfRow[]).filter(r => r && r.mod !== PERF_MOD) : []
    const rows = [...others, ...perfRows].sort((a, b) => a.at - b.at).slice(-PERF_KEPT)
    await storeSet($, PERF_KEY, rows)
  })().catch(() => undefined)
}

/**
 * Le fichier local de la personne (#79) : ses noms et ses sources. Relu à chaque besoin, il pose la
 * personne des textes : le réglage `me` du plugin d'abord, sinon les noms du fichier.
 */
async function readPerso($: EngineInterface): Promise<{ me: string[]; sources: Source[] }> {
  // La lecture du fichier se garde 15 s dans la fenêtre d'un tour (#523) ; la personne se repose toujours.
  const perso = await keptInTurn('perso', 15_000, async () => {
    let read: { me: string[]; sources: Source[] } = { me: [], sources: [] }
    let home = ''
    try {
      home = ((await $.env.get('HOME')) ?? '').replace(/\/+$/, '')
    } catch {
      // sans HOME, le chemin part de la racine et la lecture échoue sans bruit
    }
    try {
      read = parsePerso(await $.fs.read(`${home}/.claude/roadmap-perso.json`))
      for (const s of read.sources) if (s.documents) s.documents = s.documents.map(d => d.replace(/^~(?=\/)/, home))
    } catch {
      // absent ou illisible : pas de nom, aucune source
    }
    return read
  })
  setPerson(settings.me.length > 0 ? settings.me : perso.me)
  return perso
}

/**
 * Les réglages de session du projet de la session (#102), son nom pour le bloc du démarrage, et le
 * design system que déclare son `.claude/roadmap.json` (#129), que cite la règle des maquettes.
 */
export async function readSessionPrefs($: EngineInterface): Promise<{ prefs: SessionPrefs; error?: string; project?: string; design?: Design; roadmap: boolean; boite?: string; travail: Travail }> {
  await readPerso($)
  await loadMessageRule($)
  const file = await prefsFile($)
  const text = file && (await $.fs.exists(file.path)) ? await $.fs.read(file.path) : undefined
  const project = await sessionProject($)
  const source = await currentSource($)
  const design = source?.design
  // Un projet à roadmap reçoit la règle « Proposer une task » (#216).
  const read = { ...sessionPrefs(text, project.key, project.home), ...(design ? { design } : {}), ...(source?.boite ? { boite: source.boite } : {}), roadmap: source !== undefined, travail: sessionWork(source) }
  return project.name === undefined ? read : { ...read, project: project.name }
}

/** Le bloc des réglages de session complets ; une panne de lecture ne bloque jamais le démarrage ni le message. */
export async function sessionPrefsBlock($: EngineInterface): Promise<string | undefined> {
  try {
    const { prefs, error, project, design, roadmap, travail } = await readSessionPrefs($)
    return sessionPrefsText(prefs, error, project, design, roadmap, false, travail)
  } catch {
    return undefined
  }
}

/** Le bloc du démarrage (RM-879) : les mêmes règles, chacune une seule fois ; une panne de lecture : rien, comme le bloc entier. */
export async function sessionPrefsStartBlock($: EngineInterface): Promise<string | undefined> {
  try {
    const { prefs, error, project, design, roadmap, travail, boite } = await readSessionPrefs($)
    return sessionPrefsStartText(prefs, error, project, design, roadmap, travail, boite)
  } catch {
    return undefined
  }
}

/** La règle entière des maquettes (RM-879), à la première skill de design de la conversation ; vide ensuite. */
export async function mockupRuleOnce($: EngineInterface, skill: string): Promise<string> {
  const { design, travail } = await readSessionPrefs($)
  if (!isDesignSkill(skill, designSkills(design)) || skill.endsWith('web-design-guidelines')) return ''
  return onceGiven($, raw => {
    const r = onceBlocks(raw, [{ key: 'maquettes', full: mockupRuleText(design, travail), short: '' }])
    return { text: r.texts[0], next: r.next }
  })
}

/** Le bloc court des réglages, donné après une compaction (#665) ; une panne de lecture : rien, comme le bloc entier. */
export async function sessionPrefsShortBlock($: EngineInterface): Promise<string | undefined> {
  try {
    const { prefs, error, project, design, roadmap, travail } = await readSessionPrefs($)
    return sessionPrefsShortText(prefs, error, project, design, roadmap, false, travail)
  } catch {
    return undefined
  }
}

// Le moteur ne dessine une ouverture « non demandée » (démarrage, minuteur) qu'à partir de 144 colonnes,
// 110 pour un volet déjà ouvert à la main ; en dessous, le volet attend sans rien dire. La raison part au
// journal de débogage : chez Caro (#117), c'est elle qui dit pourquoi le panneau ne paraissait pas.
export async function openPane($: EngineInterface, source: Source) {
  // Un panneau qui s'ouvre (pas déjà dessiné) reprend la vue d'ouverture (#188) : toutes les tâches, en
  // arbre, sans filtre ; ouvert, il garde le filtre choisi. Liste des volets illisible (le kit de
  // test ne la donne pas) : rien ne change.
  try {
    if (!(await $.ui.panes()).some(p => p.id === PANE && p.isPlaced)) {
      const axis = await read($, maestroAxisAtom).catch(() => '')
      await setView($, () => openingView(axis))
    }
  } catch {
    // liste des volets illisible
  }
  const opened = await $.ui.open({ id: PANE, title: `Roadmap ${source.name}`, columns: COLUMNS })
  // RM-843 : fermé, il ne se relisait que toutes les 15 s.
  paneDrawn($)
  if (!opened.isPlaced) $.ui.log(`roadmap : panneau ouvert sans être dessiné (${opened.reason})`, { to: 'debug' })
  return opened
}

/**
 * Le panneau ouvert et devant (#387) : l'app ne met pas devant un volet déjà ouvert qu'on rouvre (son onglet
 * reste derrière Contrôle), seulement un volet neuf ; `focus` le demande, et s'il reste derrière, il se ferme
 * et se rouvre. Liste des volets illisible : l'ouverture seule.
 */
async function paneToFront($: EngineInterface, source: Source): Promise<void> {
  const ask = () => $.ui.open({ id: PANE, title: `Roadmap ${source.name}`, columns: COLUMNS, focus: true })
  await openPane($, source)
  try {
    if ((await $.ui.panes()).some(p => p.id === PANE && p.isShown)) return
    await ask()
    if ((await $.ui.panes()).some(p => p.id === PANE && p.isShown)) return
    await $.ui.close({ id: PANE })
    await ask()
  } catch {
    // liste des volets illisible, ou fermeture refusée : le panneau reste ouvert là où il est
  }
}

/**
 * Le panneau toujours ouvert (#117) : absent ou pas dessiné, il se rouvre. Appelé depuis le message de la
 * personne, l'ouverture est « demandée » et le moteur la dessine à toute largeur. La roadmap vient de celle
 * que le démarrage a lue : pas de lecture de fichier par message.
 */
export async function ensurePane($: EngineInterface): Promise<void> {
  if (!settings.autoOpen) return
  try {
    const source = knownSource === undefined ? await sourceNow($) : knownSource ?? undefined
    if (!source) return
    if ((await $.ui.panes()).some(p => p.id === PANE && p.isPlaced)) return
    void openPane($, source)
  } catch {
    // liste des volets ou roadmap illisible : le message passe, le panneau attend le suivant
  }
}

/** Une skill a rendu son texte (skill.prompt) pendant l'appel de l'outil Skill en cours : sec-default ne l'a pas sautée (#116). */
export let skillPrompted = false
/** Écrit `skillPrompted` depuis un autre module : un import ne s'écrit pas (#646). */
export function setSkillPrompted(v: typeof skillPrompted): typeof skillPrompted {
  return (skillPrompted = v)
}

/** Une skill lancée, par quelque chemin que ce soit : une skill de méthode ou `swiftui-pro` compte pour le rappel. */
export function noteSkill($: EngineInterface, name: string): Promise<void> {
  return markCapture($, c => {
    if (isMethodSkill(name)) c.methodUsed = true
    if (isSwiftUISkill(name)) c.swiftUIUsed = true
    const review = reviewSkillOf(name)
    if (review) c.reviewUsed.add(review)
    if (isDesignSkill(name, designSkills(c.source.design))) c.designUsed = true
  })
}

/**
 * La skill des réglages ou du panneau lancée : son volet s'ouvre, et la note que Claude lit en tête de
 * la skill ; une autre skill, ou un projet sans roadmap pour le panneau : rien.
 */
export async function skillPaneNote($: EngineInterface, name: string): Promise<string | undefined> {
  if (SETTINGS_SKILL.test(name)) {
    await openSettings($)
    return settingsSkillNote()
  }
  if (!PANEL_SKILL.test(name)) return undefined
  const source = await sourceNow($)
  if (!source) return undefined
  await refreshForCommand($)
  await openPane($, source)
  return panelSkillNote(source.name)
}

/**
 * La relecture d'une commande du panneau, attendue `COMMAND_REFRESH_MS` au plus (#539) : le 12/11, `/roadmap:roadmap-panel`
 * attendait une liste des sessions qui ne revenait pas, et la commande arrivait au modèle comme du texte. La
 * relecture finit en fond ; le panneau se dessine avec ce qu'il sait.
 */
const COMMAND_REFRESH_MS = 2_000
async function refreshForCommand($: EngineInterface): Promise<void> {
  await withinMs($, refresh($).catch(() => undefined), COMMAND_REFRESH_MS)
}

/** La réponse de /roadmap (et de /roadmap:roadmap-panel tapée seule) : le panneau ouvert, ou ce qui manque. */
/** /roadmap et son argument (#378) : le panneau, ou la sous-commande que dit `roadmapSubcommand`. */
export async function roadmapCommand($: EngineInterface, args: string): Promise<{ text: string }> {
  const sub = roadmapSubcommand(args)
  if (sub.kind === 'settings') return openSettings($)
  if (sub.kind === 'control') return openControl($)
  if (sub.kind === 'bar') return forceBar($)
  if (sub.kind === 'help') return { text: roadmapHelpText() }
  if (sub.kind === 'unknown') return { text: roadmapHelpText(sub.word) }
  return openCommand($)
}

export async function openCommand($: EngineInterface): Promise<{ text: string }> {
  const source = await sourceNow($)
  if (!source) {
    return {
      text: `Aucune roadmap pour ce projet (${await $.session.root()}) : la skill onboarding la pose dans le dépôt, ou ajoute un ROADMAP.md à sa racine, ou un .claude/roadmap.json qui dit où elle est.`,
    }
  }
  await refreshForCommand($)
  await openPane($, source)

  return { text: `Panneau de la roadmap ${source.name} ouvert.` }
}

/**
 * Le module tourne-t-il dans une VM cloud (#457) ? Lu une fois par chargement, au premier événement. En cloud,
 * le plugin ne sert que par ses skills : chaque hook de `register` s'ouvre sur `if (await inCloud($)) return
 * next(e)` et laisse l'événement suivre son cours (ni panneau, ni rappel de fin de tour, qui faisait écrire
 * ROADMAP.md, interdit en cloud, ni titres courts, ni ménage des branches, ni file des tests du Mac). Le moteur
 * refuse un `on` enveloppé : la garde s'écrit dans chaque hook, et `tests/cloud-muet.test.tsx` vérifie qu'aucun
 * n'y échappe.
 */
export let cloudRead: Promise<boolean> | undefined
/** Écrit `cloudRead` depuis un autre module : un import ne s'écrit pas (#646). */
export function setCloudRead(v: typeof cloudRead): typeof cloudRead {
  return (cloudRead = v)
}

export function inCloud($: EngineInterface): Promise<boolean> {
  cloudRead ??= Promise.resolve()
    .then(() => $.env.get('CLAUDE_CODE_REMOTE'))
    .then(isCloudSession, () => false)
  return cloudRead
}

/** Le dessin du panneau : la vue d'ensemble, le détail d'une tâche, ou ce qui manque. */
// --- Identité Roadmap à l'ouverture (#127) ---------------------------------------------------
// La carte qui prend la place du message d'ouverture (maquette A) et l'en-tête du panneau (maquette B).

/**
 * La date de création de chaque session, lue une fois par session (`get_session` : `list_sessions` ne la
 * donne pas) et gardée dans le module. Seule une date lisible se garde (#195) : un refus (le contrôle du
 * mode auto en rend au hasard, sans lever), une erreur ou une date illisible se réessaie CREATED_RETRY_MS
 * plus tard, à l'horloge ; avant, un seul refus gardait `NaN` et renversait l'arbre de Maestro au tri par numéro.
 */
export const createdBySession = new Map<string, number>()
/** L'heure du dernier essai de chaque session restée sans date : pas de nouvel essai avant CREATED_RETRY_MS. */
const createdTriedAt = new Map<string, number>()
const CREATED_RETRY_MS = 60_000

export async function learnCreated($: EngineInterface, ids: readonly string[], now: number): Promise<void> {
  const missing = ids.filter(id => {
    const tried = createdTriedAt.get(id)
    return !createdBySession.has(id) && (tried === undefined || now - tried >= CREATED_RETRY_MS)
  })
  await Promise.all(
    missing.map(async id => {
      createdTriedAt.set(id, now)
      try {
        const ran = await sessionCall($, { tool: GET_SESSION_TOOL, session_id: id })
        if (ran.deny !== undefined || ran.isError) return
        const created = (JSON.parse(ran.text ?? '{}') as { createdAt?: unknown }).createdAt
        const at = typeof created === 'number' ? created : typeof created === 'string' ? Date.parse(created) : Number.NaN
        if (Number.isFinite(at)) createdBySession.set(id, at)
      } catch {
        // fiche illisible : un nouvel essai plus tard
      }
    }),
  )
}

/**
 * Un pas de la minuterie relit les dates restées illisibles, à leur heure : la bande ne se redessine
 * que quand un état qu'elle lit change, et sans ce pas une tâche restait hors de sa place (#195).
 */
async function retryCreated($: EngineInterface): Promise<void> {
  const pending = [...createdTriedAt.keys()].filter(id => !createdBySession.has(id))
  if (pending.length === 0) return
  await learnCreated($, pending, await $.clock.now())
  if (pending.some(id => createdBySession.has(id))) await stepUpdate($, 'liveVersion', v => v + 1)
}

/**
 * La place figée de chaque tâche lancée (#195), par `taskKey` : la bande de Maestro et son bloc « En cours »
 * rangent par elle, et elle ne bouge plus quand la tâche avance, attend, finit ou se relance.
 */
const launchByTask = new Map<string, number>()

export function launchOf(t: Task, sessionId: string | undefined, now: number): number {
  const at = firstLaunch(launchByTask.get(taskKey(t)), sessionId !== undefined ? (createdBySession.get(sessionId) ?? Number.NaN) : Number.NaN, now)
  launchByTask.set(taskKey(t), at)
  return at
}

/** Les tâches des sessions que cette session a lancées, avec leur état : ce que Maestro montre. */
async function maestroTasksOf(
  $: EngineInterface,
  source: Source,
  tasks: readonly Task[],
  live: Record<string, LiveEntry>,
  me: string | undefined,
  short: (t: Task) => string,
): Promise<BrandTask[]> {
  if (!me) return []
  // Le suivi du panneau, ou la session trouvée par son titre ; les filles « #N · … » d'abord (#137).
  const tracked = (t: Task) => live[liveKeyOf(source, t)]?.sessionId ?? sessionMatches.get(taskKey(t))?.sessionId
  const rows = [...sessionRows, ...[...startedBySession].map(([sessionId, startedBy]) => ({ sessionId, startedBy }))]
  const found = maestroTaskSessions({ tasks, me, rows, tracked })
  const now = await $.clock.now()
  // #539 : les fiches des filles et l'avance de leurs branches ne retiennent pas le dessin ; il se refait à leur arrivée.
  await behindDraw($, learnCreated($, found.map(f => f.sessionId), now))
  // #191 : l'avance de leur branche, et la question qui attend, séparent « à fusionner » de « t'attend ».
  await behindDraw($, refreshAhead($, source, found.map(f => f.sessionId), now))
  // #384 : une seule lecture de la note par session ; sa question et son verdict disent l'état à l'arrêt.
  const notes = new Map(await Promise.all(found.map(async f => [f.sessionId, await readSteps($, f.sessionId)] as const)))
  const asking = new Map([...notes].map(([sid, n]) => [sid, n?.question !== undefined] as const))
  const sidOf = new Map(found.map(f => [f.task.id, f.sessionId] as const))
  const prOf = await localPrsOf($, source, found.map(f => f.task), t => sidOf.get(t.id))
  return maestroBrandTasks(
    found.map(({ task: t, sessionId: sid }) => ({
      id: t.id as string,
      ...(t.prefix ? { prefix: t.prefix } : {}),
      // #263 : le nom du titre de sa session, celui de la liste latérale de l'app.
      label: sessionName(rowTitle(sid) ?? '') ?? short(t),
      running: runningBySession.get(sid) ?? false,
      // Avant la première relecture des sessions, une session suivie compte pour ouverte.
      open: !archivedSessionIds.has(sid) && (openSessionIds.size === 0 || openSessionIds.has(sid)),
      done: t.done,
      ...(t.fait ? { fait: t.fait } : {}),
      sessionId: sid,
      launchedAt: launchOf(t, sid, now),
      ...(aheadBySession.get(sid)?.ahead !== undefined ? { ahead: aheadBySession.get(sid)?.ahead as number } : {}),
      asking: asking.get(sid) === true,
      ...(prOf.get(t.id as string) === 'merged' ? { merged: true } : prOf.get(t.id as string) === 'open' ? { opened: true } : {}),
      ...(notes.get(sid) ? { status: notes.get(sid) as ChildStatus } : {}),
      ...(sinceOf(sid, live[liveKeyOf(source, t)]) !== undefined ? { since: sinceOf(sid, live[liveKeyOf(source, t)]) as number } : {}),
    })),
  )
}

/**
 * Depuis quand une session tourne (#385) : sa création lue par `get_session` ; à défaut, son lancement
 * par le panneau (`startedAt` de son suivi) ; sinon rien, plutôt qu'une durée fausse. Une session
 * déduite (trouvée par son titre) n'a pour `startedAt` que sa dernière activité (#341) :
 * elle ne compte pas.
 */
export function sinceOf(sessionId: string | undefined, entry?: LiveEntry, inferred = false): number | undefined {
  const created = sessionId !== undefined ? createdBySession.get(sessionId) : undefined
  if (created !== undefined && Number.isFinite(created)) return created
  return !inferred && entry && entry.sessionId === sessionId && Number.isFinite(entry.startedAt) ? entry.startedAt : undefined
}

/**
 * Les tâches de la bande de Maestro que d'autres sessions du projet travaillent (#385), comme les lignes
 * « En cours » de #381 (`liveBlockRows`) : une tâche ouverte suivie par une session vivante, lancée par un
 * autre Maestro du même dossier ou à la main, avec son état (la roue, la main, « à fusionner ») et la date
 * de sa session. La barre les lit après celles que ce Maestro a lancées lui-même (`readBar`).
 */
export async function projectBandOthers($: EngineInterface, data: NonNullable<Awaited<ReturnType<typeof brandData>>>): Promise<BrandTask[]> {
  const now = await $.clock.now()
  const ignored = await loadIgnored($)
  const mine = new Set(data.maestroTasks.map(t => t.id))
  const found = data.tasks.flatMap(t => {
    if (t.done || t.id === undefined || mine.has(t.id)) return []
    const tracked = trackedSession(data.source, t, data.live, ignored, now)
    return tracked?.entry.sessionId ? [{ task: t, entry: tracked.entry, inferred: tracked.inferred, sessionId: tracked.entry.sessionId }] : []
  })
  // #408 : les sessions cloud du projet, lues par leur PR, entrent dans la bande comme les autres.
  // #445 : une PR « #N » ne prend pas la place d'une session locale qui tient déjà sa tâche sans ligne prise.
  const cloud = (await runningCloudTasksOf($, data.source, data.tasks, data.short, now)).filter(c => !mine.has(c.id) && !found.some(f => f.task.id === c.id && !f.task.branche))
  if (found.length === 0) return cloud
  // #539 : comme chez Maestro, les fiches et l'avance des branches ne retiennent pas le dessin.
  await behindDraw($, learnCreated($, found.map(f => f.sessionId), now))
  await behindDraw($, refreshAhead($, data.source, found.map(f => f.sessionId), now))
  const notes = await Promise.all(found.map(f => readSteps($, f.sessionId)))
  const sidOf = new Map(found.map(f => [f.task.id, f.sessionId] as const))
  const prOf = await localPrsOf($, data.source, found.map(f => f.task), t => sidOf.get(t.id))
  const local: BrandTask[] = found.map(({ task: t, entry, inferred, sessionId: sid }, i) => {
    const status = notes[i]
    const since = sinceOf(sid, entry, inferred)
    // #468 : à l'arrêt, sans question, sa PR fusionnée : « fusionnée · suite de main », pas « t'attend ».
    const isMerged = runningBySession.get(sid) === false && status?.question === undefined && prOf.get(t.id as string) === 'merged'
    return {
      id: t.id as string,
      ...(t.prefix ? { prefix: t.prefix } : {}),
      label: sessionName(rowTitle(sid) ?? '') ?? data.short(t),
      state: isMerged ? 'live' : runningBySession.get(sid) === false ? stoppedState({ asking: status?.question !== undefined, ahead: aheadBySession.get(sid)?.ahead, status, opened: prOf.get(t.id as string) === 'open' }) : 'live',
      ...(isMerged ? { merged: true as const } : {}),
      sessionId: sid,
      launchedAt: launchOf(t, sid, now),
      ...(since !== undefined ? { since } : {}),
    }
  })
  return [...local, ...cloud]
}

/**
 * Ce que la marque lit : la roadmap et les sessions suivies, celles du panneau (même clé de cache), et
 * cette session. Lire les atomes du panneau abonne le dessin : une session qui avance le redessine.
 */
export async function brandData($: EngineInterface) {
  const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
  if (!source) return undefined
  const [stamp, titlesVersion, themeStamp, retry, liveVersion] = await Promise.all([read($, stampAtom), read($, titlesVersionAtom), read($, themeStampAtom), read($, retryAtom), read($, liveVersionAtom)])
  const data = await paneData($, source, [stamp, titlesVersion, themeStamp, retry].join('|'), liveVersion)
  if (typeof data.open === 'string') return undefined
  const tasks = [...data.open, ...data.done]
  const own = await readOwnSession($)
  const short = (t: Task) => shownTitle(t, data.titles)
  // Le titre court d'une tâche à la place de son libellé : la carte se lit d'un coup d'œil.
  const shorten = (brand: Brand | undefined): Brand | undefined => {
    if (brand?.kind !== 'task') return brand
    const task = tasks.find(t => t.id === brand.id)
    return task ? { ...brand, label: short(task) } : brand
  }
  return { source, tasks, palette: data.palette, own, shorten, short, live: data.live, maestroTasks: await maestroTasksOf($, source, tasks, data.live, own.id, short) }
}

/** La largeur de la barre de l'accueil, en px. */
const WELCOME_BAR = 160

/** La largeur de la grille d'activité de l'accueil, en px : celle de la carte, 520 au plus (#325, #335). */
const activityWidth = (e: RenderInput<'UserMessage'> | RenderInput<'Pane'>) => surfaceWidth(e, 6, 520)

/** Les deux positions du bouton de la grille (#335), dans l'ordre de la ligne. */
const GRID_MODES: readonly ActivityMode[] = ['done', 'added']

/**
 * L'accueil de Maestro sous son bonjour (#141, maquette A) : les faites sur le total et leur barre, les
 * closes de la semaine, « Aujourd'hui » et ses pastilles, puis les boutons. Un bouton envoie son message
 * au nom de la personne, par la boîte d'envoi (`submitWelcome`).
 */
function welcomeTree(
  $: EngineInterface,
  e: RenderInput<'UserMessage'> | RenderInput<'Pane'>,
  w: Welcome,
  palette: Palette,
  pill: (label: string, bg: string, fg: string) => RenderElement,
): RenderElement {
  const { Box, Text, Button } = $.ui.resolve(e)
  const resolved = $.ui.resolve(e)
  const Svg = 'Svg' in resolved && e.surface !== 'terminal' ? resolved.Svg : undefined
  const { done, total, pct } = w.progress
  const tone: Record<WelcomePill['tone'], [string, string]> = {
    late: [palette.lateTint, palette.lateOn],
    soon: [palette.blockTint, palette.blockOn],
    wait: [palette.waitTint, palette.waitOn],
    live: [palette.liveTint, palette.liveOn],
    none: [palette.sel, palette.text2],
  }
  const Client = 'Client' in resolved && Svg ? resolved.Client : undefined
  const a = w.activity
  const mode: ActivityMode = a?.mode ?? 'done'
  // Le bouton de la grille (#335, maquette A retouchée) : les chiffres de la semaine, le choisi sur un fond de
  // bouton et en gras ; sur le bureau, un texte et sa zone de clic (un Button natif décale son texte), au
  // terminal un bouton. Un clic écrit le choix, qui redessine la carte.
  const choose = (to: ActivityMode) => () => void update($, welcomeGridAtom, () => to)
  const chip = (to: ActivityMode) => {
    if (!a) return null
    const on = to === mode
    const id = `welcome-grid:${to}`
    const label = <Text size="caption" {...(on ? { weight: 'semibold' as const } : {})} color={to === 'done' ? palette.ok : palette.live}>{a.week[to]}</Text>
    if (!Client) return <Button key={id} plain onPress={choose(to)}>{label}</Button>
    pressHandlers.set(id, choose(to))
    zoneDrawn(zones, 'press-hit', Date.now())
    return (
      <Box key={id} {...roundEdge(true)} paddingX={SPACE.indent} {...(on ? { backgroundColor: palette.btn } : { hover: { backgroundColor: palette.hover } })}>
        {label}
        <Box position="absolute" top={0} left={0} right={0}>
          <Client key={pressKey(id)} module="./press-hit.tsx" props={{ id }} width="100%" height={1} />
        </Box>
      </Box>
    )
  }
  // La grille d'un an (#335) : un seul dessin interactif, pour que le survol d'une case dise son jour et son
  // chiffre sur la ligne du bas ; au terminal, la ligne du bas seule, le total de l'année.
  const grid = () => {
    if (!a) return null
    if (!Svg) return <Text size="caption" color={palette.text2}>{a.total[mode]}</Text>
    const source = activityGridIcon({
      days: a.days,
      mode,
      total: a.total[mode],
      fills: activityFills(mode === 'done' ? palette.ok : palette.live, palette),
      ink: palette.text2,
      strong: palette.text,
      ring: palette.text,
      width: activityWidth(e),
    })
    const width = Number(/width="(\d+)"/.exec(source)?.[1] ?? 475)
    const height = Number(/height="(\d+)"/.exec(source)?.[1] ?? 80)
    return <Svg source={source} alt={`Tasks ${mode === 'done' ? 'faites' : 'ajoutées'} par jour sur un an : ${a.total[mode]}`} width={width} height={height} isInteractive />
  }
  // Le texte du bouton, la grille et sa ligne du bas partent du même bord (#335) : la marge du fond du choisi.
  const inset = a && Client ? { paddingLeft: SPACE.indent } : {}
  return (
    <Box key="welcome" flexDirection="column" gap={SPACE.tight}>
      <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap" {...inset}>
        <Text size="footnote" color={palette.text2}>{w.counts}</Text>
        {Svg && total > 0 && (
          <Svg source={barIcon([{ hex: palette.ok, n: done }, { hex: palette.sel, n: total - done }], palette.done, WELCOME_BAR)} alt={`${pct} % fait`} width={WELCOME_BAR} height={6} />
        )}
        {total > 0 && <Text size="footnote" color={palette.text2}>{`${pct} %`}</Text>}
      </Box>
      {/* Le bloc des faites (#335) : les chiffres de la semaine, qui font le bouton, puis la grille d'un an. */}
      {a ? (
        <Box key="welcome:week" flexDirection="row" alignItems="center" gap={Client ? 0 : SPACE.row} flexWrap="wrap">
          {GRID_MODES.map(chip)}
        </Box>
      ) : (
        w.week && (
          <Box key="welcome:week" flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap">
            <Text size="caption" weight="semibold" color={palette.ok}>{w.week}</Text>
          </Box>
        )
      )}
      {a && (
        <Box key="welcome:activity" flexDirection="column" {...inset}>
          {grid()}
        </Box>
      )}
      <Box flexDirection="row" alignItems="center" gap={SPACE.tight} flexWrap="wrap" {...inset}>
        <Text size="footnote" color={palette.text2}>Aujourd'hui</Text>
        {w.pills.map(p => pill(p.text, ...tone[p.tone]))}
      </Box>
      <Box flexDirection="row" alignItems="center" gap={SPACE.tight} flexWrap="wrap" paddingTop="xs">
        {w.actions.map(a => (
          <Button
            key={`welcome:${a.key}`}
            {...(a.primary ? { variant: 'primary' as const } : { plain: true, dimColor: true })}
            label={a.n !== undefined ? `${a.label} ${a.n}` : a.label}
            onPress={() => void submitWelcome($, a.message)}
          />
        ))}
      </Box>
    </Box>
  )
}

/** Les tâches lancées montrées sur la carte et l'en-tête ; les suivantes se comptent. */
export const BRAND_TASKS_SHOWN = 6

/** La largeur de dessin d'une surface : ses colonnes (le panneau les donne), moins `margin` colonnes. */
function surfaceWidth(e: RenderInput<'UserMessage'> | RenderInput<'Pane'>, margin: number, max = Infinity): number {
  const columns = (e.props as { bodyColumns?: number }).bodyColumns ?? 56
  return Math.min(max, fullWidth(Math.max(24, columns - margin)))
}

/**
 * L'identité Roadmap au style Voies (#137, maquette A choisie par Bertrand le 2026-10-30), sans cadre ni
 * filet : chez Maestro, le moyeu d'où part une voie vers chaque tâche lancée, à la couleur de son état
 * (la carte d'ouverture ne montre pas ses tâches, #215) ;
 * chez une tâche, sa ligne de marque, son titre, son axe et son échéance, et (carte, vue de tâche) sa
 * voie : la station d'avant, la sienne, celle qu'elle débloque. Les mots sont ceux de `brandText`.
 * `card` : à la place du message d'ouverture ; `header` : en haut du panneau ; `focus` : la tête de la
 * vue de tâche. Sans Svg (terminal), la liste et les mots restent.
 */
/** Ce que l'arbre de Maestro montre des étapes de ses tâches (#143) : leurs notes par numéro, l'épinglée, ses gestes. */
type BrandSteps = {
  of: Record<string, ChildStatus>
  now: number
  /** Le numéro de la tâche dont la carte est épinglée ; vide : aucune. */
  pin: string
  setPin: (id: string) => void
  open: (t: BrandTask) => void
}

export function brandTree(
  $: EngineInterface,
  e: RenderInput<'UserMessage'> | RenderInput<'Pane'>,
  brand: Brand,
  palette: Palette,
  variant: 'card' | 'header' | 'focus',
  today = '',
  // Le titre « #N … » d'une tâche, cliquable (#142) : la clé de son bouton et ce qu'il fait ; avec `hit`,
  // sa zone de clic, posée sur le titre en texte au lieu du bouton (#193).
  onTitle?: { key: string; press: () => void; hit?: RenderElement | null },
  // Chez Maestro, dans l'en-tête du panneau (#143) : les notes d'étapes de ses tâches, l'épingle, l'ouverture.
  steps?: BrandSteps,
  // Les voies seules, sans la ligne « Maestro … » : l'arbre que montre le filtre « En cours » (#149).
  bare = false,
  // Au bout du titre d'une tâche, dans sa fiche : le crayon qui la fait passer en édition (#161).
  titleEnd?: RenderElement,
  // En tête de la fiche, à la place de la marque : la flèche retour vers la roadmap (#165, maquette A).
  onBack?: { key: string; press: () => void },
  // L'édition en place de la fiche (#342) : `title` prend la place du texte du titre (le `#N` reste, le clic ouvre
  // le champ au lieu de la ligne) ; `pills` dessine la rangée axe + échéance à partir de ses pastilles.
  slots?: {
    title?: RenderElement
    pills?: (p: { axis: RenderElement; meta: RenderElement[]; pill: (label: string) => RenderElement }) => RenderElement
    /** Au bout de la première ligne, à droite : la pastille de l'ordinateur (RM-874). */
    top?: RenderElement
  },
): RenderElement {
  const { Box, Text, Button } = $.ui.resolve(e)
  const resolved = $.ui.resolve(e)
  const Svg = 'Svg' in resolved && e.surface !== 'terminal' ? resolved.Svg : undefined
  const words = brandText(brand, today)
  const card = variant === 'card'
  const strut = (height: number) =>
    Svg ? <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${height}"/>`} alt="espace" width={1} height={height} /> : null
  const pill = (label: string, bg: string, fg: string, mark?: PillMark) => {
    if (!Svg) return <Text key={label} size="caption" color={fg}>{` ${label} `}</Text>
    const p = pillIcon({ text: label, bg, fg, height: SIZE.pill.row, weight: TEXT.weight.soft, ...(mark ? { mark } : {}) })
    return <Svg key={label} source={p.source} alt={label} width={p.width} height={p.height} />
  }
  // « T'attend » en orange, celui de « bloquée » ; une tâche toute finie en violet (#145) ; « à fusionner »
  // dans le bleu-vert de « attend un tiers » : c'est Maestro qui fusionne (#191, maquette A).
  const tone = (s: BrandTask['state'], finished = false): [string, string] =>
    finished
      ? [palette.finishedTint, palette.finishedOn]
      : s === 'wait'
        ? [palette.blockTint, palette.blockOn]
        : s === 'live'
          ? [palette.liveTint, palette.liveOn]
          : s === 'merge'
            ? [palette.waitTint, palette.waitOn]
            : [palette.sel, palette.text2]
  const mark = (size: number) => Svg && <Svg source={brandMarkIcon(palette, size)} alt="Roadmap" width={size} height={size} />

  if (brand.kind === 'maestro') {
    const shown = brand.tasks.slice(0, BRAND_TASKS_SHOWN)
    const more = brand.tasks.length - shown.length
    // Les étapes de chaque voie (#143), seulement dans l'en-tête du panneau : une voie qui en a prend deux lignes.
    const stepsOf = (t: BrandTask) => {
      const own = steps?.of[t.id]
      const status = own ? shownStatus(own, t.sessionId, t.closed === true) : undefined
      const view = status && steps ? stepsView(status.steps, { now: steps.now, at: status.at, closed: t.closed === true }) : undefined
      return status && view ? { status, view } : undefined
    }
    const anySteps = !card && shown.some(t => stepsOf(t) !== undefined)
    const row = anySteps ? SIZE.strut.row + 20 : SIZE.strut.row
    const lanes = Svg && shown.length > 0 ? brandLanesIcon(palette, shown.map(t => (t.finished ? 'finished' : t.state)), row, 32) : undefined
    const laneName = (t: BrandTask) =>
      steps && t.sessionId ? (
        <Button key={`brand-open:${keyPart(t.id)}`} plain onPress={() => steps.open(t)}>
          <Text size="footnote" wrap="truncate-end">{t.label}</Text>
        </Button>
      ) : (
        <Text size="footnote" wrap="truncate-end">{t.label}</Text>
      )
    const laneSteps = (t: BrandTask) => {
      const found = stepsOf(t)
      if (!found || !steps) return null
      const { status, view } = found
      const pinned = steps.pin === t.id
      const bar = stepsBarIcon(palette, view.segments, { width: 120, height: 4, waiting: t.state === 'wait', merging: t.state === 'merge', finished: t.finished === true })
      const label = view.current ? `${view.count} · ${clip(view.current, 40)}` : view.count
      return (
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {Svg && <Svg source={bar.source} alt={`étapes ${view.count}`} width={bar.width} height={bar.height} />}
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            <Button key={`brand-pin:${keyPart(t.id)}`} plain dimColor onPress={() => steps.setPin(pinned ? '' : t.id)}>
              <Text size="caption" color={palette.text2} wrap="truncate-end">{label}</Text>
            </Button>
          </Box>
          {stepsCard($, e, palette, {
            key: `steps-card:${keyPart(t.id)}`,
            id: t.id,
            ...(t.prefix ? { prefix: t.prefix } : {}),
            status,
            now: steps.now,
            top: 2,
            pinned,
            closed: t.closed === true,
            actions: (
              <Box flexDirection="row" gap={SPACE.row}>
                {t.sessionId && <Button key={`steps-open:${keyPart(t.id)}`} label="Ouvrir la session" onPress={() => steps.open(t)} />}
                <Button key={`steps-close:${keyPart(t.id)}`} plain dimColor label="Fermer" onPress={() => steps.setPin('')} />
              </Box>
            ),
          })}
        </Box>
      )
    }
    const list = shown.length > 0 && (
      <Box key="brand-lanes" flexDirection="row" alignItems="center" gap={SPACE.row}>
        {lanes && Svg && <Svg source={lanes.source} alt="voies" width={lanes.width} height={lanes.height} />}
        {/* La dernière voie d'abord dans l'arbre, la colonne renversée : la carte d'une voie se peint
            après celles du dessous (#145), l'ordre à l'œil reste celui de la création. */}
        <Box flexDirection="column-reverse" flexGrow={1} flexShrink={1} minWidth={0}>
          {more > 0 && <Text size="caption" color={palette.text3}>{`et ${more} de plus`}</Text>}
          {[...shown.entries()].reverse().map(([i, t]) => (
            <Box key={`brand:${t.id}`} flexDirection="row" alignItems="center" gap={SPACE.row}>
              {strut(row)}
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
                  <Text size="footnote" tabular color={palette.text2}>{taskLabel(t.id, t.prefix)}</Text>
                  <Box flexGrow={1} flexShrink={1} minWidth={0}>
                    {laneName(t)}
                  </Box>
                  {pill(words.states[i] ?? '', ...tone(t.state, t.finished === true), t.state === 'merge' && !t.finished ? 'merge' : undefined)}
                </Box>
                {laneSteps(t)}
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    )
    // La carte d'ouverture ne montre pas ses tâches (#215) : le panneau et la bande au-dessus de la saisie
    // les portent déjà ; elle garde la marque, les mots et l'accueil.
    if (card) {
      return (
        <Box flexDirection="column" gap={SPACE.block} paddingY="xs">
          <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
            {mark(28)}
            <Box flexDirection="column" flexShrink={1} minWidth={0}>
              <Text size="title" weight="semibold" wrap="wrap">{words.title}</Text>
              <Text size="footnote" color={palette.text2} wrap="wrap">{words.sub}</Text>
            </Box>
          </Box>
          {brand.welcome && welcomeTree($, e, brand.welcome, palette, pill)}
        </Box>
      )
    }
    if (bare) return list || <Box />
    // Les voies, qui portent les cartes d'étapes, en dernier dans l'arbre et en haut à l'œil : un absolu
    // se peint sous ce qui le suit (#145).
    return (
      <Box flexDirection="column-reverse" gap={SPACE.tight}>
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {shown.length === 0 && mark(18)}
          <Text size="heading" weight="semibold">{words.title}</Text>
          <Text size="footnote" color={palette.text2}>{words.foot}</Text>
        </Box>
        {list}
      </Box>
    )
  }

  const accent = axisColor(palette, brand.axisIndex)
  const axis = Svg ? (
    (() => {
      const a = axisPillIcon({ name: brand.axisText ?? axisLabel(brand.axis), hex: accent, bg: axisTint(palette, accent), fg: palette.text })
      return <Svg key="axis" source={a.source} alt={brand.axis} width={a.width} height={a.height} />
    })()
  ) : (
    <Text key="axis" size="caption" color={accent}>{brand.axisText ?? axisLabel(brand.axis)}</Text>
  )
  // Une ligne sans `id:` (#142) : ni numéro, ni voie.
  const numbered = brand.id !== ''
  const stations =
    variant !== 'header' && Svg && words.stations && numbered
      ? brandStationsIcon(palette, accent, words.stations, surfaceWidth(e, variant === 'focus' ? 4 : 6, card ? 520 : Infinity))
      : undefined
  // Le titre en `title` sur la carte et dans la fiche (#181) ; `heading` dans la bande.
  const titleSize = variant === 'header' ? 'heading' : 'title'
  const plainTitle = (
    <Box flexDirection="row" gap={SPACE.row}>
      {numbered && <Text size={titleSize} weight="semibold" color={accent}>{taskLabel(brand.id, brand.prefix)}</Text>}
      <Box flexShrink={1} minWidth={0}>
        {slots?.title ?? <Text size={titleSize} weight="semibold" wrap="wrap" hover={onTitle?.hit ? { underline: true } : undefined}>{brand.label}</Text>}
      </Box>
    </Box>
  )
  const title = slots?.title ? (
    plainTitle
  ) : onTitle?.hit ? (
    // Sur le bureau, un bouton de l'app est natif : il écrit son texte à sa taille et ignore celle des Text
    // (#181 resté sans effet) ; le titre en texte et sa zone de clic, comme « Tout voir » (#173, #193).
    <Box key={`hit:${onTitle.key}`} flexShrink={1} minWidth={0}>
      {plainTitle}
      {onTitle.hit}
    </Box>
  ) : onTitle ? (
    // Un bouton de l'app ne tient que du texte : le numéro et le titre, deux Text dedans.
    <Box key={`title:${onTitle.key}`} flexDirection="row" flexShrink={1} minWidth={0}>
      <Button key={onTitle.key} plain hover={{ underline: true }} onPress={onTitle.press}>
        {numbered && <Text size={titleSize} weight="semibold" color={accent}>{`${taskLabel(brand.id, brand.prefix)} `}</Text>}
        <Text size={titleSize} weight="semibold" wrap="wrap">{brand.label}</Text>
      </Button>
    </Box>
  ) : (
    plainTitle
  )
  return (
    <Box flexDirection="column" gap={SPACE.tight} paddingY={card ? 'xs' : undefined}>
      <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
        {onBack ? (
          // Un bouton de l'app, à texte seul : pas de zone de clic de plus (`ZONE_LIMIT`) ; au terminal, il dit où il mène.
          <Button key={onBack.key} plain onPress={onBack.press}>
            <Text size={Svg ? 'heading' : undefined}>{Svg ? '←' : '← Roadmap'}</Text>
          </Button>
        ) : (
          mark(variant === 'focus' ? 16 : 18)
        )}
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text size="footnote" color={palette.text2} wrap="truncate-end">{words.sub}</Text>
        </Box>
        {slots?.top}
      </Box>
      {titleEnd ? (
        // Toute la largeur : la durée de la fiche se cale au bord droit (#341, capture de BBR en 0.236.0).
        <Box key="title-row" flexDirection="row" alignItems="flex-start" gap={SPACE.row} width="100%">
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            {title}
          </Box>
          {titleEnd}
        </Box>
      ) : (
        title
      )}
      {slots?.pills ? (
        slots.pills({ axis, meta: words.meta.map(m => pill(m, palette.sel, palette.text2)), pill: label => pill(label, palette.sel, palette.text2) })
      ) : (
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {axis}
          {words.meta.map(m => pill(m, palette.sel, palette.text2))}
        </Box>
      )}
      {stations && Svg && <Svg source={stations.source} alt={words.stations?.here ?? 'Étapes de la task'} width={stations.width} height={stations.height} />}
    </Box>
  )
}

/** Le dernier dessin de la barre demandé par l'app depuis le chargement du module, et s'il cédait à une question (#225). */
export let bandAsked: { survey: boolean } | undefined
/** Écrit `bandAsked` depuis un autre module : un import ne s'écrit pas (#646). */
export function setBandAsked(v: typeof bandAsked): typeof bandAsked {
  return (bandAsked = v)
}

/**
 * `/maestro-bar` (#225) : la barre ne se redessine qu'à un atome lu, et la fiche de la session se garde
 * entre deux relectures. La commande relit la fiche (un titre changé, une fiche refusée par le mode
 * auto), pose la marque Maestro (choix de Bertrand : la commande vaut « Maestro »), sauf dans une
 * session de tâche ou lancée par un Maestro, relit les sessions, redessine, et dit en une ligne ce que
 * la barre montre, ou pourquoi rien.
 */
export async function forceBar($: EngineInterface): Promise<{ text: string }> {
  const own = await readOwnSession($, true)
  const id = sessionTitleId(own.title)
  if (id !== undefined) return { text: maestroBarText({ kind: 'task', id }) }
  if (await parentIsMaestro($)) return { text: maestroBarText({ kind: 'child' }) }
  const source = await sourceNow($)
  if (!source) return { text: maestroBarText({ kind: 'no-roadmap' }) }
  const marked = own.id !== undefined && (await loadMaestros($))[own.id] === undefined && !isMaestroSession(own.title)
  try {
    await markMaestro($)
  } catch {
    // store illisible : le titre juge seul
  }
  await refreshSessions($, source, true)
  const found = await readBar($)
  // Une roadmap en panne ne dit pas « rien ne presse ».
  if (!found && (await brandData($)) === undefined) return { text: maestroBarText({ kind: 'unread' }) }
  await update($, liveVersionAtom, v => v + 1)
  $.ui.invalidate('ui.render')
  const shown = found ? [found.bar.word, found.bar.title].join(' · ') : undefined
  return { text: maestroBarText({ kind: 'maestro', ...(shown !== undefined ? { shown } : {}), marked, survey: bandAsked?.survey === true, drawn: bandAsked !== undefined }) }
}

/**
 * La marque de cette session : chez Maestro (son titre ou sa marque), Maestro et ses tâches ; chez une
 * session « #N · … », sa tâche et son Maestro ; rien ailleurs, ni sur une lecture en panne.
 */
export async function sessionBrandOf($: EngineInterface): Promise<{ brand: Brand; data: NonNullable<Awaited<ReturnType<typeof brandData>>> } | undefined> {
  try {
    const data = await brandData($)
    if (!data) return undefined
    const { own } = data
    const isMaestro = isMaestroSession(own.title) || (own.id !== undefined && (await loadMaestros($))[own.id] !== undefined)
    const brand = data.shorten(
      sessionBrand({ title: own.title, isMaestro, source: data.source, tasks: data.tasks, maestroTasks: data.maestroTasks, ...(parentMaestro ? { maestro: 'Maestro' } : {}) }),
    )
    return brand ? { brand, data } : undefined
  } catch {
    return undefined
  }
}

// --- La barre de Maestro au-dessus de la saisie (RM-847, lot G) -------------------------------------------------------
// Une ligne, la plus pressante, ou rien. Ce qu'elle dit se calcule dans `barre.ts` ; ici, ce que chaque ligne demande de
// lire, dans l'ordre, jusqu'à la première trouvée.

/** Les closes que « Voir › » a ouvertes d'ici : la barre ne les redit pas. */
const barSeenAtom = atom({ plugin: 'roadmap', key: 'barSeen' } as const, [] as readonly string[])
/** La minute où la barre dit « il y a 12 min » : seule cette ligne la lit, et le panneau n'en est pas redessiné. */
const barMinuteAtom = atom({ plugin: 'roadmap', key: 'barMinute' } as const, 0)
/** Vrai quand la barre montre une close, dont l'âge avance. */
let barAging = false
const minuteOf = (now: number) => Math.floor(now / 60_000)

/** Un pas de la minuterie : l'âge d'une close montrée avance une fois par minute ; rien sinon. */
export async function restampBar($: EngineInterface): Promise<void> {
  if (!barAging) return
  const minute = minuteOf(await $.clock.now())
  if (minute !== (await read($, barMinuteAtom))) await update($, barMinuteAtom, () => minute)
}

/** « Voir › » : la close est vue, la barre passe à la suite. */
export async function markBarSeen($: EngineInterface, id: string): Promise<void> {
  await update($, barSeenAtom, seen => [...seen.filter(x => x !== id), id].slice(-20))
}

/** Si cette session est un Maestro, son titre ou sa marque ; une session de tâche ne l'est jamais. */
async function ownMaestroId($: EngineInterface): Promise<string | undefined> {
  const own = await readOwnSession($)
  if (own.id === undefined || sessionTitleId(own.title) !== undefined) return undefined
  return isMaestroSession(own.title) || (await loadMaestros($))[own.id] !== undefined ? own.id : undefined
}

/**
 * La ligne de la barre et ce que ses gestes demandent. Hors de Maestro, ou sans roadmap, rien n'est lu. Chez lui : son
 * contexte et la file, déjà en mémoire ; puis le Gardien, dans la liste des sessions déjà lue, et sa note seulement s'il
 * est ouvert ; puis seulement la roadmap et les sessions du projet, celles de ce Maestro d'abord.
 */
export async function readBar($: EngineInterface): Promise<{ bar: Bar; palette: Palette; source: Source } | undefined> {
  barAging = false
  // Une session marquée Maestro, une liste des sessions relue : la barre se redessine.
  await read($, liveVersionAtom)
  const me = await ownMaestroId($)
  if (me === undefined) return undefined
  const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
  if (!source) return undefined
  let kept: Awaited<ReturnType<typeof brandData>>
  const roadmap = async () => (kept ??= await brandData($))
  const questions = new Map<string, string | undefined>()
  const waiting = async (rows: readonly BrandTask[]) => {
    const task = rows.find(t => t.state === 'wait' && t.finished !== true)
    if (task) questions.set(task.id, (await readSteps($, task.sessionId))?.question?.text)
    return waitBar(rows, t => questions.get(t.id))
  }
  const bar = await firstBar([
    async () => compactBar(contextView((await read($, bandContextAtom)) ?? contextUseOf((await $.session.usage().catch(() => undefined))?.context))),
    async () => stuckBar((await read($, queueAlertAtom)) ?? []),
    async () => {
      const guard = gardienBandRow(sessionRows, me, { match: source.match })
      return guard ? guardBar(guard, (await readSteps($, guard.sessionId))?.question?.text) : undefined
    },
    async () => waiting((await roadmap())?.maestroTasks ?? []),
    async () => {
      const data = await roadmap()
      return data ? waiting(await projectBandOthers($, data)) : undefined
    },
    async () => {
      const data = await roadmap()
      return data ? tryBar(data.tasks, await $.clock.now(), data.short) : undefined
    },
    async () => {
      const data = await roadmap()
      if (!data) return undefined
      const found = closedBar(data.tasks, await $.clock.now(), data.short, (await read($, barSeenAtom)) ?? [])
      if (found) {
        barAging = true
        await read($, barMinuteAtom)
      }
      return found
    },
  ])
  if (!bar) return undefined
  if (kept === undefined) await read($, themeStampAtom)
  return { bar, palette: kept?.palette ?? (await paletteOf($)), source }
}

/** La hauteur de la barre, en px, celle de sa maquette. */
const BAR_HEIGHT = 30

/**
 * Le dessin de la barre (version 13 de la planche) : son mot en couleur, son titre, un complément en gris qui se coupe
 * le premier, et son geste à droite. Au terminal, le même texte et un bouton.
 */
export function barTree($: EngineInterface, e: RenderInput<'AbovePrompt'>, bar: Bar, palette: Palette, act: { press: () => void; title?: () => void }, now: number, zoneGen = 0): RenderElement {
  const resolved = $.ui.resolve(e)
  const { Box, Text, Button } = resolved
  const Svg = 'Svg' in resolved && e.surface !== 'terminal' ? resolved.Svg : undefined
  const Client = 'Client' in resolved && Svg ? resolved.Client : undefined
  const follows = followsColor(e.surface)
  const zone = (id: string, press: () => void, body: RenderElement | RenderElement[]) => {
    if (!Client) {
      return (
        <Button key={id} plain onPress={press}>
          {body}
        </Button>
      )
    }
    pressHandlers.set(id, press)
    zoneDrawn(zones, 'press-hit', now)
    return (
      <Box key={id} flexDirection="row" alignItems="center" flexShrink={id === 'bar-act' ? 0 : 1} minWidth={0}>
        {body}
        <Box position="absolute" top={0} left={0} right={0} bottom={0}>
          <Client key={zoneKeyOf(zones, pressKey(id), zoneGen)} module="./press-hit.tsx" props={{ id }} width="100%" height="100%" />
        </Box>
      </Box>
    )
  }
  const title = (
    <Box key="bar-title" flexShrink={1} minWidth={0}>
      <Text size="footnote" wrap="truncate-end">{bar.title}</Text>
    </Box>
  )
  const label = bar.act?.label ?? ''
  const button = Svg && bar.act?.button ? pillIcon({ text: label, bg: palette.btn, fg: palette.text, height: SIZE.strut.row, size: TEXT.axis, weight: TEXT.weight.soft }) : undefined
  return (
    <Box {...roundEdge(follows)} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} backgroundColor={palette.note}>
      {Svg && !follows &&
        CORNERS.map(([corner, at]) => (
          <Box key={`bar-corner:${corner}`} position="absolute" {...at}>
            <Svg source={cornerIcon(corner, RADIUS.chip, palette.bg)} alt="coin" width={RADIUS.chip} height={RADIUS.chip} />
          </Box>
        ))}
      {Svg && <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${follows ? BAR_HEIGHT - 2 : BAR_HEIGHT}"/>`} alt="espace" width={1} height={follows ? BAR_HEIGHT - 2 : BAR_HEIGHT} />}
      <Box flexShrink={0}>
        <Text size="caption" weight="semibold" color={palette[`${bar.tone}On`]}>{bar.word}</Text>
      </Box>
      {act.title ? zone('bar-title-hit', act.title, title) : title}
      {bar.detail && (
        // Il cède sa place avant le titre.
        <Box key="bar-detail" flexShrink={3} minWidth={0}>
          <Text size="caption" color={palette.text2} wrap="truncate-end">{bar.detail}</Text>
        </Box>
      )}
      <Box flexGrow={1} />
      {bar.act && zone('bar-act', act.press, button && Svg ? <Svg source={button.source} alt={label} width={button.width} height={button.height} /> : [
        // Un mot n'a que sa hauteur : une cale rend à sa zone celle d'une ligne.
        ...(Svg ? [<Svg key="bar-act-strut" source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${SIZE.strut.row}"/>`} alt="espace" width={1} height={SIZE.strut.row} />] : []),
        <Text key="bar-act-text" size="caption" color={bar.act.button ? palette.text : palette.liveOn}>{label}</Text>,
      ])}
    </Box>
  )
}

/**
 * L'en-tête du panneau, au-dessus de la roadmap : Maestro et ses voies ; chez une tâche dont on a demandé
 * toute la roadmap, sa ligne de marque, dont le titre ramène à sa fiche (#137, #142).
 */
export async function paneBrand(
  $: EngineInterface,
  e: RenderInput<'Pane'>,
  found: Awaited<ReturnType<typeof sessionBrandOf>>,
  today: string,
  pin: string,
  now: number,
): Promise<RenderElement | null> {
  if (!found) return null
  // Chez Maestro, rien en tête (#149) : ses sessions vivent dans la ligne « En cours » et son arbre.
  if (found.brand.kind !== 'task') return null
  return brandTree($, e, found.brand, tinted(found.data.palette, e.surface), 'header', today, {
    key: 'task-focus',
    press: () => void setView($, () => ({ whole: false, selected: '' })),
  })
}

/** Ce que la vue de tâche lit hors de la roadmap, dans sa session : l'écart de la branche ; relu au plus toutes les 30 s. */
let focusFacts: { key: string; at: number; branch: string[]; base: string } | undefined
const FOCUS_FACTS_MS = 30_000

export async function readFocusFacts($: EngineInterface, source: Source, task: Task, ownId: string | undefined, now: number) {
  const root = await $.session.root()
  const key = `${root}|${task.id ?? ''}|${task.spec ?? ''}`
  if (focusFacts && focusFacts.key === key && now - focusFacts.at < FOCUS_FACTS_MS) return focusFacts
  let branch: string[] = []
  const base = ownId ? (await childFiche($, ownId)).base : 'main'
  try {
    const counts = await gitIn($, root, 'rev-list', '--left-right', '--count', `${base}...HEAD`)
    const names = await gitIn($, root, 'diff', '--name-only', `${base}...HEAD`)
    const gap = counts.code === 0 && names.code === 0 ? branchGap(counts.out, names.out) : undefined
    if (gap) branch = branchText(gap, base)
    // #191 : l'avance de sa propre branche coche « Fusionner » dans sa fiche.
    const settings = projectSettings(source)
    mergeProject = { git: taskWork(source) === 'code', ...(settings.publier ? { publish: settings.publier } : {}) }
    if (ownId && mergeProject.git) aheadBySession.set(ownId, { at: now, ahead: gap?.ahead })
  } catch {
    // pas de git (mode Projet, dossier hors dépôt) : pas de ligne Branche
  }
  focusFacts = { key, at: now, branch, base }
  return focusFacts
}

/** La note d'étapes d'une session (`readChildNote`), écrite par une session lancée par Maestro ; illisible : rien. */
export async function readSteps($: EngineInterface, sessionId: string | undefined): Promise<ChildStatus | undefined> {
  if (!sessionId) return undefined
  try {
    return childStatusOf(await readChildNote($, sessionId))
  } catch {
    return undefined
  }
}

/** Ce que `mergeSteps` lit du projet (#191) : du code (git), et l'étape de `publier` ; posé à chaque relecture des avances. */
let mergeProject: { git: boolean; publish?: string } = { git: false }

/** L'avance de la branche de chaque session sur sa base (#191) : ses commits hors de la base ; inconnue sans git. */
export const aheadBySession = new Map<string, { at: number; ahead: number | undefined }>()

/**
 * Relit, au plus toutes les 30 s par session, l'avance de la branche des sessions (#191) : la branche de
 * la liste des sessions contre sa base (`childFiche`), dans le dépôt de cette session, qui voit les
 * branches des worktrees. Sans code, session distante, branche absente ou égale à sa base, git en
 * échec : inconnue, et rien ne change à l'affichage.
 */
export async function refreshAhead($: EngineInterface, source: Source, sessionIds: readonly (string | undefined)[], now: number): Promise<void> {
  const settings = projectSettings(source)
  mergeProject = { git: taskWork(source) === 'code', ...(settings.publier ? { publish: settings.publier } : {}) }
  if (!mergeProject.git) return
  const root = await $.session.root()
  await Promise.all(
    sessionIds.map(async sid => {
      if (!sid) return
      const known = aheadBySession.get(sid)
      if (known && now - known.at < FOCUS_FACTS_MS) return
      // #539 : la relecture en vol compte pour faite ; un dessin qui n'attend pas ne la relance pas.
      aheadBySession.set(sid, { at: now, ahead: known?.ahead })
      let ahead: number | undefined
      try {
        const branch = sessionBranch(sid)
        const fiche = await childFiche($, sid)
        if (branch && fiche.remote !== true && branch !== fiche.base) {
          const r = await gitIn($, root, 'rev-list', '--count', `${fiche.base}..${branch}`)
          if (r.code === 0 && /^\d+$/.test(r.out.trim())) ahead = Number(r.out.trim())
        }
      } catch {
        // git ou fiche illisible : inconnue
      }
      aheadBySession.set(sid, { at: now, ahead })
    }),
  )
}

/** Les étapes d'une session telles que le panneau les dessine (#191) : les siennes, puis « Fusionner » (et « Publier »). */
export function shownStatus(status: ChildStatus, sessionId: string | undefined, closed: boolean): ChildStatus {
  const ahead = sessionId ? aheadBySession.get(sessionId)?.ahead : undefined
  return { ...status, steps: mergeSteps(status.steps, { ...mergeProject, ...(ahead !== undefined ? { ahead } : {}), closed }) }
}

/** L'empreinte des notes d'étapes au dernier pas du sondage (#143). */
let lastStepsStamp = ''

/**
 * Les notes d'étapes des sessions suivies ont-elles bougé depuis le pas d'avant (#143) ? Le store est
 * partagé entre les sessions, mais une écriture d'une autre ne redessine pas ce panneau : on compare.
 */
async function stepsMoved($: EngineInterface): Promise<boolean> {
  const ids = new Set<string>()
  for (const entry of sessionMatches.values()) if (entry.sessionId) ids.add(entry.sessionId)
  for (const entry of Object.values(await loadLive($).catch(() => ({}) as Record<string, LiveEntry>))) if (entry.sessionId) ids.add(entry.sessionId)
  if (ownSession?.id) ids.add(ownSession.id)
  // RM-411, lot F : chaque session d'un lot, dont la fiche montre l'étape et compte les agents.
  for (const raw of sessionRows) {
    const r = raw as { sessionId?: unknown; title?: unknown; isArchived?: unknown } | null
    if (typeof r?.sessionId === 'string' && typeof r.title === 'string' && r.isArchived !== true && oneLotTitle(r.title) && sessionTitleId(r.title) !== undefined) ids.add(r.sessionId)
  }
  const statuses: Record<string, ChildStatus | undefined> = {}
  await Promise.all([...ids].map(async id => (statuses[id] = await readSteps($, id))))
  const stamp = stepsStamp(statuses)
  // Au premier pas, l'empreinte d'avant est inconnue : un redessin de trop, jamais un de moins.
  const moved = stamp !== lastStepsStamp
  lastStepsStamp = stamp
  return moved
}

/**
 * Un document du dossier d'une task (#144). `from` (#790) : il vient de la branche de la task, son fichier dans le
 * worktree de la branche (`path` absolu), ou, avec `ref`, lu par git (`path` relatif au dépôt).
 */
export type FicheDoc = { label: string; path: string; from?: { branch: string; ref?: string; tree?: string } }

/** Le dossier de la tâche (`spec:`) : Spec, Plan et Maquettes (#144), dans sa session comme au clic ; relu au plus toutes les 30 s. */
let ficheDocs: { key: string; at: number; docs: FicheDoc[] } | undefined

/** Le résumé et les notes de la fiche d'une task (#790), `fiches/<id>.md` à côté de la roadmap ; relus au plus toutes les 30 s. */
let ficheResumeRead: { key: string; at: number; value: ReturnType<typeof ficheResume> | undefined } | undefined

export async function readFicheResume($: EngineInterface, source: Source, task: Task, now: number) {
  if (!task.id) return undefined
  const key = `${source.dir}/fiches/${task.id}.md`
  if (ficheResumeRead && ficheResumeRead.key === key && now - ficheResumeRead.at < FOCUS_FACTS_MS) return ficheResumeRead.value
  const text = await $.fs.read(key).catch(() => undefined)
  const read = typeof text === 'string' ? ficheResume(text) : undefined
  const value = read && (read.resume !== '' || read.notes !== '') ? read : undefined
  ficheResumeRead = { key, at: now, value }
  return value
}

/**
 * Le clic sur un document du Dossier (#790). Un document de main part par `openFile`. Un document de la branche
 * de la task s'ouvre là où il est quand la session y travaille ; sinon son texte (le fichier du worktree, ou
 * `git show`) se copie dans le dossier de la session, `.claude/a-valider/<id>/`, que le volet Fichiers affiche.
 */
export async function openDoc($: EngineInterface, source: Source, task: Task, doc: FicheDoc, at: string): Promise<void> {
  if (!doc.from) return void (await openFile($, source, doc.path, { at }))
  await setView($, () => ({ openNote: '', openAt: '' }))
  const say = (note: string) => setView($, () => ({ openNote: note, openAt: at }))
  const show = async (path: string) => {
    try {
      const ran = await $.tool.call({ tool: SHOW_PANE_TOOL, pane: 'file', path })
      return ran.deny === undefined && !ran.isError
    } catch {
      return false
    }
  }
  const cwd = (await $.session.cwd()).replace(/\/+$/, '')
  // F356 : un `spec:` avec `..`, ou un lien, ne sort pas du worktree de la branche : rien n'est lu, montré ni copié
  // avant que le chemin réel y soit ; c'est lui qui sert ensuite.
  let real = doc.path
  if (!doc.from.ref) {
    const tree = doc.from.tree ?? ''
    const found = await resolveInside($, { ...source, root: tree, dir: tree }, doc.path)
    if (found.verdict !== 'ok') return void (await say(found.verdict === 'missing' ? `Document introuvable sur la branche ${doc.from.branch}.` : openRefusal(found.verdict, doc.path)))
    real = found.real!
    if (doc.path.startsWith(`${cwd}/`) && (await show(real))) return
  }
  let text: string | undefined
  try {
    if (doc.from.ref) {
      const ran = await $.process.run(['git', '--no-optional-locks', '-C', source.root ?? source.dir, 'show', `${doc.from.ref}:${doc.path}`], { timeoutMs: GIT_TIMEOUT_MS })
      text = ran.exitCode === 0 ? ran.stdout : undefined
    } else text = await $.fs.read(real)
  } catch {
    text = undefined
  }
  if (typeof text !== 'string') return void (await say(`Document introuvable sur la branche ${doc.from.branch}.`))
  const copy = docCopyPath(cwd, task.id ?? 'task', doc.path)
  try {
    if (!(await writeUnder($, cwd, copy, text))) throw new Error('pas écrite')
  } catch {
    return void (await say("Copie impossible dans le dossier de la session : le document reste sur sa branche."))
  }
  if (await show(copy)) return void (await say(`Copie de la branche ${doc.from.branch} : pour la modifier, ouvre la session de la task.`))
  await $.process.run(['open', copy])
  await say("Ouvert dans l'app par défaut : le volet Fichiers n'a pas pu l'afficher.")
}

export async function readFicheDocs($: EngineInterface, source: Source, task: Task, now: number) {
  // `spec:` se lit à la racine du projet (#93), pas dans le dossier de la roadmap (#306).
  const base = source.root ?? source.dir
  const key = `${base}|${task.spec ?? ''}|${task.branche ?? ''}`
  if (ficheDocs && ficheDocs.key === key && now - ficheDocs.at < FOCUS_FACTS_MS) return ficheDocs.docs
  const docs: FicheDoc[] = []
  // #790 : une task prise a son dossier sur sa branche ; il se lit d'abord là (son worktree, sinon la branche par
  // git, celle du Mac puis celle de GitHub déjà rapportée), la copie de main servant à défaut, ou quand la branche
  // n'a pas changé le document (RM-411, `branchPlace`).
  if (task.spec && task.branche && !task.done) {
    const rel = task.spec.replace(/\/+$/, '')
    const on = await branchPlace($, source, task, rel)
    const tree = on?.tree
    if (on && tree) {
      const found = await Promise.all(ficheDocNames(['spec.md', 'plan.md', 'maquettes.html']).map(async d => (on.changed(`${rel}/${d.name}`) && (await $.fs.stat(`${tree}/${rel}/${d.name}`).then(st => st.kind === 'file', () => false)) ? d : undefined)))
      for (const d of found) if (d) docs.push({ label: d.label, path: `${tree}/${rel}/${d.name}`, from: { branch: on.branch, tree } })
    } else if (on) {
      for (const d of ficheDocNames(on.names)) if (on.changed(`${rel}/${d.name}`)) docs.push({ label: d.label, path: `${rel}/${d.name}`, from: { branch: on.branch, ref: on.ref! } })
    }
  }
  if (task.spec) {
    const rel = task.spec.replace(/\/$/, '')
    // RM-897 : le projet d'abord, puis `documents`.
    const candidates = [base, ...(source.documents ?? [])].flatMap(folder => {
      const at = `${folder}/${rel}`
      return [['Spec', `${at}/spec.md`], ['Spec', at], ['Plan', `${at}/plan.md`], ['Maquettes', `${at}/maquettes.html`]] as const
    })
    // Lues ensemble (#387), gardées dans l'ordre : la première trouvée de chaque sorte.
    const isFile = await Promise.all(candidates.map(([, path]) => $.fs.stat(path).then(st => st.kind === 'file', () => false)))
    candidates.forEach(([label, path], i) => {
      if (isFile[i] && !docs.some(d => d.label === label)) docs.push({ label, path })
    })
    docs.sort((a, b) => ['Spec', 'Plan', 'Maquettes'].indexOf(a.label) - ['Spec', 'Plan', 'Maquettes'].indexOf(b.label))
  }
  ficheDocs = { key, at: now, docs }
  return docs
}

/** Les lots écrits dans la fiche de la tâche (#774) : lus seulement si la ligne a `lots:` et `fiche:`, relus au plus toutes les 30 s. */
const ficheLots = new Map<string, { at: number; lots: ReturnType<typeof parseLots> }>()

export async function readFicheLots($: EngineInterface, source: Source, task: Task, now: number) {
  if (!task.lots || !task.fiche) return undefined
  const key = `${source.root ?? source.dir}|${source.dir}|${task.fiche}`
  const kept = ficheLots.get(key)
  if (kept && now - kept.at < FOCUS_FACTS_MS) return kept.lots
  let lots: ReturnType<typeof parseLots>
  const own = pathCandidates(source, task.fiche)
  let mine = false
  for (const path of pathCandidates(source, task.fiche, 'read')) {
    // RM-897 : une fiche lue dans le projet l'emporte, avec ou sans lots.
    if (mine && !own.includes(path)) break
    // Hors du projet (chemin absolu, `..`, lien) : la fiche s'affiche sans ses lots (F345).
    const real = await realInside($, source, path, 'read')
    const text = real === undefined ? undefined : await $.fs.read(real).catch(() => undefined)
    if (text === undefined) continue
    mine ||= own.includes(path)
    lots = parseLots(text)
    if (lots) break
  }
  ficheLots.set(key, { at: now, lots })
  return lots
}

/** Une pièce jointe de la ligne (`pj:`, #204) : son nom, le chemin trouvé (absent : introuvable), son aperçu. */
export type Attachment = { name: string; written: string; kind: 'image' | 'pdf' | 'file'; path?: string; thumb?: string }

/** Une vignette (`THUMB`) est tirée à 2× par `sips`. */
const THUMB_PX = THUMB.width * 2
/** Au-delà, un `Svg` est refusé (131 072 caractères) : l'image garde sa ligne, sans aperçu. */
const THUMB_SVG_MAX = 120_000

/** Les pièces jointes (et les livrables, #234) de la tâche ouverte, relues au plus toutes les 30 s ; les aperçus, par fichier et date de modification. */
const attachmentsRead = new Map<'pj' | 'livrable', { key: string; at: number; list: Attachment[] }>()
const thumbs = new Map<string, string | null>()
/** Le dossier privé des vignettes, tiré une fois par `mktemp -d` (sous le `$TMPDIR` de l'utilisateur, mode 700). */
let thumbDir: Promise<string | undefined> | undefined

async function privateThumbDir($: EngineInterface): Promise<string | undefined> {
  thumbDir ??= $.process
    .run(['mktemp', '-d', '-t', 'roadmap-pj'], { timeoutMs: 5_000 })
    .then(ran => (ran.exitCode === 0 && ran.stdout.trim().startsWith('/') ? ran.stdout.trim() : undefined))
    .catch(() => undefined)
  const dir = await thumbDir
  // Un échec se retente au dessin suivant.
  if (dir === undefined) thumbDir = undefined
  return dir
}

export async function readAttachments($: EngineInterface, source: Source, task: Task, now: number, which: 'pj' | 'livrable' = 'pj'): Promise<Attachment[]> {
  const pj = task[which] ?? []
  if (pj.length === 0) return []
  const key = `${source.dir}|${task.key}|${pj.join(',')}`
  const kept = attachmentsRead.get(which)
  if (kept && kept.key === key && now - kept.at < FOCUS_FACTS_MS) return kept.list
  const list: Attachment[] = []
  for (const written of pj) {
    let found: { path: string; mtime: number } | undefined
    for (const path of pathCandidates(source, written, 'read')) {
      try {
        const st = await $.fs.stat(path)
        if (st.kind === 'file') {
          found = { path, mtime: st.mtimeMs }
          break
        }
      } catch {
        // absent ici : le candidat suivant
      }
    }
    const kind = attachmentKind(written)
    // Hors du projet (chemin absolu, `..`, lien) : la ligne reste, l'image ne se lit pas (F345).
    const real = found && kind === 'image' ? await realInside($, source, found.path, 'read') : undefined
    const thumb = found && real !== undefined ? await thumbOf($, real, found.mtime) : undefined
    list.push({ name: written.split('/').pop() || written, written, kind, ...(found ? { path: found.path } : {}), ...(thumb ? { thumb } : {}) })
  }
  attachmentsRead.set(which, { key, at: now, list })
  return list
}

/** La colonne des étiquettes d'en-tête du brouillon (« À », « Cc », « Cci », « PJ », #264), en cellules. */
export const DRAFT_LABEL_CELLS = 3

/**
 * Un chemin tel qu'écrit dans un fichier du projet (une pièce jointe, #264) : le premier candidat qui existe,
 * ouvert par `openFile`, qui contrôle le chemin réel (#349). Le chemin vient du texte d'un brouillon : ni absolu,
 * ni `~`, ni `..`, et d'une extension de document.
 */
export async function openWritten($: EngineInterface, source: Source, written: string, at: string): Promise<void> {
  const inside = !written.startsWith('/') && !written.startsWith('~') && !written.split(/[\\/]/).includes('..')
  if (!inside || !isDocumentPath(written)) return void (await setView($, () => ({ openNote: `Pas ouvert depuis l'aperçu : ${written}`, openAt: at })))
  for (const path of pathCandidates(source, written, 'read')) {
    try {
      await $.fs.stat(path)
    } catch {
      continue // absent ici : le suivant
    }
    return void (await openFile($, source, path, { at }))
  }
  const note = openRefusal('missing', written)
  await setView($, () => ({ openNote: note, openAt: at }))
}

/** Le brouillon que montre la fiche (#236) : le plus récent des livrables texte trouvés, son aperçu, ou trop gros pour être lu. */
type DraftRead = { path: string; name: string; mtime: number; preview?: DraftPreview; tooBig?: true }
/** L'aperçu lu, gardé par chemin et date de modification : un fichier inchangé ne se relit pas. */
let draftRead: { key: string; preview: DraftPreview } | undefined

/** Le dernier texte lu de chaque livrable, par chemin et date de modification : l'aperçu (#236) et la garde de l'envoi (#242) le partagent, un fichier inchangé ne se relit pas. */
const textRead = new Map<string, { mtime: number; text: string }>()

async function readText($: EngineInterface, path: string, mtime: number): Promise<string> {
  const kept = textRead.get(path)
  if (kept && kept.mtime === mtime) return kept.text
  const text = await $.fs.read(path)
  textRead.set(path, { mtime, text })
  return text
}

export async function readDraft($: EngineInterface, source: Source, list: readonly Attachment[]): Promise<DraftRead | undefined> {
  let best: { path: string; name: string; mtime: number; size: number } | undefined
  for (const a of list) {
    if (a.path === undefined || !isPreviewable(a.path)) continue
    try {
      // Relu à chaque dessin : la version que la session vient d'écrire est celle qu'on voit.
      const st = await $.fs.stat(a.path)
      if (st.kind === 'file' && (best === undefined || st.mtimeMs > best.mtime)) best = { path: a.path, name: a.name, mtime: st.mtimeMs, size: st.size }
    } catch {
      // effacé depuis : le suivant
    }
  }
  if (best === undefined) return undefined
  const head = { path: best.path, name: best.name, mtime: best.mtime }
  if (best.size > PREVIEW.bytes) return { ...head, tooBig: true }
  const key = `${best.path}|${best.mtime}`
  if (draftRead?.key !== key) {
    try {
      const real = await realInside($, source, best.path, 'read')
      if (real === undefined) return head
      draftRead = { key, preview: draftPreview(await readText($, real, best.mtime)) }
    } catch {
      return head
    }
  }
  return { ...head, preview: draftRead.preview }
}

/** Les documents de la page d'un sujet (RM-834) : un seul sujet gardé, 30 s ; le texte d'un fichier inchangé ne se relit pas (`readText`). */
let subjectRead: { key: string; at: number; docs: { written: string; path: string; text?: string }[] } | undefined

/** Ceux de `paths` qui existent, dans leur ordre, 40 au plus ; `text` pour les `shown` premiers qui se lisent. Hors du projet, un document garde sa rangée, sans lecture (F345). */
export async function readSubjectDocs($: EngineInterface, source: Source, paths: readonly string[], shown: number, now: number): Promise<{ written: string; path: string; text?: string }[]> {
  if (paths.length === 0) return []
  const key = `${source.dir}|${shown}|${paths.join(',')}`
  if (subjectRead && subjectRead.key === key && now - subjectRead.at < FOCUS_FACTS_MS) return subjectRead.docs
  const found = await Promise.all(
    paths.slice(0, 40).map(async written => {
      for (const path of pathCandidates(source, written, 'read')) {
        try {
          const st = await $.fs.stat(path)
          if (st.kind === 'file') return { written, path, mtime: st.mtimeMs, size: st.size }
        } catch {
          // absent ici : le candidat suivant
        }
      }
      return undefined
    }),
  )
  // Deux chemins écrits qui mènent au même fichier : une ligne.
  const files = found.filter((f, i): f is NonNullable<typeof f> => f !== undefined && found.findIndex(g => g?.path === f.path) === i)
  const docs = await Promise.all(
    files.map(async ({ written, path, mtime, size }, i) => {
      if (i >= shown || !isPreviewable(path) || size > PREVIEW.bytes) return { written, path }
      try {
        const real = await realInside($, source, path, 'read')
        return real === undefined ? { written, path } : { written, path, text: await readText($, real, mtime) }
      } catch {
        return { written, path }
      }
    }),
  )
  subjectRead = { key, at: now, docs }
  return docs
}

/** Les livrables de la tâche qui sont des communications pas encore parties (#242), tels qu'écrits sur la ligne. */
export async function unsentDeliverables($: EngineInterface, source: Source, task: Task): Promise<string[]> {
  const unsent: string[] = []
  for (const written of task.livrable ?? []) {
    let state: ReturnType<typeof commState> | undefined
    const path = await realMail($, source, written, 'read')
    if (path !== undefined) {
      try {
        const st = await $.fs.stat(path)
        const text = isPreviewable(path) && st.size <= PREVIEW.bytes ? await readText($, path, st.mtimeMs) : undefined
        state = commState(written, text, true)
      } catch {
        // disparu entre-temps : pas de preuve d'envoi
      }
    }
    if ((state ?? commState(written, undefined, false)) === 'unsent') unsent.push(written)
  }
  return unsent
}

/** Le filet du catch-up (RM-873) : la demande de chercher les emails pas partis, ou rien. Seuls ceux du projet. */
export async function catchUpContext($: EngineInterface): Promise<string | undefined> {
  const source = await sourceNow($)
  if (!source) return undefined
  const mails: { task: string; path: string }[] = []
  for (const task of await batchTasks($, source)) {
    if (task.done) continue
    for (const written of await unsentDeliverables($, source, task)) {
      if ((await realMail($, source, written)) !== undefined) mails.push({ task: task.id ? taskLabel(task.id, source.prefix) : 'une task sans numéro', path: written })
    }
  }
  const said = [catchUpText({ mails, boite: source.boite }), await asleepNote($, source)].filter(x => x !== undefined)
  return said.length > 0 ? said.join('\n\n') : undefined
}

/** Ce que la fiche dit d'une task dont une communication n'est pas partie (RM-873) : « Marquer faite » vaudra envoi. */
export async function unsentClose($: EngineInterface, source: Source, task: Task): Promise<string | undefined> {
  const unsent = await unsentDeliverables($, source, task).catch(() => [])
  return unsent.length > 0 ? sentByClickNote(unsent) : undefined
}

/** La note d'une clôture passée sans pouvoir vérifier sa PR (RM-551) : le projet a un dépôt, GitHub ne se lit pas. */
const UNREAD_PRS = 'PR illisibles sur GitHub, findings pas vérifiés'

/**
 * La garde des findings au panneau (RM-551) : `refusal` pour une tâche dont la PR cloud n'est pas relevée au registre
 * (`unreadPrOf`), `note` quand GitHub ne se lit pas alors que le projet a un dépôt. La trace du registre passe sans lire
 * GitHub, et une ligne du Mac qui a sa branche ne lit rien. Ne lève jamais.
 */
export async function unreadPrClose($: EngineInterface, source: Source, task: Task): Promise<{ refusal?: string; note?: string }> {
  try {
    if (task.id === undefined || (task.branche && task.lieu !== 'cloud')) return {}
    const ledger = await readOr($, findingsPath(source))
    if (ledgerTraces(ledger).has(task.id)) return {}
    const root = source.root ?? source.dir
    const depot = projectSettings(source).depot
    const [listed, prs, now] = await Promise.all([load($, files(source).open, 'ROADMAP.md'), readCloudPrs($, root, projectSettings(source)), $.clock.now()])
    const open = typeof listed === 'string' ? [task] : listed
    // #571 : l'index des sessions du Mac ne se lit que si une PR rattacherait la tâche.
    const held = !task.branche && cloudAdopted(open, prs, now).has(task.id) ? await macHeld($, source, now).catch(() => new Set<string>()) : new Set<string>()
    const hit = unreadPrOf({ task, open, ledger, prs, now, held })
    if (hit) {
      const command = `python3 "${$.plugin.root}/skills/maestro/scripts/findings.py" relever "${root}" --pr ${hit.pr === undefined ? '<n>' : prKey({ number: hit.pr, repo: hit.repo })}`
      return { refusal: unreadPrNote({ task: taskLabel(task.id, source.prefix), ...hit, command }) }
    }
    if (prs === undefined && (await cloudRepoOf($, root, depot))) return { note: UNREAD_PRS }
    return {}
  } catch {
    return {}
  }
}

/**
 * La garde de `closeTask` pour une coche confiée à Claude (`ecriture`, #164), qu'il ne voit pas : les findings
 * (`unreadPrClose`) ; la première tâche retenue de `tasks` refuse. Un email pas parti ne retient plus rien : le clic vaut
 * envoi, et la demande à Claude le dit (`sentByClick`, RM-873, qui remplace F329). Écrite par le panneau, rien ici : `closeTask` garde.
 */
async function claudeHeld($: EngineInterface, source: Source, tasks: readonly Task[]): Promise<{ refusal?: string; note?: string }> {
  let note: string | undefined
  for (const task of tasks) {
    if (checkRoute({ ecriture: source.ecriture, task, action: 'done' }).via !== 'claude') continue
    const held = await unreadPrClose($, source, task)
    if (held.refusal) return held
    note ??= held.note
  }
  return note ? { note } : {}
}

/** Les chemins de fichiers écrits dans les champs de la fiche (#234) et le fichier trouvé pour chacun, relus au plus toutes les 30 s. */
let linksRead: { key: string; at: number; found: Map<string, string> } | undefined

export async function readLinks($: EngineInterface, source: Source, texts: readonly (string | undefined)[], now: number): Promise<Map<string, string>> {
  const written = [...new Set(texts.flatMap(t => (t ? fileLinks(t) : [])).flatMap(x => ('path' in x ? [x.path] : [])))]
  if (written.length === 0) return new Map()
  const key = `${source.dir}|${written.join(',')}`
  if (linksRead && linksRead.key === key && now - linksRead.at < FOCUS_FACTS_MS) return linksRead.found
  const found = new Map<string, string>()
  // Chaque lien se cherche en même temps que les autres (#387) ; ses candidats, dans l'ordre.
  await Promise.all(
    written.map(async w => {
      for (const path of pathCandidates(source, w, 'read')) {
        try {
          if ((await $.fs.stat(path)).kind === 'file') {
            found.set(w, path)
            return
          }
        } catch {
          // absent ici : le candidat suivant
        }
      }
    }),
  )
  linksRead = { key, at: now, found }
  return found
}

/**
 * L'aperçu d'une image (#204) : `sips` (macOS) la réduit en JPEG dans un dossier privé tiré au hasard
 * (jamais un nom prévisible de `/tmp`, qu'un autre compte pourrait piéger d'un lien), lue en octets,
 * effacée, et posée dans un SVG. Sans `sips`, un échec ou un aperçu trop lourd : rien, retenu jusqu'à
 * ce que le fichier change.
 */
async function thumbOf($: EngineInterface, path: string, mtime: number): Promise<string | undefined> {
  const key = `${path}|${mtime}`
  if (thumbs.has(key)) return thumbs.get(key) ?? undefined
  let svg: string | null = null
  try {
    const dir = await privateThumbDir($)
    if (dir === undefined) return undefined
    const out = `${dir}/${hashLabel(key)}.jpg`
    const ran = await $.process.run(['sips', '-Z', String(THUMB_PX), '-s', 'format', 'jpeg', '-s', 'formatOptions', '70', path, '--out', out], { timeoutMs: 10_000 })
    if (ran.exitCode === 0) {
      const { base64 } = await $.fs.read(out, { as: 'bytes' })
      const drawn = thumbSvg(base64, THUMB.width, THUMB.height)
      if (drawn.length <= THUMB_SVG_MAX) svg = drawn
    }
    await $.process.run(['rm', '-f', out], { timeoutMs: 5_000 }).catch(() => undefined)
  } catch {
    // pas de sips (hors macOS), fichier illisible : pas d'aperçu
  }
  thumbs.set(key, svg)
  return svg ?? undefined
}

/**
 * La carte des étapes d'une session (#143, maquette C + A) : « #N · étape 2/6 · il y a 40 s », les
 * étapes (les faites repliées au-delà de trois), la question quand la session attend. Posée en
 * absolu sous la voie de l'arbre de Maestro qui la porte, seul endroit où elle vit (#145) : cachée,
 * elle paraît au survol de cette voie ; `pinned` la garde ouverte. Fond plein, mais un absolu se peint
 * sous ce qui le suit dans l'arbre : `drawPane` dessine l'en-tête en dernier. `actions` : ses boutons,
 * quand elle est épinglée. Rien au terminal sans `pinned`.
 */
function stepsCard(
  $: EngineInterface,
  e: RenderInput<'Pane'> | RenderInput<'UserMessage'>,
  palette: Palette,
  card: { key: string; id?: string; prefix?: string; status: ChildStatus; now: number; top?: number; pinned?: boolean; closed?: boolean; actions?: RenderElement },
): RenderElement | null {
  const view = stepsView(card.status.steps, { now: card.now, at: card.status.at, closed: card.closed === true })
  if (!view) return null
  const { Box, Text } = $.ui.resolve(e)
  const Svg = e.surface === 'terminal' ? undefined : $.ui.resolve(e).Svg
  if (!Svg && !card.pinned) return null
  const head = `${card.id ? `${taskLabel(card.id, card.prefix)} · ` : ''}${view.current ? `étape ${view.count}` : view.count} · ${view.age}`
  const question = card.status.question?.text
  return (
    // Sans clé : la Box à clé qui la porte (la voie) est la portée du survol.
    <Box
      position="absolute"
      top={card.top ?? 1}
      left={2}
      width={40}
      flexDirection="column"
      gap={SPACE.tight}
      paddingX={SPACE.indent}
      paddingY="xs"
      backgroundColor={palette.bg}
      borderStyle="round"
      borderColor={question ? palette.block : palette.border}
      // Épinglée, elle est déjà là : le survol n'a rien à montrer (le moteur refuse un survol qui ne révèle rien).
      display={card.pinned ? 'flex' : 'none'}
      {...(card.pinned ? {} : { hover: { display: 'flex' as const } })}
    >
      <Text size="caption" color={palette.text2}>{head}</Text>
      {view.rows.map((r, i) =>
        r.kind === 'folded' ? (
          <Text key={`${card.key}:${i}`} size="footnote" color={palette.text2}>{r.text}</Text>
        ) : (
          <Box key={`${card.key}:${i}`} flexDirection="row" alignItems="center" gap={SPACE.row}>
            {Svg ? (
              <Svg source={stepIcon(palette, r.status)} alt={STEP_WORDS[r.status]} width={SIZE.icon.md} height={SIZE.icon.md} />
            ) : (
              <Text size="footnote" color={palette.text2}>{STEP_MARKS[r.status]}</Text>
            )}
            <Text size="footnote" weight={r.status === 'now' ? 'semibold' : undefined} color={r.status === 'now' ? palette.text : palette.text2} wrap="truncate-end">
              {r.content}
            </Text>
          </Box>
        ),
      )}
      {question && <Text size="footnote" color={palette.blockOn} wrap="wrap">{question}</Text>}
      {card.pinned && card.actions}
    </Box>
  )
}

/** Ce que dit la marque d'une étape, et sa marque au terminal (#143). */
const STEP_WORDS: Record<StepSegment, string> = { done: 'faite', now: 'en cours', todo: 'à faire' }
const STEP_MARKS: Record<StepSegment, string> = { done: '✓', now: '›', todo: '○' }
/** Ce que dit l'icône de la bande d'état de la fiche (#199). */
export const BAND_MARK_WORDS: Record<NonNullable<ReturnType<typeof stateBand>['mark']>, string> = { person: 'attend ta réponse', spinner: 'en cours', merge: 'fusion', check: 'faite', bell: 'à relancer' }
