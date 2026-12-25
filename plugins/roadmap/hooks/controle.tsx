import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { OCCUPANCY_BAR_PX, axisColor, chevronIcon, fullWidth, occupancyBar, pillIcon, ruleIcon, squareIcon, type Palette } from './icons'
import { barWidths, busyCount, groupWork, levelOf, occupancy, ownPid, paneToggle, projectTones, restingGroups, sentenceOf, shareLabel, smoother, verdictOf, type Machine, type Occupancy, type OpenSession, type Verdict, type Work } from './ordinateur'
import { CLEAR, SPACE } from './tokens'
import {
  ZONE_VEIL_CELLS,
  bareTitle,
  controlView,
  isMaestroSession,
  globalQueueOrder,
  keyPart,
  pauseAllTargets,
  queueAtBetween,
  releaseHandPauses,
  withRetired,
  withoutQueueEntry,
  queueCardKey,
  taskLabel,
  zoneLabel,
  queuedLine,
  releasedEntry,
  sessionTitleId,
  type ChildStatus,
  type CloudControlInput,
  type ControlCard,
  type ControlRetired,
  type GlobalQueued,
  type HeavyQueue,
  type SessionPause,
} from './parse'
import { isGardienSession } from './gardien'

// L'écran « Ordinateur » (RM-874, maquette finale docs/plans/feat-file-d-attente-repensee/maquette-finale.html, validée par
// BBR le 2026-12-24 ; avant lui, le dessin de #367) : ce qui occupe le Mac, tous projets compris, en groupes
// (`ordinateur.ts`), par poids ou par projet, puis ce qui attend son tour, puis ce qui ne prend rien (sessions finies,
// cloud). Un clic sur une ligne déplie ses gestes. Un geste qui change la file ou une pause écrit une demande dans le
// store, que le Maestro de la session exécute à son pas ; l'écran existe dans toute session, Maestro ou non.

export const CONTROL_PANE = 'controle'

/** Monte quand ce que montre le volet change, ou après chaque geste : le volet se redessine. */
export const controlStampAtom = atom({ plugin: 'roadmap', key: 'controlStamp' } as const, 0)

/** Ce que le volet demande à l'extérieur : injecté par `register.tsx`, qui tient la liste des sessions, le store et les outils de l'app. */
export type ControlDeps = {
  /** La liste des sessions (la dernière lue quand elle ne se lit plus) et le mot sur son état. */
  rows: () => Promise<{ rows: unknown[]; note: string }>
  pauses: () => Promise<Record<string, SessionPause>>
  writePause: (sessionId: string, p: SessionPause | undefined) => Promise<void>
  /** La file commune, telle que stockée. */
  queue: () => Promise<GlobalQueued[]>
  writeQueue: (next: GlobalQueued[]) => Promise<void>
  /** Les marques de priorité du store (`<racine du projet>#<numéro>`). */
  marks: () => Promise<Set<string>>
  /** Les tâches `prio:oui` de la roadmap du projet de cette session, s'il y en a un. */
  ownPrio: () => Promise<{ project: string; ids: ReadonlySet<string> } | undefined>
  statusOf: (sessionId: string) => Promise<ChildStatus | undefined>
  /** Apprend la date de création des sessions (une lecture par session, gardée). */
  learnCreated: (sessionIds: readonly string[]) => Promise<void>
  createdOf: (sessionId: string) => number | undefined
  /** La file des tests du Mac, tous projets. */
  suites: () => Promise<HeavyQueue | undefined>
  /** Le relevé du Mac (`ps`, `vm_stat`, `sysctl`) ; illisible : rien. */
  machine: () => Promise<Machine | undefined>
  now: () => Promise<number>
  /** La rangée de cette session, que la liste de l'app ne donne pas. */
  own: () => Promise<{ sessionId: string; title: string; cwd: string; isRunning: boolean; isArchived: boolean } | undefined>
  /** Le nom qu'un projet se donne (`name` de sa configuration), sinon celui de son dossier. */
  nameOf: (root: string) => string
  maestros: (rows: readonly unknown[]) => Promise<Set<string>>
  /** Les places tenues sur le Mac et son plafond. */
  places: (rows: readonly unknown[], statusOf: (sessionId: string) => ChildStatus | undefined, pauses: Record<string, SessionPause>) => Promise<{ taken: number; max: number }>
  /** La racine du projet d'un dossier de session ; `queue` donne les projets connus. */
  projectOf: (queue: readonly GlobalQueued[]) => (cwd: string) => string
  /** L'identifiant de cette session, pour une demande dont la session n'a pas de Maestro. */
  ownId: () => Promise<string>
  /** Cette session est-elle un Maestro (#383) ? Alors c'est elle qui exécute la Pause qu'on y clique. */
  ownIsMaestro: () => Promise<boolean>
  /**
   * Arrête la session tout de suite, au clic (#383, retour de test) : l'outil de l'app, puis la pause exécutée et son
   * entrée de reprise. Refusé (mode auto, Remote Control) : `false`, la demande reste au Maestro.
   */
  stopNow: (sessionId: string, p: SessionPause) => Promise<boolean>
  /** Ouvre la session ; le lien `claude://` sert de repli (#374). Ratée, elle lève, et le volet le dit. */
  open: (sessionId: string, title: string, link?: string) => Promise<void>
  /** Les tâches closes des roadmaps connues (`<racine>#<numéro>`) : leur session est finie. */
  closed: () => Promise<Set<string>>
  /** Archive la session (l'outil de l'app) ; lève avec le motif d'un refus. */
  archive: (sessionId: string) => Promise<void>
  /** Les sessions cloud en cours, de tous les projets connus (#583) ; lues au plus toutes les 60 s côté `register.tsx`. */
  cloud: () => Promise<CloudControlInput[]>
  /**
   * Les zones muettes d'un dessin (`row-hit.tsx`, RM-867 lot H) : note le geste d'un clic et rend la clé de sa région ;
   * au-delà de `ROW_ZONE_LIMIT`, rien, le bouton reste seul.
   */
  rowZones: () => Promise<(id: string, onPress: () => void) => string | undefined>
  /** RM-625 : « Autoriser le cloud », lu pour le dessin. */
  cloudAllowed: () => Promise<boolean>
  /** Ouvre une adresse en https dans le navigateur (#583) ; lève avec un mot lisible si elle est refusée. */
  openUrl: (url: string) => Promise<void>
  /** Garde au store le verdict que montre l'écran (RM-874), pour les autres panneaux ; sans relevé, sans mot. */
  publish: (verdict: Verdict | undefined) => Promise<void>
  /** Le dernier mot partagé (RM-874) : l'écran et la pastille en partent, « plein » ne se quittant que sous ses seuils de sortie. */
  previous: () => Promise<Verdict | undefined>
  /** #629 : les cartes retirées d'« En cours », par clé, avec la marque de la tâche au retrait. */
  retired: () => Promise<ControlRetired>
  /** #629 : écrit les cartes retirées (vide : la clé du store s'efface). */
  writeRetired: (next: ControlRetired) => Promise<void>
  /** #629 : lève la prise d'une ligne cloud muette dans la roadmap de ce projet ; rend sa branche, qui reste sur GitHub. Lève avec un mot lisible si l'écriture est refusée. */
  releaseCloud: (root: string, id: string) => Promise<{ branch?: string; note?: string }>
  /** RM-816 : le préfixe que déclare chacune de ces racines de projet (#813), lu une fois ; absent, `#N`. */
  prefixes?: (roots: readonly string[]) => Promise<(root: string) => string | undefined>
}

