// Le chemin cloud du module (#484) : en VM claude.ai, le module reste muet (#457) sauf pour ce qui donne à la session
// les mêmes réglages et les mêmes rappels qu'au Mac, dits avec les gestes de la VM. Une couche entre `register.tsx`
// (seul à l'importer) et `socle.tsx` : les réglages ne viennent pas de `~/.claude/reglages-session.json`, que la VM
// n'a pas, mais de la ligne « Tes réglages de session » du brief, que `cloudPrefsOf` relit. Le chemin du Mac ne
// passe jamais ici. Son état est du module (des `let`), pas des atomes : un atome ne s'écrit que dans le fichier qui le déclare.
import type { EngineInterface, RenderElement } from 'claude-code'
import { addRepoOrder, archiveOrder, archiveReminder, cloudPersonWords, notifiedArchive } from './epingle'
import { clearMarks, compactPastThreshold, fromAgent, keepMarks, notePrintRun, pendingReminder, printRun, readMarks, setPendingReminder, storeGet, storeSet } from './socle'
import { noMarks, type MethodMarks } from './marques'
import { wakeWordOf } from './reveil-cloud'
import {
  isQuietLine,
  CLOUD_OTHER_REPO_RULE,
  DEFAULT_SESSION_PREFS,
  STEP_LIST_MIN_TOOLS,
  baseName,
  captureConsigneGaps,
  captureConsigneNoteText,
  captureTemplatePath,
  cloudConclusionGap,
  cloudPrCommentReminder,
  cloudPrefsOf,
  cloudProjectOf,
  cloudReadyGaps,
  cloudLanguageRelayGaps,
  cloudLanguageRelayReminder,
  cloudOffPrReminder,
  cloudReadyReminder,
  cloudReviewGap,
  cloudReviewReminder,
  cloudStepListReminder,
  changesCode,
  codeWithoutTests,
  crossProjectText,
  deferredReminder,
  delegationNote,
  designReminder,
  designSkills,
  findingReminder,
  type FormTrail,
  formAnswered,
  formCheck,
  formTrailAfter,
  freshFormTrail,
  isCodeEdit,
  isDesignSkill,
  isMethodSkill,
  isMockupPage,
  isPlanLine,
  methodReminder,
  projectStack,
  reviewNeeds,
  reviewSkillOf,
  offPrGaps,
  optimizationTableReminder,
  blockingPlanReminder,
  parseProjectConfig,
  person,
  plancheGap,
  plancheReminder,
  proposeTaskText,
  readsSource,
  responseTexts,
  reviewAsked,
  reviewLinkText,
  rulesPlan,
  closedSignal,
  sessionPrefsReminder,
  sessionPrefsShortText,
  sessionPrefsText,
  setPerson,
  shortRules,
  simpleModelReminder,
  sourceClaimReminder,
  sourceClaims,
  blockingPlanGaps,
  blockingPlanNote,
  sourceFirstReminder,
  voiceCallReminder,
  unreadableFindings,
  taskWork,
} from './parse'
import { cloudOutputsReminder, unnamedOutputs } from './livrables'
import { freshNotes, postsReport, reportText, resetGivenNotes, withReports } from './compte-rendu'
import { lessonGap, lessonReminder } from './lecon'
import { loadMessageRule } from './regle-message'
import { CLOUD_BASES, forgetOldTests, oldTestAfterWrite, oldTestsGap } from './vieux-tests'
import { secretInTree, secretShown, secretText, type Shown } from './secrets'
import { askedOf, awaitedAfterTurn, awaitedQuestions, questionLifted, questionsAsked, type AwaitMark } from './question-seule'
import type { Design, SessionPrefs } from './parse'

/** La clé du store où les réglages lus du brief survivent à une reprise de la VM ou à un rechargement du module. */
export const CLOUD_PREFS_KEY = 'cloud-prefs'

/** La clé du store où une liste d'étapes posée survit à un rechargement du module (RM-871, F284). */
export const CLOUD_LIST_KEY = 'cloud-step-list'

/** La clé du store où les questions sans réponse de cette session survivent à une reprise de la VM (RM-902). */
export const CLOUD_AWAITS_KEY = 'cloud-awaits'

/** Les réglages lus du brief : de quoi redire le bloc entier et les rappels aux messages suivants. */
type CloudKnown = { prefs: SessionPrefs; error?: string; who?: string; project?: string }

let known: CloudKnown | undefined
/** Le design system et la roadmap du dépôt, lus une fois (`.claude/roadmap.json`). */
let repo: { design?: Design; roadmap: boolean; boite?: string; code?: boolean; line?: string } | undefined
/** Le bloc entier déjà donné ('' : aucun). */
let given = ''
/** La mémoire de `rulesPlan` : les règles entières ou la ligne courte. */
let rulesMemo = ''
/** Le message qui ouvre le tour a porté les rappels du précédent : ceux-là ne se redisent pas deux tours de suite. */
let carried = false
/** Les faits de la session, d'un tour à l'autre : une liste d'étapes posée, les skills lancées, les HEAD déjà rappelés pour la méthode. */
let planned = false
let skills: string[] = []
const methodAsked = new Set<string>()
/** Les skills de relecture déjà rappelées (#737) : une fois par skill et par session, remis à zéro avec `skills`. */
const reviewSkillsAsked = new Set<string>()
/** RM-732 : `skills` et ces deux rappels se gardent au fichier des marques ; la session dont il a été lu, et sa lecture. */
let marksRead: { id: string; done: Promise<void> } | undefined

const cloudMarks = (): MethodMarks => ({ ...noMarks(), skills, methodAsked: [...methodAsked], reviewAsked: [...reviewSkillsAsked] })

