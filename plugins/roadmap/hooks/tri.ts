// Trier le retard, une task à la fois (RM-847, lot H, maquette finale) : la plus vieille d'abord, une date ou l'abandon en
// un clic. Un geste ne s'écrit pas tout de suite : il attend dans la vue, comme « Marquer faite » (#556), et la liste le
// montre déjà. L'annuler n'a donc rien à défaire dans le fichier. Que des calculs : l'écriture est dans `flushTri`.
import { batchDays, daysBetween, editInTexts, parseRoadmap, shiftDay, taskKey } from './parse'
import type { LintRules, Task } from './parse'

/** Le geste retenu d'une task (clé `taskKey`) : sa nouvelle date ; sans date, elle est abandonnée. */
export type TriGesture = { key: string; due?: string }
/** Le tri dans la vue : ouvert ou non, les passées, les gestes qui attendent et l'échéance de leur écriture. */
export type Tri = { open: boolean; skip: string[]; held: TriGesture[]; until?: number }

/** La pause après laquelle les gestes s'écrivent. */
export const TRI_MS = 30_000
/** Les gestes retenus au plus : au-delà, tous partent sauf le dernier. */
export const TRI_MAX = 10

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** Les trois dates offertes : aujourd'hui, le lundi qui suit, le premier lundi du mois suivant (le suivant si c'est le même). */
export function triDays(today: string): { label: string; due: string }[] {
  const { monday } = batchDays(today)
  const first = `${shiftDay(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`
  const inMonth = batchDays(shiftDay(first, -1)).monday
  return [
    { label: "Aujourd'hui", due: today },
    { label: 'Lundi', due: monday },
    { label: `En ${MONTHS[Number(first.slice(5, 7)) - 1]}`, due: inMonth === monday ? shiftDay(monday, 7) : inMonth },
  ]
}

/** Celles qui restent à trier, la plus vieille d'abord ; à date égale, le plus petit numéro. Un thème suit la date de ses tasks : il n'en fait pas partie. */
export function triQueue(late: readonly Task[], skip: readonly string[]): Task[] {
  const rank = (t: Task) => (t.id === undefined ? Number.MAX_SAFE_INTEGER : Number(t.id))
  return late.filter(t => !t.isParent && !skip.includes(taskKey(t))).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || rank(a) - rank(b))
}

/** « La plus vieille attend depuis 6 semaines. » : en jours sous deux semaines, comme le survol de la frise. */
export function triSay(due: string, today: string): string {
  const days = daysBetween(due, today)
  return `La plus vieille attend depuis ${days < 14 ? `${days} jour${days > 1 ? 's' : ''}` : `${Math.round(days / 7)} semaines`}.`
}

/** Un geste de plus : il attend, le dernier d'une task remplace le sien, et l'écriture repart pour une pause entière. */
export function triHold(tri: Tri, gesture: TriGesture, now: number): Tri {
  return { ...tri, held: [...tri.held.filter(g => g.key !== gesture.key), gesture], until: now + TRI_MS }
}

/** « Annuler le dernier geste » : il s'efface, rien n'avait été écrit. */
export function triUndo(tri: Tri): Tri {
  const { until, ...rest } = tri
  const held = tri.held.slice(0, -1)
  return { ...rest, held, ...(held.length > 0 && until !== undefined ? { until } : {}) }
}

/** Les gestes partis à l'écriture quittent l'attente ; un geste posé entre-temps y reste. */
export function triDrop(tri: Tri, sent: readonly TriGesture[]): Tri {
  const { until, ...rest } = tri
  const held = tri.held.filter(g => !sent.some(x => x.key === g.key && x.due === g.due))
  return { ...rest, held, ...(held.length > 0 && until !== undefined ? { until } : {}) }
}

/** Ce qui s'écrit maintenant et ce qui attend encore : tout après la pause ou à la fermeture (`force`). */
export function triSplit(tri: Tri | undefined, now: number, force = false): { write: TriGesture[]; keep: TriGesture[] } {
  const held = tri?.held ?? []
  if (force || (tri?.until !== undefined && now >= tri.until)) return { write: held, keep: [] }
  return held.length >= TRI_MAX ? { write: held.slice(0, -1), keep: held.slice(-1) } : { write: [], keep: held }
}

/** Les tasks ouvertes comme si les gestes étaient écrits ; sans geste, la même liste. */
export function withHeld(tasks: Task[], held: readonly TriGesture[]): Task[] {
  if (held.length === 0) return tasks
  const by = new Map(held.map(g => [g.key, g] as const))
  return tasks.flatMap(t => {
    const g = t.done ? undefined : by.get(taskKey(t))
    return g === undefined ? [t] : g.due === undefined ? [] : [{ ...t, due: g.due }]
  })
}

/** Les dates des gestes posées dans le texte de ROADMAP.md, en une fois ; un refus se dit et n'arrête pas les autres. */
export function triInText(open: string, gestures: readonly TriGesture[], rules: Partial<LintRules>): { open: string; moved: Task[]; refused: { key: string; why: string }[] } {
  let text = open
  const moved: Task[] = []
  const refused: { key: string; why: string }[] = []
  for (const g of gestures) {
    // Relue à chaque geste : une ligne se retrouve par sa place, qui a pu bouger.
    const task = parseRoadmap(text, 'ROADMAP.md').find(t => !t.done && taskKey(t) === g.key)
    const out = task === undefined ? { error: 'a quitté la roadmap' } : editInTexts(text, task, { due: g.due ?? '' }, rules)
    if ('error' in out) refused.push({ key: g.key, why: out.error })
    else if (task) {
      text = out.open
      moved.push(task)
    }
  }
  return { open: text, moved, refused }
}
