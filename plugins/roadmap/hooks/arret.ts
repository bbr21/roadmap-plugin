// Ce qui est arrêté depuis plus de 15 minutes (RM-857, BBR le 2026-12-24 : « Oui, toujours »). Un gardien arrêté laisse sa
// PR à Maestro ; une session qui attend la personne, ou une task prise à l'arrêt sans que rien ne soit demandé (F328),
// réveille Maestro. Cas d'origine : le gardien en pause de 06:45 à 08:23, la nuit du 24. Fonctions pures : `socle.tsx` lit
// la liste des sessions et envoie.
import { durationLabel, person, prKey, prLabel, taskLabel, type Task } from './lecture'
import { isGardienSession } from './gardien'
import { cloudExtraHeads, RELEASE_WAIT_MS, sessionTitleId } from './parse'
import { isMaestroComment, ownCommentOf, wakeWordOf } from './reveil-cloud'

/** Arrêtée depuis moins longtemps, une session ne compte pas. */
export const STOPPED_MS = 15 * 60_000

/** `asks` : une carte, un formulaire ou une question attend ; `paused` : l'app l'a coupée ; `idle` : au repos, sa ligne ouverte. */
export type StallKind = 'asks' | 'paused' | 'failed' | 'idle'
/**
 * `since` : sa dernière activité d'après l'app, qui la rafraîchit même sans rien de la session (F358) ; `stop` : ce que la
 * session date elle-même de cet arrêt, sa question ou un bord de son tour (0 : rien) ; `loose` : cette date ne changerait
 * pas à l'arrêt suivant (une carte d'autorisation, une session sans note) ; `release` : elle attend une publication (F363).
 */
export type Stall = { sessionId: string; title: string; kind: StallKind; minutes: number; since: string; stop: number; loose: boolean; release?: true; maestro?: string }
/** L'arrêt déjà dit d'une session. */
export type ToldStall = { since: string; stop: number; loose?: true }
/** Ce que la session a laissé en fin de tour : ce qu'elle attend de la personne, si elle s'est dite prête, les tasks qu'elle dit attendre, et si ses commandes de fond tournent (F340) ; l'heure de sa question, du début et de la fin de son dernier tour (F358). */
export type StallNote = { waits?: string; ready?: boolean; after?: readonly string[]; release?: boolean; background?: boolean; asked?: number; began?: number; ended?: number }

/** Une commande de fond sans un mot depuis deux heures est tenue pour figée. */
const BACKGROUND_MAX_MIN = 120

type Row = { sessionId?: unknown; pid?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown; isRunning?: unknown; live?: unknown; state?: unknown; lastActivityAt?: unknown; startedBy?: unknown }
const rowOf = (raw: unknown): Row => (typeof raw === 'object' && raw !== null ? (raw as Row) : {})

/** L'heure de la question en attente ; une question d'avant ce tour est un reste (l'app morte pendant un formulaire). */
const askedOf = (note: StallNote): number | undefined => (note.asked !== undefined && note.asked >= (note.began ?? 0) ? note.asked : undefined)

/** Depuis quand elle est arrêtée : sa question, sinon la fin de son tour ; au milieu d'un tour (carte d'autorisation, échec), seule l'app le sait. */
function stoppedSince(kind: StallKind, byState: StallKind | undefined, note: StallNote, since: unknown): number {
  const ended = byState === 'asks' || byState === 'failed' || (note.ended ?? 0) < (note.began ?? 0) ? undefined : note.ended
  return (kind === 'asks' ? askedOf(note) : undefined) ?? ended ?? (typeof since === 'string' ? Date.parse(since) : NaN)
}

/** Les minutes depuis la dernière activité, `STOPPED_MS` passé ; sinon rien, date illisible comprise. */
function quietMinutes(r: Row, now: number): number | undefined {
  const age = typeof r.lastActivityAt === 'string' ? now - Date.parse(r.lastActivityAt) : NaN
  return age >= STOPPED_MS ? Math.floor(age / 60_000) : undefined
}

/** L'arrêt que dit l'état de la rangée, sans regarder depuis quand. */
function stoppedKind(r: Row): Exclude<StallKind, 'idle'> | undefined {
  if (r.state === 'needs_input') return 'asks'
  if (r.state === 'failed') return 'failed'
  return typeof r.state === 'string' && r.state !== 'working' && r.live === false && r.isRunning !== true ? 'paused' : undefined
}

/**
 * La session est-elle arrêtée : une demande sans réponse, un échec, ou coupée par l'app ? Un test long ou une attente dans
 * la file (« working ») n'est pas un arrêt, le repos non plus. Une app qui ne dit pas l'état : on ne sait pas, rien.
 * Sa durée part de ce que la session a daté (`note`), l'app rafraîchissant sa propre date (F360).
 */