/** Reprend les marques du fichier, une fois par session, en plus de celles déjà en mémoire. */
async function loadCloudMarks($: EngineInterface): Promise<void> {
  const id = await Promise.resolve().then(() => $.session.id()).catch(() => undefined)
  if (id === undefined) return
  if (marksRead?.id !== id) {
    marksRead = {
      id,
      done: readMarks($, id).then(kept => {
        skills = [...new Set([...kept.skills, ...skills])]
        for (const h of kept.methodAsked) methodAsked.add(h)
        for (const s of kept.reviewAsked) reviewSkillsAsked.add(s)
      }),
    }
  }
  await marksRead.done
}
/** Les documents neufs déjà rappelés (RM-299) : une fois chacun par session. */
const outputsAsked = new Set<string>()
/** Le rappel de la leçon (RM-732) déjà donné : une fois par session. */
let lessonSaid = false
/** #709 : la session a lu ou écrit « ligne close par Maestro » sur GitHub ; son récap ✅ n'a pas à le redire. */
let closedRead = false
/** Le tour du fil principal : ce que ses outils et ses messages ont fait, pour le rappel de fin de tour. */
type CloudTurn = {
  id: string
  stopRan: boolean
  head?: string
  tools: number
  reads: number
  edited: Set<string>
  agentCalls: number
  prComment: boolean
  /** #761 : la PR fusionnée par la session dans ce tour, un commentaire posté depuis, et le corps de chaque commentaire du tour (illisible : `undefined`). */
  merged: boolean
  postedAfterMerge: boolean
  posted: (string | undefined)[]
  asked: boolean
  text: string
  mockup?: { what: string; page: string }
  /** RM-443 : les mots de la personne et le rappel « · archivage » du message qui a ouvert le tour. */
  said: string
  reminder: boolean
  /** Le fil principal a déjà lancé un outil dans ce tour : une notification lue ensuite ne l'a pas ouvert. */
  acted: boolean
}
const freshTurn = (): CloudTurn => ({ id: '', stopRan: false, tools: 0, reads: 0, edited: new Set(), agentCalls: 0, prComment: false, merged: false, postedAfterMerge: false, posted: [], asked: false, text: '', said: '', reminder: false, acted: false })
let turn: CloudTurn = freshTurn()
/** RM-443 : ce que porte le dernier message envoyé, repris par le seul tour que ce message ouvre. */
let opening: { text: string; said: string; reminder: boolean } | undefined
/** Les derniers messages d'une autre session ou d'un plugin : recouverts par un autre, ils n'ouvrent rien non plus. */
let foreign: string[] = []
/** RM-902 : les questions sans réponse ; `undefined`, pas encore lues du store. */
let awaited: AwaitMark | 'aucune' | undefined

async function readAwaited($: EngineInterface): Promise<AwaitMark | undefined> {
  if (awaited === undefined) {
    const kept = await storeGet($, CLOUD_AWAITS_KEY).catch(() => undefined)
    awaited = awaitedQuestions(kept).length > 0 ? (kept as AwaitMark) : 'aucune'
  }
  return awaited === 'aucune' ? undefined : awaited
}

async function keepAwaited($: EngineInterface, mark: AwaitMark | undefined): Promise<void> {
  const before = await readAwaited($)
  if (before === undefined && mark === undefined) return
  awaited = mark ?? 'aucune'
  await storeSet($, CLOUD_AWAITS_KEY, (mark ?? false) as never).catch(() => undefined)
}

/** Une fin de tour, ou un formulaire qui s'affiche : ses questions s'ajoutent à celles qui attendent. */
async function noteAwaited($: EngineInterface, questions: readonly string[], lifted = false): Promise<void> {
  const next = awaitedAfterTurn(await readAwaited($), { questions, lifted }, Date.now())
  await keepAwaited($, next)
}

/** Ce que la session fait avant de lire ses notifications sans avoir commencé son travail. */
const BEFORE_WORK = new Set(['ToolSearch', 'TaskCreate', 'TaskUpdate', 'TaskList'])
// #756, RM-838 : ce que le garde du formulaire retient.
let trail: FormTrail = freshFormTrail()

function knownOf(value: unknown): CloudKnown | undefined {
  if (value === null || typeof value !== 'object') return undefined
  const v = value as { prefs?: unknown; error?: unknown; who?: unknown; project?: unknown }
  const p = v.prefs
  if (p === null || typeof p !== 'object') return undefined
  const b = (key: keyof SessionPrefs): boolean => {
    const x = (p as Record<string, unknown>)[key]
    return typeof x === 'boolean' ? x : DEFAULT_SESSION_PREFS[key]
  }
  return {
    prefs: { questions: b('questions'), adhd: b('adhd'), francais: b('francais') },
    ...(typeof v.error === 'string' ? { error: v.error } : {}),
    ...(typeof v.who === 'string' ? { who: v.who } : {}),
    ...(typeof v.project === 'string' ? { project: v.project } : {}),
  }
}

/** Les réglages du brief : ceux du message s'il les porte (gardés en mémoire et au store), sinon ceux déjà lus, sinon ceux du store. */
async function learn($: EngineInterface, text: string | undefined): Promise<CloudKnown | undefined> {
  await loadMessageRule($)
  const line = cloudPrefsOf(text)
  const project = cloudProjectOf(text)
  if (line || project !== undefined) {
    const next: CloudKnown = {
      prefs: line?.prefs ?? known?.prefs ?? { ...DEFAULT_SESSION_PREFS },
      ...(line?.error ? { error: 'fichier des réglages illisible' } : known?.error && !line ? { error: known.error } : {}),
      ...((line?.who ?? known?.who) ? { who: (line?.who ?? known?.who) as string } : {}),
      ...((project ?? known?.project) ? { project: (project ?? known?.project) as string } : {}),
    }
    known = next
    try {
      await storeSet($, CLOUD_PREFS_KEY, next as never)
    } catch {
      // store illisible : les réglages restent en mémoire
    }
  } else if (known === undefined) {
    try {
      known = knownOf(await storeGet($, CLOUD_PREFS_KEY))
    } catch {
      // store illisible : les défauts
    }
  }
  if (known?.who) setPerson([known.who])
  return known
}

