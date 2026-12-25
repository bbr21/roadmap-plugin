// Les tasks en sommeil (RM-873, lot E, docs/plans/feat-tasks-en-sommeil) : sans code, trente jours sans mouvement.
// Des règles pures, à l'écran seulement : rien ne s'écrit dans la roadmap. N'importe que `lecture.ts`.
import { daysBetween, isAbandoned, isPriority, parseRoadmap, shiftDay } from './lecture'
import type { Task } from './lecture'

export const SLEEP_DAYS = 30
/** Au-delà, un outil a rangé la roadmap : aucune de ses lignes ne compte comme une touche. */
const TOUCH_MAX = 20

/** Les touches d'un projet : numéro → le jour (AAAA-MM-JJ). */
export type Touches = Readonly<Record<string, string>>

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
/** Une date qui existe au calendrier : `2026-13-45` n'en est pas une. */
const isDay = (d: unknown): d is string => typeof d === 'string' && DATE_RE.test(d) && new Date(`${d}T00:00:00Z`).toJSON()?.slice(0, 10) === d

/** Le `due:` écrit : celui d'une mère est calculé, l'écrit est dans `ownDue` (#125). */
const writtenDue = (t: Task) => (t.isParent ? t.ownDue : t.due)?.slice(0, 10)

/** Le dernier mouvement : la plus récente des dates de la ligne et de sa touche, jusqu'à aujourd'hui. */
export function lastMoved(task: Task, today: string, touches: Touches = {}): string | undefined {
  const inText = `${task.label} ${task.note ?? ''}`.match(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g) ?? []
  const days = [task.ouvert, task.relance, writtenDue(task), task.etat?.at, ...(task.livre ?? []).map(p => p.date), ...inText, task.id === undefined ? undefined : touches[task.id]]
  let last: string | undefined
  for (const day of days) {
    const d = day?.slice(0, 10)
    if (isDay(d) && d <= today && (last === undefined || d > last)) last = d
  }
  return last
}

/** Le jour où elle s'endort ; rien quand elle ne dort jamais. */
export function sleepDay(task: Task, today: string, touches?: Touches): string | undefined {
  const due = writtenDue(task)
  if ((due !== undefined && due >= today) || task.tous !== undefined || task.skill !== undefined || isPriority(task)) return undefined
  const last = lastMoved(task, today, touches)
  return last === undefined ? undefined : shiftDay(last, SLEEP_DAYS)
}

/**
 * Les ouvertes qui dorment. Jamais un sujet (la plus haute, avec des tasks sous elle) ; une mère sous un sujet,
 * seulement si tout ce qu'elle porte d'ouvert dort aussi. `busy` : une session la travaille.
 */
export function asleepIn(open: readonly Task[], o: { today: string; touches?: Touches; busy: (t: Task) => boolean; closed?: readonly Task[] }): Set<Task> {
  const openIds = new Set(open.flatMap(t => (t.id === undefined ? [] : [t.id])))
  const kids = new Map<string, Task[]>()
  const mothers = new Set<string>()
  for (const t of [...open, ...(o.closed ?? [])]) {
    if (t.parent === undefined || t.parent === t.id || isAbandoned(t)) continue
    mothers.add(t.parent)
    if (!t.done) kids.set(t.parent, [...(kids.get(t.parent) ?? []), t])
  }
  const own = new Map(
    open.map(t => {
      const day = sleepDay(t, o.today, o.touches)
      return [t, day !== undefined && day <= o.today && !o.busy(t)] as const
    }),
  )
  const out = new Set<Task>()
  for (const t of open) {
    const top = t.parent === undefined || t.parent === t.id || !openIds.has(t.parent)
    if (!own.get(t) || (top && t.id !== undefined && mothers.has(t.id))) continue
    // `seen` grandit pendant la boucle : toute la descendance, sans tourner sur un cycle de parents.
    const seen = new Set([t])
    for (const x of seen) for (const k of x.id === undefined ? [] : (kids.get(x.id) ?? [])) seen.add(k)
    if ([...seen].every(x => own.get(x))) out.add(t)
  }
  return out
}

/** Les numéros des lignes ouvertes neuves ou changées ; sans `before`, ou au-delà de vingt, aucun. */
export function touchedIds(before: string | undefined, after: string): string[] {
  if (before === undefined) return []
  // La ligne telle que lue, sans sa place : déplacée sans changer, elle n'est pas touchée.
  const said = (t: Task) => JSON.stringify({ ...t, key: undefined, section: undefined })
  const open = (text: string) => parseRoadmap(text, 'ROADMAP.md').filter(t => !t.done && t.id !== undefined)
  const old = new Set(open(before).map(said))
  const ids = [...new Set(open(after).filter(t => !old.has(said(t))).map(t => t.id!))]
  return ids.length > TOUCH_MAX ? [] : ids
}

/** Les numéros qu'un message nomme : `#12`, `RM-12` au préfixe du projet ; jamais dans une adresse. */
export function namedIds(text: string, prefix?: string): string[] {
  const bare = text.replace(/\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+/gi, ' ')
  const ref = prefix ? `(?:#(?:${prefix}-)?|${prefix}-)` : '#'
  const found = bare.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_#/&-])${ref}([1-9]\\d*)(?![\\p{L}\\p{N}_])`, 'gu'))
  return [...new Set([...found].map(m => m[1]!))]
}

/** Les touches à garder ; rien quand rien ne change. Celles de plus de trente jours, et tout ce qui n'est pas une date, partent. */
export function withTouches(was: unknown, ids: readonly string[], today: string): Record<string, string> | undefined {
  const had = typeof was === 'object' && was !== null ? Object.entries(was) : []
  const next: Record<string, string> = {}
  for (const [id, day] of had) if (isDay(day) && daysBetween(day, today) <= SLEEP_DAYS) next[id] = day
  for (const id of ids) next[id] = today
  const same = Object.keys(next).length === had.length && had.every(([id, day]) => next[id] === day)
  return same ? undefined : next
}

export const asleepLabel = (n: number): string => `${n} en sommeil`
