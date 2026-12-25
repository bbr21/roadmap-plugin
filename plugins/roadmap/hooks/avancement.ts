// La section « Avancement » de la fiche (RM-398, maquette validée de feat-fil-des-taches-nees-d-une-session) : les étapes
// de la session vivent dans leur lot. Fonctions pures : `panneau.tsx` dessine.
import { durationLabel, normalizeTitle } from './lecture'
import type { ChildStep } from './lecture'

/** La marque d'une ligne : livrée ou faite, en cours, à venir. */
export type Mark = 'ok' | 'now' | 'next'
export type StepRow = { mark: Mark; text: string; time: string }
/** Un lot montré : sa lettre, son nom, et les étapes qui le nomment avec leur temps ensemble (vide sans mesure). */
export type LotRow = { letter: string; name: string; time: string; steps?: StepsView }
/** Des lots montrés, et ceux que garde un repli sous son `label` (vide sans repli). */
export type Fold = { shown: LotRow[]; hidden: LotRow[]; label: string }
/** Ce qu'`avancementOf` lit d'un lot (`FicheLot`). */
export type LotIn = { letter: string; name: string; done: boolean }
/** `at` : le rang de l'étape en cours, −1 sans elle ; `now` : son nom, et « depuis … » si son début est connu. */
export type StepsView = { rows: StepRow[]; at: number; count: string; now?: { text: string; since: string } }
export type Avancement = {
  count: string
  done: Fold
  current?: { letter: string; name: string; side: string; steps?: StepsView }
  next: Fold
  steps?: StepsView & { folded: boolean; label: string }
}

/** Jusqu'à deux lots livrés se montrent ; au-delà, tous se replient. */
const DONE_SHOWN = 2
/** Les lots à venir montrés sous celui en cours, ou quand rien ne tourne. */
const NEXT_SHOWN = { running: 2, idle: 3 }

const some = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const open = (shown: LotRow[]): Fold => ({ shown, hidden: [], label: '' })

const LOTS_NAMED = /(?<![\p{L}\d])lots?\s+([A-Z](?![\p{L}\d])(?:\s*(?:,|\+|&|et|à)\s*[A-Z](?![\p{L}\d]))*)/iu

/**
 * Les lots que nomme une étape (RM-411, lot G), et son texte sans eux : « Lot H, code et tests » → H, « Code et tests » ;
 * « Lots A, G et B » → les trois, sans texte ; « Lots A à C » → la plage ; un lot seul → son nom. Le nom exact d'un lot
 * vaut sa lettre. Une lettre qui n'est pas un lot de la fiche ne compte pas : le texte reste entier.
 */
export function lotsNamed(text: string, lots: readonly LotIn[]): { letters: string[]; text: string } {
  const same = lots.find(l => normalizeTitle(l.name) === normalizeTitle(text))
  if (same) return { letters: [same.letter], text }
  const m = LOTS_NAMED.exec(text)
  // Le drapeau `i` sert au mot « Lot » : une lettre de lot est une capitale (« lot à refaire » n'en nomme aucun).
  const list = m?.[1] ?? ''
  if (!m || !/^[A-Z]/.test(list)) return { letters: [], text }
  const letters: string[] = []
  for (const part of list.matchAll(/(à\s*)?([A-Z])(?![\p{L}\d])/gu)) {
    const to = (part[2] as string).charCodeAt(0)
    const from = part[1] && letters.length > 0 ? (letters.at(-1) as string).charCodeAt(0) + 1 : to
    for (let c = from; c <= to; c++) letters.push(String.fromCharCode(c))
  }
  const known = letters.filter(l => lots.some(x => x.letter === l))
  if (known.length === 0) return { letters: [], text }
  if (m.index > 0) return { letters: known, text }
  const rest = text.slice(m[0].length).replace(/^[\s,:;·•–—-]+/, '')
  if (rest === '' && known.length === 1) return { letters: known, text: lots.find(l => l.letter === known[0])?.name ?? text }
  return { letters: known, text: rest.charAt(0).toUpperCase() + rest.slice(1) }
}