/** Le design system du dépôt (`.claude/roadmap.json`, lu comme au Mac) et la présence d'une roadmap ; lu une fois. */
async function readRepo($: EngineInterface, project: string | undefined): Promise<{ design?: Design; roadmap: boolean; boite?: string; code?: boolean; line?: string }> {
  if (repo !== undefined) return repo
  let design: Design | undefined
  let found = false
  let boite: string | undefined
  let code: boolean | undefined
  let line: string | undefined
  try {
    const root = await $.session.root()
    const text = await $.fs.read(`${root}/.claude/roadmap.json`)
    found = text !== undefined
    const source = text === undefined ? undefined : parseProjectConfig(text, root, { name: project ?? 'projet', me: [] })
    design = source?.design
    boite = source?.boite
    line = source?.rangement?.ligne
    if (source) code = taskWork(source) !== 'projet'
  } catch {
    // dépôt sans fichier, ou illisible : pas de design system lu
  }
  repo = { ...(design ? { design } : {}), ...(boite ? { boite } : {}), ...(code !== undefined ? { code } : {}), ...(line !== undefined ? { line } : {}), roadmap: found || project !== undefined }
  return repo
}

/** RM-740 : un appel qui afficherait un secret n'est pas lancé, sauf dans un dépôt sans code. Sans fichier nommé, aucun appel au moteur. */
export async function cloudSecrets<E extends Shown, R extends Ran>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const file = secretShown(e)
  const refusal = file !== undefined ? secretText(file) : await secretInTree($, e)
  if (refusal !== undefined && !(await cloudWithoutCode($))) return { deny: refusal } as R
  return next(e)
}

/** RM-740 : le dépôt de la session est-il déclaré sans code ? Les gardes des secrets et des vieux tests s'y taisent. */
async function cloudWithoutCode($: EngineInterface): Promise<boolean> {
  try {
    await learn($, undefined)
    return (await readRepo($, known?.project)).code === false
  } catch {
    return false
  }
}

type Submit = { text?: string; context?: readonly string[]; origin?: unknown }

/**
 * `prompt.submit` en cloud : les réglages entiers au premier message, puis les rappels de chaque message
 * (`rulesPlan` : les règles en entier, ou leur ligne courte), comme `register.tsx` au Mac. Le texte du message ne change pas.
 */
export async function cloudSubmit<E extends Submit, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const origin = (e.origin as { kind?: string } | undefined)?.kind
  opening = { text: (e.text ?? '').trim(), said: cloudPersonWords(e.text, origin), reminder: archiveReminder(e.text, undefined, origin) }
  if ((origin === 'peer' || origin === 'plugin' || origin === 'task-notification') && !opening.reminder && opening.text !== '') foreign = [...foreign.slice(-19), opening.text]
  // RM-902 : un mot de la personne répond à ce qui attendait ; le rappel « · archivage », sans origine, n'en est pas un.
  if (opening.said.trim() !== '' && !opening.reminder) await keepAwaited($, undefined)
  // #709 : un événement de PR porte le commentaire de Maestro ; le brief, qui cite la même phrase, nomme son projet.
  if (cloudProjectOf(e.text) === undefined && closedSignal(e.text)) closedRead = true
  const texts: string[] = []
  // Le rappel laissé par la fin du tour d'avant, en tête (#140, RM-906).
  if (pendingReminder !== undefined) {
    texts.push(deferredReminder(pendingReminder))
    setPendingReminder(undefined)
    carried = true
  }
  try {
    const k = (await learn($, e.text)) ?? { prefs: { ...DEFAULT_SESSION_PREFS } }
    const { design, roadmap, boite, code } = await readRepo($, k.project)
    const travail = code === false ? 'projet' : 'code'
    const block = sessionPrefsText(k.prefs, k.error, k.project, design, roadmap, true, travail)
    if (block !== given) {
      texts.push(block)
      given = block
    }
    const kind = k.project !== undefined ? 'child' : 'solo'
    const plan = rulesPlan(rulesMemo, `${kind}|${k.prefs.adhd}|${roadmap}`)
    rulesMemo = plan.next
    if (plan.full) {
      // Le bloc donné à l'instant porte déjà la ligne des outils (RM-906, RM-910).
      const reminder = texts.includes(block) ? undefined : sessionPrefsReminder(k.prefs, travail)
      if (reminder !== undefined) texts.push(reminder)
      texts.push(simpleModelReminder(), sourceFirstReminder(), voiceCallReminder(boite), optimizationTableReminder(), blockingPlanReminder())
      if (roadmap) texts.push(proposeTaskText(kind, true, travail), reviewLinkText(kind, true, travail), crossProjectText(true, travail))
    } else texts.push(...shortRules(false, k.prefs, roadmap, true, travail))
  } catch {
    // réglages ou état illisibles : le message passe sans eux
  }
  return next(texts.length === 0 ? e : { ...e, context: [...(e.context ?? []), ...texts] })
}

/**
 * `session.start` en cloud (F380) : le clone de la VM n'a pas `origin/HEAD`, et la skill `security-review` de Claude Code
 * échoue sans elle. Posée sur la branche par défaut que donne le dépôt distant, sans retenir le démarrage.
 */
