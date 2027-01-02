// L'enregistrement des hooks du plugin, seul (#646) : l'état et les aides sont dans socle.tsx, le dessin du panneau
// dans panneau.tsx. Une variable d'état de socle.tsx s'écrit par sa fonction `setX`.

import type { Register, RenderElement, ToolCallResult } from 'claude-code'
import type { LiveEntry } from '../types'
import { withReports } from './compte-rendu'
import { isCatchUp } from './envoi'
import { readWhen } from './frise'
import { SPACE } from './tokens'
import {
  CLOSED_KEY,
  closedKeys,
  drawWrittenMessage,
  keepClosed,
  splitWritten,
  withoutClosed,
  withoutNew,
  withoutUpdated,
  writtenCards,
} from './cartes'
import type { WrittenLine, WrittenWho } from './cartes'
import { withTargetTitle } from './titre'
import { secretInTree, secretShown, secretText, type Shown } from './secrets'
import { MAC_BASES, forgetOldTests, oldTestAfterWrite } from './vieux-tests'
import { cloudAgent, cloudAppend, cloudAsk, cloudEdit, cloudMessage, cloudSessionEnd, cloudSecrets, cloudSessionStart, cloudSkill, cloudStart, cloudStop, hiddenRow, cloudSubmit, cloudToolCall, cloudTurnComplete, cloudTurnStart } from './cloud'
import { afterForm, archiveHeld, beforeBox, beforeForm, heldAsk, openQuestionTurn, personSpoke, relayAnswer, relayedNews, waitingForMaestro } from './question'
import { cardTargetOf, cloudOffRefusal, DISMISS_TASK_TOOL } from './depart'
import { endOfTurnWithOutputs, trackWrites } from './rattache'
import { cloudMailTarget, cloudMailText, heldByMode } from './courrier'
import { startedAtCall } from './prise-cloud'
import {
  PREFS_START_KEY,
  prefsHash,
  prefsStartMemoAfter,
  readPrefsStartMemo,
  resumePrefsLine,
  startPrefsKind,
  startSessionId,
} from './reprise'
import { awaitedQuestion } from './sommeil'
import { isWordsRefusal, wordsHeldText } from './tour-accepte'
import { cardAsked, cardAskedText, launchAsked, launchAskedText, launchNewAsked, launchNewText, launchRefused, launchRefusedText, launchTakenBack, placeAsked, whichCardText } from './depart-seul'
import { bindPrRefusal } from './epingle'
import { endTyping, keepTyping, noteTyped } from './frappe'
import { gardienDeliveryNote, gardienDeliveryShort, isGardienSession, mergeClosingNote, mergeClosingShort } from './gardien'
import { CONTROL_PANE, drawControl, openControl, redrawControl } from './controle'
import { MISSING_OPTIONS_KEY, SETTINGS_PANE, cloudAllowedNow, drawSettings, openSettings, redrawSettings, rememberLoadedOptions, watchSettings } from './reglages'
import {
  declaredAccount,
  briefTaskOf,
  LEGACY_COMMANDS,
  ROADMAP_COMMAND_DESCRIPTION,
  openingBrand,
  isQuietLine,
  proposeTaskText,
  type FormTrail,
  formCheck,
  formTrailAfter,
  responseTexts,
  freshFormTrail,
  reviewLinkText,
  rulesAfterStart,
  type RulesStart,
  onceBlocks,
  sessionPrefsShortReminder,
  fixedRulesLine,
  variantRulesText,
  crossProjectText,
  PANEL_SKILL,
  pinnedPaneToast,
  refusesPaneClose,
  SETTINGS_SKILL,
  isMockupCall,
  mockupApproval,
  formAnswered,
  formApproval,
  MOCKUP_TOOLS,
  othersArchiveAsk,
  othersArchiveRefusal,
  heavyTest,
  timingAsk,
  timingBash,
  timingTurnEnd,
  timingTurnStart,
  maestroCall,
  whyCall,
  archiveCall,
  maestroExecAction,
  hashLabel,
  ownLaunch,
  clip,
  splitNames,
  setDateFormat,
  Person,
  writesRoadmap,
  sessionTitleId,
  releaseTurnId,
  cardNotProposed,
  remoteHeldText,
  roadmapAxes,
  todayOf,
  cloudSessionLinkOf,
  cloudCardKeepsModel,
  zoneFault,
  zoneRedraw,
  zoneReady,
  noteHeldFocus,
  retireActedFocus,
  focusBase,
  retirePressedFocus,
  retireFocusKeys,
  retireHeldFocus,
  sessionPrefsText,
  sessionPrefsReminder,
  simpleModelReminder,
  sourceFirstReminder,
  voiceCallReminder,
  voiceTalkSaid,
  optimizationTableReminder,
  blockingPlanReminder,
  taskWork,
  readsSource,
  maestroPrefsReminder,
  rulesPlan,
  shortRules,
  onceChildAlert,
  onceClock,
  onceWake,
  openListBox,
  openListRefusal,
  typedOrigin,
  wakeTurn,
  sideSessionsTurn,
  prefsChangeText,
  contextShrank,
  contextUseOf,
  deferredReminder,
  deliveryReminder,
  isAutoModeRefusal,
  AUTO_BLOCKED,
  shellsAfterNotice,
  childWake,
  withWake,
  applyPlan,
  boxSteps,
  boxAsked,
  questionNote,
  reportQuestions,
  reportRefusal,
  reportReminder,
  closedByTasksWrite,
  awaitsPerson,
  person,
  runsCode,
  taskLabel,
  localOffNewsGaps,
} from './parse'
import { isMother, releaseAwaited, tasksAwaited } from './parse'
import type { Task, ChildWake } from './parse'
import {
  endTri,
  ARCHIVE_SESSION_TOOL,
  ASK_TOOL,
  BAR_HIT,
  FRISE_HIT,
  DONE_SEGMENT,
  DONUT_HIT,
  GET_SESSION_TOOL,
  LINE_CAP_MIN,
  LIST_SESSIONS_TOOL,
  PANE,
  PANE_DEADLINE_MS,
  PANE_MAX_KB,
  PANE_TARGET_KB,
  lighterCap,
  PERF_BENCH_KEY,
  PRESS,
  START_SESSION_TOOL,
  cardStartRefusal,
  TICK_MS,
  UPDATE_PLAN_TOOL,
  VISUALIZE_README,
  VISUALIZE_WIDGET,
  WRAP_UP_TOOL,
  archiveText,
  autoModeRefusal,
  awaitYes,
  backgroundShells,
  bandAsked,
  boxText,
  brandData,
  brandTree,
  capture,
  childAlertContext,
  noteSentTo,
  lotsOver,
  pinAsk,
  archiveOrdered,
  setArchiveOrdered,
  orderedArchive,
  unpinForArchive,
  gardienRelayNote,
  setPinned,
  unpinLateGardien,
  unpinLotsSession,
  repinAfterRefusal,
  noteGardienClosed,
  stayAsk,
  classicSkips,
  clientCard,
  clockOrDate,
  clockTicks,
  closeReopenAsk,
  closeTurnWindow,
  closingTurn,
  cloudCardOf,
  cloudRead,
  compactFromBand,
  compactPastThreshold,
  controlDeps,
  delegation,
  delivered,
  deliveredBy,
  doseLaunch,
  dropPendingClouds,
  ensurePane,
  focusHeld,
  settingsFocusHeld,
  forceBar,
  forgetGit,
  forgetGiven,
  onceGiven,
  forgetBlocks,
  forgetSessionReads,
  elsewhereRefusal,
  forwardProposal,
  freshReport,
  fromAgent,
  gardienCardNote,
  gardienHere,
  isGardienHere,
  gardienTold,
  gesture,
  ghostPressKeys,
  gitHead,
  gitState,
  guardBash,
  mergeHoldGuard,
  handWarned,
  handWriteNote,
  holdUnlaunched,
  inCloud,
  inFlight,
  inQueue,
  joined,
  judgeRecos,
  keepFindings,
  keepGestures,
  keepPersonNote,
  knownAxes,
  knownSource,
  lastListRows,
  launchAsk,
  launchPending,
  launchRefusal,
  launchTurn,
  launchWithMode,
  listCall,
  listDenied,
  listDeniedTick,
  listReadTick,
  liveMemo,
  loadSessionVersion,
  maestroActionText,
  barTree,
  markBarSeen,
  readBar,
  setVerified,
  maestroExec,
  maestroHere,
  maestroIntroText,
  maestroText,
  maestrosMemo,
  markMaestro,
  markOwnRunning,
  matchSessions,
  missingSearch,
  missionCardOf,
  withLotsRule,
  withTaskFreshBackground,
  nameMaestro,
  noteBox,
  noteChild,
  noteClassicSkip,
  noteCodeEdit,
  noteFocus,
  noteMockupDrawn,
  noteNativeCard,
  pendingCardCount,
  waitingCards,
  proposalBarred,
  cardGone,
  unwatchWithdrawn,
  cardsStarted,
  notePaneDraw,
  notePerf,
  notePress,
  noteScroll,
  noteSkill,
  markCapture,
  noteTiming,
  noteWelcomeCard,
  noticeTurn,
  onTick,
  paneDrawn,
  openCommand,
  openHttpsUrl,
  openLineAsk,
  proposalAsk,
  resetProposalTurn,
  noteScheduled,
  openPane,
  openSession,
  openTaskFiche,
  openTurnWindow,
  ownMode,
  ownParent,
  ownRunningEvent,
  ownSession,
  ownSteps,
  paletteOf,
  tinted,
  paneCache,
  paneData,
  paneFailure,
  paneLineCap,
  paneRetryArmed,
  paneRetryMs,
  paneStage,
  parentIsMaestro,
  parsedFiles,
  pendingAsk,
  pendingClouds,
  pendingReminder,
  perfBench,
  perfCached,
  perfFlush,
  perfFlushNow,
  perfLoaded,
  perfRowsBuilt,
  pollGen,
  pollStartedTick,
  pollTick,
  polling,
  pressAxis,
  pressDone,
  pressWhen,
  pressHandlers,
  purgeChildNotes,
  questionsPath,
  queuePids,
  queueSeen,
  queueWanted,
  readContextSeenAtom,
  readLiveVersionAtom,
  readOr,
  readPendingAsksAtom,
  readPrefsGivenAtom,
  readRetryAtom,
  readRulesGivenAtom,
  readSessionPrefs,
  readStampAtom,
  readThemeStampAtom,
  readTitlesVersionAtom,
  readVisibility,
  readWelcomeGridAtom,
  readZoneGenAtom,
  receiveBox,
  receiveFindings,
  registerProject,
  receivePersonNotes,
  receiveProposals,
  recoCardRefusal,
  refreshFlushed,
  releaseTurn,
  reminderCarried,
  reportTurn,
  rereadBandContext,
  reserveCard,
  roadmapCommand,
  roadmapNow,
  rollDayStepsOnStart,
  runningBySession,
  saveChanges,
  noteThread,
  saveEndFiche,
  noteAwaitsPerson,
  noteResumePoint,
  savePitches,
  saveWhys,
  sendCrossProject,
  tellOwnProject,
  sendLaunch,
  sendWake,
  noteLostMail,
  cloudMailRoute,
  SEND_MESSAGE_TOOL,
  sessionDeadline,
  sessionPrefsBlock,
  sessionPrefsShortBlock,
  sessionPrefsStartBlock,
  mockupRuleOnce,
  setAutoModeRefusal,
  setBackgroundShells,
  setBandAsked,
  setClassicSkips,
  setClockTicks,
  setClosingTurn,
  setCloudRead,
  setDelegation,
  setDelivered,
  setGardienTold,
  setHandWarned,
  setKnownSource,
  setLastListRows,
  setLaunchPending,
  setLaunchTurn,
  setSourceTurn,
  setVoiceSaid,
  sourceTurn,
  voiceSaid,
  setListCall,
  setListDenied,
  setListDeniedTick,
  setListReadTick,
  setLiveMemo,
  setMaestroExec,
  setMaestrosMemo,
  setMissingSearch,
  setNoticeTurn,
  setOwnRunningEvent,
  retryOwnSession,
  keepMaestroSelf,
  setOwnSession,
  setOwnSteps,
  setPaneCache,
  setPaneLineCap,
  setPaneRetryArmed,
  setPaneRetryMs,
  setPaneStage,
  setPendingReminder,
  setPerfBench,
  setPerfCached,
  setPerfFlush,
  setPerfFlushNow,
  setPerfLoaded,
  setPollGen,
  setPollStartedTick,
  setPollTick,
  setPolling,
  setQueuePids,
  setQueueSeen,
  setQueueWanted,
  setRefreshFlushed,
  setReleaseTurn,
  setReminderCarried,
  setReportTurn,
  setSessionDeadline,
  setSettings,
  setSkillPrompted,
  setSourceTitle,
  setStopTurn,
  setSubmitOpened,
  setTaskSourceMemo,
  setTimingAsked,
  setTitlesMemo,
  setToldMaestro,
  setTurnText,
  setTurnThought,
  addTurnThought,
  cadrageGate,
  noteCadrageBrief,
  noteCadrageReply,
  setView,
  setWakeBox,
  setWakeRefused,
  settings,
  settingsProject,
  settlePersonNotes,
  settleQueued,
  shownTitle,
  skillPaneNote,
  catchUpContext,
  joinCapture,
  noteSaid,
  skillPrompted,
  sourceNow,
  sourceTitle,
  startCapture,
  stepList,
  notePrintRun,
  stopTurn,
  storeGet,
  storeSet,
  submitOpened,
  summarize,
  sweepAfterArchive,
  sweepBranches,
  takeMissionOnCard,
  takeStartedLines,
  taskSourceMemo,
  noteRefusal,
  tellMaestro,
  deliveredForMaestro,
  testAfterRelease,
  testSessionText,
  tick,
  timingAsked,
  timingNow,
  titlesMemo,
  toldMaestro,
  trackedSession,
  turnReport,
  turnText,
  typedFields,
  typedRelease,
  moveUnclicked,
  noteLaunchMessage,
  noteLaunchTurnEnd,
  readRemoteFacts,
  selfBriefCard,
  selfLaunch,
  selfLaunchModel,
  closeAskedLaunch,
  grantNewLaunch,
  launchBarred,
  launchStopped,
  launchStops,
  lineTexts,
  noteAskedLaunch,
  noteNewLaunch,
  openAskedLaunch,
  closeSelfLaunch,
  unsentAsk,
  updateBandContextAtom,
  updateContextSeenAtom,
  updateFindingsGivenAtom,
  updateMaestroAxisAtom,
  updatePendingAsksAtom,
  updatePrefsGivenAtom,
  updateRetryAtom,
  updateRulesGivenAtom,
  updateThemeStampAtom,
  wake,
  wakeBox,
  wakeRefused,
  watchCloudCard,
  weighTree,
  welcomeOf,
  whyText,
  withTaskCloudLaunch,
  withTree,
  withinMs,
  withoutQuestion,
  archiveClosedSessions,
  lookForAgents,
  writePerf,
  written,
  yesNote,
  zones,
  boxNotes,
  mergedByMe,
  setMergedByMe,
  reportPosted,
  noteTurnRead,
  openReports,
  turnReports,
} from './socle'
import type { StoreValue } from './socle'
import { withoutCode } from './socle'
import { drawPane, lighterDrawOf } from './panneau'

