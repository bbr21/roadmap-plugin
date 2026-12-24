// La section « Avancement » de la fiche (RM-398, maquette validée de feat-fil-des-taches-nees-d-une-session) : les étapes
// de la session vivent dans leur lot. Fonctions pures : `panneau.tsx` dessine.
import { durationLabel } from './lecture'
import type { ChildStep } from './lecture'

/** La marque d'une ligne : livrée ou faite, en cours, à venir. */
export type Mark = 'ok' | 'now' | 'next'
export type StepRow = { mark: Mark; text: string; time: string }
/** Des noms montrés, et ceux que garde un repli sous son `label` (vide sans repli). */
export type Fold = { shown: string[]; hidden: string[]; label: string }
/** `at` : le rang de l'étape en cours, −1 sans elle ; `now` : son nom, et « depuis … » si son début est connu. */
export type StepsView = { rows: StepRow[]; at: number; count: string; now?: { text: string; since: string } }
export type Avancement = {
  count: string
  done: Fold
  current?: { name: string; side: string; steps?: StepsView }
  next: Fold
  steps?: StepsView & { folded: boolean; label: string }
}

/** Jusqu'à deux lots livrés se montrent ; au-delà, tous se replient. */
const DONE_SHOWN = 2
/** Les lots à venir montrés sous celui en cours, ou quand rien ne tourne. */
const NEXT_SHOWN = { running: 2, idle: 3 }

const some = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const open = (shown: string[]): Fold => ({ shown, hidden: [], label: '' })

function stepsView(steps: readonly ChildStep[], times: readonly string[], closed: boolean, now: number): StepsView {
  const at = closed ? -1 : steps.findIndex(s => s.status === 'in_progress')
  const rows = steps.map((s, i): StepRow => ({
    mark: closed || s.status === 'completed' ? 'ok' : i === at ? 'now' : 'next',
    text: s.content,
    time: (times[i] ?? '').replace(/…$/, ''),
  }))
  const n = rows.length
  const made = rows.filter(r => r.mark === 'ok').length
  const count = at >= 0 ? `étape ${at + 1} sur ${n}` : made === n ? some(n, 'étape faite', 'étapes faites') : made === 0 ? `${some(n, 'étape', 'étapes')} à faire` : `${some(made, 'étape faite', 'étapes faites')} sur ${n}`
  const cur = steps[at]
  const start = cur?.start
  const since = typeof start === 'number' && Number.isFinite(start) ? `depuis ${durationLabel(now - start)}` : ''
  return { rows, at, count, ...(cur ? { now: { text: cur.content, since } } : {}) }
}

/**
 * Ce que montre « Avancement » : le lot en cours est le premier non coché tant qu'une session travaille (`running`), et
 * ses étapes vivent dans sa carte ; sans lots, ou tous cochés, elles se montrent seules. Ni lots ni étapes : rien.
 */
export function avancementOf(o: { lots?: readonly { name: string; done: boolean }[]; steps: readonly ChildStep[]; times: readonly string[]; running: boolean; closed: boolean; now: number }): Avancement | undefined {
  const lots = o.lots ?? []
  const steps = o.steps.length > 0 ? stepsView(o.steps, o.times, o.closed, o.now) : undefined
  if (lots.length === 0) return steps && { count: steps.count, done: open([]), next: open([]), steps: { ...steps, folded: o.closed, label: 'Voir les étapes' } }
  const done = lots.filter(l => l.done).map(l => l.name)
  const left = lots.filter(l => !l.done).map(l => l.name)
  const n = lots.length
  const name = o.running && !o.closed ? left.shift() : undefined
  const fold = done.length > (o.closed && left.length === 0 ? 1 : DONE_SHOWN)
  const limit = name === undefined ? NEXT_SHOWN.idle : NEXT_SHOWN.running
  const more = left.length - limit
  const alone = steps && !o.closed && o.running && name === undefined
  return {
    count: done.length === n ? some(n, 'lot livré', 'lots livrés') : done.length === 0 && name === undefined ? `${some(n, 'lot', 'lots')} à faire` : `${some(done.length, 'lot livré', 'lots livrés')} sur ${n}`,
    done: fold ? { shown: [], hidden: done, label: done.length === n ? 'Voir les lots' : `Voir les ${done.length} livrés` } : open(done),
    ...(name !== undefined ? { current: { name, side: steps?.count ?? 'en cours', ...(steps ? { steps } : {}) } } : {}),
    next: more > 1 ? { shown: left.slice(0, limit), hidden: left.slice(limit), label: `Voir les ${more} autres` } : open(left),
    ...(alone ? { steps: { ...steps, folded: false, label: 'Voir les étapes' } } : {}),
  }
}