export async function cloudStart<E, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  void setOriginHead($).catch(() => undefined)
  await notePrintRun($, e)
  return next(e)
}

async function setOriginHead($: EngineInterface): Promise<void> {
  const root = await $.session.root()
  const has = await $.process.run(['git', '-C', root, 'symbolic-ref', '-q', 'refs/remotes/origin/HEAD'], { timeoutMs: 5_000 })
  if (has.exitCode !== 0) await $.process.run(['git', '-C', root, 'remote', 'set-head', 'origin', '--auto'], { timeoutMs: 15_000 })
}

type Start = { source?: string }
type Started = { additionalContext?: readonly string[] }

/**
 * `classic.SessionStart` en cloud : une compaction redonne le bloc court des réglages (#665) et les règles en entier
 * au message suivant ; un autre départ n'ajoute rien (les réglages viennent du brief, que le premier message porte).
 */
export async function cloudSessionStart<E extends Start, R extends Started>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const result = await next(e)
  if (e.source !== 'compact') return result
  try {
    // Sans ligne de réglages au brief, le premier message a donné les défauts : la compaction les redonne (RM-910).
    const k = (await learn($, undefined)) ?? (given === '' ? undefined : { prefs: { ...DEFAULT_SESSION_PREFS } as SessionPrefs, error: undefined, project: undefined })
    if (k === undefined) return result
    const { design, roadmap, code } = await readRepo($, k.project)
    const travail = code === false ? 'projet' : 'code'
    given = sessionPrefsText(k.prefs, k.error, k.project, design, roadmap, true, travail)
    rulesMemo = ''
    return { ...result, additionalContext: [...(result.additionalContext ?? []), sessionPrefsShortText(k.prefs, k.error, k.project, design, roadmap, true, travail)] }
  } catch {
    return result
  }
}

/** `session.end` en cloud : un /clear oublie ce qui a été donné, le message suivant redonne les réglages et les règles. */
export async function cloudSessionEnd<E extends { reason?: string; sessionId?: string }, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  if (e.reason === 'clear') {
    given = ''
    rulesMemo = ''
    setPendingReminder(undefined)
    carried = false
    planned = false
    await keepAwaited($, undefined)
    await storeSet($, CLOUD_LIST_KEY, false as never).catch(() => undefined)
    skills = []
    methodAsked.clear()
    reviewSkillsAsked.clear()
    outputsAsked.clear()
    forgetOldTests()
    lessonSaid = false
    closedRead = false
    marksRead = undefined
    await clearMarks($, e.sessionId)
    turn = freshTurn()
    opening = undefined
    foreign = []
    trail = freshFormTrail()
  }
  return next(e)
}

// --- Les rappels de fin de tour (#484) : les mêmes que ceux du Mac, ceux qui ont un sens en VM, dits avec ses gestes ---

type RenderMessage = Parameters<EngineInterface['ui']['resolve']>[0] & { props: { text: string } }
type Ran = { deny?: string; isError?: boolean; block?: string }

/** `turn.start` en cloud : le tour du fil principal repart de zéro, et son HEAD de départ se note pour les commits du tour. */
export async function cloudTurnStart<E extends { agentId?: unknown; turnId?: string; text?: string }, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  if (e.agentId === undefined) {
    turn = freshTurn()
    resetGivenNotes(carried)
    trail = freshFormTrail(trail.turns + 1)
    turn.id = e.turnId ?? ''
    carried = false
    // Le message envoyé n'ouvre ce tour que s'il en porte le texte (l'app peut y joindre un bloc). Sinon, le tour ne
    // tient que le rappel de son propre texte : un message arrivé en cours de tour ne sert pas à un autre.
    const text = (e.text ?? '').trim()
    const opened = opening !== undefined && (opening.text === '' ? text === '' : text.includes(opening.text)) ? opening : undefined
    turn.said = opened?.said ?? ''
    turn.reminder = opened?.reminder ?? (!foreign.some(f => text.includes(f)) && archiveReminder(e.text))
    opening = undefined
    turn.head = await headOf($)
  }
  return next(e)
}

/** HEAD du dépôt de la session ; hors dépôt git ou en échec, rien. */
async function headOf($: EngineInterface): Promise<string | undefined> {
  try {
    const ran = await $.process.run(['git', '-C', await $.session.root(), 'rev-parse', 'HEAD'])
    return ran.exitCode === 0 ? ran.stdout.trim() : undefined
  } catch {
    return undefined
  }
}

/**
 * La personne a-t-elle demandé ce geste dans ce tour, de ses propres mots ? `wanted` juge les mots seuls du message qui
 * a ouvert le tour (`''` : aucun). Un réveil, une autre session ou un message arrivé en cours de tour ne demandent rien.
 */
export function askedThisTurn(wanted: (words: string) => boolean): boolean {
  return wanted(turn.said)
}

/** L'archivage par le serveur des sessions cloud ou par celui de l'app. */
const ARCHIVE_TOOL = /^mcp__(?:claude-code-remote|ccd_session_mgmt)__archive_session$/

/** RM-443, lot F : le refus, avec le geste. */
const ARCHIVE_REFUSAL =
  "Refusé (RM-443) : une session cloud ne s'archive pas dans le tour de sa conclusion, qui ne serait jamais vue. Pose un rappel `send_later` d'une minute, nommé « #N · archivage », dont le message commence lui aussi par « #N · archivage » (N : ta task). Écris ta conclusion en dernier, sans outil après elle. Appelle `archive_session` au tour du rappel. La demande de la personne, de ses mots, l'ouvre aussi. Sous-agent : n'archive pas, rends la main."

