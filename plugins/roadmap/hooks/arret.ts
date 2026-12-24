// Ce qui est arrêté depuis plus de 15 minutes (RM-857, BBR le 2026-12-24 : « Oui, toujours »). Un gardien arrêté laisse sa
// PR à Maestro ; une session qui attend la personne, ou une task prise à l'arrêt sans que rien ne soit demandé (F328),
// réveille Maestro. Cas d'origine : le gardien en pause de 06:45 à 08:23, la nuit du 24. Fonctions pures : `socle.tsx` lit
// la liste des sessions et envoie.
import { person } from './lecture'
import { isGardienSession } from './gardien'
import { sessionTitleId } from './parse'

/** Arrêtée depuis moins longtemps, une session ne compte pas. */
export const STOPPED_MS = 15 * 60_000

/** `asks` : une carte, un formulaire ou une question attend ; `paused` : l'app l'a coupée ; `idle` : au repos, sa ligne ouverte. */
export type StallKind = 'asks' | 'paused' | 'failed' | 'idle'
/** `since` : la date de sa dernière activité, telle que l'app la donne ; elle dit de quel arrêt on a déjà parlé. */
export type Stall = { sessionId: string; title: string; kind: StallKind; minutes: number; since: string; maestro?: string }
/** Ce que la session a laissé en fin de tour : ce qu'elle attend de la personne, et si elle s'est dite prête. */
export type StallNote = { waits?: string; ready?: boolean }

type Row = { sessionId?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown; isRunning?: unknown; live?: unknown; state?: unknown; lastActivityAt?: unknown; startedBy?: unknown }
const rowOf = (raw: unknown): Row => (typeof raw === 'object' && raw !== null ? (raw as Row) : {})

/** Les minutes depuis la dernière activité, `STOPPED_MS` passé ; sinon rien, date illisible comprise. */
function quietMinutes(r: Row, now: number): number | undefined {
  const age = typeof r.lastActivityAt === 'string' ? now - Date.parse(r.lastActivityAt) : NaN
  return age >= STOPPED_MS ? Math.floor(age / 60_000) : undefined
}

/**
 * La session est-elle arrêtée : une demande sans réponse, un échec, ou coupée par l'app ? Un test long ou une attente dans
 * la file (« working ») n'est pas un arrêt, le repos non plus. Une app qui ne dit pas l'état : on ne sait pas, rien.
 */
export function sessionStopped(raw: unknown, now: number): { kind: Exclude<StallKind, 'idle'>; minutes: number } | undefined {
  const r = rowOf(raw)
  if (typeof r.state !== 'string') return undefined
  const minutes = quietMinutes(r, now)
  if (minutes === undefined) return undefined
  if (r.state === 'needs_input') return { kind: 'asks', minutes }
  if (r.state === 'failed') return { kind: 'failed', minutes }
  return r.state !== 'working' && r.live === false && r.isRunning !== true ? { kind: 'paused', minutes } : undefined
}

/**
 * Les arrêts à dire à Maestro, dans l'ordre de la liste : la session d'une task prise (`taken`), ou le gardien ; chacun une
 * fois (`told` : session, date de l'arrêt). Une session prête attend sa fusion, elle ne compte pas ; un gardien en pause
 * n'est à l'arrêt que s'il tient une PR (`held`), un gardien au repos jamais.
 */
export function stalls(rows: readonly unknown[], o: { now: number; match: readonly string[]; taken: ReadonlySet<string>; held: boolean; told: Record<string, string>; notes: Record<string, StallNote> }): Stall[] {
  const out: Stall[] = []
  for (const raw of rows) {
    const r = rowOf(raw)
    const { sessionId, title, cwd, lastActivityAt: since } = r
    if (typeof sessionId !== 'string' || typeof title !== 'string' || typeof cwd !== 'string' || typeof since !== 'string') continue
    if (r.isArchived !== false || typeof r.state !== 'string' || r.state === 'working' || !o.match.some(prefix => cwd.startsWith(prefix))) continue
    if (o.told[sessionId] === since) continue
    const gardien = isGardienSession(title)
    const id = sessionTitleId(title)
    if (!gardien && (id === undefined || !o.taken.has(id))) continue
    const minutes = quietMinutes(r, o.now)
    if (minutes === undefined) continue
    let kind: StallKind | undefined = sessionStopped(r, o.now)?.kind
    if (gardien) {
      if (kind === undefined || (kind === 'paused' && !o.held)) continue
    } else if (kind !== 'asks' && kind !== 'failed') {
      const note = o.notes[sessionId]
      if (note?.waits !== undefined) kind = 'asks'
      else if (note?.ready) continue
      else kind = 'idle'
    }
    out.push({ sessionId, title, kind, minutes, since, ...(typeof r.startedBy === 'string' ? { maestro: r.startedBy } : {}) })
  }
  return out
}

const PHRASES: Record<StallKind, string> = { asks: 'attend une réponse', paused: 'est en pause', failed: 'est en échec', idle: "est à l'arrêt" }
const plain = (title: string): string => title.replace(/[`\s]+/g, ' ').trim().slice(0, 80)
const line = (s: Stall): string => `${plain(s.title)} (${s.sessionId}) ${PHRASES[s.kind]} depuis ${s.minutes} min.`

/** Le message à Maestro : une ligne par arrêt, puis le geste. */
export function stallText(list: readonly Stall[]): string {
  const out = list.map(line)
  out.push('Réveil du panneau roadmap (RM-857) : ces sessions sont arrêtées depuis plus de 15 minutes. Lis chacune (`get_session`, `list_events`) avant d\'agir.')
  if (list.some(s => s.kind === 'asks' && !isGardienSession(s.title))) out.push(`Une question ou une carte qui attend : dis-la à ${person()} en une ligne avec le lien de la session, sans répondre à sa place.`)
  if (list.some(s => s.kind !== 'asks' && !isGardienSession(s.title))) out.push('Une task arrêtée sans rien demander : relance-la par un message qui dit la suite de son travail, ou dis ce qui la retient.')
  if (list.some(s => isGardienSession(s.title))) out.push(`Le gardien arrêté : teste, fusionne et publie à sa place ses PR prêtes, chacune prise d'abord (\`prise_pr.py prendre … --par maestro --reprendre\`). Ne rejoue pas la commande qui attend sur sa carte : elle attend ${person()}. Une PR qui touche les permissions des sessions reste à ${person()} (#807).`)
  return out.join('\n')
}

/** La notification, pour les seules sessions qui attendent la personne ; sinon rien. */
export function stallNotice(list: readonly Stall[]): string | undefined {
  const asks = list.filter(s => s.kind === 'asks')
  const first = asks[0]
  if (!first) return undefined
  return `${plain(first.title)} attend ta réponse depuis ${first.minutes} min${asks.length > 1 ? `, et ${asks.length - 1} autre${asks.length > 2 ? 's' : ''}` : ''}`
}
