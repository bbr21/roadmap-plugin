// Le dessin du panneau (#646) : `drawPane`, sorti de register.tsx, qui frôlait la limite de taille d'un module du
// moteur (1 048 576 octets). Il lit l'état et les aides de socle.tsx, et écrit l'état par ses fonctions `setX`.

import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'
import type { ShortTitle, View } from '../types'
import { SENT_CLOSED_MS, sentClosedSay } from './envoi'
import {
  AXIS_THEME,
  axisColor,
  barCuts,
  barIcon,
  axisSwatchIcon,
  pillIcon,
  liveDotIcon,
  placesIcon,
  checkIcon,
  clockIcon,
  fadeIcon,
  foldArrowIcon,
  chainRowIcon,
  treeMotherRowIcon,
  treeChildRowIcon,
  reachRowIcon,
  ROW_REACH_PX,
  treeAloneRowIcon,
  TREE_CHILD_PX,
  TREE_MARK_PX,
  TREE_FOLD_PX,
  treeFoldIcon,
  MARK_SQUARE_PX,
  MARK_SQUARE_CENTER,
  axisHeadIcon,
  sectionRuleIcon,
  bandGlyphIcon,
  progressIcon,
  squareCheckRowIcon,
  cancelRowIcon,
  squareArmedRowIcon,
  squareGhostRingIcon,
  calendarDayIcon,
  DAY_CELL_PX,
  squareCheckMoveIcon,
  squareRowIcon,
  cornerIcon,
  rowMark,
  chevronIcon,
  controlIcon,
  lockIcon,
  handIcon,
  mergeIcon,
  folderIcon,
  alertIcon,
  playIcon,
  externalIcon,
  browserIcon,
  closeIcon,
  envelopeTile,
  documentIcon,
  imageIcon,
  archiveIcon,
  cloudIcon,
  computerIcon,
  bellIcon,
  cloudTints,
  unplugIcon,
  unarchiveIcon,
  pencilIcon,
  priorityIcon,
  PRIORITY_PX,
  gearIcon,
  discIcon,
  mixOver,
  ringIcon,
  ruleIcon,
  undoCountIcon,
  fullWidth,
  spinnerIcon,
  stepsBarIcon,
  deliveryRailIcon,
  squareIcon,
  lateDotIcon,
  LATE_DOT_PX,
  viewIcon,
  STROKE,
  gaugeIcon,
  FAMILY_MARK_PX,
  familyChevronIcon,
  familyCase,
  familyLeadIcon,
  familyRowIcon,
  donutIcon,
  PANE_PILL_MAX,
  wrapPillIcon,
  textColumnPx,
  textWidth,
} from './icons'
import type { PillMark } from './icons'
import { asleepIn, asleepLabel } from './endormies'
import { cardOf, HOME_CALM, HOME_CARDS, HOME_DAY, HOME_DAY_LINES, HOME_LINES, HOME_THEMES, homeOf, LOOSE_THEME, near, SUBJECT_DOCS, subjectDoc, subjectDocs, subjectParts, themesIn, waitEnd } from './accueil'
import type { HomeCard, HomeInput } from './accueil'
import { avancementOf, type LotRow } from './avancement'
import type { Mark, StepsView } from './avancement'
import { AFTER_SHOWN, afterCount, afterRows } from './et-apres'
import type { AfterState } from './et-apres'
import { CLEAR, MIX, PX, RADIUS, SIZE, SPACE, TEXT, veil } from './tokens'
import { friseSvg, isNarrow, sameWhen, WHEN_LAST, whenOf } from './frise'
import type { When } from './frise'
import { triDays, triQueue, triSay, withHeld } from './tri'
import { openControl } from './controle'
import { cloudAllowedNow, openSettings, readCloudAllowed } from './reglages'
import {
  CELL_PX,
  UNKNOWN_COLUMNS,
  paneRowPx,
  SEARCH_FIELD_PX,
  SEARCH_SUBMIT_PX,
  searchRoom,
  squareHitWidth,
  TREE_LEAD_CELLS,
  ageLabel,
  sinceLabel,
  paneFocus,
  axisOrder,
  daysBetween,
  durationLabel,
  dueLabel,
  findSelected,
  cardFolded,
  cardSummary,
  chainOf,
  ficheCards,
  missionBullets,
  missionShown as missionVisible,
  MISSION_FOLD,
  finCard,
  codeKeptWhole,
  foldCell,
  livreOfNote,
  recapKey,
  recapOf,
  pitchKey,
  pitchOf,
  liveSince,
  missionShort,
  stepMinutes,
  stepTimes,
  bilanRows,
  columnLabel,
  changesCard,
  changesKey,
  durationView,
  spanLabel,
  timingKey,
  timingOf,
  changesOf,
  batchDays,
  monthGrid,
  pickPrune,
  undoSay,
  undoDue,
  numberLabel,
  shiftMonth,
  taskBrandOf,
  DONE_TREE_PREFIX,
  doneRight,
  DONE_DAYS_STEP,
  doneTree,
  doneWindow,
  doneWindowDays,
  groupingOf,
  nextGrouping,
  groupingLabel,
  byTree,
  doneBeforeLabel,
  viewKeeps,
  axisTree,
  BAND_LINES,
  BAND_LINES_FOUND,
  BAND_LINES_MANY,
  bandWindow,
  moreLabel,
  bandLook,
  bandQuiet,
  dayTree,
  deadlineTree,
  ownerTree,
  numberTree,
  blockerOf,
  closeCaption,
  isRoutine,
  isMother,
  routineDue,
  entrustedNote,
  editableFields,
  editPlace,
  declaredAxes,
  withParentDates,
  parentRowTask,
  bandsOf,
  keyPills,
  axisPillText,
  fitRowPills,
  pxCells,
  CLOUD_WORDS_CELLS,
  deliveredCount,
  ROW_STEPS,
  rowStepsCells,
  cachedTitle,
  fallbackTitle,
  openedLabel,
  selectionOf,
  shortDate,
  doneLabel,
  firstPrereq,
  prereqsOf,
  missingPrereqs,
  projectSettings,
  chainHead,
  chainSteps,
  groupingData,
  unlockedBy,
  whyFresh,
  whyKey,
  whyOf,
  listPills,
  lotPills,
  stoppedLotsTask,
  oncePerTask,
  sortTasks,
  hashLabel,
  keyPart,
  fileLinks,
  integerShares,
  mainCheckout,
  clip,
  attendWho,
  shortAttend,
  matches,
  taskKey,
  taskLabel,
  idRef,
  searchSummary,
  searchTasks,
  searchTree,
  shownLines,
  sessionTitleId,
  sessionTitleKind,
  isMaestroSession,
  liveBlockRows,
  bareTitle,
  remotePill,
  ficheQueuePill,
  queueMarks,
  doneViewOn,
  todayOf,
  toggleFold,
  unlocksOf,
  sessionRowFit,
  deliveryPasses,
  passesShown,
  passLabel,
  passRow,
  blockWord,
  cloudPrOf,
  cloudSessionLinkOf,
  cloudWords,
  zoneDrawn,
  zoneKeyOf,
  closedWhen,
  finishedLabel,
  finishedOpenSessions,
  isAbandoned,
  isMovedElsewhere,
  CHECK_OVERLAY,
  treeNumberCells,
  AGE_CELLS,
  splitRowPills,
  treeSteps,
  treeDepartment,
  foldAllView,
  sectionFold,
  subtaskFold,
  zoneLabel,
  ZONE_VEIL_CELLS,
  duePill,
  AUTO_BLOCKED,
  taskSessionState,
  brandStateOf,
  stateBand,
  relaunchOf,
  stepsClosed,
  stepsView,
  dayFilterQuiet,
  retirePressedFocus,
  isDueSoon,
  isPriority,
  matchesWho,
  peopleOf,
  waitingCount,
  groupings,
  PLUGINS_LINK,
  PLUGINS_URL,
  footNote,
  waitNote,
  detailsStory,
  familyOf,
  batchFamily,
  withOpenKids,
  heldKids,
  heldKidsSay,
  familySay,
  srcFile,
  AXIS_NAMES,
  axisName,
  axisPalette,
  axisSlug,
  RANGER,
  VIEW_ICONS,
  HOME_VIEW,
  natureOf,
  withoutNumbers,
  inWhen,
  onlyLabel,
  rareFilters,
  rareOf,
  rareTest,
  whenCell,
  whenLabel,
  whenLabels,
  whenNames,
  whenSays,
} from './parse'
import type {
  BrandTask,
  Grouping,
  FicheCard,
  EditField,
  EditPlace,
  BatchChange,
  DoneUndo,
  EditSpec,
  AxisItem,
  ChainStep,
  TreeBlock,
  Pill,
  TaskSessionRow,
  Sessions,
  CloudPr,
  Task,
  FinishedSession,
  ChildStatus,
  WaitNote,
  QueueMark,
} from './parse'
import {
  BAND_MARK_WORDS,
  BAR_HIT,
  FRISE_HIT,
  BUTTON_HIT_ROWS,
  CANCEL_BUSY,
  CORNERS,
  DONE_SEGMENT,
  DONUT_HIT,
  DRAFT_LABEL_CELLS,
  DURATION_DONUT,
  LAUNCHED,
  LAUNCHING,
  LINE_CAP,
  ROW_BUDGET,
  ROW_BUDGET_AXIS_PILL,
  SAVE_BUSY,
  SEARCH_MAX,
  SESSION_ROWS,
  THUMB,
  TODAY_RECURRING,
  ZONE_LIMIT,
  ROW_ZONE_LIMIT,
  aheadBySession,
  applyAxisMoves,
  applyBatch,
  archiveFinished,
  archiveSelf,
  archiveSession,
  archiveTaskRow,
  archivedSessionIds,
  askDone,
  askJudge,
  askReopen,
  axisCount,
  axisKeepsState,
  batchDueWord,
  behindDraw,
  brandTree,
  cancelReason,
  cancelSentClose,
  cancelUndo,
  caseClick,
  checkMoveOf,
  clearDrafts,
  clearPick,
  cloudQuietWord,
  cloudReachable,
  cloudRowFiche,
  cloudRowSteps,
  cloudTasksOf,
  confirmClose,
  confirmField,
  countRowBuilt,
  createdBySession,
  currentPr,
  doseView,
  editDrafts,
  faint,
  files,
  finishedBatch,
  finishedFolded,
  flushTri,
  flushUndo,
  holdTri,
  pressTri,
  skipTri,
  undoTri,
  focusHeld,
  ghostPressKeys,
  knownSource,
  launchCloud,
  launchExtra,
  launchOf,
  launchRoutine,
  launchSession,
  launchTargetOf,
  learnCreated,
  listedSessionRows,
  loadMaestros,
  loadRecoDocs,
  loadRepoReach,
  loadSessionVersion,
  mergedIdsOf,
  missingSearch,
  openCloudPr,
  openFile,
  openHttpsUrl,
  openMockup,
  openSession,
  openWritten,
  ownSession,
  paletteOf,
  followsColor,
  roundEdge,
  tinted,
  paneBrand,
  paneCapView,
  paneData,
  paneLineCap,
  paneStage,
  parentAsked,
  parentIsMaestro,
  parentMaestro,
  pendingFor,
  perfLoaded,
  pressAxis,
  pressDone,
  pressTheme,
  pressView,
  pressWhen,
  pressHandlers,
  pressKey,
  prsOfDelivered,
  queueSubmit,
  queueWanted,
  readAttachments,
  readSubjectDocs,
  readCheckMoveAtom,
  readCloudPrs,
  readDraft,
  readFicheDocs,
  readFicheResume,
  readBornKept,
  openDoc,
  readFicheLots,
  lastActivityOf,
  resumeLotsTask,
  readFocusFacts,
  readLinks,
  readLiveVersionAtom,
  readMockupPage,
  readOr,
  readOwnSession,
  readQueue,
  readRecoStampAtom,
  readRemoteFacts,
  readRetryAtom,
  readScanNoteAtom,
  readSearchAtom,
  readStampAtom,
  readSteps,
  readThemeStampAtom,
  readTitleNoteAtom,
  readTitlesVersionAtom,
  readVersionNoteAtom,
  readViewAtom,
  readZoneGenAtom,
  recoOf,
  refreshAhead,
  refreshAll,
  reloadPlugin,
  reopenSession,
  repoReach,
  runningBySession,
  runningCloudTasksOf,
  saveAxisEdit,
  sessionBrandOf,
  setAxisKeepsState,
  setCancelReason,
  setFinishedFolded,
  setLaunchExtra,
  setLaunchTarget,
  setMissingSearch,
  setPaneCapView,
  setPaneLineCap,
  setPaneStage,
  setParentAsked,
  setPerfLoaded,
  setQueueWanted,
  setVerified,
  setView,
  settings,
  shownStatus,
  shownTitle,
  sinceOf,
  sourceNow,
  sourceTitle,
  startUndo,
  storeGet,
  noteTouched,
  readTouches,
  switchMaestroToBypass,
  switchToBypass,
  taskSessionOf,
  tick,
  togglePriority,
  trackedSession,
  triSent,
  undoAwaiting,
  undoWriting,
  unsentClose,
  updateLiveVersionAtom,
  updateLocal,
  updateRetryAtom,
  updateSearchAtom,
  zones,
} from './socle'
import type { Attachment, TreeMark } from './socle'

/** Les faites d'un sujet montrées, une fois dépliées, avant « Voir les N autres » (RM-834). */
const DONE_SHOWN = 10
/** Les lignes d'une page de « N en sommeil » (RM-873, lot E) : le gros sujet tout déplié reste sous `PANE_TARGET_KB`. */
const SLEEP_PAGE = 20
// En lignes de texte (20 px) : l'écart de 2 px entre deux lignes de la liste, et les 24 px de leur marque (RM-867, lot H).
const ROW_GAP = 0.1
const ROW_MARK_LINES = 1.2

/** La colonne des étiquettes de Détails (RM-398), en px : « Texte d'origine » y tient. */
const DETAIL_LABEL_PX = 96

/**
 * Un dessin de la liste trop lourd pour l'app se refait avec moins de lignes (#414) : cette fonction, gardée avec son
 * arbre, ne refait que le plan des lignes et l'assemblage (RM-847). Ses lectures, ses calculs et ses lignes déjà
 * bâties resservent, le temps de ce dessin seulement. Absente d'une fiche, et de la vue Faites, dont la fenêtre de
 * jours suit elle aussi le plafond : elles se redessinent en entier.
 */
const lighterDraws = new WeakMap<object, () => RenderElement>()
export function lighterDrawOf(drawn: RenderElement): (() => RenderElement) | undefined {
  return typeof drawn === 'object' && drawn !== null ? lighterDraws.get(drawn) : undefined
}

export async function drawPane($: EngineInterface, e: RenderInput<'Pane'>): Promise<RenderElement> {
  // Les gestionnaires de clic ne se vident pas ici : un rendu attend ses lectures, et un clic
  // arrivé pendant ce temps ne trouvait plus son bouton. Chaque rendu réécrit ceux qu'il dessine.
  const { Box, Text, Button, Link } = $.ui.resolve(e)
  const resolved = $.ui.resolve(e)
  // Le champ de saisie n'existe pas sur toutes les surfaces : sans lui, pas de consigne.
  const Input = 'Input' in resolved ? resolved.Input : undefined
  // Le menu « Ranger » et ses filtres rares ; sans lui (l'application mobile), des boutons.
  const Select = e.surface !== 'mobile' && 'Select' in resolved ? resolved.Select : undefined
  const SvgEl = e.surface === 'terminal' ? undefined : $.ui.resolve(e).Svg
  // Les coins arrondis d'une Box à fond : quatre masques de la couleur qui l'entoure, posés dans
  // ses coins (une Box n'a pas d'arrondi). Rien au terminal.
  // Quand le panneau suit la couleur de l'app (RM-847, lot B), un filet rond invisible à la place (`roundEdge`).
  const follows = followsColor(e.surface)
  const rounded = roundEdge(follows)
  // Tout fond coloré a un rayon, au survol compris, et un bouton ne touche jamais le bord de son fond (RM-867, lot H,
  // demande de BBR) : le même filet rond et invisible, quelle que soit la couleur du panneau. Il s'écrit avant les marges.
  const edge = SvgEl ? roundEdge(true) : {}
  // Un bandeau qui porte des boutons : 4 px d'air autour d'eux.
  const band = SvgEl ? { ...edge, paddingLeft: SPACE.indent, paddingRight: 'xs', paddingY: 'xs' } as const : { paddingX: SPACE.indent }
  // Une cale : un Svg de 1 px de large et de la hauteur voulue, qui fixe la hauteur d'une ligne au
  // pixel près (une unité verticale vaut une ligne de texte, un pas d'espacement ne se règle pas).
  // Un Svg sans `alt` ne se dessine pas. Rien au terminal.
  const strut = (tall: number, framed = false) => {
    // Une Box arrondie par son filet a 1 px de plus en haut et en bas : sa cale les rend.
    const height = framed && follows ? tall - 2 : tall
    return SvgEl ? <SvgEl source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${height}"/>`} alt="espace" width={1} height={height} /> : null
  }
  const corners = (radius: number, around: string) =>
    SvgEl && !follows
      ? CORNERS.map(([corner, at]) => (
          <Box position="absolute" {...at}>
            <SvgEl source={cornerIcon(corner, radius, around)} alt="coin" width={radius} height={radius} />
          </Box>
        ))
      : null
  const pathChip = (path: string, bg: string, around: string) => (
    <Box {...rounded} alignSelf="flex-start" paddingX={SPACE.indent} backgroundColor={bg}>
      {corners(RADIUS.chip, around)}
      <Text mono size="caption" wrap="wrap">{path}</Text>
    </Box>
  )

  // La source se relit quand le titre de la session arrive ou change : « #N · … » cherche sa tâche (#213).
  setPaneStage('la fiche de la session')
  const ownTitle = (await readOwnSession($)).title
  setPaneStage('la source de la roadmap')
  const fromDisk = knownSource === undefined || sourceTitle !== ownTitle ? await sourceNow($) : (knownSource ?? undefined)
  // Les axes enregistrés et pas encore écrits (#354) : leur nom et leur couleur se montrent aussitôt.
  const pendingAxes = fromDisk ? pendingFor(fromDisk)?.axes ?? [] : []
  const source = fromDisk && pendingAxes.length > 0 ? { ...fromDisk, axes: applyAxisMoves(fromDisk.axes, pendingAxes) } : fromDisk
  if (!source) {
    // Pas de roadmap pour le dossier de la session : ce qui en déclare une.
    const p = tinted(await paletteOf($), e.surface)
    return (
      <Box flexDirection="column" gap={SPACE.block} paddingX={SPACE.screen} paddingTop="sm">
        {SvgEl && <SvgEl source={folderIcon(p.text2)} alt="dossier" width={24} height={24} />}
        <Text weight="semibold">Pas de roadmap pour ce dossier</Text>
        <Text color={p.text2}>
          Le panneau s'ouvre seul dans un projet qui a une roadmap : un ROADMAP.md à sa racine, un .claude/roadmap.json qui dit où elle est, ou un projet déclaré dans ~/.claude/roadmap-perso.json. La skill onboarding la pose. Puis tape /roadmap.
        </Text>
        {pathChip(await $.session.root(), p.btn, p.bg)}
      </Box>
    )
  }

  // #622 : le dépôt joignable se lit dès le premier dessin, une fois par projet : la fiche ouverte ensuite le sait déjà.
  // RM-625 : cloud coupé, rien ne se lit du dépôt.
  void cloudAllowedNow($).then(on => (on ? loadRepoReach($, source) : undefined))

  // Toutes les lectures d'état d'un coup : une à une, chacune attendait la précédente. Les quatre
  // premières ne servent qu'à redessiner (empreinte des fichiers, titres courts, thème, « Réessayer »,
  // sessions suivies) et disent si les données gardées en mémoire valent encore.
  setPaneStage("l'état du panneau")
  const [stamp, titlesVersion, themeStamp, retry, liveVersion, view, search, titleNote, zoneGen, now, scanNote] = await Promise.all([
    readStampAtom($), readTitlesVersionAtom($), readThemeStampAtom($), readRetryAtom($), readLiveVersionAtom($),
    readViewAtom($), readSearchAtom($), readTitleNoteAtom($), readZoneGenAtom($), $.clock.now(), readScanNoteAtom($),
    // Lu pour être redessiné à la fin d'un mouvement de case (#182), sans relire les fichiers.
    readCheckMoveAtom($),
    // #416 : l'interrupteur Cloud | Mac et la reco lue redessinent sans relire les fichiers.
    readRecoStampAtom($),
  ])
  const {
    axis: axisRaw, attend: attendRaw, who: whoRaw = 'all', moreFilters = false, showDone: doneChosen, groupBy, selected, openGroups, closedGroups, moreGroups,
    launchNote, launched, openNote, openAt = '', conclusionOpen, missionOpen = '', whyAsked = '', draftOpen = '', draftFolded = '', reopenAsk = '', cancelAsk = '', closeKind = 'abandon', cancelNote = '',
    editing: editingKey = '', editOpen = '', editSaved = '', editNote = '', editField = '', foldedCards = [], openedCards = [], gaugePick = '', briefOpen = '',
  } = view
  // Le plafond de lignes (#414) repart quand les filtres changent : une vue plus légère reprend ses lignes.
  const capView = [view.axis, view.attend, (view.when ?? []).join('-'), view.theme, view.who ?? 'all', view.showDone, view.groupBy, search.trim() !== '', view.selected ?? '', view.doneDays ?? DONE_DAYS_STEP].join('|')
  if (capView !== paneCapView) {
    setPaneCapView(capView)
    setPaneLineCap(LINE_CAP)
  }
  let lineCap = paneLineCap
  setPaneStage('les fichiers de la roadmap')
  const data = await paneData($, source, [stamp, titlesVersion, themeStamp, retry].join('|'), liveVersion)
  const { bilan: bilanData, titles, live: liveEntries, ignored } = data
  const palette = tinted(data.palette, e.surface)
  // La case choisie d'un sélecteur : creusée jusqu'au fond, ou relevée d'un voile quand le fond n'est pas connu.
  const segmentOn = follows ? palette.sel : palette.bg
  // Les autres ne peignent rien : un voile de plus sur celui de la piste les ferait ressortir (RM-863). Leur survol reste
  // sous le relief de la case choisie.
  const segmentHover = follows ? palette.hover : palette.btnHover
  const [versionKept, ownVersion] = await Promise.all([readVersionNoteAtom($), loadSessionVersion($)])
  // La note du dernier « Rafraîchir » vit dans l'état de la session, qui survit au rechargement du module :
  // seule celle que ce module a écrite se montre, sinon le pied dit la version du module chargé (#505).
  const versionCheck = footNote(versionKept, ownVersion)
  const searching = search.trim() !== ''
  const today = todayOf(now)
  const me = source.me
  // La clé d'une zone de clic, à la génération courante ; son premier dessin compte pour la relance.
  const zoneKey = (base: string, module: string) => {
    zoneDrawn(zones, module, now)
    return zoneKeyOf(zones, base, zoneGen)
  }

  const paths = files(source)
  const open = data.open
  if (typeof open === 'string') {
    // Fichier introuvable ou illisible : le chemin, l'erreur, un nouvel essai.
    return (
      <Box flexDirection="column" gap={SPACE.block} paddingX={SPACE.screen} paddingTop="sm">
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {SvgEl ? <SvgEl source={alertIcon(palette.late)} alt="erreur" width={SIZE.icon.md} height={SIZE.icon.md} /> : <Text color="error">!</Text>}
          <Text weight="semibold">Lecture impossible</Text>
        </Box>
        <Text color={palette.text2}>Le fichier de la roadmap est introuvable ou illisible.</Text>
        {pathChip(paths.open, palette.btn, palette.bg)}
        <Text mono size="caption" color={palette.late}>{open}</Text>
        <Box flexDirection="row" alignItems="center" gap={SPACE.textButtons} marginTop="sm">
          <Box key="retry-row" {...rounded} paddingX={SPACE.indent} paddingY="xs" alignItems="center" backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }}>
            {corners(RADIUS.control, palette.bg)}
            <Button key="retry" plain label="Réessayer" onPress={() => void updateRetryAtom($, v => v + 1)} />
          </Box>
          <Text size="caption" color={palette.text2}>Nouvel essai seul toutes les 15 s</Text>
        </Box>
      </Box>
    )
  }
  const done = data.done

  // Dans une session « #N · … » : la fiche de sa tâche plutôt que toute la roadmap (#137, #142) ; Maestro,
  // toujours la liste ; sa tâche introuvable partout, l'alerte, jamais la liste en silence (#213).
  setPaneStage('les sessions')
  const own = await readOwnSession($)
  const titleId = sessionTitleId(own.title)
  // Lancée par Maestro (#233) : sa fiche seule. Demandé une fois au premier dessin d'une session « #N · … »,
  // sans attendre le premier message ; ensuite, les hooks le tiennent.
  if (titleId !== undefined && !parentAsked) {
    setParentAsked(true)
    await behindDraw($, parentIsMaestro($))
  }
  const ownBrand = await sessionBrandOf($)
  const isMaestro = isMaestroSession(own.title) || (own.id !== undefined && (await loadMaestros($))[own.id] !== undefined)
  const child = parentMaestro && !isMaestro
  const focus = paneFocus(ownBrand?.brand, view, { ...(titleId !== undefined ? { titleId } : {}), isMaestro, child })
  const focusBrand = ownBrand?.brand.kind === 'task' && focus === 'task' ? ownBrand.brand : undefined
  if (focus === 'missing' && titleId !== undefined) {
    const others = (missingSearch?.id === titleId ? missingSearch.names : [source.name]).filter(n => n !== source.name)
    const where = others.length > 0 ? `absente de la roadmap de ${source.name} et des autres projets (${others.join(', ')})` : `absente de la roadmap de ${source.name}`
    const retryMissing = () => {
      setMissingSearch(undefined)
      void sourceNow($).then(() => updateRetryAtom($, v => v + 1))
    }
    return (
      <Box flexDirection="column" gap={SPACE.block} paddingX={SPACE.screen} paddingTop="sm">
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {SvgEl ? <SvgEl source={alertIcon(palette.late)} alt="introuvable" width={SIZE.icon.md} height={SIZE.icon.md} /> : <Text color="error">!</Text>}
          <Text weight="semibold">{`${taskLabel(titleId, source.prefix)} introuvable`}</Text>
        </Box>
        <Text color={palette.text2} wrap="wrap">{`Cette session travaille sur ${taskLabel(titleId, source.prefix)}, ${where}.`}</Text>
        <Box flexDirection="row" alignItems="center" gap={SPACE.textButtons} marginTop="sm">
          <Box key="missing-retry-row" {...rounded} paddingX={SPACE.indent} paddingY="xs" alignItems="center" backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }}>
            {corners(RADIUS.control, palette.bg)}
            <Button key="missing-retry" plain label="Réessayer" onPress={retryMissing} />
          </Box>
          {/* Chez un enfant de Maestro, pas de chemin vers la liste : elle reste à Maestro (#233). */}
          {!child && (
            <Box key="missing-whole-row" {...rounded} paddingX={SPACE.indent} paddingY="xs" alignItems="center" backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }}>
              {corners(RADIUS.control, palette.bg)}
              <Button key="missing-whole" plain label="Toute la roadmap" onPress={() => void setView($, () => ({ whole: true }))} />
            </Box>
          )}
        </Box>
        <Text size="caption" color={palette.text2}>Nouvel essai seul toutes les 15 s</Text>
      </Box>
    )
  }

  // La date d'un parent est celle de son enfant ouvert le plus proche (#125) : filtres, tri et pastilles la lisent.
  // Le tri du retard (RM-847) : un geste qui attend, ou en cours d'écriture, se voit déjà ; un geste que la roadmap montre
  // est fini. Confié à Claude et pas encore écrit après son délai, il se retire.
  for (const [key, g] of triSent) {
    const task = open.find(t => !t.done && taskKey(t) === key)
    if (now >= g.until || (g.due === undefined ? task === undefined : task?.due === g.due)) triSent.delete(key)
  }
  const triHeld = view.tri?.held ?? []
  const openTasks = withParentDates(withHeld(open.filter(t => !t.done), [...triSent.values(), ...triHeld]))
  // Le filet d'une minuterie perdue, comme le sursis d'une coche.
  if (triHeld.length > 0 && view.tri?.until !== undefined && now >= view.tri.until) {
    const run = () => void flushTri($, source).catch(() => undefined)
    if (typeof setTimeout === 'function') setTimeout(run, 0)
    else void Promise.resolve().then(run)
  }
  // Les annulées à part des faites (#624) : elles restent dans `allTasks` (arbres, chaînes), hors de tout compte de faites.
  const doneTasks = done.filter(t => t.done && !isAbandoned(t))
  const cancelledTasks = done.filter(t => t.done && isAbandoned(t))
  // Le # de l'arbre (#258) : sa colonne à la largeur du plus long numéro, contre la flèche.
  const treeNumCells = treeNumberCells([...openTasks, ...doneTasks, ...cancelledTasks].flatMap(t => (t.id ? [t.id] : [])), Math.max(0, ...[...openTasks, ...doneTasks, ...cancelledTasks].map(t => t.prefix?.length ?? 0)))
  // Toutes faites : les Done par jour, barre verte, plutôt qu'une liste vide (#202).
  const showDone = doneViewOn(doneChosen, openTasks.length, doneTasks.length)
  // Le nom posé à la main (`nom:`, #235) l'emporte sur le titre tiré ; le sujet vient toujours du modèle.
  // Une réponse par task et par dessin (RM-847), comme `sessionOf` et `blockerFor` plus bas : la liste les redemande des milliers de fois.
  const short = oncePerTask((t: Task): ShortTitle => ({ sujet: '…', ...titles[hashLabel(t.label)], titre: shownTitle(t, titles) }))
  const age = (t: Task): number | undefined => (t.ouvert ? daysBetween(t.ouvert, today) : undefined)
  // Une tâche en session : lancée depuis le panneau, session pas archivée. Sans fiche lisible
  // (outil absent ou refusé), on la croit en session 12 heures, sans le garantir.
  setPerfLoaded(tick())
  const sessionOf = oncePerTask(t => trackedSession(source, t, liveEntries, ignored, now))
  // En session : une tâche ouverte qu'une session non archivée travaille (la roue).
  const liveOf = (t: Task) => (t.done ? undefined : sessionOf(t))
  // Une tâche faite dont la session est sûrement ouverte : on peut y retourner, ou l'archiver.
  // Un état inconnu (fiche de session illisible) ne suffit pas : la session est peut-être déjà
  // archivée, et proposer de l'archiver serait faux (2026-10-23).
  const doneSessionOf = (t: Task) => {
    if (!t.done) return undefined
    const found = sessionOf(t)
    return found && found.state === 'open' ? found : undefined
  }
  const isLive = (t: Task) => liveOf(t) !== undefined
  // Une task à lots dont la session s'est arrêtée (#774, lot B2, `stoppedLotsTask`) : « arrêtée » et « Reprendre » sur sa ligne.
  const lotsStopped = (t: Task, letter?: string) => {
    if (!t.lots) return undefined
    const found = liveOf(t)
    // Sans session suivie, « arrêtée » attend que la liste des sessions soit lue : au démarrage du panneau, elle est vide.
    if (!found && runningBySession.size === 0) return undefined
    const sid = found?.entry.sessionId
    return stoppedLotsTask(t, found ? { running: sid !== undefined ? runningBySession.get(sid) : undefined, lastActivity: sid !== undefined ? lastActivityOf(sid) : undefined } : undefined, now, letter)
  }
  // Les notes d'étapes des tâches en session (#143) : la mini-barre et la carte de leur ligne.
  // Avec « Fusionner » ajoutée dans un dossier à git (#191).
  const rowSteps = new Map<string, ChildStatus>()
  setPaneStage('les étapes des sessions')
  await behindDraw($, refreshAhead($, source, openTasks.map(t => liveOf(t)?.entry.sessionId), now))
  await Promise.all(
    openTasks.map(async t => {
      const sid = liveOf(t)?.entry.sessionId
      const found = await readSteps($, sid)
      if (found) rowSteps.set(taskKey(t), shownStatus(found, sid, t.done))
    }),
  )
  // Tâches enchaînées : `après:` désigne la prérequise ; une tâche est bloquée tant qu'elle n'est pas faite.
  const allTasks = [...openTasks, ...doneTasks, ...cancelledTasks]
  // La sélection de la liste (#316) : les tâches choisies encore dans la roadmap.
  const picked = pickPrune(view.picked ?? [], allTasks)
  const pickedSet = new Set(picked)
  // La question d'une coche (#355) : ses tâches encore dans la roadmap.
  const asking = pickPrune(view.confirmDone ?? [], allTasks)
  const askedSet = new Set(asking)
  // Le sursis du dernier « Marquer faite » (#556) : ses lignes restent à leur place, cochées et barrées ; échu, le
  // dessin l'écrit (filet de sécurité d'une minuterie perdue : un module rechargé, une surface sans horloge).
  const undoNow = view.undo
  // La task que la session vient de fermer, email parti (RM-873) : dix minutes.
  const sentNow = view.sentClosed !== undefined && now - view.sentClosed.at < SENT_CLOSED_MS ? view.sentClosed : undefined
  // Une coche confiée à Claude tient jusqu'à son écriture ; jamais venue dans le délai, elle se retire et le dit.
  const lapsed: string[] = []
  for (const [key, until] of undoAwaiting) {
    const task = allTasks.find(t => taskKey(t) === key)
    if (task === undefined || task.done) undoAwaiting.delete(key)
    else if (now >= until) {
      undoAwaiting.delete(key)
      lapsed.push(task.id ? taskLabel(task.id, task.prefix) : `« ${clip(task.label, 30)} »`)
    }
  }
  if (lapsed.length > 0) {
    const say = () => {
      try {
        $.ui.toast(`${lapsed.join(', ')} : pas encore cochée${lapsed.length > 1 ? 's' : ''} par Claude, la coche est retirée.`)
      } catch {
        // pas de toast sur cette surface : la ligne redevenue ouverte le montre
      }
    }
    if (typeof setTimeout === 'function') setTimeout(say, 0)
    else void Promise.resolve().then(say)
  }
  const heldKeys = new Set([...(undoNow?.keys ?? []), ...undoWriting, ...undoAwaiting.keys()])
  if (undoDue(undoNow, now)) {
    const run = () => void flushUndo($, source).catch(() => undefined)
    if (typeof setTimeout === 'function') setTimeout(run, 0)
    else void Promise.resolve().then(run)
  }
  // Un seul calcul des prérequises par tâche : la chaîne prend la première, « Débloque » toutes.
  const prereqsFor = oncePerTask(t => prereqsOf(t, allTasks, x => cachedTitle(x, titles)))
  const prereqFor = (t: Task): Task | undefined => firstPrereq(prereqsFor(t))
  // Un parent bloqué bloque ses enfants (#125) : `blockerOf` dit la prérequise qui bloque, et par quel parent.
  const openById = new Map(openTasks.filter(t => t.id !== undefined).map(t => [t.id as string, t]))
  const parentOf = (t: Task) => (t.parent === undefined ? undefined : openById.get(t.parent))
  const blockerFor = oncePerTask(t => blockerOf(t, prereqFor, parentOf))
  const blocked = (t: Task) => blockerFor(t) !== undefined
  const sortOrder = { isLive, prereqOf: prereqFor }
  const select = (key: string) => () => {
    setLaunchExtra('')
    void setView($, () => ({ selected: key, launchNote: '', openNote: '', openAt: '', cancelAsk: '', cancelNote: '', editing: '', editOpen: '', editSaved: '', editNote: '', editField: '' }))
  }

  // Dessins et couleurs, partagés par la liste et le détail.
  // Sur l'app de bureau (et VS Code, mobile), les couleurs et icônes sont des SVG ; le terminal
  // garde des glyphes. Un bouton impose sa couleur : rien de coloré n'y entre.
  const Svg = e.surface === 'terminal' ? undefined : $.ui.resolve(e).Svg
  // Une note d'attente (#169, maquette A) : une bande bleue aux coins arrondis, la roue, le titre en
  // gras et son explication dessous ; `after` à droite (« Relancer »). Au terminal, le texte seul.
  const waitBand = (key: string, note: WaitNote, after?: RenderElement) => (
    <Box key={key} {...rounded} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY="xs" backgroundColor={Svg ? palette.liveTint : undefined}>
      {corners(RADIUS.control, palette.bg)}
      {Svg && <Svg source={spinnerIcon(palette.liveOn, 16, undefined)} alt="en cours" width={SIZE.icon.md} height={SIZE.icon.md} isInteractive />}
      <Box flexDirection="column" flexGrow={1} flexShrink={1}>
        <Text weight="semibold" color={palette.liveOn}>{note.title}</Text>
        <Text size="caption" color={palette.liveOn} wrap="wrap">{note.detail}</Text>
      </Box>
      {after}
    </Box>
  )
  const elements = $.ui.resolve(e)
  const Client = 'Client' in elements ? elements.Client : undefined
  // Le markdown de la carte Fin (#150) : rendu comme une réponse, code et puces compris.
  const Markdown = elements.Markdown
  // Une zone de clic posée sur une ligne, en dernier enfant (peinte par-dessus) : toute la ligne se
  // clique, et son texte prend sa vraie couleur (un bouton impose la sienne). La légende et les
  // états en ont ; les en-têtes de section aussi, si le total tient sous ZONE_LIMIT (décidé plus
  // bas, une fois les sections connues). Au terminal, les boutons.
  const graphic = Boolean(Client && Svg)
  let headZones = false
  // Les tâches faites dont la ligne porte les boutons de leur session : SESSION_ROWS au plus, les
  // plus récentes ; les autres les gardent dans leur détail.
  let sessionRows = new Set<string>()
  // Les numéros cliquables (tâche avec une session) : une zone chacun, dans ce qui reste sous
  // ZONE_LIMIT après la légende, les états et les boutons de session des faites.
  let numberZones = new Set<string>()
  // Les zones de clic déjà posées dans ce dessin : l'app refuse tout l'arbre qui dessine deux fois la même
  // (« Client "press-…" is drawn twice »), et le panneau restait vide. Chez Caroline, une mère lancée par
  // Maestro, dans le bloc « En cours » et en tête de ses sous-tâches dans la liste (#220) : la seconde
  // fois, son numéro est un texte, et toute zone répétée ne se pose pas.
  const drawnZones = new Set<string>()
  // Ce que la ligne en cours a demandé, et la réponse : une ligne gardée ne ressert que si tout se répond pareil (RM-847).
  let zoneAsks: [id: string, first: boolean][] = []
  // Les zones muettes des lignes, comptées par leur préfixe : une ligne gardée les reprend avec les autres.
  const rowZone = (key: string) => {
    const id = `row:${key}`
    if (!graphic || (!drawnZones.has(id) && [...drawnZones].filter(z => z.startsWith('row:')).length >= ROW_ZONE_LIMIT)) return false
    return firstZone(id)
  }
  const firstZone = (id: string) => {
    const first = !drawnZones.has(id)
    drawnZones.add(id)
    zoneAsks.push([id, first])
    return first
  }
  // Colonnes des chiffres de la légende : 6 et 7 unités ; dans un panneau étroit (moins de 46
  // colonnes, ~360 px), 4 et 5, pour laisser au nom (« Attend un tiers ») la place d'être lu.
  const narrow = ((e.props as { bodyColumns?: number }).bodyColumns ?? 76) < 46
  const numCol = narrow ? 5 : 6
  const shareCol = narrow ? 5 : 7
  // Un nombre de tâches en petite pastille (10 px, fond discret), comme le compte des sections ;
  // estompée avec sa ligne. Au terminal, le nombre seul.
  const countPillWidth = (n: number | string) => pillIcon({ text: String(n), bg: '', fg: '', weight: TEXT.weight.soft, size: TEXT.count, height: SIZE.pill.count }).width
  const countPill = (n: number | string, dim: boolean, ink: string) => {
    if (!Svg) return <Text tabular color={ink}>{String(n)}</Text>
    const pill = pillIcon({ text: String(n), bg: mixOver(palette.sel, palette.clear, MIX.countBg), fg: palette.text2, weight: TEXT.weight.soft, size: TEXT.count, height: SIZE.pill.count })
    return <Svg source={fade(pill.source, dim)} alt={String(n)} width={pill.width} height={pill.height} />
  }
  // Le numéro d'une tâche devant son titre : petit, discret, suivi d'un point de séparation. Hors du
  // bouton, qui imposerait sa couleur au texte.
  // `open` : la tâche a une session ouverte, et un clic sur son numéro y mène.
  // `fit` (#282), dans le groupe de l'arbre qui tient la colonne : `content`, à la largeur de son texte (après la
  // flèche d'une mère) ; `grow`, il prend la place qui reste et se cale à droite (une tâche seule).
  // `pickIt` (#355, maquette C) : le numéro d'une ligne sans session la choisit ; choisi, il passe au bleu, à la même place et à la
  // même taille (RM-867, lot H : sa pastille, plus large que la colonne, grossissait et collait à la flèche).
  // Sur le bureau, sa zone est à la taille du numéro (`textZone`) et le texte seul passe au bleu sous la souris,
  // sans fond ni trait (RM-599, survol 9) ; de même pour le numéro qui ouvre sa session.
  const taskNumber = (id: string, open?: () => void, done = false, fit?: 'grow', pickIt?: { press: () => void; chosen: boolean }, prefix?: string) => {
    // Une fois cliquable par dessin (#220) : la même tâche dessinée deux fois n'a qu'un numéro qui ouvre.
    const opens = open && (graphic ? numberZones.has(id) : true) && firstZone(`num:${id}`) ? open : undefined
    // Une tâche en session garde son numéro qui mène à sa session (#220) : elle se choisit par sa case.
    const picking = opens ? undefined : pickIt
    if (picking && Svg) ghostPressKeys.add(`pick:${id}`)
    const shown = taskLabel(id, prefix)
    const drawn = (
      <Text size="caption" tabular color={picking?.chosen && Svg ? palette.liveOn : done ? palette.text3 : palette.text2} {...(done ? { strikethrough: true } : {})} {...(opens || picking ? { hover: { color: palette.liveOn } } : {})}>{numberLabel(id, pickIt !== undefined, prefix)}</Text>
    )
    return (
      // Sa colonne (#198), calée à droite, sur toutes les lignes : les tags, l'échéance et le titre suivent,
      // alignés ; à la largeur du plus long numéro (#258), dans la liste comme dans la fiche (#259). Un
      // numéro cliquable est un bouton au terminal ; sur le bureau, un texte et sa zone de clic (un bouton
      // imposait sa taille de texte, 2026-10-23). Une faite : gris clair, barré.
      <Box key={`n:${id}`} {...(fit === 'grow' ? { flexGrow: 1 } : { width: treeNumCells })} flexDirection="row" justifyContent="flex-end" alignItems="center" flexShrink={0}>
        {opens && !graphic ? (
          <Button key={`num:${id}`} plain dimColor onPress={opens}>{shown}</Button>
        ) : picking && !Svg ? (
          <Button key={`pick:${id}`} plain dimColor onPress={picking.press}>{picking.chosen ? `[${shown}]` : shown}</Button>
        ) : picking && Svg ? (
          textZone(`pick:${id}`, zoneLabel(shown), drawn, picking.press, { whole: true })
        ) : opens ? (
          // La zone de clic qui ouvre la session, d'une ligne de haut (à 100 % d'un texte, elle tombe à zéro), coupée à la
          // taille du numéro par sa Box.
          <Box key={`zone:num:${id}`} flexShrink={0} minWidth={0} overflow="hidden">
            {drawn}
            {hitOnce(`num:${id}`, opens, 1)}
          </Box>
        ) : (
          drawn
        )}
      </Box>
    )
  }
  // La zone d'un texte, à sa taille (RM-599) : un bouton natif se dessine à la taille de son nom, avec son gris. La
  // Box du texte coupe (`overflow`), et le bouton posé dessus, plus grand qu'elle, s'arrête à ses bords, coupure « … »
  // comprise, sans estimer de largeur. L'app peint son gris arrondi sur tout bouton survolé, carte comprise
  // (`:hover::before`, lu dans son code, lot H de RM-867) : une zone muette posée en dernier prend la souris, et le
  // bouton ne sert plus qu'au clavier. La boîte du bouton est large : à la taille du texte, l'app coupait son nom sans
  // encre par « … », trois points blancs sur chaque numéro (`[data-press-label]`, F362). La zone muette a une ligne de haut et une largeur fixe, coupée par la Box.
  // Le survol du texte tient à la clé de la Box. `whole` : la zone d'un numéro ne cède pas de place. `light` : sans zone
  // muette, pour les têtes de section d'un long dessin, où elle retirerait des jours à la vue Faites (RM-867).
  const textZone = (key: string, label: string, body: RenderElement, onPress: () => void, { whole = false, light = false } = {}) => (
    <Box key={`zone:${key}`} flexShrink={whole ? 0 : 1} minWidth={0} overflow="hidden">
      {body}
      <Box position="absolute" top={0} bottom={0} left={0} width={ZONE_VEIL_CELLS}>
        <Button key={key} plain label={label} onPress={onPress} />
      </Box>
      {!light && rowCover(key, onPress)}
    </Box>
  )
  const rowCover = (key: string, onPress: () => void, rows = 1) => {
    if (!Client || !rowZone(key)) return null
    pressHandlers.set(key, onPress)
    return (
      <Box position="absolute" top={0} left={0} right={0}>
        <Box width={ZONE_VEIL_CELLS} flexShrink={0}>
          <Client key={zoneKeyOf(zones, pressKey(key), zoneGen)} module="./row-hit.tsx" props={{ id: key }} width="100%" height={rows} />
        </Box>
      </Box>
    )
  }
  // `rows` : la hauteur de la zone en lignes de texte (20 px). Sans elle, la zone prend la hauteur
  // de ce qu'elle couvre — sous une ligne (une icône de 16 px), elle tombait à zéro et ne
  // recevait aucun clic (2026-10-23).
  // Le refus d'une ouverture (#349), dit sous la rangée cliquée (`openAt` vaut sa clé) et non plus en bas de la fiche.
  const noteUnder = (at: string) =>
    openAt === at && openNote !== '' ? (
      <Text key={`open-note:${at}`} size="caption" color={palette.lateOn} wrap="wrap">
        {openNote}
      </Text>
    ) : null
  const hit = (id: string, onPress: () => void, rows?: number) => (firstZone(id) ? hitOnce(id, onPress, rows) : null)
  // `hit` sans le contrôle du doublon, pour qui l'a déjà fait (`taskNumber`).
  const hitOnce = (id: string, onPress: () => void, rows?: number) => {
    if (!graphic || !Client) return null
    pressHandlers.set(id, onPress)
    return rows === undefined ? (
      <Box position="absolute" top={0} left={0} right={0} bottom={0}>
        <Client key={zoneKey(pressKey(id), 'press-hit')} module="./press-hit.tsx" props={{ id }} width="100%" height="100%" />
      </Box>
    ) : (
      <Box position="absolute" top={0} left={0} right={0}>
        <Client key={zoneKey(pressKey(id), 'press-hit')} module="./press-hit.tsx" props={{ id }} width="100%" height={rows} />
      </Box>
    )
  }
  const icon = (source: string, alt: string, size: number, glyph: string, color: string, height = size) =>
    Svg ? <Svg source={source} alt={alt} width={size} height={height} /> : <Text color={color}>{glyph}</Text>
  // La même, au milieu d'une case de 24 px de haut : la hauteur de la ligne, sans cale à côté.
  const tallIcon = (source: string, alt: string, size: number, glyph: string, color: string) =>
    Svg ? <Svg source={rowMark(source, size, 24)} alt={alt} width={size} height={24} /> : <Text color={color}>{glyph}</Text>
  // Sélection sans fond : sous un filtre, les autres lignes du groupe passent à l'opacité 0,4. Une
  // Box n'a pas d'opacité : le texte prend la couleur mélangée au fond, le dessin une opacité.
  const faded = (hex: string, dim: boolean) => (dim ? mixOver(hex, palette.clear, MIX.faded) : hex)
  const fade = (source: string, dim: boolean) => (dim ? faint(source) : source)

  // L'échéance au bout d'une ligne (RM-847, maquette finale ; #203 la colorait) : grise, quelle que soit son urgence, que
  // la frise dit déjà ; un retard porte un petit point rouge, celui de la légende de la frise.
  const dueMark = (key: string, due: Pill) => (
    <Box key={key} flexDirection="row" alignItems="center" gap={SPACE.tight} flexShrink={0}>
      {due.kind === 'late' && (Svg ? <Svg source={lateDotIcon(palette.late)} alt="en retard" width={LATE_DOT_PX} height={LATE_DOT_PX} /> : <Text size="caption" color="error">●</Text>)}
      <Text size="caption" tabular color={palette.text2} wrap="end">{due.text}</Text>
    </Box>
  )

  // Couleur d'axe : les axes les plus chargés d'abord, comme les captures du design.
  const order = axisOrder(openTasks, doneTasks)
  // Un axe dont toutes les tâches sont faites n'a plus de ligne dans la légende ni de segment :
  // il compte dans « Faites » (sa couleur, tirée de `order`, ne bouge pas pour autant).
  const axes = order.filter(a => axisCount(openTasks, a) > 0)
  // Un axe choisi qui n'a plus de tâche ouverte ne filtre plus rien : retour à tous les axes.
  const axis = axisRaw === 'all' || axes.includes(axisRaw) ? axisRaw : 'all'
  // La couleur choisie d'un axe (#286, `axes` de la config), sinon la première libre dans l'ordre.
  const ranks = axisPalette(order, source.axes)
  const axisHex = (a: string): string => axisColor(palette, ranks.get(a) ?? 0)
  const axisTheme = (a: string): string => AXIS_THEME[(ranks.get(a) ?? 0) % AXIS_THEME.length] ?? 'subtle'
  // Le nom affiché d'un axe (#286) : son libellé choisi, sinon l'axe à majuscule.
  const axisShown = (a: string): string => axisName(a, source.axes)
  const square = (hex: string, theme: string, alt: string) => icon(squareIcon(hex), alt, 16, '■', theme)
  // Une pastille arrondie, dessinée en SVG ; le terminal, sans SVG, garde un fond de texte.
  const drawnPill = (o: { text: string; bg: string; fg: string; mark?: PillMark; height?: number; weight?: 500 | 600; size?: number }) => {
    if (Svg) {
      const pill = pillIcon(o)
      return <Svg source={pill.source} alt={o.text} width={pill.width} height={pill.height} />
    }
    return (
      <Box flexDirection="row" paddingX={SPACE.indent} flexShrink={0} backgroundColor={o.bg}>
        <Text color={o.fg} wrap="end">{o.text}</Text>
      </Box>
    )
  }
  // #498 : une pastille qui passe à la ligne entre deux mots au-delà de `max` px (la pastille Remote Control).
  const wrappedPill = (o: { text: string; bg: string; fg: string; mark?: PillMark; weight?: 500 | 600 }, max: number) => {
    if (!Svg) return drawnPill(o)
    const pill = wrapPillIcon(o, max)
    return <Svg source={pill.source} alt={o.text} width={pill.width} height={pill.height} />
  }
  // Une pastille du détail : grise (date relative), rouge (retard, horloge) ou violette (tiers, personne).
  const tag = (text: string, kind: 'soft' | 'late' | 'soon' | 'wait') =>
    kind === 'late'
      ? drawnPill({ text, bg: palette.lateTint, fg: palette.lateOn, mark: 'clock', height: SIZE.pill.detail })
      : kind === 'soon'
        ? drawnPill({ text, bg: palette.blockTint, fg: palette.blockOn, height: SIZE.pill.detail })
      : kind === 'wait'
        ? drawnPill({ text, bg: palette.waitTint, fg: palette.waitOn, mark: 'person', height: SIZE.pill.detail })
        : drawnPill({ text, bg: palette.sel, fg: palette.text2, height: SIZE.pill.detail, weight: TEXT.weight.soft })

  // La moitié gauche du pied (#138, #162), reprise par la fiche (#380, maquette A) : la roue (#115), au terminal le
  // bouton « Réglages », qui ouvre le volet Réglages ; puis la version de cette session.
  const footLeft = () => (
    <Box flexDirection="row" alignItems="center" flexShrink={1} minWidth={0}>
      {graphic && Svg ? (
        <Box key="hit:open-settings" {...edge} flexDirection="row" alignItems="center" flexShrink={0} hover={{ backgroundColor: palette.hover }}>
          {strut(SIZE.strut.row)}
          <Svg source={gearIcon(palette.text2)} alt="Réglages" width={SIZE.icon.md} height={SIZE.icon.md} />
          {hit('open-settings', () => void openSettings($), 1)}
        </Box>
      ) : (
        <Box flexShrink={0}>
          <Button key="open-settings" plain label="Réglages" onPress={() => void openSettings($)} />
        </Box>
      )}
      <Box flexShrink={1} minWidth={0} marginLeft={1}>
        <Text size="caption" tabular color={versionCheck.state === 'late' ? palette.blockOn : palette.text3} wrap="truncate-end">
          {versionCheck.foot}
        </Text>
      </Box>
    </Box>
  )

  // --- La fiche d'une tâche (#142) : celle de la session, ou celle du clic ---------
  // Sa tâche introuvable, la session a vu l'alerte plus haut (#213).
  const ownTask = focusBrand ? allTasks.find(t => t.id === focusBrand.id) : undefined
  const inSession = ownTask !== undefined
  const current = ownTask ?? findSelected([...openTasks, ...doneTasks, ...cancelledTasks], selected)
  if (current) {
    // Une mère à étapes ouvertes (#198) : « Marquer faite » la clôt avec elles, « Tout clore » (#163),
    // depuis que son carré, qui porte sa flèche, ne fait que la replier.
    const kidsOpen = current.id && !current.done ? openTasks.filter(t => t.parent === current.id && t.id !== current.id).length : 0
    // #596 : les étapes que « Tout clore » ferme sans qu'on l'ait demandé (prises par une session, ou en attente d'un tiers), nommées.
    const heldSay = closeKind === 'done' && kidsOpen > 0 ? heldKidsSay(heldKids(allTasks, withOpenKids(allTasks, [taskKey(current)]), me), current) : ''
    // #556 : « Tout clore » passe par le sursis : la mère et ses étapes ouvertes.
    const closeAll = () =>
      void startUndo($, source, [taskKey(current), ...openTasks.filter(t => t.parent === current.id && t.id !== current.id).map(taskKey)], 'famille', taskKey(current))
    // Dans sa session : le dossier, la branche et son écart, lus hors de la roadmap.
    setPaneStage('la fiche de la task')
    // Son dossier (Spec, Plan, Maquettes) et le récap de fin de sa session (#144), dans les deux contextes.
    const ficheSource = inSession && ownBrand ? ownBrand.data.source : source
    const noteForLinks = current.done ? livreOfNote(current.note).rest : current.note
    const stored = (key: string) => storeGet($, key).catch(() => undefined)
    // #387 : toutes les lectures de la fiche partent ensemble. L'une après l'autre, chacune un aller-retour, le
    // dessin d'une close dépassait son temps sur un Mac chargé (« Le dessin attendait encore : la fiche de la tâche »).
    const [facts, docs, ficheLots, mockupPage, attachments, deliverables, unsentNow, fileHits, recapRaw, changesRaw, timingRaw, pitchRaw, whyRaw, ficheText, born] = await Promise.all([
      inSession && ownBrand ? readFocusFacts($, ownBrand.data.source, current, ownBrand.data.own.id, now) : undefined,
      readFicheDocs($, ficheSource, current, now),
      // #774 : les lots écrits dans la fiche, lus seulement pour une tâche qui a `lots:` et une `fiche:`.
      readFicheLots($, ficheSource, current, now),
      readMockupPage($, ficheSource, current, now),
      readAttachments($, ficheSource, current, now),
      readAttachments($, ficheSource, current, now, 'livrable'),
      current.done ? undefined : unsentClose($, ficheSource, current),
      readLinks($, ficheSource, [current.attend, noteForLinks, current.src], now),
      current.id ? stored(recapKey(ficheSource.name, current.id)) : undefined,
      current.id ? stored(changesKey(ficheSource.name, current.id)) : undefined,
      // Le relevé des temps de sa session (#314) : la durée d'une close et où elle est passée.
      current.done && current.id ? stored(timingKey(ficheSource.name, current.id)) : undefined,
      // Ce qu'on va lancer (#341, C1) : les phrases simples qu'a écrites Claude en ouvrant la ligne.
      !current.done && current.id ? stored(pitchKey(ficheSource.name, current.id)) : undefined,
      // L'explication de « why N » (#535), gardée à sa première demande : ouverte ou close.
      current.id ? stored(whyKey(ficheSource.name, current.id)) : undefined,
      // #790 : le résumé simple et les notes de la task, lus dans sa fiche `fiches/<id>.md`.
      readFicheResume($, ficheSource, current, now),
      // RM-398 : les tasks nées de la session de cette task, pour « Et après ? ».
      readBornKept($, ficheSource, current, allTasks, now),
    ])
    const draft = await readDraft($, ficheSource, deliverables)
    // #435 : une tâche cloud prise a sa PR ; la fiche porte son lien, au motif de « Ouvrir la session ».
    const cloudPr = current.lieu === 'cloud' && current.branche ? cloudPrOf(await readCloudPrs($, source.root ?? source.dir, projectSettings(source).depot), current.branche) : undefined
    const prLink = cloudPr?.url !== undefined ? cloudPr : undefined
    const storedRecap = current.id ? recapOf(recapRaw) : undefined
    const storedChanges = current.id ? changesOf(changesRaw) : undefined
    const storedTiming = current.done && current.id ? timingOf(timingRaw) : undefined
    const storedPitch = !current.done && current.id ? pitchOf(pitchRaw) : undefined
    // #535 : l'explication gardée d'une ouverte ne vaut que pour sa ligne d'alors ; une close garde la sienne.
    const keptWhy = current.id ? whyOf(whyRaw) : undefined
    const storedWhy = keptWhy && (current.done || whyFresh(keptWhy, current.label)) ? keptWhy : undefined
    // Le morceau « livré : … » de la note d'une close va dans la carte Fin (#150) ; le reste de la note reste.
    const noteShown = current.done ? livreOfNote(current.note).rest : current.note
    // #278 : un projet en `mission: puces` montre le libellé un fait par puce (maquette A de Caroline) ;
    // un libellé sans « ; » qui coupe reste une phrase.
    const bulleted = projectSettings(ficheSource).mission === 'puces' ? missionBullets(current.label) : undefined
    // RM-398 : « Texte d'origine » déplié dans Détails ; les puces du libellé (#278) gardent le même geste.
    const missionShown = missionOpen === current.key
    const toggleMission = () => void setView($, v => ({ missionOpen: v.missionOpen === current.key ? '' : current.key }))
    const s = short(current)
    const days = age(current)
    const line = Number(current.key.split(':').pop())
    // La fiche et la source ne s'ouvrent que si ce sont des documents du projet (#343, `srcFile`) : jamais un
    // programme, un chemin absolu ni un chemin qui sort du dossier par `..`.
    const fichePath = srcFile(current.fiche) ? `${source.dir}/${current.fiche!.trim()}` : undefined
    const srcPath = srcFile(current.src) ? `${source.dir}/${current.src!.trim()}` : undefined
    const due = current.due && !current.done ? dueLabel(current.due, today) : undefined
    const live = liveOf(current)
    // Depuis quand elle tourne (#341) : la date de création de sa session, apprise une fois, en fond ; sans elle,
    // une session repérée par son titre n'a que sa dernière activité.
    if (live?.entry.sessionId && !current.done) void learnCreated($, [live.entry.sessionId], now)
    const kept = doneSessionOf(current)
    // Close, sa session archivée (#206, #302) : l'icône d'archive dans la bande d'état, une confirmation
    // avant de désarchiver ; une recherche en panne se dit sous la bande.
    const sessionLook = !kept ? taskSessionOf($, source, current, now) : undefined
    const reopenRow = sessionLook?.row?.isArchived ? sessionLook.row : undefined
    const sessionFail = sessionLook?.fail
    const reopenAsking = reopenRow !== undefined && reopenAsk === taskKey(current)
    const abandoned = isAbandoned(current)
    const asking = cancelAsk === taskKey(current)
    const pre = prereqFor(current)
    // Ce qui la bloque : sa prérequise, ou celle de son parent (#125).
    const holder = blockerFor(current)
    const { cles } = projectSettings(source)
    // En édition (#161, maquette C) : les champs en place dans les cartes, préremplis de la ligne brute,
    // les valeurs tapées gardées hors de l'état (`editDrafts`) pour qu'un redessin ne les perde pas.
    const editKey = taskKey(current)
    const editing = !current.done && editingKey === editKey
    // Le texte que la fiche montre : l'écriture en fond d'un champ précédent comprise (#354).
    const editText = editing ? pendingFor(source)?.open ?? (await readOr($, paths.open)) ?? '' : ''
    const editSpecs = editing
      ? editableFields(current, editText.split('\n')[line - 1] ?? '', { axes: declaredAxes(editText), cles })
      : []
    const unlocks = unlocksOf(current, allTasks, prereqsFor)
    // Sa place dans sa chaîne d'ouvertes : « étape 2 sur 4 ».
    const openSet = new Set(openTasks)
    const head = current.done ? current : chainHead(current, prereqFor, openSet)
    const chain = current.done ? [] : [head, ...unlockedBy(head, openTasks, prereqFor)]
    const steps = chain.length > 1 ? chainSteps(sortTasks(chain, sortOrder), prereqFor) : new Map<Task, ChainStep>()
    const stepOf = steps.get(current)
    const lastStep = Math.max(0, ...[...steps.values()].map(x => x.step))
    // L'état d'une close en étiquette, la forme de « en session » (#207) : « Done » violette et sa coche (#254),
    // « annulée » grise et son cercle barré ; dans la Chaîne comme dans les Détails.
    const donePill = (x: Task) =>
      isAbandoned(x)
        ? drawnPill({ text: 'annulée', bg: palette.sel, fg: palette.text2, mark: 'cancel', height: SIZE.pill.detail })
        : relaunchOf(x)
          ? // #487 : close en partie, « à relancer » en orange (la pastille n'a pas de cloche).
            drawnPill({ text: stateBand({ state: 'done', relaunch: relaunchOf(x)! }).word, bg: palette.blockTint, fg: palette.blockOn, height: SIZE.pill.detail })
        : drawnPill({ text: stateBand({ state: 'done' }).word, bg: palette.finishedTint, fg: palette.finishedOn, mark: 'check', height: SIZE.pill.detail })
    // Un lien vers une tâche enchaînée : carré d'axe, titre (cliquable), et son état. Le titre rétrécit et
    // se coupe, l'état garde sa largeur : un titre long poussait la carte hors du panneau (#173).
    // `here` : la tâche de la fiche elle-même, en gras et sans lien (#246) ; `end` : ce qui remplace l'état au bout.
    const link = (x: Task, o: { here?: boolean; strong?: boolean; end?: RenderElement } = {}) => (
      <Box key={`link-row:${x.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0}>
        {icon(squareIcon(axisHex(x.axis)), x.axis, 16, '■', axisTheme(x.axis))}
        {x.id && taskNumber(x.id, undefined, false, undefined, undefined, x.prefix)}
        <Box key={`link-title:${x.key}`} flexShrink={1} minWidth={0}>
          {/* Chez un enfant de Maestro, le titre se lit sans mener à sa fiche (#233). */}
          {o.here || (inSession && child) ? (
            <Text wrap="truncate-end" {...(o.here || o.strong ? { weight: 'semibold' as const } : {})}>{short(x).titre}</Text>
          ) : (
            <Button key={`link:${x.key}`} plain hover={{ underline: true }} onPress={select(selectionOf(x))}>
              <Text wrap="truncate-end" {...(o.strong ? { weight: 'semibold' as const } : {})}>{short(x).titre}</Text>
            </Button>
          )}
        </Box>
        <Box key={`link-state:${x.key}`} flexShrink={0} flexDirection="row" alignItems="center" gap={SPACE.row}>
          {o.end ??
            (x.done
              ? donePill(x)
              : isLive(x)
                ? drawnPill({ text: 'en session', bg: palette.liveTint, fg: palette.liveOn, mark: 'spinner', height: SIZE.pill.detail })
                : drawnPill({ text: 'à faire', bg: palette.sel, fg: palette.text2, height: SIZE.pill.detail, weight: TEXT.weight.soft }))}
        </Box>
      </Box>
    )
    // Sa place parmi ses sœurs (#246, maquette B) : la mère, la jauge, « ici · 3e sur 6 » ; rien pour une tâche seule.
    const sisters = chainOf(current, allTasks, { isLive, prereqsOf: prereqsFor })
    // « Tout voir », « Replier » d'un cadre (#173) : sur le bureau, un texte aligné sur le reste de la carte et
    // sa zone de clic ; le bouton de l'app, même `plain`, y est natif et sa marge le décalait. Au terminal, le bouton.
    const moreLink = (id: string, label: string, onPress: () => void) => (
      <Box flexDirection="row">
        {graphic && Client ? (
          <Box key={`hit:${id}`} {...edge} hover={{ backgroundColor: palette.hover }}>
            <Text color={palette.text2}>{label}</Text>
            {hit(id, onPress, 1)}
          </Box>
        ) : (
          <Button key={id} plain dimColor label={label} onPress={onPress} />
        )}
      </Box>
    )
    // Un cadre coupé (#205, maquette A et choix de BBR) : le texte entier dans une Box de quatre lignes qui cache
    // la suite, un dégradé de la couleur du cadre sur la dernière, la flèche nette au bout de celle-ci, posés
    // après le texte (le kit n'a pas de zIndex : ce qui couvre vient en dernier). Ouvert : le texte entier, la
    // flèche vers le haut à droite, sur sa ligne. `arrow` faux : le fondu sans flèche (une autre cellule la porte).
    const foldArrow = (id: string, up: boolean, bg: string, onPress: () => void) =>
      Svg && (
        <Box key={`hit:${id}`} flexDirection="row" flexShrink={0}>
          <Svg source={foldArrowIcon({ fg: palette.text2, bg, up })} alt={up ? 'Replier' : 'Tout voir'} width={40} height={20} />
          {hit(id, onPress, 1)}
        </Box>
      )
    // Sur un fond qu'on ne connaît pas (RM-847), pas de fondu à sa couleur : quatre lignes nettes, la flèche dessous.
    const fadeClip = (id: string, body: RenderElement, bg: string, onPress: () => void, arrow = true) => follows ? (
      <Box key={`clip:${id}`} flexDirection="column">
        <Box flexDirection="column" height={4} overflow="hidden" flexShrink={0}>{body}</Box>
        {arrow && foldedRow(id, false, bg, onPress)}
      </Box>
    ) : (
      <Box key={`clip:${id}`} flexDirection="column" height={4} overflow="hidden" flexShrink={0}>
        {body}
        {Svg && (
          <Box position="absolute" bottom={0} left={0} right={0}>
            <Svg source={fadeIcon(bg, fullWidth((e.props as { bodyColumns?: number }).bodyColumns ?? 48))} alt="fondu" height={30} />
          </Box>
        )}
        {arrow && (
          <Box position="absolute" bottom={0} right={0}>
            {foldArrow(id, false, bg, onPress)}
          </Box>
        )}
      </Box>
    )
    const foldedRow = (id: string, up: boolean, bg: string, onPress: () => void) => (
      <Box flexDirection="row" justifyContent="flex-end">
        {foldArrow(id, up, bg, onPress)}
      </Box>
    )
    // La mission en puces (#278, maquette A, choix de BBR) : la mission en gras, puis un fait par puce, sa date
    // à droite en gris ; au-delà de six, les cinq dernières, « N plus anciennes » au-dessus les ouvre.
    const missionList = (b: NonNullable<ReturnType<typeof missionBullets>>) => {
      const shown = missionVisible(b.items, missionShown)
      const start = b.items.length - shown.items.length
      const foldable = b.items.length > MISSION_FOLD.over
      return (
        <Box key="mission-bullets" flexDirection="column" gap={SPACE.tight}>
          <Text weight="semibold" wrap="wrap">{b.mission}</Text>
          {foldable && moreLink('mission-line', missionShown ? 'Replier' : `${shown.hidden} plus anciennes`, toggleMission)}
          {shown.items.map((item, i) => (
            <Box key={`mission-bullet:${start + i}`} flexDirection="row" gap={SPACE.row}>
              <Text color={palette.text2}>•</Text>
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Text wrap="wrap">{item.text}</Text>
              </Box>
              {item.date && <Text size="caption" color={palette.text3}>{item.date}</Text>}
            </Box>
          ))}
        </Box>
      )
    }
    // Le filet au-dessus de chaque ligne d'une carte (#199, maquette A), comme dans la carte Fin (#183).
    const rule = ruleIcon(palette.border, fullWidth((e.props as { bodyColumns?: number }).bodyColumns ?? 48))
    const ruleAbove = Svg ? <Svg source={rule} alt="séparateur" height={1} /> : null
    // Une carte de la fiche (#199, maquette A) : un cadre fin ; sa tête, le chevron, le titre, le résumé à
    // droite, se clique pour la replier ou la déplier. Repliée par son nom, pour toutes les tâches ; en
    // édition, toutes dépliées. Au terminal, la tête est un bouton de l'app.
    // Une Done ouvre ses Étapes repliées (#210) ; un choix fait à la main l'emporte.
    const folded = (id: string) => !(editing && (id === 'chaine' || id === 'details')) && cardFolded(id, { foldedCards, openedCards })
    const toggleCard = (id: string) => () => void setView($, v => toggleFold(id, v))
    const card = (id: string, name: string, summary: string, body: RenderElement, o: { before?: RenderElement | false | null; after?: RenderElement | false | null } = {}) => {
      const closed = folded(id)
      const head =
        graphic && Client && Svg ? (
          <Box key={`hit:card:${id}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} hover={{ backgroundColor: palette.hover }}>
            {strut(SIZE.strut.row)}
            <Svg source={chevronIcon(palette.text2, !closed, SIZE.icon.sm)} alt={closed ? 'replié' : 'déplié'} width={SIZE.icon.sm} height={SIZE.icon.sm} />
            {o.before}
            <Text size="footnote" weight="semibold" color={palette.text2}>{name}</Text>
            {o.after}
            <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" justifyContent="flex-end">
              {summary !== '' && <Text size="caption" color={palette.text3} wrap="truncate-end">{summary}</Text>}
            </Box>
            {hit(`card:${id}`, toggleCard(id))}
          </Box>
        ) : (
          <Button key={`card:${id}`} plain onPress={toggleCard(id)}>
            <Text>{closed ? '▸ ' : '▾ '}</Text>
            <Text weight="semibold">{name}</Text>
            {summary !== '' && <Text dimColor>{` · ${summary}`}</Text>}
          </Button>
        )
      return (
        <Box key={`card-box:${id}`} paddingX={SPACE.indent}>
          <Box key={`card-frame:${id}`} flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent} paddingY="xs" flexGrow={1} flexShrink={1} minWidth={0} borderStyle="round" borderColor={palette.border}>
            {head}
            {!closed && body}
          </Box>
        </Box>
      )
    }
    // Un champ : son nom sur 10 unités, la valeur à côté, un filet au-dessus ; absent, rien.
    // `grow` : la valeur prend le reste de la rangée, pour un texte au bord droit (#480, rangées « Livraison N »).
    const field = (name: string, value: RenderElement | undefined | false, key = name, grow = false) =>
      value ? (
        <Box key={`field:${key}`} flexDirection="column">
          {ruleAbove}
          <Box key={`field-row:${key}`} flexDirection="row" alignItems="center" gap={SPACE.row}>
            <Box width={10} flexShrink={0} flexDirection="row" alignItems="center">
              {strut(SIZE.strut.field)}
              <Text color={palette.text2}>{name}</Text>
            </Box>
            <Box key={`field-value:${key}`} flexDirection="row" alignItems="center" gap={SPACE.row} {...(grow ? { flexGrow: 1 } : {})} flexShrink={1} minWidth={0}>
              {value}
            </Box>
          </Box>
        </Box>
      ) : null
    const plain = (text: string | undefined) => text !== undefined && text !== '' && <Text wrap="truncate-end">{text}</Text>
    const strong = (text: string) => <Text weight="semibold" tabular>{text}</Text>
    // La carte Chaîne d'une fille (#259, maquette A choisie par BBR) : l'arbre de la liste, à la ligne de la vue
    // de référence (#258). La mère : sa flèche grise, son # serré, son titre en gras et sa jauge juste après ;
    // ses sœurs dans l'ordre de la liste (#238), leur coude, leur carré sous le # de la mère, au bout leur
    // retard seul, leur prérequise ou « fait » ; la ligne de la fiche surlignée. Avant et Ensuite ne gardent que
    // les tâches hors des sœurs ; puis ses sous-tâches. Plus de jauge de cases ni de « Les 6 sœurs » (#246).
    const sisterCard = (c: NonNullable<typeof sisters>) => {
      const kin = new Set<Task>([c.mother, ...c.sisters.map(x => x.task)])
      const missing = missingPrereqs(current, allTasks)
      const before = prereqsFor(current).filter(x => !kin.has(x))
      const after = unlocks.filter(x => !kin.has(x))
      const treeLine = (x: Task, o: { mother?: boolean; last?: boolean }) => {
        const here = x === current
        const square = x.done ? squareCheckRowIcon(axisHex(x.axis), palette.checkInk) : squareRowIcon(axisHex(x.axis))
        const mark = o.mother ? treeMotherRowIcon(axisHex(x.axis), true, palette.text2) : treeChildRowIcon(square, o.last === true, palette.border)
        const blocker = x.done || o.mother ? undefined : blockerFor(x)
        const due = !x.done && !o.mother && blocker === undefined && x.due !== undefined ? duePill(x.due, today, { short: true, narrow }) : undefined
        const end = x.done ? (isAbandoned(x) ? 'annulée' : 'fait') : blocker?.pre ? `${blocker.parent ? 'parent ' : ''}après ${blocker.pre.id ? taskLabel(blocker.pre.id, blocker.pre.prefix) : short(blocker.pre).titre}` : undefined
        // Seule la tâche de la fiche en demi-gras : la mère au poids normal, comme dans la liste (#447).
        const strong = here
        const title = <Text wrap="truncate-end" {...(strong ? { weight: 'semibold' as const } : {})} {...(x.done ? { strikethrough: true, color: palette.text3 } : {})}>{short(x).titre}</Text>
        return (
          <Box key={`chain-row:${x.key}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} {...(here ? { backgroundColor: palette.sel } : {})}>
            <Box flexShrink={0}>
              {Svg ? (
                <Svg source={x.done ? fade(mark, true) : mark} alt={o.mother ? 'thème' : x.done ? 'faite' : x.axis} width={o.mother ? TREE_MARK_PX : TREE_CHILD_PX} height={24} />
              ) : (
                <Text color={palette.text3}>{o.mother ? '⌄' : o.last ? '└' : '├'}</Text>
              )}
            </Box>
            {x.id && taskNumber(x.id, undefined, x.done, undefined, undefined, x.prefix)}
            <Box key={`chain-lead:${x.key}`} flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
              {/* Chez un enfant de Maestro, le titre se lit sans mener à sa fiche (#233). */}
              {here || (inSession && child) ? title : (
                <Button key={`link:${x.key}`} plain hover={{ underline: true }} onPress={select(selectionOf(x))}>
                  {title}
                </Button>
              )}
              {o.mother && (
                <Box key={`chain-gauge:${x.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0} paddingLeft={SPACE.row}>
                  {Svg ? <Svg source={progressIcon(c.done, c.total, palette.ok, palette.sel)} alt={`${c.done}/${c.total}`} width={34} height={SIZE.bar} /> : null}
                  <Text size="caption" tabular color={palette.text2}>{`${c.done}/${c.total}`}</Text>
                </Box>
              )}
            </Box>
            {due && dueMark(`chain-due:${x.key}`, due)}
            {end !== undefined && (
              <Box key={`chain-end:${x.key}`} flexShrink={0}>
                <Text size="caption" color={x.done ? palette.text3 : palette.text2} wrap="end">{end}</Text>
              </Box>
            )}
          </Box>
        )
      }
      return (
        <Box flexDirection="column">
          {treeLine(c.mother, { mother: true })}
          {c.sisters.map(({ task: x }, i) => treeLine(x, { last: i === c.sisters.length - 1 }))}
          {before.map((x, i) => field(i === 0 ? 'Avant' : '', link(x), `Avant:${x.key}`))}
          {missing.map((n, i) => field(i === 0 && before.length === 0 ? 'Avant' : '', plain(`${taskLabel(n, current.prefix)} introuvable`), `Avant:#${n}`))}
          {after.map((d, i) => field(i === 0 ? 'Ensuite' : '', link(d), `Ensuite:${d.key}`))}
          {allTasks
            .filter(x => x !== current && current.id !== undefined && x.parent === current.id)
            .map((x, i) => field(i === 0 ? 'Sous-tasks' : '', link(x), `Sous-tâches:${x.key}`))}
        </Box>
      )
    }
    // La carte Fin (#150, maquette C) : la Conclusion (#264) et le récap de fin de sa session (#144) fondus,
    // tirés de la roadmap et du bilan quand la session n'a pas gardé sa fiche de fin.
    const bilan = current.done && current.id ? bilanData.bilans.get(current.id) : undefined
    const conclusionDue = current.done && current.id !== undefined && (current.fait ?? '').slice(0, 10) >= bilanData.config.depuis
    const fin = finCard({ ...(storedRecap ? { recap: storedRecap } : {}), task: current, ...(bilan ? { bilan } : {}), due: conclusionDue })
    const duration = storedTiming ? durationView(storedTiming, current.fait) : undefined
    const finValue = (r: { tone?: string }, md: string) =>
      r.tone === 'ok' ? <Text wrap="wrap" color={palette.ok}>{md}</Text> : <Markdown text={codeKeptWhole(md)} {...(r.tone === 'dim' ? { dimColor: true } : {})} />
    // #535 (maquette A, version finale choisie par BBR le 2026-11-12) : l'explication de « why N » gardée, en carte
    // « Pourquoi » repliée d'office, sous « Avancement » : l'accroche, puis les quatre cases, l'étiquette au-dessus de son
    // texte (la colonne d'étiquettes coupe à 7 signes). Sans elle, sur une ouverte : le lien « Expliquer cette
    // tâche », qui envoie « why N » par la boîte d'envoi (le hook prompt.submit y joint le contexte, #140) ; une
    // ligne réécrite depuis propose de la refaire. Une close sans explication ne montre rien.
    const askWhy = () => {
      queueSubmit($, `why ${current.id}`)
      // La note redessine le panneau, et ce dessin envoie le message.
      void setView($, () => ({ whyAsked: current.key }))
    }
    const whyBox = (): RenderElement | null => {
      if (storedWhy)
        return card(
          'why',
          'Pourquoi',
          `expliquée le ${shortDate(todayOf(storedWhy.at))}`,
          <Box key="why-body" flexDirection="column" gap={SPACE.tight}>
            <Text key="why-hook" size="footnote" weight="semibold" wrap="wrap">{storedWhy.hook}</Text>
            {storedWhy.rows.map(r => (
              <Box key={`why:${keyPart(r.name)}`} flexDirection="column">
                {ruleAbove}
                <Text size="caption" color={palette.text2}>{r.name}</Text>
                <Text size="footnote" wrap="wrap">{r.text}</Text>
              </Box>
            ))}
          </Box>,
        )
      return null
    }
    // Sans explication gardée, une ouverte la demande depuis Détails (RM-398) : le lien, puis ce qui est parti.
    const whyRow = (): RenderElement | undefined => {
      if (storedWhy || current.done || !current.id) return undefined
      if (whyAsked === current.key)
        return <Text key="why-sent" size="footnote" color={palette.text2} wrap="wrap">{`« why ${current.id} » envoyé : la carte arrive dans la fiche dès que Claude a répondu.`}</Text>
      const label = keptWhy ? "La ligne a changé · Refaire l'explication" : 'Expliquer cette task'
      return graphic && Client ? (
        <Box key="hit:why-ask" {...edge} hover={{ backgroundColor: palette.hover }}>
          <Text size="footnote" color={palette.liveOn}>{label}</Text>
          {hit('why-ask', askWhy, 1)}
        </Box>
      ) : (
        <Button key="why-ask" plain dimColor label={label} onPress={askWhy} />
      )
    }
    // RM-398 : la carte Bilan ne vaut que pour une task encore ouverte dont une session a rendu sa fiche de fin ; close,
    // son bilan est dans Détails.
    const finBox = (): RenderElement | null => {
      if (!fin || current.done) return null
      const opened = conclusionOpen === current.key
      // #341 (A2) : la carte Bilan s'ouvre sur le Souci, l'Essai suit (noms courts, #368).
      const own = bilanRows(fin.rows, { done: false })
      const recapHere = fin.recap
      if (own.length === 0 && fin.more.length === 0 && !recapHere) return null
      const shown = [...own, ...(opened ? fin.more : [])].map(r => ({ ...r, fold: opened ? { md: r.md, cut: false } : foldCell(r.md) }))
      // Mesuré sur les cellules repliées (F272) : ouvertes, aucune n'est coupée, et la carte perdait son « Replier ».
      const canOpen = fin.more.length > 0 || own.some(r => foldCell(r.md).cut)
      // Sur le bureau, une cellule longue garde son texte entier sous le fondu (#205), la flèche au bout de la
      // dernière si elle est coupée, sinon sur sa ligne sous le tableau ; au terminal, la coupe en signes.
      const fades = graphic && Client !== undefined && Svg !== undefined
      const toggleFin = () => void setView($, v => ({ conclusionOpen: v.conclusionOpen === current.key ? '' : current.key }))
      const lastCut = fades && !opened && shown.length > 0 && shown[shown.length - 1]!.fold.cut
      const tone =
        fin.ressenti === 'fluide'
          ? { bg: mixOver(palette.ok, palette.clear, MIX.smooth), fg: palette.ok }
          : fin.ressenti === 'bloqué'
            ? { bg: palette.lateTint, fg: palette.lateOn }
            : { bg: palette.sel, fg: palette.text }
      return card(
        'fin',
        'Bilan',
        fin.when,
        <Box flexDirection="column" gap={SPACE.tight}>
          {/* Le « Ce qu'on a fait » de la conclusion en tête, au-dessus du tableau (#307, maquette A). */}
          {recapHere && (
            <Box key="fin-recap" flexDirection="column">
              <Markdown text={codeKeptWhole(`**Ce qu'on a fait.** ${recapHere}`)} />
            </Box>
          )}
          {/* Le tableau : la colonne d'étiquettes des champs de la carte Détails, sans écart de plus, pour que
              les valeurs des deux cartes commencent au même endroit (#183) ; un filet au-dessus de chaque ligne (#199). */}
          {shown.map(r => (
            <Box key={`fin:${r.name}`} flexDirection="column" gap={SPACE.tight}>
              {ruleAbove}
              <Box key={`fin-row:${r.name}`} flexDirection="row">
                {/* Choix de BBR (#368) : la colonne des étiquettes de Détails, celle de la marque d'une fille. */}
                {Svg ? (
                  <Box flexShrink={0} flexDirection="row" alignItems="flex-start" alignSelf="flex-start">
                    <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${TREE_CHILD_PX}" height="${SIZE.strut.row}"/>`} alt="colonne des étiquettes" width={TREE_CHILD_PX} height={SIZE.strut.row} />
                    {/* Centrée sur la hauteur de la première ligne, comme dans Détails : calée en haut, elle passait au-dessus de sa valeur (#368). */}
                    <Box position="absolute" top={0} left={0} bottom={0} flexDirection="row" alignItems="center">
                      <Text size="caption" color={palette.text2}>{columnLabel(r.name)}</Text>
                    </Box>
                  </Box>
                ) : (
                  <Box width={10} flexShrink={0}>
                    <Text color={palette.text2}>{r.name}</Text>
                  </Box>
                )}
                <Box flexShrink={1} minWidth={0} flexGrow={1} paddingLeft={SPACE.row}>
                  {fades && r.fold.cut
                    ? fadeClip(`fin:${r.name}`, finValue(r, r.md), palette.clear, toggleFin, lastCut && r === shown[shown.length - 1])
                    : finValue(r, r.fold.md)}
                </Box>
              </Box>
            </Box>
          ))}
          {canOpen && !fades && moreLink('fin', opened ? 'Replier' : 'Tout voir', toggleFin)}
          {canOpen && fades && !lastCut && foldedRow('fin', opened, palette.clear, toggleFin)}
        </Box>,
        {
          before: fin.emoji && <Text>{fin.emoji}</Text>,
          after: (
            <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
              {fin.ressenti && drawnPill({ text: fin.ressenti, ...tone, height: SIZE.pill.detail, weight: TEXT.weight.soft })}
            </Box>
          ),
        },
      )
    }
    // Les fichiers touchés (#269), une rangée de Détails depuis RM-398 : quatre zones, leurs fichiers et la phrase de la
    // session, le reste déplié.
    const changesShown = view.changesOpen === current.key
    const changes = changesCard(storedChanges, { open: changesShown })
    const toggleChanges = () => void setView($, v => ({ changesOpen: v.changesOpen === current.key ? '' : current.key }))
    const changesRow = (c: NonNullable<typeof changes>) => (
      <Box key="changes-body" flexDirection="column" gap={SPACE.tight} flexShrink={1} minWidth={0}>
        {c.shown.map(z => (
          <Box key={`changes-zone:${keyPart(z.name)}`} flexDirection="column" minWidth={0}>
            <Box flexDirection="row" alignItems="center" gap={SPACE.row} minWidth={0}>
              <Text size="footnote" weight="semibold">{z.name}</Text>
              {z.files.length > 0 && (
                <Box flexShrink={1} minWidth={0}>
                  <Text size="caption" color={palette.text2} wrap="truncate-end">{z.files.join(', ')}</Text>
                </Box>
              )}
            </Box>
            {z.why && <Text size="footnote" color={palette.text2} wrap="wrap">{z.why}</Text>}
          </Box>
        ))}
        {c.more > 0 && moreLink('changes-more', `${c.more} autre${c.more > 1 ? 's' : ''} zone${c.more > 1 ? 's' : ''}`, toggleChanges)}
        {changesShown && c.shown.length > 4 && moreLink('changes-more', 'Replier', toggleChanges)}
      </Box>
    )
    const mono = (text: string | undefined) =>
      text !== undefined && text !== '' && (
        <Text mono size="caption" color={palette.text2} wrap="wrap">
          {text}
        </Text>
      )
    // Un texte libre de la ligne (`attend:`, note, `src:`) dont les chemins de fichiers du projet trouvés
    // s'écrivent par leur seul nom, en lien qui ouvre le fichier (#234, choix de BBR) ; sans chemin trouvé, le texte tel quel.
    type TextLook = { mono?: boolean; size?: 'caption'; color: string }
    const linked = (where: string, text: string, look: TextLook) => {
      const parts = fileLinks(text)
      const plainText = (t: string, key: string) => (
        <Text key={key} {...(look.mono ? { mono: true } : {})} {...(look.size ? { size: look.size } : {})} color={look.color} wrap="wrap">
          {t}
        </Text>
      )
      if (!parts.some(x => 'path' in x && fileHits.has(x.path))) return plainText(text, `text:${where}`)
      return (
        <Box key={`linked:${where}`} flexDirection="row" flexWrap="wrap" flexShrink={1} minWidth={0}>
          {parts.map((x, i) => {
            const path = 'path' in x ? fileHits.get(x.path) : undefined
            if (!('path' in x)) return x.text.trim() === '' ? null : plainText(x.text, `text:${where}:${i}`)
            if (path === undefined) return plainText(x.path, `text:${where}:${i}`)
            const id = `lien:${where}:${path}`
            return graphic && Client ? (
              <Box key={`link:${where}:${i}`} {...edge} flexShrink={1} minWidth={0} hover={{ backgroundColor: palette.hover }}>
                <Text {...(look.size ? { size: look.size } : {})} color={palette.mine} wrap="truncate-end">{x.name}</Text>
                {hit(id, () => void openFile($, ficheSource, path), 1)}
              </Box>
            ) : (
              <Button key={`link:${where}:${i}`} plain label={x.name} onPress={() => void openFile($, ficheSource, path)} />
            )
          })}
        </Box>
      )
    }
    // Un bouton dessiné (Box et Svg), recouvert d'une zone de clic : un bouton de l'app ne porte
    // que du texte et ne s'étire pas. Au terminal, sans Svg, le bouton de l'app.
    const pressable = (id: string, onPress: () => void, look: RenderElement, fallback: RenderElement, grow = false) => {
      if (!Client || !Svg || !firstZone(id)) return fallback
      pressHandlers.set(id, onPress)
      return (
        <Box key={`pressable:${id}`} flexGrow={grow ? 1 : 0} flexShrink={0}>
          {look}
          {/* La zone de clic se compte en lignes de texte (20 px) : à 100 % d'un bouton de 32 px,
              elle pouvait n'en couvrir que le haut, et un clic dans le bas se perdait. Deux
              lignes couvrent le bouton entier ; elles débordent de 8 px sur l'espace dessous. */}
          <Box position="absolute" top={0} left={0} right={0}>
            <Client key={zoneKey(pressKey(id), 'press-hit')} module="./press-hit.tsx" props={{ id }} width="100%" height={BUTTON_HIT_ROWS} />
          </Box>
        </Box>
      )
    }
    // Le bouton principal : pleine largeur, fond `pri`, icône et texte `priText`.
    // Le bouton principal une fois le lancement demandé : grisé, sans zone de clic, pour qu'un
    // second clic ne fasse pas une seconde session. « Relancer », dessous, le rend s'il le faut.
    // Pendant les appels à l'app, la roue et « Lancement… » : rien n'est cliquable.
    const requested = () => {
      const pending = launchNote === LAUNCHING
      const label = pending ? 'Lancement…' : 'Lancement demandé'
      return Svg ? (
        <Box key="launch-requested" {...rounded} flexDirection="row" justifyContent="center" alignItems="center" gap={SPACE.row} flexGrow={1} backgroundColor={palette.btn}>
          {corners(RADIUS.control, palette.bg)}
          <Box flexDirection="row" alignItems="center">
            {strut(SIZE.strut.control, true)}
            {pending ? (
              <Svg source={spinnerIcon(palette.text2, 14, undefined)} alt="lancement" width={SIZE.icon.sm} height={SIZE.icon.sm} isInteractive />
            ) : (
              <Svg source={checkIcon(palette.text2, 14)} alt="demandé" width={SIZE.icon.sm} height={SIZE.icon.sm} />
            )}
          </Box>
          <Text weight="semibold" color={palette.text2}>{label}</Text>
        </Box>
      ) : (
        <Text dimColor>{label}</Text>
      )
    }
    // `tone` : d'autres couleurs que `pri` (le bleu de la carte d'une session), et le fond qui
    // l'entoure pour ses coins. L'encart de confirmation ouvert, son « Confirmer » est le seul plein :
    // le bouton plein passe en texte gris le temps de répondre (#256, maquette A).
    const primary = (
      id: string,
      mark: string,
      label: string,
      onPress: () => void,
      tone: { bg: string; fg: string; around: string } = { bg: palette.pri, fg: palette.priText, around: palette.clear },
    ) =>
      asking && !current.done ? (
        <Button key={id} plain dimColor label={label} onPress={onPress} />
      ) : pressable(
        id,
        onPress,
        <Box
          {...rounded}
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          gap={SPACE.row}
          flexGrow={1}
          backgroundColor={tone.bg}
          hover={{ backgroundColor: mixOver(tone.bg, tone.around, MIX.primaryHover) }}
        >
          {corners(RADIUS.control, tone.around)}
          <Box flexDirection="row" alignItems="center">
            {strut(SIZE.strut.control, true)}
            {Svg && <Svg source={mark} alt="icône" width={SIZE.icon.sm} height={SIZE.icon.sm} />}
          </Box>
          <Text weight="semibold" color={tone.fg}>{label}</Text>
        </Box>,
        <Button key={id} variant="primary" label={label} onPress={onPress} />,
        true,
      )
    // Un bouton icône : carré, fond `btn`, icône de 16 ; au terminal, le mot.
    // `small` : le bouton d'une ligne de texte, 24 px et une icône de 14 px, comme le crayon de la fiche (#193).
    // `small` : 24 px (le crayon) ; `chip` : 20 px, la hauteur d'une pastille, pour un bouton posé dans une
    // ligne de champ sans la grandir (#208, maquette B : les boutons de la ligne Fichiers).
    const action = (key: string, mark: string, label: string, onPress: () => void, scope?: string, small: boolean | 'chip' = false) => {
      const chip = small === 'chip'
      const iconSize = chip ? SIZE.icon.chip : small ? SIZE.icon.sm : SIZE.icon.md
      return pressable(
        key,
        onPress,
        <Box
          {...rounded}
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          paddingX={chip ? SPACE.tight : SPACE.indent}
          backgroundColor={palette.btn}
          hover={{ backgroundColor: palette.btnHover, ...(scope ? { scope } : {}) }}
        >
          {corners(chip ? RADIUS.chip : RADIUS.control, palette.bg)}
          {strut(chip ? SIZE.strut.chip : small ? SIZE.strut.row : SIZE.strut.control, true)}
          {Svg && <Svg source={mark} alt={label} width={iconSize} height={iconSize} />}
        </Box>,
        <Button key={key} plain label={label} onPress={onPress} />,
      )
    }
    // L'icône d'archive de la bande d'état (#302, maquette A, choix de BBR) : la boîte à flèche montante
    // seule, au filet de la bande ; armée, au filet orange. Un clic ouvre ou referme la confirmation, il ne
    // désarchive pas. Au terminal, un bouton à mot.
    const reopenArm = (fg: string) => {
      const press = () => void askReopen($, taskKey(current))
      const tone = reopenAsking ? palette.block : fg
      return pressable(
        'reopen-arm',
        press,
        // Une Box à filet pose son paddingY, 0 compris : sinon la marge d'office du bureau en fait une pilule
        // haute qui déborde de la bande (#352 ; capture de BBR au test de #341 en 0.232.0).
        <Box flexDirection="row" alignItems="center" paddingX={SPACE.tight} paddingY={0} borderStyle="round" borderColor={tone}>
          {strut(SIZE.strut.row)}
          {Svg && <Svg source={unarchiveIcon(reopenAsking ? palette.blockOn : fg, SIZE.icon.sm)} alt="Désarchiver la session" width={SIZE.icon.sm} height={SIZE.icon.sm} />}
        </Box>,
        <Button key="reopen-arm" plain label="Désarchiver la session" onPress={press} />,
      )
    }
    // La confirmation (#302) : l'encart du rond (#184), filet orange arrondi sur le fond du panneau, la
    // question en orange, le détail en gris ; « Désarchiver et ouvrir » désarchive puis ouvre, « Annuler »
    // referme (un clic ailleurs aussi).
    const reopenConfirm = (row: TaskSessionRow) => {
      const confirm = () => void reopenSession($, source, current, row, now)
      const cancel = () => void askReopen($, taskKey(current))
      return (
        <Box key="reopen-confirm" flexDirection="column" gap={SPACE.block} padding="sm" flexGrow={1} borderStyle="round" borderColor={palette.block}>
          <Text weight="semibold" color={palette.blockOn} wrap="wrap">{`Attention\u00a0: désarchiver la session de ${taskLabel(current.id as string, current.prefix)}\u00a0?`}</Text>
          <Text size="caption" color={palette.text2} wrap="wrap">{`« ${row.title} » revient dans la liste de l'app et s'ouvre, avec tout son historique.`}</Text>
          <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
            {pressable(
              'reopen-session',
              confirm,
              <Box {...rounded} flexDirection="row" alignItems="center" paddingX={SPACE.indent} backgroundColor={palette.pri}>
                {corners(RADIUS.control, palette.bg)}
                {strut(SIZE.strut.row, true)}
                <Text weight="semibold" color={palette.priText}>Désarchiver et ouvrir</Text>
              </Box>,
              <Button key="reopen-session" variant="primary" label="Désarchiver et ouvrir" onPress={confirm} />,
            )}
            <Button key="reopen-cancel" plain dimColor label="Annuler" onPress={cancel} />
          </Box>
        </Box>
      )
    }
    // Le bloc Brouillon (#236, maquette A1 « L'enveloppe », choix de BBR) : sous la bande d'état, le plus
    // récent des livrables texte. Un bandeau teinté (tuile, mot, fraîcheur) qui replie le bloc au clic ;
    // l'objet, puis une ligne par champ (À, Cc, Cci, PJ en jetons qui ouvrent le fichier : maquette B1 de
    // #264, sans filet), le corps coupé à puces « • » en retrait pendant, sa dernière ligne grise ;
    // « Ouvrir », « Voir tout · +N lignes », le statut. Au terminal, du texte et des boutons.
    const draftBlock = () => {
      if (!draft) return null
      const p = draft.preview
      const key = current.key
      const folded = draftFolded === key
      const opened = draftOpen === key
      const sent = p?.status?.tone === 'sent'
      const label = sent ? 'Envoyé' : current.done ? 'Livrable' : p?.kind === 'email' ? 'Brouillon à relire' : 'Brouillon'
      const ago = now - draft.mtime
      const fresh = `à jour · ${ago < 60_000 ? "à l'instant" : `il y a ${durationLabel(ago)}`}`
      const openIt = () => void openFile($, ficheSource, draft.path, { at: 'brouillon:ouvrir' })
      const toggleOpen = () => void setView($, v => ({ draftOpen: v.draftOpen === key ? '' : key }))
      const toggleFold = () => void setView($, v => ({ draftFolded: v.draftFolded === key ? '' : key }))
      const lines = p ? (opened ? p.body : p.short).split('\n') : []
      const dimLast = !opened && (p?.more ?? 0) > 0
      const headerRow = (id: string, label: string, value: RenderElement | RenderElement[]) => (
        <Box key={`draft-${id}`} flexDirection="row" gap={SPACE.tight}>
          <Box width={DRAFT_LABEL_CELLS} flexShrink={0}>
            <Text size="footnote" color={palette.text3}>{label}</Text>
          </Box>
          <Box flexDirection="row" flexWrap="wrap" gap={SPACE.tight} flexShrink={1} minWidth={0}>
            {value}
          </Box>
        </Box>
      )
      const people = (
        [
          ['to', 'À', p?.fields.to],
          ['cc', 'Cc', p?.fields.cc],
          ['bcc', 'Cci', p?.fields.bcc],
        ] as const
      ).flatMap(([id, label, value]) =>
        value ? [headerRow(id, label, <Text size="footnote" wrap="wrap" {...(id === 'to' ? {} : { color: palette.text2 })}>{value}</Text>)] : [],
      )
      const files = (p?.attachments ?? []).map((written, i) =>
        pressable(
          `brouillon:pj:${i}`,
          () => void openWritten($, ficheSource, written, `brouillon:pj:${i}`),
          <Box {...rounded} flexDirection="row" alignItems="center" gap={SPACE.tight} paddingX={SPACE.tight} backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }} minWidth={0}>
            {corners(RADIUS.chip, palette.bg)}
            {Svg && <Svg source={documentIcon(palette.text2, SIZE.icon.xs)} alt="pièce jointe" width={SIZE.icon.xs} height={SIZE.icon.xs} />}
            <Text size="caption" wrap="truncate-end">{written.split('/').pop() || written}</Text>
          </Box>,
          <Button key={`brouillon:pj:${i}`} plain label={written.split('/').pop() || written} onPress={() => void openWritten($, ficheSource, written, `brouillon:pj:${i}`)} />,
        ),
      )
      const statusPill = p?.status && (
        <Box key="draft-status" {...rounded} flexDirection="row" alignItems="center" paddingX={SPACE.tight} backgroundColor={sent ? palette.sel : palette.blockTint}>
          {corners(RADIUS.chip, palette.bg)}
          <Text size="caption" weight="semibold" color={sent ? palette.ok : palette.blockOn} wrap="truncate-end">
            {p.status.tone === 'todo' ? 'non envoyé' : sent ? 'envoyé' : p.status.text}
          </Text>
        </Box>
      )
      const button = (id: string, text: string, onPress: () => void, primary: boolean) =>
        pressable(
          id,
          onPress,
          <Box {...rounded} flexDirection="row" alignItems="center" gap={SPACE.tight} paddingX={SPACE.indent} backgroundColor={primary ? palette.pri : palette.btn} hover={{ backgroundColor: primary ? palette.pri : palette.btnHover }}>
            {corners(RADIUS.control, palette.bg)}
            {strut(SIZE.strut.row, true)}
            {primary && Svg && <Svg source={externalIcon(palette.priText, SIZE.icon.sm)} alt={text} width={SIZE.icon.sm} height={SIZE.icon.sm} />}
            <Text weight="semibold" color={primary ? palette.priText : palette.text}>{text}</Text>
          </Box>,
          <Button key={id} plain label={text} onPress={onPress} />,
        )
      const bodyText = lines.map((l, i) => {
        const dim = dimLast && i === lines.length - 1 ? { color: palette.text3 } : {}
        // Une puce (#264) : « • » à part, le texte qui déborde s'aligne sous le texte, pas sous la puce.
        const bullet = /^(\s*)• (.*)$/.exec(l)
        if (bullet)
          return (
            <Box key={`draft-line:${i}`} flexDirection="row" gap={SPACE.tight} paddingLeft={bullet[1]!.length > 0 ? SPACE.indent : undefined}>
              <Text size="footnote" color={palette.text2}>•</Text>
              <Box flexShrink={1} minWidth={0}>
                <Text size="footnote" wrap="wrap" {...dim}>{bullet[2]!}</Text>
              </Box>
            </Box>
          )
        return (
          <Text key={`draft-line:${i}`} size="footnote" wrap="wrap" {...dim}>
            {l === '' ? ' ' : l}
          </Text>
        )
      })
      return (
        <Box key="draft" paddingX={SPACE.indent}>
          <Box flexDirection="column" flexGrow={1} minWidth={0} paddingX={0} paddingY={0} borderStyle="round" borderColor={mixOver(palette.live, palette.border, MIX.draftBorder)}>
            <Box key="draft-top" {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY="xs" backgroundColor={palette.liveTint}>
              {Svg && <Svg source={envelopeTile(palette.live, palette.onAxis, 24)} alt="brouillon" width={24} height={24} />}
              <Text weight="semibold" color={palette.liveOn}>{label}</Text>
              <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" justifyContent="flex-end">
                <Text size="caption" color={palette.text2} wrap="truncate-end">{fresh}</Text>
              </Box>
              {hit('brouillon:plier', toggleFold)}
            </Box>
            {!folded && (
              <Box key="draft-body" flexDirection="column" gap={SPACE.block} paddingX={SPACE.indent} paddingY="sm">
                <Text weight="semibold" wrap="wrap">{p?.title ?? draft.name}</Text>
                {(people.length > 0 || files.length > 0) && (
                  <Box key="draft-head" flexDirection="column" gap={SPACE.tight}>
                    {people}
                    {files.length > 0 && headerRow('pj', 'PJ', files)}
                    {(p?.attachments ?? []).map((_, i) => noteUnder(`brouillon:pj:${i}`))}
                  </Box>
                )}
                {draft.tooBig ? (
                  <Text size="footnote" color={palette.text2}>trop long pour l'aperçu</Text>
                ) : p === undefined ? (
                  <Text size="footnote" color={palette.text2}>illisible</Text>
                ) : p.body === '' ? (
                  <Text size="footnote" color={palette.text2}>{p.kind === 'email' ? '(corps vide)' : 'fichier vide'}</Text>
                ) : (
                  <Box key="draft-text" flexDirection="column">
                    {bodyText}
                  </Box>
                )}
                <Box key="draft-actions" flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap">
                  {button('brouillon:ouvrir', 'Ouvrir', openIt, true)}
                  {p && p.more > 0 && button('brouillon:voir', opened ? 'Réduire' : `Voir tout · +${p.more} lignes`, toggleOpen, false)}
                  <Box flexGrow={1} />
                  {statusPill}
                </Box>
                {noteUnder('brouillon:ouvrir')}
              </Box>
            )}
          </Box>
        </Box>
      )
    }
    // La fiche (#142, maquette C) : l'en-tête Voies, la mission dans son cadre, puis les cartes que
    // l'état rend utiles (`ficheCards`), dans sa session comme au clic dans la roadmap.
    const children = allTasks.filter(x => x !== current && current.id !== undefined && x.parent === current.id)
    const links =
      prereqsFor(current).length + missingPrereqs(current, allTasks).length + unlocks.length + (current.parent !== undefined ? 1 : 0) + children.length
    const detailCount = [
      current.done,
      s.sujet !== '…',
      current.section !== '' && current.section !== 'En cours',
      stepOf,
      current.feedback,
      current.resp,
      ...Object.keys(cles).map(k => current.extra?.[k]?.length),
      current.qui,
      current.branche,
      current.due,
      current.fait,
      current.src,
      current.spec,
      fichePath ?? srcPath,
      current.ouvert,
    ].filter(Boolean).length
    // L'état en pastille : celui que Maestro voit dans sa session, celui de la session qui y travaille ailleurs.
    const ownRunning = focusBrand && ownBrand?.data.own.id !== undefined ? runningBySession.get(ownBrand.data.own.id) : undefined
    // #191 : à l'arrêt, sans question, sa branche en avance sur sa base : « à fusionner », pas « t'attend ».
    const stepsSession = inSession ? ownBrand?.data.own.id : liveOf(current)?.entry.sessionId
    const stepsNote = await readSteps($, stepsSession)
    // #395 : close, mais sa session a repris du travail depuis (une étape commencée après fait:) : la fiche
    // la suit comme une tâche en session, ses vraies étapes, sans Done ni « Archiver cette session ».
    const stepsDone = stepsClosed(current.done, stepsNote?.steps, current.fait)
    const waitState: BrandTask['state'] | undefined = stepsDone
      ? 'done'
      : focusBrand
        ? focusBrand.maestro && ownRunning !== undefined
          ? ownRunning
            ? 'live'
            : 'wait'
          : undefined
        : live
          ? live.entry.sessionId && runningBySession.get(live.entry.sessionId) === false
            ? 'wait'
            : 'live'
          : undefined
    if (!inSession) await behindDraw($, refreshAhead($, source, [stepsSession], now))
    const aheadNow = stepsSession ? aheadBySession.get(stepsSession)?.ahead : undefined
    // #468 (BBR) : à l'arrêt, sans question, sa PR fusionnée et sa ligne ouverte : « fusionnée · suite de main ».
    const ficheMerged = waitState === 'wait' && !current.done && stepsNote?.question === undefined && current.id !== undefined && (await mergedIdsOf($, source, [current])).has(current.id)
    const headState: BrandTask['state'] | undefined =
      waitState === 'wait' ? brandStateOf(taskSessionState({ asking: stepsNote?.question !== undefined, ahead: aheadNow ?? 0, ...(stepsNote ? { status: stepsNote } : {}), ...(ficheMerged ? { merged: true } : {}) })) : waitState
    // #440 : une ligne cloud n'a ni session locale ni étapes à lire ; sa fiche dit l'état de sa PR, celui de la bande.
    const cloudRow =
      !current.done && !headState && current.id !== undefined
        ? (await cloudTasksOf($, source, allTasks, t => t.label, now).catch(() => [] as BrandTask[])).find(c => c.id === current.id)
        : undefined
    const cloudNow = cloudRow?.cloud
    // #469 : une mission dit son état à elle (lancée, au travail, la phrase de fin), pas celui d'une PR.
    const cloudState = cloudNow ? cloudRowFiche({ cloud: cloudNow, ...(cloudRow?.mission ? { mission: cloudRow.mission } : {}) }) : undefined
    // Les étapes de sa session, et depuis quand elle tourne (#385) : une seule origine, le lancement, celle de la ligne En
    // cours et de la bande (`sinceOf`), pour la bande d'état et la durée de chaque étape.
    const stepsStatus = stepsNote ? shownStatus(stepsNote, stepsSession, stepsDone) : undefined
    const liveOrigin = live && !current.done ? (sinceOf(live.entry.sessionId, live.entry, live.inferred) ?? liveSince(live.entry.startedAt, live.entry.sessionId ? createdBySession.get(live.entry.sessionId) : undefined)) : undefined
    // RM-398 : une question posée l'emporte sur « en session » (un formulaire ouvert laisse la session tourner), et une
    // session sans état de bande (« #N · … » hors Maestro) reste « en session ».
    const question = live && !current.done ? stepsStatus?.question?.text : undefined
    const shownState = question !== undefined && (headState === undefined || headState === 'live') ? 'wait' : headState ?? (live && !current.done ? 'live' : undefined)
    // #480 : les passes de ses livraisons, dès la deuxième ; la PR de la lecture déjà gardée (60 s), rien à lire sans `livré:`.
    const fichePr = cloudRow?.mission ? undefined : cloudNow ?? currentPr(await prsOfDelivered($, source, [current]), current)
    const fichePasses = (current.livre?.length ?? 0) > 0
      ? deliveryPasses(current, { working: cloudNow ? cloudNow.state !== 'delivered' : headState !== undefined && headState !== 'done', ...(fichePr ? { pr: fichePr } : {}) })
      : []
    const ficheLivraisons = passesShown(fichePasses) ? fichePasses : []
    const layout = ficheCards({
      context: inSession ? 'session' : 'roadmap',
      done: current.done,
      live: live !== undefined,
      blocked: holder !== undefined,
      kept: kept !== undefined,
      attend: current.attend !== undefined,
      docs: docs.length,
      branch: facts?.branch.length ?? 0,
      links,
      details: detailCount,
      attachments: attachments.length,
      deliverables: deliverables.length,
      ...(ficheLivraisons.length > 0 ? { deliveries: ficheLivraisons.length } : {}),
    })
    const fullBrand = focusBrand ?? taskBrandOf(current, source, allTasks, { label: s.titre, prereqs: prereqsFor })
    // #291 : la voie (stations d'avant et d'après) quitte l'en-tête ; la jauge de chaîne, au pied, la remplace.
    // En édition (#342), l'en-tête reste celui de la fiche : rien ne bouge.
    const { before: _before, next: _next, ...headBrand } = fullBrand
    // Le résumé de la tête de chaque carte, ce qu'elle garde repliée (#199).
    const summaries: Record<FicheCard, string> = {
      avancement: cardSummary('avancement', {
        ...(facts ? { branch: facts.branch } : {}),
        ...(current.attend !== undefined ? { attend: attendWho(current.attend) } : {}),
        ...(ficheLivraisons.length > 0 ? { deliveries: ficheLivraisons.length } : {}),
      }),
      lancer: '',
      chaine: cardSummary('chaine', {
        ...(sisters?.mother.id ? { mother: { id: sisters.mother.id, done: sisters.done, total: sisters.total } } : {}),
        after: prereqsFor(current).flatMap(x => (x.id ? [x.id] : [])),
        unlocks: unlocks.flatMap(x => (x.id ? [x.id] : [])),
        ...(current.parent !== undefined ? { parent: current.parent } : {}),
      }),
      details: cardSummary('details', { details: detailCount }),
      pj: cardSummary('pj', { attachments: attachments.length }),
      livrables: cardSummary('livrables', { deliverables: deliverables.length }),
    }
    // L'état sous l'en-tête (#199, choix de Bertrand) : une bande teintée, son icône, son mot et pourquoi ;
    // il a quitté la ligne « Tâche lancée par Maestro », où il flottait à droite.
    const band = cloudState
      ? cloudState.band
      : shownState
      ? stateBand({
          state: shownState,
          abandoned,
          ...(question ?? stepsNote?.question?.text ? { question: (question ?? stepsNote?.question?.text)! } : {}),
          ...(aheadNow ? { ahead: aheadNow } : {}),
          ...(current.fait ? { fait: current.fait } : {}),
          ...(ficheMerged ? { merged: true } : {}),
          ...(relaunchOf(current) ? { relaunch: relaunchOf(current)! } : {}),
        })
      : undefined
    // #774 (lot B2, maquette 1) : une task à lots dont la session s'est arrêtée. Lancée de nouveau (session disparue), la fiche
    // reprend son cours.
    const stoppedLots = current.done || launched.includes(taskKey(current)) ? undefined : lotsStopped(current, ficheLots?.lots.find(l => !l.done)?.letter)
    // RM-398 : « en session », lue depuis la roadmap, la bande est le bouton qui ouvre la session ; le temps y laisse place au
    // geste sous la souris. Une vérification se distingue d'une réalisation (#291). Au terminal, le bouton reste dessous.
    const openWord = live && sessionTitleKind(live.entry.title) === 'check' ? 'Ouvrir la vérification' : 'Ouvrir la session'
    const bandOpens = Boolean(live && !inSession && !stoppedLots && band?.tone === 'live' && graphic && Client && Svg)
    const stateBox = () => {
      if (!band) return null
      const [bg, fg] = {
        wait: [palette.blockTint, palette.blockOn],
        live: [palette.liveTint, palette.liveOn],
        merge: [palette.waitTint, palette.waitOn],
        done: [palette.finishedTint, palette.finishedOn],
        cancel: [palette.sel, palette.text2],
      }[band.tone]
      const mark =
        band.mark === 'person'
          ? handIcon(fg, SIZE.icon.sm)
          : band.mark === 'merge'
            ? mergeIcon(fg, SIZE.icon.sm)
            : band.mark === 'check'
              ? checkIcon(fg, SIZE.icon.sm, STROKE.pill)
              : band.mark === 'spinner'
                ? spinnerIcon(fg, SIZE.icon.sm, undefined)
                : band.mark === 'bell'
                  ? bellIcon(fg, SIZE.icon.sm)
                  : undefined
      // La question se lit entière, à la ligne s'il le faut : l'icône et le mot restent sur sa première ligne.
      const wraps = band.tone === 'wait'
      const time = band.tone === 'live' && liveOrigin !== undefined ? sinceLabel(liveOrigin, now) : ''
      const row = (
        <Box key="state-band-row" paddingX={SPACE.indent}>
          <Box key="state-band" {...rounded} flexDirection="row" alignItems={wraps ? 'flex-start' : 'center'} gap={SPACE.row} paddingX={SPACE.indent} {...(wraps ? { paddingY: 'xs' as const } : {})} flexGrow={1} minWidth={0} backgroundColor={bg}>
            {corners(RADIUS.control, palette.bg)}
            {!wraps && strut(SIZE.strut.field, true)}
            {Svg && mark && <Svg source={rowMark(mark, SIZE.icon.sm, 20)} alt={BAND_MARK_WORDS[band.mark!]} width={SIZE.icon.sm} height={20} {...(band.mark === 'spinner' ? { isInteractive: true } : {})} />}
            {band.tone === 'cancel' && <Text color={fg}>⊘</Text>}
            <Box flexShrink={0}>
              <Text weight="semibold" color={fg}>{band.word}</Text>
            </Box>
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              {band.why !== '' && <Text color={palette.text} wrap={wraps ? 'wrap' : 'truncate-end'}>{band.why}</Text>}
            </Box>
            {time !== '' && <Text size="caption" tabular color={palette.text} {...(bandOpens ? { hover: { color: CLEAR } } : {})}>{time}</Text>}
            {reopenRow && reopenArm(fg)}
            {bandOpens && (
              <Box position="absolute" top={0} bottom={0} right={0} paddingX={SPACE.indent} flexDirection="row" alignItems="center" display="none" hover={{ display: 'flex' }}>
                <Text size="caption" weight="semibold" color={fg}>{openWord}</Text>
              </Box>
            )}
            {bandOpens && live && hit('open-session', () => void openSession($, live.entry))}
          </Box>
        </Box>
      )
      // Close, sa session archivée (#302) : la confirmation sous la bande ; une recherche en panne s'y dit.
      if (!reopenAsking && !sessionFail) return row
      return (
        <Box key="state-band-wrap" flexDirection="column" gap={SPACE.block}>
          {row}
          {reopenAsking && reopenRow && (
            <Box key="reopen-confirm-row" paddingX={SPACE.indent}>
              {reopenConfirm(reopenRow)}
            </Box>
          )}
          {sessionFail && !reopenRow && (
            <Box key="session-fail-row" paddingX={SPACE.indent}>
              <Text size="caption" color={palette.text2} wrap="wrap">{`Session non retrouvée : ${sessionFail}`}</Text>
            </Box>
          )}
        </Box>
      )
    }
    // L'encart « À essayer » (#635, redessiné par RM-398) d'une close publiée : ce qu'il faut regarder, et « C'est bon » (clé
    // verify-task) ; ensuite le filet gris et « Essayée », le retour en arrière étant dans Détails (unverify-task).
    const tried = current.done && current.verifie !== undefined && !isAbandoned(current) && current.id ? { id: current.id, ok: current.verifie !== 'non' } : undefined
    const markTried = (id: string, on: boolean) => () => void setVerified($, ficheSource, [id], on)
    const verifyBox = () => {
      if (!tried || (tried.ok && current.essai === undefined)) return null
      const run = markTried(tried.id, true)
      return (
        <Box key="verify-row" paddingX={SPACE.indent}>
          <Box key="verify-box" flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent} paddingY="sm" flexGrow={1} flexShrink={1} minWidth={0} borderStyle="round" borderColor={tried.ok ? palette.border : palette.block}>
            <Text size="footnote" weight="semibold" color={tried.ok ? palette.text2 : palette.blockOn} wrap="wrap">{tried.ok ? 'Essayée' : 'À essayer'}</Text>
            {current.essai !== undefined && <Text color={tried.ok ? palette.text2 : palette.text} wrap="wrap">{current.essai}</Text>}
            {!tried.ok && (
              <Box key="verify-act" flexDirection="row" alignItems="center">
                {pressable(
                  'verify-task',
                  run,
                  <Box {...rounded} flexDirection="row" alignItems="center" paddingX={SPACE.indent} backgroundColor={palette.pri} hover={{ backgroundColor: mixOver(palette.pri, palette.clear, MIX.primaryHover) }}>
                    {corners(RADIUS.control, palette.bg)}
                    {strut(SIZE.strut.control, true)}
                    <Text weight="semibold" color={palette.priText}>C'est bon</Text>
                  </Box>,
                  <Button key="verify-task" variant="primary" label="C'est bon" onPress={run} />,
                )}
              </Box>
            )}
          </Box>
        </Box>
      )
    }
    // Le bouton des maquettes (#306, maquette A plus visible) : une bande sous l'état, « Tester les maquettes »
    // en grand et le nom de la page ; il ouvre à chaque clic, jamais « Fermer » (#401, BBR au formulaire).
    const mockupBand = () => {
      if (!mockupPage) return null
      const word = 'Tester les maquettes'
      const press = () => void openMockup($, mockupPage.path, ficheSource.root ?? ficheSource.dir)
      if (!Svg) {
        return (
          <Box key="mockup-row" paddingX={SPACE.indent}>
            <Button key="mockup-btn" label={`${word} · ${mockupPage.name}`} onPress={press} />
          </Box>
        )
      }
      // #291 (fiche finale) : en gris, pour que seul « Ouvrir la session » soit bleu ; l'icône garde le bleu.
      const fg = palette.liveOn
      return (
        <Box key="mockup-row" paddingX={SPACE.indent}>
          <Box
            key="mockup-band"
            {...rounded}
            flexDirection="row"
            alignItems="center"
            gap={SPACE.row}
            paddingX={SPACE.indent}
            flexGrow={1}
            minWidth={0}
            backgroundColor={palette.btn}
            hover={{ backgroundColor: palette.btnHover }}
          >
            {corners(RADIUS.control, palette.bg)}
            {strut(SIZE.strut.control, true)}
            <Svg source={browserIcon(fg, SIZE.icon.md)} alt="Navigateur" width={SIZE.icon.md} height={SIZE.icon.md} />
            <Text size="footnote" weight="semibold" color={palette.text}>{word}</Text>
            <Box flexGrow={1} flexShrink={1} minWidth={0} alignItems="flex-end">
              <Text size="caption" color={palette.text2} wrap="truncate-end">{mockupPage.name}</Text>
            </Box>
            <Svg source={externalIcon(fg, SIZE.icon.xs)} alt="Ouvrir dans le volet" width={SIZE.icon.xs} height={SIZE.icon.xs} />
            {hit('mockup', press)}
          </Box>
        </Box>
      )
    }
    // Les pièces jointes (#204, maquette B, vignettes plus petites) et les livrables (#234) : les images en
    // vignettes de 48 × 64, un clic les ouvre en grand dans le panneau Fichiers ; dessous, une ligne par autre
    // fichier, un absent grisé (`missing`), sans clic. Au terminal, sans Svg, des boutons.
    const fileCard = (id: 'pj' | 'livrables', title: string, list: Attachment[], missing: string) => {
        const prefix = id === 'pj' ? 'pj' : 'livrable'
        const shown = list.filter(a => a.thumb && a.path && Svg && graphic)
        const rows = list.filter(a => !shown.includes(a))
        const open = (a: Attachment) => () => void openFile($, ficheSource, a.path!, { at: `${prefix}:${a.path}` })
        const kindWord = (a: Attachment) => (a.path === undefined ? missing : a.kind === 'image' ? 'image' : a.kind === 'pdf' ? 'PDF' : 'fichier')
        return card(
          id,
          title,
          summaries[id],
          <Box flexDirection="column">
            {shown.length > 0 && (
              <Box key={`${prefix}-thumbs`} flexDirection="row" flexWrap="wrap" gap={SPACE.row} paddingY="xs">
                {shown.map(a => (
                  <Box key={`${prefix}-thumb:${a.path}`} {...edge} flexShrink={0} hover={{ backgroundColor: palette.hover }}>
                    <Svg source={a.thumb!} alt={a.name} width={THUMB.width} height={THUMB.height} />
                    {hit(`${prefix}:${a.path}`, open(a))}
                  </Box>
                ))}
              </Box>
            )}
            {shown.map(a => noteUnder(`${prefix}:${a.path}`))}
            {rows.map(a => {
              const tone = a.path ? palette.text2 : palette.text3
              const mark = a.kind === 'image' ? imageIcon(tone, SIZE.icon.sm) : documentIcon(tone, SIZE.icon.sm)
              return (
                <Box key={`${prefix}-row:${a.written}`} flexDirection="column">
                  {ruleAbove}
                  {graphic ? (
                    <Box key={`${prefix}-line:${a.written}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} {...(a.path ? { hover: { backgroundColor: palette.hover } } : {})}>
                      {strut(SIZE.strut.field)}
                      {icon(mark, kindWord(a), SIZE.icon.sm, '▫', tone)}
                      <Box flexGrow={1} flexShrink={1} minWidth={0}>
                        <Text wrap="truncate-end" {...(a.path ? {} : { color: palette.text3 })}>{a.name}</Text>
                      </Box>
                      <Text size="caption" color={palette.text3}>{kindWord(a)}</Text>
                      {a.path && hit(`${prefix}:${a.path}`, open(a))}
                    </Box>
                  ) : a.path ? (
                    <Button key={`${prefix}-open:${a.written}`} plain label={`${a.name} · ${kindWord(a)}`} onPress={open(a)} />
                  ) : (
                    <Text dimColor>{`${a.name} · ${missing}`}</Text>
                  )}
                  {noteUnder(`${prefix}:${a.path}`)}
                </Box>
              )
            })}
          </Box>,
        )
    }
    // --- La fiche finale (#291, choix de BBR du 2026-11-04) -----------------------------------------------
    // Le geste du moment en tête : en session, « Ouvrir la session », la roue et la durée à droite (la bande
    // d'état et la carte de la session ne font plus qu'un) ; à lancer, « Lancer » et « Vérifier », et le message
    // au brief derrière « + Ajouter un message au brief ».
    // Une mère (#447) : ni « Lancer » ni l'interrupteur Cloud | Mac ; ses étapes se lancent une à une.
    const launchable = !current.done && !live && !launched.includes(taskKey(current)) && !isMother(current, allTasks)
    // #416 (maquette B) : une routine n'a pas de cible ; une autre tâche lance vers la cible de l'interrupteur.
    const targeted = !isRoutine(current)
    // RM-625 : cloud coupé, ni interrupteur ni reco ; la valeur se lit avant `recoOf` et `launchTargetOf`.
    const placed = targeted && launchable && (await readCloudAllowed($))
    if (placed) {
      void loadRepoReach($, source)
      if (!repoReach.known) repoReach.redraw = true
    }
    if (targeted && launchable) {
      loadRecoDocs($, source, current)
      askJudge($, source, current)
    }
    const reco = recoOf(source, current)
    const target = launchTargetOf(source, current)
    const launchNow = () =>
      void (isRoutine(current)
        ? launchRoutine($, source, current, s.titre)
        : targeted && target === 'cloud'
          ? launchCloud($, source, current, s.titre)
          : launchSession($, source, current, s.titre, launchExtra))
    // L'interrupteur Local | Cloud, posé sur la reco (« conseillé ») ; au terminal, deux boutons.
    const targetSwitch = (): RenderElement => {
      const seg = (t: Sessions) => {
        // #622 (choix de BBR du 2026-11-16, « Cloud grisé ») : sans dépôt joignable, Cloud reste à sa place, grisé et
        // inerte ; la ligne sous « Lancer » dit pourquoi.
        if (t === 'cloud' && !cloudReachable(source)) {
          return Svg ? (
            <Box key="launch-target:cloud" {...rounded} flexDirection="row" alignItems="center" gap={SPACE.tight} paddingX={SPACE.indent}>
              {strut(SIZE.strut.field, true)}
              <Svg source={cloudIcon(palette.text3, SIZE.icon.sm)} alt="Cloud indisponible : aucun dépôt joignable" width={SIZE.icon.sm} height={SIZE.icon.sm} />
              <Text size="footnote" color={palette.text3}>Cloud</Text>
            </Box>
          ) : (
            <Text key="launch-target:cloud" dimColor>Cloud (sans dépôt)</Text>
          )
        }
        const on = t === target
        const word = t === 'cloud' ? 'Cloud' : 'Local'
        const ink = on ? palette.text : palette.text2
        return pressable(
          `launch-target:${t}`,
          () => void setLaunchTarget($, current, t),
          <Box {...rounded} flexDirection="row" alignItems="center" gap={SPACE.tight} paddingX={SPACE.indent} {...(on ? { backgroundColor: segmentOn } : { hover: { backgroundColor: segmentHover } })}>
            {corners(RADIUS.chip, palette.btn)}
            {strut(SIZE.strut.field, true)}
            {Svg && <Svg source={t === 'cloud' ? cloudIcon(ink, SIZE.icon.sm) : playIcon(ink, SIZE.icon.sm)} alt={word} width={SIZE.icon.sm} height={SIZE.icon.sm} />}
            <Text size="footnote" weight={on ? 'semibold' : 'regular'} color={ink}>{word}</Text>
            {t === reco.lieu && <Text size="caption" color={on && follows ? palette.text2 : palette.text3}>conseillé</Text>}
          </Box>,
          <Button key={`launch-target:${t}`} plain dimColor={!on} label={`${on ? '● ' : ''}${word}${t === reco.lieu ? ' (conseillé)' : ''}`} onPress={() => void setLaunchTarget($, current, t)} />,
        )
      }
      return (
        <Box key="launch-target" flexDirection="row">
          <Box {...rounded} flexDirection="row" backgroundColor={palette.btn}>
            {corners(RADIUS.control, palette.bg)}
            {seg('cloud')}
            {seg('mac')}
          </Box>
        </Box>
      )
    }
    // La raison de la reco, en une ligne sous « Lancer ».
    const recoLine = (): RenderElement => (
      <Box key="launch-reco" flexDirection="row" gap={SPACE.tight} alignItems="flex-start" minWidth={0}>
        {Svg && <Svg source={reco.lieu === 'cloud' ? cloudIcon(palette.live, SIZE.icon.sm) : playIcon(palette.text3, SIZE.icon.sm)} alt={reco.lieu === 'cloud' ? 'cloud' : 'local'} width={SIZE.icon.sm} height={SIZE.icon.sm} />}
        {/* Le mot ne se coupe pas (capture de BBR, 0.259.0) : seule la raison passe à la ligne. */}
        <Box flexShrink={0}>
          <Text size="caption" weight="semibold" color={palette.text} wrap="truncate-end">{`Recommandé : ${reco.lieu === 'cloud' ? 'cloud' : 'local'}`}</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text size="caption" color={palette.text2} wrap="wrap">{`· ${reco.why}`}</Text>
        </Box>
      </Box>
    )
    const toggleBrief = () => void setView($, v => ({ briefOpen: v.briefOpen === taskKey(current) ? '' : taskKey(current) }))
    // #336 (maquette A) : dans la session de sa tâche close, la bande grise « Archiver cette session » ; relue au clic.
    const archiveSelfBand = (): RenderElement => {
      const press = () => void archiveSelf($, ficheSource, current, own)
      if (!Svg) {
        return (
          <Box key="top-action" paddingX={SPACE.indent}>
            <Button key="archive-self" label="Archiver cette session" onPress={press} />
          </Box>
        )
      }
      return (
        <Box key="top-action" paddingX={SPACE.indent} flexDirection="row">
          {pressable(
            'archive-self',
            press,
            <Box {...rounded} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} flexGrow={1} minWidth={0} backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }}>
              {corners(RADIUS.control, palette.bg)}
              {strut(SIZE.strut.control, true)}
              <Svg source={archiveIcon(palette.text, SIZE.icon.md)} alt="Archiver" width={SIZE.icon.md} height={SIZE.icon.md} />
              <Text size="footnote" weight="semibold" color={palette.text}>Archiver cette session</Text>
              <Box flexGrow={1} flexShrink={1} minWidth={0} alignItems="flex-end">
                <Text size="caption" color={palette.text2} wrap="truncate-end">réversible</Text>
              </Box>
            </Box>,
            <Button key="archive-self" label="Archiver cette session" onPress={press} />,
            true,
          )}
        </Box>
      )
    }
    // Le lien de la PR d'une tâche cloud (#435) : le bouton à icône externe de « Ouvrir la session ».
    const prAction = (pr: CloudPr): RenderElement => (
      <Box key="top-action" paddingX={SPACE.indent} flexDirection="row">
        {primary('open-pr', externalIcon(palette.priText, 14), pr.number !== undefined ? `Ouvrir la PR ${pr.number}` : 'Ouvrir la PR', () => void openCloudPr($, pr))}
      </Box>
    )
    const topAction = (): RenderElement | null => {
      if (current.done && inSession && stepsDone) return archiveSelfBand()
      if (prLink && !live) return prAction(prLink)
      if (current.done) return null
      // Dans sa propre session, « Ouvrir la session » n'a pas de sens (#336) : la bande d'état suffit.
      if (live && inSession) return null
      // #774 (lot B2) : sa note, puis « Reprendre au lot X », qui l'emporte sur « Ouvrir la session » et sur « Lancer ».
      if (stoppedLots) {
        const resume = () => void resumeLotsTask($, source, current, s.titre, live?.entry, stoppedLots.letter)
        return (
          <Box key="top-action" flexDirection="column" gap={SPACE.block} paddingX={SPACE.indent}>
            <Text size="footnote" color={palette.text2} wrap="wrap">
              {stoppedLots.since !== undefined ? `Session arrêtée depuis ${durationLabel(now - stoppedLots.since)}, au lot ${stoppedLots.letter}.` : `Session arrêtée, au lot ${stoppedLots.letter}.`}
            </Text>
            <Box flexDirection="row">{primary('resume-lots', playIcon(palette.bg, 14), `Reprendre au lot ${stoppedLots.letter}`, resume, { bg: palette.live, fg: palette.bg, around: palette.clear })}</Box>
          </Box>
        )
      }
      if (live) {
        // RM-398 : une session qui tourne s'ouvre par sa bande ; le bouton bleu reste pour celle qui attend un geste.
        if (bandOpens) return null
        const openIt = () => void openSession($, live.entry)
        return (
          <Box key="top-action" paddingX={SPACE.indent} flexDirection="row">
            {pressable(
              'open-session',
              openIt,
              <Box {...rounded} flexDirection="row" justifyContent="center" alignItems="center" paddingX={SPACE.indent} flexGrow={1} backgroundColor={palette.live} hover={{ backgroundColor: mixOver(palette.live, palette.clear, MIX.primaryHover) }}>
                {corners(RADIUS.control, palette.bg)}
                {strut(SIZE.strut.control, true)}
                <Text weight="semibold" color={palette.bg}>{openWord}</Text>
              </Box>,
              <Button key="open-session" variant="primary" label={openWord} onPress={openIt} />,
              true,
            )}
          </Box>
        )
      }
      const briefShown = briefOpen === taskKey(current)
      return (
        <Box key="top-action" flexDirection="column" gap={SPACE.block} paddingX={SPACE.indent}>
          {placed && targetSwitch()}
          <Box flexDirection="row" alignItems="stretch" gap={SPACE.row}>
            {launched.includes(taskKey(current)) && requested()}
            {/* Un clic lance : plus de confirmation (2026-10-25) ; une routine (#280) fait le geste de son ▶. */}
            {launchable && primary('launch', playIcon(palette.priText, 14), 'Lancer', launchNow)}
            {/* « Vérifier » : une session qui dit si la tâche est encore à jour, sans la faire. */}
            {launchable && (
              <Box key="check-row" flexDirection="row" alignItems="center">
                <Button key="check" plain dimColor label="Vérifier" onPress={() => void launchSession($, source, current, s.titre, launchExtra, 'check')} />
              </Box>
            )}
          </Box>
          {placed && recoLine()}
          {/* Bloquée : une ligne, la jauge de chaîne au pied dit le reste ; « Lancer » reste possible. */}
          {holder && (
            <Text size="caption" color={palette.blockOn} wrap="wrap">
              {holder.parent
                ? `Bloquée : son thème « ${short(holder.parent).titre} » attend « ${short(holder.pre).titre} ».`
                : `Bloquée : « ${short(holder.pre).titre} » n'est pas encore faite.`}
            </Text>
          )}
          {launchable && Input && !briefShown && moreLink('brief-open', '+ Ajouter un message au brief', toggleBrief)}
          {/* Un message en plus du brief, facultatif ; Entrée lance comme « Lancer ». Sa clé suit la tâche. */}
          {launchable && Input && briefShown && (
            <Input
              key={`launch-extra:${current.key}`}
              rows={2}
              placeholder="Message additionnel (facultatif)"
              submitLabel="lancer"
              onInput={(value: string) => {
                setLaunchExtra(value)
              }}
              onSubmit={(value: string) => {
                setLaunchExtra(value)
                void launchSession($, source, current, s.titre, value)
              }}
            />
          )}
          {/* #465 : « Carte de session posée » seulement une fois la carte posée, jamais pendant « Lancement… ». */}
          {launched.includes(taskKey(current)) &&
            launchNote !== LAUNCHING &&
            waitBand(
              'launched-note',
              waitNote('launched'),
              <Button key="launch-again" plain label="Relancer" onPress={() => void setView($, v => ({ launched: v.launched.filter(k => k !== taskKey(current)) }))} />,
            )}
          {launchNote === LAUNCHED ? (
            <Box flexDirection="row" alignItems="center" gap={SPACE.row} padding="sm" borderStyle="round" borderColor={palette.border}>
              {icon(checkIcon(palette.ok), 'lancée', 16, '✓', 'success')}
              <Text>{LAUNCHED}</Text>
            </Box>
          ) : (
            launchNote !== '' && launchNote !== LAUNCHING && <Text color={palette.text2}>{launchNote}</Text>
          )}
          {/* La carte refusée par le mode auto : le geste qui passe la session en bypass (#248). */}
          {launchNote === AUTO_BLOCKED && <Button key="auto-bypass" label="Passer en bypass" onPress={() => void switchToBypass($, taskKey(current))} />}
        </Box>
      )
    }
    // La durée d'une close (#314), au bout de la ligne du titre (#341, A2) : le temps total à gauche du petit donut ;
    // un clic sur une part ne montre que sa ligne, son nom et son temps, sa précision au-dessus du texte ;
    // un second clic, sur la part ou sur sa ligne, revient au total.
    const dureePrefix = `duree:${taskKey(current)}:`
    const dureePick = gaugePick.startsWith(dureePrefix) && gaugePick.length > dureePrefix.length ? Number(gaugePick.slice(dureePrefix.length)) : undefined
    const dureePart = duration && dureePick !== undefined ? duration.parts[dureePick] : undefined
    const dureeToggle = (i: number) => () => void setView($, v => ({ gaugePick: v.gaugePick === `${dureePrefix}${i}` ? '' : `${dureePrefix}${i}` }))
    const drawsDonut = Boolean(Svg && graphic && Client)
    const timeSide = (big: string, small: string, pick?: () => void) => (
      <Box key="carton-time-side" flexDirection="column" alignItems="flex-end">
        <Text weight="semibold" tabular>{big}</Text>
        <Text size="caption" color={palette.text2}>{small}</Text>
        {pick && hit('duree-part', pick)}
      </Box>
    )
    const timeBox = (): RenderElement | null => {
      if (current.done && duration) {
        const total = spanLabel(duration.total)
        return (
          <Box key="carton-time" flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
            {dureePart && dureePick !== undefined ? timeSide(spanLabel(dureePart.ms), dureePart.label, dureeToggle(dureePick)) : timeSide(total, 'au total')}
            {Svg && (
              <Box key="duree-donut" flexDirection="column" flexShrink={0}>
                <Svg source={donutIcon(palette, duration.parts, DURATION_DONUT, dureePart ? dureePick : undefined)} alt={`Durée ${total}`} width={DURATION_DONUT} height={DURATION_DONUT} />
                {drawsDonut && (
                  <Box position="absolute" top={0} left={0} right={0} bottom={0}>
                    <Client key={zoneKey(DONUT_HIT, 'donut-hit')} module="./donut-hit.tsx" props={{ shares: duration.parts.map(p => p.ms), pick: dureePrefix }} width="100%" height="100%" />
                  </Box>
                )}
              </Box>
            )}
          </Box>
        )
      }
      return null
    }
    // Le texte de la fiche, sans cadre (RM-398) : close, « Ce qu'on a fait », le récap de sa session ou le Fait du bilan ;
    // sinon le résumé de la fiche (#790), les phrases gardées par #341, ou le libellé, ses puces (#278) ou ses trois
    // premières lignes. Le reste se lit dans Détails, « Texte d'origine ».
    const madeRow = current.done ? fin?.rows.find(r => r.name === 'Fait') : undefined
    const lead = current.done
      ? fin?.recap
        ? `**Ce qu'on a fait.** ${fin.recap}`
        : madeRow
          ? `${abandoned ? '' : "**Ce qu'on a fait.** "}${madeRow.md}`
          : ficheText?.resume || undefined
      : ficheText?.resume || (storedPitch ? `**Ce qu'on va lancer.** ${storedPitch.text}` : undefined)
    const shortLabel = lead || bulleted ? undefined : missionShort(current.label)
    const wholeShown = !lead && !shortLabel?.cut
    const textBlock = () => (
      <Box key="fiche-text" flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent}>
        {dureePart && <Text key="duree-note" size="caption" color={palette.text2} wrap="wrap">{dureePart.note}</Text>}
        {/* Sans dessin (le terminal), les parts du donut en boutons. */}
        {current.done && duration && !drawsDonut && (
          <Box flexDirection="row" flexWrap="wrap" gap={SPACE.row}>
            {duration.parts.map((p, i) => <Button key={`duree:${p.kind}`} plain dimColor={dureePick !== i} label={p.label} onPress={dureeToggle(i)} />)}
          </Box>
        )}
        {/* En édition (#342), le texte s'ouvre en champ, le libellé de la ligne, tant qu'aucune session ne la tient. */}
        {editSlot(
          !shownState && !cloudState ? editSpecs.find(spec => spec.field === 'label') : undefined,
          <Box key="fiche-lead" flexDirection="column" gap={SPACE.tight}>
            {lead ? <Markdown text={codeKeptWhole(lead)} /> : bulleted ? missionList(bulleted) : <Text wrap="wrap">{shortLabel?.text ?? current.label}</Text>}
            {wholeShown && noteShown && linked('note', noteShown, { color: palette.text2 })}
          </Box>,
          clip(current.label, 80),
        )}
      </Box>
    )
    const bodyWidth = fullWidth((e.props as { bodyColumns?: number }).bodyColumns ?? 48)
    // La tête d'une section de la fiche (RM-398), celle des sections de la liste : son nom, son compte, son trait.
    const sectionTop = (id: string, name: string, count: string) => (
      <Box key={`section:${id}`} flexDirection="column" paddingX={SPACE.indent}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap={SPACE.row}>
          <Text size="heading" weight="semibold">{name}</Text>
          <Text size="footnote" tabular color={palette.text2} wrap="truncate-end">{count}</Text>
        </Box>
        {strut(SIZE.headGap)}
        {Svg && <Svg source={sectionRuleIcon(palette.text, palette.border, bodyWidth)} alt="trait" height={2} />}
      </Box>
    )
    // Un repli de la fiche (RM-398), propre à cette task : ses étapes, ses lots livrés, ses lots à venir.
    const unfoldKey = (id: string) => `${id}:${taskKey(current)}`
    const unfolded = (id: string) => (view.unfolded ?? []).includes(unfoldKey(id))
    const toggleUnfold = (id: string) => () =>
      void setView($, v => {
        const key = unfoldKey(id)
        const list = v.unfolded ?? []
        return { unfolded: list.includes(key) ? list.filter(k => k !== key) : [...list, key] }
      })
    // La marque d'un lot ou d'une étape, sur 16 px, haute comme sa ligne : elle la tient sans cale.
    const progressMark = (mark: Mark | 'none', tall: number) => {
      if (!Svg) return <Text color={mark === 'now' ? palette.live : palette.text2}>{{ ok: '✓', now: '●', next: '○', none: ' ' }[mark]}</Text>
      const drawn = { ok: checkIcon(palette.finishedOn, SIZE.icon.md, STROKE.pill), now: discIcon(palette.live), next: ringIcon(palette.text3), none: '<svg xmlns="http://www.w3.org/2000/svg"/>' }[mark]
      return <Svg source={rowMark(drawn, SIZE.icon.md, tall)} alt={{ ok: 'fait', now: 'en cours', next: 'à venir', none: 'espace' }[mark]} width={SIZE.icon.md} height={tall} />
    }
    const progressLine = (key: string, mark: Mark, text: string, o: { step?: boolean; side?: string; strong?: boolean; letter?: string } = {}) => (
      <Box key={key} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} minWidth={0}>
        {progressMark(mark, o.step ? SIZE.strut.row : SIZE.strut.field)}
        {o.letter && (
          <Box flexShrink={0}>
            <Text size="footnote" weight="semibold" color={mark === 'now' ? palette.liveOn : palette.text2}>{o.letter}</Text>
          </Box>
        )}
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text wrap="truncate-end" {...(o.strong ? { weight: 'semibold' as const } : {})} color={mark === 'ok' || (o.step && mark === 'next') ? palette.text2 : palette.text}>{text}</Text>
        </Box>
        {o.side && (
          <Box flexShrink={0}>
            <Text size="caption" tabular color={mark === 'now' ? palette.liveOn : palette.text2}>{o.side}</Text>
          </Box>
        )}
      </Box>
    )
    // Le lien d'un repli : son mot et sa flèche. `inset` : sous le nom des lots, pas sous leur marque.
    const foldLink = (id: string, label: string, inset: boolean) => {
      const opened = unfolded(id)
      const word = opened ? 'Replier' : label
      return (
        <Box key={`fold:${id}`} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent}>
          {inset && progressMark('none', SIZE.strut.field)}
          {graphic && Client && Svg ? (
            <Box key={`hit:${id}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} hover={{ backgroundColor: palette.hover }}>
              <Text size="footnote" color={palette.text2}>{word}</Text>
              <Svg source={rowMark(chevronIcon(palette.text2, true, SIZE.icon.sm, opened), SIZE.icon.sm, SIZE.strut.row)} alt={opened ? 'déplié' : 'replié'} width={SIZE.icon.sm} height={SIZE.strut.row} />
              {hit(id, toggleUnfold(id), 1)}
            </Box>
          ) : (
            <Button key={id} plain dimColor label={word} onPress={toggleUnfold(id)} />
          )}
        </Box>
      )
    }
    const stepsBar = (v: StepsView, inset: boolean) =>
      Svg && (
        <Box key="steps-bar" flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent}>
          {inset && progressMark('none', 10)}
          <Box flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
            <Svg
              source={gaugeIcon(v.rows.map(r => ({ ok: 'done', now: 'pre', next: 'open' } as const)[r.mark]), { done: palette.finished, here: palette.live, pre: palette.live, next: palette.live, open: palette.sel, none: palette.sel, cancelled: palette.sel, ring: palette.live }, bodyWidth, 10, true)}
              alt={v.count}
              height={10}
            />
          </Box>
        </Box>
      )
    const stepLines = (v: StepsView) => v.rows.map((r, i) => progressLine(`step-row:${i}`, r.mark, r.text, { step: true, strong: r.mark === 'now', side: r.time }))
    // Un lot livré ou à venir (RM-411, maquette-deux-vues.html) : sa lettre, son nom ; ses étapes, s'il en a, se déplient au clic.
    const lotLine = (key: string, mark: Mark, l: LotRow) => {
      if (!l.steps) return progressLine(key, mark, l.name, { letter: l.letter })
      const id = `lot-steps:${l.letter}`
      const opened = unfolded(id)
      return (
        <Box key={`${key}:block`} flexDirection="column">
          {graphic && Client && Svg ? (
            <Box key={`hit:${id}`} {...edge} flexDirection="row" alignItems="center" minWidth={0} hover={{ backgroundColor: palette.hover }}>
              <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="column">{progressLine(key, mark, l.name, { letter: l.letter, side: l.time })}</Box>
              <Box flexShrink={0} paddingRight={SPACE.indent}>
                <Svg source={rowMark(chevronIcon(palette.text2, true, SIZE.icon.sm, opened), SIZE.icon.sm, SIZE.strut.row)} alt={opened ? 'déplié' : 'replié'} width={SIZE.icon.sm} height={SIZE.strut.row} />
              </Box>
              {hit(id, toggleUnfold(id), 1)}
            </Box>
          ) : (
            <Box key={`fold:${id}`} flexDirection="row" alignItems="center" minWidth={0}>
              <Box flexShrink={1} minWidth={0} flexDirection="column">{progressLine(key, mark, l.name, { letter: l.letter, side: l.time })}</Box>
              <Button key={id} plain dimColor label={opened ? 'Replier' : 'Voir les étapes'} onPress={toggleUnfold(id)} />
            </Box>
          )}
          {opened &&
            l.steps.rows.map((r, i) => (
              <Box key={`lot-step:${l.letter}:${i}`} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} minWidth={0}>
                {progressMark('none', SIZE.strut.row)}
                <Box flexGrow={1} flexShrink={1} minWidth={0}><Text size="footnote" color={palette.text2} wrap="truncate-end">{r.text}</Text></Box>
                {r.time !== '' && <Text size="caption" tabular color={palette.text2}>{r.time}</Text>}
              </Box>
            ))}
        </Box>
      )
    }
    // « Avancement » (RM-398, maquette-fiche-finale.html) : les lots, et les étapes de la session sous le lot qu'elles nomment.
    const stepClock = { now, closed: stepsDone, ...(stepsStatus ? { at: stepsStatus.at } : {}), ...(liveOrigin !== undefined ? { origin: liveOrigin } : {}) }
    const progress = avancementOf({
      ...(ficheLots ? { lots: ficheLots.lots } : {}),
      steps: stepsStatus?.steps ?? [],
      times: stepTimes(stepsStatus?.steps ?? [], stepClock),
      minutes: stepMinutes(stepsStatus?.steps ?? [], stepClock),
      running: !stoppedLots && (shownState === 'live' || shownState === 'wait' || shownState === 'merge' || (inSession && !stepsDone) || (cloudNow !== undefined && cloudState?.state === 'live')),
      closed: stepsDone,
      now,
    })
    const progressBox = (): RenderElement | null => {
      if (!progress && !ficheLots?.toi) return null
      const cur = progress?.current
      const opened = unfolded('steps-open')
      const nextOpen = unfolded('lots-next')
      return (
        <Box key="progress" flexDirection="column" gap={SPACE.tight}>
          {sectionTop('avancement', 'Avancement', progress?.count ?? '')}
          <Box key="progress-body" flexDirection="column">
            {ficheLots?.toi && (
              <Box key="lots-toi-wrap" paddingX={SPACE.indent} paddingY="xs" minWidth={0}>
                <Box key="lots-toi" {...edge} flexDirection="row" paddingX="sm" paddingY="xs" minWidth={0} flexGrow={1} backgroundColor={palette.blockTint}>
                  <Text size="footnote" color={palette.blockOn} wrap="wrap">
                    <Text size="footnote" weight="semibold" color={palette.blockOn}>{`À toi · lot ${ficheLots.toi.letter} :`}</Text>
                    {` ${ficheLots.toi.text}`}
                  </Text>
                </Box>
              </Box>
            )}
            {progress && progress.done.label !== '' && foldLink('lots-done', progress.done.label, progress.next.shown.length > 0 || cur !== undefined)}
            {progress && [...progress.done.shown, ...(unfolded('lots-done') ? progress.done.hidden : [])].map((l, i) => lotLine(`lot-done:${i}`, 'ok', l))}
            {cur && (
              <Box key="lot-now" {...rounded} flexDirection="column" paddingY="xs" backgroundColor={palette.liveTint}>
                {corners(RADIUS.control, palette.bg)}
                {progressLine('lot-now-name', 'now', cur.name, { strong: true, side: cur.side, letter: cur.letter })}
                {cur.steps && stepsBar(cur.steps, true)}
                {cur.steps?.now && !opened && (
                  <Box key="step-now" flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} minWidth={0}>
                    {progressMark('none', SIZE.strut.row)}
                    <Box flexGrow={1} flexShrink={1} minWidth={0}>
                      <Text wrap="truncate-end">{cur.steps.now.text}</Text>
                    </Box>
                    {cur.steps.now.since !== '' && <Text size="caption" tabular color={palette.liveOn}>{cur.steps.now.since}</Text>}
                  </Box>
                )}
                {cur.steps && foldLink('steps-open', 'Voir les étapes', true)}
                {cur.steps && opened && stepLines(cur.steps)}
              </Box>
            )}
            {progress && [...progress.next.shown, ...(nextOpen ? progress.next.hidden : [])].map((l, i) => lotLine(`lot-next:${i}`, 'next', l))}
            {progress && progress.next.label !== '' && foldLink('lots-next', progress.next.label, true)}
            {progress?.steps && !progress.steps.folded && stepsBar(progress.steps, false)}
            {progress?.steps?.folded && foldLink('steps-open', progress.steps.label, false)}
            {progress?.steps && (!progress.steps.folded || opened) && stepLines(progress.steps)}
          </Box>
        </Box>
      )
    }
    // « Et après ? » (RM-398, maquettes maquette-fiche-finale.html et maquette-finale.html) : les tasks nées de la session de
    // celle-ci, leur état à droite, qui laisse place au geste sous la souris. Celles d'un autre projet, à part.
    const afterMine = afterRows({
      own: current,
      tasks: allTasks,
      born: born.here,
      // Un thème ne se lance pas : il attend ses tasks, sauf si l'une d'elles est en route.
      stateOf: x => {
        const kids = isMother(x, allTasks) ? allTasks.filter(k => k.parent === x.id) : []
        return [x, ...kids].some(y => !y.done && (isLive(y) || y.branche !== undefined)) ? 'live' : kids.length > 0 || blockerFor(x) !== undefined ? 'blocked' : undefined
      },
    })
    const afterLaunch = (x: Task) => () =>
      void (isRoutine(x)
        ? launchRoutine($, source, x, short(x).titre)
        : launchTargetOf(source, x) === 'cloud'
          ? launchCloud($, source, x, short(x).titre)
          : launchSession($, source, x, short(x).titre, ''))
    type AfterLine = { key: string; mark: string; name: string; number: string; word: string; tone: string; icon?: string; open?: () => void; act?: { word: string; press: () => void }; under?: RenderElement }
    const afterLine = (l: AfterLine) => {
      const row = `after:${l.key}`
      const name = <Text wrap="truncate-end" {...(l.open ? { hover: { underline: true } } : {})}>{l.name}</Text>
      const state = (
        <Box key={`after-state:${l.key}`} flexDirection="row" alignItems="center" justifyContent="flex-end" gap={SPACE.row}>
          {l.icon && Svg && <Svg source={l.icon} alt={l.word} width={SIZE.icon.sm} height={SIZE.icon.sm} />}
          <Text size="footnote" color={l.tone} {...(l.act && graphic ? { hover: { color: CLEAR, scope: row } } : {})}>{l.word}</Text>
          {l.act && graphic && (
            <Box position="absolute" top={0} bottom={0} right={0} flexDirection="row" alignItems="center" display="none" hover={{ display: 'flex', scope: row }}>
              <Text size="footnote" weight="semibold" color={l.tone}>{l.act.word}</Text>
            </Box>
          )}
        </Box>
      )
      return (
        <Box key={`after-block:${l.key}`} flexDirection="column">
          <Box key={row} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} minWidth={0} {...(graphic ? { hover: { backgroundColor: palette.hover } } : {})}>
            {/* La marque de 24 px d'une ligne de la liste, au milieu d'une ligne de 28. */}
            {Svg ? <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="${SIZE.strut.field}">${l.mark.replace('<svg ', '<svg y="2" ')}</svg>`} alt="axe" width={16} height={SIZE.strut.field} /> : <Text color={palette.text2}>■</Text>}
            {!narrow && <Box flexShrink={0}><Text size="footnote" tabular color={palette.text2}>{l.number}</Text></Box>}
            <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row">
              {!l.open ? name : graphic ? textZone(`after-open:${l.key}`, l.name, name, l.open) : <Button key={`after-open:${l.key}`} plain label={l.name} onPress={l.open} />}
            </Box>
            {!l.act ? state : graphic ? textZone(`after-act:${l.key}`, l.act.word, state, l.act.press, { whole: true }) : (
              <Box key={`after-end:${l.key}`} flexDirection="row" gap={SPACE.row} flexShrink={0}>
                {state}
                <Button key={`after-act:${l.key}`} plain label={l.act.word} onPress={l.act.press} />
              </Box>
            )}
          </Box>
          {l.under && (
            <Box key={`after-under:${l.key}`} flexDirection="row" gap={SPACE.row} paddingX={SPACE.indent}>
              {progressMark('none', SIZE.icon.md)}
              <Box flexDirection="column" gap={SPACE.tight} paddingBottom="xs" flexGrow={1} flexShrink={1} minWidth={0}>{l.under}</Box>
            </Box>
          )}
        </Box>
      )
    }
    const AFTER_WORDS: Record<AfterState, string> = { live: 'en cours', todo: 'à lancer', wait: 'en attente', try: 'à essayer', done: 'livrée' }
    const afterTones: Record<AfterState, string> = { live: palette.liveOn, todo: palette.text, wait: palette.text2, try: palette.blockOn, done: palette.text2 }
    const deliveredWord = (x: Task) => (x.fait ? `livrée ${shortDate(x.fait)}` : 'livrée')
    // Chez un enfant de Maestro, un nom ne mène pas à une autre fiche et rien ne se lance (#233).
    const afterFree = !(inSession && child)
    const afterMineLine = ({ task: x, state }: (typeof afterMine)[number]): RenderElement => {
      const open = afterFree ? select(selectionOf(x)) : undefined
      const asked = state === 'todo' && launched.includes(taskKey(x))
      const held = state === 'live' ? liveOf(x) : undefined
      const tryOpen = unfolded(`try:${x.id}`)
      const act = held
        ? { word: 'Ouvrir', press: () => void openSession($, held.entry) }
        : state === 'try'
          ? { word: tryOpen ? 'Replier' : 'Essayer', press: toggleUnfold(`try:${x.id}`) }
          : !open || asked || state === 'done'
            ? undefined
            : state === 'todo'
              ? { word: 'Lancer', press: afterLaunch(x) }
              : { word: 'Voir', press: open }
      return afterLine({
        key: x.key,
        mark: x.done ? squareCheckRowIcon(axisHex(x.axis), palette.checkInk) : squareRowIcon(axisHex(x.axis)),
        name: short(x).titre,
        number: taskLabel(x.id as string, x.prefix),
        word: asked ? 'demandée' : state === 'done' ? deliveredWord(x) : AFTER_WORDS[state],
        tone: afterTones[state],
        ...(state === 'todo' && !asked ? { icon: playIcon(palette.text, SIZE.icon.sm) } : state === 'try' ? { icon: handIcon(palette.blockOn, SIZE.icon.sm) } : {}),
        ...(open ? { open } : {}),
        ...(act ? { act } : {}),
        ...(state === 'try' && tryOpen
          ? {
              under: (
                <Box key={`try-body:${x.key}`} flexDirection="column" gap={SPACE.tight} minWidth={0}>
                  <Text size="footnote" color={palette.text2} wrap="wrap">{x.essai}</Text>
                  <Box flexDirection="row">
                    {action(`verify:${x.id}`, checkIcon(palette.ok, SIZE.icon.sm), "C'est bon", markTried(x.id as string, true))}
                  </Box>
                </Box>
              ),
            }
          : {}),
      })
    }
    // Une task d'un autre projet : l'état lu dans sa roadmap ; « Voir » déplie son résumé sur place, le panneau d'une session
    // ne montrant que son propre projet.
    const afterAwayLine = (b: (typeof born.away)[number]): RenderElement => {
      const key = `${keyPart(b.project)}:${b.id}`
      const x = b.task
      const seen = unfolded(`away:${key}`)
      const more = b.resume ?? (x ? missionShort(x.label).text : b.name)
      return afterLine({
        key: `away:${key}`,
        mark: x?.done ? squareCheckRowIcon(palette.text3, palette.checkInk) : squareRowIcon(palette.text3),
        name: x ? x.nom ?? short(x).titre : b.name,
        number: taskLabel(b.id, b.prefix),
        word: !x ? '' : x.done ? deliveredWord(x) : x.branche !== undefined ? 'en cours' : x.attend !== undefined ? 'en attente' : 'pas commencée',
        tone: x && !x.done && x.branche !== undefined ? palette.liveOn : palette.text2,
        act: { word: seen ? 'Replier' : 'Voir', press: toggleUnfold(`away:${key}`) },
        ...(seen ? { under: <Text key={`away-body:${key}`} size="footnote" color={palette.text2} wrap="wrap">{more}</Text> } : {}),
      })
    }
    const afterBox = (): RenderElement | null => {
      if (afterMine.length === 0 && born.away.length === 0) return null
      const hidden = afterMine.length > AFTER_SHOWN + 1 ? afterMine.length - AFTER_SHOWN : 0
      const shown = hidden > 0 && !unfolded('after-more') ? afterMine.slice(0, AFTER_SHOWN) : afterMine
      const projects = [...new Set(born.away.map(b => b.project))]
      const awayOpen = born.away.some(b => !b.task?.done)
      const count = afterCount(afterMine.map(r => r.state))
      // La zone du geste, plus haut, dit déjà ce qu'a donné un lancement ; sans elle, il se dit ici.
      const noteHere = launchNote !== '' && (current.done || live !== undefined || prLink !== undefined || stoppedLots !== undefined)
      return (
        <Box key="after" flexDirection="column" gap={SPACE.tight}>
          {sectionTop('apres', 'Et après ?', awayOpen && afterMine.every(r => r.state === 'done') ? '' : count)}
          <Box key="after-body" flexDirection="column">
            {shown.map(afterMineLine)}
            {hidden > 0 && foldLink('after-more', `Voir les ${hidden} autres`, true)}
            {projects.map(p => (
              <Box key={`after-project:${keyPart(p)}`} flexDirection="column" {...(afterMine.length > 0 ? { paddingTop: 'xs' as const } : {})}>
                <Box flexDirection="row" gap={SPACE.row} paddingX={SPACE.indent}>
                  <Text size="footnote" color={palette.text2}>Dans un autre projet</Text>
                  <Text size="footnote" weight="semibold">{p}</Text>
                </Box>
                {born.away.filter(b => b.project === p).map(afterAwayLine)}
              </Box>
            ))}
            {noteHere && (
              <Box key="after-note" paddingX={SPACE.indent}>
                <Text size="caption" color={palette.text2} wrap="wrap">{launchNote}</Text>
              </Box>
            )}
          </Box>
        </Box>
      )
    }
    const axisInk = axisHex(current.axis)
    const chainColors = { done: axisInk, here: palette.text, pre: palette.block, next: axisInk, open: palette.sel, none: palette.text3, cancelled: palette.sel, ring: palette.text }
    // La carte Détails qui raconte la tâche (#291), repliée d'office ; ses rangées d'avant qui ne racontent rien
    // (Attend, Dossier, Spec, Fichiers) viennent après.
    const story = detailsStory(current, {
      today,
      ...(s.sujet !== '…' ? { sujet: s.sujet } : {}),
      ...(facts ? { branch: facts.branch } : {}),
      ...(live ? { workMs: now - live.entry.startedAt } : {}),
      cles: Object.keys(cles),
      ...(fichePath ? { fichePath } : {}),
    })
    // Le bas de la fiche (#343, maquette A2 alignée, choix de BBR) : un bloc soudé, un cadre arrondi, une section
    // par contenu (la famille, puis Détails) et un filet entre elles. Trois guides : une colonne gauche de 24 px
    // commune au chevron, au carré de la mère et au tronc de l'arbre ; un bord droit commun aux comptes et aux
    // dates ; les boutons calés sur le bord du cadre. Une cellule n'a pas de largeur sûre en px (#172, #282) : la
    // colonne se fait en dessins, sans écart en cellules entre la marque de 24 px et ce qui la suit.
    const family = editing
      ? undefined
      : familyOf(current, allTasks, { isLive, prereqsOf: prereqsFor, unlocksOf: t => unlocksOf(t, allTasks, prereqsFor), titleOf: t => short(t).titre, today })
    const sectionHead = (id: string, name: string, summary: string) => {
      const closed = folded(id)
      return graphic && Client && Svg ? (
        <Box key={`hit:card:${id}`} {...edge} flexDirection="row" alignItems="center" paddingX="sm" minWidth={0} hover={{ backgroundColor: palette.hover }}>
          <Svg source={familyChevronIcon(palette.text2, !closed)} alt={closed ? 'replié' : 'déplié'} width={FAMILY_MARK_PX} height={24} />
          <Text size="footnote" weight="semibold" color={palette.text2}>{name}</Text>
          <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" justifyContent="flex-end">
            {summary !== '' && <Text size="caption" color={palette.text3} wrap="truncate-end">{summary}</Text>}
          </Box>
          {hit(`card:${id}`, toggleCard(id))}
        </Box>
      ) : (
        <Button key={`card:${id}`} plain onPress={toggleCard(id)}>
          <Text>{closed ? '▸ ' : '▾ '}</Text>
          <Text weight="semibold">{name}</Text>
          {summary !== '' && <Text dimColor>{` · ${summary}`}</Text>}
        </Button>
      )
    }
    // Une ligne de la famille : sa marque (24 px, puis le carré de 14 px), son titre, à droite ce qu'elle dit.
    // La ligne de la fiche est surlignée ; un clic sur une autre ouvre sa tâche (sauf chez un enfant de Maestro, #233).
    // #368 (maquette A) : rien n'y est un groupe sans boîte (`<>…</>`), qui devient une colonne au bureau : la marque
    // est un seul dessin, ce qui va à droite est une liste d'éléments posés dans la rangée de droite.
    const familyLine = (key: string, x: Task, o: { here: boolean; marks: RenderElement; title: RenderElement; right: RenderElement[] }) => {
      const opens = !o.here && !(inSession && child)
      const press = graphic && Client && opens
      return (
        <Box
          key={`family:${key}`}
          {...edge}
          flexDirection="row"
          alignItems="center"
          paddingX="sm"
          minWidth={0}
          {...(o.here ? { backgroundColor: palette.hover } : press ? { hover: { backgroundColor: palette.hover } } : {})}
        >
          {o.marks}
          {/* Le titre suit sa marque d'une cellule : celui de la mère tombe au-dessus de la case de ses filles, comme dans la liste. */}
          <Box flexShrink={1} minWidth={0} paddingLeft={SPACE.row}>
            {opens && !press ? (
              <Button key={`link:${x.key}`} plain hover={{ underline: true }} onPress={select(selectionOf(x))}>{o.title}</Button>
            ) : (
              o.title
            )}
          </Box>
          <Box flexGrow={1} flexShrink={0} flexDirection="row" justifyContent="flex-end" alignItems="center" gap={SPACE.row} paddingLeft={SPACE.row}>
            {o.right}
          </Box>
          {press && hit(`family:${x.key}`, select(selectionOf(x)))}
        </Box>
      )
    }
    const familySection = (f: NonNullable<typeof family>) => {
      const closed = folded('chaine')
      const lead = f.lead
      return (
        <Box key="family-section" flexDirection="column" paddingY="xs">
          {sectionHead('chaine', f.head, f.count)}
          {!closed && lead &&
            familyLine('lead', lead.task, {
              here: lead.here,
              marks: Svg ? (
                <Svg source={familyLeadIcon(axisHex(lead.task.axis))} alt="thème" width={FAMILY_MARK_PX} height={24} />
              ) : (
                <Text color={palette.text2}>■</Text>
              ),
              // #488 : au poids normal, comme ses filles ; la ligne de la fiche se dit par son fond et son « ici ».
              title: <Text wrap="truncate-end">{lead.title}</Text>,
              right: [
                ...(Svg ? [<Svg key="family-gauge" source={gaugeIcon(lead.kinds, chainColors, 56, 6)} alt={`${f.count}`} width={56} height={6} />] : []),
                <Text key="family-count" size="caption" tabular color={palette.text2}>{lead.right}</Text>,
              ],
            })}
          {!closed &&
            f.rows.map((r, i) => {
              // La marque de la liste (#368, maquette A) : coude et case en un seul dessin, la case sous le titre de la mère.
              const last = i === f.rows.length - 1
              const alt = r.state === 'cancelled' ? 'annulée' : r.state === 'done' ? 'faite' : r.task.axis
              const marks = Svg ? (
                <Svg
                  source={familyRowIcon(familyCase(axisHex(r.task.axis), r.state, palette.checkInk), f.tree ? (last ? 'last' : 'mid') : 'none', palette.border)}
                  alt={alt}
                  width={TREE_CHILD_PX}
                  height={24}
                />
              ) : (
                <Text color={palette.text3}>{`${f.tree ? (last ? '└ ' : '├ ') : '  '}${r.state === 'done' || r.state === 'cancelled' ? '✓' : '■'}`}</Text>
              )
              return familyLine(r.task.key, r.task, {
                here: r.here,
                marks,
                title: (
                  <Text
                    wrap="truncate-end"
                    {...(r.state === 'done' || r.state === 'cancelled' ? { strikethrough: true, color: palette.text3 } : {})}
                  >
                    {r.title}
                  </Text>
                ),
                right: [<Text key="family-right" size="caption" tabular color={r.tone === 'block' ? palette.blockOn : palette.text2} wrap="end">{r.right}</Text>],
              })
            })}
        </Box>
      )
    }
    // Une rangée de Détails (RM-398) : un filet au-dessus, l'étiquette entière sur une colonne de 96 px tenue par un dessin
    // (une cellule n'a pas de largeur sûre en px, #282), la valeur à côté, sur la première ligne de l'étiquette ; la rangée
    // est bornée à la largeur du cadre (`minWidth={0}`) : une source en prose passe à la ligne.
    const detailColumn = `<svg xmlns="http://www.w3.org/2000/svg" width="${DETAIL_LABEL_PX}" height="${PX.line}"/>`
    const detailRow = (name: string, value: RenderElement, key: string) => (
      <Box key={`detail:${key}`} flexDirection="column">
        {ruleAbove}
        <Box key={`detail-row:${key}`} flexDirection="row" alignItems="flex-start" paddingX="sm" paddingY="xs" minWidth={0}>
          {Svg ? (
            <Box flexShrink={0} flexDirection="row" alignItems="center">
              <Svg source={detailColumn} alt="colonne des étiquettes" width={DETAIL_LABEL_PX} height={PX.line} />
              <Box position="absolute" top={0} left={0} right={0} bottom={0} flexDirection="row" alignItems="center">
                <Text size="footnote" color={palette.text2} wrap="truncate-end">{name}</Text>
              </Box>
            </Box>
          ) : (
            <Box width={16} flexShrink={0}>
              <Text color={palette.text2}>{name}</Text>
            </Box>
          )}
          <Box key={`detail-value:${key}`} flexDirection="row" flexWrap="nowrap" alignItems="center" gap={SPACE.row} paddingLeft={SPACE.row} flexGrow={1} flexShrink={1} minWidth={0}>
            {value}
          </Box>
        </Box>
      </Box>
    )
    // Une autre task nommée dans Détails : son nom, un clic ouvre sa fiche (sauf chez un enfant de Maestro, #233), et ce qu'on
    // en dit à côté.
    const detailTask = (x: Task, said: string) => {
      const name = <Text size="footnote" wrap="truncate-end">{short(x).titre}</Text>
      return (
        <Box key={`detail-task:${x.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0}>
          {inSession && child ? name : graphic ? (
            textZone(`link:${x.key}`, short(x).titre, name, select(selectionOf(x)))
          ) : (
            <Button key={`link:${x.key}`} plain label={short(x).titre} onPress={select(selectionOf(x))} />
          )}
          <Box flexShrink={0}>
            <Text size="caption" color={palette.text2}>{said}</Text>
          </Box>
        </Box>
      )
    }
    const saidOf = (x: Task) => (x.done ? (isAbandoned(x) ? 'annulée' : 'faite') : isLive(x) ? 'en session' : 'à faire')
    const detailText = (key: string, text: string) => (
      <Box key={key} flexShrink={1} minWidth={0}>
        <Text size="footnote" wrap="wrap">{text}</Text>
      </Box>
    )
    // Ce que la fiche ne montre plus en haut (RM-398) : le bilan, l'essai, le thème et ses voisines, les fichiers, les notes, le
    // texte de la ligne, l'explication. Une rangée sans rien à dire ne paraît pas.
    const ownRows = (): [string, RenderElement | false | undefined, string][] => {
      const bilanLines = current.done && fin ? [...bilanRows(fin.rows, { done: true }), ...fin.more] : []
      const worry = bilanLines.find(r => r.name === 'Souci')
      const feeling = fin?.ressenti ? `${fin.ressenti.charAt(0).toUpperCase()}${fin.ressenti.slice(1)}` : ''
      const verdict = [feeling, worry?.md].filter(Boolean).join(' : ')
      const opened = missionOpen === current.key
      const origin = missionShort(current.label)
      const kin = sisters?.mother
      return [
        ['Bilan', current.done && (verdict !== '' ? <Box key="detail-bilan" flexShrink={1} minWidth={0}><Markdown text={codeKeptWhole(verdict)} /></Box> : fin?.missing && <Text size="footnote" color={palette.lateOn}>conclusion manquante</Text>), 'bilan'],
        ...bilanLines
          .filter(r => r !== worry)
          .map((r): [string, RenderElement, string] => [r.name, <Box key={`detail-fin:${r.name}`} flexShrink={1} minWidth={0}>{finValue(r, r.md)}</Box>, `fin:${r.name}`]),
        [
          'Essayée',
          tried?.ok && (
            <Box key="detail-tried" flexDirection="row" alignItems="center" gap={SPACE.row}>
              <Text size="footnote">{`le ${shortDate(current.verifie as string)}`}</Text>
              {moreLink('unverify-task', 'Repasser à essayer', markTried(tried.id, false))}
            </Box>
          ),
          'essai',
        ],
        ['Thème', kin && detailTask(kin, `${sisters.done} task${sisters.done > 1 ? 's' : ''} faite${sisters.done > 1 ? 's' : ''} sur ${sisters.total}`), 'theme'],
        ...prereqsFor(current).map((x, i): [string, RenderElement, string] => [i === 0 ? 'Après' : '', detailTask(x, saidOf(x)), `apres:${x.key}`]),
        ...unlocks.map((x, i): [string, RenderElement, string] => [i === 0 ? 'Débloque' : '', detailTask(x, saidOf(x)), `debloque:${x.key}`]),
        ['Fichiers', changes && changesRow(changes), 'fichiers'],
        ['Notes', ficheText?.notes !== undefined && ficheText.notes !== '' && detailText('fiche-notes', ficheText.notes), 'notes'],
        [
          "Texte d'origine",
          !wholeShown && (
            <Box key="origin" flexDirection="column" gap={SPACE.tight} flexShrink={1} minWidth={0}>
              <Text key="origin-text" size="footnote" wrap="wrap">{opened ? current.label : origin.text}</Text>
              {opened && noteShown && linked('note', noteShown, { color: palette.text2 })}
              {(origin.cut || noteShown) && moreLink('mission-line', opened ? 'Replier' : 'Voir tout', toggleMission)}
            </Box>
          ),
          'origine',
        ],
        ['Explication', whyRow(), 'explication'],
      ]
    }
    const detailsSection = () => {
      const closed = folded('details')
      const own = ownRows()
      // Les rangées du récit, puis celles que le récit ne dit pas : prérequise introuvable, Attend, Dossier, Spec.
      const extras: [string, RenderElement | false | undefined, string][] = [
        ...missingPrereqs(current, allTasks).map((n, i): [string, RenderElement, string] => [i === 0 ? 'Avant' : '', <Text key={`missing:${n}`} size="footnote" wrap="truncate-end">{`${taskLabel(n, current.prefix)} introuvable`}</Text>, `missing:${n}`]),
        [
          'Attend',
          current.attend !== undefined &&
            (me.includes(attendWho(current.attend)) && current.attend === attendWho(current.attend) ? plain(current.attend) : linked('attend', current.attend, { size: 'caption', color: palette.text2 })),
          'attend',
        ],
        [
          'Dossier',
          docs.length > 0 && (
            <Box key="detail-docs" flexDirection="column" minWidth={0}>
              <Box flexDirection="row" gap={SPACE.row}>
                {docs.map(d => (
                  <Button key={`focus-doc:${d.label}`} plain dimColor label={d.label} onPress={() => void openDoc($, ficheSource, current, d, `focus-doc:${d.label}`)} />
                ))}
              </Box>
              {docs.map(d => noteUnder(`focus-doc:${d.label}`))}
            </Box>
          ),
          'dossier',
        ],
        ['Spec', current.spec !== undefined && mono(current.spec), 'spec'],
      ]
      const told = story.groups.map((g, gi) =>
          g.map((r, ri) => {
            // La valeur et son appoint dans une rangée à eux : un `<>…</>` deviendrait une colonne au bureau (#391).
            const text = (
              <Box key={`detail-text:${gi}:${ri}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0}>
                <Box key={`detail-main:${gi}:${ri}`} flexShrink={r.sub ? 0 : 1} minWidth={0}>
                  {r.mono ? mono(r.value) : <Text size="footnote" wrap={r.file ? 'truncate-end' : 'wrap'}>{r.value}</Text>}
                </Box>
                {r.sub && (
                  <Box key={`detail-sub:${gi}:${ri}`} flexShrink={1} minWidth={0}>
                    <Text size="caption" color={palette.text2} wrap="truncate-end">{r.sub}</Text>
                  </Box>
                )}
              </Box>
            )
            const file = r.file && (r.icon === 'document' ? r.file : `${source.dir}/${r.file}`)
            const rowAt = `open:${r.icon}:${r.file}`
            const opener = file
              ? pressable(
                  `open:${r.icon}:${r.file}`,
                  () => void openFile($, source, file, { at: `open:${r.icon}:${r.file}` }),
                  <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
                    {Svg && (
                      <Svg
                        source={r.icon === 'document' ? documentIcon(palette.text2, SIZE.icon.chip) : externalIcon(palette.text2, SIZE.icon.chip)}
                        alt={r.icon === 'document' ? 'fiche' : 'source'}
                        width={SIZE.icon.chip}
                        height={SIZE.icon.chip}
                      />
                    )}
                    {text}
                  </Box>,
                  <Button key={`open:${r.icon}`} plain label={r.value} onPress={() => void openFile($, source, file, { at: rowAt })} />,
                )
              : text
            const note = noteUnder(rowAt)
            const value = file && note ? (
              <Box key={`detail-open:${rowAt}`} flexDirection="column" minWidth={0}>
                {opener}
                {note}
              </Box>
            ) : (
              opener
            )
            return detailRow(r.name, value, `${gi}:${ri}`)
          }),
      )
      return (
        <Box key="details-section" flexDirection="column" paddingY="xs">
          {sectionHead('details', 'Détails', '')}
          {!closed && (
            <Box key="details-rows" flexDirection="column">
              {own.filter(([, v]) => v).map(([name, v, key]) => detailRow(name, v as RenderElement, key))}
              {told.flat()}
              {extras.filter(([, v]) => v).map(([name, v, key]) => detailRow(name, v as RenderElement, key))}
            </Box>
          )}
        </Box>
      )
    }
    // Un cadre du bas de la fiche : la famille d'un thème (c'est là que ses tasks se lisent, RM-398), puis Détails.
    const framed = (id: string, body: RenderElement) => (
      <Box key={`frame-row:${id}`} paddingX={SPACE.indent}>
        <Box key={`frame:${id}`} flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} paddingX={0} paddingY={0} borderStyle="round" borderColor={palette.border}>
          {body}
        </Box>
      </Box>
    )
    // La confirmation d'une clôture (#73) : faite ou annulée, sa raison, ce qui pourrait la contredire.
    const closeAsk = () => (
      <Box key="cancel-box" flexDirection="column" gap={SPACE.block} padding="sm" borderStyle="round" borderColor={palette.border}>
        <Text weight="semibold" wrap="wrap">
          {closeKind === 'done'
            ? kidsOpen > 0
              ? `Clore ${taskLabel(current.id as string, current.prefix)} « ${s.titre} » et ${kidsOpen > 1 ? `ses ${kidsOpen} étapes ouvertes` : 'son étape ouverte'} ?`
              : `Marquer${current.id ? ` ${taskLabel(current.id, current.prefix)}` : ''} « ${s.titre} » faite ?`
            : `Annuler${current.id ? ` ${taskLabel(current.id, current.prefix)}` : ''} « ${s.titre} » ?`}
        </Text>
        <Text size="caption" color={palette.text2} wrap="wrap">
          {closeCaption(closeKind, { ecriture: source.ecriture, cowork: bilanData.viaCowork })}
        </Text>
        {(live || launched.includes(taskKey(current))) && <Text size="caption" color={palette.lateOn} wrap="wrap">Une session tient cette task : elle peut encore l'écrire.</Text>}
        {heldSay !== '' && <Text size="caption" color={palette.lateOn} wrap="wrap">{heldSay}</Text>}
        {closeKind === 'done' && unsentNow !== undefined && cancelNote !== unsentNow && <Text size="caption" color={palette.lateOn} wrap="wrap">{unsentNow}</Text>}
        {closeKind === 'abandon' && Input && (
          <Input
            key={`cancel-reason:${current.key}`}
            rows={2}
            placeholder="Raison (facultatif)"
            submitLabel="annuler"
            onInput={(value: string) => {
              setCancelReason(value)
            }}
            onSubmit={(value: string) => {
              setCancelReason(value)
              void confirmClose($, source, current, 'abandon')
            }}
          />
        )}
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {closeKind === 'done' ? (
            <Button
              key="done-confirm"
              variant="primary"
              label={cancelNote === CANCEL_BUSY ? 'Écriture…' : kidsOpen > 0 ? 'Tout clore' : 'Confirmer'}
              onPress={kidsOpen > 0 ? closeAll : () => void confirmClose($, source, current, 'done')}
            />
          ) : (
            <Button key="cancel-confirm" variant="primary" label={cancelNote === CANCEL_BUSY ? 'Annulation…' : "Confirmer l'annulation"} onPress={() => void confirmClose($, source, current, 'abandon')} />
          )}
          <Button key="cancel-keep" plain dimColor label="Garder" onPress={() => void setView($, () => ({ cancelAsk: '', cancelNote: '' }))} />
        </Box>
        {cancelNote !== '' && cancelNote !== CANCEL_BUSY && <Text color={palette.lateOn} wrap="wrap">{cancelNote}</Text>}
      </Box>
    )
    // Le pied (#291) : « Marquer faite », « Annuler la tâche » et leur confirmation ; close, sa session gardée.
    const closeRow = (): RenderElement | null => {
      if (current.done)
        return kept && !inSession ? (
          <Box key="kept-row" flexDirection="row" alignItems="stretch" gap={SPACE.row} paddingX={SPACE.indent}>
            {primary('open-session', externalIcon(palette.priText, 14), 'Ouvrir la session', () => void openSession($, kept.entry))}
            {action('archive-session', archiveIcon(palette.text), 'Archiver la session', () => void archiveSession($, kept.key, kept.entry))}
          </Box>
        ) : null
      return (
        <Box key="close-block" flexDirection="column" gap={SPACE.block} paddingX={SPACE.indent}>
          {!(asking && cancelNote === CANCEL_BUSY) && (
            <Box key="close-row" flexDirection="row" alignItems="center" gap={SPACE.row}>
              {(['done', 'abandon'] as const)
                .filter(kind => !(asking && closeKind === kind))
                .map(kind => {
                  const ask = () => {
                    setCancelReason('')
                    void setView($, () => ({ cancelAsk: taskKey(current), closeKind: kind, cancelNote: '' }))
                  }
                  const label = kind === 'done' ? 'Marquer faite' : 'Annuler la task'
                  // Deux boutons dessinés (#343) : « Marquer faite » plein, coche `ok` ; « Annuler la tâche » au filet.
                  // Même forme (#352, maquette A3) : chacun son filet (celui du plein à la couleur de son fond), sans la
                  // marge d'office d'une Box à filet, sur le même étai de 28 px.
                  const look = kind === 'done' ? 'done' : 'cancel'
                  const struck = Svg && <Svg key={`close-strut:${look}`} source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${SIZE.strut.field}"/>`} alt="espace" width={1} height={SIZE.strut.field} />
                  return pressable(
                    look,
                    ask,
                    kind === 'done' ? (
                      <Box key="close-look:done" {...rounded} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY={0} borderStyle="round" borderColor={follows ? CLEAR : palette.btn} backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover, ...(follows ? {} : { borderColor: palette.btnHover }) }}>
                        {corners(RADIUS.control, palette.bg)}
                        {struck}
                        {Svg && <Svg source={checkIcon(palette.ok, SIZE.icon.sm)} alt="icône" width={SIZE.icon.sm} height={SIZE.icon.sm} />}
                        <Text weight="semibold">{label}</Text>
                      </Box>
                    ) : (
                      <Box key="close-look:cancel" flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY={0} borderStyle="round" borderColor={palette.border}>
                        {struck}
                        {Svg && <Svg source={closeIcon(palette.text2, SIZE.icon.sm)} alt="icône" width={SIZE.icon.sm} height={SIZE.icon.sm} />}
                        <Text color={palette.text2}>{label}</Text>
                      </Box>
                    ),
                    <Button key={kind === 'done' ? 'done' : 'cancel'} plain dimColor label={label} onPress={ask} />,
                  )
                })}
            </Box>
          )}
          {asking && closeAsk()}
          {!asking && cancelNote !== '' && cancelNote !== CANCEL_BUSY && <Text size="caption" color={palette.lateOn} wrap="wrap">{cancelNote}</Text>}
        </Box>
      )
    }
    // Le pied de la fiche (#380, maquette A) : celui de la liste, la roue et la version à gauche ; à droite,
    // « N en file » quand Maestro a une file (#345), puis l'icône du centre de contrôle, qui l'ouvre (#367).
    const ficheFoot = () => {
      const queuedText = ficheQueuePill(ownBrand?.brand.kind === 'maestro' ? (doseView?.queued ?? 0) : 0)
      const openControlPane = () => void openControl($)
      return (
        <Box key="fiche-foot-block" flexDirection="column" gap="xs">
          {Svg && <Svg source={ruleIcon(palette.border, fullWidth((e.props as { bodyColumns?: number }).bodyColumns ?? 48))} alt="séparateur" height={1} />}
          <Box key="fiche-foot" flexDirection="row" justifyContent="space-between" alignItems="center" paddingX={SPACE.indent}>
            {footLeft()}
            <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0} marginLeft={1}>
              {queuedText !== undefined && drawnPill({ text: queuedText, bg: palette.sel, fg: palette.text2, weight: TEXT.weight.soft })}
              {graphic && Svg ? (
                <Box key="hit:fiche-control" {...edge} flexDirection="row" alignItems="center" flexShrink={0} hover={{ backgroundColor: palette.hover }}>
                  {strut(SIZE.strut.row)}
                  <Svg source={controlIcon(palette.text2, 16)} alt="Centre de contrôle" width={SIZE.icon.md} height={SIZE.icon.md} />
                  {hit('fiche-control', openControlPane, 1)}
                </Box>
              ) : (
                <Button key="fiche-control" plain label="Centre de contrôle" onPress={openControlPane} />
              )}
            </Box>
          </Box>
        </Box>
      )
    }
    // #480 (maquette V2, « le fil ») : la carte Avancement ne revient que pour les livraisons, dès la deuxième passe : une
    // rangée par livraison, de la hauteur des autres champs, le fil reliant leurs points à travers le filet.
    const livraisonRows = (
      <Box key="livraisons" flexDirection="column">
        {ficheLivraisons.map((p, i) => {
          const words = passRow(p, i)
          const rail = Svg ? deliveryRailIcon(p.tone, i === 0 ? 'first' : i === ficheLivraisons.length - 1 ? 'last' : 'mid', ficheLivraisons[i + 1]?.tone === 'next', palette) : undefined
          return field(
            `Livraison ${i + 1}`,
            <Box key={`livraison-row:${i}`} flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" alignItems="center" gap={SPACE.row}>
              {rail && Svg ? <Svg source={rail.source} alt={passLabel(p)} width={rail.width} height={rail.height} /> : <Text color={palette.text3}>•</Text>}
              <Text tabular wrap="truncate-end">{words.name}</Text>
              <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" justifyContent="flex-end">
                <Text size="caption" color={palette.text3} wrap="truncate-end">{words.words}</Text>
              </Box>
            </Box>,
            `livraison:${i}`,
            true,
          )
        })}
      </Box>
    )
    const cards: Record<FicheCard, () => RenderElement> = {
      avancement: () =>
        card(
          'avancement',
          // RM-398 : « Avancement » dit les lots et les étapes ; hors édition, cette carte n'a que ses livraisons (#480).
          ficheLivraisons.length > 0 ? 'Livraisons' : 'Avancement',
          summaries.avancement,
          ficheLivraisons.length > 0 ? (
            livraisonRows
          ) : (
          <Box flexDirection="column" gap={SPACE.block}>
            <Box flexDirection="column">
              {docs.length > 0 &&
                field(
                  'Dossier',
                  <Box flexDirection="column" minWidth={0}>
                    <Box flexDirection="row" gap={SPACE.row}>
                      {docs.map(d => (
                        <Button key={`focus-doc:${d.label}`} plain dimColor label={d.label} onPress={() => void openDoc($, ficheSource, current, d, `focus-doc:${d.label}`)} />
                      ))}
                    </Box>
                    {docs.map(d => noteUnder(`focus-doc:${d.label}`))}
                  </Box>,
                )}
              {facts &&
                facts.branch.length > 0 &&
                field(
                  'Branche',
                  <Box flexDirection="column">
                    {facts.branch.map(l => (
                      <Text key={`focus-branch:${l}`} wrap="wrap">{l}</Text>
                    ))}
                  </Box>,
                  'focus-branch',
                )}
              {field(
                'Attend',
                // Au détail, la pastille courte puis la précision entière, sur plusieurs lignes s'il le faut.
                current.attend !== undefined &&
                  (me.includes(attendWho(current.attend)) && current.attend === attendWho(current.attend) ? (
                    plain(current.attend)
                  ) : (
                    <Box flexDirection="column" gap={SPACE.tight} flexShrink={1}>
                      {me.includes(attendWho(current.attend)) ? plain(attendWho(current.attend)) : tag(shortAttend(current.attend), 'wait')}
                      {current.attend.trim() !== attendWho(current.attend) && (
                        linked('attend', current.attend, { size: 'caption', color: palette.text2 })
                      )}
                    </Box>
                  )),
              )}
            </Box>
            {!inSession && (
              <Box flexDirection="column" gap={SPACE.block}>
                {/* Bloquée : l'avertissement au-dessus des actions ; « Lancer » reste possible. */}
                {holder && (
                  <Box {...rounded} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} backgroundColor={palette.blockTint}>
                    {corners(RADIUS.control, palette.bg)}
                    {strut(SIZE.strut.control, true)}
                    {Svg ? (
                      <Svg source={lockIcon(palette.blockOn, 14, STROKE.small)} alt="bloquée" width={SIZE.icon.sm} height={SIZE.icon.sm} />
                    ) : (
                      <Text color="warning">⊘</Text>
                    )}
                    <Box flexShrink={1}>
                      <Text weight="semibold" color={palette.blockOn}>
                        {holder.parent
                          ? `Bloquée : son thème « ${short(holder.parent).titre} » attend « ${short(holder.pre).titre} ».`
                          : `Bloquée : « ${short(holder.pre).titre} » n'est pas encore faite.`}
                      </Text>
                    </Box>
                  </Box>
                )}
                {/* En session : une carte bleue, l'état et depuis quand, puis « Ouvrir la session ». */}
                {live && (
                  <Box key="live-card" flexDirection="column" gap={SPACE.block} padding="sm" borderStyle="round" borderColor={mixOver(palette.liveOn, palette.clear, MIX.sessionBorder)} backgroundColor={palette.liveTint}>
                    <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                      <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
                        {live.state === 'open' && Svg && (live.entry.sessionId && runningBySession.get(live.entry.sessionId) === false ? (
                          <Svg source={handIcon(palette.liveOn, 16)} alt="attend ta réponse" width={SIZE.icon.md} height={SIZE.icon.md} />
                        ) : (
                          <Svg source={spinnerIcon(palette.liveOn, 16, undefined)} alt="en cours" width={SIZE.icon.md} height={SIZE.icon.md} isInteractive />
                        ))}
                        <Text color={palette.liveOn}>
                          {live.state !== 'open'
                            ? sessionTitleKind(live.entry.title) === 'check' ? 'Vérification lancée' : 'Session lancée'
                            : live.entry.sessionId && runningBySession.get(live.entry.sessionId) === false
                              ? sessionTitleKind(live.entry.title) === 'check' ? 'La vérification attend ta réponse' : 'La session attend ta réponse'
                              : sessionTitleKind(live.entry.title) === 'check' ? 'Vérification en cours' : 'Session en cours'}
                        </Text>
                      </Box>
                      <Text tabular color={palette.liveOn}>{durationLabel(now - live.entry.startedAt)}</Text>
                    </Box>
                    <Box flexDirection="row">
                      {primary('open-session', externalIcon(palette.bg, 14), 'Ouvrir la session', () => void openSession($, live.entry), {
                        bg: palette.live,
                        fg: palette.bg,
                        around: palette.liveTint,
                      })}
                    </Box>
                  </Box>
                )}
                {kept && (
                  <Box flexDirection="row" alignItems="stretch" gap={SPACE.row}>
                    {kept && primary('open-session', externalIcon(palette.priText, 14), 'Ouvrir la session', () => void openSession($, kept.entry))}
                    {kept && action('archive-session', archiveIcon(palette.text), 'Archiver la session', () => void archiveSession($, kept.key, kept.entry))}
                  </Box>
                )}
                {live && (
                  <Box flexDirection="column" gap={SPACE.block}>
                    {/* « Marquer faite » (#73) et « Annuler la tâche » : la tâche ne s'efface pas, elle descend en
                        tête des faites, avec son bilan ; une confirmation d'abord (décisions de Bertrand du
                        2026-10-26 et du 2026-10-28). Visibles même quand une session tient la tâche : elle a pu
                        livrer sans cocher ; l'encart le rappelle. Une rangée à eux : avec « Lancer » et
                        « Vérifier », quatre boutons débordent du panneau étroit. */}
                    {!current.done && !(asking && cancelNote === CANCEL_BUSY) && (
                      <Box key="close-row" flexDirection="row" alignItems="center" gap={SPACE.row}>
                        {(['done', 'abandon'] as const)
                          .filter(kind => !(asking && closeKind === kind))
                          .map(kind => (
                            <Button
                              key={kind === 'done' ? 'done' : 'cancel'}
                              plain
                              dimColor
                              label={kind === 'done' ? 'Marquer faite' : 'Annuler la task'}
                              onPress={() => {
                                setCancelReason('')
                                void setView($, () => ({ cancelAsk: taskKey(current), closeKind: kind, cancelNote: '' }))
                              }}
                            />
                          ))}
                      </Box>
                    )}
                    {asking && !current.done && (
                      <Box key="cancel-box" flexDirection="column" gap={SPACE.block} padding="sm" borderStyle="round" borderColor={palette.border}>
                        <Text weight="semibold" wrap="wrap">
                          {closeKind === 'done'
                            ? kidsOpen > 0
                              ? `Clore ${taskLabel(current.id as string, current.prefix)} « ${s.titre} » et ${kidsOpen > 1 ? `ses ${kidsOpen} étapes ouvertes` : 'son étape ouverte'} ?`
                              : `Marquer${current.id ? ` ${taskLabel(current.id, current.prefix)}` : ''} « ${s.titre} » faite ?`
                            : `Annuler${current.id ? ` ${taskLabel(current.id, current.prefix)}` : ''} « ${s.titre} » ?`}
                        </Text>
                        <Text size="caption" color={palette.text2} wrap="wrap">
                          {closeCaption(closeKind, { ecriture: source.ecriture, cowork: bilanData.viaCowork })}
                        </Text>
                        {(live || launched.includes(taskKey(current))) && (
                          <Text size="caption" color={palette.lateOn} wrap="wrap">Une session tient cette task : elle peut encore l'écrire.</Text>
                        )}
                        {heldSay !== '' && <Text size="caption" color={palette.lateOn} wrap="wrap">{heldSay}</Text>}
                        {closeKind === 'done' && unsentNow !== undefined && cancelNote !== unsentNow && (
                          <Text size="caption" color={palette.lateOn} wrap="wrap">{unsentNow}</Text>
                        )}
                        {closeKind === 'abandon' && Input && (
                          <Input
                            key={`cancel-reason:${current.key}`}
                            rows={2}
                            placeholder="Raison (facultatif)"
                            submitLabel="annuler"
                            onInput={(value: string) => {
                              setCancelReason(value)
                            }}
                            onSubmit={(value: string) => {
                              setCancelReason(value)
                              void confirmClose($, source, current, 'abandon')
                            }}
                          />
                        )}
                        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
                          {closeKind === 'done' ? (
                            <Button
                              key="done-confirm"
                              variant="primary"
                              label={cancelNote === CANCEL_BUSY ? 'Écriture…' : kidsOpen > 0 ? 'Tout clore' : 'Confirmer'}
                              onPress={kidsOpen > 0 ? closeAll : () => void confirmClose($, source, current, 'done')}
                            />
                          ) : (
                            <Button
                              key="cancel-confirm"
                              variant="primary"
                              label={cancelNote === CANCEL_BUSY ? 'Annulation…' : "Confirmer l'annulation"}
                              onPress={() => void confirmClose($, source, current, 'abandon')}
                            />
                          )}
                          <Button key="cancel-keep" plain dimColor label="Garder" onPress={() => void setView($, () => ({ cancelAsk: '', cancelNote: '' }))} />
                        </Box>
                        {cancelNote !== '' && cancelNote !== CANCEL_BUSY && (
                          <Text color={palette.lateOn} wrap="wrap">{cancelNote}</Text>
                        )}
                      </Box>
                    )}
                    {!asking && cancelNote !== '' && cancelNote !== CANCEL_BUSY && (
                      <Box paddingX={SPACE.indent}>
                        <Text size="caption" color={palette.lateOn} wrap="wrap">{cancelNote}</Text>
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
            )}
          </Box>
          ),
        ),
      lancer: () =>
        card(
          'lancer',
          'Lancer',
          summaries.lancer,
          <Box flexDirection="column" gap={SPACE.block}>
              <Box flexDirection="row" alignItems="stretch" gap={SPACE.row}>
                {!current.done && !live && launched.includes(taskKey(current)) && requested()}
                {/* Un clic lance : plus de confirmation (2026-10-25) ; le message additionnel suit. */}
                {!current.done &&
                  !live &&
                  !launched.includes(taskKey(current)) &&
                  !isMother(current, allTasks) &&
                  // Une routine (#280) : « Lancer » fait le geste de son ▶ (coche, redate, carte).
                  primary('launch', playIcon(palette.priText, 14), 'Lancer', () =>
                    void (isRoutine(current) ? launchRoutine($, source, current, s.titre) : launchSession($, source, current, s.titre, launchExtra)),
                  )}
                {/* « Vérifier » : une session qui dit si la tâche est encore à jour, sans la faire. Un
                    bouton de l'app, sans zone de clic : le dessin en compte au plus ZONE_LIMIT. */}
                {!current.done && !live && !launched.includes(taskKey(current)) && (
                  <Box key="check-row" flexDirection="row" alignItems="center">
                    <Button key="check" plain dimColor label="Vérifier" onPress={() => void launchSession($, source, current, s.titre, launchExtra, 'check')} />
                  </Box>
                )}
              </Box>
              {/* Un message en plus du brief, facultatif ; Entrée lance comme « Lancer ». Sa clé suit la
                  tâche : un message tapé pour l'une ne reste pas affiché sur une autre. */}
              {!current.done && !live && !launched.includes(taskKey(current)) && Input && (
                <Box paddingX={SPACE.indent}>
                  <Input
                    key={`launch-extra:${current.key}`}
                    rows={2}
                    placeholder="Message additionnel (facultatif)"
                    submitLabel="lancer"
                    onInput={(value: string) => {
                      setLaunchExtra(value)
                    }}
                    onSubmit={(value: string) => {
                      setLaunchExtra(value)
                      void launchSession($, source, current, s.titre, value)
                    }}
                  />
                </Box>
              )}
              {!current.done && !live && launched.includes(taskKey(current)) && launchNote !== LAUNCHING && (
                waitBand(
                  'launched-note',
                  waitNote('launched'),
                  <Button
                    key="launch-again"
                    plain
                    label="Relancer"
                    onPress={() => void setView($, v => ({ launched: v.launched.filter(k => k !== taskKey(current)) }))}
                  />,
                )
              )}
              {/* La session tourne : le bloc « Session en cours » dit tout, la note de lancement se tait. */}
              {live ? null : launchNote === LAUNCHED ? (
                <Box flexDirection="row" alignItems="center" gap={SPACE.row} padding="sm" borderStyle="round" borderColor={palette.border}>
                  {icon(checkIcon(palette.ok), 'lancée', 16, '✓', 'success')}
                  <Text>{LAUNCHED}</Text>
                </Box>
              ) : (
                launchNote !== '' && launchNote !== LAUNCHING && <Text color={palette.text2}>{launchNote}</Text>
              )}
              {/* La carte refusée par le mode auto : le geste qui passe la session en bypass (#248). */}
              {!live && launchNote === AUTO_BLOCKED && (
                <Button key="auto-bypass" label="Passer en bypass" onPress={() => void switchToBypass($, taskKey(current))} />
              )}
              {/* « Marquer faite » (#73) et « Annuler la tâche » : la tâche ne s'efface pas, elle descend en
                  tête des faites, avec son bilan ; une confirmation d'abord (décisions de Bertrand du
                  2026-10-26 et du 2026-10-28). Visibles même quand une session tient la tâche : elle a pu
                  livrer sans cocher ; l'encart le rappelle. Une rangée à eux : avec « Lancer » et
                  « Vérifier », quatre boutons débordent du panneau étroit. */}
              {!current.done && !(asking && cancelNote === CANCEL_BUSY) && (
                <Box key="close-row" flexDirection="row" alignItems="center" gap={SPACE.row}>
                  {(['done', 'abandon'] as const)
                    .filter(kind => !(asking && closeKind === kind))
                    .map(kind => (
                      <Button
                        key={kind === 'done' ? 'done' : 'cancel'}
                        plain
                        dimColor
                        label={kind === 'done' ? 'Marquer faite' : 'Annuler la task'}
                        onPress={() => {
                          setCancelReason('')
                          void setView($, () => ({ cancelAsk: taskKey(current), closeKind: kind, cancelNote: '' }))
                        }}
                      />
                    ))}
                </Box>
              )}
              {asking && !current.done && (
                <Box key="cancel-box" flexDirection="column" gap={SPACE.block} padding="sm" borderStyle="round" borderColor={palette.border}>
                  <Text weight="semibold" wrap="wrap">
                    {closeKind === 'done'
                      ? kidsOpen > 0
                              ? `Clore ${taskLabel(current.id as string, current.prefix)} « ${s.titre} » et ${kidsOpen > 1 ? `ses ${kidsOpen} étapes ouvertes` : 'son étape ouverte'} ?`
                              : `Marquer${current.id ? ` ${taskLabel(current.id, current.prefix)}` : ''} « ${s.titre} » faite ?`
                      : `Annuler${current.id ? ` ${taskLabel(current.id, current.prefix)}` : ''} « ${s.titre} » ?`}
                  </Text>
                  <Text size="caption" color={palette.text2} wrap="wrap">
                    {closeCaption(closeKind, { ecriture: source.ecriture, cowork: bilanData.viaCowork })}
                  </Text>
                  {(live || launched.includes(taskKey(current))) && (
                    <Text size="caption" color={palette.lateOn} wrap="wrap">Une session tient cette task : elle peut encore l'écrire.</Text>
                  )}
                  {heldSay !== '' && <Text size="caption" color={palette.lateOn} wrap="wrap">{heldSay}</Text>}
                  {closeKind === 'done' && unsentNow !== undefined && cancelNote !== unsentNow && (
                    <Text size="caption" color={palette.lateOn} wrap="wrap">{unsentNow}</Text>
                  )}
                  {closeKind === 'abandon' && Input && (
                    <Input
                      key={`cancel-reason:${current.key}`}
                      rows={2}
                      placeholder="Raison (facultatif)"
                      submitLabel="annuler"
                      onInput={(value: string) => {
                        setCancelReason(value)
                      }}
                      onSubmit={(value: string) => {
                        setCancelReason(value)
                        void confirmClose($, source, current, 'abandon')
                      }}
                    />
                  )}
                  <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
                    {closeKind === 'done' ? (
                      <Button
                        key="done-confirm"
                        variant="primary"
                        label={cancelNote === CANCEL_BUSY ? 'Écriture…' : kidsOpen > 0 ? 'Tout clore' : 'Confirmer'}
                        onPress={kidsOpen > 0 ? closeAll : () => void confirmClose($, source, current, 'done')}
                      />
                    ) : (
                      <Button
                        key="cancel-confirm"
                        variant="primary"
                        label={cancelNote === CANCEL_BUSY ? 'Annulation…' : "Confirmer l'annulation"}
                        onPress={() => void confirmClose($, source, current, 'abandon')}
                      />
                    )}
                    <Button key="cancel-keep" plain dimColor label="Garder" onPress={() => void setView($, () => ({ cancelAsk: '', cancelNote: '' }))} />
                  </Box>
                  {cancelNote !== '' && cancelNote !== CANCEL_BUSY && (
                    <Text color={palette.lateOn} wrap="wrap">{cancelNote}</Text>
                  )}
                </Box>
              )}
              {!asking && cancelNote !== '' && cancelNote !== CANCEL_BUSY && (
                <Box paddingX={SPACE.indent}>
                  <Text size="caption" color={palette.lateOn} wrap="wrap">{cancelNote}</Text>
                </Box>
              )}
          </Box>,
        ),
      chaine: () =>
        card(
          'chaine',
          'Chaîne',
          summaries.chaine,
          sisters ? (
            sisterCard(sisters)
          ) : (
          <Box flexDirection="column">
              {prereqsFor(current).map((x, i) => field(i === 0 ? 'Après' : '', link(x), `Après:${x.key}`))}
              {missingPrereqs(current, allTasks).map((n, i) =>
                field(i === 0 && prereqsFor(current).length === 0 ? 'Après' : '', plain(`${taskLabel(n, current.prefix)} introuvable`), `Après:#${n}`),
              )}
              {unlocks.map((d, i) => field(i === 0 ? 'Débloque' : '', link(d), `Débloque:${d.key}`))}
              {current.parent !== undefined &&
                (() => {
                  const mother = allTasks.find(x => x !== current && x.id === current.parent)
                  return field(
                    'Thème',
                    // Son lien dit déjà « faite » (#86).
                    mother ? link(mother) : plain(`${taskLabel(current.parent, current.prefix)} introuvable`),
                  )
                })()}
              {allTasks
                .filter(x => x !== current && current.id !== undefined && x.parent === current.id)
                .map((x, i) => field(i === 0 ? 'Sous-tasks' : '', link(x), `Sous-tâches:${x.key}`))}
          </Box>
          ),
        ),
      details: () =>
        card(
          'details',
          'Détails',
          summaries.details,
          <Box flexDirection="column">
            {/* Close : l'étiquette « Completed » violette, le mot de la bande (#199, #207), ou « annulée » grise. */}
            {current.done && field('État', donePill(current))}
            {s.sujet !== '…' && field('Sujet', plain(s.sujet))}
              {current.section !== '' && current.section !== 'En cours' && field('Section', plain(current.section))}
              {stepOf && field('Étape', plain(`${stepOf.step} sur ${lastStep} de la chaîne`))}
              {field('Retours', current.feedback && plain(current.feedback.map(n => `#${n}`).join(', ')))}
              {/* La personne qui porte la tâche, sa mère et ses sous-tâches, les clés déclarées : montrées quand la ligne les a (#76, #176). */}
              {field(
                'Responsable',
                current.resp !== undefined && (me.includes(attendWho(current.resp)) ? plain(current.resp) : tag(shortAttend(current.resp), 'wait')),
              )}
              {Object.keys(cles).map(k =>
                field(`${k.charAt(0).toUpperCase()}${k.slice(1)}`, plain(current.extra?.[k]?.join(', ')), `cle:${k}`),
              )}
              {field('Qui', plain(current.qui))}
              {field('Branche', mono(current.branche))}
              {field(
                'Échéance',
                current.due !== undefined && (
                  <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
                    {strong(shortDate(current.due))}
                    {due && current.due && tag(due.text, due.late ? 'late' : isDueSoon(current, today) ? 'soon' : 'soft')}
                  </Box>
                ),
              )}
              {field(abandoned ? 'Annulée le' : 'Faite le', current.fait !== undefined && strong(doneLabel(current.fait)))}
              {field('Source', current.src !== undefined && current.src !== '' && linked('src', current.src, { mono: true, size: 'caption', color: palette.text2 }))}
              {field('Spec', mono(current.spec))}
            {(fichePath || srcPath) &&
              field(
                'Fichiers',
                <Box key="files-buttons" flexDirection="row" alignItems="center" gap={SPACE.row}>
                  {fichePath && action('open-fiche', documentIcon(palette.text, SIZE.icon.chip), 'Fiche', () => void openFile($, source, fichePath), undefined, 'chip')}
                  {srcPath && action('open-src', externalIcon(palette.text, SIZE.icon.chip), 'Source', () => void openFile($, source, srcPath), undefined, 'chip')}
                </Box>,
              )}
            {current.ouvert !== undefined &&
              field(
                'Ouverte le',
                <Box key="opened" flexDirection="row" alignItems="center" gap={SPACE.row}>
                  <Text weight="semibold" tabular>{shortDate(current.ouvert)}</Text>
                  {days !== undefined && <Text color={palette.text2}>{`· ${openedLabel(days)}`}</Text>}
                </Box>,
              )}
          </Box>,
        ),
      // Les pièces jointes (#204, maquette B, vignettes plus petites) : les images en vignettes de 48 × 64,
      // un clic les ouvre en grand dans le panneau Fichiers ; dessous, une ligne par autre fichier, une
      // absente grisée, « introuvable », sans clic. Au terminal, sans Svg, des boutons.
      pj: () => fileCard('pj', 'Pièces jointes', attachments, 'introuvable'),
      // Les livrables (#234) : la carte des pièces jointes, pour les sorties ; un absent n'est pas encore écrit.
      livrables: () => fileCard('livrables', 'Livrables', deliverables, 'pas encore écrit'),
    }
    // L'édition (#161, maquette C) : un champ par ligne éditable, à côté de son étiquette ; un menu sur
    // bureau quand le projet liste ses valeurs (`—` : vide). Le refus rougit l'étiquette et se dit dessous.
    const saveBusy = editNote === SAVE_BUSY
    // Le champ « Nom » vide montre en attente le nom que le panneau tire du libellé (#235).
    const drawnTitle = titles[hashLabel(current.label)]?.titre ?? fallbackTitle(current.label)
    const specOf = (field: EditField) => editSpecs.find(spec => spec.field === field)
    const editId = (spec: EditSpec) => `edit-open:${keyPart(editKey)}:${keyPart(spec.field)}`
    // Le champ ouvert : un champ de saisie, ou un menu quand le projet liste ses valeurs. Entrée enregistre ce
    // seul champ, un menu s'enregistre au choix (#342) ; la frappe garde le brouillon hors de l'état.
    const editInput = (spec: EditSpec) => {
      const draftKey = `${editKey}|${spec.field}`
      const value = editDrafts.get(draftKey) ?? spec.value
      const key = `edit:${keyPart(editKey)}:${keyPart(spec.field)}`
      if (Select && spec.options) {
        const none = '—'
        const options = [...(value === '' ? [none] : []), ...(spec.options.includes(value) || value === '' ? [] : [value]), ...spec.options]
        return (
          <Select
            key={key}
            label={spec.name}
            options={options.map(o => ({ value: o }))}
            value={value === '' ? none : value}
            onSelect={(v: string) => void confirmField($, source, current, spec, v === none ? '' : v)}
          />
        )
      }
      if (!Input) return <Text wrap="wrap">{value}</Text>
      return (
        <Input
          key={key}
          {...(spec.field === 'label' ? { rows: 3 } : {})}
          placeholder={spec.field === 'nom' ? drawnTitle : spec.field === 'due' ? 'AAAA-MM-JJ' : spec.options ? spec.options.join(', ') : spec.field === 'apres' || spec.field === 'parent' ? 'N, ou -' : ''}
          value={value}
          submitLabel="↵"
          onInput={(v: string) => void editDrafts.set(draftKey, v)}
          onSubmit={(v: string) => void confirmField($, source, current, spec, v)}
        />
      )
    }
    const editBad = (spec: EditSpec) => !saveBusy && editNote !== '' && editField === spec.field
    // Le V vert posé à côté d'une valeur qui vient d'être enregistrée, jusqu'au geste suivant (#342).
    const savedMark = (spec: EditSpec) =>
      editSaved === spec.field && (
        <Box key={`saved:${keyPart(spec.field)}`} flexDirection="row" alignItems="center" gap={SPACE.tight} flexShrink={0}>
          {Svg ? <Svg source={checkIcon(palette.ok, SIZE.icon.xs)} alt="coche" width={SIZE.icon.xs} height={SIZE.icon.xs} /> : <Text color={palette.ok}>✓</Text>}
          <Text size="caption" color={palette.ok}>enregistré</Text>
        </Box>
      )
    // Un élément éditable de la fiche (#342, maquette B′) : fermé, sa valeur telle que la fiche la montre, un fond
    // au survol, un clic l'ouvre ; ouvert, le champ à sa place avec le refus dessous. Un seul champ ouvert à la
    // fois ; l'ouvrir referme l'autre et efface son brouillon. `text` : la valeur au terminal, où le bouton la porte.
    const editSlot = (spec: EditSpec | undefined, shown: RenderElement, text: string): RenderElement => {
      if (!editing || !spec) return shown
      if (editOpen === spec.field) {
        return (
          <Box key={`edit-slot:${keyPart(spec.field)}`} flexDirection="column" gap={SPACE.tight} flexGrow={1} flexShrink={1} minWidth={0}>
            {editInput(spec)}
            {editBad(spec) && <Text size="caption" color={palette.lateOn} wrap="wrap">{editNote}</Text>}
            {saveBusy && editField === spec.field && <Text size="caption" color={palette.text2}>Enregistrement…</Text>}
          </Box>
        )
      }
      const id = editId(spec)
      const open = () => {
        editDrafts.delete(`${editKey}|${spec.field}`)
        void setView($, () => ({ editOpen: spec.field, editSaved: '', editNote: '', editField: '' }))
      }
      return (
        <Box key={`edit-slot:${keyPart(spec.field)}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0}>
          {graphic && Client ? (
            <Box key={`hit:${id}`} {...edge} flexShrink={1} minWidth={0} hover={{ backgroundColor: palette.hover }}>
              {shown}
              {hit(id, open)}
            </Box>
          ) : (
            <Button key={id} plain label={text} onPress={open} />
          )}
          {savedMark(spec)}
        </Box>
      )
    }
    // Les lignes « étiquette | valeur » d'une carte du pied : la valeur vide (ou `-`) dit « + ajouter » ; une
    // prérequise ou un parent se lit par son numéro et son titre, comme la maquette B′ (fidélité de #342).
    const shownValue = (spec: EditSpec): string => {
      const v = spec.value.trim()
      if (v === '' || v === '-') return ''
      if (spec.field !== 'apres' && spec.field !== 'parent') return v
      return v
        .split(',')
        .map(n => idRef(n)?.num ?? n.trim().replace(/^#/, ''))
        .filter(n => n !== '')
        .map(n => {
          const x = allTasks.find(y => y !== current && y.id === n)
          return x ? `${taskLabel(n, x.prefix)} ${short(x).titre}` : taskLabel(n, current.prefix)
        })
        .join(', ')
    }
    const editRows = (where: EditPlace) => (
      <Box flexDirection="column" gap={SPACE.tight}>
        {editSpecs
          .filter(spec => editPlace(spec.field) === where)
          .map(spec => {
            const shown = shownValue(spec)
            return field(
              spec.name,
              editSlot(
                spec,
                shown !== '' ? <Text wrap="truncate-end" hover={{ underline: true }}>{shown}</Text> : <Text color={palette.text3} hover={{ underline: true }}>+ ajouter</Text>,
                shown !== '' ? shown : '+ ajouter',
              ),
              keyPart(spec.field),
            )
          })}
      </Box>
    )
    // Au pied, en édition : « Sa chaîne » (Après, Parent) et « Détails » (Responsable, clés du projet), puis
    // ce que la fiche en édition doit encore dire.
    const editFootCards = (): RenderElement => (
      <Box key="edit-foot" flexDirection="column" gap={SPACE.root}>
        {card('chaine', 'Sa chaîne', '', editRows('chaine'))}
        {card('details', 'Détails', '', editRows('details'))}
        {(live || launched.includes(editKey) || (source.ecriture && !bilanData.viaCowork)) && (
          <Box key="edit-notes" flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent}>
            {(live || launched.includes(editKey)) && (
              <Text size="caption" color={palette.lateOn} wrap="wrap">Une session tient cette task : elle peut encore l'écrire.</Text>
            )}
            {source.ecriture && !bilanData.viaCowork && <Text size="caption" color={palette.text2} wrap="wrap">{entrustedNote(source.ecriture)}</Text>}
          </Box>
        )}
      </Box>
    )
    const stopEditing = () => {
      clearDrafts(editKey)
      void setView($, () => ({ editing: '', editOpen: '', editSaved: '', editNote: '', editField: '' }))
    }
    // Le crayon, à droite du titre d'une ouverte (#161) : « Modifier » ferme l'encart de clôture. En édition (#342), il devient
    // « Terminé », à la même place : un champ ouvert mais pas validé se perd.
    const pencil = current.done
      ? undefined
      : editing
        ? pressable(
            'edit-done',
            stopEditing,
            <Box
              {...rounded}
              flexDirection="row"
              justifyContent="center"
              alignItems="center"
              gap={SPACE.row}
              paddingX={SPACE.indent}
              backgroundColor={palette.pri}
              hover={{ backgroundColor: mixOver(palette.pri, palette.clear, MIX.primaryHover) }}
            >
              {corners(RADIUS.control, palette.bg)}
              {strut(SIZE.strut.row, true)}
              {Svg && <Svg source={checkIcon(palette.priText, SIZE.icon.sm)} alt="coche" width={SIZE.icon.sm} height={SIZE.icon.sm} />}
              <Text weight="semibold" color={palette.priText}>Terminé</Text>
            </Box>,
            <Button key="edit-done" variant="primary" label="Terminé" onPress={stopEditing} />,
          )
        : (() => {
            // Plus petit (#342, option 1, retour de BBR au test de #341) : le crayon gris de 12 px, sans fond ;
            // le fond du bouton n'apparaît qu'au survol.
            const startEditing = () => {
              clearDrafts(editKey)
              void setView($, () => ({ editing: editKey, editOpen: '', editSaved: '', editNote: '', editField: '', cancelAsk: '', cancelNote: '' }))
            }
            return pressable(
              'edit-task',
              startEditing,
              <Box {...rounded} flexDirection="row" justifyContent="center" alignItems="center" paddingX={SPACE.tight} hover={{ backgroundColor: palette.btnHover }}>
                {corners(RADIUS.chip, palette.bg)}
                {strut(SIZE.strut.row, true)}
                {Svg && <Svg source={pencilIcon(palette.text2, SIZE.icon.xs)} alt="Modifier" width={SIZE.icon.xs} height={SIZE.icon.xs} />}
              </Box>,
              <Button key="edit-task" plain label="Modifier" onPress={startEditing} />,
            )
          })()
    // Le drapeau de priorité (#300, F1, choix de BBR) : à gauche du crayon, le réglage « Priorités »
    // allumé, sur une ouverte hors édition ; posé, carré rouge et drapeau blanc ; ôté, carré gris clair.
    const priorityOn = isPriority(current)
    const priorityLabel = priorityOn ? 'Retirer la priorité' : 'Marquer prioritaire'
    const pressPriority = () => void togglePriority($, source, current)
    const priorityFlag =
      settings.priorities && !current.done
        ? pressable(
            'prio-task',
            pressPriority,
            <Box flexDirection="row" alignItems="center">
              {strut(SIZE.strut.row)}
              {Svg && <Svg source={priorityIcon(priorityOn, palette, PRIORITY_PX.fiche)} alt={priorityLabel} width={PRIORITY_PX.fiche} height={PRIORITY_PX.fiche} />}
            </Box>,
            <Button key="prio-task" plain label={priorityLabel} onPress={pressPriority} />,
          )
        : undefined
    // La durée tout en haut à droite, au bout de la ligne du titre (retour de test de #341, BBR le 2026-11-08) :
    // close, le donut et son total ; le temps d'une session qui tourne est dans la bande (RM-398).
    const timeTop = timeBox()
    const titleParts = [priorityFlag, pencil, timeTop].filter((x): x is NonNullable<typeof x> => Boolean(x))
    const titleEnd =
      titleParts.length > 1 || timeTop ? (
        <Box key="title-end" flexDirection="row" alignItems="center" gap={SPACE.row}>
          {titleParts}
        </Box>
      ) : (
        titleParts[0]
      )
    const openLine = () => void openFile($, source, current.done ? paths.done : paths.open, { line })
    const nameSpec = specOf('nom')
    const axisSpec = specOf('axis')
    const dueSpec = specOf('due')
    // Le titre et les pastilles de l'en-tête, éditables en place (#342) : le titre tiré du libellé tant qu'aucun
    // nom n'est posé ; l'échéance vide se pose par « + échéance ».
    const titleSlot = editing && nameSpec
      ? editSlot(
          nameSpec,
          <Text size="title" weight="semibold" wrap="wrap" hover={{ underline: true }}>{headBrand.kind === 'maestro' ? '' : headBrand.label}</Text>,
          headBrand.kind === 'maestro' ? '' : headBrand.label,
        )
      : undefined
    const pillsSlot = editing && axisSpec && dueSpec
      ? (p: { axis: RenderElement; meta: RenderElement[]; pill: (label: string) => RenderElement }) => (
          <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap">
            {editSlot(axisSpec, p.axis, axisSpec.value || current.axis)}
            {editSlot(dueSpec, p.meta[0] ?? p.pill('+ échéance'), dueSpec.value !== '' ? dueSpec.value : '+ échéance')}
          </Box>
        )
      : undefined
    return (
      <Box flexDirection="column" gap={SPACE.root} paddingX={SPACE.indent}>
        {/* L'en-tête Voies (#137) ; son titre ouvre la ligne dans la roadmap, sa flèche ramène à la
            roadmap entière (#165) : dans la session, la vue d'ensemble ; au clic, la liste d'où l'on vient.
            Chez un enfant de Maestro, pas de flèche : la marque à sa place, la liste reste à Maestro (#233). */}
        <Box paddingX={SPACE.indent}>
          {brandTree(
            $,
            e,
            headBrand,
            palette,
            'focus',
            today,
            { key: 'open-line', press: openLine, hit: hit('open-line', openLine) },
            undefined,
            false,
            titleEnd,
            inSession && child
              ? undefined
              : {
                  key: 'back',
                  press: inSession
                    ? () => void setView($, () => ({ whole: true, editing: '', editOpen: '', editSaved: '', editNote: '', editField: '' }))
                    : select(''),
                },
            { ...(titleSlot ? { title: titleSlot } : {}), ...(pillsSlot ? { pills: pillsSlot } : {}) },
          )}
        </Box>
        {/* RM-398 (maquette-fiche-finale.html, validée d'un oui) : l'état, le geste, le texte, l'essai, l'avancement, puis le reste. */}
        {stateBox()}
        {topAction()}
        {mockupBand()}
        {draftBlock()}
        {textBlock()}
        {verifyBox()}
        {progressBox()}
        {whyBox()}
        {finBox()}
        {layout.cards.filter(c => c !== 'details').map(c => cards[c]())}
        {/* En édition (#342), les deux cartes qui portent les champs du pied prennent la place du bas de la fiche. */}
        {editing ? editFootCards() : family && children.length > 0 && framed('famille', familySection(family))}
        {!editing && afterBox()}
        {!editing && framed('details', detailsSection())}
        {closeRow()}
        <Box flexDirection="column" gap={SPACE.block} paddingX={SPACE.indent}>
          {openNote !== '' && openAt === '' && <Text size="caption" color={palette.text2}>{openNote}</Text>}
          {/* Après l'enregistrement : les avertissements du modèle (#125), ou ce qui n'est pas allé au bout. */}
          {editNote !== '' && !saveBusy && editField === '' && <Text size="caption" color={palette.lateOn} wrap="wrap">{editNote}</Text>}
        </Box>
        {ficheFoot()}
      </Box>
    )
  }

  // --- Vue d'ensemble, façon carte « Context » --------------------------------
  const total = openTasks.length + doneTasks.length
  const pct = (n: number, of: number) => (of === 0 ? 0 : Math.round((n * 100) / of))

  // Un seul mode (#176) : la frise, les filtres rares et les personnes partout, chacun caché quand il n'a
  // rien ; un clic sur un axe garde le filtre choisi (#99).
  const { cles, clesVisibles, rangerPar } = projectSettings(source)
  setAxisKeepsState(true)
  // Les personnes, dès qu'une autre que moi est nommée (`resp:` ou `attend:`).
  const named = peopleOf(openTasks.filter(t => matches(t, axis, 'all', me)), me)
  const people = named.some(p => !me.includes(p)) ? named : []
  // Une personne qui n'est plus dans la vue (un autre axe choisi) : tout le monde.
  const who = people.includes(whoRaw) ? whoRaw : 'all'
  // Le thème choisi sur sa carte de l'accueil (RM-847) : un filtre de plus. Clos entre-temps, il ne filtre plus rien.
  // Les tasks ne se rangent par thème que pour lui, ou pour l'accueil (`homeOf`).
  const withCode = natureOf(source) !== 'projet'
  const looseName = withCode ? 'Sans thème' : 'Sans sujet'
  const themeName = (t: Task) => (withCode ? short(t).titre : withoutNumbers(short(t).titre, t.prefix))
  const byTheme = view.theme !== undefined && !showDone ? themesIn(openTasks, doneTasks) : undefined
  const themeHead = byTheme?.themes.find(x => x.theme.id === view.theme)
  const theme = themeHead
    ? { id: view.theme as string, name: themeName(themeHead.theme), hex: axisHex(themeHead.theme.axis), open: new Set(themeHead.open) }
    : byTheme && view.theme === LOOSE_THEME
      ? { id: LOOSE_THEME, name: looseName, open: new Set(byTheme.loose) }
      : undefined
  const themeIds = new Set([...(theme?.open ?? [])].map(t => t.id))
  // Une task qu'on vient de cocher y reste le temps de son mouvement : elle suit sa mère.
  const inTheme = (t: Task) => theme === undefined || theme.open.has(t) || (t.done && (t.parent === undefined ? theme.id === LOOSE_THEME : t.parent === theme.id || themeIds.has(t.parent)))
  // Les compteurs et les états comptent la vue : l'axe, le thème et la personne choisis.
  const inAxis = openTasks.filter(t => matches(t, axis, 'all', me) && matchesWho(t, who, me) && inTheme(t))
  const maestroBrand = ownBrand?.brand.kind === 'maestro' ? ownBrand.brand : undefined
  // Le bloc « En cours » de Maestro (#160) : ses sessions qui tournent ou t'attendent, puis les tâches
  // qu'une autre session travaille (#187), en lignes ; la liste de la roadmap dessous ne les redit pas.
  // Toutes rangées par premier lancement (#195) : celles des autres sessions aussi, par la date de la leur.
  // #385 : partout, la date de chaque session en cours dit depuis quand elle tourne (une lecture par session).
  await behindDraw($, learnCreated($, openTasks.filter(isLive).map(t => liveOf(t)?.entry.sessionId).filter((id): id is string => id !== undefined), now))
  // Une session close et pas archivée y garde sa ligne, « Completed », comme dans la bande (#218).
  // #408 : les lignes `lieu:cloud` prises entrent dans le bloc avec l'état de leur PR (aucune session locale à suivre).
  // #445 : et celles qu'une session cloud lancée par la carte native travaille, sans ligne prise, par le « #N » de leur PR.
  const cloudRows = maestroBrand
    ? (await runningCloudTasksOf($, source, [...openTasks, ...doneTasks], t => short(t).titre, now)).filter(c => !maestroBrand.tasks.some(b => b.id === c.id) && !openTasks.some(t => t.id === c.id && !t.branche && isLive(t)))
    : []
  // #468 (BBR) : les tâches du Mac dont la PR est fusionnée et la ligne ouverte disent « fusionnée · suite de main ».
  const mergedIds = maestroBrand ? await mergedIdsOf($, source, openTasks) : new Set<string>()
  const blockRows = maestroBrand ? liveBlockRows([...maestroBrand.tasks, ...cloudRows], openTasks, isLive, t => launchOf(t, liveOf(t)?.entry.sessionId, now), doneTasks) : []
  const blockOf = new Map(blockRows.flatMap(r => (r.brand ? [[r.brand.id, r.brand] as const] : [])))
  const blockKeys = new Set(blockRows.map(r => taskKey(r.task)))
  // Une tâche en file (#345) quitte la liste tant qu'elle attend : le centre de contrôle la montre (#367).
  const queuedIds = new Set(maestroBrand && doseView ? doseView.queue.map(q => q.id) : [])
  const inBlock = (t: Task) => blockKeys.has(taskKey(t)) || (t.id !== undefined && queuedIds.has(String(t.id)))
  const blockTasks = blockRows.map(r => r.task)
  // La file des tests lourds (#321, maquette C) : la pastille de chaque branche prend la place de la barre
  // d'étapes sur la ligne de sa session ; les suites d'une branche sans ligne (main, Maestro) ont la leur.
  setQueueWanted(maestroBrand !== undefined)
  const heavy = maestroBrand ? await readQueue($) : undefined
  const nowSec = Math.floor(now / 1000)
  const heavyMarks: Map<string, QueueMark> = heavy ? queueMarks(heavy, nowSec, (mainCheckout(await $.session.root()).split('/').filter(Boolean).pop() ?? '')) : new Map()
  // Les tâches qui attendent leur place (#324, maquette A), lues par la relève au dernier pas.
  const dose = maestroBrand ? doseView : undefined
  const blockSteps = new Map<string, ChildStatus>()
  await Promise.all(
    [...blockOf.values()].map(async bt => {
      const found = await readSteps($, bt.sessionId)
      if (found) blockSteps.set(bt.id, shownStatus(found, bt.sessionId, bt.closed === true))
    }),
  )
  // Le bloc « En cours » de Maestro (#149, #160) remplace le filtre « En cours », même avant sa première
  // tâche lancée (#187) : un Maestro neuf y voit ce qui tourne ailleurs, et rien quand rien ne tourne.
  const maestroLine = maestroBrand !== undefined
  // Le filtre rare (« Seulement… » de « Ranger ») et les jours de la frise (RM-847) : deux choix qui se cumulent.
  const attend = rareOf(attendRaw, maestroLine)
  const when = showDone ? undefined : whenOf(view)
  // « En cours » : les tâches qu'une session travaille (roue, ou main quand elle t'attend) et
  // celles bloquées par leur prérequise (cadenas).
  const inRare = rareTest(attend, me, t => isLive(t) || blocked(t))
  // Ce que compte la frise : l'axe, la personne et le filtre rare choisis, jamais ses propres jours.
  const pool = inAxis.filter(inRare)
  const filters = axis !== 'all' || attend !== 'all' || who !== 'all' || when !== undefined
  const narrowed = filters || theme !== undefined
  // À l'accueil (RM-847) : lui-même, ou les tasks d'une de ses cartes. Un autre filtre ou une recherche montre la liste.
  const atHome = groupBy === 'home' && !showDone && !searching && !filters
  const onHome = atHome && theme === undefined
  // RM-834 : sans code, un thème ouvert de l'accueil est la page d'un sujet ; elle et l'accueil se lisent sans numéro.
  const asSubject = atHome && !withCode && theme !== undefined
  const unnumbered = !withCode && (onHome || asSubject)
  // RM-873, lot E : sans code, à l'accueil et sur la page d'un sujet, les tasks sans mouvement depuis trente jours.
  const asleep = !withCode && atHome ? asleepIn(openTasks, { today, touches: await readTouches($, source), closed: doneTasks, busy: t => isLive(t) || blockKeys.has(taskKey(t)) }) : undefined
  // Sans filtre, une tâche du bloc « En session » ne se redit pas dans la liste ; sous un filtre, elle y est, pour que
  // la liste montre autant de tasks que son jeton en annonce.
  const shown = pool
    .filter(t => inWhen(t, when, today))
    .filter(t => narrowed || !inBlock(t))
    .filter(t => !asleep?.has(t))
  const filtered = narrowed || showDone || searching
  // Un titre court pas encore calculé : la ligne garde son titre provisoire, estompé ; un nom posé (#235) ne l'est pas.
  const titled = (t: Task) => cachedTitle(t, titles) !== undefined
  // Par sujet, par jour, par échéance ou par responsable (#76, #176, #189) : le même choix dans
  // toutes les vues. La vue que le projet déclare l'emporte ; sans elle, par sujet. Le jour et
  // l'échéance seulement si la roadmap a des `due:`, le responsable des `resp:` (#176).
  const rangeable = groupingData(openTasks)
  const by = groupingOf(groupBy, showDone, rangeable)
  // Les ouvertes sont toujours en arbre (#189) : le rangement trie des arbres entiers. L'arbre
  // garde les tâches en retard à leur place (une mère en retard garde ses filles) : la pastille de
  // retard reste sur la ligne. Une recherche (#318, choix de Bertrand) : ses résultats en arbre aussi, rangés
  // comme la liste ; une tâche trouvée d'une chaîne amène toute sa chaîne (`searchTree`), ses faites comprises.
  // Aujourd'hui seul (#268) : ses récurrentes qui tombent quittent l'arbre pour leur section à part, au bas. Pas une mère (#125).
  const recurringToday = sameWhen(when, [1, 1]) ? shown.filter(t => t.tous !== undefined && !t.isParent) : []
  const treeShown = recurringToday.length > 0 ? shown.filter(t => !recurringToday.includes(t)) : shown
  // La recherche : ouvertes puis faites, toutes, quels que soient les filtres.
  const titleOf = (t: Task) => cachedTitle(t, titles)
  // #486 : une tâche du bloc « En session » se trouve aussi : la recherche les prend toutes.
  const foundOpen = searching ? sortTasks(searchTasks(openTasks, search, titleOf), sortOrder) : []
  // Les annulées se trouvent comme les faites (#624), avec leur marque ; le résumé les compte à part.
  const foundDone = searching
    ? searchTasks([...doneTasks, ...cancelledTasks], search, titleOf).sort((a, b) => (b.fait ?? '').localeCompare(a.fait ?? ''))
    : []
  const foundCancelled = foundDone.filter(isAbandoned).length
  const foundCount = foundOpen.length + foundDone.length
  const foundShown = foundOpen.slice(0, SEARCH_MAX)
  const foundDoneShown = foundDone.slice(0, Math.max(0, SEARCH_MAX - foundShown.length))
  // Une suite de tasks seules, sans mère : un bloc de l'arbre à une seule marche.
  const aloneBlock = (key: string, tasks: Task[]): TreeBlock => ({ key, label: '', ghost: false, tasks, rank: new Map(), done: 0, total: 0, doneTasks: [], closed: false })
  // Les documents de la page d'un sujet (RM-834) : ceux qui existent ; cinq lus d'abord.
  const docsKey = asSubject ? `documents:${theme.id}` : ''
  const docsOpen = asSubject && moreGroups.includes(docsKey)
  const docs = asSubject && themeHead ? await readSubjectDocs($, source, subjectDocs(themeHead.theme, themeHead.open, doneTasks.filter(inTheme)), docsOpen ? 40 : SUBJECT_DOCS, now) : []
  const tree = searching
    ? searchTree([...foundShown, ...foundDoneShown], allTasks, t => short(t).titre, prereqsFor)
    : onHome
    ? // L'accueil dessine ses cartes, pas la liste : rien à ranger.
      []
    : theme && !showDone
    ? // Les tasks d'un thème (RM-847, maquette finale) : à plat, sa mère est déjà le nom de la section.
      treeShown.length > 0 ? [aloneBlock('theme', atHome ? [...treeShown].sort(near) : sortTasks(treeShown, sortOrder))] : []
    : !showDone
    ? // Une mère close du jour (#163) passe le filtre de la vue, elle ou une de ses filles (#339).
      byTree(sortTasks(treeShown, sortOrder), allTasks, t => short(t).titre, prereqsFor, today, true, viewKeeps({ axis, attend, who, when }, me, today, t => isLive(t) || blocked(t)), t => !narrowed && inBlock(t))
    : []

  const setAxis = (a: string) => () => pressAxis($, a)
  const toggleDone = () => pressDone($, showDone)
  // Le sélecteur « Faites | Annulées » (#624, maquette B) : la vue des annulées, tant qu'il y en a.
  const showCancelled = showDone && view.doneKind === 'cancelled' && cancelledTasks.length > 0
  // La case « À vérifier » (#635, vue Faites A) : les closes `vérifié:non`, tant qu'il y en a ; la vue retombe sur Faites à 0.
  const unverifiedTasks = doneTasks.filter(t => t.verifie === 'non' && t.id !== undefined)
  const showVerify = showDone && view.doneKind === 'verify' && unverifiedTasks.length > 0
  const verifyPicked = (view.verifyPick ?? []).filter(id => unverifiedTasks.some(t => t.id === id))
  const pickKind = (kind: 'done' | 'cancelled' | 'verify') => () => void setView($, () => ({ doneKind: kind, doneDays: DONE_DAYS_STEP, closedGroups: [], moreGroups: [] }))
  // Un filtre rare ou une personne, choisis dans « Ranger » ; le même choix l'enlève. La recherche les ignore : elle s'efface.
  const pick = (patch: (v: View) => Partial<View>) => () => {
    if (searching) clearSearch()
    void setView($, v => ({ ...patch(v), showDone: false, closedGroups: [], moreGroups: [] }))
  }
  const setOnly = (key: string) => pick(v => ({ attend: rareOf(v.attend, maestroLine) === key ? 'all' : key }))
  const setWho = (name: string) => pick(v => ({ who: v.who === name ? 'all' : name }))
  const clearSearch = () => {
    // Sous une clé neuve, l'app monte un champ vide : elle n'a jamais reçu la frappe, un texte vide ne la remplacerait pas (RM-842).
    retirePressedFocus(focusHeld, 'search')
    void updateSearchAtom($, () => '')
  }
  // Sous un filtre tout est déplié et l'on replie ; sans filtre tout est replié et l'on déplie.
  // Une mère de la vue Done (#203, maquette C) : repliée tant qu'on ne l'a pas dépliée, filtre ou non.
  const doneMother = (name: string) => name.startsWith(DONE_TREE_PREFIX)
  const isOpenGroup = (name: string) => (filtered && !doneMother(name) ? !closedGroups.includes(name) : openGroups.includes(name))
  const toggleIn = (list: string[], name: string) => (list.includes(name) ? list.filter(g => g !== name) : [...list, name])
  const toggleGroup = (name: string) => () =>
    void setView($, v => (filtered && !doneMother(name) ? { closedGroups: toggleIn(v.closedGroups, name) } : { openGroups: toggleIn(v.openGroups, name) }))

  // --- Éditer un axe (#286, maquette B choisie par Bertrand le 2026-11-04) ---------------------------
  // Au survol de sa ligne de légende ou de sa tête de section, un crayon ; au clic, la ligne devient
  // l'édition : le nom en champ et Enregistrer, dessous les 8 couleurs, l'aperçu du renommage et Annuler.
  const axisEditKey = (where: 'legend' | 'head', a: string) => `${where}:${a}`
  // Le crayon : caché dans sa Box sans clé, que montre le survol de la ligne à clé qui la porte ; un bouton
  // sans encre le couvre, peint après la zone de clic de la ligne, qui ne reçoit donc pas ce clic. Au terminal, rien.
  // Un dessin resserré pour son poids (#414) se passe du crayon : une Box, un dessin et un bouton par axe, deux fois.
  const axisPen = (where: 'legend' | 'head', a: string) =>
    Svg && lineCap >= LINE_CAP ? (
      <Box width={2} flexShrink={0} flexDirection="row" justifyContent="center" alignItems="center">
        <Box display="none" hover={{ display: 'flex' }}>
          <Svg source={rowMark(pencilIcon(palette.text2, SIZE.icon.sm), SIZE.icon.sm, 24)} alt="Modifier l'axe" width={SIZE.icon.sm} height={24} />
        </Box>
        <Box position="absolute" top={0} left={0} right={0} bottom={0} flexDirection="row" justifyContent="center" alignItems="center">
          <Button
            key={`axis-pen:${where}:${keyPart(a)}`}
            plain
            onPress={() => void setView($, () => ({ axisEdit: axisEditKey(where, a), axisDraft: undefined, axisPick: '', axisNote: '' }))}
          >
            {CHECK_OVERLAY}
          </Button>
        </Box>
      </Box>
    ) : null
  // Ce que dira l'enregistrement : « N lignes : a → b », ou le refus d'un nom sans slug ou déjà pris.
  const axisPreview = (a: string, draft: string): { text: string; refused: boolean } => {
    const to = axisSlug(draft)
    if (to === '') return { text: 'Ce nom ne donne aucun slug : mets-y au moins une lettre ou un chiffre.', refused: true }
    if (to === a) return { text: '', refused: false }
    if (order.includes(to)) return { text: `L'axe « ${to} » existe déjà : choisis un autre nom.`, refused: true }
    const n = allTasks.filter(t => t.axis === a).length
    return { text: `${n} ligne${n > 1 ? 's' : ''} : ${a} → ${to}`, refused: false }
  }
  const axisEditor = (a: string) => {
    const draft = view.axisDraft ?? axisShown(a)
    const chosen = AXIS_NAMES.find(n => n === view.axisPick) ?? source.axes?.[a]?.color ?? AXIS_NAMES[(ranks.get(a) ?? 0) % AXIS_NAMES.length] ?? 'bleu'
    const hex = axisColor(palette, AXIS_NAMES.indexOf(chosen))
    const preview = axisPreview(a, draft)
    const note = view.axisNote ?? ''
    // Ne s'écrit que la couleur choisie (ici ou avant) : celle du rang reste libre de suivre l'ordre.
    const kept = AXIS_NAMES.find(n => n === view.axisPick) ?? source.axes?.[a]?.color
    const save = () => void saveAxisEdit($, source, a, view.axisDraft ?? axisShown(a), kept)
    return (
      <Box key={`axis-edit:${keyPart(a)}`} flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent} paddingY="xs">
        <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
          {tallIcon(squareIcon(hex), a, 16, '■', axisTheme(a))}
          {/* L'app tient un champ d'une ligne à 180 px : sa case ne grandit pas, « Enregistrer » le suit (RM-867). */}
          <Box flexShrink={1} minWidth={0}>
            {Input ? (
              <Input
                key="axis-name"
                placeholder="Nom de l'axe"
                value={draft}
                submitLabel="↵"
                onInput={(value: string) => void setView($, () => ({ axisDraft: value, axisNote: '' }))}
                onSubmit={(value: string) => void setView($, () => ({ axisDraft: value, axisNote: '' })).then(() => saveAxisEdit($, source, a, value, kept))}
              />
            ) : (
              <Text weight="semibold" wrap="truncate-end">{draft}</Text>
            )}
          </Box>
          <Box flexShrink={0}>
            <Button key="axis-save" variant="primary" label={note === SAVE_BUSY ? 'Enregistrement…' : 'Enregistrer'} onPress={save} />
          </Box>
        </Box>
        <Box flexDirection="row" alignItems="center" gap={SPACE.row} paddingLeft={2}>
          {AXIS_NAMES.map((n, i) => (
            <Box key={`axis-swatch:${n}`} flexShrink={0}>
              {Svg ? (
                <Svg source={axisSwatchIcon(axisColor(palette, i), n === chosen, palette.text)} alt={n === chosen ? `${n}, choisie` : n} width={20} height={20} />
              ) : null}
              {Svg ? (
                <Box position="absolute" top={0} left={0} right={0} bottom={0} flexDirection="row" justifyContent="center" alignItems="center">
                  <Button key={`axis-color:${n}`} plain onPress={() => void setView($, () => ({ axisPick: n, axisNote: '' }))}>
                    {CHECK_OVERLAY}
                  </Button>
                </Box>
              ) : (
                <Button key={`axis-color:${n}`} plain dimColor={n !== chosen} label={n} onPress={() => void setView($, () => ({ axisPick: n, axisNote: '' }))} />
              )}
            </Box>
          ))}
        </Box>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap={SPACE.row} paddingLeft={2}>
          <Box flexShrink={1} minWidth={0}>
            {(note !== '' && note !== SAVE_BUSY) || preview.text !== '' ? (
              <Text size="caption" color={(note !== '' && note !== SAVE_BUSY) || preview.refused ? palette.lateOn : palette.text2} wrap="wrap">
                {note !== '' && note !== SAVE_BUSY ? note : preview.text}
              </Text>
            ) : null}
          </Box>
          <Box flexShrink={0}>
            <Button key="axis-cancel" plain label="Annuler" onPress={() => void setView($, () => ({ axisEdit: '', axisDraft: undefined, axisPick: '', axisNote: '' }))} />
          </Box>
        </Box>
      </Box>
    )
  }

  // Une ligne de légende : l'icône, le nom (cliquable), le nombre et la part alignés à droite.
  // Pas de fond : sous un filtre, les autres lignes du groupe s'estompent.
  const legend = (o: {
    key: string
    mark: (dim: boolean) => RenderElement
    name: string
    n: number
    share: string
    dim: boolean
    onPress?: () => void
    muted?: boolean
    /** L'axe de la ligne (#286) : son crayon au survol, et l'édition à sa place quand elle est ouverte. */
    axis?: string
  }) => {
    if (o.axis !== undefined && view.axisEdit === axisEditKey('legend', o.axis)) return axisEditor(o.axis)
    const ink2 = o.muted ? palette.text3 : faded(palette.text2, o.dim)
    return (
      <Box
        key={`hit:${o.key}`}
        {...edge}
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        paddingX={SPACE.indent}
        hover={o.onPress ? { backgroundColor: palette.hover } : undefined}
      >
        {/* Le rayon du survol est celui du filet (`edge`) : aucun Svg de coin. La marque de 16 × 24 tient la hauteur. */}
        {/* Dans un panneau étroit, c'est le nom qui se tronque : l'icône, le crayon et les chiffres gardent leur place. */}
        <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0}>
          <Box flexDirection="row" alignItems="center" flexShrink={0}>
            {o.mark(o.dim)}
          </Box>
          {o.onPress ? (
            graphic ? (
              <Text color={faded(palette.text, o.dim)} wrap="truncate-end">{o.name}</Text>
            ) : (
              <Button key={o.key} plain dimColor={o.dim} label={o.name} onPress={o.onPress} />
            )
          ) : (
            <Text color={palette.text3}>{o.name}</Text>
          )}
        </Box>
        {/* La zone de clic de la ligne, puis le crayon juste après le nom (#326), peint par-dessus elle (#286). */}
        {o.onPress && hit(o.key, o.onPress)}
        {o.axis !== undefined && axisPen('legend', o.axis)}
        <Box flexGrow={1} />
        <Box flexDirection="row" flexShrink={0}>
          {/* La part d'abord, puis le nombre de tâches en petite pastille, comme le compte des sections ; chacun
              calé à droite de sa case, en rangée (#326) : sans elle, `flex-end` calait en hauteur, pas à droite. */}
          <Box width={shareCol} flexDirection="row" justifyContent="flex-end">
            <Text tabular color={o.muted ? palette.text3 : faded(palette.text, o.dim)}>{o.share}</Text>
          </Box>
          <Box width={numCol} flexDirection="row" justifyContent="flex-end">
            {countPill(o.n, o.dim || Boolean(o.muted), ink2)}
          </Box>
        </Box>
      </Box>
    )
  }

  // Une pastille : échéance dépassée (horloge), échéance à venir, tiers attendu et responsable (personne), « à revoir ».
  const pillColors: Record<Pill['kind'], { bg: string; fg: string; strong: boolean }> = {
    late: { bg: palette.lateTint, fg: palette.lateOn, strong: true },
    due: { bg: palette.sel, fg: palette.text2, strong: false },
    // Dans les 7 jours (#99) : orange.
    soon: { bg: palette.blockTint, fg: palette.blockOn, strong: true },
    // Rose, avec ses flèches en boucle (#280).
    recur: { bg: palette.recurTint, fg: palette.recurOn, strong: false },
    // La skill d'une routine (#280) : grise.
    skill: { bg: palette.sel, fg: palette.text2, strong: false },
    wait: { bg: palette.waitTint, fg: palette.waitOn, strong: true },
    // Une attente qui dort (#99) : orange à 7 jours, rouge à 14.
    waitAging: { bg: palette.blockTint, fg: palette.blockOn, strong: true },
    waitOld: { bg: palette.lateTint, fg: palette.lateOn, strong: true },
    stale: { bg: palette.sel, fg: palette.text2, strong: false },
    // Le responsable quand ce n'est pas moi (#76) : la teinte d'une attente, sans gras, avec la personne
    // (#247, BBR : « remettre de la couleur sur la personne », grise depuis #224).
    owner: { bg: palette.waitTint, fg: palette.waitOn, strong: false },
    // Les lots (#774, maquette validée) : « Lot C · 3/6 » en bleu, « À toi » en orange.
    lot: { bg: palette.liveTint, fg: palette.liveOn, strong: true },
    toi: { bg: palette.blockTint, fg: palette.blockOn, strong: true },
  }
  // La roue d'une tâche en session ; elle tourne dans un Svg interactif, qui porte aussi l'infobulle.
  // Une session ouverte qui ne tourne pas : son tour est fini, elle attend la réponse de Bertrand.
  const waitingOn = (t: Task) => {
    const sid = liveOf(t)?.entry.sessionId
    return sid !== undefined && runningBySession.get(sid) === false
  }
  const hand = () =>
    Svg ? (
      <Svg source={handIcon(palette.block, 14, STROKE.pill, 'Attend ta réponse')} alt="Attend ta réponse" width={SIZE.icon.sm} height={SIZE.icon.sm} isInteractive />
    ) : (
      <Text color="permission">✋</Text>
    )
  const mergeMark = () =>
    Svg ? (
      <Svg source={mergeIcon(palette.wait, 14, STROKE.pill, 'À fusionner')} alt="À fusionner" width={SIZE.icon.sm} height={SIZE.icon.sm} isInteractive />
    ) : (
      <Text color="suggestion">⑂</Text>
    )
  // Une session qui tourne, sur sa ligne : un point fixe (RM-847, maquette finale). La seule roue du panneau est celle de
  // la tête « En session » : la nommer une fois suffit, et douze roues redessinaient le panneau sans arrêt.
  const liveDot = (hex = palette.live, word = 'En cours dans une session') =>
    Svg ? <Svg source={liveDotIcon(hex)} alt={word} width={SIZE.icon.sm} height={SIZE.icon.sm} /> : <Text color="suggestion">●</Text>

  // Le cadenas d'une tâche bloquée, avec son infobulle (Svg interactif).
  const lock = (title: string) =>
    // Gris : la tâche attend une autre tâche, pas toi (la main orange, elle, t'attend).
    Svg ? <Svg source={lockIcon(palette.text2, 14, STROKE.pill, title)} alt={title} width={SIZE.icon.sm} height={SIZE.icon.sm} isInteractive /> : <Text dimColor>⊘</Text>

  // Le dessin d'une pastille de la liste ; sa largeur compte aussi dans les colonnes (#198).
  const rowPillSpec = (p: Pill) => {
    const c = pillColors[p.kind]
    const mark: PillMark | undefined = p.kind === 'late' ? 'clock' : p.kind === 'recur' ? 'repeat' : p.kind === 'wait' || p.kind === 'waitAging' || p.kind === 'waitOld' || p.kind === 'owner' ? 'person' : undefined
    return { text: p.text, bg: c.bg, fg: c.fg, ...(mark ? { mark } : {}), weight: (c.strong ? 600 : 500) as 500 | 600 }
  }
  type PillSpec = Parameters<typeof drawnPill>[0]
  // Les pastilles d'une ligne (#198) : les tags (retour, récurrence, responsable, puis les clés
  // montrées ; un enfant de l'arbre ne reprend pas celles de son parent) et l'échéance à part, chacun
  // dans sa colonne. Une faite ou une mère grise n'en a aucune ; en session ou bloquée, ni échéance ni
  // responsable : la roue ou le cadenas le disent. Dans l'arbre, une seule clé : le département (#163).
  // La section de chaque ligne dessinée (#265) : rempli avec les groupes, lu par `rowParts`.
  const sectionOf = new Map<Task, string>()
  const dayQuiet = (t: Task) => !searching && !showDone && dayFilterQuiet(when, today, t)
  // Une mère ne montre aucune échéance (#552, choix de BBR) : ni la prochaine de ses filles, ni sa date finale
  // (#319), ni « en retard » ; ses filles disent les leurs. Son `due:` reste écrit sur sa ligne. La ligne se
  // lit sur `parentRowTask`, sa section sur la tâche elle-même.
  const rowParts = (row: Task, o: { tree: boolean; ghost: boolean; inSession: boolean; locked: boolean; open?: boolean; head?: boolean; parent?: Parameters<typeof keyPills>[3] }) => {
    if (o.ghost || row.done) return { feedback: false, keys: [] as PillSpec[], tags: [] as PillSpec[], due: undefined as Pill | undefined }
    const mother = o.head === true || row.isParent === true || isMother(row, allTasks)
    const t = parentRowTask(row, o.open === true)
    const feedback = t.feedback !== undefined
    // Une ligne ne redit pas sa tête (#265) : ni le jour de sa section, ni la personne de sa section.
    const quiet = bandQuiet(sectionOf.get(row), t)
    // Un seul jour choisi (#268) : le jeton le dit déjà.
    if (dayQuiet(t)) quiet.due = true
    const split: { due?: Pill; tags: Pill[] } = !o.inSession && !o.locked ? splitRowPills(listPills(t, today, me)) : { tags: [] }
    const listed: { due?: Pill; tags: Pill[] } = {
      ...(split.due && !quiet.due ? { due: split.due } : {}),
      tags: quiet.who ? split.tags.filter(p => p.kind !== 'owner') : split.tags,
    }
    const keys: PillSpec[] = !clesVisibles
      ? []
      : o.tree
        ? [treeDepartment(t, { enabled: settings.axisPill, axisFilter: axis, clesVisibles })].filter((x): x is string => x !== undefined).map(text => ({ text, bg: palette.sel, fg: palette.text2, weight: 600 as const }))
        : keyPills(t, clesVisibles, cles, o.parent).map(p => ({ text: p.text, bg: palette.sel, fg: palette.text2, weight: 600 as const }))
    const tags: PillSpec[] = [...(feedback ? [{ text: 'Retour', bg: palette.waitTint, fg: palette.waitOn, weight: TEXT.weight.soft }] : []), ...lotPills(t, me).map(rowPillSpec), ...listed.tags.map(rowPillSpec), ...keys]
    // Comme dans l'arbre (#258, vue de référence), dans toute vue (#259) : un retard se dit seul, « 1 j de retard ».
    const due = mother ? undefined : listed.due !== undefined && t.due !== undefined ? duePill(t.due, today, { short: true, narrow }) : listed.due
    return { feedback, keys, tags, due }
  }

  // Une tâche en session (#143) : la roue (ou la main qui t'attend), la mini-barre et le compte, dans une
  // colonne de largeur fixe (#145) : d'une ligne à l'autre, la roue et la barre gardent leur place et leur
  // taille, quels que soient le titre, le compte (« 2/7 », « 8/11 ») ou l'absence de note ; seule la
  // découpe de la barre change. Pas de carte au survol (#145) : la ligne la coupait ; la fiche montre les étapes.
  // Une ligne du bloc « En cours » de Maestro (#160) lit les étapes et l'attente de sa session à lui.
  // La colonne tient tout son contenu, à la largeur du plus long compte montré (#177) : jamais coupé.
  // #385 : la colonne tient la plus longue durée montrée (« 2 h 10 »), l'horloge comptée à part.
  const sinceText = (t: Task, block?: BrandTask) => {
    const live = liveOf(t)
    const sid = block?.sessionId ?? live?.entry.sessionId
    return sinceLabel(block?.since ?? sinceOf(sid, live?.entry, live?.inferred ?? true), now)
  }
  const stepsCells = rowStepsCells([...blockTasks.map(t => sinceText(t, blockOf.get(t.id as string))), ...openTasks.filter(t => !inBlock(t) && (isLive(t))).map(t => sinceText(t))])
  // #408 : une ligne cloud écrit l'état de sa PR là où les autres ont leur barre : la colonne s'élargit à ces mots, et
  // la durée de chaque ligne reste au bord droit.
  const cloudColumn = [...blockOf.values()].some(bt => bt.cloud !== undefined)
  const wordsCells = cloudColumn ? CLOUD_WORDS_CELLS : 0
  // #440 (maquette B6) : une ligne cloud porte ses mots et sa jauge ; la colonne s'élargit des mots.
  const stepsColumns = wordsCells > 0 ? Math.max(stepsCells.columns, ROW_STEPS.icon + 1 + wordsCells + 1 + (cloudColumn ? pxCells(ROW_STEPS.bar) + 1 : 0) + ROW_STEPS.clock + stepsCells.count) : stepsCells.columns
  // L'icône d'état d'une ligne cloud, tirée de sa PR, et sa jauge (#440, maquette B6).
  const rowOf = (block: BrandTask): { cloud: CloudPr; mission?: BrandTask['mission'] } => ({ cloud: block.cloud as CloudPr, ...(block.mission ? { mission: block.mission } : {}) })
  const cloudStateMark = (row: { cloud: CloudPr; mission?: BrandTask['mission'] }) => {
    // #566 : sans nouvelles depuis 12 h, la prise débranchée à la place de la roue (maquette v4).
    if (cloudQuietWord(row, now)) return Svg ? <Svg source={unplugIcon(palette.block, 12, 'sans nouvelles')} alt="sans nouvelles" width={17} height={12} /> : <Text size="caption" color={palette.blockOn}>⚠</Text>
    const m = cloudRowFiche(row).band.mark
    const word = cloudRowFiche(row).band.word
    if (!Svg) return <Text size="caption" color={palette.text2}>{{ spinner: '●', person: '✋', merge: '⑂', check: '✓' }[m]}</Text>
    if (m === 'spinner') return liveDot(palette.live, word)
    const source = m === 'person' ? handIcon(palette.block, 14, STROKE.pill, word) : m === 'merge' ? mergeIcon(palette.wait, 14, STROKE.pill, word) : checkIcon(palette.finished, 14, STROKE.pill)
    return <Svg source={source} alt={word} width={SIZE.icon.sm} height={SIZE.icon.sm} />
  }
  const cloudRowBar = (row: { cloud: CloudPr; mission?: BrandTask['mission'] }, key: string) => {
    const cloud = row.cloud
    const steps = cloudRowSteps(row)
    const bar = stepsBarIcon(palette, steps.segments, { width: ROW_STEPS.bar, height: 4, waiting: cloud.state === 'red' || cloud.state === 'closed', merging: cloud.state === 'ready' || cloud.state === 'merged', finished: cloud.state === 'delivered' })
    return <Svg key={key} source={bar.source} alt={`étapes ${steps.count}`} width={bar.width} height={bar.height} />
  }
  // Retour de test de #385 : plus de « Done » au bout d'une close du bloc, la coche et la jauge violette le disent.
  // #468 (maquette A v3) : son archive passe au bout de la ligne, à la place de la durée (`blockColumns`).
  const completedWord = stateBand({ state: 'done' }).word
  const blockArchivable = (bt: BrandTask | undefined) => bt?.state === 'done' && bt.archivable === true && (bt.sessionId !== undefined || bt.cloud !== undefined)
  // La pastille d'une suite de la file (#321) : son texte au dessin, sa commande dans son alt.
  const queuePill = (m: QueueMark) => {
    const tone = m.tone === 'block' ? { bg: palette.blockTint, fg: palette.blockOn } : m.tone === 'live' ? { bg: palette.liveTint, fg: palette.liveOn } : { bg: palette.sel, fg: palette.text2 }
    const alt = m.command ? `${m.text}, ${m.command}` : m.text
    if (Svg) {
      const pill = pillIcon({ text: m.text, ...tone, weight: TEXT.weight.soft })
      return <Svg source={pill.source} alt={alt} width={pill.width} height={pill.height} />
    }
    return <Text size="caption" color={tone.fg}>{m.text}</Text>
  }
  const sessionColumn = (t: Task, block?: BrandTask) => {
    const status = block ? blockSteps.get(block.id) : rowSteps.get(taskKey(t))
    // #191 : finie, sa branche en avance, sans question : à fusionner, ni la main ni la roue.
    const sid = liveOf(t)?.entry.sessionId
    // #384 : et prête (verdict ou étapes cochées) ; en attente de son travail de fond, la roue.
    // #383 : l'état unique (`taskSessionState`), la règle du centre de contrôle et de la bande.
    const stopped = !block && waitingOn(t) ? brandStateOf(taskSessionState({ asking: status?.question !== undefined, ahead: (sid ? aheadBySession.get(sid)?.ahead : undefined) ?? 0, ...(status ? { status } : {}) })) : undefined
    const merging = block ? block.state === 'merge' : stopped === 'merge'
    const waiting = block ? block.state === 'wait' : stopped === 'wait'
    // Close (#218) : la coche, violette quand la session ne tourne plus, et sa jauge pleine, comme la bande.
    const completed = block?.state === 'done'
    const view = status ? stepsView(status.steps, { now, at: status.at, closed: block ? block.closed === true : t.done }) : undefined
    // #385 (maquette 2) : depuis quand sa session tourne, l'horloge devant, à la place du compte « 6/8 ».
    const since = sinceText(t, block)
    const bar = status && view ? stepsBarIcon(palette, view.segments, { width: ROW_STEPS.bar, height: 4, waiting: waiting || status.question !== undefined, merging, finished: block?.finished === true }) : undefined
    const checkHex = block?.finished ? palette.finished : palette.done
    // Sa suite dans la file des tests lourds (#321, maquette C) : la pastille à la place de la barre et du compte.
    const queued = block && t.branche !== undefined ? heavyMarks.get(t.branche) : undefined
    const cloud = block?.cloud
    const tint = cloud ? (block && cloudQuietWord(block, now) ? { ...cloudTints(palette, cloud.state), word: palette.blockOn } : cloudTints(palette, cloud.state)) : undefined
    return (
      // Calée à droite (capture de 0.249.0, BBR : « Le temps doit être aligné à droite avec le bouton file d'attente ») :
      // la case est comptée en cellules, plus larges dans l'app que dans le compte ; le vide part à gauche, la durée
      // finit au bord, sous l'icône du centre de contrôle.
      <Box key={`steps:${t.key}`} flexDirection="row" alignItems="center" justifyContent="flex-end" gap={SPACE.row} flexShrink={0} {...(Svg ? { width: stepsColumns } : {})}>
        <Box width={ROW_STEPS.icon} flexShrink={0} flexDirection="row" justifyContent="center">
          {cloud && tint && block ? cloudStateMark(rowOf(block)) : completed ? (Svg ? <Svg source={checkIcon(checkHex, 14, STROKE.pill)} alt={completedWord} width={SIZE.icon.sm} height={SIZE.icon.sm} /> : <Text size="caption" color={checkHex}>✓</Text>) : merging ? mergeMark() : waiting ? hand() : liveDot()}
        </Box>
        {cloud && tint ? (
          // #440 (maquette B6) : le mot court de sa PR, calé à droite devant sa jauge de six étapes ; la durée garde sa place.
          [
            <Box key={`cloud-words:${t.key}`} {...(Svg ? { width: CLOUD_WORDS_CELLS } : {})} flexShrink={0} minWidth={0} flexDirection="row" alignItems="center" justifyContent="flex-end">
              <Text size="caption" color={tint.word} wrap="truncate-end">{block ? cloudQuietWord(block, now) ?? blockWord({ state: block.state, cloud, ...(block.mission ? { mission: block.mission } : {}) }) : cloudWords(cloud.state).short}</Text>
            </Box>,
            ...(Svg && block ? [cloudRowBar(rowOf(block), `cloud-bar:${t.key}`)] : []),
          ]
        ) : queued ? (
          <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" justifyContent="flex-end">
            {queuePill(queued)}
          </Box>
        ) : Svg &&
          (bar && view ? (
            <Svg source={bar.source} alt={`étapes ${view.count}`} width={bar.width} height={bar.height} />
          ) : (
            <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${ROW_STEPS.bar}" height="4"/>`} alt="espace" width={ROW_STEPS.bar} height={4} />
          ))}
        {wordsCells > 0 && !queued && <Box key={`cloud-gap:${t.key}`} flexGrow={1} />}
        {!queued && (
          <Box width={ROW_STEPS.clock + stepsCells.count} flexShrink={0} flexDirection="row" alignItems="center" justifyContent="flex-end" gap={0}>
            {since !== '' && (
              <Box width={ROW_STEPS.clock} flexShrink={0} flexDirection="row" alignItems="center">
                {Svg ? <Svg source={clockIcon(palette.text3, 12)} alt="lancée depuis" width={12} height={12} /> : <Text size="caption" color={palette.text3}>◷</Text>}
              </Box>
            )}
            {since !== '' && <Text size="caption" tabular color={palette.text3}>{since}</Text>}
          </Box>
        )}
      </Box>
    )
  }

  // #468 (maquette A v3, choisie par BBR le 2026-11-11) : une seule grille pour toutes les lignes du bloc « En session »,
  // du Mac comme du cloud : case, lieu, numéro, titre (le seul qui grandit), l'icône d'état collée à son mot, la jauge,
  // la durée (l'archive d'une livrée à sa place). Quand la place manque, le mot part d'abord, puis le titre ; le numéro
  // et la durée restent toujours, rien ne sort du cadre.
  // Une ligne du bloc sans BrandTask : une tâche qu'une autre session travaille (#187), lue par sa liste d'étapes.
  const blockStatus = (t: Task, block?: BrandTask) => (block ? blockSteps.get(block.id) : rowSteps.get(taskKey(t)))
  // #468 (BBR) : à l'arrêt, sans question, sa PR fusionnée et sa ligne ouverte : ni la main, ni « t'attend ».
  const blockMerged = (t: Task, block?: BrandTask) => (block ? block.merged === true : waitingOn(t) && blockStatus(t)?.question === undefined && t.id !== undefined && mergedIds.has(t.id))
  const blockState = (t: Task, block?: BrandTask): 'wait' | 'live' | 'merge' | 'done' => {
    const status = blockStatus(t, block)
    if (!block && blockMerged(t)) return 'live'
    if (block) {
      if (block.state === 'done') return 'done'
      if (block.state === 'merge') return 'merge'
      return block.state === 'wait' || status?.question !== undefined ? 'wait' : 'live'
    }
    const sid = liveOf(t)?.entry.sessionId
    const stopped = waitingOn(t) ? brandStateOf(taskSessionState({ asking: status?.question !== undefined, ahead: (sid ? aheadBySession.get(sid)?.ahead : undefined) ?? 0, ...(status ? { status } : {}) })) : undefined
    return stopped === 'merge' ? 'merge' : stopped === 'wait' || status?.question !== undefined ? 'wait' : 'live'
  }
  const blockWordOf = (t: Task, block?: BrandTask) => {
    return (block?.cloud ? cloudQuietWord(block, now) : undefined) ?? blockWord({ state: blockState(t, block), ...(block?.cloud ? { cloud: block.cloud } : {}), ...(block?.mission ? { mission: block.mission } : {}), ...(blockMerged(t, block) ? { merged: true } : {}) })
  }
  // #636 (maquette A) : le mot d'état et la durée ont la largeur en px de leur plus long texte, comme dans la bande ; les
  // cellules ci-dessous ne servent qu'au calcul de place (`sessionRowFit`).
  const blockWordPx = textColumnPx(blockTasks.map(t => blockWordOf(t, blockOf.get(t.id as string))))
  const blockWordCells = pxCells(blockWordPx)
  // #579 : la colonne de la durée du bloc suit le texte de ses durées, pas le plancher de la bande : l'horloge de 12 px,
  // 4 px d'écart, le texte ; l'archive de 16 px y tient.
  const blockEndPx = Math.max(SIZE.icon.md, 12 + 4 + textColumnPx(blockTasks.map(t => sinceText(t, blockOf.get(t.id as string)))))
  const blockEndCells = pxCells(blockEndPx)
  // Une colonne en px : une Box sans `width` qui tient une cale `Svg` (alt non vide) et porte son contenu par-dessus, en absolu.
  const pxColumn = (key: string, alt: string, px: number, children: any, justify: 'flex-start' | 'flex-end' = 'flex-start') =>
    Svg ? (
      <Box key={key} flexShrink={0} flexDirection="row" alignItems="center" justifyContent={justify}>
        <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${SIZE.strut.row}"/>`} alt={alt} width={px} height={SIZE.strut.row} />
        <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" alignItems="center" justifyContent={justify} gap={0}>
          {children}
        </Box>
      </Box>
    ) : (
      <Box key={key} flexShrink={0} flexDirection="row" alignItems="center" justifyContent={justify} gap={0}>
        {children}
      </Box>
    )
  // #561 : les points des livraisons ne se dessinent pas au bloc (BBR) ; la case y fait
  // `MARK_SQUARE_PX`, et la jauge est une colonne facultative, qui part après le mot d'état.
  // Ce qui reste toujours : marges du panneau et du cadre, case, lieu, numéro, icône d'état, durée, et leurs écarts.
  const blockFixedCells = 6 + pxCells(MARK_SQUARE_PX) + 2 + treeNumCells + ROW_STEPS.icon + blockEndCells + 5
  const blockFit = sessionRowFit({ columns: (e.props as { bodyColumns?: number }).bodyColumns ?? UNKNOWN_COLUMNS, fixed: blockFixedCells, word: blockWordCells, gauge: pxCells(ROW_STEPS.bar) })
  const blockColumns = (t: Task, block?: BrandTask) => {
    const status = blockStatus(t, block)
    const state = blockState(t, block)
    const cloud = block?.cloud
    const word = blockWordOf(t, block)
    const merged = !cloud && blockMerged(t, block)
    const ink = cloud ? (block && cloudQuietWord(block, now) ? palette.blockOn : cloudTints(palette, cloud.state).word) : merged ? palette.waitOn : { live: palette.liveOn, wait: palette.blockOn, merge: palette.waitOn, done: palette.finishedOn }[state]
    const checkHex = block?.finished ? palette.finished : palette.done
    const icon = cloud && block
      ? cloudStateMark(rowOf(block))
      : state === 'done'
          ? Svg ? <Svg source={checkIcon(checkHex, 14, STROKE.pill)} alt={word} width={SIZE.icon.sm} height={SIZE.icon.sm} /> : <Text size="caption" color={checkHex}>✓</Text>
          : merged
            ? liveDot(palette.wait, word)
            : state === 'merge' ? mergeMark() : state === 'wait' ? hand() : liveDot()
    const view = status ? stepsView(status.steps, { now, at: status.at, closed: block ? block.closed === true : t.done }) : undefined
    const queued = t.branche !== undefined ? heavyMarks.get(t.branche) : undefined
    const bar = cloud
      ? (() => {
          const steps = cloudRowSteps(rowOf(block as BrandTask))
          const drawn = stepsBarIcon(palette, steps.segments, { width: ROW_STEPS.bar, height: 4, waiting: cloud.state === 'red' || cloud.state === 'closed', merging: cloud.state === 'ready' || cloud.state === 'merged', finished: cloud.state === 'delivered' })
          return { source: drawn.source, width: drawn.width, height: drawn.height, alt: `étapes ${steps.count}` }
        })()
      : status && view
        ? (() => {
            const drawn = stepsBarIcon(palette, view.segments, { width: ROW_STEPS.bar, height: 4, waiting: state === 'wait', merging: state === 'merge' || merged, finished: block?.finished === true })
            return { source: drawn.source, width: drawn.width, height: drawn.height, alt: `étapes ${view.count}` }
          })()
        : undefined
    const since = sinceText(t, block)
    const archivable = block !== undefined && blockArchivable(block)
    const archiveId = `block-archive:${t.id ?? keyPart(t.key)}`
    return [
      // L'icône d'état collée au début de son mot (retour de BBR sur la v2) : les icônes en colonne, le mot à gauche.
      <Box key={`state:${t.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
        <Box width={ROW_STEPS.icon} flexShrink={0} flexDirection="row" justifyContent="center">
          {icon}
        </Box>
        {(blockFit.word || !Svg) &&
          pxColumn(`word-col:${t.key}`, 'colonne mot', blockWordPx, (
            <Text key={`word:${t.key}`} size="caption" color={ink} wrap="truncate-end">{word}</Text>
          ))}
      </Box>,
      // La jauge, ou la pastille de sa suite dans la file des tests lourds (#321), à la même place.
      // #561 : elle part avant le titre, après le mot ; la pastille qui prend sa place part avec elle.
      ...(blockFit.gauge || !Svg
        ? [
            <Box key={`gauge:${t.key}`} flexShrink={0} flexDirection="row" alignItems="center" justifyContent="flex-start" {...(Svg ? { width: pxCells(ROW_STEPS.bar) } : {})}>
              {queued ? queuePill(queued) : Svg && (bar ? <Svg source={bar.source} alt={bar.alt} width={bar.width} height={bar.height} /> : <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${ROW_STEPS.bar}" height="4"/>`} alt="espace" width={ROW_STEPS.bar} height={4} />)}
            </Box>,
          ]
        : []),
      // La durée au bord droit ; une livrée y met son archive (#468), qui n'a plus de durée à dire.
      pxColumn(
        `end:${t.key}`,
        'colonne durée',
        blockEndPx,
        archivable && block ? (
          Svg ? (
            <Box flexDirection="row" alignItems="center" flexShrink={0}>
              {strut(SIZE.strut.row)}
              <Svg source={archiveIcon(palette.text2, 16)} alt="Archiver la session" width={SIZE.icon.md} height={SIZE.icon.md} />
              {hit(archiveId, () => void archiveTaskRow($, block, now), 1)}
            </Box>
          ) : (
            <Button key={archiveId} plain dimColor label="Archiver" onPress={() => void archiveTaskRow($, block, now)} />
          )
        ) : since !== '' ? (
          // #468 (bande v2, BBR) : la durée à la couleur du mot de sa ligne, comme dans la bande.
          [
            <Box key={`clock:${t.key}`} flexShrink={0} flexDirection="row" alignItems="center">
              {Svg ? <Svg source={clockIcon(ink, 12)} alt="lancée depuis" width={12} height={12} /> : <Text size="caption" color={ink}>◷ </Text>}
            </Box>,
            Svg ? <Svg key={`clock-gap:${t.key}`} source={`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="1"/>`} alt="espace" width={4} height={1} /> : null,
            <Text key={`since:${t.key}`} size="caption" tabular color={ink} wrap="truncate-end">{since}</Text>,
          ]
        ) : null,
        'flex-end',
      ),
    ]
  }

  // Une tâche, toujours sur une ligne : carré d'axe, pastilles, titre tronqué, âge (#149, RM-847).
  // Une tâche faite : la coche, le titre et son axe à droite.
  const buildRow = (t: Task, chain?: ChainStep, tree?: TreeMark, block?: BrandTask, inLiveBlock = block !== undefined) => {
    countRowBuilt()
    const s = short(t)
    const days = age(t)
    const head = tree?.kind === 'head' ? tree : undefined
    const child = tree?.kind === 'child' ? tree : undefined
    const ghost = head?.ghost === true
    // Grise seulement dans les Done (#203) : une mère ouverte parmi les faites. Sous un filtre des ouvertes
    // (un jour, une personne…), la mère gardée pour ses filles est une ouverte : pleine encre, comme sans filtre (#296).
    const greyed = ghost && showDone
    // La case (#198 ; sélection, #316, maquette C) : le carré d'axe de toute ligne, ouverte ou faite,
    // dans toutes les vues, choisit sa tâche (fond bleu, filet bleu autour du carré) ; la barre de
    // sélection l'édite. La mère de l'arbre aussi, avec ses étapes : sa flèche, à part, la replie. Ni
    // une mère hors de l'arbre (sa flèche est dans son carré), ni une mère grise, ni une ligne du bloc de Maestro.
    // Une ligne du sursis de #556 (cochée, pas encore écrite) : sa case et son numéro ne répondent pas.
    const held = heldKeys.has(taskKey(t)) && !t.done
    const checkable = !ghost && block === undefined && !held && (!head || (tree !== undefined && !chain && Svg !== undefined))
    const chosen = checkable && pickedSet.has(taskKey(t))
    // Dans la question d'une coche (#355) : la case cerclée du vert de la coche, à la place du bleu de la sélection.
    const asked = checkable && askedSet.has(taskKey(t))
    const kids = head && t.id !== undefined ? allTasks.filter(k => k.parent === t.id && k.id !== t.id) : []
    // La case coche ou rouvre ; le numéro choisit, puis la case ajoute tant que la barre est ouverte (#355).
    const pick = () => void caseClick($, source, t, kids, 'case')
    const pickByNumber = () => void caseClick($, source, t, kids, 'number')
    // Une marque de 16 × 24 tient la hauteur de la ligne : ni cale ni coins arrondis par ligne de
    // tâche (sur une roadmap de 120 tâches dépliées, 870 dessins figeaient le panneau).
    // Une tâche d'une chaîne : le trait et son étape font partie de la marque, un seul dessin.
    // Une faite (#180, maquette C) : le carré de son axe, à pleine couleur, coché (`checkInk`) ; on le
    // reclique pour la rouvrir. Une mère faite garde sa flèche.
    // #468 : une ligne cloud ne se coche et ne se barre qu'une fois livrée, sa ligne close dans ROADMAP-fait ; fusionnée,
    // sa ligne encore ouverte, elle attend la suite de main et la publication.
    const cloudMerged = block?.cloud?.state === 'delivered'
    const checkedMark = (t.done || cloudMerged || held) && !head && Svg !== undefined
    // La case qui vient d'être cochée ou rouverte joue son mouvement (#182, maquette A), une fois, dans
    // le cadre interactif qui seul joue le SMIL ; ensuite, le dessin fixe.
    const moving = Svg !== undefined && !head && !ghost ? checkMoveOf($, taskKey(t), t.done || held, now) : undefined
    const markSource =
      moving !== undefined
        ? squareCheckMoveIcon(axisHex(t.axis), palette.checkInk, t.done || held, moving, palette.ok)
        : asked || chosen
          ? squareArmedRowIcon(axisHex(t.axis), asked ? palette.ok : palette.live, palette.checkInk, checkedMark)
          : checkedMark
            ? isAbandoned(t) && !head
              ? cancelRowIcon(palette.text3)
              : squareCheckRowIcon(axisHex(t.axis), palette.checkInk)
            : squareRowIcon(axisHex(t.axis))
    // L'arbre par axe (#168) : la mère porte sa flèche dans son carré, une fille son coude.
    // La vue de référence (#258, maquette A) : la flèche de la mère sort de son carré, grise, devant le # ;
    // une tâche seule garde sa place vide, une fille pose son carré sous le # de sa mère. Hors de l'arbre aussi
    // (#259 : recherche, bloc « En cours ») : la place vide, pour que les # s'alignent.
    // Dans l'arbre, la marque rapprochée (#265) : 24 px, une fille 45 ; hors de lui, 32 (#259).
    // Dans l'arbre, la mère et la tâche seule (#282) : la marque n'est que le carré (16 px) ; la flèche a son
    // dessin, centré dans la place qui va de la marque au #, dans un groupe sans écart (`grouped`).
    const grouped = tree !== undefined && !child && !chain && Svg !== undefined
    const markWidth = child ? TREE_CHILD_PX : grouped || inLiveBlock || onHome || asSubject ? MARK_SQUARE_PX : tree ? TREE_MARK_PX : 32 // #561 : au bloc, la case de la bande
    const drawn = head
      ? grouped
        ? asked || chosen
          ? squareArmedRowIcon(axisHex(t.axis), asked ? palette.ok : palette.live, palette.checkInk, false)
          : squareRowIcon(axisHex(t.axis))
        : treeMotherRowIcon(axisHex(t.axis), head.open, palette.text2)
      : child
        ? reachRowIcon(treeChildRowIcon(markSource, child.last, palette.border))
        : chain
          ? reachRowIcon(chainRowIcon(markSource, chain.pos, chain.step, palette.text3, palette.text2))
          : grouped
            ? markSource
            : treeAloneRowIcon(markSource, markWidth)
    const markAlt = `${isAbandoned(t) ? 'annulée' : t.done || held ? 'faite' : t.axis}${chosen ? ', choisie' : ''}${asked ? ', à confirmer' : ''}${chain ? `, étape ${chain.step}` : ''}${head ? (head.open ? ', replier' : ', déplier') : ''}`
    const checkKey = `check:${t.id ?? keyPart(t.key)}`
    const markFaded = greyed || (t.done && !checkedMark)
    const mark = Svg ? (
      <Svg source={markFaded ? fade(drawn, true) : drawn} alt={markAlt} width={markWidth} height={child || chain ? ROW_REACH_PX : 24} {...(moving !== undefined ? { isInteractive: true } : {})} />
    ) : head ? (
      <Text color={axisTheme(t.axis)}>{head.open ? '⌄' : '›'}</Text>
    ) : checkable ? (
      // Au terminal, sans dessin : le carré est le bouton lui-même.
      <Button key={checkKey} plain onPress={pick}>{chosen ? '▣' : '■'}</Button>
    ) : (
      <Text color={axisTheme(t.axis)}>■</Text>
    )
    // Sur le bureau, un bouton sans encre couvre le carré : un bouton ne porte pas de dessin, et une
    // zone de clic par ligne dépasserait ZONE_LIMIT (#180). Peint après le carré, il reçoit le clic.
    // Son survol tombe sur le carré (#282) : une Box en % de la marque, dont le centre est celui du carré
    // (après un trait de chaîne, après un coude), le centre ; un décalage en cellules glissait d'une app à
    // l'autre, et le bouton posé par la gauche débordait à droite.
    const ghostRing = squareGhostRingIcon(mixOver(palette.live, palette.clear, MIX.ring))
    const squareCenter = child ? MARK_SQUARE_CENTER.child : chain ? MARK_SQUARE_CENTER.chain : MARK_SQUARE_CENTER.mark
    if (checkable && Svg) ghostPressKeys.add(checkKey)
    if (Svg) ghostPressKeys.add(t.key)
    const squareHit = checkable && Svg ? (
      // L'anneau fantôme du survol (#351, maquette C) : cette Box est sa propre portée de survol (sa clé). Sans
      // filet : un filet `transparent` se peignait en blanc au bureau, haut comme la ligne (#364). L'anneau est
      // le dessin de la sélection en `live` pâle, dans une Box cachée que le survol montre, centrée sur le carré.
      // Vu au banc du bureau (#364) : un Svg à `alt` vide n'y est jamais dessiné, d'où son alt ; et une Box
      // absolue se peint au-dessus d'un frère qui ne l'est pas, d'où le bouton dans sa Box absolue, après l'anneau.
      <Box key={`ring:${t.id ?? keyPart(t.key)}`} position="absolute" top={0} bottom={0} left={0} width={squareHitWidth(squareCenter, markWidth)}>
        <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" justifyContent="center" alignItems="center" display="none" hover={{ display: 'flex' }}>
          <Svg source={ghostRing} alt="Anneau de survol" width={16} height={24} />
        </Box>
        <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" justifyContent="center" alignItems="center">
          <Button key={checkKey} plain onPress={pick}>
            {CHECK_OVERLAY}
          </Button>
        </Box>
      </Box>
    ) : null
    // Le repli d'une mère, sur sa marque : la zone de l'en-tête quand le dessin en a la place ; sans zone de
    // clic (un gros projet, #224), un bouton sans encre posé dessus, centré dans l'arbre (#282).
    const foldHit = (id: string, align: 'left' | 'center') =>
      !Svg ? null : headZones ? hit(`group:${id}`, toggleGroup(id), 1) : (
        <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" alignItems="center" justifyContent={align === 'center' ? 'center' : 'flex-start'}>
          <Button key={`group:${keyPart(id)}`} plain onPress={toggleGroup(id)}>
            {CHECK_OVERLAY}
          </Button>
        </Box>
      )
    // Une date tue sous sa tête (#265) ne laisse pas l'âge prendre sa place : le bout reste vide.
    const shownRow = parentRowTask(t, head?.open === true)
    const dueQuiet = !t.done && (bandQuiet(sectionOf.get(t), shownRow).due || dayQuiet(shownRow))
    const right = dueQuiet ? '' : doneRights.get(t) ?? (tree ? (t.done ? 'fait' : days === undefined ? '' : ageLabel(days)) : t.done ? axisShown(t.axis) : days === undefined ? '' : ageLabel(days))
    // Une tâche faite dont la session reste ouverte : y retourner, ou l'archiver, d'un clic.
    const kept = block === undefined && sessionRows.has(taskKey(t)) ? doneSessionOf(t) : undefined
    const inSession = isLive(t) || block !== undefined
    // La session de la tâche, ouverte ou faite : son numéro y mène ; dans le bloc, celle de Maestro.
    const blockEntry = block?.sessionId ? { sessionId: block.sessionId, startedAt: now, title: block.label } : undefined
    const rowSession = liveOf(t) ?? doneSessionOf(t) ?? (blockEntry ? { entry: blockEntry } : undefined)
    // La roue l'emporte sur le cadenas : une tâche en session n'attend plus sa prérequise.
    const blocker = inSession ? undefined : blockerFor(t)
    const locked = blocker !== undefined
    const pre = blocker?.pre
    // Un thème (#447) n'a rien à livrer seul : ni ▶ de routine ni « Reprendre » (#774), ses tasks se lancent une à une.
    const motherRow = head !== undefined || isMother(t, allTasks)
    const playable = !t.done && !held && !ghost && !inSession && !locked && !launched.includes(taskKey(t)) && !motherRow
    // #774 (lot B2, maquette 1) : une task à lots dont la session s'est arrêtée dit « arrêtée » en orange et, au bout de la ligne, « Reprendre » en bleu.
    const stopped = block === undefined && !inLiveBlock && !motherRow && !ghost && !t.done ? lotsStopped(t) : undefined
    const parts = rowParts(t, { tree: tree !== undefined, ghost, inSession, locked, open: head?.open === true, head: head !== undefined, ...(child?.parent ? { parent: child.parent } : {}) })
    // En session, la ligne tient dans la largeur (#177, #248 de Splitmybill) : une pastille qui ne laisse
    // pas sa place au titre part, avant que la colonne de session ne soit poussée hors du panneau. Ses
    // pastilles sont la Feedback et les clés (sans `listPills`), dans cet ordre. Le retrait compte les
    // marges du panneau, du cadre du bloc et de la ligne.
    // Dans l'arbre aussi (#258, la ligne la plus chargée de la vue de référence) : sa marque, son # serré,
    // la jauge de la mère (à droite, à la place de l'échéance), le département et l'échéance comptent dans ce qui ne rétrécit pas.
    const gaugeCells = head && head.block.total > 0 ? pxCells(34) + 1 + pxCells(7.3 * `${head.block.done}/${head.block.total}`.length) + 1 : 0
    // Sans code, une attente dit au bout de sa ligne qui et depuis quand, à la place de l'échéance (RM-834).
    const waits = unnumbered && !t.done ? waitEnd(t, today, me) : undefined
    const dueCells = waits
      ? Math.max(AGE_CELLS, pxCells(6.5 * [...`${waits.who}${waits.since ? ` · ${waits.since}` : ''}`].length))
      : parts.due ? Math.max(AGE_CELLS, pxCells(6.5 * [...parts.due.text].length + (parts.due.kind === 'late' ? LATE_DOT_PX + 4 : 0))) : AGE_CELLS
    // Jamais dans « En cours » (#177) : le bloc de Maestro ou le filtre ; le carré d'axe suffit.
    // La priorité (#300, maquette D1) : le drapeau blanc dans son carré rouge, juste devant le titre, le
    // réglage « Priorités » allumé, sur une ouverte ; il compte dans ce qui ne rétrécit pas.
    const prioritized = settings.priorities && !t.done && isPriority(t)
    const priorityCells = prioritized && Svg ? pxCells(PRIORITY_PX.row) + 1 : 0
    const department = ghost ? undefined : axisPillText(t, { enabled: settings.axisPill, axisFilter: axis, live: block !== undefined || attend === 'live', groupedByAxis: tree !== undefined && !rangerPar && by === 'subject', clesVisibles })
    // Le département ne part pas : il compte dans ce qui ne rétrécit pas (#259, la recherche le montre).
    const departmentCells = department !== undefined && Svg ? pxCells(pillIcon({ text: department, bg: palette.sel, fg: palette.text2, weight: 600 }).width) + 1 : 0
    // Hors de l'arbre (#259), la même ligne : la marque de 32 px et le # serré, en session comme hors session.
    const shownTags =
      !inSession && Svg
        ? parts.tags.slice(
            0,
            fitRowPills({
              columns: (e.props as { bodyColumns?: number }).bodyColumns ?? UNKNOWN_COLUMNS,
              inset: 4,
              steps: (head ? Math.max(AGE_CELLS, gaugeCells) : dueCells) + departmentCells + priorityCells,
              ...(stopped || (playable && routineDue(t, today)) ? {} : { act: 0 }),
              pills: parts.tags.map(spec => pxCells(pillIcon(spec).width)),
              mark: grouped ? 0 : markWidth,
              number: grouped ? treeNumCells + TREE_LEAD_CELLS : treeNumCells,
            }).kept,
          )
        : inSession && Svg
        ? parts.tags.slice(
            0,
            fitRowPills({
              columns: (e.props as { bodyColumns?: number }).bodyColumns ?? UNKNOWN_COLUMNS,
              inset: 6,
              steps: (inLiveBlock ? ROW_STEPS.icon + (blockFit.word ? 1 + blockWordCells : 0) + (blockFit.gauge ? pxCells(ROW_STEPS.bar) + 1 : 0) + blockEndCells + 3 : stepsColumns) + priorityCells,
              ...(inLiveBlock || stopped ? {} : { act: 0 }),
              pills: parts.tags.map(spec => pxCells(pillIcon(spec).width)),
              mark: grouped ? 0 : markWidth,
              number: grouped ? treeNumCells + TREE_LEAD_CELLS : treeNumCells,
            }).kept,
          )
        : parts.tags
    const pills = shownTags.map(spec => drawnPill(spec))
    const due = parts.due && !t.done ? dueMark(`dl:${t.key}`, parts.due) : null
    // L'avancement de la mère (#163) : sa barre et ses filles faites sur leur total, calés à droite, à la place
    // de l'échéance que #552 lui a retirée (suite de #552, choix de BBR du 2026-11-13 ; #258 la posait juste
    // après le titre). Le titre gagne la place libérée.
    // Une mère des seules annulées (vue Annulées) se lirait 0/0 : sans jauge.
    const gauge = head && head.block.total > 0 ? (
      <Box key={`gauge:${t.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
        {Svg ? <Svg source={progressIcon(head.block.done, head.block.total, palette.ok, palette.sel)} alt={`${head.block.done}/${head.block.total}`} width={34} height={SIZE.bar} /> : null}
        <Text size="caption" tabular color={palette.text2}>{`${head.block.done}/${head.block.total}`}</Text>
      </Box>
    ) : null
    // Le bout de la ligne n'appelle qu'un geste attendu, montré sans survol : « Reprendre » d'une task à lots arrêtée
    // (#774), ou le ▶ bleu d'une routine due (#280, maquette A). Le ▶ des autres lignes est parti (RM-599, demande de
    // BBR) : « Lancer » est dans la fiche. Sa Box n'a pas de clé : elle ferait d'elle sa propre portée de survol.
    const playPlace = inLiveBlock ? null : stopped ? (
      launched.includes(taskKey(t)) ? null : (
        // « Reprendre » a la taille de son mot, pour cette ligne seulement : un bouton de l'app, sans zone de clic.
        <Button key={`resume:${t.key}`} plain onPress={() => void resumeLotsTask($, source, t, s.titre, liveOf(t)?.entry, stopped.letter)}>
          <Text color={palette.live}>Reprendre</Text>
        </Button>
      )
    ) : playable && routineDue(t, today) ? (
      <Box width={3} flexShrink={0} flexDirection="row" justifyContent="center">
        <Button key={`play:${t.key}`} plain dimColor onPress={() => void launchRoutine($, source, t, s.titre)}>
          <Text color={palette.live}>▶</Text>
        </Button>
      </Box>
    ) : null
    // #583 : le numéro d'une ligne cloud du bloc ouvre sa conversation quand son lien est connu.
    const cloudLink = rowSession === undefined && block?.cloud ? cloudSessionLinkOf(block) : undefined
    // Sans code, l'accueil parle de sujets : le numéro reste dans la liste et sur la fiche (RM-847, maquette finale).
    // Le trait d'une fille ou d'une chaîne dépasse la ligne de 2 px : sa Box garde les 24 px.
    const markBox = (child || chain) && Svg ? ({ height: ROW_MARK_LINES, flexDirection: 'row', alignItems: 'center' } as const) : {}
    const number = t.id && !unnumbered ? taskNumber(t.id, rowSession ? () => void openSession($, rowSession.entry) : cloudLink ? () => void openHttpsUrl($, cloudLink).catch(() => undefined) : undefined, t.done || cloudMerged || held, grouped && !head ? 'grow' : undefined, checkable ? { press: pickByNumber, chosen } : undefined, t.prefix) : undefined
    return (
      <Box
        key={`hit:${t.key}`}
        {...edge}
        {...(Svg ? { marginBottom: ROW_GAP } : {})}
        flexDirection="row"
        alignItems="center"
        gap={SPACE.row}
        paddingX={SPACE.indent}
        {...(chosen ? { backgroundColor: palette.liveTint } : { hover: { backgroundColor: palette.hover } })}
      >
        {/* Une tâche d'une chaîne, au terminal : le trait en glyphe et son étape (1 pour la tête). */}
        {(chain || child) && !Svg && (
          <Box key={`c:${t.key}`} flexDirection="row" alignItems="center" flexShrink={0}>
            <Text color={palette.text3}>{child ? (child.last ? '└' : '├') : chain?.pos === 'first' ? '┌' : chain?.pos === 'last' ? '└' : '├'}</Text>
            {chain && <Text size="caption" tabular color={palette.text2}>{String(chain.step)}</Text>}
          </Box>
        )}
        {/* La mère (#168) : sa flèche suit son carré (#258) ; la marque la replie, par la zone de
            l'en-tête quand le dessin en a la place, sinon par un bouton en glyphe. */}
        {head && !Svg && !head.empty ? (
          <Button key={`group:${keyPart(head.id)}`} plain dimColor onPress={toggleGroup(head.id)}>
            {head.open ? '⌄' : '›'}
          </Button>
        ) : grouped ? (
          // Dans l'arbre (#282) : le carré, la place de la flèche, puis le # calé à droite, sans écart entre eux.
          // La place grandit jusqu'à la colonne du # : la flèche y est centrée, au milieu du carré et du # le
          // plus large, quelle que soit la largeur d'une cellule ; une tâche seule la garde vide. Le # d'une mère
          // tient la colonne entière (`treeNumCells`), calé à droite : à sa seule largeur, la place de la flèche
          // changeait avec ses chiffres et #9 sortait à droite de #52 (#618). La mère se replie par le carré et
          // la flèche.
          // Une tâche seule : sa marque, puis son # qui prend la place qui reste, calé à droite (une Box de
          // moins par ligne : le poids d'un dessin est borné).
          <Box flexDirection="row" alignItems="center" flexShrink={0} width={treeNumCells + TREE_LEAD_CELLS}>
            {head ? (
              <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1}>
                {/* Le carré de la mère la choisit avec ses étapes (#316) ; la flèche, à côté, la replie. */}
                <Box flexShrink={0} {...markBox}>
                  {mark}
                  {squareHit}
                </Box>
                <Box flexDirection="row" alignItems="center" flexGrow={1} justifyContent="center">
                  {/* Rien à déplier (RM-867) : pas de flèche qui ouvrirait sur rien. */}
                  {!head.empty && <Svg source={fade(treeFoldIcon(head.open, palette.text2), markFaded)} alt={head.open ? 'Replier' : 'Déplier'} width={TREE_FOLD_PX} height={24} />}
                  {!head.empty && foldHit(head.id, 'center')}
                </Box>
              </Box>
            ) : (
              <Box flexShrink={0} {...markBox}>
                {mark}
                {squareHit}
              </Box>
            )}
            {number}
          </Box>
        ) : (
          <Box flexShrink={0} {...markBox}>
            {mark}
            {head && !head.empty && foldHit(head.id, 'left')}
            {squareHit}
          </Box>
        )}
        {/* Le titre suit le numéro (#203, maquette C des étiquettes) : plus de colonne réservée devant
            lui ; les tags viennent à droite du titre, l'échéance au bout, en texte, à la place de l'âge. */}
        {/* #440 (maquette B6) : au bloc « En cours », où tourne la session, en gris, devant son numéro. */}
        {inLiveBlock && Svg && (
          <Box key={`place:${t.key}`} flexShrink={0} flexDirection="row" alignItems="center">
            <Svg source={block?.cloud ? cloudIcon(palette.text3, 14, 'Dans le cloud') : computerIcon(palette.text3, 14, 'En local')} alt={block?.cloud ? 'Dans le cloud' : 'En local'} width={SIZE.icon.sm} height={SIZE.icon.sm} />
          </Box>
        )}
        {!grouped && number}
        {/* #468 : en très étroit, le titre du bloc part avant la durée ; sa place reste, vide, et le numéro ouvre la session. */}
        {inLiveBlock && Svg && !blockFit.title ? <Box key={`lead:${t.key}`} flexGrow={1} flexShrink={1} minWidth={0} /> : (
        <Box key={`lead:${t.key}`} flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
          {prioritized &&
            (Svg ? (
              <Box key={`prio:${t.key}`} flexShrink={0} paddingRight={SPACE.row}>
                <Svg source={priorityIcon(true, palette, PRIORITY_PX.row)} alt="Prioritaire" width={PRIORITY_PX.row} height={PRIORITY_PX.row} />
              </Box>
            ) : (
              <Text key={`prio:${t.key}`} color={palette.lateOn}>{'⚑ '}</Text>
            ))}
          {/* Sur le bureau (#224, maquette C de #212), le titre est un texte : la mère au poids d'une tâche seule (#447), une faite grise
              et barrée (#198), un titre provisoire estompé ; un bouton natif imposerait son encre, sa
              graisse et sa marge. Sa zone, à la taille du titre, ouvre la fiche et le passe au bleu sous la souris
              (`textZone`, RM-599). Au terminal, le bouton. */}
          {/* Une ligne cloud aussi (#435, demande de BBR) : le titre ouvre la fiche, qui porte le lien de la PR. */}
          {Svg ? (
            textZone(
              t.key,
              zoneLabel(s.titre),
              <Text wrap="truncate-end" hover={{ color: palette.liveOn }} {...(t.done || cloudMerged || held ? { strikethrough: true, color: palette.text3 } : greyed || !titled(t) ? { color: palette.text2 } : {})}>
                {s.titre}
              </Text>,
              select(selectionOf(t)),
            )
          ) : (
            <Button key={t.key} plain dimColor={greyed || (!t.done && !titled(t))} onPress={select(selectionOf(t))}>
              <Text wrap="truncate-end" {...(t.done || held ? { strikethrough: true, color: palette.text3 } : {})}>{s.titre}</Text>
            </Button>
          )}
        </Box>
        )}
        {pills.length > 0 && (
          <Box key={`tags:${t.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
            {pills}
          </Box>
        )}
        {/* Le département (#156, maquette A) : l'axe en pastille, à droite du titre, avant l'âge ; un réglage. */}
        {department !== undefined && (
          <Box key={`axis:${t.key}`} flexShrink={0}>
            {drawnPill({ text: department, bg: palette.sel, fg: palette.text2, weight: 600 })}
          </Box>
        )}
        {/* En session : la roue ou la main qui t'attend, la barre et le compte (#143, #145), chez Maestro
            aussi, dans son bloc « En cours », sans arbre (#160). */}
        {(inSession || locked) && due}
        {inSession && !stopped && (inLiveBlock ? blockColumns(t, block) : sessionColumn(t, block))}
        {stopped && (
          <Box key={`stopped:${t.key}`} flexShrink={0} flexDirection="row" alignItems="center">
            <Text size="caption" color={palette.blockOn}>arrêtée</Text>
          </Box>
        )}
        {/* Le cadenas dit ce qu'il attend (#125) : « après » et le numéro de sa prérequise, ou « parent après » celui qu'attend son parent. */}
        {locked && pre && (
          <Box key={`lock:${t.key}`} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
            {lock(blocker?.parent ? `Bloquée : son thème attend ${short(pre).titre}, pas encore faite` : `Bloquée : ${short(pre).titre} n'est pas encore faite`)}
            <Text size="caption" color={palette.text2} wrap="end">{`${blocker?.parent ? 'parent ' : ''}après ${unnumbered ? clip(themeName(pre), 24) : pre.id ? taskLabel(pre.id, pre.prefix) : short(pre).titre}`}</Text>
          </Box>
        )}
        {kept && (
          <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
            <Box key={`so:${t.key}`} flexDirection="row" alignItems="center" flexShrink={0}>
              {strut(SIZE.strut.row)}
              {Svg && <Svg source={externalIcon(palette.text2, 16)} alt="Ouvrir la session" width={SIZE.icon.md} height={SIZE.icon.md} />}
              {hit(`row-open:${taskKey(t)}`, () => void openSession($, kept.entry), 1)}
            </Box>
            <Box key={`sa:${t.key}`} flexDirection="row" alignItems="center" flexShrink={0}>
              {strut(SIZE.strut.row)}
              {Svg && <Svg source={archiveIcon(palette.text2, 16)} alt="Archiver la session" width={SIZE.icon.md} height={SIZE.icon.md} />}
              {hit(`row-archive:${taskKey(t)}`, () => void archiveSession($, kept.key, kept.entry), 1)}
            </Box>
          </Box>
        )}
        {playPlace}
        {/* L'âge, à sa colonne calée à droite (#198) : les départements restent alignés. Une échéance
            prend sa place, en gris (RM-847), au bord droit du panneau, sous le compte de la section. */}
        {/* Une mère y met sa jauge (suite de #552, #258) : calée à droite, alignée sur les échéances de ses filles. */}
        {!kept && !inSession && !locked && (
          <Box key={`age:${t.key}`} minWidth={AGE_CELLS} flexShrink={0} flexDirection="row" justifyContent="flex-end">
            {gauge ?? (waits ? (
              <Box flexDirection="row" alignItems="center">
                <Text size="caption" color={palette.waitOn} wrap="end">{waits.who}</Text>
                {waits.since !== undefined && <Text size="caption" tabular color={palette.text2} wrap="end">{` · ${waits.since}`}</Text>}
              </Box>
            ) : due ?? (!head && right !== '' && (
              <Text size="caption" tabular color={t.done ? palette.text3 : palette.text2} wrap="end">
                {right}
              </Text>
            )))}
          </Box>
        )}
        {/* Une mère en session, tenue ou bloquée n'a pas de colonne de l'âge : sa jauge garde sa place à droite. */}
        {(kept || inSession || locked) && gauge && (
          <Box key={`age:${t.key}`} minWidth={AGE_CELLS} flexShrink={0} flexDirection="row" justifyContent="flex-end">
            {gauge}
          </Box>
        )}
        {/* #635 : une close non vérifiée porte un petit rond orange au bout de sa ligne. */}
        {t.done && t.verifie === 'non' && Svg && (
          <Box key={`unverified:${t.key}`} flexShrink={0}>
            <Svg source={ringIcon(palette.block, SIZE.icon.sm)} alt="non vérifiée" width={SIZE.icon.sm} height={SIZE.icon.sm} />
          </Box>
        )}
      </Box>
    )
  }
  // Une ligne bâtie ressert au même dessin refait plus léger (RM-847) : le moteur fait payer chaque élément, une
  // trentaine par ligne. Sa marque dit tout ce qui peut changer d'un passage à l'autre ; les zones de clic qu'elle a
  // prises doivent se répondre pareil, sinon elle se rebâtit. Le bloc « En session » n'est pas refait.
  const builtRows = new Map<Task, { mark: string; asks: [id: string, first: boolean][]; line: RenderElement }[]>()
  const row = (t: Task, chain?: ChainStep, tree?: TreeMark, block?: BrandTask, inLiveBlock = block !== undefined): RenderElement => {
    if (inLiveBlock) return buildRow(t, chain, tree, block, inLiveBlock)
    const mark = [
      chain?.pos, chain?.step, tree?.kind, sectionOf.get(t), t.id !== undefined && numberZones.has(t.id),
      // Seule une tête a sa zone de repli (`foldHit`).
      ...(tree?.kind === 'head' ? [headZones, tree.id, tree.open, tree.ghost, tree.empty] : tree?.kind === 'child' ? [tree.last, tree.parent && taskKey(tree.parent)] : []),
    ].join('|')
    const kept = builtRows.get(t)?.find(b => b.mark === mark && b.asks.every(([id, first]) => drawnZones.has(id) !== first))
    if (kept) {
      for (const [id] of kept.asks) drawnZones.add(id)
      return kept.line
    }
    const asks: typeof zoneAsks = []
    zoneAsks = asks
    const line = buildRow(t, chain, tree)
    // Ce que demande la suite, la tête d'après d'abord, n'est plus à cette ligne.
    zoneAsks = []
    builtRows.set(t, [...(builtRows.get(t) ?? []), { mark, asks, line }])
    return line
  }

  // La barre de sélection (#316, maquette C ; calendrier C1 avec « Répéter », choix de Bertrand du
  // 2026-11-04 ; bandeau 2 de #355, choix du 2026-11-06) : « N choisies · K sujets », « ✎ Éditer » seul bouton
  // plein, « Annuler » qui vide la sélection ; plus de « Faites » : la case d'une choisie coche le lot, après
  // la question. Éditée, Date ▾ et Statut ▾ ; une date s'écrit aussitôt, « Faite » passe par la question.
  // Ses boutons sont ceux de l'app : aucune zone de clic de plus (ZONE_LIMIT).
  const batchBar = () => {
    const n = picked.length
    const subjects = new Set(allTasks.filter(t => pickedSet.has(taskKey(t))).map(t => t.axis)).size
    const editing = (view.batchMenu ?? '') !== ''
    const dateOpen = view.batchMenu === 'date'
    const run = (change: BatchChange, what: string) => () => void applyBatch($, source, change, what)
    const say = `choisie${n > 1 ? 's' : ''}${editing ? '' : ` · ${subjects} sujet${subjects > 1 ? 's' : ''}`}`
    const count = Svg ? pillIcon({ text: String(n), bg: palette.onLive, fg: palette.live, height: SIZE.pill.row }) : undefined
    const clear = () => void clearPick($)
    if (Svg) ghostPressKeys.add('batch-clear')
    return (
      <Box key="batch" flexDirection="column" gap={SPACE.tight}>
        <Box key="batch-bar" flexDirection="row" alignItems="center" gap={SPACE.row} {...band} backgroundColor={Svg ? palette.live : palette.liveTint}>
          <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexGrow={1} flexShrink={1} minWidth={0}>
            {count && <Box flexShrink={0}><Svg source={count.source} alt={String(n)} width={count.width} height={count.height} /></Box>}
            <Text weight="semibold" color={Svg ? palette.onLive : palette.text} wrap="truncate-end">{Svg ? say : `${n} ${say}`}</Text>
          </Box>
          {editing ? (
            // Les menus de l'app gardent leur encre, illisible sur le bleu : un fond de la couleur du panneau les porte.
            <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0} {...(Svg ? { ...edge, backgroundColor: palette.onLive } : {})}>
              <Button key="batch-date" {...(dateOpen ? { variant: 'primary' as const } : {})} label="Date ▾" onPress={() => void setView($, () => ({ batchMenu: dateOpen ? 'edit' : 'date' }))} />
              {Select ? (
                <Select
                  key="batch-status"
                  label="Statut"
                  options={[{ value: 'Faite' }, { value: 'Ouverte' }]}
                  onSelect={(v: string) => (v === 'Ouverte' ? run({ status: 'open' }, 'rouvertes')() : void askDone($, withOpenKids(allTasks, picked)))}
                />
              ) : (
                <Button key="batch-status" label="Rouvrir" onPress={run({ status: 'open' }, 'rouvertes')} />
              )}
            </Box>
          ) : (
            <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
              <Button key="batch-edit" variant="primary" label="✎ Éditer" onPress={() => void setView($, () => ({ batchMenu: 'edit', batchNote: '' }))} />
            </Box>
          )}
          {Svg ? (
            // Un bouton de l'app ne prend pas de couleur : le mot sur le bleu, et sa zone par-dessus.
            <Box key="zone:batch-clear" {...edge} flexShrink={0} paddingX={SPACE.indent} paddingY="xs" overflow="hidden" hover={{ backgroundColor: veil(palette.onLive, 0.14) }}>
              <Text color={palette.onLive}>Annuler</Text>
              <Box position="absolute" top={0} bottom={0} left={0} width={ZONE_VEIL_CELLS}>
                <Button key="batch-clear" plain label={zoneLabel('Annuler')} onPress={clear} />
              </Box>
              {rowCover('batch-clear', clear, 2)}
            </Box>
          ) : (
            <Button key="batch-clear" plain dimColor label="Annuler" onPress={clear} />
          )}
        </Box>
        {dateOpen && batchCalendar(run)}
      </Box>
    )
  }

  // La question d'une coche (#355, bandeau 2 choisi par Bertrand le 2026-11-06) : en haut, à la place de la
  // barre de sélection ou de la ligne de la liste, sur la teinte des faites ; « Annuler » en lien, « ✓ Faites »
  // en pastille `ok` couverte d'un bouton sans encre (un bouton de l'app ne prend pas de couleur).
  const confirmBar = () => {
    const n = asking.length
    const one = n === 1 ? allTasks.find(t => taskKey(t) === asking[0]) : undefined
    // #596 : une mère et ses filles se disent d'un trait, et ce que la mère ferme sans qu'on l'ait demandé se nomme.
    const family = batchFamily(allTasks, asking)
    const held = heldKids(allTasks, asking, me)
    const question = family ? `${familySay(family.mother, family.kids)} ?` : one ? `${one.id ? taskLabel(one.id, one.prefix) : `« ${clip(one.label, 30)} »`} faite ?` : `${n} tasks faites ?`
    const okLabel = n === 1 ? '✓ Faite' : '✓ Faites'
    // #556 : rien ne s'écrit avant la fin du sursis de 10 s, que « Annuler » de l'encart coupe.
    const ok = () => void startUndo($, source, asking, 'lot')
    const pill = Svg ? pillIcon({ text: okLabel, bg: palette.ok, fg: palette.onAxis, height: SIZE.pill.detail }) : undefined
    if (pill) ghostPressKeys.add('confirm-ok')
    return (
      <Box key="confirm" flexDirection="column">
        <Box key="confirm-bar" flexDirection="row" alignItems="center" gap={SPACE.row} {...band} backgroundColor={palette.doneTint}>
          <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="semibold" color={palette.text} wrap="truncate-end">{question}</Text>
          </Box>
          <Button key="confirm-cancel" plain dimColor label="Annuler" onPress={() => void setView($, () => ({ confirmDone: [] }))} />
          {pill ? (
            <Box flexShrink={0}>
              <Svg source={pill.source} alt={okLabel} width={pill.width} height={pill.height} />
              <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" justifyContent="center" alignItems="center">
                <Button key="confirm-ok" plain onPress={ok}>
                  {CHECK_OVERLAY.repeat(3)}
                </Button>
              </Box>
            </Box>
          ) : (
            <Button key="confirm-ok" variant="primary" label={okLabel} onPress={ok} />
          )}
        </Box>
        {held.length > 0 && (
          <Box key="confirm-held" paddingX={SPACE.indent}>
            <Text size="caption" color={palette.lateOn} wrap="wrap">{heldKidsSay(held, family?.mother)}</Text>
          </Box>
        )}
      </Box>
    )
  }

  // L'encart du sursis (#556, maquette A corrigée, choix du 2026-11-12) : à la place de la ligne de la liste, sur la
  // teinte des faites, derrière une question posée entre-temps et devant la barre de sélection ; « Annuler »
  // (un bouton de l'app) rend les lignes et la sélection, et le compteur « 8 s » le précède (#596).
  const undoBar = () => {
    const undo = undoNow as DoneUndo
    const left = Math.max(0, undo.until - now)
    return (
      <Box key="undo-bar" flexDirection="column" {...band} backgroundColor={palette.doneTint}>
        <Box key="undo-line" flexDirection="row" alignItems="center" gap={SPACE.row}>
          <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="semibold" color={palette.text} wrap="truncate-end">{undoSay(undo, allTasks)}</Text>
          </Box>
          {Svg && (
            <Box flexShrink={0}>
              <Svg source={undoCountIcon(palette.text2, left)} alt="Secondes restantes pour annuler" width={28} height={16} isInteractive />
            </Box>
          )}
          <Button key="undo-cancel" label="Annuler" onPress={() => void cancelUndo($)} />
        </Box>
      </Box>
    )
  }

  // L'encart du sursis, sans compteur : la session a fermé la task, email parti (RM-873).
  const sentBar = () => {
    const closed = sentNow as NonNullable<typeof sentNow>
    return (
      <Box key="sent-bar" flexDirection="column" {...band} backgroundColor={palette.doneTint}>
        <Box key="sent-line" flexDirection="row" alignItems="center" gap={SPACE.row}>
          <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="semibold" color={palette.text} wrap="truncate-end">{sentClosedSay({ ...closed, prefix: source.prefix })}</Text>
          </Box>
          <Button key="sent-cancel" label="Annuler" onPress={() => void cancelSentClose($, source)} />
        </Box>
      </Box>
    )
  }

  // L'encart de Date ▾ (#316, maquette C1) : les raccourcis, le mois (aujourd'hui cerclé, un point sous
  // les jours où une choisie est due, les jours passés en texte), puis « Répéter ». Une case est un
  // dessin couvert d'un bouton sans encre : pas de zone de clic.
  const batchCalendar = (run: (change: BatchChange, what: string) => () => void) => {
    const month = view.batchMonth && /^\d{4}-\d{2}$/.test(view.batchMonth) ? view.batchMonth : today.slice(0, 7)
    const quick = batchDays(today)
    const dues = new Set(allTasks.filter(t => pickedSet.has(taskKey(t)) && !t.done && t.due).map(t => t.due as string))
    const grid = monthGrid(month)
    const weeks = Array.from({ length: grid.length / 7 }, (_, i) => grid.slice(i * 7, i * 7 + 7))
    const [y, m] = month.split('-').map(Number) as [number, number]
    const monthName = `${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1]} ${y}`
    const setDay = (day: string) => run({ due: day }, batchDueWord(day))
    const toMonth = (k: number) => () => void setView($, () => ({ batchMonth: shiftMonth(month, k) }))
    const cell = (day: string, inMonth: boolean, col: number) => {
      const n = Number(day.slice(8))
      const past = day < today
      const ink = past || !inMonth ? palette.text3 : col >= 5 ? palette.text2 : palette.text
      const key = `batch-day:${day}`
      return (
        <Box key={`cell:${day}`} width="14%" flexDirection="row" justifyContent="center" alignItems="center">
          {Svg ? (
            <Svg
              source={calendarDayIcon({ day: n, ink, ...(day === today ? { ring: palette.text2, bold: true } : {}), ...(dues.has(day) ? { dot: palette.blockOn } : {}) })}
              alt={day}
              width={DAY_CELL_PX.width}
              height={DAY_CELL_PX.height}
            />
          ) : past ? (
            <Text size="caption" color={palette.text3}>{String(n)}</Text>
          ) : null}
          {!past &&
            (Svg ? (
              <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" justifyContent="center" alignItems="center">
                <Button key={key} plain onPress={setDay(day)}>
                  {CHECK_OVERLAY}
                </Button>
              </Box>
            ) : (
              <Button key={key} plain label={String(n)} onPress={setDay(day)} />
            ))}
        </Box>
      )
    }
    const recur = (value: 'none' | 'jour' | 'semaine' | 'mois', label: string) => (
      <Button key={`batch-recur:${value}`} label={label} onPress={run({ tous: value === 'none' ? '' : value }, value === 'none' ? 'sans récurrence' : `récurrence : ${label.toLowerCase()}`)} />
    )
    return (
      <Box key="batch-cal" {...edge} flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent} paddingY="sm" backgroundColor={palette.note}>
        <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap">
          <Button key={`batch-day:${quick.today}`} label="Aujourd’hui" onPress={setDay(quick.today)} />
          <Button key={`batch-day:${quick.tomorrow}`} label="Demain" onPress={setDay(quick.tomorrow)} />
          <Button key={`batch-day:${quick.monday}`} label="Lundi prochain" onPress={setDay(quick.monday)} />
          <Box flexGrow={1} />
          <Button key="batch-day:none" plain dimColor label="Sans date" onPress={setDay('')} />
        </Box>
        <Box flexDirection="row" alignItems="center" justifyContent="space-between">
          <Button key="batch-month:-1" plain dimColor label="‹" onPress={toMonth(-1)} />
          <Text weight="semibold">{monthName}</Text>
          <Button key="batch-month:+1" plain dimColor label="›" onPress={toMonth(1)} />
        </Box>
        <Box flexDirection="row">
          {['lu', 'ma', 'me', 'je', 've', 'sa', 'di'].map(d => (
            <Box key={`wd:${d}`} width="14%" flexDirection="row" justifyContent="center">
              <Text size="caption" color={palette.text3}>{d}</Text>
            </Box>
          ))}
        </Box>
        {weeks.map(week => (
          <Box key={`week:${week[0]?.day ?? ''}`} flexDirection="row">
            {week.map((c, i) => cell(c.day, c.inMonth, i))}
          </Box>
        ))}
        <Text size="caption" color={palette.text2}>↻ Répéter</Text>
        <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap">
          {recur('none', 'Jamais')}
          {recur('jour', 'Chaque jour')}
          {recur('semaine', 'Chaque semaine')}
          {recur('mois', 'Chaque mois')}
        </Box>
      </Box>
    )
  }

  // Une section repliable : chevron, nom, et à droite le compte (et le disque rouge d'« En retard »).
  // `shownRows` : les lignes que le budget du dessin lui laisse ; au-delà, « Voir les N autres ».
  // `id` tient l'état de la section (dépliée, repliée, « Voir les N autres ») ; `name` est son libellé.
  // Le lien au bas de ce qui est coupé : une mère ouverte, une section, ou, au haut d'une section qui a glissé, le retour.
  const moreRow = (id: string, label: string, run: () => void, back = false) => (
    <Box key={`${back ? 'back' : 'more'}-row:${id}`} flexDirection="row" paddingX={SPACE.indent} paddingLeft={SPACE.nest}>
      <Button key={`${back ? 'back' : 'more'}:${keyPart(id)}`} plain dimColor label={label} onPress={run} />
    </Box>
  )
  // Chaque clic compte : le premier prend le plafond du dessin, les suivants font glisser la section (`bandWindow`).
  const bandLink = (link: { band: string; back: boolean; label: string }) =>
    moreRow(link.band, link.label, () => void setView($, v => ({ moreGroups: link.back ? v.moreGroups.filter(m => m !== link.band) : [...v.moreGroups, link.band] })), link.back)
  // Les tasks d'un thème faites avant aujourd'hui (RM-867, BBR) : une seule ligne qui les compte ; son clic les déplie sur
  // place, un second les replie. Son état tient dans `moreGroups`, comme « Voir les N autres ».
  const beforeKey = (id: string) => `faites:${id}`
  const beforeOpen = (id: string) => moreGroups.includes(beforeKey(id))
  const beforeRow = (id: string, n: number) =>
    moreRow(beforeKey(id), doneBeforeLabel(n, beforeOpen(id)), () => void setView($, v => ({ moreGroups: toggleIn(v.moreGroups, beforeKey(id)) })))
  const showMore = (id: string) => () => void setView($, v => ({ moreGroups: v.moreGroups.includes(id) ? v.moreGroups : [...v.moreGroups, id] }))
  const section = (id: string, name: string, tasks: Task[], shownRows: number, lead?: RenderElement, mark?: RenderElement, block?: TreeBlock, bare = false, focus?: Task, from = 0, before: readonly Task[] = []) => {
    const isOpen = bare || isOpenGroup(id)
    const rest = tasks.length - shownRows
    // Une suite de tâches seules d'une section d'axe (#168) : sans en-tête, toujours dépliée. Son lien est celui de sa section.
    if (bare)
      return (
        <Box key={`section:${id}`} flexDirection="column">
          {/* À l'accueil, une ligne simple : ni place de flèche, ni arbre à dire. */}
          {before.length > 0 && beforeRow(id, before.length)}
          {tasks.slice(from, from + shownRows).map(t => row(t, undefined, onHome || asSubject ? undefined : { kind: 'alone' }))}
          {before.length > 0 && rest > 0 && moreRow(id, moreLabel(rest, shownRows === 0), showMore(id))}
        </Box>
      )
    // Un bloc de l'arbre (#163 ; #168, maquettes de Bertrand) : la mère en tête, une seule fois, au
    // niveau des tâches seules, sa flèche dans son carré et son avancement (« Tout clore » passe par
    // sa fiche, #198) ; ses filles, ouvertes et faites, par rang, un cran à droite, reliées par leur coude.
    if (block?.head) {
      const mother = block.head
      const shown = tasks.slice(0, shownRows)
      const childRow = (t: Task, i: number) => row(t, undefined, { kind: 'child', last: i === shown.length - 1 && rest <= 0, parent: mother })
      // La ligne qui compte les faites d'avant se tient au-dessus d'elles, dépliées ou non.
      const beforeAt = beforeOpen(id) ? tasks.length - before.length : tasks.length
      // Par jour, la mère repliée garde sous elle son étape du jour (#189, maquette B) ; « + N étapes »,
      // ses autres étapes ouvertes, la déplie.
      const others = focus ? block.tasks.filter(t => t !== focus).length : 0
      // La place fixe (#266, retour de Bertrand) : pliée ou dépliée, la mère garde sa place au pixel près,
      // au pas serré d'une tâche seule (#231) ; ses filles viennent juste sous elle, et seul l'écart sous la
      // dernière (la marge basse de leur boîte) s'ajoute, puis part au repli.
      return (
        <Box key={`section:${id}`} flexDirection="column">
          <Box key={`hit:group:${id}`} flexDirection="column">
            {row(mother, undefined, { kind: 'head', id, open: isOpen, ghost: block.ghost, block, ...(tasks.length === 0 && before.length === 0 && !focus ? { empty: true } : {}) })}
          </Box>
          {!isOpen && focus && (
            <Box flexDirection="column" paddingBottom="sm">
              {row(focus, undefined, { kind: 'child', last: true, parent: mother })}
              {others > 0 && (
                <Box key={`unfold-row:${id}`} flexDirection="row" paddingX={SPACE.indent} paddingLeft={SPACE.nest}>
                  <Button key={`unfold:${keyPart(id)}`} plain dimColor label={`+ ${others} étape${others > 1 ? 's' : ''}`} onPress={toggleGroup(id)} />
                </Box>
              )}
            </Box>
          )}
          {isOpen && (
            <Box flexDirection="column" paddingBottom="sm">
              {shown.slice(0, beforeAt).map(childRow)}
              {before.length > 0 && beforeRow(id, before.length)}
              {shown.slice(beforeAt).map((t, i) => childRow(t, beforeAt + i))}
              {rest > 0 && moreRow(id, moreLabel(rest, shownRows === 0), showMore(id))}
            </Box>
          )}
        </Box>
      )
    }
    return (
      <Box key={`section:${id}`} flexDirection="column" paddingTop="xs">
        <Box
          key={`hit:group:${id}`}
          {...edge}
          flexDirection="row"
          justifyContent="space-between"
          alignItems="center"
          paddingX={SPACE.indent}
          hover={{ backgroundColor: palette.hover }}
        >
          <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0}>
            {/* Le chevron dessiné sur 16 × 24, aligné sur le carré des lignes : il tient seul la hauteur. */}
            {Svg ? (
              <Box flexDirection="row" alignItems="center" flexShrink={0}>
                <Svg source={rowMark(chevronIcon(palette.text3, isOpen))} alt={isOpen ? 'replier' : 'déplier'} width={16} height={24} />
              </Box>
            ) : (
              <Button key={`group:${keyPart(id)}:chevron`} plain dimColor onPress={toggleGroup(id)}>
                {isOpen ? '⌄' : '›'}
              </Button>
            )}
            {mark}
            {/* Sur le bureau, le nom est toujours un texte (#295) : sans zone de clic, un bouton sans encre le
                couvre ; un bouton natif lui imposait sa marge. Au terminal, le bouton. */}
            {Svg ? (
              <Box flexDirection="row" alignItems="center" flexShrink={1} minWidth={0}>
                {headZones ? <Text wrap="truncate-end">{name}</Text> : textZone(`group:${keyPart(id)}`, zoneLabel(name), <Text wrap="truncate-end">{name}</Text>, toggleGroup(id), { light: true })}
              </Box>
            ) : (
              <Button key={`group:${keyPart(id)}`} plain label={name} onPress={toggleGroup(id)} />
            )}
          </Box>
          <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
            {lead}
            {/* Le compte en petite pastille arrondie, d'un gris discret (choix de Bertrand, 2026-10-22). */}
            {Svg ? (
              drawnPill({ text: String(tasks.length), bg: mixOver(palette.sel, palette.clear, MIX.countBg), fg: palette.text2, weight: TEXT.weight.soft, size: TEXT.count, height: SIZE.pill.count })
            ) : (
              <Text tabular color={palette.text2}>{String(tasks.length)}</Text>
            )}
          </Box>
          {headZones && hit(`group:${id}`, toggleGroup(id))}
        </Box>
        {isOpen && (
          <Box flexDirection="column" paddingBottom="sm">
            {(() => {
              // En arbre, la profondeur tient la place du trait des chaînes.
              const chains = block ? new Map<Task, ChainStep>() : chainSteps(tasks, prereqFor)
              // Les tâches seules de l'arbre (#163) : la ligne « Le fil », sa case et son seul département.
              return tasks.slice(0, shownRows).map(t => (block ? row(t, undefined, { kind: 'alone' }) : row(t, chains.get(t))))
            })()}
            {rest > 0 && moreRow(id, moreLabel(rest, shownRows === 0), showMore(id))}
          </Box>
        )}
      </Box>
    )
  }

  // Toutes les faites de l'axe, la plus récente d'abord ; rangées par jour ou par sujet.
  // Une close du bloc « En cours » (#218) n'y est pas redite : sa ligne est dans le bloc.
  const doneAll = (showVerify ? [] : showCancelled ? cancelledTasks : doneTasks)
    .filter(t => matches(t, axis, 'all', me) && !inBlock(t))
    .sort((a, b) => (b.fait ?? '').localeCompare(a.fait ?? ''))
  // La fenêtre des faites (#497, maquette A) : les 14 derniers jours, 14 de plus par clic ; un dessin trop
  // lourd la resserre avec le plafond de lignes, au lieu de tomber en panne : chaque jour a sa tête.
  const doneDaysChosen = Math.max(DONE_DAYS_STEP, view.doneDays ?? DONE_DAYS_STEP)
  const doneDaysShown = doneWindowDays(doneDaysChosen, lineCap, LINE_CAP)
  const doneWin = showDone && !searching ? doneWindow(doneAll, doneDaysShown) : { shown: doneAll, rest: 0, restDays: 0 }
  const doneShown = doneWin.shown
  // Les faites en familles (#203, maquette C) : une sous-tâche sous sa mère, par jour ou par sujet ;
  // à droite, ce que le rangement ne dit pas (le sujet, ou le jour de clôture).
  const doneMode = by === 'subject' ? 'subject' : 'day'
  const doneSections = showDone && !searching ? doneTree(doneShown, allTasks, doneMode, today, t => short(t).titre, t => (short(t).sujet === '…' ? 'À classer' : short(t).sujet)) : []
  const doneRights = new Map<Task, string>()
  for (const sec of doneSections)
    for (const it of sec.items)
      for (const t of it.kind === 'alone' ? [it.task] : [it.block.head as Task, ...it.block.doneTasks])
        doneRights.set(t, doneRight(t, doneMode, sec.day, today, axisShown(t.axis)))
  // Une faite trouvée, ou dans une chaîne trouvée (#318) : sa date de fin au bout de sa ligne.
  if (searching)
    for (const b of tree)
      for (const t of [...(b.head ? [b.head] : []), ...b.tasks, ...b.doneTasks]) if (t.done) doneRights.set(t, doneRight(t, 'subject', undefined, today, ''))

  // L'arbre, rangé en bandes par la valeur de `ranger_par` (#125) : une bande par valeur, les blocs
  // sous la valeur de leur tête, les tâches seules coupées par bande. Une bande se replie à part.
  // Sans `ranger_par`, par sujet, l'arbre se range par axe (#168) : une bande par axe, dans l'ordre de
  // la légende, la flèche dans son carré ; par jour, par échéance ou par responsable (#189), une
  // bande par section ; par numéro (#192), une seule bande, « Récentes ». Dedans, les arbres entiers : les mères en blocs, chaque suite de tâches seules
  // en groupe sans en-tête (`bare`). Par jour, une mère porte la tâche du jour de son arbre (`focus`).
  type BandLookOf = ReturnType<typeof bandLook>
  // RM-834 : `title`, un petit titre au-dessus de ses lignes ; `page`, un groupe qui se dessine lui-même ; `after`, il se tient après la coupe.
  type ListGroup = { key?: string; name: string; tasks: Task[]; lead?: RenderElement; mark?: RenderElement; block?: TreeBlock; focus?: Task; band?: { count: number; lead?: RenderElement; axis?: string; hex?: string; look?: BandLookOf; pill?: RenderElement }; under?: string; bare?: boolean; note?: string; link?: { band: string; back: boolean; label: string }; before?: readonly Task[]; title?: string; page?: { lines: number; draw: () => RenderElement }; after?: boolean }
  const bandValue = (t: Task) => (rangerPar ? t.extra?.[rangerPar]?.[0] : undefined)
  const lateLead = () => icon(discIcon(palette.late), 'en retard', 16, '●', 'error')
  // Les lignes d'une mère : ses étapes, puis, dépliées, ses faites d'avant aujourd'hui (`before`, RM-867).
  const withBefore = (id: string, tasks: Task[], before: readonly Task[] = []): Pick<ListGroup, 'tasks' | 'before'> => {
    if (before.length === 0) return { tasks }
    if (beforeOpen(id)) for (const t of before) doneRights.set(t, doneRight(t, 'subject', undefined, today, ''))
    return { tasks: beforeOpen(id) ? [...tasks, ...before] : tasks, before }
  }
  const motherRows = (b: TreeBlock) => withBefore(b.key, treeSteps(b, isLive), b.doneBefore)
  // Une section de l'arbre en groupes : sa bande, puis ses mères et ses suites de tâches seules.
  const sectionGroups = (id: string, name: string, count: number, items: readonly AxisItem[], band: { lead?: RenderElement; axis?: string; hex?: string; look?: BandLookOf; pill?: RenderElement } = {}): ListGroup[] => {
    const out: ListGroup[] = [{ key: id, name, tasks: [], band: { count, ...band } }]
    let run: Task[] = []
    const flush = () => {
      if (run.length === 0) return
      const key = `${id}:seules:${out.length}`
      out.push({ key, name: '', tasks: run, block: aloneBlock(key, run), under: id, bare: true })
      run = []
    }
    for (const it of items) {
      if (it.kind === 'alone') run.push(it.task)
      else {
        flush()
        out.push({ key: it.block.key, name: it.block.label, ...motherRows(it.block), block: it.block, ...(it.focus ? { focus: it.focus } : {}), under: id })
      }
    }
    flush()
    return out
  }
  const rangedSections =
    by === 'day' ? dayTree(tree, today, isLive) : by === 'deadline' ? deadlineTree(tree, today, isLive) : by === 'owner' ? ownerTree(tree, me, isLive) : by === 'number' ? numberTree(tree, searching) : undefined
  const treeGroups: ListGroup[] = rangedSections
    ? rangedSections.flatMap(sec => sectionGroups(sec.key, sec.label, searching ? shownLines(sec.items) : sec.count, sec.items, { look: bandLook(sec.key, today, me), ...(sec.late ? { lead: lateLead() } : {}) }))
    : !rangerPar
    ? axisTree(tree, order, isLive).flatMap(sec => sectionGroups(`axe:${sec.axis}`, axisShown(sec.axis), searching ? shownLines(sec.items) : sec.count, sec.items, { axis: sec.axis }))
    : bandsOf(
        tree.flatMap(g =>
          g.head
            ? [{ block: g, value: bandValue(g.head) }]
            : bandsOf(g.tasks, bandValue, [], '').map(b => ({
                block: { ...g, key: `${g.key}:${b.items[0] ? (bandValue(b.items[0]) ?? '-') : '-'}`, tasks: b.items },
                value: b.items[0] ? bandValue(b.items[0]) : undefined,
              })),
        ),
        u => u.value,
        cles[rangerPar] ?? [],
        `Sans ${rangerPar}`,
      ).flatMap(band => {
        const id = `bande:${band.label}`
        const count = band.items.reduce((n, u) => n + (u.block.head && !u.block.ghost ? 1 : 0) + u.block.tasks.length + (searching ? u.block.doneTasks.length : 0), 0)
        return [
          { key: id, name: band.label, tasks: [], band: { count } },
          ...band.items.map(u => ({ key: u.block.key, name: u.block.label, ...(u.block.head ? motherRows(u.block) : { tasks: u.block.tasks }), block: u.block, under: id })),
        ]
      })
  // Les bandes repliées d'office (#414) : passé le plafond de lignes, une bande attend qu'on l'ouvre ; ouverte
  // à la main (`openGroups`), elle passe devant les autres dans le budget.
  const autoFolded = new Set<string>()
  const bandOpen = (id: string) => !closedGroups.includes(id) && !autoFolded.has(id)
  const toggleBand = (id: string) => () =>
    void setView($, v =>
      bandOpen(id)
        ? { closedGroups: [...v.closedGroups.filter(c => c !== id), id], openGroups: v.openGroups.filter(o => o !== id) }
        : { closedGroups: v.closedGroups.filter(c => c !== id), openGroups: v.openGroups.includes(id) ? v.openGroups : [...v.openGroups, id] },
    )
  // La tête d'une section (#265, maquette B3 choisie par Bertrand) : sa marque dans la colonne des carrés
  // (le carré de l'axe par sujet, l'icône du ton ailleurs), son nom en demi-gras, son compte au bout, et
  // dessous le trait stylé à sa couleur ; ni fond ni flèche, toute la tête replie la section.
  // Le trait sous le nom (#266, choix de Bertrand) : le nom et son trait partagent une colonne à droite de la
  // marque, si bien que le trait commence pile sous sa première lettre ; la rangée du nom ne tient plus la
  // hauteur de la marque, et le nom remonte d'un rien ; `SIZE.headGap` d'air sépare le nom (et le carré) du trait.
  const toneColors = (tone: BandLookOf['tone']) =>
    tone === 'neutral'
      ? { ink: palette.text2, accent: palette.text3 }
      : tone === 'mine'
      ? { ink: palette.liveOn, accent: palette.live }
      : { ink: palette[`${tone}On`], accent: palette[tone] }
  const headRow = (id: string, name: string, count: number, mark: string, nameInk: string, accent: string, axisOf?: string, pill?: RenderElement) => (
    <Box key={`band:${id}`} flexDirection="column" paddingX={SPACE.indent} paddingTop="md" paddingBottom="xs">
      <Box key={`hit:bande:${keyPart(name)}`} flexDirection="row" alignItems="flex-start" gap={SPACE.row}>
        {Svg && <Svg source={mark} alt={`Section ${name}`} width={16} height={24} />}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Box flexDirection="row" alignItems="center" flexShrink={1} minWidth={0}>
              {/* Le nom est toujours un texte (#295) : sans zone de clic (un gros projet, sans filtre), un bouton
                  natif lui imposait sa marge et sa graisse ; un bouton sans encre le couvre, comme le titre d'une ligne (#224). */}
              {headZones
                ? <Text weight="semibold" color={nameInk} wrap="truncate-end">{name}</Text>
                : textZone(`bande:${keyPart(name)}`, zoneLabel(name), <Text weight="semibold" color={nameInk} wrap="truncate-end">{name}</Text>, toggleBand(id), { light: true })}
            </Box>
            <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
              {pickAllOf(id) && Svg && <Text size="caption" weight="semibold" color={palette.liveOn}>Tout choisir</Text>}
              {pickAllOf(id) && !Svg && <Button key={`pick-all:${keyPart(id)}`} plain label="Tout choisir" onPress={pickAllOf(id) as () => void} />}
              {pill}
              {countPill(count, false, palette.text2)}
            </Box>
          </Box>
          {/* L'air sous le nom (#266, retour de Bertrand) : les jambages et le bas du carré ne touchent plus le trait. */}
          {Svg && <Svg source={sectionRuleIcon(accent, palette.border, wide, SIZE.headGap)} alt="trait" height={SIZE.headGap + 2} />}
        </Box>
        {headZones && hit(`band:${id}`, toggleBand(id))}
        {axisOf !== undefined && axisPen('head', axisOf)}
        {/* « Tout choisir » (#355) : un bouton sans encre peint après la zone de la tête, qui sinon prendrait le
            clic ; calé à droite comme l'étiquette, devant la place du compte, que tient un dessin vide de sa largeur (avec son alt : un Svg à alt vide n'est pas dessiné au bureau, #364). */}
        {pickAllOf(id) && Svg && (
          <Box position="absolute" top={0} left={0} right={0} flexDirection="row" justifyContent="flex-end" alignItems="center" gap={SPACE.row}>
            <Button key={`pick-all:${keyPart(id)}`} plain onPress={pickAllOf(id) as () => void}>
              {CHECK_OVERLAY.repeat(4)}
            </Button>
            <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${countPillWidth(count)}" height="${SIZE.pill.count}"/>`} alt="place du compte" width={countPillWidth(count)} height={SIZE.pill.count} />
          </Box>
        )}
      </Box>
    </Box>
  )
  // « Tout choisir » (#355, choix de Bertrand du 2026-11-06 : le bloc en cours) : tant qu'une tâche est
  // choisie, sur la tête du bloc de la dernière choisie ; il choisit toutes les tâches de ce bloc, et se tait
  // quand le bloc est tout choisi. Rend son geste, ou rien.
  function pickAllOf(id: string): (() => void) | undefined {
    const last = picked.at(-1)
    if (last === undefined) return undefined
    const lastTask = allTasks.find(t => taskKey(t) === last)
    if (lastTask === undefined || sectionOf.get(lastTask) !== id) return undefined
    const keys = allGroups
      .filter(g => g.under === id)
      .flatMap(g => [...(g.block?.head && !g.block.ghost ? [g.block.head as Task] : []), ...g.tasks])
      .map(taskKey)
    if (keys.every(k => pickedSet.has(k))) return undefined
    return () => void setView($, v => ({ picked: [...new Set([...(v.picked ?? []), ...keys])], confirmDone: [], batchNote: '' }))
  }
  const bandRow = (id: string, name: string, count: number, lead?: RenderElement, axisOf?: string, look?: BandLookOf, hex?: string, pill?: RenderElement) =>
    Svg && axisOf !== undefined && view.axisEdit === axisEditKey('head', axisOf)
      ? <Box key={`band:${id}`} flexDirection="column" paddingTop="md">{axisEditor(axisOf)}</Box>
      : Svg && axisOf !== undefined
      ? headRow(id, name, count, axisHeadIcon(axisHex(axisOf)), palette.text, axisHex(axisOf), axisOf)
      : Svg && hex !== undefined
      ? // Un thème (RM-847) porte le carré de son axe, sans le crayon : son nom est celui d'une task.
        headRow(id, name, count, axisHeadIcon(hex), palette.text, hex, undefined, pill)
      : Svg && look
      ? // Une seule tête hors sujet (#353, maquette A choisie par Bertrand) : le nom et le trait en blanc, le ton dans l'icône seule.
        headRow(id, name, count, bandGlyphIcon(look.glyph, toneColors(look.tone).ink), palette.text, palette.text, undefined, pill)
      : (
    <Box key={`band:${id}`} flexDirection="row" justifyContent="space-between" alignItems="center" paddingX={SPACE.indent} paddingTop="sm">
      {/* Au terminal, sans dessin : la flèche en texte devant le nom. */}
      <Button key={`bande:${keyPart(name)}`} plain label={`${bandOpen(id) ? '⌄' : '›'} ${name}`} onPress={toggleBand(id)} />
      <Box flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={0}>
        {lead}
        {pill}
        {countPill(count, false, palette.text2)}
      </Box>
    </Box>
  )

  // Qui t'attend : la même main que sur sa ligne, au cloud comme sur le Mac.
  const waitsForYou = (t: Task) => {
    const block = blockOf.get(t.id as string)
    return block?.cloud ? cloudRowFiche(rowOf(block)).band.mark === 'person' : blockState(t, block) === 'wait'
  }
  // L'accueil (RM-847, lot F, maquette finale) : ta journée en lignes, puis ses cartes, dessinées sous la dernière tête.
  // La page d'un sujet (RM-834) lit la même chose.
  const homeInput: HomeInput | undefined =
    onHome || asSubject
      ? {
          open: openTasks,
          closed: doneTasks,
          today,
          me,
          code: withCode,
          nameOf: themeName,
          ...(asleep ? { asleep } : {}),
          sessionOf: t => (!isLive(t) && !blockKeys.has(taskKey(t)) ? undefined : waitsForYou(t) ? 'wait' : 'run'),
        }
      : undefined
  const home = onHome && homeInput ? homeOf(homeInput) : undefined
  const homeGroups = (h: NonNullable<typeof home>): ListGroup[] => [
    ...sectionGroups(HOME_DAY, "Aujourd'hui", h.day.length, h.day.map(task => ({ kind: 'alone' as const, task })), { look: { tone: 'neutral', glyph: 'sun' } }),
    ...(h.day.length === 0 ? [{ key: `${HOME_DAY}:vide`, name: '', tasks: [], under: HOME_DAY, bare: true, note: "Rien pour aujourd'hui." }] : []),
    ...(h.cards.length + h.calm.length > 0 ? sectionGroups(HOME_THEMES, withCode ? 'Thèmes' : 'Sujets', h.cards.length, [], { look: { tone: 'neutral', glyph: 'list' } }) : []),
    ...(!withCode && h.cards.length === 0 && h.calm.length > 0 ? [{ key: `${HOME_THEMES}:vide`, name: '', tasks: [], under: HOME_THEMES, bare: true, note: 'Aucun sujet ne bouge en ce moment.' }] : []),
  ]

  // La page d'un thème (RM-867) : ses tasks sont à plat, la ligne qui compte ses faites vient après elles.
  const themeDone = theme && theme.id !== LOOSE_THEME && !showDone && !searching ? doneTasks.filter(t => inTheme(t) && !isMovedElsewhere(t)).sort((a, b) => (b.fait ?? '').localeCompare(a.fait ?? '')) : []

  const themeAsleep = asSubject ? [...(theme.open ?? [])].filter(t => asleep?.has(t)).sort(near) : []

  // La page d'un sujet (RM-834, maquette validée) : sa tête et sa pastille, sa phrase, ce qui est à faire et attendu,
  // ses documents, ses faites. « Sans sujet » n'a ni pastille ni documents.
  const PRESSING = { you: { bg: palette.blockTint, fg: palette.blockOn }, wait: { bg: palette.waitTint, fg: palette.waitOn }, run: { bg: palette.liveTint, fg: palette.liveOn } }
  const subjectGroups = (): ListGroup[] => {
    if (!theme || !homeInput) return []
    const id = `theme:${theme.id}`
    const card = themeHead ? cardOf(themeHead, homeInput) : undefined
    // Les ouvertes ; une ligne cochée en est encore, le temps de son sursis.
    const tasks = [...treeShown].sort(near)
    const pill = card?.state && card.pill !== undefined ? <Box flexShrink={0}>{drawnPill({ text: card.pill, ...PRESSING[card.state] })}</Box> : undefined
    const look: { hex: string } | { look: BandLookOf } = theme.hex === undefined ? { look: { tone: 'neutral', glyph: 'list' } } : { hex: theme.hex }
    const out = sectionGroups(id, theme.name, tasks.length, [], { ...look, ...(pill ? { pill } : {}) })
    const page = (key: string, lines: number, draw: () => RenderElement, after = false): ListGroup => ({ key, name: '', tasks: [], under: id, bare: true, page: { lines, draw }, ...(after ? { after } : {}) })
    // La phrase écrite, alignée sous le nom ; une phrase calculée ne se redit pas.
    if (card?.written)
      out.push(
        page(`${id}:phrase`, 1, () => (
          <Box key={`phrase:${id}`} flexDirection="row" paddingX={SPACE.indent} gap={SPACE.row}>
            {Svg && <Svg source={'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="20"/>'} alt="espace" width={16} height={20} />}
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              <Text color={palette.text2} wrap="wrap">{card.text}</Text>
            </Box>
          </Box>
        )),
      )
    // « À faire », « On attend », « Claude avance » : leurs petits titres s'il y a plusieurs parties ou des documents.
    const parts = subjectParts(tasks, homeInput)
    const titled = parts.length > 1 || docs.length > 0
    for (const part of parts) {
      const key = `${id}:${part.key}`
      out.push({ key, name: '', tasks: part.tasks, block: aloneBlock(key, part.tasks), under: id, bare: true, ...(titled ? { title: part.name } : {}) })
    }
    if (tasks.length === 0) out.push({ key: `${id}:vide`, name: '', tasks: [], under: id, bare: true, note: themeAsleep.length > 0 ? 'Rien ne bouge en ce moment.' : "Tout est fait, rien n'est attendu." })
    if (docs.length > 0) {
      const shown = docsOpen ? docs : docs.slice(0, SUBJECT_DOCS)
      const rest = docs.length - shown.length
      const draw = () => (
        <Box key={`section:${docsKey}`} flexDirection="column">
          {subTitle(docsKey, 'Documents')}
          {shown.map(docRow)}
          {rest > 0 && moreRow(docsKey, moreLabel(rest, false), showMore(docsKey))}
        </Box>
      )
      out.push(page(docsKey, shown.length + 1, draw, true))
    }
    if (themeDone.length > 0) out.push(page(`${id}:faites`, 1 + (beforeOpen(theme.id) ? Math.min(themeDone.length, DONE_SHOWN) : 0), () => doneLines(theme.id), true))
    if (themeAsleep.length > 0) out.push(page(`${id}:sommeil`, 1 + (moreGroups.includes(`sommeil:${theme.id}`) ? Math.min(themeAsleep.length, DONE_SHOWN) : 0), () => asleepLines(theme.id), true))
    return out
  }
  const subTitle = (key: string, text: string) => (
    <Box key={`sub:${key}`} flexDirection="row" paddingX={SPACE.indent} paddingTop="sm">
      <Text size="caption" weight="semibold" color={palette.text2}>{text}</Text>
    </Box>
  )
  const docRow = (doc: (typeof docs)[number]) => {
    const { name, role } = subjectDoc(doc.written, doc.text)
    const key = `doc:${keyPart(doc.written)}`
    const at = `doc:${doc.written}`
    const open = () => void openFile($, source, doc.path, { at })
    return (
      <Box key={`row:${key}`} flexDirection="column">
        {Svg ? (
          <Box key={`hit:${key}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} hover={{ backgroundColor: palette.hover }}>
            <Box flexShrink={0}>
              <Svg source={rowMark(documentIcon(palette.text2, 16), 16, 24)} alt={role} width={16} height={24} />
            </Box>
            <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
              {textZone(key, zoneLabel(name), <Text wrap="truncate-end" hover={{ color: palette.liveOn }}>{name}</Text>, open)}
            </Box>
            <Box flexShrink={0}>
              <Text size="caption" color={palette.text2} wrap="end">{role}</Text>
            </Box>
          </Box>
        ) : (
          <Box flexDirection="row" paddingX={SPACE.indent}>
            <Button key={key} plain label={`${name} · ${role}`} onPress={open} />
          </Box>
        )}
        {noteUnder(at)}
      </Box>
    )
  }
  // Les faites du sujet, puis ses endormies (RM-873, lot E) : la ligne qui les compte, dix sous elle une fois dépliée,
  // puis « Voir les N autres ».
  // `page` : au-delà des dix premières, une fenêtre de tant de lignes qui glisse (les endormies se comptent par centaines).
  const countedLines = (listKey: string, label: (open: boolean) => string, list: readonly Task[], row: string, press: (t: Task) => () => void, gap: boolean, page?: number) => {
    const open = moreGroups.includes(listKey)
    const allKey = `${listKey}:toutes`
    const turns = moreGroups.filter(m => m === allKey).length
    const { from, to } = page === undefined ? { from: 0, to: turns > 0 ? list.length : DONE_SHOWN } : bandWindow(list.map(() => 1), { turns, base: DONE_SHOWN, cap: Math.min(page, lineCap), room: lineCap })
    const shown = open ? list.slice(from, to) : []
    const rest = open ? Math.max(0, list.length - to) : 0
    return (
      <Box key={`section:${listKey}`} flexDirection="column">
        {gap && strut(PX.space.sm)}
        {homeLine(listKey, label(open), undefined, open, () => void setView($, v => ({ moreGroups: toggleIn(v.moreGroups, listKey) })))}
        {open && from > 0 && bandLink({ band: allKey, back: true, label: 'Revenir au début' })}
        {shown.map(t => {
          const key = `${row}:${taskKey(t)}`
          return (
            <Box key={`hit:${key}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} hover={{ backgroundColor: palette.hover }}>
              {Svg && <Svg source={'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="24"/>'} alt="espace" width={14} height={24} />}
              <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
                {Svg ? (
                  textZone(t.key, zoneLabel(themeName(t)), <Text color={palette.text2} wrap="truncate-end" hover={{ color: palette.liveOn }}>{themeName(t)}</Text>, press(t))
                ) : (
                  <Button key={t.key} plain dimColor label={themeName(t)} onPress={press(t)} />
                )}
              </Box>
            </Box>
          )
        })}
        {rest > 0 && (page === undefined ? moreRow(allKey, moreLabel(rest, false), showMore(allKey)) : bandLink({ band: allKey, back: false, label: moreLabel(rest, false) }))}
      </Box>
    )
  }
  const doneLines = (id: string) => countedLines(beforeKey(id), open => doneBeforeLabel(themeDone.length, open).slice(2), themeDone, 'fait', t => select(selectionOf(t)), true)
  // Un clic sur le nom ouvre sa fiche et la réveille : la touche est écrite avant le dessin qui suit.
  const wake = (t: Task) => () => void noteTouched($, source, t.id === undefined ? [] : [t.id]).then(select(selectionOf(t)))
  const asleepLines = (id: string) => countedLines(`sommeil:${id}`, () => asleepLabel(themeAsleep.length), themeAsleep, 'dort', wake, themeDone.length === 0, SLEEP_PAGE)

  // Les groupes de la liste : « En retard » d'abord, puis les sujets ; les faites par jour.
  // `key` suit l'état d'une section quand son libellé bouge (l'avancement d'un arbre) ; sans lui, son nom.
  // Une recherche (#318) : rangée comme la liste, sous ses sujets.
  const listGroups: ListGroup[] = searching
    ? treeGroups
    : showDone
    ? // Par jour, la tête des ouvertes (#353) ; par sujet, l'en-tête à chevron.
      doneSections.flatMap(sec => sectionGroups(sec.key, sec.label, sec.count, sec.items, { look: bandLook(sec.key, today, me) }))
    : home
    ? homeGroups(home)
    : asSubject
    ? subjectGroups()
    : theme && atHome
    ? tree.flatMap(b => sectionGroups(`theme:${theme.id}`, theme.name, b.tasks.length, b.tasks.map(task => ({ kind: 'alone' as const, task })), theme.hex === undefined ? { look: { tone: 'neutral', glyph: 'list' } } : { hex: theme.hex }))
    : recurringToday.length > 0
    ? // Aujourd'hui (#268) : rangé comme Cette semaine, puis ses récurrentes qui tombent, à part (choix de BBR).
      [
        ...treeGroups,
        ...sectionGroups(TODAY_RECURRING, 'Récurrentes qui tombent', recurringToday.length, sortTasks(recurringToday, sortOrder).map(task => ({ kind: 'alone' as const, task })), {
          look: bandLook(TODAY_RECURRING, today, me),
        }),
      ]
    : treeGroups
  const allGroups: ListGroup[] =
    theme && !asSubject && themeDone.length > 0 ? [...listGroups, { key: `theme-fait:${theme.id}`, name: '', bare: true, ...withBefore(`theme-fait:${theme.id}`, [], themeDone) }] : listGroups
  const idOf = (g: { key?: string; name: string }) => g.key ?? g.name
  // Le plan des lignes sous le plafond du moment. Un dessin refait plus léger le refait, lui seul avec l'assemblage (RM-847).
  const planRows = () => {
    autoFolded.clear()
    sectionOf.clear()
    // Le budget de lignes du dessin : les sections ouvertes, dans l'ordre, en prennent tant qu'il en
    // reste ; une section dépliée en entier (« Voir les N autres ») prend toutes les siennes. Sans
    // lui, une vue filtrée ou « Tout déplier » posait ~2 000 éléments et ~330 Svg par clic (260 Ko),
    // au seuil où le panneau gèle (2026-10-23).
    // Les groupes d'une bande repliée ne se dessinent pas, et ne prennent rien au budget.
    // Par sujet, la bande d'axe tait la pastille d'axe : le budget plein (#168).
    let budget = Math.min(settings.axisPill && attend !== 'live' && !showDone && !clesVisibles?.length && axis === 'all' && (by !== 'subject' || rangerPar) ? ROW_BUDGET_AXIS_PILL : ROW_BUDGET, lineCap)
    const rowsOf = new Map<string, number>()
    // Le plafond de lignes (#414) : une tête de mère et son étape du jour sont des lignes dessinées, que le budget
    // ne comptait pas (56 lignes pour un budget de 20 sur AAFES, 270 Ko). Les bandes ouvertes à la main d'abord,
    // puis les autres dans l'ordre : celle dont le tour vient une fois le plafond atteint se replie d'office.
    const bandOf = (g: ListGroup) => (g.band ? idOf(g) : g.under)
    const chosen = (g: ListGroup) => {
      const band = bandOf(g)
      return band === undefined || openGroups.includes(band)
    }
    const ranked = searching ? allGroups : [...allGroups.filter(chosen), ...allGroups.filter(g => !chosen(g))]
    let lines = 0
    const take = (n: number) => {
      budget -= n
      lines += n
    }
    const openRows = (g: ListGroup) => g.bare || isOpenGroup(idOf(g))
    // La ligne qui compte les faites d'avant (RM-867) est une ligne dessinée.
    const beforeLine = (g: ListGroup) => (g.before && openRows(g) ? 1 : 0)
    // Les lignes d'un groupe sous sa tête : ses tasks s'il est ouvert, sinon l'étape du jour d'une mère repliée (#189).
    const under = (g: ListGroup) => (openRows(g) ? g.tasks.length + beforeLine(g) : g.focus ? 1 : 0)
    const fit = (g: ListGroup, room: number) => {
      if (!openRows(g)) return under(g)
      // Une mère dépliée en entier (« Voir les N autres ») prend les siennes, dans la limite du plafond.
      const n = moreGroups.includes(idOf(g)) ? Math.min(g.tasks.length, lineCap) : Math.min(g.tasks.length, Math.max(room, 0))
      rowsOf.set(idOf(g), n)
      return n
    }
    // Une section de l'arbre se coupe en un seul endroit, son bas (RM-847, maquette finale) : chaque mère ne coupe plus la
    // liste du sien. Sa fenêtre se compte en rangs, une task seule ou une mère ; livrées, le budget du dessin suffit.
    const bands = allGroups.filter(g => g.band).length
    const base = searching ? BAND_LINES_FOUND : showDone ? LINE_CAP : onHome ? HOME_DAY_LINES : bands > 1 ? BAND_LINES_MANY : BAND_LINES
    const fromOf = new Map<string, number>()
    const cut = new Set<string>()
    const linkOf = new Map<string, { before?: ListGroup; after?: ListGroup }>()
    const windowBand = (band: string) => {
      const members = allGroups.filter(g => g.under === band)
      const units = members.flatMap(g => (g.page ? [] : g.bare ? g.tasks.map((_, at) => ({ g, at, size: 1, all: 1 })) : [{ g, at: 0, size: 1 + under(g), all: (g.block?.ghost ? 0 : 1) + g.tasks.length }]))
      const turns = moreGroups.filter(m => m === band).length
      const { from, to } = bandWindow(units.map(u => u.size), { turns, base, cap: lineCap, room: budget })
      const drawn = new Set(units.slice(from, to).map(u => u.g))
      const spent = lines
      for (const g of members) {
        if (g.note !== undefined) continue
        if (g.page) {
          take(g.page.lines)
          continue
        }
        if (!drawn.has(g)) {
          cut.add(idOf(g))
          continue
        }
        if (g.bare) {
          const mine = units.slice(from, to).filter(u => u.g === g)
          fromOf.set(idOf(g), mine[0]!.at)
          rowsOf.set(idOf(g), mine.length)
          take(mine.length)
        } else {
          take(1 + beforeLine(g))
          take(fit(g, turns === 0 ? budget : lineCap - (lines - spent)))
        }
      }
      const rest = units.slice(to).reduce((n, u) => n + u.all, 0)
      const link = (back: boolean, label: string): ListGroup => ({ key: `${band}:${back ? 'debut' : 'suite'}`, name: '', tasks: [], under: band, bare: true, link: { band, back, label } })
      linkOf.set(band, { ...(from > 0 ? { before: link(true, 'Revenir au début') } : {}), ...(rest > 0 ? { after: link(false, moreLabel(rest, to === from)) } : {}) })
    }
    for (const g of ranked) {
      if (g.band) {
        if (!searching && lines >= lineCap && !openGroups.includes(idOf(g)) && !closedGroups.includes(idOf(g))) autoFolded.add(idOf(g))
        if (bandOpen(idOf(g))) windowBand(idOf(g))
        continue
      }
      if (g.under !== undefined) continue
      if (g.block?.head) lines += 1
      take(beforeLine(g))
      take(fit(g, budget))
    }
    // Les groupes d'une bande repliée ne se dessinent pas, et ne prennent rien au budget.
    const listed = allGroups.filter(g => g.under === undefined || bandOpen(g.under))
    for (const g of listed)
      if (g.under !== undefined) for (const t of [...(g.block?.head ? [g.block.head as Task] : []), ...g.tasks, ...(g.focus ? [g.focus] : [])]) sectionOf.set(t, g.under)
    const groups = listed
      .filter(g => !cut.has(idOf(g)))
      .flatMap((g, i, all) => {
        const band = g.band ? idOf(g) : g.under
        const links = band === undefined ? undefined : linkOf.get(band)
        // Le lien de la coupe se pose avant ce qui se tient après elle (les documents, les faites d'un sujet).
        const last = band !== undefined && !g.after && (all[i + 1]?.under !== band || all[i + 1]?.after === true)
        return [g, ...(g.band && links?.before ? [links.before] : []), ...(last && links?.after ? [links.after] : [])]
      })
    // La tête d'un bloc de l'arbre est une ligne de tâche dessinée, comme ses enfants (#125).
    const drawnTasks = groups.flatMap(g => [
      ...(g.block?.head ? [g.block.head] : []),
      ...(rowsOf.has(idOf(g)) ? g.tasks.slice(fromOf.get(idOf(g)) ?? 0, (fromOf.get(idOf(g)) ?? 0) + rowsOf.get(idOf(g))!) : g.focus ? [g.focus] : []),
    ])
    // Les deux replis, au bout de la liste « Ranger… » (RM-847) : les sous-tasks de toutes les mères dessinées, livrées
    // comprises (#163, #203), puis les sections (#224) : les bandes, ouvertes par défaut (`closedGroups`), et les
    // sections à en-tête sans mère (« Tasks seules »), qui ne s'ouvrent d'office que sous un filtre (`openGroups` sinon).
    const motherKeys = !searching ? listed.filter(g => g.block?.head !== undefined).map(idOf) : []
    const subtasks = subtaskFold(motherKeys, isOpenGroup)
    const sectionBands = searching || showDone ? [] : allGroups.filter(g => g.band).map(idOf)
    const sectionHeads = searching || showDone ? [] : allGroups.filter(g => !g.band && !g.bare && g.block?.head === undefined).map(idOf)
    const sections = sectionFold([...sectionBands, ...sectionHeads], id => (sectionBands.includes(id) ? bandOpen(id) : isOpenGroup(id)))
    const closable = filtered ? [...sectionBands, ...sectionHeads] : sectionBands
    const openable = filtered ? [] : sectionHeads
    const folds: { label: string; run: () => void }[] = [
      ...(subtasks ? [{ label: subtasks.label, run: () => void setView($, v => foldAllView(v, filtered && !showDone, motherKeys, subtasks.open)) }] : []),
      ...(sections
        ? [
            {
              label: sections.label,
              run: () =>
                void setView($, v => ({
                  closedGroups: [...v.closedGroups.filter(c => !closable.includes(c)), ...(sections.fold ? closable : [])],
                  openGroups: [...v.openGroups.filter(g => !openable.includes(g)), ...(sections.fold ? [] : openable)],
                })),
            },
          ]
        : []),
    ]
    return { rowsOf, fromOf, groups, drawnTasks, folds }
  }
  let plan = planRows()

  // La case « À vérifier » (#635, vue Faites A) : la barre « N choisies · Tout choisir · Marquer vérifiées », puis
  // les closes non vérifiées, chacune avec sa case, son titre et son essai en une ligne grise. Un seul écrit pour le lot.
  const verifyView = () => {
    if (!showVerify) return null
    const n = verifyPicked.length
    const run = () => void setVerified($, source, verifyPicked, true)
    const all = () => void setView($, () => ({ verifyPick: unverifiedTasks.map(t => t.id as string) }))
    const toggle = (id: string) => () => void setView($, v => ({ verifyPick: (v.verifyPick ?? []).includes(id) ? (v.verifyPick ?? []).filter(x => x !== id) : [...(v.verifyPick ?? []), id] }))
    return (
      <Box key="verify-view" flexDirection="column" gap={SPACE.tight}>
        <Box key="verify-bar" flexDirection="row" alignItems="center" gap={SPACE.row} {...band} {...(n > 0 ? { backgroundColor: palette.liveTint } : {})}>
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="semibold" color={n > 0 ? palette.text : palette.text2} wrap="truncate-end">{n > 0 ? `${n} choisie${n > 1 ? 's' : ''}` : 'Choisis les tasks essayées'}</Text>
          </Box>
          <Button key="verify-all" plain dimColor label="Tout choisir" onPress={all} />
          {n > 0 && <Button key="verify-batch" variant="primary" label="Marquer vérifiées" onPress={run} />}
        </Box>
        {unverifiedTasks.map(t => {
          const id = t.id as string
          const on = verifyPicked.includes(id)
          return (
            <Box key={`verify-row:${keyPart(id)}`} {...edge} flexDirection="row" alignItems="flex-start" gap={SPACE.row} paddingX={SPACE.indent} {...(on ? { backgroundColor: palette.liveTint } : { hover: { backgroundColor: palette.hover } })}>
              <Text color={on ? palette.live : palette.text3}>{on ? '☑' : '☐'}</Text>
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Text wrap="truncate-end">{`${taskLabel(id, t.prefix)} ${short(t).titre}`}</Text>
                {t.essai !== undefined && <Text size="caption" color={palette.text2} wrap="truncate-end">{t.essai}</Text>}
              </Box>
              {graphic ? hit(`verify-pick:${keyPart(id)}`, toggle(id)) : <Button key={`verify-pick:${keyPart(id)}`} plain dimColor label={on ? 'Retirer' : 'Choisir'} onPress={toggle(id)} />}
            </Box>
          )
        })}
      </Box>
    )
  }
  // Le sélecteur à deux cases (#624, maquette B) : « Faites N | Annulées M » à la place du résumé de la liste.
  const kindSelector = () => {
    const seg = (kind: 'done' | 'cancelled' | 'verify', word: string, n: number) => {
      const on = kind === 'verify' ? showVerify : kind === 'cancelled' ? showCancelled : !showCancelled && !showVerify
      const text = `${word} ${n}`
      return graphic && kind === 'verify' ? (
        <Box key={`hit:done-kind:${kind}`} {...edge} flexDirection="row" gap={SPACE.row} paddingX={SPACE.indent} paddingY={0} alignItems="center" {...(on ? { backgroundColor: segmentOn } : { hover: { backgroundColor: palette.hover } })}>
          <Text size="caption" color={on ? palette.text : palette.text2} {...(on ? { weight: 'semibold' as const } : {})}>{word}</Text>
          <Text size="caption" tabular weight="semibold" color={palette.blockOn}>{String(n)}</Text>
          {hit(`done-kind:${kind}`, pickKind(kind))}
        </Box>
      ) : graphic ? (
        <Box key={`hit:done-kind:${kind}`} {...edge} paddingX={SPACE.indent} paddingY={0} alignItems="center" {...(on ? { backgroundColor: segmentOn } : { hover: { backgroundColor: palette.hover } })}>
          <Text size="caption" tabular color={on ? palette.text : palette.text2} {...(on ? { weight: 'semibold' as const } : {})}>{text}</Text>
          {hit(`done-kind:${kind}`, pickKind(kind))}
        </Box>
      ) : (
        <Button key={`done-kind:${kind}`} plain dimColor={!on} label={text} onPress={pickKind(kind)} />
      )
    }
    return (
      <Box key="done-kinds" {...rounded} flexDirection="row" gap={SPACE.row} paddingX={0} paddingY={0} {...(graphic ? { backgroundColor: palette.btn } : {})}>
        {graphic && corners(RADIUS.control, palette.bg)}
        {seg('done', 'Faites', doneTasks.length)}
        {unverifiedTasks.length > 0 && seg('verify', 'À vérifier', unverifiedTasks.length)}
        {cancelledTasks.length > 0 && seg('cancelled', 'Annulées', cancelledTasks.length)}
      </Box>
    )
  }
  const anyAxis = axis !== 'all' || showDone
  const axisOn = (a: string) => axis === a && !showDone
  // La barre (#180, maquette C) : les seules ouvertes, par axe ; en vue Done, pleine, du vert des Done,
  // et un clic dessus revient aux ouvertes.
  const segments = showDone
    ? [showCancelled
      ? { name: DONE_SEGMENT, hex: palette.text3, theme: 'subtle', n: cancelledTasks.length, dim: false }
      : { name: DONE_SEGMENT, hex: palette.done, theme: 'success', n: doneTasks.length, dim: false }]
    : axes.map(a => ({ name: a, hex: axisHex(a), theme: axisTheme(a), n: axisCount(openTasks, a), dim: anyAxis && !axisOn(a) }))
  const shares = integerShares(segments.map(seg => seg.n))
  // La barre et le filet se dessinent un peu plus larges que le panneau, et l'app les y ramène.
  const wide = fullWidth((e.props as { bodyColumns?: number }).bodyColumns ?? 48)

  // La frise du temps (RM-847, lot D, maquette finale) : un carré par task ouverte dans dix cases, du retard à plus tard.
  // Une seule zone de clic posée dessus (`frise-hit.tsx`) écrit les étiquettes, nomme le jour survolé et prend une suite
  // glissée. Une recherche ignore les filtres : le choix ne s'y dessine pas.
  const cells: Task[][] = Array.from({ length: WHEN_LAST + 1 }, () => [])
  for (const t of pool) cells[whenCell(t, today)]?.push(t)
  const counts = cells.map(c => c.length)
  const chosen = searching ? undefined : when
  const days = whenNames(today)
  const frise = (() => {
    if (openTasks.length === 0) return null
    if (!graphic || !Svg || !Client) {
      // Sans dessin (terminal), cinq choix : une case à zéro se tait, sauf choisie.
      const ranges: When[] = [[0, 0], [1, 1], [2, 2], [1, 8], [9, 9]]
      const drawn = ranges.map(r => ({ r, n: counts.slice(r[0], r[1] + 1).reduce((a, b) => a + b, 0) })).filter(({ r, n }) => n > 0 || sameWhen(chosen, r))
      return drawn.length === 0 ? null : (
        <Box key="frise" flexDirection="row" flexWrap="wrap" columnGap={SPACE.row} paddingX={SPACE.indent}>
          {drawn.map(({ r, n }) => (
            <Button key={`when:${r.join('-')}`} plain dimColor={chosen !== undefined && !sameWhen(chosen, r)} label={`${whenLabel(r, today)} ${n}`} onPress={() => void pressWhen($, r)} />
          ))}
        </Box>
      )
    }
    const rank = new Map(axes.map((a, i) => [a, i] as const))
    // L'app réduit le dessin quand sa place est plus étroite : la frise le sait, pour ses marges en px (RM-864).
    // Borné à 0,5 : un panneau pas encore mis en page (0 colonne) donnerait des NaN, et l'app refuserait tout le dessin.
    const shrink = Math.max(0.5, Math.min(1, paneRowPx((e.props as { bodyColumns?: number }).bodyColumns ?? 48) / wide))
    const f = friseSvg(
      pool.map(t => ({ cell: whenCell(t, today), hex: axisHex(t.axis), rank: rank.get(t.axis) ?? axes.length, ...(t.due === undefined ? { undated: true } : {}) })),
      chosen,
      wide,
      { text: palette.text, text2: palette.text2, border: palette.border, sel: palette.sel },
      shrink,
    )
    const said = counts.map((n, i) => (n > 0 ? `${n} ${days[i] ?? ''}` : '')).filter(x => x !== '')
    return (
      <Box key="frise" flexDirection="column" paddingX={SPACE.indent}>
        <Box flexDirection="column">
          <Svg source={f.source} alt={`${pool.length} task${pool.length > 1 ? 's' : ''} ouverte${pool.length > 1 ? 's' : ''}${said.length > 0 ? ` : ${said.join(', ')}` : ''}`} height={f.height} />
          <Box position="absolute" top={0} left={0} right={0}>
            <Client
              key={zoneKey(FRISE_HIT, 'frise-hit')}
              module="./frise-hit.tsx"
              props={{
                cuts: f.cuts,
                parts: f.parts,
                labels: whenLabels(counts, today, isNarrow(wide, shrink)),
                says: whenSays(cells, today, t => short(t).titre),
                names: days,
                counts,
                chosen: chosen ? [chosen[0], chosen[1]] : null,
                ink: { text: palette.text, text2: palette.text2, late: palette.late },
              }}
              width="100%"
              height={f.lines}
            />
          </Box>
        </Box>
      </Box>
    )
  })()

  // Trier le retard (RM-847, lot H, maquette finale) : sous « En retard » seulement. Fermé, une ligne ; ouvert, la plus
  // vieille seule, trois dates, l'abandon, et passer. Un geste attend avant de s'écrire (`holdTri`) : l'annuler ne défait rien.
  const triOpen = view.tri?.open === true
  const triShown = chosen !== undefined && chosen[1] === 0 && !showDone && ((counts[0] ?? 0) > 0 || triOpen)
  const triLeft = triShown ? triQueue(cells[0] ?? [], triOpen ? (view.tri?.skip ?? []) : []) : []
  const triNow = triLeft[0]
  // Une session la tient, ou elle a des tasks ouvertes : elle ne s'abandonne pas d'un clic.
  const triDrops = triNow !== undefined && !isLive(triNow) && (triNow.branche ?? '') === '' && !openTasks.some(t => t.parent !== undefined && t.parent === triNow.id)
  const triDates = triOpen && triNow ? triDays(today) : []
  const triZones = !triShown ? 0 : !triOpen ? 1 : 1 + (triNow ? triDates.length + 2 + (triDrops ? 1 : 0) : 0) + (triHeld.length > 0 ? 1 : 0)
  const triButton = (id: string, label: string, press: () => void, look: { bg: string; around: string }) =>
    graphic ? (
      <Box key={`hit:${id}`} {...rounded} flexDirection="row" alignItems="center" flexShrink={0} paddingX={SPACE.indent} paddingY={0} backgroundColor={look.bg} hover={{ backgroundColor: palette.btnHover }}>
        {corners(RADIUS.chip, look.around)}
        {strut(SIZE.strut.row)}
        <Text size="footnote" wrap="truncate-end">{label}</Text>
        {hit(id, press)}
      </Box>
    ) : (
      <Button key={id} plain label={label} onPress={press} />
    )
  const triLink = (id: string, label: string, press: () => void) =>
    graphic ? (
      <Box key={`hit:${id}`} flexDirection="row" alignItems="center" flexShrink={0}>
        {strut(SIZE.strut.row)}
        <Text size="footnote" color={palette.text2} hover={{ color: palette.text }}>{label}</Text>
        {hit(id, press)}
      </Box>
    ) : (
      <Button key={id} plain dimColor label={label} onPress={press} />
    )
  const triRow = () => {
    if (!triShown) return null
    const toggle = () => void pressTri($, source)
    const lateNow = counts[0] ?? 0
    if (!triOpen) {
      return triNow?.due === undefined ? null : (
        <Box key="tri-row" flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent}>
          <Text size="footnote" color={palette.text2} wrap="truncate-end">{triSay(triNow.due, today)}</Text>
          {triButton('tri', 'Les trier une par une', toggle, { bg: palette.btn, around: palette.bg })}
        </Box>
      )
    }
    const key = triNow ? taskKey(triNow) : ''
    return (
      <Box key="tri-row" flexDirection="column" gap={SPACE.row} paddingX={SPACE.indent}>
        {triNow ? (
          <Box key="tri-card" {...rounded} flexDirection="column" gap={SPACE.row} borderStyle="round" borderColor={palette.border} paddingX={SPACE.indent} paddingY={SPACE.tight} backgroundColor={palette.btn}>
            {corners(RADIUS.control, palette.bg)}
            <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
              {square(axisHex(triNow.axis), axisTheme(triNow.axis), axisShown(triNow.axis))}
              {triNow.id !== undefined && <Text size="caption" tabular color={palette.text2}>{taskLabel(triNow.id, triNow.prefix)}</Text>}
              <Box key="hit:tri:title" flexGrow={1} flexShrink={1} minWidth={0}>
                <Text weight="semibold" wrap="truncate-end">{short(triNow).titre}</Text>
                {hit('tri:title', select(triNow.key))}
              </Box>
              <Text size="caption" tabular color={palette.text2}>{`${daysBetween(triNow.due as string, today)} j`}</Text>
            </Box>
            <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
              {/* Les gestes passent à la ligne en étroit ; « Passer › » garde sa place à droite. */}
              <Box flexDirection="row" flexWrap="wrap" alignItems="center" gap={SPACE.row} flexGrow={1} flexShrink={1} minWidth={0}>
                {triDates.map((d, i) => triButton(`tri:${i}`, d.label, () => void holdTri($, source, key, d.due), { bg: palette.sel, around: palette.btn }))}
                {triDrops && triButton('tri:drop', 'Abandonner', () => void holdTri($, source, key), { bg: palette.sel, around: palette.btn })}
              </Box>
              {triLink('tri:skip', 'Passer ›', () => void skipTri($, key))}
            </Box>
          </Box>
        ) : (
          <Text key="tri-end" color={palette.text2}>Tout le retard est passé en revue.</Text>
        )}
        <Box flexDirection="row" flexWrap="wrap" alignItems="center" gap={SPACE.row}>
          <Text size="footnote" color={palette.text2}>{triLeft.length > 1 ? `Encore ${triLeft.length - 1} après celle-ci` : lateNow > 0 ? `${lateNow} en retard` : 'Plus rien en retard'}</Text>
          {triHeld.length > 0 && <Text key="tri-dot" size="footnote" color={palette.text2}>·</Text>}
          {triHeld.length > 0 && triLink('tri:undo', 'Annuler le dernier geste', () => void undoTri($))}
          <Box flexGrow={1} />
          {triLink('tri', 'Fermer le tri', toggle)}
        </Box>
      </Box>
    )
  }

  // Les filtres rares (#115, #176 ; RM-847) : dans la liste « Ranger », « Seulement… » et leur compte ; absents à zéro. « À moi »
  // se tait quand tout est à moi. Les personnes ensuite, sauf moi : « À moi » les vaut.
  const onlyList = showDone
    ? []
    : [
        ...rareFilters(maestroLine)
          .map(f => ({ ...f, person: false, n: inAxis.filter(rareTest(f.key, me, t => isLive(t) || blocked(t))).length, on: attend === f.key, run: setOnly(f.key) }))
          .filter(f => f.on || (f.n > 0 && (f.key !== 'mine' || f.n < inAxis.length))),
        ...people
          .filter(p => !me.includes(p))
          .map(p => ({ key: p, name: p, person: true, n: openTasks.filter(t => matches(t, axis, 'all', me) && matchesWho(t, p, me)).length, on: who === p, run: setWho(p) })),
      ]

  // La liste « Ranger… » (RM-847, maquette finale), une seule pour tout : les rangements sans icône, les filtres rares,
  // puis les replis (`plan.folds`). Tant qu'une icône est allumée, elle montre son nom, son premier choix ; le reprendre
  // ramène aux plus récentes. Un filtre ou un repli n'est pas un rangement : sous une clé neuve, elle remontre le sien.
  const rangeTo = (g: Grouping) => () => void setView($, () => ({ groupBy: g }))
  const iconed = graphic && !showDone
  const inMenu = groupings(rangeable, showDone).filter(g => !iconed || !(VIEW_ICONS as readonly string[]).includes(g))
  // Ce que montre la liste, partagé avec la mesure de la rangée de recherche (RM-864).
  const ranged = atHome && !iconed ? HOME_VIEW : !atHome && inMenu.includes(by) ? groupingLabel(by, showDone, rangerPar) : RANGER
  const ranger = () => {
    const again = (run: () => void) => () => {
      retirePressedFocus(focusHeld, 'group-by')
      run()
    }
    const menu: { value: string; run: () => void }[] = [
      ...(iconed ? [{ value: RANGER, run: rangeTo('number') }] : !showDone ? [{ value: HOME_VIEW, run: () => void pressView($, 'home') }] : []),
      ...inMenu.map(g => ({ value: groupingLabel(g, showDone, rangerPar), run: rangeTo(g) })),
      ...onlyList.map(f => ({ value: onlyLabel(f.name, f.n, f.person), run: again(f.run) })),
      ...plan.folds.map(f => ({ value: f.label, run: again(f.run) })),
    ]
    // Sur mobile, sans menu, l'accueil a le sien ; l'autre montre le rangement en cours et passe au suivant.
    return Select ? (
      <Select key="group-by" options={menu.map(m => ({ value: m.value }))} value={ranged} onSelect={(v: string) => menu.find(m => m.value === v)?.run()} />
    ) : (
      <Box flexDirection="row" gap={SPACE.row}>
        {!showDone && <Button key="view:home" plain dimColor={!atHome} label={HOME_VIEW} onPress={() => void pressView($, 'home')} />}
        <Button key="group-by" plain label={groupingLabel(by, showDone, rangerPar)} onPress={rangeTo(atHome ? by : nextGrouping(by, rangeable, showDone))} />
      </Box>
    )
  }

  // Les jetons (RM-847, maquette finale) : un par filtre, à côté de la recherche ; toute sa surface l'enlève. Le dernier
  // porte le nombre de tasks de la liste. Une recherche ignore les filtres : ses jetons attendent qu'elle s'efface.
  const listed = shown.reduce((n, t) => n + (t.done ? 0 : 1), 0)
  const tokenList: { key: string; text: string; hex?: string; off: () => void }[] = searching
    ? []
    : showDone
      ? doneChosen === true
        ? [{ key: 'done', text: 'Livrées', off: toggleDone }]
        : []
      : [
          ...(when ? [{ key: 'when', text: whenLabel(when, today), off: () => void pressWhen($, when) }] : []),
          ...(axis !== 'all' ? [{ key: 'axis', text: axisShown(axis), hex: axisHex(axis), off: setAxis(axis) }] : []),
          ...(theme ? [{ key: 'theme', text: clip(theme.name, 24), ...(theme.hex === undefined ? {} : { hex: theme.hex }), off: () => pressTheme($, theme.id) }] : []),
          ...(attend !== 'all' ? [{ key: 'only', text: rareFilters().find(f => f.key === attend)?.name ?? `Attend ${attend}`, off: setOnly(attend) }] : []),
          ...(who !== 'all' ? [{ key: 'who', text: who, off: setWho(who) }] : []),
        ]
  const tokenCount = showDone ? doneTasks.length : listed
  const tokens = tokenList.map((t, i) => {
    const n = i === tokenList.length - 1 ? String(tokenCount) : ''
    if (!graphic || !Svg) return <Button key={`token:${t.key}`} plain label={`${t.text}${n === '' ? '' : ` ${n}`} ×`} onPress={t.off} />
    return (
      <Box key={`hit:token:${t.key}`} {...rounded} flexDirection="row" alignItems="center" gap={SPACE.tight} flexShrink={0} paddingX={SPACE.indent} paddingY={0} backgroundColor={palette.sel} hover={{ backgroundColor: palette.btnHover }}>
        {corners(RADIUS.chip, palette.bg)}
        {t.hex !== undefined && <Svg source={squareIcon(t.hex)} alt={t.text} width={14} height={14} />}
        <Text size="footnote" wrap="truncate-end" color={palette.text}>{t.text}</Text>
        {n !== '' && <Text size="footnote" tabular color={palette.text2}>{n}</Text>}
        <Svg source={rowMark(closeIcon(palette.text2, 12), 12, SIZE.token)} alt="Enlever ce filtre" width={12} height={SIZE.token} />
        {hit(`token:${t.key}`, t.off)}
      </Box>
    )
  })
  // Les icônes des vues (RM-847, rangée de BBR) : les axes, l'accueil et les plus récentes, serrées à gauche de la recherche ;
  // celle de la vue montrée est allumée, aucune sous « Livrées » ; celle de l'accueil l'est aussi dans un de ses thèmes. Le nom
  // vient au survol, posé au-dessus de l'icône (un absolu se peint sous ce qui le suit). Sans dessin (terminal, mobile), les
  // vues restent dans la liste « Ranger… ».
  const viewIcons = graphic && Svg
    ? VIEW_ICONS.map(g => {
        const name = g === 'home' ? HOME_VIEW : groupingLabel(g, false, rangerPar)
        const on = !showDone && (g === 'home' ? atHome : !atHome && by === g)
        return (
          <Box key={`hit:view:${g}`} {...rounded} flexShrink={0} paddingX={0} paddingY={0} hover={{ backgroundColor: palette.hover }}>
            <Svg source={viewIcon(palette, g, on)} alt={on ? `${name} : montré` : name} width={SIZE.token} height={SIZE.token} />
            {hit(`view:${g}`, () => void pressView($, g))}
            <Box position="absolute" top={-1.2} left={0} {...edge} width={pxCells(textColumnPx([name])) + 2} paddingX={SPACE.indent} paddingY={0} backgroundColor={palette.pri} display="none" hover={{ display: 'flex' }}>
              <Text size="caption" wrap="truncate-end" color={palette.priText}>{name}</Text>
            </Box>
          </Box>
        )
      })
    : []

  const columns = (e.props as { bodyColumns?: number }).bodyColumns ?? 76
  const tight = columns < 40
  // Trois icônes et la liste laissent alors moins de 100 px à la recherche.
  const rangerBelow = tight && viewIcons.length > 0

  // RM-864 : les jetons passent sous la recherche dès que son champ serait trop étroit, d'après la largeur de ce qui
  // l'entoure et non d'après leur nombre. Sans dessin, une cellule par lettre.
  const drawn = graphic && Svg
  const lettersPx = (text: string) => [...text].length * CELL_PX
  const tokenPx = tokenList.map((t, i) => {
    const n = i === tokenList.length - 1 ? String(tokenCount) : ''
    if (!drawn) return lettersPx(`${t.text}${n === '' ? '' : ` ${n}`} ×`) + 2 * CELL_PX
    // Ses deux cellules de retrait, son filet, son carré, son texte, son compte, sa croix.
    return 2 * CELL_PX + (follows ? 2 : 0) + (t.hex === undefined ? 0 : 14 + 4) + textWidth(t.text, 13) + (n === '' ? 0 : 4 + textWidth(n, 13)) + 4 + 12
  })
  const rangerPx = !Select
    ? lettersPx(showDone ? groupingLabel(by, showDone, rangerPar) : `${HOME_VIEW} ${groupingLabel(by, showDone, rangerPar)}`)
    : drawn
      ? textWidth(ranged, 14) + 38
      : lettersPx(ranged) + 2 * CELL_PX
  const besideSearch = [...(viewIcons.length > 0 ? [viewIcons.length * SIZE.token] : []), ...tokenPx, ...(rangerBelow ? [] : [rangerPx])]
  const tokensBelow = tokens.length > 0 && searchRoom(paneRowPx(columns), besideSearch, SPACE.textButtons * CELL_PX) < SEARCH_FIELD_PX + SEARCH_SUBMIT_PX

  // Les zones de clic de ce dessin : légende, frise, jetons et roue, puis les en-têtes de section s'il reste de la place.
  if (graphic) sessionRows = new Set(doneTasks.filter(t => !inBlock(t) && doneSessionOf(t) !== undefined).slice(0, SESSION_ROWS).map(taskKey))
  // La frise n'a qu'une zone pour ses dix cases (RM-847) ; les filtres rares sont dans un menu de l'app.
  // Les faites s'ouvrent par le lien de l'en-tête (#152).
  // Les zones fixes : le compte des faites, les axes dépliés, le chevron du bloc « En cours », la roue, la
  // frise et les jetons (RM-847), les boutons de session des faites.
  const showLive = blockTasks.length > 0 || (dose?.queued ?? 0) > 0
  // #522 (maquette A, BBR le 2026-11-12) : la bande « Finies » en tête de la liste : les sessions du projet dont la ligne est
  // close et qui restent ouvertes (`finishedOpenSessions`), leur compte, « Archiver les N » (le clic de BBR, jamais seul) ;
  // le chevron déplie une ligne par session. Chez Maestro, ses sessions restent dans son bloc « En session ».
  const finishedSkip = new Set<string>([...archivedSessionIds, ...blockTasks.map(t => liveOf(t)?.entry.sessionId).filter((s): s is string => s !== undefined)])
  const finished = finishedOpenSessions(listedSessionRows(), {
    done: new Set(doneTasks.map(t => t.id).filter((x): x is string => x !== undefined)),
    open: new Set(openTasks.map(t => t.id).filter((x): x is string => x !== undefined)),
    match: source.match,
    ...(ownSession?.id ? { selfId: ownSession.id } : {}),
    skip: finishedSkip,
  })
  const finishedRefused = finished.filter(s => finishedBatch?.refused.has(s.sessionId) || finishedBatch?.asked.has(s.sessionId))
  const finishedAfter = finishedBatch !== undefined && finishedRefused.length > 0
  const toggleFinished = () => {
    setFinishedFolded(!finishedFolded)
    void updateLiveVersionAtom($, v => v + 1)
  }
  const finishedRow = (s: FinishedSession) => {
    const task = doneTasks.find(t => t.id === s.id)
    // #601 : le motif en mots simples, ou « demandée à Claude » quand la demande est partie dans la conversation.
    const refusedWhy = finishedBatch?.refused.get(s.sessionId)
    const asked = finishedBatch?.asked.has(s.sessionId) === true
    return (
      <Box key={`finished:${s.sessionId}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} hover={{ backgroundColor: palette.hover }}>
        {/* #544 (écarts de la preuve #541) : au gabarit d'une ligne de la liste, comme la maquette A. La marque du carré se
            pose à sa taille (16 × 24 : rétrécie à 14 × 14, son carré de 10 px tombait à 6) et tient la hauteur de la ligne ;
            sans tâche lue, la cale la tient. Le numéro en `caption` comme `taskNumber`, le titre à la taille du corps. */}
        {Svg && task ? <Svg source={squareRowIcon(axisHex(task.axis))} alt={`axe ${task.axis}`} width={MARK_SQUARE_PX} height={SIZE.strut.row} /> : strut(SIZE.strut.row)}
        <Box flexShrink={0}>
          <Text size="caption" tabular color={palette.text2}>{taskLabel(s.id, task?.prefix ?? source.prefix)}</Text>
        </Box>
        <Box flexShrink={1} minWidth={0}>
          <Text wrap="truncate-end">{task ? short(task).titre : bareTitle(s.title)}</Text>
        </Box>
        <Box flexGrow={1} />
        <Box flexShrink={0}>
          {refusedWhy !== undefined ? (
            <Text size="caption" color={palette.lateOn}>{`refusée : ${refusedWhy}`}</Text>
          ) : asked ? (
            <Text size="caption" color={palette.text2}>demandée à Claude</Text>
          ) : (
            <Text size="caption" tabular color={palette.text2}>{closedWhen(task?.fait, today)}</Text>
          )}
        </Box>
      </Box>
    )
  }
  const finishedCount = finishedAfter ? finishedRefused.length : finished.length
  const finishedBand =
    finished.length > 0 ? (
      <Box key="finished-band" flexDirection="column" borderStyle="round" borderColor={palette.border} paddingX={0} paddingY={0}>
        <Box flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY={SPACE.tight}>
          {Svg && (
            <Box flexDirection="row" alignItems="center" flexShrink={0}>
              <Svg source={archiveIcon(palette.finished, 16)} alt="Sessions finies" width={SIZE.icon.md} height={SIZE.icon.md} />
            </Box>
          )}
          <Box key="hit:finished-fold" {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} flexShrink={1} minWidth={0} hover={{ backgroundColor: palette.hover }}>
            <Box flexShrink={0}>{drawnPill({ text: String(finishedCount), bg: palette.finishedTint, fg: palette.finishedOn, weight: TEXT.weight.soft })}</Box>
            <Box flexShrink={1} minWidth={0}>
              <Text color={palette.text} wrap="truncate-end">{finishedLabel(finishedCount, finishedAfter)}</Text>
            </Box>
            {graphic && Svg ? (
              <Box flexDirection="row" alignItems="center" flexShrink={0}>
                <Svg source={rowMark(chevronIcon(palette.text3, !finishedFolded, 14), 14, 24)} alt={finishedFolded ? 'déplier' : 'replier'} width={SIZE.icon.sm} height={24} />
              </Box>
            ) : (
              <Button key="finished-fold" plain dimColor label={finishedFolded ? '›' : '⌄'} onPress={toggleFinished} />
            )}
            {graphic && hit('finished-fold', toggleFinished)}
          </Box>
          <Box flexGrow={1} />
          <Box flexShrink={0}>
            {finishedAfter ? (
              <Text size="footnote" color={palette.text2}>{`${finishedBatch?.archived ?? 0} archivée${(finishedBatch?.archived ?? 0) > 1 ? 's' : ''}`}</Text>
            ) : (
              <Button key="finished-archive" label={finished.length === 1 ? 'Archiver' : `Archiver les ${finished.length}`} onPress={() => void archiveFinished($, finished)} />
            )}
          </Box>
        </Box>
        {!finishedFolded && Svg && <Svg source={ruleIcon(palette.border, wide)} alt="séparateur" height={1} />}
        {!finishedFolded && (
          <Box key="finished-rows" flexDirection="column" paddingY={SPACE.tight}>
            {finished.map(finishedRow)}
          </Box>
        )}
      </Box>
    ) : null
  // Pliée tant que Bertrand ne l'a pas dépliée (#251, #381).
  const liveOpen = !(view.liveFolded ?? true)
  // Replié à chaque ouverture du panneau (RM-847) : le pourcentage seul le déplie.
  const headOpen = view.headOpen ?? false
  const shownAxes = headOpen ? axes : []
  const fixedZones = 2 + shownAxes.length + (showLive ? 2 : 0) + (finishedBand ? 1 : 0) + 1 + (frise ? 1 : 0) + triZones + tokens.length + viewIcons.length + 2 * sessionRows.size
  // Les cartes de l'accueil (RM-847) : fenêtrées comme une section, six d'abord ; chacune a sa zone, toute sa surface, tant
  // que l'app en supporte, puis un bouton sans encre sur son nom.
  const homeWindow = () =>
    bandWindow((home?.cards ?? []).map(() => 1), { turns: moreGroups.filter(m => m === HOME_THEMES).length, base: HOME_CARDS, cap: lineCap, room: lineCap })
  let homeZones = 0
  const planZones = () => {
    homeZones = 0
    if (graphic && home && bandOpen(HOME_THEMES)) {
      const { from, to } = homeWindow()
      homeZones = Math.min(to - from, Math.max(0, ZONE_LIMIT - fixedZones - 2 * plan.groups.length - HOME_LINES))
    }
    const taken = fixedZones + homeZones + (home ? HOME_LINES : 0) + (asSubject && themeDone.length > 0 ? 1 : 0) + (themeAsleep.length > 0 ? 1 : 0)
    if (graphic) {
      // Les lignes dépliées de « En cours » d'abord (#160, #381) : leur numéro ouvre leur session.
      const shownWithSession = [...(liveOpen ? blockTasks : []), ...plan.drawnTasks.filter(t => t.id && (liveOf(t) ?? doneSessionOf(t)))]
      numberZones = new Set(shownWithSession.slice(0, Math.max(0, ZONE_LIMIT - taken)).map(t => t.id as string))
    }
    headZones = graphic && taken + numberZones.size + plan.groups.filter(g => !g.bare).length <= ZONE_LIMIT
  }
  planZones()

  /** Une ligne de l'accueil qui mène ailleurs ou se déplie : son chevron, son nom, son compte. */
  const homeLine = (key: string, name: string, count: number | undefined, open: boolean, press: () => void) => (
    <Box key={`hit:${key}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} hover={{ backgroundColor: palette.hover }}>
      {Svg ? <Svg source={rowMark(chevronIcon(palette.text2, open), 14, 24)} alt={open ? 'replier' : 'ouvrir'} width={SIZE.icon.sm} height={24} /> : <Text color={palette.text2}>{open ? '⌄' : '›'}</Text>}
      <Box flexGrow={1} flexShrink={1} minWidth={0}>{graphic ? <Text color={palette.text2} wrap="truncate-end">{name}</Text> : <Button key={key} plain dimColor label={name} onPress={press} />}</Box>
      {count !== undefined && countPill(count, false, palette.text2)}
      {hit(key, press)}
    </Box>
  )
  /** Un nom qu'on clique sans la zone de sa carte : le texte et sa zone à lui (`textZone`) ; au terminal, le bouton. */
  const homeName = (key: string, name: string, press: (() => void) | undefined, strong: boolean) => {
    const shown = <Text {...(strong ? { weight: 'semibold' as const } : {})} wrap="truncate-end">{name}</Text>
    return (
      <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
        {!press ? shown : graphic ? textZone(key, zoneLabel(name), shown, press) : <Button key={key} plain label={name} onPress={press} />}
      </Box>
    )
  }
  const homeCard = (c: HomeCard, at: number) => {
    const key = `theme:${c.theme.id as string}`
    const press = () => pressTheme($, c.theme.id as string)
    return (
      <Box key={`hit:${key}`} flexDirection="row" gap={SPACE.row} borderStyle="round" borderColor={palette.border} paddingX={SPACE.indent} paddingY={SPACE.tight} hover={{ backgroundColor: palette.hover }}>
        <Box flexShrink={0}>{icon(rowMark(squareIcon(axisHex(c.theme.axis)), SIZE.icon.md, PX.line), axisShown(c.theme.axis), SIZE.icon.md, '■', axisTheme(c.theme.axis), PX.line)}</Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
            {homeName(key, c.name, at < homeZones ? undefined : press, true)}
            {c.state && c.pill !== undefined && <Box flexShrink={0}>{drawnPill({ text: c.pill, ...PRESSING[c.state] })}</Box>}
          </Box>
          <Box flexDirection="row" alignItems="center" gap={SPACE.row}>
            {/* Une phrase écrite pour le thème se lit en entier ; une phrase calculée tient sur sa ligne. */}
            <Box flexGrow={1} flexShrink={1} minWidth={0}><Text color={palette.text2} wrap={c.written ? 'wrap' : 'truncate-end'}>{c.text}</Text></Box>
            {withCode && <Text size="caption" tabular color={palette.text2}>{`${c.done}/${c.total}`}</Text>}
          </Box>
        </Box>
        {at < homeZones && hit(key, press)}
      </Box>
    )
  }
  const homeCards = () => {
    if (!home || !bandOpen(HOME_THEMES)) return null
    const { from, to } = homeWindow()
    const more = (label: string, back: boolean) => bandLink({ band: HOME_THEMES, back, label })
    const calmOpen = openGroups.includes(HOME_CALM)
    return (
      <Box key="home-cards" flexDirection="column">
        {from > 0 && more('Revenir au début', true)}
        <Box flexDirection="column" gap={SPACE.tight} paddingX={SPACE.indent}>{home.cards.slice(from, to).map(homeCard)}</Box>
        {to < home.cards.length && more(moreLabel(home.cards.length - to, false), false)}
        {strut(PX.space.xs)}
        {home.calm.length > 0 && homeLine('calm', withCode ? 'Thèmes calmes' : 'Sujets calmes', home.calm.length, calmOpen, toggleGroup(HOME_CALM))}
        {calmOpen && home.calm.map(c => (
          <Box key={`hit:theme:${c.theme.id as string}`} {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingLeft={SPACE.nest} hover={{ backgroundColor: palette.hover }}>
            {Svg ? <Svg source={squareRowIcon(axisHex(c.theme.axis))} alt={axisShown(c.theme.axis)} width={MARK_SQUARE_PX} height={24} /> : <Text color={axisTheme(c.theme.axis)}>■</Text>}
            {homeName(`theme:${c.theme.id as string}`, c.name, () => pressTheme($, c.theme.id as string), false)}
          </Box>
        ))}
        {home.loose.length + home.looseAsleep > 0 && homeLine(`theme:${LOOSE_THEME}`, looseName, home.loose.length || undefined, false, () => pressTheme($, LOOSE_THEME))}
      </Box>
    )
  }

  // La ligne « En session » de Maestro (#381, #464 ; RM-847, maquette finale) : encadrée, la seule roue du panneau,
  // « En session », le compte de ses sessions et son chevron ; fermée, combien t'attendent ; à droite, où elles tournent
  // et l'icône du centre de contrôle. Toute la ligne se clique, sauf l'icône, qui ouvre le centre. Le compte vaut pour
  // tous les Maestro du même dossier (`liveBlockRows`), autant que de lignes dépliées. Pliée tant que Bertrand ne l'a pas
  // dépliée (#251), puis comme on l'a laissée. Sans session mais avec des lancements qui attendent, « En file » et leur
  // compte, sans roue. Quand le Mac retient la file, le filet du cadre passe à l'orange (« Mac X/Y » vit dans le centre).
  // La liste dessous ne redit pas ces tâches.
  const openControlPane = () => void openControl($)
  const toggleLive = () => void setView($, v => ({ liveFolded: !(v.liveFolded ?? true) }))
  // #390 (maquette C2) : sous Remote Control, la pastille et, en mode Auto, « Passer en bypass », sur une rangée au-dessus
  // du cadre « En session » ; sans Remote Control, rien. #464 (maquette B) : hors mode Auto, seulement quand une tâche
  // de ce Maestro attend en file (`doseView.queue` : ni reprise, ni départ en vol) ; #472 : « Tape go dans Maestro »,
  // son numéro (ou leur nombre) et la cause ; #498 : le libellé de l'aperçu validé, son nom compris, qui passe à la
  // ligne dans la pastille quand il dépasse le panneau.
  const remoteShown = maestroBrand ? remotePill({ ...(await readRemoteFacts($, now)), waiting: dose?.queue ?? [] }) : undefined
  const remoteRow = remoteShown ? (
    <Box key="remote-row" flexDirection="row" alignItems="center" gap={SPACE.row} flexWrap="wrap" paddingX={SPACE.indent}>
      {wrappedPill({ text: remoteShown.text, bg: palette.blockTint, fg: palette.blockOn, mark: 'warn', weight: TEXT.weight.soft }, PANE_PILL_MAX)}
      {remoteShown.bypass && <Button key="remote-bypass" label="Passer en bypass" onPress={() => void switchMaestroToBypass($)} />}
    </Box>
  ) : null
  const waitingHere = blockTasks.filter(waitsForYou).length
  const cloudHere = blockTasks.filter(t => blockOf.get(t.id as string)?.cloud !== undefined).length
  const places = placesIcon({ cloud: cloudHere, mac: blockTasks.length - cloudHere, fg: palette.text2 })
  // Le chevron des deux lignes qui se déplient (le haut, « En session ») : vers le bas fermé, vers le haut ouvert.
  const foldMark = (open: boolean) =>
    Svg && <Svg source={rowMark(chevronIcon(palette.text2, true, 14, open), 14, 24)} alt={open ? 'replier' : 'déplier'} width={SIZE.icon.sm} height={24} />
  // Rien ne tourne deux fois : pendant le sursis d'une coche, son compte à rebours bouge, la roue se pose.
  const wheel = undoNow === undefined
  const liveLine =
    blockTasks.length > 0 ? (
      <Box key="hit:live-fold" {...edge} flexDirection="row" alignItems="center" gap={SPACE.row} flexGrow={1} flexShrink={1} minWidth={0} hover={{ backgroundColor: palette.hover }}>
        {Svg ? <Svg source={spinnerIcon(palette.live, 14, undefined, !wheel)} alt="des sessions tournent" width={SIZE.icon.sm} height={SIZE.icon.sm} {...(wheel ? { isInteractive: true } : {})} /> : <Text color="suggestion">◌</Text>}
        {graphic ? (
          <Box flexShrink={1} minWidth={0}>
            <Text weight="semibold" color={palette.text} wrap="truncate-end">En session</Text>
          </Box>
        ) : (
          <Button key="live-fold" plain label={`En session ${liveOpen ? '⌃' : '⌄'}`} onPress={toggleLive} />
        )}
        {countPill(blockTasks.length, false, palette.text2)}
        {graphic && foldMark(liveOpen)}
        {waitingHere > 0 && !liveOpen && (
          <Box key="live-waiting" flexDirection="row" alignItems="center" gap={SPACE.tight} flexShrink={0}>
            {Svg && <Svg source={handIcon(palette.block, 13, STROKE.pill)} alt="Attend ta réponse" width={SIZE.icon.chip} height={SIZE.icon.chip} />}
            <Text size="caption" tabular color={palette.blockOn}>{narrow ? `${waitingHere}` : waitingCount(waitingHere)}</Text>
          </Box>
        )}
        <Box flexGrow={1} />
        {Svg ? <Svg source={places.source} alt={places.alt} width={places.width} height={places.height} /> : <Text size="caption" dimColor>{places.alt}</Text>}
        {graphic && hit('live-fold', toggleLive)}
      </Box>
    ) : (
      <Box key="live-queued" flexDirection="row" alignItems="center" gap={SPACE.row} flexGrow={1} flexShrink={1} minWidth={0}>
        {Svg ? <Svg source={rowMark(spinnerIcon(palette.text3, 14, undefined, true), 14, 24)} alt="rien ne tourne" width={SIZE.icon.sm} height={24} /> : <Text dimColor>◌</Text>}
        <Text weight="semibold" color={palette.text}>En file</Text>
        {countPill(dose?.queued ?? 0, false, palette.text2)}
      </Box>
    )
  const liveBlock =
    showLive ? (
      // #513 (captures de BBR, 0.286.1) : l'en-tête porte lui-même ses marges, la même boîte plié comme déplié ; le
      // cadre n'en pose aucune, sinon déplié la rangée collait au séparateur et remontait sous le filet du haut.
      <Box flexDirection="column" borderStyle="round" borderColor={dose && dose.why !== 'project' ? palette.block : palette.border} paddingX={0} paddingY={0}>
        <Box flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY={SPACE.tight}>
          {liveLine}
          <Box key="hit:live-open" {...edge} flexDirection="row" alignItems="center" flexShrink={0} hover={{ backgroundColor: palette.hover }}>
            {graphic && Svg ? (
              <Svg source={controlIcon(palette.text3, 16)} alt="Centre de contrôle" width={SIZE.icon.md} height={SIZE.icon.md} />
            ) : (
              <Button key="live-open" plain dimColor label="Centre de contrôle" onPress={openControlPane} />
            )}
            {graphic && hit('live-open', openControlPane)}
          </Box>
        </Box>
        {liveOpen && Svg && <Svg source={ruleIcon(palette.border, wide)} alt="séparateur" height={1} />}
        {liveOpen && (
          <Box key="live-rows" flexDirection="column" paddingY={SPACE.tight}>
            {blockTasks.map(t => row(t, undefined, undefined, blockOf.get(t.id as string), true))}
          </Box>
        )}
      </Box>
    ) : null

  // L'en-tête Roadmap de la session (#127), au-dessus de l'avancement.
  const brandHead = await paneBrand($, e, ownBrand, today, view.stepsPin ?? '', now)
  // Le kit n'a pas de zIndex : un absolu se peint sous ses frères suivants (#145). L'en-tête, qui porte la
  // carte d'étapes de Maestro, vient donc en dernier dans l'arbre, remis en haut par la colonne renversée.
  const page = (body: RenderElement) =>
    brandHead ? (
      <Box flexDirection="column-reverse" gap={SPACE.root} paddingX={SPACE.indent}>
        {body}
        {brandHead}
      </Box>
    ) : (
      body
    )
  const bodyPad = brandHead ? {} : { paddingX: SPACE.indent }
  // Le haut tient sur une ligne (RM-847, maquette finale) : le pourcentage, la barre des axes, « N livrées sur M ». Le
  // pourcentage déplie dessous le compte par axe ; replié à chaque ouverture (`OPENING_VIEW`). La liste et le tableau le partagent.
  const percent = `${pct(doneTasks.length, total)} %`
  const delivered = tight ? `${doneTasks.length}/${total}` : `${deliveredCount(doneTasks.length)} sur ${total}`
  const toggleHead = () => void setView($, v => ({ headOpen: !(v.headOpen ?? false) }))
  const head = (
    <Box key="pane-head" flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent}>
      <Box key="hit:head-fold" {...edge} flexDirection="row" alignItems="center" gap={SPACE.tight} flexShrink={0} {...(axes.length > 0 ? { hover: { backgroundColor: palette.hover } } : {})}>
        {graphic || axes.length === 0 ? (
          <Text size="heading" weight="semibold" tabular color={palette.text}>{percent}</Text>
        ) : (
          <Button key="head-fold" plain label={`${percent} ${headOpen ? '⌃' : '⌄'}`} onPress={toggleHead} />
        )}
        {axes.length > 0 && graphic && foldMark(headOpen)}
        {axes.length > 0 && graphic && hit('head-fold', toggleHead)}
      </Box>
      <Box key="pane-bar" flexGrow={1} flexShrink={1} minWidth={0} justifyContent="center">
        {Svg ? (
          <Svg source={barIcon(segments, palette.sel, wide)} alt={`${percent} fait`} height={6} />
        ) : (
          <Box flexDirection="row" width="100%" height={1}>
            {segments.map((seg, i) =>
              (shares[i] ?? 0) === 0 ? null : (
                <Box key={`bar-${seg.name}`} width={`${shares[i] ?? 0}%`} height={1} backgroundColor={seg.theme} />
              ),
            )}
          </Box>
        )}
        {/* Posée sur la barre, la zone de clic ne dessine rien : un clic filtre l'axe touché. */}
        {Client && (
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Client key={zoneKey(BAR_HIT, 'bar-hit')} module="./bar-hit.tsx" props={barCuts(segments, wide)} width="100%" height="100%" />
          </Box>
        )}
      </Box>
      {/* « N livrées sur M » (#174, #509) est le lien vers les livrées (#152, maquette C), en vert une fois choisi (#180) ; forme courte si très étroit. */}
      <Box key="hit:done-count" {...edge} flexDirection="row" flexShrink={0} hover={{ backgroundColor: palette.hover }}>
        {graphic ? (
          <Text size="caption" tabular underline color={showDone ? palette.done : palette.text2} weight={showDone ? 'semibold' : undefined}>{delivered}</Text>
        ) : (
          <Button key="done-count" plain dimColor={!showDone} label={delivered} onPress={toggleDone} />
        )}
        {hit('done-count', toggleDone)}
      </Box>
    </Box>
  )
  // L'assemblage, sous le plan et les zones du moment ; tout ce qui le précède est bâti une fois.
  const zonesTaken = [...drawnZones]
  const kinds = showDone && (cancelledTasks.length > 0 || unverifiedTasks.length > 0)
  const foldsHere = !Select && plan.folds.length > 0
  const list = () => (
    <Box flexDirection="column" gap={SPACE.root} {...bodyPad}>
      {/* Le compte par axe, sous le haut (RM-847), quand le pourcentage l'a déplié ; un axe choisi a son jeton. */}
      <Box flexDirection="column" gap={SPACE.tight}>
        {head}
        {shownAxes.length > 0 && <Box key="axes" flexDirection="column">{shownAxes.map(a => {
          const n = axisCount(openTasks, a)
          const dim = anyAxis && !axisOn(a)
          return legend({
            key: `axis:${a}`,
            mark: d => tallIcon(fade(squareIcon(axisHex(a)), d), a, 16, '■', axisTheme(a)),
            name: axisShown(a),
            n,
            share: `${pct(n, total)} %`,
            dim,
            onPress: setAxis(a),
            axis: a,
          })
        })}</Box>}
      </Box>

      {remoteRow}

      {liveBlock}

      {finishedBand}

      {frise}

      {triRow()}

      <Box flexDirection="column" gap={SPACE.block}>
        {Svg && <Svg source={ruleIcon(palette.border, wide)} alt="séparateur" height={1} />}
        {/* Les icônes des vues, la recherche, qui filtre à la frappe, les jetons des filtres choisis et la liste « Ranger… » (RM-847,
            rangée de BBR). Trop étroit, « Ranger… » passe dessous. */}
        <Box key="search-row" flexDirection="row" alignItems="center" gap={SPACE.textButtons} paddingX={SPACE.indent}>
          {viewIcons.length > 0 && <Box flexDirection="row" alignItems="center" flexShrink={0}>{viewIcons}</Box>}
          {/* Un numéro (« 47 », « #47 ») ou des mots du libellé, ouvertes et faites. L'app garde à
              un champ d'une ligne sa taille à elle, 180 px : sa case ne grandit pas, « Ranger… » vient juste après (RM-867). */}
          {Input && (
            <Box flexDirection="column" flexShrink={1} minWidth={0}>
              <Input
                key="search"
                placeholder="Chercher"
                value={search}
                submitLabel="↵"
                onInput={(value: string) => void updateSearchAtom($, () => value)}
                onSubmit={(value: string) => void updateSearchAtom($, () => value)}
              />
            </Box>
          )}
          {!Input && <Box flexGrow={1} />}
          {!tokensBelow && tokens}
          {!rangerBelow && <Box flexShrink={0}>{ranger()}</Box>}
        </Box>
        {(rangerBelow || tokensBelow) && (
          <Box key="tokens" flexDirection="row" flexWrap="wrap" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent}>
            {tokens}
            {rangerBelow && <Box flexShrink={0}>{ranger()}</Box>}
          </Box>
        )}
        {/* Sans liste (mobile), les filtres rares en boutons, repliés. */}
        {!Select && onlyList.length > 0 && (
          <Box key="only" flexDirection="column" paddingX={SPACE.indent}>
            <Button key="more-filters" plain dimColor label={moreFilters ? 'Moins de filtres' : 'Plus de filtres'} onPress={() => void setView($, v => ({ moreFilters: !v.moreFilters }))} />
            {moreFilters && onlyList.map(f => (
              <Button key={`only:${keyPart(f.key)}`} plain dimColor={!f.on} label={`${f.name} · ${f.n}`} onPress={f.run} />
            ))}
          </Box>
        )}
        {/* La barre de sélection (#316, maquette C) : à la place de la ligne de la liste tant qu'une tâche est
            choisie ; « Faites » coche les choisies, Éditer ouvre Date ▾ et Statut ▾ ; l'encart du calendrier et le bilan dessous. */}
        {/* Sinon, rien (RM-847) : le compte est sur la section et sur le dernier jeton. Restent la recherche et son
            « Effacer », le choix Faites | Annulées | À vérifier, et, sans liste (mobile), les replis en boutons. */}
        {asking.length > 0 ? confirmBar() : undoNow !== undefined ? undoBar() : sentNow !== undefined ? sentBar() : picked.length > 0 ? batchBar() : searching ? (
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" paddingX={SPACE.indent}>
            <Text size="caption" color={palette.text2} wrap="truncate-end">
              {searchSummary(foundOpen.length, foundDone.length - foundCancelled, search, SEARCH_MAX, foundCancelled)}
            </Text>
            <Button key="list-action" plain dimColor label="Effacer" onPress={clearSearch} />
          </Box>
        ) : kinds || foldsHere ? (
          <Box flexDirection="column" gap={SPACE.tight}>
            {kinds && <Box flexDirection="row" alignItems="center" paddingX={SPACE.indent}>{kindSelector()}</Box>}
            {foldsHere && (
              <Box key="folds" flexDirection="row" gap={SPACE.row} paddingX={SPACE.indent}>
                {plan.folds.map(f => <Button key={`fold:${keyPart(f.label)}`} plain dimColor label={f.label} onPress={f.run} />)}
              </Box>
            )}
          </Box>
        ) : null}
        {/* Le bilan du dernier lot (#316), sous la barre ou sous la ligne de la liste quand la sélection s'est vidée. */}
        {(view.batchNote ?? '') !== '' && (
          <Box key="batch-note" paddingX={SPACE.indent}>
            <Text size="caption" color={palette.text2} wrap="wrap">{view.batchNote}</Text>
          </Box>
        )}
      </Box>

      {titleNote !== '' && <Text color={palette.text2}>{titleNote}</Text>}
      {scanNote !== '' && <Text color={palette.text2}>{scanNote}</Text>}
      {searching && foundCount === 0 && <Text color={palette.text2}>Aucune task ne correspond.</Text>}
      {!searching && !showDone && !onHome && !asSubject && shown.length === 0 && (
        <Text color={palette.text2}>{theme && atHome ? "Tout est fait, rien n'est attendu." : chosen && attend === 'all' && axis === 'all' && who === 'all' ? (chosen[1] === 0 ? 'Rien en retard.' : chosen[0] === chosen[1] && chosen[0] < WHEN_LAST ? 'Rien ici : un jour libre.' : 'Rien ici.') : 'Aucune task ouverte pour ce filtre.'}</Text>
      )}

      {verifyView()}
      <Box flexDirection="column">
        {plan.groups.map(g => {
          const drawn = g.link ? bandLink(g.link) : g.page ? g.page.draw() : g.note !== undefined ? <Box key={idOf(g)} paddingX={SPACE.indent}><Text color={palette.text2}>{g.note}</Text></Box> : g.band ? bandRow(idOf(g), g.name, g.band.count, g.band.lead, g.band.axis, g.band.look, g.band.hex, g.band.pill) : section(idOf(g), g.name, g.tasks, plan.rowsOf.get(idOf(g)) ?? 0, g.lead, g.mark, g.block, g.bare, g.focus, plan.fromOf.get(idOf(g)), g.before)
          return g.title === undefined ? drawn : <Box key={`titled:${idOf(g)}`} flexDirection="column">{subTitle(idOf(g), g.title)}{drawn}</Box>
        })}
        {homeCards()}
      </Box>

      {/* La fin de la fenêtre des faites (#497, maquette A) : ce qui reste, et 14 jours de plus ; un dessin
          allégé par le plafond le dit dessous, au lieu de la carte d'erreur. */}
      {doneWin.rest > 0 && (
        <Box key="done-older" flexDirection="column" gap="xs">
          {Svg && <Svg source={ruleIcon(palette.border, wide)} alt="séparateur" height={1} />}
          <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={SPACE.row} paddingX={SPACE.indent}>
            <Text color={palette.text2} wrap="wrap">{`Plus anciennes : ${doneWin.rest} ${showCancelled ? 'annulée' : 'faite'}${doneWin.rest > 1 ? 's' : ''} sur ${doneWin.restDays} jour${doneWin.restDays > 1 ? 's' : ''}`}</Text>
            <Box key="done-older-row" {...rounded} flexShrink={0} paddingX={SPACE.indent} alignItems="center" backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }}>
              {corners(RADIUS.control, palette.bg)}
              <Button key="done-older" plain label={`Voir ${DONE_DAYS_STEP} jours de plus`} onPress={() => void setView($, () => ({ doneDays: doneDaysChosen + DONE_DAYS_STEP }))} />
            </Box>
          </Box>
          {doneDaysShown < doneDaysChosen && (
            <Box paddingX={SPACE.indent}>
              <Text size="caption" color={palette.text3} wrap="wrap">{`Dessin allégé pour l'app : ${doneDaysShown} jours au lieu de ${doneDaysChosen}.`}</Text>
            </Box>
          )}
        </Box>
      )}

      {/* Le pied (#138, puis #162, maquette B) : la roue des réglages, la version de cette session, et à droite
          « Rafraîchir », qui relit tout et la compare à la publiée, « Recharger » quand seule la session retarde, ou « Mettre à jour » quand l'app retarde sur le catalogue local (#178). */}
      <Box flexDirection="column" gap="xs">
        {Svg && <Svg source={ruleIcon(palette.border, wide)} alt="séparateur" height={1} />}
        <Box key="pane-foot" flexDirection="row" justifyContent="space-between" alignItems="center" paddingX={SPACE.indent}>
          {footLeft()}
          {versionCheck.action === 'reload' ? (
            <Box flexShrink={0} marginLeft={1}>
              <Button key="version-reload" variant="primary" label="Recharger" onPress={() => void reloadPlugin($)} />
            </Box>
          ) : versionCheck.action === 'update-local' ? (
            <Box flexShrink={0} marginLeft={1}>
              <Button key="version-update" variant="primary" label="Mettre à jour" onPress={() => void updateLocal($)} />
            </Box>
          ) : (
            <Box key="version-refresh-row" {...rounded} flexShrink={0} marginLeft={1} paddingX={SPACE.indent} alignItems="center" backgroundColor={palette.btn} hover={{ backgroundColor: palette.btnHover }}>
              {corners(RADIUS.control, palette.bg)}
              <Button key="version-refresh" plain label={versionCheck.state === 'checking' ? 'Rafraîchir…' : '↻ Rafraîchir'} onPress={() => void refreshAll($)} />
            </Box>
          )}
        </Box>
        {/* L'encart (#162) : pourquoi, puis le geste ; quand l'app retarde, le lien vers la page Plugins de claude.ai. */}
        {versionCheck.state === 'late' && versionCheck.gesture && (
          <Box paddingX={SPACE.indent}>
            <Box key="version-callout" {...rounded} paddingX={SPACE.indent} paddingY="xs" backgroundColor={palette.blockTint}>
              {corners(RADIUS.control, palette.bg)}
              <Text size="caption" color={palette.blockOn} wrap="wrap">
                {`${versionCheck.text} `}
                {versionCheck.action === 'open-plugins' && <Link href={PLUGINS_URL} label={PLUGINS_LINK} />}
                {versionCheck.action === 'open-plugins' ? ` ${versionCheck.gesture}.` : versionCheck.gesture}
              </Text>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  )
  const finish = (): RenderElement => {
    const drawn = page(list())
    if (typeof drawn === 'object' && drawn !== null && (!showDone || searching)) lighterDraws.set(drawn, lighter)
    return drawn
  }
  const lighter = (): RenderElement => {
    lineCap = paneLineCap
    drawnZones.clear()
    for (const id of zonesTaken) drawnZones.add(id)
    plan = planRows()
    planZones()
    return finish()
  }
  return finish()
}