/** Tout ce que lit le volet en un passage : la liste, la file, les pauses, les marques et ce qui s'en déduit. */
export type ControlData = {
  rows: unknown[]
  note: string
  pauses: Record<string, SessionPause>
  queue: GlobalQueued[]
  marks: Set<string>
  own: { project: string; ids: ReadonlySet<string> } | undefined
  projectOf: (cwd: string) => string
  view: { running: ControlCard[]; queued: ControlCard[]; hidden: ControlCard[] }
  taken: number
  max: number
  /** Ce qui occupe le Mac, et l'état du Mac (la moyenne des derniers relevés) ; illisible : absent. */
  occupied: Occupancy
  computer?: { used: number; total: number; cpu: number }
  /** Le dernier mot partagé, lu avec le relevé. */
  previous?: Verdict
  /** Le titre et le nom court de chaque session ouverte. */
  titles: Map<string, string>
  shorts: Map<string, string>
  /** Les Maestro et les gardiens : ni pause ni archivage d'ici. */
  keepers: Set<string>
  /** Les sessions finies (leur ligne est close) dont le programme est fermé. */
  finished: string[]
  /** Les sessions au programme fermé dont le travail n'est pas fini. */
  asleep: number
}

/** La moyenne des derniers relevés, et le dernier relevé compté : un même relevé lu deux fois ne compte qu'une. */
const loads = smoother()
let lastMachine: Machine | undefined

type SessionRow = { sessionId: string; title: string; cwd: string; pid?: number; live?: boolean; isRunning?: boolean; pinned?: boolean }

/** Les rangées lisibles et pas archivées. */
function sessionRows(rows: readonly unknown[]): SessionRow[] {
  return rows.flatMap(raw => {
    const r = raw as { sessionId?: unknown; title?: unknown; cwd?: unknown; pid?: unknown; live?: unknown; isRunning?: unknown; isArchived?: unknown; pinned?: unknown } | null
    if (!r || typeof r.sessionId !== 'string' || typeof r.title !== 'string' || r.isArchived === true) return []
    return [{ sessionId: r.sessionId, title: r.title, cwd: typeof r.cwd === 'string' ? r.cwd : '', ...(typeof r.pid === 'number' ? { pid: r.pid } : {}), live: r.live === true, isRunning: r.isRunning === true, pinned: r.pinned === true }]
  })
}

type OwnRow = Awaited<ReturnType<ControlDeps['own']>>

/** Les rangées pas archivées, la nôtre comprise (la liste de l'app ne la donne pas), avec le programme que le relevé lui trouve. */
function macRows(rows: readonly unknown[], self: OwnRow, machine: Machine | undefined): SessionRow[] {
  const all = sessionRows(self && !rows.some(r => (r as { sessionId?: unknown } | null)?.sessionId === self.sessionId) ? [...rows, self] : rows)
  if (machine && self) {
    const mine = all.find(r => r.sessionId === self.sessionId)
    if (mine && mine.pid === undefined) {
      const pid = ownPid(machine, new Set(all.flatMap(r => (r.pid !== undefined ? [r.pid] : []))))
      if (pid !== undefined) mine.pid = pid
    }
  }
  return all
}

/** Ouverte : son programme tourne, ou c'est cette session. */
const isOpenRow = (r: SessionRow, self: OwnRow): boolean => r.pid !== undefined || r.live === true || r.isRunning === true || r.sessionId === self?.sessionId

/** La mémoire prise, en % de celle du Mac. */
const memoryShare = (m: { used: number; total: number }): number => (m.used * 100) / m.total

/**
 * Le verdict d'un relevé (RM-874), sans rien dessiner : les sessions ouvertes et les tests comptés comme l'écran les
 * compte, d'un seul relevé, sans moyenne. Relevé illisible : rien.
 */
export async function computerVerdict(deps: Pick<ControlDeps, 'rows' | 'own' | 'suites' | 'machine' | 'now'>, previous?: Verdict): Promise<Verdict | undefined> {
  const [{ rows }, self, suites, machine] = await Promise.all([deps.rows(), deps.own().catch(() => undefined), deps.suites().catch(() => undefined), deps.machine().catch(() => undefined)])
  if (!machine) return undefined
  const sessions = macRows(rows, self, machine)
    .filter(r => isOpenRow(r, self))
    .map(r => ({ sessionId: r.sessionId, title: r.title, project: '', running: r.isRunning === true, ...(r.pid !== undefined ? { pid: r.pid } : {}) }))
  const { works } = occupancy({ sessions, machine, now: await deps.now(), ...(suites ? { queue: suites } : {}) })
  return verdictOf({ memory: memoryShare(machine), cpu: machine.cpu, busy: busyCount(works) }, previous)
}