const awaitedRefusal = (questions: readonly string[]): string =>
  `Refusé (RM-902) : ${questions.map(q => `« ${q.replace(/[`\s]+/g, ' ').slice(0, 200)} »`).join(' ; ')} attend encore la réponse de ${person()}. La session s'archive après sa réponse, sur sa demande, ou quand tu écris « Question levée : … » avec la raison.`

/** L'appel vise-t-il cette session : sans `session_id`, « self », ou son identifiant d'ici (`cse_…` et `session_…` se valent). */
async function targetsHere($: EngineInterface, target: unknown): Promise<boolean> {
  if (typeof target !== 'string' || target === '' || target === 'self') return true
  const bare = (id: string) => id.replace(/^(?:session|cse)_/, '')
  const here = await Promise.all([
    Promise.resolve().then(() => $.session.id()).catch(() => undefined),
    Promise.resolve().then(() => $.env.get('CLAUDE_CODE_REMOTE_SESSION_ID')).catch(() => undefined),
  ])
  return here.some(id => typeof id === 'string' && id !== '' && bare(id) === bare(target))
}

/** Une rangée vide, à la place d'un message que la personne n'a pas à lire : la ligne fixe d'un réveil sans suite (RM-906). */
export function hiddenRow(el: ReturnType<EngineInterface['ui']['resolve']>): RenderElement {
  const { Box } = el
  return <Box />
}

/** Un message dessiné en VM : seule la ligne fixe d'un réveil sans suite se cache (RM-906) ; tout autre garde le dessin de l'app. */
export function cloudMessage<R>($: EngineInterface, e: RenderMessage, next: (e: RenderMessage) => R | Promise<R>): R | Promise<R> | RenderElement {
  return isQuietLine(e.props.text) ? hiddenRow($.ui.resolve(e)) : next(e)
}

/**
 * Les outils du tour, ceux du modèle de la session seule (ni sous-agent, ni appel d'un plugin) : leur compte, les sources
 * lues, la liste d'étapes posée (`TaskCreate`, `TaskUpdate`), le commentaire de PR posté.
 */
export async function cloudToolCall<E extends { tool?: unknown }, R extends Ran>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const tool = e.tool
  const model = (next as unknown as { origin?: { plugin?: unknown } }).origin?.plugin === 'engine' && typeof tool === 'string'
  const own = model && !fromAgent(e)
  // RM-443, lot F : avant l'appel, sous-agents compris.
  if (model && ARCHIVE_TOOL.test(tool as string) && (fromAgent(e) || !(turn.reminder || askedThisTurn(archiveOrder)))) {
    if (await targetsHere($, (e as { session_id?: unknown }).session_id)) return { deny: ARCHIVE_REFUSAL } as R
  }
  // RM-902 : le rappel « · archivage » attend la réponse à une question, même posée avant le dernier message.
  if (own && ARCHIVE_TOOL.test(tool as string) && (turn.reminder || !askedThisTurn(archiveOrder))) {
    const waits = awaitedQuestions(await readAwaited($))
    if (waits.length > 0 && (await targetsHere($, (e as { session_id?: unknown }).session_id))) return { deny: awaitedRefusal(waits) } as R
  }
  // RM-443, lot J : avant la carte d'accès de l'app, sous-agents compris.
  if (model && /add_repo$/.test(tool as string) && (fromAgent(e) || !askedThisTurn(addRepoOrder))) return { deny: CLOUD_OTHER_REPO_RULE } as R
  const first = own && !turn.acted
  if (own && !BEFORE_WORK.has(tool as string)) turn.acted = true
  const listTool = tool === 'TaskCreate' || tool === 'TaskUpdate'
  if (own) {
    if (listTool) {
      if (!planned) await storeSet($, CLOUD_LIST_KEY, true as never).catch(() => undefined)
      planned = true
    } else turn.tools += 1
  }
  const result = await next(e)
  if (own && result.deny === undefined && result.isError !== true) {
    // La VM remet un rappel par ses notifications : lu en premier geste, c'est lui qui a ouvert le tour.
    if (first && tool === 'ReadNotifications' && notifiedArchive(String((result as { text?: unknown }).text ?? ''))) turn.reminder = true
    if (readsSource(tool as string, true)) turn.reads += 1
    const posted = postsReport(tool as string, e as { command?: unknown })
    if (posted) {
      // Sans PR (mission sans code), le bloc `ROADMAP` en tient lieu (RM-906).
      turn.prComment = true
      turn.postedAfterMerge = true
      turn.posted.push(await reportText($, tool as string, e as { command?: unknown; body?: unknown }))
    }
    // #709 : « ligne close par Maestro », lu sur GitHub par la session ou écrit par elle sur sa PR.
    if (/^mcp__.*(?:comment|pull_request)/i.test(tool as string) || (tool === 'Bash' && /\bgh\b/.test(String((e as { command?: unknown }).command ?? '')))) {
      const ran = result as { text?: unknown; result?: { stdout?: unknown } }
      if (closedSignal([ran.text, ran.result?.stdout, turn.posted.at(-1)].filter(t => typeof t === 'string').join('\n'))) closedRead = true
    }
    // #761 : une fusion de PR faite par la session elle-même (gh pr merge, ou l'outil GitHub).
    const command = (e as { command?: unknown }).command
    if ((tool === 'Bash' && typeof command === 'string' && /\bgh\b[^|;&\n]*\bpr\s+merge\b/.test(command)) || /^mcp__.*merge_pull_request$/.test(tool as string)) {
      turn.merged = true
      turn.postedAfterMerge = false
    }
    // RM-906 : ce qui manque se dit ici, avant le message de fin, plus jamais après lui.
    const notes = posted ? await readyNotes($, turn.posted.at(-1)).catch(() => []) : isWrapUp(tool as string) ? await workNotes($).catch(() => []) : []
    const fresh = freshNotes(notes)
    if (fresh.length > 0) return { ...result, context: [...((result as { context?: readonly string[] }).context ?? []), ...fresh] }
  }
  return result
}

