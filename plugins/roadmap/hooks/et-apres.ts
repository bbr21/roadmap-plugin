// « Et après ? » (RM-398) : les tasks nées de la session d'une task. Rien n'est tenu à la main : elles se lisent au
// registre des findings, dans les `src:` des lignes, les réponses des autres projets et le relevé de fin de tour.
// Fonctions pures : `socle.tsx` lit et écrit les fichiers. Un numéro d'ici est sans préfixe, comme `Task.id`.
import { safeName, type BoxItem } from './annuaire'
import { idRef, isAbandoned, personNamed, refIsLocal } from './lecture'
import { findingParts, isMother, type Task, type TaskChange } from './parse'

/** Une task née d'une session : créée (ou ouverte d'un finding), enrichie, ou close par elle. */
export type Born = { id: string; at: string; kind: 'new' | 'more' | 'closed' }
/** Une task née dans un autre projet ; `cle` : son dossier dans l'annuaire, `name` : la première ligne du finding. */
export type BornAway = { id: string; prefix?: string; project: string; cle?: string; at: string; name: string }
export type AfterState = 'live' | 'todo' | 'wait' | 'try' | 'done'
export type AfterRow = { task: Task; state: AfterState; at: string }

/** Les lignes montrées avant « Voir les N autres » (une seule de plus se montre). */
export const AFTER_SHOWN = 5
/** Au-delà de tant de tasks existantes touchées, un tour est un rangement : seules ses neuves se notent. */
const TIDY_OVER = 10
/** Les entrées que garde le relevé d'une task. */
const RECORD_MAX = 200

function parsed(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return undefined
  }
}

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {})

/** Le registre des findings : ce que la task `id` a trouvé et qui a sa ligne (ouverte ou rattachée). */
export function bornInLedger(text: string | undefined, id: string): Born[] {
  const rows = parsed(text)
  const out: Born[] = []
  for (const row of Array.isArray(rows) ? rows : []) {
    const r = record(row)
    const sort = record(r.sort)
    if (String(r.de) !== id || (sort.quoi !== 'ligne' && sort.quoi !== 'rattachée')) continue
    const num = idRef(String(sort.tache ?? ''))?.num
    if (num !== undefined) out.push({ id: num, at: typeof sort.le === 'string' ? sort.le : '', kind: sort.quoi === 'ligne' ? 'new' : 'more' })
  }
  return out
}