/** #617 : l'outil qui lie une PR à la session ; le gardien n'en lie aucune. */
const BIND_PR_TOOL = 'mcp__ccd_pr__bind_pr'

// #756, RM-838 : ce que le garde du formulaire retient, depuis le dernier formulaire et dans le tour.
let formTrail: FormTrail = freshFormTrail()
/** RM-873 : la liste du catch-up déjà donnée depuis le dernier message tapé (le message ou l'outil Skill, jamais les deux). */
let catchUpGiven = false

/** RM-740 : le refus d'un appel qui afficherait un secret, au Mac ; sauf dans un projet déclaré sans code. */
function secretRefusal(e: Shown): string | undefined {
  const file = secretShown(e)
  return file === undefined || withoutCode() ? undefined : secretText(file)
}

export const register: Register = (on, options) => {
  setCloudRead(undefined)
  // Les valeurs des options de ce chargement : le volet Réglages s'en sert quand /config n'en liste aucune (#356).
  rememberLoadedOptions(options as Readonly<Record<string, unknown>>)
  // Un chargement neuf relit tout : les données gardées en mémoire viennent du chargement d'avant.
  setPaneCache(undefined)
  parsedFiles.clear()
  setKnownSource(undefined)
  setTaskSourceMemo(undefined)
  setMissingSearch(undefined)
  setSourceTitle(undefined)
  // La session et le droit de lister les sessions se relisent aussi (un refus de la liste ne survit pas).
  setOwnSession(null)
  setGardienTold(false)
  setBandAsked(undefined)
  setListDenied(false)
  setLastListRows([])
  setListCall(undefined)
  setSessionDeadline(undefined)
  setPaneRetryMs(0)
  setPaneRetryArmed(false)
  setListReadTick(-1)
  setTitlesMemo(undefined)
  setLiveMemo(undefined)
  setMaestrosMemo(undefined)
  setListDeniedTick(0)
  setOwnRunningEvent(undefined)
  setPollTick(0)
  setPolling(false)
  setClockTicks(0)
  setPollStartedTick(0)
  setPollGen(pollGen + 1)
  setQueuePids({ key: '', at: 0 })
  setQueueSeen('')
  setQueueWanted(false)
  setRefreshFlushed(0)
  setAutoModeRefusal(undefined)
  setSettings({
    me: typeof options.me === 'string' ? splitNames(options.me) : [],
    autoOpen: typeof options.autoOpen === 'boolean' ? options.autoOpen : true,
    titleModel: typeof options.titleModel === 'string' && options.titleModel !== '' ? options.titleModel : 'sonnet',
    capture: typeof options.capture === 'boolean' ? options.capture : true,
    theme: typeof options.theme === 'string' && options.theme !== '' ? options.theme : 'auto',
    launchEffort: typeof options.launchEffort === 'string' && options.launchEffort !== '' ? options.launchEffort : 'high',
    launchModel: typeof options.launchModel === 'string' && options.launchModel !== '' ? options.launchModel : 'opus',
    codeModel: typeof options.codeModel === 'string' && options.codeModel !== '' ? options.codeModel : 'sonnet',
    launchBypass: options.launchBypass === true,
    pruneBranches: typeof options.pruneBranches === 'boolean' ? options.pruneBranches : true,
    launchQueue: typeof options.launchQueue === 'boolean' ? options.launchQueue : true,
    projectSessions: typeof options.projectSessions === 'string' && options.projectSessions !== '' ? options.projectSessions : '3',
    macSessions: typeof options.macSessions === 'string' && options.macSessions !== '' ? options.macSessions : '12',
    testSlots: typeof options.testSlots === 'string' && options.testSlots !== '' ? options.testSlots : '1',
    idleMinutes: typeof options.idleMinutes === 'string' && options.idleMinutes !== '' ? options.idleMinutes : '10',
    queueAlertMinutes: typeof options.queueAlertMinutes === 'string' && options.queueAlertMinutes !== '' ? options.queueAlertMinutes : '30',
    autoCompact: typeof options.autoCompact === 'boolean' ? options.autoCompact : true,
    compactAt: typeof options.compactAt === 'string' && options.compactAt !== '' ? options.compactAt : '350',
    compactAtLead: typeof options.compactAtLead === 'string' && options.compactAtLead !== '' ? options.compactAtLead : '250',
    axisPill: typeof options.axisPill === 'boolean' ? options.axisPill : false,
    priorities: options.priorities === true,
    dateFormat: options.dateFormat === 'fr' ? 'fr' : 'us',
    account: declaredAccount(options.account, options.classicHooks) ?? 'auto',
  })
  setClassicSkips({ skipped: 0, stopSeen: false, asked: false })
  setDateFormat(settings.dateFormat)

  // Le thème de Claude Code a changé : le panneau se redessine dans l'autre palette.
  on('config.set', { key: 'theme' }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    await updateThemeStampAtom($, v => v + 1)
    return result
  })

  // Le repos (#348) : une arrivée réveille la session ; un départ qui ne laisse aucune surface la met au repos.
  // La sonde de visibilité (#337), qui les notait au store, est coupée (#518).
  on('session.attach', async ($, e, next) => {
    if (await inCloud($)) return next(e)
    wake($)
    endTyping(typedFields)
    return next(e)
  })
  on('session.detach', async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (e.reason !== 'end') void readVisibility($)
    else perfFlushNow?.()
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    if (await inCloud($)) return cloudStart($, e, next)
    await notePrintRun($, e)
    // Les relevés de mesure ne partent au store qu'au banc (`perf-banc` au store, #518, #805), une demi-seconde
    // après chaque dessin : l'écriture relit d'abord le store, pour garder les relevés des autres sessions. Une seule
    // minuterie à la fois, d'une demi-seconde (une par dessin s'armait, PR 112). Hors banc, ils restent en mémoire :
    // une fois par minute, ils faisaient encore 14 des 33 réécritures du store entier en 120 s (#805).
    const bench = await storeGet($, PERF_BENCH_KEY).then(v => v === true, () => false)
    setPerfBench(bench)
    let armed = false
    setPerfFlush(() => {
      if (!bench || armed) return
      armed = true
      $.clock.after(500, () => {
        armed = false
        writePerf($)
      })
    })
    setPerfFlushNow(() => writePerf($))
    // La version de ce module, avant qu'une synchro de l'app ne réécrive son plugin.json (#138).
    void loadSessionVersion($).catch(() => undefined)
    // #378 : tout passe par /roadmap et son argument (settings, control, bar, help) ; les anciens noms restent,
    // marqués anciens. Réglages et « Ordinateur » valent dans tout projet, roadmap ou non.
    await $.command.register({ name: 'roadmap', description: ROADMAP_COMMAND_DESCRIPTION })
    for (const c of LEGACY_COMMANDS) await $.command.register({ name: c.name, description: c.description })
    // Un rechargement (une option changée dans le volet, une mise à jour) garde le volet dessiné avec
    // les boutons de l'ancien module : il se redessine, comme le panneau plus bas.
    let settingsOpen = false
    let paneOpen = false
    try {
      const panes = await $.ui.panes()
      settingsOpen = panes.some(p => p.id === SETTINGS_PANE)
      paneOpen = panes.some(p => p.id === PANE)
      if (settingsOpen) {
        await redrawSettings($)
        await watchSettings($)
      }
      if (panes.some(p => p.id === CONTROL_PANE)) await redrawControl($)
    } catch {
      // liste des volets indisponible : le volet se redessinera au prochain clic
    }
    const source = await sourceNow($)
    if (source) {
      // Le panneau toujours ouvert (#117) s'ouvre s'il manque, rechargement compris (une option allumée
      // dans le volet Réglages doit se voir) ; déjà là, il reste tel quel, le volet Réglages devant.
      if (settings.autoOpen && !paneOpen) void openPane($, source)
      $.clock.every(TICK_MS, () => onTick($))
      // #683 : le projet s'inscrit dans l'annuaire, sans retenir le démarrage.
      void registerProject($, source)
      void summarize($, source)
      void judgeRecos($, source)
      void matchSessions($, source)
      // #277 : les étapes de journée passées avancent, une fois par jour, sans retenir le démarrage.
      void rollDayStepsOnStart($, source).catch(() => undefined)
      // #313 : le filet du ménage des branches, au plus toutes les 10 minutes, sans retenir le démarrage.
      void sweepBranches($, source, 'start').then(note => {
        if (note) $.ui.toast(note)
      })
      await startCapture($, source)
      // Un rechargement du module (mise à jour, mod en développement) garde le panneau dessiné, avec
      // les boutons de l'ancien module : leurs clics tombaient dans le vide (« ui_press not handled »,
      // 2026-10-22) jusqu'au prochain redessin. On redessine tout de suite.
      await updateThemeStampAtom($, v => v + 1)
    }

    return next(e)
  })

  // Réglages de session : ceux du projet de la session (#102), injectés comme contexte additionnel au
  // démarrage (startup, resume, clear, compact), dans tout projet, roadmap ou non. Une panne de lecture ne bloque jamais le démarrage.
  // Sous sec-default (compte Team ou Enterprise, #116), ce hook est sauté : le premier message les porte.
  // En Compte Team / Enterprise (#219, #223), il n'est pas enregistré, et l'app n'a plus de saut à dire.
  if (settings.account !== 'team') {
    on('classic.SessionStart', async ($, e, next) => {
      if (await inCloud($)) return cloudSessionStart($, e, next)
      const result = await next(e)
      const block = await sessionPrefsBlock($)
      // #663 : une reprise recharge le fil, qui porte déjà le bloc ; une ligne courte, ou ses lignes changées.
      // #665 : une compaction, dont le résumé ne garde pas les réglages fidèlement : le bloc court, une ligne par réglage.
      const source = (e as { source?: string }).source
      const id = startSessionId(e)
      // RM-879 : le bloc du démarrage porte les règles fixes une seule fois ; le message suivant ne les redit pas.
      const start = block === undefined ? undefined : ((await sessionPrefsStartBlock($)) ?? block)
      let text = start
      let after: RulesStart = 'bloc'
      if (block !== undefined) {
        try {
          const given = await readPrefsGivenAtom($).catch(() => '')
          const memo = id === undefined ? {} : readPrefsStartMemo(await storeGet($, PREFS_START_KEY))
          const kind = startPrefsKind({ source, block, given, stored: id === undefined ? undefined : memo[id]?.h })
          if (kind === 'short') text = resumePrefsLine()
          else if (kind === 'change') text = prefsChangeText(given, block)
          else if (kind === 'compact') text = (await sessionPrefsShortBlock($)) ?? block
          if (kind !== 'full') after = 'bref'
          if (id !== undefined) await storeSet($, PREFS_START_KEY, prefsStartMemoAfter(memo, id, prefsHash(block), await $.clock.now().catch(() => Date.now())))
        } catch {
          // store illisible : le bloc entier, comme avant
        }
      }
      try {
        await updatePrefsGivenAtom($, () => block ?? '')
        await updateRulesGivenAtom($, () => (block === undefined ? '' : rulesAfterStart(after)))
        await updateFindingsGivenAtom($, () => '')
        await forgetBlocks($)
      } catch {
        // état de session illisible : le premier message les redonnera aussi
      }
      return text === undefined ? result : { ...result, additionalContext: [...(result.additionalContext ?? []), text] }
    })
  }

  // /clear ou compaction : le démarrage classique qui suit redonne les réglages, sinon le message suivant
  // (sec-default saute la compaction, #116). Le contexte mesuré repart de zéro (#119).
  on('session.end', async ($, e, next) => {
    if (await inCloud($)) return cloudSessionEnd($, e, next)
    await endTri($).catch(() => undefined)
    if (e.reason === 'clear') {
      forgetOldTests()
      await forgetGiven($)
      await updateContextSeenAtom($, () => 0)
    }
    return next(e)
  })
  if (settings.account !== 'team') {
    on('session.compact', async ($, e, next) => {
      if (await inCloud($)) return next(e)
      // `precompute` n'installe rien, et la compaction d'un agent laisse la conversation principale.
      if (e.trigger !== 'precompute' && e.agentId === undefined) {
        await forgetGiven($)
        await updateContextSeenAtom($, () => 0)
        // #491 : la conversation compactée, le contexte que lit la barre se relit, sans attendre la fin d'un tour.
        const result = await next(e)
        await rereadBandContext($)
        return result
      }
      return next(e)
    })
  }

  // Le contexte à la fin de chaque tour (#157) : la barre de Maestro le lit, et une
  // session lancée par Maestro l'écrit dans sa note, à côté de ses étapes, sans en changer l'heure.
  on('session.measure', async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    const use = contextUseOf(e.context)
    try {
      await updateBandContextAtom($, () => use ?? null)
    } catch {
      // état illisible : la barre relit le contexte à son dessin
    }
    if (use) {
      void noteChild(
        $,
        prev => (prev.at === 0 || (prev.context?.tokens === use.tokens && prev.context.window === use.window) ? prev : { ...prev, context: use }),
        { keepAt: true },
      )
    }
    return result
  })

  // Le rappel du mode ADHD, à chaque message : la consigne du démarrage s'efface au fil de la session.
  // « Maestro » en tête du message : le panneau s'ouvre et Claude reçoit l'état d'avancement.
  // Par prompt.submit, que sec-default laisse aux plugins installés (#116), le contexte joint à la descente.
  on('prompt.submit', async ($, e, next) => {
    if (await inCloud($)) return cloudSubmit($, noteCadrageBrief(e), next)
    // #710 : le brief de tâche se note sur l'événement d'origine, avant toute réécriture du texte.
    noteCadrageBrief(e)
    closeSelfLaunch()
    const takenBack = launchTakenBack(e.text, (e.origin as { kind?: string } | undefined)?.kind, pendingCardCount())
    const refused = takenBack ? launchRefused(e.text) : { ids: [], all: false }
    const askedAt = closeAskedLaunch(takenBack, refused)
    // #522 : un message est un geste : la minuterie lente reprend son pas de 3 s.
    gesture($)
    // La fenêtre de tour s'ouvre avec le message (#523) ; le turn.start qui suit ne la rouvre pas.
    openTurnWindow()
    setSubmitOpened(true)
    // Le panneau toujours ouvert (#117) : le message de la personne rouvre le panneau qui manque ou attend.
    // Un seul hook prompt.submit par module (le moteur refuse le second) : l'appel vit ici.
    await ensurePane($)
    // #347 : le retour d'une tâche de fond relance la session ; ses commandes citées sont finies.
    if ((e.origin as { kind?: string } | undefined)?.kind === 'task-notification' || (typeof e.text === 'string' && e.text.includes('<task-notification>'))) {
      setBackgroundShells(shellsAfterNotice(backgroundShells, e.text ?? ''))
      setNoticeTurn(true)
    }
    // #510 (C4) : le message de départ d'une carte cloud prend sa ligne.
    if (typeof e.text === 'string' && e.text.includes('started your suggested background task')) {
      cardsStarted(e.text)
      await takeStartedLines($, e.text).catch(() => undefined)
    }
    // F339 : rouverte par ce message, la session n'a peut-être pas pu lire sa fiche au chargement.
    await retryOwnSession($)
    const texts: string[] = []
    // Une compaction que sec-default cache à session.compact (#119) : le contexte a fondu depuis le
    // message précédent, et les réglages complets sont à redonner ; avant l'heure, qui revient alors entière (#676).
    try {
      const tokens = (await $.session.usage()).context.tokens
      if (contextShrank(await readContextSeenAtom($), tokens)) await forgetGiven($)
      await updateContextSeenAtom($, () => tokens ?? 0)
    } catch {
      // contexte non mesuré : les réglages suivent la seule règle du démarrage
    }
    // L'heure locale du Mac à chaque message, projet à roadmap ou non (#331) : « hier » se mesure contre elle ;
    // sa règle de lecture une fois, puis une ligne (#676).
    try {
      const now = await $.clock.now()
      texts.push(await onceGiven($, raw => onceClock(raw, now)))
    } catch {
      // horloge illisible : le message passe sans l'heure
    }
    // Le lancement du panneau, envoyé par ce plugin : une ligne à montrer, le brief en contexte (#140).
    const launch = ownLaunch(e.text, e.origin as typeof e.origin | undefined)
    if (launch) {
      texts.push(launch.context)
      setLaunchPending(true)
    }
    // #382 : le mot tapé par la personne chez Maestro débloque l'entrée retenue par Remote Control (le tour est le sien, l'app accepte `user_asked`).
    let typed = false
    try {
      const origin = (e.origin as { kind?: string } | undefined)?.kind
      typed = typeof e.text === 'string' && typedOrigin(origin) && !launch && !wakeTurn(e.text) && !e.text.includes('<task-notification>')
      // RM-873 : le filet du catch-up, une fois par message, par lui ou par la skill qu'il lance.
      if (typed) {
        // RM-873, lot E : la task nommée, ou celle de la session, se réveille.
        await noteSaid($, e.text!).catch(() => undefined)
        catchUpGiven = false
        if (isCatchUp({ text: e.text })) {
          const net = await catchUpContext($).catch(() => undefined)
          if (net !== undefined) texts.push(net)
          catchUpGiven = net !== undefined
        }
      }
      // Pas de `maestroHere` (un get_session à chaque message) : seule une entrée retenue de ce Maestro, lue au store, fait partir.
      // F338 : l'app ne laisse lancer que dans certains tours ; ce message dit si celui-ci en est un.
      const ended = sideSessionsTurn(e.text ?? '')
      const open = noteLaunchMessage(typed ? 'typed' : ended ? 'wake' : 'other')
      if (typed || (ended && open === true && !(await readRemoteFacts($, await $.clock.now())).remote)) {
        if (!refused.all) await moveUnclicked($, e.text ?? '').catch(() => undefined)
        const released = await typedRelease($, refused.all, !typed)
        if (released !== undefined) texts.push(released)
      }
    } catch {
      // file illisible : le message passe sans le départ
    }
    // RM-411, lot D : l'image collée après « + Capture » rejoint sa task ; ses octets ne se lisent que pendant ce message.
    try {
      const joined = typed ? await joinCapture($, e as { text?: string; attachments?: readonly { type: string; id?: string }[] }) : undefined
      if (joined !== undefined) texts.push(joined)
    } catch {
      // image illisible : le message passe, la case attend encore
    }
    // #366 : dans une session « Tester #N · X.Y.Z », chaque message de la personne reçoit la consigne de relais.
    try {
      const test = await testSessionText($)
      if (test) texts.push(test)
    } catch {
      // fiche ou liste illisible : le message passe sans la consigne
    }
    // Le rappel de fin de tour laissé par le tour précédent (#140, RM-906).
    if (pendingReminder !== undefined) {
      texts.push(deferredReminder(pendingReminder))
      setPendingReminder(undefined)
      setReminderCarried(true)
    }
    // Réglages en entier si aucun démarrage ne les a donnés, sinon leurs seules lignes changées (#119, #654) ;
    // puis le rappel ADHD. Maestro tel que lu ici : les findings ne relisent pas la fiche (#531).
    let maestroSeen = false
    let rulesFull = false
    let wakeSeen = false
    try {
      const current = await readSessionPrefs($)
      const block = sessionPrefsText(current.prefs, current.error, current.project, current.design, current.roadmap, false, current.travail)
      const given = await readPrefsGivenAtom($)
      // RM-910 : le bloc donné entier dans ce message porte déjà la ligne des outils.
      const whole = given === ''
      if (block !== given) {
        texts.push(given === '' ? block : prefsChangeText(given, block))
        await updatePrefsGivenAtom($, () => block)
      }
      // Chez Maestro (#133) : au réveil, son rappel ; aux tours de la personne, l'en-tête stable.
      const maestro = await maestroHere($)
      maestroSeen = maestro
      if (maestro) await keepMaestroSelf($)
      const wake = maestro && wakeTurn(e.text)
      wakeSeen = wake
      if (wake) {
        const pending = await readPendingAsksAtom($)
        texts.push(await onceGiven($, raw => onceWake(raw, pending, current.travail)))
      } else {
        const kind = maestro ? 'maestro' : current.roadmap && (await parentIsMaestro($)) ? 'child' : 'solo'
        const plan = rulesPlan(await readRulesGivenAtom($), `${kind}|${current.prefs.adhd}|${current.roadmap}`)
        await updateRulesGivenAtom($, () => plan.next)
        rulesFull = plan.full
        // #654 : règles en entier ou ligne courte (rulesPlan)
        if (plan.full) {
          const reminder = maestro ? maestroPrefsReminder(current.prefs, current.travail) : whole ? undefined : sessionPrefsReminder(current.prefs, current.travail)
          if (reminder !== undefined) texts.push(reminder)
          texts.push(simpleModelReminder(), sourceFirstReminder(), voiceCallReminder(current.boite), optimizationTableReminder(), blockingPlanReminder())
          if (current.roadmap) texts.push(proposeTaskText(kind), reviewLinkText(kind), crossProjectText())
        } else if (plan.after !== undefined) {
          // RM-879 : juste après un démarrage, ce que son bloc ne porte pas. La règle de message y est (RM-910) ; chez Maestro, sa phrase non.
          const reminder = maestro ? maestroPrefsReminder(current.prefs, current.travail) : sessionPrefsShortReminder(current.prefs)
          if (reminder !== undefined) texts.push(reminder)
          if (current.roadmap) texts.push(...(plan.after === 'bloc' ? [proposeTaskText(kind), reviewLinkText(kind)] : [variantRulesText(kind)]))
          texts.push(fixedRulesLine(current.roadmap))
        } else texts.push(...shortRules(maestro, current.prefs, current.roadmap, false, current.travail))
      }
    } catch {
      // réglages ou état de session illisibles : le message passe sans eux
    }
    // RM-902 : ses mots ferment les questions de cette session ; chez Maestro, ils se transmettent à celle qui attend.
    if (typed) await personSpoke($, e.text ?? '')
    const answers = typed && maestroSeen ? await waitingForMaestro($) : maestroSeen ? undefined : await relayedNews($)
    if (answers !== undefined) texts.push(answers)
    // RM-881 : ce que le script a livré sans réveiller personne se joint au message que la personne tape chez Maestro.
    const delivered = typed && maestroSeen ? await deliveredForMaestro($) : undefined
    if (delivered !== undefined) texts.push(delivered)
    // Un Maestro reçoit les propositions de ses sous-sessions que le message direct n'a pas portées.
    try {
      const proposals = await receiveProposals($)
      if (proposals !== undefined) texts.push(proposals)
    } catch {
      // store illisible : elles attendent le message suivant
    }
    // Maestro : findings de ses sessions sans sort (#531).
    try {
      const findings = maestroSeen ? await receiveFindings($, rulesFull) : undefined
      if (findings !== undefined) texts.push(findings)
    } catch {
      // store ou registre illisible : ils attendent le message suivant
    }
    // Et leurs notes « Pour la personne » (#640).
    try {
      const notes = maestroSeen && !wakeSeen ? await receivePersonNotes($) : undefined
      if (notes !== undefined) texts.push(notes)
    } catch {
      // store illisible : elles attendent le message suivant
    }
    // #617 : le plugin n'a pas pu épingler cette session (Maestro, gardien) : il le demande à Claude, une fois.
    const pinText = pinAsk()
    if (pinText !== undefined) texts.push(pinText)
    // RM-871 : le dernier lot de sa task est fusionné : elle l'apprend avant de répondre « reste la fusion ».
    const over = await lotsOver($)
    if (over !== undefined) texts.push(over)
    // RM-871 : le gardien resté sur l'ancienne version du plugin, à remplacer au clic de la personne.
    const relay = maestroSeen && !wakeSeen ? await gardienRelayNote($) : undefined
    if (relay !== undefined) texts.push(relay)
    // Nouvelles des enfants qui coincent ou sont à archiver (#84).
    try {
      const children = await childAlertContext($, e.text)
      if (children !== undefined) texts.push(await onceGiven($, raw => onceChildAlert(raw, children)))
    } catch {
      // liste ou store illisible : pas de nouvelles ce tour-ci
    }
    try {
      await purgeChildNotes($)
    } catch {
      // store illisible : les vieilles notes attendent le prochain chargement
    }
    // « Maestro » seul accueille (#126, #141) ; un bouton de l'accueil lit sa part ; une demande ou « Maestro go » scannent.
    // « Maestro <axe> » (#239) : les axes de la roadmap départagent un axe d'une demande.
    const call = maestroCall(e.text) && maestroCall(e.text, await knownAxes($))
    if (call) {
      try {
        await markMaestro($)
      } catch {
        // fiche ou store illisible : le titre et la famille jugent seuls
      }
      try {
        const rename = await nameMaestro($)
        if (rename !== undefined) texts.push(rename)
      } catch {
        // fiche illisible : le titre reste, le prochain « Maestro » réessaie
      }
      // Le titre ou la marque vient de changer : les fiches et la liste gardées pour le tour s'oublient (#523).
      forgetSessionReads()
      // L'appel nu ou d'axe pose l'axe de la session, et le panneau ouvert bascule tout de suite.
      if (!call.scan) {
        try {
          const axis = call.axis ?? ''
          await updateMaestroAxisAtom($, () => axis)
          await setView($, () => ({ axis: axis || 'all', attend: 'all', when: undefined, showDone: false, closedGroups: [], moreGroups: [] }))
        } catch {
          // état de session illisible : le panneau garde sa vue
        }
      }
      try {
        texts.push(call.action ? await maestroActionText($, call.action) : call.scan ? await maestroText($, call.go, undefined, call.request) : await maestroIntroText($, call.axis))
      } catch (err) {
        texts.push(`${Person()} a dit « Maestro », mais l'état de la roadmap n'a pas pu être lu (${err instanceof Error ? err.message : String(err)}) : dis-le en une phrase.`)
      }
    }
    // RM-857 : « Lance 856 » tapé chez Maestro vaut le clic, pour les tasks qu'il nomme.
    try {
      const roadmap = typed && (maestroSeen || (call && (await maestroHere($)))) ? await sourceNow($) : undefined
      const asked = roadmap ? launchAsked(e.text, roadmap.prefix) : []
      // RM-873 : « lance la carte » désigne celles qui attendent leur Start ; leur numéro vaut alors comme « lance #N ».
      const cards = roadmap && asked.length === 0 ? await waitingCards($, roadmap) : []
      const picked = cardAsked(e.text, cards.length)
      const chosen = picked === 'all' ? cards : typeof picked === 'number' ? [cards[picked]!] : []
      if (roadmap && asked.length > 0 && noteAskedLaunch(asked, askedAt)) texts.push(launchAskedText(asked, roadmap.prefix, await cloudAllowedNow($), { place: placeAsked(e.text), noWorktree: !runsCode(roadmap) }))
      else if (picked === 'which') texts.push(whichCardText(cards.map(c => taskLabel(c.id, roadmap?.prefix))))
      else if (chosen.length > 0 && noteAskedLaunch(chosen.map(c => c.id), askedAt)) texts.push(cardAskedText(chosen.map(c => ({ ref: taskLabel(c.id, roadmap?.prefix), target: c.target === 'cloud' ? 'cloud' : 'local', ...(c.proposal ? { proposal: c.proposal } : {}) }))))
      else if (roadmap && asked.length === 0 && launchNewAsked(e.text) && noteNewLaunch(askedAt, await lineTexts($, roadmap))) texts.push(launchNewText(await cloudAllowedNow($)))
      if (roadmap && refused.ids.length > 0) texts.push(launchRefusedText(refused.ids, roadmap.prefix))
    } catch {
      // roadmap illisible : la carte garde son clic
    }
    // RM-857 : les tasks prêtes partent sans clic, sur un mot tapé ou à la fin des sessions de Maestro ; une
    // demande neuve passe d'abord.
    if (call?.request === undefined && (typed || sideSessionsTurn(e.text)) && (maestroSeen || (call && (await maestroHere($))))) {
      const start = await selfLaunch($, !typed, askedAt)
      if (start !== undefined) texts.push(start)
    }
    // #683 : la boîte d'arrivée du projet, chez Maestro seulement (le premier « Maestro » d'une session neuve compris).
    try {
      const box = maestroSeen || (call && (await maestroHere($))) ? await receiveBox($) : undefined
      if (box !== undefined) texts.push(box)
    } catch {
      // annuaire illisible : la boîte attend le message suivant
    }
    // « why 527 », « pourquoi #527 », seul dans le message (#529) : la tâche et ses voisines, à expliquer au gabarit « La fiche ».
    const why = whyCall(e.text)
    if (why) {
      try {
        texts.push(await whyText($, why.id))
      } catch (err) {
        texts.push(`${Person()} demande d'expliquer la tâche #${why.id}, mais la roadmap n'a pas pu être lue (${err instanceof Error ? err.message : String(err)}) : dis-le en une phrase.`)
      }
    }
    // « quoi archiver », seul dans le message (#560) : chaque session du projet, son verdict tiré des faits, au gabarit A.
    if (archiveCall(e.text)) {
      try {
        texts.push(await archiveText($))
      } catch (err) {
        texts.push(`${Person()} demande quelles sessions archiver, mais les faits n'ont pas pu être lus (${err instanceof Error ? err.message : String(err)}) : dis-le en une phrase.`)
      }
    }
    const text = launch ? launch.line : e.text
    return next(texts.length === 0 ? e : { ...e, text, context: [...(e.context ?? []), ...texts] })
  })

  // Capture des tasks : la grammaire contrôlée à chaque écriture, le rappel en fin de tour.
  // #255 : chez Maestro, une ligne écrite à la main reçoit le rappel de la skill tasks.
  // #292 : une page de maquettes écrite se note pour le rappel de design.
  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    if (await inCloud($)) return cadrageGate(e) ?? cloudEdit($, e, next)
    // #710 : le geste refusé ne compte pour rien.
    const gate = cadrageGate(e)
    if (gate) return gate
    noteCodeEdit(e, e.file_path)
    noteMockupDrawn(e)
    const ran = yesNote(e, await handWriteNote($, e, 'Edit', await written($, () => trackWrites($, e, () => next(e)), e.file_path)))
    // RM-740 : un test déjà livré qui perd des lignes se signale.
    return oldTestAfterWrite($, ran, e.file_path, MAC_BASES, withoutCode)
  })
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    if (await inCloud($)) return cadrageGate(e) ?? cloudEdit($, e, next)
    // #710 : le geste refusé ne compte pour rien.
    const gate = cadrageGate(e)
    if (gate) return gate
    noteCodeEdit(e, e.file_path)
    noteMockupDrawn(e)
    const ran = yesNote(e, await handWriteNote($, e, 'Write', await written($, () => trackWrites($, e, () => next(e)), e.file_path)))
    // RM-740 : un test déjà livré qui perd des lignes se signale.
    return oldTestAfterWrite($, ran, e.file_path, MAC_BASES, withoutCode)
  })
  on('tool.call', { tool: 'NotebookEdit' }, async ($, e, next) => {
    if (await inCloud($)) return cadrageGate(e) ?? cloudEdit($, e, next)
    // #710 : le geste refusé ne compte pour rien.
    const gate = cadrageGate(e)
    if (gate) return gate
    noteCodeEdit(e, e.notebook_path)
    return written($, () => next(e), e.notebook_path)
  })
  // #327 : un appel à un sous-agent dispense du rappel de déléguer.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    if (await inCloud($)) return cadrageGate(e) ?? cloudAgent($, e, next)
    // #710 : le geste refusé ne compte pour rien.
    const gate = cadrageGate(e)
    if (gate) return gate
    if (!fromAgent(e)) delegation.agentCalls += 1
    lookForAgents()
    return next(e)
  })
  // RM-873 : une carte retirée n'attend plus de Start.
  on('tool.call', { tool: DISMISS_TASK_TOOL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const ran = await next(e)
    const retired = (e as { task_id?: unknown }).task_id
    if (ran.deny === undefined && !ran.isError) cardGone(retired)
    await unwatchWithdrawn($, retired, ran)
    return ran
  })
  // La carte New task d'une sous-session remonte à son Maestro (#67).
  // Option « Lancer en bypass » : la carte qui reste ici demande le bypass (#87).
  on('tool.call', { tool: START_SESSION_TOOL }, async ($, sent, next) => {
    if (await inCloud($)) return next(sent)
    // RM-625 : cloud coupé, les briefs cloud en attente s'oublient, et aucune carte de Claude n'y part, avec ou sans #N.
    if (next.origin.plugin === 'engine' && !(await cloudAllowedNow($))) {
      dropPendingClouds()
      if (cardTargetOf(sent as Record<string, unknown>) === 'cloud') {
        const title = (sent as { title?: unknown }).title
        const deny = cloudOffRefusal(typeof title === 'string' ? title : undefined)
        // #383 : la relève a été essayée ; son entrée se règle par `settleQueued` et repart en local, sans attendre un ▶.
        if (releaseTurn && typeof title === 'string' && sessionTitleId(title) === releaseTurn.id) releaseTurn.tried = true
        if (ownSession?.id && typeof title === 'string') await settleQueued($, ownSession.id, title, { deny }).catch(() => undefined)
        return { deny }
      }
    }
    const byModel = next.origin.plugin === 'engine' && !fromAgent(sent)
    const stopsAt = launchStops()
    // RM-873 : une carte démarrée par son seul `proposal_id` n'a pas de titre : ses gardes passent par lui.
    const proposalId = (sent as { proposal_id?: unknown }).proposal_id
    const byProposal = byModel && proposalId !== undefined
    // RM-857 : une carte qui cite le brief du plugin (« Brief du plugin roadmap : #N ») le reçoit entier ici.
    const fresh = byModel && (await grantNewLaunch($, sent))
    const briefed = byModel ? await selfBriefCard($, sent, fresh) : undefined
    if (briefed !== undefined && 'deny' in briefed) return { deny: briefed.deny }
    const raw = briefed === undefined ? sent : (briefed.card as typeof sent)
    // #512 : la carte de mission part avec sa consigne seule : ni arbre, ni dossier, ni bypass, ni file du Mac.
    const mission = byModel ? await missionCardOf($, raw) : undefined
    // #515 : la carte d'un ▶ Cloud refusé au panneau part avec le brief que le panneau a écrit.
    const cloudAsked = byModel && !mission ? await cloudCardOf($, raw) : undefined
    // Une carte du modèle reçoit la section de l'arbre, comme le ▶ (#237).
    const treed = mission ? (mission.card as typeof raw) : byModel ? ((await withTree($, cloudAsked ? cloudAsked.card : raw)) as typeof raw) : raw
    // #575 : une carte cloud du modèle porte le modèle et l'effort de sa tâche, sans quoi elle prend ceux de cette session.
    // #575 (cas #579) : en `user_asked`, l'app perd le modèle et l'effort d'une carte cloud ; elle part en proposition.
    // Une mission garde sa voie directe (#510, cas AAFES #644) : ni modèle ajouté ni proposition.
    const modelled = byModel && !mission ? (cloudCardKeepsModel((await withTaskCloudLaunch($, treed)) as Record<string, unknown>, await selfLaunchModel($, treed as Record<string, unknown>, fresh)) as typeof raw) : treed
    // #809 : une carte neuve sans contexte de 80 caractères est refusée par l'app : elle reçoit celui de sa tâche.
    const backed = mission ? modelled : await withTaskFreshBackground($, modelled as Record<string, unknown>)
    // RM-871 : la carte d'une task à lots porte leur règle, même écrite à la main ; une mission part avec sa consigne seule.
    const e = (byModel && !mission ? await withLotsRule($, backed as Record<string, unknown>) : backed) as typeof raw
    // #263 : la carte qui se pose ici (pas remontée à Maestro) part seulement si son titre vient de la ligne écrite.
    let titleRefused = false
    const ran = await forwardProposal($, e, next.origin.plugin, async () => {
      if (next.origin.plugin !== 'engine') return next(e)
      // #383 : Maestro a essayé de lancer la tâche de sa relève ; un refus de l'app se règle par `settleQueued`.
      const tried = (e as { title?: unknown }).title
      if (releaseTurn && typeof tried === 'string' && sessionTitleId(tried) === releaseTurn.id) releaseTurn.tried = true
      // RM-857 : « ne lance pas 8 » vaut pour toute carte sans clic de la 8, Mac, cloud ou mission : celle que Claude a demandée,
      // avant que la carte cloud ne passe en proposition.
      const barred = byModel ? (byProposal ? proposalBarred(proposalId) : launchBarred(sent as Record<string, unknown>)) : undefined
      // RM-551 : un autre projet sans task ouverte là-bas. La carte telle que demandée (les ajouts du plugin sont
      // ceux de ce projet), et sans `settleQueued` : son #N n'est pas celui de la file d'ici.
      const elsewhere = barred === undefined ? await elsewhereRefusal($, sent) : undefined
      if (elsewhere !== undefined) {
        titleRefused = true
        return { deny: elsewhere }
      }
      const refusal = barred ?? (await launchRefusal($, e))
      if (refusal !== undefined) {
        titleRefused = true
        // #374 : une entrée en vol de ce Maestro refusée par le contrôle du titre garde sa trace et rend sa place.
        const title = (e as { title?: unknown }).title
        if (ownSession?.id && typeof title === 'string') await settleQueued($, ownSession.id, title, { deny: refusal }).catch(() => undefined)
        return { deny: refusal }
      }
      // #465 : la carte part au lieu de la reco de sa ligne, sinon elle se refuse avec l'appel juste. Après le
      // titre et la ligne prise (#772) : la reco d'une ligne tenue faisait reposer en cloud le reste d'une PR fusionnée (#716).
      const misplaced = await recoCardRefusal($, e)
      if (misplaced !== undefined) {
        titleRefused = true
        return { deny: misplaced }
      }
      const cardTitle = (e as { title?: unknown }).title
      // RM-443 : la session cloud part de la branche de cette session, avancée au niveau de main après les refus du titre et du
      // lieu, avant de compter les places : rien de long ne sépare ce compte de la carte.
      const stale = byModel ? await cardStartRefusal($, e as Record<string, unknown>) : undefined
      if (stale !== undefined) {
        titleRefused = true
        const deny = `Carte cloud non posée : ${stale}.`
        if (ownSession?.id && typeof cardTitle === 'string') await settleQueued($, ownSession.id, cardTitle, { deny }).catch(() => undefined)
        return { deny }
      }
      // #324 : chez Maestro, la carte ne part que s'il reste une place ; sinon elle entre dans la file.
      // #510 : une mission tient sa place comme une session cloud (cible cloud : ni le Mac ni sa charge).
      const dose = fromAgent(e) || typeof cardTitle !== 'string' ? {} : await doseLaunch($, sessionTitleId(cardTitle), { title: cardTitle, card: e as Record<string, unknown> })
      if (dose.refusal !== undefined) {
        titleRefused = true
        return { deny: dose.refusal }
      }
      // #436, RM-858 : le signe de la cible s’écrit en tête du titre de la carte posée ; le titre lu ici (file, réservation) reste celui de la ligne.
      // #643 : une tâche `projet` prend le titre « <axe> #N · nom ».
      const shown = mission ? { card: e as Record<string, unknown> } : await clientCard($, e as Record<string, unknown>)
      // RM-857 : un départ sans clic de Claude se relit une dernière fois, sans rien attendre entre les deux : un mot tapé
      // pendant l'appel l'arrête, même né d'un ▶ ou de la file.
      const granted = byProposal || (byModel && shown.card.initiation === 'user_asked' && typeof cardTitle === 'string' && sessionTitleId(cardTitle) !== undefined)
      const post = async (card: Record<string, unknown>) => {
        const stopped = granted ? launchStopped(stopsAt, cardTitle) : undefined
        return stopped !== undefined ? { deny: stopped } : next(withTargetTitle(card) as typeof e)
      }
      const posted = mission ? await post(shown.card) : await launchWithMode($, shown.card as typeof e, post)
      // #810 : « Nothing was proposed » ne pose aucune carte : pas de place à réserver.
      if (dose.ownId && typeof cardTitle === 'string' && posted.deny === undefined && !posted.isError && !cardNotProposed(posted)) await reserveCard($, cardTitle)
      // #374 : la réponse de l'app règle l'entrée en file : acceptée, elle sort ; refusée, elle reste avec sa trace.
      if (dose.ownId && typeof cardTitle === 'string') {
        const held = await settleQueued($, dose.ownId, cardTitle, posted, shown.card as Record<string, unknown>).catch(() => false)
        // #382 : sous Remote Control, Maestro reçoit la consigne de dire le geste, à la place du refus de l'app.
        const heldId = sessionTitleId(cardTitle)
        if (held && heldId !== undefined) return { deny: isWordsRefusal(posted.deny ?? posted.text ?? '') ? wordsHeldText(heldId) : remoteHeldText(heldId, await ownMode($)) }
      }
      return posted
    })
    if (titleRefused) return ran
    // La carte de Claude refusée par le mode auto : la fiche le dit tout de suite, avec le geste (#248).
    if (next.origin.plugin === 'engine' && (ran.deny !== undefined || ran.isError) && isAutoModeRefusal(ran.deny ?? ran.text ?? '')) {
      await setView($, () => ({ launchNote: AUTO_BLOCKED }))
    }
    // Une carte posée (ou remontée à Maestro) : l'idée du tour a sa suite (#83).
    if (capture && !ran.isError) capture.cardThisTurn = true
    // Sa carte est la question de lancement : la boîte de fin du tour ne la redemande pas (#122).
    const title = (e as { title?: unknown }).title
    const id = !ran.isError && !fromAgent(e) && typeof title === 'string' ? sessionTitleId(title) : undefined
    if (id !== undefined) launchTurn.cards.push(`#${id}`)
    if (id !== undefined && next.origin.plugin === 'engine' && ran.deny === undefined) {
      const waits = !ran.isError && !cardNotProposed(ran) && !startedAtCall(e as { initiation?: unknown }, ran.text)
      await noteNativeCard($, title, { target: cardTargetOf(e as Record<string, unknown>), text: ran.text, waits, taken: !cardNotProposed(ran) })
    }
    if (byProposal && ran.deny === undefined && !ran.isError && !cardNotProposed(ran)) cardGone(proposalId)
    // #515 : la carte du ▶ Cloud demandée à Claude est posée : la demande est servie.
    if (cloudAsked && ran.deny === undefined && !ran.isError && !cardNotProposed(ran)) pendingClouds.delete(cloudAsked.key)
    // #474 : la carte cloud de Maestro posée, le panneau guette sa branche sur origin pour prendre la ligne au départ.
    if (id !== undefined && next.origin.plugin === 'engine' && ran.deny === undefined && cardTargetOf(e as Record<string, unknown>) === 'cloud') {
      await watchCloudCard($, id, (e as { prompt?: unknown }).prompt, ran.text)
    }
    // #512 : la carte de mission posée prend sa ligne, et sa réponse dit à Claude si elle est prise.
    if (mission && ran.deny === undefined && !ran.isError && !cardNotProposed(ran)) {
      return { ...ran, text: `${ran.text ?? ''}\n\n${await takeMissionOnCard($, mission, startedAtCall(e as { initiation?: unknown }, ran.text))}`.trim() }
    }
    // #615 : une carte refusée par l'app (« Nothing was proposed », Remote Control) n'est pas posée : rien ne se consomme.
    const cardPosted = ran.deny === undefined && !ran.isError && !cardNotProposed(ran)
    if (cardPosted && typeof title === 'string' && isGardienSession(title)) setGardienTold(true)
    // #528 : chaque carte de tâche posée par un Maestro de code sans gardien lui rappelle de poser celle du gardien.
    if (byModel && id !== undefined && cardPosted && !gardienTold) {
      const note = await gardienCardNote($, title as string).catch(() => undefined)
      if (note !== undefined) return { ...ran, context: [...(ran.context ?? []), note] }
    }
    return ran
  })
  // Un enfant note son état pour son parent (#84) : sa liste d'étapes, sa question, son récap.
  on('tool.call', { tool: UPDATE_PLAN_TOOL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (!fromAgent(e)) {
      closingTurn.work = true
      stepList.planned = true
      // La liste renvoyée entière : la livraison est dite (#136).
      if (Array.isArray((e as { items?: unknown }).items)) setDelivered({ kinds: [], maestro: false })
      setOwnSteps(applyPlan(ownSteps, e as never))
      await noteChild($, (s, now) => ({ ...withoutQuestion(s), steps: applyPlan(s.steps, e as never, now) }))
    }
    return next(e)
  })
  // RM-873 : la tâche planifiée d'un contrôle à date se note posée ; l'appel passe toujours.
  for (const tool of ['mcp__scheduled-tasks__create_scheduled_task', 'mcp__scheduled-tasks__update_scheduled_task']) {
    on('tool.call', { tool }, async ($, e, next) => {
      if (await inCloud($)) return next(e)
      const result = await next(e)
      if (result.deny === undefined && result.isError !== true) noteScheduled(e)
      return result
    })
  }
  // Une maquette montrée à Bertrand (#96) : le rappel de fin de tour se tait pour la session.
  for (const tool of MOCKUP_TOOLS) {
    on('tool.call', { tool }, async ($, e, next) => {
      if (await inCloud($)) return next(e)
      if (!fromAgent(e) && isMockupCall(tool, e)) await markCapture($, c => void (c.mockupShown = true))
      // #292 : un widget après un read_me du module mockup est une maquette dessinée.
      if (capture && !fromAgent(e) && tool === VISUALIZE_WIDGET && capture.mockupModule) {
        capture.mockupDrawn ??= 'un widget de maquette'
        awaitYes('un widget de maquette')
      }
      return next(e)
    })
  }
  // #675 : un message du modèle classé « undelivered » ou « unconfirmed » se suit (transcript du destinataire, renvoi une
  // fois, réveil de l'envoyeur) ; ceux du panneau passent par `sendTracked` (#718), que ce hook ne voit pas.
  // #720 : vers une session cloud, la voie sûre est le commentaire de sa PR ; le message direct se refuse quand elle est
  // connue (la commande donnée) comme inconnue (#729 : la commande qui la cherche) ; l'app retient aussi un message pour un
  // accord quand les modes diffèrent, noté après l'envoi.
  for (const tool of ['SendMessage', SEND_MESSAGE_TOOL]) {
    on('tool.call', { tool }, async ($, e, next) => {
      if (await inCloud($)) return next(e)
      const fromModel = next.origin.plugin === 'engine'
      const cloud = fromModel ? cloudMailTarget(e) : undefined
      const route = cloud !== undefined ? await cloudMailRoute($, cloud) : undefined
      if (cloud !== undefined && route !== undefined) return { deny: cloudMailText('refusal', { to: cloud, ...route }) }
      if (cloud !== undefined) return { deny: cloudMailText('no-pr', { to: cloud }, person()) }
      // RM-902 : une réponse de la personne se transmet mot pour mot, et se garde pour la session.
      const relay = fromModel && !fromAgent(e) ? await relayAnswer($, e) : {}
      if (relay.deny !== undefined) return { deny: relay.deny }
      const ran = await next(e)
      if (ran.deny !== undefined || ran.isError === true) await relay.undo?.().catch(() => undefined)
      if (!fromModel || ran.deny !== undefined) return ran
      const said = ran.text ?? JSON.stringify(ran.result ?? '')
      // F363 : une session n'est « relancée » que d'un message vraiment parti.
      if (ran.isError !== true && !heldByMode(said)) await noteSentTo($, (e as { to?: unknown }).to ?? (e as { session_id?: unknown }).session_id)
      const held = heldByMode(said) ? [cloudMailText('held', { to: '' }, person())] : []
      if (fromAgent(e)) return held.length === 0 ? ran : { ...ran, context: [...(ran.context ?? []), ...held] }
      const body = (e as { message?: unknown }).message
      const note = await noteLostMail($, said, typeof body === 'string' ? body : '').catch(() => undefined)
      const notes = [...(note === undefined ? [] : [note]), ...held]
      return notes.length === 0 ? ran : { ...ran, context: [...(ran.context ?? []), ...notes] }
    })
  }
  // #313 : une session qui s'archive (« Oui, archiver »), ou qui archive une autre session : le ménage
  // des branches suit, si la session vit encore ; sinon le démarrage suivant s'en charge.
  on('tool.call', { tool: ARCHIVE_SESSION_TOOL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    // #617 : la personne a demandé l'archivage ; Maestro et son gardien se désépinglent d'abord, jamais une session de tâche.
    const own = next.origin.plugin === 'engine' && !fromAgent(e)
    const target = (e as { session_id?: unknown }).session_id
    // RM-902 : une question sans réponse garde sa session ; la demande de la personne l'emporte.
    const kept = next.origin.plugin === 'engine' && !archiveOrdered ? await archiveHeld($, target) : undefined
    if (kept !== undefined) return { deny: kept }
    const plan = own && archiveOrdered ? await unpinForArchive($, target) : { unpinned: [] }
    // RM-871 : l'épingle que le plugin a posée pour les lots d'une task close, elle, part avec l'archivage.
    if (own) await unpinLotsSession($, target)
    // RM-871 : le gardien neuf archive celui qu'il remplace, resté sur l'ancienne version.
    const replaced = own && (await unpinLateGardien($, target))
    await noteGardienClosed($, plan)
    const result = await next(e)
    const ran = result as { deny?: string; isError?: boolean; text?: string; context?: string[] }
    const refused = ran.deny !== undefined || ran.isError === true
    if (refused && replaced) await setPinned($, target as string, true)
    if (own && refused && archiveOrdered) {
      const hint = await repinAfterRefusal($, plan, target, `${ran.deny ?? ''} ${typeof ran.text === 'string' ? ran.text : JSON.stringify(result)}`)
      if (hint !== undefined) return { ...result, context: [...(ran.context ?? []), hint] }
    }
    if (own && !refused) sweepAfterArchive($, await sourceNow($).catch(() => undefined))
    return result
  })
  // #292 : le module que charge le visualiseur dit si le widget suivant est une maquette.
  on('tool.call', { tool: VISUALIZE_README }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const modules = (e as { modules?: unknown }).modules
    if (capture && !fromAgent(e)) capture.mockupModule = Array.isArray(modules) && modules.includes('mockup')
    return next(e)
  })
  on('tool.call', { tool: ASK_TOOL }, async ($, e, next) => {
    if (await inCloud($)) return cloudAsk($, e, next)
    if (fromAgent(e)) return next(e)
    // RM-902 : la question d'une session ne se pose pas chez Maestro ; déjà répondue dans Maestro, elle ne se repose pas ici.
    const elsewhere = await heldAsk($, e, 'formulaire')
    if (elsewhere !== undefined) return { deny: elsewhere }
    // #756 : un formulaire de choix ou de validation suit le lien (ou le texte à relire) écrit dans le message, et son aperçu ne porte jamais un texte à relire ;
    // le texte se vide après chaque formulaire du fil principal, refusé ou non : un refus demande d'écrire le lien, puis de reposer.
    // RM-838 : sur le point de refuser, la conversation se relit (`formCheck`).
    const { gate, next: after } = await formCheck(formTrail, e, false, () => $.session.messages({ last: 80 }))
    formTrail = after
    // Le choix tenté compte pour la planche même refusé : son rappel dit ce que le refus ne voit pas, les versions de la page (#671).
    reportTurn.choice = true
    if (gate) return gate
    const known = await beforeForm($, e)
    if (known !== undefined) return { deny: known }
    // « T'attendent » passe par ce formulaire (#244).
    reportTurn.asked = true
    if (capture && isMockupCall(ASK_TOOL, e)) {
      await markCapture($, c => void (c.mockupShown = true))
      awaitYes('les aperçus du formulaire')
    }
    const first = (e as { questions?: { question?: unknown }[] }).questions?.[0]?.question
    const text = clip(typeof first === 'string' ? first : '', 160)
    await noteChild($, (s, now) => ({ ...s, question: questionNote(typeof first === 'string' ? first : '', now) }))
    // #678 : le formulaire attend la personne au milieu du tour : son point de reprise s'écrit maintenant.
    await noteResumePoint($, turnText, true, typeof first === 'string' ? first : undefined)
    // La question attend dans un transcript que Bertrand ne regarde pas : Maestro l'apprend tout de suite (#131).
    await tellMaestro($, childWake({ question: text }))
    const asked = await timingNow($)
    try {
      const ran = await next(e)
      // #322 : une option choisie telle quelle, sans note, vaut le oui de la maquette en attente.
      if (capture?.mockupAwaiting !== undefined && ran.deny === undefined && formApproval(e, ran.result ?? ran.text)) capture.mockupAwaiting = undefined
      // RM-871 : un message arrivé pendant le formulaire se relit avant d'agir.
      return await afterForm($, e, formAnswered(ran))
    } finally {
      await noteChild($, withoutQuestion)
      // Le formulaire a attendu BBR : de l'attente, pas du travail (#314).
      if (asked !== undefined) await noteTiming($, (t, now) => (t ? timingAsk(t, now - asked) : t))
    }
  })
  // #617 : le gardien ne lie aucune PR : l'app archiverait sa session à la fusion.
  on('tool.call', { tool: BIND_PR_TOOL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (!fromAgent(e) && (await isGardienHere($))) return { deny: bindPrRefusal() }
    return next(e)
  })
  on('tool.call', { tool: WRAP_UP_TOOL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const ask = (e as { ask?: unknown }).ask
    const refusal = fromAgent(e) ? undefined : ((await heldAsk($, e, 'boite')) ?? (await beforeBox($, e)) ?? (othersArchiveAsk(ask) ? othersArchiveRefusal() : undefined) ?? (await stayAsk($, ask)) ?? (await unsentAsk($, ask)) ?? (await openLineAsk($, ask)) ?? (await proposalAsk($, e)) ?? (await launchAsk($, e as never)) ?? (await pendingAsk($, ask)))
    if (refusal !== undefined) return { deny: refusal }
    // #244 : le compte rendu du tour ; des questions sans formulaire refusent la boîte, une fois par tour.
    const report = fromAgent(e) ? undefined : await turnReport($).catch(() => undefined)
    if (report !== undefined && report.waiting > 0 && !reportTurn.asked && !reportTurn.refused) {
      reportTurn.refused = true
      reportTurn.given = report.markdown
      return { deny: reportRefusal(report.markdown) }
    }
    // Chez Maestro, la boîte sans question cocherait sa liste ouverte : refusée à chaque fois (#133).
    if (!fromAgent(e) && closingTurn.maestro && openListBox(ownSteps, ask)) return { deny: openListRefusal() }
    if (!fromAgent(e)) setOwnSteps(boxSteps(ownSteps))
    noteBox(e)
    if (!fromAgent(e)) setClosingTurn({ ...closingTurn, work: true, box: boxText(e), asked: boxText(e, false) })
    // La question de Maestro attend la personne : un réveil ne la reposera pas (#133).
    if (!fromAgent(e) && closingTurn.maestro && typeof ask === 'string' && ask.trim() !== '') {
      await updatePendingAsksAtom($, asks => (asks.includes(ask) ? asks : [...asks, ask])).catch(() => undefined)
    }
    const recap = (e as { recap?: unknown }).recap
    if (!fromAgent(e)) setWakeBox({ ...(typeof recap === 'string' ? { recap } : {}), ...(typeof ask === 'string' ? { ask } : {}) })
    // La question de la boîte, ou « attend une réponse : … » en tête du récap, attend jusqu'au tour suivant (#121).
    const asked = boxAsked((e as { ask?: unknown }).ask, recap)
    if (!fromAgent(e)) setTimingAsked(asked !== undefined)
    if (!fromAgent(e)) {
      await noteChild($, (s, now) => ({
        ...withoutQuestion(s),
        ...(typeof recap === 'string' ? { recap: clip(recap, 200) } : {}),
        ...(asked !== undefined ? { question: questionNote(asked, now, 'box') } : {}),
      }))
    }
    const ran = await next(e)
    // Acceptée sur sa dernière étape, la boîte coche la liste de l'app sans passer par update_plan : la note
    // aussi (#145). En cours de tâche, l'app garde sa liste, la note aussi (#172). Refusée, rien ne change.
    if (!fromAgent(e) && ran.deny === undefined && ran.isError !== true) {
      await noteChild($, (s, now) => ({ ...s, steps: boxSteps(s.steps, now) }))
    }
    // Le message de fin suit la boîte : le compte rendu à recopier vient avec elle (#244).
    const told: string[] = []
    if (report !== undefined && report.markdown !== reportTurn.given && ran.deny === undefined) {
      reportTurn.given = report.markdown
      told.push(reportReminder(report.markdown))
    }
    // RM-906 : l'état du travail se dit à la boîte, avant le message, plus jamais après lui.
    if (!fromAgent(e) && ran.deny === undefined && ran.isError !== true) told.push(...(await boxNotes($).catch(() => [])))
    return told.length === 0 ? ran : { ...ran, context: [...(ran.context ?? []), ...told] }
  })
  // RM-740 : un fichier de secrets ne s'affiche ni par Read ni par les lignes d'un Grep, sous-agents compris.
  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    if (await inCloud($)) return cloudSecrets($, e, next)
    const hidden = secretRefusal(e)
    return hidden !== undefined ? { deny: hidden } : next(e)
  })
  on('tool.call', { tool: 'Grep' }, async ($, e, next) => {
    if (await inCloud($)) return cloudSecrets($, e, next)
    const hidden = secretRefusal(e)
    return hidden !== undefined ? { deny: hidden } : next(e)
  })
  // Les outils du tour, ceux du modèle de la session seule (ni sous-agent, ni appel d'un plugin) :
  // un tour de travail sans liste d'étapes (#98).
  on('tool.call', async ($, e, next) => {
    if (await inCloud($)) return cloudToolCall($, e, next)
    const tool = (e as { tool?: unknown }).tool
    if (next.origin.plugin === 'engine' && !fromAgent(e) && tool !== UPDATE_PLAN_TOOL && tool !== WRAP_UP_TOOL) stepList.tools += 1
    // Maestro n'exécute pas (#250) : à un tour de la personne, un geste d'exécution se note pour la fin du tour.
    if (next.origin.plugin === 'engine' && !fromAgent(e) && closingTurn.maestro && !closingTurn.wake && typeof tool === 'string') {
      const done = maestroExecAction(tool, e, capture ? [questionsPath(capture.source)] : [])
      if (done !== undefined && !maestroExec.includes(done)) maestroExec.push(done)
    }
    // Git se relit avant et après chaque outil, qui peut le changer (#523) ; une session lancée, archivée ou
    // renommée change la liste des sessions : les lectures gardées de la fenêtre de tour s'oublient.
    // Seuls les outils du modèle (origine « engine ») changent le dépôt : les appels de ce plugin (fiches, liste) passent aussi par ce hook.
    const byEngine = next.origin.plugin === 'engine'
    if (byEngine) forgetGit()
    try {
      const result = await next(e)
      // RM-857 : la même commande refusée trois fois se dit à Maestro.
      if (byEngine) await noteRefusal($, e, result.deny !== undefined)
      // Une source lue dans le tour (#680) : celle d'un sous-agent compte, un appel refusé ou en échec non.
      if (byEngine && typeof tool === 'string' && result.deny === undefined && result.isError !== true) {
        if (readsSource(tool, !(capture && taskWork(capture.source) === 'projet'))) setSourceTurn({ reads: sourceTurn.reads + 1 })
        // RM-906 : un compte rendu posté se lit ici ; ce qui lui manque se dit avant le message de fin.
        const gaps = fromAgent(e) ? [] : await reportPosted($, tool, e).catch(() => [])
        if (gaps.length > 0) return { ...result, context: [...(result.context ?? []), ...gaps] }
      }
      return result
    } finally {
      if (byEngine) forgetGit()
      if (typeof tool === 'string' && tool.startsWith('mcp__ccd_session_mgmt__') && tool !== GET_SESSION_TOOL && tool !== LIST_SESSIONS_TOOL) forgetSessionReads()
    }
  })
  // Garde-fou du dossier principal (#87) : une commande git interdite n'est pas lancée.
  // #712 : une commande qui écrit dans le projet passe par le garde du cadrage de départ (#710), au Mac comme en cloud.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    if (await inCloud($)) return cadrageGate(e) ?? cloudSecrets($, e, next)
    // RM-740 : une commande qui afficherait un secret n'est pas lancée.
    const hidden = secretRefusal(e) ?? (withoutCode() ? undefined : await secretInTree($, e))
    if (hidden !== undefined) return { deny: hidden }
    const refusal = await guardBash($, (e as { command?: unknown }).command)
    if (refusal !== undefined) return { deny: refusal }
    // #723 : une PR tenue par l'autre, de Maestro ou du gardien, ne se fusionne pas (modèle principal seulement).
    const held = fromAgent(e) ? undefined : await mergeHoldGuard($, (e as { command?: unknown }).command)
    if (held !== undefined) return { deny: held }
    // #712 : après le garde-fou du dossier principal, dont le refus ne compte pas parmi ceux du cadrage.
    const gate = cadrageGate(e)
    if (gate) return gate
    // #244 : les questions que `tasks.py write` a imprimées attendent la personne ; la dernière sortie l'emporte.
    // Relues avant le journal que l'écriture remet (#261).
    const tasksOut = (r: ToolCallResult) => {
      if (fromAgent(e) || !/tasks\.py\b.*\bwrite\b/.test(e.command)) return
      const stdout = (r.result as { stdout?: unknown } | undefined)?.stdout
      if (typeof stdout === 'string') reportTurn.fromTasks = reportQuestions(stdout)
    }
    const heavy = !fromAgent(e) && e.run_in_background !== true && heavyTest(e.command)
    const began = heavy ? await timingNow($) : undefined
    let ran = await handWriteNote($, e, 'Bash', await written($, () => trackWrites($, e, async () => next(await inQueue($, e))), undefined, writesRoadmap(e.command, capture?.source.ecriture?.outil), tasksOut))
    // Une suite lourde : l'attente de la file et une suite tombée en délai dépassé vont au relevé des temps (#314).
    if (began !== undefined && ran.deny === undefined) {
      const result = ran.result as { stdout?: unknown; stderr?: unknown } | undefined
      const said = [result?.stdout, result?.stderr].filter((x): x is string => typeof x === 'string').join('\n')
      await noteTiming($, (t, now) => (t ? timingBash(t, said, now - began) : t))
    }
    // #347 : une commande lancée en arrière-plan reste en vol jusqu'à sa notification.
    const shellId = (ran.result as { backgroundTaskId?: unknown } | undefined)?.backgroundTaskId
    if (!fromAgent(e) && ran.deny === undefined && typeof shellId === 'string' && shellId !== '') {
      backgroundShells.set(shellId, await clockOrDate($))
    }
    if (fromAgent(e) || ran.deny !== undefined || ran.isError === true) return ran
    // #669 : une écriture de la roadmap qui clôt des lignes archive d'office les sessions finies de ces lignes ; ce que le plugin
    // ne peut pas faire (mode Auto, refus), il le demande au modèle dans le résultat, dans le même tour.
    if (/tasks\.py\b.*\bwrite\b/.test(e.command) && /--apply\b/.test(e.command)) {
      const said = (ran.result as { stdout?: unknown } | undefined)?.stdout
      const lines = await archiveClosedSessions($, closedByTasksWrite(typeof said === 'string' ? said : (ran.text ?? '')), e.command)
      if (lines.length > 0) ran = { ...ran, context: [...(ran.context ?? []), ...lines] }
    }
    // Une fusion sur main ou une publication (#136) : la liste d'étapes se renvoie avant la commande suivante.
    try {
      const kinds = await deliveredBy($, e.command)
      if (kinds.length === 0) return ran
      // #528 : le gardien livre à la place de Maestro : mêmes rappels, plus sa ligne à Maestro.
      const gardien = await isGardienHere($)
      const gardienFor = gardien ? await gardienHere($) : undefined
      const maestro = gardien || (await maestroHere($))
      if (kinds.includes('fusion') && !maestro) setMergedByMe(true)
      setDelivered({ kinds: [...new Set([...delivered.kinds, ...kinds])], maestro: maestro || delivered.maestro })
      // #634 : chez Maestro, la tâche publiée se clôt à sa publication ; le rappel porte la consigne de clôture.
      const said = (ran.result as { stdout?: unknown } | undefined)?.stdout
      const test = maestro && kinds.includes('publication')
        ? await testAfterRelease($, e.command, typeof said === 'string' ? said : (ran.text ?? '')).catch(() => undefined)
        : undefined
      // RM-879 : la consigne entière une fois par conversation (rendue après une compaction), puis sa ligne ; 85 à 121 fois en trois jours.
      const notes = [
        ...(gardien ? [{ key: 'gardien-livre', full: gardienDeliveryNote(gardienFor), short: gardienDeliveryShort() }] : []),
        ...((maestro || isGardienSession(ownSession?.title ?? '')) && kinds.includes('fusion') ? [{ key: 'fusion-close', full: mergeClosingNote(), short: mergeClosingShort() }] : []),
      ]
      const rules = notes.length === 0 ? [] : [await onceGiven($, raw => {
        const r = onceBlocks(raw, notes)
        return { text: r.texts.join('\n'), next: r.next }
      })]
      return { ...ran, context: [...(ran.context ?? []), deliveryReminder(kinds, maestro, false, closingTurn.wake), ...(test ? [test] : []), ...rules] }
    } catch {
      return ran
    }
  })

  // #671 : le texte des réponses du modèle principal, gardé pour le tour (les sous-agents n'y comptent pas).
  on('session.append', { door: 'response' }, async ($, e, next) => {
    if (await inCloud($)) return cloudAppend($, noteCadrageReply(e), next)
    noteCadrageReply(e)
    if (e.agentId === undefined) {
      const content = (e as { message?: { content?: unknown } }).message?.content
      const texts = Array.isArray(content) ? content.flatMap(b => (b?.type === 'text' && typeof b.text === 'string' ? [b.text as string] : [])) : []
      // Les 60 000 derniers signes suffisent : le lien de la planche se donne juste avant le formulaire.
      addTurnThought(responseTexts(content).filter(t => !texts.includes(t)).join('\n\n'))
      if (texts.length > 0) setTurnText([turnText, ...texts].filter(t => t !== '').join('\n\n').slice(-60_000))
      // #756 : le lien du formulaire se lit aussi dans les blocs `thinking` (sous Opus, l'app y garde une phrase écrite entre deux outils, #714).
      formTrail = formTrailAfter(formTrail, content)
    }
    return next(e)
  })

  // RM-871 : ce que l'appel vocal a dit à côté de la session arrive en ligne `system`, jamais en message ni en outil.
  on('session.append', { door: ['notice', 'note', 'delivery'] }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const said = e.agentId === undefined ? voiceTalkSaid(e) : undefined
    if (said !== undefined) setVoiceSaid([...voiceSaid, said])
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (await inCloud($)) return cloudTurnStart($, e, next)
    if (e.agentId === undefined) {
      setTurnText('')
      setTurnThought('')
      formTrail = freshFormTrail(formTrail.turns + 1)
      openQuestionTurn()
      setSourceTurn({ reads: 0 })
      openReports(reminderCarried)
    }
    if (e.agentId === undefined) {
      // La fenêtre de tour (#523) : ouverte par le message, ou ici quand aucun message ne l'a précédée ; git se relit.
      forgetGit()
      openAskedLaunch()
      if (!submitOpened) openTurnWindow()
      setSubmitOpened(false)
      setStopTurn({ id: e.turnId, stopRan: false, fromReminder: reminderCarried })
      setReminderCarried(false)
      // Le même retour, quand le message ne passe pas par prompt.submit (#347).
      if (typeof e.text === 'string' && e.text.includes('<task-notification>')) {
        setBackgroundShells(shellsAfterNotice(backgroundShells, e.text))
        setNoticeTurn(true)
      }
    }
    // #617 : la personne parle d'archivage dans ce tour (une note de l'app ou une autre session n'en parle pas pour elle).
    if (e.agentId === undefined) setArchiveOrdered(orderedArchive(e.text))
    if (e.agentId === undefined) {
      // Le genre du tour (#133) : un réveil de Maestro par une de ses sessions, ou un tour de la personne,
      // qui fait tomber les questions en attente.
      const maestro = await maestroHere($)
      const wake = maestro && wakeTurn(e.text)
      setClosingTurn({ work: false, box: '', asked: '', wake, maestro })
      resetProposalTurn()
      setMaestroExec([])
      setHandWarned(false)
      setWakeRefused(false)
      if (maestro && !wake) await updatePendingAsksAtom($, () => []).catch(() => undefined)
    }
    if (e.agentId === undefined) stepList.tools = 0
    if (e.agentId === undefined) setDelegation({ files: new Set(), agentCalls: 0 })
    if (e.agentId === undefined) {
      setLaunchTurn({ cards: [], refused: false, fromPanel: launchPending })
      setLaunchPending(false)
      // #383 : le tour qu'ouvre la relève d'une tâche de la file.
      const released = releaseTurnId(e.text)
      setReleaseTurn(released !== undefined ? { id: released, tried: false } : undefined)
    }
    // Un vrai message (de Maestro ou de Bertrand) relance la session : sa réponse sera une nouvelle à dire (#131).
    if (e.agentId === undefined) setWakeBox({})
    // Sauf le tour relancé par le retour d'une tâche de fond, qui n'est pas un vrai message (#347).
    if (e.agentId === undefined && !noticeTurn) setToldMaestro(undefined)
    if (e.agentId === undefined) setNoticeTurn(false)
    if (e.agentId === undefined) {
      setReportTurn(freshReport())
      if (settings.capture && capture) reportTurn.questionsAtTurn = await readOr($, questionsPath(capture.source))
    }
    if (e.agentId === undefined && settings.capture && capture) {
      capture.wroteThisTurn = false
      capture.gitAtTurn = await gitState($)
      capture.headAtTurn = await gitHead($)
      capture.roadmapAtTurn = joined(await roadmapNow($, capture.source))
      capture.cardThisTurn = false
      capture.boxThisTurn = ''
      capture.mockupDrawn = undefined
      capture.mockupPage = undefined
      // #322 : le oui de la personne, sans correction, valide la dernière maquette dessinée.
      if (capture.mockupAwaiting !== undefined && mockupApproval(e.text ?? '')) capture.mockupAwaiting = undefined
    }
    // Le relevé des temps (#314) : le tour commence, une question de la boîte prend fin.
    if (e.agentId === undefined) {
      setTimingAsked(false)
      await noteTiming($, timingTurnStart)
    }
    // Cette session reprend la main : sa tâche passe à la roue sans attendre la relecture.
    if (e.agentId === undefined) await markOwnRunning($, true)
    if (e.agentId === undefined) lookForAgents()
    // La réponse est arrivée (de Bertrand ou de Maestro) : la question de sa boîte de fin tombe (#121).
    if (e.agentId === undefined) {
      await noteChild($, s => (s.question?.from === 'box' ? withoutQuestion(s) : s))
      // F358 : le tour se date dans la note ; une session sans note encore l'aura à la fin de ce tour.
      await noteChild($, (s, now) => (s.at === 0 ? s : { ...s, began: now }), { keepAt: true })
    }
    return next(e)
  })

  // Fin d'un tour de cette session (pas d'un agent) : sa tâche « attend ta réponse » tout de suite.
  // Sous sec-default, Stop est sauté (#116) : le rappel de fin de tour se calcule ici (#140).
  on('turn.complete', async ($, e, next) => {
    if (await inCloud($)) return cloudTurnComplete($, e, next)
    const result = await next(e)
    if (e.agentId !== undefined) return result
    // La fin du tour relit git une fois (#523) : un commit fait hors des outils (un terminal) se voit.
    forgetGit()
    await markOwnRunning($, false)
    lookForAgents()
    noteLaunchTurnEnd(e.isAborted === true)
    noteTurnRead(e.isAborted === true)
    // #383 : la relève finie sans lancement : l'entrée est retenue, au lieu de revenir à chaque pas.
    if (releaseTurn && !releaseTurn.tried) await holdUnlaunched($, releaseTurn.id).catch(() => undefined)
    setReleaseTurn(undefined)
    // RM-906 : ce que lisent Maestro et les scripts vient des comptes rendus postés dans le tour, puis du message.
    const said = withReports(turnReports, e.answer)
    // La fiche de fin de la session se garde pour la fiche de sa tâche (#144).
    if (!e.isAborted) await saveEndFiche($, e.answer)
    // #674 : son dernier message attend-il la personne ? Le repère garde la session ouverte à une clôture (le Stop relancé, #307, compris).
    if (!e.isAborted) await noteAwaitsPerson($, e.answer, wakeBox.ask, stopTurn.id === e.turnId ? stopTurn.awaits : undefined, stopTurn.id === e.turnId ? stopTurn.said : undefined)
    // #678 : et, pour une session de tâche, le point de reprise de ce message, que Maestro lira si la réponse tarde plus d'une heure.
    if (!e.isAborted) {
      const why = awaitsPerson(e.answer, wakeBox.ask) ?? (stopTurn.id === e.turnId ? stopTurn.awaits : undefined)
      await noteResumePoint($, said, why !== undefined, awaitedQuestion(e.answer, wakeBox.ask) ?? why)
    }
    // Et ce qu'elle va lancer, pour la fiche d'une tâche à lancer (#341).
    if (!e.isAborted) await savePitches($, said)
    // Et la fiche de « why N », pour la carte « Pourquoi » de la fiche de sa tâche (#535).
    if (!e.isAborted) await saveWhys($, e.answer)
    // Et ce que la session a changé, zone par zone (#269).
    if (!e.isAborted) await saveChanges($, said)
    // RM-398 : ce que la session d'une task a créé, clos ou enrichi, même dans un tour interrompu.
    await noteThread($)
    // Et le temps du tour (#314), même interrompu.
    await noteTiming($, (t, now) => (t ? timingTurnEnd(t, now, { asked: timingAsked && !e.isAborted, ...(typeof e.answer === 'string' && !e.isAborted ? { answer: e.answer } : {}) }) : t))
    // Une session de Maestro prévient Maestro de l'état où elle s'arrête (#131) ; interrompue, la personne est là.
    // #384 : le même réveil dit à Maestro et noté (verdict, attente de fond) ; calculé une fois, pour une session qui a un parent.
    let wakeOnce: Promise<ChildWake> | undefined
    const wakeNow = () => (wakeOnce ??= (async () => childWake({ ...wakeBox, answer: said, message: e.answer, facts: localOffNewsGaps({ last: e.answer, reports: turnReports, merged: mergedByMe }), background: await inFlight($, e.turnId) }))())
    // Ses findings sont gardés pour Maestro avant qu'il soit réveillé (#531).
    if (!e.isAborted) await keepFindings($, said)
    if (!e.isAborted) await keepPersonNote($, said)
    // RM-890 : les gestes laissés à la personne vont à « Tes gestes » ; le message d'avant un rappel de fin de tour compte.
    if (!e.isAborted) await keepGestures($, [stopTurn.id === e.turnId ? stopTurn.said : undefined, e.answer].filter((t): t is string => typeof t === 'string').join('\n\n'))
    // #683 : un « Cross-projet : X » et son bloc arrivent seuls chez X ; sans envoi dans la réponse, aucun appel.
    if (!e.isAborted) await sendCrossProject($, said)
    // RM-551 : une session que Maestro n'a pas lancée dépose findings et compte rendu chez son propre projet.
    if (!e.isAborted) await tellOwnProject($, said)
    await settlePersonNotes($, e.answer, !!e.isAborted)
    if (!e.isAborted) await tellMaestro($, wakeNow)
    try {
      const wake = e.isAborted ? undefined : (await ownParent($)) ? await wakeNow() : undefined
      // F340 : les autres tasks que ce tour dit attendre ; Maestro ne se fait pas réveiller tant qu'elles sont ouvertes.
      // F363 : et la publication qu'il attend ; le message d'avant un rappel de fin de tour compte aussi.
      const all = [wakeBox.recap, stopTurn.id === e.turnId ? stopTurn.said : undefined, said].filter((t): t is string => typeof t === 'string').join('\n')
      const after = wake ? tasksAwaited(all, capture?.source.prefix, sessionTitleId(ownSession?.title ?? '')) : []
      await noteChild($, (s, now) => ({ ...withWake(s, wake, after, wake !== undefined && releaseAwaited(all)), ended: now }), { keepAt: true })
    } catch {
      // réveil illisible : la note garde son dernier verdict
    }
    // Un réveil de Maestro ne laisse pas de rappel, qui ferait écrire son fil (#133).
    if (e.turnId === stopTurn.id && !stopTurn.stopRan && e.reason === 'answer' && !closingTurn.wake) {
      const block = await endOfTurnWithOutputs($, e.answer, false, false)
      if (block !== undefined) setPendingReminder(block)
    }
    // Ce que la voix a dit ne vaut que pour le tour qui l'a reçu (RM-871).
    setVoiceSaid([])
    // #657 : au-delà du seuil, la session se compacte, réveil de Maestro compris.
    if (e.reason === 'answer' && !e.isAborted) await compactPastThreshold($)
    // Stop sauté deux tours de suite, jamais vu tourner : sec-default, l'option s'éteint (#219).
    if (e.turnId === stopTurn.id && e.reason === 'answer') await noteClassicSkip($, stopTurn.stopRan)
    // Le tour est fini : ni git ni les faits de session gardés ne passent au suivant (#523).
    forgetGit()
    closeTurnWindow()
    return result
  })

  // Une skill de méthode superpowers, ou swiftui-pro, lancée (outil Skill, commande, préchargement) : notée pour le rappel.
  if (settings.account !== 'team') {
    on('skill.prompt', async ($, e, next) => {
      if (await inCloud($)) return cloudSkill($, e, next)
      setSkillPrompted(true)
      await noteSkill($, e.skill)
      return next(e)
    })
  }
  // Sous sec-default, skill.prompt est sauté (#116) : l'outil Skill et la commande tapée notent la skill
  // aussi, et l'outil ouvre le volet des skills Réglages et panneau, la note dans le contexte du résultat.
  on('tool.call', { tool: 'Skill' }, async ($, e, next) => {
    if (await inCloud($)) return cloudSkill($, e, next)
    await noteSkill($, e.skill)
    setSkillPrompted(false)
    const result = await next(e)
    if (result.deny !== undefined || result.isError === true) return result
    const notes: string[] = []
    if (!catchUpGiven && isCatchUp({ skill: e.skill })) {
      const net = await catchUpContext($).catch(() => undefined)
      if (net !== undefined) notes.push(net)
      catchUpGiven = net !== undefined
    }
    const pane = skillPrompted ? undefined : await skillPaneNote($, e.skill)
    if (pane !== undefined) notes.push(pane)
    // RM-879 : la règle entière des maquettes vient avec la skill de design, une fois par conversation.
    const mockups = await mockupRuleOnce($, e.skill).catch(() => '')
    if (mockups !== '') notes.push(mockups)
    return notes.length === 0 ? result : { ...result, context: [...(result.context ?? []), ...notes] }
  })
  on('command.run', async ($, e, next) => {
    if (await inCloud($)) return cloudSkill($, e, next)
    await noteSkill($, e.command)
    return next(e)
  })

  // #491 : /compact tapé, le contexte que lit la barre se relit à son retour ; le secours de `session.compact` sous sec-default.
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    await rereadBandContext($)
    return result
  })

  if (settings.account !== 'team') {
    on('classic.Stop', async ($, e, next) => {
      if (await inCloud($)) return cloudStop($, e, next)
      stopTurn.stopRan = true
      stopTurn.background = (e as { background_tasks?: unknown }).background_tasks
      // La conclusion se garde ici (#307) : si un autre plugin relance Claude, la fin de tour ne lira que la réponse relancée.
      await saveEndFiche($, e.last_assistant_message)
      stopTurn.awaits = awaitsPerson(e.last_assistant_message, wakeBox.ask)
      stopTurn.said = [stopTurn.said, e.last_assistant_message].filter(t => typeof t === 'string').join('\n')
      await savePitches($, e.last_assistant_message)
      await saveWhys($, e.last_assistant_message)
      const result = await next(e)
      // La fin du tour relit git une fois (#523), comme turn.complete.
      forgetGit()
      // RM-906 : rien ne relance le modèle après son message ; le rappel attend le suivant, comme sous sec-default (#140).
      const block = await endOfTurnWithOutputs($, e.last_assistant_message, e.stop_hook_active === true, result.block !== undefined)
      if (block !== undefined) setPendingReminder(block)
      return result
    })
  }

  // Une zone de clic démolie par l'app, même après son « prêt » (#152) : sa seule région change de clé (#516),
  // une nouvelle instance ; les autres zones restent montées. Un seul redessin par rafale de pannes.
  on('ui.fault', async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const [gen, now] = await Promise.all([readZoneGenAtom($), $.clock.now()])
    if (zoneFault(zones, e.module, e.element, gen, now) && zoneRedraw(zones)) $.ui.invalidate('ui.render')
    return next(e)
  })

  // Un clic sur la barre : la zone de clic dit quel segment ; un second clic retire le filtre.
  on('ui.message', async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const ready = (e.data as { ready?: unknown } | null)?.ready
    if (typeof ready === 'string') {
      zoneReady(zones, ready, await $.clock.now(), e.element)
      return {}
    }
    // #611 : un clic sur une zone (ligne, donut, barre) est un geste, comme un bouton (`ui.press`) : sans lui, 5 min de
    // clics sur la liste seule faisaient passer la session au pas lent, ses données relues toutes les 15 s.
    if (e.element.startsWith(PRESS) || e.element.startsWith(DONUT_HIT) || e.element.startsWith(BAR_HIT) || e.element.startsWith(FRISE_HIT)) {
      gesture($)
      endTyping(typedFields)
    }
    if (e.element.startsWith(PRESS)) {
      const id = (e.data as { press?: unknown } | null)?.press
      if (typeof id === 'string') {
        notePress(id)
        await closeReopenAsk($, id)
        pressHandlers.get(id)?.()
      }
      return {}
    }
    // Un clic sur le donut de la durée (#314) : sa part se choisit, un second clic (ou le trou) revient au total.
    if (e.element.startsWith(DONUT_HIT)) {
      const pick = (e.data as { donut?: unknown } | null)?.donut
      if (typeof pick === 'string' && pick !== '') {
        notePress(`donut:${pick}`)
        const prefix = pick.slice(0, pick.lastIndexOf(':') + 1)
        await setView($, v => ({ gaugePick: pick === prefix || v.gaugePick === pick ? '' : pick }))
      }
      return {}
    }
    // Des jours choisis sur la frise (RM-847) : un clic, ou une suite glissée.
    if (e.element.startsWith(FRISE_HIT)) {
      const when = readWhen((e.data as { when?: unknown } | null)?.when)
      if (when) {
        notePress(`when:${when.join('-')}`)
        await pressWhen($, when)
      }
      return {}
    }
    if (!e.element.startsWith(BAR_HIT)) return next(e)
    const segment = (e.data as { segment?: unknown } | null)?.segment
    if (typeof segment === 'string') notePress(`bar:${segment}`)
    // Le segment des Done n'existe qu'en vue Done : son clic en sort.
    if (segment === DONE_SEGMENT) pressDone($, true)
    else if (typeof segment === 'string' && segment !== '') pressAxis($, segment)
    return {}
  })

  // Un bouton de l'app : noté pour la mesure du délai jusqu'au dessin suivant.
  on('ui.press', async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (e.plugin === 'roadmap') {
      gesture($)
      endTyping(typedFields)
      notePress(e.element)
      await closeReopenAsk($, e.element)
    }
    // Un bouton fantôme (la case ou le titre d'une ligne, #351) quitte le focus avant le dessin que son clic
    // déclenche : l'app ne lève pas ui.focus pour un clic, rien n'est tenu à retirer, le fond gris restait.
    const ghostPressed =
      e.plugin === 'roadmap' && e.component === 'Pane' && e.requestId === PANE && e.surface === 'desktop' && ghostPressKeys.has(focusBase(e.element))
    if (ghostPressed) retirePressedFocus(focusHeld, e.element)
    const result = await next(e)
    // Le bouton cliqué dans le panneau quitte le focus au dessin suivant (#228).
    if (e.plugin === 'roadmap' && e.component === 'Pane' && e.requestId === PANE && e.surface === 'desktop' && !ghostPressed) retireActedFocus(focusHeld, e.element)
    // Dans le volet Réglages aussi : un On / Off cliqué ne ramène plus la fenêtre vers lui (#767).
    if (e.plugin === 'roadmap' && e.component === 'Pane' && e.requestId === SETTINGS_PANE && e.surface === 'desktop') retireActedFocus(settingsFocusHeld, e.element)
    return result
  })

  // Un choix dans un menu du panneau (« Ranger » et ses filtres) : le menu quitte le focus au dessin suivant (#228).
  on('ui.select', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    gesture($)
    endTyping(typedFields)
    const result = await next(e)
    if (e.surface === 'desktop') retireActedFocus(focusHeld, e.element)
    return result
  })

  // La frappe dans un champ du panneau, notée avant le dessin qu'elle déclenche (RM-842) ; Entrée la finit.
  on('ui.input', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (e.kind === 'change') noteTyped(typedFields, e.element, tick())
    else endTyping(typedFields)
    return next(e)
  })

  on('command.run', { command: 'roadmap' }, async ($, e) => roadmapCommand($, e.args ?? ''))

  // Sa fermeture à la main est refusée tant que le réglage est allumé ; un toast dit comment la permettre.
  on('ui.close', { id: PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (!refusesPaneClose(settings.autoOpen, e.id, e.origin.kind)) return next(e)
    $.ui.toast(pinnedPaneToast())
  })

  // Les anciens noms (#378) : le même geste que leur sous-commande de /roadmap.
  on('command.run', { command: 'reglages' }, async $ => openSettings($))

  on('command.run', { command: 'controle' }, async $ => openControl($))

  on('command.run', { command: 'maestro-bar' }, async $ => forceBar($))

  // La skill des réglages tapée seule ouvre le volet sans passer par le modèle ; suivie d'une demande
  // (« coupe le mode ADHD »), la skill la traite. Lancée par le modèle, le volet s'ouvre aussi.
  // Suivie d'une demande, le volet s'ouvre dès la commande : sous sec-default, skill.prompt ne l'ouvre pas (#116).
  on('command.run', { command: SETTINGS_SKILL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (e.args.trim() === '') return openSettings($)
    await skillPaneNote($, e.command)
    return next(e)
  })

  if (settings.account !== 'team') {
    on('skill.prompt', { skill: SETTINGS_SKILL }, async ($, e, next) => {
      if (await inCloud($)) return next(e)
      const result = await next(e)
      const note = await skillPaneNote($, e.skill)
      return note === undefined ? result : { ...result, text: `${note}\n\n${result.text}` }
    })
  }

  // /roadmap:roadmap-panel tapée seule (Splitmybill, 2026-10-28) : Bertrand la tape pour faire paraître
  // le panneau, et le modèle déroulait la skill jusqu'à un diagnostic. Elle répond comme /roadmap, sans
  // passer par le modèle ; suivie d'une demande (« change les sujets »), la skill la traite.
  on('command.run', { command: PANEL_SKILL }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    if (e.args.trim() === '') return openCommand($)
    await skillPaneNote($, e.command)
    return next(e)
  })

  // La même skill lancée par le modèle, ou tapée sous un nom que le hook ci-dessus n'a pas pris : le
  // panneau s'ouvre aussi, et le texte de la skill le dit en tête.
  if (settings.account !== 'team') {
    on('skill.prompt', { skill: PANEL_SKILL }, async ($, e, next) => {
      if (await inCloud($)) return next(e)
      const result = await next(e)
      const note = await skillPaneNote($, e.skill)
      return note === undefined ? result : { ...result, text: `${note}\n\n${result.text}` }
    })
  }

  // L'identité Roadmap à l'ouverture (#127, maquette A) : « Maestro » ou le brief d'une tâche lancée
  // deviennent la carte Roadmap ; le modèle lit toujours le message d'origine. Déplié (ctrl+o), le texte
  // entier d'un brief suit la carte. Tout autre message, ou une lecture en panne, garde sa rangée.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    // L'app confie ses messages au plugin : la carte d'accueil peut paraître ici (#153).
    void noteWelcomeCard($, 'reachedAt')
    if (!maestroCall(e.props.text) && !briefTaskOf(e.props.text)) return next(e)
    let welcomeCall = maestroCall(e.props.text)
    try {
      const data = await brandData($)
      // « Maestro <axe> » (#239) : l'axe du message lui-même, pas celui de la session à cette heure.
      if (data) welcomeCall = maestroCall(e.props.text, roadmapAxes(data.tasks))
      const opened = data?.shorten(openingBrand({ text: e.props.text, source: data.source, tasks: data.tasks, maestroTasks: data.maestroTasks }))
      if (!data || !opened) {
        if (welcomeCall && !welcomeCall.scan) void noteWelcomeCard($, 'failedAt', data ? 'pas de carte' : 'roadmap illisible')
        return next(e)
      }
      // « Maestro » seul ouvre l'accueil (#141) : le bonjour, les chiffres et les boutons ; « Maestro <axe> », compté sur l'axe.
      const welcome = opened.kind === 'maestro' && welcomeCall && !welcomeCall.scan ? await welcomeOf($, data, welcomeCall.axis) : undefined
      // Le choix du bouton de la grille (#335) : lu ici, son écriture redessine la carte.
      if (welcome?.activity) welcome.activity = { ...welcome.activity, mode: await readWelcomeGridAtom($) }
      const brand = welcome ? { ...opened, welcome } : opened
      const card = brandTree($, e, brand, tinted(data.palette, e.surface), 'card', todayOf(await $.clock.now()))
      if ('welcome' in brand && brand.welcome) void noteWelcomeCard($, 'drawnAt')
      if (!e.props.isExpanded || brand.kind === 'maestro') return card
      const { Box, Text } = $.ui.resolve(e)
      return (
        <Box flexDirection="column" gap={SPACE.block}>
          {card}
          <Text size="footnote" color={tinted(data.palette, e.surface).text2} wrap="wrap">{e.props.text}</Text>
        </Box>
      )
    } catch (err) {
      // Une carte d'accueil en panne : « Maestro » passera par Claude tant qu'elle n'aura pas reparu (#153).
      const reason = err instanceof Error ? err.message : String(err)
      $.ui.log(`roadmap : carte d'ouverture non dessinée (${reason})`, { to: 'debug' })
      if (welcomeCall && !welcomeCall.scan) void noteWelcomeCard($, 'failedAt', reason)
      return next(e)
    }
  })

  // Les lignes « - Roadmap : #N … » du compte rendu (#244), dessinées en une carte par tâche (#371, maquette A2 v3) :
  // l'échéance relative, qui tient la tâche, sa place dans la chaîne et un clic (une mise à jour ne se dessine plus, #753)
  // qui ouvre sa fiche. Sans ligne, résumé de bloc ou lecture en panne, le message garde son dessin : le texte reste lisible.
  // RM-906 : la ligne fixe d'un réveil sans rien pour la personne ne se dessine pas, au Mac comme en cloud ; un mot de plus la rend.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (await inCloud($)) return cloudMessage($, e, next)
    if (isQuietLine(e.props.text)) return hiddenRow($.ui.resolve(e))
    if (e.props.isSummary) return next(e)
    const whole = splitWritten(e.props.text)
    if (!whole.some(part => part.kind === 'cards')) return next(e)
    try {
      const source = knownSource === undefined ? await sourceNow($) : (knownSource ?? undefined)
      if (!source) return next(e)
      const [stamp, titlesVersion, themeStamp, retry, liveVersion] = await Promise.all([readStampAtom($), readTitlesVersionAtom($), readThemeStampAtom($), readRetryAtom($), readLiveVersionAtom($)])
      const data = await paneData($, source, [stamp, titlesVersion, themeStamp, retry].join('|'), liveVersion)
      if (typeof data.open === 'string') return next(e)
      const tasks = [...data.open, ...data.done]
      const now = await $.clock.now()
      // Les cartes fermées par la croix se lisent dans la même passe : la lecture abonne le dessin, qui reprend à l'écriture.
      const storedClosed = await storeGet($, CLOSED_KEY).catch(() => undefined)
      const fingerprint = hashLabel(e.props.text)
      // #753 : une mise à jour ne se dessine plus (ni carte ni ligne) : la mémoire de l'avant n'a plus à se lire ici.
      // #495 : une « ajoutée » non plus, sauf la carte d'un thème (une mère ouverte) ; seule la carte native de l'app sert à lancer.
      const isTheme = (id: string) => { const t = tasks.find(x => x.id === id); return t !== undefined && !t.done && isMother(t, tasks) }
      const parts = withoutNew(withoutUpdated(withoutClosed(whole, fingerprint, closedKeys(storedClosed))), isTheme)
      // Qui tient la tâche : ce que le module sait déjà des sessions (jamais un nouvel appel d'outil).
      // La session qui tient chaque tâche : le bouton de sa carte l'ouvre, par le chemin de « Ouvrir la session » de la fiche.
      const sessions = new Map<string, LiveEntry>()
      const who = (t: Task): WrittenWho | undefined => {
        const found = t.done ? undefined : trackedSession(source, t, data.live, data.ignored, now)
        if (!found) return undefined
        if (t.id !== undefined) sessions.set(t.id, found.entry)
        return found.entry.sessionId !== undefined && runningBySession.get(found.entry.sessionId) === false ? { text: "t'attend", tone: 'soon', session: true } : { text: 'en session', tone: 'live', session: true }
      }
      // Les bilans : ce que le panneau a déjà en mémoire (`paneData`), jamais une nouvelle lecture.
      const cards = (lines: WrittenLine[]) => writtenCards(lines, tasks, { short: t => shownTitle(t, data.titles), today: todayOf(now), me: source.me, who, bilans: data.bilan.bilans })
      const openSessionOf = (id: string) => {
        const entry = sessions.get(id)
        void (entry ? openSession($, entry) : openTaskFiche($, source, id))
      }
      return drawWrittenMessage($.ui.resolve(e), parts, cards, tinted(data.palette, e.surface), { open: id => void openTaskFiche($, source, id), openSession: openSessionOf, close: id => void storeGet($, CLOSED_KEY).catch(() => undefined).then(stored => storeSet($, CLOSED_KEY, keepClosed(stored, `${fingerprint}:${id}`) as StoreValue)).then(() => updateRetryAtom($, v => v + 1)) })
    } catch (err) {
      $.ui.log(`roadmap : cartes des tâches écrites non dessinées (${err instanceof Error ? err.message : String(err)})`, { to: 'debug' })
      return next(e)
    }
  })

  // La barre de Maestro au-dessus de la saisie (RM-847, lot G) : chez lui seulement, une ligne, la plus pressante, ou rien ;
  // sinon la place reste à l'app. Jamais pendant un sondage ; la boîte de fin qui pose une question prend sa place (l'app).
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    setBandAsked({ survey: e.props.hasSurvey })
    if (e.props.hasSurvey) return next(e)
    try {
      const found = await readBar($)
      if (!found) return next(e)
      const { bar, source } = found
      const now = await $.clock.now()
      const press = () => {
        if (bar.kind === 'compact') void compactFromBand($)
        else if (bar.kind === 'stuck') void openSession($, { sessionId: bar.entry.open as string, startedAt: now, title: `Maestro ${bar.entry.project}` })
        else if (bar.kind === 'guard') void openSession($, { sessionId: bar.sessionId, startedAt: now, title: 'Gardien' })
        else if (bar.kind === 'try') void setVerified($, source, [bar.id], true)
        else if (bar.kind === 'closed') void markBarSeen($, bar.id).then(() => openTaskFiche($, source, bar.id))
        else {
          // #583 : une ligne cloud ouvre sa conversation quand son lien est connu, sinon sa fiche.
          const t = bar.task
          const link = t.cloud ? cloudSessionLinkOf(t) : undefined
          void (link ? openHttpsUrl($, link).catch(() => openTaskFiche($, source, t.id)) : t.sessionId ? openSession($, { sessionId: t.sessionId, startedAt: now, title: t.label }) : openTaskFiche($, source, t.id))
        }
      }
      return barTree($, e, bar, tinted(found.palette, e.surface), { press, ...(bar.kind === 'try' ? { title: () => void openTaskFiche($, source, bar.id) } : {}) }, now, await readZoneGenAtom($))
    } catch {
      return next(e)
    }
  })

  // Le panneau ne reste jamais vide en silence (#220) : une erreur du dessin montre sa carte d'erreur ; un
  // dessin qui dépasse son temps ou un arbre refusé par l'app passe par `.catch`, qui montre la même.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    // Un lancement déposé par un bouton part d'ici, où le hook prompt.submit du plugin tourne (#140).
    sendLaunch($)
    // #496 : le réveil de Maestro par une PR cloud part d'ici aussi, pour la même raison.
    sendWake($)
    paneDrawn($)
    void notePaneDraw($, 'reachedAt')
    const t0 = tick()
    setPerfLoaded(t0)
    setPerfCached(false)
    let tree: RenderElement
    let weighed: ReturnType<typeof weighTree>
    let again = 0
    let built = 0
    try {
      setPaneStage('')
      const drawing = drawPane($, e)
      const drawn = await withinMs($, drawing, PANE_DEADLINE_MS)
      if (drawn === 'late') {
        // Le dessin continue en fond ; « Réessayer » le relance, ses lectures déjà faites gardées (#414).
        drawing.catch(() => undefined)
        return paneFailure($, e, { kind: 'timeout', message: '', stage: paneStage || 'le début du dessin' })
      }
      tree = keepTyping(retireFocusKeys(drawn, focusHeld.epochs), typedFields, tick())
      // Trop gros pour l'app (#414) : le même dessin, avec moins de lignes, ses lignes déjà bâties gardées (RM-847).
      let whole = drawn
      built = perfRowsBuilt
      weighed = weighTree(tree)
      let weight = weighed.kb
      for (; again < 2 && weight > PANE_TARGET_KB && paneLineCap > LINE_CAP_MIN; again++) {
        setPaneLineCap(lighterCap(paneLineCap, weight))
        setPaneStage('un dessin plus léger')
        const lighter = lighterDrawOf(whole)?.() ?? (await withinMs($, drawPane($, e), PANE_DEADLINE_MS))
        if (lighter === 'late') return paneFailure($, e, { kind: 'timeout', message: '', stage: paneStage })
        whole = lighter
        tree = keepTyping(retireFocusKeys(whole, focusHeld.epochs), typedFields, tick())
        weighed = weighTree(tree)
        weight = weighed.kb
      }
      if (weight > PANE_MAX_KB) {
        return paneFailure($, e, { kind: 'heavy', message: `${Math.round(weight)} Ko dessinés, ${PANE_MAX_KB} au plus. Filtre par axe (un clic sur sa ligne, ou « Maestro <axe> »), puis « Réessayer ».` })
      }
    } catch (err) {
      return paneFailure($, e, { kind: 'throw', message: err instanceof Error ? err.message : String(err), ...(err instanceof Error && err.stack ? { stack: err.stack } : {}) })
    }
    notePerf(t0, weighed, { again, rebuilt: perfRowsBuilt - built }, e.props.scroll)
    setPaneRetryMs(0)
    void notePaneDraw($, 'drawnAt')
    return tree
  }).catch(async ($, e, next) => paneFailure($, e, { kind: next.error.kind, message: next.error.message ?? '' }))

  // Le défilement du panneau, relevé : le moteur pose la fenêtre (#106). Celui de la personne fait
  // quitter l'élément qu'elle tenait (#154) : sa clé change, l'app ne remonte plus jusqu'à lui.
  on('ui.scroll', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const t0 = tick()
    const result = await next(e)
    noteScroll(e, result, tick() - t0)
    // #522 : un défilement de la personne est un geste.
    if (e.origin.kind === 'person') gesture($)
    // L'heure du moteur (#751), lue seulement quand un élément est tenu : l'horloge du module est figée au banc.
    if (e.origin.kind === 'person' && result.deny === undefined && focusHeld.held !== undefined && e.by !== 0) retireHeldFocus(focusHeld, e.by, await $.clock.now())
    return result
  })

  // Le focus du panneau, relevé avec la réponse du moteur (#111), et l'élément tenu retenu (#154).
  on('ui.focus', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    noteFocus(e, result)
    if (result.deny === undefined) noteHeldFocus(focusHeld, e.element, e.element === undefined ? undefined : await $.clock.now())
    return result
  })

  // #767 : le volet Réglages, redessiné à chaque cran, faisait remonter la fenêtre jusqu'à l'élément tenu (un On / Off
  // du haut) que l'app refocalise sans `preventScroll`. Les mêmes gardes que le panneau (#154, #228, #751), à part.
  on('ui.render', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e) =>
    retireFocusKeys(
      await drawSettings($, e, tinted(await paletteOf($), e.surface), await settingsProject($), {
        get: () => storeGet($, MISSING_OPTIONS_KEY),
        set: value => storeSet($, MISSING_OPTIONS_KEY, value),
      }),
      settingsFocusHeld.epochs,
    ),
  )
  on('ui.scroll', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    if (e.origin.kind === 'person' && result.deny === undefined && settingsFocusHeld.held !== undefined && e.by !== 0) {
      retireHeldFocus(settingsFocusHeld, e.by, await $.clock.now())
    }
    return result
  })
  on('ui.focus', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    if (result.deny === undefined) noteHeldFocus(settingsFocusHeld, e.element, e.element === undefined ? undefined : await $.clock.now())
    return result
  })
  on('ui.select', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e, next) => {
    if (await inCloud($)) return next(e)
    const result = await next(e)
    if (e.surface === 'desktop') retireActedFocus(settingsFocusHeld, e.element)
    return result
  })
  on('ui.render', { component: 'Pane', requestId: CONTROL_PANE }, async ($, e) => drawControl($, e, tinted(await paletteOf($), e.surface), controlDeps($)))
}