/** La boîte de fin, celle de la VM ou celle de l'app : le message la suit. */
const isWrapUp = (tool: string): boolean => tool === 'WrapUp' || /^mcp__.*__wrap_up$/.test(tool)

/** Un fichier édité par le fil principal : de quoi le rappel de déléguer et celui de design. */
export async function cloudEdit<E extends { agentId?: unknown; file_path?: unknown; notebook_path?: unknown }, R extends Ran>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  // RM-740 : un test déjà livré qui perd des lignes se signale, sous-agents compris.
  const result = await oldTestAfterWrite($, await next(e), e.file_path, CLOUD_BASES, () => cloudWithoutCode($))
  if (e.agentId !== undefined || result.deny !== undefined || result.isError === true) return result
  const path = typeof e.file_path === 'string' ? e.file_path : typeof e.notebook_path === 'string' ? e.notebook_path : undefined
  if (path === undefined) return result
  if (isCodeEdit(path)) turn.edited.add(path)
  if (isMockupPage(path)) turn.mockup = { what: `\`${baseName(path)}\``, page: path }
  return result
}

/** Un appel du fil principal à un sous-agent dispense du rappel de déléguer (#327). */
export async function cloudAgent<E extends { agentId?: unknown }, R>(_$: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  if (e.agentId === undefined) turn.agentCalls += 1
  return next(e)
}

/**
 * Un formulaire posé par le fil principal (#756) : le garde du lien avant le formulaire, sur le texte du tour depuis le
 * dernier formulaire (vidé ici, refusé ou non), et un choix demandé dans le tour pour le rappel de la planche, refusé ou non.
 * Un sous-agent passe sans garde : il n'a pas de texte de tour.
 */
export async function cloudAsk<E extends { agentId?: unknown }, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  if (e.agentId !== undefined) return next(e)
  const { gate, next: after } = await formCheck(trail, e, true, () => $.session.messages({ last: 80 }))
  trail = after
  // Le choix tenté compte pour la planche même refusé : son rappel dit ce que le refus ne voit pas, les versions de la page (#671).
  turn.asked = true
  if (gate) return gate as unknown as R
  // RM-871 : un message arrivé pendant le formulaire se relit avant d'agir.
  const before = await readAwaited($)
  await noteAwaited($, askedOf(e).map(q => q.question))
  const ran = await next(e)
  if ((ran as Ran).deny === undefined && (ran as Ran).isError !== true) await keepAwaited($, before)
  return formAnswered(ran as object) as R
}

/** Le texte des réponses du fil principal, gardé pour le tour (60 000 derniers signes), comme au Mac. */
export function cloudAppend<E extends { agentId?: unknown }, R>(_$: EngineInterface, e: E, next: (e: E) => R | Promise<R>): R | Promise<R> {
  if (e.agentId === undefined) {
    const content = (e as { message?: { content?: unknown } }).message?.content
    // Blocs `thinking` compris : sous Opus, l'app y garde parfois la phrase qui porte le lien de la planche (RM-871, F171).
    const texts = responseTexts(content)
    if (texts.length > 0) turn.text = [turn.text, ...texts].filter(t => t !== '').join('\n\n').slice(-60_000)
    // #756 : le lien du formulaire se lit aussi dans les blocs `thinking`.
    trail = formTrailAfter(trail, content)
  }
  return next(e)
}

/** Une skill lancée (outil Skill, `skill.prompt`, commande) : une skill de méthode ou de design compte pour les rappels. */
export async function cloudSkill<E extends { skill?: unknown; command?: unknown }, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const name = typeof e.skill === 'string' ? e.skill : typeof e.command === 'string' ? e.command : undefined
  if (name !== undefined && !skills.includes(name)) {
    skills.push(name)
    await keepMarks($, cloudMarks())
  }
  return next(e)
}

/** `classic.Stop` en cloud : le rappel de fin de tour se garde pour le message suivant, une fois par tour ; rien ne relance le modèle (RM-906). */
export async function cloudStop<E extends { stop_hook_active?: boolean; last_assistant_message?: string }, R extends Ran>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  turn.stopRan = true
  const result = await next(e)
  if (e.stop_hook_active !== true && result.block === undefined) await keepReminder($, e.last_assistant_message)
  return result
}

/** Le rappel de fin de tour, gardé pour le message suivant ; état du tour illisible : pas de rappel. */
async function keepReminder($: EngineInterface, last: string | undefined): Promise<void> {
  const block = await cloudEndOfTurn($, last).catch(() => undefined)
  if (block !== undefined) setPendingReminder(block)
}

/** `turn.complete` en cloud : Stop sauté (sec-default), le rappel se calcule ici (#140). */
export async function cloudTurnComplete<E extends { agentId?: unknown; turnId?: string; reason?: string; answer?: string; isAborted?: boolean }, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const result = await next(e)
  if (e.agentId !== undefined) return result
  // Le tour du rappel « · archivage » ne se compacte pas : la session s'en va (RM-443).
  const leaving = turn.reminder
  if (e.turnId === turn.id && !turn.stopRan && e.reason === 'answer') await keepReminder($, e.answer)
  if (e.reason === 'answer' && !e.isAborted) await noteAwaited($, questionsAsked(e.answer), questionLifted(e.answer))
  // RM-443, lot G : au-delà du seuil, la VM se compacte comme le Mac (#657), aux mêmes conditions.
  if (e.reason === 'answer' && !e.isAborted && !leaving) await compactPastThreshold($)
  return result
}