export async function controlData(deps: ControlDeps): Promise<ControlData> {
  const { rows, note } = await deps.rows()
  const previous = await deps.previous().catch(() => undefined)
  const [pauses, queue, stored, own, suites, maestros, closed, cloud, retired, machine, self] = await Promise.all([deps.pauses(), deps.queue(), deps.marks(), deps.ownPrio(), deps.suites().catch(() => undefined), deps.maestros(rows), deps.closed(), deps.cloud().catch(() => [] as CloudControlInput[]), deps.retired().catch(() => ({}) as ControlRetired), deps.machine().catch(() => undefined), deps.own().catch(() => undefined)])
  // la priorité posée dans la roadmap (la fiche, le clic d'une autre session) compte comme une marque
  const marks = new Set(stored)
  if (own) for (const id of own.ids) marks.add(`${own.project}#${id}`)
  const ids = [
    ...rows.flatMap(r => {
      const row = r as { sessionId?: unknown; title?: unknown }
      return typeof row.sessionId === 'string' && typeof row.title === 'string' && sessionTitleId(row.title) !== undefined ? [row.sessionId] : []
    }),
    ...queue.flatMap(e => (e.kind === 'resume' && e.sessionId ? [e.sessionId] : [])),
  ]
  const [pairs] = await Promise.all([Promise.all(ids.map(async id => [id, await deps.statusOf(id)] as const)), deps.learnCreated(ids)])
  const statuses = new Map(pairs)
  const statusOf = (id: string) => statuses.get(id)
  const projectOf = deps.projectOf(queue)
  // RM-816 : le préfixe de chaque projet des cartes (sessions, file, cloud), lu avant de les construire.
  const roots = [...rows.map(r => (r as { cwd?: unknown }).cwd).flatMap(cwd => (typeof cwd === 'string' ? [projectOf(cwd)] : [])), ...queue.map(e => e.project), ...cloud.map(c => c.root), ...(self ? [projectOf(self.cwd)] : [])]
  const prefixFor = deps.prefixes ? await deps.prefixes(roots).catch(() => undefined) : undefined
  const heavy = new Set([...(suites?.owners ?? []), ...(suites?.waiting ?? [])].map(e => e.branch))
  const view = controlView({ rows, queue, pauses, marks, statusOf, createdOf: deps.createdOf, heavyBranches: heavy, maestros, projectOf, closed, cloud, retired, ...(prefixFor ? { prefixFor } : {}) })
  const places = await deps.places(rows, statusOf, pauses)

  // ---- ce qui occupe le Mac (RM-874)
  const all = macRows(rows, self, machine)
  const titles = new Map<string, string>()
  const shorts = new Map<string, string>()
  const keepers = new Set<string>()
  const opened: OpenSession[] = []
  const finished: string[] = []
  let asleep = 0
  for (const r of all) {
    const id = sessionTitleId(r.title)
    const root = projectOf(r.cwd)
    const maestro = maestros.has(r.sessionId) || isMaestroSession(r.title)
    const gardien = isGardienSession(r.title)
    if (maestro || gardien) keepers.add(r.sessionId)
    const label = id === undefined ? undefined : taskLabel(id, prefixFor?.(root))
    const title = label ? `${label} · ${bareTitle(r.title)}` : maestro && !gardien && !/maestro/i.test(r.title) ? `${r.title} · Maestro` : r.title
    if (isOpenRow(r, self)) {
      const short = label ?? (gardien ? 'Gardien' : maestro ? 'Maestro' : r.title)
      titles.set(r.sessionId, title)
      shorts.set(r.sessionId, short)
      opened.push({ sessionId: r.sessionId, title, short, project: deps.nameOf(root), running: r.isRunning === true, ...(r.pid !== undefined ? { pid: r.pid } : {}) })
    } else if (pauses[r.sessionId] !== undefined || r.pinned) continue
    else if (id !== undefined && !maestro && closed.has(`${root}#${id}`)) finished.push(r.sessionId)
    else asleep++
  }
  // La file des tests nomme un projet par son dossier : le nom du projet connu, comme les sessions.
  const names = new Map(roots.filter(root => root !== '').map(root => [root.split('/').pop() ?? root, deps.nameOf(root)]))
  const named = <T extends { project: string }>(entry: T): T => ({ ...entry, project: names.get(entry.project) ?? entry.project })
  const queueNow = suites ? { owners: suites.owners.map(named), waiting: suites.waiting.map(named) } : undefined
  const raw = occupancy({ sessions: opened, now: await deps.now(), ...(queueNow ? { queue: queueNow } : {}), ...(machine ? { machine } : {}) })
  if (machine && machine !== lastMachine) {
    lastMachine = machine
    loads.push(new Map([...raw.works.map(w => [w.key, w.weight] as const), ['rest', raw.rest], ['used', machine.used], ['cpu', machine.cpu]]))
  }
  const mean = (key: string, value: number) => loads.mean(key) ?? value
  const occupied: Occupancy = machine
    ? { ...raw, rest: mean('rest', raw.rest), works: raw.works.map(w => ({ ...w, weight: mean(w.key, w.weight), level: levelOf(mean(w.key, w.weight)) })) }
    : raw
  const computer = machine ? { used: mean('used', machine.used), total: machine.total, cpu: mean('cpu', machine.cpu) } : undefined
  return { rows, note, pauses, queue, marks, own, projectOf, view, taken: places.taken, max: places.max, occupied, ...(computer ? { computer } : {}), ...(previous ? { previous } : {}), titles, shorts, keepers, finished, asleep }
}

/** Le mot de l'état du Mac que montre l'écran ; sans relevé, rien. */
function screenVerdict(d: ControlData): Verdict | undefined {
  return d.computer && verdictOf({ memory: memoryShare(d.computer), cpu: d.computer.cpu, busy: busyCount(d.occupied.works) }, d.previous)
}

/** Ce que dessine le volet, en une chaîne : change, le volet se redessine. */
function signatureOf(d: ControlData): string {
  const works = d.occupied.works.map(w => [w.key, w.title, w.sub, w.level, Math.round(w.weight)])
  const mac = d.computer && [Math.round(d.computer.used / 1024 ** 3), Math.round(d.computer.cpu / 2), Math.round(d.occupied.rest)]
  return JSON.stringify([d.view, d.taken, d.max, d.note, screenVerdict(d), works, mac, d.occupied.waiting, d.finished, d.asleep])
}

// ---------------------------------------------------------------- les gestes

/** Les gestes, l'un après l'autre : deux clics rapprochés ne s'écrasent pas ; le volet se redessine après chacun. */
let acting: Promise<void> = Promise.resolve()
/** Ce qu'a dit le dernier geste quand il a échoué ; vide sinon. */
let controlNote = ''
/** Ce qu'a fait le dernier geste qui change l'ordre (#362) : « #N est maintenant 2e » ; vide sinon. */
let controlInfo = ''

function act($: EngineInterface, work: () => Promise<void>, failPrefix = "Rien d'écrit : "): Promise<void> {
  acting = acting.then(async () => {
    try {
      controlInfo = ''
      await work()
      controlNote = ''
    } catch (err) {
      controlNote = `${failPrefix}${err instanceof Error ? err.message : String(err)}`
    }
    await update($, controlStampAtom, v => v + 1)
  })
  return acting
}

/** L'entrée de la file d'une carte, relue de la file stockée. */
const entryOf = (queue: readonly GlobalQueued[], key: string) => queue.find(e => queueCardKey(e) === key)

/**
 * Pause : un arrêt net « à la main ». Depuis le retour de test de #383, le clic arrête la session lui-même quand l'app
 * le laisse faire ; sinon la demande reste au Maestro qui l'exécute à son pas. Un second clic ne l'annule jamais : une
 * demande en cours a son propre bouton, « Annuler la pause » (`cancelPause`).
 */
async function pauseNow($: EngineInterface, deps: ControlDeps, card: ControlCard): Promise<void> {
  const id = card.sessionId
  if (!id) return
  const d = await controlData(deps)
  if (d.pauses[id] !== undefined) return
  const here = await deps.ownIsMaestro().catch(() => false)
  const stopped = await pauseOne($, deps, d, id, here)
  controlInfo = stopped ? `${taskLabel(card.id, card.prefix)} est arrêtée et passe en pause` : `${taskLabel(card.id, card.prefix)} : arrêt demandé, Maestro l'exécute à son pas`
}

