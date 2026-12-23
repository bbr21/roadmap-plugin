// La barre de Maestro au-dessus de la saisie (RM-847, lot G, version 13 de la planche) : une ligne, la plus pressante, ou
// rien. Une alerte, sinon ce qui t'attend, sinon une livrée à essayer, sinon une close depuis peu. Que des calculs : ce
// que chacune demande de lire est dans `readBar` (`socle.tsx`), qui s'arrête à la première.
import { isAbandoned, shiftDay, taskLabel, todayOf } from './lecture'
import { closedAtOf, durationLabel, missionWords } from './parse'
import type { BrandTask, ContextView, StuckEntry, Task } from './parse'

type Line = {
  /** La couleur de son mot : rouge d'une alerte, orange de ce qui t'attend, violet d'une livrée. */
  tone: 'late' | 'block' | 'finished'
  word: string
  title: string
  /** Le complément en gris, coupé quand la place manque. */
  detail?: string
  /** Son geste, à droite : un bouton, ou un lien. Absent, rien ne s'ouvre. */
  act?: { label: string; button?: true }
}
/** Ce que la barre dit, et sur quoi porte son geste. */
export type Bar = Line &
  (
    | { kind: 'compact' }
    | { kind: 'stuck'; entry: StuckEntry }
    | { kind: 'guard'; sessionId: string }
    | { kind: 'wait'; task: BrandTask }
    | { kind: 'try'; id: string }
    | { kind: 'closed'; id: string }
  )

const HOUR = 3_600_000
const OPEN = { label: 'Ouvrir ›' }

/** La première qui presse, lue dans l'ordre : une fois trouvée, ce que les suivantes demandent ne se lit pas. */
export async function firstBar(steps: readonly (() => Promise<Bar | undefined>)[]): Promise<Bar | undefined> {
  for (const step of steps) {
    const found = await step()
    if (found) return found
  }
  return undefined
}

/** La première ligne d'une question, sans ses espaces. */
const firstLine = (text: string) => text.trim().split('\n')[0]?.trim() ?? ''

/** Le contexte de Maestro au-delà du seuil de « Compacter » (#197, #713). */
export function compactBar(context: ContextView | undefined): Bar | undefined {
  if (!context?.compact) return undefined
  return { kind: 'compact', tone: 'late', word: 'Alerte', title: `Le contexte de Maestro est à ${context.percent} %`, act: { label: 'Compacter', button: true } }
}

/** L'entrée de la file bloquée depuis le plus longtemps (#400) : le geste d'abord, qui reste quand le reste est coupé. */
export function stuckBar(stuck: readonly StuckEntry[]): Bar | undefined {
  const entry = stuck[0]
  if (!entry) return undefined
  return {
    kind: 'stuck',
    tone: 'late',
    word: 'Alerte',
    title: `${taskLabel(entry.id, entry.prefix)} ${entry.title}`,
    detail: [entry.project, entry.act, entry.cause, `depuis ${entry.since}`].join(' · '),
    ...(entry.open ? { act: OPEN } : {}),
    entry,
  }
}

/** Le Gardien (#561), quand il pose une question : au travail ou au repos, il ne presse pas. */
export function guardBar(guard: { sessionId: string } | undefined, question: string | undefined): Bar | undefined {
  if (!guard || question === undefined) return undefined
  return { kind: 'guard', tone: 'late', word: 'Alerte', title: 'Le Gardien te pose une question', detail: firstLine(question), act: OPEN, sessionId: guard.sessionId }
}

/** La première session qui t'attend, et sa question ; d'une mission cloud (#469), ce qu'a dit sa fin. */
export function waitBar(rows: readonly BrandTask[], questionOf: (t: BrandTask) => string | undefined): Bar | undefined {
  const task = rows.find(t => t.state === 'wait' && t.finished !== true)
  if (!task) return undefined
  const said = task.mission ? missionWords(task.mission.state, task.mission.phrase).long : questionOf(task)
  return { kind: 'wait', tone: 'block', word: 'À toi', title: task.label, detail: firstLine(said ?? '') || 'attend ta réponse', act: OPEN, task }
}

/** La dernière close d'abord. */
const latest = (a: Task, b: Task) => (b.fait ?? '').localeCompare(a.fait ?? '') || Number(b.id ?? 0) - Number(a.id ?? 0)

/**
 * Les livrées d'hier et d'aujourd'hui que personne n'a vérifiées (`vérifié:non`, #634). Les plus anciennes restent dans
 * « À vérifier » du panneau : une centaine d'entre elles tiendraient la barre pour toujours.
 */
export function tryBar(tasks: readonly Task[], now: number, titleOf: (t: Task) => string): Bar | undefined {
  const since = shiftDay(todayOf(now), -1)
  const rows = tasks.filter(t => t.done && t.verifie === 'non' && t.id !== undefined && !isAbandoned(t) && (t.fait ?? '').slice(0, 10) >= since).sort(latest)
  const first = rows[0]
  if (!first) return undefined
  return { kind: 'try', tone: 'finished', word: `À essayer · ${rows.length}`, title: titleOf(first), act: { label: "C'est bon", button: true }, id: first.id as string }
}

/** La dernière close depuis une heure au plus, d'après l'heure de son `fait:` ; `seen` : celles déjà ouvertes d'ici. */
export function closedBar(tasks: readonly Task[], now: number, titleOf: (t: Task) => string, seen: readonly string[]): Bar | undefined {
  const ago = (t: Task) => (/\d{2}:\d{2}$/.test(t.fait ?? '') ? now - (closedAtOf(t.fait) ?? Infinity) : -1)
  const first = tasks
    .filter(t => t.done && t.id !== undefined && t.verifie === undefined && !isAbandoned(t) && !seen.includes(t.id) && ago(t) >= 0 && ago(t) <= HOUR)
    .sort(latest)[0]
  if (!first) return undefined
  const age = ago(first)
  return { kind: 'closed', tone: 'finished', word: 'Close', title: titleOf(first), detail: age < 60_000 ? "à l'instant" : `il y a ${durationLabel(age)}`, act: { label: 'Voir ›' }, id: first.id as string }
}