export function sessionStopped(raw: unknown, now: number, note: StallNote = {}): { kind: Exclude<StallKind, 'idle'>; minutes: number } | undefined {
  const r = rowOf(raw)
  const kind = stoppedKind(r)
  const age = kind === undefined ? NaN : now - stoppedSince(kind, kind, note, r.lastActivityAt)
  return kind !== undefined && age >= STOPPED_MS ? { kind, minutes: Math.floor(age / 60_000) } : undefined
}

type Watch = { match: readonly string[]; taken: ReadonlySet<string>; told: Record<string, unknown> }
type Resting = { r: Row; sessionId: string; title: string; since: string; gardien: boolean; id: string | undefined }

/** L'arrêt déjà dit, relu de l'état ; une version d'avant ne gardait que la date de l'app. */
function toldStall(value: unknown): ToldStall | undefined {
  if (typeof value === 'string') return { since: value, stop: -1 }
  const v = value as Partial<ToldStall> | null | undefined
  return typeof v === 'object' && v !== null && typeof v.since === 'string' && typeof v.stop === 'number' ? { since: v.since, stop: v.stop, ...(v.loose === true ? { loose: true as const } : {}) } : undefined
}

/** Ce qu'on garde d'un arrêt dit. */
export function toldOf(s: Stall): ToldStall {
  return { since: s.since, stop: s.stop, ...(s.loose ? { loose: true as const } : {}) }
}

/**
 * Les arrêts dits à garder : ceux des sessions encore dans la liste. Un arrêt que la session ne date pas (`loose`) s'oublie
 * dès qu'elle est vue au travail : la carte suivante se dira.
 */
export function toldKept(told: Record<string, unknown>, rows: readonly unknown[]): Record<string, unknown> {
  const states = new Map(rows.map(rowOf).map(r => [r.sessionId, r.state]))
  return Object.fromEntries(Object.entries(told).filter(([id, t]) => states.has(id) && !(states.get(id) === 'working' && toldStall(t)?.loose)))
}

/** Les sessions du projet au repos, d'une task prise ou du gardien, dont l'app a bougé la date depuis le dernier arrêt dit : seules leurs notes se lisent. */
export function restingSessions(rows: readonly unknown[], o: Watch): Resting[] {
  const out: Resting[] = []
  for (const raw of rows) {
    const r = rowOf(raw)
    const { sessionId, title, cwd, lastActivityAt: since } = r
    if (typeof sessionId !== 'string' || typeof title !== 'string' || typeof cwd !== 'string' || typeof since !== 'string') continue
    if (r.isArchived !== false || typeof r.state !== 'string' || r.state === 'working' || !o.match.some(prefix => cwd.startsWith(prefix))) continue
    if (toldStall(o.told[sessionId])?.since === since) continue
    const gardien = isGardienSession(title)
    const id = sessionTitleId(title)
    if (gardien || (id !== undefined && o.taken.has(id))) out.push({ r, sessionId, title, since, gardien, id })
  }
  return out
}

/**
 * Les arrêts à dire à Maestro, dans l'ordre de la liste : la session d'une task prise (`taken`), ou le gardien ; chacun une
 * fois (`told`), reconnu à ce que la session date elle-même : l'app rafraîchit `lastActivityAt` d'un formulaire que personne
 * n'a touché (F358). Sa durée part de la question, ou de la fin du tour ; sinon de cette date de l'app.
 * Une session prête attend sa fusion, elle ne compte pas ; un gardien en pause n'est à l'arrêt que s'il tient une PR
 * (`held`), un gardien au repos jamais. Au repos en attendant une autre task encore ouverte (`open`), une session n'a rien à
 * faire : elle se dit quand cette task se ferme (F340). Un test long ou en file n'est jamais un arrêt (BBR, 2026-12-24) :
 * ni une session dont un ticket vit dans la file du Mac (`queued`), ni celle qui attend ses commandes de fond, vivantes tant
 * que l'app tient son processus.
 */