function stepsView(steps: readonly ChildStep[], times: readonly string[], closed: boolean, now: number, still = false): StepsView {
  const at = closed || still ? -1 : steps.findIndex(s => s.status === 'in_progress')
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
 * Ce que montre « Avancement » : le lot en cours, tant qu'une session travaille (`running`), est celui que nomme l'étape en
 * cours, sinon le premier non coché. Chaque étape vit sous le lot qu'elle nomme, livré compris (RM-411) ; sans lot nommé,
 * elle suit la dernière qui en nomme un, ou va au lot en cours. Sans lots, ou tous cochés, les étapes se montrent seules.
 * Ni lots ni étapes : rien.
 */
export function avancementOf(o: { lots?: readonly LotIn[]; steps: readonly ChildStep[]; times: readonly string[]; minutes?: readonly (number | undefined)[]; running: boolean; closed: boolean; now: number }): Avancement | undefined {
  const lots = o.lots ?? []
  if (lots.length === 0) {
    const steps = o.steps.length > 0 ? stepsView(o.steps, o.times, o.closed, o.now) : undefined
    return steps && { count: steps.count, done: open([]), next: open([]), steps: { ...steps, folded: o.closed, label: 'Voir les étapes' } }
  }
  const working = o.running && !o.closed
  const left = lots.filter(l => !l.done)
  const named = o.steps.map(s => lotsNamed(s.content, lots))
  const here = named[o.steps.findIndex(s => s.status === 'in_progress')]?.letters ?? []
  const cur = working ? left.find(l => here.includes(l.letter)) ?? left[0] : undefined
  // Les étapes de chaque lot ; sous '' celles qui n'en ont pas.
  const under = new Map<string, { step: ChildStep; i: number }[]>()
  let last: LotIn | undefined
  o.steps.forEach((s, i) => {
    const { letters, text } = named[i] as { letters: string[]; text: string }
    if (letters.length > 0) last = letters.length === 1 ? lots.find(l => l.letter === letters[0]) : undefined
    if (text === '') return
    const follows = last && !(last.done && s.status !== 'completed') ? last.letter : cur?.letter ?? ''
    for (const letter of letters.length > 0 ? letters : [follows]) under.set(letter, [...(under.get(letter) ?? []), { step: { ...s, content: text }, i }])
  })
  const viewOf = (letter: string, over: boolean) => {
    const own = under.get(letter)
    return own && stepsView(own.map(x => x.step), own.map(x => o.times[x.i] ?? ''), over, o.now, !o.running)
  }
  const row = (l: LotIn): LotRow => {
    const steps = viewOf(l.letter, l.done || o.closed)
    const minutes = (under.get(l.letter) ?? []).reduce((n, x) => n + (o.minutes?.[x.i] ?? 0), 0)
    return { letter: l.letter, name: l.name, time: minutes > 0 ? durationLabel(minutes * 60_000) : '', ...(steps ? { steps } : {}) }
  }
  const done = lots.filter(l => l.done).map(row)
  const next = left.filter(l => l !== cur).map(row)
  const n = lots.length
  const steps = cur && viewOf(cur.letter, false)
  const fold = done.length > (o.closed && next.length === 0 ? 1 : DONE_SHOWN)
  const limit = cur === undefined ? NEXT_SHOWN.idle : NEXT_SHOWN.running
  const more = next.length - limit
  const alone = working && cur === undefined ? viewOf('', false) : undefined
  return {
    count: done.length === n ? some(n, 'lot livré', 'lots livrés') : done.length === 0 && cur === undefined ? `${some(n, 'lot', 'lots')} à faire` : `${some(done.length, 'lot livré', 'lots livrés')} sur ${n}`,
    done: fold ? { shown: [], hidden: done, label: done.length === n ? 'Voir les lots' : `Voir les ${done.length} livrés : ${done.map(l => l.letter).join(', ')}` } : open(done),
    ...(cur ? { current: { letter: cur.letter, name: cur.name, side: steps?.count ?? 'en cours', ...(steps ? { steps } : {}) } } : {}),
    next: more > 1 ? { shown: next.slice(0, limit), hidden: next.slice(limit), label: `Voir les ${more} autres` } : open(next),
    ...(alone ? { steps: { ...alone, folded: false, label: 'Voir les étapes' } } : {}),
  }
}