/** Une pause à la main sur une session (#383) : la demande, puis l'arrêt tout de suite quand l'app le permet. Arrêtée : `true`. */
async function pauseOne($: EngineInterface, deps: ControlDeps, d: ControlData, id: string, here: boolean): Promise<boolean> {
  const startedBy = (d.rows.find(r => (r as { sessionId?: unknown }).sessionId === id) as { startedBy?: unknown } | undefined)?.startedBy
  // #383 : le Maestro qui reçoit le clic l'exécute ; ailleurs, le Maestro de la session (tout Maestro ouvert la reprend).
  const maestro = !here && typeof startedBy === 'string' && startedBy !== '' ? startedBy : await deps.ownId()
  const asked: SessionPause = { mode: 'stop', state: 'asked', by: 'hand', maestro, at: await $.clock.now() }
  await deps.writePause(id, asked)
  return deps.stopNow(id, asked).catch(() => false)
}

/**
 * « Tout en pause » (#415, maquette C) : une pause à la main sur chaque session de tâche qui tourne ou attend, tous
 * projets ; les Maestro ne sont pas des cartes. Elles ne reprennent qu'à « Reprendre » ou « Tout reprendre ».
 */
async function pauseAll($: EngineInterface, deps: ControlDeps): Promise<void> {
  const d = await controlData(deps)
  const targets = pauseAllTargets([...d.view.running, ...d.view.hidden])
  if (targets.length === 0) return
  const here = await deps.ownIsMaestro().catch(() => false)
  let stopped = 0
  for (const c of targets) if (await pauseOne($, deps, d, c.sessionId as string, here)) stopped++
  const asked = targets.length - stopped
  const sessions = (n: number) => `${n} session${n > 1 ? 's' : ''}`
  controlInfo =
    stopped > 0
      ? `${sessions(stopped)} arrêtée${stopped > 1 ? 's' : ''} et mise${stopped > 1 ? 's' : ''} en pause · les Maestro restent ouverts${asked > 0 ? ` · ${asked} arrêt${asked > 1 ? 's' : ''} demandé${asked > 1 ? 's' : ''}, Maestro l'exécute à son pas` : ''}`
      : `${sessions(asked)} : arrêt demandé, Maestro l'exécute à son pas`
}

/** « Tout reprendre » (#415) : les sessions en pause à la main repartent dans leur ordre d'avant, selon les places et la charge. */
async function resumeAll($: EngineInterface, deps: ControlDeps): Promise<void> {
  // une session en pause sans entrée (la file éteinte avant le correctif) reçoit d'abord la sienne
  const d = await controlData(deps)
  const orphans = d.view.queued.filter(c => c.orphan && c.sessionId)
  for (const c of orphans) await reviveOrphan(deps, await controlData(deps), c, await $.clock.now())
  const queue = await deps.queue()
  const n = queue.filter(e => e.kind === 'resume' && e.held).length + orphans.length
  if (n === 0) return
  await deps.writeQueue(releaseHandPauses(queue))
  controlInfo = `${n} session${n > 1 ? 's' : ''} reprenne${n > 1 ? 'nt' : ''} dans l'ordre d'avant, selon les places`
}

/** « Retirer » (#415) : l'entrée sort de la file, sans confirmation ; sa ligne de roadmap reste ouverte. */
async function retire(deps: ControlDeps, card: ControlCard): Promise<void> {
  await deps.writeQueue(withoutQueueEntry(await deps.queue(), card.key))
  controlInfo = `${taskLabel(card.id, card.prefix)} est sortie de la file ; sa ligne reste ouverte, « Lancer » dans sa fiche la relance`
}

/**
 * « Retirer » une carte d'« En cours » (#629) : elle sort du volet, revient dès que sa tâche bouge. Une carte cloud
 * muette lève d'abord sa prise (sa ligne revient à lancer), avant la marque : un refus d'écriture la laisse en place.
 */
async function retireRunning($: EngineInterface, deps: ControlDeps, card: ControlCard): Promise<void> {
  const d = await controlData(deps)
  const fresh = d.view.running.find(c => c.key === card.key)
  if (!fresh) return
  const out = fresh.cloud?.tone === 'quiet' ? await deps.releaseCloud(cardRoot(d, fresh), fresh.id) : undefined
  await deps.writeRetired(withRetired(await deps.retired(), fresh, await $.clock.now()))
  controlInfo = out?.branch
    ? `${taskLabel(fresh.id, fresh.prefix)} est retirée : sa ligne est remise à lancer, sa branche ${out.branch} reste sur GitHub, « Lancer » dans sa fiche la reprend${out.note ? ` · ${out.note}` : ''}`
    : `${taskLabel(fresh.id, fresh.prefix)} est retirée : sa session n'est ni arrêtée ni archivée, sa carte revient dès qu'elle bouge`
}

/** Annuler la pause : une demande pas encore exécutée s'efface. */
async function cancelPause(deps: ControlDeps, card: ControlCard): Promise<void> {
  const id = card.sessionId
  if (!id) return
  const d = await controlData(deps)
  if (d.pauses[id]?.state === 'asked') await deps.writePause(id, undefined)
}

/** Le `at` d'une entrée remise en tête de son groupe (les prioritaires d'un côté, le reste de l'autre). */
function headAt(ordered: readonly GlobalQueued[], entry: GlobalQueued, now: number): number {
  const group = ordered.filter(e => e !== entry && Boolean(e.prio) === Boolean(entry.prio))
  return queueAtBetween(undefined, group[0]?.at, now)
}

/** Réécrit la file avec un autre `at` pour une entrée. */
async function moveEntry(deps: ControlDeps, entry: GlobalQueued, at: number, release = false): Promise<void> {
  const key = queueCardKey(entry)
  await deps.writeQueue(
    (await deps.queue()).map(e => {
      if (queueCardKey(e) !== key) return e
      // #383 : « Reprendre » vaut le ▶ de la personne : l'entrée retenue repart.
      // #810 : le ▶ ôte aussi la retenue de Remote Control.
      return release ? { ...releasedEntry(e), at } : { ...e, at }
    }),
  )
}

/**
 * Passer en cours, ou reprendre : l'entrée passe en tête. Le Mac plein, la dernière lancée qui n'est pas
 * prioritaire finit son tour et se met en pause (demande douce) ; une place libre, personne ne cède.
 */
async function passIn($: EngineInterface, deps: ControlDeps, key: string): Promise<void> {
  const d = await controlData(deps)
  const now = await $.clock.now()
  const orphan = d.view.queued.find(c => c.key === key && c.orphan && c.sessionId)
  if (orphan) return reviveOrphan(deps, d, orphan, now)
  const entry = entryOf(d.queue, key)
  if (!entry) return
  if (d.taken >= d.max) {
    const victims = d.view.running.filter(c => !c.prio && (c.state === 'run' || c.state === 'wait') && c.sessionId)
    // la dernière lancée : la plus récente par sa création ; à défaut de date, la dernière de la liste
    const last = victims.reduce<ControlCard | undefined>((best, c) => (best === undefined || (deps.createdOf(c.sessionId as string) ?? -1) >= (deps.createdOf(best.sessionId as string) ?? -1) ? c : best), undefined)
    if (last?.sessionId) {
      const startedBy = (d.rows.find(r => (r as { sessionId?: unknown }).sessionId === last.sessionId) as { startedBy?: unknown } | undefined)?.startedBy
      const maestro = typeof startedBy === 'string' && startedBy !== '' ? startedBy : await deps.ownId()
      await deps.writePause(last.sessionId, { mode: 'soft', state: 'asked', by: 'order', for: entry.id, maestro, at: now })
    }
  }
  await moveEntry(deps, entry, headAt(globalQueueOrder(d.queue), entry, now), true)
}