export function stalls(rows: readonly unknown[], o: Watch & { now: number; held: boolean; notes: Record<string, StallNote>; open?: ReadonlySet<string>; queued?: ReadonlySet<string> }): Stall[] {
  const out: Stall[] = []
  for (const { r, sessionId, title, since, gardien, id } of restingSessions(rows, o)) {
    const note = o.notes[sessionId] ?? {}
    const asked = askedOf(note)
    let kind: StallKind | undefined = stoppedKind(r)
    const byState = kind
    if (gardien) {
      if (kind === undefined || (kind === 'paused' && !o.held)) continue
    } else if (kind !== 'asks' && kind !== 'failed') {
      if (note.waits !== undefined) kind = 'asks'
      else if (note.ready || note.after?.some(a => a !== id && o.open?.has(a))) continue
      else if (o.queued?.has(sessionId) || (note.background && r.live !== false && !((quietMinutes(r, o.now) ?? 0) >= BACKGROUND_MAX_MIN))) continue
      else kind = 'idle'
    }
    if (kind === undefined) continue
    const from = stoppedSince(kind, byState, note, since)
    if (!(o.now - from >= STOPPED_MS)) continue
    // F363 : elle a dit attendre une publication ou une fusion ; au bout de deux heures, elle a pu se perdre.
    const release = kind === 'idle' && note.release === true
    if (release && o.now - from < RELEASE_WAIT_MS) continue
    const stop = Math.max(note.began ?? 0, note.ended ?? 0, asked ?? 0)
    const told = toldStall(o.told[sessionId])
    if (told !== undefined && told.stop === stop) continue
    const loose = stop === 0 || (byState === 'asks' && asked === undefined)
    out.push({ sessionId, title, kind, minutes: Math.floor((o.now - from) / 60_000), since, stop, loose, ...(release ? { release: true as const } : {}), ...(typeof r.startedBy === 'string' ? { maestro: r.startedBy } : {}) })
  }
  return out
}

/**
 * Les sessions dont un test vit dans la file du Mac : du processus de chaque ticket (`pids`) on remonte ses parents (`ps`, la
 * sortie de `ps -A -o pid=,ppid=`) jusqu'au processus d'une session (`pid` de sa rangée). La branche du ticket ne suffit pas :
 * une session teste souvent une autre copie que la sienne.
 */
export function queuedSessions(rows: readonly unknown[], pids: readonly number[], ps: string): Set<string> {
  const parents = new Map(ps.split('\n').flatMap((l): [number, number][] => {
    const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(l)
    return m ? [[Number(m[1]), Number(m[2])]] : []
  }))
  const sessions = new Map(rows.map(rowOf).flatMap((r): [number, string][] => (typeof r.pid === 'number' && r.pid > 1 && typeof r.sessionId === 'string' ? [[r.pid, r.sessionId]] : [])))
  const out = new Set<string>()
  for (const start of pids) {
    const seen = new Set<number>()
    for (let pid = parents.get(start); pid !== undefined && !seen.has(pid); pid = parents.get(pid)) {
      seen.add(pid)
      const id = sessions.get(pid)
      if (id === undefined) continue
      out.add(id)
      break
    }
  }
  return out
}