/** Les fichiers des commits du tour (chaîne principale, sans les merges qui apportent le travail des autres). */
async function turnFiles($: EngineInterface, root: string, before: string, now: string): Promise<string[] | undefined> {
  const log = await $.process.run(['git', '-C', root, 'log', '--first-parent', '--no-merges', '--format=', '--name-only', `${before}..${now}`])
  if (log.exitCode !== 0) return undefined
  return [...new Set(log.stdout.split('\n').map(l => l.trim()).filter(l => l !== ''))]
}

/** Un `plan.md` sous `docs/plans/` change-t-il sur la branche (contre `origin/main`, la VM n'a pas `main`) ou en attente ? */
async function planChanged($: EngineInterface, root: string): Promise<boolean> {
  const branch = await $.process.run(['git', '-C', root, 'diff', '--name-only', 'origin/main...HEAD'])
  if (branch.exitCode !== 0) throw new Error('git illisible')
  if (branch.stdout.split('\n').some(isPlanLine)) return true
  const pendingFiles = await $.process.run(['git', '-C', root, 'status', '--porcelain'])
  return pendingFiles.exitCode === 0 && pendingFiles.stdout.split('\n').some(isPlanLine)
}

/** Les fichiers que la branche ajoute à `origin/main` ; `quotepath=off` : un chemin accentué reste lisible. */
async function addedFiles($: EngineInterface, root: string): Promise<string[]> {
  const diff = await $.process.run(['git', '-c', 'core.quotepath=off', '-C', root, 'diff', '--name-only', '--diff-filter=A', 'origin/main...HEAD'])
  if (diff.exitCode !== 0) return []
  return diff.stdout.split('\n').map(l => l.trim()).filter(l => l !== '')
}

/** Les fichiers de la branche contre `origin/main` et ceux pas encore commités ; git en échec, rien. */
async function branchFiles($: EngineInterface, root: string): Promise<string[] | undefined> {
  const diff = await $.process.run(['git', '-c', 'core.quotepath=off', '-C', root, 'diff', '--name-only', 'origin/main...HEAD'])
  const status = await $.process.run(['git', '-c', 'core.quotepath=off', '-C', root, 'status', '--porcelain', '--untracked-files=all'])
  if (diff.exitCode !== 0 || status.exitCode !== 0) return undefined
  return [...diff.stdout.split('\n'), ...status.stdout.split('\n').map(l => l.slice(3).replace(/^.* -> /, ''))].map(l => l.trim()).filter(l => l !== '')
}

/** L'état du travail d'une VM, sans lire le message : dit à la boîte de fin, sinon en fin de tour (RM-906). */
async function workNotes($: EngineInterface): Promise<(string | undefined)[]> {
  const notes: (string | undefined)[] = []
  const { root, now, commits } = await whereNow($)
  await loadCloudMarks($)
  // La méthode : les commits du tour touchent du code sans test, ou aucune skill de méthode n'a été lancée. Une fois par HEAD.
  try {
    if (root !== undefined && commits && !methodAsked.has(now as string)) {
      const files = await turnFiles($, root, turn.head as string, now as string)
      if (files !== undefined) {
        const code = changesCode(files)
        // #737 : la skill de relecture qui va avec les fichiers, une fois par skill et par session.
        const stack = projectStack(await $.fs.read(`${root}/package.json`).catch(() => undefined))
        const needs = reviewNeeds(files, stack).filter(n => !skills.some(s => reviewSkillOf(s) === n.skill) && !reviewSkillsAsked.has(n.skill))
        if (code || needs.length > 0) {
          const note = methodReminder(codeWithoutTests(files), code && !skills.some(isMethodSkill), undefined, undefined, needs)
          if (note) {
            methodAsked.add(now as string)
            for (const n of needs) reviewSkillsAsked.add(n.skill)
            await keepMarks($, cloudMarks())
            notes.push(note)
          }
        }
      }
    }
  } catch {
    // git illisible : pas de rappel de méthode
  }
  // Chaque fin de tour d'un tour de travail se dit en un commentaire de la PR : seulement dans une session de tâche,
  // dont le brief nomme le projet ; une session cloud ouverte à la main n'a pas de PR à tenir.
  await learn($, undefined).catch(() => undefined)
  if (known?.project !== undefined && (turn.tools >= STEP_LIST_MIN_TOOLS || commits) && !turn.prComment && !(await cloudWithoutCode($))) notes.push(cloudPrCommentReminder())
  // Design : une maquette écrite dans le tour.
  if (turn.mockup !== undefined) {
    const design = (await readRepo($, known?.project).catch(() => undefined))?.design
    if (!skills.some(s => isDesignSkill(s, designSkills(design)))) notes.push(designReminder(turn.mockup.what, designSkills(design), Array.isArray(design)))
  }
  return notes
}

/** Le dépôt de la session, son HEAD, et si le tour a commité ; hors dépôt, rien. */
async function whereNow($: EngineInterface): Promise<{ root?: string; now?: string; commits: boolean }> {
  try {
    const root = await $.session.root()
    const now = await headOf($)
    return { root, ...(now !== undefined ? { now } : {}), commits: turn.head !== undefined && now !== undefined && now !== turn.head }
  } catch {
    return { commits: false }
  }
}