/**
 * « Reprendre » une session en pause sans entrée de reprise (#415, la file éteinte avant le correctif) : son entrée
 * se recrée en tête, sans retenue ; la relève de son Maestro lui écrit de reprendre et efface la pause.
 */
async function reviveOrphan(deps: ControlDeps, d: ControlData, card: ControlCard, now: number): Promise<void> {
  const sessionId = card.sessionId as string
  const here = await deps.ownIsMaestro().catch(() => false)
  const maestro = here ? await deps.ownId() : d.pauses[sessionId]?.maestro || (await deps.ownId())
  const root = card.orphan?.root ?? ''
  const entry: GlobalQueued = { id: card.id, title: `${taskLabel(card.id, card.prefix)} · ${card.title}`, at: headAt(globalQueueOrder(d.queue), { at: now } as GlobalQueued, now), kind: 'resume', sessionId, maestro, project: root, match: root ? [root] : [], after: [] } as GlobalQueued
  await deps.writeQueue([...(await deps.queue()), entry])
  controlInfo = `${taskLabel(card.id, card.prefix)} reprend à son tour`
}

/** « Passer devant » (RM-874) : l'entrée passe en tête de son groupe et part à son tour, sans prendre la place de personne. */
async function goFirst($: EngineInterface, deps: ControlDeps, card: ControlCard): Promise<void> {
  const queue = await deps.queue()
  const entry = entryOf(queue, card.key)
  if (!entry) return
  await moveEntry(deps, entry, headAt(globalQueueOrder(queue), entry, await $.clock.now()))
  controlInfo = `${taskLabel(card.id, card.prefix)} passe devant`
}

/** « Archiver les N sessions finies » (RM-874) : l'une après l'autre ; un refus n'arrête pas les autres, il se dit à la fin. */
async function archiveAll(deps: ControlDeps, ids: readonly string[]): Promise<void> {
  const refused: string[] = []
  for (const id of ids) await deps.archive(id).catch(err => void refused.push(err instanceof Error ? err.message : String(err)))
  const done = ids.length - refused.length
  if (refused.length > 0) throw new Error(`${done} archivée${done > 1 ? 's' : ''} sur ${ids.length}. ${refused[0]}`)
  controlInfo = `${done} session${done > 1 ? 's' : ''} archivée${done > 1 ? 's' : ''}`
}

/** La racine du projet d'une carte : celle de son entrée de la file, sinon celle du dossier de sa session (cloud : celle de sa clé). */
function cardRoot(d: ControlData, card: ControlCard): string {
  if (card.cloud) return card.key.slice('cloud:'.length, card.key.lastIndexOf('#'))
  const entry = card.sessionId && card.state !== 'paused' ? undefined : entryOf(d.queue, card.key)
  if (entry) return entry.project
  const rowOf = card.sessionId ? d.rows.find(r => (r as { sessionId?: unknown }).sessionId === card.sessionId) : undefined
  const cwd = typeof (rowOf as { cwd?: unknown } | undefined)?.cwd === 'string' ? ((rowOf as { cwd: string }).cwd) : ''
  return d.projectOf(cwd)
}

// ---------------------------------------------------------------- le suivi du volet ouvert

/** Toutes les 3 secondes, tant que le volet est ouvert. */
const WATCH_MS = 3_000

let watchTimer: { cancel: () => void } | undefined
let lastSignature = ''
/** Les dépendances du dernier dessin : le suivi relit ce que le volet lit, sans que `register.tsx` ait à le lui passer. */
let liveDeps: ControlDeps | undefined

/**
 * Les autres sessions écrivent aussi la file, les pauses et la liste : tant que le volet est ouvert, un seul minuteur
 * relit ce que le volet montre et le redessine quand cela change. Il s'arrête de lui-même quand le volet n'est plus
 * ouvert, quelle que soit la façon dont il s'est fermé.
 */
function watchControl($: EngineInterface): void {
  if (watchTimer) return
  watchTimer = $.clock.every(WATCH_MS, () => {
    void (async () => {
      if (!(await $.ui.panes()).some(p => p.id === CONTROL_PANE)) {
        watchTimer?.cancel()
        watchTimer = undefined
        return
      }
      if (!liveDeps) return
      const d = await controlData(liveDeps)
      await liveDeps.publish(screenVerdict(d))
      const sig = signatureOf(d)
      if (sig !== lastSignature) {
        lastSignature = sig
        await update($, controlStampAtom, v => v + 1)
      }
    })().catch(() => undefined)
  })
}

export async function openControl($: EngineInterface): Promise<{ text: string }> {
  await $.ui.open({ id: CONTROL_PANE, title: 'Ordinateur' })
  watchControl($)
  return { text: 'Écran « Ordinateur » ouvert.' }
}

/** Le clic sur l'accès à l'écran (RM-874, lot C) : il le ferme s'il est ouvert, sinon l'ouvre. */
export async function toggleControl($: EngineInterface): Promise<void> {
  const panes = await $.ui.panes().catch(() => [])
  if (paneToggle(panes, CONTROL_PANE) === 'close') await $.ui.close({ id: CONTROL_PANE })
  else await openControl($)
}

/** Redessine le volet : après un rechargement du module, ses boutons étant ceux de l'ancien. */
export async function redrawControl($: EngineInterface): Promise<void> {
  watchControl($)
  await update($, controlStampAtom, v => v + 1)
}

// ---------------------------------------------------------------- le dessin (RM-874, maquette-finale.html)

/** Ce que la personne a choisi dans l'écran, gardé le temps du module : la vue, les plis touchés, la ligne ouverte, les sessions au repos dépliées, le geste qui attend son second clic. */
let byWeight = true
const folds = new Map<string, boolean>()
let openRow = ''
const spread = new Set<string>()
let armed = ''

/** Un geste de l'écran ; `confirm` : le mot du second clic. */
type Gesture = { key: string; label: string; run: () => Promise<void>; confirm?: string; fail?: string }
/** Une ligne de l'écran : son titre, ce qu'elle dit dessous, son mot de poids à droite, ses gestes dépliés au clic. */
type Row = { key: string; title: string; sub: string; word?: string; alert?: boolean; gestures: Gesture[] }

/** Le filet invisible qui arrondit une Box (`roundEdge` de `socle.tsx`, qui importe ce fichier : jamais l'inverse). */
const ROUND = { borderStyle: 'round', borderColor: CLEAR, paddingX: 0, paddingY: 0 } as const

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const giga = (bytes: number) => Math.round(bytes / 1024 ** 3)