const PHRASES: Record<StallKind, string> = { asks: 'attend une réponse', paused: 'est en pause', failed: 'est en échec', idle: "est à l'arrêt" }
const plain = (title: string): string => title.replace(/[`\s]+/g, ' ').trim().slice(0, 80)
const RELEASE_PHRASE = 'attend toujours une publication ou une fusion'
const line = (s: Stall): string => `${plain(s.title)} (${s.sessionId}) ${s.release ? RELEASE_PHRASE : PHRASES[s.kind]} depuis ${durationLabel(s.minutes * 60_000)}.`

/** Le message à Maestro : une ligne par arrêt, puis le geste. */
export function stallText(list: readonly Stall[]): string {
  const out = list.map(line)
  out.push('Réveil du panneau roadmap (RM-857) : ces sessions sont arrêtées depuis plus de 15 minutes. Lis chacune (`get_session`, `list_events`) avant d\'agir.')
  if (list.some(s => s.kind === 'asks' && !isGardienSession(s.title))) out.push(`Une question ou une carte qui attend : dis-la à ${person()} en une ligne avec le lien de la session, sans répondre à sa place.`)
  if (list.some(s => s.kind !== 'asks' && !isGardienSession(s.title))) out.push('Une task arrêtée sans rien demander : relance-la par un message qui dit la suite de son travail, ou dis ce qui la retient.')
  if (list.some(s => isGardienSession(s.title))) out.push(`Le gardien arrêté : teste, fusionne et publie à sa place ses PR prêtes, chacune prise d'abord (\`prise_pr.py prendre … --par maestro --reprendre\`). Ne rejoue pas la commande qui attend sur sa carte : elle attend ${person()}. Une PR qui touche les permissions des sessions reste à ${person()} (#807).`)
  return out.join('\n')
}

/** Ce message dit-il déjà que cette session est à l'arrêt (F363) ? Maestro ne la relit pas « silencieuse » juste dessous. */
export function stallSaid(text: string, sessionId: string): boolean {
  return [PHRASES.idle, PHRASES.paused, RELEASE_PHRASE].some(p => text.includes(`(${sessionId}) ${p} depuis`))
}

/** La notification, pour les seules sessions qui attendent la personne ; sinon rien. */
export function stallNotice(list: readonly Stall[]): string | undefined {
  const asks = list.filter(s => s.kind === 'asks')
  const first = asks[0]
  if (!first) return undefined
  return `${plain(first.title)} attend ta réponse depuis ${durationLabel(first.minutes * 60_000)}${asks.length > 1 ? `, et ${asks.length - 1} autre${asks.length > 2 ? 's' : ''}` : ''}`
}

// --- La session cloud muette (RM-443) ----------------------------------------------------------------------------------
// L'app ne dit pas l'état d'une session cloud : seule sa PR ouverte, immobile, le laisse voir.

/** Le dernier `updatedAt` vu d'une PR, et combien de fois elle a été dite muette. */
export type CloudQuiet = { at: string; n: number }
export type QuietCloud = { key: string; id: string; prefix?: string; pr: number; repo?: string; at: string; n: number; minutes: number }

const CLOUD_MUTE_MAX_MS = 2 * 3_600_000

/**
 * Les PR à dire muettes : ouvertes, hors fork, d'une ligne `lieu:cloud` prise (toutes ses PR), immobiles depuis 15 min,
 * le double à chaque fois déjà dite, 2 h au plus ; une fois par `updatedAt`. Jamais une task tenue par une session du Mac
 * (`held`), ni celle qu'une session de `rows` (celles du projet) montre au travail.
 */
export function quietCloudPrs(tasks: readonly Task[], prs: unknown, rows: readonly unknown[], now: number, told: Record<string, unknown>, held: ReadonlySet<string> = new Set()): QuietCloud[] {
  if (!Array.isArray(prs)) return []
  const working = new Set(rows.map(rowOf).flatMap(r => (r.state === 'working' && typeof r.title === 'string' ? [sessionTitleId(r.title)] : [])))
  const lines = tasks.filter(t => !t.done && t.lieu === 'cloud' && t.branche && t.id !== undefined && !held.has(t.id) && !working.has(t.id))
  const extra = cloudExtraHeads(tasks.filter(t => !t.done), prs, held)
  return lines.flatMap(t => {
    const heads = [t.branche, ...(extra.get(t.id as string) ?? [])]
    return heads.flatMap(head => {
      const p = prs.find(x => {
        const o = x as { headRefName?: unknown; state?: unknown; isCrossRepository?: unknown } | null
        return o?.headRefName === head && o?.state === 'OPEN' && o?.isCrossRepository !== true
      }) as { number?: unknown; updatedAt?: unknown; repo?: unknown } | undefined
      if (!p || typeof p.number !== 'number' || typeof p.updatedAt !== 'string') return []
      const repo = typeof p.repo === 'string' && p.repo ? p.repo : undefined
      const key = prKey({ number: p.number, repo })
      const before = told[key] as Partial<CloudQuiet> | undefined
      if (before?.at === p.updatedAt) return []
      const n = typeof before?.n === 'number' ? before.n : 0
      const age = now - Date.parse(p.updatedAt)
      if (!(age >= Math.min(STOPPED_MS * 2 ** n, CLOUD_MUTE_MAX_MS))) return []
      return [{ key, id: t.id as string, ...(t.prefix ? { prefix: t.prefix } : {}), pr: p.number, ...(repo ? { repo } : {}), at: p.updatedAt, n, minutes: Math.floor(age / 60_000) }]
    })
  })
}

/**
 * Le dernier mot de la session (`gh pr view`) explique-t-il son silence ? « prête » : oui ; « attend une réponse » ou
 * « bloquée » : oui, tant que Maestro n'a rien répondu depuis. Autre mot ou aucun : non.
 */
export function quietSaid(pr: unknown): boolean {
  const own = ownCommentOf(pr as Parameters<typeof ownCommentOf>[0])
  const word = own ? wakeWordOf(own.last.body) : undefined
  if (!own || word === undefined) return false
  if (word === 'ready') return true
  const comments = (pr as { comments: { body?: unknown; createdAt?: unknown }[] }).comments
  return !comments.some(c => c && isMaestroComment(c.body) && Date.parse(String(c.createdAt)) > Date.parse(own.at))
}

/** Le message à Maestro : une ligne par PR, puis le geste ; jamais le texte d'un commentaire. */
export function quietText(list: readonly QuietCloud[]): string {
  return [
    ...list.map(q => `${taskLabel(q.id, q.prefix)} : session cloud sans nouvelles depuis ${durationLabel(q.minutes * 60_000)} (${prLabel({ number: q.pr, repo: q.repo })}).`),
    "Réveil du panneau roadmap (RM-443) : lis les derniers événements de la session avant d'agir. Arrêtée : relance-la par un commentaire « Maestro → session de … » sur sa PR. Un test long qui tourne : ne fais rien.",
  ].join('\n')
}