/** Ce qui manque au compte rendu posté, quand il se dit prêt, et ses findings illisibles (RM-906). */
async function readyNotes($: EngineInterface, text: string | undefined): Promise<(string | undefined)[]> {
  if (text === undefined) return []
  const notes: (string | undefined)[] = [findingReminder(unreadableFindings(text))]
  if (wakeWordOf(text) !== 'ready') return notes
  await learn($, undefined).catch(() => undefined)
  const { root } = await whereNow($)
  const withCode = !(await cloudWithoutCode($))
  // Lus une fois, pour « Essayé en vrai » (RM-844 : réclamé si la branche change du code) et pour la leçon (RM-732).
  const files = withCode && root !== undefined ? await branchFiles($, root).catch(() => undefined) : undefined
  if (withCode) notes.push(cloudReadyReminder(cloudReadyGaps(text, files && changesCode(files))))
  const all = turn.posted.filter(p => p !== undefined).join('\n\n')
  // RM-740 : un test déjà livré et changé se nomme.
  if (withCode && root !== undefined) notes.push(await oldTestsGap($, root, CLOUD_BASES, all))
  // RM-299 : les documents neufs de la branche se nomment, sinon Maestro ne les pose pas sur la ligne.
  if (root !== undefined && known?.project !== undefined) {
    try {
      const paths = unnamedOutputs(await addedFiles($, root), text, withCode).filter(p => !outputsAsked.has(p))
      if (paths.length > 0) {
        notes.push(cloudOutputsReminder(paths, withCode))
        for (const p of paths) outputsAsked.add(p)
      }
    } catch {
      // git illisible : pas de rappel
    }
  }
  // La leçon d'un outil en défaut (RM-732).
  if (!lessonSaid && files !== undefined) {
    const line = (await readRepo($, known?.project).catch(() => undefined))?.line
    const phrase = lessonGap({ text: all, files, ...(line !== undefined ? { line } : {}) })
    if (phrase !== undefined) {
      lessonSaid = true
      notes.push(lessonReminder(phrase, line))
    }
  }
  return notes
}

/**
 * Le rappel de fin de tour d'une VM, ou rien : ceux du Mac qui ont un sens en cloud, chacun dans sa version cloud. Jamais
 * la roadmap, ni `ideas.md`, ni le rangement, ni la livraison : la VM n'écrit pas `roadmap/`, Maestro le fait. Ce qu'un
 * outil du tour a déjà dit n'y revient pas ; il attend le message suivant (RM-906).
 */
export async function cloudEndOfTurn($: EngineInterface, last: string | undefined): Promise<string | undefined> {
  const said = withReports(turn.posted, last)
  const notes: (string | undefined)[] = [...(await workNotes($))]
  // Pur, dans tout projet : une ligne de finding illisible, un état affirmé sans source lue.
  notes.push(findingReminder(unreadableFindings(said)))
  notes.push(sourceClaimReminder(sourceClaims(last), turn.reads > 0))
  // Un défaut bloquant sans son plan ni sa ligne pour Maestro (#811) ; pur.
  notes.push(blockingPlanNote(blockingPlanGaps(said)))
  // Déléguer (#327) : trois fichiers de code ou plus codés dans la session principale, un plan sur la branche, aucun sous-agent.
  try {
    if (turn.edited.size >= 3 && turn.agentCalls === 0) {
      notes.push(delegationNote({ edits: turn.edited.size, agentCalls: turn.agentCalls, planChanged: await planChanged($, await $.session.root()), codeModel: 'sonnet' }))
    }
  } catch {
    // git illisible : pas de rappel de délégation
  }
  // RM-873 : une mission sans code n'a ni PR ni branche ; les rappels qui en parlent se taisent.
  const withCode = !(await cloudWithoutCode($))
  // #761 : un fait pour Maestro dit dans le message sans être sur la PR, ou une fusion sans commentaire après elle ;
  // dans une session de tâche seulement, quel que soit le nombre d'outils du tour.
  if (withCode && known?.project !== undefined) {
    notes.push(cloudOffPrReminder(offPrGaps({ last, posted: turn.posted, merged: turn.merged, postedAfterMerge: turn.postedAfterMerge })))
  }
  // La liste d'étapes, avec les outils de la VM.
  const worked = turn.tools >= STEP_LIST_MIN_TOOLS
  if (worked && !planned) planned = (await storeGet($, CLOUD_LIST_KEY).catch(() => undefined)) === true
  if (worked && !planned && !printRun) notes.push(cloudStepListReminder())
  if (typeof last === 'string') {
    // Le récap ✅ avant la clôture par Maestro (#709).
    if (withCode) notes.push(cloudConclusionGap(last, closedRead))
    // #745 : la langue et le relais, réglage français lu du brief (défaut oui).
    notes.push(cloudLanguageRelayReminder(cloudLanguageRelayGaps(last, known?.prefs.francais ?? true), withCode ? 'code' : 'projet'))
    // Le document à valider : son lien d'Artifact.
    if (cloudReviewGap(last)) notes.push(cloudReviewReminder(withCode ? 'code' : 'projet'))
  }
  // La planche : une page de maquettes et un choix demandé dans le même tour.
  if (turn.mockup !== undefined && turn.asked) {
    try {
      const html = await $.fs.read(turn.mockup.page).catch(() => undefined)
      const gap = plancheGap({ page: turn.mockup.page, html, text: [turn.text, last].filter(t => t !== undefined && t !== '').join('\n\n'), asked: turn.asked })
      if (gap !== undefined) notes.push(plancheReminder(gap))
    } catch {
      // page illisible : pas de rappel
    }
  }
  // La consigne de capture, au gabarit.
  notes.push(captureConsigneNoteText(captureConsigneGaps(last), captureTemplatePath(`${$.plugin.root}/skills/maestro/scripts/fidelite.py`)))
  const block = freshNotes(notes, true).join('\n\n')
  return block === '' ? undefined : block
}