export async function drawControl($: EngineInterface, e: RenderInput<'Pane'>, palette: Palette, deps: ControlDeps): Promise<RenderElement> {
  const resolved = $.ui.resolve(e)
  const { Box, Text, Button } = resolved
  const Svg = 'Svg' in resolved ? resolved.Svg : undefined
  await read($, controlStampAtom)
  liveDeps = deps
  const d = await controlData(deps)
  lastSignature = signatureOf(d)
  watchControl($)
  const { occupied, computer } = d
  const follows = palette.clear === CLEAR
  const rounded = follows ? ROUND : {}
  // Tout fond coloré a un rayon, au survol compris (RM-867, lot H), quelle que soit la couleur du panneau.
  const edge = Svg ? ROUND : {}
  const Client = 'Client' in resolved ? resolved.Client : undefined
  const rowZone = Client ? await deps.rowZones() : undefined
  // La case choisie, comme les autres sélecteurs du panneau : creusée, ou relevée d'un voile quand le fond suit l'app.
  const chosen = follows ? palette.sel : palette.bg
  const wide = fullWidth((e.props as { bodyColumns?: number }).bodyColumns ?? 48)
  const byKey = new Map(d.view.running.flatMap(c => (c.sessionId ? [[c.sessionId, c] as const] : [])))

  const redraw = () => void update($, controlStampAtom, v => v + 1)
  const tap = (change: () => void) => () => {
    armed = ''
    change()
    redraw()
  }
  const caption = (text: string, color = palette.text2) => (
    <Text size="caption" color={color} wrap="wrap">
      {text}
    </Text>
  )
  /**
   * Une zone de clic sur ce qui est dessiné (`textZone` du panneau, RM-599 et RM-867 lot H) : le bouton natif, sans encre,
   * pour le clavier, et la Box le coupe ; par-dessus, la zone muette prend la souris, l'app grisant tout bouton survolé.
   * `hover` : un fond de survol, arrondi. `rows` : la hauteur de la zone muette en lignes de texte.
   */
  const zone = (key: string, name: string, body: RenderElement, onPress: () => void, o: { rows?: number; hover?: boolean; grow?: boolean } = {}) => {
    if (!Svg) return <Button key={key} plain label={name} onPress={onPress} />
    const region = rowZone?.(key, onPress)
    return (
      <Box key={`zone:${key}`} {...(o.hover ? edge : rounded)} flexShrink={o.grow ? 1 : 0} {...(o.grow ? { flexGrow: 1 } : {})} minWidth={0} overflow="hidden" {...(o.hover ? { hover: { backgroundColor: palette.hover } } : {})}>
        {body}
        <Box position="absolute" top={0} bottom={0} left={0} width={ZONE_VEIL_CELLS}>
          <Button key={key} plain label={zoneLabel(name)} onPress={onPress} />
        </Box>
        {Client && region !== undefined && (
          <Box position="absolute" top={0} left={0} right={0}>
            <Box width={ZONE_VEIL_CELLS} flexShrink={0}>
              <Client key={region} module="./row-hit.tsx" props={{ id: key }} width="100%" height={o.rows ?? 1} />
            </Box>
          </Box>
        )}
      </Box>
    )
  }
  const strut = (tall: number) => Svg && <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${tall}"/>`} alt="espace" width={1} height={tall} />
  const divider = Svg && <Svg key="filet" source={ruleIcon(palette.border, wide)} alt="filet" height={1} />
  const square = (hex: string, alt: string) => Svg && <Svg source={squareIcon(hex, 14)} alt={alt} width={14} height={14} />
  const chevron = (open: boolean) => Svg && <Svg source={chevronIcon(palette.text2, true, 12, open)} alt={open ? 'replier' : 'déplier'} width={12} height={12} />

  // ---- les gestes
  const card = (key: string) => keyPart(key)
  const openSession = (id: string, title: string, label = 'Ouvrir', at = id): Gesture => {
    const link = (d.rows.find(r => (r as { sessionId?: unknown }).sessionId === id) as { link?: unknown } | undefined)?.link
    return { key: `ctl:open:${card(at)}`, label, fail: '', run: () => deps.open(id, title, typeof link === 'string' ? link : undefined) }
  }
  const pauseGesture = (id: string): Gesture[] => {
    const c = byKey.get(id)
    if (!c) return []
    if (c.state === 'pausing') return [{ key: `ctl:unpause:${id}`, label: 'Annuler la pause', run: () => cancelPause(deps, c) }]
    return c.state === 'run' || c.state === 'wait' ? [{ key: `ctl:pause:${id}`, label: 'Mettre en pause', run: () => pauseNow($, deps, c) }] : []
  }
  const gesturesOf = (w: Work): Gesture[] => {
    if (w.kind === 'resting') return [{ key: `ctl:spread:${card(w.project)}`, label: `Voir les ${w.count} sessions`, fail: '', run: async () => void spread.add(w.project) }]
    if (w.kind === 'test') return w.opener ? [openSession(w.opener, d.titles.get(w.opener) ?? w.title, `Ouvrir ${d.shorts.get(w.opener) ?? 'la session'}`, w.key)] : []
    if (w.kind === 'run') return [openSession(w.key, w.title), ...pauseGesture(w.key)]
    const keep = d.keepers.has(w.key)
    return [openSession(w.key, w.title), ...(byKey.get(w.key)?.state === 'pausing' ? pauseGesture(w.key) : []), ...(keep ? [] : [{ key: `ctl:archive:${card(w.key)}`, label: 'Archiver', run: () => deps.archive(w.key) }])]
  }

  const press = (g: Gesture) => () => {
    if (g.confirm && armed !== g.key) {
      armed = g.key
      redraw()
      return
    }
    armed = ''
    void act($, g.run, g.fail)
  }
  const link = (g: Gesture) => {
    const label = g.confirm && armed === g.key ? g.confirm : g.label
    return zone(g.key, label, <Text size="caption" underline color={armed === g.key ? palette.lateOn : palette.text2} hover={{ color: palette.liveOn }} wrap="end">{label}</Text>, press(g))
  }

  const row = (r: Row) => {
    const open = openRow === r.key
    const body = (
      <Box flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={SPACE.indent} paddingY="xs">
        <Box width={1} flexShrink={0} />
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Text wrap="truncate-end">{r.title}</Text>
          <Text size="caption" color={r.alert ? palette.blockOn : palette.text2} wrap="truncate-end">
            {r.sub}
          </Text>
        </Box>
        {r.word && (
          <Text size="caption" color={palette.text2} wrap="end">
            {r.word}
          </Text>
        )}
      </Box>
    )
    return (
      <Box key={`row:${r.key}`} flexDirection="column">
        {r.gestures.length === 0 ? body : zone(`ctl:row:${card(r.key)}`, `${r.title}, ${r.sub}`, body, tap(() => void (openRow = open ? '' : r.key)), { rows: 3, hover: true })}
        {open && r.gestures.length > 0 && (
          <Box key="gestures" flexDirection="row" flexWrap="wrap" gap={SPACE.textButtons} paddingX={SPACE.textButtons} paddingBottom="xs">
            <Box width={0} flexShrink={0} />
            {r.gestures.map(link)}
          </Box>
        )}
      </Box>
    )
  }

  /** La tête d'un groupe : son carré de couleur, son nom, son compte, sa part, son chevron. */
  const head = (o: { key: string; name: string; hex?: string; note?: string; share?: number; open?: boolean; press?: () => void; light?: boolean }) => {
    const share = o.share === undefined ? '' : shareLabel(o.share)
    const body = (
      <Box flexDirection="row" alignItems="center" gap={SPACE.row} paddingX={0}>
        {strut(30)}
        {o.hex && square(o.hex, `couleur : ${o.name}`)}
        <Text weight={o.light ? undefined : 'semibold'} wrap="end">
          {o.name}
        </Text>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          {o.note !== undefined && (
            <Text size="caption" tabular color={palette.text2} wrap="truncate-end">
              {o.note}
            </Text>
          )}
        </Box>
        {share !== '' && (
          <Text size="footnote" weight="semibold" tabular wrap="end">
            {share}
          </Text>
        )}
        <Box width={2} flexShrink={0} alignItems="center">
          {o.press && chevron(o.open === true)}
        </Box>
      </Box>
    )
    return o.press ? zone(`ctl:group:${card(o.key)}`, [o.name, o.note, share].filter(Boolean).join(', '), body, o.press, { rows: 2, hover: true }) : <Box key={`head:${o.key}`}>{body}</Box>
  }

  // ---- les groupes : la barre et la liste ont les mêmes, dans le même ordre
  const weightView = byWeight && occupied.measured
  const works = restingGroups(occupied.works, spread)
  const memory = computer ? memoryShare(computer) : 0
  const { groups, rest, free } = groupWork(works, occupied.rest, weightView ? 'weight' : 'project', memory)
  const tones = projectTones(works.map(w => w.project))
  const LEVEL_HEX: Record<string, string> = { lourd: palette.late, moyen: palette.block, léger: palette.live }
  const hexOf = (key: string) => (weightView ? (LEVEL_HEX[key] ?? palette.live) : axisColor(palette, tones.get(key) ?? 0))
  const foldKey = (key: string) => `${weightView ? 'poids' : 'projet'}:${key}`
  const isOpen = (key: string, i: number) => folds.get(foldKey(key)) ?? (weightView ? key !== 'léger' : i === 0)
  const flip = (key: string, now: boolean) => tap(() => void folds.set(key, !now))
  const macOpen = folds.get('mac') ?? false
  const nothingOpen = folds.get('rien') ?? false

  // Les zones de clic de la barre : un groupe chacune, puis « Le reste du Mac » ; le vide est la mémoire libre.
  const segments = [...groups.map((g, i) => ({ key: g.key, name: cap(g.key), share: g.share, onPress: flip(foldKey(g.key), isOpen(g.key, i)) })), { key: 'mac', name: 'Le reste du Mac', share: rest, onPress: flip('mac', macOpen) }]
  const widths = barWidths(segments.map(s => s.share))
  const bar = computer && occupied.measured && Svg && (
    <Box key="bar">
      <Svg source={occupancyBar([...groups.map(g => ({ hex: hexOf(g.key), share: g.share })), { hex: palette.text3, share: rest }], palette.sel, wide)} alt={[...groups.map(g => `${cap(g.key)} ${shareLabel(g.share)}`), `Le reste du Mac ${shareLabel(rest)}`, `Libre ${shareLabel(free)}`].join(', ')} height={OCCUPANCY_BAR_PX} />
      <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row">
        {segments.map((s, i) => (
          <Box key={`seg:${s.key}`} width={`${widths[i]}%`} flexShrink={0} overflow="hidden">
            {zone(`ctl:bar:${card(s.key)}`, `${s.name}, ${shareLabel(s.share)}`, <Box height={2} />, s.onPress, { rows: 2 })}
          </Box>
        ))}
      </Box>
    </Box>
  )

  const list = groups.map((g, i) => {
    const open = isOpen(g.key, i)
    const hasTest = g.works.some(w => w.kind === 'test')
    return (
      <Box key={`group:${g.key}`} flexDirection="column">
        {head({ key: g.key, name: cap(g.key), hex: hexOf(g.key), note: weightView && !open && !hasTest ? `${g.count} session${g.count > 1 ? 's' : ''}` : `${g.count}`, ...(occupied.measured ? { share: g.share } : {}), open, press: flip(foldKey(g.key), open) })}
        {open &&
          g.works.map(w => {
            const c = byKey.get(w.key)
            const state = c?.pause?.failed ? `arrêt refusé, ${c.pause.failed.reason}` : c?.state === 'pausing' ? 'arrêt demandé' : w.sub
            return row({ key: w.key, title: w.title, sub: weightView ? `${w.project} · ${state}` : state, ...(!weightView && w.level ? { word: w.level } : {}), alert: c?.state === 'pausing', gestures: gesturesOf(w) })
          })}
      </Box>
    )
  })

  // ---- ce qui attend, et ce qui ne prend rien
  const waiting: Row[] = [
    ...occupied.waiting.map(w => ({ key: `wait:${w.key}`, title: w.title, sub: `${w.project} · ${w.sub}`, gestures: w.opener ? [openSession(w.opener, d.titles.get(w.opener) ?? w.title, `Ouvrir ${d.shorts.get(w.opener) ?? 'la session'}`, w.key)] : [] })),
    ...d.view.queued.map(c => {
      const paused = c.state === 'paused'
      return {
        key: c.key,
        title: `${taskLabel(c.id, c.prefix)} · ${c.title}`,
        sub: `${deps.nameOf(cardRoot(d, c))} · ${paused ? `en pause, ${c.held ? 'reprend à ton « Reprendre »' : 'reprend seule à son tour'}` : queuedLine(c)}`,
        alert: paused,
        gestures: paused
          ? [{ key: `ctl:pass:${card(c.key)}`, label: 'Reprendre', run: () => passIn($, deps, c.key) }, ...(c.sessionId ? [openSession(c.sessionId, c.title, 'Ouvrir', c.key)] : [])]
          : [
              { key: `ctl:first:${card(c.key)}`, label: 'Passer devant', run: () => goFirst($, deps, c) },
              { key: `ctl:pass:${card(c.key)}`, label: 'Lancer maintenant', run: () => passIn($, deps, c.key) },
              { key: `ctl:retire:${card(c.key)}`, label: 'Retirer de la file', run: () => retire(deps, c) },
            ],
      }
    }),
  ]
  const clouds: Row[] = d.view.running.flatMap(c => {
    const k = c.cloud
    if (!k) return []
    const url = k.session ?? k.pr?.url
    return [
      {
        key: c.key,
        title: `${taskLabel(c.id, c.prefix)} · ${c.title}`,
        sub: `${deps.nameOf(cardRoot(d, c))} · ${k.tone === 'quiet' ? 'sans nouvelles ' : ''}${k.word}`,
        alert: k.tone === 'quiet',
        gestures: [
          ...(url ? [{ key: `ctl:open:${card(c.key)}`, label: 'Ouvrir', fail: '', run: () => deps.openUrl(url) }] : []),
          ...(k.tone === 'quiet' ? [{ key: `ctl:retire:${card(c.key)}`, label: 'Remettre à lancer', run: () => retireRunning($, deps, c) }] : []),
        ],
      },
    ]
  })
  const n = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`
  // RM-625 : « Autoriser le cloud » coupé, l'écran n'en dit rien.
  const cloudOn = await deps.cloudAllowed()
  const nothing = [n(d.finished.length, 'finie', 'finies'), ...(d.asleep > 0 ? [`${d.asleep} en veille`] : []), ...(cloudOn ? [`${clouds.length} dans le cloud`] : [])].join(', ')

  // ---- le titre
  const open = occupied.works.length
  const heavy = occupied.works.filter(w => w.level === 'lourd').length
  const tests = occupied.works.filter(w => w.kind === 'test').length
  const verdict = screenVerdict(d)
  const full = verdict === 'plein'
  const verdictPill = verdict && (() => {
    const p = pillIcon({ text: verdict, bg: full ? palette.lateTint : palette.doneTint, fg: full ? palette.lateOn : palette.text, height: 20, weight: 500 })
    return Svg ? <Svg source={p.source} alt={verdict} width={p.width} height={p.height} /> : <Text color={full ? palette.lateOn : palette.text}>{verdict}</Text>
  })()
  const toPause = pauseAllTargets([...d.view.running, ...d.view.hidden]).length
  const toResume = d.queue.filter(q => q.kind === 'resume' && q.held && d.view.queued.some(c => c.key === queueCardKey(q))).length + d.view.queued.filter(c => c.orphan).length
  const general: Gesture | undefined =
    toPause > 0
      ? { key: 'ctl:pause-all', label: 'Tout en pause', confirm: 'Oui, tout en pause', run: () => pauseAll($, deps) }
      : toResume > 0
        ? { key: 'ctl:resume-all', label: 'Tout reprendre', run: () => resumeAll($, deps) }
        : undefined

  const choice = (key: string, label: string, on: boolean) => (
    <Box key={`choice:${key}`} {...edge} width="50%" {...(on ? { backgroundColor: chosen } : { hover: { backgroundColor: palette.hover } })}>
      {zone(
        `ctl:by:${key}`,
        label,
        <Box flexDirection="row" justifyContent="center" alignItems="center">
          {strut(24)}
          <Text color={on ? palette.text : palette.text2} weight={on ? 'semibold' : undefined}>
            {label}
          </Text>
        </Box>,
        tap(() => {
          byWeight = key === 'poids'
          openRow = ''
        }),
        { rows: 2, grow: true },
      )}
    </Box>
  )

  return (
    <Box flexDirection="column" gap={SPACE.root} paddingX={SPACE.indent} paddingTop="sm" paddingBottom="md">
      <Box key="title" flexDirection="row" alignItems="center" gap={SPACE.row}>
        <Text size="heading" weight="semibold">
          Ordinateur
        </Text>
        {verdictPill}
        <Box flexGrow={1} />
        {general && link(general)}
      </Box>
      <Box key="say" flexDirection="column">
        {d.note === '' && <Text wrap="wrap">{sentenceOf({ heavy, tests, open, waitingTests: occupied.waiting.length, waitingTasks: d.view.queued.length })}</Text>}
        {computer ? caption(`${giga(computer.used)} Go de mémoire pris sur ${giga(computer.total)}, processeur à ${Math.round(computer.cpu)} %`) : caption("La mesure du Mac n'a pas pu se lire : l'écran dit ce qui est ouvert, pas ce que ça pèse.", palette.blockOn)}
      </Box>
      {d.note !== '' && <Box key="note">{caption(d.note, palette.lateOn)}</Box>}
      {controlNote !== '' && <Box key="act-note">{caption(controlNote, palette.lateOn)}</Box>}
      {controlInfo !== '' && <Box key="act-info">{caption(controlInfo)}</Box>}
      {/* La case choisie ne touche pas le bord de son bandeau : 2 px, comme la maquette (RM-867, lot H). */}
      {occupied.measured && groups.length > 0 && (
        <Box key="views" {...edge} paddingX={0.2} paddingY={0.1} flexDirection="row" backgroundColor={palette.btn}>
          {choice('poids', 'Par poids', weightView)}
          {choice('projet', 'Par projet', !weightView)}
        </Box>
      )}
      {bar}
      <Box key="groups" flexDirection="column">
        {list}
        {occupied.measured && (
          <Box key="group:mac" flexDirection="column">
            {head({ key: 'mac', name: 'Le reste du Mac', hex: palette.text3, share: rest, open: macOpen, press: flip('mac', macOpen) })}
            {macOpen && <Box paddingX={SPACE.textButtons}>{caption("L'app Claude, Docker, macOS et tes autres applications. Rien à régler ici.")}</Box>}
          </Box>
        )}
        {occupied.measured && head({ key: 'libre', name: 'Libre', hex: palette.sel, share: free, light: true })}
      </Box>
      {waiting.length > 0 && (
        <Box key="waiting" flexDirection="column">
          {divider}
          {head({ key: 'attente', name: 'Attend son tour', note: `${waiting.length}` })}
          {waiting.map(row)}
        </Box>
      )}
      <Box key="nothing" flexDirection="column">
        {divider}
        {head({ key: 'rien', name: 'Ne prend rien', note: nothing, open: nothingOpen, press: flip('rien', nothingOpen) })}
        {nothingOpen && (
          <Box flexDirection="column" gap={SPACE.tight}>
            {cloudOn && <Box paddingX={SPACE.textButtons}>{caption("Le cloud travaille sur un autre ordinateur. Il ne pèse ici qu'à sa fusion, quand ses tests passent : ils apparaissent alors dans la barre.")}</Box>}
            {cloudOn && clouds.map(row)}
            {d.asleep > 0 && <Box paddingX={SPACE.textButtons}>{caption(`${n(d.asleep, 'session en veille : son programme est fermé, son travail pas fini. Elle repart', 'sessions en veille : leur programme est fermé, leur travail pas fini. Elles repartent')} à ton prochain message.`)}</Box>}
            {d.finished.length > 0 && (
              <Box flexDirection="row" paddingX={SPACE.textButtons}>
                {link({ key: 'ctl:archive-all', label: d.finished.length > 1 ? `Archiver les ${d.finished.length} sessions finies` : 'Archiver la session finie', confirm: d.finished.length > 1 ? `Oui, archiver les ${d.finished.length}` : "Oui, l'archiver", run: () => archiveAll(deps, d.finished) })}
              </Box>
            )}
          </Box>
        )}
      </Box>
    </Box>
  )
}