/** Les tournures d'un `src:` qui disent l'origine, suivies d'un numéro écrit « #12 » ou « RM-12 ». */
const SOURCE_RE = /(?<![\p{L}])(?:findings?\s+(?:F\d+(?:(?:\s*,\s*|\s+et\s+)F\d+)*\s+)?de|(?:session|étude|audit)(?:\s+de)?|suite\s+de|correctif\s+de|preuve\s+à\s+part\s+de|maquette\s+finale\s+de|proposée\s+par)\s+(#[1-9]\d*|#?[A-Z]{2,4}-[1-9]\d*)(?!\d)/giu
/** Ce qui suit le numéro et le donne à un autre projet : « d'adBricks », « de Splitmybill », « chez AAFES ». */
const ELSEWHERE_RE = /^\s*\(?\s*(?:d['’]\s*|de\s+|chez\s+)(\p{L}[\p{L}\p{N}]*)/u
/** Le nom propre écrit juste avant : « (adBricks, session #804) » ; un projet, sauf si c'est celui de la personne. */
const BEFORE_RE = /\((\p{L}[\p{L}\p{N}]*),\s*$/u

/** Un nom propre porte une majuscule (« adBricks » aussi), « après » et « la » non ; celui de la personne n'est pas un projet. */
const isProject = (name: string): boolean => /\p{Lu}/u.test(name) && name !== personNamed()

/** Les lignes dont le `src:` dit qu'elles viennent de la task `id` ; leur date est `ouvert:`. */
export function bornInSources(tasks: readonly Task[], id: string, prefix: string | undefined): Born[] {
  const out: Born[] = []
  for (const t of tasks) {
    if (t.id === undefined || t.id === id || !t.src?.includes(id)) continue
    for (const m of t.src.matchAll(SOURCE_RE)) {
      const ref = idRef(m[1] ?? '')
      if (ref?.num !== id || !refIsLocal(ref, prefix)) continue
      const near = [ELSEWHERE_RE.exec(t.src.slice(m.index + m[0].length))?.[1], BEFORE_RE.exec(t.src.slice(0, m.index))?.[1]]
      if (near.some(name => name !== undefined && isProject(name))) continue
      out.push({ id: t.id, at: t.ouvert ?? '', kind: 'new' })
      break
    }
  }
  return out
}

/** La tête d'une réponse écrite par `annuaire.py` (`_repondre`) ; « écarté chez … » n'en est pas une. */
const REPLY_RE = /^(?:(rattaché à )(\S+)|(\S+) ouverte) chez (.+?)(?= · |\s*\(tâche d'origine |$)/
const REPLY_ORIGIN_RE = /\s*\(tâche d'origine ([^\s)]+)\)\s*$/

/** Les tasks qu'un autre projet a ouvertes (ou complétées) d'un finding de la task `id`, d'après ses réponses. */
export function bornInReplies(items: readonly BoxItem[], id: string, prefix: string | undefined): BornAway[] {
  const out: BornAway[] = []
  for (const item of items) {
    if (item.sorte !== 'reponse') continue
    const text = item.texte.split('\n')[0] ?? ''
    const head = REPLY_RE.exec(text)
    const origin = REPLY_ORIGIN_RE.exec(text)
    const from = idRef(origin?.[1] ?? '')
    const born = idRef(head?.[2] ?? head?.[3] ?? '')
    if (!head || !origin || from?.num !== id || !refIsLocal(from, prefix) || !born) continue
    const first = text.slice(head[0].length, origin.index).replace(/^ · /, '').trim()
    out.push({
      id: born.num,
      ...(born.prefix ? { prefix: born.prefix } : {}),
      project: safeName(head[4] ?? ''),
      cle: item.de.cle,
      at: item.le,
      name: findingParts(first)?.vu ?? first,
    })
  }
  return out
}

/** Le relevé relu de son fichier ; une entrée mal formée tombe. */
export function bornInRecord(value: unknown): Born[] {
  return (Array.isArray(value) ? value : []).flatMap(v => {
    const { id, at, kind } = record(v)
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id) || typeof at !== 'string') return []
    return kind === 'new' || kind === 'more' || kind === 'closed' ? [{ id, at, kind }] : []
  })
}

/** Ce qu'un tour a créé, clos ou enrichi, hors la task `own` de la session. */
export function bornOfTurn(changes: readonly TaskChange[], own: string, at: string): Born[] {
  const touched = changes.flatMap(({ before, after }): Born[] => {
    if (after?.id === undefined || after.id === own) return []
    return [{ id: after.id, at, kind: before === undefined ? 'new' : !before.done && after.done ? 'closed' : 'more' }]
  })
  return touched.filter(b => b.kind !== 'new').length > TIDY_OVER ? touched.filter(b => b.kind === 'new') : touched
}

const RANK: Record<Born['kind'], number> = { new: 2, closed: 1, more: 0 }

/** Une entrée par task, la plus parlante (née, puis close, puis enrichie) ; à égalité, la première. */
export function onePerTask(born: readonly Born[]): Born[] {
  const kept = new Map<string, Born>()
  for (const b of born) {
    const seen = kept.get(b.id)
    if (seen === undefined || RANK[b.kind] > RANK[seen.kind]) kept.set(b.id, b)
  }
  return [...kept.values()]
}

/** Le relevé d'une task après un tour : les `RECORD_MAX` dernières. */
export function mergeRecord(old: unknown, add: readonly Born[]): Born[] {
  return onePerTask([...bornInRecord(old), ...add]).slice(-RECORD_MAX)
}

const MERGED_RE = /\((?:devenue le lot \S+ de|fusionnée dans)\s+((?:#|[A-Z]{2,4}-)[1-9]\d*)/

/** Le numéro de la task qui a pris une task fusionnée, lu dans son libellé. */
export function mergedInto(label: string): string | undefined {
  return idRef(MERGED_RE.exec(label)?.[1] ?? '')?.num
}

const STATE_ORDER: readonly AfterState[] = ['live', 'todo', 'wait', 'try', 'done']

/**
 * Les lignes de « Et après ? » : chaque task née, remplacée par celle qui l'a prise ; hors la task de la fiche, les
 * annulées, ses propres tasks si elle est un thème, et un thème dont une fille est listée. Par état, la plus récente d'abord.
 */
export function afterRows(o: { own: Task; tasks: readonly Task[]; born: readonly Born[]; stateOf: (t: Task) => 'live' | 'blocked' | undefined }): AfterRow[] {
  const byId = new Map(o.tasks.flatMap(t => (t.id === undefined ? [] : [[t.id, t] as const])))
  const rows = new Map<string, AfterRow>()
  for (const b of o.born) {
    let task = byId.get(b.id)
    const seen = new Set<string>()
    while (task?.id !== undefined) {
      seen.add(task.id)
      const into = mergedInto(task.label)
      const next = into === undefined || seen.has(into) ? undefined : byId.get(into)
      if (!next) break
      task = next
    }
    if (task?.id === undefined || task.id === o.own.id || isAbandoned(task) || rows.has(task.id)) continue
    if (o.own.id !== undefined && task.parent === o.own.id) continue
    const live = task.done ? undefined : o.stateOf(task)
    const state: AfterState = task.done
      ? task.verifie === 'non' && task.essai !== undefined ? 'try' : 'done'
      : live === 'live' ? 'live' : live === 'blocked' || (task.attend !== undefined && task.attend !== '-') ? 'wait' : 'todo'
    rows.set(task.id, { task, state, at: b.at })
  }
  const listed = [...rows.values()]
  const parents = new Set(listed.map(r => r.task.parent))
  const when = (r: AfterRow) => (r.task.done ? r.task.fait : undefined) ?? r.at
  return listed
    .filter(r => !(parents.has(r.task.id) && isMother(r.task, o.tasks)))
    .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || when(b).localeCompare(when(a)))
}

const COUNT_WORDS = [['live', 'en cours'], ['todo', 'à lancer'], ['wait', 'en attente'], ['try', 'à essayer']] as const

/** Le compte de la tête de section : « 2 à lancer · 1 à essayer », ou « tout est livré ». */
export function afterCount(states: readonly AfterState[]): string {
  const parts = COUNT_WORDS.flatMap(([state, word]) => {
    const n = states.filter(s => s === state).length
    return n > 0 ? [`${n} ${word}`] : []
  })
  return parts.length > 0 ? parts.join(' · ') : states.length > 0 ? 'tout est livré' : ''
}

/** La ligne d'une roadmap qui porte le numéro `id` dans ses clés : d'un autre projet, on n'analyse qu'elle. */
export function lineOfId(text: string, id: string): string | undefined {
  if (!/^[1-9]\d*$/.test(id)) return undefined
  const key = new RegExp(`\`\\[[^\`]*\\bid:(?:[A-Z]{2,4}-)?${id}\\s*[|\\]][^\`]*\``)
  return text.split('\n').find(line => line.startsWith('- [') && key.test(line))
}
